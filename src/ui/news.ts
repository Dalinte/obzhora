import { seen, type Seen } from '../app/save.ts'
import { settings } from '../app/settings.ts'
import { h } from './dom.ts'
import type { Screens } from './screens.ts'
import { bestLine, rich } from './tip.ts'

export interface NewsCard {
  /** Уникальное имя: каждую карточку игрок видит один раз. */
  id: string
  title: string
  /** Зачем это нужно: одна фраза до восьми слов. */
  text: string
  /** Значок понятия, тот же, что стоит у него везде. */
  icon?: () => Node
  /** Живая сценка: что было и что стало. Движение конечное, два-три круга. Без сценки на её месте крупный значок. */
  stage?: () => Node
  /** Куда лучше ставить: одна фраза. */
  best?: string
  /** Откуда взялось: «За пройденный раунд». */
  from?: string
  /** Слово на ленте вместо «Новое». */
  ribbon?: string
}

/** Очередь карточек «Новое»: одна за раз, не больше одной за ход, каждая один раз в жизни. */
export class News {
  /** Игра занята: идёт показ, игрок держит карту. Карточка не обрывает его, а ждёт. */
  busy: () => boolean = () => false
  private queue: NewsCard[] = []
  private open = false
  /** В этот ход карточка уже была. */
  private spent = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private readonly show: (card: NewsCard) => Promise<void>
  private readonly memory: Seen

  /** show показывает карточку и ждёт, пока её закроют: (card) => openNews(screens, card). */
  constructor(show: (card: NewsCard) => Promise<void>, memory: Seen = seen('news')) { this.show = show; this.memory = memory }

  has(id: string) { return this.memory.has(id) }
  /** Вещь понадобилась игроку. Показанные и ждущие карточки пропускаются, поэтому добавлять можно при каждой перемене в игре. */
  add(...cards: NewsCard[]) {
    if (!settings.hints) return
    for (const c of cards) if (!this.memory.has(c.id) && !this.queue.some((q) => q.id === c.id)) this.queue.push(c)
    this.look()
  }
  /** Начался новый ход: можно показать следующую. */
  turn() { this.spent = false; this.look() }
  /** Повод прошёл: карточки, до которых не дошла очередь, уходят. */
  forget() { this.queue = [] }
  reset() { this.forget(); this.memory.clear(); this.spent = false }

  private look() {
    clearTimeout(this.timer)
    if (this.open || this.spent || !this.queue.length) return
    if (this.busy()) { this.timer = setTimeout(() => this.look(), 200); return }
    const card = this.queue.shift()!
    // Запоминаем до показа: перезагрузка второй раз его не начнёт.
    this.memory.add(card.id)
    this.open = this.spent = true
    void this.show(card).finally(() => { this.open = false; this.look() })
  }
}

/** Столько миллисекунд новая карточка не слушает щелчки: игрок мог ещё щёлкать по столу. */
const DEAF = 500

/** Карточка поверх потемневшего стола: лента, значок и имя, сценка, фраза, куда ставить, кнопка. Обещание исполняется, когда её закрыли. */
export function openNews(screens: Screens, card: NewsCard): Promise<void> {
  return new Promise((done) => {
    const born = performance.now(), close = () => { if (performance.now() - born > DEAF) screens.close(el) }, picture = card.stage?.() ?? card.icon?.(), ribbon = card.ribbon ?? 'Новое'
    const el = h('div', { class: 'news', 'aria-label': `${ribbon}: ${card.title}` }, h('div', { class: 'news-card' },
      h('b', { class: 'news-ribbon' }, ribbon),
      h('h2', { class: 'news-title' }, card.icon && h('span', { class: 'news-icon' }, card.icon()), card.title),
      picture && h('div', { class: `news-stage ${card.stage ? '' : 'plain'}` }, picture),
      h('p', null, rich(card.text)), card.best && bestLine(card.best),
      h('button', { class: 'news-ok', type: 'button', onclick: close }, 'Понятно', h('kbd', null, 'Пробел')),
      card.from && h('small', null, card.from)))
    screens.show(el, { enter: close, onClose: done })
  })
}
