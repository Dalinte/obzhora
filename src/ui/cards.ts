// Карточки «Новое» и экраны забега: цель, подарок, проигрыш с разбором ошибки, победа, книга. Меню лежат в menus.ts.
import { DISHES, NEWS, PRODUCTS } from '../content/index.ts'
import { buildingOf, productOf, toolOf } from '../core/rules.ts'
import type { Mistake } from '../core/lessons.ts'
import type { DishId, NewsId, ProductId, State } from '../core/types.ts'
import { h, plural } from './dom.ts'
import { beastPic, dishPic, icon, mark, medal, productPic, toolPic } from './icons.ts'
import type { NewsCard } from './news.ts'
import { again, AGAIN, btn, CITY, main, paper } from './paper.ts'
import { prop } from './pictures.ts'
import { SCENES, type Pics } from './scenes.ts'
import type { Screens } from './screens.ts'
import { dishName } from './signs.ts'

const pic = (pics: Pics, id: string) => h('img', { src: pics.get(id) ?? '', alt: '' })
export function newsCard(id: NewsId, pics: Pics, dish: DishId | null = null): NewsCard {
  const n = NEWS.find((x) => x.id === id)!, b = n.building ? buildingOf(n.building) : null, scene = SCENES[id]
  return { id, title: n.title, text: n.text, ribbon: id === 'goal' ? 'Цель' : b ? 'Новое здание' : 'Новое', best: b?.place ?? n.place, icon: b ? () => pic(pics, b.id) : id === 'upgrade' ? () => icon('upgrade') : id === 'order' ? () => icon('gift') : id === 'hungry' ? () => icon('clocheBad') : undefined, stage: scene ? () => scene(pics, dish) : undefined }
}

export function giftScreen(screens: Screens, tools: readonly string[], take: (i: number) => void, dish: DishId | null = null) {
  const el = paper(h('h2', null, 'Подарок за заказ'), dish && h('div', { class: 'served' }, h('i', null, dishPic(dish, true), mark(true)), h('b', null, dishName(dish))), h('p', null, 'Возьми один прибор, он поможет до самых ворот.'), h('div', { class: 'gifts' }, tools.map((id, i) => { const t = toolOf(id); return h('button', { class: 'giftcard', type: 'button', onclick: () => { screens.close(el); take(i) } }, h('i', null, toolPic(id)), h('b', null, t.name), h('span', null, t.does)) })))
  screens.show(el, { closable: false })
}

/** Формы слов для совета: поставить что, рядом с чем и к чему. */
const HOUSE: Record<string, string> = { bakery: 'пекарню', butcher: 'мясную лавку', cheesery: 'сыроварню', fishery: 'рыбную лавку', oven: 'печь', cellar: 'погреб', smokehouse: 'коптильню', dairy: 'молочную ферму', onions: 'луковый огород', mill: 'мельницу' }
const WILD: Record<string, [string, string]> = { apple: ['яблоками', 'яблокам'], mushroom: ['грибами', 'грибам'], honey: ['мёдом', 'мёду'], potato: ['картофелем', 'картофелю'], berry: ['клубникой', 'клубнике'] }
const HELP: Record<string, string> = { oven: 'принесла бы печь', cellar: 'принёс бы погреб', smokehouse: 'принесла бы коптильня', mill: 'принесла бы мельница' }
/** Совет одной фразой: что случилось и что сделать. */
export function mistakeText(m: Mistake): string {
  const nth = ['первом', 'втором', 'третьем', 'четвёртом', 'пятом'], land = (at: number) => m.before.blocks[at]!.wild.product, food = (kind: string) => buildingOf(kind).product, { right, wrong } = m, house = HOUSE[right.kind] ?? buildingOf(right.kind).name, [, to] = WILD[land(right.at)] ?? ['', '']
  // Спасли бы только несколько зданий сразу: одно, даже лучшее, игрока не убедит.
  if (m.plan.length > 1) { const n = m.plan.length; return `${m.built ? 'Сытнее было иначе' : 'Ты ничего не построил'}: вместе эти ${n} ${plural(n, 'здание', 'здания', 'зданий')} дали бы +${m.plan.reduce((sum, x) => sum + x.gain, 0)}.` }
  if (!wrong) return m.built ? `За этот ход можно было взять ещё одно здание. Поставь ${house} к ${to}.` : `На ${nth[m.turn]} ходу ты ничего не построил. Поставь сюда ${house}.`
  // Оба хода в одном квартале: на картинке стоит верное здание, а сделанное называет фраза.
  const gave = (kind: string) => `${buildingOf(kind).name.toLowerCase()} ${kind === 'cellar' || kind === 'onions' ? 'дал' : 'дала'}`
  if (m.gains && wrong.at === right.at && wrong.kind !== right.kind) return `Здесь ${gave(wrong.kind)} +${m.gains.made}, а ${gave(right.kind)} бы +${m.gains.right}.`
  if (right.upgrade) return `Сытнее было улучшить ${house}: поставь такое же здание поверх.`
  const farther = right.at > wrong.at, helps = !food(right.kind)
  if (wrong.kind === right.kind && right.kind === 'cheesery') return !farther ? 'До этого сыра зверь не дошёл. Поставь его поближе.' : m.before.run === 1 && m.eaten !== null ? `Сыр съели на ${nth[m.eaten]} ходу, он не успел созреть. Поставь его подальше.` : 'Сыр съели недозрелым. Поставь его подальше.'
  if (wrong.kind === right.kind && helps) return `${buildingOf(right.kind).name} помогает, пока стоит. Поставь ${house} ${farther ? 'подальше от пасти' : 'ближе к пасти'}.`
  if (helps) return `Больше пользы ${HELP[right.kind]}.`
  if (right.dish && !wrong.dish && wrong.kind === right.kind) return `${productOf(food(wrong.kind)!).name} с ${WILD[land(wrong.at)]![0]} блюда не даёт. Поставь ${house} к ${to}.`
  if (wrong.kind === right.kind) return farther ? `Поставь ${house} подальше: ближний квартал и так накормит.` : `Зверю не хватило еды раньше. Поставь ${house} ближе к пасти.`
  if (right.dish) return wrong.dish ? `Сытнее было поставить ${house} к ${to}.` : food(wrong.kind) ? `Блюдо сытнее вдвое. Поставь ${house} к ${to}.` : `Тут нужнее была еда. Поставь ${house} к ${to}.`
  return `Здесь сытнее поставить ${house}.`
}
/** round: с какого раунда начнётся повтор, с нуля. */
export function lostScreen(screens: Screens, s: State, need: number, m: Mistake | null, pics: Pics, round: number, retry: () => void, fresh: () => void, home: () => void) {
  // Числа под крестом и галочкой те же, что стояли на табличках: по ним видно, чего стоил ход.
  const strip = m && h('div', { class: 'mini' }, h('span', { class: 'face' }, beastPic()), m.before.blocks.map((b, i) => {
    // Верных зданий бывает несколько: каждое встаёт на своё место, под кварталом общая прибавка.
    const set = m.plan.filter((x) => x.at === i), good = set.length > 0, bad = !good && m.wrong?.at === i, many = m.plan.length > 1, kinds = b.plots.map((x) => x?.kind ?? null), put = new Set<number>()
    for (const x of good ? set : bad ? [{ ...m.wrong!, upgrade: false }] : []) { const free = kinds.indexOf(null); if (!x.upgrade && free >= 0) { kinds[free] = x.kind; put.add(free) } else put.add(kinds.indexOf(x.kind)) }
    const n = many ? (good ? set.reduce((sum, x) => sum + x.gain, 0) : null) : m.gains && (good ? m.gains.right : bad ? m.gains.made : null)
    return h('span', { class: `cell ${good ? 'good' : bad ? 'bad' : ''}` }, (good || bad) && mark(good), h('span', null, productPic(b.wild.product)), h('span', { class: `homes ${kinds.length > 1 ? 'two' : ''}` }, kinds.map((k, at) => (k ? h('img', { class: put.has(at) ? 'put' : '', src: pics.get(k) ?? '', alt: '' }) : h('span', { class: 'gap' })))), n !== null && h('b', null, `+${n}`))
  }))
  const close = (go: () => void) => () => { screens.clear(); go() }, when = m && (m.before.round === s.round ? `Раунд решился на ${m.turn + 1}-м ходу.` : `Не хватило ${need}, но решилось всё раньше: раунд ${m.before.round + 1}, ход ${m.turn + 1}.`)
  screens.show(paper(h('h2', null, 'Обжора догнал повозку'), m ? [h('p', null, when), strip, h('p', null, mistakeText(m))] : [h('p', null, `Не хватило ${need}, и запаса уже не было.`), h('p', null, 'Копи впрок: сыр ставь вдали от пасти, печь рядом с блюдами.')],
    // Победить ещё можно было только с первого раунда: это и есть город заново.
    ...(round ? [again('round', round + 1, close(retry), true, round === s.round ? AGAIN.round : `Вернуться к раунду ${round + 1}`), h('div', { class: 'row-btn small' }, again('city', 1, close(fresh)), btn('Главное меню', close(home), true))] : [again('city', 1, close(fresh), true), h('div', { class: 'row-btn small' }, btn('Главное меню', close(home), true))])), { closable: false, enter: close(round ? retry : fresh) })
}
/** Заголовок у каждого города свой: одинаковый экран во второй раз уже не радует. */
const WON = ['Победа! Обжора застрял в воротах', 'Снова застрял! Второй город спасён', 'Объелся и застрял! Третий город спасён']
/** Насколько хорошо пройдено. blocks: сколько кварталов дошло до ворот из скольких. orders: сколько заказов подано, null: в этом городе их не было. */
export interface Facts { blocks: [number, number]; orders: [number, number] | null }
/** Длинное слово в узкой клетке переносится, а не упирается в края. */
const soft = (name: string) => name.replace('Бефстр', 'Беф\u00adстр')
const fact = (pic: Node, n: string, what: string) => h('div', { class: 'fact' }, h('span', null, pic, h('b', null, n)), h('small', null, what))
/** run: какой город пройден. more: следующий уже построен. */
export function wonScreen(screens: Screens, run: number, more: boolean, pages: readonly DishId[], facts: Facts, next: () => void, repeat: () => void, home: () => void) {
  const go = () => { screens.clear(); (more ? next : repeat)() }
  const el = paper(h('h2', null, WON[run - 1] ?? WON[0]!), 
    h('div', { class: 'facts' }, fact(icon('book'), String(pages.length), plural(pages.length, 'новое блюдо', 'новых блюда', 'новых блюд')), fact(prop('lawn'), facts.blocks.join(' из '), 'кварталов дошло'), facts.orders && fact(icon('gift'), facts.orders.join(' из '), 'заказов подано')),
    pages.length > 0 && h('div', { class: 'dishes' }, pages.map((d) => h('span', null, h('i', null, dishPic(d, true)), soft(dishName(d))))), !more && h('p', null, `${CITY[run]} город ещё строится. ${CITY[run - 1]} каждый раз новый.`), main(more ? 'Следующий город' : `Сыграть ${CITY[run - 1]!.toLowerCase()} ещё раз`, go), h('div', { class: 'row-btn small' }, btn('Главное меню', () => { screens.clear(); home() }, true)))
  // Зверь спит в воротах прямо за экраном, поэтому листок стоит справа, а морду видно целиком.
  el.classList.add('side-card'); screens.show(el, { closable: false, enter: go })
}
/** known: открытые блюда. seen: продукты, которые игрок уже видел: из них понятно, что сложить, даже пока само блюдо закрыто. */
export function bookScreen(screens: Screens, known: readonly DishId[], seen: ReadonlySet<ProductId>) {
  const page = (d: (typeof DISHES)[0]) => { const on = known.includes(d.id); return h('div', { class: `page ${on ? '' : 'shut'}` }, h('i', null, dishPic(d.id, true)), medal(d.mult), h('b', null, on ? soft(d.name) : icon('lock')), h('small', null, d.needs.map((n) => { const x = productPic(n); if (!on && !seen.has(n)) x.classList.add('dim'); return x }))) }
  const el = paper(h('h2', null, 'Поваренная книга'), h('p', null, `Открыто ${known.length} из ${DISHES.length}`), h('div', { class: 'bookgrid' }, DISHES.map(page)), h('div', { class: 'row-btn' }, btn('Закрыть', () => screens.close(el), true)))
  screens.show(el); void PRODUCTS
}
