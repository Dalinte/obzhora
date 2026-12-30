// Таблички над кварталами, числа над домами и дикими продуктами, счёт обеда и летящие числа.
import { Vector3 } from 'three'
import { tempo } from '../app/settings.ts'
import { buildingOf } from '../core/rules.ts'
import type { Block, Count, DishId, Forecast, Hint, Uid } from '../core/types.ts'
import { DISHES, RUNS, TOOLS } from '../content/index.ts'
import type { Field } from '../scene/field.ts'
import type { Stage } from '../scene/stage.ts'
import { h, plural } from './dom.ts'
import { arrow, leg, REST, scheme } from './hud.ts'
import { dishPic, icon, medal, productPic, toolPic } from './icons.ts'
import { hideTip, showTip } from './tip.ts'
import { around, placeOf, type Place } from './place.ts'
import { does } from './words.ts'

export interface SignsView { blocks: readonly Block[]; forecast: Forecast; known: readonly DishId[]; hints: ReadonlyMap<Uid, Hint> | null; over: Uid | null; quiet: boolean; /** Заказанное блюдо: на табличке, где оно выйдет, стоит подарок. */ order?: DishId | null; /** Номер города: со второго не пишем число у растения, которое ещё не выросло. */ run?: number }
/** tile лежит поверх самого квартала: его не видно, но подсказки обходят и его. */
interface Sign { el: HTMLElement; wild: HTMLElement; tile: HTMLElement; houses: Map<Uid, HTMLElement> }
export const dishName = (id: DishId) => DISHES.find((d) => d.id === id)?.name ?? id

/** Прибавка поверх блюда говорит, от чего она: рядом с «+5» стоит солонка. */
const spice = () => TOOLS.filter((t) => t.effects.some((e) => 'flat' in e.give)).map((t) => h('i', null, toolPic(t.id)))
/** Счёт квартала по слагаемым: яблоки 10 + хлеб 5 = 15, ×2 = 30. */
export function sumLine(c: Count) {
  return h('div', { class: 'sum' }, c.parts.flatMap((p, i) => [i ? h('span', null, '+') : null, h('b', null, h('i', null, productPic(p.product)), String(p.satiety))]), c.mult > 1 && [h('span', null, '='), h('b', null, String(c.sum)), medal(c.mult)], c.flat > 0 && h('b', { class: 'plus' }, spice(), `+${c.flat}`), h('span', null, '='), h('b', { class: 'total' }, String(c.satiety), leg()))
}

/** Сколько из прибавки достанется другим кварталам: печь греет соседей, а накормленный зверь не тронет сыр. */
export const spill = (now: Forecast, hint: Hint) => { const of = (f: Forecast) => f.plates.find((p) => p.block === hint.block)?.satiety ?? 0; return hint.gain - (of(hint.after) - of(now)) }

/** Столько миллисекунд настоящего времени итог квартала стоит на табличке счёта, прежде чем улететь в живот. Нужно не меньше 450, запас уходит на кадры, пока число рисуется. */
const READ = 500

export class Signs {
  readonly el = h('div', { class: 'signs' })
  /** Игрок щёлкнул по табличке: она говорит о своём квартале. */
  onPick: (id: Uid) => void = () => {}
  onOver: (id: Uid | null) => void = () => {}
  /** Рассказываем о зданиях этого квартала. null: рассказ кончился. */
  onAbout: (id: Uid | null) => void = () => {}
  /** Игрок раскрыл счёт, в котором есть что складывать. */
  onTold: () => void = () => {}
  /** Морда зверя: её не видно, но подсказки обходят и её. Углы в клетках сцены. */
  private readonly face = h('div', { class: 'tile', 'data-keep': '9' })
  private readonly corners = [new Vector3(-3.1, 2.3, 0.4), new Vector3(-1, -0.6, 0.4)] as const
  private readonly list = new Map<Uid, Sign>()
  private view: SignsView | null = null
  /** Чей счёт сейчас раскрыт. */
  private told: Uid | null = null
  private readonly stage: Stage
  private readonly field: Field
  constructor(root: HTMLElement, stage: Stage, field: Field) { this.stage = stage; this.field = field; this.el.append(this.face); root.prepend(this.el); stage.onFrame(() => this.place()) }

  update(v: SignsView) {
    this.view = v
    // Числа изменились: раскрытый счёт уже неправда. Он вернётся, когда мышь шевельнётся.
    if (this.told !== null) { this.told = null; hideTip() }
    hideTip(this)
    for (const [id, s] of this.list) if (!v.blocks.some((b) => b.id === id)) { this.kill(id, s) }
    const over = v.over !== null ? v.hints?.get(v.over) ?? null : null, plates = (over?.after ?? v.forecast).plates, stepsNow = (over?.after ?? v.forecast).steps
    v.blocks.forEach((b) => {
      let s = this.list.get(b.id)
      if (!s) {
        s = { el: h('div', { class: 'sign', 'data-keep': '2', 'data-block': b.id }), wild: h('div', { class: 'pill wild', 'data-keep': '1' }), tile: h('div', { class: 'tile', 'data-keep': '2' }), houses: new Map() }
        s.el.addEventListener('pointerenter', () => this.onOver(b.id)); s.el.addEventListener('pointermove', () => { if (!this.view?.hints && !this.view?.quiet && this.told !== b.id) { this.told = b.id; this.explain(b.id) } }); s.el.addEventListener('pointerleave', () => { this.told = null; this.onOver(null); hideTip(s!.el) }); s.el.addEventListener('click', () => this.onPick(b.id))
        this.list.set(b.id, s); this.el.append(s.tile, s.el, s.wild)
      }
      const p = plates.find((q) => q.block === b.id), hint = v.hints?.get(b.id), hand = !!v.hints && !over, step = (house: Uid | null) => stepsNow.find((x) => x.block === b.id && x.house === house)?.satiety ?? 0
      const dish = hand && hint ? hint.dish : p?.dish ?? null, mult = hand && hint ? hint.after.plates.find((q) => q.block === b.id)?.mult ?? 1 : p?.mult ?? 1
      s.el.className = `sign ${hand ? (hint ? (hint.gain > 0 ? 'gain' : 'gain zero') : 'idle') : p?.never && !v.quiet ? 'idle' : ''} ${dish && !(hand && hint && hint.gain <= 0) ? 'tasty' : ''} ${v.over === b.id ? 'over' : ''} ${hint?.upgrade && hand && hint.gain > 0 ? 'better' : ''}`
      // Дом в руке: на табличке прибавка всей ленты. Курсор над участком: у каждого квартала видно, сколько из неё досталось ему.
      const was = v.forecast.plates.find((q) => q.block === b.id)?.satiety ?? 0, delta = over && p && !p.never ? p.satiety - was : 0, wide = hand && hint && spill(v.forecast, hint) !== 0, later = !hand && !delta && p && p.now !== p.satiety && !v.quiet
      s.el.replaceChildren(...[delta !== 0 && h('em', { class: delta < 0 ? 'less' : v.over === b.id ? '' : 'also' }, delta > 0 ? `+${delta}` : `−${-delta}`), dish && h('span', { class: `plate x${mult}` }, h('i', null, dishPic(dish, v.known.includes(dish) || dish === v.order)), medal(mult)), dish && dish === v.order && !p?.never && h('span', { class: 'wish' }, icon('gift')), hand && hint?.upgrade && !dish && h('span', { class: 'plate up' }, icon('upgrade')), h('span', { class: 'n' }, later && h('small', null, String(p.now)), hand && hint ? (hint.gain < 0 ? `−${-hint.gain}` : `+${hint.gain}`) : String(p?.satiety ?? 0), leg(), wide && h('span', { class: 'cells' }, [0, 1, 2, 3].map(() => h('i', { class: 'on' }))))].filter((x): x is HTMLElement => !!x))
      s.wild.replaceChildren(String(b.wild.satiety), leg(), ...[arrow(step(null))].filter((x) => x !== null))
      // В пустом квартале одно слагаемое, и оно уже стоит на табличке.
      s.wild.hidden = !step(null) && ((v.run ?? 1) > 1 && b.wild.satiety <= RUNS[0]!.rules.wild || !b.plots.some((x) => x && buildingOf(x.kind).product) && b.wild.satiety === (p?.satiety ?? b.wild.satiety))
      const live = new Set(b.plots.flatMap((x) => (x ? [x.id] : [])))
      for (const [id, el] of s.houses) if (!live.has(id)) { el.remove(); s.houses.delete(id) }
      for (const [plot, x] of b.plots.entries()) if (x) {
        let el = s.houses.get(x.id); if (!el) { s.houses.set(x.id, el = h('div', { class: 'pill', 'data-keep': '1' })); this.el.append(el) }
        // Число правого из двух зданий стоит внутри плитки, на траве перед ним. Места там мало: слово «рядом» и звёзды не пишем, уровень видно на самом здании.
        el.classList.toggle('inside', plot > 0)
        el.replaceChildren(...(buildingOf(x.kind).product ? [String(x.satiety), leg(), arrow(step(x.id))] : [scheme(x.kind, x.level)]).filter((q): q is HTMLElement => q !== null), ...(x.level > 1 ? [h('sup', null, Array.from({ length: x.level - 1 }, () => icon('star')))] : []))
      }
    })
    this.el.classList.toggle('quiet', v.quiet); this.el.classList.toggle('aim', !!v.hints); this.place()
  }
  /** Число над домом или диким продуктом выросло прямо на глазах. */
  set(block: Uid, house: Uid | null, now: number) { const s = this.list.get(block), el = house === null ? s?.wild : s?.houses.get(house); if (!el?.firstChild) return; el.firstChild.textContent = String(now); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }
  signEl(id: Uid) { return this.list.get(id)?.el ?? null }
  pillEl(block: Uid, house: Uid | null) { const s = this.list.get(block); return (house === null ? s?.wild : s?.houses.get(house)) ?? null }
  remove(id: Uid) { const s = this.list.get(id); if (s) this.kill(id, s) }
  private kill(id: Uid, s: Sign) { s.el.remove(); s.wild.remove(); s.tile.remove(); for (const e of s.houses.values()) e.remove(); this.list.delete(id) }
  private explain(id: Uid) { const p = this.view?.forecast.plates.find((q) => q.block === id), el = this.signEl(id), at = placeOf(el, 'bottom'); if (!p || !el || !at) return; if (p.parts.length > 1) this.onTold(); const name = p.dish && (this.view!.known.includes(p.dish) || p.dish === this.view!.order) ? dishName(p.dish) : p.dish ? 'Незнакомое блюдо' : undefined; showTip({ title: name, body: () => sumLine(p), foot: p.now !== p.satiety ? `Сейчас ${p.now}. Столько будет через ${p.dinners} ${plural(p.dinners, 'ход', 'хода', 'ходов')}, если съедать по кварталу за обед.` : undefined }, at, el) }
  /** Квартал, над которым стоит мышь, и часы до рассказа о нём. */
  private near: Uid | null = null
  private wait = 0
  /** Мышь над кварталом, рука пуста: если задержится, расскажем, что делают его здания. */
  about(id: Uid | null) {
    if (this.near === id) return
    clearTimeout(this.wait); this.near = id; hideTip(this); this.onAbout(null); if (id === null) return
    this.wait = window.setTimeout(() => {
      const v = this.view, homes = v?.blocks.find((b) => b.id === id)?.plots.filter((x) => x !== null) ?? [], at = this.column(id); if (!v || v.quiet || v.hints || !homes.length || !at) return
      showTip({ body: () => h('div', { class: 'about' }, homes.map((x) => h('p', null, h('b', null, buildingOf(x.kind).name, x.level > 1 && Array.from({ length: x.level - 1 }, () => icon('star')), '. '), does(x.kind, x.level)))) }, at, this); this.onAbout(id)
    }, REST)
  }
  private put(el: HTMLElement, p: Vector3 | null) { if (!p) { el.style.visibility = 'hidden'; return } const at = this.stage.project(p); el.style.visibility = ''
    // Именно translate, а не transform: рост при наведении (scale) тогда не умножает сдвиг, и табличка не убегает из-под мыши.
    el.style.translate = `calc(${at.x.toFixed(1)}px - 50%) calc(${at.y.toFixed(1)}px - ${el.classList.contains('sign') ? 100 : 50}%)` }
  tile(id: Uid): Place | null { return placeOf(this.list.get(id)?.tile, 'bottom') }
  /** Квартал вместе с табличкой: сюда показывают подсказки. */
  column(id: Uid): Place | null { const s = this.list.get(id); return s ? around([placeOf(s.el), placeOf(s.tile)], 'bottom') : null }
  private place() {
    const a = this.stage.project(this.corners[0]), b = this.stage.project(this.corners[1]), left = Math.max(0, a.x); Object.assign(this.face.style, { left: `${left}px`, top: `${a.y}px`, width: `${Math.max(0, b.x - left)}px`, height: `${b.y - a.y}px` })
    for (const [id, s] of this.list) { const box = this.field.box(id); s.tile.hidden = !box; if (box) Object.assign(s.tile.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` }); this.put(s.el, this.field.point(id, 'sign')); this.put(s.wild, this.field.point(id, 'wild')); for (const [house, el] of s.houses) this.put(el, this.field.point(id, house)) }
  }

  // ── показ ──
  private box: HTMLElement | null = null
  /** Показ оборвался: счёт у пасти и летящие числа убираем. */
  clear() { this.box = null; for (const e of this.el.querySelectorAll('.counter,.fly')) e.remove() }
  /** Большая табличка счёта у пасти: слагаемые появляются по одному. На экран она выходит вместе с первым: пустой её не видно. */
  counter(at: { x: number; y: number }) { this.box?.remove(); this.box = h('div', { class: 'counter', 'data-keep': '3', style: { left: `${at.x}px`, top: `${at.y}px` } }, h('div', { class: 'row' }), h('div', { class: 'big' })) }
  /** Когда на табличке счёта появилось последнее число, по настоящим часам. */
  private saidAt = 0
  private say(n: number | string) { this.saidAt = performance.now(); const big = this.box?.querySelector('.big'); if (!big) return; if (!this.box!.isConnected) this.el.append(this.box!); big.replaceChildren(String(n), leg()); big.classList.remove('bump'); void (big as HTMLElement).offsetWidth; big.classList.add('bump') }
  part(product: string, n: number, sum: number) { const row = this.box?.querySelector('.row'); row?.append(...(row.childElementCount ? [h('span', null, '+')] : []), h('b', { class: 'pop' }, h('i', null, productPic(product)), String(n))); this.say(sum) }
  times(dish: DishId, known: boolean, mult: number, sum: number) { this.box?.querySelector('.row')?.append(h('b', { class: 'pop' }, h('i', null, dishPic(dish, known)), medal(mult))); this.box?.classList.add('tasty'); this.say(sum) }
  flat(n: number, sum: number) { this.box?.querySelector('.row')?.append(h('b', { class: 'pop plus' }, spice(), `+${n}`)); this.say(sum) }
  /** Итог улетает в живот. */
  async toBelly(to: { x: number; y: number }, n: number, seconds: number) { const b = this.box; if (!b) return; if (!b.isConnected) this.el.append(b); this.box = null
    // На «Быстрой» последнее число не успевали прочесть: готовый итог висит хотя бы READ, потом улетает. Ускоренные проверки (?rush) не ждём.
    const left = tempo() > 3 ? 0 : READ - (performance.now() - this.saidAt); if (left > 0) await new Promise((ok) => setTimeout(ok, left))
    const r = b.querySelector('.big')!.getBoundingClientRect(); b.classList.add('gone'); setTimeout(() => b.remove(), 200); await this.fly({ x: r.x + r.width / 2, y: r.y + r.height / 2 }, to, [String(n), leg()], 'sat', seconds) }
  fly(from: { x: number; y: number }, to: { x: number; y: number }, kids: (Node | string)[], cls = '', seconds = 0.6): Promise<void> {
    const el = h('div', { class: `fly ${cls}` }, ...kids); this.el.append(el); const mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - 60 }, t = (p: { x: number; y: number }, s: number) => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${s})`
    return el.animate([{ transform: t(from, 1.15) }, { transform: t(mid, 1.25), offset: 0.45 }, { transform: t(to, 0.8) }], { duration: (seconds * 1000) / tempo(), easing: 'ease-in-out' }).finished.then(() => el.remove(), () => el.remove())
  }
  center(el: Element | null): { x: number; y: number } | null { if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null }
}
