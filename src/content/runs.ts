import type { Land, Rules, Run } from '../core/types.ts'

const land = (wild: string, house?: string): Land => (house ? { wild, house } : { wild })
const A = land('apple'), M = land('mushroom'), BREAD = land('apple', 'bakery'), MEAT = land('mushroom', 'butcher')
const RULES: Rules = { length: 6, plots: 1, trays: 3, builds: 1, levels: 3, wild: 2, crumbs: 0, refresh: 2, move: 3, gifts: 2 }

/**
 * Забег 1 написан целиком: у каждого раунда своя короткая дорога и одно начало.
 * Подносы, земля и голод подобраны перебором всех ходов: node tools/lessons.ts.
 * После любой правки здесь прогони его снова: легко получить раунд, который нельзя пройти или можно пройти без урока.
 */
const LESSONS: Run = {
  id: 1, beast: 'glutton', rules: { ...RULES, length: 5 }, tools: [],
  land: { apple: 1, mushroom: 1 }, bag: { bakery: 1, butcher: 1, cheesery: 1 },
  rounds: [
    { hunger: 6, start: [A, A, A, A, A, A], turns: [
      { trays: [], land: A, news: 'goal' },
      { trays: ['butcher'], only: 0, land: A },
      { trays: ['butcher'], land: A },
    ] },
    { hunger: 20, start: [A, A, M, A, M], turns: [
      { trays: ['bakery'], land: A },
      { trays: ['bakery', 'butcher'], land: A },
      { trays: ['bakery', 'butcher'], land: A },
      { trays: ['bakery', 'butcher'], land: A },
    ] },
    { hunger: 27, start: [BREAD, A, BREAD, A, M], turns: [
      { trays: ['cheesery'], land: M, news: 'cheese' },
      { trays: ['bakery', 'butcher'], land: M },
      { trays: ['bakery', 'butcher'], land: M },
      { trays: ['cheesery', 'bakery'], land: A },
    ] },
    { hunger: 36, start: [A, A, MEAT, MEAT, BREAD], open: ['upgrade'], turns: [
      { trays: ['bakery', 'butcher'], land: A, news: 'upgrade' },
      { trays: ['butcher', 'cheesery'], land: M },
      { trays: ['bakery', 'butcher'], land: A },
      { trays: ['bakery', 'butcher'], land: A },
    ] },
  ],
}

/** Забег 2: на подносах и на земле случай, заданы только первые ходы раундов, где появляется новое. */
const HELPERS: Run = {
  id: 2, beast: 'glutton', rules: RULES,
  land: { apple: 2, mushroom: 2, honey: 2, potato: 3 }, bag: { bakery: 2, butcher: 2, cheesery: 1, fishery: 2 },
  tools: ['spoon', 'cloth', 'salt', 'grater', 'ice'],
  rounds: [
    { hunger: 20, open: ['upgrade'], start: [land('potato'), BREAD, M, land('honey'), MEAT, A], turns: [{ trays: ['fishery'], news: 'fish' }, { news: 'hungry' }, {}, {}] },
    { hunger: 24, add: { oven: 2 }, turns: [{ trays: ['oven'], news: 'oven' }, {}, {}, {}] },
    { hunger: 28, open: ['order'], order: true, turns: [{ news: 'order' }, {}, {}, {}] },
    { hunger: 32, add: { cellar: 2 }, order: true, turns: [{ with: 'cellar', news: 'cellar' }, {}, {}, {}] },
    { hunger: 37, add: { smokehouse: 2 }, order: true, turns: [{ with: 'smokehouse', news: 'smokehouse' }, {}, {}, {}] },
  ],
}

/** Забег 3: два участка в квартале, две постройки за ход, блюда из трёх продуктов, крошки. */
const FEASTS: Run = {
  id: 3, beast: 'glutton', rules: { ...RULES, plots: 2, builds: 2, crumbs: 1 },
  land: { apple: 1, mushroom: 2, honey: 1, potato: 2, berry: 1 }, bag: { bakery: 2, butcher: 2, cheesery: 1, fishery: 2, oven: 1, cellar: 1, smokehouse: 1 },
  tools: ['spoon', 'cloth', 'salt', 'grater', 'ice'],
  rounds: [
    { hunger: 32, open: ['upgrade', 'order'], start: [M, BREAD, land('potato', 'butcher'), land('honey', 'bakery'), land('berry'), M], turns: [{ trays: ['bakery', 'cheesery', 'butcher'], news: 'plots' }, {}, {}, {}] },
    { hunger: 51, add: { dairy: 2 }, order: true, turns: [{ with: 'dairy', news: 'milk' }, {}, {}, {}] },
    { hunger: 72, open: ['crumbs'], crumbs: 2, order: true, turns: [{ news: 'crumbs' }, {}, {}, {}] },
    { hunger: 95, add: { onions: 2 }, order: true, turns: [{ with: 'onions', news: 'onion' }, {}, {}, {}] },
    { hunger: 116, add: { mill: 1 }, order: true, turns: [{ with: 'mill', news: 'mill' }, {}, {}, {}] },
  ],
}

export const RUNS: Run[] = [LESSONS, HELPERS, FEASTS]
