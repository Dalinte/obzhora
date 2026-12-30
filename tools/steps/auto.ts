// Играет мышью и клавишами за того, кто берёт самое большое число: npm run quick -- --query "?rush=8&seed=7" --steps tools/steps/auto.ts
// Переменные: TURNS сколько ходов пройти, SHOTS номера ходов, которые снять до стройки и после.
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const turns = Number(process.env.TURNS ?? 15), want = new Set((process.env.SHOTS ?? '').split(',').filter(Boolean)), log: string[] = []
  const state = () => page.evaluate(() => { const p = (window as any).game?.play; return p ? { busy: p.playing, phase: p.state.phase, id: `${p.state.run}.${p.state.round + 1}.${p.state.turn + 1}`, builds: p.state.builds, trays: p.state.trays as (string | null)[], belly: p.state.beast.belly, left: p.state.blocks.length } : null })
  await page.locator('.menu .main').click()
  let done = 0, last = ''
  for (let guard = 0; guard < 900 && done <= turns; guard++) {
    await page.waitForTimeout(60)
    const s = await state(); if (!s || s.busy) continue
    if (await page.locator('.news.on').count()) { if (process.env.NEWS) await shot(`новое-${s.id}`); await page.waitForTimeout(520); await page.keyboard.press('Space'); await page.waitForTimeout(300); continue }
    if (s.phase === 'gift') { await page.waitForTimeout(350); if (want.has('gift')) await shot('подарок'); await page.locator('.giftcard').first().click(); await page.waitForTimeout(300); continue }
    if (await page.locator('.shade.on').count()) { const text = (await page.locator('.shade.on').innerText()).replace(/\n+/g, ' | '); log.push(text); if (want.has('end')) { await page.waitForTimeout(400); await shot(`экран-${s.id}`) } if (s.phase !== 'camp' && process.env.STOP) break; await page.waitForTimeout(560); await page.keyboard.press('Space'); await page.waitForTimeout(300); continue }
    if (s.phase !== 'build') continue
    if (s.id !== last) { last = s.id; done++; if (done > turns) break; if (want.has(s.id)) { await page.waitForTimeout(500); await shot(`${s.id}-начало`) } }
    if (s.builds && s.trays.some(Boolean)) {
      let best = { tray: 0, block: '', gain: -1 }
      for (const [i, k] of s.trays.entries()) if (k) { await page.keyboard.press(`Digit${i + 1}`); const list = await page.locator('.sign.gain').evaluateAll((els) => els.map((e) => ({ block: (e as HTMLElement).dataset.block!, gain: Number(e.querySelector('.n')!.textContent!.replace('+', '')) }))); for (const x of list) if (x.gain > best.gain) best = { tray: i, ...x }; await page.keyboard.press('Escape') }
      if (best.block) { await page.keyboard.press(`Digit${best.tray + 1}`); await page.locator(`.sign[data-block="${best.block}"]`).hover(); if (want.has(s.id)) { await page.waitForTimeout(250); await shot(`${s.id}-рука`) } await page.locator(`.sign[data-block="${best.block}"]`).click(); log.push(`${s.id}: ${s.trays[best.tray]} +${best.gain}, в животе ${s.belly}, кварталов ${s.left}`); continue }
    }
    await page.keyboard.press('Space'); await page.waitForTimeout(120)
  }
  console.log(log.join('\n')); await shot('конец')
}
