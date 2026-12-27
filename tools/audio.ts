// Пишет звук игры в .shots/audio/*.wav и меряет его: пики, громкость, щелчки, точность.
//   WHO=sound node tools/audio.ts [сцена …]      без имён пишет все; запускать через ту же очередь, что npm run quick
//   --live проверить звук вживую: до нажатия молчит, после играет, в спрятанной вкладке останавливается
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
  const all = names.length ? names : flag('cpu') || flag('live') ? [] : ((await s.page.evaluate('window.scenes')) as string[])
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
  if (flag('live')) {
    const look = () => s.page.evaluate(`(() => { const m = window.sound.mixer, c = m.ctx; return { state: c?.state ?? 'нет', time: c?.currentTime ?? 0, played: !!m.sound('pat') } })()`) as Promise<{ state: string; time: number; played: boolean }>
    const hide = (on: boolean) => s.page.evaluate(`Object.defineProperty(document, 'hidden', { configurable: true, value: ${on} }); document.dispatchEvent(new Event('visibilitychange'))`)
    const is = (ok: boolean, what: string) => { if (!ok) bad++; console.log(`${ok ? 'да ' : 'НЕТ'}  ${what}`) }
    const before = await look(); is(before.state === 'нет' && !before.played, 'до первого нажатия звука нет')
    await s.page.mouse.click(5, 5); await s.page.evaluate(`window.sound.place('town')`); await s.page.waitForTimeout(700)
    const on = await look(); is(on.state === 'running' && on.played && on.time > 0.3, 'после нажатия звук идёт')
    await hide(true); await s.page.waitForTimeout(300); const a = await look(); await s.page.waitForTimeout(400); const b = await look()
    is(b.state === 'suspended' && a.time === b.time && !b.played, 'вкладка спрятана: часы звука стоят, новые звуки не копятся')
    await hide(false); await s.page.waitForTimeout(400); const c = await look(); is(c.state === 'running' && c.time > b.time && c.played, 'вкладка вернулась: звук продолжается')
  }
  if (flag('cpu')) {
    // Замер шумный: частота процессора гуляет. Поэтому три пары «музыка выключена, музыка играет» и середина из трёх.
    const { cpu } = await import('./audio-measure.ts'), spend = async () => { await s.page.waitForTimeout(900); const a = cpu(); await s.page.waitForTimeout(4000); return (cpu() - a) * 25 }
    await s.page.waitForTimeout(2500); await s.page.mouse.click(5, 5); await s.page.evaluate(`window.sound.place('town')`)
    const off: number[] = [], on: number[] = [], mid = (x: number[]) => [...x].sort((a, b) => a - b)[1].toFixed(1), all3 = (x: number[]) => x.map((v) => v.toFixed(1)).join(', ')
    for (let i = 0; i < 3; i++) { await s.page.evaluate(`window.sound.mixer.volume('music', 0)`); off.push(await spend()); await s.page.evaluate(`window.sound.mixer.volume('music', 0.5)`); on.push(await spend()) }
    console.log(`Доля одного ядра у всего браузера: звук включён, музыки нет ${mid(off)}% (${all3(off)}), с музыкой ${mid(on)}% (${all3(on)})`)
  }
} finally { await s.finish() }
if (s.errors.length) { bad++; console.log('Замечания браузера:\n' + [...new Set(s.errors)].join('\n')) }
process.exit(bad ? 1 : 0)
