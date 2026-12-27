import { play, BOTS } from './first-map.mjs'
const win = (bot, o, n = 300) => { let w = 0; for (let i = 1; i <= n; i++) w += play(bot, i, o).won; return Math.round(w / n * 100) }
const rows = []
for (const h0 of [6, 7, 8, 9]) for (const grow of [1.08, 1.10, 1.12, 1.14]) rows.push({ h0, grow, ...Object.fromEntries(Object.keys(BOTS).map((b) => [b, win(b, { h0, grow })])) })
console.table(rows)
