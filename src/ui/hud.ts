// Стол игрока: живот, полоса раундов, заказ, подносы, звонок и кнопки справа. Места взяты с макета docs/shots/screen.webp.
import { RUNS } from '../content/index.ts'
import { buildingOf, toolOf } from '../core/rules.ts'
import type { BuildingId, DishId, State } from '../core/types.ts'
import { tempo } from '../app/settings.ts'
import { h, plural } from './dom.ts'
import { dishPic, icon, type IconName, productPic, toolPic } from './icons.ts'
import { tip } from './tip.ts'

export interface Actions { grab(tray: number): void; peek(tray: number | null): void; ring(): void; undo(): void; book(): void; menu(): void; speed(): void; refresh(): void }
export const leg = () => icon('leg')

/** Стрелка рядом с числом: на сколько оно изменится за ход. */
export const arrow = (n: number) => (n ? h('i', { class: n > 0 ? 'up' : 'dn' }, String(Math.abs(n))) : null)
/** Помощник вместо своей сытости показывает, кому, сколько и где прибавит. Стрелка та же, что у чисел: растёт каждый ход. */
export function scheme(kind: BuildingId, level = 1): HTMLElement | null {
  const e = buildingOf(kind).effects[0]; if (!e || !('satiety' in e.give) || e.who === 'self') return null
  const n = e.give.satiety * (e.when === 'build' ? 1 : level), on = e.only?.products?.length ? e.only.products.map(productPic) : icon('wild')
  return h('span', { class: 'scheme' }, h('b', null, on), e.when === 'turn' ? arrow(n) : h('b', { class: 'plus' }, `+${n}`), h('span', null, { around: 'рядом', next: 'следующему', city: 'всем', block: 'тут', self: '', beast: '' }[e.who]))
}

/** Высоты в рисунке живота: дно и место, куда доходит полный живот. */
const FLOOR = 322, CEIL = 100
export class Hud {
  readonly el: HTMLElement
  readonly bellyEl: HTMLElement
  readonly orderEl: HTMLElement
  readonly bellEl: HTMLButtonElement
  private readonly roadEl: HTMLElement
  private readonly traysEl: HTMLElement
  private readonly undoEl: HTMLButtonElement
  private readonly speedEl: HTMLButtonElement
  private readonly crumbsEl: HTMLButtonElement
  private readonly noteEl: HTMLElement
  private readonly nightEl = h('div', { class: 'night' })
  private readonly pics: Map<string, string>
  private readonly act: Actions
  private noteTimer = 0
  constructor(root: HTMLElement, act: Actions, pics: Map<string, string>) {
    this.act = act; this.pics = pics
    this.bellyEl = h('div', { class: 'belly', 'data-keep': '3', role: 'img' }); this.bellyEl.innerHTML = `
<svg viewBox="0 0 300 360"><defs><clipPath id="gut"><path id="gutp" d="M176 22 h52 c-4 40 6 62 26 92 c30 46 26 118 -14 156 c-34 32 -84 34 -122 24 c-22 -6 -34 6 -36 28 l-2 14 h-44 l2 -30 c2 -22 12 -34 10 -58 c-6 -66 22 -112 78 -126 c36 -10 50 -44 50 -100z"/></clipPath>
<pattern id="stripes" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="16" height="16" fill="#f8d58a"/><rect width="8" height="16" fill="#f5a94a"/></pattern></defs>
<path d="M18 350 V26 H214 M18 60 L52 26 M214 26 v10" fill="none" stroke="#7a3f25" stroke-width="22" stroke-linejoin="round" stroke-linecap="round"/>
<use href="#gutp" fill="#dfeaf4" fill-opacity=".62"/><g clip-path="url(#gut)"><rect class="plan" x="0" width="300" y="0" height="400" fill="url(#stripes)"/><rect class="food" x="0" width="300" y="0" height="400" fill="#f08a24"/><g class="lines"></g></g>
<use href="#gutp" fill="none" stroke="#d58a5a" stroke-width="11"/><path d="M206 60 c0 34 6 54 24 82" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".7"/><rect x="166" y="8" width="72" height="24" rx="10" fill="#e7a06c"/></svg><b class="now"></b><b class="tag" data-keep="3"></b>`
    this.orderEl = h('div', { class: 'order', hidden: true }); this.roadEl = h('div', { class: 'road', 'data-keep': '2' }); this.traysEl = h('div', { class: 'trays' })
    this.bellEl = h('button', { class: 'bell', type: 'button', 'data-keep': '3', onclick: () => act.ring() }, h('i', { class: 'dome' }), h('span', null, 'К обеду'))
    const side = (name: IconName, label: string, go: () => void) => h('button', { class: 'round', type: 'button', 'aria-label': label, title: label, onclick: go }, icon(name))
    this.undoEl = side('back', 'Вернуть здание на поднос', act.undo); this.speedEl = side('fast', 'Скорость показа', act.speed)
    this.crumbsEl = h('button', { class: 'crumbs', type: 'button', hidden: true, onclick: () => act.refresh() })
    this.noteEl = h('div', { class: 'note', role: 'status' })
    this.el = h('div', { class: 'hud' }, this.nightEl, this.bellyEl, this.orderEl, this.roadEl, h('div', { class: 'table' }, h('div', { class: 'cloth' }), this.traysEl, this.crumbsEl, this.bellEl), h('div', { class: 'side' }, this.undoEl, side('book', 'Поваренная книга', act.book), side('gear', 'Настройки', act.menu), this.speedEl), this.noteEl)
    root.prepend(this.el)
    tip(this.bellyEl, () => ({ title: 'Живот', text: 'Красная черта показывает голод: столько зверю нужно на обед.\nПолосы показывают, что добавит этот обед.' }))
    tip(this.roadEl, () => ({ title: 'Дорога до ворот', text: `Колпак это ход, костёр это раунд. В воротах Обжора застрянет.${this.holeEl() ? '\nКрасный колпак: без новых построек он съест в этот ход столько кварталов. Повозка вместо числа означает, что он её догонит.' : ''}` }))
  }
  /** Вечер на привале: сцена темнеет, стол остаётся на месте. */
  night(on: boolean) { this.nightEl.classList.toggle('on', on) }

  /** Живот: сколько лежит, что обещает этот обед, черты голода. seconds: за сколько уровень доедет. */
  belly(now: number, after: number, hunger: number, o: { caught?: boolean; seconds?: number } = {}) {
    const top = Math.max(hunger * 1.55, after * 1.08, now * 1.08, 6), y = (v: number) => FLOOR - (FLOOR - CEIL) * Math.max(0, Math.min(1, v / top)), move = (sel: string, v: number) => { const r = this.bellyEl.querySelector<SVGElement>(sel)!; r.style.transition = `transform ${(o.seconds ?? 0.35) / tempo()}s ease-in-out`; r.style.transform = `translateY(${y(v)}px)` }
    move('.food', now); move('.plan', Math.max(now, after))
    // Вторая и третья черта появляются, только когда сытости уже хватает на столько обедов: пустой пунктир ничего не говорит.
    const marks = Array.from({ length: Math.max(1, Math.min(6, Math.floor(Math.max(now, after) / hunger))) }, (_, i) => (i + 1) * hunger)
    this.bellyEl.querySelector('.lines')!.innerHTML = marks.map((m, i) => `<path d="M0 ${y(m)} H300" stroke="#c8321f" stroke-width="${i ? 5 : 8}" ${i ? 'stroke-dasharray="16 10"' : ''} opacity="${i ? 0.75 : 1}"/>`).join('')
    const n = this.bellyEl.querySelector<HTMLElement>('.now')!, tag = this.bellyEl.querySelector<HTMLElement>('.tag')!, pc = (v: number) => `${(v / 360) * 100}%`
    n.textContent = now > 0 ? String(now) : ''; n.style.top = pc(Math.min(FLOOR - 46, (y(now) + FLOOR) / 2)); tag.replaceChildren(icon('hunger'), String(hunger)); tag.style.top = pc(y(hunger))
    for (const e of this.bellyEl.querySelectorAll('.more')) e.remove()
    for (const [i, m] of marks.entries()) if (i) this.bellyEl.append(h('b', { class: 'more', style: { top: pc(y(m)) } }, `${i + 1} ${plural(i + 1, 'обед', 'обеда', 'обедов')}`))
    this.bellyEl.classList.toggle('short', after < hunger); this.bellyEl.classList.toggle('danger', !!o.caught)
    this.bellyEl.setAttribute('aria-label', `В животе ${now}, голод ${hunger}, после обеда будет ${after}`)
  }
  bellyPoint() { const r = this.bellyEl.getBoundingClientRect(); return { x: r.x + r.width * 0.52, y: r.y + r.height * 0.6 } }

  /** Полоса раундов: тарелка всегда ход, костёр всегда раунд. Погасший костёр пройден. */
  road(s: State, playing = false) {
    const run = RUNS.find((r) => r.id === s.run)!, camp = s.phase === 'camp'
    this.roadEl.replaceChildren(...run.rounds.flatMap((r, i): Node[] => i !== s.round ? [h('span', { class: `camp ${i < s.round ? 'past' : ''}` }, icon(i < s.round ? 'ash' : 'fire'))] : [h('div', { class: 'round-now' }, h('b', null, `Раунд ${i + 1}`), h('div', { class: 'turns' }, r.turns.map((_, t) => h('span', { class: !camp && t === s.turn ? 'now' : '' }, icon(!camp && t < s.turn ? 'plate' : !camp && t === s.turn ? (playing ? 'plate' : 'clocheNow') : 'cloche')))))]), h('span', { class: 'gates' }, icon('gate')))
  }
  /** Красный колпак: в этот ход одного квартала не хватит. Число говорит, сколько съест; повозка вместо числа значит, что он её догонит. */
  holes(turn: number, ahead: readonly number[]) {
    this.roadEl.querySelectorAll<HTMLElement>('.turns>span').forEach((el, t) => {
      const n = t > turn ? ahead[t - turn] : 1, bad = n === undefined ? false : n !== 1; if (el.classList.contains('hole') === bad && (!bad || el.dataset.n === String(n))) return
      el.classList.toggle('hole', bad); el.dataset.n = String(n); if (t > turn) el.replaceChildren(icon(bad ? 'clocheBad' : 'cloche'), ...(bad ? [h('b', null, n ? String(n) : icon('wagon'))] : []))
    })
  }
  holeEl() { return this.roadEl.querySelector('.turns .hole') }
  order(dish: DishId | null, known: boolean) {
    this.orderEl.hidden = !dish; if (dish) this.orderEl.replaceChildren(h('span', { class: 'cloud' }, h('i', null, dishPic(dish, true))), h('u'), h('u')); this.orderEl.classList.toggle('unknown', !known)
  }

  /** Подносы. dealt: что лежало в начале хода, чтобы закрытый поднос не спутать с пустым. */
  trays(s: State, dealt: readonly (BuildingId | null)[], hand: number | null, marks: { fresh: ReadonlySet<BuildingId>; better: ReadonlySet<BuildingId> }) {
    this.traysEl.replaceChildren(...dealt.map((was, i) => {
      const kind = s.phase === 'build' ? s.trays[i] ?? null : null, b = kind ? buildingOf(kind) : null, grow = b?.effects.find((e) => e.when === 'turn' && e.who === 'self'), n = grow && 'satiety' in grow.give ? grow.give.satiety : 0
      if (!b) return h('div', { class: `tray ${was && s.phase === 'build' ? 'taken' : 'shut'}` }, h('i', { class: 'lid' }), h('i', { class: 'dish' }))
      return h('button', { class: `tray ${hand === i ? 'held' : ''} ${s.builds ? '' : 'rest'}`, type: 'button', 'data-tray': i, 'data-keep': hand === null ? '2' : null, 'aria-pressed': String(hand === i), 'aria-disabled': s.builds ? null : 'true', onpointerdown: (e: PointerEvent) => { if (e.button === 0) this.act.grab(i) }, onpointerenter: () => this.act.peek(i), onpointerleave: () => this.act.peek(null) },
        h('i', { class: 'lid' }), h('i', { class: 'dish' }), h('img', { src: this.pics.get(kind!) ?? '', alt: '', draggable: 'false' }), marks.fresh.has(kind!) ? h('em', null, 'Новое здание') : marks.better.has(kind!) && h('em', { class: 'better' }, 'Улучшение'),
        h('span', { class: 'label' }, h('b', null, b.name), h('span', null, b.product ? [String(b.satiety), leg(), arrow(n)] : scheme(kind!))))
    }))
  }
  trayEl(i: number) { return this.traysEl.children[i] as HTMLElement | undefined }
  crumbs(open: boolean, n: number, price: number) { this.crumbsEl.hidden = !open; this.crumbsEl.disabled = n < price; this.crumbsEl.replaceChildren(icon('crumb'), String(n), h('small', null, `Новые подносы: ${price}`)) }
  tools(list: readonly string[]) { let el = this.el.querySelector('.hooks'); if (!el) this.el.append(el = h('div', { class: 'hooks' })); el.replaceChildren(...list.map((t) => { const s = h('span', { 'data-tool': t }, toolPic(t)); tip(s, () => ({ title: toolOf(t).name, text: toolOf(t).does })); return s })) }
  bell(o: { on: boolean; ready: boolean; danger: boolean }) { this.bellEl.disabled = !o.on; this.bellEl.classList.toggle('ready', o.ready && o.on); this.bellEl.classList.toggle('danger', o.danger && o.on) }
  undo(on: boolean) { this.undoEl.disabled = !on }
  speed(open: boolean, fast: boolean) { this.speedEl.hidden = !open; this.speedEl.replaceChildren(icon(fast ? 'fast' : 'slow')); this.speedEl.classList.toggle('on', fast) }
  /** Короткая строка над столом: чем грозит обед или почему нельзя. */
  note(text: string | null, kind: 'bad' | 'warn' | 'plain' = 'plain', ms = 0) { clearTimeout(this.noteTimer); this.noteEl.textContent = text ?? ''; this.noteEl.className = `note ${text ? 'on' : ''} ${kind}`; if (ms) this.noteTimer = window.setTimeout(() => this.note(null), ms) }
}
