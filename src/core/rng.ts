// Случайность с зерном. Состояние это обычный массив: его можно сохранить вместе с забегом.
export type RngState = [number, number, number, number]

/** Отдельный поток на каждую цель: makeRng(seed, 'draft'), makeRng(seed, 'shop'). */
export function makeRng(seed: string, stream = ''): RngState {
  let [a, b, c, d] = [1779033703, 3144134277, 1013904242, 2773480762]
  const text = seed + '|' + stream
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i)
    a = b ^ Math.imul(a ^ k, 597399067)
    b = c ^ Math.imul(b ^ k, 2869860233)
    c = d ^ Math.imul(c ^ k, 951274213)
    d = a ^ Math.imul(d ^ k, 2716044179)
  }
  const r: RngState = [a >>> 0, b >>> 0, c >>> 0, d >>> 0]
  for (let i = 0; i < 12; i++) rand(r)
  return r
}

/** Число от 0 до 1. Меняет состояние r на месте. */
export function rand(r: RngState): number {
  const t = (((r[0] + r[1]) | 0) + r[3]) | 0
  r[3] = (r[3] + 1) | 0
  r[0] = r[1] ^ (r[1] >>> 9)
  r[1] = (r[2] + (r[2] << 3)) | 0
  r[2] = (r[2] << 21) | (r[2] >>> 11)
  r[2] = (r[2] + t) | 0
  return (t >>> 0) / 4294967296
}

/** Целое от min до max включительно. */
export const int = (r: RngState, min: number, max: number) => min + Math.floor(rand(r) * (max - min + 1))
export const chance = (r: RngState, p: number) => rand(r) < p
export const pick = <T>(r: RngState, list: readonly T[]): T => list[Math.floor(rand(r) * list.length)]!

export function shuffle<T>(r: RngState, list: readonly T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand(r) * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** Выбор с весами. Нулевой вес не выпадает никогда. */
export function weighted<T>(r: RngState, list: readonly T[], weight: (item: T) => number): T {
  let sum = 0
  for (const item of list) sum += Math.max(0, weight(item))
  let x = rand(r) * sum
  for (const item of list) {
    x -= Math.max(0, weight(item))
    if (x < 0) return item
  }
  return list[list.length - 1]!
}

/** Несколько разных элементов с весами. */
export function weightedMany<T>(r: RngState, list: readonly T[], count: number, weight: (item: T) => number): T[] {
  const rest = [...list], out: T[] = []
  while (out.length < count && rest.some((x) => weight(x) > 0)) {
    const item = weighted(r, rest, weight)
    out.push(item)
    rest.splice(rest.indexOf(item), 1)
  }
  return out
}
