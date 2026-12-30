import { h } from './dom.ts'
import { blocks, boxOf, findSpot, placeOf, type Place, type Side } from './place.ts'
export type { Place } from './place.ts'

// Подсказка по наведению. Термины в тексте пишутся как [[звон]] и сразу раскрываются карточками рядом:
// игроку не надо ловить мышью вложенные подсказки.
export interface Tip {
  title?: string
  text?: string
  /** Готовая разметка между заголовком и текстом: числа со значками, картинка. found собирает термины из rich(). */
  body?: (found: Set<string>) => Node
  /** Куда лучше ставить: одна фраза. */
  best?: string
  /** Что даст улучшение: фраза или своя разметка с числами «было и стало». Стоит отдельным блоком и не слипается с описанием. */
  better?: string | ((found: Set<string>) => Node)
  /** Мелкая строка внизу: клавиша или цена. */
  foot?: string
  /** Текст, который уже виден на самом предмете: из него берутся только пояснения терминов. */
  about?: string
}
export interface Term { title: string; text: string; /** Значок понятия, один и тот же везде. Стоит перед словом. */ icon?: () => Node }

const terms = new Map<string, Term>()
/** Словарь терминов: ключ это слово в скобках [[...]]. Форма слова задаётся так: [[звон|звона]]. */
export function defineTerms(list: Record<string, Term>) { for (const [k, v] of Object.entries(list)) terms.set(k, v) }

/** Предлог и союз не висят в конце строки: они едут со следующим словом. */
const glue = (text: string) => text.replace(/(?<=^|[\s(])([а-яё]{1,2}) /gi, '$1\u00a0')

/** Текст с терминами в узлы. found собирает встреченные термины. */
export function rich(text: string, found?: Set<string>): Node[] {
  return text.split(/(\[\[[^\]]+\]\])/).filter(Boolean).map((part) => {
    if (!part.startsWith('[[')) return document.createTextNode(glue(part))
    const [key, shown] = part.slice(2, -2).split('|') as [string, string?], term = terms.get(key)
    if (term) found?.add(key)
    else console.warn(`Нет термина «${key}» в словаре`)
    return h('b', { class: 'term' }, term?.icon?.(), shown ?? key)
  })
}
/** Строка «Куда ставить»: одинаковая в подсказке и на карточке «Новое». */
export const bestLine = (text: string, found?: Set<string>) => h('p', { class: 'best' }, h('b', null, 'Куда ставить'), h('span', null, rich(text, found)))

/** Слой создаётся при первом показе, поэтому файл можно подключать и в тестах, где страницы нет. */
let layer: HTMLElement | undefined
let timer = 0, watch = 0, owner: unknown = null, waiting: unknown = null

/** Показать подсказку у точки или прямоугольника экрана. Для предметов сцены вызывай её сам. still: стоит ровно над вещью, даже если закроет соседей. */
export function showTip(tip: Tip, place: Place, by: unknown = null, still = false) {
  layer ??= h('div', { class: 'tips', 'aria-hidden': 'true' })
  if (!layer.isConnected) document.body.append(layer)
  const found = new Set<string>()
  if (tip.about) rich(tip.about, found)
  const body = tip.body?.(found), text = tip.text?.split('\n').map((line) => h('p', null, rich(line, found)))
  const best = tip.best && bestLine(tip.best, found), better = typeof tip.better === 'function' ? tip.better(found) : tip.better && h('p', null, rich(tip.better, found))
  const main = (tip.title || body || text || best || better || tip.foot) && h('div', { class: 'tip' },
    tip.title && h('div', { class: 'tip-title' }, tip.title), body, text, best,
    better && h('div', { class: 'tip-better' }, h('b', null, 'Улучшение'), better),
    tip.foot && h('div', { class: 'tip-foot' }, tip.foot))
  const side = [...found].slice(0, 3).map((k) => { const t = terms.get(k)!; return h('div', { class: 'tip tip-term' }, h('div', { class: 'tip-title' }, t.icon?.(), t.title), h('p', null, t.text.replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a))) })
  if (!main && !side.length) { hideTip(); return }
  owner = by
  // Предмет могли перерисовать прямо под мышью или накрыть экраном, тогда pointerleave не придёт.
  clearInterval(watch)
  if (by instanceof Element) watch = window.setInterval(() => { if (!placeOf(by)) hideTip(by) }, 200)
  layer.replaceChildren(...(main ? [main] : []), ...(side.length ? [h('div', { class: 'tip-side' }, side)] : []))
  layer.classList.add('on')
  // Подсказку обучения не закрываем: она говорит о том же предмете.
  const hint = placeOf('.hint.on'), spot = findSpot(layer.offsetWidth, layer.offsetHeight, place, 14, [...(still ? [] : blocks(place)), ...(hint ? [{ ...boxOf(hint), weight: 6 }] : [])])
  layer.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`
}
export function hideTip(by: unknown = null) {
  if (by !== null && by !== owner) return
  clearTimeout(timer)
  clearInterval(watch)
  owner = waiting = null
  layer?.classList.remove('on')
}

/** Подсказка для элемента интерфейса: по наведению и по фокусу с клавиатуры. С какой стороны ей встать, элемент говорит сам: data-tip="left". */
export function tip(el: HTMLElement, make: () => Tip | null, delay = 140, still = false) {
  /** По вещи щёлкнули: о ней уже знают. Подсказка вернётся, когда мышь уйдёт и придёт снова. */
  let known = false
  const open = (wait: number) => {
    clearTimeout(timer)
    waiting = el
    timer = window.setTimeout(() => {
      waiting = null
      const t = make(), place = placeOf(el, el.dataset.tip as Side | undefined)
      if (t && place) showTip(t, place, el, still)
    }, wait)
  }
  const close = () => { if (waiting === el) { clearTimeout(timer); waiting = null } hideTip(el) }
  // Открывает движение мыши, а не наведение: если вещь сама приехала под неподвижную мышь, игрок о ней не спрашивал.
  el.addEventListener('pointermove', () => { if (!known && owner !== el && waiting !== el) open(delay) })
  el.addEventListener('pointerenter', () => { known = false })
  el.addEventListener('pointerleave', close)
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) open(0) })
  el.addEventListener('blur', close)
  el.addEventListener('click', () => { known = true; close() })
}
