// Пульт: две громкости, комната, ограничитель и счёт голосов. Что и когда играть, решают game.ts и music.ts.
// Каждый звук это готовая заготовка с полки: проиграть её стоит почти ничего.
import { BAND, nearest, render, SOUNDS, type InstrumentName, type SoundName } from './bank.ts'
import { dice, RATE, type Buf } from './dsp.ts'

/** Больше стольких голосов сразу не звучит. Музыке оставлено меньше: её нота никогда не вытеснит звук игры. */
export const VOICES = 40
const MUSIC_VOICES = 26
export type Bus = 'music' | 'sfx'

export interface Play {
  /** Миг по часам звука, секунды. Не задан, значит сейчас. */
  at?: number
  gain?: number
  /** Во сколько раз выше и короче. */
  rate?: number
  pan?: number
  /** Оборвать мягко через столько секунд. */
  len?: number
  loop?: boolean
  /** За сколько секунд звук плавно появится. */
  rise?: number
  bus?: Bus
  /** Куда включить вместо общей шины: группа музыки. */
  out?: AudioNode
}
export interface Voice {
  from: number
  to: number
  stop(at?: number, fade?: number): void
}

/** Потолок сигнала: −1,3 дБ. До 0.6 звук не тронут, дальше вершины скругляются и потолка не пробивают. */
const CEILING = 0.86, KNEE = 0.6

export class Mixer {
  private ctx: BaseAudioContext | null = null
  private bus: Record<Bus, GainNode> | null = null
  private duckNode!: GainNode
  private levels: Record<Bus, number> = { music: 0.5, sfx: 0.8 }
  private raw = new Map<string, Buf>()
  private shelf = new Map<string, AudioBuffer>()
  private live: { from: number; to: number; bus: Bus }[] = []
  private last = new Map<string, number>()
  private readonly real: boolean
  /** Часы записи: при рендере в файл браузер стоит на нуле, время ведёт проверка. */
  clock = 0
  /** Кто проиграл, для проверок: имя и миг. */
  log: ((name: string, at: number, voices: number) => void) | null = null
  readonly random = dice(20261)

  /** Без ctx пульт живой: сам ждёт первого нажатия игрока. С ctx пишет в него сразу. */
  constructor(ctx?: BaseAudioContext) {
    this.real = !ctx
    if (ctx) { this.build(ctx); return }
    if (typeof document === 'undefined') return
    // Браузер разрешает звук только после первого действия игрока. Слушаем раньше всех: кнопки могут оставить нажатие себе.
    const wake = () => { this.start(); if (this.awake) { removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true) } }
    addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true)
    document.addEventListener('visibilitychange', () => { const c = this.ctx as AudioContext | null; if (c) void (document.hidden ? c.suspend() : c.resume()).catch(() => {}) })
    try {
      const w = new Worker(new URL('./bank.worker.ts', import.meta.url), { type: 'module' })
      w.onmessage = (e: MessageEvent<[string, Buf] | null>) => { if (e.data) this.raw.set(...e.data); else w.terminate() }
      w.onerror = () => w.terminate()
    } catch { /* потока нет: заготовки посчитаются, когда понадобятся */ }
  }
  private get awake() { return this.ctx !== null && (this.ctx as AudioContext).state === 'running' }
  private start() {
    // 20 мс запаса вместо 10: рука этого не слышит, а поток звука просыпается вдвое реже.
    if (!this.ctx) this.build(new AudioContext({ sampleRate: RATE, latencyHint: 0.02 }))
    void (this.ctx as AudioContext).resume().catch(() => {})
  }

  private build(ctx: BaseAudioContext) {
    this.ctx = ctx
    // Сжатие собирает громкие места, скругление держит потолок: при любых ползунках перегруза нет.
    const press = ctx.createDynamicsCompressor(), trim = ctx.createGain(), cap = ctx.createWaveShaper(), curve = new Float32Array(2049)
    press.threshold.value = -15; press.knee.value = 10; press.ratio.value = 5; press.attack.value = 0.004; press.release.value = 0.18
    trim.gain.value = 1 // браузер сам поднимает сжатый сигнал, запас до потолка проверен записью
    for (let i = 0; i < curve.length; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < KNEE ? a : KNEE + (CEILING - KNEE) * Math.tanh((a - KNEE) / (CEILING - KNEE))) }
    cap.curve = curve
    const half = ctx.createGain(); half.gain.value = 0.5 // кривая рассчитана на вход до 2.0
    press.connect(trim).connect(half).connect(cap).connect(ctx.destination)
    // Комната небольшая и мягкая, как коробка с ватой.
    const room = ctx.createConvolver(), n = Math.round(RATE * 0.5), ir = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 2 }), r = dice(3)
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { const k = i / n; low += (0.62 - 0.45 * k) * (r() * 2 - 1 - low); d[i] = low * (1 - k) ** 3 * Math.min(1, i / 200) } }
    room.buffer = ir; room.connect(press)
    const make = (k: Bus, wet: number) => { const g = ctx.createGain(), w = ctx.createGain(); g.gain.value = this.levels[k] ** 2; w.gain.value = wet; g.connect(press); g.connect(w).connect(room); return g }
    this.bus = { sfx: make('sfx', 0.2), music: make('music', 0.3) }
    this.duckNode = ctx.createGain(); this.duckNode.connect(this.bus.music)
  }

  /** Пишет в файл, а не в колонки. */
  get offline() { return !this.real }
  /** Можно ли сейчас что-то сыграть. В спрятанной вкладке и до первого нажатия нельзя. */
  get ready() { return this.bus !== null && (!this.real || !document.hidden) }
  get now() { return this.real ? this.ctx?.currentTime ?? 0 : this.clock }
  /** Сколько голосов звучит в миг t. */
  voices(t = this.now, bus?: Bus) { let n = 0; for (const v of this.live) if (v.from <= t && v.to > t && (!bus || v.bus === bus)) n++; return n }

  /** Ползунок от 0 до 1. Квадрат: ухо слышит громкость не линейно, без него ползунок работал бы только у левого края. */
  volume(k: Bus, value: number) { this.levels[k] = value; this.bus?.[k].gain.setTargetAtTime(value ** 2, this.now, 0.04) }
  heard(k: Bus) { return this.levels[k] > 0 }
  /** Музыка уступает место: gain 1 возвращает её. */
  duck(gain: number, seconds = 0.15, at = this.now) { if (this.bus) this.duckNode.gain.setTargetAtTime(gain, at, seconds) }
  /** Отдельная группа внутри музыки: темы сменяют друг друга плавно. */
  group(): GainNode | null { if (!this.bus || !this.ctx) return null; const g = this.ctx.createGain(); g.connect(this.duckNode); return g }

  /** Место в стерео с шагом 0,1. Одно на всех, кто там стоит: своя панорама у каждой ноты стоила бы половину всего звука. */
  private side(out: AudioNode, pan: number): AudioNode {
    const x = Math.round(Math.max(-1, Math.min(1, pan)) * 10); if (!x || !this.ctx) return out
    let row = this.sides.get(out); if (!row) this.sides.set(out, (row = new Map()))
    let p = row.get(x); if (!p) { p = this.ctx.createStereoPanner(); p.pan.value = x / 10; p.connect(out); row.set(x, p) }
    return p
  }
  private sides = new WeakMap<AudioNode, Map<number, StereoPannerNode>>()

  private buffer(key: string): AudioBuffer {
    let b = this.shelf.get(key)
    if (!b) { const raw = this.raw.get(key) ?? render(key); b = new AudioBuffer({ length: raw.length, sampleRate: RATE, numberOfChannels: 1 }); b.copyToChannel(raw, 0); this.shelf.set(key, b); this.raw.delete(key) }
    return b
  }

  /** Звук игры. Дубль берётся любой, кроме прошлого, высота чуть гуляет. */
  sound(name: SoundName, o: Play = {}): Voice | null {
    const { takes, gain } = SOUNDS[name], was = this.last.get(name) ?? -1, take = takes === 1 ? 0 : (was + 1 + Math.floor(this.random() * (was < 0 ? takes : takes - 1))) % takes
    this.last.set(name, take)
    return this.run(`${name}/${take}`, { ...o, gain: gain * (o.gain ?? 1), rate: (o.rate ?? 1) * (o.loop ? 1 : 1 + (this.random() - 0.5) * 0.06) })
  }
  /** Нота инструмента. */
  note(name: InstrumentName, midi: number, o: Play = {}): Voice | null {
    const base = nearest(name, midi)
    return this.run(`${name}:${base}`, { ...o, gain: BAND[name].gain * (o.gain ?? 1), rate: (o.rate ?? 1) * 2 ** ((midi - base) / 12) })
  }

  private run(key: string, o: Play): Voice | null {
    const ctx = this.ctx
    if (!ctx || !this.bus || !this.ready) return null
    const bus = o.bus ?? 'sfx', now = this.now, t = Math.max(o.at ?? now, now), buffer = this.buffer(key), rate = o.rate ?? 1, whole = buffer.duration / rate, len = o.loop ? Infinity : Math.min(o.len ?? whole, whole), level = o.gain ?? 1
    this.live = this.live.filter((v) => v.to > now)
    if (this.voices(t) >= VOICES || (bus === 'music' && this.voices(t, 'music') >= MUSIC_VOICES)) return null
    const src = ctx.createBufferSource(), g = ctx.createGain(), out = o.out ?? this.bus[bus]
    src.buffer = buffer; src.playbackRate.value = rate; src.loop = !!o.loop
    if (o.rise) { g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + o.rise) } else g.gain.value = level
    src.connect(g)
    g.connect(this.side(out, o.pan ?? 0))
    src.start(t)
    const life = { from: t, to: t + len, bus }
    this.live.push(life)
    if (len < whole - 0.02) { const fade = Math.min(0.05, len * 0.2); g.gain.setValueAtTime(level, t); g.gain.setTargetAtTime(0, t + len - fade * 2.5, fade / 2); src.stop(t + len + fade) }
    this.log?.(key, t, this.voices(t))
    return {
      from: t, to: life.to,
      stop: (at = this.now, fade = 0.03) => { const s = Math.max(at, t); if (life.to <= s) return; g.gain.cancelScheduledValues(s); g.gain.setTargetAtTime(0, s, fade / 2); src.stop(s + fade * 4); life.to = s + fade * 4 },
    }
  }
}
