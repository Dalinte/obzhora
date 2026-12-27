import { seen, type Seen } from '../app/save.ts'
import { onSettings, settings } from '../app/settings.ts'
import { h } from './dom.ts'
import { blocks, findSpot, type Block, type Place, type Spot } from './place.ts'
import { Tales, type Step } from './tales.ts'
import { rich } from './tip.ts'
export type { Step } from './tales.ts'

/** Столько миллисекунд подсказка должна провисеть, чтобы считаться прочитанной без кнопки. */
const READ = 4000
/** Перерыв между двумя подсказками: старая успевает погаснуть. */
const GAP = 260

/** Обучение: одна подсказка за раз стоит рядом с предметом, о котором говорит, и гаснет, когда игрок сделал нужное. Очередь лежит в tales.ts. */
export class Guide {
  /** Игра занята: идёт показ. Подсказки ждут его конца, кроме тех, что говорят о самом показе (live). */
  busy: () => boolean = () => false
  private readonly tales: Tales
  private now: Step | null = null
  /** Когда появилась нынешняя подсказка и до какого времени стоит перерыв. */
  private since = 0
  private quiet = 0
  private watching = false
  private spot: Spot | null = null
  /** Что подсказка обходит. Страницу спрашиваем несколько раз в секунду, а не каждый кадр. */
  private around: Block[] = []
  private asked = 0
  private readonly bubble = h('div', { class: 'hint', role: 'status' })
  private readonly ring = h('div', { class: 'spot' })

  constructor(memory: Seen = seen('hints')) {
    this.tales = new Tales(memory)
    onSettings((s) => { if (!s.hints) this.forget() })
  }

  /** Новый рассказ из одного или нескольких шагов, свежий важнее прежних. Показанные и ждущие шаги пропускаются, поэтому добавлять можно при каждой перемене в игре. */
  add(...steps: Step[]) {
    if (!settings.hints) return
    this.tales.add(steps)
    if (!this.watching && !this.tales.empty) this.watch()
  }
  /** Игра сообщает о действии: 'placed', 'launched'. */
  did(action: string) {
    // Пояснение прочитано, и игрок пошёл дальше, не нажав «Понятно».
    if (this.read) this.tales.close([this.now!])
    this.tales.did(action)
    this.check()
  }
  has(id: string) { return this.tales.has(id) }
  get active() { return this.now?.id ?? null }
  /** Повод прошёл: шаги уходят непоказанными и вернутся, когда игра добавит их снова. Обычно зовётся в начале хода. */
  forget(old?: (id: string) => boolean) { this.tales.forget(old); this.check() }
  /** Рассказать ещё раз: раунд не удался, помощи нужно больше. После этого добавь шаги снова. */
  renew(...ids: string[]) { this.tales.renew(...ids) }
  /** Пропустить обучение целиком. */
  skip() { this.tales.skip(); this.check() }
  reset() { this.tales.reset(); this.check() }

  private get read() { return !!this.now && !this.now.until && performance.now() - this.since > READ }
  private check() { if (this.now && !this.tales.waits(this.now)) this.show(null) }

  private readonly watch = () => {
    const next = this.tales.pick(this.busy())
    if (next?.step !== (this.now ?? undefined)) {
      // Предмет ушёл с экрана вслед за игроком: прочитанное пояснение второй раз не нужно.
      if (this.read && !this.now!.at()) this.tales.close([this.now!])
      if (this.now) this.show(null)
      else if (next && performance.now() > this.quiet) this.show(next.step)
    }
    if (this.now && next) this.put(next.place)
    this.watching = !!this.now || !this.tales.empty
    // Невидимую подсказку незачем проверять каждый кадр.
    if (this.now) requestAnimationFrame(this.watch)
    else if (this.watching) window.setTimeout(this.watch, 80)
  }
  private show(step: Step | null) {
    this.now = step
    this.since = performance.now()
    if (step) {
      this.spot = null
      this.asked = 0
      this.bubble.replaceChildren(h('p', null, rich(step.text)), ...(step.until ? [] : [h('button', {
        class: 'hint-ok', type: 'button', onclick: () => { this.tales.close([step]); this.check() },
        // Нажатие целиком принадлежит кнопке: даже если подсказка успеет уйти, щелчок не достанется вещи под ней.
        onpointerdown: (e: PointerEvent) => (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId),
      }, 'Понятно')]))
      document.body.append(this.ring, this.bubble)
    } else this.quiet = this.since + GAP
    this.bubble.classList.toggle('on', !!step)
    this.ring.classList.toggle('on', !!step)
  }
  private put(p: Place) {
    const w = p.w ?? 0, hgt = p.h ?? 0, now = performance.now()
    Object.assign(this.ring.style, { left: `${p.x - 8}px`, top: `${p.y - 8}px`, width: `${w + 16}px`, height: `${hgt + 16}px` })
    // Игрок целится в «Понятно»: сдвинься подсказка сейчас, щелчок ушёл бы мимо.
    if (this.spot && this.bubble.matches(':hover')) return
    if (now - this.asked > 300) { this.asked = now; this.around = blocks(p) }
    const bw = this.bubble.offsetWidth, bh = this.bubble.offsetHeight, s = (this.spot = findSpot(bw, bh, p, 26, this.around, this.spot))
    this.bubble.dataset.side = s.side
    this.bubble.style.setProperty('--tail', `${s.side === 'left' || s.side === 'right' ? Math.max(20, Math.min(bh - 20, p.y + hgt / 2 - s.y)) : Math.max(24, Math.min(bw - 24, p.x + w / 2 - s.x))}px`)
    this.bubble.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px)`
  }
}
