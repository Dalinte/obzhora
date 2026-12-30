// Проходит город одной мышью за того, кто берёт самое большое число на табличках: npm run shot -- --query "?rush=8&seed=1&run=3" --steps tools/steps/auto.ts
// Подносы читает наведением, ставит щелчком по полю, звонит по звонку, карточки закрывает кнопкой. Клавиш и внутренних вызовов нет, состояние игры только читает.
// Переменные: TURNS сколько ходов пройти, SHOTS номера ходов, которые снять до стройки и после, ещё gift и end. STOP=1: закончить на первом экране победы или проигрыша, STOP=won: проиграл, значит, возвращается и играет до ворот.
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  page.setDefaultTimeout(6000)
  const turns = Number(process.env.TURNS ?? 15), want = new Set((process.env.SHOTS ?? '').split(',').filter(Boolean)), log: string[] = []
  const state = () => page.evaluate(() => { const p = (window as any).game?.play; if (!p) return null; const s = p.state; return { busy: p.playing as boolean, phase: s.phase as string, id: `${s.run}.${s.round + 1}.${s.turn + 1}`, builds: s.builds as number, rich: (s.open.includes('crumbs') && s.crumbs >= s.rules.extra) as boolean, trays: s.trays as (string | null)[], belly: s.beast.belly as number, hunger: s.beast.hunger as number, left: s.blocks.length as number } })
  /** Место, куда щёлкнуть в квартале: середина его лужайки, не табличка и не подсказка. */
  const lawn = (block: number) => page.evaluate((id) => { const b = (window as any).game.field.box(id); return { x: b.x + b.w * 0.5, y: b.y + b.h * 0.82 } }, block)
  const gains = () => page.locator('.sign.gain').evaluateAll((els) => els.map((e) => ({ block: Number((e as HTMLElement).dataset.block), gain: Number(e.querySelector('.n')!.textContent!.replace('+', '').replace('−', '-')) })))
  const rest = async () => { await page.mouse.move(960, 20); await page.waitForTimeout(40) }
  await page.locator('.menu .main').click()
  let done = 0, last = '', stuck = 0, still = 0
  for (let guard = 0; guard < 2500 && done <= turns; guard++) {
    await page.waitForTimeout(50)
    // Карточка приходит через миг после показа: руку тянем, когда тихо четыре раза подряд.
    const s = await state(); if (!s || s.busy) { still = 0; continue } if (++still < 5 && !(await page.locator('.news.on,.shade.on').count())) continue
    if (await page.locator('.news.on').count()) { if (process.env.NEWS) await shot(`новое-${s.id}`); await page.waitForTimeout(540); await page.locator('.news-ok').click(); await page.waitForTimeout(300); continue }
    if (s.phase === 'gift') { await page.waitForTimeout(350); if (want.has('gift')) await shot('подарок'); await page.locator('.giftcard').first().click(); await page.waitForTimeout(300); continue }
    if (await page.locator('.shade.on').count()) {
      const text = (await page.locator('.shade.on').innerText()).replace(/\n+/g, ' | '); log.push(text); if (want.has('end')) { await page.waitForTimeout(400); await shot(`экран-${s.id}`) }
      if (process.env.STOP && (process.env.STOP !== 'won' || text.includes('спасён'))) break
      await page.waitForTimeout(400); await page.locator('.shade.on .btn').first().click(); await page.waitForTimeout(300); continue
    }
    if (s.phase !== 'build') continue
    if (s.id !== last) { last = s.id; done++; stuck = 0; if (done > turns) break; if (want.has(s.id)) { await page.waitForTimeout(500); await shot(`${s.id}-начало`) } }
    if ((s.builds || s.rich) && s.trays.some(Boolean) && stuck < 6) {
      let best = { tray: -1, block: 0, gain: s.builds ? -1 : 0 }
      for (const [i, k] of s.trays.entries()) if (k) { const t = page.locator(`.tray[data-tray="${i}"]`); if (!(await t.count())) continue; await t.hover(); await page.waitForTimeout(50); for (const x of await gains()) if (x.gain > best.gain) best = { tray: i, ...x } }
      if (best.tray >= 0) {
        await page.locator(`.tray[data-tray="${best.tray}"]`).click(); const at = await lawn(best.block); await page.mouse.move(at.x, at.y, { steps: 4 }); if (want.has(s.id)) { await page.waitForTimeout(250); await shot(`${s.id}-рука`) }
        await page.mouse.click(at.x, at.y); await page.waitForTimeout(80); const now = await state(); if (now && now.trays[best.tray] === null) log.push(`${s.id}: ${s.trays[best.tray]} +${best.gain}${s.builds ? '' : ' за крошки'}, в животе ${s.belly} из ${s.hunger}, кварталов ${s.left}`); else { stuck++; log.push(`${s.id}: щелчок не поставил ${s.trays[best.tray]}`); await page.mouse.click(at.x, at.y, { button: 'right' }) }
        await rest(); continue
      }
    }
    await page.locator('.bell').click(); await page.waitForTimeout(150); await rest()
  }
  console.log(log.join('\n')); await shot('конец')
}
