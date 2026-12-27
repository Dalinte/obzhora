// Значки. У каждого понятия один, рисунок одинаковый на поле, на подносе, в карточке и в книге (docs/TEXTS.md).
const svg = (body: string, box = '0 0 64 64') => `<svg class="ico" viewBox="${box}" aria-hidden="true">${body}</svg>`
export const ICON = {
  leg: svg('<g stroke-linejoin="round"><path d="M40 40 L51 51 a6.5 6.5 0 1 1 -5 8 a6.5 6.5 0 1 1 -5.5 -9.5 L33 43Z" fill="#fff4de" stroke="#b98a5a" stroke-width="2.5"/><path d="M9 11 C20 -1 41 3 47 19 C52 33 44 46 32 46 C16 46 -3 26 9 11Z" fill="#e07a2a" stroke="#8d3f12" stroke-width="3"/><path d="M15 15 C22 8 33 9 38 16" fill="none" stroke="#ffc07a" stroke-width="5" stroke-linecap="round"/></g>'),
  hunger: svg('<path d="M4 34 H60" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M14 34 l8 18 l8 -18z M34 34 l8 18 l8 -18z" fill="#fff"/>'),
  build: svg('<path d="M10 14 H40 L48 22 L40 30 H10 Q5 22 10 14Z" fill="#a9b0b8" stroke="#5b2a18" stroke-width="3" stroke-linejoin="round"/><path d="M24 30 h9 v28 h-9z" fill="#c87747" stroke="#5b2a18" stroke-width="3" stroke-linejoin="round"/>'),
  turn: svg('<path d="M12 46 C12 24 20 14 32 14 S52 24 52 46Z" fill="#f2c774" stroke="#8a4310" stroke-width="3.5" stroke-linejoin="round"/><rect x="7" y="46" width="50" height="9" rx="4" fill="#d19442" stroke="#8a4310" stroke-width="3"/><circle cx="32" cy="10" r="5" fill="#d19442" stroke="#8a4310" stroke-width="3"/>'),
  eaten: svg('<path d="M8 12 H40 a7 7 0 0 0 4 11 a7 7 0 0 0 0 13 a7 7 0 0 0 -4 12 V54 H8Z" fill="#8fae3a" stroke="#4c6320" stroke-width="3.5" stroke-linejoin="round"/>'),
  upgrade: svg('<path d="M6 34 H30 L36 40 L30 46 H6 Q2 40 6 34Z" fill="#a9b0b8" stroke="#5b2a18" stroke-width="3"/><path d="M15 46 h7 v14 h-7z" fill="#c87747" stroke="#5b2a18" stroke-width="3"/><path d="M46 6 L61 24 H52 V44 H40 V24 H31Z" fill="#6fae2e" stroke="#2f5a12" stroke-width="3" stroke-linejoin="round"/>'),
  plate: svg('<ellipse cx="32" cy="36" rx="28" ry="15" fill="#fffaf0" stroke="#b9a893" stroke-width="3"/><ellipse cx="32" cy="35" rx="17" ry="8" fill="#efe4cf"/><path d="M24 34 l3 2 M36 37 l4 -2 M31 32 l3 1" stroke="#d19442" stroke-width="2.5" stroke-linecap="round"/>'),
  cloche: svg('<path d="M10 44 C10 24 20 16 32 16 S54 24 54 44Z" fill="#c3c9d0" stroke="#6b7580" stroke-width="3" stroke-linejoin="round"/><path d="M18 38 C19 28 24 22 31 21" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/><rect x="5" y="44" width="54" height="8" rx="4" fill="#aeb6be" stroke="#6b7580" stroke-width="3"/><circle cx="32" cy="12" r="5" fill="#f2c774" stroke="#985814" stroke-width="3"/>'),
  clocheBad: svg('<path d="M10 44 C10 24 20 16 32 16 S54 24 54 44Z" fill="#e2553f" stroke="#7d1610" stroke-width="3" stroke-linejoin="round"/><path d="M18 38 C19 28 24 22 31 21" fill="none" stroke="#ffd0c4" stroke-width="4" stroke-linecap="round" opacity=".8"/><rect x="5" y="44" width="54" height="8" rx="4" fill="#c8321f" stroke="#7d1610" stroke-width="3"/><circle cx="32" cy="12" r="5" fill="#f2c774" stroke="#7d1610" stroke-width="3"/>'),
  wagon: svg('<path d="M10 24 H54 L49 44 H15Z" fill="#fff"/><circle cx="21" cy="50" r="8" fill="#fff"/><circle cx="43" cy="50" r="8" fill="#fff"/><path d="M32 4 C40 13 42 18 38 22 H26 C22 18 24 13 32 4Z" fill="#ffd23f"/>'),
  clocheNow: svg('<path d="M10 44 C10 24 20 16 32 16 S54 24 54 44Z" fill="#f7c948" stroke="#985814" stroke-width="3" stroke-linejoin="round"/><path d="M18 38 C19 28 24 22 31 21" fill="none" stroke="#fff6cf" stroke-width="4" stroke-linecap="round"/><rect x="5" y="44" width="54" height="8" rx="4" fill="#e0a22e" stroke="#985814" stroke-width="3"/><circle cx="32" cy="12" r="5" fill="#fff1b8" stroke="#985814" stroke-width="3"/>'),
  fire: svg('<path d="M32 4 C44 18 52 26 46 40 C43 50 21 50 18 40 C13 28 26 22 32 4Z" fill="#f28a2e" stroke="#a5402a" stroke-width="3" stroke-linejoin="round"/><path d="M32 22 C39 30 41 35 37 41 C34 46 29 46 27 41 C24 34 30 30 32 22Z" fill="#ffd75e"/><path d="M10 58 L54 46 M10 46 L54 58" stroke="#5b2a18" stroke-width="8" stroke-linecap="round"/>'),
  ash: svg('<path d="M10 58 L54 46 M10 46 L54 58" stroke="#7c706a" stroke-width="8" stroke-linecap="round"/><ellipse cx="32" cy="46" rx="13" ry="5" fill="#4a4340"/><path d="M30 38 C24 30 38 26 31 16" fill="none" stroke="#a89f98" stroke-width="4" stroke-linecap="round"/>'),
  gate: svg('<path d="M6 58 V22 H20 V58 M44 58 V22 H58 V58" fill="#c9b8a2" stroke="#6b5a4a" stroke-width="3" stroke-linejoin="round"/><path d="M20 58 V34 a12 12 0 0 1 24 0 V58Z" fill="#ffe08a" stroke="#6b5a4a" stroke-width="4"/><path d="M13 22 V8 l12 5 l-12 5 M51 22 V8 l12 5 l-12 5" fill="#e0392e" stroke="#6b5a4a" stroke-width="2.5" stroke-linejoin="round"/>'),
  back: svg('<path d="M26 12 L8 28 L26 44 V34 C42 33 50 40 52 54 C60 34 48 21 26 21Z" fill="#fdf0d2"/>'),
  book: svg('<path d="M32 16 C24 9 13 9 6 12 V52 C13 49 24 49 32 55 C40 49 51 49 58 52 V12 C51 9 40 9 32 16Z M32 16 V55" fill="#fdf0d2" stroke="#8f4b2c" stroke-width="3" stroke-linejoin="round"/>'),
  gear: svg('<path fill="#fdf0d2" fill-rule="evenodd" d="M28 4h8l2 8 6 2.5 7-4 6 6-4 7 2.5 6 8 2v8l-8 2-2.5 6 4 7-6 6-7-4-6 2.5-2 8h-8l-2-8-6-2.5-7 4-6-6 4-7-2.5-6-8-2v-8l8-2 2.5-6-4-7 6-6 7 4 6-2.5zM32 24a9 9 0 1 0 0 18a9 9 0 0 0 0-18z" transform="translate(1.5 -.5) scale(.95)"/>'),
  fast: svg('<path d="M6 14 L30 32 L6 50Z M32 14 L58 32 L32 50Z" fill="#fdf0d2"/>'),
  slow: svg('<path d="M18 12 L48 32 L18 52Z" fill="#fdf0d2"/>'),
  crumb: svg('<path d="M12 40 q4 -12 14 -6 q2 -14 14 -8 q14 0 10 14 q6 12 -8 12 h-22 q-12 0 -8 -12z" fill="#d79a4e" stroke="#8a5a1e" stroke-width="3"/><circle cx="26" cy="42" r="3" fill="#8a5a1e"/><circle cx="40" cy="36" r="3" fill="#8a5a1e"/>'),
  gift: svg('<rect x="9" y="26" width="46" height="32" rx="4" fill="#e86258" stroke="#852724" stroke-width="3"/><path d="M32 26 V58 M9 38 H55" stroke="#ffd75e" stroke-width="7"/><path d="M32 25 C18 26 14 8 24 9 C31 10 32 20 32 25 C32 20 33 10 40 9 C50 8 46 26 32 25Z" fill="#ffd75e" stroke="#985814" stroke-width="3"/>'),
  grater: svg('<path d="M22 14 C22 2 42 2 42 14" fill="none" stroke="#6b7580" stroke-width="5" stroke-linecap="round"/><path d="M20 14 H44 L52 58 H12Z" fill="#c3c9d0" stroke="#6b7580" stroke-width="3.5" stroke-linejoin="round"/><path d="M25 24 h4 M35 24 h4 M22 34 h4 M30 34 h4 M38 34 h4 M20 44 h4 M30 44 h4 M40 44 h4" stroke="#4e565e" stroke-width="5" stroke-linecap="round"/>'),
  star: svg('<path d="M32 4 L40 23 L61 25 L45 39 L50 59 L32 48 L14 59 L19 39 L3 25 L24 23Z" fill="#ffd75e" stroke="#985814" stroke-width="3.5" stroke-linejoin="round"/>'),
} as const
export const icon = (name: keyof typeof ICON) => { const t = document.createElement('template'); t.innerHTML = ICON[name]; return t.content.firstElementChild as SVGElement }

/** Рисунки продуктов и блюд для пробы. Настоящие картинки придут на шаге 3. */
const PRODUCT: Record<string, string> = { apple: '🍎', mushroom: '🍄', honey: '🍯', potato: '🥔', berry: '🍓', bread: '🍞', meat: '🍖', cheese: '🧀', fish: '🐟', milk: '🥛', onion: '🧅' }
const DISH: Record<string, string> = { charlotte: '🥧', stroganoff: '🍛', julienne: '🫕', fishchips: '🍤', roast: '🥘', pirozhki: '🥟', gingerbread: '🍪', honeycheese: '🍮', cheesecake: '🍰', berrycream: '🍨', pizza: '🍕', frenchmeat: '🥩', mushroomsoup: '🍲', ukha: '🍜', vareniki: '🥟', goulash: '🍲', ribs: '🍖', medovik: '🎂', strawberrycake: '🍰', fritters: '🥞' }
const TOOL: Record<string, string> = { spoon: '🥄', cloth: '🧺', salt: '🧂', ice: '🧊' }
export const productPic = (id: string) => PRODUCT[id] ?? '❔'
export const dishPic = (id: string | null, known: boolean) => (id && known ? DISH[id] ?? '🍽️' : '❔')
export const toolPic = (id: string): Node | string => id === 'grater' ? icon('grater') : TOOL[id] ?? '🍴'

/** Обжора для карточек снят с самой игры: tools/steps/portraits.ts. */
const portrait = (name: 'win' | 'lose' | 'face') => { const i = document.createElement('img'); i.src = `./ui/beast-${name}.webp`; i.alt = ''; i.className = `pic ${name}`; return i }
export const beastPic = () => portrait('face')
/** Две картинки цели: застрял в воротах и догнал повозку. */
export const stuckPic = () => portrait('win')
export const caughtPic = () => portrait('lose')
