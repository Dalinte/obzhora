import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Seen } from '../src/app/save.ts'
import { News, type NewsCard } from '../src/ui/news.ts'
import { Tales, type Step } from '../src/ui/tales.ts'

function memory(): Seen {
  const ids = new Set<string>()
  return { has: (id) => ids.has(id), add: (...x) => x.forEach((id) => ids.add(id)), drop: (...x) => x.forEach((id) => ids.delete(id)), clear: () => ids.clear() }
}
const here = { x: 0, y: 0 }
const step = (id: string, o: Partial<Step> = {}): Step => ({ id, text: id, at: () => here, ...o })
const wait = (ms = 0) => new Promise((ok) => setTimeout(ok, ms))

test('подсказки идут по одной: свежий рассказ первый, спрятанный предмет никого не держит', () => {
  const t = new Tales(memory()), now = () => t.pick()?.step.id
  t.add([step('pick', { until: 'picked' }), step('place', { until: 'placed' })])
  assert.equal(now(), 'pick')
  t.add([step('hidden', { at: () => null })])
  assert.equal(now(), 'pick')
  t.did('picked')
  assert.equal(now(), 'place')
  t.add([step('why'), step('go', { until: 'launched' })])
  assert.equal(now(), 'why')
  t.did('launched')
  assert.deepEqual([now(), t.has('why')], ['place', true], 'игрок пошёл дальше сам: пояснение перед его действием уже не нужно')
})

test('во время показа молчат все, кроме подсказок о самом показе; забытая вернётся, после неудачи рассказываем ещё раз', () => {
  const t = new Tales(memory())
  t.add([step('place')])
  assert.equal(t.pick(true), null)
  t.add([step('skip', { live: true })])
  assert.equal(t.pick(true)?.step.id, 'skip')
  t.forget()
  assert.ok(t.empty && !t.has('place'))
  t.add([step('place')])
  t.close([t.pick()!.step])
  t.add([step('place')])
  assert.ok(t.empty, 'показанная второй раз не приходит')
  t.renew('place')
  t.add([step('place')])
  assert.equal(t.pick()?.step.id, 'place')
})

test('карточка «Новое»: одна за ход, каждая один раз, показ она не обрывает', async () => {
  const shown: string[] = [], seen = memory(), card = (id: string): NewsCard => ({ id, title: id, text: id })
  const news = new News(async (c) => { shown.push(c.id) }, seen)
  let busy = true
  news.busy = () => busy
  news.add(card('mill'), card('tower'), card('mill'))
  await wait()
  assert.deepEqual(shown, [], 'идёт показ')
  busy = false
  await wait(260)
  assert.deepEqual(shown, ['mill'])
  news.turn(); await wait()
  assert.deepEqual(shown, ['mill', 'tower'])
  news.turn(); news.add(card('mill')); await wait()
  assert.deepEqual(shown, ['mill', 'tower'])
})
