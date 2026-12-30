// Забег и профиль игрока. Сохранение любого вышедшего выпуска обязано открыться и продолжиться: настоящие лежат в tests/saves.
import { BUILDINGS, PRODUCTS, RUNS } from '../content/index.ts'
import type { Profile, Rules, RunSave, State } from '../core/types.ts'
import { slot } from './save.ts'

/** Выпуск c334755 хранил забег под версией 2, цена крошек звалась refresh. Недостающие правила берём из забега. Скатерть тогда удлиняла город: лишний квартал остаётся, и новое её правило действует тоже. */
function oldRun(data: unknown, from: number): RunSave | null {
  if (from !== 2) return null
  const s = data as RunSave
  const fix = (x: State): State => { const { refresh: _, ...rules } = x.rules as Rules & { refresh?: number }; return { ...x, rules: { ...RUNS.find((r) => r.id === x.run)!.rules, ...(x.tools.includes('cloth') ? { first: 1 } : {}), ...rules } } }
  // Начала раундов, которые игрок перепрыгнул, лежат пустыми.
  return { ...s, now: fix(s.now), undo: s.undo.map(fix), starts: s.starts.map((x) => x && fix(x)), played: s.played.map((p) => ({ before: fix(p.before), ready: fix(p.ready) })) }
}
/** Выпуск c334755 не записывал, что второй город пройден. Но забег пропадает только после победы, а карточку последнего раунда игрок уже видел. */
function oldProfile(data: unknown, from: number): Profile | null {
  if (from !== 1) return null
  const p = data as Profile
  return p.run === 2 && !runs.load() && slot<string[]>('news', 1).load()?.includes('smokehouse') ? { ...p, run: 3 } : p
}
const runs = slot<RunSave>('run', 3, oldRun), profiles = slot<Profile>('profile', 2, oldProfile)

/** Всё, что стоит в городе, игра ещё знает. Иначе город лучше начать заново, чем не открыться совсем. */
const known = ({ now: s }: RunSave) => { const house = (k: string | null | undefined) => !k || BUILDINGS.some((b) => b.id === k)
  return !!RUNS.find((r) => r.id === s.run)?.rounds[s.round]?.turns[s.turn] && s.trays.every(house) && s.blocks.every((b) => PRODUCTS.some((p) => p.id === b.wild.product) && b.plots.every((h) => house(h?.kind))) }
export const readSave = (): RunSave | null => { try { const s = runs.load(); return s && known(s) ? s : null } catch { return null } }
export const readProfile = (): Profile => profiles.load() ?? { v: 1, run: 1, pages: [], news: [], met: [] }
export const keep = (run: RunSave, profile: Profile) => { runs.save(run); profiles.save(profile) }
/** Город пройден: следующий раз игра начнёт новый. */
export const dropSave = () => runs.clear()
