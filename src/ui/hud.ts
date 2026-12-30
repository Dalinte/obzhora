// Стол игрока: живот, полоса раундов, заказ, подносы, звонок и кнопки справа. Места взяты с макета docs/shots/screen.webp.
import { DISHES, RUNS } from '../content/index.ts'
import { buildingOf, productOf, toolOf } from '../core/rules.ts'
import type { BuildingId, DishId, State } from '../core/types.ts'
import { tempo } from '../app/settings.ts'
import { h, plural } from './dom.ts'
import { dishPic, icon, type IconName, productPic, toolPic } from './icons.ts'
import { GUT, prop, PROPS } from './pictures.ts'
import { tip } from './tip.ts'
import { does } from './words.ts'

/** Столько миллисекунд мышь стоит над зданием, прежде чем о нём расскажут: пока она едет мимо, говорят числа. */
export const REST = 450
/** idle: зданию с этого подноса сейчас некому помочь. */
export interface Actions { grab(tray: number): void; peek(tray: number | null): void; idle(tray: number): boolean; ring(): void; undo(): void; book(): void; menu(): void; speed(): void }
export const leg = () => icon('leg')

/** Стрелка рядом с числом: на сколько оно изменится за ход. */
export const arrow = (n: number) => (n ? h('i', { class: n > 0 ? 'up' : 'dn' }, String(Math.abs(n))) : null)
/** Помощник вместо своей сытости показывает, кому, сколько и где прибавит. Стрелка та же, что у чисел: растёт каждый ход. */
export function scheme(kind: BuildingId, level = 1): HTMLElement | null {
  const e = buildingOf(kind).effects[0]; if (!e || !('satiety' in e.give) || e.who === 'self') return null
  const n = e.give.satiety * level, on = e.only?.products?.length ? e.only.products.map(productPic) : icon('wild')
  return h('span', { class: 'scheme' }, h('b', null, on), e.when === 'turn' ? arrow(n) : h('b', { class: 'plus' }, `+${n}`), h('span', null, { around: 'рядом', next: 'следующему', city: 'всем', block: 'тут', self: '', beast: '' }[e.who]))
}

/** Сколько каждый ход добавляют продукту взятые приборы: тёрка сыру, лёд рыбе. Без этого поднос спорил бы с полем. */
const helped = (product: string, tools: readonly string[]) => tools.flatMap((t) => toolOf(t).effects).reduce((n, e) => n + (e.when === 'turn' && e.who === 'city' && e.only?.products?.includes(product) && 'satiety' in e.give ? e.give.satiety : 0), 0)

/** «два здания»: сколько можно поставить. */
export const homes = (n: number) => ['', 'одно здание', 'два здания', 'три здания'][n] ?? `${n} ${plural(n, 'здание', 'здания', 'зданий')}`

/** Высоты в рисунке живота: дно и место, куда доходит полный живот. Чуть выше плеч: уровень заходит в горлышко, и чертам просторнее. */
const FLOOR = GUT.floor, CEIL = GUT.ceil - 36, TALL = GUT.height
export class Hud {
  readonly el: HTMLElement
  readonly bellyEl: HTMLElement
  readonly orderEl: HTMLElement
  readonly bellEl: HTMLButtonElement
  private readonly roadEl: HTMLElement
  private readonly traysEl: HTMLElement
  private readonly undoEl: HTMLButtonElement
  private readonly speedEl: HTMLButtonElement
  private readonly crumbsEl: HTMLElement
  /** Места под здания этого хода: пустые показывают, сколько ещё влезет. */
  readonly placesEl: HTMLElement
  private readonly noteEl: HTMLElement
  private readonly pics: Map<string, string>
  private readonly act: Actions
  private noteTimer = 0
  private wish: DishId | null = null
  private inside = 0
  constructor(root: HTMLElement, act: Actions, pics: Map<string, string>) {
    this.act = act; this.pics = pics
    // Числа живота подсказки обходят старательнее, чем само стекло.
    // Стойка сзади, за стеклом уровень по контуру внутренности, спереди стекло с бликами.
    const gut = h('div', { class: 'gut', 'data-keep': '2' }); gut.innerHTML = `<svg viewBox="0 0 ${GUT.width} ${GUT.height}"><defs><clipPath id="gut"><path d="${GUT.path}"/></clipPath>
<pattern id="stripes" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="30" height="30" fill="#f8d58a"/><rect width="15" height="30" fill="#f5a94a"/></pattern></defs>
<path d="${GUT.path}" fill="${GUT.tint}" fill-opacity=".72"/><g clip-path="url(#gut)"><rect class="plan" width="${GUT.width}" height="700" fill="url(#stripes)"/><g class="food"><image href="./ui/meal.webp" x="-90" y="-16" width="800" height="${Math.round((PROPS.meal[1] / PROPS.meal[0]) * 800)}"/></g><g class="lines"></g></g></svg>`
    this.bellyEl = h('div', { class: 'belly', role: 'img' }, prop('belly-stand'), gut, prop('belly-glass'), h('b', { class: 'now', 'data-keep': '3' }), h('b', { class: 'tag', 'data-keep': '5' }))
    this.orderEl = h('div', { class: 'order', hidden: true }); this.roadEl = h('div', { class: 'road', 'data-keep': '2' }); this.traysEl = h('div', { class: 'trays' })
    this.bellEl = h('button', { class: 'bell', type: 'button', 'data-keep': '3', onclick: () => act.ring() }, prop('bell-base'), h('i', { class: 'dome' }, prop('bell-dome')), h('span', null, 'К обеду'))
    const side = (name: IconName, label: string, go: () => void) => h('button', { class: 'round', type: 'button', 'aria-label': label, 'data-tip': 'left', onclick: go }, icon(name))
    this.undoEl = side('back', 'Вернуть здание на поднос', act.undo); this.speedEl = side('fast', 'Скорость показа', act.speed)
    const book = side('book', 'Поваренная книга', act.book), gear = side('gear', 'Пауза и настройки', act.menu)
    this.crumbsEl = h('div', { class: 'crumbs', 'data-keep': '1', hidden: true })
    this.placesEl = h('div', { class: 'places', 'data-keep': '1', hidden: true })
    this.noteEl = h('div', { class: 'note', role: 'status', 'data-keep': '4' })
    this.el = h('div', { class: 'hud' }, this.bellyEl, this.orderEl, this.roadEl, h('div', { class: 'table' }, h('div', { class: 'cloth' }), this.traysEl, this.crumbsEl, this.placesEl, this.bellEl), h('div', { class: 'side' }, this.undoEl, book, gear, this.speedEl), this.noteEl)
    root.prepend(this.el)
    for (const b of [this.undoEl, book, gear]) tip(b, () => ({ title: b.getAttribute('aria-label')! }), 140, true)
    tip(this.speedEl, () => ({ title: 'Скорость показа', text: this.speedEl.classList.contains('on') ? 'Сейчас быстрая.' : 'Сейчас обычная.' }), 140, true)
    tip(this.bellyEl, () => ({ title: 'Живот', text: 'Красная черта показывает голод: столько нужно зверю на каждый обед. После обеда эта сытость уходит из живота.\nПолосы показывают, что добавит этот обед.' }))
    tip(this.orderEl, () => { const d = DISHES.find((x) => x.id === this.wish); return d ? { title: d.name, body: () => h('div', { class: 'recipe' }, d.needs.flatMap((id, i) => [i ? h('span', null, '+') : null, productPic(id), h('span', null, productOf(id).name.toLowerCase())])) } : null })
    tip(this.crumbsEl, () => ({ title: 'Крошки', text: `Каждое съеденное блюдо роняет крошку.\nЗа ${RUNS[0]!.rules.extra} крошки можно взять ещё одно здание в тот же ход.` }))
    tip(this.placesEl, () => ({ title: 'Места для зданий', text: `В этот ход можно поставить ${homes(Number(this.placesEl.dataset.all))}.${Number(this.placesEl.dataset.gift) ? '\nОдно место добавила Скатерть.' : ''}${this.placesEl.querySelector('.more') ? '\nКрошек хватает ещё на одно.' : ''}` }))
    tip(this.roadEl, () => ({ title: 'Дорога до ворот', text: `Колпак это ход, костёр это раунд. В воротах Обжора застрянет.${this.holeEl() ? '\nКрасный колпак: без новых построек он съест в этот ход столько кварталов. Повозка вместо числа означает, что он её догонит.' : ''}` }))
  }

  /** Живот: сколько лежит, что обещает этот обед, черты голода. seconds: за сколько уровень доедет. */
  belly(now: number, after: number, hunger: number, o: { caught?: boolean; seconds?: number } = {}) {
    const top = Math.max(hunger * 1.55, after * 1.08, now * 1.08, 6), y = (v: number) => FLOOR - (FLOOR - CEIL) * Math.max(0, Math.min(1, v / top)), move = (sel: string, v: number) => { const r = this.bellyEl.querySelector<SVGElement>(sel)!; r.style.transition = `transform ${(o.seconds ?? 0.35) / tempo()}s ease-in-out`; r.style.transform = `translateY(${y(v)}px)` }
    move('.food', now); move('.plan', Math.max(now, after))
    // Вторая и третья черта появляются, только когда сытости уже хватает на столько обедов: пустой пунктир ничего не говорит.
    const marks = Array.from({ length: Math.max(1, Math.min(6, Math.floor(Math.max(now, after) / hunger))) }, (_, i) => (i + 1) * hunger)
    this.bellyEl.querySelector('.lines')!.innerHTML = marks.map((m, i) => `<path d="M0 ${y(m)} H${GUT.width}" stroke="#c8321f" stroke-width="${i ? 8 : 12}" ${i ? 'stroke-dasharray="26 16"' : ''} opacity="${i ? 0.75 : 1}"/>`).join('')
    const n = this.bellyEl.querySelector<HTMLElement>('.now')!, tag = this.bellyEl.querySelector<HTMLElement>('.tag')!, pc = (v: number) => `${(v / TALL) * 100}%`
    // Обед переварен: пока вычтенное летит из живота, остаток спрятан, иначе два числа ложатся друг на друга.
    if (now < this.inside) n.animate([{ opacity: 0 }, { opacity: 0, offset: 0.9 }, { opacity: 1 }], { duration: 1000 / tempo() }); this.inside = now
    n.textContent = now > 0 ? String(now) : ''; n.style.top = pc(Math.min(FLOOR - 62, (y(now) + FLOOR) / 2)); tag.replaceChildren(icon('hunger'), String(hunger), h('small', null, 'на обед')); tag.style.top = pc(y(hunger))
    for (const e of this.bellyEl.querySelectorAll('.more')) e.remove()
    // Подписана только верхняя черта: на сколько обедов хватит всего. Подписи у каждой слипались бы с биркой голода.
    const last = marks.length; if (last > 1) this.bellyEl.append(h('b', { class: 'more', style: { top: pc(y(marks.at(-1)!)) } }, `на ${last} ${plural(last, 'обед', 'обеда', 'обедов')}`))
    this.bellyEl.classList.toggle('short', after < hunger); this.bellyEl.classList.toggle('danger', !!o.caught)
    this.bellyEl.setAttribute('aria-label', `В животе ${now}, голод ${hunger} на каждый обед, после обеда будет ${after}`)
  }
  bellyPoint() { const r = this.bellyEl.getBoundingClientRect(); return { x: r.x + r.width * 0.64, y: r.y + r.height * 0.66 } }

  /** Полоса раундов: тарелка всегда ход, костёр всегда раунд. Погасший костёр пройден. */
  road(s: State, playing = false) {
    const run = RUNS.find((r) => r.id === s.run)!, camp = s.phase === 'camp'
    this.roadEl.replaceChildren(...run.rounds.flatMap((r, i): Node[] => i !== s.round ? [h('span', { class: `camp ${i < s.round ? 'past' : ''}` }, icon(i < s.round ? 'ash' : 'fire'))] : [h('div', { class: 'round-now' }, h('b', null, `Раунд ${i + 1}`), h('div', { class: 'turns' }, r.turns.map((_, t) => h('span', { class: !camp && t === s.turn ? 'now' : '' }, icon(!camp && t < s.turn ? 'plate' : !camp && t === s.turn ? (playing ? 'plate' : 'clocheNow') : 'cloche')))))]), h('span', { class: 'gates' }, icon('gate')))
  }
  /** Красный колпак: в этот ход одного квартала не хватит. Число говорит, сколько съест; повозка вместо числа значит, что он её догонит. */
  holes(turn: number, ahead: readonly number[]) {
    this.roadEl.querySelectorAll<HTMLElement>('.turns>span').forEach((el, t) => {
      const n = t > turn ? ahead[t - turn] : 1, bad = n === undefined ? false : n !== 1; if (el.classList.contains('hole') === bad && (!bad || el.dataset.n === String(n))) return
      el.classList.toggle('hole', bad); el.dataset.n = String(n); if (t > turn) el.replaceChildren(icon(bad ? 'clocheBad' : 'cloche'), ...(bad ? [h('b', { class: n ? '' : 'caught' }, n ? String(n) : icon('wagon'))] : []))
    })
  }
  holeEl() { return this.roadEl.querySelector('.turns .hole') }
  order(dish: DishId | null, known: boolean) {
    this.wish = dish; this.orderEl.hidden = !dish; if (dish) this.orderEl.replaceChildren(h('span', { class: 'cloud' }, h('i', null, dishPic(dish, true)))); this.orderEl.classList.toggle('unknown', !known)
  }

  /** Подносы. dealt: что лежало в начале хода, чтобы закрытый поднос не спутать с пустым. */
  trays(s: State, dealt: readonly (BuildingId | null)[], hand: number | null, marks: { fresh: ReadonlySet<BuildingId>; better: ReadonlySet<BuildingId>; price?: { cost: number; enough: boolean } | null }) {
    // Обычные постройки кончились, но здание можно купить за крошки: на подносе висит ценник.
    // Ленты молчат, пока здание в руке: выбор сделан, а подсказке под кварталом нужно место.
    const price = marks.price ?? null, rest = !s.builds && !price?.enough
    this.traysEl.replaceChildren(...dealt.map((was, i): HTMLElement => {
      const kind = s.phase === 'build' ? s.trays[i] ?? null : null, b = kind ? buildingOf(kind) : null, grow = b?.effects.find((e) => e.when === 'turn' && e.who === 'self'), n = (grow && 'satiety' in grow.give ? grow.give.satiety : 0) + (b?.product ? helped(b.product, s.tools) : 0)
      if (!b) return h('div', { class: `tray ${was && s.phase === 'build' ? 'taken' : 'shut'}` }, prop(was && s.phase === 'build' ? 'tray-open' : 'tray-shut'))
      const el = h('button', { class: `tray ${hand === i ? 'held' : ''} ${rest ? 'rest' : ''}`, type: 'button', 'data-tray': i, 'data-keep': hand === null ? '2' : null, 'aria-pressed': String(hand === i), 'aria-disabled': rest ? 'true' : null, onpointerdown: (e: PointerEvent) => { if (e.button === 0) this.act.grab(i) }, onpointerenter: () => this.act.peek(i), onpointerleave: () => this.act.peek(null) },
        prop('tray-open'), h('img', { src: this.pics.get(kind!) ?? '', alt: '', draggable: 'false' }), hand === null && (marks.fresh.has(kind!) ? h('em', null, 'Новое здание') : marks.better.has(kind!) && h('em', { class: 'better' }, 'Улучшение')), price && h('span', { class: `price ${price.enough ? '' : 'poor'}` }, icon('crumb'), String(price.cost)),
        h('span', { class: 'label' }, h('b', null, b.name), h('span', null, b.product ? [String(b.satiety), leg(), arrow(n)] : scheme(kind!))))
      // Имя и числа уже на подносе, прибавки на табличках. Мышь задержалась: говорим словами, что здание делает.
      tip(el, () => (hand === null ? { text: does(kind!) + (this.act.idle(i) ? '\nСейчас никому не поможет.' : '') } : null), REST, true); return el
    }))
  }
  /**
   * За ход можно поставить несколько зданий: между подносами и звонком лежит по месту на каждое, поставленное занимает своё.
   * all: сколько мест без крошек, ноль прячет их вовсе. gift: сколько последних из них добавила Скатерть. extra: крошек хватает ещё на одно, для него открывается отдельное место.
   */
  places(all: number, put: readonly BuildingId[], gift: number, extra: boolean) {
    const n = Math.max(all, put.length) + (extra ? 1 : 0), given = (i: number) => i < all && i >= all - gift; this.placesEl.hidden = !all; this.placesEl.dataset.all = String(all); this.placesEl.dataset.gift = String(gift)
    this.placesEl.setAttribute('aria-label', `Зданий за ход: ${put.length} из ${n}`)
    this.placesEl.replaceChildren(...Array.from({ length: n }, (_, i) => h('span', { class: i >= all ? 'more' : given(i) ? 'given' : '' }, put[i] ? h('img', { src: this.pics.get(put[i]!) ?? '', alt: '' }) : i >= all ? icon('crumb') : given(i) ? toolPic('cloth') : null)))
  }
  trayEl(i: number) { return this.traysEl.children[i] as HTMLElement | undefined }
  /** Счётчик крошек слева от подносов. */
  crumbs(open: boolean, n: number) { this.crumbsEl.hidden = !open; this.crumbsEl.setAttribute('aria-label', `Крошки: ${n}`); this.crumbsEl.replaceChildren(icon('crumb'), String(n)) }
  /** Куда падают крошки и откуда улетают. null: счётчика ещё нет. */
  crumbsPoint(): { x: number; y: number } | null { const r = this.crumbsEl.querySelector('.ico')?.getBoundingClientRect(); return r?.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null }
  tools(list: readonly string[]) { let el = this.el.querySelector('.hooks'); if (!el) this.el.append(el = h('div', { class: 'hooks' })); el.replaceChildren(...list.map((t) => { const s = h('span', { 'data-tool': t }, toolPic(t)); tip(s, () => ({ title: toolOf(t).name, text: toolOf(t).does })); return s })) }
  // Пока идёт показ, звонок спит, и подсказка о скорости может встать на него.
  bell(o: { on: boolean; ready: boolean; danger: boolean }) { this.bellEl.disabled = !o.on; this.bellEl.toggleAttribute('data-keep', o.on); if (o.on) this.bellEl.dataset.keep = '3'; this.bellEl.classList.toggle('ready', o.ready && o.on); this.bellEl.classList.toggle('danger', o.danger && o.on) }
  undo(on: boolean) { this.undoEl.disabled = !on }
  speed(open: boolean, fast: boolean) { this.speedEl.hidden = !open; this.speedEl.replaceChildren(icon(fast ? 'fast' : 'slow')); this.speedEl.classList.toggle('on', fast) }
  /** Короткая строка над столом: чем грозит обед или почему нельзя. */
  note(text: string | null, kind: 'bad' | 'warn' | 'plain' = 'plain', ms = 0) { clearTimeout(this.noteTimer); this.noteEl.textContent = text ?? ''; this.noteEl.className = `note ${text ? 'on' : ''} ${kind}`; if (ms) this.noteTimer = window.setTimeout(() => this.note(null), ms) }
}
