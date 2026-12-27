// Картинки блюд, продуктов, приборов и значков. Все лежат на одном листе public/ui/food.webp, его собирает tools/pictures.py.
import { h } from './dom.ts'

// лист: порядок клеток пишет tools/pictures.py, руками не править
const COLS = 8
const SHEET = `
charlotte stroganoff julienne fishchips roast pirozhki gingerbread honeycheese
cheesecake berrycream pizza frenchmeat mushroomsoup ukha vareniki goulash
ribs medovik strawberrycake fritters unknown apple ash berry
bread cheese cloche clocheBad clocheNow cloth crumbs fire
fish gate gift grater honey ice leg meat
milk mushroom onion plate potato salt spoon wild`.trim().split(/\s+/)
// конец листа

const ROWS = Math.ceil(SHEET.length / COLS), FILE = './ui/food.webp', UNKNOWN = 'unknown'
/** Все имена листа: блюда, продукты, приборы, «wild» для всего, что растёт рядом, крошки, подарок и значки. */
export const PICTURES: readonly string[] = SHEET

/** Где на листе лежит картинка. Проценты считаются от лишнего места, поэтому делим на число клеток без одной. */
export function spot(id: string): { x: number; y: number } {
  const at = Math.max(SHEET.indexOf(id), 0), i = SHEET[at] === id ? at : SHEET.indexOf(UNKNOWN)
  return { x: ((i % COLS) / (COLS - 1)) * 100, y: (Math.floor(i / COLS) / (ROWS - 1)) * 100 }
}

const CSS = `
.food-pic{display:inline-block;flex:none;width:1em;height:1em;vertical-align:-.16em;background:url(${FILE}) 0 0/${COLS * 100}% ${ROWS * 100}% no-repeat}
.food-pic.shut{filter:brightness(0) blur(.035em);opacity:.42}`
let styled = false
function style() { if (styled) return; styled = true; document.head.append(h('style', null, CSS)) }

/** Картинка блюда, продукта или прибора. Размер задаёт размер шрифта, как у значков: 1em на 1em. Неизвестный ключ даёт закрытое блюдо. С классом shut это тёмный размытый силуэт для закрытой страницы книги. */
export function food(id: string): HTMLElement {
  style()
  const { x, y } = spot(id)
  return h('span', { class: 'food-pic', 'aria-hidden': 'true', style: { 'background-position': `${x}% ${y}%` } })
}

let sheet: HTMLImageElement | undefined, loading: Promise<void> | undefined
/** Лист уже в памяти. Зовём до первого экрана: пустоты вместо картинки не бывает. */
export function foodReady(): Promise<void> {
  if (loading) return loading
  sheet = new Image(); sheet.src = FILE
  // Картинку держим в переменной, чтобы браузер не выгрузил лист. Не загрузилась: игра идёт дальше, а следующий вызов попробует снова.
  return loading = sheet.decode().catch(() => { loading = undefined })
}
