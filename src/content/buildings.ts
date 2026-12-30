import type { Building } from '../core/types.ts'

/**
 * Здания забегов 1–3. does и place читает игрок, best пишем для себя: в каком случае здание лучшее.
 * Числа подобраны ботами. Поменял одно, прогони node tools/lessons.ts и node tools/bots.ts 2 all 100, цели лежат в docs/BALANCE.md.
 */
export const BUILDINGS: Building[] = [
  // забег 1
  { id: 'bakery', name: 'Пекарня', product: 'bread', satiety: 5, effects: [],
    does: 'Хлеб подходит почти ко всему.', place: 'К яблоне.',
    best: 'Нужно хоть какое-то блюдо прямо сейчас: у хлеба больше всего пар.' },
  { id: 'butcher', name: 'Мясная лавка', product: 'meat', satiety: 7, effects: [],
    does: 'Мясо сытное даже без блюда.', place: 'К грибам.',
    best: 'Надо закрыть голодный обед, а пары под рукой нет. С грибами и картофелем бьёт хлеб.' },
  { id: 'cheesery', name: 'Сыроварня', product: 'cheese', satiety: 1,
    effects: [{ when: 'turn', who: 'self', give: { satiety: 2 } }],
    does: 'Сначала 1 сытость, потом +2 каждый ход.', place: 'Подальше от пасти.',
    best: 'Ближние обеды накормлены, есть время ждать: за пять ходов порция вырастает с 1 до 11.' },
  // забег 2
  { id: 'fishery', name: 'Рыбная лавка', product: 'fish', satiety: 12, min: 3,
    effects: [{ when: 'turn', who: 'self', give: { satiety: -3 } }],
    does: 'Сразу 12 сытости, потом −3 каждый ход, минимум 3.', place: 'К самой пасти.',
    best: 'Ближний квартал пуст, а обед уже сейчас: сытнее первого хода нет ничего.' },
  { id: 'oven', name: 'Печь', satiety: 0,
    effects: [{ when: 'turn', who: 'around', only: { wild: true }, give: { satiety: 2 } }],
    does: 'Каждый ход +2 всему, что растёт рядом.', place: 'Рядом с блюдами: они удвоят прибавку.',
    best: 'По обе стороны стоят блюда: дикий продукт растёт и умножается вместе с ними. Две печи рядом не складываются, их ставят через два квартала.' },
  { id: 'cellar', name: 'Погреб', satiety: 0,
    effects: [{ when: 'turn', who: 'around', only: { products: ['cheese', 'fish'] }, give: { satiety: 5 } }],
    does: 'Каждый ход +5 сыру и рыбе рядом.', place: 'Рядом с сыроварней.',
    best: 'Рядом два сыра: каждый растёт на 7 за ход. Рыба с ним перестаёт портиться.' },
  { id: 'smokehouse', name: 'Коптильня', satiety: 0,
    effects: [{ when: 'build', who: 'around', only: { products: ['meat', 'fish'] }, give: { satiety: 15 } }],
    does: 'Мясо и рыба рядом сытнее на 15.', place: 'Рядом с мясом или рыбой.',
    best: 'Обед близко: прибавка приходит сразу, и тем, кто встанет рядом потом, тоже.' },
  // забег 3
  { id: 'dairy', name: 'Молочная ферма', product: 'milk', satiety: 3,
    effects: [{ when: 'eaten', who: 'next', only: { wild: true }, give: { satiety: 5 } }],
    does: 'Когда её съедят, +5 тому, что растёт в следующем квартале.', place: 'Перед самым сытным блюдом.',
    best: 'За ней стоит блюдо ×4: пять превращаются в двадцать.' },
  { id: 'onions', name: 'Луковый огород', product: 'onion', satiety: 3, effects: [],
    does: 'Делает из блюда с картофелем большое.', place: 'К картофелю, где уже есть блюдо.',
    best: 'В квартале готово блюдо с картофелем: лук третьим делает из ×2 сразу ×4.' },
  { id: 'mill', name: 'Мельница', satiety: 0,
    effects: [{ when: 'turn', who: 'city', only: { products: ['bread'] }, give: { satiety: 3 } }],
    does: 'Каждый ход +3 каждой пекарне города.', place: 'Куда угодно: она помогает всему городу.',
    best: 'На ленте три пекарни и больше, а до ворот ещё несколько ходов.' },
]
