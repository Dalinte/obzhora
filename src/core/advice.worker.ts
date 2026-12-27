// Разбор проигрыша идёт в своём потоке: перебор занимает до трёх секунд, а показ обеда не должен дёргаться.
import { review } from './advice.ts'
import type { Played } from './types.ts'

addEventListener('message', (e: MessageEvent<Played[]>) => { postMessage(review(e.data)) })
