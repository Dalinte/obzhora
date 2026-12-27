// Точка входа и пример порядка: меню открывается сразу, модели едут за ним. Координатор игры ставит сюда своё меню и забег, остальное можно оставить.
import * as THREE from 'three'
import { after, broken, reveal } from './app/boot.ts'
import { Models } from './scene/models.ts'
import { Timeline } from './scene/motion.ts'
import { Stage } from './scene/stage.ts'
import { h } from './ui/dom.ts'
import { Guide } from './ui/guide.ts'
import { News, openNews } from './ui/news.ts'
import { placeOf } from './ui/place.ts'
import { Screens } from './ui/screens.ts'
import { tip } from './ui/tip.ts'

async function start() {
  // Без WebGL здесь будет ошибка, и заставка объяснит, что делать.
  const stage = new Stage(document.querySelector<HTMLCanvasElement>('#scene')!)
  const models = new Models(), coming = models.load(Object.keys(import.meta.glob('/public/models/*.glb', { query: '?url' })).map((p) => p.replace('/public/', './')))
  const root = document.querySelector<HTMLElement>('#ui')!, screens = new Screens(root), line = new Timeline(stage)
  const guide = new Guide(), news = new News((card) => openNews(screens, card))
  guide.busy = news.busy = () => line.playing
  // Открытый экран ставит показ на паузу.
  screens.onChange = () => { stage.paused = screens.open }

  // ── дальше пример, его заменяет игра ──
  const run = after(coming, () => {
    screens.clear()
    stage.camera.position.set(0, 5, 9); stage.camera.lookAt(0, 0, 0)
    stage.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(9, 6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6f7f5a', roughness: 1 })))
    models.names().forEach((name, i) => { const o = models.make(name); o.position.set((i % 6) * 1.3 - 3.2, 0, Math.floor(i / 6) * 1.6 - 1); stage.scene.add(o) })
    stage.invalidate()
    // data-keep: подсказки обходят этот предмет.
    const card = h('button', { style: { position: 'absolute', left: '50%', bottom: '3rem', translate: '-50%', padding: '1.6rem 2.6rem', 'border-radius': '.6rem', background: '#f3ead8', color: '#2a2320' }, 'data-keep': '3', onclick: () => guide.did('picked') }, 'Дом')
    tip(card, () => ({ title: 'Дом', text: 'Приносит 2 монеты за ход.', best: 'Рядом с другими домами.', better: 'Приносит 4 монеты вместо 2.', foot: 'Клавиша 1' }))
    root.append(card)
    news.add({ id: 'house', title: 'Дом', text: 'Приносит монеты каждый ход.', best: 'Рядом с другими домами.', from: 'За пройденный раунд', icon: () => h('i', { style: { display: 'block', width: '4rem', 'aspect-ratio': '1', background: '#b8432f', 'clip-path': 'polygon(50% 0,100% 45%,85% 45%,85% 100%,15% 100%,15% 45%,0 45%)' } }) })
    guide.add({ id: 'pick', text: 'Возьми дом.', at: () => placeOf(card), until: 'picked' })
  })
  screens.show(h('div', { style: { display: 'grid', 'place-content': 'center', 'justify-items': 'center', gap: '2rem', background: '#101218' } }, h('h1', null, 'Игра'), h('button', { class: 'news-ok', onclick: run }, 'Начать игру')), { closable: false })
  // ── конец примера ──

  if (import.meta.env.MODE === 'work') Object.assign(window, { game: { stage, models, screens, guide, news, line } })
  await reveal()
}
start().catch(broken)
