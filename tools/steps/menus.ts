// Главное меню, пауза и «начать заново», в том числе посреди показа: CASE=first,round npm run quick -- --query "?rush=4&run=2" --steps tools/steps/menus.ts
// Случаи: first (чистая игра), round (раунд с первого хода посреди обеда), camp (в меню посреди привала и обратно), city (город с первого раунда), fresh (новая игра с выбором города), lost (кнопки проигрыша).
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  page.setDefaultTimeout(6000)
  const say = (name: string, ok: boolean, more: unknown = '') => { console.log(`${ok ? 'да ' : 'НЕТ'} ${name} ${typeof more === 'string' ? more : JSON.stringify(more)}`); if (!ok) process.exitCode = 1 }
  /** Что в ядре и что на экране: растения, здания, таблички, живот. Разошлись, значит, старый показ вмешался в новый город. */
  const look = () => page.evaluate(() => {
    const { play: p, field, signs } = { ...(window as any).game, signs: (window as any).game.play.signs }, s = p.state, bodies = field.bodies as Map<number, any>
    const core = s.blocks.map((b: any) => `${b.id}:${b.wild.product}:${b.plots.map((h: any) => h?.kind ?? '-').join('+')}`), seen = field.order.map((id: number) => { const b = bodies.get(id); return b ? `${id}:${b.land}:${b.houses.size}` : `${id}:нет` })
    const same = s.blocks.length === field.order.length && s.blocks.every((b: any) => { const x = bodies.get(b.id); return x && x.land === b.wild.product && x.houses.size === b.plots.filter(Boolean).length && [...x.houses.keys()].every((id: number) => b.plots.some((h: any) => h?.id === id)) }) && bodies.size === s.blocks.length
    const el = p.hud.bellyEl.querySelector('.now') as HTMLElement
    return { busy: p.playing as boolean, phase: s.phase as string, id: `${s.run}.${s.round + 1}.${s.turn + 1}`, belly: s.beast.belly as number, shown: Number(el.textContent || 0), trays: s.trays.join() as string, same: same && (signs.list as Map<number, unknown>).size === s.blocks.length, core, seen, wagon: field.wagon.visible as boolean, stray: document.querySelectorAll('.fly,.counter,.toast').length }
  })
  const calm = async () => { for (let i = 0, still = 0; i < 500; i++) { await page.waitForTimeout(50); const s = await look(); if (s.busy) { still = 0; continue } if (await page.locator('.news.on').count()) { still = 0; await page.waitForTimeout(540); await page.keyboard.press('Space'); await page.waitForTimeout(280); continue } if (++still > 3) return s } throw new Error('Показ не кончился') }
  const whole = async (name: string) => { await page.waitForTimeout(1500); const s = await calm(); say(`${name}: экран совпадает с игрой`, s.same && s.shown === s.belly && s.wagon && !s.stray, s.same && s.shown === s.belly ? '' : s); return s }
  const start = async () => { await page.locator('.menu .main').click(); await page.waitForFunction(() => !!(window as any).game?.play) }
  const pause = async () => { await page.locator('.side .round').nth(2).click(); await page.waitForTimeout(320) }
  const press = async (text: string) => { await page.locator('.shade.on .btn', { hasText: text }).last().click(); await page.waitForTimeout(320) }
  /** Ставит и звонит, не дожидаясь конца обеда. */
  const ring = async () => { await calm(); await page.evaluate(() => { const p = (window as any).game.play, s = p.state; for (let i = 0; i < 3 && s === p.state; i++) { p.grab(i); const h = p.hintMap && [...p.hintMap.values()].sort((a: any, b: any) => b.gain - a.gain)[0]; if (h) p.drop(h.block); else p.release() } }); await calm(); await page.evaluate(() => { const p = (window as any).game.play; p.ringAt = performance.now() - 2000; p.ring() }) }

  for (const name of (process.env.CASE ?? 'first,round,camp').split(',')) {
    if (name === 'first') {
      await shot('меню-впервые'); say('впервые одна кнопка «Играть»', (await page.locator('.menu .btn').allInnerTexts()).join() === 'Играть')
      await page.locator('.menu>.round').click(); await page.waitForTimeout(350); await shot('настройки'); await press('Закрыть'); await start(); await calm(); await pause(); await shot('пауза-первый-ход')
      say('на первом ходу начинать заново нечего', (await page.locator('.shade.on .btn.gold:disabled').count()) === 2); await press('Продолжить')
      await press('').catch(() => {})
    }
    if (name === 'round') {
      if (await page.locator('.menu').count()) await start(); await ring(); await calm(); await ring(); await page.waitForTimeout(900); const was = await look(); await pause(); await shot('пауза')
      await press('Начать с первого хода'); const now = await whole('раунд с первого хода посреди обеда'); say('ход первый, раунд прежний', now.id === was.id.replace(/\d$/, '1'), `${was.id} → ${now.id}`)
    }
    if (name === 'camp') {
      if (await page.locator('.menu').count()) await start()
      for (let i = 0; i < 12 && (await look()).phase !== 'camp'; i++) { await ring(); for (let k = 0; k < 160 && (await look()).busy && (await look()).phase !== 'camp'; k++) await page.waitForTimeout(40); if ((await look()).phase === 'lost') throw new Error('Проиграл раньше привала'); if ((await look()).phase === 'gift') { await calm(); await page.waitForTimeout(400); await page.locator('.giftcard').first().click() } }
      // Привал уже идёт: стемнело, жители несут котёл. Ждём, пока журнал кончится и пойдёт само застолье.
      for (let k = 0; k < 200 && !(await page.evaluate(() => !!(window as any).game.field.root.getObjectByName('pot'))); k++) await page.waitForTimeout(40)
      await page.waitForTimeout(200); await shot('привал'); await pause(); say('на привале раунд заново не начать', await page.locator('.shade.on .btn.gold').first().isDisabled()); await press('Главное меню'); await page.waitForTimeout(1200); await shot('меню-посреди-города')
      say('меню помнит город и раунд', /Второй город, раунд 2/.test(await page.locator('.menu .main').innerText()), await page.locator('.menu .main').innerText()); await page.keyboard.press('Escape'); await page.waitForTimeout(300); say('Esc в главном меню ничего не открывает', (await page.locator('.shade').count()) === 0)
      await page.locator('.menu .main').click(); const now = await whole('вернулся из меню'); say('начался второй раунд', now.id === '2.2.1' && now.phase === 'build', now.id)
    }
    if (name === 'city') {
      if (await page.locator('.menu').count()) await start(); await calm(); await pause(); await press('Начать с первого раунда'); await shot('вопрос'); say('спрашивает и называет раунд', /раунд 3 из 5/.test(await page.locator('.shade.on p').last().innerText())); await press('Вернуться'); say('пауза осталась', (await page.locator('.shade.on h2').innerText()) === 'Пауза')
      await page.evaluate(() => history.replaceState(null, '', location.pathname + '?rush=4&run=2')) // ?round=3 начинал бы с третьего раунда каждый новый город
      await press('Начать с первого раунда'); await press('Начать с первого раунда'); const now = await whole('город с первого раунда'); say('первый раунд', now.id === '2.1.1', now.id)
    }
    if (name === 'fresh') {
      // Игрок прошёл два города и ушёл в меню из третьего.
      if (await page.locator('.menu').count()) await start(); await calm(); await page.evaluate(() => { const p = (window as any).game.play; p.profile.run = 3; p.keep() }); await pause(); await press('Главное меню'); await shot('меню-новая-игра'); await page.locator('.menu .gold').click(); await page.waitForTimeout(400); await shot('выбор-города')
      say('три города, у двух печать', (await page.locator('.citycard').count()) === 3 && (await page.locator('.stamp').count()) === 2); say('предупреждает о начатом', /Начатый город пропадёт/.test(await page.locator('.shade.on').innerText())); await press('Вернуться'); await page.locator('.menu .gold').click(); await page.waitForTimeout(400)
      await page.evaluate(() => history.replaceState(null, '', location.pathname + '?rush=4')) // ?run=3 подменил бы выбранный город
      await page.locator('.citycard').first().click(); const now = await whole('новая игра с первого города'); say('первый город с начала', now.id === '1.1.1', now.id); say('карточки обучения снова придут', !(await page.evaluate(() => (window as any).game.news.has('cheese'))))
    }
    if (name === 'lost') {
      if (await page.locator('.menu').count()) await start(); await calm(); await page.evaluate(() => { const p = (window as any).game.play; p.save.now.beast.belly = 0; p.save.now.beast.hunger = 900; p.open() }); await calm(); await page.evaluate(() => { const p = (window as any).game.play; p.ringAt = performance.now() - 2000; p.ring() })
      for (let k = 0; k < 400 && !(await page.locator('.shade.on').count()); k++) await page.waitForTimeout(50); await page.waitForTimeout(500); await shot('проигрыш'); const words = await page.locator('.shade.on .btn').allInnerTexts(); say('экран проигрыша пришёл сам', words.length >= 2, words); await page.locator('.shade.on .btn').first().click(); const now = await whole('повтор после проигрыша'); say('снова первый ход', now.id.endsWith('.1') && now.phase === 'build', now.id)
    }
  }
}
