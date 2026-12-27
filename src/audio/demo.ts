// Страница для прослушивания и запись в файл. В выпуск не попадает: её собирает только tools/audio.ts.
import { set, settings } from '../app/settings.ts'
import { apply, hints, startRun } from '../core/game.ts'
import type { Command, Event, State } from '../core/types.ts'
import { SOUNDS, type SoundName } from './bank.ts'
import { RATE } from './dsp.ts'
import { Mixer } from './engine.ts'
import { GameSound, type Act, type Place } from './game.ts'

type Cue = [at: number, what: string, go: (s: GameSound) => void]
export interface Scene { sec: number; tempo?: number; cues: Cue[] }

/** Забег, который играет сам: лучший ход, звонок и так до ворот. Отсюда берутся настоящие журналы. */
function journal(run: number, seed: string): { before: State; command: Command; events: Event[] }[] {
  const out = []; let { state } = startRun(run, seed, [])
  for (let i = 0; i < 90 && state.phase !== 'lost' && state.phase !== 'won'; i++) {
    let command: Command = { do: 'ring' }
    if (state.phase === 'gift') command = { do: 'gift', pick: 0 }
    else if (state.phase === 'camp') command = { do: 'go' }
    else { const best = state.builds ? state.trays.flatMap((k, t) => (k ? hints(state, t) : [])).sort((a, b) => b.gain - a.gain)[0] : null; if (best) command = { do: 'place', tray: best.tray, block: best.block, plot: best.plot } }
    const r = apply(state, command); if (r.refusal) break
    out.push({ before: state, command, events: r.events }); state = r.state
  }
  return out
}
const played = [...journal(1, 'demo'), ...journal(2, 'demo'), ...journal(3, 'demo')]
const pick = (test: (e: Event[]) => boolean) => played.find((x) => test(x.events)) ?? played[1]
const has = (list: Event[], ...names: Event['e'][]) => names.every((n) => list.some((e) => e.e === n))
const cues = (x: { before: State; events: Event[] }, from: number, tempo: number): Cue[] => x.events.map((e) => [from + e.t / tempo, e.e, (s) => s.event(e, x.before)])

const lunch = pick((e) => has(e, 'page', 'hungry', 'full') && !has(e, 'camp')), camp = pick((e) => has(e, 'camp')), win = pick((e) => has(e, 'won')), work = pick((e) => e.filter((x) => x.e === 'gave').length > 3)
const end = (x: { events: Event[] }) => x.events.at(-1)!.t
/** Привал и победа идут по часам из play.ts: слово, пауза, котёл, сон. */
function feast(tempo: number): Scene {
  const t = 0.4 + end(camp) / tempo + 0.45, k = (s: number) => t + s / tempo
  return { sec: t + 14, tempo, cues: [[0, 'town', (s) => s.place('town')], ...cues(camp, 0.4, tempo), [t, 'camp', (s) => s.place('camp')], [k(0.7), 'drool', (s) => s.mood('drool')], [k(2.4), 'full', (s) => s.mood('full')], [k(3.9), 'doze', (s) => s.mood('doze')], [t + 11, 'wait', (s) => { s.mood('wait'); s.place('town') }]] }
}
function finale(): Scene {
  const t = 0.4 + end(win) + 0.45
  return { sec: t + 34, cues: [[0, 'town', (s) => s.place('town')], ...cues(win, 0.4, 1), [t, 'won', (s) => { s.place('won'); s.mood('full') }], [t + 1.6, 'follow', (s) => s.mood('follow')], [t + 3.4, 'squeeze', (s) => s.mood('squeeze')], [t + 4.7, 'stuck', (s) => s.mood('stuck')], [t + 6.2, 'doze', (s) => s.mood('doze')]] }
}
const fake = (e: Partial<Event> & { e: string }) => (s: GameSound) => s.event({ t: 0, ...e } as Event, lunch.before)
const ACTS: Act[] = ['grab', 'hover', 'hover', 'hover', 'drop', 'undo', 'button', 'card', 'no']
export const SCENES: Record<string, () => Scene> = {
  dinner: () => ({ sec: end(lunch) + 2.5, cues: cues(lunch, 0.4, 1) }),
  // Тот же обед поверх музыки, как в игре.
  'dinner-music': () => ({ sec: end(lunch) + 7, cues: [[0, 'town', (s) => s.place('town')], ...cues(lunch, 4, 1)] }),
  'dinner-fast': () => ({ sec: end(lunch) / 2.5 + 2.5, tempo: 2.5, cues: cues(lunch, 0.4, 2.5) }),
  work: () => ({ sec: end(work) + 2.5, cues: cues(work, 0.4, 1) }),
  mult: () => ({ sec: 9, cues: ([[0.4, 2], [2.9, 4], [5.4, 8]] as const).map(([t, mult]): Cue => [t, `x${mult}`, fake({ e: 'times', mult })]) }),
  hands: () => ({ sec: 8, cues: ACTS.map((a, i): Cue => [0.4 + i * 0.75, a, (s) => s.ui(a)]) }),
  news: () => ({ sec: 13, cues: (['placed', 'upgraded', 'page', 'crumbs', 'served', 'gifts', 'gift', 'order'] as const).map((e, i): Cue => [0.4 + i * 1.5, e, fake({ e, ...(e === 'placed' || e === 'upgraded' ? { house: { id: 1, kind: 'oven', level: 1, satiety: 0, stood: 0 } } : {}), ...(e === 'crumbs' ? { add: 2 } : {}) } as never)]) }),
  camp: () => feast(1),
  win: finale,
  lose: () => ({ sec: 12, cues: [[0, 'danger', (s) => s.place('danger')], [6, 'caught', (s) => { fake({ e: 'caught', need: 3 })(s); s.mood('caught'); s.place('lost') }]] }),
  music: () => ({ sec: 120, cues: [[0, 'town', (s) => s.place('town')]] }),
  places: () => ({ sec: 74, cues: (['menu', 'town', 'danger', 'town', 'camp', 'town'] as const).map((p, i): Cue => [i * 12, p, (s) => s.place(p)]) }),
  each: () => ({ sec: Object.keys(SOUNDS).length * 2, cues: (Object.keys(SOUNDS) as SoundName[]).map((n, i): Cue => [i * 2 + 0.1, n, (s) => { const v = s.mixer.sound(n); v?.stop(i * 2 + 1.75, 0.02) }]) }),
}

/** Проигрывает сцену в файл: те же вызовы и в те же кадры, что в игре. */
async function record(name: string, levels: { music?: number; sfx?: number } = {}) {
  const scene = SCENES[name](), ctx = new OfflineAudioContext(2, Math.ceil(scene.sec * RATE), RATE), mixer = new Mixer(ctx), was = { ...settings }
  set({ music: 0.5, sfx: 0.8, ...levels })
  const s = new GameSound(mixer, () => scene.tempo ?? 1), log: [string, number, number][] = [], told: [string, number][] = []
  mixer.log = (key, at, voices) => log.push([key, at, voices])
  // Рендер останавливается на каждом шаге и получает то, что игра отдала бы в этот миг: граф остаётся маленьким, как вживую.
  const frame = (t: number) => Math.ceil(t * 60 - 1e-6) / 60, steps = new Map<number, Cue[]>()
  for (let t = 0; t < scene.sec; t += 0.1) steps.set(frame(t), [])
  for (const c of scene.cues) steps.set(frame(c[0]), [...(steps.get(frame(c[0])) ?? []), c])
  const step = (t: number, list: Cue[]) => { mixer.clock = t; for (const [what, at, go] of list.map(([at, what, go]) => [what, at, go] as const)) { told.push([what, at]); go(s) } s.pump() }
  for (const [t, list] of steps) if (t > 0 && t < scene.sec) void ctx.suspend(t).then(() => { step(t, list); return ctx.resume() })
  step(0, steps.get(0) ?? [])
  const t = performance.now(), b = await ctx.startRendering(), took = performance.now() - t
  set({ music: was.music, sfx: was.sfx })
  const pcm = new Float32Array(b.length * 2); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) pcm[i * 2 + c] = d[i] }
  const bytes = new Uint8Array(pcm.buffer); let text = ''; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return { pcm: btoa(text), log, told, took, sec: scene.sec }
}

// ── страница ──
const sound = new GameSound(), desk = document.querySelector<HTMLElement>('#desk')!
const row = (title: string, items: [string, () => void][]) => { const h = document.createElement('h2'); h.textContent = title; desk.append(h); for (const [name, go] of items) { const b = document.createElement('button'); b.textContent = name; b.onclick = go; desk.append(b) } }
row('Сцены', Object.keys(SCENES).filter((n) => n !== 'each').map((n) => [n, () => { for (const [at, , go] of SCENES[n]().cues) setTimeout(() => go(sound), at * 1000) }]))
row('Музыка и место', (['menu', 'town', 'danger', 'camp', 'won', 'lost'] as Place[]).map((p) => [p, () => sound.place(p)]))
row('Звуки', (Object.keys(SOUNDS) as SoundName[]).map((n) => [n, () => { const v = sound.mixer.sound(n); if (n === 'fire' || n === 'crickets') v?.stop(sound.mixer.now + 6, 1) }]))
Object.assign(window, { record, scenes: Object.keys(SCENES), sound, ready: true })
