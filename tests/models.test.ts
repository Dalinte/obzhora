import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { BUILDINGS } from '../src/content/buildings.ts'
import { PRODUCTS } from '../src/content/products.ts'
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
  for (const [name, limit] of [['wagon', 3000], ['gate', 3000], ['cauldron', 1500], ['slab', 1300], ['teeth', 1500]] as const) assert.ok(measure(name).triangles <= limit, `${name}: ${measure(name).triangles}`)
  for (const [name, ...parts] of [['wagon', 'wheel0', 'wheel3', 'flame', 'flame0', 'flame2'], ['mill', 'sails'], ['gate', 'light']]) for (const part of parts) assert.ok(models.make(name!).getObjectByName(part), `${name}: ${part}`)
})
test('все модели вместе весят не больше 1,6 МБ, материалы только свои', () => {
  const size = [...raw.values()].reduce((n, b) => n + b.length, 0)
  assert.ok(size <= 1.6 * 1024 * 1024, `${Math.round(size / 1024)} КБ`)
  for (const [f, b] of raw) for (const m of json(b).materials) assert.ok(['matte', 'glow', 'bubble'].includes(m.name), `${f}: ${m.name}`)
})
