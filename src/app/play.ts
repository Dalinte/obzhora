// Ведёт забег на экране: принимает щелчки, шлёт команды ядру, проигрывает журнал и сохраняет игру.
import * as THREE from 'three'
import { RUNS } from '../content/index.ts'
import { apply, forecast, hints, lastRound, startRun } from '../core/game.ts'
import { lessonStart, mistake, type Played } from '../core/lessons.ts'
import { PACE } from '../core/pace.ts'
import type { Block, BuildingId, Command, DishId, Event, Forecast, Hint, Profile, State, Uid } from '../core/types.ts'
import { Field, type Shine } from '../scene/field.ts'
import { blockAt, MOUTH } from '../scene/layout.ts'
import type { Timeline } from '../scene/motion.ts'
import type { Eater } from '../scene/simple-beast.ts'
import type { Stage } from '../scene/stage.ts'
import { bookScreen, giftScreen, lostScreen, menuScreen, newsCard, wonScreen } from '../ui/cards.ts'
import { h } from '../ui/dom.ts'
import type { Guide } from '../ui/guide.ts'
import { Hud } from '../ui/hud.ts'
import { dishPic, icon } from '../ui/icons.ts'
import type { News } from '../ui/news.ts'
import { placeOf } from '../ui/place.ts'
import type { Screens } from '../ui/screens.ts'
import { dishName, Signs } from '../ui/signs.ts'
import { hideTip } from '../ui/tip.ts'
import { hintsFor, type Spots } from './lessons.ts'
import { slot } from './save.ts'
import { set, settings, tempo } from './settings.ts'

/** now: нынешнее состояние, start: начало раунда, played: ходы раунда для разбора ошибки, dealt: подносы в начале хода, pages: страницы этого забега. */
interface Save { v: 1; now: State; undo: State[]; start: State; played: Played[]; dealt: (BuildingId | null)[]; pages: DishId[] }
const saves = slot<Save>('run', 1), profiles = slot<Profile>('profile', 1)
export const readSave = () => saves.load()
export const readProfile = (): Profile => profiles.load() ?? { v: 1, run: 1, pages: [], news: [], met: [] }

export interface Parts { stage: Stage; field: Field; beast: Eater; screens: Screens; line: Timeline<Event>; guide: Guide; news: News; root: HTMLElement; pics: Map<string, string> }
export class Play {
  readonly hud: Hud
  readonly signs: Signs
  private profile = readProfile()
  private save!: Save
  private hand: number | null = null
  private over: Uid | null = null
  private busy = false
  private hintMap: Map<Uid, Hint> | null = null
  private now!: Forecast
  private warned = 0
  private pressed = false
  /** Лента, какой её сейчас видит игрок: во время показа она меняется вместе с событиями. */
  private shown: Block[] = []
  private readonly p: Parts
  constructor(parts: Parts) {
    this.p = parts; const { root, stage, field, screens } = parts
    this.hud = new Hud(root, { grab: (i) => this.grab(i, true), ring: () => this.ring(), undo: () => this.undo(), book: () => bookScreen(screens, this.profile.pages), menu: () => this.menu(), speed: () => { set({ speed: settings.speed === 1 ? 2 : 1 }); this.hud.speed(settings.fast, settings.speed === 2) }, refresh: () => this.refresh() }, parts.pics)
    this.signs = new Signs(root, stage, field)
    this.signs.onPick = (id) => this.drop(id); this.signs.onOver = (id) => this.hover(id)
    const c = stage.canvas
    c.addEventListener('pointermove', (e) => { const id = this.hand === null ? null : field.pick(e); this.hover(id); c.style.cursor = id !== null && this.hintMap?.has(id) ? 'pointer' : 'default'; if (this.hand !== null && this.over === null) parts.beast.look(stage.unproject(e.clientX, e.clientY, 0.8)) })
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
    screens.onEscape = () => { if (this.hand !== null) this.release(); else if (!this.busy) this.menu() }
  }
  get state() { return this.save.now }
  get playing() { return this.busy }

  // ── начало и сохранение ──
  begin(run = this.profile.run) {
    const q = new URLSearchParams(import.meta.env.MODE === 'work' ? location.search : ''), id = Math.min(Number(q.get('run')) || run, RUNS.length), seed = q.get('seed') ?? Math.random().toString(36).slice(2)
    // Для проверок: ?run=2 начинает со второго забега, ?round=3 с третьего урока.
    const { state, events } = id === 1 && q.get('round') ? { state: lessonStart(Number(q.get('round')) - 1), events: [] } : startRun(id, seed, this.profile.pages); this.fresh(state, events)
  }
  resume(): boolean { const s = saves.load(); if (!s) return false; this.save = s; this.open(); return true }
  private fresh(state: State, events: Event[]) { this.save = { v: 1, now: state, undo: [], start: structuredClone(state), played: [], dealt: [...state.trays], pages: [] }; this.open(events) }
  private open(_events: Event[] = []) { const s = this.state; this.busy = false; this.hand = null; this.p.field.set(s.blocks); this.p.beast.fat(this.fatness()); this.sync(); this.keep(); if (s.phase === 'build') this.newTurn(); else if (s.phase === 'gift') this.gift(); else if (s.phase === 'camp') void this.camp(); else this.ending() }
  private keep() { saves.save(this.save); profiles.save(this.profile) }
  private fatness() { const s = this.state, r = RUNS.find((x) => x.id === s.run)!.rounds.length; return Math.min(1, s.round / Math.max(1, r - 1)) }

  // ── картинка ──
  /** Ставит на экран всё как есть в состоянии. */
  private sync() {
    const s = this.state; this.now = forecast(s); this.shown = structuredClone(s.blocks)
    this.hud.road(s, this.busy); this.hud.order(s.order, !s.order || s.known.includes(s.order)); this.hud.tools(s.tools); this.hud.crumbs(s.open.includes('crumbs'), s.crumbs, s.rules.refresh); this.hud.speed(settings.fast, settings.speed === 2); this.hud.undo(!this.busy && this.save.undo.length > 0)
    this.trays(); this.paint()
  }
  private trays() { const s = this.state, fresh = s.trays.find((k) => k && !this.profile.met.includes(k)) ?? null; this.hud.trays(s, this.save.dealt, this.hand, fresh) }
  /** Прогноз под рукой: таблички, зубы, живот, звонок. */
  private paint() {
    const s = this.state, build = s.phase === 'build' && !this.busy, hint = this.over !== null ? this.hintMap?.get(this.over) ?? null : null, f = hint?.after ?? this.now
    this.signs.update({ blocks: this.shown, forecast: this.now, known: s.known, hints: this.hintMap, over: hint ? this.over : null, quiet: this.busy })
    this.p.field.marks(build ? f.bites : []); this.p.field.shine(new Map(build && this.hintMap ? [...this.hintMap].map(([id, x]): [Uid, Shine] => [id, x.upgrade ? 'upgrade' : x.dish ? 'dish' : 'free']) : []))
    this.p.field.shadow(hint && this.hand !== null ? { block: hint.block, plot: hint.plot, kind: s.trays[this.hand]!, upgrade: hint.upgrade } : null)
    if (this.busy) { this.hud.bell({ on: false, ready: false, danger: false }); return }
    this.hud.belly(s.beast.belly, f.belly, s.beast.hunger, { caught: build && f.caught })
    this.hud.bell({ on: build, ready: build && this.hand === null && (!s.builds || !s.trays.some(Boolean)), danger: build && f.caught })
    if (build && f.caught && (this.hand === null || hint)) this.hud.note(`Зверь догонит повозку: не хватает ${s.beast.hunger - f.belly}`, 'bad'); else if (performance.now() - this.warned > 2500) this.hud.note(null)
    const beast = this.p.beast; if (!build) return
    beast.mood(hint?.dish ? 'drool' : this.hand !== null ? 'follow' : f.bites.length > 1 ? 'worry' : 'wait'); beast.look(hint ? blockAt(this.shown.findIndex((b) => b.id === hint.block)).add(new THREE.Vector3(0, 0.6, 0.4)) : null)
  }
  private spots(): Spots { const ok = () => !this.p.screens.open && !this.busy; return { tray: (i) => (ok() ? placeOf(this.hud.trayEl(i), 'top') : null), sign: (i) => (ok() ? placeOf(this.signs.signEl(this.shown[i]?.id ?? -1), 'top') : null), bell: () => (ok() && !this.state.builds ? placeOf(this.hud.bellEl, 'top') : null), belly: () => (this.p.screens.open ? null : placeOf(this.hud.bellyEl, 'right')), order: () => (ok() ? placeOf(this.hud.orderEl, 'right') : null), hand: () => this.hand !== null, free: () => this.hand === null } }

  // ── рука ──
  private grab(i: number, press = false) {
    const s = this.state; if (this.busy || s.phase !== 'build' || !s.builds || !s.trays[i]) return
    if (this.hand === i) { this.release(); return }
    hideTip(); this.pressed = press; this.hand = i; this.over = null; this.hintMap = new Map(hints(s, i).map((x) => [x.block, x])); this.p.guide.did('grab'); this.trays(); this.paint()
  }
  private release() { this.hand = null; this.over = null; this.hintMap = null; this.trays(); this.paint() }
  private hover(id: Uid | null) { if (this.busy || this.over === id) return; this.over = this.hintMap?.has(id ?? -1) ? id : null; if (this.hintMap) this.paint() }
  private drop(id: Uid) {
    if (this.busy || this.hand === null) return
    const hint = this.hintMap?.get(id), only = RUNS.find((r) => r.id === this.state.run)!.rounds[this.state.round]!.turns[this.state.turn]!.only
    if (!hint) { this.say(only !== undefined ? 'Сейчас ставь у самой пасти' : 'Этот участок занят'); return }
    const tray = this.hand, kind = this.state.trays[tray]!; if (!this.profile.met.includes(kind)) this.profile.met.push(kind)
    this.save.undo.push(this.state); void this.act({ do: 'place', tray, block: id, plot: hint.plot }).then(() => { if (hint.dish) this.p.news.add(newsCard('dish', this.p.pics)) }); this.p.guide.did('placed')
  }
  private undo() { if (this.busy) return; const was = this.save.undo.pop(); if (!was) return; this.save.now = was; this.hand = null; this.hintMap = null; this.over = null; this.p.field.set(was.blocks); this.sync(); this.keep() }
  private refresh() { if (this.busy || this.state.phase !== 'build') return; const r = apply(this.state, { do: 'refresh' }); if (r.refusal) { this.say('Не хватает крошек'); return } this.save.now = r.state; this.save.undo = []; this.save.dealt = [...r.state.trays]; this.release(); this.sync(); this.keep() }
  private say(text: string) { this.warned = performance.now(); this.hud.note(text, 'warn', 2400) }
  private ring() {
    const s = this.state; if (this.busy || s.phase !== 'build' || this.p.screens.open) return
    if (this.hand !== null) this.release()
    // Первый удар без постройки только напоминает. Второй считается не раньше чем через секунду: двойной щелчок не сожжёт ход.
    if (s.builds && s.trays.some(Boolean) && s.trays.some((k, i) => k && hints(s, i).length)) { const now = performance.now(), gone = now - this.ringAt; if (!(gone > 1000 && gone < 8000)) { if (gone >= 8000) { this.ringAt = now; this.hud.trayEl(0)?.parentElement?.classList.add('nudge'); setTimeout(() => this.hud.trayEl(0)?.parentElement?.classList.remove('nudge'), 900) } this.say('Сначала поставь дом. Или позвони ещё раз'); return } }
    this.ringAt = -1e9; this.p.guide.did('ring')
    const turn = s.turn; for (const k of this.save.dealt) if (k && !this.profile.met.includes(k)) this.profile.met.push(k)
    if (s.run === 1) { const before = this.save.undo[0] ?? s; this.save.played = [...this.save.played.filter((x) => x.before.turn < turn), { before, ready: s }] }
    this.save.undo = []; void this.act({ do: 'ring' })
  }
  private ringAt = -1e9

  // ── команда и показ ──
  private async act(command: Command) {
    const before = this.state, r = apply(before, command); if (r.refusal) { this.say('Сейчас так нельзя'); return }
    this.busy = true; this.hand = null; this.over = null; this.hintMap = null; hideTip()
    this.save.now = r.state; const deal = r.events.find((e) => e.e === 'turn'); if (deal?.e === 'turn') this.save.dealt = [...deal.trays]
    for (const e of r.events) if (e.e === 'page') { if (!this.profile.pages.includes(e.dish)) this.profile.pages.push(e.dish); this.save.pages.push(e.dish) }
    if (r.state.phase === 'build' && r.state.turn === 0 && r.state.builds && (before.phase === 'camp')) { this.save.start = structuredClone(r.state); this.save.played = [] }
    this.keep(); await this.play(before, r.events); this.busy = false; this.p.field.set(this.state.blocks); this.sync()
    const s = this.state
    if (s.phase === 'gift') this.gift(); else if (s.phase === 'camp') void this.camp(); else if (s.phase === 'lost' || s.phase === 'won') this.ending(); else if (command.do !== 'place') this.newTurn()
  }
  private async play(before: State, events: readonly Event[]) {
    const { field, beast, line } = this.p, waits: Promise<unknown>[] = [], chew = new Map(events.flatMap((e) => (e.e === 'bite' ? [[e.block, e.chew] as const] : []))), hunger = before.beast.hunger, mouth = () => { const p = this.p.stage.project(new THREE.Vector3(-0.1, 1.95, -0.6)); return { x: p.x, y: p.y } }
    this.shown = structuredClone(before.blocks); const plates = [...this.now.plates]; let belly = before.beast.belly
    const redraw = () => this.signs.update({ blocks: this.shown, forecast: { ...this.now, plates }, known: this.state.known, hints: null, over: null, quiet: true })
    if (events.some((e) => e.e === 'bell')) { this.hud.road(before, true); this.hud.bell({ on: false, ready: false, danger: false }); this.hud.undo(false); this.hud.note(null); field.marks([]); field.shine(new Map()) }
    const from = (id: Uid) => { const b = this.shown.find((x) => x.plots.some((q) => q?.id === id)); return b ? { block: b.id, el: this.signs.pillEl(b.id, id) } : null }
    const at = (e: Event) => { switch (e.e) {
      case 'placed': case 'upgraded': { const b = this.shown.find((x) => x.id === e.block)!, plot = e.e === 'placed' ? e.plot : b.plots.findIndex((q) => q?.id === e.house.id); b.plots[plot] = structuredClone(e.house); waits.push(field.put(e.block, plot, e.house)); this.trays(); redraw(); break }
      case 'gave': {
        const target = this.shown.find((x) => x.id === e.block), src = 'house' in e.by ? from(e.by.house) : null; if (!target) break
        const house = target.plots.find((q) => q?.id === e.house); if (house) house.satiety = e.now; else target.wild.satiety = e.now
        const el = this.signs.pillEl(e.block, e.house), a = this.signs.center(src?.el ?? this.hud.el.querySelector('.hooks')), b = this.signs.center(el), self = 'house' in e.by && e.by.house === e.house
        if (src && !self && 'house' in e.by) field.hop(src.block, e.by.house, 0.1)
        field.hop(e.block, e.house)
        if (b) waits.push(this.signs.fly(self || !a ? { x: b.x, y: b.y + 4 } : a, self || !a ? { x: b.x, y: b.y - 46 } : b, [e.satiety > 0 ? `+${e.satiety}` : `−${-e.satiety}`], e.satiety > 0 ? 'plus' : 'minus', 0.6).then(() => this.signs.set(e.block, e.house, e.now)))
        break }
      case 'bell': this.hud.bellEl.querySelector('.dome')?.animate([{ rotate: '0deg' }, { rotate: '-7deg' }, { rotate: '7deg' }, { rotate: '0deg' }], { duration: 420 / tempo() }); beast.mood('follow'); break
      case 'open': { field.tremble(e.block); this.signs.signEl(e.block)?.classList.add('over'); const food = field.food(e.block), c = chew.get(e.block) ?? 1.6; if (food) waits.push(beast.bite(food, { open: PACE.open, snap: PACE.snap, chew: Math.max(0.2, c - PACE.snap - PACE.gulp), gulp: PACE.gulp })); break }
      case 'bite': this.signs.counter(mouth()); this.shown = this.shown.filter((b) => b.id !== e.block); this.signs.remove(e.block); break
      case 'part': this.signs.part(e.part.product, e.part.satiety, e.sum); break
      case 'times': this.signs.times(e.dish, before.known.includes(e.dish), e.mult, e.sum); break
      case 'flat': this.signs.flat(e.add, e.sum); break
      case 'fed': waits.push(this.signs.toBelly(this.hud.bellyPoint(), e.satiety, PACE.fly * 0.9).then(() => { belly = e.belly; this.hud.belly(belly, belly, hunger, { seconds: 0.3 }) })); waits.push(field.slide()); break
      case 'page': waits.push(this.toast(h('small', null, 'Новая страница книги'), h('i', null, dishPic(e.dish, true)), h('b', null, dishName(e.dish)), PACE.page - 0.1)); beast.mood('amazed'); break
      case 'served': this.hud.orderEl.classList.add('done'); this.hud.orderEl.replaceChildren(h('span', { class: 'cloud' }, h('i', null, icon('gift')))); break
      case 'crumbs': this.hud.crumbs(true, e.crumbs, this.state.rules.refresh); break
      case 'hungry': beast.mood('hungry'); this.hud.note(`Не наелся: нужно ещё ${e.need}`, 'warn', 1500 / tempo()); break
      case 'full': beast.mood('full'); this.p.guide.did('full'); break
      case 'digested': belly = e.belly; this.hud.belly(belly, belly, hunger, { seconds: PACE.digest * 0.8 }); break
      case 'gift': this.hud.tools(this.state.tools); break
      case 'road': this.shown.push(structuredClone(e.block)); waits.push(field.add(e.block)); plates.push({ block: e.block.id, dinners: 0, parts: [], sum: 0, dish: null, mult: 1, flat: 0, satiety: e.block.wild.satiety }); redraw(); break
      case 'camp': waits.push(this.feast(e, hunger, belly, plates)); break
      case 'gates': beast.mood('squeeze'); waits.push(field.gates(e.blocks).then(() => { this.shown = structuredClone(e.blocks); this.hud.belly(e.belly, e.belly, e.hunger, { seconds: 0.8 }); beast.mood('full') })); for (const b of this.shown) this.signs.remove(b.id); this.shown = []; break
      case 'caught': beast.mood('caught'); field.shake(); break
      case 'won': beast.mood('stuck'); break
    } }
    const last = events.at(-1); await line.play(events, (last?.t ?? 0) + (events.length > 2 ? 0.45 : 0.2), at); await Promise.all(waits)
  }
  /** Привал: жители кормят зверя из котла, черта голода поднимается, лента дорастает до полной. */
  private async feast(e: Extract<Event, { e: 'camp' }>, _hunger: number, _belly: number, plates: Forecast['plates']) {
    this.p.beast.mood('drool'); await this.p.field.feast(MOUTH); this.p.beast.mood('full'); this.hud.belly(e.belly, e.belly, e.hunger, { seconds: 0.9 })
    for (const b of e.blocks) { this.shown.push(structuredClone(b)); plates.push({ block: b.id, dinners: 0, parts: [], sum: 0, dish: null, mult: 1, flat: 0, satiety: b.wild.satiety }); await this.p.field.add(b); this.signs.update({ blocks: this.shown, forecast: { ...this.now, plates }, known: this.state.known, hints: null, over: null, quiet: true }) }
  }
  private async toast(...args: [...Node[], number]) { const seconds = args.pop() as number, el = h('div', { class: 'toast' }, ...(args as Node[])); this.hud.el.append(el); await new Promise((ok) => setTimeout(ok, (seconds * 1000) / tempo())); el.remove() }

  // ── между ходами ──
  private newTurn() {
    const s = this.state, { guide, news, pics } = this.p; guide.forget(); news.turn()
    const def = RUNS.find((r) => r.id === s.run)!.rounds[s.round]!.turns[s.turn]!
    if (def.news) news.add(newsCard(def.news, pics))
    guide.add(...hintsFor(s, this.spots()))
    if (s.run > 1 && s.round > 0 && !settings.fast) { set({ fast: true }); this.hud.speed(true, settings.speed === 2); guide.add({ id: 'speed', text: 'Показ можно ускорить этой кнопкой.', at: () => (this.p.screens.open || this.busy ? null : placeOf('.side .round:last-child', 'left')) }) }
    this.p.beast.fat(this.fatness())
  }
  private async camp() {
    const s = this.state, first = s.run === 1; if (first) { await this.toast(h('b', null, `Раунд ${s.round + 1}`), h('small', null, `Голод вырос до ${s.beast.hunger}`), 1.5); await this.act({ do: 'go' }); return }
    const go = () => { this.p.screens.clear(); void this.act({ do: 'go' }) }
    this.p.screens.show(h('div', { class: 'shade', style: { background: '#2a120b55' } }, h('div', { class: 'paper' }, h('h2', null, 'Привал'), h('p', null, `Зверь сыт. Дальше голод ${s.beast.hunger}, он съест первый квартал и так.`), h('div', { class: 'row-btn' }, h('button', { class: 'btn', type: 'button', onclick: go }, 'В путь', h('kbd', null, 'Пробел'))))), { closable: false, enter: go })
  }
  private gift() { giftScreen(this.p.screens, this.state.gifts, (pick) => void this.act({ do: 'gift', pick })) }
  private ending() {
    const s = this.state
    if (s.phase === 'won') { const last = lastRound(s); if (last && s.run >= this.profile.run) this.profile.run = Math.min(RUNS.length, s.run + 1); this.keep(); saves.clear(); wonScreen(this.p.screens, s.run, this.save.pages, () => this.begin(s.run + 1), () => this.begin(s.run)); return }
    this.p.beast.mood('caught')
    lostScreen(this.p.screens, s, s.beast.hunger - s.beast.belly, s.run === 1 ? mistake(this.save.played) : null, this.p.pics, () => this.again(), () => this.begin(s.run))
  }
  private again() { const s = structuredClone(this.save.start); this.save = { ...this.save, now: s, undo: [], played: [], dealt: [...s.trays] }; this.p.guide.renew(...hintsFor(s, this.spots()).map((x) => x.id)); this.open() }
  private menu() { menuScreen(this.p.screens, { restart: () => this.begin(this.state.run), reset: () => { this.profile = { v: 1, run: 1, pages: [], news: [], met: [] }; this.p.news.reset(); this.p.guide.reset(); this.begin(1) } }) }
}
