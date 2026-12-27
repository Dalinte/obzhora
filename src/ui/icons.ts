import { food } from './pictures.ts'

// Значки. У каждого понятия один, рисунок одинаковый на поле, на подносе, в карточке и в книге (docs/TEXTS.md).
const svg = (body: string, box = '0 0 64 64') => `<svg class="ico" viewBox="${box}" aria-hidden="true">${body}</svg>`
export const ICON = {
  hunger: svg('<path d="M4 34 H60" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M14 34 l8 18 l8 -18z M34 34 l8 18 l8 -18z" fill="#fff"/>'),
  build: svg('<path d="M10 14 H40 L48 22 L40 30 H10 Q5 22 10 14Z" fill="#a9b0b8" stroke="#5b2a18" stroke-width="3" stroke-linejoin="round"/><path d="M24 30 h9 v28 h-9z" fill="#c87747" stroke="#5b2a18" stroke-width="3" stroke-linejoin="round"/>'),
  turn: svg('<path d="M12 46 C12 24 20 14 32 14 S52 24 52 46Z" fill="#f2c774" stroke="#8a4310" stroke-width="3.5" stroke-linejoin="round"/><rect x="7" y="46" width="50" height="9" rx="4" fill="#d19442" stroke="#8a4310" stroke-width="3"/><circle cx="32" cy="10" r="5" fill="#d19442" stroke="#8a4310" stroke-width="3"/>'),
  eaten: svg('<path d="M8 12 H40 a7 7 0 0 0 4 11 a7 7 0 0 0 0 13 a7 7 0 0 0 -4 12 V54 H8Z" fill="#8fae3a" stroke="#4c6320" stroke-width="3.5" stroke-linejoin="round"/>'),
  upgrade: svg('<path d="M6 34 H30 L36 40 L30 46 H6 Q2 40 6 34Z" fill="#a9b0b8" stroke="#5b2a18" stroke-width="3"/><path d="M15 46 h7 v14 h-7z" fill="#c87747" stroke="#5b2a18" stroke-width="3"/><path d="M46 6 L61 24 H52 V44 H40 V24 H31Z" fill="#6fae2e" stroke="#2f5a12" stroke-width="3" stroke-linejoin="round"/>'),
  wagon: svg('<path d="M10 24 H54 L49 44 H15Z" fill="#fff"/><circle cx="21" cy="50" r="8" fill="#fff"/><circle cx="43" cy="50" r="8" fill="#fff"/><path d="M32 4 C40 13 42 18 38 22 H26 C22 18 24 13 32 4Z" fill="#ffd23f"/>'),
  back: svg('<path d="M26 12 L8 28 L26 44 V34 C42 33 50 40 52 54 C60 34 48 21 26 21Z" fill="#fdf0d2"/>'),
  book: svg('<path d="M32 16 C24 9 13 9 6 12 V52 C13 49 24 49 32 55 C40 49 51 49 58 52 V12 C51 9 40 9 32 16Z M32 16 V55" fill="#fdf0d2" stroke="#8f4b2c" stroke-width="3" stroke-linejoin="round"/>'),
  gear: svg('<path fill="#fdf0d2" fill-rule="evenodd" d="M28 4h8l2 8 6 2.5 7-4 6 6-4 7 2.5 6 8 2v8l-8 2-2.5 6 4 7-6 6-7-4-6 2.5-2 8h-8l-2-8-6-2.5-7 4-6-6 4-7-2.5-6-8-2v-8l8-2 2.5-6-4-7 6-6 7 4 6-2.5zM32 24a9 9 0 1 0 0 18a9 9 0 0 0 0-18z" transform="translate(1.5 -.5) scale(.95)"/>'),
  fast: svg('<path d="M6 14 L30 32 L6 50Z M32 14 L58 32 L32 50Z" fill="#fdf0d2"/>'),
  slow: svg('<path d="M18 12 L48 32 L18 52Z" fill="#fdf0d2"/>'),
  lock: svg('<path d="M20 30 V20 a12 12 0 0 1 24 0 V30" fill="none" stroke="#6b5a4a" stroke-width="6"/><rect x="12" y="28" width="40" height="30" rx="7" fill="#d19442" stroke="#6b5a4a" stroke-width="4"/><circle cx="32" cy="41" r="4.5" fill="#6b5a4a"/><path d="M32 43 V50" stroke="#6b5a4a" stroke-width="4" stroke-linecap="round"/>'),
  star: svg('<path d="M32 4 L40 23 L61 25 L45 39 L50 59 L32 48 L14 59 L19 39 L3 25 L24 23Z" fill="#ffd75e" stroke="#985814" stroke-width="3.5" stroke-linejoin="round"/>'),
} as const
/** Эти значки нарисованы и лежат на общем листе с едой. */
const DRAWN = { leg: 'leg', plate: 'plate', cloche: 'cloche', clocheBad: 'clocheBad', clocheNow: 'clocheNow', fire: 'fire', ash: 'ash', gate: 'gate', crumb: 'crumbs', gift: 'gift', wild: 'wild' } as const
export type IconName = keyof typeof ICON | keyof typeof DRAWN
export function icon(name: IconName): Element {
  if (name in DRAWN) { const el = food(DRAWN[name as keyof typeof DRAWN]); el.classList.add('ico'); return el }
  const t = document.createElement('template'); t.innerHTML = ICON[name as keyof typeof ICON]; return t.content.firstElementChild!
}
export const productPic = (id: string) => food(id)
/** Незнакомое блюдо стоит под крышкой со знаком вопроса. */
export const dishPic = (id: string | null, known: boolean) => food(id && known ? id : 'unknown')
export const toolPic = (id: string) => food(id)

/** Обжора для карточек снят с самой игры: tools/steps/portraits.ts. */
const portrait = (name: 'win' | 'lose' | 'face') => { const i = document.createElement('img'); i.src = `./ui/beast-${name}.webp`; i.alt = ''; i.className = `pic ${name}`; return i }
export const beastPic = () => portrait('face')
/** Две картинки цели: застрял в воротах и догнал повозку. */
export const stuckPic = () => portrait('win')
export const caughtPic = () => portrait('lose')
