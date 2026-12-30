// Каждая подсказка обучения: что она закрывает. ONLY=1.1,1.2 npm run quick -- --query "?rush=14&seed=7" --steps tools/steps/hints.ts
// ONLY перечисляет «город.раунд», по два-три за раз: больше в 45 секунд не помещается. Снимок каждой подсказки лежит в .shots.
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  page.setDefaultTimeout(6000)
  const root = new URL('.', page.url()).href, extra = new URL(page.url()).search.replace(/^\?/, ''), told = new Set<string>()
  const calm = async () => { for (let i = 0, still = 0; i < 400; i++) { await page.waitForTimeout(40); if (await page.evaluate(() => (window as any).game.play.playing)) { still = 0; continue } if (await page.locator('.news.on').count()) { still = 0; await page.waitForTimeout(520); await page.keyboard.press('Space'); await page.waitForTimeout(280); continue } if (++still > 4) return } throw new Error('Показ не кончился') }
  /** Подсказка встала: называем её, меряем, что под ней, и снимаем. */
  const look = async (where: string) => {
    for (let i = 0; i < 12 && !(await page.locator('.hint.on').count()); i++) await page.waitForTimeout(60)
    if (!(await page.locator('.hint.on').count())) return
    await page.waitForTimeout(260)
    const x = await page.evaluate(() => {
      const hint = document.querySelector('.hint.on'); if (!hint) return null // успела погаснуть
      const a = hint.getBoundingClientRect(), part = (r: DOMRect) => { const w = Math.min(a.right, r.right) - Math.max(a.left, r.left), h = Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top); return w > 0 && h > 0 ? Math.round((w * h * 100) / (r.width * r.height)) : 0 }
      const names: Record<string, string> = { '.sign': 'табличка', '.tile': 'квартал', '.pill:not([hidden])': 'число', '.tray .label': 'подпись подноса', '.tray em': 'лента', 'button.tray': 'поднос', '.belly .now': 'число в животе', '.belly .tag': 'бирка голода', '.order:not([hidden]) .cloud': 'облачко', '.bell:not(:disabled)': 'звонок', '.side .round': 'кнопка', '.road': 'свиток', '.crumbs:not([hidden])': 'крошки', '.price': 'ценник' }
      const over = Object.entries(names).flatMap(([q, name]) => [...document.querySelectorAll(q)].flatMap((el, i) => { const n = part(el.getBoundingClientRect()); return n > 3 ? [`${name} ${i + 1}: ${n}%`] : [] }))
      return { text: hint.querySelector('p')!.textContent!, size: `${Math.round(a.width)}×${Math.round(a.height)}`, over, out: a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight }
    })
    if (!x || told.has(x.text)) return
    told.add(x.text); console.log(`${where} «${x.text}» ${x.size}${x.out ? ' ВЫШЛА ЗА ЭКРАН' : ''}${x.over.length ? ' закрывает: ' + x.over.join(', ') : ''}`); await shot(`подсказка-${where}-${told.size}`)
  }
  for (const id of (process.env.ONLY ?? '1.1,1.2').split(',')) {
    const [run, round] = id.split('.')
    // Карточки прошлых городов игрок уже видел, иначе они займут очередь новых.
    const seen = [['goal', 'dish', 'cheese', 'upgrade'], ['fish', 'hungry', 'oven', 'order', 'cellar', 'smokehouse']].slice(0, Number(run) - 1).flat()
    await page.goto(root); await page.evaluate((news) => { localStorage.clear(); localStorage.setItem('obzhora.settings', JSON.stringify({ music: 0, sfx: 0, speed: 1, fast: false, hints: true })); localStorage.setItem('obzhora.news', JSON.stringify({ v: 1, data: news })) }, seen)
    await page.goto(`${root}?${extra}&run=${run}&round=${round}`); await page.locator('.menu .main').click(); await page.waitForFunction(() => !!(window as any).game?.play)
    for (let turn = 1; turn <= Number(process.env.TURNS ?? 3); turn++) {
      await calm(); await look(`${id}.${turn}`)
      for (let k = 0; k < 3; k++) {
        const best = await page.evaluate(() => { const p = (window as any).game.play, s = p.state; if (!s.builds) return null; let b: any = null; s.trays.forEach((t: string | null, i: number) => { if (!t) return; p.grab(i); if (p.hintMap) for (const h of p.hintMap.values()) if (h.gain > (b?.gain ?? -1)) b = h; p.release() }); return b && { tray: b.tray as number, block: b.block as number } })
        if (!best) break
        await page.keyboard.press(`Digit${best.tray + 1}`); await look(`${id}.${turn}-рука`); await page.evaluate((b) => (window as any).game.play.drop(b), best.block); await calm(); await look(`${id}.${turn}-после`)
      }
      await page.evaluate(() => { const p = (window as any).game.play; p.ringAt = performance.now() - 2000; p.ring() }); await look(`${id}.${turn}-обед`)
    }
  }
}
