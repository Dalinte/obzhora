// Считает заготовки в своём потоке: кадры первого экрана не дёргаются.
import { render, SHELF } from './bank.ts'

for (const key of SHELF) { const b = render(key); postMessage([key, b], { transfer: [b.buffer] }) }
postMessage(null)
