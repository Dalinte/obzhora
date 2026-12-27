// Зверь из шаров для пробы. Умеет то же, что настоящий (src/scene/beast.ts), поэтому поле не заметит замены.
import * as THREE from 'three'
import { MOUTH } from './layout.ts'
import { ease, tween } from './motion.ts'
import { ball } from './shapes.ts'
import type { Stage } from './stage.ts'

export type Mood = 'wait' | 'follow' | 'drool' | 'worry' | 'amazed' | 'hungry' | 'full' | 'doze' | 'squeeze' | 'stuck' | 'caught'
export interface Eater {
  readonly root: THREE.Object3D
  look(at: THREE.Vector3 | null): void
  mood(mood: Mood): void
  bite(food: THREE.Object3D, time: { open: number; snap: number; chew: number; gulp: number }): Promise<void>
  fat(k: number): void
}
const SKIN = '#93c4a0', BELLY = '#f0dfa8', KNOB = '#f5c340', DARK = '#33231a'

export class SimpleBeast implements Eater {
  readonly root = new THREE.Group()
  private readonly head = new THREE.Group()
  private readonly jaw = new THREE.Group()
  private readonly pupils: THREE.Mesh[] = []
  private readonly brows: THREE.Mesh[] = []
  private readonly cheeks: THREE.Mesh[] = []
  private readonly body: THREE.Mesh[] = []
  private readonly tongue = ball(0.62, '#f38471', [0.35, -0.02, 0], [1.1, 0.35, 0.85])
  private open = 0.25
  private gaze = new THREE.Vector3(1, 0, 0.6)
  private readonly stage: Stage
  constructor(stage: Stage) {
    this.stage = stage
    // Голова смотрит вдоль +X, потом вся фигура повёрнута к игроку.
    const skull = ball(1.3, SKIN, [0, 0.75, 0], [1.05, 0.86, 1.1])
    this.jaw.add(ball(1.12, SKIN, [0.12, -0.3, 0], [1.1, 0.42, 1.02]), ball(1.02, '#702528', [0.2, -0.14, 0], [1.05, 0.3, 0.92]), this.tongue)
    this.head.add(skull, this.jaw, ball(0.95, '#702528', [0.42, 0.32, 0], [0.85, 0.5, 0.95]))
    for (const z of [-0.5, 0.5]) {
      const white = ball(0.34, '#fff', [0.72, 1.32, z]), pupil = ball(0.17, DARK, [0.96, 1.34, z * 1.02]), brow = ball(0.2, DARK, [0.86, 1.78, z], [0.45, 0.3, 1.35]), cheek = ball(0.3, '#f9907f', [0.72, 0.62, z * 2.1], [0.6, 0.9, 0.9])
      this.pupils.push(pupil); this.brows.push(brow); this.cheeks.push(cheek); this.head.add(white, pupil, brow, cheek, ball(0.2, KNOB, [-0.1, 1.88, z * 0.8], [0.8, 1.2, 0.8]))
    }
    this.head.position.y = 1.05
    for (let i = 0; i < 4; i++) { const r = 1.25 - i * 0.12, s = ball(r, i % 2 ? '#86bb96' : SKIN, [-1.0 - i * 0.92, r * 0.86, 0], [0.82, 0.92, 1]); this.body.push(s); this.root.add(s, ball(r * 0.86, BELLY, [-1.0 - i * 0.92, r * 0.62, 0.16], [0.84, 0.76, 1]), ball(0.18, KNOB, [-1.0 - i * 0.92, r * 1.74, 0])) }
    for (const z of [-0.8, 0.95]) this.root.add(ball(0.42, SKIN, [0.1, 0.22, z], [1.2, 0.6, 0.9]))
    this.root.add(this.head)
    this.root.position.set(MOUTH.x - 1.35, -0.95, MOUTH.z + 0.75); this.root.rotation.y = -0.62; this.root.scale.setScalar(1.04)
    this.pose(); this.look(null)
    let t = 0; stage.breathe((dt) => { t += dt; const k = Math.sin(t * 1.9) * 0.012; this.body.forEach((b, i) => { b.scale.y = 0.92 + k * (1 + i * 0.3) }); this.head.position.y = 1.05 + k * 2 })
    stage.scene.add(this.root)
  }
  private pose() { this.jaw.rotation.z = -this.open * 0.75; this.jaw.position.y = -this.open * 0.22; this.head.rotation.z = this.open * 0.16; this.stage.invalidate() }
  look(at: THREE.Vector3 | null) {
    const p = at ?? new THREE.Vector3(0, 0.4, 0.6), local = this.head.worldToLocal(p.clone()).sub(new THREE.Vector3(0.7, 1.3, 0)).normalize().add(new THREE.Vector3(0.1, 0.75, 1)).normalize()
    this.gaze.copy(local); this.pupils.forEach((q, i) => { const z = i ? 0.5 : -0.5; q.position.set(0.72 + Math.max(0.1, local.x) * 0.25, 1.32 + local.y * 0.2, z + local.z * 0.25) }); this.stage.invalidate()
  }
  mood(m: Mood) {
    const [open, brow, tilt] = ({ wait: [0.2, 0, 0], follow: [0.25, 0.04, 0], drool: [0.55, 0.12, 0], worry: [0.12, 0.06, -0.5], amazed: [0.8, 0.22, 0], hungry: [0.4, -0.05, 0.5], full: [0.05, 0.08, 0], doze: [0.02, -0.06, 0], squeeze: [0.05, -0.02, 0.4], stuck: [0.3, 0.1, -0.5], caught: [0.3, 0.05, -0.4] } as Record<Mood, [number, number, number]>)[m]
    this.open = open; this.brows.forEach((b, i) => { b.position.y = 1.78 + brow; b.rotation.x = (i ? 1 : -1) * tilt })
    this.pupils.forEach((p) => { p.scale.setScalar(m === 'amazed' ? 0.7 : m === 'doze' ? 0.01 : 1) }); this.pose()
  }
  fat(k: number) { this.body.forEach((b) => { b.scale.z = 1 + k * 0.3; b.scale.x = 0.82 + k * 0.12 }); this.stage.invalidate() }
  async bite(food: THREE.Object3D, time: { open: number; snap: number; chew: number; gulp: number }) {
    const was = this.open, from = food.position.clone(), to = MOUTH.clone().add(new THREE.Vector3(-0.5, -0.55, 0))
    await tween(this.stage, time.open, (k) => { this.open = was + (1.25 - was) * k; this.pose() }, ease.back)
    await tween(this.stage, time.snap, (k) => { food.position.lerpVectors(from, to, k); food.position.y += Math.sin(k * Math.PI) * 0.5; food.scale.setScalar(1 - k * 0.72); food.rotation.z = k * 0.7; this.open = 1.25 - Math.max(0, k - 0.7) * 3.6; this.pose() }, ease.in)
    food.removeFromParent()
    await tween(this.stage, Math.max(0.2, time.chew), (k) => { const w = Math.sin(k * time.chew * 11); this.open = 0.12 + Math.abs(w) * 0.16; this.cheeks.forEach((c, i) => c.scale.setScalar(1 + Math.max(0, (i ? 1 : -1) * w) * 0.55)); this.pose() }, ease.linear)
    this.cheeks.forEach((c) => c.scale.set(0.6, 0.9, 0.9))
    await tween(this.stage, time.gulp, (k) => { this.body.forEach((b, i) => { b.scale.x = 0.82 + Math.max(0, Math.sin(k * Math.PI * 1.6 - i * 0.7)) * 0.16 }); this.head.position.x = -Math.sin(k * Math.PI) * 0.12 }, ease.linear)
    this.head.position.x = 0; this.open = was; this.pose()
  }
}
