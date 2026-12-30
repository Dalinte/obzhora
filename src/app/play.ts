// Ведёт забег на экране: принимает щелчки, шлёт команды ядру, проигрывает журнал и сохраняет игру.
import * as THREE from 'three'
import { RUNS } from '../content/index.ts'
import { apply, ends, forecast, hints, lastRound, payable, replay, room, startRun } from '../core/game.ts'
import { buildingOf, reach } from '../core/rules.ts'
import { review } from '../core/advice.ts'
import { lessonStart, skipTo, type Mistake } from '../core/lessons.ts'
import { PACE } from '../core/pace.ts'
import type { Block, BuildingId, Command, DishId, Event, Forecast, Hint, Plate, ProductId, RunSave, State, Uid } from '../core/types.ts'
import type { GameSound } from '../audio/game.ts'
import type { Beast, Mood } from '../scene/beast.ts'
import { Field, type Shine } from '../scene/field.ts'
import { dishOnTongue } from './tongue.ts'
import { blockAt, MOUTH, SIGN } from '../scene/layout.ts'
import { wait, type Timeline } from '../scene/motion.ts'
import type { Stage } from '../scene/stage.ts'
import { bookScreen, giftScreen, lostScreen, newsCard, wonScreen } from '../ui/cards.ts'
import { h, plural } from '../ui/dom.ts'
import type { Guide } from '../ui/guide.ts'
import { homes, Hud, leg } from '../ui/hud.ts'
import { dishPic, icon } from '../ui/icons.ts'
import { pauseScreen } from '../ui/menus.ts'
import type { News } from '../ui/news.ts'
import { around, placeOf } from '../ui/place.ts'
import type { Screens } from '../ui/screens.ts'
import { dishName, Signs, spill } from '../ui/signs.ts'
import { hideTip } from '../ui/tip.ts'
import { hintsFor, type Spots } from './lessons.ts'
import { dropSave, keep, readProfile, readSave } from './saves.ts'
import { set, settings, tempo } from './settings.ts'

/** Сколько городов готово. Дальше игра честно говорит, что следующий строится. */
export const CITIES = 3

/** Табличка только что открывшегося квартала. */
const bare = (b: Block): Plate => ({ block: b.id, dinners: 0, parts: [], sum: 0, dish: null, mult: 1, flat: 0, satiety: b.wild.satiety, now: b.wild.satiety, never: false })
/** home: открыть главное меню. */
export interface Parts { stage: Stage; field: Field; beast: Beast; screens: Screens; line: Timeline<Event>; guide: Guide; news: News; root: HTMLElement; pics: Map<string, string>; sound: GameSound; home: () => void }
/** Игрок ушёл из города или начал раунд заново: показ, который ещё идёт, обрывается на ближайшем ожидании. */
const GONE = Symbol('показ оборван')
const luck = () => Math.random().toString(36).slice(2)
/** Здесь выйдет новое блюдо из трёх продуктов. */
const grandOf = (q: Hint) => !!q.dish && (q.after.plates.find((p) => p.block === q.block)?.mult ?? 1) > 2
/** Каким блюдом выйдет этот квартал. */
const dishAt = (f: Forecast, block: Uid) => f.plates.find((p) => p.block === block)?.dish ?? null
export class Play {
  readonly hud: Hud
  readonly signs: Signs
  private profile = readProfile()
  private save!: RunSave
  private hand: number | null = null
  private over: Uid | null = null
  private busy = false
  private hintMap: Map<Uid, Hint> | null = null
  private now!: Forecast
  /** Хотя бы одно здание с подносов есть куда поставить. В последний ход, когда еды хватает, строить незачем. */
  private useful = false
  private warned = 0
  private pressed = false
  /** Лента, какой её сейчас видит игрок: во время показа она меняется вместе с событиями. */
  private shown: Block[] = []
  private readonly p: Parts
  /** Растёт, когда город ставят на экран заново. */
  private era = 0
  constructor(parts: Parts) {
    this.p = parts; const { root, stage, field, screens } = parts
    this.hud = new Hud(root, { grab: (i) => this.grab(i, true), peek: (i) => this.peek(i), idle: (i) => { const list = hints(this.state, i); return !!list.length && list.every((x) => !x.gain) }, ring: () => this.ring(), undo: () => this.undo(), book: () => { parts.guide.did('book'); bookScreen(screens, this.profile.pages, this.seen) }, menu: () => this.menu(), speed: () => { parts.guide.did('speed'); set({ speed: settings.speed === 1 ? 2 : 1 }); this.hud.speed(settings.fast, settings.speed === 2) } }, parts.pics)
    this.signs = new Signs(root, stage, field); dishOnTongue('unknown')
    this.signs.onPick = (id) => this.drop(id); this.signs.onOver = (id) => this.hover(id); this.signs.onTold = () => parts.guide.did('sum')
    // Мышь задержалась над помощником: светится всё, до чего он дотягивается.
    this.signs.onAbout = (id) => { if (this.hand !== null || this.busy || this.hintMap) return; const i = this.shown.findIndex((b) => b.id === id); field.shine(new Map((this.shown[i]?.plots ?? []).flatMap((x) => (x ? this.reach(i, x.kind) : [])))) }
    const c = stage.canvas
    c.addEventListener('pointermove', (e) => { const free = this.hand === null, id = free && this.busy ? null : field.pick(e); this.signs.about(free ? id : null); if (free) { c.style.cursor = 'default'; return } this.hover(id); c.style.cursor = id !== null && this.hintMap?.has(id) ? 'pointer' : 'default'; if (this.hand !== null && this.over === null) parts.beast.look(stage.unproject(e.clientX, e.clientY, 0.8)) })
    c.addEventListener('pointerleave', () => this.signs.about(null))
    c.addEventListener('click', (e) => { const id = field.pick(e); if (id !== null) this.drop(id) })
    // Дом можно и перетащить: нажал на поднос, отпустил над кварталом.
    addEventListener('pointerup', (e) => { if (!this.pressed) return; this.pressed = false; if (this.hand === null || (e.target as Element | null)?.closest?.('.tray')) return; const sign = (e.target as Element | null)?.closest?.<HTMLElement>('[data-block]'), id = sign ? Number(sign.dataset.block) : e.target === c ? field.pick(e) : null; if (id !== null) this.drop(id) })
    addEventListener('contextmenu', (e) => { if (this.hand !== null) { e.preventDefault(); this.release() } })
    addEventListener('keydown', (e) => { if (screens.open || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Space') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.(); this.ring() }
      else if (/^Digit[1-3]$/.test(e.code)) this.grab(Number(e.code.at(-1)) - 1)
      else if (e.code === 'Backspace' || e.code === 'KeyZ') this.undo()
      else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && this.hintMap?.size) { const ids = [...this.hintMap.keys()], i = this.over === null ? (e.code === 'ArrowRight' ? -1 : ids.length) : ids.indexOf(this.over); this.hover(ids[(i + (e.code === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length]!) }
      else if (e.code === 'Enter' && this.over !== null) { e.preventDefault(); this.drop(this.over) } })
    // Облачко заказа стоит левее первой таблички, где бы камера её ни показала.
    stage.onFrame(() => { const at = stage.project(SIGN); this.hud.orderEl.style.left = `${at.x}px` })
  }
  /** Esc, когда закрывать нечего. */
  escape() { if (this.hand !== null) this.release(); else if (!this.busy) this.menu() }
  get state() { return this.save.now }
  /** Настроение зверя видно и слышно. */
  private feel(mood: Mood) { this.p.beast.mood(mood); this.p.sound.mood(mood) }
  get playing() { return this.busy }
  /** Зверь спит в воротах: сцена живёт и за экраном победы. */
  get won() { return this.save?.now.phase === 'won' }
  /** Ждёт показ. Города, для которого он шёл, на экране уже нет: дальше этого места он не идёт. */
  private async still<T>(what: Promise<T>): Promise<T> { const era = this.era, x = await what; if (era !== this.era) throw GONE; return x }
  /** Запускает показ, который игрок может оборвать. */
  private run(show: Promise<unknown>) { void show.catch((e: unknown) => { if (e !== GONE) throw e }) }
  /** Останавливает всё, что движется: дальше город ставят заново или уходят в главное меню. */
  private cut() {
    this.era++; const { line, stage, beast, news, guide } = this.p; line.stop(); stage.speed = 1; beast.drop(); this.signs.clear(); hideTip(); news.forget(); guide.forget()
    this.hud.el.querySelector('.toast')?.remove(); this.hud.note(null); this.busy = false; this.hand = this.over = null; this.hintMap = null
  }
  /** Игрок ушёл в главное меню. Город сохранён после каждой команды, показ доигрывать незачем. */
  leave() { this.cut(); this.signs.el.classList.add('away'); this.hud.el.classList.add('away') }

  // ── начало и сохранение ──
  begin(run = this.profile.run) {
    const q = new URLSearchParams(import.meta.env.MODE === 'work' ? location.search : ''), id = Math.min(Number(q.get('run')) || Math.min(run, CITIES), RUNS.length), seed = q.get('seed') ?? luck()
    // Для проверок: ?run=2 начинает со второго забега, ?round=3 с его третьего раунда.
    // Дошёл в этом городе хотя бы до второго раунда: учебное начало он уже видел, дальше город каждый раз новый.
    const lesson = RUNS.find((r) => r.id === id)!.rounds[1]!.turns[0]!.news, again = id > 1 && !!lesson && this.p.news.has(lesson)
    const { state } = startRun(id, seed, this.profile.pages, again), round = Number(q.get('round')) - 1; this.fresh(round < 1 ? state : id === 1 ? lessonStart(round) : skipTo(state, round), round < 1)
  }
  /** Начатый город: из хранилища, а если браузер его закрыл, из памяти. */
  resume(): boolean { const s = this.saved ?? readSave(); if (!s) return false; this.save = s; this.open(); return true }
  /** hello: забег только начался. Кроме первого, его открывает короткая надпись. */
  private fresh(state: State, hello = false) {
    this.save = { v: 1, now: state, undo: [], starts: Object.assign([], { [state.round]: structuredClone(state) }), played: [], dealt: [...state.trays], pages: [] }; const city = hello && state.run > 1; this.open(city); if (!city) return
    const n = RUNS.find((r) => r.id === state.run)!.rounds.length
    this.busy = true; this.run(this.still(this.toast(h('b', null, 'Новый город'), h('small', null, `До ворот ${n} ${plural(n, 'раунд', 'раунда', 'раундов')}`), state.run === 2 && h('small', null, 'Кварталы останутся с тобой до ворот'), state.run === 2 ? 2.4 : 1.6)).then(() => { this.busy = false; this.sync(); this.newTurn() }))
  }
  private open(quiet = false) {
    this.cut(); const s = this.state, { field, beast, sound } = this.p; this.signs.el.classList.remove('away'); this.hud.el.classList.remove('away')
    void field.night(false, 0); sound.place(s.phase === 'lost' || s.phase === 'won' ? s.phase : 'town'); field.set(s.blocks); void field.room(s.rules.length, 0); beast.fat(this.fatness()); this.sync(); this.keep()
    if (s.phase === 'build') { if (!quiet) this.newTurn() } else if (s.phase === 'gift') this.gift(); else if (s.phase === 'camp') this.run(this.camp()); else if (s.phase === 'lost') { this.think(); this.run(this.ending()) }
    else { this.busy = true; this.run(this.still(this.finale()).then(() => { this.busy = false; return this.ending() })) }
  }
  private keep() { keep(this.save, this.profile) }
  private fatness() { const s = this.state, r = RUNS.find((x) => x.id === s.run)!.rounds.length; return Math.min(1, s.round / Math.max(1, r - 1)) }

  // ── картинка ──
  /** Ставит на экран всё как есть в состоянии. */
  private sync() {
    const s = this.state; this.now = forecast(s); this.shown = structuredClone(s.blocks); this.useful = s.trays.some((k, i) => k && hints(s, i).length)
    this.hud.road(s, this.busy); this.hud.order(s.order, !s.order || s.known.includes(s.order)); this.hud.tools(s.tools); this.hud.crumbs(s.open.includes('crumbs'), s.crumbs); this.hud.speed(settings.fast, settings.speed === 2); this.hud.undo(!this.busy && this.save.undo.length > 0)
    this.trays(); this.paint()
  }
  private trays() {
    const s = this.state, kinds = s.trays.flatMap((k, i) => (k ? [{ k, i }] : [])), fresh = new Set(kinds.filter(({ k }) => !this.profile.met.includes(k)).map(({ k }) => k)), better = new Set(kinds.filter(({ i }) => hints(s, i).some((x) => x.upgrade)).map(({ k }) => k))
    // Одно здание за ход: мест не показываем, хватает подносов. Ставить больше незачем: пустые места не зовут.
    const put = s.phase === 'build' ? this.save.dealt.flatMap((k, i) => (k && !s.trays[i] ? [k] : [])) : [], all = Math.min(room(s), this.save.dealt.filter(Boolean).length)
    this.hud.places(all < 2 ? 0 : this.idle ? Math.min(put.length, all) : all, put, Math.max(0, all - s.rules.builds), s.phase === 'build' && payable(s) && s.trays.some(Boolean) && !this.idle)
    this.hud.trays(this.idle ? { ...s, trays: s.trays.map(() => null) } : s, this.idle ? s.trays.map(() => null) : this.save.dealt, this.hand, { fresh, better, price: s.phase === 'build' && !s.builds && s.open.includes('crumbs') ? { cost: s.rules.extra, enough: payable(s) } : null })
  }
  /** Последний ход, еды хватает: подносы закрыты, остаётся позвонить. */
  private get idle() { const s = this.state; return s.phase === 'build' && s.builds > 0 && !this.useful }
  /** Последний ход, и зверь наестся: можно звонить, ничего не строя. */
  private get enough() { return ends(this.state) && !this.now.caught }
  /** Кварталы, до которых дотянется здание из квартала i. */
  private reach(i: number, kind: BuildingId) { return reach(this.shown, i, kind).map((j): [Uid, Shine] => [this.shown[j]!.id, 'reach']) }
  /** Продукты, которые игрок уже видел: всё, что растёт в открытых городах, и продукты зданий, которые ему предлагали. */
  private get seen(): Set<ProductId> { const run = Math.max(this.profile.run, this.state.run); return new Set([...RUNS.filter((r) => r.id <= run).flatMap((r) => Object.keys(r.land)), ...[...this.profile.met, ...this.save.dealt].flatMap((k) => (k && buildingOf(k).product) || [])]) }
  /** Прогноз под рукой: таблички, зубы, живот, звонок. */
  private paint() {
    const s = this.state, build = s.phase === 'build' && !this.busy, hint = this.over !== null ? this.hintMap?.get(this.over) ?? null : null, f = hint?.after ?? this.now
    this.signs.update({ blocks: this.shown, forecast: this.now, known: s.known, order: s.order, run: s.run, hints: this.hintMap, over: hint ? this.over : null, quiet: this.busy })
    this.p.field.marks(build ? f.bites : []); const all = this.hintMap ? [...this.hintMap.values()] : [], up = all.filter((x) => x.upgrade), list = up.length ? up : all
    const zone = build && hint && this.hand !== null ? this.reach(this.shown.findIndex((b) => b.id === hint.block), s.trays[this.hand]!) : []
    this.p.field.shine(new Map(zone.length ? zone : build ? list.map((x): [Uid, Shine] => [x.block, x.upgrade ? 'upgrade' : x.dish ? 'dish' : 'free']) : []))
    this.p.field.shadow(hint && this.hand !== null ? { block: hint.block, plot: hint.plot, kind: s.trays[this.hand]!, upgrade: hint.upgrade } : null)
    if (this.busy) { this.hud.bell({ on: false, ready: false, danger: false }); return }
    this.hud.belly(s.beast.belly, f.belly, s.beast.hunger, { caught: build && f.caught })
    // В учебном забеге хватает зубов и живота. Во втором колпаки краснеют, когда игрок уже видел карточку о них.
    if (build && s.run > 1 && this.p.news.has('hungry')) this.hud.holes(s.turn, f.ahead)
    this.hud.bell({ on: build, ready: build && this.hand === null && ((!s.builds && !(this.useful && payable(s))) || !this.useful || this.enough), danger: build && f.caught })
    if (build && f.caught && (this.hand === null || hint)) this.hud.note(`Зверь догонит повозку: не хватает ${s.beast.hunger - f.belly}`, 'bad')
    // Третий продукт меняет блюдо: заказ под рукой пропадает, а знак подарка уходит молча.
    else if (build && hint && s.order && dishAt(this.now, hint.block) === s.order && dishAt(f, hint.block) !== s.order) this.hud.note('Здесь выйдет другое блюдо, заказ пропадёт', 'warn')
    // Беду видно за ход: одного красного колпака новичок не заметил. Говорим после стройки, когда ещё можно вернуть здание или докупить: в начале хода это висело бы через раз.
    else if (build && s.run > 1 && !s.builds && f.ahead[1] === 0 && (this.hand === null || hint)) this.hud.note('Следующим обедом зверь догонит повозку', 'warn')
    // Помощник, которому некому помочь: одни нули на табличках новичок принял за молчание игры.
    else if (build && this.hand !== null && this.hintMap?.size && all.every((x) => !x.gain)) this.hud.note(`${buildingOf(s.trays[this.hand]!).name} сейчас никому не поможет`)
    // Подносы закрыты: в последний ход строить уже незачем.
    else if (build && this.idle && s.run > 1) this.hud.note('Последний обед, еды хватает. Звони')
    else if (performance.now() - this.warned > 2500) this.hud.note(null)
    if (!build) return
    this.p.sound.place(this.now.caught ? 'danger' : 'town')
    this.feel(hint?.dish ? 'drool' : this.hand !== null ? 'follow' : f.bites.length > 1 ? 'worry' : 'wait'); this.p.beast.look(hint ? blockAt(this.shown.findIndex((b) => b.id === hint.block)).add(new THREE.Vector3(0, 0.6, 0.4)) : null)
  }
  private spots(): Spots {
    const ok = <T>(f: () => T | null) => () => (this.p.screens.open || this.busy ? null : f()), empty = <T>(f: () => T | null) => ok(() => (this.hand === null ? f() : null)), held = <T>(f: () => T | null) => ok(() => (this.hand === null ? null : f())), all = () => this.shown.map((b) => b.id)
    return {
      tray: (i) => empty(() => placeOf(this.hud.trayEl(i), 'top')), trays: empty(() => around([...this.hud.el.querySelectorAll('button.tray')].map((e) => placeOf(e)), 'top')), bell: ok(() => (this.state.builds ? null : placeOf(this.hud.bellEl, 'top'))), enough: empty(() => (this.state.builds && this.enough ? placeOf(this.hud.bellEl, 'top') : null)), city: empty(() => around(all().map((id) => this.signs.column(id)), 'bottom')),
      block: (i) => held(() => this.signs.column(all()[i] ?? -1)), row: held(() => around(all().map((id) => this.signs.column(id)), 'bottom')), good: held(() => { const x = [...this.hintMap!.values()].find((q) => q.dish); return x ? this.signs.column(x.block) : null }), better: held(() => { const x = [...this.hintMap!.values()].find((q) => q.upgrade); return x ? this.signs.column(x.block) : null }),
      grand: held(() => { const x = [...this.hintMap!.values()].find(grandOf); return x ? this.signs.column(x.block) : null }),
      price: empty(() => (payable(this.state) ? placeOf(this.hud.trayEl(this.state.trays.findIndex(Boolean)), 'top') : null)),
      wide: held(() => { const x = [...this.hintMap!.values()].find((q) => spill(this.now, q) !== 0); return x ? this.signs.column(x.block) : null }),
      bites: empty(() => around(this.now.bites.map((id) => this.signs.tile(id)), 'bottom')), cheese: empty(() => { const b = this.shown.find((x) => x.plots.some((q) => q?.kind === 'cheesery')); return b ? this.signs.column(b.id) : null }),
      book: empty(() => placeOf('.side .round:nth-child(2)', 'left')),
      domes: held(() => placeOf(this.hud.holeEl()?.closest('.road'), 'right')),
      gray: ok(() => { const p = this.now.plates.find((q) => q.never); return p ? this.signs.column(p.block) : null }),
      sum: empty(() => { const p = this.now.plates.find((q) => q.parts.length > 1); return p ? this.signs.column(p.block) : null }), belly: empty(() => placeOf(this.hud.bellyEl, 'right')), order: empty(() => placeOf(this.hud.orderEl, 'bottom')),
    }
  }

  // ── рука ──
  private grab(i: number, press = false) {
    const s = this.state; if (this.busy || s.phase !== 'build' || !s.trays[i]) return
    if (this.idle) return
    if (!s.builds && !payable(s)) { this.say(s.open.includes('crumbs') ? `Не хватает крошек: нужно ${s.rules.extra}, есть ${s.crumbs}` : `${s.turn || !s.rules.first ? 'За' : 'В этот'} ход можно поставить ${homes(room(s))}`); return }
    if (this.hand === i) { this.release(); return }
    hideTip(); this.pressed = press; this.hand = i; this.over = null; this.hintMap = new Map(hints(s, i).map((x) => [x.block, x])); this.p.guide.did('grab'); this.p.sound.ui('grab'); this.trays(); this.paint()
  }
  /** Мышь над подносом: таблички показывают прибавки, щёлкать не надо. */
  private peek(i: number | null) { if (this.busy || this.hand !== null) return; const s = this.state, list = i !== null && s.phase === 'build' && s.trays[i] ? hints(s, i) : []; this.hintMap = list.length ? new Map(list.map((x) => [x.block, x])) : null; this.paint() }
  private release() { this.hand = null; this.over = null; this.hintMap = null; this.trays(); this.paint() }
  private hover(id: Uid | null) { if (this.busy || this.hand === null || this.over === id) return; this.over = this.hintMap?.has(id ?? -1) ? id : null; if (this.over !== null) this.p.sound.ui('hover'); if (this.hintMap) this.paint() }
  private drop(id: Uid) {
    if (this.busy || this.hand === null) return
    const hint = this.hintMap?.get(id), only = RUNS.find((r) => r.id === this.state.run)!.rounds[this.state.round]!.turns[this.state.turn]!.only
    if (!hint) { this.say(only !== undefined ? 'Сейчас ставь у самой пасти' : this.shown.find((b) => b.id === id)?.plots.includes(null) ? 'Раунд кончится раньше, чем зверь дойдёт сюда' : 'Этот участок занят'); return }
    this.p.sound.ui('drop'); const tray = this.hand, kind = this.state.trays[tray]!; if (!this.profile.met.includes(kind)) this.profile.met.push(kind)
    this.save.undo.push(this.state); this.run(this.act({ do: 'place', tray, block: id, plot: hint.plot }).then(() => { if (hint.dish) this.p.news.add(newsCard('dish', this.p.pics)) })); this.p.guide.did('placed'); if (!this.save.undo.at(-1)!.builds) this.p.guide.did('paid'); if (grandOf(hint) || this.p.guide.active === 'grand') this.p.guide.did('grand')
  }
  private undo() { if (this.busy) return; const was = this.save.undo.pop(); if (!was) return; this.p.sound.ui('undo'); this.save.now = was; this.hand = null; this.hintMap = null; this.over = null; this.p.field.set(was.blocks); this.sync(); this.keep() }
  private say(text: string) { this.p.sound.ui('no'); this.warned = performance.now(); this.hud.note(text, 'warn', 2400) }
  private ring() {
    const s = this.state; if (this.busy || s.phase !== 'build' || this.p.screens.open) return
    if (this.hand !== null) this.release()
    // Первый удар без постройки только напоминает. Второй считается не раньше чем через секунду: двойной щелчок не сожжёт ход.
    // Уже строил в этот ход или до ворот и так всё хорошо: переспрашивать незачем.
    const safe = this.save.undo.length > 0 || (lastRound(s) && this.now.ahead.every((n) => n === 1))
    if (s.builds && this.useful && !this.enough && !safe) { const now = performance.now(), gone = now - this.ringAt; if (!(gone > 1000 && gone < 8000)) { if (gone >= 8000) { this.ringAt = now; this.hud.trayEl(0)?.parentElement?.classList.add('nudge'); setTimeout(() => this.hud.trayEl(0)?.parentElement?.classList.remove('nudge'), 900) } this.say('Сначала поставь здание. Или позвони ещё раз'); return } }
    // Прочёл про крошки и решил поберечь: второй раз не говорим.
    if (this.p.guide.active === 'price') this.p.guide.did('paid')
    this.ringAt = -1e9; this.p.guide.did('ring')
    for (const k of this.save.dealt) if (k && !this.profile.met.includes(k)) this.profile.met.push(k)
    this.save.played.push({ before: this.save.undo[0] ?? s, ready: s })
    this.save.undo = []; this.run(this.act({ do: 'ring' }))
  }
  private ringAt = -1e9

  // ── команда и показ ──
  private async act(command: Command) {
    const before = this.state, r = apply(before, command); if (r.refusal) { this.say('Сейчас так нельзя'); return }
    this.busy = true; this.hand = null; this.over = null; this.hintMap = null; hideTip()
    this.save.now = r.state; const deal = r.events.find((e) => e.e === 'turn'); if (deal?.e === 'turn') this.save.dealt = [...deal.trays]
    for (const e of r.events) if (e.e === 'page') { if (!this.profile.pages.includes(e.dish)) this.profile.pages.push(e.dish); this.save.pages.push(e.dish) }
    if (r.state.phase === 'build' && r.state.turn === 0 && r.state.builds && (before.phase === 'camp')) this.save.starts[r.state.round] = structuredClone(r.state)
    if (r.state.phase === 'lost') this.think()
    this.keep(); await this.still(this.play(before, r.events, command)); this.busy = false
    // После победы на поле остаются ворота и спящий зверь.
    if (!this.won) { this.p.field.set(this.state.blocks); this.sync() }
    const s = this.state
    if (s.phase === 'gift') this.gift(); else if (s.phase === 'camp') await this.camp(); else if (s.phase === 'lost' || s.phase === 'won') await this.ending(); else if (command.do !== 'place') this.newTurn()
  }
  private async play(before: State, events: readonly Event[], command: Command) {
    /** Число долетело, а города, для которого оно летело, уже нет: ничего не меняем. */
    const era = this.era, live = (then: () => unknown) => () => (era === this.era ? then() : undefined)
    const { field, beast, line } = this.p, waits: Promise<unknown>[] = [], later: (() => Promise<unknown>)[] = [], chew = new Map(events.flatMap((e) => (e.e === 'bite' ? [[e.block, e.chew] as const] : []))), hunger = before.beast.hunger, mouth = () => { const p = this.p.stage.project(new THREE.Vector3(-0.1, 1.95, -0.6)); return { x: p.x, y: p.y } }
    const last = events.at(-1); this.shown = structuredClone(before.blocks); const plates = [...this.now.plates]; let belly = before.beast.belly, landed: Promise<unknown> = Promise.resolve()
    const redraw = () => this.signs.update({ blocks: this.shown, forecast: { ...this.now, plates }, known: this.state.known, order: null, run: before.run, hints: null, over: null, quiet: true })
    if (events.some((e) => e.e === 'bell')) {
      this.hud.road(before, true); this.hud.bell({ on: false, ready: false, danger: false }); this.hud.undo(false); this.hud.note(null); field.marks([]); field.shine(new Map()); redraw() // звонили пробелом, а мышь осталась над подносом: прибавки убираем
      // Учебный город игрок смотрит в обычном темпе, со второго показ можно ускорить. Говорим об этом, пока показ идёт.
      if (before.run > 1 && !settings.fast) { set({ fast: true }); this.hud.speed(true, settings.speed === 2); this.p.guide.add({ id: 'speed', text: 'Показ можно ускорить.', live: true, until: 'speed', at: () => (this.p.screens.open || !this.busy ? null : placeOf('.side .round:last-child', 'left')) }) } }
    const from = (id: Uid) => { const b = this.shown.find((x) => x.plots.some((q) => q?.id === id)); return b ? { block: b.id, el: this.signs.pillEl(b.id, id) } : null }
    const at = (e: Event) => { this.p.sound.event(e, before); switch (e.e) {
      case 'placed': case 'upgraded': { const b = this.shown.find((x) => x.id === e.block)!, plot = e.e === 'placed' ? e.plot : b.plots.findIndex((q) => q?.id === e.house.id); b.plots[plot] = structuredClone(e.house); waits.push(field.put(e.block, plot, e.house)); this.trays(); redraw(); break }
      case 'gave': {
        const target = this.shown.find((x) => x.id === e.block), src = 'house' in e.by ? from(e.by.house) : null; if (!target) break
        const house = target.plots.find((q) => q?.id === e.house); if (house) house.satiety = e.now; else target.wild.satiety = e.now
        // Молочная ферма прибавляет, когда её съели: на поле её уже нет, число летит из пасти.
        const el = this.signs.pillEl(e.block, e.house), a = src ? this.signs.center(src.el) : 'house' in e.by ? mouth() : this.signs.center(this.hud.el.querySelector('.hooks')), b = this.signs.center(el), self = 'house' in e.by && e.by.house === e.house
        if (src && !self && 'house' in e.by) field.hop(src.block, e.by.house, 0.1)
        field.hop(e.block, e.house)
        if (b) waits.push(this.signs.fly(self || !a ? { x: b.x, y: b.y + 4 } : a, self || !a ? { x: b.x, y: b.y - 46 } : b, [e.satiety > 0 ? `+${e.satiety}` : `−${-e.satiety}`], e.satiety > 0 ? 'plus' : 'minus', 0.6).then(live(() => this.signs.set(e.block, e.house, e.now))))
        break }
      case 'bell': this.hud.bellEl.querySelector('.dome')?.animate([{ rotate: '0deg' }, { rotate: '-7deg' }, { rotate: '7deg' }, { rotate: '0deg' }], { duration: 420 / tempo() }); this.feel('follow'); break
      case 'open': { field.tremble(e.block); this.signs.signEl(e.block)?.classList.add('over'); const food = field.food(e.block), c = chew.get(e.block) ?? 1.6, k = e.pace; if (food) waits.push(beast.bite(food, { open: PACE.open * k, snap: PACE.snap * k, chew: Math.max(0.2, c - (PACE.snap + PACE.gulp) * k), gulp: PACE.gulp * k })); break }
      case 'bite': this.signs.counter(mouth()); this.shown = this.shown.filter((b) => b.id !== e.block); this.signs.remove(e.block); break
      case 'part': this.signs.part(e.part.product, e.part.satiety, e.sum); break
      case 'times': this.signs.times(e.dish, before.known.includes(e.dish) || e.dish === before.order, e.mult, e.sum); beast.taste(dishOnTongue(e.dish), 0.7); break
      case 'flat': this.signs.flat(e.add, e.sum); break
      case 'fed': waits.push(landed = this.signs.toBelly(this.hud.bellyPoint(), e.satiety, PACE.fly * 0.9).then(live(() => { belly = e.belly; this.hud.belly(belly, belly, hunger, { seconds: 0.3 }) }))); waits.push(field.slide()); void beast.crawl(0.5); break
      case 'page': void this.toast(h('small', null, 'Новая страница книги'), h('i', null, dishPic(e.dish, true)), h('b', null, dishName(e.dish)), PACE.page - 0.1); this.feel('amazed'); break
      case 'served': this.served = e.dish; this.hud.orderEl.classList.add('done'); this.hud.orderEl.replaceChildren(h('span', { class: 'cloud' }, h('i', null, icon('gift')))); break
      // Крошка падает из пасти в счётчик, а плата улетает из него на поднос.
      case 'crumbs': { const home = this.hud.crumbsPoint(), put = () => this.hud.crumbs(true, e.crumbs); if (!home) { put(); break }
        if (e.add > 0) waits.push(this.signs.fly(mouth(), home, [icon('crumb'), `+${e.add}`], 'plus', 0.8).then(live(put)))
        else { put(); const to = this.signs.center(this.hud.trayEl(command.do === 'place' ? command.tray : 0) ?? null); if (to) waits.push(this.signs.fly(home, to, [icon('crumb'), `−${-e.add}`], 'minus', 0.5)) } break }
      case 'hungry': this.feel('hungry'); this.hud.note(`Не наелся: нужно ещё ${e.need}`, 'warn', 1500 / tempo()); break
      case 'full': this.feel('full'); this.p.guide.did('full'); break
      case 'digested': waits.push(landed.then(live(() => { const at = this.hud.bellyPoint(); belly = e.belly; this.hud.belly(belly, belly, hunger, { seconds: PACE.digest * 0.8 }); return this.signs.fly({ x: at.x, y: at.y - 20 }, { x: at.x, y: at.y + 70 }, [`−${e.hunger}`], 'less', 0.9) }))); break
      case 'treat': waits.push(landed.then(live(async () => { this.hud.note('Заказ подан: жители принесли ещё обед', 'plain', 2000 / tempo()); await this.signs.fly(this.signs.center(this.hud.orderEl) ?? mouth(), this.hud.bellyPoint(), [`+${e.satiety}`, leg()], 'sat', 0.8); live(() => { belly = e.belly; this.hud.belly(belly, belly, hunger, { seconds: 0.5 }) })() }))); break
      case 'gift': this.hud.tools(this.state.tools); waits.push(field.room(this.state.rules.length, 0.7)); break
      case 'road': this.shown.push(structuredClone(e.block)); waits.push(field.add(e.block)); plates.push(bare(e.block)); redraw(); if (before.run === 1 && before.round === 0 && last?.e !== 'camp') this.hud.note('Повозка отъехала: вырос новый квартал', 'plain', 1700 / tempo()); break
      case 'camp': later.push(() => this.feast(e, before, plates)); break
      case 'caught': this.p.sound.place('lost'); this.feel('caught'); waits.push(field.shake()); break
      case 'won': later.push(() => this.finale()); break
    } }
    await this.still(line.play(events, (last?.t ?? 0) + (events.length > 2 ? 0.45 : 0.2), at)); await this.still(Promise.all(waits))
    // Привал и финал играются после журнала, но с той же скоростью.
    this.p.stage.speed = tempo(); for (const f of later) await this.still(f()); this.p.stage.speed = 1
  }
  /** Привал: наступает вечер, жители кормят зверя из котла, черта голода поднимается, лента дорастает до полной. */
  private async feast(e: Extract<Event, { e: 'camp' }>, before: State, plates: Forecast['plates']) {
    const { field, sound } = this.p; sound.place('camp'); void field.night(true); void this.toast(icon('fire'), h('b', null, `Раунд ${before.round + 1} пройден`), 1.5); await this.pause(0.7)
    this.hud.note('Привал: в котле ровно один обед'); this.feel('drool')
    // В учебном забеге каждый раунд с нуля: видно, куда делся остаток.
    if (e.anew && before.beast.belly) this.hud.belly(0, 0, before.beast.hunger, { seconds: 0.7 })
    await this.still(field.feast(MOUTH)); this.feel('full'); const at = this.hud.bellyPoint(); void this.signs.fly({ x: at.x + 150, y: at.y + 170 }, at, [`+${e.hunger}`], 'sat', 0.8); await this.pause(0.6); this.hud.belly(e.belly, e.belly, e.hunger, { seconds: 0.8 }); await this.pause(0.9); this.feel('doze')
    if (e.anew) { this.hud.note('В обучении у каждого раунда свои кварталы'); this.signs.el.classList.add('away'); await this.still(field.street(e.blocks)); this.shown = structuredClone(e.blocks); this.signs.el.classList.remove('away') }
    else { if (e.blocks.length) this.hud.note(`За ночь город вырос до полного: +${e.blocks.length} ${plural(e.blocks.length, 'квартал', 'квартала', 'кварталов')}`); for (const b of e.blocks) { this.shown.push(structuredClone(b)); plates.push(bare(b)); await this.still(field.add(b)); this.signs.update({ blocks: this.shown, forecast: { ...this.now, plates }, known: this.state.known, order: null, run: before.run, hints: null, over: null, quiet: true }) } }
    this.hud.note(null); this.feel('wait'); sound.place('town'); await field.night(false)
  }
  /** Победа: повозка проехала ворота, зверь пополз следом, застрял и уснул. */
  private async finale() {
    const { field, beast } = this.p; this.p.sound.place('won'); this.hud.note(null); this.signs.el.classList.add('away'); this.hud.el.classList.add('away'); this.feel('full')
    this.run(this.pause(1.6).then(() => { this.feel('follow'); void beast.crawl(1.6) })); await this.still(field.gates()); this.feel('squeeze'); void field.room(6, 1.4, true); await this.pause(1.3); this.feel('stuck'); await this.pause(1.5); this.feel('doze'); await this.pause(1.4)
  }
  private pause(seconds: number) { return this.still(wait(this.p.stage, seconds)) }
  private async toast(...args: [...(Node | false)[], number]) { const seconds = args.pop() as number, el = h('div', { class: 'toast' }, ...(args as (Node | false)[])); this.hud.el.querySelector('.toast')?.remove(); this.hud.el.append(el); await new Promise((ok) => setTimeout(ok, Math.max(Math.min(seconds, 1.3) * 1000, (seconds * 1000) / tempo()))); el.remove() }

  // ── между ходами ──
  private newTurn() {
    const s = this.state, { guide, news, pics } = this.p; guide.forget(); news.turn()
    const def = RUNS.find((r) => r.id === s.run)!.rounds[s.round]!.turns[s.turn]!
    if (def.news) { news.add(newsCard(def.news, pics, s.order)); this.paint() }
    for (const tale of hintsFor(s, this.spots())) guide.add(...tale)
    this.p.beast.fat(this.fatness())
  }
  private async camp() {
    const s = this.state, built = s.run === 1 && s.blocks.some((b) => b.plots.some(Boolean)); this.busy = true; await this.still(this.toast(h('b', null, `Раунд ${s.round + 1}`), h('small', { class: 'grow' }, icon('hunger'), `Теперь на каждый обед нужно ${s.beast.hunger}`), built && h('small', null, 'Жители уже кое-что построили'), built ? 2.4 : 1.8)); await this.act({ do: 'go' })
  }
  /** Блюдо, за которое сейчас дают подарок. После перезагрузки его уже не вспомнить, экран обойдётся без него. */
  private served: DishId | null = null
  private gift() { giftScreen(this.p.screens, this.state.gifts, (pick) => this.run(this.act({ do: 'gift', pick })), this.served) }
  private advice: Promise<Mistake | null> = Promise.resolve(null)
  /** Разбор проигрыша занимает до трёх секунд. Его считает свой поток, пока зверь доедает город. */
  private think() {
    const played = this.save.played
    this.advice = new Promise((ok) => {
      try {
        const w = new Worker(new URL('../core/advice.worker.ts', import.meta.url), { type: 'module' }), end = (m: Mistake | null) => { w.terminate(); ok(m) }
        w.onmessage = (e: MessageEvent<Mistake | null>) => end(e.data); w.onerror = () => end(null); w.postMessage(played)
      } catch { ok(review(played)) }
    })
  }
  private async ending() {
    const s = this.state
    if (s.phase === 'won') { const asked = RUNS.find((r) => r.id === s.run)!.rounds.filter((r) => r.order).length; this.profile.run = Math.max(this.profile.run, s.run + 1); this.keep(); dropSave(); wonScreen(this.p.screens, s.run, s.run < CITIES, this.save.pages, { blocks: [s.blocks.length, s.rules.length - 1], orders: asked ? [s.served ?? s.tools.length, asked] : null }, () => this.begin(s.run + 1), () => this.begin(s.run), () => this.home()); return }
    this.feel('caught'); this.busy = true; const m = await this.still(this.advice); this.busy = false
    // Повтор начинается там, где ещё можно победить: иногда это прошлый раунд. Не нашли, отступаем на два.
    const round = m?.before.round ?? Math.max(0, s.round - 2)
    lostScreen(this.p.screens, s, s.beast.hunger - s.beast.belly, m, this.p.pics, round, () => this.again(round), () => this.begin(s.run), () => this.home())
  }
  /** Раунд с первого хода: город, запас и приборы те же, случай другой. */
  private again(round: number) {
    const s = replay(this.save.starts[round] ?? this.save.starts.find(Boolean)!, luck()); s.known = [...new Set([...s.known, ...this.profile.pages])]
    this.save = { ...this.save, now: s, undo: [], starts: this.save.starts.slice(0, s.round + 1), played: this.save.played.filter((x) => x.before.round < s.round), dealt: [...s.trays] }; this.p.guide.renew(...hintsFor(s, this.spots()).flat().map((x) => x.id)); this.open()
  }
  private home() { this.leave(); this.p.home() }
  private menu() {
    // На первом ходу, пока ничего не построено, начинать заново нечего: иначе подносы перебирали бы даром. На привале новый раунд ещё не начался.
    const s = this.state, begun = s.turn > 0 || this.save.undo.length > 0 || s.phase !== 'build'
    pauseScreen(this.p.screens, { round: begun && s.phase !== 'camp' && s.phase !== 'won' ? () => this.again(s.round) : null, city: begun || s.round ? () => this.begin(s.run) : null, at: [s.round + 1, RUNS.find((r) => r.id === s.run)!.rounds.length], home: () => this.home() })
  }
  get player() { return this.profile }
  /** Город, к которому можно вернуться. null: его ещё не начали или уже прошли. */
  get saved(): RunSave | null { return this.save && !this.won ? this.save : null }
  /** Новая игра с выбранного города. Первый учебный, его начинают, чтобы научиться: подсказки и карточки приходят снова. */
  fromStart(run: number) { if (run === 1) { this.p.news.reset(); this.p.guide.reset() } this.begin(run) }
}
