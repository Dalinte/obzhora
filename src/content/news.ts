import type { News } from '../core/types.ts'

/** Карточки «Новое». Одна новинка на раунд, каждую игрок видит один раз. text говорит, что делает, до восьми слов; куда ставить, берётся из place здания. */
export const NEWS: News[] = [
  // забег 1
  { id: 'goal', title: 'Доведи повозку до ворот', text: 'Корми зверя: сытый он не догонит повозку.', scene: 'stuck-in-the-gates-or-at-the-wagon' },
  { id: 'dish', title: 'Блюдо', text: 'Продукты сложились в блюдо: сытости вдвое больше.', scene: 'two-products-make-a-dish', size: 2 },
  { id: 'cheese', title: 'Сыроварня', text: 'Сначала 1 сытость, потом +2 каждый ход.', building: 'cheesery', scene: 'cheese-ripens-along-the-road' },
  { id: 'upgrade', title: 'Улучшение', text: 'Поставь такое же здание поверх старого.', scene: 'same-house-stacks' },
  // забег 2
  { id: 'fish', title: 'Рыбная лавка', text: 'Сразу 12 сытости, потом −3 каждый ход.', building: 'fishery', scene: 'fish-fades-along-the-road' },
  { id: 'hungry', title: 'Голодный ход', text: 'Красный колпак: если не строить, он съест столько кварталов.', scene: 'red-cloche-means-two-blocks' },
  { id: 'oven', title: 'Печь', text: 'Каждый ход +2 всему, что растёт рядом.', building: 'oven', scene: 'oven-warms-around' },
  { id: 'order', title: 'Заказ', text: 'Подай это блюдо до привала и получи подарок.', scene: 'order-becomes-a-gift' },
  { id: 'cellar', title: 'Погреб', text: 'Каждый ход +5 сыру и рыбе рядом.', building: 'cellar', scene: 'cellar-helps-cheese-and-fish' },
  { id: 'smokehouse', title: 'Коптильня', text: 'Сразу +15 мясу и рыбе, что уже стоят рядом.', building: 'smokehouse', scene: 'smoke-hits-at-once' },
  // забег 3
  { id: 'plots', title: 'Два участка', text: 'За ход два здания. Блюдо из трёх продуктов вчетверо сытнее.', scene: 'two-plots-two-builds' },
  { id: 'milk', title: 'Молочная ферма', text: 'Когда её съедят, следующий квартал получит +5.', building: 'dairy', scene: 'milk-goes-to-the-next-plot' },
  { id: 'crumbs', title: 'Крошки', text: 'За 2 крошки можно взять ещё одно здание.', scene: 'crumbs-buy-the-third-tray' },
  { id: 'onion', title: 'Луковый огород', text: 'Лук превращает простое блюдо в большое.', building: 'onions', scene: 'onion-joins-a-dish' },
  { id: 'mill', title: 'Мельница', text: 'Каждый ход +3 каждой пекарне города.', building: 'mill', scene: 'mill-helps-all-bakeries' },
]
