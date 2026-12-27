// Маленькие портреты домов для подносов и карточек: рисуются один раз с тех же фигур, что стоят на поле.
import * as THREE from 'three'
import type { Models } from './models.ts'
import { house, wild } from './shapes.ts'

export function portraits(models: Models, kinds: readonly string[], products: readonly string[]): Map<string, string> {
  const out = new Map<string, string>(), gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, 1, 0.1, 50)
  gl.setSize(256, 256); gl.toneMapping = THREE.NeutralToneMapping
  scene.add(new THREE.HemisphereLight('#fff6e6', '#b98a6a', 2.4)); const sun = new THREE.DirectionalLight('#ffe9c8', 3); sun.position.set(-3, 6, 5); scene.add(sun)
  const box = new THREE.Box3(), c = new THREE.Vector3(), size = new THREE.Vector3()
  for (const [id, make] of [...kinds.map((k) => [k, () => house(k)] as const), ...products.map((p) => [p, () => wild(p)] as const)]) {
    const o = models.has(id) ? models.make(id) : make(); scene.add(o); box.setFromObject(o); box.getCenter(c); box.getSize(size)
    const far = Math.max(size.x, size.y * 1.05) * 2.9; cam.position.set(c.x + far * 0.16, c.y + far * 0.46, c.z + far * 0.94); cam.lookAt(c); gl.render(scene, cam); out.set(id, gl.domElement.toDataURL('image/webp', 0.9)); o.removeFromParent()
  }
  gl.dispose(); gl.forceContextLoss(); return out
}
const plates = new Map<string, THREE.SpriteMaterial>()
/** Блюдо на языке: картинка, которая всегда смотрит на игрока. Модели блюд придут на шаге 3. */
export function dishOnTongue(picture: string): THREE.Object3D {
  let m = plates.get(picture)
  if (!m) { const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 128; g.font = '96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(picture, 64, 70); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; plates.set(picture, m = new THREE.SpriteMaterial({ map })) }
  const s = new THREE.Sprite(m); s.scale.setScalar(0.9); return s
}
