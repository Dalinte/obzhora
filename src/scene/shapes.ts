// Простые фигуры для пробы: дом похож на продукт, который даёт. Приедут модели из public/models с теми же именами, и поле возьмёт их.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const paints = new Map<string, THREE.MeshStandardMaterial>()
export const paint = (color: string, glow = 0) => { const key = color + glow; let m = paints.get(key); if (!m) paints.set(key, m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, emissive: glow ? color : '#000', emissiveIntensity: glow })); return m }
type V = [number, number, number]
const mesh = (g: THREE.BufferGeometry, color: string, at: V, glow = 0) => { const m = new THREE.Mesh(g, paint(color, glow)); m.position.set(...at); m.castShadow = m.receiveShadow = true; return m }
export const ball = (r: number, color: string, at: V, scale: V = [1, 1, 1], glow = 0) => { const m = mesh(new THREE.SphereGeometry(r, 20, 14), color, at, glow); m.scale.set(...scale); return m }
export const box = (size: V, color: string, at: V, round = 0.06, glow = 0) => mesh(new RoundedBoxGeometry(...size, 3, Math.min(round, Math.min(...size) / 2.01)), color, [at[0], at[1] + size[1] / 2, at[2]], glow)
export const tube = (top: number, bottom: number, height: number, color: string, at: V, glow = 0) => mesh(new THREE.CylinderGeometry(top, bottom, height, 18), color, [at[0], at[1] + height / 2, at[2]], glow)
const group = (...kids: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...kids); return g }
const turn = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.rotation.set(x, y, z); return o }

const WALL = '#f6e3c6', WOOD = '#8f4b2c', ROOF = '#e86258', LAMP = '#ffd166'
/** Общий низ: стены, дверь и два окна у всех домов одинаковые, поэтому масштаб читается сразу. */
const cottage = (wall = WALL, height = 0.5) => [box([0.86, height, 0.72], wall, [0, 0, 0], 0.09), box([0.2, 0.32, 0.05], WOOD, [0, 0, 0.36], 0.03), box([0.14, 0.14, 0.04], LAMP, [-0.27, 0.17, 0.36], 0.03, 0.5), box([0.14, 0.14, 0.04], LAMP, [0.27, 0.17, 0.36], 0.03, 0.5)]
const awning = (y: number) => group(...[0, 1, 2, 3, 4, 5].map((i) => turn(box([0.15, 0.04, 0.26], i % 2 ? '#fff4de' : ROOF, [-0.375 + i * 0.15, y, 0.44], 0.02), 0.45, 0, 0)))

const HOUSES: Record<string, () => THREE.Group> = {
  bakery: () => group(...cottage(), awning(0.46), ball(0.5, '#e9964a', [0, 0.68, 0], [1.08, 0.58, 0.76]), ...[-0.24, 0, 0.24].map((x) => turn(box([0.07, 0.05, 0.42], '#ffd9a0', [x, 0.93, 0.05], 0.025), 0.1, 0.5, 0))),
  butcher: () => group(...cottage(), awning(0.46), turn(ball(0.42, '#d9605f', [0.02, 0.76, 0], [1.2, 0.8, 0.85]), 0, 0, 0.1), ball(0.26, '#f7b7ae', [-0.42, 0.74, 0.06], [0.35, 1, 1]), turn(tube(0.05, 0.06, 0.34, '#fff4de', [0.48, 0.74, 0]), 0, 0, -1.2), ball(0.1, '#fff4de', [0.82, 0.92, 0.05]), ball(0.1, '#fff4de', [0.86, 0.8, -0.04])),
  cheesery: () => { const s = new THREE.Shape([[-0.52, 0], [0.52, 0], [0.52, 0.92], [-0.52, 0.36]].map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth: 0.66, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }).translate(0, 0.05, -0.33); return group(mesh(g, '#f9c93a', [0, 0, 0]), ...([[-0.2, 0.3, 0.38, 0.09], [0.26, 0.66, 0.38, 0.12], [0.38, 0.32, 0.38, 0.07], [0.05, 0.52, 0.38, 0.06]] as const).map(([x, y, z, r]) => ball(r, '#d99a18', [x, y, z], [1, 1, 0.35])), box([0.2, 0.32, 0.05], WOOD, [0.05, 0.02, 0.38], 0.03)) },
  fishery: () => group(ball(0.5, '#5b9bd0', [0, 0.5, 0], [1.12, 0.92, 0.72]), turn(mesh(new THREE.ConeGeometry(0.3, 0.42, 4), '#3f7fb8', [0.66, 0.56, 0]), 0, 0, 1.57), mesh(new THREE.ConeGeometry(0.2, 0.34, 4), '#3f7fb8', [0.02, 1.02, 0]), ball(0.11, '#fff', [-0.34, 0.66, 0.28]), ball(0.055, '#33231a', [-0.38, 0.67, 0.37]), box([0.24, 0.34, 0.08], WOOD, [0.02, 0.02, 0.34], 0.08), turn(mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 18), ROOF, [0.34, 0.3, 0.36]), 0, 0, 0)),
  oven: () => group(ball(0.56, '#fbf1de', [0, 0.24, 0], [1, 0.98, 0.9]), box([1.1, 0.16, 0.92], '#c7a081', [0, 0, 0], 0.05), ball(0.25, '#5b2a18', [0, 0.3, 0.38], [1, 1, 0.6]), ball(0.18, '#ff8a2b', [0, 0.27, 0.47], [1, 0.9, 0.5], 1.2), tube(0.11, 0.13, 0.42, '#c06a45', [0.2, 0.66, -0.08])),
  cellar: () => group(ball(0.62, '#8fae3a', [0, 0.02, 0], [1, 0.92, 0.85]), ball(0.3, '#c7a081', [0, 0.24, 0.42], [1, 1, 0.4]), ball(0.23, '#7fb4d6', [0, 0.23, 0.5], [1, 1, 0.3]), ...[-0.16, 0, 0.16].map((x) => turn(mesh(new THREE.ConeGeometry(0.04, 0.18, 8), '#dff2ff', [x, 0.42, 0.56], 0.2), Math.PI, 0, 0))),
  smokehouse: () => group(box([0.56, 1.0, 0.56], '#a8623b', [0, 0, 0], 0.06), box([0.72, 0.12, 0.72], '#5b2a18', [0, 1.0, 0], 0.05), tube(0.08, 0.1, 0.24, '#7b4630', [0.12, 1.1, 0]), box([0.22, 0.36, 0.05], WOOD, [0, 0, 0.28], 0.03), ...[-0.18, 0, 0.18].map((x) => ball(0.09, '#e08a4a', [x, 0.72, 0.34], [0.6, 1.4, 0.4]))),
}
const leaf = (x: number, z: number, h: number, lean: number) => turn(ball(0.12, '#6f9c33', [x, h, z], [0.55, 1.7, 0.4]), 0, 0, lean)
const WILD: Record<string, () => THREE.Group> = {
  apple: () => group(tube(0.07, 0.1, 0.4, WOOD, [0, 0, 0]), ball(0.46, '#5f9436', [0, 0.72, 0], [1.1, 0.9, 1]), ...([[-0.34, 0.62, 0.34], [0.05, 0.86, 0.42], [0.36, 0.6, 0.32], [-0.1, 0.5, 0.42], [0.3, 0.92, 0.22]] as V[]).map((p) => ball(0.1, '#e0392e', p))),
  mushroom: () => group(...([[0, 0.5, 1.15], [-0.36, 0.32, 0.85], [0.36, 0.28, 0.75]] as V[]).flatMap(([x, h, s]) => [tube(0.08 * s, 0.11 * s, h, '#fbecd2', [x, 0, 0]), ball(0.26 * s, '#a5623a', [x, h, 0], [1, 0.62, 1])])),
  honey: () => group(...[0.36, 0.42, 0.38, 0.28, 0.15].map((r, i) => ball(r, i % 2 ? '#f0ad24' : '#ffc93c', [0, 0.14 + i * 0.2, 0], [1, 0.42, 1])), ball(0.1, '#5b2a18', [0, 0.36, 0.38], [1, 1, 0.4])),
  potato: () => group(ball(0.5, '#8a5a35', [0, -0.02, 0], [1.15, 0.38, 0.8]), leaf(-0.18, -0.05, 0.42, 0.5), leaf(0.02, -0.08, 0.5, 0), leaf(0.22, -0.05, 0.4, -0.5), ...([[-0.3, 0.16, 0.26], [0.02, 0.18, 0.34], [0.32, 0.15, 0.24]] as V[]).map((p) => ball(0.14, '#dcb36a', p, [1.25, 0.9, 1]))),
  berry: () => group(...[-0.3, -0.02, 0.28].flatMap((x, i) => [leaf(x - 0.08, 0, 0.18, 0.8), leaf(x + 0.08, 0, 0.2, -0.8), turn(mesh(new THREE.ConeGeometry(0.13, 0.22, 12), '#e23b3b', [x, 0.16, 0.26 - i * 0.04]), Math.PI, 0, 0)])),
}
const unknown = () => group(...cottage('#e8d7ff'), mesh(new THREE.ConeGeometry(0.6, 0.45, 4), '#b48be0', [0, 0.72, 0]))
export const house = (kind: string) => (HOUSES[kind] ?? unknown)()
export const wild = (product: string) => (WILD[product] ?? unknown)()

/** Плитка квартала: дёрн, земля под ним и пунктир свободных участков. */
export function slab(plots: number) {
  const g = group(box([2, 0.24, 2], '#8fae3a', [0, -0.24, 0], 0.12), box([1.94, 0.3, 1.94], '#a4643a', [0, -0.5, 0], 0.1)), marks = new THREE.Group()
  for (let i = 0; i < plots; i++) { const x = plotX(i, plots), dash: THREE.Mesh[] = []; for (const [dx, dz, w, d] of [[0, -0.42, 0.16, 0.05], [0.3, -0.42, 0.16, 0.05], [-0.3, -0.42, 0.16, 0.05], [0, 0.42, 0.16, 0.05], [0.3, 0.42, 0.16, 0.05], [-0.3, 0.42, 0.16, 0.05], [0.44, 0, 0.05, 0.16], [0.44, 0.28, 0.05, 0.14], [0.44, -0.28, 0.05, 0.14], [-0.44, 0, 0.05, 0.16], [-0.44, 0.28, 0.05, 0.14], [-0.44, -0.28, 0.05, 0.14]] as const) dash.push(mesh(new THREE.BoxGeometry(w * (plots > 1 ? 0.9 : 1), 0.02, d), '#fdf0d2', [x + dx * (plots > 1 ? 0.95 : 1.15), 0.012, 0.42 + dz * 1.05])); const m = group(...dash); m.name = `lot${i}`; marks.add(m) }
  marks.name = 'lots'; g.add(marks); return g
}
export const plotX = (i: number, plots: number) => (plots > 1 ? (i - (plots - 1) / 2) * 0.96 : 0)
/** Кольцо зубов: этот квартал съедят сейчас. */
export function teeth() {
  const g = new THREE.Group(), rim = mesh(new THREE.TorusGeometry(1.42, 0.05, 8, 4, Math.PI * 2), '#c8321f', [0, 0.02, 0]); rim.rotation.set(Math.PI / 2, 0, Math.PI / 4); rim.scale.set(1, 1, 0.8)
  for (let k = 0; k < 24; k++) { const side = Math.floor(k / 6), t = ((k % 6) - 2.5) * 0.34, [x, z] = side === 0 ? [t, 1] : side === 1 ? [1, -t] : side === 2 ? [-t, -1] : [-1, t]; g.add(ball(0.14, '#fffaf0', [x, 0.04, z], [side % 2 ? 0.7 : 1.1, 0.9, side % 2 ? 1.1 : 0.7])) }
  g.add(rim); for (const c of g.children) c.castShadow = false
  return g
}
/** Язык пламени: капля с острым кончиком. */
const flame = (size: number, color: string, at: V, glow: number, lean = 0) => { const m = mesh(new THREE.LatheGeometry([[0, 0], [0.26, 0.05], [0.36, 0.24], [0.3, 0.5], [0.15, 0.78], [0.05, 1], [0, 1.1]].map(([x, y]) => new THREE.Vector2(x, y)), 16), color, at, glow); m.scale.setScalar(size); m.rotation.z = lean; m.castShadow = false; return m }
export function wagon() {
  return group(box([1.7, 0.62, 1.05], '#9a5a34', [0, 0.42, 0], 0.08), box([1.82, 0.12, 1.16], '#d19442', [0, 1.0, 0], 0.05), box([0.44, 0.6, 0.06], '#e86258', [0, 0.42, 0.55], 0.03),
    ...[-0.56, 0.56].flatMap((x) => [0.58, -0.58].map((z) => turn(mesh(new THREE.TorusGeometry(0.34, 0.1, 10, 22), '#5b2a18', [x, 0.36, z]), 0, 0, 0))),
    tube(0.5, 0.32, 0.22, '#5b2a18', [0, 1.1, 0]), flame(1, '#f4661e', [0, 1.24, 0], 0.55), flame(0.62, '#f4661e', [-0.26, 1.24, 0.05], 0.55, 0.3), flame(0.62, '#f4661e', [0.26, 1.24, 0.05], 0.55, -0.3), flame(0.62, '#ffd23f', [0, 1.24, 0.26], 0.9), ...[-0.8, 0.8].flatMap((x) => [tube(0.03, 0.03, 0.8, WOOD, [x, 1.0, 0.4]), box([0.3, 0.2, 0.03], ROOF, [x + 0.17, 1.55, 0.4], 0.01)]))
}
export function gate() {
  const arch = turn(mesh(new THREE.TorusGeometry(1.75, 0.42, 10, 24, Math.PI), '#b9a893', [0, 1.5, 0]), 0, Math.PI / 2, 0)
  return group(arch, ...[-1.75, 1.75].map((z) => box([0.9, 1.6, 0.9], '#c9b8a2', [0, 0, z], 0.12)), ...[-2.4, 2.4].map((z) => tube(0.6, 0.68, 3.4, '#b9a893', [0, 0, z])), ...[-2.4, 2.4].map((z) => mesh(new THREE.ConeGeometry(0.8, 0.9, 14), ROOF, [0, 3.85, z])))
}
export function cauldron() { return group(ball(0.55, '#4a3a34', [0, 0.5, 0], [1, 0.85, 1]), tube(0.5, 0.5, 0.08, '#6b5a50', [0, 0.82, 0]), tube(0.43, 0.43, 0.06, '#f08a24', [0, 0.86, 0], 0.4)) }
