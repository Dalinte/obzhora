// Где что стоит в сцене. Общее для поля, зверя и подписей: числа меняем только здесь.
import * as THREE from 'three'

/** Квартал занимает 2×2 клетки. Лента идёт вдоль X: у пасти квартал 0, повозка справа. */
export const PLOT = 2
/** Шаг между серединами соседних кварталов. */
export const STEP = 2.14
/** Лента чуть поднимается к повозке. */
export const RISE = 0.05
export const blockAt = (i: number, out = new THREE.Vector3()) => out.set(i * STEP, i * RISE, 0)
/** Середина раскрытой пасти. Зверь лежит левее, смотрит вдоль +X и повёрнут к игроку. */
export const MOUTH = new THREE.Vector3(-1.45, 1.05, 0.35)

/** Ширина, которая обязана поместиться в кадр: зверь, семь кварталов и повозка. */
const WIDE = 20.6, CENTER = new THREE.Vector3(5.05, 0.42, 0), TILT = 33, FOV = 24
/** Ставит камеру так, чтобы на любом экране слева был зверь, справа повозка. Подписи и стол занимают верх и низ кадра. */
export function frame(camera: THREE.PerspectiveCamera) {
  const half = THREE.MathUtils.degToRad(FOV / 2), aspect = Math.max(1.6, camera.aspect), far = WIDE / 2 / (Math.tan(half) * aspect), a = THREE.MathUtils.degToRad(TILT)
  camera.fov = FOV
  camera.position.set(CENTER.x, CENTER.y + Math.sin(a) * far, CENTER.z + Math.cos(a) * far)
  camera.lookAt(CENTER)
  camera.updateProjectionMatrix()
}
