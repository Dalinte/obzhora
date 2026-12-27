import type { News } from '../core/types.ts'

/** Карточки «Новое». Одна новинка на раунд, каждую игрок видит один раз. text говорит, что делает, до восьми слов; куда ставить, берётся из place здания. */
export const NEWS: News[] = [
  // забег 1
  { id: 'goal', title: 'Доведи повозку до ворот', text: 'Корми зверя: сытый он не догонит повозку.', scene: 'stuck-in-the-gates-or-at-the-wagon' },
  { id: 'dish', title: 'Блюдо', text: 'Продукты сложились в блюдо: сытости вдвое больше.', scene: 'two-products-make-a-dish', size: 2 },
  { id: 'cheese', title: 'Сыроварня', text: 'Сыр зреет: +2 каждый ход.', building: 'cheesery', scene: 'cheese-ripens-along-the-road' },
  { id: 'upgrade', title: 'Улучшение', text: 'Поставь такое же здание поверх старого.', scene: 'same-house-stacks' },
  // забег 2
  { id: 'fish', title: 'Рыбная лавка', text: 'Рыба теряет свежесть: −3 каждый ход.', building: 'fishery', scene: 'fish-fades-along-the-road' },
  { id: 'hungry', title: 'Голодный ход', text: 'Число показывает, сколько кварталов он тогда съест.', place: 'Туда, где красный колпак сменится серым.', scene: 'red-cloche-means-two-blocks' },
  { id: 'oven', title: 'Печь', text: 'Каждый ход +2 диким продуктам рядом.', building: 'oven', scene: 'oven-warms-around' },
  { id: 'order', title: 'Заказ', text: 'Подай это блюдо до привала и получи подарок.', scene: 'order-becomes-a-gift' },
  { id: 'cellar', title: 'Погреб', text: 'Каждый ход +5 сыру и рыбе рядом.', building: 'cellar', scene: 'cellar-helps-cheese-and-fish' },
  { id: 'smokehouse', title: 'Коптильня', text: 'Сразу +15 мясу и рыбе рядом.', building: 'smokehouse', scene: 'smoke-hits-at-once' },
  // забег 3
  { id: 'plots', title: 'Два участка', text: 'В квартале два участка, за ход две постройки.', scene: 'two-plots-two-builds' },
  { id: 'milk', title: 'Молочная ферма', text: 'Съедена: +5 дикому продукту следующего квартала.', building: 'dairy', scene: 'milk-goes-to-the-next-plot' },
  { id: 'crumbs', title: 'Крошки', text: 'Потрать две крошки и обнови подносы.', scene: 'crumbs-refresh-trays' },
  { id: 'onion', title: 'Луковый огород', text: 'Лук превращает простое блюдо в большое.', building: 'onions', scene: 'onion-joins-a-dish' },
  { id: 'mill', title: 'Мельница', text: 'Каждый ход +3 каждой пекарне города.', building: 'mill', scene: 'mill-helps-all-bakeries' },
]
