// Кирпичики звука. Чистые вычисления: ни браузера, ни игры, поэтому каждый звук можно посчитать и измерить в тесте.
export const RATE = 44100
export type Random = () => number
/** Ломаная: пары «секунда, значение». До первой точки и после последней значение стоит. */
export type Curve = number | readonly (readonly [number, number])[]
export type Buf = Float32Array<ArrayBuffer>

/** Своя случайность с зерном: дубль звука всегда получается одинаковым. */
export function dice(seed: number): Random {
  let a = (seed * 0x9e3779b1) | 0
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export const between = (r: Random, a: number, b: number) => a + (b - a) * r()
export const blank = (seconds: number): Buf => new Float32Array(Math.ceil(seconds * RATE))
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/** Значение ломаной в миг t. */
export function at(c: Curve, t: number): number {
  if (typeof c === 'number') return c
  if (t <= c[0][0]) return c[0][1]
  for (let i = 1; i < c.length; i++) if (t < c[i][0]) { const [a, x] = c[i - 1], [b, y] = c[i]; return x + ((y - x) * (t - a)) / (b - a) }
  return c[c.length - 1][1]
}

/** Фильтр, частоту которого можно двигать на ходу: рот, пар, скрип. После run() лежат все три выхода. */
export class Filter {
  low = 0; band = 0; high = 0
  private a = 0; private b = 0; private g = 0; private was = -1
  run(x: number, f: number, q: number): this {
    if (f !== this.was) { this.g = Math.tan(Math.PI * Math.min(f, RATE * 0.45) / RATE); this.was = f }
    const g = this.g, k = 1 / q, d = 1 / (1 + g * (g + k))
    this.high = (x - (g + k) * this.a - this.b) * d
    const v = g * this.high; this.band = v + this.a; this.a = v + this.band
    const w = g * this.band; this.low = w + this.b; this.b = w + this.low
    return this
  }
}

/** Подмешать один звук в другой с секунды from. */
export function mix(to: Buf, what: Buf, from = 0, gain = 1): Buf {
  const s = Math.round(from * RATE), n = Math.min(what.length, to.length - s)
  for (let i = 0; i < n; i++) to[s + i] += what[i] * gain
  return to
}

/** Шум через фильтр: пар, шорох, дыхание. */
export function hiss(to: Buf, r: Random, o: { at?: number; level: Curve; f: Curve; q?: number; kind?: 'low' | 'band' | 'high'; sec: number }): Buf {
  const s = Math.round((o.at ?? 0) * RATE), n = Math.min(Math.ceil(o.sec * RATE), to.length - s), z = new Filter(), kind = o.kind ?? 'band', q = o.q ?? 1
  // Узкая полоса пропускает мало шума: поднимаем, чтобы level значил одну и ту же громкость.
  const up = kind === 'band' ? 1 / Math.sqrt(q) : 1
  let f = 0, l = 0
  for (let i = 0; i < n; i++) {
    if (i % 16 === 0) f = at(o.f, i / RATE)
    l = at(o.level, i / RATE)
    to[s + i] += z.run(r() * 2 - 1, f, q)[kind] * l * up
  }
  return to
}

/** Крошечный сухой щелчок шума: из десятков таких собран хруст, костёр и крошки. */
export function grain(to: Buf, r: Random, from: number, f: number, sec: number, gain: number, q = 1.5): Buf {
  const s = Math.round(from * RATE), n = Math.min(Math.ceil(sec * 5 * RATE), to.length - s), z = new Filter(), fall = Math.exp(-1 / (sec * RATE)), rise = RATE * 0.0004
  let e = gain
  for (let i = 0; i < n; i++) { to[s + i] += z.run(r() * 2 - 1, f, q).band * e * Math.min(1, i / rise); e *= fall }
  return to
}

/** Чистый тон, который едет от f0 к f1 и гаснет: пузырь, капля, шлепок по пластилину. */
export function bubble(to: Buf, from: number, f0: number, f1: number, sec: number, gain: number, round = 0.25): Buf {
  const s = Math.round(from * RATE), n = Math.min(Math.ceil(sec * RATE), to.length - s), rise = Math.max(1, sec * round * RATE)
  let p = 0
  for (let i = 0; i < n; i++) {
    const k = i / n
    p += (f0 * (f1 / f0) ** k) / RATE
    to[s + i] += Math.sin(p * 2 * Math.PI) * gain * Math.min(1, i / rise) * (1 - k) ** 1.6
  }
  return to
}

/** Удар по твёрдому: у дерева, стекла и меди свои обертоны [во сколько раз выше, громкость, сколько секунд звенит]. */
export function ring(to: Buf, from: number, f: number, modes: readonly (readonly [number, number, number])[], gain = 1): Buf {
  const s = Math.round(from * RATE)
  for (const [ratio, loud, sec] of modes) {
    const w = (2 * Math.PI * f * ratio) / RATE
    if (w > 2.6) continue
    const n = Math.min(Math.ceil(sec * 5 * RATE), to.length - s), fall = Math.exp(-1 / (sec * RATE)), c = 2 * Math.cos(w) * fall, d = fall * fall
    let y1 = Math.sin(w) * loud * gain, y2 = 0
    for (let i = 0; i < n; i++) { to[s + i] += y2; const y = c * y1 - d * y2; y2 = y1; y1 = y }
  }
  return to
}

/** Рот: три усиленные полосы. Гласная это их место. m значит закрытый рот. */
const VOWEL = {
  a: [730, 1090, 2440, 1, 0.6, 0.25], o: [500, 840, 2410, 1, 0.45, 0.1], u: [320, 800, 2240, 1, 0.25, 0.05], e: [530, 1700, 2480, 1, 0.45, 0.25], i: [290, 2100, 2900, 1, 0.4, 0.25],
  y: [330, 1350, 2300, 1, 0.4, 0.15], m: [240, 900, 2100, 1, 0.08, 0.02],
} as const
export type Vowel = keyof typeof VOWEL

export interface Say {
  sec: number
  pitch: Curve
  /** Что говорит рот: пары «секунда, гласная», между ними губы движутся плавно. */
  mouth: readonly (readonly [number, Vowel])[]
  level: Curve
  /** Доля дыхания в голосе, 0…1. */
  breath?: Curve
  /** Насколько голос дрожит и срывается, 0…1: у отрыжки много, у вздоха почти нет. */
  rough?: number
  /** Рычание: каждый второй толчок тише. */
  growl?: number
  /** Размер головы: у зверя 0.72, у жителя 1.3. */
  size?: number
}
/** Голос из толчков воздуха и формант: им говорит, урчит, храпит и охает зверь. */
export function say(r: Random, o: Say): Buf {
  const out = blank(o.sec), size = o.size ?? 0.72, rough = o.rough ?? 0.05, growl = o.growl ?? 0, bands = [new Filter(), new Filter(), new Filter()], breath = o.breath ?? 0.08
  const f = [0, 0, 0], g = [0, 0, 0]
  let p = 0, push = 1, odd = false, was = 0, pitch = 100, loud = 0, air = 0, shake = 1
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE
    if (i % 32 === 0) {
      let j = 0
      while (j < o.mouth.length - 1 && o.mouth[j + 1][0] <= t) j++
      const [ta, va] = o.mouth[j], [tb, vb] = o.mouth[Math.min(j + 1, o.mouth.length - 1)], k = tb > ta ? Math.max(0, Math.min(1, (t - ta) / (tb - ta))) : 0
      for (let b = 0; b < 3; b++) { f[b] = (VOWEL[va][b] + (VOWEL[vb][b] - VOWEL[va][b]) * k) * size; g[b] = VOWEL[va][b + 3] + (VOWEL[vb][b + 3] - VOWEL[va][b + 3]) * k }
      pitch = at(o.pitch, t); air = at(breath, t)
    }
    loud = at(o.level, t)
    p += (pitch * shake) / RATE
    if (p >= 1) { p -= 1; odd = !odd; shake = 1 + (r() * 2 - 1) * rough; push = (1 - rough * r()) * (odd ? 1 - growl : 1) }
    // Связки раскрываются плавно и захлопываются резко: от хлопка берётся вся яркость голоса.
    const open = p < 0.45 ? 0.5 - 0.5 * Math.cos((Math.PI * p) / 0.45) : p < 0.6 ? Math.cos(((p - 0.45) / 0.15) * (Math.PI / 2)) : 0
    const x = open * push, edge = (x - was) * 9; was = x
    const src = edge * (1 - air) + (r() * 2 - 1) * air * (0.35 + 0.65 * x)
    out[i] = (bands[0].run(src, f[0], 5).band * g[0] + bands[1].run(src, f[1], 7).band * g[1] + bands[2].run(src, f[2], 8).band * g[2]) * loud
  }
  return out
}

/** Трение рывками: скрип дерева, резины и тугих ворот. */
export function creak(to: Buf, r: Random, o: { at?: number; sec: number; rate: Curve; level: Curve; body: readonly (readonly [number, number])[]; q?: number }): Buf {
  const s = Math.round((o.at ?? 0) * RATE), n = Math.min(Math.ceil(o.sec * RATE), to.length - s), z = o.body.map(() => new Filter()), q = o.q ?? 14
  let p = 0, shake = 1
  for (let i = 0; i < n; i++) {
    const t = i / RATE; let x = 0
    p += (at(o.rate, t) * shake) / RATE
    if (p >= 1) { p -= 1; shake = between(r, 0.75, 1.25); x = 12 * between(r, 0.6, 1) }
    let y = 0
    for (let b = 0; b < z.length; b++) y += z[b].run(x, o.body[b][0], q).band * o.body[b][1]
    to[s + i] += y * at(o.level, t)
  }
  return to
}

/** Мягкое насыщение: делает низкий голос слышным на маленьких колонках. */
export function warm(b: Buf, drive: number): Buf { let top = 1e-6; for (const x of b) top = Math.max(top, Math.abs(x)); for (let i = 0; i < b.length; i++) b[i] = Math.tanh((b[i] / top) * drive); return b }

/** Громкость самого громкого куска в 100 мс. Самый низ срезан: ухо и ноутбук его почти не слышат. */
export function loudness(b: Buf): number {
  const z = new Filter(), w = Math.round(RATE * 0.1); let sum = 0, top = 0
  const sq = new Float32Array(b.length)
  for (let i = 0; i < b.length; i++) { const x = z.run(b[i], 180, 0.7).high; sq[i] = x * x; sum += sq[i]; if (i >= w) sum -= sq[i - w]; if (sum > top) top = sum }
  return Math.sqrt(top / w)
}

/** Ровняет дубль: одна громкость у всех, пик не выше единицы, края без щелчков, постоянная составляющая убрана. */
export function finish(b: Buf, loud = 0.16): Buf {
  let mean = 0, last = 0
  for (let i = 0; i < b.length; i++) { const x = b[i]; mean = x - last + 0.9985 * mean; last = x; b[i] = mean }
  let top = 1e-6
  for (const x of b) top = Math.max(top, Math.abs(x))
  const k = Math.min(1 / top, loud / Math.max(1e-6, loudness(b))), a = 40, z = Math.min(b.length >> 1, Math.round(RATE * 0.012))
  for (let i = 0; i < b.length; i++) b[i] *= k
  for (let i = 0; i < a; i++) b[i] *= i / a
  for (let i = 0; i < z; i++) b[b.length - 1 - i] *= i / z
  return b
}
