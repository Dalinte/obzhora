// Проверка первого забега перебором всех ходов: node tools/lessons.ts
// Каждый урок должен проходиться, не проходиться без своей новинки и прощать пару ошибок. Правишь число в src/content, запускай снова.
import { RUNS } from '../src/content/index.ts'
import { byNumber, lessonStart, moves, solve, type Move } from '../src/core/lessons.ts'
import { int, makeRng, rand } from '../src/core/rng.ts'
import { build, copy, dinner, work } from '../src/core/rules.ts'
import { roundOf, scales } from '../src/core/game.ts'
import type { Block } from '../src/core/types.ts'

const names = ['Накорми', 'Блюдо', 'Зреет', 'Улучшение']
/** Ходы, которыми игрок пользуется новинкой раунда. */
export const lesson: ((m: Move) => boolean)[] = [() => false, (m) => m.dish !== null, (m) => m.kind === 'cheesery' && m.at > 2, (m) => m.upgrade]
/** Игрок идёт за самым большим числом и с шансом q ставит наугад. */
export function wins(n: number, q = 0, seed = 0): boolean {
  const s = lessonStart(n), sc = scales(s), r = makeRng(String(seed), 'игрок'), blocks = copy(s.blocks); let belly = s.beast.belly
  for (const turn of roundOf(s).turns) {
    const list = moves(blocks, turn.trays!, sc, s.open.includes('upgrade'), turn.only), m = list.length && rand(r) < q ? list[int(r, 0, list.length - 1)]! : byNumber(blocks, list, belly, s.beast.hunger, sc)
    if (m) build(blocks, m.at, m.plot, m.kind, -1)
    const d = dinner(blocks, belly, s.beast.hunger, sc); if (d.caught) return false
    belly = d.belly - s.beast.hunger
    const b: Block = { id: -1, wild: { product: turn.land!.wild, satiety: sc.rules.wild }, plots: Array(sc.rules.plots).fill(null), extra: [], mult: 0, lane: 0 }
    if (turn.land!.house) build([b], 0, 0, turn.land!.house, -1)
    blocks.push(b); work(blocks, sc)
  }
  return true
}
if (import.meta.main) {
  let all = 1
  const pc = (x: number) => Math.round(x * 100) + '%', err = (n: number, q: number) => pc(Array.from({ length: 300 }, (_, g) => wins(n, q, g)).filter(Boolean).length / 300)
  console.table(RUNS[0]!.rounds.map((rd, n) => {
    const s = lessonStart(n), a = solve(s), lazy = n ? solve(s, false, lesson[n]).can : null; all *= a.win
    return { раунд: names[n], голод: rd.hunger, ходов: rd.turns.length, проходится: a.can ? 'да' : 'НЕТ', 'без новой вещи': lazy === null ? '—' : lazy ? 'ПРОХОДИТСЯ' : 'нет', 'лишних укусов в лучшей игре': a.extra, наугад: pc(a.win), 'идёт за числом': wins(n) ? 'проходит' : 'НЕТ', 'ошибается в 10% ходов': err(n, .1), 'в 25%': err(n, .25), 'в 40%': err(n, .4) }
  }))
  console.log('Весь забег наугад с первой попытки:', (all * 100).toFixed(2) + '%')
}
