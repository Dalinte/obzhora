// Решатель уроков: раунды первого забега заданы целиком, поэтому все ходы можно перебрать.
// Им проверяют сценарий (tools/lessons.ts) и по нему же игра показывает, на каком ходу была ошибка.
import { build, copy, dinner, plan, serve, spot, work, type Scales } from './rules.ts'
import { apply, hints, roundOf, scales, startRun } from './game.ts'
import type { Block, BuildingId, DishId, Played, State, TurnDef } from './types.ts'

export interface Move { tray: number; kind: BuildingId; at: number; plot: number; upgrade: boolean; dish: DishId | null }
/** win: доля побед случайной игры; can: раунд ещё проходится; extra: лишние укусы в лучшей игре. */
export interface Answer { win: number; can: boolean; extra: number }
type Ban = (m: Move) => boolean

export function moves(blocks: readonly Block[], trays: readonly (BuildingId | null)[], s: Scales, upgrade: boolean, only?: number): Move[] {
  const out: Move[] = [], seen = new Set<string>()
  trays.forEach((kind, tray) => {
    if (!kind || seen.has(kind)) return
    seen.add(kind)
    blocks.forEach((b, at) => {
      const x = spot(b, kind, s.rules.levels)
      if (!x || (x.upgrade && !upgrade) || (only !== undefined && only !== at)) return
      const c = copy([b]); build(c, 0, x.plot, kind, -1)
      const was = serve(b, s.order)?.id ?? null, dish = serve(c[0]!, s.order)?.id ?? null
      out.push({ tray, kind, at, ...x, dish: dish === was ? null : dish })
    })
  })
  return out
}
export const after = (blocks: readonly Block[], m: Move) => { const c = copy(blocks); build(c, m.at, m.plot, m.kind, -1); return c }
/** Ход, у которого самое большое число на экране; при равенстве ближе к пасти. */
export function byNumber(blocks: readonly Block[], list: readonly Move[], belly: number, hunger: number, s: Scales): Move | null {
  let top: Move | null = null, best = -Infinity
  for (const m of list) { const g = plan(after(blocks, m), belly, hunger, s).total - m.at * 0.01; if (g > best) { best = g; top = m } }
  return top
}
const key = (blocks: readonly Block[]) => blocks.map((b) => `${b.wild.product}${b.wild.satiety}` + b.plots.map((h) => (h ? `+${h.kind}${h.level}.${h.satiety}` : '')).join('')).join('|')
export const scripted = (s: State) => roundOf(s).turns.every((t) => t.trays && t.land)

/** Дорога и работа между ходами. */
const next = (blocks: Block[], turn: TurnDef, s: Scales) => {
  const b: Block = { id: -1, wild: { product: turn.land!.wild, satiety: s.rules.wild }, plots: Array(s.rules.plots).fill(null), extra: [], mult: 0, lane: 0 }
  if (turn.land!.house) build([b], 0, 0, turn.land!.house, -1)
  blocks.push(b); work(blocks, s); return blocks
}
/** Перебирает раунд до конца. built: в этот ход уже построено. */
export function solve(s: State, built = false, banned: Ban = () => false): Answer {
  const turns = roundOf(s).turns, sc = scales(s), upgrade = s.open.includes('upgrade'), memo = new Map<string, Answer>()
  const step = (blocks: Block[], belly: number, t: number, ready: boolean): Answer => {
    if (t === turns.length) return { win: 1, can: true, extra: 0 }
    const id = `${t}/${belly}/${ready}/${key(blocks)}`, known = memo.get(id); if (known) return known
    const turn = turns[t]!, list = ready ? [] : moves(blocks, turn.trays!, sc, upgrade, turn.only), a: Answer = { win: 0, can: false, extra: 99 }
    const ring = (c: Block[]) => { const d = dinner(c, belly, s.beast.hunger, sc); if (d.caught) return null; const r = step(next(c, turn, sc), d.belly - s.beast.hunger, t + 1, false); return { ...r, extra: r.extra + d.eaten.length - 1 } }
    for (const m of list.length ? list : [null]) {
      const r = ring(m ? after(blocks, m) : copy(blocks)); if (!r) continue
      a.win += r.win / (list.length || 1)
      if (r.can && !(m && banned(m))) { a.can = true; a.extra = Math.min(a.extra, r.extra) }
    }
    if (!a.can && list.length) { const r = ring(copy(blocks)); if (r?.can) { a.can = true; a.extra = r.extra } } // ход без постройки
    memo.set(id, a); return a
  }
  return step(copy(s.blocks), s.beast.belly, s.turn, built)
}

export interface Mistake {
  turn: number                                         // с нуля
  before: State
  wrong: { kind: BuildingId; at: number; dish: boolean } | null  // null: игрок ничего не построил; dish: блюдо там всё же вышло
  right: Move
  eaten: number | null                                 // на каком ходу раунда съели неудачный дом
  built: number                                        // сколько зданий игрок всё же поставил в этот ход
  plan: { kind: BuildingId; at: number; plot: number; upgrade: boolean; gain: number }[]  // все здания верного хода, которых игрок не поставил, и прибавка каждого по очереди
  gains: { made: number; right: number } | null        // прибавки сделанного и верного хода, какими их видел игрок; null: сделанный обещал не меньше, и числа ошибку не объяснят
}
/** Прибавки двух построек из одного и того же начала хода. */
export function gainsOf(before: State, wrong: { kind: BuildingId; at: number } | null, right: { kind: BuildingId; at: number }): Mistake['gains'] {
  const of = (x: { kind: BuildingId; at: number }) => { const tray = before.trays.indexOf(x.kind); return tray < 0 ? undefined : hints(before, tray).find((h) => h.block === before.blocks[x.at]!.id)?.gain }
  const made = wrong ? of(wrong) : 0, best = of(right); return made !== undefined && best !== undefined && best > made ? { made, right: best } : null
}
/** После какого хода раунд стало нельзя пройти и что надо было сделать. Только для раундов, заданных целиком. */
export function mistake(played: readonly Played[]): Mistake | null {
  if (!played.length || !scripted(played[0]!.before)) return null
  for (const [n, { before, ready }] of played.entries()) {
    if (solve(ready, true).can) continue
    const s = scales(before), turn = roundOf(before).turns[before.turn]!, list = moves(before.blocks, turn.trays!, s, before.open.includes('upgrade'), turn.only)
    const good = list.filter((m) => solve({ ...before, blocks: after(before.blocks, m) }, true).can), right = byNumber(before.blocks, good, before.beast.belly, before.beast.hunger, s)
    if (!right) return null
    const at = ready.blocks.findIndex((b, i) => JSON.stringify(b.plots) !== JSON.stringify(before.blocks[i]!.plots)), kind = at < 0 ? null : ready.trays.length ? before.trays.find((k, i) => k && ready.trays[i] === null) ?? null : null
    const id = at < 0 ? -1 : ready.blocks[at]!.id, gone = played.findIndex((p, i) => i > n && !p.before.blocks.some((b) => b.id === id))
    const wrong = kind ? { kind, at, dish: serve(ready.blocks[at]!, before.order) !== null } : null
    return { turn: before.turn, before, wrong, right, eaten: at < 0 ? null : gone < 0 ? played.at(-1)!.before.turn : played[gone]!.before.turn - 1, built: wrong ? 1 : 0, gains: gainsOf(before, wrong, right), plan: [{ kind: right.kind, at: right.at, plot: right.plot, upgrade: right.upgrade, gain: 0 }] }
  }
  return null
}
/** Состояние в начале раунда первого забега, для проверок. */
export function lessonStart(round: number): State {
  const { state } = startRun(1, 'урок'), run = structuredClone(state)
  const rounds = Array.from({ length: round + 1 }, (_, i) => i)
  for (const i of rounds) { run.round = i; for (const o of roundOf(run).open ?? []) if (!run.open.includes(o)) run.open.push(o) }
  const r = roundOf(run); let id = 1
  run.turn = 0; run.phase = 'build'; run.beast.hunger = r.hunger; run.beast.belly = round ? r.hunger : 0
  run.blocks = r.start!.map((l) => { const b: Block = { id: id++, wild: { product: l.wild, satiety: run.rules.wild }, plots: Array(run.rules.plots).fill(null), extra: [], mult: 0, lane: 0 }; if (l.house) build([b], 0, 0, l.house, id++); return b })
  run.trays = [...r.turns[0]!.trays!, null, null, null].slice(0, run.rules.trays); run.builds = Math.min(run.rules.builds, r.turns[0]!.trays!.length); run.nextId = id
  return run
}
/** Доигрывает забег до нужного раунда за того, кто идёт за самым большим числом. Нужно проверкам, чтобы сразу открыть поздний раунд. */
export function skipTo(from: State, round: number): State {
  let s = from
  for (let guard = 0; guard < 300 && s.round < round && s.phase !== 'lost' && s.phase !== 'won'; guard++) {
    if (s.phase === 'gift') { s = apply(s, { do: 'gift', pick: 0 }).state; continue }
    if (s.phase === 'camp') { s = apply(s, { do: 'go' }).state; continue }
    const best = s.builds ? s.trays.flatMap((k, i) => (k ? hints(s, i) : [])).sort((a, b) => b.gain - a.gain)[0] : undefined
    s = apply(s, best ? { do: 'place', tray: best.tray, block: best.block, plot: best.plot } : { do: 'ring' }).state
  }
  return s.phase === 'camp' ? apply(s, { do: 'go' }).state : s
}
