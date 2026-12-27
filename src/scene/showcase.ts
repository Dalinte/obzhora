// Витрина моделей для работы: node tools/shot.ts --page models.html
// Камера и свет те же, что в игре, поэтому на листе модель выглядит так, как её увидит игрок.
// ?set=buildings,wild только эти файлы, ?only=bakery,mill только эти модели, ?cols=5, ?tray=1 добавляет размер подноса, ?tilt=33 наклон камеры, ?turn=0 поворот моделей, ?bare=1 без плиток.
import * as THREE from 'three'
import { clayAll } from './clay.ts'
import { Models } from './models.ts'
import { Stage } from './stage.ts'

const query = new URLSearchParams(location.search), number = (name: string, usual: number) => Number(query.get(name) ?? usual)
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!
const thumbs = query.has('thumbs')
// Полоса подносов занимает низ страницы, сцена выше неё.
if (query.has('tray')) canvas.style.height = 'calc(100% - 268px)'
export const LIGHT = { ambient: 0.42, exposure: 0.95, sun: { position: [-5, 12, 9] as [number, number, number], intensity: 1.9, area: 16 } }
const stage = new Stage(canvas, { background: thumbs ? null : '#d9ae90', ...LIGHT })
const models = new Models()
const files = Object.keys(import.meta.glob('/public/models/*.glb', { query: '?url' })).map((p) => p.replace('/public/', './'))
const sets = query.get('set')?.split(',')
await models.load(files.filter((f) => !sets || sets.some((s) => f.includes(s))))

const only = query.get('only')?.split(',')
const names = only ? only.filter((n) => models.names().includes(n)) : models.names().filter((n) => n !== 'beast')
const make = (name: string) => clayAll(models.make(name))
const triangles = (o: THREE.Object3D) => { let n = 0; o.traverse((m) => { if (m instanceof THREE.Mesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position!.count) / 3 }); return Math.round(n) }

/** Ставит камеру под игровым наклоном так, чтобы предмет занял кадр. */
function frameObject(o: THREE.Object3D, fill = 0.94, tilt = number('tilt', 33)) {
  const box = new THREE.Box3().setFromObject(o), center = box.getCenter(new THREE.Vector3()), a = THREE.MathUtils.degToRad(tilt), dir = new THREE.Vector3(0, Math.sin(a), Math.cos(a)), corner = new THREE.Vector3()
  stage.camera.fov = 24; stage.camera.far = 1000
  let near = 0.1, far = 400
  for (let i = 0; i < 26; i++) {
    const dist = (near + far) / 2
    stage.camera.position.copy(center).addScaledVector(dir, dist); stage.camera.lookAt(center); stage.camera.updateProjectionMatrix(); stage.camera.updateMatrixWorld()
    let fits = true
    for (let c = 0; c < 8; c++) { corner.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).project(stage.camera); if (Math.abs(corner.x) > fill || Math.abs(corner.y) > fill || corner.z > 1) fits = false }
    if (fits) far = dist
    else near = dist
  }
}

declare global { interface Window { ready?: boolean; names?: string[]; thumb?: (name: string) => string } }

if (thumbs) {
  // Картинки моделей для карточек: каждая отдельно на прозрачном фоне.
  window.names = names
  window.thumb = (name) => { const o = make(name); stage.scene.add(o); frameObject(o); stage.renderNow(); const url = canvas.toDataURL('image/webp', 0.9); stage.scene.remove(o); return url }
} else {
  const cols = number('cols', Math.min(names.length, 5)), step = number('step', 2.3), deep = number('deep', 3.3), group = new THREE.Group(), grass = new THREE.MeshStandardMaterial({ color: '#86a837', roughness: 1 })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: '#e6bd9c', roughness: 1 }))
  floor.receiveShadow = true
  stage.scene.add(floor, group)
  names.forEach((name, i) => {
    const o = make(name), cell = new THREE.Group()
    o.rotation.y += THREE.MathUtils.degToRad(number('turn', 0))
    if (!query.has('bare')) { const tile = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 2).translate(0, -0.25, 0), grass); tile.receiveShadow = true; cell.add(tile) }
    cell.add(o); cell.name = name; cell.position.z = Math.floor(i / cols) * deep; group.add(cell)
  })
  // Каждому столько места, сколько он занимает: ворота шире котла. Ряд стоит посередине.
  for (let row = 0; row * cols < names.length; row++) {
    const cells = group.children.slice(row * cols, (row + 1) * cols), wide = cells.map((c) => Math.max(step, new THREE.Box3().setFromObject(c).getSize(new THREE.Vector3()).x + 0.6))
    let x = -wide.reduce((a, b) => a + b, 0) / 2
    cells.forEach((c, i) => { c.position.x = x + wide[i]! / 2; x += wide[i]! })
  }
  frameObject(group, 0.97)
  stage.renderNow()
  for (const cell of group.children) {
    const p = stage.project(cell.position.clone().add(new THREE.Vector3(0, 0, 1.25))), l = document.createElement('div')
    l.className = 'l'; l.textContent = `${cell.name} ${triangles(models.make(cell.name))}`; l.style.left = p.x + 'px'; l.style.top = p.y + 'px'
    document.body.append(l)
  }
  document.title = `${names.length} моделей, ${names.reduce((n, name) => n + triangles(models.make(name)), 0)} треугольников`
  if (query.has('tray')) {
    // Так модель видна на подносе: 130 точек.
    const { portraits } = await import('./thumbs.ts'), row = document.createElement('div'); row.className = 'tray'
    for (const url of portraits(models, names, []).values()) { const im = new Image(); im.src = url; im.width = im.height = 130; row.append(im) }
    document.body.append(row)
  }
}
requestAnimationFrame(() => requestAnimationFrame(() => { window.ready = true }))
