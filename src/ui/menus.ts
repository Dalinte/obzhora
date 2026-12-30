// Главное меню, пауза, настройки и выбор города.
import { set, settings, speedName, type Speed } from '../app/settings.ts'
import { h } from './dom.ts'
import { icon } from './icons.ts'
import { again, AGAIN, btn, CITY, main, paper } from './paper.ts'
import { tile, type Pics, type Tile } from './scenes.ts'
import type { Screens } from './screens.ts'
import { tip } from './tip.ts'

/** Место игрока в забеге: город, раунд, всего раундов. Всё с единицы. */
export interface Where { run: number; round: number; rounds: number }

/** Ползунок громкости: слышно сразу, пока его тянешь. Стрелки на клавиатуре двигают его тоже. */
function volume(key: 'music' | 'sfx', name: string, pic: 'music' | 'sound') {
  const fill = h('i'), input = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(settings[key] * 100), 'aria-label': name }), draw = () => fill.style.setProperty('--at', String(Number(input.value) / 100))
  input.addEventListener('input', () => { set({ [key]: Number(input.value) / 100 }); draw() }); draw()
  return h('label', { class: 'volume' }, icon(pic), h('b', null, name), h('span', { class: 'rail' }, fill, input))
}
/** Громкость, скорость и подсказки: одни и те же в паузе и в главном меню. */
function controls(): Node[] {
  const row = h('div', { class: 'row-btn small' }), toggle = (on: boolean, text: string, change: () => void) => h('button', { class: 'btn plain', type: 'button', 'aria-pressed': String(on), onclick: () => { change(); draw() } }, text)
  const draw = () => row.replaceChildren(...(settings.fast ? ([1, 2] as Speed[]).map((v) => toggle(settings.speed === v, `${speedName[v]} скорость`, () => set({ speed: v }))) : []), toggle(settings.hints, settings.hints ? 'Подсказки включены' : 'Подсказки выключены', () => set({ hints: !settings.hints })))
  draw(); return [h('div', { class: 'volumes' }, volume('music', 'Музыка', 'music'), volume('sfx', 'Звуки', 'sound')), row]
}
/** Клавиши перечислены только здесь: на кнопках их нет. */
const KEYS: readonly [string[], string][] = [[['1', '2', '3'], 'взять здание'], [['←', '→', 'Enter'], 'выбрать квартал и поставить'], [['Пробел'], 'позвонить к обеду, закрыть карточку'], [['Backspace'], 'вернуть здание на поднос'], [['Esc'], 'отпустить здание, открыть паузу']]
const keys = () => h('div', { class: 'keys' }, KEYS.map(([k, what]) => [h('span', null, k.map((x) => h('kbd', null, x))), h('span', null, what)]))
const keysScreen = (screens: Screens) => { const el = paper(h('h2', null, 'Клавиши'), keys(), h('div', { class: 'row-btn' }, btn('Закрыть', () => screens.close(el), true))); screens.show(el) }
/** Настройки из главного меню: города под ними нет, начинать заново нечего. */
export function settingsScreen(screens: Screens) {
  const el = paper(h('h2', null, 'Настройки'), ...controls(), keys(), h('div', { class: 'row-btn' }, btn('Закрыть', () => screens.close(el), true))); screens.show(el)
}

/** round, city: начать заново; null, если нечего. at: нынешний раунд и сколько их всего. */
export function pauseScreen(screens: Screens, o: { round: (() => void) | null; city: (() => void) | null; at: [number, number]; home: () => void }) {
  const leave = (go: () => void) => () => { screens.clear(); go() }
  // Пройденные раунды жалко потерять из-за промаха мышью: про них спрашиваем.
  const ask = (go: () => void) => () => {
    const el = paper(h('h2', null, `${AGAIN.city}?`), h('p', null, `Сейчас идёт раунд ${o.at[0]} из ${o.at[1]}. Всё построенное пропадёт.`), h('div', { class: 'row-btn' }, again('city', 1, leave(go)), btn('Вернуться', () => screens.close(el), true)))
    screens.show(el)
  }
  const el = paper(h('h2', null, 'Пауза'), main('Продолжить', () => screens.close(el)),
    h('div', { class: 'row-btn small' }, again('round', o.at[0], o.round && leave(o.round)), again('city', 1, o.city && (o.at[0] > 1 ? ask(o.city) : leave(o.city)))),
    ...controls(), h('div', { class: 'row-btn small' }, btn('Клавиши', () => keysScreen(screens), true), btn('Главное меню', leave(o.home), true)))
  el.classList.add('pause'); screens.show(el)
}

/** at: город, к которому вернёт «Продолжить», round 0: он ещё не начат. null: игрок здесь впервые. fresh: новая игра, null, пока играть заново нечего. */
export function homeScreen(screens: Screens, o: { at: Where | null; go: () => void; fresh: (() => void) | null }) {
  const go = () => o.go(), at = o.at, gear = h('button', { class: 'round', type: 'button', 'aria-label': 'Настройки', 'data-tip': 'left', onclick: () => settingsScreen(screens) }, icon('gear')); tip(gear, () => ({ title: 'Настройки' }))
  screens.show(h('div', { class: 'menu' }, h('h1', null, 'Обжора'), h('p', null, 'Он съест твой город. Приготовь его повкуснее.'),
    h('div', { class: 'menu-btns' }, h('button', { class: 'btn main', type: 'button', onclick: go }, at ? 'Продолжить' : 'Играть', at && h('small', null, `${CITY[at.run - 1]} город${at.round ? `, раунд ${at.round}` : ''}`)), o.fresh && h('button', { class: 'btn gold', type: 'button', onclick: o.fresh }, icon('wagon'), 'Новая игра')),
    gear), { closable: false, enter: go })
}

/** Чем узнаётся город: два его квартала. */
const FACE: Tile[][] = [[{ wild: 'apple', house: 'bakery' }, { wild: 'mushroom', house: 'butcher' }], [{ wild: 'potato', house: 'fishery' }, { wild: 'honey', house: 'oven' }], [{ wild: 'mushroom', house: 'bakery', more: 'cheesery' }, { wild: 'potato', house: 'smokehouse', more: 'fishery' }]]
/** Новая игра. open: сколько городов открыто, done: сколько пройдено, now: начатый город, он пропадёт. */
export function cityScreen(screens: Screens, pics: Pics, o: { open: number; done: number; now: Where | null; pick: (run: number) => void }) {
  const card = (run: number) => h('button', { class: 'citycard', type: 'button', onclick: () => { screens.clear(); o.pick(run) } }, h('span', { class: 'view' }, FACE[run - 1]!.map((t) => tile(pics, t))), h('b', null, `${CITY[run - 1]} город`), h('small', null, run === 1 ? 'Обучение' : run > o.done ? 'Ещё не пройден' : 'Каждый раз новый'), run <= o.done && h('em', { class: 'stamp' }, 'Пройдено'))
  const el = paper(h('h2', null, 'Выбери город'), h('div', { class: 'cities' }, Array.from({ length: o.open }, (_, i) => card(i + 1))),
    o.now && h('p', null, `Начатый город пропадёт: ${CITY[o.now.run - 1]!.toLowerCase()}, раунд ${o.now.round} из ${o.now.rounds}.`), h('div', { class: 'row-btn' }, btn('Вернуться', () => screens.close(el), true)))
  screens.show(el)
}
