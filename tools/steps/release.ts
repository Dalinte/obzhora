// Готовая сборка так, как её увидит игрок: лежит в подпапке, открывает сохранение прошлого выпуска и доигрывает раунд. Запускает tools/all.sh, отдельно: node tools/steps/release.ts
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DIST, open, serve } from '../browser.ts'

const say = (name: string, ok: boolean, more = '') => { console.log(`${ok ? 'да ' : 'НЕТ'} ${name} ${more}`); if (!ok) process.exitCode = 1 }
const size = (d: string): number => readdirSync(d).reduce((n, f) => { const p = join(d, f), s = statSync(p); return n + (s.isDirectory() ? size(p) : s.size) }, 0)
await (await open({ release: true })).finish()
const root = mkdtempSync(join(tmpdir(), 'release-')), old = readdirSync('tests/saves').at(-1)!; cpSync(DIST, join(root, 'game'), { recursive: true }); const mb = size(root) / 1048576; say('вес до пяти мегабайт', mb < 5, `${mb.toFixed(2)} МБ`)
const web = await serve(root), s = await open({ url: `${web.url}game/index.html`, size: [1366, 768] }), page = s.page; page.setDefaultTimeout(9000)
const save = JSON.parse(readFileSync(`tests/saves/${old}/2.5.2-placed.json`, 'utf8')) as Record<string, unknown>
await page.evaluate((x) => { localStorage.clear(); for (const [k, v] of Object.entries(x)) localStorage.setItem(`obzhora.${k}`, JSON.stringify(v)) }, save); await page.reload({ waitUntil: 'load' })
const word = (await page.locator('.menu .main').innerText()).replace(/\n+/g, ', '); say('старое сохранение ждёт в меню', word === 'Продолжить, Второй город, раунд 5', word); say('отладки в выпуске нет', !(await page.evaluate(() => 'game' in window)))
await page.locator('.menu .main').click(); await page.waitForSelector('.hud .bell'); await page.waitForTimeout(1500); await page.screenshot({ path: '.shots/release-продолжил.png' })
for (let i = 0; i < 40 && !(await page.locator('.shade.on').count()); i++) { await page.keyboard.press('Space'); await page.waitForTimeout(1120) }
await page.waitForTimeout(700); await page.screenshot({ path: '.shots/release-конец.png' }); const end = (await page.locator('.shade.on').innerText().catch(() => '')).replace(/\n+/g, ' | '); say('раунд доигран, экран конца пришёл сам', /повозку|спасён/.test(end), end)
say('браузер не жалуется', !s.errors.length, s.errors.join('; ')); await s.finish(); await web.close(); rmSync(root, { recursive: true })
