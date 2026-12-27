import type { Course, Dish, ProductId } from '../core/types.ts'

/** Множитель зависит только от числа продуктов. Учить его не нужно: ×2, ×4, ×8. */
const dish = (id: string, name: string, course: Course, ...needs: ProductId[]): Dish => ({ id, name, needs, mult: 2 ** (needs.length - 1), course })

/** Порядок важен: при равном множителе и равном числе продуктов подаётся то блюдо, что стоит выше. */
export const DISHES: Dish[] = [
  // забег 1
  dish('charlotte', 'Шарлотка', 'dessert', 'apple', 'bread'),
  dish('stroganoff', 'Бефстроганов', 'main', 'mushroom', 'meat'),
  dish('julienne', 'Жюльен', 'starter', 'mushroom', 'cheese'),
  // забег 2
  dish('fishchips', 'Рыба с картошкой', 'main', 'potato', 'fish'),
  dish('roast', 'Жаркое', 'main', 'potato', 'meat'),
  dish('pirozhki', 'Пирожки с картошкой', 'starter', 'potato', 'bread'),
  dish('gingerbread', 'Пряник', 'dessert', 'honey', 'bread'),
  dish('honeycheese', 'Сыр с мёдом', 'starter', 'honey', 'cheese'),
  // забег 3
  dish('cheesecake', 'Чизкейк', 'dessert', 'berry', 'cheese'),
  dish('berrycream', 'Клубника со сливками', 'dessert', 'berry', 'milk'),
  dish('pizza', 'Пицца', 'main', 'mushroom', 'bread', 'cheese'),
  dish('frenchmeat', 'Мясо по-французски', 'main', 'mushroom', 'meat', 'cheese'),
  dish('mushroomsoup', 'Грибной суп', 'starter', 'mushroom', 'onion', 'milk'),
  dish('ukha', 'Уха', 'starter', 'potato', 'fish', 'onion'),
  dish('vareniki', 'Вареники', 'main', 'potato', 'bread', 'onion'),
  dish('goulash', 'Гуляш', 'main', 'potato', 'meat', 'onion'),
  dish('ribs', 'Рёбрышки в меду', 'main', 'honey', 'meat', 'onion'),
  dish('medovik', 'Медовик', 'dessert', 'honey', 'bread', 'milk'),
  dish('strawberrycake', 'Клубничный торт', 'dessert', 'berry', 'bread', 'milk'),
  dish('fritters', 'Оладьи с яблоками', 'dessert', 'apple', 'bread', 'milk'),
]
