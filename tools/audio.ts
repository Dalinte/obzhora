// Пишет звук игры в .shots/audio/*.wav и меряет его: пики, громкость, щелчки, точность.
//   WHO=sound /srv/projects/city-builder/tools/heavy --quick node tools/audio.ts [сцена …]      без имён пишет все
//   --skip-build взять прошлую сборку, --loud поставить оба ползунка на максимум, --cpu замерить, сколько ядра занимает звук в покое
import { mkdirSync, writeFileSync } from 'node:fs'
import { build } from 'vite'
import { DIST, open } from './browser.ts'
import { measure, wav } from './audio-measure.ts'

const args = process.argv.slice(2), flag = (n: string) => args.includes('--' + n), names = args.filter((a) => !a.startsWith('--'))
if (!flag('skip-build')) await build({ logLevel: 'warn', mode: 'work', build: { outDir: DIST, emptyOutDir: true, rollupOptions: { input: ['sound.html'] } } })
const s = await open({ page: 'sound.html', skipBuild: true })
mkdirSync('.shots/audio', { recursive: true })
let bad = 0
try {
  await s.page.waitForFunction('window.ready === true')
  const all = names.length ? names : ((await s.page.evaluate('window.scenes')) as string[])
  // Сцены независимы: пишем по три сразу, места в общей очереди это не прибавляет.
  const one = async (name: string) => {
    const r = (await s.page.evaluate(`window.record('${name}', ${flag('loud') ? '{ music: 1, sfx: 1 }' : '{}'})`)) as { pcm: string; log: [string, number, number][]; told: [string, number][]; took: number; sec: number }
    const pcm = new Float32Array(new Uint8Array(Buffer.from(r.pcm, 'base64')).buffer), file = `.shots/audio/${name}${flag('loud') ? '-loud' : ''}`
    writeFileSync(file + '.wav', wav(pcm)); writeFileSync(file + '.json', JSON.stringify({ log: r.log, told: r.told }))
    const m = measure(pcm), voices = r.log.reduce((a, x) => Math.max(a, x[2]), 0)
    if (m.peak > -1 || voices > 40) bad++
    console.log(`${name.padEnd(12)} ${r.sec.toFixed(1).padStart(6)} с  пик ${m.peak.toFixed(1)} дБ  громкость ${m.loud.toFixed(1)}, громкие места ${m.high.toFixed(1)} дБ  щелчков ${m.clicks}  голосов до ${voices}  рендер ${r.took.toFixed(0)} мс`)
  }
  const queue = [...all]; await Promise.all([1, 2, 3].map(async () => { for (let n = queue.shift(); n; n = queue.shift()) await one(n) }))
  if (flag('cpu')) {
    // Процесс звука в покое: сколько секунд процессора он съел за двадцать секунд музыки.
    const { cpu } = await import('./audio-measure.ts')
    await s.page.mouse.click(5, 5); await s.page.evaluate(`window.sound.place('town')`); await s.page.waitForTimeout(3000)
    const a = cpu(); await s.page.waitForTimeout(20000); const b = cpu()
    console.log(`Весь браузер с музыкой: ${((b - a) / 20 * 100).toFixed(1)}% одного ядра`)
    await s.page.evaluate('window.sound.mixer.volume("music", 0)')
  }
} finally { await s.finish() }
if (s.errors.length) { bad++; console.log('Замечания браузера:\n' + [...new Set(s.errors)].join('\n')) }
process.exit(bad ? 1 : 0)
