import assert from 'node:assert/strict'
import { test } from 'node:test'

// Игры этого адреса делят одно хранилище браузера. Соседняя могла выключить подсказки под общим именем.
const box = new Map([['settings', JSON.stringify({ hints: false, music: 0 })], ['test.settings', JSON.stringify({ speed: 4 })]])
Object.assign(globalThis, { localStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } })
const { set, settings, tempo } = await import('../src/app/settings.ts')
const { seen } = await import('../src/app/save.ts')

test('настройки соседней игры нас не касаются, свои лежат под своим именем', () => {
  assert.equal(settings.hints, true)
  set({ music: 0.2 })
  assert.equal(JSON.parse(box.get('test.settings')!).music, 0.2)
  assert.deepEqual(JSON.parse(box.get('settings')!), { hints: false, music: 0 }, 'чужая запись цела')
})

test('скоростей две, «Быстрая» закрыта, пока игра её не откроет', () => {
  assert.equal(settings.speed, 1, 'незнакомая скорость становится обычной')
  set({ speed: 2 })
  assert.equal(tempo(), 1)
  set({ fast: true })
  assert.ok(tempo() > 1)
})

test('показанное помнится и после перезагрузки', () => {
  seen('news').add('mill', 'tower')
  seen('news').drop('tower')
  assert.deepEqual([seen('news').has('mill'), seen('news').has('tower'), box.has('test.news')], [true, false, true])
})
