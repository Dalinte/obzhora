// Поле: лента кварталов, здания, повозка. Состояние забега не хранит, показывает то, что велят. Дорогу, каньон и свет держит place.ts.
import * as THREE from 'three'
import type { Block, BuildingId, House, Uid } from '../core/types.ts'
import { clay } from './clay.ts'
import { BACK, blockAt, frame, FRONT, groundAt, labelAt, plotAt, SIGN, sizeOf, WILD, wildAt, wildSize } from './layout.ts'
import type { Models } from './models.ts'
import { ghost } from './models.ts'
import { ease, tween } from './motion.ts'
import { Place } from './place.ts'
import { Picker, type Stage } from './stage.ts'

interface Body { id: Uid; /** Что на нём растёт: в новом городе тот же номер квартала бывает у другого растения. */ land: string; group: THREE.Group; wild: THREE.Object3D; houses: Map<Uid, THREE.Object3D>; lots: THREE.Object3D[]; plots: number; ring: THREE.Object3D; shine: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; /** Отблеск на траве: кольцо зубов прячет сияние под плиткой. */ veil: THREE.Mesh }
/** Где стоят ворота, в которых застрял зверь: вокруг его шеи, проёмом к игроку. */
const GATE = { x: -2.7, z: 0.75, turn: -0.85 }
/** Рыба теряет свежесть: та же краска, но светлее и серее. Оттенков всего четыре, у каждого один материал на всех. */
const pales = new Map<number, THREE.Material>()
function pale(from: THREE.MeshStandardMaterial, k: number): THREE.Material {
  // Первой всегда приходит краска из файла: от неё считаются остальные.
  if (!pales.size) pales.set(0, from)
  let m = pales.get(k)
  if (!m) { const c = new THREE.MeshStandardMaterial().copy(pales.get(0) as THREE.MeshStandardMaterial); c.color.setRGB(1 + 0.25 * k, 1 + 0.06 * k, 1 - 0.10 * k); pales.set(k, m = clay(c)) }
  return m
}
/** reach: сюда дотягивается помощник, над которым мышь. */
export type Shine = 'dish' | 'upgrade' | 'free' | 'reach'
const SHINE: Record<Shine, string> = { dish: '#ffd23f', upgrade: '#8fdc3a', free: '#fff4de', reach: '#6fe0ff' }
/** Радиус колеса повозки и её размер. Повозка стоит чуть боком: виден борт и передок с фонарём. */
const WHEEL = 0.35, WAGON = { size: 1.12, turn: 0.2 }
/** Сияние под плиткой: скруглённый лист чуть шире квартала. */
const halo = (() => { const s = new THREE.Shape(), a = 1.13, r = 0.34, n = -FRONT - 0.13, f = -BACK + 0.13; s.moveTo(-a + r, n).lineTo(a - r, n).quadraticCurveTo(a, n, a, n + r).lineTo(a, f - r).quadraticCurveTo(a, f, a - r, f).lineTo(-a + r, f).quadraticCurveTo(-a, f, -a, f - r).lineTo(-a, n + r).quadraticCurveTo(-a, n, -a + r, n); return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }).rotateX(-Math.PI / 2) })()
const VEIL = new THREE.MeshBasicMaterial({ color: '#d8f8ff', transparent: true, opacity: 0.42, depthWrite: false, fog: false })
export class Field {
  readonly root = new THREE.Group()
  readonly wagon = new THREE.Group()
  readonly place: Place
  private readonly bodies = new Map<Uid, Body>()
  private order: Uid[] = []
  private shade: THREE.Object3D | null = null
  /** Здание, на месте которого сейчас виден призрак улучшения. */
  private under: THREE.Object3D | null = null
  private readonly picker: Picker
  private readonly stage: Stage
  private readonly models: Models
  private readonly wheels: THREE.Object3D[] = []
  private readonly flames: THREE.Object3D[] = []
  /** На сколько кварталов лента длиннее шести: Скатерть. */
  private more = 0
  private near = 0
  /** Который по счёту наезд камеры: новый отменяет прежний. */
  private zoom = 0
  constructor(stage: Stage, models: Models) {
    this.stage = stage; this.models = models; this.picker = new Picker(stage); this.place = new Place(stage, models); stage.onResize(() => this.frame())
    const cart = models.make('wagon'); cart.rotation.y = WAGON.turn; cart.traverse((o) => { if (o.name.startsWith('wheel')) this.wheels.push(o); else if (/^flame\d/.test(o.name)) this.flames.push(o) })
    this.wagon.add(cart); this.wagon.scale.setScalar(WAGON.size); this.place.fire.position.set(-0.2, 3, 1.5); this.wagon.add(this.place.fire)
    this.root.add(this.place.root, this.wagon); stage.scene.add(this.root)
    // Краски призрака готовим заранее, иначе первое здание под курсором дёрнет картинку.
    for (const tone of ['fresh', 'better'] as const) { const o = ghost(models.make('bakery'), tone); this.root.add(o); stage.renderer.compile(stage.scene, stage.camera); o.removeFromParent() }
    // Пламя и крылья мельниц двигаются как зверь: двенадцать раз в секунду.
    let time = 0, beat = 0
    stage.breathe((dt) => { time += dt; beat += dt; if (beat < 1 / 12) return; beat %= 1 / 12; this.live(time) })
  }
  private model(name: string) { return this.models.make(name) }
  private frame() { frame(this.stage.camera, this.more, this.near); this.place.fit(this.stage.camera) }
  /** Языки пламени качаются вразнобой, свет дрожит вместе с ними, крылья мельниц крутятся. */
  private live(t: number) {
    this.flames.forEach((f, i) => { f.scale.set(1 + 0.05 * Math.sin(t * 9 + i * 2), 1 + 0.10 * Math.sin(t * 11.3 + i * 1.7) + 0.05 * Math.sin(t * 23 + i), 1); f.rotation.z = 0.05 * Math.sin(t * 7.1 + i * 2.4) })
    this.place.flicker(1 + 0.10 * Math.sin(t * 11.3) + 0.06 * Math.sin(t * 19)); this.place.flow(t)
    for (const b of this.bodies.values()) for (const o of b.houses.values()) { const sails = o.getObjectByName('sails'); if (sails) sails.rotation.z = -t * 0.9 }
  }
  /** Переставляет повозку, колёса катятся вместе с ней. */
  private drive(x: number, y: number, z: number) { const turn = (this.wagon.position.x - x) / (WHEEL * WAGON.size); this.wagon.position.set(x, y, z); for (const w of this.wheels) w.rotation.z += turn }
  /** Вечер на привале: солнце садится, светло у костра. Обещание исполняется, когда стемнело или рассвело. */
  night(on: boolean, seconds?: number) { return this.place.night(on, seconds) }
  has(id: Uid) { return this.bodies.has(id) }

  /** Растёт с каждой новой расстановкой. Движение, начатое до неё, больше ничего не меняет: игрок ушёл из города или начал раунд заново. */
  private era = 0
  private move(seconds: number, step: (k: number) => void, curve = ease.out) { const era = this.era; return tween(this.stage, seconds, (k) => { if (era === this.era) step(k) }, curve) }

  /** Ставит ленту сразу. */
  set(blocks: readonly Block[]) {
    this.era++; for (const name of ['gate', 'pot']) this.root.getObjectByName(name)?.removeFromParent(); this.wagon.visible = true; this.wagon.rotation.z = 0
    for (const [id, body] of [...this.bodies]) if (!blocks.some((b) => b.id === id && b.wild.product === body.land && b.plots.length === body.plots)) this.drop(id)
    this.order = blocks.map((b) => b.id)
    blocks.forEach((b, i) => {
      const body = this.bodies.get(b.id) ?? this.create(b)
      body.group.position.copy(blockAt(i)); body.group.scale.setScalar(1); body.group.rotation.set(0, 0, 0)
      const live = new Set(b.plots.flatMap((h) => (h ? [h.id] : [])))
      for (const [id, o] of body.houses) if (!live.has(id)) { o.removeFromParent(); body.houses.delete(id) }
      b.plots.forEach((h, p) => { if (h) this.settle(body, h, p) })
      this.lots(body, b.plots.map((h) => !h))
    })
    this.wagon.position.copy(this.wagonAt(blocks.length)); this.stage.invalidate()
  }
  /** Камера вмещает ленту такой длины вместе с повозкой. */
  async room(length: number, seconds: number, close = false) {
    const from = this.more, to = Math.max(0, length - 6), near = this.near, goal = close ? 1 : 0, turn = ++this.zoom; if (from === to && near === goal) return
    await tween(this.stage, seconds, (k) => { if (turn !== this.zoom) return; this.more = from + (to - from) * k; this.near = near + (goal - near) * k; this.frame() }, ease.inOut)
  }
  private create(b: Block): Body {
    const group = new THREE.Group(), plots = b.plots.length, slab = this.model('slab'), wild = this.model(b.wild.product), ring = this.model('teeth')
    const shine = new THREE.Mesh(halo, new THREE.MeshBasicMaterial({ color: '#ffd23f', fog: false })); shine.position.y = -0.34; const veil = new THREE.Mesh(halo, VEIL); veil.position.set(0, 0.03, 0.02); veil.scale.set(0.8, 0.2, 0.82); shine.visible = veil.visible = ring.visible = false; ring.traverse((o) => { o.castShadow = false })
    const lots = b.plots.map((_, i) => { const o = this.model('lot'); o.position.copy(plotAt(i, plots)); if (plots > 1) o.scale.set(0.66, 1, 0.82); else o.scale.set(1.2, 1, 1.3); o.traverse((m) => { m.castShadow = false }); return o })
    wild.position.copy(wildAt(plots)); wild.scale.setScalar(wildSize(plots)); group.add(slab, wild, ring, shine, veil, ...lots); group.userData.block = b.id; this.root.add(group)
    const body: Body = { id: b.id, land: b.wild.product, group, wild, houses: new Map(), lots, plots, ring, shine, veil }; this.bodies.set(b.id, body); return body
  }
  private settle(body: Body, h: House, plot: number) {
    let o = body.houses.get(h.id)
    if (!o) { o = this.model(h.kind); body.houses.set(h.id, o); body.group.add(o) }
    o.position.copy(plotAt(plot, body.plots)); o.scale.setScalar(sizeOf(h.level, body.plots)); o.userData.level = h.level; this.mark(o, h); return o
  }
  /** Уровень видно на самом здании: у второго звезда, у третьего ещё флажок. */
  private badges(o: THREE.Object3D, kind: BuildingId, level: number) { for (const [name, from] of [['star', 2], ['flag', 3]] as const) { const at = o.getObjectByName(`${kind}-${name}`); if (at && level >= from && !at.children.length) at.add(this.model(name)) } }
  /** Что стало со зданием: уровень, сыр со временем толстеет, рыба бледнеет. */
  private mark(o: THREE.Object3D, h: House) {
    this.badges(o, h.kind, h.level)
    if (h.kind === 'cheesery') { const k = Math.min(1, h.satiety / 14); o.scale.x *= 1 + 0.08 * k; o.scale.y *= 1 + 0.05 * k; o.scale.z *= 1 + 0.05 * k }
    if (h.kind === 'fishery') { const k = Math.round(Math.max(0, Math.min(1, 1 - (h.satiety - 3) / 9)) * 3) / 3; o.traverse((m) => { if (m instanceof THREE.Mesh && (m.material as THREE.Material).name === 'matte') m.material = pale(m.material as THREE.MeshStandardMaterial, k) }) }
  }
  private lots(body: Body, free: boolean[]) { body.lots.forEach((m, i) => { m.visible = !!free[i] }) }
  private wagonAt(n: number) { const x = blockAt(n).x + 0.42; return new THREE.Vector3(x, groundAt(x) + 0.02, -0.55) }
  private drop(id: Uid) { this.bodies.get(id)?.group.removeFromParent(); this.bodies.delete(id) }

  // ── показ ──
  /** Новый квартал вырастает у повозки, повозка отъезжает. */
  async add(b: Block) {
    this.order.push(b.id)
    const i = this.order.length - 1, body = this.create(b), at = blockAt(i), from = this.wagon.position.clone(), to = this.wagonAt(i + 1)
    b.plots.forEach((h, p) => { if (h) this.settle(body, h, p) }); this.lots(body, b.plots.map((h) => !h))
    body.group.position.copy(at)
    await this.move(0.6, (k) => { const q = Math.min(1, k * 1.2); this.drive(from.x + (to.x - from.x) * q, from.y + (to.y - from.y) * q + Math.abs(Math.sin(k * 14)) * 0.04 * (1 - k), from.z + (to.z - from.z) * q); body.group.scale.setScalar(Math.max(0.01, ease.back(k))) }, ease.out)
  }
  /** Квартал съеден: остальные съезжаются к пасти, повозка следом. */
  async slide() {
    const order = [...this.order], start = order.map((id) => this.bodies.get(id)!.group.position.clone()), from = this.wagon.position.clone(), to = this.wagonAt(order.length)
    await this.move(0.45, (k) => { order.forEach((id, i) => this.bodies.get(id)?.group.position.lerpVectors(start[i]!, blockAt(i), k)); this.drive(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, from.z + (to.z - from.z) * k) }, ease.inOut)
  }
  async put(block: Uid, plot: number, h: House) {
    const body = this.bodies.get(block); if (!body) return
    const had = body.houses.has(h.id), o = this.settle(body, h, plot), s = o.scale.clone()
    this.lots(body, Array.from({ length: body.plots }, (_, i) => ![...body.houses.values()].some((x) => Math.abs(x.position.x - plotAt(i, body.plots).x) < 0.01)))
    await this.move(0.42, (k) => { const q = ease.back(k); o.scale.set(s.x * (had ? 1 + Math.sin(k * Math.PI) * 0.25 : q), s.y * (had ? 1 + Math.sin(k * Math.PI) * 0.35 : Math.max(0.01, 2 * q - q * q)), s.z * (had ? 1 : q)) }, ease.linear)
    o.scale.copy(s)
  }
  /** Дом или дикий продукт подпрыгнул: он сработал или получил прибавку. */
  hop(block: Uid, house: Uid | null, height = 0.16) {
    const body = this.bodies.get(block), o = house === null ? body?.wild : body?.houses.get(house); if (!o) return
    const y = house === null ? WILD.y : 0, s = o.scale.y; void tween(this.stage, 0.42, (k) => { const j = Math.sin(k * Math.PI); o.position.y = y + j * height; o.scale.y = s * (1 + Math.sin(k * Math.PI * 2) * 0.1) }, ease.linear).then(() => { o.position.y = y; o.scale.y = s })
  }
  tremble(block: Uid) { const g = this.bodies.get(block)?.group; if (!g) return; const x = g.position.x; void tween(this.stage, 0.5, (k) => { g.position.x = x + Math.sin(k * 50) * 0.04 * k }, ease.linear).then(() => { g.position.x = x }) }
  /** Отдаёт квартал зверю: дальше им распоряжается пасть. */
  food(block: Uid): THREE.Object3D | null {
    const body = this.bodies.get(block); if (!body) return null
    body.ring.visible = body.shine.visible = body.veil.visible = false; this.bodies.delete(block); this.order = this.order.filter((id) => id !== block)
    return body.group
  }
  /** Повозку трясут. Качается только наклон: место повозки в это время может смениться. */
  shake() { return this.move(0.9, (k) => { this.wagon.rotation.z = Math.sin(k * 40) * 0.06 * (1 - k) }, ease.linear) }
  private async sink(ids: readonly Uid[], seconds: number) { const era = this.era, list = ids.map((id) => this.bodies.get(id)!.group); await this.move(seconds, (k) => { for (const g of list) { g.scale.setScalar(Math.max(0.01, 1 - k)); g.position.y -= k * 0.05 } }, ease.in); if (era === this.era) for (const id of ids) this.drop(id) }
  /** За ночь выросла новая улица: старая уходит в землю, новая поднимается от пасти к повозке. */
  async street(blocks: readonly Block[]) {
    const era = this.era; await this.sink([...this.order], 0.35); if (era !== this.era) return
    this.set(blocks); const list = blocks.map((b) => this.bodies.get(b.id)!.group), last = (list.length - 1) * 0.1; for (const g of list) g.scale.setScalar(0.01)
    await this.move(last + 0.4, (k) => { const t = k * (last + 0.4); list.forEach((g, i) => { const q = Math.max(0, Math.min(1, (t - i * 0.1) / 0.4)); g.scale.setScalar(Math.max(0.01, ease.back(q))) }) }, ease.linear)
  }
  /** Конец забега: повозка проезжает ворота, ворота подъезжают к зверю, и он в них застревает. */
  async gates() {
    const arch = new THREE.Group(), gate = this.model('gate'), w = this.wagon.position.clone(), far = w.x + 6, era = this.era; arch.name = 'gate'; gate.rotation.y = Math.PI / 2; gate.getObjectByName('light')!.visible = false; arch.add(gate); this.root.add(arch)
    await Promise.all([this.sink([...this.order], 0.5), this.move(1, (k) => { arch.position.set(far + 6 * (1 - k), -0.5, 0.4); this.drive(w.x + k * 1.5, w.y, w.z) }, ease.out)]); if (era !== this.era) return
    this.order = []; await this.move(0.9, (k) => { this.drive(w.x + 1.5 + k * 12, w.y + Math.abs(Math.sin(k * 20)) * 0.05, w.z) }, ease.in); if (era !== this.era) return
    this.wagon.visible = false; await this.move(1.5, (k) => { arch.position.x = far + (GATE.x - far) * k; arch.position.z = 0.4 + (GATE.z - 0.4) * k; arch.rotation.y = GATE.turn * k }, ease.inOut)
  }
  /** Жители кормят зверя из котла: отсюда на привале полный живот. */
  async feast(mouth: THREE.Vector3) {
    const pot = this.model('cauldron'), from = this.wagon.position.clone(), to = mouth.clone().add(new THREE.Vector3(0.4, -0.7, 0.9)); pot.name = 'pot'; this.root.add(pot)
    await this.move(0.8, (k) => { pot.position.lerpVectors(from, to, k); pot.position.y += Math.sin(k * Math.PI) * 1.6; pot.rotation.z = Math.sin(k * 9) * 0.1 }, ease.inOut)
    await this.move(0.9, (k) => { pot.rotation.z = k * 1.5 }, ease.inOut)
    pot.removeFromParent()
  }

  // ── подсветка и рука ──
  marks(bites: readonly Uid[]) { for (const b of this.bodies.values()) b.ring.visible = bites.includes(b.id); this.stage.invalidate() }
  shine(list: ReadonlyMap<Uid, Shine>) { for (const b of this.bodies.values()) { const s = list.get(b.id); b.shine.visible = !!s; b.veil.visible = s === 'reach'; if (s) { b.shine.material.color.set(SHINE[s]); b.shine.scale.set(s === 'free' ? 0.96 : 1, 1, s === 'free' ? 0.96 : 1) } } this.stage.invalidate() }
  /** Призрак здания под курсором. Улучшение показывает само здание следующего уровня, прежнее на это время спрятано. */
  shadow(at: { block: Uid; plot: number; kind: BuildingId; upgrade: boolean } | null) {
    this.shade?.removeFromParent(); this.shade = null; if (this.under) { this.under.visible = true; this.under = null }
    const body = at && this.bodies.get(at.block)
    if (at && body) {
      const place = plotAt(at.plot, body.plots), old = at.upgrade ? [...body.houses.values()].find((x) => x.position.distanceTo(place) < 0.01) : undefined, level = at.upgrade ? ((old?.userData.level as number | undefined) ?? 1) + 1 : 1
      const o = this.model(at.kind); this.badges(o, at.kind, level); ghost(o, at.upgrade ? 'better' : 'fresh'); o.position.copy(place); o.scale.setScalar(sizeOf(level, body.plots)); body.group.add(o); this.shade = o
      if (old) { old.visible = false; this.under = old }
    }
    this.stage.invalidate()
  }
  /** Прямоугольник квартала на экране: от верхушки дикого продукта до переднего края плитки. */
  box(id: Uid): { x: number; y: number; w: number; h: number } | null {
    const p = this.bodies.get(id)?.group.position; if (!p) return null
    const at = (x: number, y: number, z: number) => this.stage.project(new THREE.Vector3(p.x + x, p.y + y, p.z + z)), a = at(-1, -0.5, FRONT), b = at(1, -0.5, FRONT), top = at(0, WILD.y + 1.15, WILD.z)
    return { x: a.x, y: top.y, w: b.x - a.x, h: a.y - top.y }
  }
  pick(e: { clientX: number; clientY: number }): Uid | null {
    const hit = this.picker.at(e, [...this.bodies.values()].map((b) => b.group)); let o: THREE.Object3D | null = hit?.object ?? null
    while (o && o.userData.block === undefined) o = o.parent
    return o ? (o.userData.block as Uid) : null
  }
  /** Точки для подписей: табличка над кварталом, число дикого продукта над ним, число здания там, где велит labelAt: зубы и крыльцо остаются видны. */
  point(block: Uid, what: 'sign' | 'wild' | Uid): THREE.Vector3 | null {
    const body = this.bodies.get(block); if (!body) return null
    const o = typeof what === 'number' ? body.houses.get(what) : null, p = body.group.position, at = (x: number, y: number, z: number) => new THREE.Vector3(p.x + x, p.y + y, p.z + z)
    if (typeof what === 'number') { if (!o) return null; const q = labelAt(o.position.x > 0.1 ? 1 : 0, body.plots); return at(q.x, q.y, q.z) }
    return what === 'sign' ? at(SIGN.x, SIGN.y, SIGN.z) : at(body.wild.position.x, WILD.y + 1.22, WILD.z)
  }
}
