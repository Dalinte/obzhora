import assert from 'node:assert/strict'
import { test } from 'node:test'
import { desk } from './audio-stub.ts'
import { BAND } from '../src/audio/bank.ts'
import { VOICES } from '../src/audio/engine.ts'
import { GameSound, type Place } from '../src/audio/game.ts'
import { TUNES, type Tune } from '../src/audio/score.ts'
import { set } from '../src/app/settings.ts'

/** Игра идёт seconds секунд, в свой миг меняется место. Возвращает ноты музыки. */
function listen(seconds: number, moves: [number, Place][]) {
  const d = desk(), s = new GameSound(d.mixer, () => 1), todo = [...moves]
  for (let i = 0; i <= seconds * 10; i++) { d.mixer.clock = i / 10; while (todo.length && todo[0][0] <= d.mixer.clock) s.place(todo.shift()![1]); s.pump() }
  return d.heard.filter((h) => h.name in BAND)
}
const holes = (at: number[], from: number, to: number) => { const list = [from, ...at.filter((t) => t >= from && t <= to).sort((a, b) => a - b), to]; return Math.max(...list.slice(1).map((t, i) => t - list[i])) }

test('ноты лежат в тактах, инструменты играют там, где они посчитаны', () => {
  for (const [name, t] of Object.entries(TUNES) as [string, Tune][]) for (let pass = 0; pass < 6; pass++) for (let bar = 0; bar < t.bars; bar++) for (const n of t.play(bar, pass)) {
    assert.ok(n.at >= 0 && n.at < t.beats && n.len > 0, `${name}, такт ${bar}: нота вне такта`)
    const far = Math.min(...BAND[n.who].notes.map((m) => Math.abs(m - n.midi))); assert.ok(n.who === 'click' || far <= 8, `${name}, такт ${bar}: ${n.who} ${n.midi} растянут на ${far} полутонов`)
  }
})
test('круг города длиннее полутора минут, соседние круги играют разные инструменты', () => {
  const t: Tune = TUNES.town; assert.ok((t.bars * t.beats * 60) / t.bpm >= 90)
  const cast = (pass: number) => Array.from({ length: t.bars }, (_, b) => t.play(b, pass).map((n) => `${n.who}${n.midi}`).join()).join('|')
  for (let p = 0; p < 6; p++) assert.notEqual(cast(p), cast(p + 1))
})
test('четыре минуты города без дыр и без лишних голосов', () => {
  const heard = listen(240, [[0, 'town']]); assert.ok(holes(heard.map((h) => h.at), 0.2, 240) < 1.3); assert.ok(Math.max(...heard.map((h) => h.voices)) <= VOICES)
})
test('мигнувшая опасность музыку не сбивает, настоящая сменяет её быстро и без дыры', () => {
  // Предупреждающие две ноты фагота звучат, остальное идёт как шло.
  const rest = (moves: [number, Place][]) => listen(12, moves).filter((h) => h.name !== 'bassoon').map((h) => h.name)
  assert.deepEqual(rest([[0, 'town'], [4, 'danger'], [4.2, 'town'], [6, 'danger'], [6.2, 'town']]), rest([[0, 'town']]))
  const heard = listen(20, [[0, 'town'], [6, 'danger'], [14, 'town']]); assert.ok(holes(heard.map((h) => h.at), 0.2, 20) < 1.3)
})
test('после марша победы сама приходит колыбельная', () => {
  const heard = listen(40, [[0, 'won']]); assert.ok(!heard.some((h) => h.name === 'kettle' && h.at < 8.5)); assert.ok(heard.some((h) => h.name === 'kettle' && h.at < 10)); assert.equal(heard.filter((h) => h.name === 'bassoon' && h.at > 10).length, 0, 'марш заиграл снова')
})
test('музыка выключена: ноты не считаются, включили посреди игры: играет дальше', () => {
  const d = desk(), s = new GameSound(d.mixer, () => 1); s.place('town'); set({ music: 0 })
  for (let i = 0; i < 100; i++) { d.mixer.clock = i / 10; s.pump() }
  assert.equal(d.heard.length, 0); set({ music: 0.5 })
  for (let i = 100; i < 150; i++) { d.mixer.clock = i / 10; s.pump() }
  assert.ok(d.heard.length > 20 && d.heard[0].at >= 9.9)
})
