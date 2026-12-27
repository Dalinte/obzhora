// Точка входа: меню открывается сразу, модели едут за ним.
import './ui/game.css'
import { BUILDINGS, PRODUCTS } from './content/index.ts'
import type { Block, Event } from './core/types.ts'
import { after, broken, reveal } from './app/boot.ts'
import { Play } from './app/play.ts'
import { readProfile, readSave } from './app/saves.ts'
import { GameSound } from './audio/game.ts'
import { Beast } from './scene/beast.ts'
import { Field } from './scene/field.ts'
import { Models } from './scene/models.ts'
import { Timeline } from './scene/motion.ts'
import { Stage } from './scene/stage.ts'
import { portraits } from './scene/thumbs.ts'
import { newsCard } from './ui/cards.ts'
import { h } from './ui/dom.ts'
import { Guide } from './ui/guide.ts'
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
  let play: Play | null = null, world: { field: Field; beast: Beast } | null = null
  // Модели приехали: за меню уже лежит Обжора, а перед ним его обед.
  void coming.then(() => { world = { field: new Field(stage, models), beast: new Beast(stage, models) }; world.field.set(street()); world.beast.mood('drool') }, () => {})
  guide.busy = news.busy = () => line.playing || !!play?.playing
  sound.place('menu')
  // У отмены свой звук, у остальных кнопок общий.
  addEventListener('click', (e) => { if ((e.target as Element | null)?.closest?.('.btn, .news-ok, .hint-ok, .giftcard, .side .round:not(:first-child)')) sound.ui('button') })
  screens.onChange = () => { stage.paused = screens.open && !!play && !play.won }

  const go = after(coming, () => {
    screens.clear()
    const { field, beast } = world!
    const pics = portraits(models, BUILDINGS.map((b) => b.id), PRODUCTS.filter((p) => p.wild).map((p) => p.id))
    play = new Play({ stage, field, beast, screens, line, guide, news, root, pics, sound })
    if (import.meta.env.MODE === 'work') Object.assign(window, { game: { stage, models, screens, guide, news, line, play, field, beast, sound, card: (id: string, dish: string) => openNews(screens, newsCard(id, pics, dish)) } })
    if (!play.resume()) play.begin()
  })
  const saved = readSave() !== null || readProfile().run > 1
  screens.show(h('div', { class: 'menu' }, h('h1', null, 'Обжора'), h('p', null, 'Он съест твой город. Приготовь его повкуснее.'), h('button', { class: 'btn', type: 'button', onclick: go }, saved ? 'Продолжить' : 'Играть')), { closable: false, enter: go })
  await reveal()
}
start().catch(broken)
