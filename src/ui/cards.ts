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
/** Помощник посередине, по бокам то, что от него растёт: число меняется по шагам, и каждый раз видно прибавку. */
const helper = (pics: Pics, kind: string, sides: readonly [string, readonly number[], string?][], add: string) => {
  // Третьим словом назван дом, который стоит в том же квартале: растёт дикий продукт, а рядом видно блюдо.
  const side = ([what, list, house]: readonly [string, readonly number[], string?]) => h('span', { class: `c ${house ? 'pair' : ''}` }, pic(pics, what), house && pic(pics, house), counter(list), loop(h('em', null, add), list.flatMap((_, i): Keyframe[] => i ? [{ opacity: 0, translate: '0 6cqh', offset: i / list.length }, { opacity: 1, translate: '0 0', offset: (i + 0.25) / list.length }, { opacity: 0, translate: '0 -8cqh', offset: (i + 0.95) / list.length }] : [{ opacity: 0, offset: 0 }])))
  return h('div', { class: 'show' }, side(sides[0]!), cell(pic(pics, kind)), side(sides[1]!))
}
/** dish: блюдо, о котором говорит карточка: на «Заказе» нарисовано именно то, что просит зверь. */
const SCENES: Record<NewsId, (pics: Pics, dish: DishId | null) => Node> = {
  goal: () => h('div', { class: 'two' }, h('div', { class: 'side-card' }, stuckPic(), h('b', null, 'Победа'), h('span', null, 'Обжора застрял в воротах')), h('div', { class: 'side-card lose' }, caughtPic(), h('b', null, 'Проигрыш'), h('span', null, 'Обжора догнал повозку'))),
  dish: (p) => h('div', { class: 'show' }, cell(h('span', null, '🍎'), h('small', null, '2')), '+', cell(pic(p, 'bakery'), h('small', null, '5')), '=', loop(h('span', { class: 'big dishplate' }, h('i', null, '❔'), h('b', null, '×2')), [{ scale: 0.4, opacity: 0 }, { scale: 1.2, opacity: 1, offset: 0.4 }, { scale: 1 }])),
  cheese: (p) => travel(p, 'cheesery', [1, 3, 5, 7]),
  upgrade: (p) => h('div', { class: 'show' }, cell(pic(p, 'butcher'), h('small', null, '7')), '+', cell(pic(p, 'butcher'), h('small', null, '7')), '=', loop(cell(pic(p, 'butcher'), h('small', null, '14')), [{ scale: 0.8 }, { scale: 1.25, offset: 0.4 }, { scale: 1.15 }]), h('b', null, '★')),
  fish: (p) => travel(p, 'fishery', [12, 9, 6, 3]),
  hungry: (p) => h('div', { class: 'show' }, h('span', { class: 'big cap' }, icon('clocheBad'), h('b', null, '2')), '=', ...['apple', 'mushroom'].map((w) => loop(h('span', { class: 'c bitten' }, pic(p, w), h('small', null, '2')), [{ scale: 0.7, opacity: 0.3 }, { scale: 1.1, opacity: 1, offset: 0.3 }, { scale: 1 }]))),
  oven: (p) => helper(p, 'oven', [['apple', [2, 4, 6, 8], 'bakery'], ['mushroom', [2, 4, 6, 8], 'butcher']], '+2'),
  order: (_, dish) => h('div', { class: 'show' }, h('span', { class: 'big' }, beastPic()), '💭', h('span', { class: 'big' }, dishPic(dish, true)), '▸', loop(h('span', { class: 'big' }, '🎁'), [{ scale: 0.4, opacity: 0 }, { scale: 1.25, opacity: 1, offset: 0.5 }, { scale: 1 }])),
  cellar: (p) => helper(p, 'cellar', [['cheesery', [1, 8, 15, 22]], ['fishery', [12, 14, 16, 18]]], '+5'),
  smokehouse: (p) => helper(p, 'smokehouse', [['butcher', [7, 22]], ['fishery', [12, 27]]], '+15'),
}
export function newsCard(id: NewsId, pics: Pics, dish: DishId | null = null): NewsCard {
  const n = NEWS.find((x) => x.id === id)!, b = n.building ? buildingOf(n.building) : null, scene = SCENES[id]
  return { id, title: n.title, text: n.text, ribbon: id === 'goal' ? 'Цель' : 'Новое', best: b?.place ?? n.place, icon: b ? () => pic(pics, b.id) : id === 'upgrade' ? () => icon('upgrade') : id === 'order' ? () => icon('gift') : id === 'hungry' ? () => icon('clocheBad') : undefined, stage: scene ? () => scene(pics, dish) : undefined }
}

const paper = (...kids: Parameters<typeof h>[2][]) => h('div', { class: 'shade' }, h('div', { class: 'paper' }, ...kids))
const btn = (text: string, go: () => void, plain = false, key = '') => h('button', { class: `btn ${plain ? 'plain' : ''}`, type: 'button', onclick: go }, text, key && h('kbd', null, key))

export function giftScreen(screens: Screens, tools: readonly string[], take: (i: number) => void) {
  const el = paper(h('h2', null, 'Подарок за заказ'), h('p', null, 'Возьми один. Он поможет до конца забега.'), h('div', { class: 'gifts' }, tools.map((id, i) => { const t = toolOf(id); return h('button', { class: 'giftcard', type: 'button', onclick: () => { screens.close(el); take(i) } }, h('i', null, toolPic(id)), h('b', null, t.name), h('span', null, t.does)) })))
  screens.show(el, { closable: false })
}

/** Формы слов для разбора: он бывает только в первом забеге, там три здания и две земли. */
const HOUSE: Record<string, string> = { bakery: 'пекарню', butcher: 'мясную лавку', cheesery: 'сыроварню' }
const WILD: Record<string, [string, string]> = { apple: ['яблоками', 'яблокам'], mushroom: ['грибами', 'грибам'] }
/** Фраза об ошибке: что случилось и что сделать. */
export function mistakeText(m: Mistake): string {
  const nth = ['первом', 'втором', 'третьем', 'четвёртом', 'пятом'], house = HOUSE[m.right.kind] ?? buildingOf(m.right.kind).name, land = (at: number) => m.before.blocks[at]!.wild.product, food = (kind: string) => productOf(buildingOf(kind).product!).name
  if (!m.wrong) return `На ${nth[m.turn]} ходу ты ничего не построил. Поставь сюда ${house}.`
  if (m.right.upgrade && m.wrong.kind === m.right.kind) return `Поставь ${house} поверх такой же: она станет вдвое сытнее.`
  if (m.wrong.kind === 'cheesery' && m.right.kind === 'cheesery') return m.right.at > m.wrong.at ? `Сыр съели на ${nth[m.eaten ?? m.turn]} ходу, он не успел созреть. Поставь его подальше.` : 'До этого сыра зверь не дошёл. Поставь его поближе.'
  if (m.right.upgrade) return `Сытнее было улучшить ${house}: поставь такую же поверх.`
  const kind = m.wrong.kind, was = WILD[land(m.wrong.at)], now = WILD[land(m.right.at)]
  if (m.right.dish && kind === m.right.kind && land(m.wrong.at) === land(m.right.at)) return m.right.at < m.wrong.at ? `Зверю не хватило еды раньше. Поставь ${house} ближе к пасти.` : `Поставь ${house} подальше: ближний квартал и так накормит.`
  if (m.right.dish && was && now) return m.wrong.dish ? `Сытнее было поставить ${house} к ${now[1]}.` : kind === m.right.kind ? `${food(kind)} с ${was[0]} блюда не даёт. Поставь ${house} к ${now[1]}.` : `Блюдо сытнее вдвое. Поставь ${house} к ${now[1]}.`
  return `Здесь сытнее поставить ${house}.`
}
export function lostScreen(screens: Screens, s: State, need: number, m: Mistake | null, pics: Pics, again: () => void, fresh: () => void) {
  const strip = m && h('div', { class: 'mini' }, h('span', { class: 'face' }, beastPic()), m.before.blocks.map((b, i) => { const house = b.plots.find(Boolean), bad = m.wrong?.at === i && !(m.right.at === i && m.right.kind === m.wrong.kind), good = m.right.at === i; return h('span', { class: `cell ${bad ? 'bad' : good ? 'good' : ''}` }, bad || good ? h('em', null, bad && !good ? '✕' : '✓') : null, h('span', null, productPic(b.wild.product)), good ? pic(pics, m.right.kind) : bad ? pic(pics, m.wrong!.kind) : house ? pic(pics, house.kind) : h('span', { class: 'gap' })) }))
  const close = (go: () => void) => () => { screens.clear(); go() }
  screens.show(paper(h('h2', null, 'Обжора догнал повозку'), m ? [h('p', null, `Раунд решился на ${m.turn + 1}-м ходу.`), strip, h('p', null, mistakeText(m))] : h('p', null, `Не хватило ${need}. Он остался голодным и съел весь город.`), h('div', { class: 'row-btn' }, btn('Переиграть раунд', close(again), false, 'Пробел'), btn('Новый забег', close(fresh), true))), { closable: false, enter: close(again) })
  void s
}
export function wonScreen(screens: Screens, run: number, pages: readonly DishId[], next: () => void, again: () => void) {
  const more = RUNS.some((r) => r.id === run + 1), go = () => { screens.clear(); (more ? next : again)() }
  const el = paper(h('h2', null, 'Победа! Обжора застрял в воротах'), h('p', null, pages.length ? `Новые страницы поваренной книги: ${pages.length}` : 'Город спасён.'), pages.length > 0 && h('div', { class: 'row-btn', style: { 'font-size': '1.6rem' } }, pages.map((d) => h('span', { style: { display: 'grid', 'justify-items': 'center' } }, h('span', { style: { 'font-size': '4rem', 'line-height': '1.1' } }, dishPic(d, true)), dishName(d)))), !more && h('p', null, 'Дальше дорога ещё строится.'), h('div', { class: 'row-btn' }, btn(more ? 'Следующий город' : 'Сыграть ещё раз', go, false, 'Пробел')))
  // Зверь спит в воротах прямо за экраном, поэтому листок лежит внизу.
  el.classList.add('low'); screens.show(el, { closable: false, enter: go })
}
export function bookScreen(screens: Screens, known: readonly DishId[]) {
  const el = paper(h('h2', null, 'Поваренная книга'), h('p', null, `Открыто ${known.length} из ${DISHES.length}`), h('div', { class: 'bookgrid' }, DISHES.map((d) => { const on = known.includes(d.id); return h('div', { class: `page ${on ? '' : 'shut'}` }, h('i', null, dishPic(d.id, true)), h('b', null, on ? d.name : ''), h('small', null, d.needs.map(productPic).join(''))) })), h('div', { class: 'row-btn' }, btn('Закрыть', () => screens.close(el), true, 'Esc')))
  screens.show(el); void PRODUCTS
}
export function menuScreen(screens: Screens, o: { restart: () => void; reset: () => void }) {
  const el = paper(h('h2', null, 'Настройки')), box = el.firstElementChild!, draw = () => {
    box.replaceChildren(h('h2', null, 'Настройки'), settings.fast ? h('div', { class: 'row-btn' }, ([1, 2] as const).map((v) => h('button', { class: 'btn plain', type: 'button', 'aria-pressed': String(settings.speed === v), onclick: () => { set({ speed: v }); draw() } }, `${speedName[v]} скорость`))) : '',
      h('div', { class: 'row-btn' }, h('button', { class: 'btn plain', type: 'button', 'aria-pressed': String(settings.hints), onclick: () => { set({ hints: !settings.hints }); draw() } }, settings.hints ? 'Подсказки включены' : 'Подсказки выключены'), h('button', { class: 'btn plain', type: 'button', 'aria-pressed': String(settings.calm), onclick: () => { set({ calm: !settings.calm }); draw() } }, 'Меньше движения')),
      h('div', { class: 'row-btn' }, btn('Начать забег заново', () => { screens.clear(); o.restart() }, true), btn('Начать игру с начала', () => { screens.clear(); o.reset() }, true)), h('div', { class: 'row-btn' }, btn('Продолжить', () => screens.close(el), false, 'Esc')))
  }
  draw(); screens.show(el)
}
export const turnsWord = (n: number) => `${n} ${plural(n, 'ход', 'хода', 'ходов')}`
