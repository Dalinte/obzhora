import { food } from './pictures.ts'

// Значки. У каждого понятия один, рисунок одинаковый на поле, на подносе, в карточке и в книге (docs/TEXTS.md). Все нарисованы и лежат на общем листе с едой.
const DRAWN = {
  leg: 'leg', hunger: 'hungerPale', plate: 'plate', cloche: 'cloche', clocheBad: 'clocheBad', clocheNow: 'clocheNow', fire: 'fire', ash: 'ash', gate: 'gate', crumb: 'crumbs', gift: 'gift', wild: 'wild',
  upgrade: 'upgrade', star: 'star', wagon: 'wagonPale', lock: 'lock', back: 'back', book: 'book', gear: 'gear', fast: 'fast', slow: 'slow',
} as const
export type IconName = keyof typeof DRAWN
export function icon(name: IconName): Element { const el = food(DRAWN[name]); el.classList.add('ico'); return el }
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
