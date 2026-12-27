const WINDOW = 1.2, SLOW = 0.0205, LEAST = 0.7

/**
 * Держит шестьдесят кадров: если видеокарта не успевает за движением, кадр рисуется чуть мельче.
 * Судит по середине за секунду с небольшим, поэтому один рывок при загрузке ничего не меняет.
 * Если и на пределе не стало легче, тормозит не видеокарта: полная чёткость возвращается и остаётся.
 */
export class Pace {
  /** Доля полного размера кадра. */
  sharp = 1
  private gaps: number[] = []
  /** Первую секунду видеокарта ещё собирает шейдеры. */
  private sum = -1
  /** Середина кадра при полной чёткости. */
  private full = 0
  private useless = false

  reset() { this.sharp = 1; this.gaps = []; this.sum = -1; this.useless = false }
  /** Длина кадра в секундах. true: чёткость изменилась. */
  add(gap: number): boolean {
    if (gap > 0.3) return false
    this.sum += gap
    if (this.sum < 0) return false
    this.gaps.push(gap)
    if (this.sum < WINDOW) return false
    const middle = this.gaps.sort((a, b) => a - b)[this.gaps.length >> 1]!
    this.gaps = []
    this.sum = 0
    if (middle < SLOW || this.useless) return false
    if (this.sharp === 1) this.full = middle
    if (this.sharp > LEAST) { this.sharp = Math.max(LEAST, this.sharp * 0.86); return true }
    this.useless = middle > this.full * 0.9
    if (this.useless) this.sharp = 1
    return this.useless
  }
}
