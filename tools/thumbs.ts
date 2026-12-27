// Картинки зданий для карточек из самих моделей: public/ui/thumbs/<имя>.webp
// ONLY=mill,tower npm run thumbs снимает только названные.
import { mkdirSync, writeFileSync } from 'node:fs'
import { open } from './browser.ts'

const side = Number(process.argv[2] ?? 384)
const s = await open({ page: 'models.html?thumbs' + (process.env.ONLY ? '&only=' + process.env.ONLY : ''), size: [side, side] })
await s.page.waitForFunction('window.ready === true', undefined, { timeout: 60000 })
const names = (await s.page.evaluate('window.names')) as string[]
mkdirSync('public/ui/thumbs', { recursive: true })
for (const name of names) {
  const url = (await s.page.evaluate((n) => window.thumb!(n), name)) as string
  writeFileSync(`public/ui/thumbs/${name}.webp`, Buffer.from(url.split(',')[1]!, 'base64'))
}
await s.finish()
console.log(`Готово: ${names.length} картинок по ${side} px`)
if (s.errors.length) console.log(s.errors.join('\n'))
