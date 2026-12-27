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
    const far = Math.max(size.x, size.y * 1.05) * 2.9; cam.position.set(c.x + far * 0.2, c.y + far * 0.32, c.z + far); cam.lookAt(c); gl.render(scene, cam); out.set(id, gl.domElement.toDataURL('image/webp', 0.9)); o.removeFromParent()
  }
  gl.dispose(); gl.forceContextLoss(); return out
}
