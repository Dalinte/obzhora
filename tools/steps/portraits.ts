// Картинки зверя для карточек снимаются с самой игры: npm run quick -- --query "?round=4" --steps tools/steps/portraits.ts
// Поменялся зверь, ворота или повозка, запусти снова. Кладёт public/ui/beast-{win,lose,face}.webp.
import { writeFile } from 'node:fs/promises'
import type { Page } from 'playwright-core'

export default async (page: Page) => {
  await page.locator('.menu .main').click(); await page.waitForFunction(() => !!(window as any).game?.play); await page.waitForTimeout(700)
  await page.keyboard.press('Space'); await page.waitForTimeout(500)
  const run = (code: string) => page.evaluate(`(async () => { const g = window.game, { field, beast, stage, play } = g, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); ${code} })()`)
  /** Снимок куска сцены, сжатый самим браузером в webp. */
  const save = async (name: string, clip: { x: number; y: number; width: number; height: number }, width: number, clear = false) => {
    const png = (await page.screenshot({ clip, omitBackground: clear })).toString('base64')
    const webp = await page.evaluate(async ([data, w]) => { const im = new Image(); im.src = `data:image/png;base64,${data}`; await im.decode(); const c = document.createElement('canvas'); c.width = Number(w); c.height = Math.round((im.height / im.width) * Number(w)); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/webp', 0.86).split(',')[1]! }, [png, String(width)] as const)
    await writeFile(`public/ui/beast-${name}.webp`, Buffer.from(webp, 'base64')); console.log(name, Math.round(webp.length * 0.75 / 1024), 'КБ')
  }
  await run(`play.hud.el.style.display = play.signs.el.style.display = 'none'; g.guide.skip(); for (const e of document.querySelectorAll('.hint,.spot')) e.remove(); field.marks([]); field.shine(new Map())`)
  // Проигрыш: кварталов больше нет, повозка у самой пасти.
  await run(`field.set([]); await field.room(6, 0, true); beast.mood('drool'); beast.look(field.wagon.position.clone()); await wait(1000)`); await save('lose', { x: 520, y: 205, width: 1180, height: 760 }, 520)
  // Лицо на прозрачном фоне: оно стоит в сценках и в мини-ленте.
  await run(`document.documentElement.style.background = document.body.style.background = stage.canvas.style.background = 'none'; field.root.visible = false; beast.mood('wait'); await wait(900)`); await save('face', { x: 740, y: 305, width: 600, height: 600 }, 240, true)
  await run(`document.documentElement.style.background = document.body.style.background = stage.canvas.style.background = ''; field.root.visible = true; beast.mood('full'); await field.gates(); beast.mood('doze'); await wait(2600)`); await save('win', { x: 470, y: 215, width: 1180, height: 760 }, 520)
}
