import type { Tool } from '../core/types.ts'

/** Приборы висят на повозке до конца забега. Достаются только за поданный заказ, одинаковые не повторяются. */
export const TOOLS: Tool[] = [
  { id: 'spoon', name: 'Большая ложка', does: 'Дикие продукты дают вдвое больше.', effects: [], rules: { wild: 2 } },
  { id: 'cloth', name: 'Скатерть', does: 'Лента длиннее на один квартал.', effects: [], rules: { length: 1 } },
  { id: 'salt', name: 'Солонка', does: 'Каждое блюдо даёт ещё 5.', effects: [{ when: 'always', who: 'city', only: { size: 2 }, give: { flat: 5 } }] },
  { id: 'grater', name: 'Тёрка', does: 'Весь сыр в городе получает +2 каждый ход.', effects: [{ when: 'turn', who: 'city', only: { products: ['cheese'] }, give: { satiety: 2 } }] },
  { id: 'ice', name: 'Ведро льда', does: 'Вся рыба в городе получает +3 каждый ход.', effects: [{ when: 'turn', who: 'city', only: { products: ['fish'] }, give: { satiety: 3 } }] },
]
