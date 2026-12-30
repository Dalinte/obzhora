// Точка входа: меню открывается сразу, модели едут за ним.
import './ui/game.css'
import { BUILDINGS, PRODUCTS, RUNS } from './content/index.ts'
import type { Block, Event } from './core/types.ts'
import { after, broken, reveal } from './app/boot.ts'
import { CITIES, Play } from './app/play.ts'
import { readProfile, readSave } from './app/saves.ts'
import { GameSound } from './audio/game.ts'
import { Beast } from './scene/beast.ts'
import { Field } from './scene/field.ts'
import { Models } from './scene/models.ts'
import { Timeline } from './scene/motion.ts'
import { Stage } from './scene/stage.ts'
import { portraits } from './scene/thumbs.ts'
import { newsCard } from './ui/cards.ts'
import { Guide } from './ui/guide.ts'
import { cityScreen, homeScreen, type Where } from './ui/menus.ts'
import { News, openNews } from './ui/news.ts'
import { foodReady, propsReady } from './ui/pictures.ts'
import { Screens } from './ui/screens.ts'

/** Улица за меню. */
const street = (): Block[] => [['apple', 'bakery'], ['mushroom', 'butcher'], ['honey', 'oven'], ['potato', 'fishery'], ['mushroom', 'cheesery'], ['apple', '']].map(([wild, kind], i) => ({ id: -1 - i, wild: { product: wild!, satiety: 2 }, plots: [kind ? { id: -11 - i, kind, level: 1, satiety: 5, stood: 0 } : null], extra: [], mult: 0, lane: 0 }))

async function start() {
  // Без WebGL здесь будет ошибка, и заставка объяснит, что делать.
  const stage = new Stage(document.querySelector<HTMLCanvasElement>('#scene')!, { background: null, ambient: 0.42, exposure: 0.95, sun: { position: [-5, 12, 9], intensity: 1.9, area: 16 } })
  const models = new Models(), coming = Promise.all([models.load(Object.keys(import.meta.glob('/public/models/*.glb', { query: '?url' })).map((p) => p.replace('/public/', './'))), foodReady(), propsReady()])
  const root = document.querySelector<HTMLElement>('#ui')!, screens = new Screens(root), line = new Timeline<Event>(stage), guide = new Guide(), sound = new GameSound(), news = new News((card) => { sound.ui('card'); return openNews(screens, card) })
  let play: Play | null = null, world: { field: Field; beast: Beast } | null = null, menu = true, pics = new Map<string, string>()
  /** За меню лежит Обжора, а перед ним его обед. */
  const view = () => { if (!world) return; const { field, beast } = world; void field.night(false, 0); field.set(street()); void field.room(6, 0); beast.fat(0); beast.mood('drool'); beast.look(null) }
  void coming.then(() => { world = { field: new Field(stage, models), beast: new Beast(stage, models) }; view() }, () => {})
  guide.busy = news.busy = () => menu || line.playing || !!play?.playing
  // У отмены свой звук, у остальных кнопок общий.
  addEventListener('click', (e) => { if ((e.target as Element | null)?.closest?.('.btn, .news-ok, .hint-ok, .giftcard, .side .round:not(:first-child)')) sound.ui('button') })
  // Под экраном город стоит. За главным меню и за победой зверь живёт.
  screens.onChange = () => { stage.paused = screens.open && !menu && !play?.won }
  screens.onEscape = () => { if (!menu) play?.escape() }

  /** Делает дело, когда приехали модели. */
  const soon = after(coming, (go: () => void) => go())
  /** Портреты зданий для подносов и карточек снимаем один раз. */
  const faces = () => (pics.size ? pics : (pics = portraits(models, BUILDINGS.map((b) => b.id), PRODUCTS.filter((p) => p.wild).map((p) => p.id))))
  /** Игра выходит из меню на поле. */
  const enter = (start: (p: Play) => void) => soon(() => {
    screens.clear(); menu = false; const { field, beast } = world!
    play ??= new Play({ stage, field, beast, screens, line, guide, news, root, pics: faces(), sound, home })
    if (import.meta.env.MODE === 'work') Object.assign(window, { game: { stage, models, screens, guide, news, line, play, field, beast, sound, card: (id: string, dish: string) => openNews(screens, newsCard(id, pics, dish)) } })
    start(play)
  })
  /** Главное меню: первый экран игры, сюда же возвращает пауза. */
  const home = () => {
    menu = true; sound.place('menu'); view()
    const saved = play?.saved ?? readSave(), { run } = play?.player ?? readProfile(), open = Math.min(run, CITIES), pick = (city: number) => enter((p) => p.fromStart(city))
    const now: Where | null = saved && { run: saved.now.run, round: saved.now.round + 1, rounds: RUNS.find((r) => r.id === saved.now.run)!.rounds.length }
    homeScreen(screens, {
      at: now ?? (run > 1 ? { run: open, round: 0, rounds: 0 } : null), go: () => enter((p) => { if (!p.resume()) p.begin() }),
      // Открыт один город: выбирать не из чего, новая игра сразу начинается с него.
      fresh: open > 1 ? () => soon(() => cityScreen(screens, faces(), { open, done: run - 1, now, pick })) : now && (() => pick(1)),
    })
  }
  home()
  await reveal()
}
start().catch(broken)
