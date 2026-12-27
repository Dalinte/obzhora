import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { BUILDINGS } from '../src/content/buildings.ts'
import { PRODUCTS } from '../src/content/products.ts'
import { blockAt, frame, FRONT, labelAt, plotAt, sizeOf, wildAt, wildSize } from '../src/scene/layout.ts'
import { Models } from '../src/scene/models.ts'

const DIR = new URL('../public/models/', import.meta.url), files = readdirSync(DIR).filter((f) => f.endsWith('.glb')), raw = new Map(files.map((f) => [f, readFileSync(new URL(f, DIR))] as const))
const models = await new Models().load([...raw.values()].map((b) => `data:model/gltf-binary;base64,${b.toString('base64')}`))
const json = (b: Buffer) => JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { materials: { name: string }[] }
function measure(name: string) {
  let triangles = 0
  const o = models.make(name); o.traverse((m) => { if (m instanceof THREE.Mesh) triangles += m.geometry.index!.count / 3 })
  return { triangles, box: new THREE.Box3().setFromObject(o) }
}
/** Помещается ли модель на своё место: ширина, глубина, высота в клетках, запас два сантиметра. */
function fits(name: string, limit: number, [w, d, h]: [number, number, number]) {
  const { triangles, box } = measure(name), ease = 0.02
  assert.ok(triangles <= limit, `${name}: ${triangles} треугольников, предел ${limit}`)
  assert.ok(box.min.x >= -w / 2 - ease && box.max.x <= w / 2 + ease, `${name}: ширина ${box.min.x.toFixed(2)}…${box.max.x.toFixed(2)}`)
  assert.ok(box.min.z >= -d / 2 - ease && box.max.z <= d / 2 + ease, `${name}: глубина ${box.min.z.toFixed(2)}…${box.max.z.toFixed(2)}`)
  assert.ok(box.max.y <= h + ease && box.min.y >= -0.1, `${name}: высота ${box.min.y.toFixed(2)}…${box.max.y.toFixed(2)}`)
}

test('у каждого здания есть модель, и она помещается на участок', () => { for (const b of BUILDINGS) { assert.ok(models.has(b.id), b.id); fits(b.id, 1500, [1.15, 0.95, 1.35]) } })
test('у каждого дикого продукта есть модель, и она помещается за зданием', () => { for (const p of PRODUCTS.filter((x) => x.wild)) { assert.ok(models.has(p.id), p.id); fits(p.id, 900, [1.5, 0.8, 1.2]) } })
test('повозка, ворота и плитка в бюджете, подвижное лежит отдельными узлами', () => {
  for (const [name, limit] of [['wagon', 3000], ['gate', 3000], ['cauldron', 1500], ['slab', 1600], ['teeth', 1500]] as const) assert.ok(measure(name).triangles <= limit, `${name}: ${measure(name).triangles}`)
  for (const [name, ...parts] of [['wagon', 'wheel0', 'wheel3', 'flame', 'flame0', 'flame2'], ['mill', 'sails'], ['gate', 'light']]) for (const part of parts) assert.ok(models.make(name!).getObjectByName(part), `${name}: ${part}`)
})
test('все модели вместе весят не больше 1,6 МБ, материалы только свои', () => {
  const size = [...raw.values()].reduce((n, b) => n + b.length, 0)
  assert.ok(size <= 1.6 * 1024 * 1024, `${Math.round(size / 1024)} КБ`)
  for (const [f, b] of raw) for (const m of json(b).materials) assert.ok(['matte', 'glow', 'bubble'].includes(m.name), `${f}: ${m.name}`)
})

// Экран 1920×1080 клетками по три точки: так видно, что от модели закрыто соседом.
const CELL = 3, COLS = 1920 / CELL, ROWS = 1080 / CELL, camera = new THREE.PerspectiveCamera(24, 16 / 9, 0.1, 200); frame(camera); camera.updateMatrixWorld()
const screen = (x: number, y: number, z: number) => { const v = blockAt(2).add(new THREE.Vector3(x, y, z)).project(camera); return { x: (v.x + 1) * 960, y: (1 - v.y) * 540 } }
/** Какие клетки экрана занимает модель на третьем квартале. */
function spot(name: string, at: THREE.Vector3, size: number): Set<number> {
  const out = new Set<number>(), o = models.make(name), v = new THREE.Vector3(); o.position.copy(blockAt(2)).add(at); o.scale.setScalar(size); o.updateMatrixWorld(true)
  o.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return
    const p = m.geometry.attributes.position!, index = m.geometry.index!, q = Array.from({ length: p.count }, (_, i) => { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).project(camera); return [((v.x + 1) * COLS) / 2, ((1 - v.y) * ROWS) / 2] as const })
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [q[index.getX(i)]!, q[index.getX(i + 1)]!, q[index.getX(i + 2)]!], area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(area) < 1e-9) continue
      for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++) for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) { const u = ((b[0] - x - 0.5) * (c[1] - y - 0.5) - (b[1] - y - 0.5) * (c[0] - x - 0.5)) / area, w = ((c[0] - x - 0.5) * (a[1] - y - 0.5) - (c[1] - y - 0.5) * (a[0] - x - 0.5)) / area; if (u >= 0 && w >= 0 && u + w <= 1) out.add(y * COLS + x) }
    }
  })
  return out
}
/** Какая доля модели видна за другими. */
const seen = (o: Set<number>, ...front: Set<number>[]) => { let n = 0; for (const k of o) if (!front.some((f) => f.has(k))) n++; return n / o.size }
const wild = PRODUCTS.filter((p) => p.wild).map((p) => p.id)

test('одно здание занимает почти всю ширину плитки, дикий продукт за ним виден почти целиком', () => {
  const tile = screen(1, 0, 0.5).x - screen(-1, 0, 0.5).x, plants = wild.map((id) => [id, spot(id, wildAt(1), wildSize(1))] as const)
  for (const { id } of BUILDINGS) {
    const house = spot(id, plotAt(0, 1), sizeOf(1, 1)), xs = [...house].map((k) => k % COLS), part = ((Math.max(...xs) - Math.min(...xs) + 1) * CELL) / tile
    assert.ok(part > 0.78 && part < 0.89, `${id} занимает ${Math.round(part * 100)}% ширины плитки`)
    for (const [plant, p] of plants) for (const [level, least] of [[1, 0.82], [3, 0.7]] as const) { const share = seen(p, level === 1 ? house : spot(id, plotAt(0, 1), sizeOf(level, 1))); assert.ok(share >= least, `${plant} за ${id} уровня ${level} виден на ${Math.round(share * 100)}%`) }
  }
})
test('два здания в квартале крупные и не слипаются, дикий продукт виден', () => {
  const left = BUILDINGS.map((b) => [b.id, spot(b.id, plotAt(0, 2), sizeOf(1, 2))] as const), right = BUILDINGS.map((b) => [b.id, spot(b.id, plotAt(1, 2), sizeOf(1, 2))] as const), plants = wild.map((id) => [id, spot(id, wildAt(2), wildSize(2))] as const)
  for (const [a, l] of left) for (const [b, r] of right) { assert.ok(seen(r, l) >= 0.82, `${b} за ${a} виден на ${Math.round(seen(r, l) * 100)}%`); for (const [plant, p] of plants) assert.ok(seen(p, l, r) >= 0.9, `${plant} за ${a} и ${b} виден на ${Math.round(seen(p, l, r) * 100)}%`) }
})
test('город стоит на экране там же, где на образце, число под зданием ниже зубов', () => {
  const top = screen(0, wildAt(1).y + 1.2, wildAt(1).z).y / 1080, low = screen(0, -0.5, FRONT).y / 1080
  assert.ok(top > 0.33 && top < 0.4 && low > 0.61 && low < 0.66, `растение от ${top.toFixed(2)}, низ плитки ${low.toFixed(2)}`)
  // Число высотой 34 точки: у одного здания висит на боку плитки, зубы стоят на её верхе. У правого из двух помещается на траве между порогом и зубами.
  const under = labelAt(0, 1), inside = labelAt(1, 2), right = plotAt(1, 2), teeth = screen(inside.x, 0.265, FRONT + 0.03).y
  assert.ok(screen(under.x, under.y, under.z).y - 17 > screen(0, 0.03, FRONT + 0.03).y, 'число закрывает зубы')
  assert.ok(screen(inside.x, inside.y, inside.z).y + 16 <= teeth && screen(inside.x, inside.y, inside.z).y - 16 >= screen(right.x, 0, right.z + 0.47 * sizeOf(1, 2)).y - 2, 'числу правого здания тесно на траве')
})
