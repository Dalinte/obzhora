// Карточки «Новое» и экраны: цель, подарок, проигрыш с разбором ошибки, победа, книга, настройки.
import { DISHES, NEWS, PRODUCTS, RUNS } from '../content/index.ts'
import { buildingOf, productOf, toolOf } from '../core/rules.ts'
import type { Mistake } from '../core/lessons.ts'
import type { DishId, NewsId, State } from '../core/types.ts'
import { settings, set, speedName } from '../app/settings.ts'
import { h, plural } from './dom.ts'
import { beastPic, caughtPic, dishPic, icon, productPic, stuckPic, toolPic } from './icons.ts'
import type { NewsCard } from './news.ts'
import type { Screens } from './screens.ts'
import { dishName } from './signs.ts'

type Pics = Map<string, string>
const pic = (pics: Pics, id: string) => h('img', { src: pics.get(id) ?? '', alt: '' })
/** Конечная анимация сценки: три круга и стоп. */
const loop = (el: HTMLElement, frames: Keyframe[], ms = 3200) => { queueMicrotask(() => el.animate(frames, { duration: ms, iterations: 3, fill: 'forwards' })); return el }
const cell = (...kids: (Node | string | null)[]) => h('span', { class: 'c' }, ...kids)
/** Число, которое меняется по шагам вместе со сценкой. */
const counter = (list: readonly (number | string)[], ms = 3200) => { const el = h('small', null, String(list[0])); let n = 0; const t = setInterval(() => { n++; if (n >= list.length * 3 || !document.contains(el)) { clearInterval(t); el.textContent = String(list.at(-1)); return } el.textContent = String(list[n % list.length]) }, ms / list.length); return el }

/** Дом едет к пасти, и число над ним меняется. */
const travel = (pics: Pics, kind: string, numbers: number[]) => { const house = loop(h('span', { style: { position: 'absolute', display: 'grid', 'place-items': 'center' } }, pic(pics, kind), counter(numbers)), numbers.map((_, i) => ({ transform: `translateX(${(numbers.length - 1 - i) * 50 - 58}cqh)`, offset: i / numbers.length })).concat([{ transform: `translateX(${-58}cqh)`, offset: 1 }])); return h('div', { class: 'show' }, h('span', { class: 'big' }, beastPic()), cell(), cell(), cell(), cell(), h('div', { style: { position: 'absolute', left: '50%', top: '18%' } }, house)) }
const helper = (pics: Pics, kind: string, left: string, right: string, add: string) => h('div', { class: 'show' }, cell(pic(pics, left), loop(h('small', null, add), [{ opacity: 0, translate: '0 0' }, { opacity: 1, translate: '0 -8cqh', offset: 0.4 }, { opacity: 1, translate: '0 -10cqh' }])), cell(pic(pics, kind)), cell(pic(pics, right), loop(h('small', null, add), [{ opacity: 0, translate: '0 0' }, { opacity: 1, translate: '0 -8cqh', offset: 0.4 }, { opacity: 1, translate: '0 -10cqh' }])))
const SCENES: Record<NewsId, (pics: Pics) => Node> = {
  goal: () => h('div', { class: 'two' }, h('div', { class: 'side-card' }, stuckPic(), h('b', null, 'Победа: застрял в воротах')), h('div', { class: 'side-card lose' }, caughtPic(), h('b', null, 'Проигрыш: догнал повозку'))),
  dish: (p) => h('div', { class: 'show' }, cell(h('span', null, '🍎'), h('small', null, '2')), '+', cell(pic(p, 'bakery'), h('small', null, '5')), '=', loop(h('span', { class: 'big' }, '🥧'), [{ scale: 0.4, opacity: 0 }, { scale: 1.2, opacity: 1, offset: 0.4 }, { scale: 1 }]), h('b', null, '×2')),
  cheese: (p) => travel(p, 'cheesery', [1, 4, 7, 10]),
  upgrade: (p) => h('div', { class: 'show' }, cell(pic(p, 'butcher'), h('small', null, '7')), '+', cell(pic(p, 'butcher'), h('small', null, '7')), '=', loop(cell(pic(p, 'butcher'), h('small', null, '14')), [{ scale: 0.8 }, { scale: 1.25, offset: 0.4 }, { scale: 1.15 }]), h('b', null, '★')),
  fish: (p) => travel(p, 'fishery', [12, 9, 6, 3]),
  oven: (p) => helper(p, 'oven', 'bakery', 'butcher', '+2'),
  order: () => h('div', { class: 'show' }, h('span', { class: 'big' }, beastPic()), '💭', h('span', { class: 'big' }, '🥧'), '▸', loop(h('span', { class: 'big' }, '🎁'), [{ scale: 0.4, opacity: 0 }, { scale: 1.25, opacity: 1, offset: 0.5 }, { scale: 1 }])),
  cellar: (p) => helper(p, 'cellar', 'cheesery', 'fishery', '+4'),
  smokehouse: (p) => helper(p, 'smokehouse', 'butcher', 'fishery', '+15'),
}
export function newsCard(id: NewsId, pics: Pics): NewsCard {
  const n = NEWS.find((x) => x.id === id)!, b = n.building ? buildingOf(n.building) : null, scene = SCENES[id]
  return { id, title: n.title, text: n.text, ribbon: id === 'goal' ? 'Цель' : 'Новое', best: b?.place, icon: b ? () => pic(pics, b.id) : id === 'upgrade' ? () => icon('upgrade') : id === 'order' ? () => icon('gift') : undefined, stage: scene ? () => scene(pics) : undefined }
}

const paper = (...kids: Parameters<typeof h>[2][]) => h('div', { class: 'shade' }, h('div', { class: 'paper' }, ...kids))
const btn = (text: string, go: () => void, plain = false, key = '') => h('button', { class: `btn ${plain ? 'plain' : ''}`, type: 'button', onclick: go }, text, key && h('kbd', null, key))

export function giftScreen(screens: Screens, tools: readonly string[], take: (i: number) => void) {
  const el = paper(h('h2', null, 'Подарок за заказ'), h('p', null, 'Возьми один. Он поможет до конца забега.'), h('div', { class: 'gifts' }, tools.map((id, i) => { const t = toolOf(id); return h('button', { class: 'giftcard', type: 'button', onclick: () => { screens.close(el); take(i) } }, h('i', null, toolPic(id)), h('b', null, t.name), h('span', null, t.does)) })))
  screens.show(el, { closable: false })
}

/** Фраза об ошибке: что случилось и что сделать. */
export function mistakeText(m: Mistake): string {
  const nth = ['первом', 'втором', 'третьем', 'четвёртом', 'пятом'], good = buildingOf(m.right.kind), bad = m.wrong && buildingOf(m.wrong.kind), wild = productOf(m.before.blocks[m.right.at]!.wild.product).wild!.name.toLowerCase()
  if (!m.wrong) return `На ${nth[m.turn]} ходу не хватило постройки. Поставь сюда: ${good.name}.`
  if (m.right.upgrade) return `Одного дома мало. Поставь ${good.name === 'Пекарня' ? 'пекарню' : 'лавку'} поверх такой же: она станет вдвое сытнее.`
  if (m.wrong.kind === 'cheesery' && m.right.kind === 'cheesery') return `Сыр съели на ${nth[m.eaten ?? m.turn]} ходу, он не успел созреть. Поставь его подальше.`
  if (m.right.dish) return `${productOf(bad!.product!).name} сюда не подошёл${bad!.product === 'meat' ? 'о' : ''}: блюда не вышло. ${good.name} и ${wild} дадут блюдо.`
  return `Здесь нужнее другое место для дома: ${good.name}.`
}
export function lostScreen(screens: Screens, s: State, need: number, m: Mistake | null, pics: Pics, again: () => void, fresh: () => void) {
  const strip = m && h('div', { class: 'mini' }, h('span', { class: 'face' }, beastPic()), m.before.blocks.map((b, i) => { const house = b.plots.find(Boolean), bad = m.wrong?.at === i && !(m.right.at === i && m.right.kind === m.wrong.kind), good = m.right.at === i; return h('span', { class: `cell ${bad ? 'bad' : good ? 'good' : ''}` }, bad || good ? h('em', null, bad && !good ? '✕' : '✓') : null, h('span', null, productPic(b.wild.product)), good ? pic(pics, m.right.kind) : bad ? pic(pics, m.wrong!.kind) : house ? pic(pics, house.kind) : h('span', { class: 'gap' })) }))
  const close = (go: () => void) => () => { screens.clear(); go() }
  screens.show(paper(h('h2', null, 'Обжора догнал повозку'), m ? [h('p', null, `Раунд решился на ${m.turn + 1}-м ходу.`), strip, h('p', null, mistakeText(m))] : h('p', null, `Не хватило ${need}. Он остался голодным и съел весь город.`), h('div', { class: 'row-btn' }, btn('Переиграть раунд', close(again), false, 'Пробел'), btn('Новый забег', close(fresh), true))), { closable: false, enter: close(again) })
  void s
}
export function wonScreen(screens: Screens, run: number, pages: readonly DishId[], next: () => void, again: () => void) {
  const more = RUNS.some((r) => r.id === run + 1), go = () => { screens.clear(); (more ? next : again)() }
  screens.show(paper(h('div', { class: 'face wide' }, stuckPic()), h('h2', null, 'Обжора застрял в воротах и уснул'), h('p', null, pages.length ? `Новые страницы поваренной книги: ${pages.length}` : 'Город спасён.'), pages.length > 0 && h('div', { class: 'row-btn', style: { 'font-size': '1.6rem' } }, pages.map((d) => h('span', { style: { display: 'grid', 'justify-items': 'center' } }, h('span', { style: { 'font-size': '4rem', 'line-height': '1.1' } }, dishPic(d, true)), dishName(d)))), !more && h('p', null, 'Дальше дорога ещё строится.'), h('div', { class: 'row-btn' }, btn(more ? 'В путь' : 'Сыграть ещё раз', go, false, 'Пробел'))), { closable: false, enter: go })
}
export function bookScreen(screens: Screens, known: readonly DishId[]) {
  const el = paper(h('h2', null, 'Поваренная книга'), h('p', null, `Открыто ${known.length} из ${DISHES.length}`), h('div', { class: 'bookgrid' }, DISHES.map((d) => { const on = known.includes(d.id); return h('div', { class: `page ${on ? '' : 'shut'}` }, h('i', null, on ? dishPic(d.id, true) : '🍽️'), on ? h('b', null, d.name) : null, h('small', null, d.needs.map((n) => (on ? productPic(n) : '⚪')).join(''))) })), h('div', { class: 'row-btn' }, btn('Закрыть', () => screens.close(el), true, 'Esc')))
  screens.show(el); void PRODUCTS
}
export function menuScreen(screens: Screens, o: { restart: () => void; reset: () => void }) {
  const el = paper(h('h2', null, 'Настройки')), box = el.firstElementChild!, draw = () => {
    box.replaceChildren(h('h2', null, 'Настройки'), settings.fast ? h('div', { class: 'row-btn' }, ([1, 2] as const).map((v) => h('button', { class: 'btn plain', type: 'button', 'aria-pressed': settings.speed === v, onclick: () => { set({ speed: v }); draw() } }, `${speedName[v]} скорость`))) : '',
      h('div', { class: 'row-btn' }, h('button', { class: 'btn plain', type: 'button', 'aria-pressed': settings.hints, onclick: () => { set({ hints: !settings.hints }); draw() } }, settings.hints ? 'Подсказки включены' : 'Подсказки выключены'), h('button', { class: 'btn plain', type: 'button', 'aria-pressed': settings.calm, onclick: () => { set({ calm: !settings.calm }); draw() } }, 'Меньше движения')),
      h('div', { class: 'row-btn' }, btn('Начать забег заново', () => { screens.clear(); o.restart() }, true), btn('Начать игру с начала', () => { screens.clear(); o.reset() }, true)), h('div', { class: 'row-btn' }, btn('Продолжить', () => screens.close(el), false, 'Esc')))
  }
  draw(); screens.show(el)
}
export const turnsWord = (n: number) => `${n} ${plural(n, 'ход', 'хода', 'ходов')}`
