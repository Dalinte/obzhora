"""Дикие продукты: public/models/wild.glb.

    blender -b --factory-startup -P art/blender/wild.py

Растут сзади на квартале, за зданием. Камера смотрит сверху, поэтому здание закрывает всё ниже 0,7: узнаваемое лежит выше и по бокам.
Место: 1,5 в ширину, 0,8 в глубину, 1,2 в высоту.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from clay import *

PAINT.update({
    'leaf': '#83b344', 'leaflight': '#a9d060', 'leafdark': '#5f9034', 'core': '#71a03c', 'bark': '#8a5a3e', 'apple': '#e2453a', 'applelight': '#f47a63', 'stalk': '#6e4a30',
    'cap': '#b57f62', 'capdark': '#94604a', 'stem': '#fbeed6', 'gill': '#ecd0a4', 'moss': '#86b042',
    'honey': '#f8c23c', 'honeylight': '#ffdc74', 'coil': '#e39a24', 'drip': '#ffb21e', 'lair': '#5d3115', 'bee': '#ffd23c', 'stripe': '#4a2d1c', 'wing': '#f7fbff',
    'soil': '#8f5f43', 'soillight': '#a87553', 'potato': '#e2b56c', 'potatolight': '#f2cf90', 'eye': '#b98346',
    'berry': '#e5383a', 'berrylight': '#f4695a', 'seed': '#ffdf7a', 'petal': '#fffaf0',
})


def tuft(m, x, z, size=.10, seed=0, paint='moss', y=0, count=3):
    rnd = np.random.RandomState(seed)
    for dx, dy, dz, k in ((0, .5, 0, 1), (-.8, .3, .25, .75), (.75, .28, .3, .7))[:count]:
        m.add(*ball(size * k, (x + dx * size, y + dy * size, z + dz * size), turn(rnd.uniform(0, 90), rnd.uniform(0, 90)), sides=6, rows=4), lin(paint) * rnd.uniform(.88, 1.12))


def foliage(m, center, radii, count, size, seed, front=-.1, paint=('leaf', 'leaflight')):
    """Крона из пухлых овальных листьев: лежат черепицей на шаре, кончиками вниз и наружу."""
    rnd = np.random.RandomState(seed); golden = math.pi * (3 - math.sqrt(5)); c = np.array(center, float); radii = np.array(radii, float)
    for i in range(count):
        y = 1 - 2 * (i + .5) / count; r = math.sqrt(1 - y * y); n = np.array([math.cos(golden * i + seed) * r, y, math.sin(golden * i + seed) * r])
        if n[2] < front or y < -.7: continue
        way = np.array([n[0] * .8 + rnd.uniform(-.5, .5), -1.0, n[2] * .5]); down = unit(way - n * way.dot(n)); z = unit(n - down * .38); side = np.cross(down, z); k = size * rnd.uniform(.88, 1.15)
        m.add(*ball((k * .60, k, k * .34), c + n * radii * .93, np.stack([side, np.cross(z, side), z], 1), sides=7, rows=2, cut=.5), mix(*paint, np.clip(.30 + .55 * n[1] + rnd.uniform(-.2, .2), 0, 1)))


def apple():
    m = Part('apple', rough=.008)
    m.add(*rope([(.0, -.02, .02), (.0, .14, .01), (.02, .30, 0), (.0, .48, -.02)], [.135, .085, .075, .085], 7, up=(0, 0, 1), cap=0), 'bark')
    for q in (-1, 1): m.add(*rope([(0, .28, 0), (q * .10, .42, .04), (q * .24, .55, .08)], [.05, .048, .036], 5, up=(0, 0, 1), cap=0), 'bark')
    for x, y, z, r in ((0, .80, -.05, .33), (-.27, .68, -.02, .24), (.28, .69, -.02, .24)): m.add(*ball((r * 1.05, r * .92, r * .86), (x, y, z), sides=8, rows=5), 'core')
    foliage(m, (0, .82, -.05), (.37, .32, .31), 19, .17, 1); foliage(m, (-.30, .68, -.02), (.26, .23, .24), 11, .155, 2); foliage(m, (.31, .69, -.02), (.26, .23, .24), 12, .15, 3)
    # Яблоки крупные и все в верхней половине: снизу их закроет здание.
    for x, y, z, r in ((.02, .92, .265, .112), (-.33, .79, .22, .105), (.345, .83, .20, .10), (-.17, 1.04, .12, .085), (.20, .70, .29, .095)):
        v, f = lathe([(.02, -.92), (.62, -.80), (.98, -.12), (.90, .46), (.45, .80), (.0, .62)], 9); v = v * r; m.add(v + (x, y, z), f, mix('apple', 'applelight', step(-.02, .9 * r, v[:, 1] - v[:, 0] * .5)), .3)
        m.add(*rope([(x, y + r * .62, z), (x + .01, y + r * 1.15, z)], .014, 3, cap=0, tail=1), 'stalk'); m.add(*put(petal(.085, .034, puff=.01), (x + .01, y + r * .95, z + .01), turn(-30, 0, -62)), 'leaflight')


def mushroom():
    m = Part('mushroom', rough=.007)
    for x, z, h, r, lean, k in ((.02, -.08, .74, .365, 0, 0), (-.41, .04, .52, .285, 8, 1), (.44, .06, .42, .235, -9, 2)):
        R = turn(0, 0, lean); o = lambda s: put(s, (x, 0, z), R); m.add(*o(rope([(0, -.02, 0), (0, h * .35, 0), (0, h * .72, 0), (0, h, 0)], [r * .46, r * .42, r * .38, r * .40], 9, up=(0, 0, 1), cap=0), ), 'stem')
        prof = [(.30, -.02), (.80, -.10), (1.0, .02), (.985, .20), (.84, .46), (.55, .68), (.24, .78), (0, .80)]; v, f = lathe([(a * r, h + b * r * 1.02) for a, b in prof], 14, lump=.025, seed=k); t = np.repeat([.0, .0, .55, .9, 1, .85, .7, .65], 14)
        c = mix('capdark', 'cap', t); c[:28] = lin('gill'); m.add(*o((v, f)), c)
    for i, (x, z, s) in enumerate(((-.19, .16, .085), (.19, .18, .08), (-.56, .16, .07), (.57, .14, .065), (.02, .22, .07))): tuft(m, x, z, s, i)


def bee(m, x, y, z, size=.07, tilt=0):
    R = turn(0, -28, tilt); o = lambda s: put(s, (x, y, z), R); v, f = rope([(a * size, 0, 0) for a in (-.75, -.25, .25, .75)], [size * .62, size * .82, size * .80, size * .55], 7, up=(0, 1, 0), cap=1); m.add(*o((v, f)), mix('bee', 'stripe', np.repeat([0, 0, 1, 0, 1, 1], 7)))
    for k in (-1, 1): m.add(*o(put(ball((size * .40, size * .70, size * .12), sides=6, rows=3), (0, size * 1.15, k * size * .40), turn(k * 24))), 'wing')


def honey():
    m = Part('honey', rough=.006); z = -.03; coils = [(.335, .02), (.385, .16), (.385, .31), (.35, .46), (.285, .60), (.20, .73), (.115, .84)]; prof = [(.30, 0)]
    # Улей из жгутов: каждый виток валиком, между витками глубокая складка.
    for i, (r, y) in enumerate(coils): prof += [(r, y + .035), (r * 1.0, y + .095)] + ([((r + coils[i + 1][0]) / 2 - .045, coils[i + 1][1] - .012)] if i < 6 else [(.05, y + .16), (0, y + .165)])
    lift = .18; v, f = lathe([(r, y + lift) for r, y in prof], 13, (0, 0, z), squash=.90, lump=.012); deep = np.array([0] + [k for i in range(7) for k in ((1, 1, 0) if i < 6 else (1, 1, 1, 1))], float); m.add(v, f, mix('coil', 'honey', np.repeat(deep, 13)) * (.92 + .16 * step(lift, 1.05, v[:, 1]))[:, None])
    # Лаз в верхней половине, из него тянется капля мёда.
    y, front, tilt = .62, z + .332, turn(-12); o = lambda s: put(s, (0, y, front), tilt); m.add(*o(ball((.088, .098, .03), sides=12, rows=3, cut=.5)), 'lair'); m.add(*o(hoop(.105, .034, 5, 11, flat=.9)), 'honeylight', .4)
    m.add(*rope([(.03, y - .09, front + .035), (.035, y - .17, front + .055), (.035, y - .25, front + .062), (.035, y - .315, front + .055)], [.032, .036, .034, .050], 7, up=(0, 0, 1), cap=1, tail=2), 'drip', .7); m.add(*rope([(-.045, y - .10, front + .03), (-.05, y - .16, front + .045)], [.026, .034], 6, up=(0, 0, 1), cap=1, tail=2), 'drip', .7)
    m.add(*lathe([(.37, 0), (.38, .06), (.32, .17), (.29, .20)], 9, (0, 0, z), lump=.03), 'bark'); bee(m, -.47, .93, .10, .085, 14); bee(m, .45, .66, .16, .078, -10)
    for x, yy, a in ((.30, .20, -35), (.38, .16, -62), (-.34, .18, 48)): m.add(*put(petal(.27, .10, bend=.2, puff=.03), (x, yy, .10), turn(-18, 0, a)), 'leaf')
    for i, (x, zz, s) in enumerate(((-.45, .12, .09), (.48, .10, .085))): tuft(m, x, zz, s, i + 5, count=2)


def potato():
    m = Part('potato', rough=.010); v, f = lathe([(.70, 0), (.69, .06), (.58, .19), (.38, .31), (.16, .37), (0, .38)], 16, (0, 0, -.03), squash=.56, lump=.05, seed=1); m.add(v, f, mix('soil', 'soillight', step(.05, .38, v[:, 1])))
    for i, (x, y, z, s) in enumerate(((-.56, .07, .22, .075), (-.18, .10, .30, .08), (.24, .09, .30, .075), (.58, .07, .20, .07))): m.add(*ball((s * 1.2, s, s), (x, y, z), turn(i * 40, i * 70), sides=6, rows=4), 'soillight' if i % 2 else 'soil')
    # Клубни горкой, верхние два лежат выше крыши здания.
    for x, y, z, r, a in ((-.42, .40, .10, .170, 12), (-.02, .57, .08, .185, -8), (.40, .42, .09, .165, -16), (.20, .30, .25, .13, 20), (-.24, .25, .27, .125, -18)):
        R = turn(0, 0, a); v, f = ball((r * 1.22, r * .96, r * .92), sides=10, rows=7); m.add(*put((v, f), (x, y, z), R), mix('potato', 'potatolight', step(-.3 * r, r, v[:, 1])))
        for dx, dy in ((-.45, .30), (.30, .52), (.52, -.10)): n = unit(np.array([dx, dy, math.sqrt(max(.05, 1 - dx * dx - dy * dy))])); m.add(*put(ball((r * .10, r * .07, r * .05), n * (r * 1.20, r * .945, r * .905), aim(n, 0), sides=5, rows=1, cut=.5), (x, y, z), R), 'eye')
    # Ботва торчит выше всех.
    for x, z, lean, h, k in ((-.20, -.14, -30, .62, 0), (-.05, -.16, -6, .74, 1), (.16, -.15, 20, .68, 2), (.30, -.12, 46, .50, 3), (-.36, -.10, -56, .46, 4)):
        a = lean * RAD; b = np.array((x, .34, z)); tip = b + (math.sin(a) * h, math.cos(a) * h, .10); mid = b + (math.sin(a) * h * .40, math.cos(a) * h * .62, .02); m.add(*leaf([b, mid, tip], .125, up=(0, .25, 1), rows=4, thick=.028), mix('leaf', 'leaflight', np.repeat(np.linspace(0, .9, 5), 7)))


def strawberry(m, x, y, z, r, tilt=0, spin=0):
    R = turn(-8, spin, tilt); o = lambda s: put(s, (x, y, z), R); v, f = lathe([(0, -1.30), (.34, -1.12), (.74, -.62), (.98, -.02), (.86, .42), (.45, .60)], 9); v = v * r; m.add(*o((v, f)), mix('berry', 'berrylight', step(-.2 * r, .7 * r, v[:, 1] - v[:, 0] * .4)), .35)
    for i, (q, h) in enumerate(((-34, -.70), (4, -.86), (38, -.62), (-20, -.26), (20, -.30), (54, -.12), (-48, .02), (0, .14))):
        w = np.interp(h, [-1.12, -.62, -.02, .42], [.34, .74, .98, .86]); n = unit(np.array([math.sin(q * RAD), -.30 if h < -.3 else .15, math.cos(q * RAD)])); m.add(*o(put(ball((r * .062, r * .095, r * .04), (w * r * math.sin(q * RAD), h * r, w * r * math.cos(q * RAD)), aim(n, 0), sides=4, rows=1, cut=.5), (0, 0, 0))), 'seed')
    for i in range(4): a = (-100, -35, 35, 100)[i]; m.add(*o(put(petal(r * .80, r * .30, bend=-.35, puff=r * .08), (0, r * .60, 0), turn(-90) @ turn(0, 0, a) @ turn(18))), 'leaf')
    m.add(*o(rope([(0, r * .55, 0), (r * .1, r * 1.05, 0)], r * .12, 4, cap=0, tail=1)), 'leafdark')


def berry():
    m = Part('berry', rough=.007); v, f = lathe([(.64, 0), (.65, .10), (.55, .30), (.38, .48), (.18, .58), (0, .60)], 12, (0, 0, -.12), squash=.52, lump=.05, seed=3); m.add(v, f, mix('leafdark', 'leaf', step(.1, .7, v[:, 1])))
    # Листья тройками вокруг, ягоды лежат сверху и смотрят на игрока.
    for x, y, z, a, s in ((-.50, .36, .06, 58, .28), (.50, .38, .04, -56, .28), (-.34, .72, -.12, 30, .31), (.32, .76, -.12, -26, .31)):
        for k in (-1, 0, 1): m.add(*put(petal(s * (1 if k == 0 else .82), s * .36, bend=.22, puff=.03), (x, y, z), turn(-14, 0, a + k * 46)), mix('leaf', 'leaflight', .35 + .3 * (k == 0)))
    strawberry(m, -.02, .80, .10, .200, 5, 0); strawberry(m, -.42, .55, .14, .180, -13, -10); strawberry(m, .41, .58, .13, .185, 14, 8); strawberry(m, .10, .33, .27, .140, -6, 4)
    for x, y, z in ((-.30, .30, .27),):
        for j in range(5): q = 2 * math.pi * j / 5; m.add(*ball((.040, .040, .02), (x + .044 * math.cos(q), y + .044 * math.sin(q), z), sides=5, rows=1, cut=.5), 'petal')
        m.add(*ball(.027, (x, y, z + .016), sides=5, rows=1, cut=.5), 'honey')


if __name__ == '__main__':
    noise.seed_set(12)
    for make in (apple, mushroom, honey, potato, berry): make()
    finish('public/models/wild.glb', view=(0, .545, .839))
