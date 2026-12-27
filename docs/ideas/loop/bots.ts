// Забеги 2 и 3 на ботах. Из корня проекта: node docs/ideas/loop/bots.ts <2|3> <что> [сколько забегов]
//   node docs/ideas/loop/bots.ts 2 trace 7      один забег толкового ход за ходом, зерно 7
//   что: all, noHelpers (не берёт помощников с тех же подносов), noOrder, noCrumbs, small (блюда только из двух продуктов)
// Побеждает тот, кто прошёл весь забег без единого повтора раунда.
import { BUILDINGS, DISHES, PRODUCTS, RUNS } from '../../../src/content/index.ts'
import type { Dish, Land } from '../../../src/core/types.ts'
import { after, build, clone, dinner, dishOf, field, kindOf, moves, plan, random, satiety, toolOf, work, world, type Block, type Move, type World } from './model.ts'

interface View { city: Block[]; belly: number; hunger: number; next: number; trays: string[]; w: World; left: number; order: string | null; r: () => number }
type Bot = (v: View) => Move | null
const list = (v: View) => moves(v.city, v.trays, v.w), helper = (k: string) => !kindOf(k).product
const top = (l: Move[], score: (m: Move) => number) => { let best: Move | null = null, s = -Infinity; for (const m of l) { const x = score(m); if (x > s + 1e-9) { s = x; best = m } } return best }
const see = (v: View, m: Move) => plan(after(v.city, m, v.w), v.belly, v.hunger, v.w), now = (v: View) => plan(v.city, v.belly, v.hunger, v.w)
/** Что будет, если дальше только звонить: лишние укусы и ходы, до которых город не доживёт. */
function ahead(v: View, city: Block[]) {
  const c = clone(city); let b = v.belly, h = v.hunger, extra = 0, lost = 0
  for (let d = 0; d < 4; d++) { const x = dinner(c, b, h, v.w); if (x.caught) { lost = 4 - d; break } b = x.belly; extra += (x.eaten.length - 1) * (1 + (4 - d) * .15); c.push({ wild: '', houses: [], bonus: 0 }); work(c, v.w); if (d === v.left - 1) { h = v.next; b = Math.max(b, h); while (c.length < v.w.rules.length) c.push({ wild: '', houses: [], bonus: 0 }) } }
  return { extra, lost }
}
const BOTS: Record<string, Bot> = {
  наугад: (v) => { const l = list(v); return l[v.r() * l.length | 0] ?? null },
  'без блюд': (v) => top(list(v), (m) => kindOf(m.kind).satiety - m.at * .1),
  'всё под нос': (v) => top(list(v), (m) => satiety(after(v.city, m, v.w)[m.at]!, v.w) - satiety(v.city[m.at]!, v.w) - m.at * 5),
  // Делает то, чему научили уроки и карточки: накорми, собери блюдо, сыр подальше, помощника к домам, улучши. Чисел не сравнивает.
  ученик: (v) => {
    const all = list(v), food = all.filter((m) => !helper(m.kind)), was = now(v)
    if (was.bites > 1) { const m = top(food, (m) => { const p = see(v, m); return -p.bites * 100 + (m.at < was.bites ? p.belly * .1 : 0) }); if (m && see(v, m).bites < was.bites) return m }
    const near = (m: Move) => { const e = kindOf(m.kind).effects[0]!; return [m.at - 1, m.at + 1].filter((j) => v.city[j]?.houses.some((h) => { const p = kindOf(h.kind).product; return p && (!e.only?.products || e.only.products.includes(p)) })).length }
    const help = all.filter((m) => { if (!helper(m.kind) || v.city[m.at]!.houses.length) return false; const slow = kindOf(m.kind).effects[0]!.when === 'turn'; return near(m) >= (slow && m.at < 3 ? 2 : 1) && (!slow || m.at >= 2) }); if (help.length) return top(help, (m) => near(m) * 10 + m.at)
    const made = food.filter((m) => m.dish), cheese = made.filter((m) => m.kind === 'cheesery' && m.at > 1).at(-1); if (cheese) return cheese
    const dish = made.find((m) => m.kind !== 'cheesery'); if (dish) return dish
    const far = food.filter((m) => m.kind === 'cheesery' && m.at > 2).at(-1); if (far) return far
    const up = food.filter((m) => m.upgrade); if (up.length) return up.find((m) => dishOf(v.city[m.at]!, v.w)) ?? up[0]!
    return top(food, (m) => kindOf(m.kind).satiety - m.at * .1) ?? all[0] ?? null
  },
  'идёт за числом': (v) => top(list(v), (m) => see(v, m).total - m.at * .01),
  // Сравнивает числа, смотрит на четыре обеда вперёд и помнит о заказе.
  толковый: (v) => { const was = now(v).total; return top(list(v), (m) => {
    const c = after(v.city, m, v.w), p = plan(c, v.belly, v.hunger, v.w), l = ahead(v, c); let x = p.total - was - l.extra * 4 - l.lost * 15 - m.at * .01
    if (v.order) { const is = (b: Block) => dishOf(b, v.w, v.order)?.id === v.order, reach = v.left + p.bites - 2, a = c.findIndex(is), b = v.city.findIndex(is), had = b >= 0 && b <= reach, has = a >= 0 && a <= reach; if (has && !had) x += 22; if (had && !has) x -= 22 }
    for (const e of kindOf(m.kind).effects) if (e.who === 'around' && e.when === 'turn' && !e.only) for (const j of [m.at - 1, m.at + 1]) if (v.city[j] && !v.city[j]!.houses.length) x += (j < m.at ? m.at - 1 : m.at)
    return x
  }) },
}
/** Какой прибор берёт толковый, если предложили два. */
const LIKES = ['spoon', 'salt', 'cloth', 'ice', 'grater']
const fill = (w: Record<string, number>, r: () => number) => { const a = Object.keys(w).flatMap((k) => Array<string>(w[k]!).fill(k)); for (let i = a.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j]!, a[i]!] } return a }

const NAMES = new Map([...BUILDINGS, ...PRODUCTS].map((x) => [x.id, x.name])), nameOf = (id: string) => NAMES.get(id) ?? id
const strip = (city: Block[], b: number, h: number, w: World) => { const p = plan(city, b, h, w).plates; return city.map((x, i) => `[${nameOf(x.wild)}${x.houses.map((y) => ' + ' + nameOf(y.kind) + '★'.repeat(y.level - 1)).join('')} ${p[i]}]`).join(' ') }

export function play(name: string, seed: number, id: number, mode: string, say: (line: string) => void = () => {}) {
  const run = RUNS.find((x) => x.id === id)!, bot = BOTS[name]!, w = world(run.rules), pool = { ...run.bag }, r = random(seed), rb = random(seed * 7 + 1), rl = random(seed * 13 + 5), rt = random(seed * 17 + 3)
  if (mode === 'small') w.dishes = DISHES.filter((d) => d.needs.length < 3)
  let bag: string[] = [], ground: string[] = [], belly = 0, crumbs = 0, tools: string[] = [], opened = false
  const land = (): Land => { if (!ground.length) ground = fill(run.land, rl); return { wild: ground.pop()! } }
  const draw = (n: number, not: string[] = []) => { const o: string[] = []; while (o.length < n) { const ok = (k: string) => !o.includes(k) && !not.includes(k); if (!bag.some(ok)) bag = fill(pool, r); const at = bag.findLastIndex(ok); if (at < 0) break; o.push(bag.splice(at, 1)[0]!) } return o }
  const city = run.rounds[0]!.start!.map((l) => field(l, w)), out = { won: false, round: 0, extra: 0, served: 0, refresh: 0, big: 0, seen: {} as Record<string, number>, took: {} as Record<string, number>, at: Array<number>(8).fill(0) }
  for (const [q, rd] of run.rounds.entries()) {
    out.round = q; if (rd.add) { Object.assign(pool, rd.add); bag = fill(pool, r) } if (rd.open?.includes('crumbs')) opened = true; crumbs += rd.crumbs ?? 0
    if (q) belly = Math.max(belly, rd.hunger)
    let order: string | null = null, need: string | null = null
    if (rd.order && mode !== 'noOrder') {
      const maker = (d: Dish) => Object.keys(pool).find((k) => d.needs.includes(kindOf(k).product ?? '')), can = w.dishes.filter((d) => d.needs.length === 2 && maker(d) && city.some((b, i) => i > 0 && i < 4 && b.houses.length < w.rules.plots && d.needs.includes(b.wild)) && !city.some((b) => dishOf(b, w)?.id === d.id)), d = can[rt() * can.length | 0]
      if (d) { order = d.id; need = maker(d)! }
    }
    for (const [t, turn] of rd.turns.entries()) {
      let trays = turn.trays ? [...turn.trays] : draw(w.rules.trays); if (turn.with && !trays.includes(turn.with)) trays[0] = turn.with
      if (need && t < 2) { if (trays.includes(need)) need = null; else if (!turn.trays && (t === 1 || rt() < .5)) { trays[trays.length - 1] = need; need = null } }
      const moved: string[] = [], offered = trays.map(nameOf).join(', '), was = strip(city, belly, rd.hunger, w)
      const look = () => { for (const k of trays) out.seen[k] = (out.seen[k] ?? 0) + 1 }; look()
      for (let n = 0; n < w.rules.builds; n++) {
        const v = (): View => ({ city, belly, hunger: rd.hunger, next: run.rounds[q + 1]?.hunger ?? rd.hunger, trays: mode === 'noHelpers' ? trays.map((k) => (k && helper(k) ? '' : k)) : trays, w, left: rd.turns.length - t, order, r: rb })
        if (opened && mode !== 'noCrumbs' && name === 'толковый' && crumbs >= w.rules.refresh) { const x = v(), was = now(x).total; if (Math.max(0, ...list(x).map((m) => see(x, m).total - was)) < rd.hunger * .55) { crumbs -= w.rules.refresh; out.refresh++; trays = draw(trays.length, trays); look() } }
        const m = bot(v()); if (!m) continue
        moved.push(`${nameOf(m.kind)} на ${m.at + 1}${m.upgrade ? ', улучшение' : ''}`)
        build(city, m.at, m.kind, w); out.took[m.kind] = (out.took[m.kind] ?? 0) + 1; out.at[m.at]!++; trays = trays.filter((_, i) => i !== m.tray)
      }
      const before = clone(city), d = dinner(city, belly, rd.hunger, w); say(`${q + 1}.${t + 1} голод ${rd.hunger}, в животе ${belly}${order ? ', заказ ' + DISHES.find((x) => x.id === order)!.name : ''}\n    ${was}\n    подносы: ${offered}\n    ставит ${moved.join('; ') || 'ничего'}; съедено ${d.eaten.join(' + ')}, ${d.caught ? 'ДОГНАЛ' : 'осталось ' + d.belly}`); belly = d.belly; out.extra += d.eaten.length - 1; out.big = Math.max(out.big, ...d.eaten); if (d.caught) return out
      const dishes = before.slice(0, d.eaten.length).map((b) => dishOf(b, w, order)); if (opened) crumbs += dishes.filter(Boolean).length * w.rules.crumbs
      if (order && dishes.some((x) => x?.id === order)) { order = null; out.served++; const rest = run.tools.filter((x) => !tools.includes(x)), pair = [0, 1].map(() => rest.splice(rt() * rest.length | 0, 1)[0]).filter((x): x is string => !!x), g = name === 'толковый' ? pair.sort((a, b) => LIKES.indexOf(a) - LIKES.indexOf(b))[0] : pair[0]; if (g) { say('    подарок: ' + toolOf(g).name); tools = [...tools, g]; const tool = toolOf(g); w.tools.push(tool); w.rules.wild += tool.rules?.wild ?? 0; w.rules.length += tool.rules?.length ?? 0; for (let i = 0; i < (tool.rules?.length ?? 0); i++) city.push(field(land(), w)) } }
      city.push(field(turn.land ?? land(), w)); work(city, w)
    }
    if (q < run.rounds.length - 1) while (city.length < w.rules.length) city.push(field(land(), w))
  }
  out.won = true; return out
}
if (import.meta.main) {
  const [id = '2', mode = 'all', n = '200', only = ''] = process.argv.slice(2), names = Object.keys(BOTS).filter((b) => !only || only.split(',').some((x) => b.includes(x)))
  if (mode === 'trace') { const g = play(only || 'толковый', Number(n), Number(id), 'all', console.log); console.log(g.won ? 'Победа' : 'Проигрыш'); process.exit() }
  const rows: Record<string, unknown> = {}, use: Record<string, Record<string, string>> = {}
  for (const b of names) {
    const all = Array.from({ length: Number(n) }, (_, i) => play(b, i + 1, Number(id), mode)), avg = (f: (g: (typeof all)[0]) => number) => +(all.reduce((s, g) => s + f(g), 0) / all.length).toFixed(1), lost = [0, 1, 2, 3, 4].map((q) => all.filter((g) => !g.won && g.round === q).length), at = all[0]!.at.map((_, j) => all.reduce((s, g) => s + g.at[j]!, 0)), sum = at.reduce((x, y) => x + y, 0) || 1
    rows[b] = { 'побед %': Math.round(all.filter((g) => g.won).length / all.length * 100), 'гибель по раундам': lost.join(' '), 'лишних укусов': avg((g) => g.extra), заказов: avg((g) => g.served), 'обновил подносы': avg((g) => g.refresh), 'самый сытный квартал': avg((g) => g.big), 'место от пасти %': at.slice(0, 6).map((x) => Math.round(x / sum * 100)).join(' ') }
    const s: Record<string, number> = {}, k: Record<string, number> = {}; for (const g of all) { for (const x in g.seen) s[x] = (s[x] ?? 0) + g.seen[x]!; for (const x in g.took) k[x] = (k[x] ?? 0) + g.took[x]! }
    use[b] = Object.fromEntries(Object.keys(s).filter(Boolean).sort().map((x) => [x, Math.round((k[x] ?? 0) / s[x]! * 100) + '%']))
  }
  console.log(`Забег ${id}, ${mode}, голод ${RUNS.find((x) => x.id === Number(id))!.rounds.map((r) => r.hunger).join(' ')}`); console.table(rows)
  if (mode === 'all') { console.log('Берёт, когда предлагают'); console.table(use) }
}
