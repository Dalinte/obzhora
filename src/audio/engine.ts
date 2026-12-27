// Звук без файлов: всё синтезируется. Громкость музыки и звуков раздельная.
export interface Note {
  freq: number
  type?: OscillatorType
  gain?: number
  attack?: number
  decay?: number
  /** Сдвиг начала в секундах от «сейчас». */
  at?: number
  pan?: number
  /** Второй голос выше на столько полутонов: придаёт колоколу и металлу обертон. */
  partial?: number
  bend?: number
}

/** Больше стольких нот сразу не звучит: длинный каскад превратился бы в шум и занял процессор. */
const VOICES = 40

export class Sound {
  private ctx: AudioContext | null = null
  private master!: GainNode
  readonly bus: { music: GainNode | null; sfx: GainNode | null } = { music: null, sfx: null }
  private levels = { music: 0.5, sfx: 0.8 }
  private room!: ConvolverNode
  /** Шум считается один раз на всю игру. */
  private hiss!: AudioBuffer
  /** Начало и конец нот, которые звучат или уже назначены. */
  private live: [number, number][] = []

  constructor() {
    // Браузер разрешает звук только после первого действия игрока. Слушаем раньше всех: кнопки могут оставить нажатие себе.
    const wake = () => { this.start(); removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true) }
    addEventListener('pointerdown', wake, true)
    addEventListener('keydown', wake, true)
    document.addEventListener('visibilitychange', () => { void (document.hidden ? this.ctx?.suspend() : this.ctx?.resume()) })
  }

  private start() {
    if (this.ctx) return
    const ctx = (this.ctx = new AudioContext())
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -10; limit.ratio.value = 12
    this.master = ctx.createGain()
    this.master.connect(limit).connect(ctx.destination)
    this.room = ctx.createConvolver()
    const len = ctx.sampleRate * 1.6, buf = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6 }
    this.room.buffer = buf
    const wet = ctx.createGain(); wet.gain.value = 0.22
    this.room.connect(wet).connect(this.master)
    this.hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const h = this.hiss.getChannelData(0)
    for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1
    for (const k of ['music', 'sfx'] as const) {
      const g = ctx.createGain(); g.gain.value = this.levels[k] ** 2
      g.connect(this.master); g.connect(this.room)
      this.bus[k] = g
    }
  }

  /** Ползунок от 0 до 1. Квадрат: ухо слышит громкость не линейно, без него ползунок работал бы только у левого края. */
  volume(k: 'music' | 'sfx', value: number) {
    this.levels[k] = value
    const g = this.bus[k]
    if (g && this.ctx) g.gain.setTargetAtTime(value ** 2, this.ctx.currentTime, 0.05)
  }
  /** Есть ли место ещё для одной ноты в миг from. */
  private claim(from: number, to: number): boolean {
    this.live = this.live.filter((x) => x[1] > this.now)
    if (this.live.filter((x) => x[0] <= from && x[1] > from).length >= VOICES) return false
    this.live.push([from, to])
    return true
  }

  get now() { return this.ctx?.currentTime ?? 0 }

  note(n: Note, bus: 'music' | 'sfx' = 'sfx') {
    const ctx = this.ctx, out = this.bus[bus]
    if (!ctx || !out) return
    const t = ctx.currentTime + (n.at ?? 0), attack = n.attack ?? 0.004, decay = n.decay ?? 0.35, level = n.gain ?? 0.25
    if (!this.claim(t, t + attack + decay)) return
    const g = ctx.createGain(), pan = ctx.createStereoPanner()
    pan.pan.value = n.pan ?? 0
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(level, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
    g.connect(pan).connect(out)
    for (const [semi, amount] of [[0, 1], ...(n.partial ? [[n.partial, 0.35]] : [])] as [number, number][]) {
      const o = ctx.createOscillator(), a = ctx.createGain()
      o.type = n.type ?? 'triangle'
      o.frequency.setValueAtTime(n.freq * 2 ** (semi / 12), t)
      if (n.bend) o.frequency.exponentialRampToValueAtTime(n.freq * 2 ** ((semi + n.bend) / 12), t + decay)
      a.gain.value = amount
      o.connect(a).connect(g)
      o.start(t); o.stop(t + attack + decay + 0.05)
    }
  }

  /** Короткий шум: стук, шорох, песок, пар. */
  noise(o: { freq?: number; q?: number; gain?: number; decay?: number; at?: number; type?: BiquadFilterType; pan?: number } = {}) {
    const ctx = this.ctx, out = this.bus.sfx
    if (!ctx || !out) return
    const t = ctx.currentTime + (o.at ?? 0), decay = o.decay ?? 0.12
    if (!this.claim(t, t + decay)) return
    const src = ctx.createBufferSource()
    src.buffer = this.hiss
    src.loop = true
    const f = ctx.createBiquadFilter(); f.type = o.type ?? 'bandpass'; f.frequency.value = o.freq ?? 1200; f.Q.value = o.q ?? 1
    const g = ctx.createGain(); g.gain.setValueAtTime(o.gain ?? 0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    const pan = ctx.createStereoPanner(); pan.pan.value = o.pan ?? 0
    src.connect(f).connect(g).connect(pan).connect(out)
    src.start(t, Math.random() * 1.9); src.stop(t + decay + 0.02)
  }
}

/** Ступень лада в частоту: scale задаёт полутоны, degree может быть любым целым. */
export function degree(root: number, scale: readonly number[], n: number): number {
  const oct = Math.floor(n / scale.length), step = ((n % scale.length) + scale.length) % scale.length
  return root * 2 ** ((oct * 12 + scale[step]!) / 12)
}
export const PENTATONIC = [0, 2, 4, 7, 9] as const
