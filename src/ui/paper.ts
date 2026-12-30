// Листок экрана и его кнопки. Одно и то же действие выглядит одинаково на всех экранах.
import { h } from './dom.ts'
import { icon, type IconName } from './icons.ts'

export const paper = (...kids: Parameters<typeof h>[2][]) => h('div', { class: 'shade' }, h('div', { class: 'paper' }, ...kids))
/** Обычная кнопка. plain: кремовая, она мельче и тише главной. */
export const btn = (text: string, go: () => void, plain = false) => h('button', { class: `btn ${plain ? 'plain' : ''}`, type: 'button', onclick: go }, text)
/** Главная кнопка экрана: одна и крупнее всех. */
export const main = (text: string, go: () => void) => h('button', { class: 'btn main', type: 'button', onclick: go }, text)
/** Начать заново раунд, город или игру: золотая и со значком. go: null, когда начинать заново нечего. big: на этом экране она главная. */
export const again = (text: string, go: (() => void) | null, big = false, pic: IconName = 'again') => h('button', { class: `btn gold ${big ? 'main' : ''}`, type: 'button', disabled: !go, onclick: () => go?.() }, icon(pic), h('span', null, text))
export const AGAIN = { round: 'Начать с первого хода', city: 'Начать с первого раунда' } as const
export const CITY = ['Первый', 'Второй', 'Третий', 'Четвёртый', 'Пятый', 'Шестой']
