// Место действия: дорога, каньон, небо, дальние ворота на холме. И свет: день, а на привале вечер у костра.
// Камера смотрит сверху и неба за горизонтом не видит, поэтому дальние скалы стоят ниже дороги, а небо это просто задник. Высоту скал задаём долей экрана, levelAt() переводит её в клетки.
// Светлое здесь только то, на что смотрит игрок: скалы и мостовая темнее травы.
import * as THREE from 'three'
import { clay, clayLook, water } from './clay.ts'
import { CENTER, GROUND, groundAt, levelAt, STEP, TILT } from './layout.ts'
import type { Models } from './models.ts'
import { ease, tween } from './motion.ts'
import type { Stage } from './stage.ts'

const color = (c: string) => new THREE.Color(c), { lerp, smoothstep } = THREE.MathUtils
/** Краски дня и вечера. Небо сверху вниз: верх, середина, дымка у скал. */
const DAY = { sun: color('#ffe2b8'), power: 1.9, soft: 0.42, top: color('#5fa6f5'), mid: color('#8ec2fb'), low: color('#c3c4e6'), haze: color('#9a83a6'), fire: 0 }
const DUSK = { sun: color('#8796f0'), power: 0.5, soft: 0.11, top: color('#1b2150'), mid: color('#45386f'), low: color('#8f5270'), haze: color('#3c2f55'), fire: 16 }
/** Края дороги. Ближний у зверя шире: там лежит его лапа, дальше дорога сужается под плитки. */
const CENTRE = CENTER.x, FAR_EDGE = -2.0, nearEdge = (x: number) => lerp(2.95, 2.2, smoothstep(x, -1.5, 5))

/** Постоянная случайность: место выглядит одинаково в каждом забеге. */
function dice(seed: number) { let s = seed; return (a = 0, b = 1) => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0; let t = s ^ (s >>> 12); t = Math.imul(t, 0x297a2d39); return a + (b - a) * (((t ^ (t >>> 15)) >>> 0) / 4294967296) } }

/** Голыши темнее травы, каждый своего тона. Зелень в тени скал темнее, чем на плитках. */
type Dice = ReturnType<typeof dice>
const ROAD = '#8a6456', stone = (rnd: Dice) => { const t = rnd(0.82, 1.08), w = rnd(-0.02, 0.02); return new THREE.Color(0.52 * t + w, 0.37 * t, 0.315 * t - w) }, green = (rnd: Dice, k: number) => { const t = k * rnd(0.85, 1.12); return new THREE.Color(t, t * 0.98, t * 0.86) }

/** Где стоит предмет: место, размер, поворот вокруг вертикали, подъём вдоль склона, наклон назад. */
interface Spot { at: [number, number, number]; size: [number, number, number]; turn?: number; rise?: number; lean?: number; tint?: THREE.Color }

export class Place {
  readonly root = new THREE.Group()
  /** Свет костра: его носит с собой повозка. */
  readonly fire = new THREE.PointLight('#ff9d4d', 0, 17, 0.95)
  private readonly stage: Stage
  private readonly models: Models
  private readonly sky: THREE.ShaderMaterial
  private readonly fog = new THREE.Fog('#ffffff', 31.5, 80)
  /** Вода течёт и вечером остаётся синей. */
  private readonly stream = water()
  /** Пейзаж без бликов: на экране его больше всего, а смотрят не на него. */
  private readonly plain = clay(new THREE.MeshLambertMaterial({ name: 'matte', vertexColors: true }))
  /** Облака без дымки, поэтому вечером темнеют сами. */
  private readonly clear = clay(new THREE.MeshLambertMaterial({ name: 'matte', vertexColors: true, fog: false }))
  private dark = 0
  private glow = 1

  constructor(stage: Stage, models: Models) {
    this.stage = stage; this.models = models
    this.sky = new THREE.ShaderMaterial({
      depthWrite: false, toneMapped: false, fog: false,
      uniforms: { top: { value: DAY.top.clone() }, mid: { value: DAY.mid.clone() }, low: { value: DAY.low.clone() }, day: { value: 1 } },
      vertexShader: 'varying float h; varying vec2 at; void main() { h = position.y * 0.5 + 0.5; at = position.xy; gl_Position = vec4( position.xy, 1.0, 1.0 ); }',
      // Солнце за левым верхним углом: тёплое сияние и мягкие лучи.
      fragmentShader: 'varying float h; varying vec2 at; uniform vec3 top, mid, low; uniform float day;\n#define GRADE day\nvoid main() { vec2 s = vec2( ( at.x + 1.02 ) * 1.78, 1.06 - at.y ); float far = length( s ), a = atan( s.y, s.x ), ray = 0.72 + 0.28 * sin( a * 26.0 + 1.3 * sin( a * 9.0 ) ); vec3 c = mix( mix( low, mid, smoothstep( 0.62, 0.84, h ) ), top, smoothstep( 0.82, 1.0, h ) ); gl_FragColor = vec4( mix( c, vec3( 1.0, 0.86, 0.60 ), day * 0.8 * exp( - far * 2.2 ) * mix( 1.0, ray, smoothstep( 0.1, 0.5, far ) ) ), 1.0 );\n#include <colorspace_fragment>\n#include <dithering_fragment>\n}',
    })
    const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sky); back.frustumCulled = false; back.renderOrder = 100; back.name = 'sky'
    this.root.add(back); stage.scene.fog = this.fog
    this.road(); this.near(); this.canyon(); this.hill()
    // Сначала рисуются зверь и кварталы, за ними пейзаж, небо последним: того, что закрыто, видеокарта не считает.
    this.root.traverse((o) => { if (o instanceof THREE.Group) o.renderOrder = 1 })
    this.dusk(0)
  }

  /** Дымка начинается сразу за лентой, как бы далеко ни стояла камера. */
  fit(camera: THREE.PerspectiveCamera) { const far = camera.position.z / Math.cos(THREE.MathUtils.degToRad(TILT)); this.fog.near = far + 3; this.fog.far = far + 42 }

  /** 0 день, 1 вечер: солнце гаснет, небо темнеет, у костра светло. */
  dusk(k: number) {
    this.dark = k
    const u = this.sky.uniforms, mix = THREE.MathUtils.lerp
    ;(u.top!.value as THREE.Color).lerpColors(DAY.top, DUSK.top, k); (u.mid!.value as THREE.Color).lerpColors(DAY.mid, DUSK.mid, k); (u.low!.value as THREE.Color).lerpColors(DAY.low, DUSK.low, k); u.day!.value = 1 - k
    this.fog.color.lerpColors(DAY.haze, DUSK.haze, k)
    this.stage.sun.color.lerpColors(DAY.sun, DUSK.sun, k); this.stage.sun.intensity = mix(DAY.power, DUSK.power, k); this.stage.scene.environmentIntensity = mix(DAY.soft, DUSK.soft, k)
    this.clear.color.setRGB(mix(1, 0.62, k), mix(1, 0.52, k), mix(1, 0.9, k)); this.stream.dusk(k); clayLook.grade.value = 1 - 0.8 * k
    this.flicker(this.glow); this.stage.invalidate()
  }
  night(on: boolean, seconds = 1.1) { const from = this.dark, to = on ? 1 : 0, turn = ++this.turn; return from === to ? Promise.resolve() : tween(this.stage, seconds, (k) => { if (turn === this.turn) this.dusk(from + (to - from) * k) }, ease.inOut) }
  /** Который по счёту вечер или рассвет: новый отменяет прежний. */
  private turn = 0
  /** Огонь дрожит: яркость света около единицы. */
  flicker(glow: number) { this.glow = glow; this.fire.intensity = DUSK.fire * this.dark * glow }
  /** Вода бежит: сцена зовёт двенадцать раз в секунду вместе с пламенем. */
  flow(t: number) { this.stream.at(t) }

  /** Много одинаковых предметов одним вызовом. Дальние не бросают теней и не ловят их. */
  private many(name: string, spots: readonly Spot[], shadow = false) {
    const group = this.models.many(name, spots.map((s) => new THREE.Matrix4().compose(new THREE.Vector3(...s.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(-(s.lean ?? 0), s.turn ?? 0, s.rise ?? 0, 'YXZ')), new THREE.Vector3(...s.size))))
    group.traverse((o) => { if (!(o instanceof THREE.InstancedMesh)) return; if ((o.material as THREE.Material).name === 'matte') o.material = this.plain; o.castShadow = o.receiveShadow = shadow; if (spots[0]?.tint) spots.forEach((s, i) => o.setColorAt(i, s.tint!)) })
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
    const m = new THREE.Mesh(g, this.plain); m.receiveShadow = true; m.renderOrder = 2; this.root.add(m); return m      // после голышей: под ними полотна не видно
  }
  /** Мостовая: голыши рядами вразбежку, каждый чуть другой. */
  private pave(from: number, to: number, size: number, seed: number) {
    const rnd = dice(seed), lists: Spot[][] = [[], [], []]
    for (let row = 0, z = 2.82; z > FAR_EDGE + 0.1; row++, z -= size * 0.88) for (let x = from + (row % 2) * size * 0.5; x < to; x += size) {
      const px = x + rnd(-0.05, 0.05), pz = z + rnd(-0.04, 0.04), r = size * rnd(0.5, 0.555); if (pz > nearEdge(px) - 0.1) continue
      lists[Math.floor(rnd(0, 2.999))]!.push({ at: [px, groundAt(px) - 0.02, pz], size: [r * rnd(0.98, 1.1), 1, r * rnd(0.84, 0.94)], turn: rnd(0, 6.28), tint: stone(rnd) })
    }
    lists.forEach((spots, i) => this.many(`cobble${i}`, spots, true).traverse((o) => { o.castShadow = false }))
  }

  private road() {
    const line: THREE.Vector3[] = [], wide: number[] = []
    for (let x = -26; x <= 30; x += 1) { line.push(new THREE.Vector3(x, groundAt(x) - 0.03, (nearEdge(x) + FAR_EDGE) / 2)); wide.push(nearEdge(x) - FAR_EDGE) }
    this.strip(line, (t) => wide[Math.round(t * (wide.length - 1))]!, ROAD)
    this.pave(-9.5, 18, 0.56, 3)
    // Забор по дальнему краю дороги, кусты у столбиков.
    const rnd = dice(8), fence: Spot[] = [], bush: Spot[] = []
    for (let x = -10; x < 19; x += 1.5) fence.push({ at: [x, groundAt(x) - 0.04, FAR_EDGE - 0.12], size: [1, 1, 1], turn: rnd(-0.03, 0.03) })
    for (let x = -10; x < 19; x += rnd(1.6, 3.4)) { const s = rnd(0.7, 1.2); bush.push({ at: [x, groundAt(x) - 0.12, FAR_EDGE - 0.45 + rnd(-0.2, 0.1)], size: [s, s, s], turn: rnd(0, 6), tint: green(rnd, 0.8) }) }
    this.many('fence', fence, true); this.many('bush', bush, true)
  }

  /** Передний край: пласты скал под дорогой, кусты на них, справа водопад. Ниже начинается стол. */
  private near() {
    const rnd = dice(21), rocks: Spot[][] = [[], [], []], bush: Spot[] = [], at = 12.8
    // Каждый ряд: отступ от края дороги, верх, разброс высоты и где он расступается перед водой. Ближний ряд первым: что он закрыл, видеокарта уже не считает.
    for (const [off, top, loose, gap] of [[3.2, -2.45, 0.2, 3.4], [2.25, -1.74, 0.26, 2.3], [1.35, -1.06, 0.24, 1.7], [0.5, -0.54, 0.09, 1.72]] as const) for (let x = -9 + rnd(0, 1); x < 19; x += rnd(1.02, 1.5)) {
      if (Math.abs(x - at) < gap) continue
      const s = rnd(0.74, 1), high = s * rnd(0.95, 1.1), y = top + groundAt(x) - GROUND + rnd(-loose, loose), tone = rnd(0.86, 1.1), z = nearEdge(x) + off + rnd(-0.12, 0.12)
      rocks[Math.floor(rnd(0, 2.999))]!.push({ at: [x, y - 2.5 * high, z], size: [s, high, s], turn: rnd(-0.13, 0.13), tint: new THREE.Color(tone * 0.66, tone * rnd(0.56, 0.62), tone * rnd(0.72, 0.82)) })
      if (rnd() < 0.34) { const b = rnd(0.6, 1.15); bush.push({ at: [x + rnd(-0.6, 0.6), y - 0.12, z + rnd(-0.3, 0.5)], size: [b, b, b], turn: rnd(0, 6), tint: green(rnd, 0.66) }) }
    }
    rocks.forEach((spots, i) => this.many(`rock${i}`, spots, true)); this.many('bush', bush, true)
    const fall = this.models.make('fall'); fall.position.set(at, groundAt(at) - 1.62, nearEdge(at) + 1.15); fall.scale.x = 1.14; fall.traverse((o) => { if (o instanceof THREE.Mesh) o.material = this.stream.material }); this.root.add(fall)
    // Тень под краем дороги: стена идёт вдоль её подъёма, поэтому небо в щель не заглядывает.
    const wall = new THREE.PlaneGeometry(90, 9, 90, 1), spot = wall.attributes.position!, paint = color('#5c2f2a'), tint: number[] = []
    for (let i = 0; i < spot.count; i++) { const x = spot.getX(i); spot.setY(i, spot.getY(i) > 0 ? groundAt(x) - 0.04 : -9); spot.setZ(i, nearEdge(x) - 0.03); tint.push(paint.r, paint.g, paint.b) }
    wall.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); const deep = new THREE.Mesh(wall, this.clear); deep.renderOrder = 2; this.root.add(deep)
    // Забор вдоль переднего края у повозки, как на образце.
    const fence: Spot[] = []
    for (let x = 11.6; x < 20; x += 1.42) fence.push({ at: [x, groundAt(x) - 0.06, nearEdge(x) - 0.2], size: [0.95, 0.95, 0.95], turn: rnd(-0.03, 0.03) })
    this.many('fence', fence, true)
  }

  /** Каньон за дорогой: отвесные стены рядами, чем дальше, тем лиловее. Стены чуть отклонены назад: сверху виден не их верх, а лицо, как на образце. Верх ровный: кварталы читаются первыми. */
  private canyon() {
    const rnd = dice(34), rocks: Spot[][] = [[], [], []], trees: Spot[] = [], bush: Spot[] = [], lean = 0.36
    // Каждый ряд: глубина верха, на какой доле экрана он виден, высота столба, шаг, ширина, сколько деревьев.
    for (const [z, part, high, step, wide, lush] of [[-9.0, 0.342, 8, 1.75, 2.35, 0.16], [-13.8, 0.272, 9.5, 2.5, 3.4, 0.16], [-19.5, 0.224, 11, 3.3, 4.6, 0.08], [-26, 0.192, 12, 4.3, 6.2, 0]] as const) for (let x = -20 + rnd(0, step); x < 32; x += step * rnd(0.8, 1.15)) {
      if (z > -10 && x > 15.2 && x < 20.8) continue
      // Площадки одной высоты по три-четыре столба: силуэт получается столовыми горами, а не зубьями.
      const mesa = Math.round(1.3 * Math.sin(x * 0.27 + z) + 0.9 * Math.sin(x * 0.61 + z * 2)) * 0.4, y = levelAt(z, part) + mesa * (wide / 3) + rnd(-0.06, 0.06), w = wide * rnd(0.92, 1.25), tone = rnd(0.82, 1.1), far = (-z - 9) / 17, deep = z + rnd(-0.35, 0.35)
      rocks[Math.floor(rnd(0, 2.999))]!.push({ at: [x, y - high * Math.cos(lean), deep + high * Math.sin(lean)], size: [w, high / 4, w * 0.8], turn: rnd(-0.18, 0.18), lean, tint: new THREE.Color(tone * lerp(0.56, 0.5, far), tone * lerp(0.44, 0.42, far), tone * lerp(0.5, 0.86, far)) })
      if (rnd() < lush) { const s = rnd(0.5, 0.75) * (0.5 + wide / 5); trees.push({ at: [x + rnd(-0.4, 0.4), y - 0.1, deep - 0.2], size: [s, s, s], turn: rnd(0, 6), tint: green(rnd, 0.46) }) } else if (rnd() < lush + 0.15) { const s = rnd(0.9, 1.4) * (0.5 + wide / 5); bush.push({ at: [x + rnd(-0.5, 0.5), y - 0.12, deep], size: [s, s * 0.8, s], turn: rnd(0, 6), tint: green(rnd, 0.46) }) }
    }
    // Кроны из ущелья видны в промежутках между кварталами: за яблоней зелени быть не должно.
    for (let i = -1; i < 7; i++) for (let n = 0; n < 2; n++) { if (rnd() < 0.3) continue; const z = -5.2 - n * 1.3 + rnd(-0.3, 0.3), x = CENTRE + ((i + 0.5) * STEP - CENTRE) * (1 - (z + 1) * 0.028) + rnd(-0.32, 0.32), s = rnd(0.8, 1.15); trees.push({ at: [x, levelAt(z, rnd(0.40, 0.425)) - 1.5 * s, z], size: [s, s, s], turn: rnd(0, 6), tint: green(rnd, 0.42) }) }
    rocks.forEach((spots, i) => this.many(`cliff${i}`, spots)); this.many('tree', trees); this.many('bush', bush)
    this.many('cloud', ([[-7.4, 0.075, -25, 1.7], [18.4, 0.085, -27, 2.1], [27, 0.09, -26, 1.8]] as const).map(([x, part, z, s]) => ({ at: [x, levelAt(z, part), z], size: [s, s, s] }))).traverse((o) => { if (o instanceof THREE.Mesh) o.material = this.clear })
  }

  /** Холм с воротами справа вдали: туда едет повозка. */
  private hill() {
    const gate = this.models.make('gate'); gate.name = 'far-gate'
    gate.position.set(18.05, levelAt(-13, 0.224), -13); gate.scale.setScalar(0.50); gate.rotation.y = -0.10; gate.traverse((o) => { o.castShadow = o.receiveShadow = false; if (o instanceof THREE.Mesh && o.name !== 'light') o.material = this.plain }); this.root.add(gate)
    // Свет в воротах виден сквозь дымку: туда мы и едем.
    const light = gate.getObjectByName('light') as THREE.Mesh; light.material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
    const path = new THREE.CatmullRomCurve3([[14.6, -0.2, -1.0], [15.9, -0.8, -3.2], [17.2, -1.97, -6.0], [18.05, -3.12, -9.6], [18.02, -3.74, -12.8]].map(([x, y, z]) => new THREE.Vector3(x, y, z))).getSpacedPoints(32)
    this.strip(path, (t) => 2.9 - 1.35 * t, ROAD)
    const rnd = dice(55), bush: Spot[] = [], rocks: Spot[] = [], stones: Spot[][] = [[], [], []], fence: Spot[] = [], way = new THREE.Vector3(), side = new THREE.Vector3()
    let since = 1
    for (const [i, p] of path.entries()) {
      const next = path[Math.min(i + 1, path.length - 1)]!, wide = 2.9 - 1.35 * (i / (path.length - 1)), long = way.subVectors(next, p).length(); if (i < path.length - 1) side.copy(way).setY(0).normalize().set(way.z, 0, -way.x).normalize()
      for (let s = -wide / 2 + 0.25; s < wide / 2 - 0.1; s += 0.5) { const r = rnd(0.21, 0.25); stones[Math.floor(rnd(0, 2.999))]!.push({ at: [p.x + side.x * (s + (i % 2) * 0.25), p.y + 0.02, p.z + side.z * (s + (i % 2) * 0.25)], size: [r, 1, r * 0.9], turn: rnd(0, 6), tint: stone(rnd) }) }
      // Забор по обеим сторонам, звено за звеном, кусты за ним изредка.
      if ((since += long) >= 1.35 && i > 3 && i < path.length - 2) { since = 0; for (const s of [-1, 1]) fence.push({ at: [p.x + side.x * s * (wide / 2 + 0.05), p.y - 0.05, p.z + side.z * s * (wide / 2 + 0.05)], size: [0.92, 0.85, 0.85], turn: Math.atan2(-way.z, way.x), rise: Math.atan2(way.y, Math.hypot(way.x, way.z)) }) }
      if (rnd() < 0.2) { const s = rnd() < 0.5 ? -1 : 1, size = rnd(0.8, 1.2); bush.push({ at: [p.x + side.x * s * (wide / 2 + 0.6), p.y - 0.25, p.z + side.z * s * (wide / 2 + 0.6)], size: [size, size, size], turn: rnd(0, 6), tint: green(rnd, 0.55) }) }
      // Насыпь под дорогой к воротам.
      if (i % 3 === 0) rocks.push({ at: [p.x + rnd(-0.2, 0.2), p.y - 6.34, p.z - 0.2], size: [4.4 - i * 0.05, 1.5, 3.2], turn: rnd(-0.12, 0.12), tint: new THREE.Color(0.56, 0.46, 0.56) })
    }
    this.many('bush', bush); this.many('cliff1', rocks); this.many('fence', fence); stones.forEach((spots, i) => this.many(`cobble${i}`, spots))
  }
}
