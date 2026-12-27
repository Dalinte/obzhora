import assert from 'node:assert/strict'
import { test } from 'node:test'
import { int, makeRng, rand, shuffle, weighted } from '../src/core/rng.ts'

test('одно зерно даёт одну последовательность, разные потоки независимы', () => {
  const a = makeRng('7', 'draft'), b = makeRng('7', 'draft'), c = makeRng('7', 'shop')
  const first = Array.from({ length: 5 }, () => rand(a))
  assert.deepEqual(first, Array.from({ length: 5 }, () => rand(b)))
  assert.notDeepEqual(first, Array.from({ length: 5 }, () => rand(c)))
})

test('распределение ровное, нулевой вес не выпадает', () => {
  const r = makeRng('x'), count = [0, 0, 0, 0, 0, 0]
  for (let i = 0; i < 60000; i++) count[int(r, 0, 5)]!++
  for (const n of count) assert.ok(Math.abs(n - 10000) < 450, String(n))
  for (let i = 0; i < 500; i++) assert.notEqual(weighted(r, ['a', 'b'], (x) => (x === 'a' ? 1 : 0)), 'b')
  assert.deepEqual(shuffle(r, [1, 2, 3, 4]).sort(), [1, 2, 3, 4])
})
