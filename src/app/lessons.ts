// Сценарий подсказок: на каждый ход первого забега, что светится и какая фраза. Он же описан в docs/GDD.md, раздел 13.
import type { State } from '../core/types.ts'
import type { Step } from '../ui/guide.ts'
import type { Place } from '../ui/place.ts'

export interface Spots { tray(i: number): Place | null; sign(i: number): Place | null; bell(): Place | null; belly(): Place | null; hand(): boolean; order(): Place | null; free(): boolean }
/** Подсказки этого хода. Показанные не вернутся, поэтому звать можно каждый ход. */
export function hintsFor(s: State, at: Spots): Step[] {
  const id = `${s.run}.${s.round + 1}.${s.turn + 1}`, step = (n: string, text: string, where: () => Place | null, until?: string): Step => ({ id: `${id}.${n}`, text, at: where, until })
  const empty = (f: () => Place | null) => () => (at.hand() ? null : f()), held = (f: () => Place | null) => () => (at.hand() ? f() : null)
  switch (id) {
    case '1.1.1': return [step('ring', 'Обжора проголодался. Позвони к обеду.', at.bell, 'ring')]
    case '1.1.2': return [step('take', 'Диких яблок ему мало. Возьми мясную лавку.', empty(() => at.tray(0)), 'grab'), step('put', 'Поставь её у пасти: этот квартал он съест сейчас.', held(() => at.sign(0)), 'placed'), step('ring', 'Теперь хватит одного квартала. Звони.', at.bell, 'ring')]
    case '1.1.3': return [step('teeth', 'Белые зубы показывают, что он съест. Накорми его снова.', empty(() => at.tray(0)), 'grab'), step('where', 'Поставь лавку туда, где она нужна сейчас.', held(() => at.sign(1)), 'placed')]
    case '1.2.1': return [step('look', 'Возьми пекарню и посмотри, где у неё число больше.', empty(() => at.tray(0)), 'grab'), step('put', 'Вопрос означает новое блюдо. Ставь сюда.', held(() => at.sign(0)), 'placed'), step('ring', 'Звони: узнаем, что получилось.', at.bell, 'ring')]
    case '1.2.2': return [step('two', 'Теперь зданий два. Бери то, у которого число больше.', empty(() => at.tray(0)), 'grab'), step('glow', 'Жёлтым светятся кварталы, где выйдет блюдо.', held(() => at.sign(1)), 'placed')]
    case '1.2.3': return [step('sum', 'Наведи мышь на табличку: она покажет счёт.', empty(() => at.sign(0)), 'grab')]
    case '1.3.1': return [step('far', 'Чем дальше от пасти, тем больше у сыра времени.', held(() => at.sign(4)), 'placed')]
    case '1.3.2': return [step('feed', 'Сыр зреет сам. Сейчас накорми зверя.', empty(() => at.tray(0)), 'grab')]
    case '1.4.1': return [step('up', 'Зелёным светится дом, который можно улучшить.', held(() => at.sign(2)), 'placed')]
    case '1.4.4': return [step('last', 'Последний обед, и повозка у ворот.', empty(() => at.tray(0)), 'grab')]
    case '2.1.2': return [step('luck', 'Теперь на подносах каждый раз разные здания.', empty(() => at.tray(1)), 'grab')]
    case '2.2.1': return [step('safe', 'Зверь наелся из котла. Этот обед безопасен: строй на потом.', empty(at.belly))]
    case '2.3.1': return [step('order', 'Собери это блюдо так, чтобы его съели до привала.', empty(at.order))]
    default: return []
  }
}
