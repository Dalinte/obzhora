// Полка со звуками: у каждого рецепт, число дублей и громкость в общем ряду. Считаются в свободные минуты до первого нажатия.
import { dice, finish, type Buf, type Random } from './dsp.ts'
import * as I from './instruments.ts'
import * as M from './mouth.ts'
import * as T from './things.ts'

interface Recipe {
  make: (r: Random) => Buf
  /** Сколько разных дублей держать: подряд один и тот же не звучит. */
  takes: number
  gain: number
}
const one = (make: Recipe['make'], gain: number, takes = 1): Recipe => ({ make, gain, takes })

export const SOUNDS = {
  // под рукой у игрока: звучат чаще всех, поэтому тихие
  tick: one(T.tick, 0.16, 3), pluck: one(T.pluck, 0.42, 3), pat: one(T.pat, 0.8, 3), back: one(T.back, 0.45, 2), press: one(T.press, 0.45, 2), paper: one(T.paper, 0.45, 2), nope: one(M.nope, 0.55, 2),
  // обед
  bell: one(T.bell, 0.72), open: one(M.open, 0.62, 3), suck: one(M.suck, 0.4, 2), crunch: one(M.crunch, 1, 4), chew: one(M.chew, 0.62, 6), gulp: one(M.gulp, 0.85, 3), plop: one(M.plop, 0.62, 2),
  rumble: one(M.rumble, 0.85, 3), sigh: one(M.sigh, 0.72, 2), burp: one(M.burp, 0.85, 3), drain: one(M.drain, 0.34, 2), wow: one(M.wow, 0.72, 2),
  // настроения
  lick: one(M.lick, 0.5, 2), whine: one(M.whine, 0.45, 2), yawn: one(M.yawn, 0.6), snore: one(M.snore, 0.6, 2), whew: one(M.whew, 0.32, 2), wish: one(M.wish, 0.6), oops: one(M.oops, 0.9), squeeze: one(M.squeeze, 0.85), stuck: one(M.stuck, 0.95),
  // город
  oven: one(T.oven, 0.6, 2), cheese: one(T.cheese, 0.5), cellar: one(T.cellar, 0.55), smoke: one(T.smoke, 0.6), mill: one(T.mill, 0.5, 2), moo: one(M.moo, 0.6), grater: one(T.grater, 0.45), ice: one(T.ice, 0.4), pip: one(T.pip, 0.36, 2), deflate: one(T.deflate, 0.42),
  stretch: one(T.stretch, 0.55, 2), crumbs: one(T.crumbs, 0.45, 2), unwrap: one(T.unwrap, 0.6), wagon: one(T.wagon, 0.42, 2), trays: one(T.trays, 0.4), sparkle: one(T.sparkle, 0.4), cheer: one(M.cheer, 0.42), pour: one(M.pour, 0.7), douse: one(T.douse, 0.6),
  // вечер
  fire: one(T.fire, 0.5), crickets: one(T.crickets, 0.1),
} satisfies Record<string, Recipe>
export type SoundName = keyof typeof SOUNDS

interface Instrument { make: (r: Random, midi: number) => Buf; /** На каких нотах посчитан. */ notes: number[]; gain: number }
export const BAND = {
  tuba: { make: I.tuba, notes: [29, 34, 39, 44], gain: 0.62 },
  bassoon: { make: I.bassoon, notes: [46, 52, 58, 64], gain: 0.5 },
  ukulele: { make: I.ukulele, notes: [57, 62, 67, 72, 77, 82], gain: 0.42 },
  xylophone: { make: I.xylophone, notes: [67, 75, 83, 91], gain: 0.42 },
  chime: { make: I.chime, notes: [72, 80, 88], gain: 0.5 },
  kettle: { make: I.kettle, notes: [55, 62, 69, 76], gain: 0.5 },
  whistle: { make: I.whistle, notes: [70, 77, 84], gain: 0.24 },
  click: { make: I.click, notes: [82], gain: 0.4 },
  shaker: { make: (r: Random) => I.shaker(r), notes: [60], gain: 0.16 },
  thump: { make: (r: Random) => I.thump(r), notes: [60], gain: 0.4 },
} satisfies Record<string, Instrument>
export type InstrumentName = keyof typeof BAND

/** Все заготовки по порядку: сначала то, что понадобится первым. */
export const SHELF: string[] = [
  ...Object.entries(SOUNDS).flatMap(([name, s]) => Array.from({ length: s.takes }, (_, i) => `${name}/${i}`)),
  ...Object.entries(BAND).flatMap(([name, s]) => s.notes.map((n) => `${name}:${n}`)),
]
/** Посчитать одну заготовку: «chew/2» это третий дубль жевка, «tuba:34» нота тубы. */
export function render(key: string): Buf {
  const r = dice([...key].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 7)), [name, note] = key.split(':')
  if (note) return finish((BAND[name as InstrumentName] as Instrument).make(r, Number(note)))
  return finish(SOUNDS[key.split('/')[0] as SoundName].make(r))
}
/** Ближайшая посчитанная нота инструмента. */
export const nearest = (name: InstrumentName, midi: number) => BAND[name].notes.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a))
