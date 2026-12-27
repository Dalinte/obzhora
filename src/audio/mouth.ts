// Звуки зверя: пасть, живот, голос. Всё собрано из шума, пузырей и формант, см. dsp.ts.
import { between, blank, bubble, creak, grain, hiss, mix, ring, say, warm, type Buf, type Random } from './dsp.ts'

/** Горсть сухих щелчков: чем больше count, тем рассыпчатее. */
function crumble(to: Buf, r: Random, from: number, sec: number, count: number, low: number, high: number, gain: number) {
  for (let i = 0; i < count; i++) { const k = r() ** 1.7; grain(to, r, from + k * sec, low * (high / low) ** r(), between(r, 0.002, 0.009), gain * (1 - 0.6 * k) * between(r, 0.4, 1)) }
}
/** Мокрые пузырьки: слюна и каша во рту. */
function wet(to: Buf, r: Random, from: number, sec: number, count: number, gain: number, low = 280, high = 900) {
  for (let i = 0; i < count; i++) { const f = between(r, low, high); bubble(to, from + r() * sec, f, f * between(r, 1.5, 2.6), between(r, 0.02, 0.055), gain * between(r, 0.4, 1)) }
}

/** Пасть раскрылась: губы чпокнули, внутри загудело «уа-а». */
export function open(r: Random): Buf {
  const b = blank(0.62), base = between(r, 88, 98)
  bubble(b, 0, 260, 720, 0.045, 0.9); wet(b, r, 0.02, 0.12, 5, 0.25)
  mix(b, say(r, { sec: 0.56, pitch: [[0, base * 0.8], [0.25, base * 1.25], [0.5, base * 1.45]], mouth: [[0, 'u'], [0.12, 'o'], [0.34, 'a']], level: [[0, 0], [0.08, 0.5], [0.34, 0.9], [0.56, 0]], breath: [[0, 0.3], [0.5, 0.65]], growl: 0.25, rough: 0.08 }), 0.04)
  return b
}
/** Квартал втянуло в пасть: короткое «вжух» вверх. */
export function suck(r: Random): Buf {
  const b = blank(0.3)
  hiss(b, r, { sec: 0.28, f: [[0, 380], [0.2, 1500], [0.28, 2200]], q: 2.2, level: [[0, 0], [0.02, 0.3], [0.16, 0.7], [0.22, 0.9], [0.28, 0]] })
  bubble(b, 0.06, 180, 620, 0.2, 0.5, 0.7)
  return b
}
/** Челюсти сомкнулись: глухой «бум», сухой хруст корочки и влажный шлепок. */
export function crunch(r: Random): Buf {
  const b = blank(0.55)
  bubble(b, 0, between(r, 190, 220), 62, 0.17, 1.1, 0.02); hiss(b, r, { sec: 0.07, f: 520, q: 0.8, level: [[0, 1], [0.07, 0]] })
  crumble(b, r, 0, 0.07, 14, 900, 4600, 3.6); crumble(b, r, 0.05, 0.38, 52, 700, 5600, 2.7)
  hiss(b, r, { at: 0.03, sec: 0.2, f: [[0, 1100], [0.2, 420]], q: 1.4, level: [[0, 0], [0.03, 0.55], [0.2, 0]] }); wet(b, r, 0.08, 0.2, 5, 0.3)
  return b
}
/** Один жевок с закрытым ртом: «ням» в щёку, каша хлюпает, остатки корочки похрустывают. */
export function chew(r: Random): Buf {
  const b = blank(0.36), base = between(r, 92, 112)
  hiss(b, r, { sec: 0.24, f: [[0, 260], [0.09, between(r, 780, 980)], [0.24, 240]], q: 2.4, level: [[0, 0], [0.03, 1], [0.12, 0.7], [0.24, 0]] })
  crumble(b, r, 0.005, 0.16, 18, 700, 3400, 2); wet(b, r, 0.04, 0.22, 10, 0.6)
  mix(b, say(r, { sec: 0.3, pitch: [[0, base], [0.12, base * 1.18], [0.3, base * 0.86]], mouth: [[0, 'm'], [0.05, 'e'], [0.13, 'a'], [0.21, 'm']], level: [[0, 0], [0.04, 0.4], [0.14, 0.8], [0.22, 0.3], [0.3, 0]], breath: 0.12, rough: 0.05, growl: 0.15 }), 0, 0.5)
  bubble(b, 0.17, 210, 120, 0.09, 0.45, 0.1)
  return b
}
/** Глоток: «гл» вниз, комок прошёл, «ук» пузырём вверх. */
export function gulp(r: Random): Buf {
  const b = blank(0.52), k = between(r, 0.92, 1.08)
  grain(b, r, 0, 900, 0.006, 1.2); bubble(b, 0, 430 * k, 150 * k, 0.12, 1, 0.08)
  mix(b, say(r, { sec: 0.2, pitch: [[0, 120 * k], [0.12, 74 * k]], mouth: [[0, 'o'], [0.1, 'u'], [0.16, 'm']], level: [[0, 0.5], [0.05, 0.9], [0.18, 0]], rough: 0.04, growl: 0.3 }))
  bubble(b, 0.17, 135 * k, 370 * k, 0.15, 1.1, 0.3); bubble(b, 0.31, 260 * k, 540 * k, 0.07, 0.4); wet(b, r, 0.2, 0.16, 4, 0.2)
  hiss(b, r, { at: 0.3, sec: 0.2, f: [[0, 700], [0.2, 480]], q: 1.2, level: [[0, 0], [0.05, 0.22], [0.2, 0]] })
  return b
}
/** Еда упала в стеклянный живот: круглая капля и тихий звон стенки. */
export function plop(r: Random): Buf {
  const b = blank(0.6), k = between(r, 0.96, 1.04)
  bubble(b, 0, 230 * k, 590 * k, 0.12, 1, 0.12); bubble(b, 0.1, 420 * k, 860 * k, 0.06, 0.4)
  ring(b, 0.004, 1174 * k, [[1, 0.2, 0.16], [2.32, 0.1, 0.09], [4.25, 0.05, 0.05]])
  return b
}
/** Живот пустеет: пузыри уходят вниз, как вода из ванны. */
export function drain(r: Random): Buf {
  const b = blank(0.6)
  for (let i = 0, t = 0; i < 7; i++) { const f = 520 * 0.82 ** i * between(r, 0.95, 1.05); bubble(b, t, f, f * 0.62, 0.085, 0.9 - i * 0.07, 0.2); t += 0.062 + i * 0.006 }
  return b
}
/** Живот урчит: низкий голос без слов, внутри перекатываются пузыри. */
export function rumble(r: Random): Buf {
  const sec = 0.95, b = blank(sec), pitch: [number, number][] = [], level: [number, number][] = [[0, 0]]
  let f = between(r, 62, 78)
  for (let t = 0; t < sec; t += 0.07) { pitch.push([t, f]); f = Math.max(48, Math.min(128, f * between(r, 0.8, 1.28))); if (t > 0) level.push([t, (0.45 + 0.55 * r()) * Math.sin((Math.PI * t) / sec) ** 0.4]) }
  level.push([sec, 0])
  mix(b, say(r, { sec, pitch, mouth: [[0, 'u'], [0.2, 'o'], [0.38, 'u'], [0.6, 'y'], [0.85, 'u']], level, growl: 0.55, rough: 0.22, breath: 0.05, size: 0.85 }))
  warm(b, 2.2)
  for (let i = 0; i < 11; i++) { const q = between(r, 130, 330); bubble(b, 0.05 + (i / 11) * 0.74 + r() * 0.05, q, q * between(r, 0.65, 1.9), between(r, 0.05, 0.1), 0.42) }
  return b
}
/** Довольный вздох: «а-а-ах», плечи опустились. */
export function sigh(r: Random): Buf {
  const base = between(r, 128, 142), b = blank(1)
  mix(b, say(r, { sec: 0.98, pitch: [[0, base], [0.16, base * 1.22], [0.6, base * 0.78], [0.98, base * 0.62]], mouth: [[0, 'm'], [0.1, 'a'], [0.45, 'a'], [0.8, 'o']], level: [[0, 0], [0.06, 0.7], [0.15, 0.9], [0.4, 0.6], [0.98, 0]], breath: [[0, 0.1], [0.4, 0.35], [0.8, 0.85]], rough: 0.03 }))
  hiss(b, r, { at: 0.35, sec: 0.6, f: [[0, 900], [0.6, 520]], q: 1, level: [[0, 0], [0.2, 0.22], [0.6, 0]] })
  return b
}
/** Отрыжка: воздух рвётся наружу толчками, губы хлопают, следом сыплются крошки. */
export function burp(r: Random): Buf {
  const b = blank(1), sec = between(r, 0.42, 0.56), base = between(r, 66, 78)
  mix(b, say(r, { sec, pitch: [[0, base], [0.1, base * 1.35], [sec * 0.7, base * 1.05], [sec, base * 0.7]], mouth: [[0, 'u'], [0.07, 'o'], [sec * 0.5, 'a'], [sec, 'e']], level: [[0, 0], [0.03, 1], [sec * 0.7, 0.8], [sec, 0]], rough: 0.3, growl: 0.35, breath: 0.1, size: 0.8 }))
  warm(b, 2.6); bubble(b, sec, 300, 140, 0.05, 0.5)
  for (let i = 0; i < 9; i++) grain(b, r, sec + 0.04 + i * 0.036 + r() * 0.03, between(r, 1800, 4200), 0.004, 1.5 * (1 - i / 12), 3)
  return b
}
/** Облизнулся: язык прошёл по губам и щёлкнул, внутри довольное «м-м». */
export function lick(r: Random): Buf {
  const b = blank(0.62)
  hiss(b, r, { sec: 0.34, f: [[0, 700], [0.2, 1900], [0.34, 2700]], q: 2.6, level: [[0, 0], [0.02, 0.4], [0.1, 0.6], [0.28, 0.8], [0.34, 0]] }); wet(b, r, 0.02, 0.3, 14, 0.36, 380, 1200)
  bubble(b, 0.34, 420, 1250, 0.035, 0.8, 0.1)
  mix(b, say(r, { sec: 0.4, pitch: [[0, 118], [0.18, 158], [0.4, 122]], mouth: [[0, 'm'], [0.4, 'm']], level: [[0, 0], [0.12, 1.6], [0.4, 0]], breath: 0.03 }), 0.2)
  return b
}
/** Удивился новому блюду: вдохнул и протянул «о-о-о!» вверх. */
export function wow(r: Random): Buf {
  const b = blank(0.95), base = between(r, 118, 130)
  hiss(b, r, { sec: 0.16, f: [[0, 700], [0.16, 1700]], q: 1.4, level: [[0, 0], [0.12, 0.5], [0.16, 0]] })
  mix(b, say(r, { sec: 0.74, pitch: [[0, base], [0.16, base * 1.1], [0.42, base * 1.95], [0.74, base * 1.6]], mouth: [[0, 'u'], [0.14, 'o'], [0.5, 'o'], [0.74, 'u']], level: [[0, 0], [0.08, 0.7], [0.4, 1], [0.74, 0]], breath: 0.12, rough: 0.03 }), 0.17)
  return b
}
/** Зевок: рот растягивается от «у» до «а» и обратно, в конце чмокнул. */
export function yawn(r: Random): Buf {
  const b = blank(1.6)
  mix(b, say(r, { sec: 1.4, pitch: [[0, 118], [0.35, 205], [0.7, 176], [1.4, 78]], mouth: [[0, 'u'], [0.35, 'a'], [0.8, 'a'], [1.15, 'o'], [1.4, 'm']], level: [[0, 0], [0.25, 0.7], [0.6, 0.9], [1.4, 0]], breath: [[0, 0.7], [0.35, 0.35], [1, 0.4], [1.4, 0.8]], rough: 0.04, growl: 0.1 }))
  bubble(b, 1.44, 380, 900, 0.035, 0.16, 0.1); wet(b, r, 1.44, 0.1, 4, 0.08)
  return b
}
/** Храп туда: нёбо хлопает на вдохе, всё громче. */
export function snore(r: Random): Buf {
  const b = blank(1.25)
  mix(b, say(r, { sec: 1.2, pitch: [[0, 30], [0.7, 42], [1.2, 37]], mouth: [[0, 'u'], [0.6, 'y'], [1.2, 'o']], level: [[0, 0], [0.8, 1], [1.08, 0.8], [1.2, 0]], breath: 0.5, rough: 0.24, growl: 0.2, size: 0.95 }))
  warm(b, 2)
  hiss(b, r, { sec: 1.2, f: [[0, 420], [1, 780]], q: 1.6, level: [[0, 0], [0.9, 0.2], [1.2, 0]] })
  return b
}
/** Храп обратно: воздух выходит свистом «фью-у», на носу лопается пузырь. */
export function whew(r: Random): Buf {
  const b = blank(1.2), top = between(r, 980, 1080)
  let p = 0
  for (let i = 0; i < b.length; i++) { const t = i / 44100, k = Math.min(1, t / 0.95), f = top * (1 + 0.35 * Math.sin(Math.PI * Math.min(1, k * 1.6))) * (1 - 0.38 * k) + 9 * Math.sin(t * 34); p += f / 44100; if (k < 1) b[i] += Math.sin(2 * Math.PI * p) * 0.5 * Math.min(1, t / 0.12) * (1 - k) ** 0.8 }
  hiss(b, r, { sec: 1, f: [[0, 1100], [1, 700]], q: 3, level: [[0, 0], [0.2, 0.35], [1, 0]] }); bubble(b, 1.02, 520, 1300, 0.04, 0.5, 0.05)
  return b
}
/** Заскулил: одного квартала может не хватить. */
export function whine(r: Random): Buf {
  const k = between(r, 0.94, 1.06)
  return say(r, { sec: 0.55, pitch: [[0, 210 * k], [0.18, 285 * k], [0.32, 250 * k], [0.55, 200 * k]], mouth: [[0, 'm'], [0.12, 'u'], [0.4, 'u'], [0.55, 'm']], level: [[0, 0], [0.12, 0.8], [0.34, 0.6], [0.55, 0]], breath: 0.1, rough: 0.02 })
}
/** «М-м»: мотает головой, так нельзя. */
export function nope(r: Random): Buf {
  const b = blank(0.42), k = between(r, 0.95, 1.05)
  for (const [t, f] of [[0, 150], [0.19, 122]]) mix(b, say(r, { sec: 0.19, pitch: [[0, f * k], [0.05, f * k * 1.08], [0.19, f * k * 0.9]], mouth: [[0, 'm'], [0.19, 'm']], level: [[0, 0], [0.03, 1], [0.12, 0.8], [0.19, 0]], breath: 0.02, size: 0.9 }), t)
  return warm(b, 1.8)
}
/** «Хм-м?»: задумал заказ, тон вопроса идёт вверх, над головой лопнуло облачко. */
export function wish(r: Random): Buf {
  const b = blank(0.75)
  mix(b, say(r, { sec: 0.52, pitch: [[0, 128], [0.2, 118], [0.52, 208]], mouth: [[0, 'm'], [0.25, 'm'], [0.4, 'u'], [0.52, 'm']], level: [[0, 0], [0.06, 1.3], [0.4, 1], [0.52, 0]], breath: 0.05 }))
  bubble(b, 0.53, 420, 980, 0.07, 0.22, 0.2)
  return b
}
/** «Ой»: догнал повозку и сам смутился. */
export function oops(r: Random): Buf {
  return say(r, { sec: 0.78, pitch: [[0, 165], [0.12, 232], [0.42, 150], [0.78, 108]], mouth: [[0, 'o'], [0.2, 'o'], [0.42, 'i'], [0.78, 'i']], level: [[0, 0], [0.06, 1], [0.3, 0.75], [0.78, 0]], breath: [[0, 0.06], [0.4, 0.12], [0.78, 0.6]], rough: 0.03 })
}
/** Протискивается: кряхтит «ы-ы-ы» всё выше, бока скрипят о ворота. */
export function squeeze(r: Random): Buf {
  const b = blank(1.35)
  creak(b, r, { sec: 1.25, rate: [[0, 26], [0.4, 60], [0.62, 34], [1.1, 130], [1.25, 150]], level: [[0, 0], [0.15, 0.5], [0.5, 0.65], [0.62, 0.25], [1.1, 0.9], [1.25, 0]], body: [[430, 0.8], [1130, 1], [2350, 0.6]] })
  mix(b, say(r, { sec: 1.2, pitch: [[0, 96], [0.5, 132], [0.62, 104], [1.2, 196]], mouth: [[0, 'm'], [0.12, 'y'], [0.55, 'y'], [0.62, 'm'], [0.75, 'y'], [1.2, 'e']], level: [[0, 0], [0.15, 0.8], [0.5, 0.9], [0.62, 0.25], [1.05, 1], [1.2, 0]], breath: 0.1, rough: 0.16, growl: 0.3 }), 0, 1.1)
  return b
}
/** Застрял: «чпок» как пробка, глухой удар о камень и растерянное «уф-ф». */
export function stuck(r: Random): Buf {
  const b = blank(1.25)
  bubble(b, 0, 170, 760, 0.075, 1.3, 0.08); bubble(b, 0.08, 230, 82, 0.24, 1.1, 0.03); crumble(b, r, 0.09, 0.3, 16, 700, 3000, 0.9)
  mix(b, say(r, { sec: 0.72, pitch: [[0, 152], [0.1, 170], [0.72, 88]], mouth: [[0, 'u'], [0.2, 'u'], [0.72, 'u']], level: [[0, 0], [0.05, 0.9], [0.25, 0.7], [0.72, 0]], breath: [[0, 0.1], [0.2, 0.5], [0.5, 0.95]], rough: 0.06 }), 0.45)
  return b
}
/** Жители кричат «ура»: шесть маленьких голосов вразнобой. */
export function cheer(r: Random): Buf {
  const b = blank(1.3)
  for (let i = 0; i < 6; i++) { const f = between(r, 270, 430); mix(b, say(r, { sec: 1.05, pitch: [[0, f], [0.25, f * 1.12], [0.45, f * 1.4], [1.05, f * 1.15]], mouth: [[0, 'u'], [0.22, 'u'], [0.36, 'a'], [1.05, 'a']], level: [[0, 0], [0.04, 0.5], [0.4, 0.8], [0.75, 0.6], [1.05, 0]], breath: 0.14, rough: 0.04, size: between(r, 1.15, 1.4) }), r() * i * 0.04, 0.6) }
  return b
}
/** Молочная ферма: корова сказала «му-у». */
export function moo(r: Random): Buf {
  return say(r, { sec: 0.7, pitch: [[0, 145], [0.2, 176], [0.5, 170], [0.7, 128]], mouth: [[0, 'm'], [0.14, 'm'], [0.3, 'u'], [0.7, 'u']], level: [[0, 0], [0.08, 0.8], [0.3, 1], [0.5, 0.8], [0.7, 0]], breath: 0.06, rough: 0.05, growl: 0.12, size: 0.95 })
}
/** Из котла льётся похлёбка: четыре крупных «буль» и плеск. */
export function pour(r: Random): Buf {
  const b = blank(0.95)
  hiss(b, r, { sec: 0.8, f: [[0, 900], [0.8, 1500]], q: 0.9, level: [[0, 0], [0.15, 0.16], [0.6, 0.2], [0.8, 0]] }); wet(b, r, 0.05, 0.7, 26, 0.26, 420, 1300)
  for (let i = 0; i < 5; i++) { const f = 210 * 1.09 ** i; bubble(b, i * 0.16, f, f * 1.9, 0.13, 0.9, 0.2) }
  return b
}
