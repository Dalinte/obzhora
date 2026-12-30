// Листок экрана и его кнопки. Одно и то же действие выглядит одинаково на всех экранах.
import { h } from './dom.ts'
import { icon } from './icons.ts'

export const paper = (...kids: Parameters<typeof h>[2][]) => h('div', { class: 'shade' }, h('div', { class: 'paper' }, ...kids))
/** Обычная кнопка. plain: кремовая, она мельче и тише главной. */
export const btn = (text: string, go: () => void, plain = false) => h('button', { class: `btn ${plain ? 'plain' : ''}`, type: 'button', onclick: go }, text)
/** Главная кнопка экрана: одна и крупнее всех. */
export const main = (text: string, go: () => void) => h('button', { class: 'btn main', type: 'button', onclick: go }, text)
export const AGAIN = { round: 'Начать с первого хода', city: 'Начать с первого раунда' } as const
/** Начать заново: золотая кнопка со стрелкой по кругу. Под словами мелко, какой раунд пойдёт снова и останется ли город. text: свои слова, если возвращаемся в прошлый раунд. go: null, когда начинать заново нечего. big: на этом экране она главная. */
export const again = (what: keyof typeof AGAIN, round: number, go: (() => void) | null, big = false, text: string = AGAIN[what]) => h('button', { class: `btn gold ${big ? 'main' : ''}`, type: 'button', disabled: !go, onclick: () => go?.() }, icon('again'), h('span', null, text, h('small', null, text !== AGAIN[what] ? 'Город станет прежним' : `Снова раунд ${round}, город ${what === 'round' ? 'прежний' : 'новый'}`)))
export const CITY = ['Первый', 'Второй', 'Третий', 'Четвёртый', 'Пятый', 'Шестой']
