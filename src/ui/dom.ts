type Child = Node | string | number | null | undefined | false | Child[]
type Props = Record<string, unknown>

/** Короткое создание элементов: h('button', { class: 'key', onclick }, 'Завести'). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue
    if (k === 'class') el.className = String(v)
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v as Props)) el.style.setProperty(p, String(x))
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener)
    else el.setAttribute(k, v === true ? '' : String(v))
  }
  add(el, kids)
  return el
}

function add(el: Element, kids: Child[]) {
  for (const kid of kids) {
    if (kid === null || kid === undefined || kid === false) continue
    if (Array.isArray(kid)) add(el, kid)
    else el.append(kid instanceof Node ? kid : String(kid))
  }
}

/** plural(5, 'монета', 'монеты', 'монет') → «монет». */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100, b = a % 10
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many
}

/** 1234 → «1 234», 1250000 → «1,25 млн». */
export function num(n: number): string {
  const units: [number, string][] = [[1e12, 'трлн'], [1e9, 'млрд'], [1e6, 'млн']]
  for (const [size, name] of units) {
    if (Math.abs(n) >= size) return (n / size).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' ' + name
  }
  return Math.round(n).toLocaleString('ru-RU')
}
