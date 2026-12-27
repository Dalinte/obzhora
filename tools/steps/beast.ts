// Листы зверя: все настроения, двенадцать кадров укуса подряд, взгляд в пять точек, толщина, общий вид камерой игры.
//   WHO=beast npm run quick -- --page beast.html --wait 50 --steps tools/steps/beast.ts
//   ONLY=moods,bite снимает только названные листы.
import type { Page } from 'playwright-core'
import type {} from '../../src/scene/beast-demo.ts'

/** Настроение и секунда, на которой его лучше всего видно. */
const MOODS = [['wait', 1.4], ['follow', 1], ['drool', 0.8], ['worry', 1.1], ['hungry', 1.2], ['full', 0.8], ['amazed', 0.4], ['amazed', 1.05], ['doze', 2], ['squeeze', 1], ['stuck', 1], ['caught', 2.4]] as const
/** Пять точек, за которыми следят глаза: x, y, z сцены. */
const POINTS = [['ближний квартал', 0, 0.6, 0.4], ['дальний квартал', 12, 0.6, 0.4], ['поднос под рукой', 2, -2, 6], ['высоко над лентой', 3, 6, 0], ['прямо на игрока', -1, 5, 18]] as const

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const only = process.env.ONLY?.split(','), wanted = (name: string) => !only || only.includes(name)
  const take = async (name: string) => { await shot(name); await page.evaluate(() => window.demo.close()) }
  // Дальше время идёт только по команде сценария.
  await page.evaluate(() => window.demo.stage.advance(0.05))
  if (wanted('game')) { await page.evaluate(async () => { const d = window.demo; d.view(); await d.stage.advance(0.1); d.live(1.4); d.stage.renderNow() }); await take('game') }
  if (wanted('moods')) {
    await page.evaluate(async (list) => {
      const d = window.demo
      d.view(0, 262, 668); d.sheet(4, 3)
      for (const [mood, t] of list) { d.beast.mood('wait'); d.live(0.4); d.beast.mood(mood); d.live(t); d.put(`${mood}, ${t} с`) }
      d.beast.mood('wait')
    }, MOODS)
    await take('moods')
  }
  if (wanted('look')) {
    await page.evaluate(async (list) => {
      const d = window.demo
      d.view(0, 262, 668); d.sheet(3, 2); d.beast.mood('follow')
      for (const [name, x, y, z] of list) { d.beast.look(new d.THREE.Vector3(x, y, z)); d.live(0.8); d.put(name) }
      d.beast.look(null); d.live(0.8); d.put('look(null)')
      d.beast.mood('wait')
    }, POINTS)
    await take('look')
  }
  if (wanted('fat')) {
    await page.evaluate(async () => {
      const d = window.demo
      d.sheet(3, 2)
      for (const side of [false, true]) for (const k of [0, 0.5, 1]) { if (side) d.around(24, 16, 15); else d.view(0, 262, 668); d.beast.fat(k); d.beast.mood('follow'); d.live(0.5); d.beast.mood('wait'); d.live(2); d.put(`толщина ${k}`) }
      d.beast.fat(0); d.live(2)
    })
    await take('fat')
  }
  if (wanted('bite')) {
    await page.evaluate(async () => {
      const d = window.demo
      d.view(0, 240, 668); d.sheet(4, 3); await d.stage.advance(0.1); d.live(0.5)
      const done = d.beast.bite(d.tiles[0]!, { open: 0.6, snap: 0.45, chew: 1.2, gulp: 0.6 })
      // Двенадцать поз подряд: от раскрытой пасти до первых жевков.
      for (let i = 0; i < 37; i++) { if (i >= 3 && i < 15) d.put(`кадр ${i + 1}`); await d.stage.advance(1 / 12, 1 / 24) }
      await done
    })
    await take('bite')
  }
}
