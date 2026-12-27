// Сжимает модели готовой сборки на месте: node tools/pack.ts dist
// GitHub Pages сжимает только текст, поэтому модели лежат в gzip, а распаковывает их src/scene/models.ts. Имена файлов прежние, исходники в public/models не меняются.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

export function pack(dir: string) {
  if (!existsSync(dir)) throw new Error(`Нет папки ${dir}: сначала собери игру, vite build`)
  const models = join(dir, 'models'), files = existsSync(models) ? readdirSync(models).filter((f) => f.endsWith('.glb')) : []
  let before = 0, after = 0
  for (const name of files) {
    const file = join(models, name), raw = readFileSync(file)
    // Уже сжата прошлым запуском.
    const small = raw[0] === 0x1f && raw[1] === 0x8b ? raw : gzipSync(raw, { level: 9 })
    writeFileSync(file, small)
    before += raw.length
    after += small.length
  }
  const mb = (n: number) => (n / 1e6).toFixed(2).replace('.', ',')
  console.log(files.length ? `Модели: ${mb(before)} → ${mb(after)} МБ` : 'Моделей в сборке нет, сжимать нечего')
}
if (process.argv[1]?.endsWith('pack.ts')) pack(process.argv[2] ?? 'dist')
