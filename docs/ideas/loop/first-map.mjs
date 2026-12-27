// Прикидка главного цикла, 27.12.2026. В игру не идёт: node docs/ideas/loop/run-first.mjs, node docs/ideas/loop/run-second.mjs
// Прикидка главного цикла «Обжоры». Лента кварталов: 0 у пасти. В квартале дикий продукт и свободные участки.
// Ход: поставил здание → всё подросло → зверь ест последний квартал, потом ещё, пока не наестся → повозка открывает новый квартал.
const rnd = (seed) => () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const WILD = ['яблоко', 'рыба', 'мёд', 'грибы'], BUILD = ['хлеб', 'сыр', 'мясо', 'молоко']
// Блюда из двух продуктов, как в жизни. Хлеб подходит ко всему и платит мало.
const DISH = { 'хлеб+яблоко': 2, 'хлеб+рыба': 2, 'сыр+грибы': 2, 'сыр+мёд': 2, 'мясо+грибы': 2, 'мясо+яблоко': 3, 'молоко+мёд': 2 }
const STAT = { хлеб: [4, 0], сыр: [1, 1.5], мясо: [5, 0], молоко: [4, 0] }
const FRESH = { молоко: 4 } // прибавка, пока здание не простояло больше одного хода
export const P = { start: 6, turns: 14, free: 1, builds: 1, h0: 6, grow: 1.13, prefill: 3, wild: 2, recipes: true, growth: true, cap: 1e9 }
const mult = (b, p) => { if (!p.recipes) return 1; let m = 1; for (const a of b.items) for (const w of [b.wild]) m = Math.max(m, DISH[a.k + '+' + w] ?? 1); return m }
const worth = (b, p, later = 0) => { let s = b.wild ? p.wild : 0; for (const a of b.items) s += a.v + later * (p.growth ? STAT[a.k][1] : 0) * a.lvl + (p.growth && (a.age ?? 0) + later <= 2 ? (FRESH[a.k] ?? 0) * a.lvl : 0); return s * mult(b, p) }
const block = (r) => ({ wild: WILD[r() * 4 | 0], items: [] })
const put = (b, k) => { const same = b.items.find((a) => a.k === k); if (same) { same.v += STAT[k][0]; same.lvl++; same.age = 0 } else b.items.push({ k, v: STAT[k][0], lvl: 1 }) }
const spots = (city, k, p) => city.flatMap((b, i) => (b.items.length < p.free || b.items.some((a) => a.k === k) ? [i] : []))
const hunger = (t, p) => p.h0 * p.grow ** t
/** Сколько кварталов останется, если больше не строить: голод известен наперёд. */
function look(city, belly, t, p, deep = 8) {
  let c = city.map((b, i) => ({ b, at: i })), eaten = 0, lost = 0, B = belly
  for (let d = 0; d < deep && c.length; d++) { let bites = 0; const h = hunger(t + d, p); B -= h; do { const x = c.shift(); if (!x) { lost += deep - d; break } B = Math.min(p.cap, B + worth(x.b, p, d + 1)); bites++ } while (B < 0); eaten += Math.max(0, bites - 1) * (1 + (deep - d) * .2) }
  return -eaten * 30 - lost * 60 + Math.min(B, 400) * .02
}
const clone = (city) => city.map((b) => ({ wild: b.wild, items: b.items.map((a) => ({ ...a })) }))
export const BOTS = {
  наугад: (s, r) => { const o = s.offer[r() * 3 | 0], c = spots(s.city, o, s.p); return c.length ? [o, c[r() * c.length | 0]] : null },
  // Берёт самую большую порцию и ставит к пасти, про блюда не знает.
  'без блюд': (s) => { let best = null; for (const o of s.offer) for (const i of spots(s.city, o, s.p)) { const v = STAT[o][0] - i * .1; if (!best || v > best[2]) best = [o, i, v] } return best },
  // Знает блюда, но смотрит только на то, что съедят в этот ход.
  'только хвост': (s) => { let best = null; for (const o of s.offer) for (const i of spots(s.city, o, s.p)) { const c = clone(s.city); put(c[i], o); const v = worth(c[i], s.p, 1) - worth(s.city[i], s.p, 1) - i * 5; if (!best || v > best[2]) best = [o, i, v] } return best },
  // Ученик: собирает самое сытное блюдо к тому ходу, когда его съедят.
  ученик: (s) => { let best = null; for (const o of s.offer) for (const i of spots(s.city, o, s.p)) { const c = clone(s.city); put(c[i], o); const v = worth(c[i], s.p, i + 1) - worth(s.city[i], s.p, i + 1); if (!best || v > best[2]) best = [o, i, v] } return best },
  // Толковый: смотрит, хватит ли еды на ближайшие ходы, при равенстве берёт самое сытное.
  толковый: (s) => { let best = null; for (const o of s.offer) for (const i of spots(s.city, o, s.p)) { const c = clone(s.city); put(c[i], o); const v = look(c, s.belly, s.t, s.p) + (worth(c[i], s.p, i + 1) - worth(s.city[i], s.p, i + 1)) * 1.0; if (!best || v > best[2]) best = [o, i, v] } return best },
}
export function play(bot, seed, o = {}) {
  const p = { ...P, ...o }, r = rnd(seed), rb = rnd(seed * 7 + 1), city = [], log = { at: [], dish: 0, bites: 0, extra: 0, opts: [], skip: 0 }
  for (let i = 0; i < p.start; i++) { const b = block(r); if (i < p.prefill) put(b, BUILD[r() * 4 | 0]); city.push(b) }
  let belly = 0
  for (let t = 0; t < p.turns; t++) {
    for (let n = 0; n < p.builds; n++) {
      const offer = [0, 1, 2].map(() => BUILD[r() * 4 | 0]), s = { city, offer, belly, t, p }
      const go = BOTS[bot](s, rb)
      if (go) { put(city[go[1]], go[0]); log.at.push(go[1]) } else log.skip++
    }
    if (p.growth) for (const b of city) for (const a of b.items) { a.v += STAT[a.k][1] * a.lvl; a.age = (a.age ?? 0) + 1 }
    belly -= hunger(t, p); let bites = 0
    do { const b = city.shift(); if (!b) return { won: false, t, log }; if (mult(b, p) > 1) log.dish++; belly = Math.min(p.cap, belly + worth(b, p)); bites++ } while (belly < 0)
    log.bites += bites; log.extra += bites - 1
    if (!city.length) return { won: false, t, log }
    city.push(block(r))
  }
  return { won: true, t: p.turns, left: city.length, belly, log }
}
export function table(o = {}, n = 600) {
  const out = {}
  for (const bot of Object.keys(BOTS)) {
    let won = 0, dish = 0, bites = 0, extra = 0, len = 0; const at = Array(10).fill(0)
    for (let i = 0; i < n; i++) { const g = play(bot, i + 1, o); won += g.won; dish += g.log.dish; bites += g.log.bites; extra += g.log.extra; len += g.left ?? 0; for (const a of g.log.at) at[Math.min(9, a)]++ }
    const sum = at.reduce((a, b) => a + b, 0) || 1
    out[bot] = { 'победы, %': Math.round(won / n * 100), 'блюд среди съеденного, %': Math.round(dish / bites * 100), 'лишних укусов': +(extra / n).toFixed(1), 'куда ставит (от пасти), %': at.slice(0, 7).map((a) => Math.round(a / sum * 100)).join(' ') }
  }
  return out
}
