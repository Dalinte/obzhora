// Где что стоит в сцене. Общее для поля, зверя и подписей: числа меняем только здесь.
import * as THREE from 'three'

/** Квартал занимает 2×2 клетки. Лента идёт вдоль X: у пасти квартал 0, повозка справа. */
export const PLOT = 2
/** Шаг между серединами соседних кварталов. */
export const STEP = 2.14
/** Лента чуть поднимается к повозке. */
export const RISE = 0.05
export const blockAt = (i: number, out = new THREE.Vector3()) => out.set(i * STEP, i * RISE, 0)
/** Верх дороги у пасти. Дорога поднимается вместе с лентой, поэтому кварталы и повозка стоят на ней, а не висят. */
export const GROUND = -0.5
export const groundAt = (x: number) => GROUND + (Math.max(x, 0) * RISE) / STEP
/** Середина раскрытой пасти. Зверь лежит левее, смотрит вдоль +X и повёрнут к игроку. */
export const MOUTH = new THREE.Vector3(-1.45, 1.05, 0.35)

/** Ширина, которая обязана поместиться в кадр: зверь, шесть кварталов и повозка. */
const WIDE = 20.6, CENTER = new THREE.Vector3(5.05, 0.42, 0), FOV = 24
/** Наклон камеры в градусах. */
export const TILT = 33
/** Ставит камеру так, чтобы на любом экране слева был зверь, справа повозка. Подписи и стол занимают верх и низ кадра. more: на сколько кварталов лента длиннее шести, камера отъезжает и сдвигается следом. near: от 0 до 1, крупный план зверя в воротах. */
export function frame(camera: THREE.PerspectiveCamera, more = 0, near = 0) {
  const half = THREE.MathUtils.degToRad(FOV / 2), aspect = Math.max(1.6, camera.aspect), mix = (a: number, b: number) => a + (b - a) * near, far = mix(WIDE + more * 1.7, 12.5) / 2 / (Math.tan(half) * aspect), a = THREE.MathUtils.degToRad(TILT)
  camera.fov = FOV
  const x = mix(CENTER.x + more * 0.85, -2.3), y = mix(CENTER.y, 1.15)
  camera.position.set(x, y + Math.sin(a) * far, CENTER.z + Math.cos(a) * far)
  camera.lookAt(x, y, CENTER.z)
  camera.updateProjectionMatrix()
}
