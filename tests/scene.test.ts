import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Timeline } from '../src/scene/motion.ts'
import { Pace } from '../src/scene/pace.ts'
import { findSpot } from '../src/ui/place.ts'

/** Часы вместо сцены: шаг это одна десятая секунды. */
function clock() {
  let task: ((dt: number, time: number) => boolean | void) | null = null
  const stage = { speed: 1, animate(f: NonNullable<typeof task>) { task = f; return () => { task = null } } }
  return { stage, run(steps: number) { for (let i = 0; i < steps && task; i++) task(0.1 * stage.speed, 0) } }
}

test('показ идёт со скоростью из настроек, а после него сцена живёт как обычно', async (t) => {
  t.mock.method(console, 'error', () => {})
  const log = [{ t: 0.05, id: 'a' }, { t: 0.55, id: 'b' }, { t: 0.95, id: 'c' }], heard: string[] = []
  let pace = 1
  const { stage, run } = clock(), line = new Timeline<(typeof log)[number]>(stage, () => pace)
  const end = line.play(log, 1, (e) => { heard.push(e.id); if (e.id === 'a') throw new Error('ошибка в одном событии') })
  run(3)
  assert.deepEqual(heard, ['a'])
  pace = 2
  run(3)
  assert.deepEqual([heard.join(''), stage.speed], ['ab', 2], 'скорость переключили посреди показа')
  run(3)
  await end
  assert.deepEqual([heard.join(''), line.playing, stage.speed], ['abc', false, 1])
  void line.play(log, 1, (e, skipped) => heard.push(e.id + Number(skipped)))
  line.skip()
  assert.equal(heard.slice(3).join(''), 'a1b1c1')
})

test('чёткость падает у медленной видеокарты и не падает от редких рывков', () => {
  const play = (frame: (i: number, sharp: number) => number) => { const p = new Pace(); for (let t = 0, i = 0; t < 30; i++) { const gap = Math.ceil(frame(i, p.sharp) * 60 - 1e-6) / 60; p.add(gap); t += gap } return p.sharp }
  assert.equal(play((i) => (i % 9 ? 0.012 : 0.09)), 1)
  const sharp = play((_, k) => 0.021 * k * k)
  assert.ok(sharp < 1 && sharp >= 0.7, String(sharp))
})

test('подсказка встаёт рядом с предметом, на экране и не на том, что обходит', () => {
  Object.assign(globalThis, { innerWidth: 1366, innerHeight: 768 })
  const at = { x: 600, y: 400, w: 120, h: 80 }, free = findSpot(300, 100, at, 20, [])
  assert.equal(free.side, 'top')
  const busy = findSpot(300, 100, at, 20, [{ x: 0, y: 0, w: 1366, h: 380, weight: 3 }])
  assert.equal(busy.side, 'bottom')
  // Помеха ушла, но прежнее место всё ещё хорошее: подсказка не прыгает.
  assert.equal(findSpot(300, 100, at, 20, [], busy).side, 'bottom')
  const corner = findSpot(300, 100, { x: 1300, y: 4, w: 60, h: 40 }, 20, [])
  assert.ok(corner.x >= 8 && corner.x + 300 <= 1358 && corner.y >= 8, JSON.stringify(corner))
})
