// Первый запуск примера из src/main.ts: меню, карточка «Новое», подсказка обучения и подсказка с улучшением.
//   npm run quick -- --steps tools/steps/first.ts
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  await shot('first-menu')
  await page.getByRole('button', { name: 'Начать игру' }).click()
  await page.locator('.news.on').waitFor()
  // Полсекунды новая карточка не слушает нажатий.
  await page.waitForTimeout(900)
  await shot('first-news')
  await page.keyboard.press('Space')
  await page.locator('.hint.on').waitFor()
  await page.waitForTimeout(400)
  await shot('first-hint')
  await page.getByRole('button', { name: 'Дом' }).hover()
  await page.locator('.tips.on').waitFor()
  await page.waitForTimeout(300)
  await shot('first-tip')
}
