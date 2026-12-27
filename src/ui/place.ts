// Где встать подсказке, чтобы не закрыть того, на что игрок сейчас смотрит.
export interface Box { x: number; y: number; w: number; h: number }
export type Side = 'top' | 'bottom' | 'right' | 'left'
/** Точка или прямоугольник экрана. side: где подсказке встать, если там свободно. */
export type Place = { x: number; y: number; w?: number; h?: number; side?: Side }
/** Вещь, которую жалко закрыть, и насколько жалко. */
export interface Block extends Box { weight: number }
/** Выбранное место: сторона предмета, отступ от него и сдвиг вдоль края. none: рядом тесно, листок лежит на самом предмете. */
export interface Spot extends Box { side: Side | 'none'; away: number; shift: number; cost: number }

export const boxOf = (p: Place): Box => ({ x: p.x, y: p.y, w: p.w ?? 0, h: p.h ?? 0 })

/** Место элемента на экране. null: его нет, он спрятан или лежит под открытым экраном. */
export function placeOf(what: Element | string | null | undefined, side?: Side): Place | null {
  const el = typeof what === 'string' ? document.querySelector(what) : what
  if (!el || el.closest('[inert]') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null
  const r = el.getBoundingClientRect()
  return r.width && r.height ? { x: r.x, y: r.y, w: r.width, h: r.height, side } : null
}

/** Прямоугольник вокруг нескольких мест. */
export function around(list: readonly (Place | null)[], side?: Side): Place | null {
  const p = list.filter((x) => x !== null); if (!p.length) return null
  const x = Math.min(...p.map((q) => q.x)), y = Math.min(...p.map((q) => q.y))
  return { x, y, w: Math.max(...p.map((q) => q.x + (q.w ?? 0))) - x, h: Math.max(...p.map((q) => q.y + (q.h ?? 0))) - y, side }
}

/** Что подсказки обходят: элементы с атрибутом data-keep, важные с data-keep="3". Сам предмет, его части и то, на чём он лежит, не в счёт. */
export function blocks(at: Place): Block[] {
  const own = boxOf(at), inside = (a: Box, b: Box) => a.x >= b.x - 2 && a.y >= b.y - 2 && a.x + a.w <= b.x + b.w + 2 && a.y + a.h <= b.y + b.h + 2
  return [...document.querySelectorAll<HTMLElement>('[data-keep]')].flatMap((el) => {
    const p = placeOf(el), box = p && boxOf(p)
    return box && !inside(box, own) && !inside(own, box) ? [{ ...box, weight: Number(el.dataset.keep) || 1 }] : []
  })
}

const EDGE = 8
const clamp = (n: number, size: number, all: number) => Math.max(EDGE, Math.min(all - EDGE - size, n))
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

/** Лучшее место для листка w×h рядом с предметом. old: прежнее место, его меняем, только если новое заметно лучше: прыгающую подсказку не прочесть. */
export function findSpot(w: number, h: number, at: Place, gap: number, around: readonly Block[], old?: Spot | null): Spot {
  const a = boxOf(at), sides = [...new Set<Side>([at.side ?? 'top', 'top', 'bottom', 'right', 'left'])]
  let best: Spot = { x: clamp(a.x + a.w / 2 - w / 2, w, innerWidth), y: clamp(a.y + gap, h, innerHeight), w, h, side: 'none', away: 0, shift: 0, cost: 900 }
  for (const [rank, side] of sides.entries()) for (const away of [0, 1, 2, 4]) for (const shift of [0, -0.4, 0.4, -0.8, 0.8, -1, 1]) {
    // Вдоль края листок ездит, пока хвостик ещё достаёт до предмета. Поперёк не двигаем: он наехал бы на сам предмет.
    const flat = side === 'top' || side === 'bottom', room = gap + away * 20, slide = shift * Math.max(0, (flat ? a.w + w : a.h + h) / 2 - 26)
    let x = flat ? a.x + a.w / 2 - w / 2 + slide : side === 'left' ? a.x - room - w : a.x + a.w + room
    let y = flat ? (side === 'top' ? a.y - room - h : a.y + a.h + room) : a.y + a.h / 2 - h / 2 + slide
    if (flat ? y < EDGE || y + h > innerHeight - EDGE : x < EDGE || x + w > innerWidth - EDGE) continue
    if (flat) x = clamp(x, w, innerWidth)
    else y = clamp(y, h, innerHeight)
    let cost = rank * 0.8 + Math.abs(shift) + away * 0.4
    // Закрыть краешек почти так же плохо, как половину: за каждую задетую вещь платим ещё и постоянную цену.
    for (const b of around) { const s = shared({ x, y, w, h }, b); if (s > 6) cost += b.weight * (4 + (60 * s) / Math.min(w * h, b.w * b.h)) }
    if (old && old.side === side && old.away === away && old.shift === shift) cost -= 3
    if (cost < best.cost) best = { x, y, w, h, side, away, shift, cost }
  }
  return best
}
