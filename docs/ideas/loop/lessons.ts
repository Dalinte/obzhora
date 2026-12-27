// Первый забег, перебор всех ходов. Из корня проекта:
//   node docs/ideas/loop/lessons.ts          проходится ли каждый раунд, проходится ли без новой вещи, как часто проходит случайная игра
//   node docs/ideas/loop/lessons.ts turns    те же раунды ход за ходом у разных игроков
import { RUNS } from '../../../src/content/index.ts'
import type { RoundDef } from '../../../src/core/types.ts'
import { after, build, clone, dinner, field, moves, plan, random, work, world, type Block, type Move, type World } from './model.ts'

const run = RUNS[0]!, names = ['Накорми', 'Блюдо', 'Зреет', 'Улучшение']
/** Ходы, которыми игрок пользуется новинкой раунда. */
const lesson: ((m: Move) => boolean)[] = [() => false, (m) => m.dish, (m) => m.kind === 'cheesery' && m.at > 2, (m) => m.upgrade]
const worlds: World[] = run.rounds.map((rd) => ({ ...world(run.rules), upgrade: !!rd.open?.includes('upgrade') }))
const key = (c: Block[]) => c.map((b) => b.wild + b.bonus + b.houses.map((h) => h.kind + h.level + '.' + h.sat).join('+')).join('|')
const start = (n: number) => run.rounds[n]!.start!.map((l) => field(l, worlds[n]!)), full = (n: number) => (n ? run.rounds[n]!.hunger : 0)
interface Answer { win: number; can: boolean; extra: number }

export function solve(n: number, banned: (m: Move) => boolean = () => false): Answer {
  const rd = run.rounds[n]!, w = worlds[n]!, memo = new Map<string, Answer>()
  const step = (c: Block[], b: number, t: number): Answer => {
    if (t === rd.turns.length) return { win: 1, can: true, extra: 0 }
    const id = t + '/' + b + '/' + key(c), known = memo.get(id); if (known) return known
    const turn = rd.turns[t]!, list = moves(c, turn.trays!, w, turn.only), a: Answer = { win: 0, can: false, extra: 99 }
    const next = (city: Block[]) => { const d = dinner(city, b, rd.hunger, w); if (d.caught) return null; city.push(field(turn.land!, w)); work(city, w); const r = step(city, d.belly, t + 1); return { ...r, extra: r.extra + d.eaten.length - 1 } }
    for (const m of list.length ? list : [null]) {
      const r = next(m ? after(c, m, w) : clone(c)); if (!r) continue
      a.win += r.win / (list.length || 1)
      if (r.can && !(m && banned(m))) { a.can = true; a.extra = Math.min(a.extra, r.extra) }
    }
    if (!a.can && list.length) { const r = next(clone(c)); if (r?.can) { a.can = true; a.extra = r.extra } } // ход без постройки
    memo.set(id, a); return a
  }
  return step(start(n), full(n), 0)
}
type Pick = (c: Block[], l: Move[], b: number, rd: RoundDef, w: World) => Move | null | undefined
/** Берёт самое большое число на экране, при равенстве ближе к пасти. */
export const byNumber: Pick = (c, l, b, rd, w) => { let top: Move | null = null, best = -Infinity; for (const m of l) { const g = plan(after(c, m, w), b, rd.hunger, w).total - m.at * .01; if (g > best) { best = g; top = m } } return top }
const RU: Record<string, string> = { apple: 'яблоня', mushroom: 'грибы', bakery: 'пекарня', butcher: 'мясная', cheesery: 'сыроварня' }
function play(n: number, pick: Pick, talk = false) {
  const rd = run.rounds[n]!, w = worlds[n]!, c = start(n); let b = full(n)
  for (const [t, turn] of rd.turns.entries()) {
    const l = moves(c, turn.trays!, w, turn.only), base = plan(c, b, rd.hunger, w), m = pick(c, l, b, rd, w)
    if (talk) console.log(`  ${n + 1}.${t + 1} в животе ${b} ${c.map((x, i) => `[${RU[x.wild]}${x.houses.map((h) => '+' + RU[h.kind] + '★'.repeat(h.level - 1)).join('')} ${base.plates[i]}]`).join('')}\n      ${l.map((q) => `${RU[q.kind]}→${q.at + 1}${q.upgrade ? '↑' : ''} +${plan(after(c, q, w), b, rd.hunger, w).total - base.total}`).join(', ') || 'подносы закрыты'}`)
    if (m) build(c, m.at, m.kind, w)
    const d = dinner(c, b, rd.hunger, w)
    if (talk) console.log(`      ставит ${m ? RU[m.kind] + '→' + (m.at + 1) + (m.upgrade ? '↑' : '') : 'ничего'}, съедено ${d.eaten.join(' + ')}, ${d.caught ? 'ДОГНАЛ' : 'осталось ' + d.belly}`)
    if (d.caught) return false
    b = d.belly; c.push(field(turn.land!, w)); work(c, w)
  }
  return true
}
if (import.meta.main) {
  const pc = (x: number) => Math.round(x * 100) + '%', near = (l: Move[]) => l.filter((m) => m.at === 0)
  if (process.argv[2] === 'turns') {
    const show = (title: string, n: number, pick: Pick) => { console.log(`\n### Раунд ${n + 1} «${names[n]}», голод ${run.rounds[n]!.hunger}: ${title}`); console.log(play(n, pick, true) ? '      пройден' : '      проигран') }
    for (const n of [0, 1, 2, 3]) show('идёт за числом', n, byNumber)
    show('кормит пасть блюдами', 1, (c, l, b, rd, w) => byNumber(c, near(l), b, rd, w))
    show('большая порция под нос, о блюдах не знает', 1, (_, l) => near(l).sort((a, b) => (b.kind === 'butcher' ? 1 : 0) - (a.kind === 'butcher' ? 1 : 0))[0])
    show('сыр под нос', 2, (c, l, b, rd, w) => { const q = l.filter((m) => m.kind !== 'cheesery' || m.at < 3); return byNumber(c, q.length ? q : l, b, rd, w) })
    show('без улучшений', 3, (c, l, b, rd, w) => byNumber(c, l.filter((m) => !m.upgrade), b, rd, w))
  } else {
    let all = 1
    console.table(run.rounds.map((rd, n) => {
      const a = solve(n), lazy = n ? solve(n, lesson[n]) : null; all *= a.win
      const err = (q: number) => { let ok = 0; for (let g = 1; g <= 400; g++) { const r = random(g * 7907); if (play(n, (c, l, b, d, w) => (r() < q ? l[r() * l.length | 0] : byNumber(c, l, b, d, w)))) ok++ } return pc(ok / 400) }
      return { раунд: names[n], голод: rd.hunger, ходов: rd.turns.length, проходится: a.can ? 'да' : 'НЕТ', 'без новой вещи': lazy ? (lazy.can ? 'ПРОХОДИТСЯ' : 'нет') : '—', 'лишних укусов в лучшей игре': a.extra, наугад: pc(a.win), 'идёт за числом': play(n, byNumber) ? 'проходит' : 'НЕТ', 'ошибается в 10% ходов': err(.1), 'в 25%': err(.25), 'в 40%': err(.4) }
    }))
    console.log('Весь забег наугад с первой попытки:', (all * 100).toFixed(2) + '%')
  }
}
