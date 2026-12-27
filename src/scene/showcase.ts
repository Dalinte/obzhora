// Витрина моделей для работы: node tools/shot.ts --page models.html
// ?set=buildings показывает только один файл, ?only=bakery,mill только названные модели.
import * as THREE from 'three'
import { Models } from './models.ts'
import { Stage } from './stage.ts'

const query = new URLSearchParams(location.search)
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!
const thumbs = query.has('thumbs')
const stage = new Stage(canvas, { background: thumbs ? null : '#8f97a3', sun: { area: 14 } })
const models = new Models()
const files = Object.keys(import.meta.glob('/public/models/*.glb', { query: '?url' })).map((p) => p.replace('/public/', './'))
await models.load(files.filter((f) => !query.get('set') || f.includes(query.get('set')!)))

const only = query.get('only')?.split(',')
const names = models.names().filter((n) => !only || only.includes(n)).sort()
const box = new THREE.Box3(), size = new THREE.Vector3(), center = new THREE.Vector3()

/** Ставит камеру так, чтобы объект занял кадр: приближается, пока углы коробки помещаются. */
function frameObject(o: THREE.Object3D, view = new THREE.Vector3(0.55, 0.62, 1), fill = 0.94) {
  box.setFromObject(o); box.getSize(size); box.getCenter(center)
  const dir = view.normalize(), corner = new THREE.Vector3()
  let near = 0.1, far = 200
  for (let i = 0; i < 24; i++) {
    const dist = (near + far) / 2
    stage.camera.position.copy(center).addScaledVector(dir, dist)
    stage.camera.lookAt(center)
    stage.camera.updateMatrixWorld()
    let fits = true
    for (let c = 0; c < 8; c++) {
      corner.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).project(stage.camera)
      if (Math.abs(corner.x) > fill || Math.abs(corner.y) > fill || corner.z > 1) fits = false
    }
    if (fits) far = dist
    else near = dist
  }
}

declare global { interface Window { ready?: boolean; names?: string[]; thumb?: (name: string) => string } }

if (thumbs) {
  // Картинки зданий для карточек: рисуем каждую модель отдельно на прозрачном фоне.
  window.names = names
  window.thumb = (name) => {
    const o = models.make(name)
    stage.scene.add(o)
    frameObject(o)
    stage.renderNow()
    const url = canvas.toDataURL('image/webp', 0.9)
    stage.scene.remove(o)
    return url
  }
} else {
  const step = Number(query.get('step') ?? 1.3), cols = Number(query.get('cols') ?? Math.ceil(Math.sqrt(names.length * 1.9)))
  const group = new THREE.Group()
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a9afb8', roughness: 1 }))
  floor.receiveShadow = true
  stage.scene.add(floor, group)
  names.forEach((name, i) => {
    const o = models.make(name)
    o.position.set((i % cols) * step, 0, Math.floor(i / cols) * step * 1.35)
    group.add(o)
  })
  frameObject(group, new THREE.Vector3(0, 0.85, 1), 0.9)
  let tris = 0
  group.traverse((o) => { if (o instanceof THREE.Mesh) tris += (o.geometry.index?.count ?? o.geometry.attributes.position!.count) / 3 })
  for (const o of group.children) {
    const p = stage.project(o.position.clone().add(new THREE.Vector3(0, 0, step * 0.42)))
    const l = document.createElement('div')
    l.className = 'l'; l.textContent = o.name; l.style.left = p.x + 'px'; l.style.top = p.y + 'px'
    document.body.append(l)
  }
  document.title = `${names.length} моделей, ${Math.round(tris)} треугольников`
  stage.invalidate()
}
requestAnimationFrame(() => requestAnimationFrame(() => { window.ready = true }))
