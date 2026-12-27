// Звуки вещей: пластилин, бумага, звонок, повозка, здания.
import { between, blank, bubble, creak, grain, hiss, ring, type Buf, type Random } from './dsp.ts'

const WOOD = [[1, 1, 0.045], [2.7, 0.5, 0.022], [5.2, 0.25, 0.012]] as const
const BRASS = [[1, 0.8, 0.42], [2.004, 0.5, 0.3], [2.74, 0.42, 0.2], [4.1, 0.25, 0.12], [5.43, 0.2, 0.08]] as const
const GLASS = [[1, 1, 0.16], [2.32, 0.5, 0.1], [4.25, 0.25, 0.06]] as const

/** Звонок к обеду: молоточек дважды стукнул по латунной чашке. */
export function bell(r: Random): Buf {
  const b = blank(1.6), f = 1397
  for (const [t, g] of [[0, 1], [0.13, 0.75]]) { grain(b, r, t, 3800, 0.003, 0.9 * g); ring(b, t, f, BRASS, g); ring(b, t, f * 1.004, [[1, 0.35, 0.5]], g) }
  return b
}
/** Шлепок ладонью по пластилину: здание встало на участок. */
export function pat(r: Random): Buf {
  const b = blank(0.24), k = between(r, 0.92, 1.08)
  bubble(b, 0, 260 * k, 78 * k, 0.13, 1.1, 0.02); hiss(b, r, { sec: 0.06, f: 900 * k, q: 0.8, level: [[0, 1.1], [0.015, 0.7], [0.06, 0]] })
  hiss(b, r, { at: 0.03, sec: 0.14, f: [[0, 700], [0.14, 300]], q: 1.6, level: [[0, 0], [0.03, 0.35], [0.14, 0]] })
  return b
}
/** Комок оторвали от стола: «чпок». */
export function pluck(r: Random): Buf {
  const b = blank(0.13), k = between(r, 0.94, 1.06)
  bubble(b, 0, 240 * k, 820 * k, 0.075, 1, 0.08); hiss(b, r, { sec: 0.05, f: 1500, q: 1, level: [[0, 0.35], [0.05, 0]] })
  return b
}
/** Вернул здание: тот же «чпок» задом наперёд. */
export function back(r: Random): Buf {
  const b = blank(0.24)
  bubble(b, 0, 760, 230, 0.11, 0.9, 0.4); bubble(b, 0.11, 200, 100, 0.08, 0.7, 0.05); hiss(b, r, { sec: 0.12, f: [[0, 1800], [0.12, 600]], q: 1.4, level: [[0, 0], [0.09, 0.3], [0.12, 0]] })
  return b
}
/** Навёл на другой квартал: ноготок тихо стукнул по дереву. */
export function tick(r: Random): Buf { const b = blank(0.08); ring(b, 0, between(r, 1020, 1100), WOOD, 0.7); grain(b, r, 0, 2400, 0.002, 0.3); return b }
/** Пуговица из пластилина вдавилась и отскочила. */
export function press(r: Random): Buf { const b = blank(0.16); ring(b, 0, 520, WOOD, 1); bubble(b, 0.002, 330, 170, 0.06, 0.8, 0.05); bubble(b, 0.07, 300, 560, 0.05, 0.45, 0.2); grain(b, r, 0, 1800, 0.003, 0.5); return b }
/** Страница: бумага взметнулась, прошуршала и легла. */
export function paper(r: Random): Buf {
  const b = blank(0.55)
  hiss(b, r, { sec: 0.4, f: [[0, 1500], [0.2, 4200], [0.4, 2200]], q: 0.9, level: [[0, 0], [0.012, 0.3], [0.2, 0.75], [0.32, 0.3], [0.4, 0]] })
  for (let i = 0; i < 26; i++) grain(b, r, r() ** 0.8 * 0.36, between(r, 2200, 6500), 0.003, between(r, 0.3, 1.1), 2)
  bubble(b, 0.38, 210, 110, 0.07, 0.5, 0.05); hiss(b, r, { at: 0.38, sec: 0.08, f: 1200, q: 0.8, level: [[0, 0.5], [0.08, 0]] })
  return b
}
/** Подарок развернули: шелестит обёртка, хлопнула крышка. */
export function unwrap(r: Random): Buf {
  const b = blank(0.6)
  for (let i = 0; i < 48; i++) grain(b, r, r() * 0.36, between(r, 1500, 7000), between(r, 0.002, 0.007), between(r, 0.3, 1), 2.5)
  hiss(b, r, { sec: 0.36, f: [[0, 2400], [0.36, 5200]], q: 1, level: [[0, 0], [0.1, 0.3], [0.3, 0.5], [0.36, 0]] }); bubble(b, 0.38, 210, 900, 0.07, 1.2, 0.05); ring(b, 0.38, 640, WOOD, 0.8)
  return b
}
/** Сыплются сухие крошки: лёгкая дробь, каждая чуть выше прошлой. */
export function crumbs(r: Random): Buf {
  const b = blank(0.5)
  for (let i = 0; i < 12; i++) { const t = (i / 12) ** 0.8 * 0.34 + r() * 0.014; ring(b, t, 1250 * 1.055 ** i * between(r, 0.97, 1.03), [[1, 0.6, 0.02], [2.7, 0.3, 0.01]], 1 - i * 0.05); grain(b, r, t, between(r, 2600, 5200), 0.003, 0.8, 2) }
  return b
}
/** Улучшение: пластилин тянут вверх, «у-у-ип», и здание подросло. */
export function stretch(r: Random): Buf {
  const b = blank(0.42)
  bubble(b, 0, 190, 640, 0.3, 0.9, 0.5); bubble(b, 0, 382, 1290, 0.3, 0.3, 0.5); creak(b, r, { sec: 0.28, rate: [[0, 40], [0.28, 170]], level: [[0, 0], [0.1, 0.25], [0.28, 0]], body: [[900, 1], [1900, 0.7]] }); bubble(b, 0.3, 500, 1150, 0.05, 0.9, 0.05)
  return b
}
/** Печь: огонь пыхнул «ф-фух», угли щёлкнули. */
export function oven(r: Random): Buf {
  const b = blank(0.62)
  hiss(b, r, { sec: 0.5, f: [[0, 260], [0.1, 900], [0.5, 300]], q: 0.8, level: [[0, 0], [0.07, 1], [0.2, 0.5], [0.5, 0]], kind: 'low' }); hiss(b, r, { sec: 0.45, f: [[0, 700], [0.12, 1500], [0.45, 600]], q: 1.1, level: [[0, 0], [0.08, 0.5], [0.45, 0]] })
  for (let i = 0; i < 9; i++) grain(b, r, 0.12 + r() * 0.36, between(r, 1400, 3600), 0.004, between(r, 0.8, 2.2), 2)
  bubble(b, 0.02, 120, 210, 0.16, 0.8, 0.3)
  return b
}
/** Сыр созрел: головка скрипнула под пальцем дважды и пустила пузырь. */
export function cheese(r: Random): Buf {
  const b = blank(0.46)
  for (const [t, f] of [[0, 760], [0.13, 1010]]) { let p = 0; const s = Math.round(t * 44100), n = Math.round(0.1 * 44100); for (let i = 0; i < n; i++) { const k = i / n; p += (f * (1 + 0.28 * k) * (1 + 0.05 * Math.sin(k * 60))) / 44100; b[s + i] += (Math.sin(2 * Math.PI * p) + 0.45 * Math.sin(4 * Math.PI * p) + 0.25 * Math.sin(6 * Math.PI * p)) * 0.55 * Math.sin(Math.PI * k) ** 0.7 } }
  bubble(b, 0.28, 300, 760, 0.1, 1, 0.15); hiss(b, r, { sec: 0.22, f: 2600, q: 2, level: [[0, 0], [0.05, 0.12], [0.22, 0]] })
  return b
}
/** Погреб: дверца скрипнула, капля упала в темноту. */
export function cellar(r: Random): Buf {
  const b = blank(0.75)
  creak(b, r, { sec: 0.26, rate: [[0, 38], [0.26, 74]], level: [[0, 0], [0.08, 0.7], [0.26, 0]], body: [[380, 1], [980, 0.8], [1900, 0.4]] })
  for (const [t, g] of [[0.3, 1], [0.44, 0.35], [0.58, 0.14]]) { bubble(b, t, 640, 1240, 0.05, g, 0.08); ring(b, t, 1240, [[1, 0.2, 0.08]], g) }
  return b
}
/** Коптильня: дым вырвался из трубы долгим «п-ш-ш». */
export function smoke(r: Random): Buf {
  const b = blank(0.75)
  bubble(b, 0, 150, 90, 0.1, 0.9, 0.05); hiss(b, r, { sec: 0.7, f: [[0, 1900], [0.15, 3200], [0.7, 1100]], q: 0.8, level: [[0, 0.9], [0.05, 0.6], [0.3, 0.42], [0.7, 0]] }); hiss(b, r, { sec: 0.4, f: 420, q: 1, level: [[0, 0.8], [0.4, 0]] })
  return b
}
/** Мельница: деревянные шестерни отстучали «тр-р-рык». */
export function mill(r: Random): Buf {
  const b = blank(0.65)
  for (let i = 0; i < 9; i++) ring(b, 0.02 + i * 0.055 + r() * 0.006, (i % 2 ? 610 : 480) * between(r, 0.97, 1.03), WOOD, 0.9 - i * 0.05)
  creak(b, r, { at: 0.1, sec: 0.45, rate: [[0, 30], [0.45, 52]], level: [[0, 0], [0.2, 0.3], [0.45, 0]], body: [[540, 1], [1300, 0.6]] })
  return b
}
/** Тёрка: сыр прошёл по зубчикам туда и обратно. */
export function grater(r: Random): Buf {
  const b = blank(0.45)
  for (const [t, f] of [[0, 2300], [0.2, 2900]]) for (let i = 0; i < 13; i++) grain(b, r, t + i * 0.012, f * (1 + i * 0.02), 0.004, 0.5 + 0.7 * Math.sin((Math.PI * i) / 12), 2)
  return b
}
/** Лёд звякнул в ведре. */
export function ice(r: Random): Buf { const b = blank(0.55); for (let i = 0; i < 5; i++) ring(b, i * 0.05 + r() * 0.025, between(r, 1500, 2700), GLASS, 0.8 - i * 0.1); return b }
/** Прибавка упала на продукт: маленький пузырь. */
export function pip(r: Random): Buf { const b = blank(0.12); bubble(b, 0, 480, 1020, 0.07, 1, 0.15); grain(b, r, 0, 2600, 0.002, 0.2); return b }
/** Рыба теряет свежесть: сдулась «п-ф-ф» вниз. */
export function deflate(r: Random): Buf { const b = blank(0.4); hiss(b, r, { sec: 0.32, f: [[0, 1700], [0.32, 500]], q: 1.5, level: [[0, 0.7], [0.1, 0.5], [0.32, 0]] }); bubble(b, 0.02, 420, 150, 0.28, 0.7, 0.2); return b }
/** Повозка поехала: колёса стучат по брусчатке, ось поскрипывает. */
export function wagon(r: Random): Buf {
  const b = blank(1.05)
  for (let i = 0, t = 0; i < 9; i++) { ring(b, t, (i % 2 ? 330 : 270) * between(r, 0.96, 1.05), WOOD, i % 2 ? 0.7 : 1); bubble(b, t, 150, 80, 0.05, 0.7, 0.04); grain(b, r, t, 1500, 0.004, 0.5); t += i % 2 ? 0.13 : 0.085 }
  creak(b, r, { at: 0.12, sec: 0.24, rate: [[0, 44], [0.24, 90]], level: [[0, 0], [0.1, 0.35], [0.24, 0]], body: [[720, 1], [1650, 0.7]] }); creak(b, r, { at: 0.56, sec: 0.26, rate: [[0, 80], [0.26, 42]], level: [[0, 0], [0.1, 0.35], [0.26, 0]], body: [[640, 1], [1500, 0.7]] })
  return b
}
/** Три подноса встали на прилавок. */
export function trays(r: Random): Buf { const b = blank(0.42); for (let i = 0; i < 3; i++) { ring(b, i * 0.085, 420 * 1.122 ** i, WOOD, 0.9); ring(b, i * 0.085 + 0.004, 1680 * 1.122 ** i, [[1, 0.18, 0.07]], 1); grain(b, r, i * 0.085, 2000, 0.002, 0.4) } return b }
/** Костёр погас: «п-ш-ш» с последними искрами. */
export function douse(r: Random): Buf { const b = blank(0.85); hiss(b, r, { sec: 0.8, f: [[0, 5200], [0.8, 1700]], q: 0.7, level: [[0, 0], [0.02, 0.9], [0.2, 0.5], [0.8, 0]] }); for (let i = 0; i < 10; i++) grain(b, r, r() ** 1.5 * 0.55, between(r, 1200, 3500), 0.004, 1.4, 2); return b }
/** Искры праздника: россыпь стекляшек вверх. */
export function sparkle(r: Random): Buf { const b = blank(1.1); for (let i = 0; i < 16; i++) ring(b, (i / 16) * 0.55 + r() * 0.03, 1397 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12 + Math.floor(i / 5) * 0.5), [[1, 0.5, 0.11], [2.76, 0.16, 0.05]], 0.4 + r() * 0.6); return b }

/** Костёр: щелчки поленьев и ровное дыхание огня. Кусок замкнут в кольцо, стык не слышен. */
export function fire(r: Random): Buf {
  return loop(7, (b, sec) => {
    hiss(b, r, { sec, f: 330, q: 0.7, kind: 'low', level: 0.09 }); hiss(b, r, { sec, f: 950, q: 0.8, level: 0.03 })
    for (let i = 0; i < 46; i++) grain(b, r, r() * (sec - 0.1), between(r, 700, 3800), between(r, 0.002, 0.007), 0.12 + 1.1 * r() ** 4, 2)
  })
}
/** Сверчки: двое перекликаются, третий далеко. */
export function crickets(r: Random): Buf {
  return loop(8, (b, sec) => {
    for (const [f, every, from, gain] of [[4150, 1.32, 0.2, 0.5], [4620, 1.87, 0.9, 0.32], [3890, 2.6, 0.5, 0.18]]) for (let t = from; t < sec - 0.4; t += every * between(r, 0.92, 1.1)) for (let i = 0; i < 4; i++) {
      const s = Math.round((t + i * 0.055) * 44100), n = 1500
      for (let j = 0; j < n && s + j < b.length; j++) b[s + j] += Math.sin((2 * Math.PI * f * j) / 44100) * Math.sin((Math.PI * j) / n) ** 2 * gain * (0.7 + 0.1 * i)
    }
  })
}
/** Хвост куска наплывает на его начало: начало и конец сходятся без щелчка. */
function loop(sec: number, fill: (b: Buf, sec: number) => void): Buf {
  const lap = 0.5, long = blank(sec + lap), n = Math.round(sec * 44100), m = Math.round(lap * 44100)
  fill(long, sec + lap)
  const b = long.slice(0, n)
  for (let i = 0; i < m; i++) { const k = i / m; b[i] = long[i] * Math.sqrt(k) + long[n + i] * Math.sqrt(1 - k) }
  return b
}
