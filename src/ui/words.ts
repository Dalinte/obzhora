// Слова о здании для подсказки под мышью.
import { buildingOf } from '../core/rules.ts'
import type { BuildingId } from '../core/types.ts'

/** Что делает здание. С уровнем прибавка растёт, и число в фразе вместе с ней. */
export function does(kind: BuildingId, level = 1): string {
  const b = buildingOf(kind), e = b.effects[0], n = e && 'satiety' in e.give ? Math.abs(e.give.satiety) : 0
  return level > 1 && n ? b.does.replace(new RegExp(`${n}(?!\\d)`), String(n * level)) : b.does
}
