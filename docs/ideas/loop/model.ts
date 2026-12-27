// Модель правил для подбора чисел. В игру не идёт, настоящее ядро пишется в src/core по docs/GDD.md.
// Читает содержимое из src/content, поэтому цифры в документах относятся к настоящим данным.
import { BUILDINGS, DISHES, TOOLS } from '../../../src/content/index.ts'
import type { Building, Dish, Effect, Land, Rules, Tool } from '../../../src/core/types.ts'

export interface House { kind: string; level: number; sat: number }
export interface Block { wild: string; houses: House[]; bonus: number }
export interface World { rules: Rules; tools: Tool[]; dishes: Dish[]; upgrade: boolean }

const KIND = new Map<string, Building>(BUILDINGS.map((b) => [b.id, b]))
export const kindOf = (id: string) => KIND.get(id)!
export const toolOf = (id: string) => TOOLS.find((t) => t.id === id)!
export const world = (rules: Rules): World => ({ rules: { ...rules }, tools: [], dishes: DISHES, upgrade: true })
export const clone = (city: Block[]): Block[] => city.map((b) => ({ wild: b.wild, bonus: b.bonus, houses: b.houses.map((h) => ({ ...h })) }))
export const field = (l: Land, w: World): Block => { const b: Block = { wild: l.wild, houses: [], bonus: 0 }; if (l.house) build([b], 0, l.house, w); return b }

/** Каким блюдом подаётся квартал: больше множитель, потом больше продуктов, потом заказ, потом порядок в таблице. */
export function dishOf(b: Block, w: World, order: string | null = null): Dish | null {
  let top: Dish | null = null
  for (const d of w.dishes) {
    if (top && (d.mult < top.mult || (d.mult === top.mult && (d.needs.length < top.needs.length || (d.needs.length === top.needs.length && d.id !== order))))) continue
    if (d.needs.every((n) => n === b.wild || b.houses.some((h) => kindOf(h.kind).product === n))) top = d
  }
  return top
}
export function satiety(b: Block, w: World): number {
  let sum = w.rules.wild + b.bonus
  for (const h of b.houses) sum += h.sat
  const d = dishOf(b, w)
  if (!d) return sum
  let flat = 0
  for (const t of w.tools) for (const e of t.effects) if (e.when === 'always' && 'flat' in e.give && d.needs.length >= (e.only?.size ?? 0)) flat += e.give.flat
  return sum * d.mult + flat
}
function give(b: Block | undefined, e: Effect, n: number, self?: House) {
  if (!b || !('satiety' in e.give) || 'product' in e.give) return
  const add = e.give.satiety * n, feed = (h: House) => { h.sat = Math.max(kindOf(h.kind).min ?? 0, h.sat + add) }
  if (e.who === 'self') { if (self) feed(self) } else if (e.only?.products) { for (const h of b.houses) if (e.only.products.includes(kindOf(h.kind).product ?? '')) feed(h) } else b.bonus += add
}
function fire(city: Block[], i: number, e: Effect, n: number, self?: House) {
  if (e.who === 'self' || e.who === 'block') give(city[i], e, n, self)
  else if (e.who === 'next') give(city[i + 1], e, n)
  else if (e.who === 'around') for (const j of [i - 1, i, i + 1]) give(city[j], e, n)
  else if (e.who === 'city') for (const b of city) give(b, e, n)
}
export const canBuild = (b: Block, kind: string, w: World) => { const same = b.houses.find((h) => h.kind === kind); return same ? w.upgrade && same.level < w.rules.levels : b.houses.length < w.rules.plots }
export function build(city: Block[], i: number, kind: string, _w: World) {
  const b = city[i]!, k = kindOf(kind); let h = b.houses.find((x) => x.kind === kind)
  if (h) { h.level++; h.sat += k.satiety } else { h = { kind, level: 1, sat: k.satiety }; b.houses.push(h) }
  for (const e of k.effects) if (e.when === 'build') fire(city, i, e, 1, h)
}
/** После обеда работают дома от пасти к повозке, потом приборы. Помощь одинаковых домов не складывается: действует самая сильная. */
export function work(city: Block[], w: World) {
  const best = new Map<string, number>() // помощник и квартал → уровень самого сильного рядом
  city.forEach((b, i) => { for (const h of b.houses) for (const e of kindOf(h.kind).effects) if (e.when === 'turn') {
    if (e.who === 'self') { fire(city, i, e, h.level, h); continue }
    for (const j of e.who === 'city' ? city.keys() : [i - 1, i, i + 1]) { const k = h.kind + '|' + j; best.set(k, Math.max(best.get(k) ?? 0, h.level)) }
  } })
  for (const [k, level] of best) { const [kind, j] = k.split('|'); for (const e of kindOf(kind!).effects) if (e.when === 'turn' && e.who !== 'self') give(city[Number(j)], e, level) }
  for (const t of w.tools) for (const e of t.effects) if (e.when === 'turn') fire(city, 0, e, 1)
}
export function bite(city: Block[], w: World): number {
  const b = city[0]!, s = satiety(b, w)
  for (const h of b.houses) for (const e of kindOf(h.kind).effects) if (e.when === 'eaten') fire(city, 0, e, h.level, h)
  city.shift(); return s
}
/** Обед: зверь съедает хотя бы один квартал и ест, пока в животе меньше голода. */
export function dinner(city: Block[], belly: number, hunger: number, w: World) {
  const eaten: number[] = []
  do { if (!city.length) return { eaten, belly, caught: true }; const s = bite(city, w); eaten.push(s); belly += s } while (belly < hunger)
  return { eaten, belly: belly - hunger, caught: false }
}
/** Числа над кварталами: этот обед по правилам, дальше по одному кварталу за ход. */
export function plan(start: Block[], belly: number, hunger: number, w: World) {
  const city = clone(start), d = dinner(city, belly, hunger, w), plates = [...d.eaten]
  while (city.length) { work(city, w); plates.push(bite(city, w)) }
  return { plates, bites: d.eaten.length, belly: d.belly, caught: d.caught, total: plates.reduce((a, b) => a + b, 0) }
}
export interface Move { tray: number; kind: string; at: number; upgrade: boolean; dish: boolean }
export function moves(city: Block[], trays: string[], w: World, only?: number): Move[] {
  const out: Move[] = [], seen = new Set<string>()
  trays.forEach((kind, tray) => {
    if (!kind || seen.has(kind)) return
    seen.add(kind)
    city.forEach((b, at) => {
      if ((only !== undefined && at !== only) || !canBuild(b, kind, w)) return
      const c = clone([b]); build(c, 0, kind, w); const was = dishOf(b, w), now = dishOf(c[0]!, w)
      out.push({ tray, kind, at, upgrade: b.houses.some((h) => h.kind === kind), dish: !!now && now !== was })
    })
  })
  return out
}
export const after = (city: Block[], m: Move, w: World) => { const c = clone(city); build(c, m.at, m.kind, w); return c }
export const random = (seed: number) => () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
