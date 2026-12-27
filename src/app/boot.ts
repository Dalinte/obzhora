// Быстрый старт: первый экран открывается сразу, модели едут за ним. Сама заставка и слова о сбое лежат в index.html, чтобы появиться раньше кода игры.
declare global { interface Window { bootFailed?(why?: unknown): void } }

const boot = document.querySelector<HTMLElement>('#boot')
let gone = 0

/** Заставка поверх всего. Убранная уходит со страницы: невидимая, она продолжала бы будить кадры. */
export function curtain(on: boolean) {
  if (!boot) return
  clearTimeout(gone)
  if (on) document.body.append(boot)
  boot.classList.toggle('done', !on)
  if (!on) gone = window.setTimeout(() => boot.remove(), 450)
}
/** Игра не открылась: заставка возвращается и говорит, что случилось и что сделать. */
export function broken(why: unknown) { curtain(true); window.bootFailed?.(why) }

/** Первый экран нарисован: его картинки (img) и шрифты на месте. Ждём не дольше трёх секунд и убираем заставку. */
export async function reveal(root: ParentNode = document) {
  // Раскладка просит у браузера шрифты: без неё fonts.ready ответит раньше, чем он начнёт их качать.
  void document.body.offsetHeight
  const all = Promise.allSettled([document.fonts.ready, ...[...root.querySelectorAll('img')].map((i) => i.decode())])
  await Promise.race([all, new Promise((ok) => setTimeout(ok, 3000))])
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))
  curtain(false)
}

/** Действие, которому нужны модели. Приехали: выполняется сразу. Ещё едут: ждёт их под заставкой, а не на пустом поле. */
export function after<A extends unknown[]>(coming: Promise<unknown>, go: (...a: A) => void): (...a: A) => void {
  let here = false, waiting = false
  coming.then(() => { here = true }, broken)
  return (...a) => {
    if (here) { go(...a); return }
    if (waiting) return
    waiting = true
    curtain(true)
    coming.then(() => { curtain(false); go(...a) }, () => {})
  }
}
