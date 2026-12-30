// Доказательства по моделям и миру: листы витрины, кадры игры, вечер, финал, уровни зданий, призрак под курсором.
//   ONLY=twin,run1 WHO=models npm run quick -- --size 1920x1080 --wait 50 --steps tools/steps/models.ts
//   sheet,world,place листы моделей; run1,run2 игра как есть; twin город как на образце; pairs забег 3, по два здания; long семь кварталов;
//   dusk вечер; final ворота; levels уровни; fresh,better призрак нового здания и улучшения; labels забег 3 с лентой «Не наелся», шесть и семь кварталов: печатает, какие подписи задевают друг друга.
// Все сразу в 45 секунд быстрой очереди не укладываются, снимай по два-три. На другом размере экрана к имени снимка добавится его ширина.
import type { Page } from 'playwright-core'

/** Город: кварталы через запятую, в квартале здания через плюс, уровень после двоеточия, сытость после равно, дикий продукт после собаки. */
const TOWNS = {
  twin: [2, 'fishery@potato,bakery@apple,oven@honey,butcher@mushroom,cheesery@mushroom,-@potato'], pairs: [3, 'bakery+butcher,mill+dairy,fishery+oven,cheesery:3+cellar,onions+smokehouse,-'],
  long: [2, 'bakery@apple,butcher@honey,cellar@potato,fishery@berry,oven@mushroom,cheesery@honey,-@potato'], levels: [2, 'bakery:2,butcher:3,cheesery:3,fishery:2,oven:3,cellar:2'], levels2: [2, 'smokehouse:3,dairy:2,onions:2,mill:3,dairy,mill'],
  labels: [3, 'cheesery=5+fishery=12,fishery=12+cheesery=5,bakery+smokehouse,oven:2+mill,butcher=14+cellar,onions+smokehouse:2'], labels7: [3, 'cheesery=5+fishery=12,fishery=12+cheesery=5,bakery+smokehouse,oven:2+mill,butcher=14+cellar,onions+smokehouse:2,fishery=12+cellar:3'], dusk: [2, 'bakery,butcher:2,oven,fishery,mill,-'], fresh: [2, 'oven,bakery,-,butcher,-,-'], better: [2, 'oven,bakery,-,butcher,-,-'],
} as const

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const only = process.env.ONLY?.split(','), wanted = (name: string) => !only || only.includes(name), root = new URL('.', page.url()).href, wide = page.viewportSize()!.width, snap = (name: string) => shot(wide === 1920 ? name : `${name}-${wide}`)
  const sheet = async (name: string, query: string) => { if (!wanted(name)) return; await page.goto(`${root}models.html?${query}`); await page.waitForFunction('window.ready === true', undefined, { timeout: 20000 }); await snap(name) }
  /** Открывает забег с чистого листа и ждёт хода игрока. */
  const play = async (query: string) => {
    await page.goto(root); await page.evaluate(() => localStorage.clear()); await page.goto(root + query); await page.waitForTimeout(250); await page.locator('.menu .main').first().click(); await page.waitForFunction(() => !!(window as any).game?.play)
    for (let i = 0; i < 90; i++) { await page.waitForTimeout(40); if (await page.locator('.news.on').count()) { await page.waitForTimeout(540); await page.keyboard.press('Space'); continue } if (i > 8 && !(await page.evaluate(() => (window as any).game.play.playing))) break }
    // Мышь над подносом показывает подсказки, для снимка она не нужна.
    await page.mouse.move(3, 400); await page.waitForTimeout(250)
  }
  /** Ставит придуманный город и убирает подсказки. */
  const town = async (name: keyof typeof TOWNS) => {
    const [run, list] = TOWNS[name]; await play(`?run=${run}&round=${run === 2 ? 4 : 3}&rush=14&seed=5`)
    await page.evaluate(async (list) => {
      const g = (window as any).game, s = g.play.save.now; let id = 900
      const items = list.split(','); while (s.blocks.length < items.length) s.blocks.push({ ...structuredClone(s.blocks[0]), id: id++ })
      items.forEach((item, i) => { const b = s.blocks[i], [houses, wild] = item.split('@') as [string, string?], kinds = houses.split('+'); if (wild) { b.wild = { ...b.wild, product: wild }; b.id = id++ } b.plots = b.plots.map((_: unknown, p: number) => { const [, kind, level, satiety] = /^([^:=]+):?(\d*)=?(\d*)$/.exec(kinds[p] ?? '-')!; return kind === '-' ? null : { id: id++, kind, level: Number(level) || 1, satiety: Number(satiety) || 5, stood: 0 } }) })
      s.rules = { ...s.rules, length: items.length }; s.trays = ['butcher', 'cheesery', 'fishery'].slice(0, s.trays.length); g.play.save.dealt = [...s.trays]; g.play.open(true); for (const e of document.querySelectorAll<HTMLElement>('.hint,.spot,.news')) e.style.display = 'none'; await g.stage.advance(0.5, 1 / 24)
    }, list)
    await page.waitForTimeout(150)
  }
  /** Только сцена: стол, таблички и подсказки спрятаны, время идёт по команде. */
  const bare = () => page.evaluate(async () => { const g = (window as any).game; g.play.hud.el.style.display = g.play.signs.el.style.display = 'none'; for (const e of document.querySelectorAll<HTMLElement>('.hint,.spot,.news,.tips')) e.style.display = 'none'; g.field.marks([]); g.field.shine(new Map()); await g.stage.advance(0.1) })

  await sheet('sheet', 'set=buildings,wild&cols=5&deep=3.1&tray=1')
  await sheet('world', 'set=world&bare=1&only=gate,wagon,cauldron,slab,teeth,lot,star,flag&cols=3&step=1.2&deep=3.6')
  await sheet('place', 'set=world&bare=1&only=cliff0,cliff1,cliff2,tree,cloud,rock0,rock1,rock2,fence,bush,fall,cobble0,cobble1,cobble2&cols=5&step=1.6&deep=6.6')
  for (const run of [1, 2]) if (wanted(`run${run}`)) { await play(`?run=${run}&round=3&rush=14&seed=${run === 1 ? 7 : 5}`); await snap(`run${run}`) }
  for (const name of ['twin', 'pairs', 'long'] as const) if (wanted(name)) { await town(name); await snap(name) }
  for (const name of ['labels', 'labels7'] as const) if (wanted('labels')) {
    await town(name)
    console.log(await page.evaluate(async () => {
      const g = (window as any).game; g.play.hud.note('Не наелся: нужно ещё 12', 'warn'); await new Promise((ok) => setTimeout(ok, 400))
      const all = [...document.querySelectorAll<HTMLElement>('.pill, .sign, .note, .tray em')].map((e) => [e.textContent!.trim() || e.className, e.getBoundingClientRect()] as const).filter(([, r]) => r.width > 0), out: string[] = []
      all.forEach(([a, p], i) => all.slice(i + 1).forEach(([b, q]) => { const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (x > 1 && y > 1) out.push(`«${a}» и «${b}» на ${Math.round(x)} × ${Math.round(y)}`) }))
      return out.length ? `Задевают друг друга: ${out.join('; ')}` : 'Подписи не задевают друг друга и ленту'
    }))
    await snap(name)
  }
  for (const name of ['levels', 'levels2'] as const) if (wanted('levels')) { await town(name); await bare(); await snap(name) }
  if (wanted('dusk')) { await town('dusk'); await bare(); await page.evaluate(async () => { const g = (window as any).game; void g.field.night(true, 0.4); g.beast.mood('doze'); await g.stage.advance(1.8, 1 / 24) }); await snap('dusk') }
  if (wanted('final')) { await town('twin'); await bare(); await page.evaluate(async () => { const g = (window as any).game, s = g.stage; g.beast.mood('full'); void g.field.gates(); await s.advance(3.6, 1 / 24); g.beast.mood('squeeze'); void g.field.room(6, 0.3, true); await s.advance(0.8, 1 / 24); g.beast.mood('doze'); await s.advance(2.6, 1 / 24) }); await snap('final') }
  for (const [name, block] of [['fresh', 2], ['better', 3]] as const) if (wanted(name)) {
    await town(name); const at = await page.evaluate((i) => { const g = (window as any).game; g.play.grab(0, false); const p = g.field.point(g.play.save.now.blocks[i].id, 'sign'); p.y = 0.2; p.z = 0.6; return g.stage.project(p) as { x: number; y: number } }, block)
    await page.mouse.move(at.x, at.y); await page.mouse.move(at.x + 2, at.y + 1); await page.evaluate(() => (window as any).game.stage.advance(0.3, 1 / 24)); await page.waitForTimeout(150); await snap(name)
  }
}
