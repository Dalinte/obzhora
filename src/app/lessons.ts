// Сценарий подсказок: на каждый ход первого забега, что светится и какая фраза. Он же описан в docs/GDD.md, раздел 13.
import { forecast, lastTurn } from '../core/game.ts'
import type { State } from '../core/types.ts'
import type { Step } from '../ui/guide.ts'
import type { Place } from '../ui/place.ts'

type At = () => Place | null
/** Места, о которых говорят подсказки. Подносы, живот и заказ видны, пока рука пуста; кварталы, пока в ней дом. */
export interface Spots {
  tray(i: number): At
  trays: At
  /** Квартал с табличкой, считая от пасти. */
  block(i: number): At
  row: At
  /** Первый квартал, где выйдет блюдо. */
  good: At
  /** Первый дом, который можно улучшить. */
  better: At
  /** Первый квартал, где выйдет блюдо из трёх продуктов. */
  grand: At
  /** Поднос со зданием, которое хватает крошек взять сверх обычного. */
  price: At
  /** Кнопка поваренной книги. */
  book: At
  /** Первый квартал, где прибавка достаётся не только ему. */
  wide: At
  /** Первый квартал, до которого зверь в этом раунде уже не дойдёт. */
  gray: At
  /** Табличка, под которой есть что складывать. */
  sum: At
  bell: At
  /** Звонок, когда ставить уже незачем: последний ход, еды хватает. */
  enough: At
  /** Свиток, на котором есть красный колпак, пока здание в руке. */
  domes: At
  /** Вся лента, пока рука пуста. */
  city: At
  /** Кварталы в зубах. */
  bites: At
  /** Сыр, который уже стоит на улице. */
  cheese: At
  belly: At
  order: At
}
// Над подносами места на одну строку, поэтому фразы о них короче тридцати знаков: иначе листок закроет кварталы.
/** Подсказки этого хода: несколько рассказов, внутри рассказа шаги идут по очереди. Показанные не вернутся, поэтому звать можно каждый ход. */
export function hintsFor(s: State, at: Spots): Step[][] {
  // Последний ход учебного раунда: дальние кварталы посерели. Об этом говорим после стройки, под остальными рассказами.
  const gray: Step[] = s.run === 1 && lastTurn(s) ? [{ id: 'gray', text: 'До серых кварталов зверь в этом раунде не дойдёт.', at: at.gray, until: 'ring' }] : []
  return [gray, ...tales(s, at)]
}
function tales(s: State, at: Spots): Step[][] {
  const id = `${s.run}.${s.round + 1}.${s.turn + 1}`, step = (n: string, text: string, where: At, until?: string): Step => ({ id: `${id}.${n}`, text, at: where, until })
  // Счёт под табличкой объясняем в первый же ход, когда на ленте есть блюдо.
  const sum: Step[] = s.run === 1 && s.round > 0 ? [{ id: 'sum', text: 'Наведи мышь на табличку: она покажет счёт.', at: at.sum, until: 'sum' }] : []
  if (s.run === 1 && s.round > 0 && s.round < 3) sum.push({ id: 'enough', text: 'Последний ход раунда, и еды хватает. Звони.', at: at.enough, until: 'ring' })
  // Третий город: блюдо из трёх продуктов и покупку за крошки показываем, когда они впервые возможны. Каждая ждёт своего дела, чужая постройка её не закроет.
  const feasts: Step[][] = s.run === 3 ? [[{ id: 'grand', text: 'Третий продукт сделает блюдо вчетверо сытнее.', at: at.grand, until: 'grand' }], [{ id: 'price', text: 'Это здание можно взять за крошки.', at: at.price, until: 'paid' }]] : []
  switch (id) {
    case '1.1.1': return [[step('ring', 'Обжора проголодался. Позвони к обеду.', at.bell, 'ring')]]
    case '1.1.2': return [[step('take', 'Яблок ему мало. Возьми лавку.', at.tray(0), 'grab'), step('put', 'Поставь её у пасти: этот квартал он съест сейчас.', at.block(0), 'placed'), step('ring', 'Теперь хватит одного квартала. Звони.', at.bell, 'ring')]]
    case '1.1.3': return [[step('teeth', 'Зубы показывают, что он съест.', at.bites, 'grab'), step('where', 'Выбери место сам. Чем меньше зубов, тем длиннее город.', at.row, 'placed')]]
    case '1.2.1': return [[step('look', 'Возьми пекарню и сравни числа.', at.tray(0), 'grab'), step('put', 'Вопрос означает новое блюдо. Ставь сюда.', at.good, 'placed'), step('ring', 'Звони: узнаем, что получилось.', at.bell, 'ring')]]
    case '1.2.2': return [[step('two', 'Можно взять одно здание.', at.trays, 'grab'), step('glow', 'Жёлтым светятся кварталы, где выйдет блюдо.', at.good, 'placed'), ...sum]]
    case '1.3.1': return [[step('far', 'Чем дальше от пасти, тем больше у сыра времени.', at.block(4), 'placed')]]
    case '1.3.2': {
      // Два числа на табличке называем прямо, на том сыре, который игрок поставил сам.
      const p = forecast(s).plates.find((x) => x.now !== x.satiety)
      return [[step('ripe', p ? `Сыр растёт сам: сейчас ${p.now}, к своему обеду станет ${p.satiety}.` : 'Сыр подрос сам. Пусть растёт дальше.', at.cheese, 'grab'), step('wide', 'Это прибавка всему городу. Наведи и посмотри, кому она достанется.', at.wide, 'placed'), ...sum]]
    }
    case '1.4.1': return [[step('up', 'Зелёное здание можно улучшить.', at.better, 'placed')]]
    case '1.4.4': return [[step('last', 'Последний ход, и повозка у ворот. Звони.', at.enough, 'ring')]]
    case '2.1.1': return [[step('stay', 'Теперь город и запас в животе остаются с тобой до ворот.', at.city)]]
    case '2.1.2': return [[step('luck', 'Наведи мышь и сравни здания.', at.trays, 'grab'), step('domes', 'Веди мышь над кварталами: колпаки покажут, что изменится.', at.domes, 'placed')]]
    case '2.2.1': return [[step('safe', 'Зверь сыт и съест один квартал. Строй на потом.', at.bites, 'grab')]]
    case '2.3.1': return [[step('order', 'Собери это блюдо так, чтобы его съели до привала.', at.order, 'grab')]]
    case '3.1.1': return [[step('two', 'За ход ставь два здания.', at.trays, 'placed'), step('more', 'Возьми и второе здание.', at.trays, 'placed')]]
    case '3.1.2': return [[step('book', 'В книге видно, из чего складываются большие блюда.', at.book, 'book')], ...feasts]
    default: return s.run === 3 ? feasts : [sum]
  }
}
