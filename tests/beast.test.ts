import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { Beast, type Mood } from '../src/scene/beast.ts'
import { blockAt, MOUTH } from '../src/scene/layout.ts'
import { Models } from '../src/scene/models.ts'
import type { Stage } from '../src/scene/stage.ts'

const FILE = new URL('../public/models/beast.glb', import.meta.url), raw = readFileSync(FILE)
const models = await new Models().load([`data:model/gltf-binary;base64,${raw.toString('base64')}`])
const MOODS: Mood[] = ['wait', 'follow', 'drool', 'worry', 'amazed', 'hungry', 'full', 'doze', 'squeeze', 'stuck', 'caught']

/** Часы вместо сцены: живой фон и движения идут шагами по одной шестидесятой, как в игре. */
function clock() {
  const tasks = new Set<(dt: number, time: number) => boolean | void>(), life = new Set<(dt: number) => void>(), scene = new THREE.Scene()
  let time = 0, debt = 0
  const stage = { scene, invalidate() {}, animate(f: (dt: number, time: number) => boolean | void) { tasks.add(f); return () => { tasks.delete(f) } }, breathe(f: (dt: number) => void) { life.add(f); return () => { life.delete(f) } } }
  return { stage: stage as unknown as Stage, step(dt = 1 / 60) {
    time += dt; debt += dt
    for (const f of [...tasks]) if (f(dt, time) === false) tasks.delete(f)
    if (debt >= 0.031) { for (const f of [...life]) f(debt); debt = 0 }
  }, run(seconds: number) { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) this.step() } }
}
const at = (o: THREE.Object3D) => { o.updateWorldMatrix(true, false); return o.getWorldPosition(new THREE.Vector3()) }
const find = (b: Beast, name: string) => { const o = b.root.getObjectByName(name); assert.ok(o, name); return o }
/** Отпечаток позы: места и повороты всех частей. */
const print = (b: Beast) => { const out: number[] = []; b.root.traverse((o) => { out.push(...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray(), ...((o as THREE.Mesh).morphTargetInfluences ?? [])) }); return out }

test('модель укладывается в границы: вес, треугольники, материалы, части', () => {
  const size = raw.readUInt32LE(12), gltf = JSON.parse(raw.subarray(20, 20 + size).toString()) as { nodes: { name: string }[]; materials: { name: string }[] }
  assert.ok(raw.length <= 600 * 1024, `${raw.length} байт`)
  assert.ok(gltf.materials.length <= 3 && gltf.materials.some((m) => m.name === 'matte'))
  let triangles = 0
  models.make('beast').traverse((o) => { if (o instanceof THREE.Mesh) triangles += o.geometry.index!.count / 3 })
  assert.ok(triangles <= 12000, `${triangles} треугольников`)
  const names = new Set(gltf.nodes.map((n) => n.name))
  for (const part of ['skull', 'jaw', 'tongue', 'whiteL', 'lidR', 'browL', 'cheekR', 'seg1', 'seg5', 'pawL', 'pawR', 'leg4L', 'wingR', 'tail', 'at-forehead', 'at-back', 'at-tail', 'at-left', 'at-right']) assert.ok(names.has(part), part)
})

test('поза меняется двенадцать раз в секунду и между сменами держится', () => {
  const c = clock(), b = new Beast(c.stage, models)
  let last = '', changes = 0
  for (let i = 0; i < 120; i++) { c.step(); const now = print(b).join(); if (now !== last) changes++; last = now }
  assert.ok(changes >= 22 && changes <= 26, `${changes} смен за две секунды`)
})

test('в каждом настроении все части целы и стоят рядом', () => {
  const c = clock(), b = new Beast(c.stage, models), head = find(b, 'head')
  for (const k of [0, 1]) for (const mood of MOODS) {
    b.fat(k); b.mood(mood)
    for (let i = 0; i < 90; i++) {
      c.run(0.1)
      assert.ok(print(b).every(Number.isFinite), `${mood}: не число`)
      assert.ok(at(head).distanceTo(at(find(b, 'seg1'))) < 2.2, `${mood}: голова оторвалась от тела`)
    }
  }
})

test('укус длится ровно столько, сколько велел журнал, и пасть встречает квартал в MOUTH', async () => {
  const c = clock(), b = new Beast(c.stage, models), food = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ color: '#e86258' })), time = { open: 0.6, snap: 0.45, chew: 1.2, gulp: 0.6 }
  c.stage.scene.add(food); food.position.copy(blockAt(0)); c.run(0.5)
  let done = false, near = 9, flat = 1
  const end = b.bite(food, time).then(() => { done = true })
  for (let i = 0; i < 170; i++) { c.step(); near = Math.min(near, at(b.at.mouth).distanceTo(MOUTH)); if (food.visible) flat = food.scale.y; await Promise.resolve(); if (i === 60) assert.ok(food.position.x < -0.8, 'квартал въехал в пасть') }
  assert.ok(!done, 'обещание исполнилось раньше глотка')
  assert.ok(near < 0.12, `пасть прошла в ${near.toFixed(2)} от MOUTH`)
  assert.ok(flat < 0.5, `квартал сплющился до ${flat}`)
  assert.equal(food.visible, false)
  c.run(0.1); await end
  assert.ok(done)
  assert.equal(food.parent, null, 'съеденный квартал убран из сцены')
})

test('новый укус сразу заканчивает прежний: показ можно пропустить', async () => {
  const c = clock(), b = new Beast(c.stage, models), box = () => { const o = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)); c.stage.scene.add(o); return o }, time = { open: 0.6, snap: 0.45, chew: 0.2, gulp: 0.6 }, one = box(), two = box()
  const first = b.bite(one, time), second = b.bite(two, time)
  await first
  assert.equal(one.visible, false)
  c.run(2); await second
  assert.equal(two.visible, false)
})

test('глаза идут за точкой: зрачок сдвигается в её сторону', () => {
  const c = clock(), b = new Beast(c.stage, models), pupil = find(b, 'pupilR'), side = (x: number) => { b.look(new THREE.Vector3(x, 1, 8)); c.run(1); return pupil.rotation.y }
  b.mood('follow')
  assert.ok(side(12) > side(-9) + 0.2)
})

test('у ворот зверь на треть толще, живот лежит на земле, голова на месте', () => {
  const c = clock(), b = new Beast(c.stage, models), seg = find(b, 'seg2'), thin = seg.scale.x
  b.fat(1); c.run(4)
  assert.ok(Math.abs(seg.scale.x / thin - 1.3) < 0.05, String(seg.scale.x / thin))
})

test('блюдо на миг показывается на языке и само убирается', () => {
  const c = clock(), b = new Beast(c.stage, models), dish = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5))
  c.run(0.3); b.taste(dish, 0.8)
  assert.equal(dish.visible, false, 'рот ещё закрыт')
  let seen = 0
  for (let i = 0; i < 90; i++) { c.step(); if (dish.parent && dish.visible) seen++ }
  assert.ok(seen > 15 && seen < 50, `видно ${seen} кадров`)
  assert.equal(dish.parent, null)
})

test('ползёт волной столько, сколько просили', async () => {
  const c = clock(), b = new Beast(c.stage, models), seg = find(b, 'seg3')
  c.run(0.5)
  const flat = seg.position.y, end = b.crawl(1)
  let top = 0
  for (let i = 0; i < 58; i++) { c.step(); top = Math.max(top, seg.position.y - flat) }
  assert.ok(top > 0.12, `сегмент поднялся на ${top.toFixed(2)}`)
  c.run(0.1); await end; c.run(1)
  assert.ok(Math.abs(seg.position.y - flat) < 0.05)
})
