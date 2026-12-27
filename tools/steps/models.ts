// Доказательства по моделям и миру: листы витрины, кадры игры, вечер, финал, уровни зданий.
//   WHO=models npm run quick -- --size 1920x1080 --wait 50 --steps tools/steps/models.ts
//   ONLY=sheet,world,place,run1,run2,dusk,final,levels снимает только названное. Все сразу в 45 секунд быстрой очереди не укладываются.
import type { Page } from 'playwright-core'

const GAMES = { run1: '?run=1&round=3&rush=14&seed=7', run2: '?run=2&round=3&rush=14&seed=5' } as const

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const only = process.env.ONLY?.split(','), wanted = (name: string) => !only || only.includes(name), root = new URL('.', page.url()).href
  const sheet = async (name: string, query: string) => { if (!wanted(name)) return; await page.goto(`${root}models.html?${query}`); await page.waitForFunction('window.ready === true', undefined, { timeout: 20000 }); await shot(name) }
  /** Открывает забег с чистого листа и ждёт хода игрока. */
  const play = async (query: string) => {
    await page.goto(root); await page.evaluate(() => localStorage.clear()); await page.goto(root + query); await page.waitForTimeout(250); await page.locator('.menu .btn').first().click(); await page.waitForFunction(() => !!(window as any).game?.play)
    for (let i = 0; i < 90; i++) { await page.waitForTimeout(40); if (await page.locator('.news.on').count()) { await page.waitForTimeout(540); await page.keyboard.press('Space'); continue } if (i > 8 && !(await page.evaluate(() => (window as any).game.play.playing))) break }
    // Мышь над подносом показывает подсказки, для снимка она не нужна.
    await page.mouse.move(3, 500); await page.waitForTimeout(250)
  }
  /** Только сцена: стол, таблички и подсказки спрятаны, время идёт по команде. */
  const bare = () => page.evaluate(async () => { const g = (window as any).game; g.play.hud.el.style.display = g.play.signs.el.style.display = 'none'; for (const e of document.querySelectorAll<HTMLElement>('.hint,.spot,.news,.tips')) e.style.display = 'none'; g.field.marks([]); g.field.shine(new Map()); await g.stage.advance(0.1) })

  await sheet('sheet', 'set=buildings,wild&cols=5&deep=3.1&tray=1')
  await sheet('world', 'set=world&bare=1&only=gate,wagon,cauldron,slab,teeth,lot,star,flag&cols=3&step=1.2&deep=3.6')
  await sheet('place', 'set=world&bare=1&only=cliff0,cliff1,cliff2,tree,cloud,rock0,rock1,rock2,fence,bush,fall,cobble0,cobble1,cobble2&cols=5&step=1.6&deep=6.6')
  for (const [name, query] of Object.entries(GAMES)) if (wanted(name)) { await play(query); await shot(name) }
  if (wanted('dusk') || wanted('final')) {
    await play(GAMES.run2); await bare()
    if (wanted('dusk')) { await page.evaluate(async () => { const g = (window as any).game; void g.field.night(true, 0.4); g.beast.mood('doze'); await g.stage.advance(1.8, 1 / 24) }); await shot('dusk'); await page.evaluate(async () => { const g = (window as any).game; void g.field.night(false, 0.2); g.beast.mood('full'); await g.stage.advance(0.4, 1 / 24) }) }
    if (wanted('final')) { await page.evaluate(async () => { const g = (window as any).game, s = g.stage; g.beast.mood('full'); void g.field.gates(); await s.advance(3.6, 1 / 24); g.beast.mood('squeeze'); void g.field.room(6, 0.3, true); await s.advance(0.8, 1 / 24); g.beast.mood('doze'); await s.advance(1.8, 1 / 24) }); await shot('final') }
  }
  if (wanted('levels')) {
    await play(GAMES.run2); await bare()
    await page.evaluate(async () => {
      const g = (window as any).game; let id = 500
      const block = (wild: string, plots: ([string, number, number] | null)[]) => ({ id: id++, wild: { product: wild, satiety: 2 }, plots: plots.map((p) => p && { id: id++, kind: p[0], level: p[1], satiety: p[2], stood: 0 }), extra: [], mult: 0, lane: 0 })
      g.field.set([block('berry', [['bakery', 1, 5], ['butcher', 2, 7]]), block('honey', [['mill', 3, 5], ['dairy', 1, 3]]), block('apple', [['fishery', 2, 3]]), block('mushroom', [['cheesery', 3, 14]]), block('potato', [['onions', 2, 4]]), block('berry', [['smokehouse', 3, 0], null])])
      g.beast.mood('follow'); await g.stage.advance(1, 1 / 24)
    })
    await shot('levels')
  }
}
