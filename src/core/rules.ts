// Правила над лентой: счёт квартала, постройка, работа, обед. Чистые функции, меняют только переданную ленту.
// Состояния забега, случая и времени здесь нет: по ним же считают прогноз, боты и решатель уроков.
import { BUILDINGS, DISHES, PRODUCTS, TOOLS } from '../content/index.ts'
import type { Block, BuildingId, Count, Dish, DishId, Effect, House, Only, Part, Plate, Rules, Source, Step, ToolId, Uid } from './types.ts'

const index = <T extends { id: string }>(list: readonly T[]) => { const m = new Map(list.map((x) => [x.id, x])); return (id: string): T => { const x = m.get(id); if (!x) throw new Error(`Нет в содержимом: ${id}`); return x } }
export const buildingOf = index(BUILDINGS), dishOf = index(DISHES), toolOf = index(TOOLS), productOf = index(PRODUCTS)

/** От чего зависит счёт, кроме самой ленты. */
export interface Scales { rules: Rules; tools: readonly ToolId[]; order: DishId | null }
/** Одна прибавка: кто дал, какому кварталу, дому или дикому продукту, сколько. */
export interface Gain { by: Source; block: Block; house: House | null; satiety: number }

export const copy = (blocks: readonly Block[]): Block[] => blocks.map((b) => ({ ...b, wild: { ...b.wild }, plots: b.plots.map((h) => h && { ...h }), extra: b.extra.length ? b.extra.map((p) => ({ ...p })) : [] }))
const satietyOf = (e: Effect) => ('satiety' in e.give && !('product' in e.give) ? e.give.satiety : 0)
const has = (b: Block, product: string) => b.wild.product === product || b.plots.some((h) => h && buildingOf(h.kind).product === product) || b.extra.some((p) => p.product === product)

// ───────── Блюдо и счёт ─────────

/** Каким блюдом подаётся квартал: больший множитель, при равенстве заказанное, иначе то, что выше в таблице. */
export function serve(b: Block, order: DishId | null = null): Dish | null {
  let top: Dish | null = null
  for (const d of DISHES) if ((!top || d.mult > top.mult || (d.mult === top.mult && d.id === order)) && d.needs.every((n) => has(b, n))) top = d
  return top
}
export function count(b: Block, s: Scales): Count {
  const parts: Part[] = [{ product: b.wild.product, house: null, satiety: b.wild.satiety }]
  for (const h of b.plots) if (h) { const product = buildingOf(h.kind).product; if (product) parts.push({ product, house: h.id, satiety: h.satiety }) }
  for (const p of b.extra) parts.push({ product: p.product, house: null, satiety: p.satiety })
  const sum = parts.reduce((n, p) => n + p.satiety, 0), d = serve(b, s.order)
  if (!d) return { parts, sum, dish: null, mult: 1, flat: 0, satiety: sum }
  let flat = 0
  for (const t of s.tools) for (const e of toolOf(t).effects) if (e.when === 'always' && 'flat' in e.give && d.needs.length >= (e.only?.size ?? 0)) flat += e.give.flat
  const mult = d.mult + b.mult
  return { parts, sum, dish: d.id, mult, flat, satiety: sum * mult + flat }
}

// ───────── Прибавки ─────────

function* chosen(b: Block, only: Only | undefined): Iterable<House | null> {
  if (only?.wild) yield null
  if (only?.products) for (const h of b.plots) if (h && only.products.includes(buildingOf(h.kind).product ?? '')) yield h
}
function* targets(blocks: readonly Block[], i: number, e: Effect): Iterable<number> {
  if (e.who === 'block') yield i
  else if (e.who === 'next') { if (blocks[i + 1]) yield i + 1 }
  else if (e.who === 'around') { for (const j of [i - 1, i, i + 1]) if (blocks[j]) yield j }
  else if (e.who === 'city') yield* blocks.keys()
}
/** Кварталы, до которых здание из квартала i дотягивается: свой и соседние, следующий или весь город. Кто заботится только о себе, не дотягивается никуда. */
export const reach = (blocks: readonly Block[], i: number, kind: BuildingId): number[] => [...new Set(buildingOf(kind).effects.flatMap((e) => (e.who === 'self' ? [] : [...targets(blocks, i, e)])))]
const apart = (blocks: readonly Block[], i: number, h: House, e: Effect, n: number): Gain[] => {
  const by = { house: h.id }, satiety = satietyOf(e) * n
  if (e.who === 'self') return [{ by, block: blocks[i]!, house: h, satiety }]
  return [...targets(blocks, i, e)].flatMap((j) => [...chosen(blocks[j]!, e.only)].map((house) => ({ by, block: blocks[j]!, house, satiety })))
}
/** Все прибавки одному числу складываются, и только потом оно не падает ниже минимума. Возвращает, на сколько числа изменились. */
function settle(gains: readonly Gain[]): Map<House | Block, number> {
  const sums = new Map<House | Block, number>()
  for (const g of gains) { const at = g.house ?? g.block; sums.set(at, (sums.get(at) ?? 0) + g.satiety) }
  for (const [at, add] of sums) {
    const min = 'kind' in at ? buildingOf(at.kind).min ?? 0 : 0, box = 'kind' in at ? at : at.wild, next = Math.max(Math.min(min, box.satiety), box.satiety + add)
    sums.set(at, next - box.satiety)
  }
  return sums
}
const put = (gains: readonly Gain[]) => { for (const [at, add] of settle(gains)) if ('kind' in at) at.satiety += add; else at.wild.satiety += add }

/** Что прибавит ближайшая работа: дома от пасти к повозке, участки слева направо, потом приборы. Помощь одинаковых домов одному кварталу не складывается, действует самая сильная. */
export function working(blocks: readonly Block[], s: Scales): Gain[] {
  const own: Gain[] = [], best = new Map<string, { i: number; h: House; e: Effect; j: number }>()
  blocks.forEach((b, i) => { for (const h of b.plots) if (h) buildingOf(h.kind).effects.forEach((e, n) => {
    if (e.when !== 'turn') return
    if (e.who === 'self') { own.push(...apart(blocks, i, h, e, h.level)); return }
    for (const j of targets(blocks, i, e)) { const key = `${h.kind}|${n}|${j}`, was = best.get(key); if (!was || h.level > was.h.level) best.set(key, { i, h, e, j }) }
  }) })
  for (const { h, e, j } of best.values()) for (const house of chosen(blocks[j]!, e.only)) own.push({ by: { house: h.id }, block: blocks[j]!, house, satiety: satietyOf(e) * h.level })
  for (const t of s.tools) for (const e of toolOf(t).effects) if (e.when === 'turn') for (const b of blocks) for (const house of chosen(b, e.only)) own.push({ by: { tool: t }, block: b, house, satiety: satietyOf(e) })
  return own
}
export function work(blocks: Block[], s: Scales): Gain[] {
  const gains = working(blocks, s); put(gains)
  for (const b of blocks) for (const h of b.plots) if (h) h.stood++
  return gains
}
/** Стрелки рядом с числами: на сколько каждое изменится за ближайшую работу. */
export const steps = (blocks: readonly Block[], s: Scales): Step[] => {
  const owner = new Map<House, Uid>(); for (const b of blocks) for (const h of b.plots) if (h) owner.set(h, b.id)
  return [...settle(working(blocks, s))].filter(([, n]) => n).map(([at, satiety]) => ('kind' in at ? { block: owner.get(at)!, house: at.id, satiety } : { block: at.id, house: null, satiety }))
}

// ───────── Постройка ─────────

/** На какой участок квартала встанет здание: на такое же, иначе на первый свободный. */
export function spot(b: Block, kind: BuildingId, levels: number): { plot: number; upgrade: boolean } | null {
  const same = b.plots.findIndex((h) => h?.kind === kind)
  if (same >= 0) return b.plots[same]!.level < levels ? { plot: same, upgrade: true } : null
  const free = b.plots.indexOf(null)
  return free >= 0 ? { plot: free, upgrade: false } : null
}
/** Помощник, который срабатывает сразу, помогает каждому соседу один раз: и тем, кто уже стоит, и тем, кто встанет рядом потом. Это прибавка новичку от тех, кто его уже ждёт. */
const welcome = (blocks: readonly Block[], i: number, h: House): Gain[] => { const product = buildingOf(h.kind).product; return !product ? [] : [i - 1, i, i + 1].flatMap((j) => (blocks[j]?.plots ?? []).flatMap((n) => (n && n !== h ? buildingOf(n.kind).effects.filter((e) => e.when === 'build' && e.who === 'around' && e.only?.products?.includes(product)).map((e) => ({ by: { house: n.id }, block: blocks[i]!, house: h, satiety: satietyOf(e) * n.level })) : []))) }
export function build(blocks: Block[], i: number, plot: number, kind: BuildingId, id: Uid): { house: House; gains: Gain[] } {
  const b = blocks[i]!, k = buildingOf(kind), fresh = !b.plots[plot]; let house = b.plots[plot]
  if (house) { house.level++; house.satiety += k.satiety } else b.plots[plot] = house = { id, kind, level: 1, satiety: k.satiety, stood: 0 }
  const h = house, gains = [...k.effects.filter((e) => e.when === 'build').flatMap((e) => apart(blocks, i, h, e, 1)), ...(fresh ? welcome(blocks, i, h) : [])]
  put(gains)
  return { house, gains }
}

// ───────── Обед ─────────

/** Зверь съел квартал у пасти: счёт и прибавки «когда съедят». */
export function bite(blocks: Block[], s: Scales): { count: Count; gains: Gain[] } {
  const b = blocks[0]!, c = count(b, s), gains = b.plots.flatMap((h) => (h ? buildingOf(h.kind).effects.filter((e) => e.when === 'eaten').flatMap((e) => apart(blocks, 0, h, e, h.level)) : []))
  put(gains); blocks.shift()
  return { count: c, gains }
}
/** Обед целиком: зверь съедает хотя бы один квартал и ест, пока в животе меньше голода. */
export function dinner(blocks: Block[], belly: number, hunger: number, s: Scales) {
  const eaten: Count[] = []
  do { if (!blocks.length) return { eaten, belly, caught: true }; const { count: c } = bite(blocks, s); eaten.push(c); belly += c.satiety } while (belly < hunger)
  return { eaten, belly, caught: false }
}
/** Числа над кварталами: этот обед по правилам, потом по одному кварталу за ход, без новых построек. */
export function plan(start: readonly Block[], belly: number, hunger: number, s: Scales) {
  const blocks = copy(start), ids = blocks.map((b) => b.id), d = dinner(blocks, belly, hunger, s), plates: Omit<Plate, 'now' | 'never'>[] = d.eaten.map((c, i) => ({ ...c, block: ids[i]!, dinners: 0 }))
  for (let n = 1; blocks.length; n++) { work(blocks, s); plates.push({ ...bite(blocks, s).count, block: ids[plates.length]!, dinners: n }) }
  return { bites: ids.slice(0, d.eaten.length), belly: d.belly, caught: d.caught, plates, total: plates.reduce((n, p) => n + p.satiety, 0) }
}
