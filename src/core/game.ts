// Забег: команда превращает состояние в новое состояние и журнал. Ни картинки, ни часов, ни Math.random.
import { DISHES, RUNS } from '../content/index.ts'
import { PACE } from './pace.ts'
import { int, makeRng, pick, shuffle } from './rng.ts'
import { bite, build, buildingOf, copy, count, dinner, plan, serve, spot, steps, toolOf, work, type Gain, type Scales } from './rules.ts'
import type { Block, BuildingId, Command, DishId, Event, Forecast, Hint, Land, Plate, Refusal, Result, RoundDef, Run, State, TurnDef } from './types.ts'

export const VERSION = 1
export const runOf = (id: number): Run => { const r = RUNS.find((x) => x.id === id); if (!r) throw new Error(`Нет забега ${id}`); return r }
export const roundOf = (s: State): RoundDef => runOf(s.run).rounds[s.round]!
export const turnOf = (s: State): TurnDef => roundOf(s).turns[s.turn]!
export const lastTurn = (s: State) => s.turn === roundOf(s).turns.length - 1
export const lastRound = (s: State) => s.round === runOf(s.run).rounds.length - 1
/** Сколько зданий можно поставить в этот ход, не считая тех, что за крошки. */
export const room = (s: State) => Math.min(s.rules.builds + (s.turn ? 0 : s.rules.first ?? 0), s.rules.trays)
export const scales = (s: State): Scales => ({ rules: s.rules, tools: s.tools, order: s.order })

/** Журнал сам ведёт время: say пишет событие сейчас, wait двигает часы. */
class Log {
  readonly events: Event[] = []
  private t = 0
  say(e: Event extends infer E ? (E extends Event ? Omit<E, 't'> : never) : never) { this.events.push({ t: +this.t.toFixed(2), ...e } as Event) }
  wait(seconds: number) { this.t += seconds }
  gains(list: readonly Gain[]) { for (const g of list) this.say({ e: 'gave', by: g.by, block: g.block.id, house: g.house?.id ?? null, satiety: g.satiety, now: g.house ? g.house.satiety : g.block.wild.satiety }) }
}

// ───────── Случай ─────────

const streams = (seed: string): State['rng'] => ({ trays: makeRng(seed, 'trays'), land: makeRng(seed, 'land'), order: makeRng(seed, 'order'), gifts: makeRng(seed, 'gifts') })
const fill = (s: State, stream: 'trays' | 'land', bag: Record<string, number>) => shuffle(s.rng[stream], Object.entries(bag).flatMap(([id, n]) => Array<string>(n).fill(id)))
/** Мешок зданий раунда: из начала забега и всё, что добавили раунды до нынешнего. */
const pool = (s: State): Record<BuildingId, number> => Object.assign({}, runOf(s.run).bag, ...runOf(s.run).rounds.slice(0, s.round + 1).map((r) => r.add ?? {}))
/** Достаёт из мешка n разных зданий, кроме названных. Подходящих не осталось: мешок собирают заново. */
function draw(s: State, n: number, not: readonly string[] = []): BuildingId[] {
  const out: BuildingId[] = [], ok = (k: string) => !out.includes(k) && !not.includes(k)
  while (out.length < n) {
    if (!s.bags.buildings.some(ok)) s.bags.buildings = fill(s, 'trays', pool(s))
    const at = s.bags.buildings.findIndex(ok)
    if (at < 0) break
    out.push(...s.bags.buildings.splice(at, 1))
  }
  return out
}
function ground(s: State): Land { if (!s.bags.land.length) s.bags.land = fill(s, 'land', runOf(s.run).land); return { wild: s.bags.land.shift()! } }
function block(s: State, land: Land): Block {
  const b: Block = { id: s.nextId++, wild: { product: land.wild, satiety: s.rules.wild }, plots: Array(s.rules.plots).fill(null), extra: [], mult: 0, lane: 0 }
  if (land.house) build([b], 0, 0, land.house, s.nextId++)
  return b
}

// ───────── Ход ─────────

/** Начало раунда: открываются системы, пополняется мешок, зверь заказывает блюдо. */
function openRound(s: State, log: Log) {
  const r = roundOf(s)
  s.open.push(...(r.open ?? []).filter((x) => !s.open.includes(x)))
  if (r.add) s.bags.buildings = fill(s, 'trays', pool(s))
  s.crumbs += r.crumbs ?? 0
  wish(s, log)
}
function wish(s: State, log: Log) {
  s.order = s.promised = null
  if (!roundOf(s).order) return
  // Заказ всегда выполним: дикий продукт растёт во втором, третьем или четвёртом квартале, нужное здание есть в мешке, самого блюда на ленте ещё нет.
  const bag = Object.keys(pool(s)), maker = (needs: readonly string[]) => bag.find((k) => needs.includes(buildingOf(k).product ?? ''))
  const can = DISHES.filter((d) => d.needs.length === 2 && maker(d.needs) && s.blocks.slice(1, 4).some((b) => b.plots.includes(null) && d.needs.includes(b.wild.product)) && !s.blocks.some((b) => serve(b)?.id === d.id))
  if (!can.length) return
  // Одно и то же подряд скучно: сначала то, чего он в этом городе ещё не просил.
  const asked = s.asked ?? [], fresh = can.filter((d) => !asked.includes(d.id)), d = pick(s.rng.order, fresh.length ? fresh : can)
  s.asked = [...asked, d.id]; s.order = d.id; s.promised = maker(d.needs)!
  log.say({ e: 'order', dish: d.id })
}
/** Новый ход: подносы из сценария или из мешка. */
function deal(s: State, log: Log) {
  const turn = turnOf(s), n = s.rules.trays, given = s.again ? undefined : turn.trays, trays: (BuildingId | null)[] = given ? [...given] : draw(s, n)
  // Новинка раунда лежит на подносе и тогда, когда остальные случайны.
  const star = turn.with ?? (s.again && s.round ? turn.trays?.[0] : undefined); if (star && !trays.includes(star)) trays[0] = star
  if (s.promised && s.turn < 2) {
    if (trays.includes(s.promised)) s.promised = null
    else if (!given && (s.turn === 1 || int(s.rng.order, 0, 1))) { trays[trays.findLastIndex((k) => k !== star)] = s.promised; s.promised = null } // новинку с карточки не вытесняет
  }
  s.builds = Math.min(room(s), trays.length)
  while (trays.length < n) trays.push(null)
  s.trays = trays
  log.say({ e: 'turn', round: s.round, turn: s.turn, trays: [...trays], ...(turn.news ? { news: turn.news } : {}) })
}
/** Второй и третий укус того же обеда идут короче: ничего нового игрок в них не увидит. Незнакомое блюдо складывается в полном темпе и там. */
const AGAIN = [1, 0.7, 0.55]
function eat(s: State, log: Log): 'fed' | 'served' | 'caught' {
  let served = false
  const beast = s.beast
  log.say({ e: 'bell' }); log.wait(PACE.bell)
  for (let n = 0; ; n++) {
    const b = s.blocks[0], pace = AGAIN[Math.min(n, AGAIN.length - 1)]!
    if (!b) { log.say({ e: 'caught', need: beast.hunger - beast.belly }); s.phase = 'lost'; return 'caught' }
    log.say({ e: 'open', block: b.id, pace }); log.wait(PACE.open * pace)
    const { count: c, gains } = bite(s.blocks, scales(s)), dish = c.dish, known = dish === null || s.known.includes(dish), sums = known ? pace : 1
    const chew = (PACE.snap + PACE.gulp) * pace + (c.parts.length * PACE.part + (dish ? PACE.times : 0) + (c.flat ? PACE.flat : 0)) * sums
    log.say({ e: 'bite', block: b.id, count: c, chew }); log.wait(PACE.snap * pace)
    let sum = 0
    for (const part of c.parts) { sum += part.satiety; log.say({ e: 'part', block: b.id, part, sum }); log.wait(PACE.part * sums) }
    if (dish) { sum *= c.mult; log.say({ e: 'times', block: b.id, dish, mult: c.mult, sum }); log.wait(PACE.times * sums) }
    if (c.flat) { sum += c.flat; log.say({ e: 'flat', block: b.id, add: c.flat, sum }); log.wait(PACE.flat * sums) }
    log.wait(PACE.gulp * pace)
    beast.belly += c.satiety
    log.say({ e: 'fed', block: b.id, satiety: c.satiety, belly: beast.belly }); log.gains(gains); log.wait(PACE.fly * pace)
    if (dish && !known) { s.known.push(dish); log.say({ e: 'page', dish }); log.wait(PACE.page) }
    if (dish && s.open.includes('crumbs')) { s.crumbs += s.rules.crumbs; log.say({ e: 'crumbs', add: s.rules.crumbs, crumbs: s.crumbs }) }
    if (dish && dish === s.order) { s.order = null; served = true; s.served = (s.served ?? 0) + 1; log.say({ e: 'served', dish }) }
    if (beast.belly >= beast.hunger) break
    log.say({ e: 'hungry', need: beast.hunger - beast.belly }); log.wait(PACE.hungry * pace)
  }
  log.say({ e: 'full', belly: beast.belly }); log.wait(PACE.full)
  beast.belly -= beast.hunger
  log.say({ e: 'digested', hunger: beast.hunger, belly: beast.belly }); log.wait(PACE.digest)
  return served ? 'served' : 'fed'
}
/** Дорога и работа, потом новый ход или привал. */
function onward(s: State, log: Log) {
  const b = block(s, turnOf(s).land ?? ground(s))
  s.blocks.push(b); log.say({ e: 'road', block: structuredClone(b) }); log.wait(PACE.road)
  const gains = work(s.blocks, scales(s)), kinds = new Map<string, Gain[]>(), kind = new Map(s.blocks.flatMap((x) => x.plots.flatMap((h) => (h ? [[h.id, h.kind] as const] : []))))
  // Одинаковые дома срабатывают разом: за показом можно уследить, даже когда помощников много.
  for (const g of gains) { const k = 'house' in g.by ? kind.get(g.by.house)! : 'tool' in g.by ? g.by.tool : g.by.taste; kinds.set(k, [...(kinds.get(k) ?? []), g]) }
  for (const list of kinds.values()) { log.gains(list); log.wait(PACE.work) }
  if (lastTurn(s)) camp(s, log)
  else { s.turn++; deal(s, log) }
}
function camp(s: State, log: Log) {
  s.round++; s.turn = 0; s.builds = 0; s.trays = Array(s.rules.trays).fill(null); s.order = s.promised = null
  const r = roundOf(s), beast = s.beast
  // В котле ровно один обед по новой черте, остаток в животе не пропадает. Урок начинается с нуля: иначе чужой запас проведёт мимо новинки.
  beast.hunger = r.hunger; beast.belly = r.hunger + (r.start ? 0 : beast.belly); s.phase = 'camp'
  if (r.start) { s.blocks = r.start.map((l) => block(s, l)); log.say({ e: 'camp', hunger: r.hunger, belly: beast.belly, blocks: structuredClone(s.blocks), anew: true }); return }
  const fresh: Block[] = []
  while (s.blocks.length + fresh.length < s.rules.length) fresh.push(block(s, ground(s)))
  s.blocks.push(...fresh)
  log.say({ e: 'camp', hunger: r.hunger, belly: beast.belly, blocks: structuredClone(fresh), anew: false })
}

// ───────── Команды ─────────

/** Новый забег. known: страницы, которые игрок уже раскрасил. again: город уже игран. Учить нечему, поэтому кварталы начала перемешаны, а подносы с первого хода полные. */
export function startRun(id: number, seed: string, known: readonly DishId[] = [], again = false): Result {
  const run = runOf(id), r = run.rounds[0]!, log = new Log()
  const s: State = {
    v: VERSION, run: id, seed, phase: 'build', round: 0, turn: 0, rules: { ...run.rules }, open: [], blocks: [],
    beast: { id: run.beast, belly: 0, hunger: r.hunger, sleep: 0, tastes: {}, menu: [], mark: null },
    trays: [], builds: 0, crumbs: 0, tools: [], order: null, promised: null, gifts: [], known: [...known], bags: { buildings: [], land: [], tools: [] },
    rng: streams(seed), nextId: 1,
  }
  if (again) s.again = true
  s.blocks = (again ? shuffle(s.rng.land, r.start!) : r.start!).map((l) => block(s, l))
  openRound(s, log); deal(s, log)
  return { state: s, events: log.events }
}

/** Раунд с первого хода: город, запас, крошки и приборы те же, случай другой. start: состояние первого хода этого раунда. */
export function replay(start: State, seed: string): State {
  const s = structuredClone(start), log = new Log()
  s.rng = streams(seed); if (s.order) s.asked = (s.asked ?? []).slice(0, -1)
  // Мешки собираем заново: остаток прежнего повторил бы те же подносы и ту же землю.
  s.bags.buildings = fill(s, 'trays', pool(s)); s.bags.land = []
  wish(s, log); deal(s, log)
  return s
}

/** Обычные постройки кончились, но хватает крошек на лишнюю. */
export const payable = (s: State) => !s.builds && s.open.includes('crumbs') && s.crumbs >= s.rules.extra
export function apply(state: State, command: Command): Result {
  const no = (refusal: Refusal): Result => ({ state, events: [], refusal }), s = structuredClone(state), log = new Log(), done = (): Result => ({ state: s, events: log.events })
  switch (command.do) {
    case 'place': {
      if (s.phase !== 'build') return no('phase')
      const kind = s.trays[command.tray], i = s.blocks.findIndex((b) => b.id === command.block)
      if (!kind) return no('emptyTray')
      const pay = payable(s); if (!s.builds && !pay) return no(s.open.includes('crumbs') ? 'noCrumbs' : 'noBuilds')
      const only = turnOf(s).only
      if (i < 0 || (only !== undefined && only !== i)) return no('notHere')
      const at = spot(s.blocks[i]!, kind, s.rules.levels), there = s.blocks[i]!.plots[command.plot]
      if (!at) return no(there?.kind === kind ? 'maxLevel' : 'taken')
      if (at.upgrade && !s.open.includes('upgrade')) return no('taken')
      if (at.upgrade ? command.plot !== at.plot : there !== null) return no('taken')
      const { house, gains } = build(s.blocks, i, command.plot, kind, s.nextId++), shown = structuredClone(house)
      s.trays[command.tray] = null; if (pay) { s.crumbs -= s.rules.extra; log.say({ e: 'crumbs', add: -s.rules.extra, crumbs: s.crumbs }) } else s.builds--
      log.say(at.upgrade ? { e: 'upgraded', tray: command.tray, block: command.block, house: shown } : { e: 'placed', tray: command.tray, block: command.block, plot: command.plot, house: shown })
      if (gains.length) { log.wait(PACE.build); log.gains(gains) }
      return done()
    }
    case 'ring': {
      if (s.phase !== 'build') return no('phase')
      const end = eat(s, log)
      if (end === 'caught') return done()
      if (lastTurn(s) && lastRound(s)) { s.phase = 'won'; log.say({ e: 'won' }); return done() }
      if (end === 'served' && lastRound(s)) { s.beast.belly += s.beast.hunger; log.say({ e: 'treat', satiety: s.beast.hunger, belly: s.beast.belly }); log.wait(PACE.work); onward(s, log); return done() }
      const left = runOf(s.run).tools.filter((t) => !s.tools.includes(t))
      // От чего игрок отказался, то ждёт в конце очереди: одна и та же вещь в каждом подарке скучна.
      if (end === 'served' && left.length) { const later = s.bags.tools; s.gifts = [...shuffle(s.rng.gifts, left.filter((t) => !later.includes(t))), ...later.filter((t) => left.includes(t))].slice(0, s.rules.gifts); s.phase = 'gift'; log.say({ e: 'gifts', tools: [...s.gifts] }) }
      else onward(s, log)
      return done()
    }
    case 'gift': {
      if (s.phase !== 'gift') return no('phase')
      const id = s.gifts[command.pick]
      if (!id) return no('notHere')
      const refused = s.gifts.filter((t) => t !== id); s.bags.tools = [...s.bags.tools.filter((t) => !s.gifts.includes(t)), ...refused]
      s.tools.push(id); s.gifts = []; s.phase = 'build'
      log.say({ e: 'gift', tool: id }); log.wait(PACE.work)
      const add = toolOf(id).rules ?? {}
      for (const k of Object.keys(add) as (keyof typeof add)[]) s.rules[k] = (s.rules[k] ?? 0) + add[k]!
      if (add.wild) { for (const b of s.blocks) b.wild.satiety += add.wild; log.gains(s.blocks.map((b) => ({ by: { tool: id }, block: b, house: null, satiety: add.wild! }))); log.wait(PACE.work) }
      onward(s, log)
      return done()
    }
    case 'go': {
      if (s.phase !== 'camp') return no('phase')
      s.phase = 'build'; openRound(s, log); deal(s, log)
      return done()
    }
    case 'move': return no('locked')
  }
}

// ───────── Прогноз ─────────

/** После этого обеда ленты не станет: последний ход урока или всего забега. Всё, что зверь не съест сейчас, пропадёт. */
export const ends = (s: State) => lastTurn(s) && (lastRound(s) || !!runOf(s.run).rounds[s.round + 1]!.start)
/** Что ждёт до конца раунда, если больше не строить: сколько кварталов зверь съест в каждый обед. Новая земля пустая. */
function ahead(s: State, start: readonly Block[]): number[] {
  const blocks = copy(start), sc = scales(s), out: number[] = []; let belly = s.beast.belly
  for (let t = s.turn; t < roundOf(s).turns.length; t++) {
    const d = dinner(blocks, belly, s.beast.hunger, sc); out.push(d.caught ? 0 : d.eaten.length); if (d.caught) break
    belly = d.belly - s.beast.hunger
    blocks.push({ id: 0, wild: { product: '', satiety: s.rules.wild }, plots: Array(s.rules.plots).fill(null), extra: [], mult: 0, lane: 0 }); work(blocks, sc)
  }
  return out
}
const look = (s: State, blocks: readonly Block[]): Forecast => { const sc = scales(s), p = plan(blocks, s.beast.belly, s.beast.hunger, sc), last = ends(s)
  const plates = p.plates.map((x, i): Plate => { const c = count(blocks[i]!, sc), never = last && !p.bites.includes(x.block); return never ? { ...c, block: x.block, dinners: x.dinners, now: c.satiety, never } : { ...x, now: c.satiety, never } })
  return { bites: p.bites, belly: p.belly, caught: p.caught, plates, steps: steps(blocks, sc), ahead: ahead(s, blocks) }
}
export const forecast = (s: State): Forecast => look(s, s.blocks)
const total = (f: Forecast) => f.plates.reduce((n, p) => n + p.satiety, 0)

/** Что даст здание с подноса в каждом квартале, куда его можно поставить. */
export function hints(s: State, tray: number): Hint[] {
  const kind = s.trays[tray]
  if (!kind || (!s.builds && !payable(s)) || s.phase !== 'build') return []
  // В последний ход считается только то, что зверь съест сейчас: остальное пропадёт вместе с лентой, туда дом и не предлагаем.
  const f = forecast(s), last = ends(s), only = turnOf(s).only
  const now = total(f), was0 = new Map(f.plates.map((p) => [p.block, p.now]))
  return s.blocks.flatMap((b, i) => {
    const at = spot(b, kind, s.rules.levels)
    if (!at || (only !== undefined && only !== i) || (at.upgrade && !s.open.includes('upgrade'))) return []
    const blocks = copy(s.blocks), was = serve(b, s.order)?.id ?? null
    build(blocks, i, at.plot, kind, s.nextId)
    const after = look(s, blocks), dish = serve(blocks[i]!, s.order)?.id ?? null
    const gain = last ? after.plates.reduce((n, p) => n + (p.never ? 0 : p.satiety - was0.get(p.block)!), 0) : total(after) - now
    return last && gain <= 0 ? [] : [{ tray, block: b.id, plot: at.plot, gain, dish: dish === was ? null : dish, upgrade: at.upgrade, after }]
  })
}
