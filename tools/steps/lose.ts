// Проигрывает урок и снимает разбор ошибки: npm run quick -- --query "?rush=12&round=3" --steps tools/steps/lose.ts
// PLACE=near ставит всё к самой пасти, PLACE=skip звонит без постройки.
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const how = process.env.PLACE ?? 'near'
  await page.locator('.menu .main').click()
  for (let i = 0; i < 400; i++) {
    await page.waitForTimeout(60)
    const s = await page.evaluate(() => { const p = (window as any).game?.play; return p ? { busy: p.playing, phase: p.state.phase, builds: p.state.builds } : null }); if (!s || s.busy) continue
    if (await page.locator('.news.on').count()) { await page.waitForTimeout(520); await page.keyboard.press('Space'); await page.waitForTimeout(300); continue }
    if (s.phase === 'lost') { await page.waitForTimeout(500); await shot('проигрыш'); console.log((await page.locator('.shade.on').innerText()).replace(/\n+/g, ' | ')); return }
    if (s.phase !== 'build') continue
    if (s.builds && how !== 'skip') { const n = await page.locator('button.tray').count(); await page.keyboard.press(`Digit${n}`); await page.waitForTimeout(80); await page.locator('.sign.gain').first().click(); await page.waitForTimeout(150); continue }
    if (s.builds) { await page.keyboard.press('Space'); await page.waitForTimeout(1100) }
    await page.keyboard.press('Space'); await page.waitForTimeout(150)
  }
}
