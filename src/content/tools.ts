import type { Tool } from '../core/types.ts'

/** Приборы висят на повозке до конца забега. Достаются только за поданный заказ, одинаковые не повторяются. */
export const TOOLS: Tool[] = [
  { id: 'spoon', name: 'Большая ложка', does: 'Всё, что растёт в городе, сытнее на 2.', effects: [], rules: { wild: 2 } },
  { id: 'cloth', name: 'Скатерть', does: 'В первый ход раунда можно поставить ещё одно здание.', effects: [], rules: { first: 1 } },
  { id: 'salt', name: 'Солонка', does: 'Каждое блюдо сытнее на 5.', effects: [{ when: 'always', who: 'city', only: { size: 2 }, give: { flat: 5 } }] },
  { id: 'grater', name: 'Тёрка', does: 'Каждый ход +2 всему сыру города.', effects: [{ when: 'turn', who: 'city', only: { products: ['cheese'] }, give: { satiety: 2 } }] },
  { id: 'ice', name: 'Ведро льда', does: 'Каждый ход +3 всей рыбе города.', effects: [{ when: 'turn', who: 'city', only: { products: ['fish'] }, give: { satiety: 3 } }] },
]
