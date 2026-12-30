// Контракт ядра «Обжоры». Правила словами лежат в docs/GDD.md, содержимое в src/content.
// Здесь только типы: ни картинки, ни звука, ни правил. Ядро отдаёт чистые функции:
//   startRun(id, seed, known)  → Result      новый забег и его первые события
//   apply(state, command)      → Result      новое состояние и журнал событий
//   forecast(state)            → Forecast    что будет, если позвонить прямо сейчас
//   hints(state, tray)         → Hint[]      что даст здание с подноса на каждом участке
// Одно зерно и одинаковые команды дают одинаковый забег. Все числа целые.
import type { RngState } from './rng.ts'

// ───────── Ключи ─────────

export type ProductId = string
export type BuildingId = string
export type DishId = string
export type ToolId = string
export type BeastId = string
export type TasteId = string
export type NewsId = string
/** Номер квартала или дома внутри забега. Не повторяется: сцена находит по нему свою модель. */
export type Uid = number

// ───────── Кирпичики эффектов ─────────
// Здание, прибор и вкус зверя описываются одинаково: когда, на кого, кого выбрать, что дать.

/** Когда срабатывает. У каждого случая свой значок на карточке. */
export type When =
  | 'build'   // один раз, когда дом поставили; улучшение запускает эффект ещё раз
  | 'turn'    // каждый ход после обеда, пока дом стоит. Помощь одинаковых домов одному кварталу не складывается, действует самая сильная
  | 'eaten'   // когда квартал съели
  | 'always'  // действует, пока дом стоит или прибор висит на повозке
  | 'dish'    // когда зверь съел блюдо, подходящее под only (приборы и вкусы зверя)
/** На кого действует. Ровно эти кварталы светятся на поле. */
export type Who =
  | 'self'    // на сам дом
  | 'block'   // на свой квартал
  | 'around'  // на свой квартал и два соседних
  | 'next'    // на следующий квартал, ближе к повозке
  | 'city'    // на всю ленту
  | 'beast'   // на зверя
/** Кого выбрать из них. Условия складываются. Эффект на сытость всегда называет продукты, дикие продукты или сам дом. */
export interface Only {
  products?: ProductId[]  // дома с этими продуктами
  wild?: true             // дикие продукты: они есть в каждом квартале
  size?: number           // кварталы, где вышло блюдо из стольких продуктов или больше
  course?: Course         // блюда этого вида
  taste?: TasteId         // блюда этого вкуса
}
/** Что даёт. Уровень дома умножает число: ×2, ×3. Эффект build не умножается, он просто срабатывает ещё раз. */
export type Give =
  | { satiety: number }                      // сытость выбранным продуктам: на поле растёт число над ними
  | { flat: number }                         // сытость поверх блюда, уже после множителя
  | { mult: number }                         // прибавка к множителю блюда
  | { product: ProductId; satiety: number }  // кладёт в квартал ещё один продукт
  | { crumbs: number }                       // крошки игроку
  | { sleep: number }                        // зверь проспит столько обедов
export interface Effect { when: When; who: Who; only?: Only; give: Give }

// ───────── Содержимое ─────────

export interface Product {
  id: ProductId
  name: string            // «Хлеб»
  wild?: { name: string } // растёт на земле сам: «Яблоня»
}
export interface Building {
  id: BuildingId
  name: string
  product?: ProductId     // у помощника продукта нет
  satiety: number         // порция сразу после постройки
  min?: number            // ниже этого порция не падает
  effects: Effect[]
  does: string            // карточка: что делает, одна строка
  place: string           // карточка: куда ставить, продолжает эти два слова
  best: string            // для нас: в каком случае оно лучшее
  plots?: 'all'           // занимает весь квартал (банкет)
}
/** Вид подачи. Понадобится обеду из трёх блюд, забег 4. */
export type Course = 'starter' | 'main' | 'dessert'
export interface Dish {
  id: DishId
  name: string
  needs: ProductId[]      // от двух до четырёх продуктов, дикий среди них или нет
  mult: number            // 2 продукта ×2, 3 продукта ×4, 4 продукта ×8
  course: Course
  taste?: TasteId
}
/** Прибор висит на повозке до конца забега. */
export interface Tool {
  id: ToolId
  name: string
  does: string
  effects: Effect[]
  rules?: Partial<Rules>  // прибавки к числам забега
}
/** Как зверь выбирает следующий квартал. Сейчас есть только tail. */
export type BiteRule =
  | 'tail'   // последний, у самой пасти
  | 'heads'  // две головы, у каждой своя сторона улицы (Block.lane)
  | 'mound'  // тот, где заранее показался холмик (BeastState.mark)
  | 'best'   // самый сытный из трёх последних
  | 'ring'   // лента замкнута вокруг озера
export interface Beast { id: BeastId; name: string; bite: BiteRule; tastes: TasteId[] }
/** Ступень перемены зверя, забег 5. Меняется только к лучшему для игрока. */
export interface TasteStep { taste: TasteId; level: number; points: number; name: string; does: string; effects: Effect[] }

// ───────── Забег ─────────

/** Числа забега. Приборы, звери и ступени сложности прибавляют к ним свои. */
export interface Rules {
  length: number          // до скольких кварталов лента вытягивается на привале
  plots: number           // участков в квартале
  trays: number           // подносов
  builds: number          // построек за ход
  first?: number          // на сколько построек больше в первый ход раунда
  levels: number          // максимум улучшения
  wild: number            // сытость дикого продукта
  crumbs: number          // крошек за съеденное блюдо
  extra: number           // цена лишней постройки в крошках: когда обычные кончились, оставшееся на подносах здание тоже можно взять
  move: number            // цена перестановки дома в крошках
  gifts: number           // из скольких приборов выбирают подарок
}
/** Системы открываются по одной. Закрытой системы на экране нет: ни места, ни значка. */
export type System = 'upgrade' | 'order' | 'crumbs' | 'move' | 'menu' | 'tastes' | 'roads'
export interface Land { wild: ProductId; house?: BuildingId }
export interface TurnDef {
  trays?: BuildingId[]    // подносы заданы; пустой список означает, что в этот ход не строят
  with?: BuildingId       // подносы из мешка, но это здание среди них точно есть
  only?: number           // учебный ход: ставить можно только в этот квартал, счёт от пасти с нуля
  land?: Land             // что откроется после хода; не задано, значит из мешка
  news?: NewsId           // карточка «Новое» перед ходом
}
export interface RoundDef {
  start?: Land[]          // раунд идёт по новой дороге: лента задана от пасти к повозке, старая остаётся за воротами
  hunger: number
  turns: TurnDef[]        // сколько записей, столько ходов
  open?: System[]         // что открывается с этого раунда
  add?: Record<BuildingId, number>  // что добавляется в мешок зданий с этого раунда
  order?: true            // зверь закажет блюдо
  crumbs?: number         // сколько крошек дать в начале раунда, чтобы новую валюту сразу было на что потратить
}
export interface Run {
  id: number
  beast: BeastId
  rules: Rules
  land: Record<ProductId, number>   // мешок земли: продукт и сколько его в мешке
  bag: Record<BuildingId, number>   // мешок зданий
  tools: ToolId[]         // какие приборы могут достаться в подарок
  rounds: RoundDef[]      // у первого раунда start есть всегда
}
/** Карточка «Новое». Каждую игрок видит один раз. */
export interface News {
  id: NewsId
  title: string
  text: string            // что делает, одна фраза до восьми слов
  building?: BuildingId   // показать это здание; «Куда ставить» берётся из его place, эти участки светятся
  place?: string          // «Куда ставить» для новинки без здания
  scene: string           // какая живая сценка идёт на карточке
  size?: number           // показать не перед ходом, а когда впервые выйдет блюдо из стольких продуктов
}

// ───────── Состояние ─────────

export interface Portion { product: ProductId; satiety: number }
export interface House {
  id: Uid
  kind: BuildingId
  level: number           // с единицы
  satiety: number         // порция сейчас, уже со всеми прибавками
  stood: number           // сколько ходов простоял
}
export interface Block {
  id: Uid
  wild: Portion           // дикий продукт есть всегда, на него ложатся прибавки печи и фермы
  plots: (House | null)[] // участки слева направо
  extra: Portion[]        // продукты, которые положили соседи
  mult: number            // прибавка к множителю, полученная от других
  lane: number            // сторона улицы, у обычного зверя всегда 0
}
export interface BeastState {
  id: BeastId
  belly: number           // сытость, которая уже лежит в животе
  hunger: number          // сколько нужно на каждый обед этого раунда
  sleep: number           // сколько обедов ещё проспит
  tastes: Record<TasteId, number>  // очки вкусов
  menu: Course[]          // что подряд подано из обеда в три блюда
  mark: Uid | null        // квартал, который зверь наметил заранее
}
export type Phase =
  | 'build'  // стройка, ждём игрока
  | 'gift'   // заказ подан, ждём выбор подарка
  | 'camp'   // привал или ворота, ждём «В путь»
  | 'lost'   // голодный зверь дошёл до повозки
  | 'won'    // зверь застрял в воротах
/** Отдельный поток случая на каждую цель: лишняя крошка не меняет будущую землю. */
export type Stream = 'trays' | 'land' | 'order' | 'gifts'
export interface State {
  v: 1
  run: number
  seed: string
  phase: Phase
  round: number           // с нуля
  turn: number            // ход внутри раунда, с нуля
  rules: Rules            // уже с прибавками приборов
  open: System[]
  blocks: Block[]         // от пасти к повозке
  beast: BeastState
  trays: (BuildingId | null)[]  // null означает, что здание с подноса уже взяли
  builds: number          // сколько построек осталось в этот ход
  crumbs: number
  tools: ToolId[]
  order: DishId | null    // заказанное блюдо, пока его не подали
  asked?: DishId[]        // что зверь уже заказывал в этом городе; в старых сохранениях поля нет
  served?: number         // сколько заказов подано в этом городе; в старых сохранениях поля нет
  again?: boolean         // город уже игран: начало случайное, а не учебное
  promised: BuildingId | null  // здание для заказа: точно окажется на подносе в первые два хода раунда
  gifts: ToolId[]         // из чего выбирать, пока phase равна 'gift'
  known: DishId[]         // открытые страницы: из профиля и из этого забега
  bags: { buildings: BuildingId[]; land: ProductId[]; tools: ToolId[] }
  rng: Record<Stream, RngState>
  nextId: Uid
}
/** Ход раунда: каким он был до стройки и каким игрок оставил его перед звонком. По ним игра находит ошибку урока. */
export interface Played { before: State; ready: State }
/** Отмена и повтор раунда возвращают прежнее состояние, ядро о них не знает. Звонок и новые подносы очищают undo. */
export interface RunSave {
  v: 1
  now: State
  undo: State[]
  starts: State[]                   // начало каждого раунда: сюда возвращает повтор, иногда не в последний, а туда, где ещё можно победить
  played: Played[]                  // все ходы забега, для совета после проигрыша
  dealt: (BuildingId | null)[]      // подносы в начале хода: пустой не спутать с закрытым
  pages: DishId[]                   // страницы, открытые в этом забеге
}
export interface Profile {
  v: 1
  run: number             // какой забег следующий
  pages: DishId[]         // раскрашенные страницы поваренной книги
  news: NewsId[]          // показанные карточки
  met: BuildingId[]       // здания, которые игрок уже видел
}

// ───────── Команды ─────────

export type Command =
  | { do: 'place'; tray: number; block: Uid; plot: number }  // поставить; на такое же здание означает улучшить
  | { do: 'ring' }                                           // позвонить к обеду
  | { do: 'gift'; pick: number }                             // взять подарок
  | { do: 'go'; road?: number }                              // уйти с привала; road выбирает дорогу на развилке
  | { do: 'move'; house: Uid; block: Uid; plot: number }     // переставить дом за крошки
/** Почему команда не прошла. Состояние при этом прежнее, журнал пуст. */
export type Refusal = 'phase' | 'locked' | 'emptyTray' | 'noBuilds' | 'taken' | 'maxLevel' | 'notHere' | 'noCrumbs'
export interface Result { state: State; events: Event[]; refusal?: Refusal }

// ───────── Журнал ─────────
// t: секунды от начала команды при обычной скорости, числа лежат в src/core/pace.ts. Быстрая скорость делит время на всех сразу.
// События идут по возрастанию t и рассказывают всё: сцене не нужно ничего пересчитывать.

export type Source = { house: Uid } | { tool: ToolId } | { taste: TasteId }
/** Слагаемое квартала: дикий продукт или дом. У помощника продукта нет, в сумму он не входит. */
export interface Part { product: ProductId; house: Uid | null; satiety: number }
/** Счёт квартала: слагаемые, сумма, блюдо, множитель, прибавка поверх блюда и итог. */
export interface Count { parts: Part[]; sum: number; dish: DishId | null; mult: number; flat: number; satiety: number }

export type Event = { t: number } & (
  // стройка
  | { e: 'placed'; tray: number; block: Uid; plot: number; house: House }
  | { e: 'upgraded'; tray: number; block: Uid; house: House }
  | { e: 'moved'; house: Uid; block: Uid; plot: number; crumbs: number }
  // by прибавил сытость дому house, а без house дикому продукту квартала; now: сколько стало. Минус: рыба теряет свежесть
  | { e: 'gave'; by: Source; block: Uid; house: Uid | null; satiety: number; now: number }
  // обед: каждое слагаемое видно отдельно
  | { e: 'bell' }
  | { e: 'open'; block: Uid; pace: number }                  // раскрыл пасть, квартал дрожит; pace: доля обычного времени, второй укус того же обеда короче
  | { e: 'bite'; block: Uid; count: Count; chew: number }    // квартал во рту; chew: сколько секунд жевать до глотка
  | { e: 'part'; block: Uid; part: Part; sum: number }       // очередное слагаемое, сумма стала sum
  | { e: 'times'; block: Uid; dish: DishId; mult: number; sum: number }  // блюдо умножило сумму
  | { e: 'flat'; block: Uid; add: number; sum: number }      // прибавка поверх блюда
  | { e: 'fed'; block: Uid; satiety: number; belly: number } // глоток: число упало в живот
  | { e: 'page'; dish: DishId }                              // блюдо съедено впервые, страница раскрасилась
  | { e: 'crumbs'; add: number; crumbs: number }             // блюдо роняет крошки, лишняя постройка их тратит
  | { e: 'served'; dish: DishId }                            // подан заказ
  | { e: 'hungry'; need: number }                            // не наелся и тянется к следующему кварталу
  | { e: 'full'; belly: number }
  | { e: 'digested'; hunger: number; belly: number }
  | { e: 'gifts'; tools: ToolId[] }                          // дальше ждём команду gift
  | { e: 'gift'; tool: ToolId }
  // заказ последнего раунда: прибор уже не пригодится, поэтому жители сразу приносят ещё один обед
  | { e: 'treat'; satiety: number; belly: number }
  // дорога и привал
  | { e: 'road'; block: Block }
  // привал: новый голод, полный живот; anew: улица новая и blocks это вся лента, иначе blocks её дополняют
  | { e: 'camp'; hunger: number; belly: number; blocks: Block[]; anew: boolean }
  | { e: 'turn'; round: number; turn: number; trays: (BuildingId | null)[]; news?: NewsId }
  | { e: 'order'; dish: DishId }
  | { e: 'caught'; need: number }                            // проигрыш: столько сытости не хватило
  | { e: 'won' }
  // задел для забегов 4–6
  | { e: 'course'; course: Course; menu: Course[] }
  | { e: 'taste'; taste: TasteId; level: number }
  | { e: 'slept'; left: number }
  | { e: 'mark'; block: Uid }
)

// ───────── Прогноз ─────────
// Считает то же ядро, поэтому числа на экране не врут.

/** Табличка над кварталом: счёт на миг, когда до него дойдёт очередь. По наведению раскрываются слагаемые. */
export interface Plate extends Count {
  block: Uid
  dinners: number         // через сколько обедов: 0 означает этот
  now: number             // сколько квартал дал бы прямо сейчас: на табличке стоит «6 ▸ 30»
  never: boolean          // последний ход, и до этого квартала зверь уже не дойдёт
}
/** Как изменится число за ближайшую работу: стрелка рядом с ним. */
export interface Step { block: Uid; house: Uid | null; satiety: number }
export interface Forecast {
  bites: Uid[]            // кого съест в этот обед, по порядку: на них следы зубов
  belly: number           // сколько будет в животе сразу после обеда
  caught: boolean         // голодный зверь дойдёт до повозки
  plates: Plate[]
  steps: Step[]           // только те числа, которые изменятся
  ahead: number[]         // сколько кварталов съест в этот обед и в следующие до конца раунда, если больше не строить; 0 означает, что догонит повозку
}
export interface Hint {
  tray: number
  block: Uid
  plot: number
  gain: number            // на сколько больше сытости даст вся лента
  dish: DishId | null     // какое блюдо тут выйдет; его нет в known, значит на экране знак вопроса
  upgrade: boolean
  after: Forecast         // прогноз, если поставить: показываем, пока дом держат над участком
}
