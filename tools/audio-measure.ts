// Измеряет записанный звук: два канала подряд, 44 100 отсчётов в секунду, вершина равна единице.
import { execSync } from 'node:child_process'

const RATE = 44100, dB = (x: number) => 20 * Math.log10(Math.max(x, 1e-7))
export function wav(pcm: Float32Array): Buffer {
  const b = Buffer.alloc(44 + pcm.length * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + pcm.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(pcm.length * 2, 40)
  for (let i = 0; i < pcm.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), 44 + i * 2)
  return b
}
/** Огибающая: громкость отрезков по step секунд, оба канала вместе. */
export function envelope(pcm: Float32Array, step = 0.1): number[] {
  const n = Math.round(step * RATE) * 2, out: number[] = []
  for (let i = 0; i + n <= pcm.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) s += pcm[j] ** 2; out.push(Math.sqrt(s / n)) }
  return out
}
/**
 * peak и loud в дБ. loud это средняя громкость непустых мест, high громкость громких мест (каждое десятое).
 * Щелчок: скачок между соседними отсчётами, которого не ждёшь от соседей. Резкая атака длится дольше, её не считаем.
 */
export function measure(pcm: Float32Array) {
  let peak = 0, clicks = 0
  for (const x of pcm) peak = Math.max(peak, Math.abs(x))
  for (let c = 0; c < 2; c++) for (let i = 8 + c; i < pcm.length - 8; i += 2) { const jump = Math.abs(pcm[i] - pcm[i - 2]); if (jump > 0.12) { let near = 0; for (let j = -4; j <= 3; j++) if (j) near = Math.max(near, Math.abs(pcm[i + j * 2] - pcm[i + j * 2 - 2])); if (jump > near * 5) clicks++ } }
  const e = envelope(pcm).filter((x) => x > 0.001).sort((a, b) => a - b), mean = Math.sqrt(e.reduce((a, x) => a + x * x, 0) / Math.max(1, e.length))
  return { peak: dB(peak), loud: dB(mean), high: dB(e[Math.floor(e.length * 0.9)] ?? 0), clicks }
}
/** Секунды процессора у всех процессов проверочного браузера. */
export const cpu = () => execSync(`ps -eo pid,args | grep -- '--mute-audio' | grep -v grep | awk '{print $1}'`).toString().trim().split('\n').reduce((sum, pid) => { try { const f = execSync(`cat /proc/${pid}/stat`).toString().split(') ')[1].split(' '); return sum + (Number(f[11]) + Number(f[12])) / 100 } catch { return sum } }, 0)
