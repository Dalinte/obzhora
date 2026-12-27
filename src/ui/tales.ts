// Порядок подсказок обучения, без картинки: его проверяют тесты. Показывает их guide.ts.
import type { Seen } from '../app/save.ts'
import type { Place } from './place.ts'

export interface Step {
  /** Уникальное имя: показанные шаги игра помнит, второй раз они не приходят. */
  id: string
  text: string
  /** Где стоит предмет, обычно placeOf('.tray'). null означает «сейчас его не видно», тогда подсказка ждёт и пропускает вперёд другую. Вызывается каждый кадр. */
  at: () => Place | null
  /** Имя действия, после которого шаг закончен. Его сообщает игра через guide.did(). Без него есть кнопка «Понятно». */
  until?: string
  /** Подсказка о самом показе: не ждёт, пока он кончится. */
  live?: boolean
}

export class Tales {
  /** Рассказы, свежий сверху. Внутри рассказа шаги идут по очереди, а рассказы друг друга не держат. */
  private list: Step[][] = []
  private readonly seen: Seen
  constructor(seen: Seen) { this.seen = seen }

  get empty() { return !this.list.length }
  has(id: string) { return this.seen.has(id) }
  waits(step: Step) { return this.list.some((tale) => tale.includes(step)) }

  /** Новый рассказ. Показанные и уже ждущие шаги пропускаются. */
  add(steps: readonly Step[]) {
    const tale = steps.filter((s) => !this.seen.has(s.id) && !this.list.some((t) => t.some((x) => x.id === s.id)))
    if (tale.length) this.list.unshift(tale)
  }
  /** Что сказать сейчас: первый шаг верхнего рассказа, чей предмет на экране. busy: игра занята показом. */
  pick(busy = false): { step: Step; place: Place } | null {
    for (const [step] of this.list) { const place = busy && !step!.live ? null : step!.at(); if (place) return { step: step!, place } }
    return null
  }
  /** Действие закрывает шаг, который его ждал, и пояснения перед ним: игрок пошёл дальше сам. */
  did(action: string) {
    this.close(this.list.flatMap((tale) => { const i = tale.findIndex((s) => s.until); return tale[i]?.until === action ? tale.slice(0, i + 1) : [] }))
  }
  /** Эти шаги рассказаны. */
  close(steps: readonly Step[]) {
    if (steps.length) this.seen.add(...steps.map((s) => s.id))
    this.cut((s) => steps.some((x) => x.id === s.id))
  }
  /** Повод прошёл, а шаг так и не показан: он уходит и вернётся, когда игра добавит его снова. */
  forget(old: (id: string) => boolean = () => true) { this.cut((s) => old(s.id)) }
  /** Рассказать ещё раз: раунд не удался, помощи нужно больше. */
  renew(...ids: string[]) { this.seen.drop(...ids) }
  skip() { this.close(this.list.flat()) }
  reset() { this.list = []; this.seen.clear() }
  private cut(gone: (s: Step) => boolean) { this.list = this.list.map((t) => t.filter((s) => !gone(s))).filter((t) => t.length) }
}
