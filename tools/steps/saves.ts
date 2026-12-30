// Сохранения вышедших версий. Два дела:
//   OUT=папка … --query "?rush=14&seed=7"   играет «по числу» оба города и складывает хранилище браузера на каждом ходу. Запускать в распакованном выпуске.
//   IN=tests/saves/<выпуск> … --query "?rush=14"   открывает каждое сохранение нынешней сборкой, как это сделает вернувшийся игрок. ONLY=2.5 берёт только начинающиеся так: на быстрой очереди помещается штук пять.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { Page } from 'playwright-core'

type Box = Record<string, any>
const CITY = ['Первый', 'Второй', 'Третий']
const look = (page: Page) => page.evaluate(() => { const g = (window as any).game, p = g?.play; return p ? { busy: p.playing || g.line.playing, open: g.screens.open as boolean, phase: p.state.phase as string, id: `${p.state.run}.${p.state.round + 1}.${p.state.turn + 1}`, builds: p.state.builds as number, belly: p.state.beast.belly as number, houses: p.state.blocks.flatMap((b: any) => b.plots.map((h: any) => (h ? `${h.kind}${h.level}.${h.satiety}` : '-'))).join() as string } : null })
const start = async (page: Page) => { await page.locator('.menu .main').click(); await page.waitForFunction(() => !!(window as any).game?.play) }

async function check(page: Page, shot: (name: string) => Promise<void>, dir: string) {
  const say = (name: string, ok: boolean, more: unknown = '') => { console.log(`${ok ? 'да ' : 'НЕТ'} ${name} ${typeof more === 'string' ? more : JSON.stringify(more)}`); if (!ok) process.exitCode = 1 }
  for (const file of readdirSync(dir).filter((f) => f.startsWith(process.env.ONLY ?? ''))) {
    const all = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8')) as Box, name = file.replace('.json', ''), was = all.run?.data.now
    await page.evaluate((x) => { localStorage.clear(); for (const [k, v] of Object.entries(x)) localStorage.setItem(`obzhora.${k}`, JSON.stringify(v)) }, all)
    await page.reload({ waitUntil: 'load' }); await page.waitForSelector('.menu .main'); const word = (await page.locator('.menu .main').innerText()).replace(/\s*\n\s*/g, ', '); await start(page)
    let s = await look(page); for (let i = 0; i < 160 && (s!.busy || (s!.phase === 'lost' && !(await page.locator('.shade.on').count()))); i++) { await page.waitForTimeout(50); s = await look(page) }
    await page.waitForTimeout(450); await shot(`сохранение-${name}`)
    // Город пройден: начинается следующий.
    if (!was) { say(name, word === `Продолжить, ${CITY[Number(name[0])]} город` && s!.id === `${Number(name[0]) + 1}.1.1`, `${word}, ${s!.id}`); continue }
    // Привал уже шёл, когда игру закрыли: он доигрывается сам, и начинается ход.
    say(name, word === `Продолжить, ${CITY[was.run - 1]} город, раунд ${was.round + 1}` && s!.id === `${was.run}.${was.round + 1}.${was.turn + 1}` && (was.phase === 'camp' ? s!.phase === 'build' : s!.phase === was.phase), `${word}, ${s!.id} ${s!.phase}, в животе ${s!.belly}, ${s!.houses}`)
  }
}

async function harvest(page: Page, out: string) {
  mkdirSync(out, { recursive: true }); const have = new Set<string>()
  const dump = async (name: string) => { if (have.has(name)) return; have.add(name); writeFileSync(`${out}/${name}.json`, JSON.stringify(await page.evaluate(() => Object.fromEntries(Object.entries({ ...localStorage }).filter(([k]) => k.startsWith('obzhora.')).map(([k, v]) => [k.slice(8), JSON.parse(v as string)]))))) }
  const shown = (what: string) => page.locator(what).count()
  await start(page)
  for (let i = 0; i < 4000; i++) {
    await page.waitForTimeout(25); const s = (await look(page))!
    if (s.phase === 'camp') { await dump(`${s.id}-camp`); continue }
    if (s.busy) { if (s.phase === 'lost' || s.phase === 'won') await dump(`${s.id}-${s.phase}-show`); continue }
    if (await shown('.news.on')) { await page.waitForTimeout(530); await page.keyboard.press('Space'); await page.waitForTimeout(260); continue }
    if (s.phase === 'gift') { await dump(`${s.id}-gift`); if (await shown('.giftcard')) { await page.waitForTimeout(300); await page.locator('.giftcard').first().click(); await page.waitForTimeout(150) } continue }
    if (s.phase === 'lost' || s.phase === 'won') { if (!(await shown('.shade.on'))) continue; await dump(`${s.id}-${s.phase}`); if (s.phase === 'lost' || (await page.locator('.shade.on .btn').first().innerText()).includes('ещё раз')) break; await page.waitForTimeout(500); await page.locator('.shade.on .btn').first().click(); await page.waitForTimeout(300); continue }
    if (s.open) continue
    await dump(s.id)
    // Ставит всё, что прибавляет: обычные постройки, потом за крошки. Нечего ставить, значит звонит.
    const put = await page.evaluate(() => { const p = (window as any).game.play, s = p.state, can = s.builds || (s.open.includes('crumbs') && s.crumbs >= s.rules.extra); let best: any = null; if (can) s.trays.forEach((k: string | null, i: number) => { if (!k) return; p.grab(i); if (p.hintMap) for (const x of p.hintMap.values()) if (x.gain > (best?.gain ?? (s.builds ? -1 : 0))) best = x; p.release() }); if (best) { p.grab(best.tray); p.drop(best.block) } return !!best })
    if (put) { for (let k = 0; k < 200 && (await look(page))!.busy; k++) await page.waitForTimeout(25); await dump(`${s.id}-placed`); continue }
    await page.waitForTimeout(60); if (await shown('.news.on')) continue
    await page.evaluate(() => (window as any).game.play.ring()); await page.waitForTimeout(40)
  }
  console.log('сохранений', have.size, [...have].join(' '))
}
export default async (page: Page, shot: (name: string) => Promise<void>) => (process.env.OUT ? harvest(page, process.env.OUT) : check(page, shot, process.env.IN!))
