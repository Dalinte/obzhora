// Вторая карта: в квартале три места (дикий продукт и два участка), две постройки за ход, блюда из трёх продуктов, порядок подачи.
const rnd = (seed) => () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const WILD = ['яблоко', 'рыба', 'мёд', 'грибы'], BUILD = ['хлеб', 'сыр', 'мясо', 'молоко', 'лук']
const STAT = { хлеб: [4, 0, 0], сыр: [1, 1.5, 0], мясо: [5, 0, 0], молоко: [4, 0, 4], лук: [3, 0, 0] } // порция, рост за ход, прибавка за свежесть
// вид подачи: з закуска, г горячее, д десерт
const D = [['хлеб+рыба', 1.5, 'з'], ['хлеб+яблоко', 1.5, 'д'], ['сыр+грибы', 2, 'з'], ['сыр+мёд', 2, 'д'], ['мясо+грибы', 2, 'г'], ['мясо+яблоко', 2, 'г'], ['молоко+мёд', 2, 'д'], ['хлеб+сыр', 1.5, 'з'], ['мясо+лук', 2, 'г'],
  ['лук+рыба+молоко', 3, 'г'], ['лук+мясо+грибы', 3, 'г'], ['сыр+хлеб+грибы', 3, 'з'], ['молоко+хлеб+яблоко', 3, 'д'], ['молоко+сыр+мёд', 4, 'д'], ['лук+хлеб+рыба', 3, 'з']].map(([k, m, w]) => ({ need: k.split('+'), m, w, name: k }))
const best = (b, p) => { let top = null; if (!p.recipes) return null; for (const d of D) if (d.need.every((n) => n === b.wild || b.items.some((a) => a.k === n)) && (!top || d.m > top.m)) top = d; return top }
const portion = (b, p, later) => { let s = b.wild ? 2 : 0; for (const a of b.items) { const [, g, f] = STAT[a.k]; s += a.v + later * g * a.lvl + (a.age + later <= 2 ? f * a.lvl : 0) } return s }
const NEXT = { з: 'г', г: 'д' }
/** Подача по порядку: горячее после закуски и десерт после горячего дают прибавку. */
const serve = (b, p, last, later = 0) => { const d = best(b, p); let v = portion(b, p, later) * (d?.m ?? 1); if (p.menu && d && last && NEXT[last] === d.w) v *= p.menu; return [v, d?.w ?? null] }
const put = (b, k) => { const same = b.items.find((a) => a.k === k); if (same) { same.v += STAT[k][0]; same.lvl++; same.age = 0 } else b.items.push({ k, v: STAT[k][0], lvl: 1, age: 0 }) }
const clone = (c) => c.map((b) => ({ wild: b.wild, items: b.items.map((a) => ({ ...a })) }))
export const P = { start: 7, turns: 16, free: 2, builds: 2, h0: 10, grow: 1.12, prefill: 4, menu: 1.5, recipes: true }
const hunger = (t, p) => p.h0 * p.grow ** t
const spots = (city, k, p) => city.flatMap((b, i) => (b.items.length < p.free || b.items.some((a) => a.k === k) ? [i] : []))
const total = (city, p, last) => { let s = 0; city.forEach((b, i) => { const [v, w] = serve(b, p, last, i + 1); s += v * (1 - i * .03); last = w ?? last }); return s }
const pick = (s, score) => { let top = null; for (const o of new Set(s.offer)) for (const i of spots(s.city, o, s.p)) { const v = score(o, i); if (!top || v > top[2]) top = [o, i, v] } return top }
export const BOTS = {
  наугад: (s, r) => { const o = s.offer[r() * 3 | 0], c = spots(s.city, o, s.p); return c.length ? [o, c[r() * c.length | 0]] : null },
  'без блюд': (s) => pick(s, (o, i) => STAT[o][0] - i * .1),
  'только хвост': (s) => pick(s, (o, i) => { const c = clone([s.city[i]]); put(c[0], o); return serve(c[0], s.p, null, 1)[0] - serve(s.city[i], s.p, null, 1)[0] - i * 5 }),
  ученик: (s) => pick(s, (o, i) => { const c = clone([s.city[i]]); put(c[0], o); return serve(c[0], s.p, null, i + 1)[0] - serve(s.city[i], s.p, null, i + 1)[0] }),
  толковый: (s) => pick(s, (o, i) => { const c = clone(s.city); put(c[i], o); return total(c, s.p, s.last) }),
}
export function play(bot, seed, o = {}) {
  const p = { ...P, ...o }, r = rnd(seed), rb = rnd(seed * 7 + 1), city = [], at = Array(10).fill(0); let belly = 0, last = null, extra = 0, dishes = 0, bites = 0, menus = 0
  const block = () => ({ wild: WILD[r() * 4 | 0], items: [] })
  for (let i = 0; i < p.start; i++) { const b = block(); if (i < p.prefill) for (let k = 0; k < p.free; k++) put(b, BUILD[r() * BUILD.length | 0]); city.push(b) }
  for (let t = 0; t < p.turns; t++) {
    for (let n = 0; n < p.builds; n++) { const s = { city, offer: [0, 1, 2].map(() => BUILD[r() * BUILD.length | 0]), t, p, last }, go = BOTS[bot](s, rb); if (go) { put(city[go[1]], go[0]); at[go[1]]++ } }
    for (const b of city) for (const a of b.items) { a.v += STAT[a.k][1] * a.lvl; a.age++ }
    belly -= hunger(t, p); let n = 0
    do { const b = city.shift(); if (!b) return { won: false, t, at }; const d = best(b, p), [v, w] = serve(b, p, last); if (d) { dishes++; if (last && NEXT[last] === d.w) menus++ } last = w ?? last; belly += v; n++ } while (belly < 0)
    extra += n - 1; bites += n
    if (!city.length) return { won: false, t, at }
    city.push(block())
  }
  return { won: true, at, extra, dishes, bites, menus, left: city.length }
}
