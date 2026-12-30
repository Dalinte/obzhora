// Первые ходы забега 1: npm run quick -- --steps tools/steps/first.ts
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const calm = async () => { await page.waitForFunction(() => { const g = (window as any).game; return g?.play && !g.play.playing }, undefined, { timeout: 30000 }) }
  await shot('1-menu')
  await page.locator('.menu .main').click()
  await page.locator('.news.on').waitFor(); await page.waitForTimeout(900); await shot('2-goal')
  await page.keyboard.press('Space'); await page.locator('.hint.on').waitFor(); await page.waitForTimeout(500); await shot('3-first')
  await page.keyboard.press('Space'); await page.waitForTimeout(1900); await shot('4-bite')
  await calm(); await page.waitForTimeout(700); await shot('5-turn2')
  await page.keyboard.press('Digit1'); await page.waitForTimeout(500); await shot('6-hand')
}
