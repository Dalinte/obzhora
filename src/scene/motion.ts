import { tempo } from '../app/settings.ts'
import type { Stage } from './stage.ts'

/** То, что движению нужно от сцены: проверки подставляют свои часы. */
type Clock = Pick<Stage, 'animate' | 'speed'>

export const ease = {
  linear: (t: number) => t,
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t ** 3,
  inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  /** Перелёт с возвратом: появление, прыжок после срабатывания. */
  back: (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
}

/** Плавное изменение от 0 до 1 за seconds. Ждать через await. */
export function tween(stage: Pick<Clock, 'animate'>, seconds: number, step: (k: number) => void, curve = ease.out): Promise<void> {
  return new Promise((done) => {
    let t = 0
    step(0)
    stage.animate((dt) => {
      t += dt
      const k = seconds <= 0 ? 1 : Math.min(1, t / seconds)
      step(curve(k))
      if (k >= 1) { done(); return false }
    })
  })
}

export const wait = (stage: Pick<Clock, 'animate'>, seconds: number) => tween(stage, seconds, () => {}, ease.linear)

/**
 * Проигрывает журнал событий ядра по времени: у каждого события есть t в секундах.
 * onTime получает текущее время каждый кадр: им ведут то, что движется по пути. onEvent вызывается в свой момент.
 * Скорость показа берётся из настроек и действует на всю сцену, пока он идёт: прыжки зданий от него не отстают.
 * Вне показа всё движется как обычно. skip() мгновенно отдаёт все оставшиеся события.
 */
export class Timeline<E extends { t: number }> {
  private readonly stage: Clock
  private readonly pace: () => number
  private cancel: (() => void) | null = null
  private flush: (() => void) | null = null
  constructor(stage: Clock, pace: () => number = tempo) { this.stage = stage; this.pace = pace }

  play(events: readonly E[], duration: number, onEvent: (e: E, skipped: boolean) => void, onTime?: (t: number) => void): Promise<void> {
    this.stop()
    return new Promise((done) => {
      let time = 0, next = 0
      // Ошибка в одном событии не останавливает показ.
      const tell = (skipped: boolean) => { try { onEvent(events[next++]!, skipped) } catch (e) { console.error(e) } }
      const finish = () => { this.stop(); onTime?.(duration); done() }
      this.flush = () => { while (next < events.length) tell(true); finish() }
      this.stage.speed = this.pace()
      this.cancel = this.stage.animate((dt) => {
        // Скорость могут переключить посреди показа.
        this.stage.speed = this.pace()
        time += dt
        while (next < events.length && events[next]!.t <= time) tell(false)
        if (!this.cancel) return
        onTime?.(Math.min(time, duration))
        if (time >= duration && next >= events.length) finish()
      })
    })
  }
  get playing() { return this.cancel !== null }
  skip() { this.flush?.() }
  stop() { this.cancel?.(); this.cancel = this.flush = null; this.stage.speed = 1 }
}
