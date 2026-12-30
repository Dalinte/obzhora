// Проверяет действия игрока, которых нет в сценарии auto: CASE=undo,drag,keys,reload npm run quick -- --query "?rush=14&seed=7&run=2" --steps tools/steps/check.ts
// Случаи: undo, drag, keys, reload, replay (нужен ?round=3), gift, double, speed. double тратит ход впустую, поэтому gift ставь раньше него, а speed после: кнопка открывается за обедом.
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  page.setDefaultTimeout(6000)
  const say = (name: string, ok: boolean, more: unknown = '') => { console.log(`${ok ? 'да ' : 'НЕТ'} ${name} ${typeof more === 'string' ? more : JSON.stringify(more)}`); if (!ok) process.exitCode = 1 }
  const state = () => page.evaluate(() => { const p = (window as any).game.play, s = p.state; return { busy: p.playing as boolean, phase: s.phase as string, id: `${s.run}.${s.round + 1}.${s.turn + 1}`, builds: s.builds as number, trays: s.trays as (string | null)[], belly: s.beast.belly as number, hunger: s.beast.hunger as number, tools: s.tools as string[], houses: s.blocks.flatMap((b: any, i: number) => b.plots.flatMap((h: any) => (h ? [`${i}:${h.kind}${h.level}`] : []))) as string[], ids: s.blocks.map((b: any) => b.id) as number[] } })
  // Карточка открывается через миг после показа, поэтому спокойно только тогда, когда тихо три раза подряд.
  const calm = async () => { for (let i = 0, still = 0; i < 400; i++) { await page.waitForTimeout(60); const s = await state(); if (s.busy) { still = 0; continue } if (await page.locator('.news.on').count()) { still = 0; await page.waitForTimeout(540); await page.keyboard.press('Space'); await page.waitForTimeout(300); continue } if (++still > 3) return s } throw new Error('Показ не кончился') }
  const at = async (block: number) => page.evaluate((id) => { const g = (window as any).game, p = g.field.point(id, 'wild').clone(); p.y -= 1.2; p.z += 1; return g.stage.project(p) as { x: number; y: number } }, block)
  await page.locator('.menu .main').click(); await page.waitForFunction(() => !!(window as any).game?.play); let s = await calm()
  for (const name of (process.env.CASE ?? 'undo,drag,keys,reload').split(',')) {
    s = await calm()
    if (name === 'undo') {
      await page.keyboard.press('Digit1'); await page.locator('.sign.gain').first().click(); const mid = await calm(); say('дом встал', mid.houses.length === s.houses.length + 1 || mid.houses.join() !== s.houses.join(), mid.houses)
      await page.locator('.side .round').first().click(); await page.waitForTimeout(200); const back = await state(); say('отмена вернула дом на поднос', back.houses.join() === s.houses.join() && back.trays.join() === s.trays.join() && back.builds === s.builds, back.trays)
    }
    if (name === 'drag') {
      const tray = (await page.locator('button.tray').first().boundingBox())!, block = s.ids.at(-1)!, to = await at(block)
      await page.mouse.move(tray.x + tray.width / 2, tray.y + tray.height / 2); await page.mouse.down(); await page.mouse.move(to.x - 40, to.y - 20, { steps: 6 }); await page.mouse.move(to.x, to.y, { steps: 4 }); await page.waitForTimeout(120); await shot('перетаскивание'); await page.mouse.up()
      const after = await calm(); say('дом перетащили', after.houses.length === s.houses.length + 1, after.houses); await page.keyboard.press('Backspace'); await page.waitForTimeout(150); say('Backspace отменил', (await state()).houses.join() === s.houses.join())
      await page.locator('button.tray').first().click(); await page.waitForTimeout(80); say('щелчок берёт', await page.locator('.tray.held').count() === 1); await page.mouse.click(to.x, to.y, { button: 'right' }); say('правая кнопка отпускает', await page.locator('.tray.held').count() === 0)
      await page.locator('button.tray').first().click(); await page.mouse.click(to.x, to.y); const put = await calm(); say('щелчок по полю ставит', put.houses.length === s.houses.length + 1, put.houses); await page.keyboard.press('Backspace'); await page.waitForTimeout(150)
    }
    if (name === 'keys') {
      await page.keyboard.press('Digit1'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(80); await shot('клавиши'); say('стрелки выбирают участок', await page.locator('.sign.over').count() === 1); await page.keyboard.press('Escape'); say('Esc отпускает', await page.locator('.tray.held').count() === 0)
      await page.keyboard.press('Digit1'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); const after = await calm(); say('Enter ставит', after.houses.join() !== s.houses.join(), after.houses); await page.keyboard.press('Escape'); await page.waitForTimeout(350); say('Esc открывает настройки', await page.locator('.shade.on').count() === 1); await shot('настройки'); await page.keyboard.press('Escape'); await page.waitForTimeout(350)
      await page.locator('.side .round').nth(1).click(); await page.waitForTimeout(400); await shot('книга'); await page.keyboard.press('Escape'); await page.waitForTimeout(350); await page.keyboard.press('Backspace'); await page.waitForTimeout(150)
    }
    if (name === 'reload') {
      await page.keyboard.press('Digit1'); await page.locator('.sign.gain').first().click(); const was = await calm()
      await page.evaluate(() => history.replaceState(null, '', location.pathname + '?rush=14')); await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(700); say('в меню «Продолжить» с городом и раундом', /^Продолжить\s+Второй город, раунд 1$/.test(await page.locator('.menu .main').innerText())); await page.locator('.menu .main').click(); await page.waitForFunction(() => !!(window as any).game?.play); const now = await calm()
      say('перезагрузка вернула тот же ход', now.id === was.id && now.houses.join() === was.houses.join() && now.belly === was.belly && now.trays.join() === was.trays.join(), now.id); await page.keyboard.press('Backspace'); await page.waitForTimeout(150); say('отмена пережила перезагрузку', (await state()).houses.join() === s.houses.join())
    }
    if (name === 'double') { const was = s.id; await page.locator('.bell').dblclick(); await page.waitForTimeout(400); say('двойной щелчок по звонку хода не сжёг', (await state()).id === was); await page.waitForTimeout(1100); await page.locator('.bell').click(); await page.waitForTimeout(200); say('второй удар через секунду звонит', (await state()).busy || (await state()).id !== was) }
    if (name === 'gift') {
      // Ставим у пасти заказанную шарлотку сами: на случайных подносах её может не быть.
      await page.evaluate(() => { const p = (window as any).game.play, s = p.save.now, b = s.blocks[0]; b.wild.product = 'apple'; b.plots[0] = { id: 9999, kind: 'bakery', level: 1, satiety: 5, stood: 0 }; s.order = 'charlotte'; p.open() }); await page.waitForTimeout(300); await calm()
      await page.keyboard.press('Space'); await page.waitForTimeout(1150); await page.keyboard.press('Space'); for (let i = 0; i < 300 && !(await page.locator('.giftcard').count()); i++) await page.waitForTimeout(60)
      await page.waitForTimeout(400); await shot('подарок'); await page.locator('.giftcard').first().click(); const after = await calm(); say('прибор взят', after.tools.length === s.tools.length + 1, after.tools); await page.waitForTimeout(300); await shot('с-прибором')
    }
    if (name === 'speed') { say('кнопка скорости видна', await page.locator('.side .round').nth(3).isVisible()); await page.locator('.side .round').nth(3).click(); say('быстрая включена', await page.evaluate(() => JSON.parse(localStorage.getItem('obzhora.settings') ?? '{}').speed) === 2); await page.locator('.side .round').nth(3).click() }
    if (name === 'replay') {
      for (let i = 0; i < 60; i++) { s = await calm(); if (s.phase === 'lost') break; if (s.phase === 'gift') { await page.waitForTimeout(350); await page.locator('.giftcard').first().click(); continue } if (s.builds) { await page.keyboard.press('Digit1'); await page.waitForTimeout(60); await page.locator('.sign.gain').first().click(); await calm() } await page.keyboard.press('Space'); await page.waitForTimeout(150) }
      await page.waitForTimeout(450); await shot('проигрыш'); await page.locator('.shade.on .btn').first().click(); const now = await calm(); say('раунд начался заново', now.phase === 'build' && now.id.endsWith('.1'), now)
    }
  }
}
