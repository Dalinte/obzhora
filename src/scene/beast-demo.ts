// Проба зверя отдельно от игры: node tools/shot.ts --page beast.html. Файл ведёт тот, кто делает зверя.
import * as THREE from 'three'
import { Beast } from './beast.ts'
import { clayAll } from './clay.ts'
import { blockAt, frame, MOUTH, PLOT } from './layout.ts'
import { Models } from './models.ts'
import { Stage } from './stage.ts'

declare global { interface Window { ready?: boolean; demo: Demo } }
// Свет тот же, что в игре (src/main.ts).
const stage = new Stage(document.querySelector<HTMLCanvasElement>('#scene')!, { background: '#b98a86', ambient: 0.42, exposure: 0.95, sun: { position: [-5, 12, 9], intensity: 1.9, area: 16 } })
const models = await new Models().load(['./models/beast.glb'])
const beast = new Beast(stage, models)
const paint = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 1 })
const box = (size: [number, number, number], color: string, at: [number, number, number]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...size), paint(color)); m.position.set(...at); m.castShadow = m.receiveShadow = true; return m }
const ground = box([90, 0.3, 40], '#e6bd9c', [12, -0.65, 0.5])
stage.scene.add(ground)
/** Простая плитка с домиком: низ на дороге, верх на нуле, как у настоящего квартала. */
const tile = (i: number) => { const g = new THREE.Group(); g.add(box([PLOT, 0.24, PLOT], '#8fae3a', [0, -0.12, 0]), box([1.94, 0.26, 1.94], '#a4643a', [0, -0.37, 0]), box([0.86, 0.62, 0.72], '#f6e3c6', [0, 0.31, 0.4]), box([1, 0.3, 0.86], '#e86258', [0, 0.77, 0.4]), box([0.7, 0.9, 0.5], '#5f9436', [-0.1, 0.45, -0.55])); blockAt(i, g.position); stage.scene.add(g); return g }
const tiles = Array.from({ length: 7 }, (_, i) => tile(i))
const all = new THREE.Vector4(0, 0, 1672, 941)
/** Камера игры, но видно только кусок кадра: числа в точках образца 1672×941 (слева, сверху, ширина). Высота по форме окна. */
const view = (x = all.x, y = all.y, w = all.z) => { const k = innerWidth / innerHeight; stage.camera.clearViewOffset(); stage.camera.aspect = 1672 / 941; frame(stage.camera); if (w !== all.z) stage.camera.setViewOffset(1672, 941, x, y, w, w / k); else { stage.camera.aspect = k; frame(stage.camera) } }
/** Со стороны: азимут и высота в градусах вокруг зверя. */
const around = (a: number, up = 14, far = 13) => { const r = THREE.MathUtils.degToRad(a), e = THREE.MathUtils.degToRad(up), c = new THREE.Vector3(-3, 0.9, 0.9); stage.camera.clearViewOffset(); stage.camera.aspect = innerWidth / innerHeight; stage.camera.position.set(c.x + Math.sin(r) * Math.cos(e) * far, c.y + Math.sin(e) * far, c.z + Math.cos(r) * Math.cos(e) * far); stage.camera.lookAt(c); stage.camera.updateProjectionMatrix() }
stage.onResize(() => view())

/** Лист кадров складывается прямо в странице: один снимок вместо двадцати. */
const paper = document.createElement('canvas'), pen = paper.getContext('2d')!
paper.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none'
document.body.append(paper)
let cols = 1, rows = 1, cell = 0
const sheet = (c: number, r: number) => { cols = c; rows = r; cell = 0; paper.width = innerWidth; paper.height = innerHeight; pen.fillStyle = '#3b1d12'; pen.fillRect(0, 0, paper.width, paper.height); paper.style.display = 'block' }
/** Кладёт кадр в следующую клетку, вырезая из него середину по форме клетки. */
const put = (label = '') => {
  stage.renderNow()
  const w = paper.width / cols, h = paper.height / rows, src = stage.canvas, k = Math.min(src.width / w, src.height / h), x = (cell % cols) * w, y = Math.floor(cell / cols) * h
  pen.drawImage(src, 0, src.height - h * k, w * k, h * k, x + 1, y + 1, w - 2, h - 2)
  if (label) { pen.font = '700 18px system-ui'; const t = pen.measureText(label).width; pen.fillStyle = '#fdf0d2'; pen.fillRect(x + 8, y + 8, t + 16, 28); pen.fillStyle = '#3b1d12'; pen.fillText(label, x + 16, y + 28) }
  cell++
}
const close = () => { paper.style.display = 'none' }
/** Ставит числа позы сразу, без пружин: примерить позу. */
const pose = (p: Record<string, number>) => { const b = beast as unknown as { now: Record<string, number>; apply(): void }; Object.assign(b.now, p); b.apply() }
/** Проматывает позы без рисования: листы собираются быстро. Моргание отложено, чтобы не попало в кадр. */
const live = (seconds: number, blink = 99) => { const b = beast as unknown as { blink: number; tick(): void }; b.blink = blink; for (let i = 0; i < Math.round(seconds * 12); i++) b.tick() }
const demo = { live, Models, clayAll, stage, beast, MOUTH, THREE, tile, tiles, view, around, sheet, put, close, pose }
/** Ручки пробы для сценариев снимков: tools/steps/beast.ts. */
export type Demo = typeof demo
window.demo = demo
stage.renderNow()
window.ready = true
