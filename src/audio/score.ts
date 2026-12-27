// Ноты «Обжоры», всё сочинено для этой игры. Строка нот читается слева направо: «C4:1» нота на четверть, «r:.5» пауза в восьмую.
import type { InstrumentName } from './bank.ts'

export interface Note { /** Доля от начала такта. */ at: number; who: InstrumentName; midi: number; /** Сколько долей держать. */ len: number; gain: number; pan?: number }
/** Пьеса: такт за тактом, без конца. pass: который раз звучит круг, по нему меняется состав. */
export interface Tune {
  bpm: number
  /** Долей в такте. */
  beats: number
  /** Тактов в круге. */
  bars: number
  /** Восьмые качаются: вторая чуть опаздывает. */
  swing: number
  play(bar: number, pass: number): Note[]
  /** Доиграла круг и передала слово другой пьесе. */
  then?: 'camp'
}

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
/** «F#4», «Bb3» в номер ноты. */
export function midi(name: string): number { const m = /^([A-G])([#b]?)(\d)$/.exec(name); if (!m) throw new Error(`Не нота: ${name}`); return STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1) }
type Line = { at: number; midi: number; len: number }[]
/** Мелодия, разрезанная на такты. Каждый такт отделён чертой, лишняя или потерянная доля сразу видна: сумма обязана сойтись. */
export function line(text: string, beats: number): Line[] {
  return text.trim().split('|').map((bar, i) => {
    let at = 0; const out: Line = []
    for (const word of bar.trim().split(/\s+/)) { const [n, l] = word.split(':'), len = Number(l); if (!(len > 0)) throw new Error(`Такт ${i + 1}: ${word}`); if (n !== 'r') out.push({ at, midi: midi(n), len }); at += len }
    if (Math.abs(at - beats) > 1e-6) throw new Error(`Такт ${i + 1}: долей ${at} вместо ${beats}`)
    return out
  })
}
/** Аккорды: бас, квинта для второго шага и четыре струны укулеле. */
const CHORD: Record<string, { bass: number; fifth: number; strum: number[] }> = {
  F: { bass: 41, fifth: 36, strum: [65, 69, 72, 77] }, Gm: { bass: 43, fifth: 38, strum: [67, 70, 74, 79] }, C7: { bass: 36, fifth: 43, strum: [64, 67, 70, 76] }, D7: { bass: 38, fifth: 45, strum: [66, 69, 72, 74] },
  A7: { bass: 45, fifth: 40, strum: [64, 67, 73, 76] }, Dm: { bass: 38, fifth: 45, strum: [65, 69, 74, 77] }, Bb: { bass: 34, fifth: 41, strum: [65, 70, 74, 77] }, G7: { bass: 43, fifth: 38, strum: [65, 67, 71, 74] },
  Bbm: { bass: 34, fifth: 41, strum: [65, 70, 73, 77] }, Am: { bass: 45, fifth: 40, strum: [64, 69, 72, 76] },
}
const words = (s: string) => s.trim().split(/\s+/)

// ───────── Тема города: зверь идёт вперевалку ─────────
// Пять частей по восемь тактов, 96 ударов в минуту: круг длится 100 секунд. Каждый круг ведут другие инструменты.
const WALK = line(`
  F3:1 C4:.5 B3:.5 C4:.5 D4:.5 A3:1 | r:.5 A3:.5 G3:.5 A3:.5 C4:1 F3:1 | G3:1 D4:.5 C#4:.5 D4:.5 E4:.5 Bb3:1 | r:.5 Bb3:.5 A3:.5 G3:.5 E3:1 C3:1 |
  F3:1 C4:.5 B3:.5 C4:.5 F4:.5 D4:1 | r:.5 D4:.5 C4:.5 A3:.5 F#3:1 A3:1 | Bb3:.5 D4:.5 G4:1 E4:.5 C4:.5 Bb3:.5 G3:.5 | F3:1 r:1 C3:.5 C3:.5 F3:1`, 4)
const STROLL = line(`
  A3:.5 C4:.5 F4:1 E4:.5 F4:.5 C4:1 | C#4:.5 E4:.5 G4:1 F4:.5 E4:.5 C#4:1 | D4:1 F4:.5 E4:.5 D4:.5 C4:.5 A3:1 | Bb3:.5 D4:.5 F4:1 D4:1 r:1 |
  C4:1 A3:.5 G#3:.5 A3:.5 C4:.5 F4:1 | E4:1 Bb3:.5 A3:.5 Bb3:.5 G3:.5 E3:1 | F3:1 A3:.5 C4:.5 A3:1 F3:1 | r:1 E3:.5 G3:.5 C4:1 r:1`, 4)
const SKIP = line(`
  D5:.5 r:.5 D5:.5 F5:.5 E5:.5 F5:.5 D5:1 | Bb4:.5 r:.5 Bb4:.5 D5:.5 C5:1 r:1 | C5:.5 r:.5 C5:.5 F5:.5 E5:.5 F5:.5 C5:1 | A4:.5 r:.5 A4:.5 C5:.5 Bb4:.5 A4:.5 F4:1 |
  B4:.5 r:.5 D5:.5 B4:.5 F5:1 D5:1 | G5:.5 F5:.5 D5:.5 B4:.5 G4:1 r:1 | C5:.5 E5:.5 G5:.5 Bb5:.5 A5:.5 G5:.5 E5:1 | r:1 C5:.5 D5:.5 E5:.5 G5:.5 C5:1`, 4)
/** Туба солирует, языки щёлкают в ответ, наверху кто-то насвистывает. */
const GRUMBLE = line(`
  D2:1 r:1 F2:.5 A2:.5 D3:1 | Bb2:.5 A2:.5 G2:1 r:2 | D2:1 r:1 F2:.5 G#2:.5 A2:1 | C#3:.5 Bb2:.5 A2:1 r:2 |
  D3:1 C3:.5 A2:.5 F2:1 D2:1 | Bb2:1 A2:.5 F2:.5 D2:1 r:1 | G2:1 A2:.5 Bb2:.5 D3:1 Bb2:1 | C3:1 G2:1 E2:1 C2:1`, 4)
const AIR = line(`
  A4:3 F4:1 | G4:3 r:1 | A4:2 D5:2 | C#5:3 r:1 | D5:2 C5:1 A4:1 | Bb4:3 r:1 | Bb4:1.5 A4:.5 G4:2 | E4:2 G4:1 r:1`, 4)
const TOWN: { tune: Line[]; chords: string[] }[] = [
  { tune: WALK, chords: words('F F Gm C7 F D7 Gm/C7 F') }, { tune: STROLL, chords: words('F A7 Dm Bb F C7 F C7') }, { tune: SKIP, chords: words('Bb Bb F F G7 G7 C7 C7') },
  { tune: GRUMBLE, chords: words('Dm Gm Dm A7 Dm Bb Gm C7') }, { tune: WALK, chords: words('F F Gm C7 F D7 Gm/C7 F') },
]
type Lead = { who: InstrumentName; up: number; gain: number; hold: number }
const BASSOON: Lead = { who: 'bassoon', up: 0, gain: 0.9, hold: 0.82 }, PLUCK: Lead = { who: 'ukulele', up: 12, gain: 1.15, hold: 1.6 }, WOOD: Lead = { who: 'xylophone', up: 24, gain: 0.8, hold: 2 }, LIPS: Lead = { who: 'whistle', up: 24, gain: 0.8, hold: 0.9 }
/** Кто ведёт каждую часть на каком круге. Шесть кругов, это десять минут без повтора состава. */
const LEADS: Lead[][] = [
  [BASSOON, PLUCK, WOOD, LIPS, BASSOON], [PLUCK, BASSOON, LIPS, WOOD, PLUCK], [WOOD, PLUCK, WOOD, LIPS, BASSOON],
  [BASSOON, LIPS, PLUCK, LIPS, WOOD], [PLUCK, WOOD, LIPS, PLUCK, BASSOON], [LIPS, BASSOON, WOOD, LIPS, PLUCK],
]
const chordsOf = (c: string, beat: number) => CHORD[c.split('/')[beat >= 2 ? 1 : 0] ?? c.split('/')[0]] ?? CHORD[c.split('/')[0]]

function town(bar: number, pass: number, menu = false): Note[] {
  // На каждом втором круге последняя часть отдыхает: без барабана и шороха.
  const part = Math.floor(bar / 8), light = menu || (pass % 2 === 1 && part === 4), i = bar % 8, { tune, chords } = TOWN[part], lead = LEADS[pass % LEADS.length][part], out: Note[] = [], solo = tune === GRUMBLE, high = tune === SKIP
  const add = (at: number, who: InstrumentName, m: number, len: number, gain: number, pan = 0) => out.push({ at, who, midi: m, len, gain, pan })
  if (solo) {
    for (const n of tune[i]) add(n.at, 'tuba', n.midi, n.len * 0.85, 1.05, -0.1)
    for (const n of AIR[i]) add(n.at, lead.who, n.midi + (lead.who === 'whistle' || lead.who === 'xylophone' ? 12 : 0), n.len * lead.hold, lead.gain * 0.7, 0.25)
    for (const [at, m] of i % 2 ? [[2, 84], [2.5, 79], [3, 87]] : [[1, 82], [1.5, 87]]) add(at, 'click', m, 0.2, 0.9, 0.35)
  } else {
    const up = high ? (lead.who === 'xylophone' ? 12 : 0) : lead.up
    for (const n of tune[i]) add(n.at, lead.who, n.midi + up, n.len * lead.hold, lead.gain * (n.at === 0 ? 1.1 : 1), lead.who === 'bassoon' ? -0.15 : 0.15)
    // Второй круг и дальше: ксилофон или свист подпевает концам фраз.
    if (pass % 2 && i % 4 === 3 && lead.who !== 'xylophone') for (const n of chordsOf(chords[i], 3).strum.slice(1)) add(2.5 + 0.25 * (n % 3), 'xylophone', n + 12, 0.5, 0.45, 0.4)
  }
  // Туба топает на «раз» и «три», укулеле отвечает на «два» и «четыре».
  if (!solo) { add(0, 'tuba', chordsOf(chords[i], 0).bass, 0.7, light ? 0.6 : 0.9, -0.1); if (i % 8 !== 7) add(2, 'tuba', chords[i].includes('/') ? chordsOf(chords[i], 2).bass : chordsOf(chords[i], 2).fifth, 0.6, light ? 0.45 : 0.72, -0.1) }
  for (const at of solo ? [1, 3] : i % 2 ? [1, 2.5, 3] : [1, 3]) chordsOf(chords[i], at).strum.forEach((m, k) => add(at + k * 0.022, 'ukulele', m, solo ? 0.3 : 0.45, (at % 1 ? 0.3 : 0.45) * (light ? 0.8 : 1), -0.35))
  if (!light) { for (const at of [0.5, 1.5, 2.5, 3.5]) add(at, 'shaker', 60, 0.2, at % 2 === 1.5 ? 0.9 : 0.55, 0.5); if (!solo) { add(0, 'thump', 60, 0.3, 0.6); if (i % 4 === 3) { add(3, 'click', 84, 0.2, 0.7, 0.4); add(3.5, 'click', 79, 0.2, 0.7, 0.4) } } }
  return out
}

// ───────── Опасность: крадёмся на цыпочках ─────────
const CREEP = line(`D2:.5 r:1.5 F2:.5 r:1.5 | A2:.5 r:1.5 G#2:.5 r:1.5 | G2:.5 r:1.5 F2:.5 r:1.5 | E2:.5 r:1 E2:.5 A2:.5 r:1.5 | D2:.5 r:1.5 F2:.5 r:1.5 | Bb2:.5 r:1.5 A2:.5 r:1.5 | G2:.5 r:.5 G#2:.5 r:.5 A2:.5 r:1.5 | D2:.5 r:1 A2:.5 D2:.5 r:1.5`, 4)
const PEEP = line(`r:4 | r:2 D4:.5 E4:.5 F4:.5 r:.5 | r:4 | r:2 G4:.5 F4:.5 C#4:.5 r:.5 | r:4 | r:2 F4:.5 E4:.5 D4:.5 r:.5 | r:4 | r:1 A3:.5 G#3:.5 A3:.5 r:1.5`, 4)
function danger(bar: number, pass: number): Note[] {
  const out: Note[] = CREEP[bar].map((n) => ({ at: n.at, who: 'tuba', midi: n.midi, len: 0.38, gain: 0.8, pan: -0.15 }))
  for (const n of PEEP[bar]) out.push({ at: n.at, who: pass % 2 ? 'ukulele' : 'bassoon', midi: n.midi + (pass % 2 ? 12 : 0), len: 0.34, gain: 0.75, pan: 0.15 })
  // Часы: щелчки языком то громче, то тише.
  for (let b = 0; b < 4; b++) out.push({ at: b, who: 'click', midi: b % 2 ? 77 : 84, len: 0.2, gain: b % 2 ? 0.45 : 0.65, pan: b % 2 ? 0.35 : -0.35 })
  if (bar % 2) for (const m of [65, 69, 74]) out.push({ at: 1, who: 'ukulele', midi: m, len: 0.14, gain: 0.35, pan: -0.3 })
  return out
}

// ───────── Привал: колыбельная из котла ─────────
const LULL = line(`
  A4:1.5 C5:.5 E5:1 | D5:2 F4:1 | G4:1 Bb4:1 A4:1 | G4:3 | A4:1.5 C5:.5 E5:1 | F5:2 D5:1 | Bb4:1 G4:.5 A4:.5 G4:1 | F4:3 |
  D5:1.5 F5:.5 D5:1 | C5:2 A4:1 | Bb4:1 D5:1 C5:.5 Bb4:.5 | A4:3 | G4:1.5 A4:.5 Bb4:1 | A4:1 F4:1 D4:1 | E4:1 G4:1 C4:1 | F4:3`, 3)
const LULL_CHORDS = words('F F Gm C7 F Dm Gm F Bb F Gm Am Gm Dm C7 F')
function lull(bar: number, pass: number): Note[] {
  const c = CHORD[LULL_CHORDS[bar]], out: Note[] = LULL[bar].map((n) => ({ at: n.at, who: 'kettle', midi: n.midi, len: n.len + 1.5, gain: 0.95, pan: 0.1 }))
  out.push({ at: 0, who: 'tuba', midi: c.bass, len: 2, gain: 0.32, pan: -0.1 })
  // Укулеле перебирает всё реже: к концу круга засыпает и оно.
  ;(bar < 8 || pass % 2 ? [0, 1, 2, 3, 2, 1] : [0, 2, 3]).forEach((s, i, all) => out.push({ at: (i * 3) / all.length, who: 'ukulele', midi: c.strum[s], len: 1.2, gain: 0.34, pan: -0.3 }))
  if (bar % 4 === 3) out.push({ at: 1, who: 'whistle', midi: c.strum[2] + 12, len: 1.8, gain: 0.22, pan: 0.35 })
  return out
}

// ───────── Победа и проигрыш ─────────
const PARADE = line(`F4:.5 F4:.5 C5:.5 B4:.5 C5:.5 D5:.5 A4:1 | Bb4:.5 D5:.5 G5:1 E5:.5 C5:.5 Bb4:.5 G4:.5 | F4:1 r:.5 C5:.5 F5:2 | r:4`, 4)
function parade(bar: number): Note[] {
  const out: Note[] = [], c = ['F', 'Gm/C7', 'F', ''][bar]
  if (!c) return out
  for (const n of PARADE[bar]) { out.push({ at: n.at, who: 'bassoon', midi: n.midi - 12, len: n.len * 0.85, gain: 0.95, pan: -0.15 }); out.push({ at: n.at, who: 'xylophone', midi: n.midi + 12, len: 1, gain: 0.75, pan: 0.2 }) }
  for (const b of bar === 2 ? [0, 2] : [0, 1, 2, 3]) { const h = chordsOf(c, b); out.push({ at: b, who: 'tuba', midi: b % 2 ? h.fifth : h.bass, len: 0.7, gain: 1, pan: -0.1 }, { at: b, who: 'thump', midi: 60, len: 0.3, gain: 0.9 }); h.strum.forEach((m, k) => out.push({ at: b + (bar === 2 ? 0 : 0.5) + k * 0.02, who: 'ukulele', midi: m, len: bar === 2 ? 1.6 : 0.35, gain: 0.55, pan: -0.35 })) }
  return out
}
const SORRY = line(`F3:1 C4:.5 B3:.5 Bb3:1 G#3:1 | r:.5 G#3:.5 G3:.5 F3:.5 E3:2 | r:1 C3:.5 E3:.5 F3:2 | r:4`, 4)
function sorry(bar: number, pass: number): Note[] {
  // Один раз фагот извиняется, потом укулеле тихо перебирает струны, пока игрок читает совет.
  if (!pass) return SORRY[bar].map((n) => ({ at: n.at, who: 'bassoon', midi: n.midi, len: n.len * 0.92, gain: 0.8, pan: -0.15 }))
  const c = CHORD[['Dm', 'Bb', 'F', 'C7'][bar]], out: Note[] = c.strum.map((m, i) => ({ at: [0, 1, 2, 2.5][i], who: 'ukulele', midi: m, len: 2, gain: 0.5, pan: -0.2 }))
  if (bar === 0 && pass % 2 === 0) out.push({ at: 2, who: 'xylophone', midi: 81, len: 1, gain: 0.35, pan: 0.3 })
  return out
}

export const TUNES = {
  menu: { bpm: 88, beats: 4, bars: 40, swing: 0.07, play: (b, p) => town(b, p + 1, true) },
  town: { bpm: 96, beats: 4, bars: 40, swing: 0.08, play: (b, p) => town(b, p) },
  danger: { bpm: 96, beats: 4, bars: 8, swing: 0.08, play: danger },
  camp: { bpm: 76, beats: 3, bars: 16, swing: 0, play: lull },
  won: { bpm: 108, beats: 4, bars: 4, swing: 0.05, play: parade, then: 'camp' },
  lost: { bpm: 72, beats: 4, bars: 4, swing: 0, play: sorry },
} satisfies Record<string, Tune>
