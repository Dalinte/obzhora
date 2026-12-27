// Точка входа: меню открывается сразу, модели едут за ним.
import './ui/game.css'
import { BUILDINGS, PRODUCTS } from './content/index.ts'
import type { Event } from './core/types.ts'
import { after, broken, reveal } from './app/boot.ts'
import { Play, readProfile, readSave } from './app/play.ts'
import { Field } from './scene/field.ts'
import { frame } from './scene/layout.ts'
import { Models } from './scene/models.ts'
import { Timeline } from './scene/motion.ts'
import { SimpleBeast } from './scene/simple-beast.ts'
import { Stage } from './scene/stage.ts'
import { portraits } from './scene/thumbs.ts'
import { h } from './ui/dom.ts'
import { Guide } from './ui/guide.ts'
import { News, openNews } from './ui/news.ts'
import { Screens } from './ui/screens.ts'

async function start() {
  // Без WebGL здесь будет ошибка, и заставка объяснит, что делать.
  const stage = new Stage(document.querySelector<HTMLCanvasElement>('#scene')!, { background: null, ambient: 0.42, exposure: 0.95, sun: { position: [-5, 12, 9], intensity: 1.9, area: 16 } })
  stage.onResize(() => frame(stage.camera))
  const models = new Models(), coming = models.load(Object.keys(import.meta.glob('/public/models/*.glb', { query: '?url' })).map((p) => p.replace('/public/', './')))
  const root = document.querySelector<HTMLElement>('#ui')!, screens = new Screens(root), line = new Timeline<Event>(stage), guide = new Guide(), news = new News((card) => openNews(screens, card))
  const field = new Field(stage, models), beast = new SimpleBeast(stage)
  let play: Play | null = null
  guide.busy = news.busy = () => line.playing || !!play?.playing
  screens.onChange = () => { stage.paused = screens.open }

  const go = after(coming, () => {
    screens.clear()
    play = new Play({ stage, field, beast, screens, line, guide, news, root, pics: portraits(models, BUILDINGS.map((b) => b.id), PRODUCTS.filter((p) => p.wild).map((p) => p.id)) })
    if (import.meta.env.MODE === 'work') Object.assign(window, { game: { stage, models, screens, guide, news, line, play, field, beast } })
    if (!play.resume()) play.begin()
  })
  const saved = readSave() !== null || readProfile().run > 1
  screens.show(h('div', { class: 'menu' }, h('h1', null, 'Обжора'), h('p', null, 'Он ест твой город с хвоста. Готовь.'), h('button', { class: 'btn', type: 'button', onclick: go }, saved ? 'Продолжить' : 'Играть')), { closable: false, enter: go })
  await reveal()
}
start().catch(broken)
