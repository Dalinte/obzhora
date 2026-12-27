// Где что стоит в сцене. Общее для поля, зверя и подписей: числа меняем только здесь.
import * as THREE from 'three'

/** Квартал занимает 2 клетки вдоль ленты. Лента идёт вдоль X: у пасти квартал 0, повозка справа. */
export const PLOT = 2
/** Передний и дальний край плитки. Она глубже своей ширины: сверху её глубина сжимается, и на экране плитка почти квадратная. */
export const FRONT = 1.2, BACK = -1.5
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

/** Дикий продукт стоит на кочке у дальнего края плитки, над ним колышек таблички. */
export const WILD = new THREE.Vector3(-0.06, 0.3, -1.12), SIGN = new THREE.Vector3(0, 2.1, -1.12)
/** Место здания: одно стоит посередине у переднего края, два наискосок: левое у самого края, правое у кочки. Так оба крупные и не слипаются, а перед правым остаётся трава для его числа. */
export const plotAt = (i: number, plots: number) => (plots > 1 ? new THREE.Vector3(i ? 0.49 : -0.46, 0, i ? -0.16 : 0.68) : new THREE.Vector3(0, 0, 0.5))
/** Где висит число здания: обычно на земляном боку плитки, у правого из двух на траве перед его порогом, выше зубов. */
export const labelAt = (i: number, plots: number) => (plots > 1 && i ? new THREE.Vector3(0.6, 0, 0.63) : new THREE.Vector3(plotAt(i, plots).x, -0.275, FRONT + 0.03))
/** Одно здание занимает почти всю ширину плитки, два рядом поменьше. С каждым уровнем здание чуть растёт: дальше некуда, уровень видно по звезде и флажку. */
export const sizeOf = (level: number, plots: number) => (1 + (level - 1) * 0.05) * (plots > 1 ? 1.04 : 1.38)
/** За двумя зданиями дикий продукт сдвинут влево: левое ниже на экране и его не закрывает. */
export const wildAt = (plots: number) => (plots > 1 ? new THREE.Vector3(-0.3, WILD.y, WILD.z) : WILD.clone())
export const wildSize = (plots: number) => (plots > 1 ? 0.92 : 1)

/** Ширина, которая обязана поместиться в кадр: зверь, шесть кварталов и повозка. */
const WIDE = 20.6, FOV = 24, half = THREE.MathUtils.degToRad(FOV / 2)
/** Куда смотрит камера, когда в городе шесть кварталов. */
export const CENTER = new THREE.Vector3(5.05, 0.6, 0)
/** Наклон камеры в градусах. */
export const TILT = 39
const down = THREE.MathUtils.degToRad(TILT)
/** Ставит камеру так, чтобы на любом экране слева был зверь, справа повозка. Подписи и стол занимают верх и низ кадра. more: на сколько кварталов лента длиннее шести, камера отъезжает и сдвигается следом. near: от 0 до 1, крупный план зверя в воротах. */
export function frame(camera: THREE.PerspectiveCamera, more = 0, near = 0) {
  const aspect = Math.max(1.6, camera.aspect), mix = (a: number, b: number) => a + (b - a) * near, far = mix(WIDE + more * 1.7, 12.5) / 2 / (Math.tan(half) * aspect)
  camera.fov = FOV
  const x = mix(CENTER.x + more * 0.85, -2.3), y = mix(CENTER.y, 1.15)
  camera.position.set(x, y + Math.sin(down) * far, CENTER.z + Math.cos(down) * far)
  camera.lookAt(x, y, CENTER.z)
  camera.updateProjectionMatrix()
}
/** На какой высоте стоит точка на глубине z, если на обычном кадре 16:9 её видно на доле part высоты экрана: 0 это верх, 1 низ. Так расставлен пейзаж: наклон камеры его не ломает. */
export function levelAt(z: number, part: number) {
  const far = WIDE / 2 / (Math.tan(half) * 16 / 9), up = (1 - 2 * part) * Math.tan(half), k = (Math.cos(down) * far - z) / (Math.cos(down) + up * Math.sin(down))
  return CENTER.y + Math.sin(down) * far + k * (up * Math.cos(down) - Math.sin(down))
}
