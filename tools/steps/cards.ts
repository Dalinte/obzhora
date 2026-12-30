// Снимает карточки «Новое» одну за другой: CARDS=goal,fish npm run quick -- --query "?seed=7" --steps tools/steps/cards.ts
// WAIT: через сколько миллисекунд снимать, по умолчанию в конце сценки.
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  await page.locator('.menu .main').click(); await page.waitForFunction(() => !!(window as any).game?.play); await page.waitForTimeout(500)
  await page.evaluate(() => (window as any).game.screens.clear())
  for (const id of (process.env.CARDS ?? 'goal,dish,cheese,upgrade,fish,hungry,oven,order,cellar,smokehouse').split(',')) {
    await page.waitForTimeout(350); await page.evaluate((x) => { const g = (window as any).game; g.guide.forget(); void g.card(x, 'fishchips') }, id)
    await page.waitForTimeout(Number(process.env.WAIT ?? 4300)); await shot(`карточка-${id}`); await page.evaluate(() => (window as any).game.screens.clear())
  }
}
