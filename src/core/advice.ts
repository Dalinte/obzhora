// Совет после проигрыша. Раунд со случайными подносами целиком не перебрать, поэтому решатель ведёт несколько лучших продолжений сразу.
// Он играет настоящим ядром с тем же зерном, поэтому подносы и земля у него те же, что получит игрок в повторе.
import { apply, forecast, hints } from './game.ts'
import { gainsOf, mistake, scripted, type Mistake } from './lessons.ts'
import type { BuildingId, Hint, Played, State } from './types.ts'

/** Сколько продолжений держать и сколько построек пробовать в каждом. */
const WIDTH = 30, TRIES = 10
/** Чем больше, тем спокойнее дальше: запас, сытость города и цена каждой дыры до конца раунда. */
const calm = (s: State) => { const f = forecast(s), hole = f.ahead.reduce((n, x) => n + (x === 0 ? 6 : x - 1), 0); return s.beast.belly + f.plates.reduce((n, p) => n + p.satiety, 0) - hole * s.beast.hunger * 0.6 }
/** plan: что поставлено в самый первый ход; open: этот ход ещё идёт. */
interface Line { s: State; plan: Hint[]; open: boolean; score: number }

/** Есть ли из этого состояния путь через раунд round. plan: постройки лучшего пути в ближайший ход. */
export function rescue(from: State, round = from.round): { plan: Hint[]; belly: number } | null {
  const over = (s: State) => s.round > round || s.phase === 'won'
  let lines: Line[] = [{ s: from, plan: [], open: true, score: 0 }], best: { plan: Hint[]; belly: number } | null = null
  for (let guard = 0; guard < 80 && lines.length; guard++) {
    const next: Line[] = []
    for (const { s, plan, open } of lines) {
      if (s.phase === 'gift' || s.phase === 'camp') { next.push({ s: apply(s, s.phase === 'camp' ? { do: 'go' } : { do: 'gift', pick: 0 }).state, plan, open: false, score: 0 }); continue }
      // За крошки можно взять ещё одно здание, а можно и поберечь их: пробуем оба пути.
      const list = s.trays.flatMap((k, i) => (k ? hints(s, i) : []))
      if (!list.length || !s.builds) { const r = apply(s, { do: 'ring' }).state; if (r.phase !== 'lost') next.push({ s: r, plan, open: false, score: 0 }) }
      const worth = (h: Hint) => h.gain - h.after.ahead.reduce((n, x) => n + (x === 0 ? 6 : x - 1), 0) * s.beast.hunger * 0.6
      for (const h of list.sort((a, b) => worth(b) - worth(a)).slice(0, TRIES)) next.push({ s: apply(s, { do: 'place', tray: h.tray, block: h.block, plot: h.plot }).state, plan: open ? [...plan, h] : plan, open, score: 0 })
    }
    for (const l of next) if (over(l.s) && (!best || l.s.beast.belly > best.belly)) best = { plan: l.plan, belly: l.s.beast.belly }
    lines = next.filter((l) => !over(l.s)).map((l) => ({ ...l, score: calm(l.s) })).sort((a, b) => b.score - a.score).slice(0, WIDTH)
  }
  return best
}
/** Что игрок поставил за ход. */
const built = ({ before, ready }: Played): { kind: BuildingId; at: number }[] => ready.blocks.flatMap((b, at) => b.plots.flatMap((h, i) => { const was = before.blocks[at]!.plots[i]; return h && (!was || h.level > was.level) ? [{ kind: h.kind, at }] : [] }))
/** Дальше этого назад не ищем: игрок уже не вспомнит, что было. */
const BACK = 12
/** Разбор проигрыша: последний ход, с которого проигранный раунд ещё можно было пройти, и что там надо было поставить. Ход бывает и в прошлом раунде. null: так далеко назад не нашли. */
export function review(played: readonly Played[]): Mistake | null {
  if (!played.length) return null
  if (scripted(played[0]!.before)) return mistake(played)
  const lost = played.at(-1)!.before.round, order = (s: State) => s.round * 10 + s.turn
  for (const move of played.slice(-BACK).reverse()) {
    const { before, ready } = move, way = rescue(before, lost); if (!way) continue
    // За ход ставят и два здания, и три. Советуем то, чего игрок не сделал, и сравниваем с тем, чего в верном пути нет.
    const plan = way.plan.map((h) => ({ tray: h.tray, kind: before.trays[h.tray]!, at: before.blocks.findIndex((b) => b.id === h.block), plot: h.plot, upgrade: h.upgrade, dish: h.dish, gain: h.gain })), did = built(move)
    const same = (a: { kind: BuildingId; at: number }) => (b: { kind: BuildingId; at: number }) => a.kind === b.kind && a.at === b.at, right = plan.find((x) => !did.some(same(x))), bad = did.find((x) => !plan.some(same(x))); if (!right) continue
    const id = bad && ready.blocks[bad.at]!.id, gone = played.find((p) => order(p.before) > order(before) && !p.before.blocks.some((b) => b.id === id)), wrong = bad ? { ...bad, dish: !!forecast(ready).plates[bad.at]!.dish } : null
    return { turn: before.turn, before, wrong, right, eaten: bad ? (gone ?? played.at(-1)!).before.turn : null, built: did.length, gains: gainsOf(before, wrong, right), plan: plan.filter((x) => !did.some(same(x))) }
  }
  return null
}
