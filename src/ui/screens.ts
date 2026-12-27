import { hideTip } from './tip.ts'

// Экраны лежат стопкой: сверху открытый, под ним игра. Esc закрывает верхний, фокус возвращается туда, откуда пришли.
interface Entry { el: HTMLElement; back: Element | null; closable: boolean; onClose?: () => void; enter?: () => void; born: number }

export class Screens {
  private readonly stack: Entry[] = []
  private readonly root: HTMLElement
  /** Что сейчас не ловит ни мышь, ни клавиатуру, потому что лежит под верхним экраном. */
  private readonly muted = new Set<Element>()
  /** Что делать по Esc, когда закрывать нечего: обычно пауза. */
  onEscape: () => void = () => {}
  /** Экранов стало больше или меньше. */
  onChange: () => void = () => {}

  constructor(root: HTMLElement) {
    this.root = root
    let swallow = false
    addEventListener('keydown', (e) => {
      const top = this.stack.at(-1), at = document.activeElement
      if (!top?.enter || (e.code !== 'Space' && e.code !== 'Enter') || e.ctrlKey || e.metaKey || e.altKey) return
      // Игрок сам дошёл клавишей Tab до другой кнопки: нажимается она.
      if (at !== top.el && top.el.contains(at)) return
      e.preventDefault(); e.stopImmediatePropagation()
      swallow = true
      // Пробел, которым пропускали показ, не должен закрыть экран непрочитанным.
      if (!e.repeat && performance.now() - top.born > 500) top.enter()
    }, true)
    // Отпущенный пробел нажал бы кнопку, на которую только что вернулся фокус.
    addEventListener('keyup', (e) => { if (swallow && (e.code === 'Space' || e.code === 'Enter')) { swallow = false; e.preventDefault(); e.stopImmediatePropagation() } }, true)
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (this.stack.at(-1)?.closable) this.close()
      else this.onEscape()
    })
  }
  get open() { return this.stack.length > 0 }
  get top() { return this.stack.at(-1)?.el ?? null }

  /** enter: главная кнопка экрана, её нажимают и пробелом. */
  show(el: HTMLElement, o: { closable?: boolean; onClose?: () => void; enter?: () => void } = {}) {
    hideTip()
    this.stack.push({ el, back: document.activeElement, closable: o.closable ?? true, onClose: o.onClose, enter: o.enter, born: performance.now() })
    el.classList.add('screen')
    el.setAttribute('role', 'dialog')
    // Фокус берёт сам экран: первая кнопка не выглядит выбранной, а Tab ведёт к ней.
    el.tabIndex = -1
    this.root.append(el)
    this.mute()
    requestAnimationFrame(() => el.classList.add('on'))
    ;((!o.enter && el.querySelector<HTMLElement>('[autofocus]')) || el).focus({ preventScroll: true })
    this.onChange()
    return el
  }
  close(el?: HTMLElement) {
    const i = el ? this.stack.findIndex((s) => s.el === el) : this.stack.length - 1
    if (i < 0) return
    hideTip()
    const last = i === this.stack.length - 1, [entry] = this.stack.splice(i, 1)
    this.mute()
    // Гаснущий экран принимает второй щелчок подряд на себя, но кнопки его уже молчат: щелчок не нажмёт их ещё раз и не провалится на стол.
    for (const c of entry!.el.children) c.setAttribute('inert', '')
    if (this.muted.delete(entry!.el)) entry!.el.removeAttribute('inert')
    entry!.el.classList.remove('on')
    window.setTimeout(() => entry!.el.remove(), 260)
    if (last && entry!.back instanceof HTMLElement) entry!.back.focus({ preventScroll: true })
    this.onChange()
    entry!.onClose?.()
  }
  /** Закрыть всё: пауза или справочник, открытые во время показа, не должны остаться под следующим экраном. */
  clear() { while (this.open) this.close() }

  private mute() {
    for (const c of this.muted) c.removeAttribute('inert')
    this.muted.clear()
    const top = this.top
    if (top) for (const c of this.root.children) if (c !== top && !c.hasAttribute('inert')) { c.setAttribute('inert', ''); this.muted.add(c) }
  }
}
