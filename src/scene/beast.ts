// Обжора. Модель собрана из отдельных частей (art/blender/beast.py), здесь они складываются в позы.
// Поза меняется двенадцать раз в секунду и между сменами держится, как в пластилиновом мультфильме.
import * as THREE from 'three'
import { clayAll } from './clay.ts'
import { blockAt, GROUND, MOUTH } from './layout.ts'
import type { Models } from './models.ts'
import type { Stage } from './stage.ts'

export type Mood = 'wait' | 'follow' | 'drool' | 'worry' | 'amazed' | 'hungry' | 'full' | 'doze' | 'squeeze' | 'stuck' | 'caught'
export interface BiteTime { open: number; snap: number; chew: number; gulp: number }

const FRAME = 1 / 12
/** Насколько лицо повёрнуто от ленты к игроку. Вместе с поворотом голова чуть склоняется: пасть остаётся под глазами, как на образце. */
const FACE = 46, LEAN = 16
/** Расстояние от середины глаза до зрачка, как в модели. */
const EYE = 0.294
const { clamp, lerp, smoothstep, degToRad: rad } = THREE.MathUtils
const bell = (x: number, w: number) => Math.exp(-((x / w) ** 2))
/** Волна от нуля до единицы и обратно за время от a до b. */
const hump = (t: number, a: number, b: number) => (t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a)))
/** Ступенька с мягкими краями: включилось в a, выключилось в b. */
const during = (t: number, a: number, b: number, soft = 0.25) => smoothstep(t, a, a + soft) * (1 - smoothstep(t, b - soft, b))

/** Обычная поза. Любое настроение пишет только то, чем оно от неё отличается. Углы в градусах, расстояния в клетках. */
const REST = {
  // Рот: доли форм из модели, остаток до единицы это раскрытая пасть. Надутые щёки и сдвиг челюсти слеплены поверх закрытого рта, поэтому для них shut уменьшаем на столько же, можно ниже нуля.
  shut: 0, wide: 0, oh: 0, sad: 0, puffL: 0, puffR: 0, grind: 0,
  // Язык: lick на верхней губе, out высунут, ball спрятан. sweep ведёт его от угла к углу.
  lick: 0, out: 0, ball: 0, sweep: 0,
  // Голова: сдвиг вбок, вверх и вперёд, поворот к игроку, задранный нос, наклон, сплющивание. reach тянет пасть точно к кварталу.
  hx: 0, hy: 0, hz: 0, turn: FACE, nod: 16, tilt: 0, squash: 0, reach: 0,
  // Глаза: веко, нижнее веко, злой наклон век, зажмурен (1 радостно, −1 спит), размер глаза и зрачка. free: насколько взгляд свободен идти за целью.
  lid: 0, under: 0, slant: 0, wink: 0, big: 0, pupil: 0, gx: 0, gy: 0, free: 1,
  // Брови: подняты, злые (минус: домиком), распрямлены, правая выше левой.
  brow: 0, frown: 0, flat: 0, cock: 0,
  // Тело: прыжок, осел, вытянулся, втянул живот, свернулся клубком, дрожь.
  hop: 0, sag: 0, long: 0, thin: 0, curl: 0, shake: 0,
  // Лапы: ближняя к игроку R и дальняя L. Вверх, вперёд, в сторону, мах, разворот наружу.
  Rup: 0, Rfore: 0, Rout: 0, Rswing: 0, Ryaw: 0, Lup: 0, Lfore: 0, Lout: 0, Lswing: 0, Lyaw: 0,
  // Крылья: взмах и дрожь. Хвост: виляет.
  wing: 0, flutter: 0, wag: 0,
}
type Pose = typeof REST
const KEYS = Object.keys(REST) as (keyof Pose)[]

/** Как поза догоняет цель: доля пути за кадр и сколько разгона остаётся. Разгон даёт перелёт, поэтому тело оседает и колышется. */
const SOFT = [0.42, 0.4] as const, QUICK = [0.72, 0.1] as const, AT_ONCE = [1, 0] as const
const PACE: Partial<Record<keyof Pose, readonly [number, number]>> = {
  lid: AT_ONCE, wink: AT_ONCE, gx: QUICK, gy: QUICK, free: AT_ONCE, sweep: AT_ONCE, flutter: AT_ONCE, shake: AT_ONCE, hop: AT_ONCE,
  shut: QUICK, wide: QUICK, oh: QUICK, sad: QUICK, puffL: QUICK, puffR: QUICK, grind: QUICK, lick: QUICK, out: AT_ONCE, ball: QUICK,
  Rup: QUICK, Rswing: QUICK, Lup: QUICK, Lswing: QUICK, brow: QUICK, frown: QUICK, under: QUICK, slant: QUICK, curl: [0.3, 0.3],
}

/** Что видно в каждом настроении: t это секунды с его начала. Таблица лежит в docs/ART.md. */
const MOODS: Record<Mood, (t: number) => Partial<Pose>> = {
  wait: (t) => {
    // Раз в несколько секунд закрывает рот и чешет бок.
    const itch = during(t % 12, 5, 8.2), rub = Math.sin(t * 14) * itch
    return { shut: 0.05 + 0.05 * Math.sin(t * 1.7) + 0.9 * itch, under: 0.35 * itch, Rswing: -140 * itch + rub * 15, Rfore: 0.1 * itch, Rout: 0.08 * itch, tilt: -5 * itch, brow: 0.25 - 0.1 * itch, wag: 7 * Math.sin(t * 2.2) }
  },
  follow: (t) => ({ shut: 0.42, brow: 0.55, cock: 0.35, hz: 0.06, nod: 17, wag: 16 * Math.sin(t * 6), wing: 6, pupil: 0.08 }),
  drool: (t) => {
    const u = t % 2.5, on = during(u, 0.05, 1.45, 0.16)
    return { shut: 0.22 + 0.18 * on, lick: on, sweep: on ? lerp(-34, 34, smoothstep(u, 0.2, 1.3)) : 0, pupil: 0.24, big: 0.05, brow: 0.8, hz: 0.1, wing: 16, flutter: 1, wag: 20 * Math.sin(t * 9), under: 0.16 }
  },
  worry: (t) => {
    const growl = during(t % 2.6, 0.5, 1.5, 0.2)
    return { sad: 0.94, brow: 0.62, frown: -25, flat: 0.35, nod: 9, tilt: 4, hz: -0.05, lid: 0.12, slant: -14, Rfore: 0.1, Rup: 0.1 + 0.03 * Math.sin(t * 9), Ryaw: -12, shake: 0.5 * growl, sag: 0.25, wing: -14 }
  },
  hungry: (t) => {
    const u = (t % 1) / 1, tap = u < 0.5 ? Math.max(0, Math.sin(u * Math.PI * 4)) : 0
    return { shut: 0.12, sad: 0.86, brow: -0.42, frown: 20, flat: 0.55, lid: 0.26, slant: 17, hz: 0.34, hy: 0.1, nod: 10, long: 0.16, Rup: 0.26 * tap, Rswing: -16 * tap, wing: -8, wag: -12 * tap }
  },
  full: (t) => {
    // Осел, гладит бок, раз за круг отрыгивает крошки.
    const u = t % 6.4, burp = during(u, 1.5, 2.15, 0.12), up = hump(u, 0.9, 1.6), rub = t * 5.2
    return {
      shut: 1 - 0.95 * burp - 0.75 * up, oh: 0.95 * burp, puffL: 0.38 * up, puffR: 0.38 * up, sag: 0.85, hy: -0.1 + 0.12 * burp, nod: 8 + 13 * burp, tilt: -5, lid: burp ? 0.1 : 0.46, under: 0.5, brow: 0.2 + 0.6 * burp,
      Rswing: -138 + 17 * Math.cos(rub), Rup: 0.05 * Math.sin(rub), Rfore: 0.1, Rout: 0.08, wing: -16, wag: 6 * Math.sin(t * 2), free: 0.4, gx: 6, gy: -8,
    }
  },
  doze: (t) => ({ curl: -0.8 * smoothstep(t, 0, 0.8), shut: 0.9, oh: 0.1, wink: -1, brow: -0.1, flat: 0.3, hy: -0.2, nod: 3, turn: 40, tilt: -4, sag: 0.7, wing: -12, free: 0 }),
  amazed: (t) => {
    // Замер, глаза-блюдца, присел и радостно прыгнул.
    const stare = during(t, -1, 0.6, 0.1), dip = hump(t, 0.5, 0.8), fly = hump(t, 0.76, 1.28), joy = smoothstep(t, 0.68, 0.84)
    return {
      oh: 0.95 * stare, big: 0.42 * stare, pupil: -0.24 * stare, brow: 1.35 * stare + 0.7 * joy, hz: -0.12 * stare, nod: 15 + 9 * joy, sag: 0.8 * dip - 0.5 * fly, hop: 0.95 * fly, turn: FACE,
      wink: t > 0.76 && t < 2.2 ? 1 : 0, wing: 34 * joy, flutter: joy * (t < 2.4 ? 1 : 0.4), Rup: 0.34 * fly, Lup: 0.34 * fly, Rswing: -30 * fly, Lswing: -30 * fly, wag: 24 * joy * Math.sin(t * 13), shut: 0.14 * joy, under: 0.25 * joy,
    }
  },
  squeeze: (t) => {
    // Пыхтит: втянул живот, щёки надуты, лапы гребут.
    const push = Math.max(0, Math.sin(t * 4.4)), row = Math.sin(t * 8.8)
    return { shut: 0.1, puffL: 0.45, puffR: 0.45, wink: 1, frown: 24, brow: -0.35, flat: 0.5, thin: 0.75 + 0.25 * push, long: 0.1 + 0.16 * push, hz: 0.12 + 0.14 * push, shake: 0.35 + 0.4 * push, nod: 8, Rswing: 24 * row, Lswing: -24 * row, Rup: 0.1 * Math.max(0, row), Lup: 0.1 * Math.max(0, -row), wing: 8, flutter: 0.6 }
  },
  stuck: (t) => {
    // Машет лапами, сдаётся, вздыхает и засыпает.
    const fight = during(t, 0, 3.2, 0.3), sigh = during(t, 3.3, 5.2, 0.35), sleep = smoothstep(t, 5.1, 5.7), row = Math.sin(t * 11)
    return {
      thin: 0.4 * fight, shut: 0.55 * fight + 0.9 * sleep, oh: 0.45 * fight + 0.1 * sleep, sad: 0.95 * sigh, frown: 16 * fight - 24 * sigh, brow: 0.2 * fight + 0.5 * sigh - 0.1 * sleep, flat: 0.4, lid: 0.35 * sigh, slant: -10 * sigh, wink: sleep > 0.5 ? -1 : 0,
      Rup: 0.42 * fight + 0.18 * row * fight, Lup: 0.42 * fight - 0.18 * row * fight, Rswing: -34 * fight + 26 * row * fight, Lswing: -34 * fight - 26 * row * fight, shake: 0.6 * fight, hz: 0.16 * fight, hy: -0.16 * sigh - 0.26 * sleep, nod: 15 - 6 * sigh - 13 * sleep, sag: 0.5 * sigh + 0.75 * sleep,
      wing: 22 * fight - 24 * sleep, flutter: fight, tilt: 8 * Math.sin(t * 5.5) * fight - 6 * sleep, free: 1 - sleep,
    }
  },
  caught: (t) => {
    // Лизнул повозку и виновато отвёл глаза.
    const lick = during(t, 0.15, 1.15, 0.16), shy = smoothstep(t, 1.3, 1.6)
    return {
      shut: 0.3 * lick, lick, sweep: lerp(-16, 16, smoothstep(t, 0.4, 1)) * lick, hz: 0.5 * lick - 0.08 * shy, hy: 0.12 * lick - 0.16 * shy, turn: FACE - 50 * lick + 6 * shy, nod: 15 + 6 * lick - 11 * shy,
      sad: 0.96 * shy, frown: -27 * shy, brow: 0.5 * lick + 0.55 * shy, flat: 0.3 * shy, lid: 0.3 * shy, slant: -12 * shy, free: 1 - shy, gx: -26 * shy, gy: -12 * shy + 6 * shy * Math.sin(t * 0.9), Rfore: 0.12 * shy, Ryaw: -16 * shy + 7 * shy * Math.sin(t * 5), sag: 0.35 * shy, wing: 12 * lick - 24 * shy, tilt: 6 * shy,
    }
  },
}

interface Meal { food: THREE.Object3D; time: BiteTime; t: number; total: number; place: THREE.Vector3; size: THREE.Vector3; colors: THREE.Color[]; stop: () => void; done: () => void }
interface Crumb { p: THREE.Vector3; v: THREE.Vector3; turn: THREE.Euler; size: number; life: number; color: THREE.Color }
interface Rest { p: THREE.Vector3; q: THREE.Quaternion }

const SIDES = [['L', 1], ['R', -1]] as const
const LIGHT = new Set<Mood>(['wait', 'follow', 'drool', 'worry'])
const TUBE = [1, 2, 3, 4, 5]
/** Насколько толстеет каждый сегмент у ворот: у шеи меньше, иначе она накрывает голову капюшоном. */
const PLUMP = [0.15, 0.3, 0.32, 0.32, 0.28]

export class Beast {
  readonly root = new THREE.Group()
  /** Готовые точки: сюда крепятся перемены последнего забега, ось Z смотрит наружу. mouth это середина рта: туда летят числа. */
  readonly at: Record<'forehead' | 'back' | 'tail' | 'left' | 'right' | 'mouth', THREE.Object3D>
  private readonly stage: Stage
  private readonly parts = new Map<string, THREE.Object3D>()
  private readonly rest = new Map<string, Rest>()
  private readonly spots: Record<string, Record<string, number[]>>
  private readonly now: Pose = { ...REST }
  private readonly run = Object.fromEntries(KEYS.map((k) => [k, 0])) as Pose
  private feeling: Mood = 'wait'
  /** Секунды с начала настроения и сколько кадров ещё держать позу перед действием. */
  private since = 0
  private hold = 0
  private life = 0
  private beat = 0
  private plump = 0
  private plumpTo = 0
  /** Колыхание после действия и место бугра в теле: 0 у головы, 6 у хвоста. */
  private jelly = 0
  private bump = -9
  private crawling = 0
  /** Сколько ещё длится вылет из ворот. */
  private pop = 0
  private blink = 4.4
  private readonly goal = new THREE.Vector3()
  private looking = false
  private meal: Meal | null = null
  private served: { dish: THREE.Object3D; left: number; all: number } | null = null
  /** Где пасть встречает квартал, в осях самого зверя. */
  private readonly plate = new THREE.Vector3()
  private readonly crumbs: Crumb[] = []
  private readonly crumbMesh: THREE.InstancedMesh
  private seed = 1

  constructor(stage: Stage, models: Models) {
    this.stage = stage
    const body = clayAll(models.make('beast'))
    this.root.name = 'beast-root'
    this.root.add(body)
    body.traverse((o) => { this.parts.set(o.name, o); this.rest.set(o.name, { p: o.position.clone(), q: o.quaternion.clone() }) })
    this.spots = this.part('head').userData.spots as Record<string, Record<string, number[]>>
    this.part('head').rotation.order = 'YXZ'
    for (const [s] of SIDES) { this.part('lid' + s).rotation.order = this.part('under' + s).rotation.order = 'ZXY'; this.part('paw' + s).rotation.order = 'YXZ' }
    for (const name of ['drop', 'bubble', 'crumb']) { const o = this.part(name); o.visible = false; o.castShadow = o.receiveShadow = false }
    this.at = { forehead: this.part('at-forehead'), back: this.part('at-back'), tail: this.part('at-tail'), left: this.part('at-left'), right: this.part('at-right'), mouth: this.part('mouth') }
    const crumb = this.part('crumb') as THREE.Mesh
    this.crumbMesh = new THREE.InstancedMesh(crumb.geometry, crumb.material, 48)
    this.crumbMesh.count = 0
    this.crumbMesh.frustumCulled = false
    this.crumbMesh.castShadow = true
    this.root.add(this.crumbMesh)
    // Лежит на дороге у начала ленты, чуть ближе к игроку. Тело вдоль ленты, лицо повёрнуто к игроку.
    this.root.position.set(MOUTH.x - 0.85, GROUND, MOUTH.z + 0.6)
    this.root.rotation.y = rad(84)
    stage.scene.add(this.root)
    this.root.updateMatrixWorld(true)
    this.root.worldToLocal(this.plate.copy(MOUTH))
    this.pose()
    this.apply()
    stage.breathe((dt) => {
      if (this.meal) return
      this.beat += dt
      if (this.beat < FRAME - 0.004) return
      this.beat = Math.max(0, Math.min(this.beat - FRAME, FRAME / 2))
      if (this.tick()) stage.invalidate()
    })
  }

  /** Глаза и чуть-чуть голова идут за точкой сцены. null: смотрит на квартал у пасти, моргает. */
  look(at: THREE.Vector3 | null) { this.looking = at !== null; if (at) this.goal.copy(at) }

  mood(mood: Mood) {
    if (mood === this.feeling) return
    // Из ворот вылетает с хлопком.
    if (this.feeling === 'squeeze') { this.jelly = 1.6; this.pop = 0.75 }
    // Под курсором настроение меняется часто: там хватает одного кадра, и только если прежнее успело сыграть.
    this.hold = this.pop > 0 ? 0 : LIGHT.has(mood) ? (this.since > 0.4 ? 1 : 0) : 2
    this.feeling = mood
    this.since = 0
  }

  /** 0 в начале забега, 1 у ворот: сегменты толще, ножки едва достают до земли. */
  fat(k: number) { this.plumpTo = clamp(k, 0, 1) }

  /** Бросает недоеденное: город на экране ставят заново. */
  drop() { this.meal?.done() }

  /** Ползёт на месте волной, пока под ним едет дорога. */
  crawl(seconds: number): Promise<void> {
    let t = 0
    return new Promise((done) => { this.stage.animate((dt) => { t += dt; this.crawling = t < seconds ? 1 : 0; if (t < seconds) return; done(); return false }) })
  }

  /** Раскрыл пасть, квартал въехал и сплющился, жуёт, глотнул. Длины этапов в секундах задаёт журнал. Обещание исполняется после глотка, квартал к этому времени убран из сцены. */
  bite(food: THREE.Object3D, time: BiteTime): Promise<void> {
    this.meal?.done()
    return new Promise((ok) => {
      const total = time.open + time.snap + time.chew + time.gulp
      const meal: Meal = { food, time, t: 0, total, place: food.position.clone(), size: food.scale.clone(), colors: tints(food), stop: () => {}, done: () => {
        if (this.meal !== meal) return
        meal.stop(); this.meal = null; food.visible = false; food.removeFromParent(); this.beat = 0; this.jelly = Math.max(this.jelly, 0.8); this.bump = -9; ok()
      } }
      this.meal = meal
      this.beat = 0
      this.tick()
      meal.stop = this.stage.animate((dt) => {
        meal.t += dt
        this.beat += dt
        for (; this.beat >= FRAME - 1e-4 && meal.t < total; this.beat -= FRAME) this.tick()
        if (meal.t >= total - 1e-6) { meal.done(); return false }
      })
    })
  }

  /** Показывает на языке съеденное блюдо: приоткрыл рот, высунул язык и тут же жуёт дальше. Предмет кладёт сцена, размером до клетки. */
  taste(dish: THREE.Object3D, seconds = 0.7) {
    this.served?.dish.removeFromParent()
    this.part('at-tongue').add(dish)
    dish.visible = false
    this.served = { dish, left: seconds, all: seconds }
  }

  private part(name: string): THREE.Object3D { const o = this.parts.get(name); if (!o) throw new Error(`У зверя нет части «${name}»`); return o }
  private random() { this.seed = (Math.imul(this.seed, 48271) >>> 0) % 2147483647; return this.seed / 2147483647 }

  /** Один кадр мультфильма. true: зверь заметно сдвинулся, тени пора пересчитать. */
  private tick(): boolean {
    this.life += FRAME
    this.plump += (this.plumpTo - this.plump) * 0.25
    this.jelly *= 0.8
    this.bits()
    // Перед действием замирает на два кадра.
    if (this.hold > 0 && !this.meal) { this.hold--; this.apply(); return false }
    this.since += FRAME
    const moved = this.pose()
    this.apply()
    return moved > 0.012 || this.jelly > 0.12 || this.crawling > 0 || this.crumbs.length > 0
  }

  /** Двигает числа позы к цели. Возвращает, насколько сдвинулась голова или лапы. */
  private pose(): number {
    const to: Pose = { ...REST, ...(this.meal ? this.chew(this.meal) : MOODS[this.feeling](this.since)) }, was = { ...this.now }
    if (!this.meal && this.pop > 0) {
      const fly = hump(this.pop, 0, 0.75)
      this.pop -= FRAME
      Object.assign(to, { oh: 0.9 * fly, shut: to.shut * (1 - fly), wink: 0, big: 0.3 * fly, pupil: -0.15 * fly, brow: 1.2 * fly, frown: 0, hz: 0.5 * fly, hop: 0.35 * fly, long: 0.55 * fly, wing: 40 * fly, flutter: 1, lid: 0, under: 0 })
    }
    if (this.served) {
      const show = Math.min(1, hump(this.served.left, -0.05, this.served.all + 0.05) * 1.8)
      this.served.left -= FRAME
      this.served.dish.visible = this.now.out > 0.5 && show > 0.8
      Object.assign(to, { shut: 0.5 * show + to.shut * (1 - show), puffL: to.puffL * (1 - show), puffR: to.puffR * (1 - show), grind: 0, out: this.now.shut < 0.72 && show > 0.8 ? 1 : 0, brow: 0.9, turn: FACE, nod: 18, squash: 0 })
      if (this.served.left <= 0) { this.served.dish.removeFromParent(); this.served = null }
    }
    if (!this.meal && !to.wink) this.wink(to)
    for (const k of KEYS) {
      const own = PACE[k] ?? SOFT, [pull, keep] = this.meal && own !== AT_ONCE ? QUICK : own
      this.run[k] = this.run[k] * keep + (to[k] - this.now[k]) * pull
      this.now[k] += this.run[k]
    }
    const n = this.now, d = (k: keyof Pose, w = 1) => Math.abs(n[k] - was[k]) * w
    return Math.max(d('hx'), d('hy'), d('hz'), d('turn', 0.02), d('nod', 0.02), d('tilt', 0.015), d('shut', 0.5), d('wide'), d('Rup'), d('Lup'), d('Ryaw', 0.01), d('Rswing', 0.01), d('sag', 0.3), d('hop'), d('curl'), d('wing', 0.01), d('long'), d('thin', 0.3))
  }

  /** Моргает раз в несколько секунд: кадр прикрыл, два закрыто, кадр открывает. */
  private wink(to: Pose) {
    this.blink -= FRAME
    if (this.blink > 0) return
    const f = Math.round(-this.blink / FRAME)
    to.lid = Math.max(to.lid, [0.55, 1, 1, 0.5][f] ?? 0)
    if (f >= 3) this.blink = this.random() < 0.18 ? 0.25 : 2.2 + this.random() * 3
  }

  /** Поза укуса по часам журнала. Заодно ведёт еду. */
  private chew(m: Meal): Partial<Pose> {
    const { open, snap, chew, gulp } = m.time
    let t = m.t
    if (t < open) {
      // Замер на два кадра и прицелился глазами, присел, раскрыл пасть шире головы.
      const still = Math.min(2 * FRAME, open * 0.3)
      if (t < still - 1e-4) return { ...this.now, wink: 0, free: 1, big: 0.1 }
      const k = (t - still) / (open - still), rise = smoothstep(k, 0.22, 0.85), dip = hump(k, -0.2, 0.4)
      return { shut: 0.8 * dip, wide: 1.04 * rise, turn: lerp(FACE, 20, rise), nod: lerp(16, 9, rise) - 8 * dip, hy: -0.14 * dip + 0.34 * rise, hz: -0.12 * dip - 0.18 * rise, sag: 0.5 * dip, brow: 0.4 + 1.1 * rise, big: 0.16 * rise, free: 1 - 0.5 * rise, gx: -5 * rise, wing: 30 * rise, Rup: 0.05 * rise, Rswing: 10 * rise, Rout: 0.16 * rise, Lfore: -0.62 * rise, Lout: 0.3 * rise, long: 0.05 * rise }
    }
    t -= open
    if (t < snap) {
      const k = clamp((t + FRAME) / snap, 0, 1), close = smoothstep(k, 0.55, 1), go = smoothstep(k, 0, 0.62)
      this.feed(m, go, close)
      if (close > 0.9) { this.jelly = 1.1; this.spill(m, 10, 2.4) }
      return { wide: 1.04 * (1 - close), shut: close, reach: smoothstep(k, 0, 0.45), turn: 20, nod: lerp(9, 3, k), brow: 0.8 - 0.8 * close, free: 0.5, gx: -5, wink: close > 0.6 ? 1 : 0, wing: 34 - 20 * k, squash: 0.2 * close, long: 0.12, Rswing: 8, Rout: 0.16, Lfore: -0.62, Lout: 0.3 }
    }
    m.food.visible = false
    t -= snap
    if (t < chew) {
      // Обычно три жевка, на долгом счёте больше: щёки надуваются по очереди, крошки летят в стороны.
      const bites = Math.max(1, Math.round(chew / 0.42)), u = (t / chew) * bites, n = Math.floor(u), side = n % 2 ? 1 : -1, w = Math.sin(Math.PI * (u - n)), was = Math.floor(((t - FRAME) / chew) * bites)
      if (n !== was) { this.spill(m, 5, 1.5); this.jelly = Math.max(this.jelly, 0.5) }
      const L = side > 0 ? 1.05 * w : 0.22, R = side > 0 ? 0.22 : 1.05 * w
      return { puffL: L, puffR: R, grind: 0.3 * side * w, shut: 1 - L - R - 0.3 * side * w, wink: 1, brow: 0.35 + 0.4 * w, turn: 40, nod: 9 + 5 * w, tilt: 6 * side * w, squash: 0.13 * (1 - w) - 0.05 * w, hy: 0.06 * w, hz: 0.12, reach: 0.25, Rup: 0.05 * w, Rout: 0.08, Lfore: -0.3, Lout: 0.2, wing: 10 + 8 * w, wag: 14 * side, sag: 0.25 * (1 - w) }
    }
    t -= chew
    // Глоток: вытянул шею, бугор покатился к хвосту.
    const k = t / Math.max(gulp, 1e-3), up = hump(k, 0, 0.6)
    this.bump = lerp(-0.6, 6.6, k)
    return { shut: 1 - 0.7 * smoothstep(k, 0.7, 1), wink: k < 0.75 ? 1 : 0, nod: 10 + 18 * up, hy: 0.2 * up, hz: -0.06 * up, turn: lerp(36, FACE, k), brow: 0.4 + 0.5 * up, squash: -0.1 * up + 0.08 * hump(k, 0.55, 1), sag: 0.6 * smoothstep(k, 0.5, 0.8), under: 0.3, wing: 10 }
  }

  /** Квартал едет в пасть (go) и сплющивается между челюстями (close). */
  private feed(m: Meal, go: number, close: number) {
    const { food, place, size } = m, to = this.part('mouth').getWorldPosition(new THREE.Vector3())
    food.parent?.worldToLocal(to)
    const thin = 1 - 0.86 * close, small = 1 - 0.34 * go
    to.y -= 0.5 * size.y * thin
    food.position.lerpVectors(place, to, go)
    food.scale.set(size.x * small, size.y * thin * (1 - 0.12 * go), size.z * (1 - 0.5 * go))
    food.visible = close < 0.93
  }

  /** Крошки цвета съеденного вылетают из уголков рта. */
  private spill(m: Meal | null, count: number, force: number, colors = m?.colors ?? [new THREE.Color('#f5c340'), new THREE.Color('#ecc7a9')]) {
    const from = this.root.worldToLocal(this.part('mouth').getWorldPosition(new THREE.Vector3()))
    for (let i = 0; i < count && this.crumbs.length < 48; i++) {
      const a = this.random() * Math.PI * 2, f = force * (0.55 + this.random() * 0.7)
      this.crumbs.push({ p: from.clone().add(new THREE.Vector3(Math.cos(a) * 0.55, Math.sin(a) * 0.12, 0.25)), v: new THREE.Vector3(Math.cos(a) * f * 0.8, 1.2 + this.random() * force, 0.5 + this.random() * f), turn: new THREE.Euler(a, a * 2, a * 3), size: 0.6 + this.random() * 0.9, life: 1.6, color: colors[Math.floor(this.random() * colors.length)]! })
    }
  }

  /** Крошки летят и ложатся. Заодно миги, которые случаются один раз: отрыжка и приземление. */
  private bits() {
    if (this.feeling === 'full' && !this.meal && Math.abs((this.since % 6.4) - 1.62) < FRAME / 2) { this.spill(null, 9, 2); this.jelly = 1 }
    if (this.feeling === 'amazed' && Math.abs(this.since - 1.29) < FRAME / 2) this.jelly = 1.5
    if (!this.crumbs.length && !this.crumbMesh.count) return
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3()
    let n = 0
    for (const c of [...this.crumbs]) {
      c.life -= FRAME
      if (c.life <= 0) { this.crumbs.splice(this.crumbs.indexOf(c), 1); continue }
      if (c.p.y > 0.05) { c.v.y -= 11 * FRAME; c.p.addScaledVector(c.v, FRAME); c.turn.x += 0.7; c.turn.y += 0.5; if (c.p.y < 0.05) c.p.y = 0.05 }
      this.crumbMesh.setMatrixAt(n, m.compose(c.p, q.setFromEuler(c.turn), s.setScalar(c.size * Math.min(1, c.life * 4))))
      this.crumbMesh.setColorAt(n++, c.color)
    }
    this.crumbMesh.count = n
    this.crumbMesh.instanceMatrix.needsUpdate = true
    if (this.crumbMesh.instanceColor) this.crumbMesh.instanceColor.needsUpdate = true
  }

  /** Раскладывает числа позы по частям. */
  private apply() {
    const p = this.now, t = this.life, breath = Math.sin(t * (this.feeling === 'doze' ? 1.5 : 1.95)), sway = (i: number) => this.jelly * Math.sin(t * 17 - i * 1.1)
    const shiver = p.shake * (Math.round(t / FRAME) % 2 ? 1 : -1)
    this.head(p, breath, sway, shiver)
    this.spine(p, breath, sway, shiver)
    this.face(p)
    this.limbs(p, breath)
    this.wet(p, breath)
  }

  /** Тело: сегменты идут цепочкой от шеи, волна, бугор и дыхание бегут по ним с опозданием. */
  private spine(p: Pose, breath: number, sway: (i: number) => number, shiver: number) {
    const plump = (i: number) => 1 + PLUMP[i - 1]! * this.plump
    const head = this.part('head'), pull = new THREE.Vector3(head.position.x, head.position.y - p.hop - this.rest.get('head')!.p.y, head.position.z), at = new THREE.Vector3(), step = new THREE.Vector3(), last = new THREE.Vector3()
    let yaw = -p.turn * 0.1, before = 0
    for (const i of TUBE) {
      const seg = this.part('seg' + i), base = this.rest.get('seg' + i)!, wave = this.crawling * Math.sin(this.life * 9 + i * 1.25), up = Math.max(0, wave), swell = 0.2 * bell(this.bump - i, 0.75)
      yaw += [0, 3, 4, 5, 5][i - 1]! + p.curl * [24, 44, 48, 50, 50][i - 1]!
      const gap = (before - base.p.z) * (1 + p.long * 0.5 - p.sag * 0.05 + 0.05 * this.plump) - 0.17 * wave
      at.sub(step.set(Math.sin(rad(yaw)), 0, Math.cos(rad(yaw))).multiplyScalar(gap))
      before = base.p.z
      const fat = plump(i), wide = fat * (1 + 0.012 * breath * (1 - i * 0.08) + swell + 0.05 * p.sag - 0.17 * p.thin + 0.04 * sway(i)), tall = fat * (1 + 0.016 * breath + swell - 0.09 * p.sag - 0.12 * p.thin - 0.05 * sway(i))
      seg.scale.set(wide, tall, 1 + 0.06 * p.long + 0.3 * swell + 0.08 * up + 0.08 * this.plump)
      // Передние сегменты тянутся за головой, задние остаются на месте.
      const drag = [0.52, 0.26, 0.1, 0.03, 0][i - 1]!
      seg.position.set(at.x + pull.x * drag + shiver * 0.018 * (i % 2 ? 1 : -1), base.p.y * tall + p.hop * (1 - i * 0.05) + 0.2 * up + Math.max(0, pull.y) * drag * 0.6, at.z + pull.z * drag)
      seg.rotation.set(0, rad(yaw), rad(1.6 * sway(i + 2) + shiver * 0.8))
      if (i === 5) last.copy(seg.position)
      for (const [s, k] of i > 1 ? SIDES : []) {
        const leg = this.part(`leg${i - 1}${s}`), b = this.rest.get(`leg${i - 1}${s}`)!, out = b.p.x * lerp(1, 1.18, this.plump) * (1 + 0.05 * p.sag)
        // Толстеет: живот ложится на землю, ножки растопыриваются и едва её достают.
        leg.position.set(out, b.p.y + 0.12 * this.plump + p.hop + 0.2 * up, b.p.z - base.p.z).applyAxisAngle(Y, rad(yaw)).add(step.set(at.x, 0, at.z))
        leg.rotation.set(rad(26 * wave * k), rad(yaw), rad(k * (24 * this.plump + 16 * p.hop + 10 * p.sag)))
      }
    }
    const neck = this.part('neck'), s1 = this.part('seg1').position, long = s1.distanceTo(head.position)
    // Шею видно, только когда голова тянется: иначе она торчала бы в глотке.
    neck.visible = long > 0.86
    step.subVectors(head.position, s1).normalize()
    neck.position.copy(head.position).addScaledVector(step, -0.46 - (long - 0.46) / 2)
    neck.quaternion.setFromUnitVectors(Z, step)
    neck.scale.set(plump(1), plump(1), Math.max(0.2, (long - 0.46) / 2 + 0.16))
    const tail = this.part('tail'), tb = this.rest.get('tail')!, s5 = this.rest.get('seg5')!
    tail.position.set(0, (tb.p.y - s5.p.y) * plump(5), (tb.p.z - s5.p.z) * (1 + 0.08 * this.plump)).applyAxisAngle(Y, rad(yaw)).add(last)
    tail.rotation.set(0, rad(yaw + p.wag + 8 * sway(6)), rad(p.wag * 0.4))
    tail.scale.setScalar(1 + 0.12 * this.plump + 0.25 * bell(this.bump - 6, 0.7))
  }

  private head(p: Pose, breath: number, sway: (i: number) => number, shiver: number) {
    const head = this.part('head'), base = this.rest.get('head')!, gaze = this.gaze(p)
    head.position.set(p.hx, base.p.y + 0.1 * this.plump + p.hy + p.hop + 0.016 * breath - 0.06 * p.sag, p.hz).add(tmp.set(0, 0.06 * this.crawling * Math.max(0, Math.sin(this.life * 9)), 0.13 * this.crawling * Math.sin(this.life * 9)))
    head.rotation.set(-rad(p.nod + gaze.y * 0.22 * p.free + 0.8 * breath), -rad(p.turn - gaze.x * 0.2 * p.free), rad(p.tilt - (LEAN * p.turn) / FACE + 1.5 * sway(0) + shiver * 1.2))
    const q = p.squash + 0.05 * sway(1) + 0.02 * p.sag, big = 1 + 0.09 * this.plump
    head.scale.set(big * (1 + q * 0.5), big * (1 - q), big * (1 + q * 0.5))
    this.mouth(p)
    if (p.reach > 0.01) {
      head.updateMatrixWorld(true)
      const mouth = this.root.worldToLocal(this.part('mouth').getWorldPosition(new THREE.Vector3()))
      head.position.addScaledVector(mouth.sub(this.plate), -p.reach)
    }
  }

  /** Куда смотрят глаза: углы от лица к цели, вправо и вверх. */
  private gaze(p: Pose): { x: number; y: number } {
    if (this.meal) tmp.copy(this.meal.place).add(up05)
    else if (this.looking) tmp.copy(this.goal)
    else if (this.feeling === 'worry') blockAt(1, tmp).add(up05)
    else blockAt(0, tmp).add(up05)
    this.root.worldToLocal(tmp).sub(new THREE.Vector3(p.hx, 1.95 + p.hy, p.hz + 0.5))
    const yaw = THREE.MathUtils.radToDeg(Math.atan2(tmp.x, tmp.z)) + p.turn, pitch = THREE.MathUtils.radToDeg(Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z))) - p.nod
    return { x: clamp(yaw, -70, 70), y: clamp(pitch, -45, 45) }
  }

  /** Рот и всё, что держится на коже головы: глаза, брови, щёки, рога едут за выражением. */
  private mouth(p: Pose) {
    const w: Record<string, number> = { shut: p.shut, wide: p.wide, oh: p.oh, sad: p.sad, puffL: p.puffL, puffR: p.puffR, grind: p.grind }
    for (const name of ['skull', 'jaw']) blend(this.part(name) as THREE.Mesh, w)
    const sum = Object.values(w).reduce((a, b) => a + b, 0) - p.wide + p.oh * 0.8
    blend(this.part('tongue') as THREE.Mesh, { lick: p.lick, out: p.out, ball: clamp(p.ball + smoothstep(sum, 0.45, 0.85) * (1 - p.lick) * (1 - p.out), 0, 1) })
    this.part('tongue').rotation.z = rad(p.sweep)
    for (const [name, row] of Object.entries(this.spots)) {
      const o = this.part(name), base = row.open!, v = base.slice()
      for (const [k, x] of Object.entries(w)) if (x) for (let i = 0; i < 7; i++) v[i]! += x * (row[k]![i]! - base[i]!)
      o.position.set(v[0]!, v[1]!, v[2]!)
      o.quaternion.set(v[3]!, v[4]!, v[5]!, v[6]!).normalize()
    }
  }

  private face(p: Pose) {
    const gaze = this.gaze(p), happy = p.wink > 0.5, asleep = !happy && (p.wink < -0.5 || p.lid > 0.93), shut = happy || asleep
    for (const [s, k] of SIDES) {
      const eye = this.part('eye' + s), pupil = this.part('pupil' + s), lid = this.part('lid' + s), under = this.part('under' + s), wink = this.part('wink' + s), brow = this.part('brow' + s), size = 1 + p.big
      eye.scale.set(size, size, 0.66 * size)
      // Глаз на голове развёрнут наружу, поэтому один и тот же взгляд для левого и правого это разные углы.
      const x = clamp((gaze.x - k * 13) * 0.62 * p.free + p.gx, -18, 18), y = clamp((gaze.y + 4) * 0.55 * p.free + p.gy, -13, 15)
      pupil.rotation.set(-rad(y), rad(x), 0, 'YXZ')
      // Зрачок растёт и сжимается на месте, а не уходит внутрь глаза.
      pupil.scale.setScalar(1 + p.pupil)
      pupil.position.set(0, 0, -EYE * p.pupil).applyQuaternion(pupil.quaternion)
      this.part('white' + s).visible = !shut
      pupil.visible = !shut && p.lid < 0.8
      const top = shut ? 1 : p.lid
      lid.visible = top > 0.03
      lid.rotation.set(lerp(-1.25, 0.72, top), 0, rad(shut ? 0 : k * p.slant))
      under.visible = !shut && p.under > 0.03
      under.rotation.set(lerp(1.2, -0.5, p.under), 0, 0)
      wink.visible = shut
      wink.rotation.z = asleep ? Math.PI : 0
      brow.translateY(0.10 * p.brow + (k < 0 ? 0.07 * p.cock : 0) + (happy ? 0.03 : 0))
      brow.translateZ(0.02 * Math.abs(p.brow))
      brow.rotateZ(rad(k * p.frown))
      blend(brow as THREE.Mesh, { flat: clamp(p.flat, -0.3, 1) })
      this.part('cheek' + s).scale.setScalar(1 + 0.26 * (k > 0 ? p.puffL : p.puffR) + 0.05 * p.under)
    }
  }

  private limbs(p: Pose, breath: number) {
    const s1 = this.part('seg1'), b1 = this.rest.get('seg1')!, s2 = this.part('seg2')
    for (const [s, k] of SIDES) {
      const paw = this.part('paw' + s), b = this.rest.get('paw' + s)!, up = p[`${s}up`], fore = p[`${s}fore`], out = p[`${s}out`], swing = p[`${s}swing`], yaw = p[`${s}yaw`], walk = this.crawling * Math.sin(this.life * 9 + 0.6)
      paw.position.set(b.p.x * lerp(1, 1.14, this.plump) + k * out, b.p.y + 0.05 * this.plump + up + p.hop + 0.12 * Math.max(0, walk * k), b.p.z - b1.p.z + fore + 0.16 * walk * k + (k < 0 ? -0.56 : 0.16)).applyAxisAngle(Y, s1.rotation.y)
        .add(tmp.set(s1.position.x, 0, s1.position.z))
      paw.scale.setScalar(0.92)
      paw.rotation.set(rad(swing + 10 * walk * k), s1.rotation.y + rad(k * yaw), rad(k * (6 * this.plump + 5 * p.sag)))
      const wing = this.part('wing' + s), w = this.rest.get('wing' + s)!, shake = p.flutter * (Math.round(this.life / FRAME) % 2 ? 9 : -9)
      wing.position.set(w.p.x, (w.p.y - this.rest.get('seg2')!.p.y) * (1 + PLUMP[1]! * this.plump), w.p.z - this.rest.get('seg2')!.p.z + 0.16).applyAxisAngle(Y, s2.rotation.y).add(s2.position)
      wing.scale.setScalar(1.06)
      wing.rotation.set(rad(-4 - p.wing * 0.3), s2.rotation.y + rad(k * (14 + p.wing * 0.2)), rad(-k * (-4 + p.wing * 0.7 + shake + 2 * breath)), 'YXZ')
    }
  }

  /** Капля слюны растёт и падает, сонный пузырь дышит. */
  private wet(p: Pose, breath: number) {
    const drop = this.part('drop'), bubble = this.part('bubble'), dream = p.wink < -0.5
    drop.visible = this.feeling === 'drool' && !this.meal
    if (drop.visible) {
      const u = (this.since % 1.5) / 1.5, lip = this.root.worldToLocal(this.part('lip').getWorldPosition(new THREE.Vector3()))
      const grow = Math.min(1, u / 0.5), fall = Math.max(0, u - 0.5) * 1.5
      drop.position.set(lip.x, Math.max(0.05, lip.y - 0.10 * grow - 5.5 * fall * fall), lip.z)
      drop.scale.set(0.6 + 1.3 * grow, 0.6 + 1.7 * grow, 0.6 + 1.3 * grow)
    }
    bubble.visible = dream
    if (dream) {
      const nose = this.part('nose')
      nose.updateWorldMatrix(true, false)
      bubble.position.copy(this.root.worldToLocal(nose.getWorldPosition(new THREE.Vector3())))
      bubble.quaternion.copy(nose.getWorldQuaternion(new THREE.Quaternion())).premultiply(this.root.getWorldQuaternion(new THREE.Quaternion()).invert())
      bubble.scale.setScalar(0.42 + 0.26 * breath)
    }
  }
}

const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), up05 = new THREE.Vector3(0, 0.55, 0), tmp = new THREE.Vector3()

function blend(mesh: THREE.Mesh, weights: Record<string, number>) {
  for (const [name, i] of Object.entries(mesh.morphTargetDictionary ?? {})) mesh.morphTargetInfluences![i] = weights[name] ?? 0
}

/** Несколько цветов еды: крошки получаются из того, что он съел. */
function tints(food: THREE.Object3D): THREE.Color[] {
  const out: THREE.Color[] = []
  food.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || out.length > 11) return
    const m = [o.material].flat()[0] as THREE.MeshStandardMaterial, c = o.geometry.attributes.color as THREE.BufferAttribute | undefined
    for (let i = 0; i < 3; i++) { const tint = m.color ? m.color.clone() : new THREE.Color('#ecc7a9'); if (c && m.vertexColors) { const n = Math.floor((c.count * (i + 0.5)) / 3); tint.multiply(new THREE.Color(c.getX(n), c.getY(n), c.getZ(n))) } out.push(tint) }
  })
  return out.length ? out : [new THREE.Color('#ecc7a9')]
}
