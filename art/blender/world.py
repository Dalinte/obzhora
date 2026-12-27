"""Всё, что стоит на дороге: public/models/world.glb.

    blender -b --factory-startup -P art/blender/world.py

slab плитка квартала, lot пунктир свободного участка, teeth кольцо зубов, wagon повозка, gate ворота, cauldron котёл.
Колёса, пламя и свет в воротах это отдельные узлы: их двигает сцена.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clay import *

PAINT.update({
    'grass': '#9ab546', 'grasslight': '#bccb57', 'grassdark': '#6d9434', 'earth': '#a5694a', 'earthdark': '#7f4c35', 'pebble': '#c99a7c', 'dash': '#fffaf0',
    'gum': '#d1574d', 'tooth': '#fff4de', 'toothlow': '#f3d9b4',
    'plank': '#cf9468', 'planklight': '#e0ae7e', 'plankdark': '#a06a4a', 'beam': '#bb7f56', 'brass': '#edbb5b', 'brassdark': '#c98f3a', 'tyre': '#9a7a6c',
    'cloth': '#d4564c', 'gold': '#f4c763', 'coal': '#6a564d', 'ember': '#f6b24a', 'bowl': '#7d5140', 'lamp': '#ffd45a', 'lamplow': '#ff9f2c',
    'fire1': '#f05a1e', 'fire2': '#ff8f22', 'fire3': '#ffc638', 'fire4': '#fff1a0',
    'stone': '#c6b5a3', 'stonelight': '#d9cab8', 'stonedark': '#a08d7c', 'bush': '#86ad45', 'sun': '#ffd552', 'sunlow': '#ffb63a',
    'star': '#ffd24a', 'pot': '#5d504c', 'potlight': '#7c6c66', 'porridge': '#f3b765', 'porridgelight': '#ffd894', 'spoon': '#c98f5e',
})


# --- квартал -----------------------------------------------------------------
FRONT, BACK = 1.2, -1.5                           # края плитки, как в src/scene/layout.ts
MID, DEEP = (FRONT + BACK) / 2, (FRONT - BACK) / 2


def rect(w, d, r, sides=(6, 8), corner=4):
    """Скруглённый прямоугольник точками, половины сторон w и d: сверху против часовой, справа начиная."""
    out = []
    for (cx, cy), start, (p, q, n) in (((w - r, d - r), 0, ((w, -d + r), (w, d - r), sides[1])), ((-w + r, d - r), 90, ((w - r, d), (-w + r, d), sides[0])), ((-w + r, -d + r), 180, ((-w, d - r), (-w, -d + r), sides[1])), ((w - r, -d + r), 270, ((-w + r, -d), (w - r, -d), sides[0]))):
        out += [np.array(p) * (1 - t) + np.array(q) * t for t in np.linspace(0, 1, n + 1)[:-1]] + [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(start * RAD, (start + 90) * RAD, corner + 1)[:-1]]
    return np.array(out)


def slab():
    """Плитка 2 × 2,7: дёрн с пушистым краем, у дальнего края кочка для дикого продукта, под дёрном земля."""
    m = Part('slab', rough=.0); o = rect(1, DEEP, .27, (6, 8), 4); n = len(o); rnd = np.random.RandomState(4); k = np.arange(n) * 2 * math.pi / n; wave = .5 * np.sin(k * 9 + 1) + .5 * np.sin(k * 14 + 2.2); rows, paint = [], []
    for size, y, bump, drop, c in ((.0, 0, 0, 0, .35), (.42, 0, 0, 0, .30), (.76, -.002, 0, 0, .42), (.92, -.004, .003, 0, .75), (.985, -.03, .010, 0, .95), (1.012, -.10, .018, .006, .55), (1.016, -.18, .022, .014, .10), (.985, -.25, .014, .030, -.15)):
        grow = np.array([1, 1 / DEEP]) * (size - 1) + 1 if size > .5 else np.array([size, size]); p = o * (grow + (bump * wave)[:, None]); rows.append(np.column_stack([p[:, 0], np.full(n, y) + drop * np.roll(wave, 3), MID - p[:, 1]])); paint.append(np.full(n, c) + (rnd.uniform(-.08, .08, n) if size > .9 else 0))
    c = np.concatenate(paint); col = mix('grass', 'grasslight', np.clip(c, 0, 1)); low = c < 0; col[low] = mix('grass', 'grassdark', np.clip(-c[low] * 5, 0, 1)); v, f = sheet(np.array(rows)[::-1]); m.add(v, f, col.reshape(len(rows), n, 3)[::-1].reshape(-1, 3))
    # Кочка: на ней растёт дикий продукт, поэтому его видно над крышей.
    v, f = ball((.93, .50, .34), (0, -.02, -1.03), turn(-90), sides=20, rows=5, cut=.5); m.add(v, f, mix('grass', 'grasslight', .10 + .80 * step(-.02, .30, v[:, 1])))
    # Пушистый край: ком к кому, как трава, набитая щепотками.
    edge = rect(.955, DEEP - .045, .25, (5, 6), 3)
    for i, (x, y) in enumerate(edge): r = rnd.uniform(.062, .115); a = math.atan2(y / DEEP, x); m.add(*ball((r * 1.25, r, r * .55), (x + rnd.uniform(-.05, .05), -.016, MID - y + rnd.uniform(-.05, .05)), turn(-72, 90 + a / RAD, 0), sides=6, rows=2, cut=.5), mix('grass', 'grasslight', rnd.uniform(.25, .95)))
    for _ in range(14):
        x, z = rnd.uniform(-.82, .82), rnd.uniform(-.45, 1.05)
        for j in range(3): m.add(*put(blade(.085, .018), (x + (j - 1) * .025, -.004, z), turn(-8, rnd.uniform(-40, 40), (j - 1) * -28)), 'grasslight' if j == 1 else 'grass')
    # Земля под дёрном и камешки в ней.
    e = rect(.965, DEEP - .035, .26, (4, 5), 3); rows = [np.column_stack([e[:, 0] * s, np.full(len(e), y), MID - e[:, 1] * s]) for s, y in ((.97, -.50), (1.0, -.46), (1.0, -.33), (.99, -.22))]; v, f = sheet(np.array(rows)); m.add(v, f, mix('earthdark', 'earth', step(-.5, -.3, v[:, 1])))
    for x, y, r in ((-.72, -.40, .045), (-.30, -.37, .035), (.12, -.42, .05), (.55, -.38, .04), (.80, -.43, .035)): m.add(*ball((r * 1.3, r, r * .5), (x, y, FRONT - .045), sides=7, rows=2, cut=.5), 'pebble')


def lot():
    """Пунктир участка 1,34 × 0,92, середина в нуле. Под одно здание сцена его растягивает, под два сжимает по ширине."""
    m = Part('lot', rough=.0, shade=0); path = rect(.5, .5, .16, (40, 40), 14); path = np.column_stack([path[:, 0] * 1.34, path[:, 1] * .92]); long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([path, path[:1]]), axis=0), axis=1))]); n = 12
    for i in range(n):
        s = [np.interp((long[-1] * (i + d) / n) % long[-1], long, np.append(path[:, k], path[0, k])) for d in (-.27, .27) for k in (0, 1)]; a, b = np.array(s[:2]), np.array(s[2:]); c = (a + b) / 2; d = b - a
        flat = abs(d[0]) / np.linalg.norm(d); m.add(*ball((np.linalg.norm(d) * (.86 - .14 * flat), .056 + .024 * flat, .060), (c[0], .004, -c[1]), turn(-90, 0, 0) @ turn(0, 0, math.atan2(d[1], d[0]) / RAD), sides=8, rows=2, cut=.5), 'dash')


def teeth():
    """Красная десна вокруг плитки и круглые зубы: этот квартал съедят сейчас."""
    m = Part('teeth', rough=.006, shade=.6); o = rect(1.055, DEEP + .055, .30, (6, 8), 4); path = np.vstack([o, o[:1]]); m.add(*rope([(x, .015, MID - y) for x, y in path], .080, 7, up=(0, 1, 0), cap=0), 'gum')
    for side, count, size in (('front', 6, 1.0), ('left', 7, .88), ('right', 7, .88), ('back', 6, .74)):
        long = 1.72 if side in ('front', 'back') else 2 * DEEP - .28
        for i in range(count):
            t = (i - (count - 1) / 2) * (long / count); x, z, a = {'front': (t, FRONT + .03, 0), 'left': (-1.03, MID + t, -90), 'right': (1.03, MID + t, 90), 'back': (t, BACK - .03, 180)}[side]; w = long / count * .485
            v, f = lathe([(.80, 0), (1.0, .35), (.92, .78), (.55, 1.05), (0, 1.13)], 7, squash=.72); v = v * (w, .19 * size, w); m.add(*put((v, f), (x, .05, z), turn(0, a)), mix('toothlow', 'tooth', step(0, .10 * size, v[:, 1])), .12)


# --- повозка -----------------------------------------------------------------
def wheel(name, x, z, side):
    w = Part(name, (x, .36, z), 'wagon', rough=.006); w.add(*hoop(.272, .078, 6, 14, flat=.95), 'tyre')
    if side < 0: return
    w.add(*hoop(.222, .030, 4, 12, (0, 0, side * .045)), 'plank')
    for i in range(6): a = math.pi * i / 3 + .3; w.add(*rope([(math.cos(a) * .05, math.sin(a) * .05, side * .03), (math.cos(a) * .22, math.sin(a) * .22, side * .03)], .026, 4, cap=0), 'planklight')
    w.add(*ball((.072, .072, .055), (0, 0, side * .045), sides=8, rows=4), 'brass', .3)


def wagon():
    m = Part('wagon', rough=.006); m.view = (-.25, .52, .82); rnd = np.random.RandomState(2)
    m.add(*chip((1.56, .60, .86), (0, .74, 0), None, .03), 'plankdark', soft=.4)
    for i, y in enumerate((.52, .72, .92)):
        tone = lin('plank') * rnd.uniform(.9, 1.12); m.add(*chip((1.60, .185, .07), (0, y, .455), turn(0, 0, rnd.uniform(-.5, .5)), .018), tone, soft=.4); m.add(*chip((.07, .185, .90), (-.80, y, 0), turn(rnd.uniform(-.5, .5)), .018), tone * .95, soft=.4)
    for x in (-.80, .80):
        for z in (.45, -.45):
            if z > 0: m.add(*chip((.125, .74, .125), (x, .74, z), None, .022), 'beam', soft=.4)      # задних стоек за бортом не видно
            m.add(*chip((.17, .15, .17), (x, 1.10, z), None, .04), 'brass', .3, soft=.6)
    for z in (.45, -.45): m.add(*chip((1.50, .11, .115), (0, 1.09, z), None, .022), 'planklight', soft=.4)
    for x in (-.80, .80): m.add(*chip((.115, .11, .80), (x, 1.09, 0), None, .022), 'planklight', soft=.4)
    m.add(*chip((1.50, .09, .80), (0, 1.06, 0), None, .02), 'beam', soft=.4)
    for x in (-.56, .56): m.add(*rope([(x, .36, .40), (x, .36, .62)], .045, 4, cap=0), 'beam')
    # Чаша с углями: из неё растёт пламя.
    m.add(*lathe([(.20, 1.08), (.34, 1.13), (.47, 1.25), (.515, 1.36), (.49, 1.40), (.42, 1.37), (0, 1.31)], 13), mix('bowl', 'ember', np.repeat([0, 0, .05, .1, .12, .5, 1], 13)))
    for x, z, r, c in ((-.55, .28, .085, 'gold'), (-.36, .36, .07, 'coal'), (.38, .35, .08, 'coal'), (.56, .26, .09, 'gold'), (.10, .38, .06, 'coal')): m.add(*ball((r * 1.1, r, r), (x, 1.13 + r * .5, z), sides=6, rows=4), c)
    # Вымпел с солнцем.
    m.add(*plate([(-.26, .0), (0, -.17), (.26, 0), (.26, .64), (-.26, .64)], .035, round=.012, at=(.16, .50, .485)), 'gold', soft=.5); m.add(*plate([(-.205, .035), (0, -.10), (.205, .035), (.205, .60), (-.205, .60)], .03, round=.01, at=(.16, .50, .505)), 'cloth', soft=.5)
    m.add(*ball((.082, .082, .03), (.16, .83, .535), sides=12, rows=3, cut=.5), 'gold')
    for i in range(8): a = math.pi * i / 4; m.add(*ball((.040, .017, .018), (.16 + .135 * math.cos(a), .83 + .135 * math.sin(a), .535), turn(0, 0, a / RAD), sides=5, rows=2, cut=.5), 'gold')
    # Полка с ящиком и фонарь на левом углу.
    m.add(*chip((.32, .10, .92), (-.98, .46, .0), None, .022), 'planklight', soft=.4); m.add(*chip((.25, .24, .40), (-.98, .635, -.10), None, .025), 'plank', soft=.4); m.add(*chip((.28, .06, .43), (-.98, .77, -.10), None, .02), 'planklight', soft=.4)
    x, z = -1.02, .46; m.add(*lathe([(.10, .64), (.125, .66), (.10, .69)], 8, (x, 0, z)), 'brass', .3); v, f = lathe([(.092, .68), (.105, .75), (.105, .84), (.085, .90)], 8, (x, 0, z)); m.add(v, f, mix('lamplow', 'lamp', step(.68, .82, v[:, 1])), material='glow'); m.add(*lathe([(.13, .885), (.135, .91), (.06, .99), (.03, 1.0), (.032, 1.04), (0, 1.05)], 8, (x, 0, z)), 'brass', .3)
    for i in range(4): a = math.pi * (i / 2 + .25); m.add(*rope([(x + .108 * math.cos(a), .67, z + .108 * math.sin(a)), (x + .108 * math.cos(a), .90, z + .108 * math.sin(a))], .013, 4, cap=0), 'brassdark')
    # Два флага на древках с шарами.
    for x, d in ((-.66, -1), (.66, 1)):
        m.add(*rope([(x, 1.08, .30), (x, 1.92, .30)], .030, 6, cap=0), 'beam'); m.add(*ball(.062, (x, 1.97, .30), sides=7, rows=4), 'brass', .3); P = []
        for t in np.linspace(0, 1, 6): w = .125 * (1 - .80 * t); P.append([(x + d * (.03 + .46 * t), 1.72 + .035 * math.sin(t * 6) - w - .02 * t, .30 + .05 * math.sin(t * 5)), (x + d * (.03 + .46 * t), 1.72 + .035 * math.sin(t * 6), .335 + .05 * math.sin(t * 5)), (x + d * (.03 + .46 * t), 1.72 + .035 * math.sin(t * 6) + w - .02 * t, .30 + .05 * math.sin(t * 5))])
        m.add(*sheet(np.array(P), around=False, flip=d > 0), 'cloth')
    for i, (x, z, s) in enumerate(((-.56, .60, 1), (.56, .60, 1), (-.56, -.60, -1), (.56, -.60, -1))): wheel(f'wheel{i}', x, z, s)
    flame('flame', 'wagon', (0, 1.32, .06))


def flame(name, parent, at):
    """Пламя слоями: каждый слой свой узел, сцена качает их вразнобой. Язычки кривые, как на образце."""
    hold = Part(name, at, parent, shade=0)
    tongues = [(-.30, .0), (.30, .0), (.41, .14), (.42, .34), (.36, .52), (.30, .42), (.255, .50), (.27, .72), (.20, .92), (.17, .74), (.10, .70), (.075, .92), (.10, 1.12), (.0, 1.30), (-.075, 1.10), (-.12, .86), (-.17, .66), (-.215, .74), (-.24, .88), (-.32, .70), (-.33, .50), (-.38, .56), (-.44, .38), (-.41, .15)]
    shape = curve(tongues_3d(tongues), 56)[:-1, :2]
    for i, (size, high, paint, tip) in enumerate(((1.0, 1.0, 'fire2', 'fire1'), (.76, .80, 'fire3', 'fire2'), (.52, .58, 'fire4', 'fire3'))):
        p = Part(f'{name}{i}', (0, .01 * i, .055 * i), name, rough=0, shade=0); o = shape * (size, high) * (1 if i % 2 == 0 else -1, 1); o = o if i % 2 == 0 else o[::-1]; v, f = plate(o, .05, round=.022); p.add(v, f, mix(paint, tip, step(.15 * high, 1.15 * high, v[:, 1])), material='glow')


def tongues_3d(points): return [(x, y, 0) for x, y in points] + [(points[0][0], points[0][1], 0)]


# --- ворота ------------------------------------------------------------------
def gate():
    """Проём смотрит на +Z, его радиус 1,34, середина на высоте 1,5: он садится зверю на шею. Башни с зубцами и флагами."""
    m = Part('gate', rough=.010); m.view = None; rnd = np.random.RandomState(6); tone = lambda: mix('stone', 'stonelight', rnd.uniform(0, 1)) * rnd.uniform(.94, 1.04)
    for i in range(11): a = math.pi * (i + .5) / 11; big = i == 5; m.add(*chip((.545 if big else .515, .80 if big else .68, .98 if big else .86), (-1.70 * math.cos(a), 1.5 + (1.74 if big else 1.70) * math.sin(a), 0), turn(0, 0, 90 - a / RAD), .075), tone(), soft=.55)
    for x in (-1.72, 1.72):
        for i, h in enumerate((.52, .48, .48)): m.add(*chip((.74 - .03 * i, h - .015, .92 - .03 * i), (x, .02 + .5 * i + h / 2 - .02 * i, 0), turn(0, rnd.uniform(-2, 2)), .065), tone(), soft=.55)
    # Солнце на замковом камне.
    m.add(*ball((.17, .17, .06), (0, 3.24, .49), sides=12, rows=3, cut=.5), 'gold')
    for i in range(8): a = math.pi * i / 4; m.add(*ball((.075, .032, .03), (.265 * math.cos(a), 3.24 + .265 * math.sin(a), .485), turn(0, 0, a / RAD), sides=5, rows=2, cut=.5), 'gold')
    for s in (-1, 1):
        x = s * 2.52; m.add(*lathe([(.74, 0), (.72, .10), (.62, .22), (.585, 1.6), (.575, 2.92), (.70, 3.06), (.72, 3.12), (.72, 3.30), (.60, 3.32), (.55, 3.20), (0, 3.20)], 14, (x, 0, 0), lump=.012), 'stone')
        for i in range(6): a = 2 * math.pi * (i + .5) / 6; m.add(*chip((.34, .27, .21), (x + .62 * math.sin(a), 3.42, .62 * math.cos(a)), turn(0, a / RAD), .035), tone(), soft=.4)
        for y, q in ((.55, 20), (1.0, -34), (1.45, 44), (1.9, 2), (2.5, -26), (2.35, 48)): a = q * RAD; R = np.interp(y, [.22, 1.6, 2.92], [.62, .585, .575]); m.add(*chip((.34, .20, .10), (x + R * math.sin(a), y, R * math.cos(a)), turn(0, q), .03), tone(), soft=.4)
        m.add(*rope([(x, 3.2, 0), (x, 4.12, 0)], .040, 6, cap=0), 'beam'); m.add(*ball(.075, (x, 4.17, 0), sides=8, rows=5), 'brass', .3); P = []
        for t in np.linspace(0, 1, 6): w = .17 * (1 - .8 * t); y = 3.90 + .045 * math.sin(t * 6); P.append([(x + .04 + .62 * t, y - w, .07 * math.sin(t * 5)), (x + .04 + .62 * t, y, .05 + .07 * math.sin(t * 5)), (x + .04 + .62 * t, y + w, .07 * math.sin(t * 5))])
        v, f = sheet(np.array(P), around=False, flip=True); m.add(v, f, 'cloth'); m.add(v - (0, 0, .02), [q[::-1] for q in f], 'cloth')
        for dx, dz, r in ((-.55, .50, .20), (.15, .66, .24), (.62, .40, .19)): m.add(*ball((r, r * .85, r), (x + dx, r * .55, dz), sides=6, rows=4), lin('bush') * rnd.uniform(.9, 1.1))
    # Свет внутри: виден у дальних ворот, у зверя в проёме его нет.
    glow = Part('light', (0, 0, -.10), 'gate', rough=0, shade=0); a = np.array(arch(2.76, 2.88, 14)); v = np.column_stack([a, np.zeros(len(a))]); v = np.vstack([v, [[0, 1.1, 0]]]); n = len(a); glow.add(v, [(j, (j + 1) % n, n) for j in range(n)], mix('sun', 'fire4', np.append(np.full(n, .15), 1.0)), material='glow')


# --- котёл -------------------------------------------------------------------
def cauldron():
    m = Part('cauldron', rough=.010); m.view = None; m.add(*lathe([(0, .08), (.30, .10), (.50, .26), (.565, .48), (.52, .70), (.44, .80), (.47, .84), (.535, .87), (.535, .93), (.47, .95), (.42, .90)], 18), mix('pot', 'potlight', np.repeat([0, 0, .1, .25, .35, .3, .5, .8, 1, .8, .3], 18)))
    v, f = lathe([(.43, .885), (.30, .925), (.13, .955), (0, .955)], 16, lump=.02); m.add(v, f, mix('porridge', 'porridgelight', np.repeat([0, .4, .8, .9], 16)), .25)
    for x, z, r in ((-.16, .14, .085), (.12, .20, .06), (.02, -.14, .07), (-.24, -.08, .05)): m.add(*ball((r, r, r * .6), (x, .945, z), turn(-90), sides=8, rows=2, cut=.5), 'porridgelight', .25)
    for s in (-1, 1): m.add(*hoop(.135, .036, 6, 12, (s * .575, .70, 0), turn(0, 0)), 'potlight')
    for a in (30, 150, 270): m.add(*rope([(.34 * math.cos(a * RAD), .16, .34 * math.sin(a * RAD)), (.42 * math.cos(a * RAD), .03, .42 * math.sin(a * RAD))], [.075, .06], 6, cap=1), 'pot')
    m.add(*rope([(.16, .90, -.04), (.33, 1.16, -.10), (.50, 1.42, -.16)], [.042, .036, .046], 7, cap=1), 'spoon')


# --- отличия уровней ---------------------------------------------------------
def star():
    m = Part('star', rough=0, shade=0); m.add(*ball((.165, .165, .075), (0, 0, -.02), sides=14, rows=3, cut=.5), 'cloth'); o = [((.128 if i % 2 == 0 else .060) * math.sin(math.pi * i / 5), (.128 if i % 2 == 0 else .060) * math.cos(math.pi * i / 5)) for i in range(10)][::-1]; c = np.array([[0, 0, .115]]); v = np.vstack([np.column_stack([o, np.full(10, .02)]), np.column_stack([np.array(o) * .95, np.full(10, .068)]), c])
    m.add(v, [(i, (i + 1) % 10, 10 + (i + 1) % 10, 10 + i) for i in range(10)] + [(10 + i, 10 + (i + 1) % 10, 20) for i in range(10)], 'star', .35, soft=.8)


def flag():
    m = Part('flag', rough=0, shade=.3); m.add(*rope([(0, -.03, 0), (0, .33, 0)], .020, 5, cap=0), 'beam'); m.add(*ball(.036, (0, .35, 0), sides=6, rows=4), 'brass', .3); P = []
    for t in np.linspace(0, 1, 5): w = .075 * (1 - .8 * t); P.append([(.015 + .23 * t, .245 - w, .02 * math.sin(t * 5)), (.015 + .23 * t, .245, .022 + .02 * math.sin(t * 5)), (.015 + .23 * t, .245 + w, .02 * math.sin(t * 5))])
    m.add(*sheet(np.array(P), around=False, flip=True), 'cloth')


# --- место -------------------------------------------------------------------
PAINT.update({'cobble': '#e3cdbb', 'rock': '#dd8a66', 'rocklight': '#eeaa7e', 'rockdark': '#b5644c', 'crag': '#c27561', 'craglight': '#e09c78', 'cragdark': '#93524a', 'water': '#5fb9cf', 'waterlight': '#a9e0ea', 'waterdark': '#3b93b4', 'foam': '#f4fcfd', 'tree': '#8cb14f', 'treelight': '#a9ca67', 'treedark': '#6b9040', 'post': '#b0744e', 'postlight': '#c98f64', 'cloud': '#fffaf5'})


def cobbles():
    """Камни мостовой: три плоских голыша, сцена раскладывает их сотнями и красит сама."""
    for i in range(3):
        m = Part(f'cobble{i}', rough=0, shade=0); rnd = np.random.RandomState(i + 20); n = 9; a = 2 * math.pi * (np.arange(n) + rnd.uniform(-.12, .12, n)) / n; r = rnd.uniform(.92, 1.06, n); rows = []
        for k, y in ((1.0, -.04), (.985, .012), (.84, .034), (0, .040)): rows.append(np.column_stack([np.cos(a) * r * k, np.full(n, y), -np.sin(a) * r * k]))
        m.add(*sheet(np.array(rows)), '#ffffff')


def rocks():
    """Скалы. rock это валуны переднего края, 2,5 в высоту: пласты друг на друге, между ними тёмная щель. cliff столбы каньона: плоский верх, отвесные стены с бороздами и уступами."""
    for i, (w, d, seed) in enumerate(((1.75, 1.55, 1), (2.15, 1.50, 5), (1.45, 1.45, 9))):
        m = Part(f'rock{i}', rough=0, shade=.8); m.view = (0, .4, .9); rnd = np.random.RandomState(seed); top = 2.5
        for h, k, parts in ((.52, .97, (3, 1, 2)), (.74, 1.04, (3, 1, 1)), (1.24, .99, (2, 1, 1))):
            v, f = brick((w * k, h + .04, d * k), (0, 0, 0), round=.13, parts=parts); t = v[:, 1] / h + .5
            for q, (x, y, z) in enumerate(v): out = 1 + .16 * noise.noise(Vector((x * 1.9 + seed * 3.7, top * 2, z * 1.9))) - .06 * max(0, .16 - abs(noise.noise(Vector((x * 3.1 + seed, top, z * 3.1))))) / .16; v[q] = (x * out, y + .05 * noise.noise(Vector((x * 1.4 + seed, 5, z * 1.4))), z * out)
            v, f = put((v, f), (rnd.uniform(-.09, .09), top - h / 2, rnd.uniform(-.03, .07)), turn(rnd.uniform(-1, 1), rnd.uniform(-7, 7), rnd.uniform(-1.6, 1.6))); up = step(.80, 1.02, t)[:, None] * (1 if top > 2.4 else .55)
            m.add(v, f, mix('cragdark', 'crag', step(-.05, .50, t)) * (1 - up) + lin('craglight') * up, soft=.45); top -= h
    for i, (seed, ledge) in enumerate(((2, 3.05), (6, 3.45), (11, 2.6))):
        m = Part(f'cliff{i}', rough=0, shade=0); m.view = (0, .4, .9); v, f = brick((1.0, 4.0, .7), (0, 2.0, 0), round=.13, parts=(7, 7, 2)); rnd = seed * 2.9; tone = np.empty(len(v))
        for k, (x, y, z) in enumerate(v):
            groove = abs(noise.noise(Vector((x * 5.2 + rnd, y * .22, z * 3 + 1)))); dip = max(0, .15 - groove) / .15; big = noise.noise(Vector((x * 1.8 + rnd, y * .3, z * 1.8))); up = 1 if y > ledge else 0; s_ = 1 + .13 * big - .07 * dip - .085 * up; v[k] = (x * s_, y + .05 * noise.noise(Vector((x * 3 + rnd, 0, z * 3))) * (y > 3.5), z * s_ + .05 * big); tone[k] = 1 - .30 * dip - .10 * (abs(y - ledge) < .3)
        y = v[:, 1]; top = step(3.80, 3.98, y)[:, None]; m.add(v, f, (mix('rockdark', 'rock', step(.4, 3.0, y)) * tone[:, None]) * (1 - top) + lin('rocklight') * top, soft=.55)


def fall():
    """Водопад 1,5 в ширину и 1,45 в высоту: струи рядом, как раскатанные колбаски. Внизу пена и заводь, вода в ней на нуле."""
    m = Part('fall', rough=0, shade=.35); m.view = None; n = 21; x = np.linspace(-.75, .75, n); tone = np.array([.9, .35, .7, .1, .55, 1, .3, .8, .15, .6, .95]); wave = np.abs(np.sin(np.linspace(0, math.pi * 10, n))) ** .6; rows, paint = [], []
    for y, z, wide in ((1.52, -1.15, .84), (1.50, -.30, .90), (1.40, .0, .94), (1.16, .10, .97), (.70, .16, 1.0), (.25, .21, 1.05), (-.06, .25, 1.08)):
        rows.append(np.column_stack([x * wide + .015 * math.sin(y * 7), y + .05 * wave, z + .085 * wave])); paint.append(mix('water', 'waterlight', np.clip(tone[np.round(np.linspace(0, 10, n)).astype(int)] * .75 + .35 * wave, 0, 1)))
    v, f = sheet(np.array(rows)[::-1], around=False); m.add(v, f, np.array(paint)[::-1].reshape(-1, 3), .2)
    rnd = np.random.RandomState(3)
    for a in np.linspace(-.78, .78, 8): r = rnd.uniform(.11, .19); m.add(*ball((r * 1.2, r, r), (a, .01, .33 + rnd.uniform(-.05, .09)), turn(-60), sides=8, rows=3, cut=.6), 'foam', .15)
    # Заводь: кольца волн расходятся от струй.
    ring = []; tint = []; sides = 26; w = 2 * math.pi * np.arange(sides) / sides
    for j, r in enumerate((.0, .5, .85, 1.25, 1.7, 2.2, 2.9)): ring.append(np.column_stack([np.cos(w) * r * 1.35, np.full(sides, .035 * (j % 2)), -np.sin(w) * r + .55])); tint.append(mix('water', 'waterlight', np.full(sides, .75 - .1 * j if j % 2 else .1)) if j < 5 else np.tile(lin('waterdark' if j == 6 else 'water'), (sides, 1)))
    v, f = sheet(np.array(ring)[::-1]); m.add(v, f, np.array(tint)[::-1].reshape(-1, 3), .12)


def greens():
    t = Part('tree', rough=.015, shade=.7); t.view = None; t.add(*rope([(0, -.05, 0), (.03, .35, 0), (0, .62, 0)], [.10, .075, .07], 6, cap=0), 'post')
    for x, y, z, r, c in ((0, 1.0, 0, .46, .6), (-.40, .80, .08, .34, .3), (.42, .84, .04, .36, .45), (.10, .74, .30, .30, .2), (-.14, 1.30, -.04, .30, .9)): v, f = ball((r, r * .86, r * .92), (x, y, z), turn(x * 90, y * 70), sides=9, rows=6); t.add(v, f, mix('treedark', 'treelight', np.clip(step(y - r, y + r, v[:, 1]) * .75 + c * .25, 0, 1)))
    b = Part('bush', rough=.012, shade=.7); b.view = None
    for x, y, z, r in ((0, .20, 0, .26), (-.27, .13, .06, .19), (.27, .14, .04, .20), (.08, .10, .20, .16)): v, f = ball((r, r * .88, r), (x, y, z), turn(x * 200, y * 100), sides=8, rows=5); b.add(v, f, mix('treedark', 'treelight', step(-.05, .42, v[:, 1])))


def fence():
    """Звено забора длиной 1,5: столбик слева и две перекладины."""
    m = Part('fence', rough=.008); m.view = None; m.add(*chip((.19, .66, .19), (0, .33, 0), turn(1, 4, -1), .045), 'post', soft=.5); m.add(*chip((.23, .08, .23), (0, .67, 0), turn(0, 4), .035), 'postlight', soft=.5)
    for y, r in ((.26, 1.2), (.49, -1.0)): m.add(*chip((1.42, .105, .085), (.75, y, 0), turn(0, 0, r), .03), 'postlight', soft=.5)


def cloud():
    m = Part('cloud', rough=.03, shade=.35); m.view = None
    for x, y, r in ((0, .30, .55), (-.62, .14, .42), (.62, .16, .44), (-1.08, .02, .26), (1.10, .03, .28), (.28, .52, .38)): m.add(*ball((r * 1.12, r * .78, r * .6), (x, y, 0), sides=11, rows=7), 'cloud')


if __name__ == '__main__':
    noise.seed_set(13)
    for make in (slab, lot, teeth, wagon, gate, cauldron, star, flag, cobbles, rocks, fall, greens, fence, cloud): make()
    finish('public/models/world.glb', view=(0, .629, .777))
