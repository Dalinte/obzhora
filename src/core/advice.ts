// Совет после проигрыша. Раунд со случайными подносами целиком не перебрать, поэтому решатель ведёт несколько лучших продолжений сразу.
// Он играет настоящим ядром с тем же зерном, поэтому подносы и земля у него те же, что получит игрок в повторе.
import { apply, forecast, hints } from './game.ts'
import { mistake, scripted, type Mistake } from './lessons.ts'
import type { Hint, Played, State } from './types.ts'

/** Сколько продолжений держать и сколько построек пробовать в каждом. */
const WIDTH = 30, TRIES = 10
/** Чем больше, тем спокойнее дальше: запас, сытость города и цена каждой дыры до конца раунда. */
const calm = (s: State) => { const f = forecast(s), hole = f.ahead.reduce((n, x) => n + (x === 0 ? 6 : x - 1), 0); return s.beast.belly + f.plates.reduce((n, p) => n + p.satiety, 0) - hole * s.beast.hunger * 0.6 }
interface Line { s: State; first: Hint | null; score: number }

/** Есть ли из этого состояния путь через раунд round. first: первая постройка лучшего пути. */
export function rescue(from: State, round = from.round): { first: Hint | null; belly: number } | null {
  const over = (s: State) => s.round > round || s.phase === 'won'
  let lines: Line[] = [{ s: from, first: null, score: 0 }], best: { first: Hint | null; belly: number } | null = null
  for (let guard = 0; guard < 80 && lines.length; guard++) {
    const next: Line[] = []
    for (const { s, first } of lines) {
      if (s.phase === 'gift' || s.phase === 'camp') { next.push({ s: apply(s, s.phase === 'camp' ? { do: 'go' } : { do: 'gift', pick: 0 }).state, first, score: 0 }); continue }
      // За крошки можно взять ещё одно здание, а можно и поберечь их: пробуем оба пути.
      const list = s.trays.flatMap((k, i) => (k ? hints(s, i) : []))
      if (!list.length || !s.builds) { const r = apply(s, { do: 'ring' }).state; if (r.phase !== 'lost') next.push({ s: r, first, score: 0 }) }
      const worth = (h: Hint) => h.gain - h.after.ahead.reduce((n, x) => n + (x === 0 ? 6 : x - 1), 0) * s.beast.hunger * 0.6
      for (const h of list.sort((a, b) => worth(b) - worth(a)).slice(0, TRIES)) next.push({ s: apply(s, { do: 'place', tray: h.tray, block: h.block, plot: h.plot }).state, first: first ?? h, score: 0 })
    }
    for (const l of next) if (over(l.s) && (!best || l.s.beast.belly > best.belly)) best = { first: l.first, belly: l.s.beast.belly }
    lines = next.filter((l) => !over(l.s)).map((l) => ({ ...l, score: calm(l.s) })).sort((a, b) => b.score - a.score).slice(0, WIDTH)
  }
  return best
}
/** Дальше этого назад не ищем: игрок уже не вспомнит, что было. */
const BACK = 12
/** Разбор проигрыша: последний ход, с которого проигранный раунд ещё можно было пройти, и что там надо было поставить. Ход бывает и в прошлом раунде. null: так далеко назад не нашли. */
export function review(played: readonly Played[]): Mistake | null {
  if (!played.length) return null
  if (scripted(played[0]!.before)) return mistake(played)
  const lost = played.at(-1)!.before.round, order = (s: State) => s.round * 10 + s.turn
  for (const { before, ready } of played.slice(-BACK).reverse()) {
    const way = rescue(before, lost); if (!way?.first) continue
    const at = ready.blocks.findIndex((b, i) => JSON.stringify(b.plots) !== JSON.stringify(before.blocks[i]!.plots)), was = at < 0 ? null : before.trays.find((k, i) => k && ready.trays[i] === null) ?? null, h = way.first
    const id = at < 0 ? -1 : ready.blocks[at]!.id, gone = played.find((p) => order(p.before) > order(before) && !p.before.blocks.some((b) => b.id === id))
    const good = before.blocks.findIndex((b) => b.id === h.block)
    return { turn: before.turn, before, wrong: was ? { kind: was, at, dish: !!forecast(ready).plates[at]!.dish } : null, right: { tray: h.tray, kind: before.trays[h.tray]!, at: good, plot: h.plot, upgrade: h.upgrade, dish: h.dish }, eaten: at < 0 ? null : (gone ?? played.at(-1)!).before.turn }
  }
  return null
}
