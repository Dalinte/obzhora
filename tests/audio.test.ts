import assert from 'node:assert/strict'
import { test } from 'node:test'
import { desk } from './audio-stub.ts'
import { render, SHELF } from '../src/audio/bank.ts'
import { RATE } from '../src/audio/dsp.ts'
import { Mixer, VOICES } from '../src/audio/engine.ts'
import { GameSound } from '../src/audio/game.ts'
import { apply, hints, startRun } from '../src/core/game.ts'
import type { Event, State } from '../src/core/types.ts'

const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) <= 0.03, `${what}: ждали ${b.toFixed(3)}, вышло ${a.toFixed(3)}`)
/** Проигрывает журнал так же, как экран: событие зовут в свой миг, скорость делит время. */
function show(events: readonly Event[], before: State, tempo = 1) {
  const d = desk(), s = new GameSound(d.mixer, () => tempo)
  for (const e of events) { d.mixer.clock = e.t / tempo; s.event(e, before) }
  return d.heard
}
const dinners: { before: State; events: Event[] }[] = []
for (const run of [1, 2]) {
  let { state } = startRun(run, 'звук', [])
  for (let i = 0; i < 80 && state.phase !== 'lost' && state.phase !== 'won'; i++) {
    const best = state.phase === 'build' && state.builds ? state.trays.flatMap((k, t) => (k ? hints(state, t) : [])).sort((a, b) => b.gain - a.gain)[0] : undefined
    const r = apply(state, state.phase === 'gift' ? { do: 'gift', pick: 0 } : state.phase === 'camp' ? { do: 'go' } : best ? { do: 'place', tray: best.tray, block: best.block, plot: best.plot } : { do: 'ring' })
    if (r.refusal) break
    dinners.push({ before: state, events: r.events }); state = r.state
  }
}

test('каждая заготовка чистая: без перегруза, без щелчка на краях, с быстрым началом', () => {
  const slow = new Set(['snore', 'yawn', 'squeeze', 'fire', 'wow', 'cheer'])
  for (const key of SHELF) {
    const b = render(key), name = key.split(/[/:]/)[0]; let top = 0, sum = 0
    for (const x of b) { if (!Number.isFinite(x)) assert.fail(`${key}: в звуке не число`); top = Math.max(top, Math.abs(x)); sum += x }
    assert.ok(top <= 1.0001 && top > 0.15, `${key}: пик ${top.toFixed(2)}`)
    assert.ok(Math.abs(sum / b.length) < 0.01, `${key}: сигнал сдвинут от нуля`)
    if (name === 'crickets' || name === 'fire') { assert.ok(Math.abs(b[0] - b[b.length - 1]) < 0.05, `${key}: шов кольца слышен`); continue }
    assert.ok(Math.abs(b[0]) < 0.02 && Math.abs(b[b.length - 1]) < 0.02, `${key}: щёлкает на краю`)
    let quick = 0; for (let i = 0; i < RATE * 0.04; i++) quick = Math.max(quick, Math.abs(b[i] ?? 0))
    if (!slow.has(name)) assert.ok(quick > top * 0.1, `${key}: первые 40 мс почти тишина`)
  }
})

test('звук стоит в миге своего события', () => {
  const first: Partial<Record<Event['e'], string>> = { bell: 'bell', open: 'open', bite: 'suck', part: 'chime', times: 'ukulele', flat: 'chime', page: 'paper', hungry: 'rumble', digested: 'drain', road: 'wagon', turn: 'trays', placed: 'pat', upgraded: 'stretch', camp: 'ukulele', won: 'cheer' }
  const met = new Set<string>()
  for (const { before, events } of dinners) for (const tempo of [1, 2.5]) {
    const heard = show(events, before, tempo)
    for (const e of events) { const want = first[e.e]; if (!want) continue; met.add(e.e); const at = heard.filter((h) => h.name === want).map((h) => h.at).sort((a, b) => Math.abs(a - e.t / tempo) - Math.abs(b - e.t / tempo))[0]; near(at ?? -9, e.t / tempo, e.e) }
  }
  for (const e of ['bell', 'open', 'bite', 'part', 'times', 'page', 'hungry', 'digested', 'road', 'turn', 'placed', 'camp', 'won']) assert.ok(met.has(e), `в журналах не встретилось ${e}`)
})

test('обед по порядку: хруст, жевки, глоток перед числом, число в живот', () => {
  const { before, events } = dinners.find((d) => d.events.some((e) => e.e === 'times'))!, heard = show(events, before)
  const bite = events.find((e) => e.e === 'bite')!, fed = events.find((e) => e.e === 'fed')!, on = (n: string) => heard.filter((h) => h.name === n && h.at >= bite.t && h.at < fed.t + 0.49).map((h) => h.at)
  assert.equal(on('crunch').length, 1); assert.ok(on('chew').length >= 3, 'жевков меньше трёх'); assert.equal(on('gulp').length, 1); assert.equal(on('plop').length, 1)
  assert.ok(on('crunch')[0] < on('chew')[0] && on('chew').at(-1)! < on('gulp')[0] && on('gulp')[0] < fed.t && fed.t < on('plop')[0])
})

test('на «Быстрой» жевков меньше, голосов не больше сорока даже в давке', () => {
  const { before, events } = dinners.find((d) => d.events.some((e) => e.e === 'times'))!, count = (k: number) => show(events, before, k).filter((h) => h.name === 'chew').length
  assert.ok(count(2.5) < count(1))
  const d = desk(), s = new GameSound(d.mixer, () => 1)
  for (let i = 0; i < 40; i++) s.event({ t: 0, e: 'times', block: 1, dish: 'x', mult: 8, sum: 1 }, before)
  assert.ok(Math.max(...d.heard.map((h) => h.voices)) <= VOICES)
})

test('одно настроение звучит один раз, «не наелся» не двоится с событием', () => {
  const d = desk(), s = new GameSound(d.mixer, () => 1), before = dinners[0].before, n = (name: string) => d.heard.filter((h) => h.name === name).length
  s.event({ t: 0, e: 'hungry', need: 3 }, before); s.mood('hungry'); s.mood('hungry')
  assert.equal(n('rumble'), 1)
  s.ui('drop'); s.event(dinners.flatMap((x) => x.events).find((e) => e.e === 'placed')!, before)
  assert.equal(n('pat'), 1, 'здание шлёпнулось дважды')
  s.mood('doze'); for (let i = 0; i < 400; i++) { d.mixer.clock = i / 10; s.pump() }
  const snores = n('snore'); assert.ok(snores > 5)
  s.mood('wait'); for (let i = 400; i < 500; i++) { d.mixer.clock = i / 10; s.pump() }
  assert.equal(n('snore'), snores, 'проснулся и храпит')
})

test('без браузера и до первого нажатия звук молчит и не падает', () => {
  const m = new Mixer(), s = new GameSound(m, () => 1)
  for (const { before, events } of dinners.slice(0, 5)) for (const e of events) s.event(e, before)
  s.ui('grab'); s.place('town'); s.pump()
  assert.equal(m.sound('pat'), null)
})
