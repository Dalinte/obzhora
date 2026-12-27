// Звук «Обжоры»: переводит журнал ядра, руку игрока и настроение зверя в звуки. Правил игры не знает.
// Подключение: const sound = new GameSound(); дальше звать event, ui, mood и place. Громкость и скорость он берёт из настроек сам.
import { onSettings, tempo } from '../app/settings.ts'
import { PACE } from '../core/pace.ts'
import type { Event, House, State, Uid } from '../core/types.ts'
import type { Mood } from '../scene/beast.ts'
import { type InstrumentName, type SoundName } from './bank.ts'
import { Mixer, type Play, type Voice } from './engine.ts'
import { Music } from './music.ts'

export type Place = 'menu' | 'town' | 'danger' | 'camp' | 'won' | 'lost'
export type Act = 'grab' | 'hover' | 'drop' | 'undo' | 'button' | 'card' | 'no'

/** Зверь сидит в левой части экрана, живот тоже там, повозка справа. */
const BEAST = -0.35, WAGON = 0.4
/** Счёт звенит по пентатонике фа мажора, как и вся игра: любое слагаемое попадает в тон музыке. */
const LADDER = [77, 79, 81, 84, 86, 89, 91, 93]
/** Каким звуком работает здание или прибор. Остальные отзываются пузырьком прибавки. */
const WORKS: Record<string, SoundName> = { oven: 'oven', cheesery: 'cheese', cellar: 'cellar', smokehouse: 'smoke', mill: 'mill', dairy: 'moo', grater: 'grater', ice: 'ice', salt: 'crumbs' }

export class GameSound {
  readonly mixer: Mixer
  private readonly music: Music
  private readonly pace: () => number
  private feeling: Mood = 'wait'
  private where: Place | null = null
  private mouth: Voice | null = null
  /** Какая доля обычного темпа у этого укуса: второй укус обеда короче. */
  private bite = 1
  private part = 0
  private helped = { at: -9, n: 0 }
  private readonly houses = new Map<Uid, string>()
  private readonly done = new Map<string, number>()
  private feasting = false
  private nap: { next: number; count: number; out: boolean } | null = null
  private night: { fire: Voice | null; crickets: Voice | null } = { fire: null, crickets: null }

  /** Без параметров звук живой. Проверка передаёт свой пульт и сама зовёт pump. */
  constructor(mixer = new Mixer(), pace: () => number = tempo) {
    this.mixer = mixer; this.pace = pace; this.music = new Music(mixer)
    onSettings((s) => { mixer.volume('music', s.music); mixer.volume('sfx', s.sfx) })
    if (typeof document !== 'undefined' && !mixer.offline) setInterval(() => this.pump(), 100)
  }

  // ── события журнала ──
  /** Событие журнала в свой момент. before: состояние до команды. */
  event(e: Event, before: State): void {
    switch (e.e) {
      case 'placed': this.remember(e.house); if (this.once('pat', 0.25)) this.play('pat', 0); this.play('pip', 0.16, { gain: 0.6, rate: 0.8 }); break
      case 'upgraded': this.remember(e.house); this.play('stretch', 0); [77, 81, 84].forEach((n, i) => this.note('chime', n, 0.3 + i * 0.09, { gain: 0.7 })); break
      case 'moved': this.play('pluck', 0); this.play('pat', 0.2); break
      case 'gave': this.gave(e, before); break
      case 'bell': this.play('bell', 0); this.mixer.duck(0.55); break
      case 'open': this.bite = e.pace; this.say('open', 0, { len: PACE.open * e.pace + 0.12 }); break
      case 'bite': this.eat(e.chew); break
      case 'part': this.note('chime', LADDER[Math.min(this.part++, LADDER.length - 1)], 0, { gain: 0.9 }); break
      case 'times': this.times(e.mult); break
      case 'flat': this.note('chime', 89, 0, { gain: 0.8 }); this.note('chime', 93, 0.09, { gain: 0.8 }); break
      // Число летит до живота почти весь отрезок fly. Чем оно больше, тем ниже и гуще «бульк».
      case 'fed': { const big = Math.log2(1 + e.satiety / 6); this.play('plop', PACE.fly * 0.9, { rate: Math.max(0.6, 1.3 - 0.16 * big), gain: Math.min(1.35, 0.8 + 0.12 * big), pan: -0.55 }); break }
      case 'page': this.play('paper', 0, { gain: 1.2 }); [65, 69, 72, 77, 81, 84].forEach((n, i) => this.note('ukulele', n, 0.3 + i * 0.045)); this.note('chime', 89, 0.6); this.note('chime', 93, 0.72, { gain: 0.8 }); this.amazed(0.35); break
      case 'crumbs': this.play('crumbs', 0, e.add > 0 ? { pan: 0.3 } : { rate: 0.72, gain: 0.8, pan: 0.3 }); break
      case 'served': this.play('bell', 0, { rate: 1.189, gain: 0.7 }); [72, 77, 81, 84].forEach((n, i) => this.note('ukulele', n, 0.2 + i * 0.03)); break
      case 'gifts': this.play('unwrap', 0); break
      case 'gift': this.play('unwrap', 0, { rate: 1.15, gain: 0.7 }); this.chord([65, 72, 77, 81], 0.3); this.note('chime', 89, 0.42); break
      case 'treat': this.play('cheer', 0, { gain: 0.5, pan: WAGON }); this.play('pour', 0.45, { pan: -0.5 }); break
      case 'hungry': this.growl(); break
      case 'full': this.pleased(e.belly / Math.max(1, before.beast.hunger)); break
      case 'digested': this.play('drain', 0, { pan: -0.5 }); break
      case 'road': this.play('wagon', 0, { pan: WAGON }); break
      case 'camp': this.feasting = true; this.mixer.duck(1, 0.5); this.chord([65, 69, 72, 77], 0); [81, 84, 89].forEach((n, i) => this.note('chime', n, 0.07 + i * 0.1)); this.play('cheer', 0.1, { gain: 0.6, pan: WAGON }); break
      case 'turn': this.feasting = false; this.mixer.duck(1, 0.5); this.play('trays', 0); break
      case 'order': this.say('wish', 0); break
      case 'caught': this.mixer.duck(1, 0.5); this.caught(); break
      case 'won': this.mixer.duck(1, 0.5); this.play('cheer', 0, { pan: WAGON }); this.play('wagon', 0.9, { pan: WAGON }); this.play('wagon', 1.8, { pan: 0.6, gain: 0.5, rate: 1.12 }); break
      case 'course': this.note('chime', 84, 0); this.note('chime', 81, 0.1); break
      case 'taste': this.play('stretch', 0, { rate: 0.8 }); this.amazed(0.3); break
      case 'slept': this.play('snore', 0, { gain: 0.8, pan: BEAST }); break
      case 'mark': this.play('pat', 0, { rate: 0.7 }); break
    }
  }

  /** Укус: втянул, хрустнул, жуёт с разной щеки, глотает. Отрезки те же, что у движения зверя. */
  private eat(chew: number) {
    const k = this.bite, snap = PACE.snap * k, gulp = PACE.gulp * k, time = Math.max(0.2, chew - snap - gulp), fast = this.pace()
    this.part = 0
    this.mouth?.stop(this.mixer.now, 0.05)
    this.play('suck', 0, { pan: BEAST, len: snap })
    this.play('crunch', snap * 0.8, { pan: BEAST })
    // На быстром показе жевки слились бы в кашу: через один.
    const all = Math.max(1, Math.round(time / 0.42)), step = time / all / fast < 0.24 ? 2 : 1
    for (let i = 0; i < all; i += step) { const left = (i / step) % 2 === 0; this.play('chew', snap + (time * (i + 0.18)) / all, { pan: BEAST + (left ? -0.38 : 0.38), rate: left ? 0.94 : 1.07, gain: Math.max(0.6, 1 - i * 0.1) }) }
    this.play('gulp', snap + time + gulp * 0.12, { pan: BEAST })
  }
  /** Блюдо умножило сумму. ×2 это аккорд, ×4 перебор на две октавы, ×8 настоящее «та-да!» с искрами. */
  private times(mult: number) {
    if (mult >= 8) {
      this.mixer.duck(0.3); this.mixer.duck(0.55, 0.3, this.later(1.1))
      this.chord([60, 64, 70, 76], 0, 0.9, 0.14); this.note('tuba', 36, 0, { gain: 1.1, len: 0.15 }); this.note('bassoon', 58, 0, { len: 0.13, gain: 0.8 })
      this.chord([65, 69, 72, 77, 81, 84], 0.17, 1.1); this.note('tuba', 41, 0.17, { gain: 1.3 }); this.note('thump', 60, 0.17, { gain: 1.4 })
      for (const n of [53, 57, 60]) this.note('bassoon', n, 0.17, { len: 0.75, gain: 0.75 })
      ;[77, 81, 84, 89, 93, 96].forEach((n, i) => this.note('xylophone', n, 0.24 + i * 0.05)); this.play('sparkle', 0.4); this.amazed(0.55)
    } else if (mult >= 4) {
      this.chord([65, 69, 72, 77, 81], 0); this.note('tuba', 41, 0, { gain: 1.1, len: 0.6 }); this.note('thump', 60, 0); this.note('bassoon', 57, 0, { len: 0.42, gain: 0.7 }); this.note('bassoon', 60, 0, { len: 0.42, gain: 0.7 })
      ;[77, 81, 84, 89].forEach((n, i) => this.note('xylophone', n, 0.07 + i * 0.065)); this.play('sparkle', 0.3, { gain: 0.45 })
    } else { this.chord([65, 69, 72, 77], 0, 0.95); this.note('tuba', 41, 0, { len: 0.4, gain: 0.9 }); this.note('thump', 60, 0, { gain: 0.8 }); this.note('chime', 84, 0.06, { gain: 0.8 }) }
  }
  /** Здание сработало: его собственный звук один раз, потом по пузырьку на каждого, кому досталось. */
  private gave(e: Extract<Event, { e: 'gave' }>, before: State) {
    const now = this.mixer.now, by = 'house' in e.by ? this.kind(e.by.house, before) : 'tool' in e.by ? e.by.tool : e.by.taste
    if (now - this.helped.at > 0.3 / this.pace()) this.helped = { at: now, n: 0 }
    if (e.satiety < 0) { if (this.once('deflate', 0.3)) this.play('deflate', 0); return }
    const work = WORKS[by], n = this.helped.n++
    if (work && this.once(work, 0.3)) this.play(work, 0)
    this.play('pip', (work ? 0.3 : 0) + n * 0.075, { rate: 2 ** ([0, 2, 4, 7, 9, 12][Math.min(n, 5)] / 12), pan: Math.min(0.4, -0.1 + n * 0.1) })
  }
  private caught() { if (!this.once('caught', 6)) return; this.mouth?.stop(); this.play('lick', 0, { gain: 1.4 }); this.play('douse', 0.45); this.say('oops', 1.05); this.note('bassoon', 53, 1.75, { len: 0.22, gain: 0.8 }); this.note('bassoon', 49, 2, { len: 0.7, gain: 0.8 }) }
  private growl() { if (this.once('growl', 0.6)) this.play('rumble', 0, { pan: BEAST, len: 0.95 }) }
  private amazed(after = 0) { if (this.once('wow', 1.6)) this.say('wow', after) }
  /** Наелся: чаще вздох, иногда отрыжка. Объелся, значит отрыжка вероятнее. */
  private pleased(over = 1) { if (this.once('pleased', 1.5)) this.say(this.mixer.random() < (over > 1.6 ? 0.6 : 0.3) ? 'burp' : 'sigh', 0) }

  // ── рука игрока ──
  ui(what: Act): void {
    switch (what) {
      case 'grab': this.play('pluck', 0); break
      case 'hover': if (this.once('hover', 0.06)) this.play('tick', 0); break
      case 'drop': if (this.once('pat', 0.25)) this.play('pat', 0); break
      case 'undo': this.play('back', 0); break
      case 'button': this.play('press', 0); break
      case 'card': this.play('paper', 0); this.note('ukulele', 72, 0.24, { gain: 0.8 }); this.note('ukulele', 77, 0.34, { gain: 0.9 }); break
      case 'no': if (this.once('no', 0.35)) this.say('nope', 0); break
    }
  }

  // ── настроение ──
  /** Настроение зверя сменилось. Повтор того же настроения молчит, поэтому звать можно хоть каждый кадр. */
  mood(mood: Mood): void {
    if (mood === this.feeling) return
    this.feeling = mood
    if (this.nap) { this.nap = null; this.mouth?.stop(this.mixer.now, 0.15) }
    switch (mood) {
      case 'drool': if (this.feasting) { this.say('lick', 0); this.play('pour', 0.95); this.play('gulp', 1.62, { pan: BEAST, gain: 1.1 }) } else if (this.once('drool', 5)) this.say('lick', 0, { gain: 0.7 }); break
      case 'worry': if (this.once('worry', 14)) { this.play('rumble', 0.1, { gain: 0.5, rate: 1.12, pan: BEAST }); this.say('whine', 0.7, { gain: 0.8 }) } break
      case 'amazed': this.amazed(); break
      case 'hungry': this.growl(); break
      case 'full': this.pleased(); break
      case 'doze': this.say('yawn', 0.1); this.nap = { next: this.later(1.9), count: 0, out: false }; break
      case 'squeeze': this.say('squeeze', 0); break
      case 'stuck': this.say('stuck', 0); break
      case 'caught': this.caught(); break
      case 'wait': case 'follow': break
    }
  }

  // ── где мы ──
  /** Место сменилось: вечер зажигает костёр и сверчков, опасность предупреждает двумя нотами фагота. */
  place(where: Place): void {
    if (where === this.where) return
    this.where = where; this.music.place(where)
    if (where === 'danger') { if (this.once('danger', 9)) { this.note('bassoon', 57, 0, { len: 0.16, gain: 0.9 }); this.note('bassoon', 50, 0.2, { len: 0.5, gain: 0.95 }) } }
  }

  /** Ведёт то, что длится: храп и вечер. Живой звук зовёт сам десять раз в секунду. */
  pump(): void {
    const m = this.mixer, now = m.now
    if (!m.ready) return
    this.music.pump()
    this.evening(this.where === 'camp' ? 1 : 0, this.where === 'camp' ? 1 : this.where === 'won' ? 0.6 : 0)
    const nap = this.nap
    if (nap && now + 0.3 > nap.next) {
      // Спит долго: каждый следующий храп тише, после десятого он уже никому не мешает.
      const gain = Math.max(0.3, 0.9 ** nap.count)
      this.mouth = m.sound(nap.out ? 'whew' : 'snore', { at: nap.next, gain, pan: BEAST })
      nap.next += nap.out ? 1.75 : 1.35; if (nap.out) nap.count++; nap.out = !nap.out
    }
  }
  private evening(fire: number, crickets: number) {
    for (const [name, want] of [['fire', fire], ['crickets', crickets]] as const) {
      const on = this.night[name]
      if (want && !on) this.night[name] = this.mixer.sound(name, { loop: true, gain: want, rise: 1.5 })
      if (!want && on) { on.stop(this.mixer.now, 1.5); this.night[name] = null }
    }
  }

  // ── мелочи ──
  private later(seconds: number) { return this.mixer.now + seconds / this.pace() }
  /** after: через сколько секунд обычного темпа. На «Быстрой» и пауза короче, и сам звук. */
  private short(natural: number, o: Play) { const k = this.pace(); return k > 1 ? { ...o, len: Math.max(0.12, (o.len ?? natural) / k ** 0.75) } : o }
  private play(name: SoundName, after: number, o: Play = {}) { return this.mixer.sound(name, this.short(LENGTH[name] ?? 1, { ...o, at: this.later(after) })) }
  private note(name: InstrumentName, midi: number, after: number, o: Play = {}) { return this.mixer.note(name, midi, this.short(name === 'ukulele' ? 1 : 0.8, { ...o, at: this.later(after) })) }
  private chord(notes: number[], after: number, gain = 1, len?: number) { notes.forEach((n, i) => this.note('ukulele', n, after + i * 0.018, { gain, ...(len ? { len } : {}) })) }
  /** Голос у зверя один: новое слово обрывает прошлое. */
  private say(name: SoundName, after: number, o: Play = {}) { const v = this.play(name, after, { pan: BEAST, ...o }); if (v) { this.mouth?.stop(v.from, 0.05); this.mouth = v } }
  /** Не чаще раза в столько секунд. */
  private once(what: string, seconds: number) { const now = this.mixer.now, was = this.done.get(what) ?? -99; if (now - was < seconds / this.pace()) return false; this.done.set(what, now); return true }
  private remember(h: House) { this.houses.set(h.id, h.kind) }
  private kind(id: Uid, s: State): string { for (const b of s.blocks) for (const h of b.plots) if (h?.id === id) return h.kind; return this.houses.get(id) ?? '' }
}
/** Сколько длится звук на обычной скорости: отсюда считается короткий вариант. */
const LENGTH: Partial<Record<SoundName, number>> = { crunch: 0.5, chew: 0.34, gulp: 0.5, sigh: 0.95, burp: 0.95, yawn: 1.55, squeeze: 1.3, stuck: 1.2, plop: 0.4, pat: 0.24, pip: 0.12, suck: 0.3, bell: 1, trays: 0.4 }
