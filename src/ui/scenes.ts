// Сценки карточек. Слева плохо, справа хорошо: крест и галочка одинаковые везде, подписи противоположны.
// Половины играют по очереди, та, что играет сейчас, светится. Два круга, и обе застывают на последнем кадре.
import type { DishId, NewsId } from '../core/types.ts'
import { h } from './dom.ts'
import { beastPic, caughtPic, dishPic, icon, mark, medal, stuckPic } from './icons.ts'
import './scenes.css'

export type Pics = Map<string, string>
/** Клетка улицы: что растёт, что построено, сколько даёт. bitten: в зубах, stars: улучшена, gone: уже съедена. */
export interface Tile { wild?: string; house?: string; more?: string; n?: number | string; bitten?: boolean; stars?: number; gone?: boolean }
/** Кадр половины: улица и то, что из неё вышло. */
interface Frame { tiles: Tile[]; sum?: string }
interface Half { title: string; frames: Frame[]; beast?: boolean; head?: () => Node }

const STEP = 620
export const tile = (pics: Pics, t: Tile) => h('span', { class: `tl ${t.bitten ? 'bitten' : ''} ${t.gone ? 'gone' : ''} ${t.wild && t.house ? 'both' : ''} ${t.more ? 'trio' : ''}` },
  t.wild && h('img', { class: 'w', src: pics.get(t.wild) ?? '', alt: '' }), t.house && h('img', { class: 'b', src: pics.get(t.house) ?? '', alt: '' }), t.more && h('img', { class: 'm', src: pics.get(t.more) ?? '', alt: '' }), t.stars && h('sup', null, Array.from({ length: t.stars }, () => icon('star'))), t.n !== undefined && h('b', null, String(t.n)))

function half(pics: Pics, x: Half, good: boolean) {
  const row = h('span', { class: 'row' }), el = h('div', { class: `half ${good ? 'good' : 'bad'}` }, mark(good), h('span', { class: 'top' }, x.head?.(), x.beast && beastPic(), row), h('b', { class: 'cap' }, x.title))
  const draw = (i: number) => { const f = x.frames[Math.min(i, x.frames.length - 1)]!; row.replaceChildren(...f.tiles.map((t) => tile(pics, t)), ...(f.sum ? [h('span', { class: 'out' }, f.sum.split(/(×\d)/).map((x) => (x[0] === '×' ? medal(Number(x[1])) : x)))] : [])) }
  draw(0); return { el, draw, length: x.frames.length }
}
/** Две половины. Время идёт, только пока карточка на экране. */
export function pair(pics: Pics, bad: Half, good: Half) {
  const list = [half(pics, bad, false), half(pics, good, true)], el = h('div', { class: 'pair' }, list.map((x) => x.el)); let who = 0, at = 0, round = 0
  const tick = () => {
    if (!el.isConnected) { if (round || at) return } else {
      list.forEach((x, i) => x.el.classList.toggle('on', i === who)); list[who]!.draw(at++)
      if (at > list[who]!.length + 1) { at = 0; who = 1 - who; if (!who && ++round === 2) { list.forEach((x) => { x.draw(99); x.el.classList.remove('on') }); return } }
    }
    setTimeout(tick, STEP)
  }
  setTimeout(tick, 60); return el
}
/** Здание едет к пасти: в каждом кадре на клетку ближе, число меняется. */
const ride = (house: string, numbers: readonly number[]): Frame[] => { const n = numbers.length, tiles = (at: number, x: Tile) => Array.from({ length: n }, (_, i): Tile => (i === at ? x : {})); return [...numbers.map((v, i) => ({ tiles: tiles(n - 1 - i, { house, n: v }) })), { tiles: tiles(0, { house, n: numbers.at(-1)!, bitten: true }) }] }
const near = (house: string, n: number, length: number): Frame[] => [false, true].map((bitten) => ({ tiles: Array.from({ length }, (_, i): Tile => (i ? {} : { house, n, bitten })) }))
/** Помощник посередине, слева и справа то, на что он действует или нет. */
const beside = (kind: string, left: Omit<Tile, 'n'>, right: Omit<Tile, 'n'>, a: readonly number[], b: readonly number[]): Frame[] => a.map((n, i) => ({ tiles: [{ ...left, n }, { house: kind }, { ...right, n: b[i]! }] }))
const cap = (name: 'clocheBad' | 'cloche', n?: number) => () => h('span', { class: 'cap-pic' }, icon(name), n && h('i', null, String(n)))
const photo = (pic: Node, good: boolean, title: string, text: string) => h('div', { class: `half photo ${good ? 'good' : 'bad'}` }, mark(good), pic, h('b', { class: 'cap' }, title), h('span', null, text))

/** Две половины без креста и галочки: откуда берётся и на что тратится. n: сколько крошек прибыло или ушло. */
const step = (title: string, from: Node, to: Node, n: string) => h('div', { class: 'half good step' }, h('span', { class: 'top' }, h('span', { class: 'thing' }, from, n[0] === '−' && h('b', null, n)), '▸', h('span', { class: 'thing' }, to, n[0] === '+' && h('b', null, n))), h('b', { class: 'cap' }, title))

/** dish: блюдо, о котором говорит карточка: на «Заказе» нарисовано именно то, что просит зверь. */
export const SCENES: Record<NewsId, (pics: Pics, dish: DishId | null) => Node> = {
  goal: () => h('div', { class: 'pair' }, photo(caughtPic(), false, 'Проигрыш', 'Обжора догнал повозку'), photo(stuckPic(), true, 'Победа', 'Обжора застрял в воротах')),
  dish: (p) => pair(p, { title: 'Не складываются', frames: [{ tiles: [{ wild: 'apple', house: 'butcher' }] }, { tiles: [{ wild: 'apple', house: 'butcher' }], sum: '2 + 7 = 9' }] }, { title: 'Сложились в блюдо', frames: [{ tiles: [{ wild: 'apple', house: 'bakery' }] }, { tiles: [{ wild: 'apple', house: 'bakery' }], sum: '2 + 5 = 7' }, { tiles: [{ wild: 'apple', house: 'bakery' }], sum: '×2 = 14' }] }),
  cheese: (p) => pair(p, { title: 'У пасти', beast: true, frames: near('cheesery', 1, 4) }, { title: 'Подальше от пасти', beast: true, frames: ride('cheesery', [1, 3, 5, 7]) }),
  upgrade: (p) => pair(p, { title: 'На новое место', frames: [{ tiles: [{ wild: 'mushroom', house: 'butcher', n: 18 }, { wild: 'apple', n: 2 }] }, { tiles: [{ wild: 'mushroom', house: 'butcher', n: 18 }, { wild: 'apple', house: 'butcher', n: 9 }] }] }, { title: 'Поверх такого же', frames: [{ tiles: [{ wild: 'mushroom', house: 'butcher', n: 18 }, { wild: 'apple', n: 2 }] }, { tiles: [{ wild: 'mushroom', house: 'butcher', n: 32, stars: 1 }, { wild: 'apple', n: 2 }] }] }),
  fish: (p) => pair(p, { title: 'Подальше от пасти', beast: true, frames: ride('fishery', [12, 9, 6, 3]) }, { title: 'У самой пасти', beast: true, frames: near('fishery', 12, 4) }),
  hungry: (p) => pair(p, { title: 'Ничего не построил', head: cap('clocheBad', 2), frames: [{ tiles: [{ wild: 'apple', n: 2 }, { wild: 'mushroom', n: 2 }] }, { tiles: [{ wild: 'apple', n: 2, bitten: true }, { wild: 'mushroom', n: 2 }] }, { tiles: [{ wild: 'apple', n: 2, bitten: true }, { wild: 'mushroom', n: 2, bitten: true }] }] }, { title: 'Поставил здание', head: cap('cloche'), frames: [{ tiles: [{ wild: 'apple', house: 'bakery', n: 14 }, { wild: 'mushroom', n: 2 }] }, { tiles: [{ wild: 'apple', house: 'bakery', n: 14, bitten: true }, { wild: 'mushroom', n: 2 }] }] }),
  oven: (p) => pair(p, { title: 'Рядом пусто', frames: beside('oven', { wild: 'apple' }, { wild: 'mushroom' }, [2, 4, 6], [2, 4, 6]) }, { title: 'Рядом с блюдами', frames: beside('oven', { wild: 'apple', house: 'bakery' }, { wild: 'mushroom', house: 'butcher' }, [14, 18, 22], [18, 22, 26]) }),
  order: (_, dish) => h('div', { class: 'show' }, h('span', { class: 'big' }, beastPic()), h('span', { class: 'think' }, h('i', null, dishPic(dish, true))), '▸', h('span', { class: 'big' }, icon('gift'))),
  cellar: (p) => pair(p, { title: 'Рядом с хлебом и мясом', frames: beside('cellar', { house: 'bakery' }, { house: 'butcher' }, [5, 5, 5], [7, 7, 7]) }, { title: 'Рядом с сыром и рыбой', frames: beside('cellar', { house: 'cheesery' }, { house: 'fishery' }, [1, 8, 15], [12, 14, 16]) }),
  smokehouse: (p) => pair(p, { title: 'Рядом с хлебом и сыром', frames: beside('smokehouse', { house: 'bakery' }, { house: 'cheesery' }, [5, 5], [1, 1]) }, { title: 'Рядом с мясом и рыбой', frames: beside('smokehouse', { house: 'butcher' }, { house: 'fishery' }, [7, 22], [12, 27]) }),
  // забег 3
  plots: (p) => pair(p, { title: 'Простое блюдо', frames: [{ tiles: [{ wild: 'mushroom', house: 'butcher' }] }, { tiles: [{ wild: 'mushroom', house: 'butcher' }], sum: '×2 = 18' }] }, { title: 'Большое блюдо', frames: [{ tiles: [{ wild: 'mushroom', house: 'butcher' }] }, { tiles: [{ wild: 'mushroom', house: 'butcher', more: 'cheesery' }] }, { tiles: [{ wild: 'mushroom', house: 'butcher', more: 'cheesery' }], sum: '×4 = 40' }] }),
  crumbs: (p) => h('div', { class: 'pair' }, step('Съел блюдо', dishPic('charlotte', true), icon('crumb'), '+1'), step('Взял ещё здание', icon('crumb'), h('img', { src: p.get('bakery') ?? '', alt: '' }), '−2')),
  milk: (p) => pair(p, { title: 'Дальше пусто', frames: [{ tiles: [{ house: 'dairy' }, { wild: 'apple', n: 2 }] }, { tiles: [{ house: 'dairy', bitten: true }, { wild: 'apple', n: 7 }] }] }, { title: 'Дальше блюдо', frames: [{ tiles: [{ house: 'dairy' }, { wild: 'apple', house: 'bakery', n: 14 }] }, { tiles: [{ house: 'dairy', bitten: true }, { wild: 'apple', house: 'bakery', n: 24 }] }] }),
  onion: (p) => pair(p, { title: 'К грибам с мясом', frames: [{ tiles: [{ wild: 'mushroom', house: 'butcher', n: 18 }] }, { tiles: [{ wild: 'mushroom', house: 'butcher', more: 'onions', n: 24 }] }] }, { title: 'К блюду с картофелем', frames: [{ tiles: [{ wild: 'potato', house: 'fishery', n: 28 }] }, { tiles: [{ wild: 'potato', house: 'fishery', more: 'onions', n: 68 }] }] }),
  mill: (p) => pair(p, { title: 'Пекарня одна', frames: [{ tiles: [{ house: 'mill' }, { house: 'bakery' }] }, { tiles: [{ house: 'mill' }, { house: 'bakery', n: '+3' }] }] }, { title: 'Пекарен много', frames: [{ tiles: [{ house: 'bakery' }, { house: 'mill' }, { house: 'bakery' }] }, { tiles: [{ house: 'bakery', n: '+3' }, { house: 'mill' }, { house: 'bakery', n: '+3' }] }] }),
}
