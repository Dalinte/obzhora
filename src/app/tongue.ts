// Блюдо на языке у зверя: картинка с общего листа, которая всегда смотрит на игрока.
import * as THREE from 'three'
import { PICTURES, spot } from '../ui/pictures.ts'

/** Клеток восемь в ряд. Место на листе pictures.ts даёт в процентах от лишнего места. */
const COLS = 8, ROWS = Math.ceil(PICTURES.length / COLS)
const ready = new Map<string, THREE.SpriteMaterial>()
let sheet: HTMLImageElement | undefined
/** Лист уже скачан для экрана, здесь он нужен видеокарте. Не успел: язык на этот раз пустой. */
export function dishOnTongue(id: string): THREE.Object3D {
  if (!sheet) { sheet = new Image(); sheet.src = './ui/food.webp' }
  if (!sheet.complete || !sheet.naturalWidth) return new THREE.Object3D()
  let m = ready.get(id)
  if (!m) {
    const { x, y } = spot(id), w = sheet.naturalWidth / COLS, tall = sheet.naturalHeight / ROWS, c = document.createElement('canvas'); c.width = c.height = 192
    c.getContext('2d')!.drawImage(sheet, (x / 100) * (COLS - 1) * w, (y / 100) * (ROWS - 1) * tall, w, tall, 0, 0, 192, 192)
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; ready.set(id, m = new THREE.SpriteMaterial({ map }))
  }
  return new THREE.Sprite(m)
}
