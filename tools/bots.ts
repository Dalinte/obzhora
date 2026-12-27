// Заготовка прогона ботов: node tools/bots.ts [забегов] [карта]
// Ядро игры подставляет play(): один забег одного бота с данным зерном, без картинки.
interface Result { win: boolean; round: number; turns: number; build: string; note?: string }
type Play = (seed: string, bot: string, map: string) => Result

export function table(play: Play, bots: string[], maps: string[], runs: number) {
  for (const map of maps) for (const bot of bots) {
    const all = Array.from({ length: runs }, (_, i) => play(`${map}-${i}`, bot, map))
    const wins = all.filter((r) => r.win).length
    const lost = all.filter((r) => !r.win).map((r) => r.round).sort((a, b) => a - b)
    const turns = all.reduce((s, r) => s + r.turns, 0) / runs
    console.log(`${map} | ${bot} | побед ${((wins / runs) * 100).toFixed(1)}% | обычно проигрывает в раунде ${lost[Math.floor(lost.length / 2)] ?? '—'} | ходов ${turns.toFixed(1)}`)
    const builds = new Map<string, [number, number]>()
    for (const r of all) { const b = builds.get(r.build) ?? [0, 0]; b[0]++; if (r.win) b[1]++; builds.set(r.build, b) }
    for (const [name, [n, w]] of [...builds].sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0])) if (builds.size > 1) console.log(`   ${name}: ${((w / n) * 100).toFixed(0)}% из ${n}`)
  }
}
