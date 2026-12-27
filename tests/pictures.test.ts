import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { DISHES } from '../src/content/dishes.ts'
import { PRODUCTS } from '../src/content/products.ts'
import { TOOLS } from '../src/content/tools.ts'
import { GUT, PICTURES, PROPS, spot } from '../src/ui/pictures.ts'

const FILE = 'public/ui/food.webp'
const size = (file: string) => { const b = readFileSync(file); assert.equal(b.toString('latin1', 12, 16), 'VP8X', `у ${file} есть прозрачность`); return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1] }

test('у каждого блюда, продукта и прибора есть своя картинка', () => {
  assert.equal(new Set(PICTURES).size, PICTURES.length, 'имена на листе не повторяются')
  const need = [...DISHES, ...PRODUCTS, ...TOOLS].map((x) => x.id).concat('wild', 'crumbs', 'gift', 'unknown')
  assert.deepEqual(need.filter((id) => !PICTURES.includes(id)), [])
  const places = new Set(need.map((id) => JSON.stringify(spot(id))))
  assert.equal(places.size, need.length, 'две картинки показывают одно место листа')
})

test('неизвестный ключ показывает закрытое блюдо', () => {
  assert.deepEqual(spot('нет такого'), spot('unknown'))
  assert.notDeepEqual(spot('unknown'), spot(PICTURES[0]!))
})

test('лист легче 300 КБ, и его размер совпадает с раскладкой', () => {
  assert.ok(statSync(FILE).size < 300_000)
  const [width, height] = size(FILE) as [number, number], cell = width / 8
  assert.equal(height, Math.ceil(PICTURES.length / 8) * cell)
  // Последняя клетка листа лежит в правом нижнем углу раскладки или левее, за край никто не выходит.
  for (const id of PICTURES) { const p = spot(id); assert.ok(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100, id) }
})

test('у каждого предмета стола есть картинка записанного размера', () => {
  for (const [name, [w, h]] of Object.entries(PROPS)) assert.deepEqual(size(`public/ui/${name}.webp`), [w, h], name)
  assert.deepEqual(PROPS['belly-stand'], PROPS['belly-glass'], 'стойка и стекло кладутся друг на друга')
  assert.deepEqual(PROPS['tray-open'], PROPS['tray-shut'], 'крышка открывается без прыжка')
  assert.deepEqual(PROPS['bell-base'], PROPS['bell-dome'], 'купол стоит на подставке')
})

test('контур живота замкнут и лежит внутри картинки, дно ниже верха', () => {
  assert.deepEqual([GUT.width, GUT.height], [...PROPS['belly-glass']])
  assert.match(GUT.path, /^M.*Z$/)
  const n = GUT.path.match(/-?\d+/g)!.map(Number)
  assert.ok(n.every((v, i) => v >= 0 && v <= (i % 2 ? GUT.height : GUT.width)))
  assert.ok(GUT.ceil < GUT.floor && GUT.floor <= GUT.height)
  assert.ok(Math.abs(Math.max(...n.filter((_, i) => i % 2)) - GUT.floor) < 4)
})
