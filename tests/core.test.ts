import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUILDINGS, DISHES, NEWS, PRODUCTS, RUNS, TOOLS } from '../src/content/index.ts'
import { apply, ends, forecast, hints, lastRound, lastTurn, replay, roundOf, scales, startRun } from '../src/core/game.ts'
import { rescue, review } from '../src/core/advice.ts'
import { lessonStart, mistake, solve } from '../src/core/lessons.ts'
import { chance, int, makeRng, pick, type RngState } from '../src/core/rng.ts'
import { build, buildingOf, copy, count, plan, serve, spot, steps, work, type Scales } from '../src/core/rules.ts'
import type { Block, Command, Played, State } from '../src/core/types.ts'
import { does } from '../src/ui/words.ts'
import { lesson } from '../tools/lessons.ts'

const S: Scales = { rules: RUNS[1]!.rules, tools: [], order: null }
let ids = 1
/** Лента словами: 'apple+bakery mushroom'. */
const strip = (text: string, plots = 1): Block[] => text.split(' ').map((q) => { const [wild, ...kinds] = q.split('+'), b: Block = { id: ids++, wild: { product: wild!, satiety: 2 }, plots: Array(plots).fill(null), extra: [], mult: 0, lane: 0 }; kinds.forEach((k, i) => build([b], 0, i, k, ids++)); return b })
const must = (s: State, c: Command) => { const r = apply(s, c); assert.equal(r.refusal, undefined, JSON.stringify(c)); return r }
const numbers = (blocks: readonly Block[]) => plan(blocks, 0, 1, S).plates.map((p) => p.satiety)
/** Случайная игра настоящими командами; see получает состояние перед каждым звонком. */
function wander(id: number, seed: number, see: (s: State, r: RngState) => void) {
  let s = startRun(id, `проба-${seed}`).state; const r = makeRng(String(seed), 'проба')
  for (let n = 0; n < 60 && s.phase !== 'lost' && s.phase !== 'won'; n++) {
    if (s.phase === 'camp') { s = must(s, { do: 'go' }).state; continue }
    if (s.phase === 'gift') { s = must(s, { do: 'gift', pick: int(r, 0, 1) }).state; continue }
    while (s.builds) { const list = s.trays.flatMap((_, t) => hints(s, t)); if (!list.length) break; const h = chance(r, .7) ? list.reduce((a, b) => (b.gain > a.gain ? b : a)) : pick(r, list); s = must(s, { do: 'place', tray: h.tray, block: h.block, plot: h.plot }).state }
    see(s, r); s = must(s, { do: 'ring' }).state
  }
  return s
}

test('счёт квартала складывается на глазах: дикий продукт, дома, блюдо', () => {
  const [b] = strip('apple+bakery'), c = count(b!, S)
  assert.deepEqual([c.parts.map((p) => p.satiety), c.sum, c.dish, c.mult, c.satiety], [[2, 5], 7, 'charlotte', 2, 14])
  // Печь рядом два хода кладёт прибавку на яблоню, а не в невидимую копилку.
  const city = strip('apple+bakery honey+oven'); work(city, S); work(city, S)
  assert.deepEqual(count(city[0]!, S).parts.map((p) => p.satiety), [6, 5]); assert.equal(count(city[0]!, S).satiety, 22)
})
test('множитель зависит от числа продуктов, лишний продукт не мешает, при равенстве подают заказанное', () => {
  const [pizza] = strip('mushroom+bakery+cheesery', 2), [three] = strip('mushroom+butcher+cheesery', 2)
  assert.deepEqual([count(pizza!, S).dish, count(pizza!, S).satiety], ['pizza', 32]); assert.deepEqual([count(three!, S).dish, count(three!, S).satiety], ['frenchmeat', 40])
  const [both] = strip('mushroom+butcher+cellar', 2); assert.equal(count(both!, S).satiety, 18)
  const [tie] = strip('potato+butcher+bakery', 2)
  assert.equal(count(tie!, S).dish, 'roast'); assert.equal(count(tie!, { ...S, order: 'pirozhki' }).dish, 'pirozhki')
})
test('соль прибавляет поверх блюда, а не до множителя', () => { const [b] = strip('apple+bakery'); assert.equal(count(b!, { ...S, tools: ['salt'] }).satiety, 19) })

test('сыр зреет, рыба теряет свежесть до минимума, погреб её бережёт', () => {
  const city = strip('mushroom+cheesery potato+fishery apple apple'); for (let i = 0; i < 4; i++) work(city, S)
  assert.deepEqual([city[0]!.plots[0]!.satiety, city[1]!.plots[0]!.satiety], [9, 3])
  const cold = strip('potato+fishery honey+cellar'); work(cold, S); assert.equal(cold[0]!.plots[0]!.satiety, 14)
})
test('одинаковые помощники не складываются, действует самый сильный; разные складываются', () => {
  const two = strip('apple+oven honey apple+oven'); work(two, S); assert.deepEqual(two.map((b) => b.wild.satiety), [4, 4, 4])
  const up = strip('apple+oven honey apple+oven'); build(up, 2, 0, 'oven', 0); work(up, S); assert.deepEqual(up.map((b) => b.wild.satiety), [4, 6, 6])
  const mix = strip('mushroom+cheesery+oven honey+cellar', 2); work(mix, S); assert.deepEqual([mix[0]!.wild.satiety, mix[0]!.plots[0]!.satiety], [4, 8])
})
test('коптильня один раз даёт +15 каждому мясу и рыбе рядом, порядок построек не важен', () => {
  const first = strip('mushroom apple potato mushroom'), later = strip('mushroom apple potato mushroom')
  build(first, 1, 0, 'smokehouse', 90); const { gains } = build(first, 0, 0, 'butcher', 91); build(first, 2, 0, 'fishery', 92); build(first, 3, 0, 'butcher', 93)
  build(later, 0, 0, 'butcher', 91); build(later, 2, 0, 'fishery', 92); build(later, 3, 0, 'butcher', 93); build(later, 1, 0, 'smokehouse', 90)
  const sat = (c: Block[]) => c.map((b) => b.plots[0]!.satiety); assert.deepEqual(sat(first), [22, 0, 27, 7]); assert.deepEqual(sat(first), sat(later))
  assert.deepEqual(gains.map((g) => [g.by, g.satiety]), [[{ house: 90 }, 15]], 'прибавка летит от коптильни')
  build(first, 1, 0, 'smokehouse', 0); assert.deepEqual(sat(first), [37, 0, 42, 7], 'второй уровень добавляет ещё столько же'); build(first, 0, 0, 'butcher', 0); assert.equal(sat(first)[0], 44, 'улучшение лавки второй раз не коптят')
  const bread = strip('apple mushroom'); build(bread, 0, 0, 'smokehouse', 80); build(bread, 1, 0, 'bakery', 81); assert.equal(bread[1]!.plots[0]!.satiety, 5)
})
test('коптильня срабатывает сразу и на улучшении ещё раз', () => {
  const city = strip('mushroom+butcher apple potato+fishery'); build(city, 1, 0, 'smokehouse', 0)
  assert.deepEqual([city[0]!.plots[0]!.satiety, city[2]!.plots[0]!.satiety], [22, 27]); build(city, 1, 0, 'smokehouse', 0); assert.equal(city[0]!.plots[0]!.satiety, 37)
})
test('улучшение: порция прибавляется к накопленной, шаг умножается на уровень, максимум три', () => {
  const city = strip('mushroom+cheesery apple'); work(city, S); build(city, 0, 0, 'cheesery', 0); assert.equal(city[0]!.plots[0]!.satiety, 4); work(city, S); assert.equal(city[0]!.plots[0]!.satiety, 8)
  build(city, 0, 0, 'cheesery', 0); assert.equal(spot(city[0]!, 'cheesery', 3), null)
})
test('молоко усиливает следующий квартал в том же обеде', () => assert.deepEqual(numbers(strip('honey+dairy apple+bakery')), [5, 24]))

test('живот: пример из правил, один укус и два', () => {
  const s = startRun(2, 'живот').state; s.beast.hunger = 20; s.beast.belly = 8; s.blocks = strip('apple+bakery apple mushroom+butcher honey apple apple')
  const a = must(s, { do: 'ring' }).state; assert.deepEqual([a.beast.belly, a.blocks.length], [2, 6])
  const b = must(a, { do: 'ring' }), eaten = b.events.filter((e) => e.e === 'fed').map((e) => e.satiety); assert.deepEqual([eaten, b.state.beast.belly, b.state.blocks.length], [[2, 18], 2, 5])
})
test('проигрыш: кварталы кончились, а зверь голоден; наелся последним кварталом, игра идёт', () => {
  const s = startRun(2, 'край').state; s.beast.hunger = 14; s.blocks = strip('apple+bakery'); assert.equal(must(s, { do: 'ring' }).state.phase, 'build')
  s.beast.hunger = 15; const r = must(s, { do: 'ring' }); assert.equal(r.state.phase, 'lost'); assert.deepEqual(r.events.at(-1), { t: r.events.at(-1)!.t, e: 'caught', need: 1 })
})

test('прогноз не врёт: зубы, живот, таблички, стрелки и прибавка совпадают с тем, что случилось', () => {
  for (const id of [2, 3]) for (let seed = 1; seed <= 12; seed++) wander(id, seed, (s) => {
    const f = forecast(s), after = apply(s, { do: 'ring' }), fed = after.events.filter((e) => e.e === 'fed')
    assert.deepEqual(fed.map((e) => e.block), f.bites); assert.deepEqual(fed.map((e) => e.satiety), f.plates.filter((p) => p.dinners === 0).slice(0, fed.length).map((p) => p.satiety))
    assert.equal(after.state.phase === 'lost', f.caught)
    if (!f.caught) assert.equal(after.events.find((e) => e.e === 'digested')!.belly, f.belly - s.beast.hunger)
    const now = copy(s.blocks); work(now, scales(s)); const later = new Map(now.flatMap((b) => [[`${b.id}`, b.wild.satiety], ...b.plots.flatMap((h) => (h ? [[`h${h.id}`, h.satiety]] : []))] as [string, number][]))
    for (const x of steps(s.blocks, scales(s))) { const b = s.blocks.find((q) => q.id === x.block)!, was = x.house === null ? b.wild.satiety : b.plots.find((h) => h?.id === x.house)!.satiety; assert.equal(later.get(x.house === null ? `${x.block}` : `h${x.house}`), was + x.satiety) }
    for (const p of f.plates) { assert.equal(p.parts.reduce((n, q) => n + q.satiety, 0), p.sum); assert.equal(p.sum * p.mult + p.flat, p.satiety) }
  })
})
test('подсказка под рукой считает то же, что постройка', () => {
  let seen = 0
  wander(3, 5, (s0) => { let s = s0; if (ends(s)) return; if (!s.trays.some(Boolean)) s = { ...s, trays: ['bakery', 'oven', 'cheesery'], builds: 1 }; const sum = (x: State) => forecast(x).plates.reduce((n, p) => n + p.satiety, 0); for (const t of [0, 1, 2]) for (const h of hints({ ...s, builds: 1 }, t)) { const next = must({ ...s, builds: 1 }, { do: 'place', tray: t, block: h.block, plot: h.plot }).state; assert.deepEqual(forecast(next), h.after); assert.equal(sum(next) - sum(s), h.gain); seen++ } })
  assert.ok(seen > 50)
})
test('последний ход урока и забега не обещает того, что пропадёт', () => {
  // Дом предлагают только там, где зверь его съест; дальние кварталы не считаются.
  const s = lessonStart(1); s.turn = 3; s.trays = ['bakery', 'butcher', null]; s.beast.belly = 14; s.blocks = strip('apple+bakery apple mushroom')
  assert.ok(ends(s)); assert.equal(forecast(s).caught, false); assert.deepEqual(hints(s, 0), []); assert.deepEqual(forecast(s).plates.map((p) => p.never), [false, true, true])
  s.beast.belly = 17; s.blocks = strip('apple mushroom apple'); assert.deepEqual(hints(s, 0).map((h) => [s.blocks.findIndex((b) => b.id === h.block), h.gain]), [[0, 12], [1, 5]])
  // Еды не хватает: зверь дойдёт до любого квартала.
  s.beast.belly = 0; const h = hints(s, 1); assert.ok(forecast(s).caught)
  assert.deepEqual(h.map((x) => x.gain), [7, 16, 7]); for (const x of h) assert.equal(must(s, { do: 'place', tray: 1, block: x.block, plot: x.plot }).refusal, undefined)
  // На привале лента остаётся, поэтому в обычном последнем ходу раунда дальние кварталы по-прежнему в счёт.
  const t = startRun(2, 'край').state; t.turn = 3; assert.equal(ends(t), false); assert.ok(hints({ ...t, trays: ['cheesery', null, null] }, 0).length > 0)
})
test('журнал: время не идёт назад и сходится с итогом; слагаемые не чаще двух в секунду, у повторного укуса знакомого блюда до четырёх', () => {
  wander(3, 9, (s) => {
    const list = apply(s, { do: 'ring' }).events; let sum = 0, last = -1, again = false
    list.forEach((e, i) => { if (i) assert.ok(e.t >= list[i - 1]!.t); if (e.e === 'open') { sum = 0; again = e.pace < 1 } if (e.e === 'bite') again &&= !e.count.dish || s.known.includes(e.count.dish); if (e.e === 'part') { assert.ok(e.t - last >= (again ? .25 : .5)); last = e.t; sum += e.part.satiety; assert.equal(e.sum, sum) } if (e.e === 'times' || e.e === 'flat') sum = e.sum; if (e.e === 'fed') assert.equal(e.satiety, sum) })
  })
  const { state } = startRun(2, 'темп'), h = hints(state, 0)[0]!, one = must(must(state, { do: 'place', tray: 0, block: h.block, plot: h.plot }).state, { do: 'ring' }).events, page = one.find((e) => e.e === 'page') ? 1.5 : 0
  assert.ok(one.at(-1)!.t - page >= 5 && one.at(-1)!.t - page <= 9, `обед идёт ${one.at(-1)!.t} с`)
})

test('привал: живот полон, лента полная, голод вырос; одинаковое зерно даёт одинаковый забег', () => {
  let camps = 0
  for (let seed = 1; seed <= 8; seed++) wander(2, seed, (s) => { if (!lastTurn(s) || lastRound(s)) return; const r = must(s, { do: 'ring' }); if (r.state.phase !== 'camp') return; camps++; const left = r.events.findLast((e) => e.e === 'digested')!.belly; assert.equal(r.state.beast.belly, left + r.state.beast.hunger, 'котёл добавляет ровно один обед'); assert.ok(r.state.beast.belly >= r.state.beast.hunger); assert.equal(r.state.beast.hunger, roundOf(r.state).hunger); assert.ok(r.state.blocks.length >= r.state.rules.length); const go = () => must(JSON.parse(JSON.stringify(r.state)) as State, { do: 'go' }); assert.deepEqual(go(), go()); assert.equal(new Set(go().state.trays.filter(Boolean)).size, go().state.trays.filter(Boolean).length) })
  assert.ok(camps > 5); assert.deepEqual(wander(3, 4, () => {}), wander(3, 4, () => {}))
})
test('заказ выполним: нужное здание приходит в первые два хода раунда', () => {
  let orders = 0
  for (let seed = 1; seed <= 25; seed++) { let from: string | null = null; wander(2, seed, (s) => { if (s.turn === 0) { from = s.promised; if (s.order) orders++ } if (s.turn === 1 && from) assert.equal(s.promised, null) }) }
  assert.ok(orders > 20)
})
test('крошки покупают лишнюю постройку, когда обычные кончились', () => {
  const s = startRun(3, 'крошки').state; s.open.push('crumbs'); s.crumbs = 3; s.builds = 0; s.trays = ['bakery', null, null]
  const h = hints(s, 0); assert.ok(h.length > 0, 'здание предлагают за крошки'); const r = must(s, { do: 'place', tray: 0, block: h[0]!.block, plot: h[0]!.plot }); assert.deepEqual([r.state.crumbs, r.state.builds], [1, 0]); assert.ok(r.events.some((e) => e.e === 'crumbs' && e.add === -2))
  const poor = { ...s, crumbs: 1 }; assert.deepEqual(hints(poor, 0), []); assert.equal(apply(poor, { do: 'place', tray: 0, block: h[0]!.block, plot: h[0]!.plot }).refusal, 'noCrumbs')
  const early = { ...s, open: s.open.filter((x) => x !== 'crumbs') }; assert.equal(apply(early, { do: 'place', tray: 0, block: h[0]!.block, plot: h[0]!.plot }).refusal, 'noBuilds')
})
test('новое здание с карточки лежит на подносе, даже когда туда просится здание под заказ', () => {
  let turns = 0; const lost: string[] = []
  for (const id of [2, 3]) for (let seed = 1; seed <= 150; seed++) {
    let s = startRun(id, `новое-${seed}`).state; const see = () => { const w = roundOf(s).turns[s.turn]!.with; if (!w || s.phase !== 'build') return; turns++; if (!s.trays.includes(w)) lost.push(`${id}.${s.round + 1} зерно ${seed}`) }
    // Город накормлен заранее: проверяем только подносы, до каждого раунда надо дойти.
    for (let n = 0; n < 60 && s.phase !== 'won' && s.phase !== 'lost'; n++) { if (s.phase === 'camp') { s = must(s, { do: 'go' }).state; see(); continue } if (s.phase === 'gift') { s = must(s, { do: 'gift', pick: 0 }).state; continue } s.beast.belly = 999; s = must(s, { do: 'ring' }).state }
  }
  assert.ok(turns > 500, `проверено ${turns}`); assert.deepEqual(lost, [])
})
test('зверь не просит одно и то же блюдо подряд, пока может попросить другое', () => {
  let same = 0, all = 0
  for (const id of [2, 3]) for (let seed = 1; seed <= 60; seed++) {
    let s = startRun(id, `заказ-${seed}`).state, was: string | null = null
    for (let n = 0; n < 60 && s.phase !== 'won' && s.phase !== 'lost'; n++) { if (s.phase === 'camp') { s = must(s, { do: 'go' }).state; if (s.order) { all++; if (s.order === was) same++; was = s.order } continue } if (s.phase === 'gift') { s = must(s, { do: 'gift', pick: 0 }).state; continue } s.beast.belly = 999; s = must(s, { do: 'ring' }).state }
  }
  assert.ok(all > 200 && same / all < 0.02, `подряд ${same} из ${all}`)
})
test('пройденный город складывается заново: другой порядок кварталов и полные подносы с первого хода', () => {
  for (const id of [2, 3]) {
    const face = (s: State) => s.blocks.map((b) => b.wild.product + (b.plots[0]?.kind ?? '')), first = startRun(id, 'а').state, seen = new Set<string>()
    for (let n = 0; n < 12; n++) { const s = startRun(id, `снова-${n}`, [], true).state; assert.deepEqual(face(s).sort(), face(first).sort()); assert.equal(s.trays.filter(Boolean).length, 3); seen.add(face(startRun(id, `снова-${n}`, [], true).state).join() + s.trays.join()) }
    assert.ok(seen.size > 9, `разных начал ${seen.size}`)
  }
  assert.deepEqual(startRun(2, 'один').state.trays, ['fishery', null, null], 'в первый раз начало учебное')
})
test('заказ последнего раунда платит сразу: жители приносят ещё один обед, прибора нет', () => {
  const s = startRun(2, 'пир').state; s.round = 4; s.turn = 1; s.beast.hunger = 38; s.beast.belly = 30; s.order = 'charlotte'; s.blocks = strip('apple+bakery apple apple apple')
  const r = must(s, { do: 'ring' }), treat = r.events.find((e) => e.e === 'treat'); assert.equal(r.state.phase, 'build'); assert.deepEqual(treat && { satiety: treat.satiety, belly: treat.belly }, { satiety: 38, belly: 30 + 14 - 38 + 38 }); assert.equal(r.state.beast.belly, 44); assert.equal(r.state.served, 1); assert.deepEqual(r.state.tools, [])
})
test('раунд с первого хода: город, запас и приборы те же, подносы и земля другие, учебные раунды прежние', () => {
  let fresh = 0, orders = 0
  for (const id of [2, 3]) for (let seed = 1; seed <= 6; seed++) {
    // До второго раунда доходит сытый город, дальше сравниваем его первый ход с двадцатью повторами.
    let s = startRun(id, `повтор-${seed}`).state; for (let n = 0; n < 60 && !(s.round === 2 && s.phase === 'build'); n++) { if (s.phase === 'build') s.beast.belly = 999; s = must(s, s.phase === 'camp' ? { do: 'go' } : s.phase === 'gift' ? { do: 'gift', pick: 0 } : { do: 'ring' }).state }
    const kept = (x: State) => [x.run, x.round, x.turn, x.phase, x.blocks, x.beast, x.crumbs, x.tools, x.rules, x.known, x.builds, x.open, x.nextId], hands = new Set<string>(), lands = new Set<string>()
    for (let n = 0; n < 20; n++) {
      const a = replay(s, `снова-${n}`); assert.deepEqual(kept(a), kept(s)); assert.deepEqual(a, replay(s, `снова-${n}`)); assert.equal(a.trays.filter(Boolean).length, 3); hands.add(a.trays.join())
      a.beast.belly = 999; lands.add(must(a, { do: 'ring' }).state.blocks.at(-1)!.wild.product); const w = roundOf(a).turns[0]!.with; if (w) assert.ok(a.trays.includes(w), 'новинка раунда на подносе')
      if (a.order) { orders++; assert.equal(a.asked!.length, new Set(a.asked).size); assert.equal(a.asked!.at(-1), a.order); assert.ok(!a.blocks.some((b) => serve(b)?.id === a.order)) }
    }
    if (hands.size > 5 && lands.size > 2) fresh++
  }
  assert.ok(fresh >= 11, `по-настоящему разных ${fresh} из 12`); assert.ok(orders > 100)
  for (const n of [0, 1, 2, 3]) { const s = lessonStart(n), a = replay(s, 'урок ещё раз'); assert.deepEqual([a.trays, a.blocks, a.builds], [s.trays, s.blocks, s.builds]); assert.equal(solve(a).can, true) }
  assert.deepEqual(replay(startRun(2, 'рыба').state, 'другой').trays, ['fishery', null, null], 'учебный первый ход остаётся')
})
test('от чего отказался, то в следующем подарке не предлагают, пока есть другое', () => {
  for (const seed of ['раз', 'два', 'три', 'четыре']) {
    let s = startRun(2, seed).state; const seen: string[][] = []; Object.assign(s, { phase: 'gift', gifts: ['spoon', 'cloth'] })
    for (let n = 0; n < 3; n++) { s = must(s, { do: 'gift', pick: 0 }).state; s.order = 'charlotte'; s.blocks = strip('apple+bakery apple apple apple'); s.beast.belly = 90; s.round = 1; s.turn = 0; s = must(s, { do: 'ring' }).state; if (s.phase !== 'gift') break; seen.push([...s.gifts]) }
    assert.equal(seen[0]!.includes('cloth'), false); assert.equal(seen[1]!.some((t) => seen[0]!.slice(1).includes(t)), false, 'отвергнутое в прошлый раз ждёт'); assert.ok(seen[1]!.includes('cloth'), 'а отвергнутое раньше вернулось')
  }
})
test('ложка действует сразу на то, что уже растёт, скатерть даёт лишнее здание в первый ход раунда', () => {
  const s = startRun(2, 'дары').state; Object.assign(s, { phase: 'gift', gifts: ['spoon', 'cloth'] })
  const wild = s.blocks.map((b) => b.wild.satiety), a = must(s, { do: 'gift', pick: 0 }).state; assert.deepEqual(a.blocks.slice(0, 6).map((b) => b.wild.satiety), wild.map((n) => n + 2)); assert.equal(a.blocks.at(-1)!.wild.satiety, 4)
  for (const [id, usual] of [[2, 1], [3, 2]] as const) {
    let c = startRun(id, 'скатерть').state; Object.assign(c, { phase: 'gift', gifts: ['spoon', 'cloth'] }); c = must(c, { do: 'gift', pick: 1 }).state; const seen: string[] = []
    // Подносов в учебном первом ходу бывает меньше, чем мест.
    for (let n = 0; n < 60 && c.phase !== 'won'; n++) { if (c.phase === 'build') { const dealt = c.trays.filter(Boolean).length; assert.equal(c.builds, Math.min(usual + (c.turn ? 0 : 1), dealt)); seen.push(`${c.turn ? 'другой' : 'первый'} ${c.builds}`); c.beast.belly = 999 } c = must(c, c.phase === 'camp' ? { do: 'go' } : c.phase === 'gift' ? { do: 'gift', pick: 0 } : { do: 'ring' }).state }
    assert.ok(seen.includes(`первый ${usual + 1}`) && seen.includes(`другой ${usual}`), seen.join())
  }
})
test('команды не по месту отвергаются и ничего не меняют', () => {
  const s = startRun(1, 'отказ').state
  for (const c of [{ do: 'place', tray: 0, block: s.blocks[0]!.id, plot: 0 }, { do: 'go' }, { do: 'gift', pick: 0 }, { do: 'move', house: 1, block: 1, plot: 0 }] as Command[]) { const r = apply(s, c); assert.ok(r.refusal, c.do); assert.equal(r.state, s); assert.deepEqual(r.events, []) }
  const t = must(s, { do: 'ring' }).state; assert.equal(apply(t, { do: 'place', tray: 0, block: t.blocks[1]!.id, plot: 0 }).refusal, 'notHere')
  const u = lessonStart(1), once = must(u, { do: 'place', tray: 0, block: u.blocks[0]!.id, plot: 0 }).state; assert.equal(apply({ ...once, builds: 1, trays: ['bakery'] }, { do: 'place', tray: 0, block: u.blocks[0]!.id, plot: 0 }).refusal, 'taken', 'улучшение ещё закрыто')
})

test('уроки: каждый проходится, но не без своей новинки', () => { for (const n of [1, 2, 3]) { const s = lessonStart(n); assert.ok(solve(s).can, `раунд ${n + 1}`); assert.equal(solve(s, false, lesson[n]).can, false, `раунд ${n + 1} без новинки`) } })
test('игра находит ход, на котором раунд урока стало нельзя пройти', () => {
  const lose = (round: number, choose: (s: State) => [tray: number, at: number]) => { let s = lessonStart(round); const played: Played[] = []; for (let n = 0; n < 9 && s.phase === 'build' && s.round === round; n++) { const before = s, [tray, at] = choose(s), h = hints(s, tray).find((x) => x.block === s.blocks[at]?.id); if (h) s = must(s, { do: 'place', tray, block: h.block, plot: h.plot }).state; played.push({ before, ready: s }); s = must(s, { do: 'ring' }).state } return { s, m: mistake(played) } }
  const near = lose(2, (s) => [0, s.blocks.findIndex((b) => !b.plots[0])]); assert.equal(near.s.phase, 'lost'); assert.deepEqual([near.m!.turn, near.m!.wrong!.kind, near.m!.right.kind, near.m!.eaten], [0, 'cheesery', 'cheesery', 1]); assert.ok(near.m!.right.at >= 3)
  const flat = lose(3, (s) => [Math.max(0, s.trays.indexOf('butcher')), s.blocks.findIndex((b) => !b.plots[0])]); assert.equal(flat.s.phase, 'lost'); assert.ok(flat.m!.right.upgrade)
})

test('совет после проигрыша: указанный ход ещё спасал раунд, а сделанный уже нет', () => {
  let told = 0, earlier = 0
  for (let seed = 1; seed <= 40 && told < 4; seed++) {
    let s = startRun(2, `совет-${seed}`).state; const played: Played[] = [], r = makeRng(String(seed), 'совет'), phase = () => s.phase
    while (phase() !== 'lost' && phase() !== 'won') {
      if (s.phase === 'camp') { s = must(s, { do: 'go' }).state; continue }
      if (s.phase === 'gift') { s = must(s, { do: 'gift', pick: 0 }).state; continue }
      const before = s, list = s.trays.flatMap((_, t) => hints(s, t)); if (list.length) { const h = pick(r, list); s = must(s, { do: 'place', tray: h.tray, block: h.block, plot: h.plot }).state }
      played.push({ before, ready: s }); s = must(s, { do: 'ring' }).state
    }
    if (phase() !== 'lost') continue
    const m = review(played); if (!m) continue
    told++; if (m.before.round < s.round) earlier++
    const right = must(m.before, { do: 'place', tray: m.right.tray, block: m.before.blocks[m.right.at]!.id, plot: m.right.plot }).state; assert.ok(rescue(right, s.round), 'после совета путь есть')
    assert.ok(m.wrong === null || m.wrong.kind !== m.right.kind || m.wrong.at !== m.right.at || m.wrong.dish === !!m.right.dish)
  }
  assert.ok(told >= 3, `разобрано ${told}`)
})

test('содержимое согласовано: ключи есть, карточки короткие и нужные, эффекты понятны ядру', () => {
  const P = new Set(PRODUCTS.map((p) => p.id)), made = new Set([...BUILDINGS.map((b) => b.product), ...PRODUCTS.filter((p) => p.wild).map((p) => p.id)]), used = new Set<string>()
  assert.equal(new Set(DISHES.map((d) => [...d.needs].sort().join())).size, DISHES.length)
  for (const d of DISHES) for (const n of d.needs) assert.ok(P.has(n) && made.has(n), `${d.id}: ${n}`)
  for (const e of [...BUILDINGS, ...TOOLS].flatMap((x) => x.effects)) { assert.ok('satiety' in e.give || 'flat' in e.give); if ('satiety' in e.give) assert.ok(e.who === 'self' || e.only?.products || e.only?.wild, 'прибавка называет, на что ложится') }
  for (const run of RUNS) for (const r of run.rounds) for (const t of r.turns) { for (const k of [...(t.trays ?? []), ...(t.with ? [t.with] : []), ...Object.keys(r.add ?? {}), ...Object.keys(run.bag)]) buildingOf(k); if (t.news) used.add(t.news) }
  for (const n of NEWS) { assert.ok(n.text.split(/\s+/).length <= 10, n.text); assert.ok(used.has(n.id) || n.size, n.id); if (n.building) assert.ok(buildingOf(n.building).place) }
})
test('слова о здании называют число его уровня', () => {
  assert.equal(does('oven'), buildingOf('oven').does); assert.match(does('oven', 2), /\+4 всему/); assert.match(does('cheesery', 3), /Сначала 1 сытость, потом \+6/); assert.match(does('fishery', 2), /Сразу 12 сытости, потом −6 каждый ход, минимум 3/); assert.match(does('smokehouse', 2), /на 30\./)
  for (const b of BUILDINGS) { const e = b.effects[0]; if (e && 'satiety' in e.give) assert.notEqual(does(b.id, 2), b.does, b.id); else assert.equal(does(b.id, 2), b.does) }
})
