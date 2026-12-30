import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { apply, forecast, hints, replay } from '../src/core/game.ts'
import { review } from '../src/core/advice.ts'
import type { State } from '../src/core/types.ts'

// Настоящие сохранения вышедших версий: папка названа коммитом выпуска, файл ходом «город.раунд.ход». Снимает и открывает их tools/steps/saves.ts.
const ROOT = new URL('./saves/', import.meta.url), box = new Map<string, string>()
Object.assign(globalThis, { localStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } })
const { readProfile, readSave } = await import('../src/app/saves.ts')
const files = readdirSync(ROOT).flatMap((v) => readdirSync(new URL(`${v}/`, ROOT)).map((f) => ({ v, name: f.replace('.json', ''), all: JSON.parse(readFileSync(new URL(`${v}/${f}`, ROOT), 'utf8')) as Record<string, any> })))
const open = (all: Record<string, unknown>) => { box.clear(); for (const [k, x] of Object.entries(all)) box.set(`test.${k}`, JSON.stringify(x)) }
/** Доигрывает город за того, кто берёт самое большое число. */
function finish(s: State): State {
  for (let n = 0; n < 200 && s.phase !== 'won' && s.phase !== 'lost'; n++) {
    const best = s.phase === 'build' ? s.trays.flatMap((_, i) => hints(s, i)).sort((a, b) => b.gain - a.gain)[0] : undefined
    const r = apply(s, s.phase === 'gift' ? { do: 'gift', pick: 0 } : s.phase === 'camp' ? { do: 'go' } : best ? { do: 'place', tray: best.tray, block: best.block, plot: best.plot } : { do: 'ring' })
    assert.equal(r.refusal, undefined); s = r.state
  }
  return s
}

for (const { v, name, all } of files) test(`сохранение выпуска ${v}, ${name}: открывается на том же месте и доигрывается`, () => {
  open(all); const was = all.run?.data, now = readSave(), profile = readProfile()
  assert.deepEqual(profile.pages, all.profile.data.pages, 'страницы книги целы')
  if (!was) { assert.equal(now, null); return }
  assert.ok(now); const states = [now.now, ...now.undo, ...now.starts.filter(Boolean), ...now.played.flatMap((p) => [p.before, p.ready])]
  for (const s of states) { assert.equal(s.rules.extra, 2); assert.equal('refresh' in s.rules, false) }
  assert.deepEqual([now.now.blocks, now.now.beast, now.now.trays, now.now.phase, now.undo.length, now.played.length], [was.now.blocks, was.now.beast, was.now.trays, was.now.phase, was.undo.length, was.played.length])
  if (now.now.phase === 'build') assert.ok(forecast(now.now).plates.length)
  // Начала раундов из прежнего выпуска: каждый раунд можно начать с первого хода.
  for (const s of now.starts.filter(Boolean)) { const a = replay(s, 'после обновления'); assert.deepEqual([a.round, a.turn, a.blocks, a.beast.belly], [s.round, 0, s.blocks, s.beast.belly]); assert.match(finish(a).phase, /won|lost/) }
  if (now.now.phase === 'lost') assert.doesNotThrow(() => review(now.played)); else assert.match(finish(now.now).phase, /won|lost/)
})
test('кто прошёл второй город в пробе, тому открыт третий; кто не дошёл, тот там же, где был', () => {
  const at = (name: string) => { open(files.find((f) => f.name === name)!.all); return readProfile().run }
  assert.deepEqual([at('1.1.1'), at('1.4.4-won'), at('2.5.2-placed'), at('2.5.4-won')], [1, 2, 2, 3])
})
test('Скатерть из прошлого выпуска: лишний квартал остаётся, новое правило действует', () => {
  const all = structuredClone(files.find((f) => f.name === '2.5.2-placed')!.all); all.run.data.now.tools = ['cloth']; all.run.data.now.rules.length = 7; open(all); const now = readSave()!.now
  assert.deepEqual([now.rules.length, now.rules.first], [7, 1]); open(files.find((f) => f.name === '1.3.2-placed')!.all); assert.equal(readSave()!.now.rules.first, undefined)
})
test('испорченное сохранение не запирает игру: город начинается заново, профиль цел', () => {
  const all = structuredClone(files.find((f) => f.name === '2.5.2-placed')!.all); all.run.data.now.blocks[0].wild.product = 'нет-такого'
  open(all); assert.equal(readSave(), null); assert.equal(readProfile().run, 2)
})
