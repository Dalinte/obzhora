import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Pace } from './pace.ts'

export interface StageOptions {
  background?: THREE.ColorRepresentation | null
  /** Сила мягкого отражённого света от окружения. */
  ambient?: number
  sun?: { color?: THREE.ColorRepresentation; intensity?: number; position?: [number, number, number]; area?: number; mapSize?: number }
  exposure?: number
  fov?: number
}

type Task = (dt: number, time: number) => boolean | void

/**
 * Рендер, свет, размер окна и цикл кадров.
 * Кадр рисуется, только когда что-то меняется: вызови invalidate() после разовой правки
 * или держи движение через animate(). Живой фон (дым, вода, дыхание) идёт через breathe().
 * В покое страница не просыпается вообще.
 */
export class Stage {
  readonly canvas: HTMLCanvasElement
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly sun: THREE.DirectionalLight
  /** Множитель времени. На время показа его ставит Timeline по настройке скорости, в остальное время он равен 1. */
  speed = 1
  maxPixelRatio = 2
  private readonly tasks = new Set<Task>()
  private readonly ambient = new Set<(dt: number) => void>()
  private readonly resizeHooks = new Set<(w: number, h: number) => void>()
  private readonly frameHooks = new Set<() => void>()
  private readonly pace = new Pace()
  /** Размер холста в пикселях окна. Помним его сами: вопрос к странице посреди кадра заставил бы её заново считать раскладку. */
  private wide = 1
  private tall = 1
  private dirty = true
  private held = false
  private manual = false
  private queued = false
  private asleep = true
  private nap = 0
  private last = 0
  private time = 0
  /** Сколько времени живой фон ещё не получил. */
  private debt = 0

  constructor(canvas: HTMLCanvasElement, o: StageOptions = {}) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: o.background === null, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.toneMappingExposure = o.exposure ?? 1
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // Тени пересчитываются, только когда движутся предметы: живой фон их не трогает.
    this.renderer.shadowMap.autoUpdate = false
    if (o.background !== null) this.scene.background = new THREE.Color(o.background ?? '#101218')

    const reflect = () => { const pmrem = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; pmrem.dispose() }
    reflect()
    this.scene.environmentIntensity = o.ambient ?? 0.55
    // Видеокарта перезапустилась, например после сна компьютера. Отражения жили только в её памяти, поэтому рисуем их заново.
    canvas.addEventListener('webglcontextrestored', () => { reflect(); this.invalidate() })

    const s = o.sun ?? {}
    this.sun = new THREE.DirectionalLight(s.color ?? '#ffe2b8', s.intensity ?? 3)
    this.sun.position.set(...(s.position ?? [6, 12, 8]))
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(s.mapSize ?? 2048)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.03
    this.sun.shadow.radius = 4
    const a = s.area ?? 10, cam = this.sun.shadow.camera
    cam.left = cam.bottom = -a; cam.right = cam.top = a; cam.near = 0.5; cam.far = 60
    this.scene.add(this.sun, this.sun.target)

    this.camera = new THREE.PerspectiveCamera(o.fov ?? 32, 1, 0.1, 200)
    this.resize()
    // Новый размер стирает холст, поэтому рисуем сразу: иначе экран на кадр гаснет.
    new ResizeObserver(() => { if (canvas.clientWidth !== this.wide || canvas.clientHeight !== this.tall) { this.resize(); this.renderNow() } }).observe(canvas)
    document.addEventListener('visibilitychange', () => this.wake())
  }

  /** Пауза: время сцены стоит, картинка остаётся. */
  get paused() { return this.held }
  set paused(on: boolean) { this.held = on; this.wake() }

  invalidate() { this.dirty = true; this.wake() }

  /** Функция вызывается каждый кадр, пока не вернёт false. Возвращает отмену. */
  animate(task: Task): () => void {
    this.tasks.add(task)
    this.wake()
    return () => { if (this.tasks.delete(task)) this.invalidate() }
  }
  /** Живой фон: не чаще тридцати кадров в секунду, всегда с обычной скоростью и без пересчёта теней. Возвращает отмену. */
  breathe(task: (dt: number) => void): () => void {
    this.ambient.add(task)
    this.wake()
    return () => { if (this.ambient.delete(task)) this.invalidate() }
  }

  onResize(hook: (w: number, h: number) => void) { this.resizeHooks.add(hook); hook(this.wide, this.tall) }
  /** После каждого нарисованного кадра: здесь подписи встают над своими зданиями через project(). */
  onFrame(hook: () => void) { this.frameHooks.add(hook); this.invalidate() }

  /** Точка сцены в пикселях окна: сюда ставятся подписи интерфейса. */
  project(point: THREE.Vector3): { x: number; y: number; visible: boolean } {
    const v = probe.copy(point).project(this.camera)
    return { x: ((v.x + 1) / 2) * this.wide, y: ((1 - v.y) / 2) * this.tall, visible: v.z < 1 }
  }
  /** Обратно к project(): точка сцены на высоте height под этими пикселями окна. Туда игрок ведёт карту. */
  unproject(x: number, y: number, height = 0): THREE.Vector3 {
    const eye = this.camera.position, way = new THREE.Vector3((x / this.wide) * 2 - 1, 1 - (y / this.tall) * 2, 0.5).unproject(this.camera).sub(eye)
    return way.multiplyScalar((height - eye.y) / way.y).add(eye)
  }

  renderNow(shadows = true) {
    this.renderer.shadowMap.needsUpdate = shadows
    this.renderer.render(this.scene, this.camera)
    this.dirty = false
    for (const hook of this.frameHooks) hook()
  }

  /** Для снимков: дальше время идёт только через advance(), и кадр снимается в точный миг, как бы ни был занят компьютер. */
  async advance(seconds: number, step = 1 / 60) {
    this.manual = true
    // Между шагами доходят await внутри показа.
    for (let t = 0; t < seconds - 1e-6; t += step) { this.run(step); await new Promise((ok) => setTimeout(ok)) }
    this.renderNow()
  }

  /** Новая карта снова рисуется с полной чёткостью: прежняя помеха могла уйти. */
  refresh() { this.pace.reset(); this.resize() }

  private sharpen() { this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.maxPixelRatio) * this.pace.sharp) }
  private resize() {
    const w = (this.wide = this.canvas.clientWidth || innerWidth), h = (this.tall = this.canvas.clientHeight || innerHeight)
    this.sharpen()
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    for (const hook of this.resizeHooks) hook(w, h)
    this.invalidate()
  }

  private wake() {
    clearTimeout(this.nap)
    if (this.queued || this.manual) return
    this.queued = true
    requestAnimationFrame(this.frame)
  }
  private frame = (now: number) => {
    this.queued = false
    if (document.hidden || this.manual) { this.asleep = true; return }
    // После сна прошлый кадр был давно: движение начинается с обычного шага, а не с рывка.
    const gap = this.asleep ? 1 / 60 : (now - this.last) / 1000, playing = this.tasks.size > 0 && !this.held
    this.last = now
    // Чёткость меняем до рисования: она стирает холст. В рабочей сборке она всегда полная, чтобы снимки не зависели от занятости компьютера.
    if (import.meta.env.MODE !== 'work' && playing && !this.asleep && this.pace.add(gap)) this.sharpen()
    this.run(Math.min(0.05, gap))
    this.asleep = false
    if (this.dirty || (this.tasks.size && !this.held)) this.wake()
    else if (this.ambient.size && !this.held) this.nap = window.setTimeout(() => this.wake(), 24)
    else this.asleep = true
  }
  /** Шаг времени и кадр, если что-то сдвинулось. */
  private run(real: number) {
    const playing = this.tasks.size > 0 && !this.held
    if (playing) {
      const dt = real * this.speed
      this.time += dt
      // Ошибка в одном движении не останавливает остальные.
      for (const task of [...this.tasks]) try { if (task(dt, this.time) === false) this.tasks.delete(task) } catch (e) { console.error(e); this.tasks.delete(task) }
    }
    this.debt += real
    const breath = this.ambient.size > 0 && !this.held && this.debt >= 0.031
    if (breath) { for (const task of [...this.ambient]) try { task(Math.min(0.1, this.debt)) } catch (e) { console.error(e); this.ambient.delete(task) } this.debt = 0 }
    if (playing || this.dirty) this.renderNow()
    else if (breath) this.renderNow(false)
  }
}
const probe = new THREE.Vector3()

/** Луч из мыши в сцену: ближайший объект из списка или null. */
export class Picker {
  private readonly ray = new THREE.Raycaster()
  private readonly point = new THREE.Vector2()
  private readonly stage: Stage
  constructor(stage: Stage) { this.stage = stage }
  at(e: { clientX: number; clientY: number }, targets: THREE.Object3D[]): THREE.Intersection | null {
    const r = this.stage.canvas.getBoundingClientRect()
    this.point.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.point, this.stage.camera)
    return this.ray.intersectObjects(targets, true)[0] ?? null
  }
}
