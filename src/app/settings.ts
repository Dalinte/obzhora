// Настройки игрока. Меняются через set(), подписчики узнают сразу, значение переживает перезагрузку.
import { own } from './save.ts'

/** Скоростей показа ровно две: 1 «Обычная», 2 «Быстрая». */
export type Speed = 1 | 2
export interface Settings {
  music: number
  sfx: number
  speed: Speed
  /** «Быстрая» уже открыта. Игра открывает её, когда кончилось обучение, со второго города: set({ fast: true }). До этого переключателя скорости на экране нет. */
  fast: boolean
  hints: boolean
}
export const speedName: Record<Speed, string> = { 1: 'Обычная', 2: 'Быстрая' }
/** Во сколько раз показ быстрее времени в журнале. Журнал пишем под «Обычную»: на дело одного здания около секунды, чтобы было видно, кто что сделал и куда это попало. */
const TEMPO: Record<Speed, number> = { 1: 1, 2: 2.5 }
/** Скорость показа сейчас. Её сам берёт Timeline. */
export const tempo = () => rush * TEMPO[settings.fast ? settings.speed : 1]

/** Для проверок в рабочей сборке: ?rush=6 проигрывает показ вшестеро быстрее. */
const rush = import.meta.env?.MODE === 'work' ? Number(new URLSearchParams(location.search).get('rush')) || 1 : 1

const KEY = own('settings')
const defaults: Settings = { music: 0.5, sfx: 0.8, speed: 1, fast: false, hints: true }
const listeners = new Set<(s: Settings) => void>()

function read(): Settings {
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>
    return { ...defaults, ...old, speed: old.speed === 2 ? 2 : 1 }
  } catch { return { ...defaults } }
}
export const settings: Settings = read()

export function set(patch: Partial<Settings>) {
  Object.assign(settings, patch)
  try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch { /* хранилище закрыто: настройки живут до перезагрузки */ }
  for (const l of listeners) l(settings)
}
/** Вызывается сразу с текущими значениями и потом при каждом изменении. */
export function onSettings(l: (s: Settings) => void) { listeners.add(l); l(settings) }

// Меньше движения: своего переключателя нет, слушаем браузер. Класс calm сразу ставит анимации стилей в конец.
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), follow = () => { globalThis.document?.documentElement.classList.toggle('calm', still!.matches) }
if (still) { follow(); still.addEventListener('change', follow) }
