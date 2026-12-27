// Браузерный звук понарошку: узлы ничего не считают, пульт записывает, что и когда он сыграл бы.
import { render } from '../src/audio/bank.ts'
import { RATE } from '../src/audio/dsp.ts'
import { Mixer } from '../src/audio/engine.ts'

const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} })
const node = () => ({ connect: (x: unknown) => x, disconnect() {}, start() {}, stop() {}, gain: param(), pan: param(), playbackRate: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), buffer: null, curve: null, loop: false })
class FakeBuffer { duration: number; data: Float32Array[]; constructor(o: { length: number; sampleRate: number; numberOfChannels: number }) { this.duration = o.length / o.sampleRate; this.data = Array.from({ length: o.numberOfChannels }, () => new Float32Array(o.length)) } getChannelData(c: number) { return this.data[c] } copyToChannel() {} }
Object.assign(globalThis, { AudioBuffer: FakeBuffer })
const lengths = new Map<string, number>()
export interface Heard { name: string; at: number; voices: number }
export function desk() {
  const ctx = new Proxy({ destination: node() }, { get: (o, k) => (k in o ? o[k as 'destination'] : node) }) as unknown as BaseAudioContext
  const mixer = new Mixer(ctx), heard: Heard[] = []
  // Заготовку считаем один раз на все проверки: дальше нужна только её длина.
  Object.assign(mixer, { buffer: (key: string) => { let duration = lengths.get(key); if (!duration) lengths.set(key, (duration = render(key).length / RATE)); return { duration } } })
  mixer.log = (key, at, voices) => heard.push({ name: key.split(/[/:]/)[0], at, voices })
  return { mixer, heard }
}
