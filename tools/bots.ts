// Боты играют забеги 2 и 3 настоящим ядром. Побеждает тот, кто прошёл забег без единого повтора раунда.
//   npm run bots -- 2 all 200              забег, что проверяем, сколько забегов
//   npm run bots -- 3 small 60 толковый    только блюда из двух продуктов, только этот бот
//   node tools/bots.ts 2 trace 7           один забег ход за ходом, зерно 7
//   npm run bots -- 2 choice 100           сколько ходов заставляют думать
//   npm run bots -- 3 all 200 ученик,наугад --retry 10     проигранный раунд переигрывает до десяти раз, как это делает живой игрок
//   … --retry 10 --back                    повтор начинается там же, где в игре: с раунда, в котором ещё можно было победить. Считает разбор, поэтому забегов бери 60
//   npm run bots -- 3 all 200 ученик --love oven           любимое здание: всегда берёт, первым улучшает, подбирает под него ходы
//   npm run bots -- 3 all 200 толковый --gift spoon,salt   эти приборы у него с первого хода
// Что: all, noHelpers (не берёт помощников с тех же подносов), noOrder, noCrumbs, small, again (город играют не в первый раз, начало случайное)
import { BUILDINGS, DISHES, PRODUCTS, RUNS, TOOLS } from '../src/content/index.ts'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { parseArgs } from 'node:util'
import { apply, forecast, hints, payable, replay, roundOf, scales, startRun } from '../src/core/game.ts'
import { review } from '../src/core/advice.ts'
import { after, moves, type Move } from '../src/core/lessons.ts'
import { makeRng, rand, type RngState } from '../src/core/rng.ts'
import { buildingOf, copy, count, dinner, plan, serve, toolOf, work } from '../src/core/rules.ts'
import type { Block, BuildingId, Command, Played, State } from '../src/core/types.ts'

type Bot = (s: State, list: Move[], r: RngState) => Move | null
const helper = (k: BuildingId) => !buildingOf(k).product, sat = (k: BuildingId) => buildingOf(k).satiety
const top = (l: Move[], score: (m: Move) => number) => { let best: Move | null = null, max = -Infinity; for (const m of l) { const x = score(m); if (x > max + 1e-9) { max = x; best = m } } return best }
const see = (s: State, blocks: readonly Block[]) => plan(blocks, s.beast.belly, s.beast.hunger, scales(s)), left = (s: State) => roundOf(s).turns.length - s.turn
const wild = (s: State): Block => ({ id: -1, wild: { product: '', satiety: s.rules.wild }, plots: Array(s.rules.plots).fill(null), extra: [], mult: 0, lane: 0 })
/** Что будет, если дальше только звонить: лишние укусы и ходы, до которых город не доживёт. */
function ahead(s: State, blocks: readonly Block[]) {
  const c = copy(blocks), sc = scales(s), later = RUNS.find((r) => r.id === s.run)!.rounds[s.round + 1]?.hunger ?? s.beast.hunger; let b = s.beast.belly, h = s.beast.hunger, extra = 0, lost = 0
  for (let d = 0; d < 4; d++) {
    const x = dinner(c, b, h, sc); if (x.caught) { lost = 4 - d; break }
    b = x.belly - h; extra += (x.eaten.length - 1) * (1 + (4 - d) * .15); c.push(wild(s)); work(c, sc)
    if (d === left(s) - 1) { h = later; b = Math.max(b, h); while (c.length < s.rules.length) c.push(wild(s)) }
  }
  return { extra, lost }
}
export const BOTS: Record<string, Bot> = {
  наугад: (_, l, r) => l[Math.floor(rand(r) * l.length)] ?? null,
  'без блюд': (_, l) => top(l, (m) => sat(m.kind) - m.at * .1),
  'всё под нос': (s, l) => top(l, (m) => count(after(s.blocks, m)[m.at]!, scales(s)).satiety - count(s.blocks[m.at]!, scales(s)).satiety - m.at * 5),
  // Делает то, чему научили уроки и карточки: накорми, собери блюдо, сыр подальше, помощника к домам, улучши. Чисел не сравнивает.
  ученик: (s, all) => {
    const food = all.filter((m) => !helper(m.kind)), was = see(s, s.blocks).bites.length, bites = (m: Move) => see(s, after(s.blocks, m))
    if (was > 1) { const m = top(food, (m) => { const p = bites(m); return -p.bites.length * 100 + (m.at < was ? p.belly * .1 : 0) }); if (m && bites(m).bites.length < was) return m }
    const near = (m: Move) => { const only = buildingOf(m.kind).effects[0]!.only; return [m.at - 1, m.at + 1].filter((j) => s.blocks[j]?.plots.some((h) => { const p = h && buildingOf(h.kind).product; return p && (!only?.products || only.products.includes(p)) })).length }
    const help = all.filter((m) => { if (!helper(m.kind) || s.blocks[m.at]!.plots.some(Boolean)) return false; const slow = buildingOf(m.kind).effects[0]!.when === 'turn'; return near(m) >= (slow && m.at < 3 ? 2 : 1) && (!slow || m.at >= 2) }); if (help.length) return top(help, (m) => near(m) * 10 + m.at)
    const made = food.filter((m) => m.dish), cheese = made.filter((m) => m.kind === 'cheesery' && m.at > 1).at(-1); if (cheese) return cheese
    const dish = made.find((m) => m.kind !== 'cheesery'); if (dish) return dish
    const far = food.filter((m) => m.kind === 'cheesery' && m.at > 2).at(-1); if (far) return far
    const up = food.filter((m) => m.upgrade); if (up.length) return up.find((m) => serve(s.blocks[m.at]!)) ?? up[0]!
    return top(food, (m) => sat(m.kind) - m.at * .1) ?? all[0] ?? null
  },
  'идёт за числом': (s, l) => top(l, (m) => see(s, after(s.blocks, m)).total - m.at * .01),
  // Сравнивает числа, смотрит на четыре обеда вперёд и помнит о заказе.
  толковый: (s, l) => { const was = see(s, s.blocks).total; return top(l, (m) => {
    const c = after(s.blocks, m), p = see(s, c), far = ahead(s, c); let x = p.total - was - far.extra * 4 - far.lost * 15 - m.at * .01
    if (s.order) { const is = (b: Block) => serve(b, s.order)?.id === s.order, reach = left(s) + p.bites.length - 2, a = c.findIndex(is), b = s.blocks.findIndex(is), had = b >= 0 && b <= reach, has = a >= 0 && a <= reach; if (has && !had) x += 22; if (had && !has) x -= 22 }
    for (const e of buildingOf(m.kind).effects) if (e.who === 'around' && e.when === 'turn' && e.only?.wild) for (const j of [m.at - 1, m.at + 1]) if (s.blocks[j] && !s.blocks[j]!.plots.some(Boolean)) x += j < m.at ? m.at - 1 : m.at
    return x
  }) },
}
/** Любимое здание: лежит на подносе, значит, берёт его и сначала улучшает. Не лежит, значит, ставит туда, где любимое поможет, а нет такого места, играет как обычно. */
const loving = (love: BuildingId, bot: Bot): Bot => (s, list, r) => {
  const total = (m: Move) => see(s, after(s.blocks, m)).total - m.at * .01, mine = list.filter((m) => m.kind === love), up = top(mine.filter((m) => m.upgrade), total); if (up) return up
  const own = mine.length ? bot(s, mine, r) : null; if (own) return own
  const only = buildingOf(love).effects[0]?.only?.products, by = (at: number) => [at - 1, at, at + 1].some((j) => s.blocks[j]?.plots.some((h) => h?.kind === love))
  const fits = helper(love) ? list.filter((m) => by(m.at) && (only ? only.includes(buildingOf(m.kind).product ?? '') : m.dish)) : []
  return top(fits, total) ?? bot(s, list, r)
}
/** Приборы, которые у бота с первого хода. */
function endow(s: State, tools: readonly string[]) {
  for (const id of tools) {
    const add = toolOf(id).rules ?? {}; s.tools.push(id)
    for (const k of Object.keys(add) as (keyof typeof add)[]) s.rules[k] = (s.rules[k] ?? 0) + add[k]!
    for (const b of s.blocks) b.wild.satiety += add.wild ?? 0
  }
}
/** Какой прибор берёт толковый, если предложили два. */
const LIKES = ['spoon', 'salt', 'cloth', 'ice', 'grater']
const roundsOf = (id: number) => RUNS.find((r) => r.id === id)!.rounds
const names = new Map([...BUILDINGS, ...PRODUCTS, ...TOOLS, ...DISHES].map((x) => [x.id, x.name])), name = (id: string) => names.get(id) ?? id

/** retry: сколько раз можно переиграть каждый раунд. back: возвращаться не в проигранный раунд, а туда, куда вернёт разбор ошибки. love: любимое здание. gift: приборы с первого хода. */
export interface Extra { retry?: number; back?: boolean; love?: string; gift?: string[] }
export function play(bot: string, seed: number, id: number, mode = 'all', say: (line: string) => void = () => {}, extra: Extra = {}) {
  let s = startRun(id, `бот-${seed}`, [], mode === 'again').state, said = ''; endow(s, extra.gift ?? [])
  const tries = roundsOf(id).map(() => 0), late: number[] = [], mind = extra.love ? loving(extra.love, BOTS[bot]!) : BOTS[bot]!, starts: State[] = [s]; let past: Played[] = [], begun = s
  const r = makeRng(`бот-${seed}`, 'игрок'), out = { won: false, round: 0, extra: 0, served: 0, refresh: 0, big: 0, belly: 0, seen: {} as Record<string, number>, took: {} as Record<string, number>, at: Array<number>(8).fill(0) }
  const act = (c: Command) => { const x = apply(s, c); if (x.refusal) throw new Error(`${bot}, зерно ${seed}: ${JSON.stringify(c)} отвергнуто, ${x.refusal}`); s = x.state; return x.events }
  const look = () => { for (const k of s.trays) if (k) out.seen[k] = (out.seen[k] ?? 0) + 1 }
  const options = () => moves(s.blocks, mode === 'noHelpers' ? s.trays.map((k) => (k && helper(k) ? null : k)) : s.trays, scales(s), s.open.includes('upgrade'), roundOf(s).turns[s.turn]!.only)
  const phase = () => s.phase
  while (phase() !== 'won') {
    out.round = s.round
    // Проиграл: тот же раунд с первого хода, случай другой.
    if (s.phase === 'lost') {
      if (tries[s.round]! >= (extra.retry ?? 0)) break
      const to = extra.back ? review(past)?.before.round ?? Math.max(0, s.round - 2) : s.round
      s = replay(starts[to]!, `бот-${seed}-${s.round}-${++tries[s.round]!}`); past = past.filter((x) => x.before.round < to)
    }
    if (s.phase === 'camp') { act({ do: 'go' }); starts[s.round] = s; continue }
    if (s.phase === 'gift') { const pick = bot === 'толковый' ? [...s.gifts.keys()].sort((a, b) => LIKES.indexOf(s.gifts[a]!) - LIKES.indexOf(s.gifts[b]!))[0]! : 0; say(`    подарок: ${name(s.gifts[pick]!)}`); act({ do: 'gift', pick }); continue }
    look(); begun = s; said = `${s.round + 1}.${s.turn + 1} голод ${s.beast.hunger}, в животе ${s.beast.belly}${s.order ? ', заказ ' + name(s.order) : ''}\n    ${see(s, s.blocks).plates.map((p, i) => `[${name(s.blocks[i]!.wild.product)}${s.blocks[i]!.plots.map((h) => (h ? ' + ' + name(h.kind) + '★'.repeat(h.level - 1) : '')).join('')} ${p.satiety}]`).join(' ')}\n    подносы: ${s.trays.filter(Boolean).map((k) => name(k!)).join(', ')}\n    ставит `
    // Крошки тратит каждый, кто сравнивает числа: лишнее здание берёт, если оно хоть что-то прибавит.
    while (s.builds || (mode !== 'noCrumbs' && payable(s) && s.trays.some((k, i) => k && hints(s, i).some((h) => h.gain > 0)))) {
      if (!s.builds) out.refresh++
      const m = mind(s, options(), r); if (!m) break
      act({ do: 'place', tray: m.tray, block: s.blocks[m.at]!.id, plot: m.plot }); out.took[m.kind] = (out.took[m.kind] ?? 0) + 1; out.at[m.at]!++; said += `${name(m.kind)} на ${m.at + 1}${m.upgrade ? ' (улучшение)' : ''}; `
    }
    past.push({ before: begun, ready: s }); const events = act({ do: 'ring' }), eaten = events.flatMap((e) => (e.e === 'fed' ? [e.satiety] : [])); if (s.round > 2 || out.round > 2) late.push(...eaten); out.extra += eaten.length - 1; out.big = Math.max(out.big, ...eaten); out.served += events.filter((e) => e.e === 'served').length; out.belly = Math.max(out.belly, s.beast.belly)
    say(`${said}съедено ${eaten.join(' + ')}${phase() === 'lost' ? ', ДОГНАЛ' : ''}`)
  }
  out.won = s.phase === 'won'; return { ...out, tries, late: late.reduce((a, b) => a + b, 0) / (late.length || 1) }
}
/**
 * Есть ли в ходах выбор. Играет толковый, доли от всех построек раунда:
 * близкий выбор: у второго здания прибавка не меньше трёх четвертей лучшей; спорный ход: самое большое число ведёт не туда;
 * тревога: без постройки зверь съест больше одного квартала; сыр: он лучший, когда лежит на подносе.
 */
export function choice(id: number, n: number) {
  const rounds = RUNS.find((r) => r.id === id)!.rounds, sum = rounds.map(() => ({ all: 0, near: 0, clash: 0, alarm: 0, cheese: 0, top: 0 }))
  for (let seed = 1; seed <= n; seed++) {
    let s = startRun(id, `бот-${seed}`).state; const r = makeRng(`бот-${seed}`, 'игрок'), act = (c: Command) => { const x = apply(s, c); if (x.refusal) throw new Error(x.refusal); s = x.state }, phase = () => s.phase
    while (phase() !== 'lost' && phase() !== 'won') {
      if (s.phase === 'camp') { act({ do: 'go' }); continue }
      if (s.phase === 'gift') { act({ do: 'gift', pick: 0 }); continue }
      while (s.builds) {
        const list = moves(s.blocks, s.trays, scales(s), s.open.includes('upgrade'), roundOf(s).turns[s.turn]!.only), m = BOTS['толковый']!(s, list, r); if (!m) break
        const best = s.trays.flatMap((k, i) => { const h = k ? hints(s, i) : []; return h.length ? [{ k, gain: Math.max(...h.map((x) => x.gain)) }] : [] }).sort((a, b) => b.gain - a.gain), by = BOTS['идёт за числом']!(s, list, r)!, q = sum[s.round]!
        q.all++; if (best[1] && best[1].gain >= best[0]!.gain * .75) q.near++; if (by.kind !== m.kind || by.at !== m.at) q.clash++; if (forecast(s).bites.length > 1) q.alarm++; if (best.some((x) => x.k === 'cheesery')) { q.cheese++; if (best[0]!.k === 'cheesery') q.top++ }
        act({ do: 'place', tray: m.tray, block: s.blocks[m.at]!.id, plot: m.plot })
      }
      act({ do: 'ring' })
    }
  }
  const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) + '%' : '')
  return sum.map((q, i) => ({ раунд: i + 1, 'близкий выбор': pc(q.near, q.all), 'спорный ход': pc(q.clash, q.all), тревога: pc(q.alarm, q.all), 'сыр лучший': pc(q.top, q.cheese) }))
}
/** Условия опыта меняют содержимое, поэтому каждый поток готовит его себе сам. */
function prepare(mode: string) {
  if (mode === 'small') DISHES.splice(0, DISHES.length, ...DISHES.filter((d) => d.needs.length < 3))
  if (mode === 'noOrder') for (const r of RUNS) for (const x of r.rounds) delete x.order
}
type Game = ReturnType<typeof play>
interface Job { bot: string; from: number; n: number; id: number; mode: string; extra: Extra }
/** Забеги делим на четыре потока: столько ядер даёт очередь тяжёлых команд. */
const crowd = async (job: Omit<Job, 'from'>, threads = 4): Promise<Game[]> => (await Promise.all(Array.from({ length: threads }, (_, i) => { const from = Math.floor(job.n * i / threads), n = Math.floor(job.n * (i + 1) / threads) - from
  return new Promise<Game[]>((ok, no) => { if (!n) { ok([]); return } const w = new Worker(new URL(import.meta.url), { workerData: { ...job, from, n } }); w.once('message', ok); w.once('error', no) }) }))).flat()
if (!isMainThread && workerData?.bot) { const { bot, from, n, id, mode, extra } = workerData as Job; prepare(mode); parentPort!.postMessage(Array.from({ length: n }, (_, i) => play(bot, from + i + 1, id, mode, undefined, extra))) }
else if (import.meta.main) {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { retry: { type: 'string', default: '0' }, back: { type: 'boolean', default: false }, love: { type: 'string' }, gift: { type: 'string' } } })
  const [run = '2', mode = 'all', n = '200', only = ''] = positionals, id = Number(run), list = Object.keys(BOTS).filter((b) => !only || only.split(',').some((x) => b.includes(x))), extra: Extra = { retry: Number(values.retry), back: values.back, love: values.love, gift: values.gift?.split(',') }
  prepare(mode)
  if (mode === 'choice') console.table(choice(id, Number(n))); else if (mode === 'trace') { const g = play(only || 'толковый', Number(n), id, 'all', console.log, extra); console.log(g.won ? 'Победа' : 'Проигрыш') } else {
    const rows: Record<string, unknown> = {}, use: Record<string, Record<string, string>> = {}
    for (const b of list) {
      const all = await crowd({ bot: b, n: Number(n), id, mode, extra }), avg = (f: (g: Game) => number) => +(all.reduce((s, g) => s + f(g), 0) / all.length).toFixed(1), at = all[0]!.at.map((_, j) => all.reduce((s, g) => s + g.at[j]!, 0)), sum = at.reduce((x, y) => x + y, 0) || 1, s: Record<string, number> = {}, k: Record<string, number> = {}
      // Насколько сытный квартал у тех, кто дожил до четвёртого раунда. Погибшие раньше сюда не входят: их нули занизили бы среднее.
      const late = (l: Game[]) => { const x = l.filter((g) => g.late); return +(x.reduce((n, g) => n + g.late, 0) / (x.length || 1)).toFixed(1) }
      rows[b] = { 'побед %': Math.round(all.filter((g) => g.won).length / all.length * 100), 'гибель по раундам': roundsOf(id).map((_, q) => all.filter((g) => !g.won && g.round === q).length).join(' '), ...(extra.retry ? { 'повторов по раундам': roundsOf(id).map((_, q) => avg((g) => g.tries[q]!)).join(' ') } : {}), 'лишних укусов': avg((g) => g.extra), заказов: avg((g) => g.served), 'лишних построек': avg((g) => g.refresh), 'самый сытный квартал': avg((g) => g.big), 'квартал в конце': late(all), 'больше всего в животе': avg((g) => g.belly), 'место от пасти %': at.slice(0, 6).map((x) => Math.round(x / sum * 100)).join(' ') }
      for (const g of all) { for (const x in g.seen) s[x] = (s[x] ?? 0) + g.seen[x]!; for (const x in g.took) k[x] = (k[x] ?? 0) + g.took[x]! }
      use[b] = Object.fromEntries(Object.keys(s).sort().map((x) => [x, Math.round((k[x] ?? 0) / s[x]! * 100) + '%']))
    }
    console.log(`Забег ${id}, ${mode}${extra.retry ? `, повторов до ${extra.retry}${extra.back ? ', откуда вернёт разбор' : ''}` : ''}${extra.love ? `, любит ${name(extra.love)}` : ''}${extra.gift ? `, с собой ${extra.gift.map(name).join(' и ')}` : ''}, голод ${roundsOf(id).map((r) => r.hunger).join(' ')}`); console.table(rows)
    if (mode === 'all' && !extra.love && !extra.gift && !extra.retry) { console.log('Берёт, когда предлагают'); console.table(use) }
  }
}
