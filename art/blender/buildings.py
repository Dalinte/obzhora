"""Здания забегов 1–3: public/models/buildings.glb.

    blender -b --factory-startup -P art/blender/buildings.py

Каждое похоже на продукт, который даёт. Место: 1,15 в ширину, 0,95 в глубину, 1,35 в высоту, середина в нуле, перед смотрит на +Z.
Дверь, окна, ступени, навес и кусты общие: по ним сразу виден размер.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clay import *

PAINT.update({
    'wall': '#f6e6cd', 'wood': '#9a6343', 'door': '#c98b57', 'plank': '#bd8159', 'dark': '#6e4331', 'stone': '#d3c0b0', 'brick': '#c98b6d', 'mortar': '#a5664c',
    'red': '#d25b50', 'cream': '#fff1d8', 'roof': '#bd705a', 'bush': '#86ad45', 'grass': '#93b548', 'brass': '#e8b85c', 'flower': '#f9c2b8',
    'crust': '#bb763f', 'loaf': '#e2a25d', 'crumb': '#ffe0a6', 'meat': '#cf7270', 'cut': '#eb9a92', 'fat': '#fde3d4', 'bone': '#fff5e6',
    'cheese': '#ffd757', 'cheesetop': '#ffe88a', 'hole': '#eeb040', 'pit': '#c9801f', 'fish': '#70a8e0', 'scale': '#89bcee', 'belly': '#cfe6f6', 'fin': '#5c93d0', 'eye': '#fff9ec', 'pupil': '#3d2a20',
    'dome': '#f9efdf', 'soot': '#5a2616', 'snow': '#f8fcff', 'ice': '#c5e6f5', 'smoked': '#dd9f55', 'smoke': '#f1e9e0', 'milk': '#fffaf2', 'spot': '#7a5545', 'cap': '#74a9e2', 'tin': '#c3ccd4',
    'onion': '#dfa455', 'onionlight': '#f5cd84', 'shoot': '#93bb4c', 'sack': '#dec79c', 'sail': '#fff6e6',
    'glass': '#ffd75a', 'glasslow': '#ff9c22', 'fire': '#ffee7a', 'flame': '#ffae2e', 'ember': '#f0621f',
})


# --- общее -------------------------------------------------------------------
def door(m, x, z, w=.25, h=.37, y=.0, rot=None):
    o = lambda s: put(s, (x, y, z), rot)
    m.add(*o(plate(arch(w, h, 5), .03, round=.01)), 'door')
    for k in (-1, 1): m.add(*o(rope([(k * w * .17, .02, .031), (k * w * .17, h - .055, .031)], .009, 3, cap=0)), 'wood')
    r = w / 2 + .012; path = [(-r, 0, .018), (-r, h - w / 2, .018)] + [(-r * math.cos(a), h - w / 2 + r * math.sin(a), .018) for a in np.linspace(.6, math.pi - .6, 4)] + [(r, h - w / 2, .018), (r, 0, .018)]
    m.add(*o(rope(path, .031, 5, cap=1)), 'wood'); m.add(*o(ball(.022, (w * .27, h * .44, .044), sides=5, rows=3)), 'brass', .3)


def window(m, x, y, z, w=.165, h=.21, rot=None):
    o = lambda s: put(s, (x, y, z), rot); a = np.array(arch(w, h, 5)); v = np.column_stack([a, np.full(len(a), .012)]); v = np.vstack([v, [[0, h * .45, .012]]]); n = len(a)
    m.add(*o((v, [(j, (j + 1) % n, n) for j in range(n)])), mix('glasslow', 'glass', step(-.02, h * .75, v[:, 1])), material='glow')
    r = w / 2 + .008; path = [(0, -.008, .016), (-r, -.008, .016), (-r, h - w / 2, .016)] + [(-r * math.cos(b), h - w / 2 + r * math.sin(b), .016) for b in (.8, math.pi / 2, math.pi - .8)] + [(r, h - w / 2, .016), (r, -.008, .016), (0, -.008, .016)]
    m.add(*o(rope(path, .022, 4, cap=0)), 'wood')
    m.add(*o(rope([(0, 0, .016), (0, h, .016)], .009, 3, cap=0)), 'wood'); m.add(*o(rope([(-w / 2, h * .48, .016), (w / 2, h * .48, .016)], .009, 3, cap=0, up=(0, 1, 0))), 'wood')


def steps(m, x, z, w=.32):
    m.add(*chip((w, .055, .12), (x, .028, z + .055), turn(0, 2)), 'stone', soft=.4); m.add(*chip((w * .84, .06, .10), (x + .01, .078, z + .005), turn(0, -3)), 'stone', soft=.4)


def bush(m, x, z, size=.11, seed=0, paint='bush'):
    rnd = np.random.RandomState(seed)
    for dx, dy, dz, k in ((0, .55, 0, 1), (-.75, .35, .25, .78), (.7, .3, .3, .7)):
        m.add(*ball(size * k, (x + dx * size, dy * size, z + dz * size), turn(rnd.uniform(0, 90), rnd.uniform(0, 90)), sides=6, rows=4), lin(paint) * rnd.uniform(.88, 1.12))


def awning(m, x0, x1, y, z, out=.19, drop=.10, n=6, rot=None, at=(0, 0, 0)):
    """Полосатый навес: пухлые полосы ткани, край висит языками."""
    w = (x1 - x0) / n
    for i in range(n):
        x = x0 + w * (i + .5); path = [(x, y, z), (x, y - drop * .22, z + out * .5), (x, y - drop * .72, z + out * .92), (x, y - drop - .045, z + out)]
        m.add(*put(rope(path, w * .53, 6, up=(0, 1, .2), flat=.34, cap=0, tail=1), at, rot), 'red' if i % 2 == 0 else 'cream')


def cottage(m, w=.92, h=.46, d=.6, door_x=.09, windows=(-.29, .35), z=-.08, base='roof'):
    """Стены со светлым карнизом, дверь, два окна, ступени. Угощение кладём прямо на карниз. Возвращает плоскость фасада."""
    m.add(*brick((w, h, d), (0, h / 2, z), round=.05, parts=(3, 1, 1)), 'wall', soft=.5); front = z + d / 2 + .006
    if base: m.add(*chip((w + .035, .07, d + .03), (0, .034, z)), base, soft=.4)
    m.add(*brick((w + .06, .075, d + .05), (0, h - .01, z + .005), turn(0, 0, .5), round=.034), 'cream', soft=.6)
    door(m, door_x, front); steps(m, door_x, front + .045)
    for x in windows: window(m, x, .15, front)
    return front


def circle(r, n=16): return [(r * math.cos(a), r * math.sin(a)) for a in 2 * math.pi * np.arange(n) / n]


# Куда сцена ставит звезду второго уровня и флажок третьего.
BADGES = {
    'bakery': ((-.36, .635, .235), (.36, .86, -.10)), 'butcher': ((.39, .600, .275), (.44, .46, -.24)), 'cheesery': ((-.26, .58, .25), (.36, .69, -.20)), 'fishery': ((.13, .585, .27), (.13, .80, -.02)), 'oven': ((-.345, .46, .245), (-.14, .61, -.12)),
    'cellar': ((.0, .575, .345), (.26, .50, -.10)), 'smokehouse': ((-.02, .665, .20), (-.32, .78, -.10)), 'dairy': ((-.13, .69, .19), (-.13, .98, -.06)), 'onions': ((.0, .53, .275), (-.53, .22, .33)), 'mill': ((-.22, .42, .29), (.0, 1.0, -.065)),
}


# --- забег 1 -----------------------------------------------------------------
def bakery():
    m = Part('bakery', rough=.007); front = cottage(m, 1.0, .46, .62, .05, (-.33, .36), -.06); awning(m, -.12, .55, .50, front - .02, n=6)
    # Каравай лежит прямо на стенах: пухлый батон с тремя светлыми надрезами.
    y, z, R = .655, -.06, .31; x = np.linspace(-.34, .34, 6); v, f = rope([(a, y, z) for a in x], [.235, .285, R, R, .285, .235], 14, up=(0, 1, 0), flat=.86, cap=3)
    m.add(v, f, mix('loaf', 'crust', step(y - .02, y + .24, v[:, 1] - .10 * np.abs(v[:, 0]))))
    for x0 in (-.29, -.01, .27):
        path = []
        for t in np.linspace(-1, 1, 6): zz = t * .23; path.append((x0 + t * .095, y + R * .86 * math.sqrt(1 - (zz / R) ** 2) - .004 - .05 * max(0, abs(x0) - .2) * 4 * .2, z + zz))
        m.add(*rope(path, [.020, .046, .058, .058, .046, .020], 6, up=(0, 1, 0), flat=.5, cap=1), 'crumb')
    bush(m, -.45, .34, .085, 1); bush(m, .47, .32, .08, 2)


def butcher():
    m = Part('butcher', rough=.007); front = cottage(m, 1.0, .46, .62, .07, (-.32, .37), -.06, base='brick'); awning(m, -.10, .55, .50, front - .02, n=6)
    # Окорок лежит прямо на стенах, срезом к игроку, косточка торчит вверх справа.
    R, at = turn(0, 32, 7), (-.055, .71, -.03); o = lambda s: put(s, at, R)
    v, f = rope([(-.36, 0, 0), (-.22, .01, 0), (0, .01, 0), (.18, 0, 0), (.34, -.01, 0), (.44, 0, 0)], [.285, .310, .300, .232, .135, .085], 16, up=(0, 1, 0), cap=0, tail=1); m.add(*o((v, f)), mix('meat', 'cut', .45 * step(.02, .30, v[:, 1])))
    face = turn(0, -90); m.add(*o(put(plate(circle(.300, 18), .075, round=.035), (-.315, 0, 0), face)), 'fat'); m.add(*o(put(plate(circle(.236, 18), .02, round=.012, fat=.012), (-.382, 0, 0), face)), 'cut'); m.add(*o(ball((.022, .066, .066), (-.412, 0, 0), sides=9, rows=5)), 'bone')
    m.add(*o(rope([(.42, 0, 0), (.50, .03, 0), (.57, .06, 0)], [.05, .046, .053], 7, cap=0, tail=1)), 'bone')
    for dy, dz in ((.075, .035), (.035, -.055)): m.add(*o(ball((.07, .068, .068), (.60, .03 + dy, dz), sides=8, rows=6)), 'bone')
    bush(m, -.45, .34, .085, 3); bush(m, .47, .32, .08, 4)


def cheesery():
    m = Part('cheesery', rough=.006); h = .70; outline = rounded([(-.565, -.20), (.50, -.27), (.56, .06), (.46, .37)], .075, 2)
    v, f = plate(outline, h, round=.045, rot=turn(-90)); m.add(v, f, mix('cheese', 'cheesetop', step(h - .05, h, v[:, 1])), soft=.35)
    side = turn(0, -3.8); wall = lambda x: .20 + (.07 / 1.065) * (x + .565) + .004
    for x, y, r in ((-.41, .45, .080), (-.17, .54, .055), (.10, .55, .095), (.42, .56, .06), (.0, .39, .045), (-.45, .20, .05)):
        d = dent(r, (x, y, wall(x)), side, sides=12); m.add(d[0], d[1], mix('hole', 'pit', np.linspace(0, 1, len(d[0]))), nor=d[2])
    for x, z, r in ((.02, .06, .10), (.33, -.16, .085), (.30, .12, .055), (-.26, .12, .05)):
        d = dent(r, (x, h + .001, z), turn(-90), sides=12); m.add(d[0], d[1], mix('hole', 'pit', np.linspace(0, 1, len(d[0]))), nor=d[2])
    front = .335; m.add(*brick((.56, .40, .12), (.245, .20, front - .055), round=.035, parts=(2, 1, 1)), 'wall', soft=.5); awning(m, -.045, .535, .455, front - .02, out=.14, drop=.085, n=6)
    door(m, .17, front); steps(m, .17, front + .035, .28); window(m, .41, .14, front, .14, .18); window(m, -.245, .13, wall(-.245), rot=side); bush(m, -.47, .33, .08, 5); bush(m, .50, .40, .06, 6)


# --- забег 2 -----------------------------------------------------------------
def fishery():
    m = Part('fishery', rough=.007); yc = .415
    x = np.array([-.47, -.38, -.24, -.05, .13, .28, .40]); r = np.array([.085, .165, .235, .272, .235, .155, .085]); path = [(a, yc + .03 * math.cos(a * 3), 0) for a in x]
    v, f = rope(path, r, 16, up=(0, 1, 0), flat=1.26, cap=2, tail=1); m.add(v, f, mix('belly', 'fish', step(yc - .30, yc - .10, v[:, 1])))
    # Губы, глаз, жабры.
    m.add(*ball((.045, .04, .085), (-.525, yc + .055, 0), sides=8, rows=5), 'fin'); m.add(*ball((.04, .035, .07), (-.505, yc - .035, 0), sides=8, rows=5), 'fin')
    m.add(*ball((.085, .092, .05), (-.285, yc + .125, .178), turn(-16, -12), sides=14, rows=4, cut=.6), 'eye', .3); m.add(*ball((.05, .056, .03), (-.297, yc + .13, .218), turn(-16, -12), sides=11, rows=3, cut=.6), 'pupil', .6); m.add(*ball((.014, .014, .008), (-.312, yc + .152, .246), turn(-16, -12), sides=6, rows=2, cut=.5), 'snow')
    m.add(*rope([(-.49, yc - .012, .075), (-.42, yc - .035, .15), (-.35, yc - .03, .20)], [.012, .016, .012], 4, up=(0, 1, 0), cap=1), 'dark')
    skin = lambda a, q, up=0: (a, yc + .03 * math.cos(a * 3) + (np.interp(a, x, r) * 1.26 + up) * math.sin(q * RAD), (np.interp(a, x, r) + up) * math.cos(q * RAD))
    m.add(*rope([skin(-.17 - .03 * math.cos(q * RAD), q, .004) for q in (82, 58, 34, 10, -14)], [.012, .022, .024, .022, .012], 4, up=(1, 0, 0), cap=0), 'fin')
    # Чешуя рядами, как черепица.
    for row, q in enumerate((74, 50, 26, 2)):
        for k in range(3 if row < 3 else 1):
            a = -.055 + k * .125 + (row % 2) * .062 + (.16 if row == 3 else 0)
            if a > .34: continue
            p = np.array(skin(a, q, -.004)); n = unit(np.array([.10, math.sin(q * RAD) / 1.26, math.cos(q * RAD)])); m.add(*ball((.076, .076, .030), p, aim(n, 0), sides=8, rows=2, cut=.5), 'scale' if (k + row) % 2 else 'fish')
    fin = plate(rounded([(-.16, -.03), (.16, -.03), (.235, .10), (.11, .205), (-.03, .15)], .05, 2), .055, round=.02, at=(-.02, yc + .33, -.027), back=True); m.add(*fin, 'fin', soft=.6)
    tail = plate(rounded([(-.02, -.05), (.10, -.19), (.17, -.15), (.115, .0), (.18, .15), (.09, .22), (-.02, .05)], .045, 2), .07, round=.025, at=(.405, yc + .02, -.035), back=True); m.add(*tail, 'fin', soft=.6)
    # Дверь в боку, лавка, спасательный круг.
    m.add(*plate(arch(.34, .43, 6), .22, round=.03, at=(.0, 0, .125)), 'plank', soft=.6); door(m, .0, .345, .23, .345); m.add(*chip((.44, .06, .09), (0, .055, .42)), 'plank', soft=.4)
    for k in (-1, 1): m.add(*chip((.06, .12, .10), (k * .20, .06, .42)), 'wood', soft=.4)
    v, f = hoop(.088, .038, 6, 16, (.32, .205, .245), turn(-10, 16)); band = np.repeat(np.array([(i % 4) < 2 for i in range(17)], float), 6); m.add(v, f, mix('cream', 'red', band))
    for a in (-.36, .26): m.add(*rope([(a, 0, .19), (a, .15, .17)], .032, 6, cap=0, tail=1), 'wood')
    bush(m, -.47, .10, .07, 7)


def oven():
    m = Part('oven', rough=.008); m.add(*lathe([(.525, 0), (.53, .14), (.505, .30), (.44, .45), (.33, .56), (.18, .63), (0, .65)], 20, (0, 0, -.11), squash=.80, lump=.02), 'dome')
    m.add(*lathe([(.128, .42), (.122, .62), (.112, .80)], 8, (.27, 0, -.16)), 'brick', soft=.7); m.add(*lathe([(.105, .78), (.150, .79), (.155, .845), (.140, .875), (.078, .875), (.072, .83)], 9, (.27, 0, -.16)), 'cream', soft=.7)
    for y, r in ((.55, .127), (.65, .122), (.74, .117)): m.add(*hoop(r, .009, 3, 8, (.27, y, -.16), turn(-90, 22)), 'mortar')
    # Зев: тёмная глубина, огонь слоями, вокруг свод из кирпичей.
    z = .335; m.add(*plate(arch(.56, .52, 6), .20, round=.02, at=(0, .10, z - .19)), 'mortar', soft=.5); m.add(*plate(arch(.42, .385, 7), .004, round=.001, at=(0, .15, z + .012)), 'soot')
    half = lambda w, h: [(w * math.cos(a), h * math.sin(a)) for a in np.linspace(0, math.pi, 9)]
    for w, h, paint, dz in ((.20, .31, 'ember', .02), (.172, .245, 'flame', .026), (.125, .165, 'fire', .032)):
        v = np.array([(0, .012, 0)] + [(x, y, 0) for x, y in half(w, h)]) + (0, .155, z + dz); m.add(v, [(0, j, j + 1) for j in range(1, 9)], paint, material='glow')
    for i in range(7):
        a = math.pi * (i + .5) / 7; m.add(*chip((.118, .10, .12), (-.268 * math.cos(a), .325 + .268 * math.sin(a), z), turn(0, 0, 90 - a / RAD), .022), lin('brick') * (1.0 if i % 2 else .88), soft=.4)
    for k in (-1, 1): m.add(*chip((.105, .18, .12), (k * .265, .22, z), turn(0, 0, k * 1.5), .022), 'brick', soft=.4)
    m.add(*chip((.68, .11, .16), (0, .085, z + .0), None, .025), 'brick', soft=.4); steps(m, .0, z + .03, .30); bush(m, -.43, .30, .10, 8); bush(m, .47, .29, .085, 9)
    # Дым: завиток пластилина над трубой.
    m.add(*rope(curve([(.27, .85, -.16), (.235, .94, -.15), (.31, 1.01, -.14), (.26, 1.09, -.13), (.31, 1.14, -.12)], 8), [.042, .058, .066, .066, .060, .052, .042, .028], 6, cap=0, tail=1), 'smoke')


def cellar():
    m = Part('cellar', rough=.012); v, f = lathe([(.555, 0), (.56, .10), (.525, .25), (.44, .41), (.30, .53), (.15, .59), (0, .605)], 18, (0, 0, -.06), squash=.80, lump=.035, seed=2); m.add(v, f, mix('bush', 'grass', step(.1, .5, v[:, 1])))
    # Круглая дверь в каменном кольце, сверху снег и сосульки.
    y, z, tilt = .265, .355, turn(-7); o = lambda s: put(s, (0, y, z), tilt); m.add(*o(plate(circle(.27, 14), .12, round=.03, at=(0, 0, -.11))), 'stone', soft=.5); m.add(*o(plate(circle(.185, 16), .02, round=.008, at=(0, 0, .015))), 'door')
    for a in (-.062, .062): c = math.sqrt(.18 ** 2 - a * a); m.add(*o(rope([(a, -c, .036), (a, c, .036)], .009, 3, cap=0)), 'wood')
    m.add(*o(hoop(.215, .046, 6, 14, (0, 0, .015))), 'stone'); m.add(*o(ball(.024, (.10, -.01, .045), sides=5, rows=3)), 'brass', .3)
    top = [(.262 * math.cos(a), .262 * math.sin(a), .02) for a in np.linspace(math.pi * .93, math.pi * .07, 9)]; m.add(*o(rope(top, [.035, .052, .062, .07, .074, .07, .062, .052, .035], 7, cap=2)), 'snow')
    for a, long in ((-.19, .11), (-.105, .17), (-.015, .13), (.075, .19), (.165, .12)):
        t = .235 * math.sqrt(1 - (a / .262) ** 2); m.add(*o(lathe([(0, -long), (.016, -long * .6), (.034, 0), (.02, .03)], 6, (a, t, .055))), mix('ice', 'snow', np.repeat([0, .2, .8, 1], 6)), .4)
    steps(m, 0, z + .005, .30)
    for a, b, s, k in ((-.30, .40, .075, 1), (.33, .36, .07, 2), (.05, .585, .07, 3), (-.13, .555, .05, 4)): m.add(*ball(s, (a, b, .02 + .05 * k % .1), sides=7, rows=5), 'bush')
    for a, b, c in ((-.37, .27, .20), (.40, .26, .17)):
        for j in range(5): q = 2 * math.pi * j / 5; m.add(*ball((.024, .024, .014), (a + .027 * math.cos(q), b + .027 * math.sin(q), c + .02), sides=5, rows=2, cut=.5), 'flower')
        m.add(*ball(.016, (a, b, c + .032), sides=5, rows=2, cut=.5), 'cheese')
    bush(m, -.46, .28, .085, 10); bush(m, .47, .27, .075, 11)


def smokehouse():
    """Широкий дощатый сарай: крыша скатом к игроку, под ней на жерди три копчёные рыбы, справа труба с дымом."""
    m = Part('smokehouse', rough=.007); w, h, d, z = 1.0, .52, .54, -.10; front = z + d / 2; m.add(*brick((w - .05, h, d), (0, h / 2, z), round=.03), 'dark', soft=.5)
    for i in range(8): x = (i - 3.5) * .125; m.add(*chip((.122, h - .012 * (i % 2), .05), (x, h / 2, front - .005), turn(0, 0, (-1) ** i * .6), .016), lin('plank') * (1 + .10 * ((i * 7) % 3 - 1)), soft=.4)
    for k in (-1, 1): m.add(*chip((.05, h, d), (k * (w / 2 - .005), h / 2, z), None, .016), 'plank', soft=.4); m.add(*plate([(-.26, 0), (.26, 0), (0, .17)], .05, round=.01, at=(k * .47, h - .01, z), rot=turn(0, 90 * k)), 'plank', soft=.5)
    for k in (-1, 1): m.add(*brick((1.10, .075, .43), (0, h + .115, z + k * .185), turn(k * 32), round=.03), 'roof', soft=.5)
    for x in (-.36, 0, .36): m.add(*put(rope([(x, .045, -.19), (x, .045, .20)], .018, 4, cap=0), (0, h + .115, z + .185), turn(32)), 'brick')
    m.add(*rope([(-.53, h + .245, z), (.53, h + .245, z)], .040, 6, up=(0, 1, 0), cap=1), 'brick')
    m.add(*lathe([(.085, .60), (.080, .90)], 7, (.33, 0, z - .10)), 'dark'); m.add(*lathe([(.065, .88), (.10, .89), (.10, .94), (.055, .945)], 8, (.33, 0, z - .10)), 'stone', soft=.7)
    for x, y, r in ((.33, .985, .085), (.24, 1.02, .085), (.37, 1.06, .09), (.27, 1.085, .07)): m.add(*ball(r, (x, y, z - .09), sides=9, rows=6), 'smoke')
    # Три копчёные рыбы на жерди справа от двери.
    m.add(*rope([(-.09, .445, front + .105), (.50, .445, front + .105)], .022, 5, up=(0, 1, 0), cap=1), 'wood')
    for x, tip in ((.0, 4), (.205, -3), (.41, -5)):
        o = lambda s: put(s, (x, .435, front + .11), turn(4, 0, tip), 1.12); v, f = rope([(0, -.055, 0), (0, -.11, .004), (0, -.19, .008), (0, -.28, .006)], [.026, .060, .076, .044], 8, up=(0, 0, 1), flat=.62, cap=0, tail=1); m.add(*o((v, f)), mix('crust', 'smoked', step(-.27, -.12, v[:, 1])), .25)
        m.add(*o(plate([(-.02, -.065), (.02, -.065), (.055, .012), (0, -.012), (-.055, .012)], .024, round=.008, at=(0, 0, -.012), back=True)), 'crust', soft=.6); m.add(*o(ball(.014, (0, -.27, .044), sides=5, rows=2, cut=.5)), 'pupil')
    door(m, -.28, front + .025, .23, .345); steps(m, -.28, front + .07, .29); bush(m, -.45, .29, .085, 12); bush(m, .47, .29, .080, 13)


# --- забег 3 -----------------------------------------------------------------
def dairy():
    """Пузатая бутыль молока с голубой крышкой. Пятна разные и вразбежку: два одинаковых рядом смотрят глазницами."""
    m = Part('dairy', rough=.006); x, z = -.13, -.06; H, R = [0, .05, .40, .50, .62, .72], [.385, .425, .425, .385, .255, .19]; o = lambda s: put(s, (x, 0, z)); m.add(*o(lathe([(.385, 0), (.425, .05), (.425, .40), (.385, .50), (.255, .62), (.19, .72), (.18, .86)], 20)), 'milk', .15)
    m.add(*o(lathe([(.19, .835), (.235, .85), (.245, .90), (.215, .935), (.12, .985), (0, 1.0)], 14)), 'cap'); m.add(*o(hoop(.188, .026, 5, 14, (0, .81, 0), turn(-90))), 'cream')
    for q, y, w, h, s in ((-22, .515, .20, .085, 1), (64, .33, .10, .13, 3), (30, .60, .055, .045, 4), (-74, .30, .08, .10, 2)):
        P = []; k = 12
        for ring in (1, .8, 0):
            row = []
            for j in range(k):
                a = 2 * math.pi * j / k; b = ring * (1 + .16 * math.sin(a * 3 + s)); yy = y + h * b * math.sin(a); r = np.interp(yy, H, R) + (.010 if ring < 1 else -.004); t = q * RAD + w * b * math.cos(a) / .425; row.append((r * math.sin(t), yy, r * math.cos(t)))
            P.append(row)
        m.add(*o(sheet(np.array(P))), 'spot')
    door(m, x + .02, z + .41, .245, .345); steps(m, x + .02, z + .425, .30)
    for q in (-42, 43): a = q * RAD; window(m, x + .418 * math.sin(a), .12, z + .418 * math.cos(a), .14, .18, rot=turn(0, q))
    # Бидон.
    b = (.405, 0, .18); m.add(*lathe([(.125, 0), (.138, .04), (.138, .20), (.078, .275), (.078, .31)], 12, b), 'tin', .35); m.add(*lathe([(.072, .30), (.102, .305), (.102, .34), (.05, .365), (0, .37)], 10, b), 'tin', .35)
    for k in (-1, 1): m.add(*hoop(.043, .014, 4, 8, (b[0] + k * .122, .215, b[2]), turn(0, 0)), 'tin', .3)
    bush(m, .44, -.14, .10, 14); bush(m, -.455, .31, .08, 15)


def onions():
    m = Part('onions', rough=.006)
    for x, z, r, sides, seed in ((0, -.08, .355, 16, 0), (-.365, .06, .212, 12, 1), (.365, .05, .225, 12, 2)):
        prof = [(.35, 0), (.80, .10), (1.0, .42), (.96, .78), (.70, 1.12), (.36, 1.36), (.20, 1.52), (.17, 1.66)]; v, f = lathe([(a * r, b * r) for a, b in prof], sides, (x, 0, z)); stripe = np.tile(np.arange(sides) % 2, len(prof)); m.add(v, f, mix('onion', 'onionlight', .65 * stripe + .25 * step(r * .3, r * 1.4, v[:, 1])), .15)
        for k in range(3):
            a = 2 * math.pi * (k / 3 + seed * .13) + .5; up = r * 1.58; long = r * (1.02 if r > .3 else 1.45); q = np.array([math.cos(a), 0, math.sin(a)]); m.add(*leaf([(x, up, z), np.array((x, up + long * .5, z)) + q * long * .16, np.array((x, up + long * .92, z)) + q * long * .48], r * .20, up=-q, rows=4, thick=.02), 'shoot')
    door(m, 0, .262, .23, .34); steps(m, 0, .30, .27)
    # Забор: толстые столбики и две перекладины по бокам от двери.
    for k in (-1, 1):
        for x in (.245, .52): m.add(*chip((.062, .24, .055), (k * x, .12, .335), turn(0, 0, k * 2), .018), 'plank', soft=.4)
        for y in (.085, .17): m.add(*chip((.34, .042, .032), (k * .385, y, .35), turn(0, 0, k * 1.5), .012), 'door', soft=.4)


def mill():
    """Башня сужается к небольшой острой крыше, впереди четыре больших крыла."""
    m = Part('mill', rough=.007); z = -.065; m.add(*lathe([(.405, 0), (.41, .06), (.335, .36), (.265, .68)], 18, (0, 0, z), lump=.015), 'wall'); m.add(*lathe([(.425, 0), (.43, .07), (.395, .085)], 18, (0, 0, z)), 'brick', soft=.6)
    m.add(*lathe([(.24, .65), (.315, .655), (.32, .70), (.21, .81), (.10, .925), (0, .985)], 16, (0, 0, z)), 'red'); m.add(*ball(.040, (0, .99, z), sides=7, rows=5), 'brass', .3)
    door(m, 0, z + .385, .23, .33); steps(m, 0, z + .42, .29)
    for q, y in ((-46, .20), (46, .20)): a = q * RAD; window(m, .368 * math.sin(a), y, z + .368 * math.cos(a), .14, .18, rot=turn(-12, q))
    # Мешки муки у двери.
    for x, y, k in ((.45, .19, 1.0), (.37, .30, .82)): m.add(*put(ball((.105, .125, .095), (0, .115, 0), sides=9, rows=6), (x, 0, y), None, k), 'sack'); m.add(*put(rope([(0, .215, 0), (.005, .255, 0), (.01, .30, .005)], [.045, .032, .06], 6, cap=0, tail=1), (x, 0, y), None, k), 'sack'); m.add(*put(hoop(.038, .013, 4, 8, (.005, .25, 0), turn(-90)), (x, 0, y), None, k), 'plank')
    bush(m, -.44, .27, .09, 16)
    # Крылья отдельно: их вертит сцена вокруг Z.
    s = Part('sails', (0, .665, z + .375), 'mill', rough=.005); s.add(*ball((.062, .062, .055), (0, 0, .02), sides=8, rows=5), 'brass', .3)
    for k in range(4):
        R = turn(0, 0, 45 + 90 * k); s.add(*put(rope([(0, .03, 0), (0, .53, 0)], .023, 5, cap=0, tail=1), (0, 0, 0), R), 'wood'); s.add(*put(plate(rounded([(.012, .13), (.175, .13), (.175, .52), (.012, .52)], .03, 2), .028, round=.01, back=True, at=(0, 0, -.012)), (0, 0, 0), R), 'sail', soft=.6)
        for y in (.225, .325, .425): s.add(*put(rope([(0, y, .018), (.18, y, .018)], .010, 3, cap=0, up=(0, 1, 0)), (0, 0, 0), R), 'plank')


if __name__ == '__main__':
    noise.seed_set(11)
    for make in (bakery, butcher, cheesery, fishery, oven, cellar, smokehouse, dairy, onions, mill): make()
    for name, (star, flag) in BADGES.items(): Part(name + '-star', star, name); Part(name + '-flag', flag, name)
    finish('public/models/buildings.glb', view=(0, .629, .777))
