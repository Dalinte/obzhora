// Живая игра для новичка: браузер открыт всё время, команды приходят по одной, в ответ путь к снимку. Новичок видит только картинку.
//   WHO=novice npm run quick -- --wait 0                     сначала собрать игру (очередь тяжёлых команд)
//   WHO=novice node tools/live.ts start [--size 1366x768] [--query "?seed=7"]     открыть и держать, запускать в фоне
//   WHO=novice node tools/live.ts shot | move X Y | click X Y | right X Y | drag X Y X Y | key Space | wait 2 | reload | stop
//   start … --store '{"profile":{…},"news":[…]}' кладёт это в сохранение: можно начать с места, до которого новичок уже дошёл
//   Любое действие можно закончить словами watch 8: восемь секунд подряд снимаются в один лист, по кадру в секунду.
// Пока новичок думает, сцена стоит, поэтому окно почти не занимает процессор. Закрывать обязательно: stop.
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'

const WHO = (process.env.WHO ?? '').replace(/[^\p{L}\p{N}_-]/gu, '_')
const DIR = resolve('.shots', `live-${WHO || 'main'}`), PORT = resolve(DIR, 'port')
const [what = 'shot', ...args] = process.argv.slice(2)

if (what !== 'start') {
  const answer = await fetch(`http://127.0.0.1:${existsSync(PORT) ? readFileSync(PORT, 'utf8') : 9}/`, { method: 'POST', body: JSON.stringify([what, ...args]) }).catch(() => null)
  console.log(answer ? await answer.text() : 'Игра закрыта'); process.exit(answer?.ok ? 0 : 1)
}

// Сборщик нужен только тому, кто открывает игру: команды без него отвечают сразу.
const { open } = await import('./browser.ts')
const { values: v } = parseArgs({ args, options: { size: { type: 'string', default: '1366x768' }, query: { type: 'string', default: '' }, store: { type: 'string', default: '' } } })
rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR, { recursive: true })
const s = await open({ page: v.query, size: v.size.split('x').map(Number) as [number, number], skipBuild: true }), page = s.page, sheet = await page.context().browser()!.newPage()
if (v.store) { await page.evaluate(([game, all]) => { for (const [k, data] of Object.entries(JSON.parse(all!) as object)) localStorage.setItem(`${game}.${k}`, JSON.stringify({ v: 1, data })) }, [(JSON.parse(readFileSync('package.json', 'utf8')) as { name: string }).name, v.store]); await page.reload({ waitUntil: 'load' }) }
await page.bringToFront()
let n = 0
const name = () => resolve(DIR, `${String(++n).padStart(3, '0')}.png`), pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
/** Кадры в один лист, по два в ряд, с секундами в углу. */
async function film(seconds: number) {
  const frames: string[] = [], start = performance.now()
  for (let i = 0; i < seconds; i++) { await pause(Math.max(0, start + i * 1000 - performance.now())); frames.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64')) }
  await sheet.setViewportSize({ width: 1500, height: 100 })
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#222">${frames.map((f, i) => `<div style="position:relative"><img style="display:block;width:100%" src="data:image/jpeg;base64,${f}"><b style="position:absolute;left:4px;bottom:4px;padding:0 6px;font:700 18px sans-serif;color:#fff;background:#000a">${i} с</b></div>`).join('')}</body>`)
  const path = name(); await sheet.screenshot({ path, fullPage: true }); await page.bringToFront(); return path
}
async function act([kind, ...rest]: string[]): Promise<string> {
  const at = rest.indexOf('watch'), film_ = at >= 0 ? Number(rest[at + 1]) || 8 : 0, a = at >= 0 ? rest.slice(0, at) : rest, [x, y, x2, y2] = a.map(Number) as [number, number, number, number]
  if (kind === 'watch') return film(Number(a[0]) || 8)
  if (kind === 'move') await page.mouse.move(x, y, { steps: 5 })
  else if (kind === 'click') { await page.mouse.move(x, y, { steps: 5 }); await pause(60); await page.mouse.click(x, y) }
  else if (kind === 'right') await page.mouse.click(x, y, { button: 'right' })
  else if (kind === 'drag') { await page.mouse.move(x, y, { steps: 4 }); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 12 }); await pause(80); await page.mouse.up() }
  else if (kind === 'key') await page.keyboard.press(a[0] ?? 'Space')
  else if (kind === 'wait') await pause((Number(a[0]) || 1) * 1000)
  else if (kind === 'reload') { await page.reload({ waitUntil: 'load' }); await pause(900) }
  else if (kind !== 'shot') return `Не знаю команды ${kind}`
  if (film_) return film(film_)
  await pause(450); const path = name(); await page.screenshot({ path }); return path
}
const server = createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c
  const command = JSON.parse(body) as string[]
  if (command[0] === 'stop') { res.end(`Закрываю. ${s.errors.length ? 'Замечания браузера:\n' + [...new Set(s.errors)].slice(0, 10).join('\n') : 'Ошибок браузера не было.'}`); server.close(); await s.finish(); rmSync(PORT); process.exit(0) }
  try { res.end(await act(command)) } catch (e) { res.writeHead(500).end(String(e)) }
}).listen(0, '127.0.0.1', () => { const a = server.address(); writeFileSync(PORT, String(typeof a === 'object' && a ? a.port : 0)); console.log('Игра открыта') })
