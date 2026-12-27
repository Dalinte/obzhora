// Дирижёр: берёт пьесу места, раздаёт ноты чуть вперёд и плавно меняет одну пьесу на другую.
import type { Mixer } from './engine.ts'
import { TUNES, type Tune } from './score.ts'

type Name = keyof typeof TUNES
/** Ноты уходят в браузер за столько секунд вперёд: короткая заминка игры музыку не рвёт. */
const AHEAD = 0.5
/** Громкость пьесы: опасность прижимается, вечер тише дня. */
const LEVEL: Record<Name, number> = { menu: 1.4, town: 1.6, danger: 1.4, camp: 1.4, won: 1.9, lost: 1.4 }

export class Music {
  private readonly mixer: Mixer
  private want: Name | null = null
  private since = 0
  /** place: какое место просили, name: что звучит. После победного марша это разное: играет колыбельная. */
  private now: { place: Name; name: Name; group: GainNode; bar: number; next: number } | null = null
  /** Где остановилась пьеса города: после опасности она продолжается с начала своей части, а не с первой ноты. */
  private readonly left = new Map<Name, number>()
  private gone: { group: GainNode; at: number }[] = []
  constructor(mixer: Mixer) { this.mixer = mixer }

  place(where: Name) { if (this.want === where) return; this.want = where; this.since = this.mixer.now }

  pump() {
    const m = this.mixer, now = m.now
    if (!m.ready || !this.want) return
    // Прогноз под рукой мигает опасностью при каждом движении мыши: музыка верит ему не сразу.
    const patience = this.want === 'danger' ? 0.35 : this.now?.place === 'danger' && this.want === 'town' ? 0.9 : 0
    if (this.want !== this.now?.place && now - this.since >= patience) this.change(this.want, this.want, now + 0.12, now)
    this.gone = this.gone.filter((g) => { if (g.at > now) return true; g.group.disconnect(); return false })
    if (!this.now) return
    // Музыка выключена, вкладка спала или игра задумалась: догонять пропущенные такты не надо.
    if (!m.heard('music') || this.now.next < now - 0.05) this.now.next = Math.max(this.now.next, now + 0.1)
    if (!m.heard('music')) return
    while (this.now.next < now + AHEAD) {
      const { name, place, bar, next: start, group } = this.now, t: Tune = TUNES[name], beat = 60 / t.bpm
      for (const n of t.play(bar % t.bars, Math.floor(bar / t.bars))) {
        const late = Math.abs((n.at % 1) - 0.55) < 0.1 ? t.swing : 0, at = start + (n.at + late) * beat + m.random() * 0.01
        m.note(n.who, n.midi, { at, len: n.len * beat, gain: n.gain * (0.92 + 0.16 * m.random()), pan: n.pan, bus: 'music', out: group })
      }
      this.now.next = start + t.beats * beat; this.now.bar++
      if (t.then && this.now.bar >= t.bars) this.change(place, t.then, this.now.next, this.now.next + 1)
    }
  }
  /** Новая пьеса вступает в миг at, прежняя с мига out тает за полсекунды. */
  private change(place: Name, name: Name, at: number, out: number) {
    const group = this.mixer.group(), old = this.now; if (!group) return
    if (old) { this.left.set(old.name, old.bar); old.group.gain.setTargetAtTime(0, out, 0.16); this.gone.push({ group: old.group, at: out + 3 }) }
    group.gain.value = LEVEL[name]
    this.now = { place, name, group, bar: name === 'town' || name === 'menu' ? Math.floor((this.left.get(name) ?? 0) / 8) * 8 : 0, next: at }
  }
}
