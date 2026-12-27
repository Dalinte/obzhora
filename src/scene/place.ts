// Место действия: дорога, каньон, небо, дальние ворота на холме. И свет: день, а на привале вечер у костра.
// Камера смотрит сверху и неба за горизонтом не видит, поэтому дальние скалы стоят ниже дороги, а небо это просто задник.
import * as THREE from 'three'
import { clay } from './clay.ts'
import { GROUND, groundAt, TILT } from './layout.ts'
import type { Models } from './models.ts'
import { ease, tween } from './motion.ts'
import type { Stage } from './stage.ts'

const color = (c: string) => new THREE.Color(c)
/** Краски дня и вечера. Небо сверху вниз: верх, середина, дымка у скал. */
const DAY = { sun: color('#ffe2b8'), power: 1.9, soft: 0.42, top: color('#5fa6f5'), mid: color('#9dccfa'), low: color('#c9b3cf'), haze: color('#a0809c'), fire: 0 }
const DUSK = { sun: color('#8796f0'), power: 0.42, soft: 0.095, top: color('#1b2150'), mid: color('#45386f'), low: color('#8f5270'), haze: color('#3c2f55'), fire: 15 }

/** Постоянная случайность: место выглядит одинаково в каждом забеге. */
function dice(seed: number) { let s = seed; return (a = 0, b = 1) => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0; let t = s ^ (s >>> 12); t = Math.imul(t, 0x297a2d39); return a + (b - a) * (((t ^ (t >>> 15)) >>> 0) / 4294967296) } }

/** Где стоит предмет: место, размер, поворот вокруг вертикали и подъём вдоль склона. */
interface Spot { at: [number, number, number]; size: [number, number, number]; turn?: number; rise?: number; tint?: THREE.Color }

export class Place {
  readonly root = new THREE.Group()
  /** Свет костра: его носит с собой повозка. */
  readonly fire = new THREE.PointLight('#ff9d4d', 0, 17, 0.95)
  private readonly stage: Stage
  private readonly models: Models
  private readonly sky: THREE.ShaderMaterial
  private readonly fog = new THREE.Fog('#ffffff', 31.5, 66)
  /** Облака без дымки, поэтому вечером темнеют сами. */
  private readonly clear = clay(new THREE.MeshStandardMaterial({ name: 'matte', vertexColors: true, roughness: 1, fog: false }))
  private dark = 0
  private glow = 1

  constructor(stage: Stage, models: Models) {
    this.stage = stage; this.models = models
    this.sky = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, fog: false,
      uniforms: { top: { value: DAY.top.clone() }, mid: { value: DAY.mid.clone() }, low: { value: DAY.low.clone() } },
      vertexShader: 'varying float h; void main() { h = position.y * 0.5 + 0.5; gl_Position = vec4( position.xy, 1.0, 1.0 ); }',
      fragmentShader: 'varying float h; uniform vec3 top, mid, low; void main() { gl_FragColor = vec4( mix( mix( low, mid, smoothstep( 0.58, 0.82, h ) ), top, smoothstep( 0.80, 1.0, h ) ), 1.0 );\n#include <colorspace_fragment>\n}',
    })
    const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sky); back.frustumCulled = false; back.renderOrder = -100; back.name = 'sky'
    this.root.add(back); stage.scene.fog = this.fog
    this.road(); this.near(); this.canyon(); this.hill()
    this.dusk(0)
  }

  /** Дымка начинается сразу за лентой, как бы далеко ни стояла камера. */
  fit(camera: THREE.PerspectiveCamera) { const far = camera.position.z / Math.cos(THREE.MathUtils.degToRad(TILT)); this.fog.near = far + 1.2; this.fog.far = far + 26 }

  /** 0 день, 1 вечер: солнце гаснет, небо темнеет, у костра светло. */
  dusk(k: number) {
    this.dark = k
    const u = this.sky.uniforms, mix = THREE.MathUtils.lerp
    ;(u.top!.value as THREE.Color).lerpColors(DAY.top, DUSK.top, k); (u.mid!.value as THREE.Color).lerpColors(DAY.mid, DUSK.mid, k); (u.low!.value as THREE.Color).lerpColors(DAY.low, DUSK.low, k)
    this.fog.color.lerpColors(DAY.haze, DUSK.haze, k)
    this.stage.sun.color.lerpColors(DAY.sun, DUSK.sun, k); this.stage.sun.intensity = mix(DAY.power, DUSK.power, k); this.stage.scene.environmentIntensity = mix(DAY.soft, DUSK.soft, k)
    this.clear.color.setRGB(mix(1, 0.62, k), mix(1, 0.52, k), mix(1, 0.9, k))
    this.flicker(this.glow); this.stage.invalidate()
  }
  night(on: boolean, seconds = 1.1) { const from = this.dark, to = on ? 1 : 0; return from === to ? Promise.resolve() : tween(this.stage, seconds, (k) => this.dusk(from + (to - from) * k), ease.inOut) }
  /** Огонь дрожит: яркость света около единицы. */
  flicker(glow: number) { this.glow = glow; this.fire.intensity = DUSK.fire * this.dark * glow }

  /** Много одинаковых предметов одним вызовом. Дальние не бросают теней и не ловят их. */
  private many(name: string, spots: readonly Spot[], shadow = false) {
    const group = this.models.many(name, spots.map((s) => new THREE.Matrix4().compose(new THREE.Vector3(...s.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.turn ?? 0, s.rise ?? 0, 'YXZ')), new THREE.Vector3(...s.size))))
    group.traverse((o) => { if (!(o instanceof THREE.InstancedMesh)) return; o.castShadow = o.receiveShadow = shadow; if (spots[0]?.tint) spots.forEach((s, i) => o.setColorAt(i, s.tint!)) })
    this.root.add(group); return group
  }
  /** Полотно вдоль линии: слева и справа от неё по полширины. */
  private strip(path: readonly THREE.Vector3[], wide: (t: number) => number, paint: string) {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], index: number[] = [], c = color(paint), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    path.forEach((p, i) => {
      side.subVectors(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(i - 1, 0)]!).cross(up).normalize().multiplyScalar(wide(i / (path.length - 1)) / 2)
      for (const s of [1, -1]) { pos.push(p.x + side.x * s, p.y, p.z + side.z * s); nor.push(0, 1, 0); col.push(c.r, c.g, c.b) }
      if (i) { const a = i * 2; index.push(a - 2, a, a - 1, a, a + 1, a - 1) }
    })
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index)
    const m = new THREE.Mesh(g, clay(new THREE.MeshStandardMaterial({ name: 'matte', vertexColors: true, roughness: 0.9 }))); m.receiveShadow = true; this.root.add(m); return m
  }
  /** Мостовая: голыши рядами вразбежку, каждый чуть другой. */
  private pave(from: number, to: number, near: number, far: number, y: (x: number, z: number) => number, size: number, seed: number) {
    const rnd = dice(seed), lists: Spot[][] = [[], [], []]
    for (let row = 0, z = near; z > far; row++, z -= size * 0.88) for (let x = from + (row % 2) * size * 0.5; x < to; x += size) {
      const px = x + rnd(-0.05, 0.05), pz = z + rnd(-0.04, 0.04), r = size * rnd(0.50, 0.555), tone = rnd(0.80, 0.97), warm = rnd(-0.025, 0.025)
      lists[Math.floor(rnd(0, 2.999))]!.push({ at: [px, y(px, pz), pz], size: [r * rnd(0.98, 1.1), 1, r * rnd(0.84, 0.94)], turn: rnd(0, 6.28), tint: new THREE.Color(0.80 * tone + warm, 0.665 * tone, 0.58 * tone - warm) })
    }
    lists.forEach((spots, i) => this.many(`cobble${i}`, spots, true).traverse((o) => { o.castShadow = false }))
  }

  private road() {
    const line: THREE.Vector3[] = []
    for (let x = -26; x <= 30; x += 2) line.push(new THREE.Vector3(x, groundAt(x) - 0.03, 0.45))
    this.strip(line, () => 4.9, '#cfac98')
    this.pave(-9.5, 18, 2.72, -1.9, (x) => groundAt(x) - 0.02, 0.56, 3)
    // Забор по дальнему краю дороги, кусты у столбиков.
    const rnd = dice(8), fence: Spot[] = [], bush: Spot[] = []
    for (let x = -10; x < 19; x += 1.5) fence.push({ at: [x, groundAt(x) - 0.04, -2.12], size: [1, 1, 1], turn: rnd(-0.03, 0.03) })
    for (let x = -10; x < 19; x += rnd(1.6, 3.4)) { const s = rnd(0.7, 1.2); bush.push({ at: [x, groundAt(x) - 0.12, -2.45 + rnd(-0.2, 0.1)], size: [s, s, s], turn: rnd(0, 6) }) }
    this.many('fence', fence, true); this.many('bush', bush, true)
  }

  /** Передний край: пласты скал под дорогой, кусты на них, справа водопад. Ниже начинается стол. */
  private near() {
    const rnd = dice(21), rocks: Spot[][] = [[], [], []], bush: Spot[] = [], at = 12.35
    // Каждый ряд: глубина, верх, разброс высоты и где он расступается перед водой.
    for (const [z, top, loose, gap] of [[3.42, -0.54, 0.09, 1.45], [4.25, -1.02, 0.24, 1.7], [5.15, -1.65, 0.26, 2.3], [6.1, -2.3, 0.2, 3.4]] as const) for (let x = -9 + rnd(0, 1); x < 19; x += rnd(1.02, 1.5)) {
      if (Math.abs(x - at) < gap) continue
      const s = rnd(0.74, 1), high = s * rnd(0.95, 1.1), y = top + groundAt(x) - GROUND + rnd(-loose, loose), tone = rnd(0.88, 1.08)
      rocks[Math.floor(rnd(0, 2.999))]!.push({ at: [x, y - 2.5 * high, z + rnd(-0.12, 0.12)], size: [s, high, s], turn: rnd(-0.13, 0.13), tint: new THREE.Color(tone, tone * rnd(0.94, 1.02), tone * rnd(0.92, 1.04)) })
      if (rnd() < 0.34) { const b = rnd(0.6, 1.15); bush.push({ at: [x + rnd(-0.6, 0.6), y - 0.12, z + rnd(-0.35, 0.4)], size: [b, b, b], turn: rnd(0, 6) }) }
    }
    rocks.forEach((spots, i) => this.many(`rock${i}`, spots, true)); this.many('bush', bush, true)
    this.many('fall', [{ at: [at, groundAt(at) - 1.62, 4.05], size: [1.14, 1, 1] }], true)
    // Тень под краем дороги: стена идёт вдоль её подъёма, поэтому небо в щель не заглядывает.
    const wall = new THREE.PlaneGeometry(90, 9, 45, 1), spot = wall.attributes.position!, paint = color('#7d433b'), tint: number[] = []
    for (let i = 0; i < spot.count; i++) { spot.setY(i, spot.getY(i) > 0 ? groundAt(spot.getX(i)) - 0.04 : -9); tint.push(paint.r, paint.g, paint.b) }
    wall.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
    const deep = new THREE.Mesh(wall, this.clear); deep.position.z = 2.88; this.root.add(deep)
    // Забор вдоль переднего края у повозки, как на образце.
    const fence: Spot[] = []
    for (let x = 11.3; x < 20; x += 1.42) fence.push({ at: [x, groundAt(x) - 0.06, 2.72], size: [0.95, 0.95, 0.95], turn: rnd(-0.03, 0.03) })
    this.many('fence', fence, true)
  }

  /** Каньон за дорогой: стены рядами, чем дальше, тем бледнее. Ширина ряда как раз на кадр с запасом на длинную ленту. Верх у них ровный и невысокий: кварталы читаются первыми. */
  private canyon() {
    const rnd = dice(34), rocks: Spot[][] = [[], [], []], trees: Spot[] = [], bush: Spot[] = []
    // Каждый ряд: глубина, верх, высота столба, шаг, ширина, сколько деревьев.
    for (const [z, top, high, step, wide, green] of [[-6.6, -2.7, 6, 1.5, 1.9, 0.20], [-9.0, -1.9, 8, 1.9, 2.4, 0.16], [-13.5, -3.3, 9, 2.4, 3.2, 0.12], [-18.5, -5.0, 11, 3.1, 4.2, 0.05], [-24, -6.4, 12, 4.0, 5.6, 0]] as const) for (let x = -18.5 + rnd(0, step); x < 30; x += step * rnd(0.8, 1.15)) {
      // Площадки одной высоты по три-четыре столба: силуэт получается столовыми горами, а не зубьями.
      const mesa = Math.round(1.3 * Math.sin(x * 0.27 + z) + 0.9 * Math.sin(x * 0.61 + z * 2)) * 0.42, open = x > 12.8 && x < 20.5 && z > -14 ? 2.6 + (z + 14) * 0.14 : 0, y = top + mesa * (wide / 2.8) - open + rnd(-0.07, 0.07), w = wide * rnd(0.92, 1.25), tone = rnd(0.90, 1.05)
      rocks[Math.floor(rnd(0, 2.999))]!.push({ at: [x, y - high, z + rnd(-0.4, 0.4)], size: [w, high / 4, w * 0.9], turn: rnd(-0.22, 0.22), tint: new THREE.Color(tone * 0.90, tone * 0.82, tone * 0.90) })
      if (open) continue
      if (rnd() < green) { const s = rnd(0.55, 0.85) * (wide / 2.4); trees.push({ at: [x + rnd(-0.4, 0.4), y - 0.08, z + 0.3], size: [s, s, s], turn: rnd(0, 6) }) } else if (rnd() < green + 0.12) { const s = rnd(0.9, 1.5) * (wide / 2.6); bush.push({ at: [x + rnd(-0.5, 0.5), y - 0.12, z + 0.5], size: [s, s * 0.8, s], turn: rnd(0, 6) }) }
    }
    rocks.forEach((spots, i) => this.many(`cliff${i}`, spots)); this.many('tree', trees); this.many('bush', bush)
    this.many('cloud', [{ at: [-2.4, -4.6, -25], size: [1.7, 1.7, 1.7] }, { at: [17.2, -5.6, -27], size: [2.2, 2.0, 2.0] }, { at: [27, -4.2, -26], size: [1.8, 1.8, 1.8] }]).traverse((o) => { if (o instanceof THREE.Mesh) o.material = this.clear })
  }

  /** Холм с воротами справа вдали: туда едет повозка. */
  private hill() {
    const gate = this.models.make('gate'); gate.name = 'far-gate'
    const at = new THREE.Vector3(16.4, -3.30, -13.0)
    gate.position.copy(at); gate.scale.setScalar(0.60); gate.rotation.y = -0.10; gate.traverse((o) => { o.castShadow = o.receiveShadow = false }); this.root.add(gate)
    // Свет в воротах виден сквозь дымку: туда мы и едем.
    const light = gate.getObjectByName('light') as THREE.Mesh; light.material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
    const path = new THREE.CatmullRomCurve3([[15.0, -0.22, -1.2], [17.0, -0.45, -3.2], [17.9, -1.10, -6.0], [17.3, -2.25, -9.6], [16.45, -3.24, -12.8]].map(([x, y, z]) => new THREE.Vector3(x, y, z))).getSpacedPoints(32)
    this.strip(path, (t) => 3.0 - 1.25 * t, '#cfac98')
    const rnd = dice(55), bush: Spot[] = [], rocks: Spot[] = [], stones: Spot[][] = [[], [], []], fence: Spot[] = [], way = new THREE.Vector3(), side = new THREE.Vector3()
    let since = 1
    for (const [i, p] of path.entries()) {
      const next = path[Math.min(i + 1, path.length - 1)]!, wide = 3.0 - 1.25 * (i / (path.length - 1)), long = way.subVectors(next, p).length(); if (i < path.length - 1) side.copy(way).setY(0).normalize().set(way.z, 0, -way.x).normalize()
      for (let s = -wide / 2 + 0.25; s < wide / 2 - 0.1; s += 0.5) { const r = rnd(0.21, 0.25), tone = rnd(0.82, 0.98); stones[Math.floor(rnd(0, 2.999))]!.push({ at: [p.x + side.x * (s + (i % 2) * 0.25), p.y + 0.02, p.z + side.z * (s + (i % 2) * 0.25)], size: [r, 1, r * 0.9], turn: rnd(0, 6), tint: new THREE.Color(0.82 * tone, 0.68 * tone, 0.59 * tone) }) }
      // Забор по обеим сторонам, звено за звеном, кусты за ним изредка.
      if ((since += long) >= 1.35 && i > 3 && i < path.length - 2) { since = 0; for (const s of [-1, 1]) fence.push({ at: [p.x + side.x * s * (wide / 2 + 0.05), p.y - 0.05, p.z + side.z * s * (wide / 2 + 0.05)], size: [0.92, 0.85, 0.85], turn: Math.atan2(-way.z, way.x), rise: Math.atan2(way.y, Math.hypot(way.x, way.z)) }) }
      if (rnd() < 0.16) { const s = rnd() < 0.5 ? -1 : 1, size = rnd(0.8, 1.2); bush.push({ at: [p.x + side.x * s * (wide / 2 + 0.6), p.y - 0.25, p.z + side.z * s * (wide / 2 + 0.6)], size: [size, size, size], turn: rnd(0, 6) }) }
      // Насыпь под дорогой к воротам.
      if (i % 3 === 0) rocks.push({ at: [p.x + rnd(-0.2, 0.2), p.y - 6.34, p.z - 0.2], size: [4.6 - i * 0.05, 1.5, 3.4], turn: rnd(-0.12, 0.12), tint: new THREE.Color(0.90, 0.82, 0.90) })
    }
    this.many('bush', bush); this.many('cliff1', rocks); this.many('fence', fence); stones.forEach((spots, i) => this.many(`cobble${i}`, spots))
  }
}
