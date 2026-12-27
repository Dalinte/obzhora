import type { Product } from '../core/types.ts'

/** Продукты забегов 1–3. У диких есть имя того, что растёт на земле. */
export const PRODUCTS: Product[] = [
  { id: 'apple', name: 'Яблоко', wild: { name: 'Яблоня' } },
  { id: 'mushroom', name: 'Грибы', wild: { name: 'Грибная поляна' } },
  { id: 'honey', name: 'Мёд', wild: { name: 'Дикий улей' } },
  { id: 'potato', name: 'Картофель', wild: { name: 'Картофельная грядка' } },
  { id: 'berry', name: 'Клубника', wild: { name: 'Клубничная поляна' } },
  { id: 'bread', name: 'Хлеб' },
  { id: 'meat', name: 'Мясо' },
  { id: 'cheese', name: 'Сыр' },
  { id: 'fish', name: 'Рыба' },
  { id: 'milk', name: 'Молоко' },
  { id: 'onion', name: 'Лук' },
]
