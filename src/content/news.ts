import type { News } from '../core/types.ts'

/** Карточки «Новое». Одна новинка на раунд, каждую игрок видит один раз. Фраза до восьми слов. */
export const NEWS: News[] = [
  // забег 1
  { id: 'dish', title: 'Блюдо', text: 'Продукты сложились в блюдо: сытости вдвое больше.', scene: 'two-products-make-a-dish', size: 2 },
  { id: 'cheese', title: 'Сыроварня', text: 'Сыр зреет. Ставь подальше от пасти.', building: 'cheesery', scene: 'cheese-ripens-along-the-road' },
  { id: 'upgrade', title: 'Улучшение', text: 'Поставь такое же здание поверх старого.', scene: 'same-house-stacks' },
  // забег 2
  { id: 'fish', title: 'Рыбная лавка', text: 'Рыба теряет свежесть. Ставь к самой пасти.', building: 'fishery', scene: 'fish-fades-along-the-road' },
  { id: 'oven', title: 'Печь', text: 'Каждый ход греет всё, что рядом.', building: 'oven', scene: 'oven-warms-around' },
  { id: 'order', title: 'Заказ', text: 'Подай это блюдо до привала и получи подарок.', scene: 'order-becomes-a-gift' },
  { id: 'cellar', title: 'Погреб', text: 'Каждый ход прибавляет сыру и рыбе рядом.', building: 'cellar', scene: 'cellar-helps-cheese-and-fish' },
  { id: 'smokehouse', title: 'Коптильня', text: 'Сразу прибавляет мясу и рыбе рядом.', building: 'smokehouse', scene: 'smoke-hits-at-once' },
  // забег 3
  { id: 'plots', title: 'Два участка', text: 'В квартале два участка, за ход две постройки.', scene: 'two-plots-two-builds' },
  { id: 'milk', title: 'Молочная ферма', text: 'Её съедят, и следующий квартал станет сытнее.', building: 'dairy', scene: 'milk-goes-to-the-next-plot' },
  { id: 'crumbs', title: 'Крошки', text: 'Потрать две крошки и обнови подносы.', scene: 'crumbs-refresh-trays' },
  { id: 'onion', title: 'Луковый огород', text: 'Лук превращает простое блюдо в большое.', building: 'onions', scene: 'onion-joins-a-dish' },
  { id: 'mill', title: 'Мельница', text: 'Помогает каждой пекарне города.', building: 'mill', scene: 'mill-helps-all-bakeries' },
]
