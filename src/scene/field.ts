// Поле: лента кварталов, дома, повозка. Состояние забега не хранит, показывает то, что велят.
import * as THREE from 'three'
import type { Block, BuildingId, House, Uid } from '../core/types.ts'
import { blockAt, frame } from './layout.ts'
import type { Models } from './models.ts'
import { ghost } from './models.ts'
import { ease, tween } from './motion.ts'
import * as shapes from './shapes.ts'
import { Picker, type Stage } from './stage.ts'

interface Body { id: Uid; group: THREE.Group; wild: THREE.Object3D; houses: Map<Uid, THREE.Object3D>; plots: number; ring: THREE.Object3D; shine: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }
/** Где стоят ворота, в которых застрял зверь: вокруг его шеи, проёмом к игроку. */
const GATE = { x: -2.7, z: 0.75, turn: -0.85 }
export type Shine = 'dish' | 'upgrade' | 'free'
const SHINE: Record<Shine, string> = { dish: '#ffd23f', upgrade: '#8fdc3a', free: '#fff4de' }
/** Одно здание стоит на квартале крупно, два рядом уменьшаются. С каждым уровнем здание растёт. */
const sizeOf = (level: number, plots: number) => (1 + (level - 1) * 0.13) * (plots > 1 ? 0.86 : 1.16)

export class Field {
  readonly root = new THREE.Group()
  readonly wagon = shapes.wagon()
  private readonly bodies = new Map<Uid, Body>()
  private order: Uid[] = []
  private shade: THREE.Object3D | null = null
  private readonly picker: Picker
  private readonly stage: Stage
  private readonly models: Models
  /** На сколько кварталов лента длиннее шести: Скатерть. */
  private more = 0
  private near = 0
  constructor(stage: Stage, models: Models) {
    this.stage = stage; this.models = models; this.picker = new Picker(stage); stage.onResize(() => frame(stage.camera, this.more, this.near))
    const road = shapes.box([60, 0.3, 4.6], '#e6bd9c', [12, -0.8, 0.5], 0.1), rock = shapes.box([80, 3, 9], '#c66a4d', [12, -3.75, 0.6], 0.4)
    this.wagon.scale.setScalar(1.08)
    this.root.add(road, rock, this.wagon); stage.scene.add(this.root)
  }
  private model(name: string, make: () => THREE.Object3D) { return this.models.has(name) ? this.models.make(name) : make() }
  has(id: Uid) { return this.bodies.has(id) }

  /** Ставит ленту сразу. */
  set(blocks: readonly Block[]) {
    this.root.getObjectByName('gate')?.removeFromParent(); this.wagon.visible = true
    for (const id of [...this.bodies.keys()]) if (!blocks.some((b) => b.id === id)) this.drop(id)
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
    const from = this.more, to = Math.max(0, length - 6), near = this.near, goal = close ? 1 : 0; if (from === to && near === goal) return
    await tween(this.stage, seconds, (k) => { this.more = from + (to - from) * k; this.near = near + (goal - near) * k; frame(this.stage.camera, this.more, this.near) }, ease.inOut)
  }
  private create(b: Block): Body {
    const group = new THREE.Group(), plots = b.plots.length, slab = shapes.slab(plots), wild = this.model(b.wild.product, () => shapes.wild(b.wild.product)), ring = shapes.teeth()
    const shine = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 2.2), new THREE.MeshBasicMaterial({ color: '#ffd23f' })); shine.position.y = -0.3; shine.visible = ring.visible = false
    wild.position.set(plots > 1 ? 0 : -0.1, 0, -0.52); group.add(slab, wild, ring, shine); group.userData.block = b.id; this.root.add(group)
    const body: Body = { id: b.id, group, wild, houses: new Map(), plots, ring, shine }; this.bodies.set(b.id, body); return body
  }
  private settle(body: Body, h: House, plot: number) {
    let o = body.houses.get(h.id)
    if (!o) { o = this.model(h.kind, () => shapes.house(h.kind)); body.houses.set(h.id, o); body.group.add(o) }
    o.position.set(shapes.plotX(plot, body.plots), 0, 0.42); o.scale.setScalar(sizeOf(h.level, body.plots)); return o
  }
  private lots(body: Body, free: boolean[]) { const marks = body.group.getObjectByName('lots'); marks?.children.forEach((m, i) => { m.visible = !!free[i] }) }
  private wagonAt(n: number) { return blockAt(n).add(new THREE.Vector3(0.1, 0.1, -0.75)) }
  private drop(id: Uid) { this.bodies.get(id)?.group.removeFromParent(); this.bodies.delete(id) }

  // ── показ ──
  /** Новый квартал вырастает у повозки, повозка отъезжает. */
  async add(b: Block) {
    this.order.push(b.id)
    const i = this.order.length - 1, body = this.create(b), at = blockAt(i), from = this.wagon.position.clone(), to = this.wagonAt(i + 1)
    b.plots.forEach((h, p) => { if (h) this.settle(body, h, p) }); this.lots(body, b.plots.map((h) => !h))
    body.group.position.copy(at)
    await tween(this.stage, 0.6, (k) => { this.wagon.position.lerpVectors(from, to, Math.min(1, k * 1.2)); this.wagon.position.y += Math.abs(Math.sin(k * 14)) * 0.04 * (1 - k); body.group.scale.setScalar(Math.max(0.01, ease.back(k))) }, ease.out)
  }
  /** Квартал съеден: остальные съезжаются к пасти, повозка следом. */
  async slide() {
    const start = this.order.map((id) => this.bodies.get(id)!.group.position.clone()), from = this.wagon.position.clone(), to = this.wagonAt(this.order.length)
    await tween(this.stage, 0.45, (k) => { this.order.forEach((id, i) => this.bodies.get(id)?.group.position.lerpVectors(start[i]!, blockAt(i), k)); this.wagon.position.lerpVectors(from, to, k) }, ease.inOut)
  }
  async put(block: Uid, plot: number, h: House) {
    const body = this.bodies.get(block); if (!body) return
    const had = body.houses.has(h.id), o = this.settle(body, h, plot), s = o.scale.x
    this.lots(body, Array.from({ length: body.plots }, (_, i) => ![...body.houses.values()].some((x) => Math.abs(x.position.x - shapes.plotX(i, body.plots)) < 0.01)))
    await tween(this.stage, 0.42, (k) => { const q = ease.back(k); o.scale.set(s * (had ? 1 + Math.sin(k * Math.PI) * 0.25 : q), s * (had ? 1 + Math.sin(k * Math.PI) * 0.35 : Math.max(0.01, 2 * q - q * q)), s * (had ? 1 : q)) }, ease.linear)
    o.scale.setScalar(s)
  }
  /** Дом или дикий продукт подпрыгнул: он сработал или получил прибавку. */
  hop(block: Uid, house: Uid | null, height = 0.16) {
    const body = this.bodies.get(block), o = house === null ? body?.wild : body?.houses.get(house); if (!o) return
    const y = 0, s = o.scale.x; void tween(this.stage, 0.42, (k) => { const j = Math.sin(k * Math.PI); o.position.y = y + j * height; o.scale.y = s * (1 + Math.sin(k * Math.PI * 2) * 0.1) }, ease.linear).then(() => { o.position.y = y; o.scale.y = s })
  }
  tremble(block: Uid) { const g = this.bodies.get(block)?.group; if (!g) return; const x = g.position.x; void tween(this.stage, 0.5, (k) => { g.position.x = x + Math.sin(k * 50) * 0.04 * k }, ease.linear).then(() => { g.position.x = x }) }
  /** Отдаёт квартал зверю: дальше им распоряжается пасть. */
  food(block: Uid): THREE.Object3D | null {
    const body = this.bodies.get(block); if (!body) return null
    body.ring.visible = body.shine.visible = false; this.bodies.delete(block); this.order = this.order.filter((id) => id !== block)
    return body.group
  }
  /** Повозку трясут. Качается только наклон: место повозки в это время может смениться. */
  shake() { return tween(this.stage, 0.9, (k) => { this.wagon.rotation.z = Math.sin(k * 40) * 0.06 * (1 - k) }, ease.linear) }
  private async sink(ids: readonly Uid[], seconds: number) { const list = ids.map((id) => this.bodies.get(id)!.group); await tween(this.stage, seconds, (k) => { for (const g of list) { g.scale.setScalar(Math.max(0.01, 1 - k)); g.position.y -= k * 0.05 } }, ease.in); for (const id of ids) this.drop(id) }
  /** За ночь выросла новая улица: старая уходит в землю, новая поднимается от пасти к повозке. */
  async street(blocks: readonly Block[]) {
    await this.sink([...this.order], 0.35); this.set(blocks)
    const list = blocks.map((b) => this.bodies.get(b.id)!.group), last = (list.length - 1) * 0.1; for (const g of list) g.scale.setScalar(0.01)
    await tween(this.stage, last + 0.4, (k) => { const t = k * (last + 0.4); list.forEach((g, i) => { const q = Math.max(0, Math.min(1, (t - i * 0.1) / 0.4)); g.scale.setScalar(Math.max(0.01, ease.back(q))) }) }, ease.linear)
  }
  /** Конец забега: повозка проезжает ворота, ворота подъезжают к зверю, и он в них застревает. */
  async gates() {
    const arch = shapes.gate(), w = this.wagon.position.clone(), far = w.x + 6; arch.name = 'gate'; this.root.add(arch)
    await Promise.all([this.sink([...this.order], 0.5), tween(this.stage, 1, (k) => { arch.position.set(far + 6 * (1 - k), -0.5, 0.4); this.wagon.position.x = w.x + k * 1.5 }, ease.out)]); this.order = []
    await tween(this.stage, 0.9, (k) => { this.wagon.position.x = w.x + 1.5 + k * 12; this.wagon.position.y = w.y + Math.abs(Math.sin(k * 20)) * 0.05 }, ease.in); this.wagon.visible = false
    await tween(this.stage, 1.5, (k) => { arch.position.x = far + (GATE.x - far) * k; arch.position.z = 0.4 + (GATE.z - 0.4) * k; arch.rotation.y = GATE.turn * k }, ease.inOut)
  }
  /** Жители кормят зверя из котла: отсюда на привале полный живот. */
  async feast(mouth: THREE.Vector3) {
    const pot = shapes.cauldron(), from = this.wagon.position.clone(), to = mouth.clone().add(new THREE.Vector3(0.4, -0.7, 0.9)); this.root.add(pot)
    await tween(this.stage, 0.8, (k) => { pot.position.lerpVectors(from, to, k); pot.position.y += Math.sin(k * Math.PI) * 1.6; pot.rotation.z = Math.sin(k * 9) * 0.1 }, ease.inOut)
    await tween(this.stage, 0.9, (k) => { pot.rotation.z = k * 1.5 }, ease.inOut)
    pot.removeFromParent()
  }

  // ── подсветка и рука ──
  marks(bites: readonly Uid[]) { for (const b of this.bodies.values()) b.ring.visible = bites.includes(b.id); this.stage.invalidate() }
  shine(list: ReadonlyMap<Uid, Shine>) { for (const b of this.bodies.values()) { const s = list.get(b.id); b.shine.visible = !!s; if (s) { b.shine.material.color.set(SHINE[s]); b.shine.scale.set(s === 'free' ? 0.96 : 1, 1, s === 'free' ? 0.96 : 1) } } this.stage.invalidate() }
  /** Призрак дома на участке. */
  shadow(at: { block: Uid; plot: number; kind: BuildingId; upgrade: boolean } | null) {
    this.shade?.removeFromParent(); this.shade = null
    const body = at && this.bodies.get(at.block)
    if (at && body) { const o = ghost(this.model(at.kind, () => shapes.house(at.kind)), at.upgrade ? '#b6f06a' : '#fff4c2', 0.7); o.position.set(shapes.plotX(at.plot, body.plots), 0, 0.42); o.scale.setScalar(sizeOf(at.upgrade ? 2.2 : 1, body.plots)); body.group.add(o); this.shade = o }
    this.stage.invalidate()
  }
  /** Прямоугольник квартала на экране: от верхушки дома до переднего края плитки. */
  box(id: Uid): { x: number; y: number; w: number; h: number } | null {
    const p = this.bodies.get(id)?.group.position; if (!p) return null
    const a = this.stage.project(new THREE.Vector3(p.x - 1, p.y - 0.5, p.z + 1)), b = this.stage.project(new THREE.Vector3(p.x + 1, p.y - 0.5, p.z + 1)), top = this.stage.project(new THREE.Vector3(p.x, p.y + 1.15, p.z - 0.5))
    return { x: a.x, y: top.y, w: b.x - a.x, h: a.y - top.y }
  }
  pick(e: { clientX: number; clientY: number }): Uid | null {
    const hit = this.picker.at(e, [...this.bodies.values()].map((b) => b.group)); let o: THREE.Object3D | null = hit?.object ?? null
    while (o && o.userData.block === undefined) o = o.parent
    return o ? (o.userData.block as Uid) : null
  }
  /** Точки для подписей: табличка над кварталом, число дикого продукта, число дома. */
  point(block: Uid, what: 'sign' | 'wild' | Uid): THREE.Vector3 | null {
    const body = this.bodies.get(block); if (!body) return null
    const o = typeof what === 'number' ? body.houses.get(what) : null, p = body.group.position
    if (typeof what === 'number' && !o) return null
    return o ? new THREE.Vector3(p.x + o.position.x, p.y - 0.05, p.z + 1.12) : what === 'sign' ? new THREE.Vector3(p.x, p.y + 2.05, p.z - 0.6) : new THREE.Vector3(p.x - (body.plots > 1 ? 0 : 0.1), p.y + 1.32, p.z - 0.52)
  }
}
