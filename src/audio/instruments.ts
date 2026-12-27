// Оркестр пластилинового мультфильма. Каждый инструмент считается на нескольких нотах, соседние получаются сменой скорости.
import { between, blank, bubble, Filter, grain, hiss, hz, RATE, ring, type Buf, type Random } from './dsp.ts'

/** Пила без скрипучих призвуков: шов сглажен. */
function saw(p: number, d: number) { let x = 2 * p - 1; if (p < d) { const t = p / d; x -= t + t - t * t - 1 } else if (p > 1 - d) { const t = (p - 1) / d; x -= t * t + t + t + 1 } return x }

/** Туба: толстое «пум», губы подъезжают к ноте снизу. */
export function tuba(r: Random, midi: number): Buf {
  const b = blank(1.5), z = new Filter(), y = new Filter(), f = hz(midi); let p = 0
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE, d = (f * (1 - 0.045 * Math.exp(-t / 0.03))) / RATE
    p = (p + d) % 1
    const e = Math.min(1, t / 0.022) * (0.35 * Math.exp(-t / 0.12) + 0.65 * Math.exp(-t / 0.75)), cut = 330 + f * 2.2 + 900 * Math.exp(-t / 0.13) * Math.min(1, t / 0.02)
    b[i] = y.run(z.run(saw(p, d), cut, 0.9).low, cut * 1.7, 0.7).low * e
  }
  hiss(b, r, { sec: 0.07, f: 420, q: 1, level: [[0, 0], [0.015, 0.12], [0.07, 0]] })
  return b
}
/** Фагот: гнусавый, чуть ворчит, на долгой ноте дрожит. */
export function bassoon(r: Random, midi: number): Buf {
  const b = blank(2.2), a = new Filter(), c = new Filter(), e = new Filter(), f = hz(midi); let p = 0
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE, sway = Math.min(1, Math.max(0, (t - 0.22) / 0.3)), d = (f * (1 + 0.006 * sway * Math.sin(2 * Math.PI * 5.1 * t) - 0.02 * Math.exp(-t / 0.018))) / RATE
    p = (p + d) % 1
    const x = saw(p, d) - saw((p + 0.18) % 1, d), n = (r() * 2 - 1) * 0.05 * (0.4 + Math.exp(-t / 0.04))
    b[i] = (a.run(x + n, 470, 2.6).band + 0.42 * c.run(x + n, 1180, 4).band + 0.5 * e.run(x, f * 1.4, 0.8).low) * Math.min(1, t / 0.028) * (0.72 + 0.28 * Math.exp(-t / 0.1)) * (1 + 0.06 * sway * Math.sin(2 * Math.PI * 5.1 * t + 1))
  }
  return b
}
/** Укулеле: нейлоновая струна по Карплусу и Стронгу, щипок ближе к середине, корпус маленький. */
export function ukulele(r: Random, midi: number): Buf {
  const b = blank(1.5), period = RATE / hz(midi) - 0.5, n = Math.floor(period), frac = period - n, line = new Float32Array(n + 1), body = new Filter(), top = new Filter()
  let low = 0; const raw = Array.from({ length: n + 1 }, () => (low += 0.42 * (r() * 2 - 1 - low))), tap = Math.round(n * 0.31)
  for (let i = 0; i <= n; i++) line[i] = raw[i] - 0.85 * raw[(i + n + 1 - tap) % (n + 1)]
  const fall = 0.001 ** (1 / (hz(midi) * between(r, 0.95, 1.05) * (1.9 - (midi - 60) * 0.022)))
  let k = 0, last = 0
  for (let i = 0; i < b.length; i++) {
    const x = line[k], next = line[(k + 1) % (n + 1)], y = x + (next - x) * (1 - frac)
    line[k] = (0.5 * y + 0.5 * last) * fall; last = y; k = (k + 1) % (n + 1)
    b[i] = y + 0.7 * body.run(y, 410, 2).band + 0.25 * top.run(y, 2100, 1.5).band
  }
  grain(b, r, 0, 1500, 0.003, 0.25)
  return b
}
/** Ксилофон: сухая деревянная пластинка, второй обертон выше на дуодециму. */
export function xylophone(r: Random, midi: number): Buf { const b = blank(0.7); ring(b, 0, hz(midi), [[1, 1, 0.12], [3, 0.36, 0.05], [6.1, 0.16, 0.02]]); grain(b, r, 0, 3200, 0.002, 0.45); bubble(b, 0, 300, 160, 0.03, 0.2, 0.05); return b }
/** Колокольчик счёта: ксилофон, к которому приклеили стеклянную каплю. */
export function chime(r: Random, midi: number): Buf { const b = blank(1); ring(b, 0, hz(midi), [[1, 0.8, 0.17], [2, 0.32, 0.22], [3, 0.24, 0.06], [5.4, 0.1, 0.03]]); grain(b, r, 0, 3600, 0.002, 0.35); return b }
/** Котёл: мягкий удар ложкой по меди, звук плывёт, как у ханга. */
export function kettle(r: Random, midi: number): Buf {
  const b = blank(2.6), f = hz(midi)
  ring(b, 0, f, [[1, 0.7, 0.62], [2, 0.34, 0.4], [3, 0.16, 0.2], [4.16, 0.06, 0.07]]); ring(b, 0, f * 1.0035, [[1, 0.4, 0.55], [2.003, 0.14, 0.3]]); grain(b, r, 0, 700, 0.006, 0.35)
  for (let i = 0; i < 260; i++) b[i] *= i / 260
  return b
}
/** Свист сквозь зубы: почти чистый тон с воздухом. */
export function whistle(r: Random, midi: number): Buf {
  const b = blank(2.2), f = hz(midi); let p = 0
  for (let i = 0; i < b.length; i++) { const t = i / RATE, sway = Math.min(1, Math.max(0, (t - 0.18) / 0.3)); p += (f * (1 - 0.05 * Math.exp(-t / 0.03) + 0.009 * sway * Math.sin(2 * Math.PI * 5.6 * t))) / RATE; b[i] = (Math.sin(2 * Math.PI * p) + 0.05 * Math.sin(4 * Math.PI * p)) * Math.min(1, t / 0.05) * 0.6 }
  hiss(b, r, { sec: 2.2, f: f * 1.02, q: 5, level: [[0, 0], [0.04, 0.3], [0.2, 0.12], [2.2, 0.1]] })
  return b
}
/** Щелчок языком: «клок», форма рта задаёт высоту. */
export function click(r: Random, midi: number): Buf { const b = blank(0.16), f = hz(midi); ring(b, 0, f, [[1, 1, 0.016], [2.4, 0.35, 0.008]]); bubble(b, 0, f * 1.25, f * 0.8, 0.045, 0.8, 0.04); grain(b, r, 0, f * 2.2, 0.002, 0.5); return b }
/** Шорох крупы в банке. */
export function shaker(r: Random): Buf { const b = blank(0.12); hiss(b, r, { sec: 0.1, f: 5200, q: 1, level: [[0, 0], [0.03, 0.8], [0.1, 0]] }); for (let i = 0; i < 8; i++) grain(b, r, r() * 0.06, between(r, 3800, 7000), 0.003, 0.5, 2); return b }
/** Ладонь по комку пластилина вместо барабана. */
export function thump(r: Random): Buf { const b = blank(0.24); bubble(b, 0, 170, 62, 0.18, 1, 0.02); hiss(b, r, { sec: 0.04, f: 600, q: 0.8, level: [[0, 0.5], [0.04, 0]] }); return b }
