// Снимки игры одной командой. Сервер включается только на время снимка.
//   node tools/shot.ts                                  главный экран, 1920×1080
//   node tools/shot.ts --size 1366x768 --query "?seed=7"
//   node tools/shot.ts --page models.html --query "?set=buildings"     витрина моделей
//   node tools/shot.ts --steps tools/steps/run.ts       сценарий: export default async (page, shot) => {}
//   node tools/shot.ts --url https://…                  готовая ссылка
//   --wait 1500 ждать перед снимком, --name имя, --skip-build взять свою прошлую сборку, --release собрать как в выпуске
//   WHO=ui перед командой: своя сборка в .shots/dist-ui и снимки ui-имя.png, чужая проверка их не затрёт
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { open, WHO } from './browser.ts'

const { values: v } = parseArgs({ options: {
  size: { type: 'string', default: '1920x1080' }, page: { type: 'string', default: '' }, query: { type: 'string', default: '' }, steps: { type: 'string' },
  url: { type: 'string' }, wait: { type: 'string', default: '1200' }, name: { type: 'string', default: 'shot' }, 'skip-build': { type: 'boolean', default: false }, release: { type: 'boolean', default: false },
} })
mkdirSync('.shots', { recursive: true })
const size = v.size.split('x').map(Number) as [number, number]
const s = await open({ page: v.page + v.query, size, url: v.url, skipBuild: v['skip-build'], release: v.release })
const shot = async (name: string) => {
  const path = resolve('.shots', `${WHO && WHO + '-'}${name}.png`)
  await s.page.screenshot({ path })
  console.log(path)
}
let code = 0
try {
  if (v.page) await s.page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  await s.page.waitForTimeout(Number(v.wait))
  if (v.steps) await (await import(resolve(v.steps))).default(s.page, shot)
  else await shot(v.name)
  console.log('Заголовок:', await s.page.title())
} catch (e) {
  code = 1
  console.error(String(e))
  await shot(v.name + '-error').catch(() => {})
} finally {
  await s.finish()
}
if (s.errors.length) { code = 1; console.log('Замечания браузера:\n' + [...new Set(s.errors)].slice(0, 20).join('\n')) }
process.exit(code)
