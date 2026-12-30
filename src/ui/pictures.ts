// Картинки блюд, продуктов, приборов и значков. Все лежат на одном листе public/ui/food.webp, его собирает tools/pictures.py.
import { h } from './dom.ts'

// лист: порядок клеток пишет tools/pictures.py, руками не править
const COLS = 8
const SHEET = `
charlotte stroganoff julienne fishchips roast pirozhki gingerbread honeycheese
cheesecake berrycream pizza frenchmeat mushroomsoup ukha vareniki goulash
ribs medovik strawberrycake fritters unknown again apple ash
back berry book bread cheese cloche clocheBad clocheNow
cloth crumbs fast fire fish gate gear gift
grater honey hunger hungerPale ice leg lock meat
milk mushroom music no onion plate potato salt
slow sound spoon star upgrade wagon wild yes`.trim().split(/\s+/)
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
.prop{display:block;background:0 0/100% 100% no-repeat}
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

// предметы: размеры картинок и контур живота пишет tools/props.py, руками не править
export const PROPS = {'belly-stand': [612, 660], 'belly-glass': [612, 660], 'tray-open': [552, 549], 'tray-shut': [552, 549], button: [256, 262], 'bell-dome': [560, 552], 'bell-base': [560, 552], cloud: [398, 349], card: [306, 395], frame: [390, 232], label: [390, 191], tag: [390, 183], price: [390, 183], 'price-gold': [390, 183], 'ribbon-new': [390, 146], 'ribbon-up': [386, 144], 'ribbon-warn': [390, 146], peg: [81, 85], pin: [60, 62], sign: [200, 165], 'sign-good': [200, 165], scroll: [1450, 377], cloth: [1450, 188], table: [1450, 148], board: [1240, 445], 'btn-red': [300, 166], 'btn-green': [299, 181], 'btn-gold': [300, 183], 'btn-cream': [300, 183], page: [240, 240], lawn: [240, 235], 'medal-2': [130, 132], 'medal-4': [170, 173], 'medal-8': [210, 205], knob: [110, 112], rail: [700, 66], honey: [700, 32], meal: [800, 312]} as const
export const GUT = {width: 612, height: 660, path: 'M492 214C496 217 497 223 498 229C500 235 499 241 501 247C504 253 507 260 512 266C516 272 523 277 529 282C535 287 542 292 548 298C554 304 560 310 564 316C569 322 573 328 576 334C579 340 581 347 583 353C585 359 586 365 587 371C588 377 588 384 588 390C589 396 588 402 588 408C587 414 586 421 585 427C584 433 583 439 581 445C580 451 578 457 575 463C572 469 567 476 563 482C559 488 555 494 550 500C545 506 538 513 532 519C526 525 520 530 514 534C508 539 501 543 495 546C489 550 483 553 477 556C471 559 465 562 459 564C453 566 446 567 440 568C434 570 428 570 422 570C416 571 409 571 403 570C397 570 391 569 385 568C379 567 373 565 367 563C361 560 354 557 348 554C342 551 336 548 330 545C324 541 317 537 311 532C305 528 299 522 293 518C287 514 280 509 274 506C268 503 262 501 256 500C250 499 244 499 238 500C232 501 225 504 219 508C214 512 210 520 205 524C200 528 195 534 189 535C183 536 175 533 172 529C168 526 166 518 166 512C165 506 166 500 167 494C168 488 168 482 170 476C171 470 173 463 175 457C177 451 179 445 181 439C184 433 187 426 191 420C194 414 199 408 204 402C209 396 215 390 221 385C227 380 234 376 240 373C246 369 252 367 258 365C264 363 271 362 277 362C283 361 289 361 295 361C301 361 308 362 314 362C320 362 326 362 332 362C338 361 344 360 350 358C356 356 363 354 369 350C375 347 381 344 387 339C393 335 400 328 405 322C409 316 412 310 415 304C418 298 420 291 422 285C424 279 425 273 426 267C427 261 428 255 429 249C430 243 429 236 430 230C431 224 432 217 437 214C441 212 449 213 455 213C461 213 467 213 473 213C479 213 487 211 492 214Z', floor: 571, ceil: 338, tint: '#c9d7e5'}
// конец предметов

export type Prop = keyof typeof PROPS
const file = (name: Prop) => `./ui/${name}.webp`

/** Предмет одной картинкой. Ширину задаёт вёрстка, высота считается сама. Растягиваемые предметы (свиток, таблички, кнопки) надевает на блоки src/ui/props.css. */
export function prop(name: Prop): HTMLElement {
  style()
  const [w, high] = PROPS[name]
  return h('span', { class: `prop prop-${name}`, 'aria-hidden': 'true', style: { 'background-image': `url(${file(name)})`, 'aspect-ratio': `${w}/${high}` } })
}

let kept: HTMLImageElement[] = []
/** Все предметы стола уже в памяти. Зовём до первого экрана вместе с foodReady(). */
export async function propsReady(): Promise<void> {
  kept = (Object.keys(PROPS) as Prop[]).map((name) => { const i = new Image(); i.src = file(name); return i })
  await Promise.allSettled(kept.map((i) => i.decode()))
}
