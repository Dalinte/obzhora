"""Лепка: общие приёмы для всех моделей. Модель собирается из кусков: шаров, колбасок, кирпичиков, лепёшек по контуру.

Оси сразу как в Three.js: Y вверх, перед смотрит на +Z, клетка равна единице, ноль на земле.
Цвет и мягкая тень лежат в вершинах. Прозрачность цвета значит влажность: 1 сухой пластилин, 0 мокрый язык.
Материалы: matte это пластилин (src/scene/clay.ts), glow светится сам, bubble прозрачный.

    from clay import *
    PAINT.update(wall='#f6e3c6')
    m = Part('house'); m.add(*brick((1, .5, .7), (0, .25, 0)), 'wall')
    finish('public/models/buildings.glb')
"""
import json, math, os, struct
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
RAD = math.pi / 180
PAINT, PARTS = {}, []
LOOK = {'matte': dict(roughnessFactor=.82, metallicFactor=0), 'glow': dict(roughnessFactor=1, metallicFactor=0), 'bubble': dict(roughnessFactor=.16, metallicFactor=0, baseColorFactor=[1, 1, 1, .7])}


# --- мелочи ------------------------------------------------------------------
def lin(value):
    v = PAINT.get(value, value).lstrip('#'); c = np.array([int(v[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(a, b, k):
    """Цвет между двумя красками. k может быть массивом по точкам."""
    k = np.asarray(k, float)[..., None]; return lin(a) * (1 - k) + lin(b) * k


def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def step(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def bell(x, w): return np.exp(-(np.asarray(x, float) / w) ** 2)


def turn(x=0, y=0, z=0):
    """Поворот в градусах, порядок YXZ, как у Three.js."""
    a, b, c = x * RAD, y * RAD, z * RAD
    X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return Y @ X @ Z


def aim(n, forward=.4):
    """Поворот детали, которая смотрит вдоль +Z: между нормалью n и взглядом вперёд."""
    z = unit(n * (1 - forward) + np.array([0, 0, 1.0]) * forward); x = unit(np.cross([0, 1.0, 0], z)); return np.stack([x, np.cross(z, x), z], 1)


def quat(m):
    w = math.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2; return [(m[2, 1] - m[1, 2]) / (4 * w), (m[0, 2] - m[2, 0]) / (4 * w), (m[1, 0] - m[0, 1]) / (4 * w), w]


def lumps(p, size=1.0, seed=0.0):
    """Неровность руки: плавные вмятины и бугры."""
    out = np.empty(len(p))
    for i, (x, y, z) in enumerate(p):
        out[i] = noise.noise(Vector((x * 1.3 + seed, y * 1.3, z * 1.3))) + .42 * noise.noise(Vector((x * 3.1, y * 3.1 + seed, z * 3.1)))
    return out * size


def normals(v, f, soft=1.0):
    """Гладкие нормали. Точки, которые совпали местом (шов цвета, полюс), получают общую. soft меньше 1: большие грани остаются плоскими, скругляются только края."""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; n = np.zeros_like(v); face = np.cross(b - a, c - a); size = np.linalg.norm(face, axis=1) ** (1 - soft)
    # Вес угла, а не площади: иначе узкие полюса заваливаются.
    for p, q, r, i in ((a, b, c, 0), (b, c, a, 1), (c, a, b, 2)):
        w = np.arccos(np.clip((unit(q - p) * unit(r - p)).sum(1), -1, 1)) * size; np.add.at(n, f[:, i], unit(face) * w[:, None])
    _, inv = np.unique(np.round(v, 5), axis=0, return_inverse=True); s = np.zeros((inv.max() + 1, 3)); np.add.at(s, inv.ravel(), n); return unit(s[inv.ravel()])


# --- формы: каждая возвращает точки и грани ----------------------------------
def put(shape, at=(0, 0, 0), rot=None, size=1.0):
    """Ставит готовую форму на место: размер, поворот, сдвиг."""
    v, f = shape; v = np.asarray(v, float) * size; return (v if rot is None else v @ rot.T) + np.array(at, float), f


def join(*shapes):
    v, f, n = [], [], 0
    for a, b in shapes: v.append(a); f += [tuple(i + n for i in q) for q in b]; n += len(a)
    return np.vstack(v), f


def sheet(P, around=True, flip=False):
    """Сетка из строк точек P[строка][столбец]: грани смотрят наружу, если строки идут снизу вверх, а столбцы против часовой."""
    r, c = P.shape[:2]; f = []
    for i in range(r - 1):
        for j in range(c if around else c - 1):
            k = (j + 1) % c; q = (i * c + j, i * c + k, (i + 1) * c + k, (i + 1) * c + j); f.append(q[::-1] if flip else q)
    return P.reshape(-1, 3), f


def ball(radii, at=(0, 0, 0), rot=None, sides=14, rows=9, cut=1.0):
    """Эллипсоид, полюс смотрит на +Z. cut меньше 1 оставляет только переднюю часть: зад спрятан внутри."""
    P = []
    for i in range(rows + 1):
        a = math.pi * cut * (1 - i / rows); P.append([(math.sin(a) * math.cos(2 * math.pi * j / sides), math.sin(a) * math.sin(2 * math.pi * j / sides), math.cos(a)) for j in range(sides)])
    v, f = sheet(np.array(P)); v = v * np.array(radii if hasattr(radii, '__len__') else (radii,) * 3, float)
    return (v if rot is None else v @ rot.T) + np.array(at, float), f


def rope(path, radii, sides=8, up=(0, 0, 1), flat=1.0, cap=3, tail=None):
    """Колбаска вдоль ломаной path с круглыми концами. flat сплющивает её по направлению up. tail: сколько колец у конца, если не как у начала."""
    path = np.asarray(path, float); radii = np.broadcast_to(np.asarray(radii, float), (len(path),)); t = unit(np.gradient(path, axis=0)); rows = []; last = cap if tail is None else tail
    def ring(p, d, r):
        b = unit(np.cross(d, np.array(up, float))); a = np.cross(b, d); w = 2 * math.pi * np.arange(sides) / sides
        return p + r * (np.cos(w)[:, None] * b + np.sin(w)[:, None] * a * flat)
    for k in range(cap): w = math.pi / 2 * k / cap; rows.append(ring(path[0] - t[0] * radii[0] * math.cos(w), t[0], radii[0] * math.sin(w)))
    for p, d, r in zip(path, t, radii): rows.append(ring(p, d, r))
    for k in range(1, last + 1): w = math.pi / 2 * k / last; rows.append(ring(path[-1] + t[-1] * radii[-1] * math.sin(w), t[-1], radii[-1] * math.cos(w) if k < last else 0))
    return sheet(np.array(rows), flip=True)


def curve(points, n):
    """Плавная линия через точки (Катмулл — Ром)."""
    p = np.asarray(points, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for x in np.linspace(0, len(p) - 3 - 1e-9, n):
        i = int(x); t = x - i; a, b, c, d = p[i:i + 4]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def lathe(profile, sides=12, at=(0, 0, 0), rot=None, squash=1.0, lump=0.0, seed=0):
    """Тело вращения вокруг Y: profile это (радиус, высота) снизу вверх. squash сплющивает по Z, lump делает круг неровным."""
    a = 2 * math.pi * (np.arange(sides) + .5) / sides; k = 1 + lump * (np.sin(a * 2 + seed) * .6 + np.sin(a * 3 + seed * 1.7) * .4); P = []
    for r, y in profile: P.append(np.stack([np.cos(a) * r * k, np.full(sides, float(y)), -np.sin(a) * r * k * squash], 1))
    v, f = sheet(np.array(P)); return put((v, f), at, rot)


def hoop(r, tube, sides=6, parts=16, at=(0, 0, 0), rot=None, flat=1.0):
    """Бублик, дырка смотрит на +Z."""
    P = []
    for i in range(parts + 1):
        a = 2 * math.pi * i / parts; P.append([((r + tube * math.cos(b)) * math.cos(a), (r + tube * math.cos(b)) * math.sin(a), tube * flat * math.sin(b)) for b in 2 * math.pi * (np.arange(sides) + .5) / sides])
    v, f = sheet(np.array(P), flip=True); return put((v, f), at, rot)


def brick(size, at=(0, 0, 0), rot=None, round=.03, parts=(1, 1, 1), fat=0.0):
    """Кирпичик со скруглёнными рёбрами, середина в at. parts: на сколько долей делятся грани вдоль X, Y, Z. fat надувает грани подушкой."""
    size = np.asarray(size, float); r = min(round, size.min() * .49); core = size / 2 - r; index, V, F = {}, [], []
    line = [[(-core[a], -1)] + [(x, 0) for x in np.linspace(-core[a], core[a], parts[a] + 1)] + [(core[a], 1)] for a in range(3)]
    for axis in range(3):
        u, w = (axis + 1) % 3, (axis + 2) % 3
        for sign in (-1, 1):
            grid = []
            for cu, du in line[u]:
                row = []
                for cw, dw in line[w]:
                    d = np.zeros(3); d[axis], d[u], d[w] = sign, du, dw; c = np.zeros(3); c[axis], c[u], c[w] = sign * core[axis], cu, cw; p = c + unit(d) * r
                    if fat and not du and not dw: p[axis] += sign * fat * (1 - (cu / core[u]) ** 2) * (1 - (cw / core[w]) ** 2)      # у рёбер ноль, иначе грани расходятся щелью
                    key = tuple(np.round(p, 6)); row.append(index.setdefault(key, len(V)));
                    if index[key] == len(V): V.append(p)
                grid.append(row)
            for i in range(len(grid) - 1):
                for j in range(len(grid[0]) - 1): q = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]); F.append(q if sign > 0 else q[::-1])
    return put((np.array(V), F), at, rot)


def chip(size, at=(0, 0, 0), rot=None, round=.02):
    """Мелкий кирпичик: рёбра срезаны одной гранью, 44 треугольника вместо 108."""
    h = np.asarray(size, float) / 2; r = min(round, h.min() * .9); V, F, at_ = [], [], {}
    for s in [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]:
        for a in range(3): p = np.array(s) * (h - r); p[a] = s[a] * h[a]; at_[s, a] = len(V); V.append(p)
    for a in range(3):
        u, w = (a + 1) % 3, (a + 2) % 3
        for sign in (-1, 1):
            def c(i, j): s = [0] * 3; s[a], s[u], s[w] = sign, i, j; return tuple(s)
            q = [at_[c(-1, -1), a], at_[c(1, -1), a], at_[c(1, 1), a], at_[c(-1, 1), a]]; F.append(tuple(q if sign > 0 else q[::-1]))
        for i in (-1, 1):
            for j in (-1, 1):
                s0, s1 = [0] * 3, [0] * 3; s0[a], s1[a] = -1, 1; s0[u] = s1[u] = i; s0[w] = s1[w] = j; s0, s1 = tuple(s0), tuple(s1)
                q = (at_[s0, u], at_[s1, u], at_[s1, w], at_[s0, w]); F.append(q if i * j > 0 else q[::-1])
    for s in [(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]: F.append((at_[s, 0], at_[s, 1], at_[s, 2]))
    V = np.array(V); out = lambda q: np.dot(np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]]), V[list(q)].mean(0)) > 0
    return put((V, [q if out(q) else q[::-1] for q in F]), at, rot)


def rounded(points, r=.04, n=2):
    """Скругляет углы контура."""
    p = [np.array(q, float) for q in points]; out = []
    for i, b in enumerate(p):
        a, c = p[i - 1], p[(i + 1) % len(p)]; k = min(r, np.linalg.norm(a - b) * .45, np.linalg.norm(c - b) * .45); s, e = b + unit(a - b) * k, b + unit(c - b) * k
        out += [(1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e for t in np.linspace(0, 1, n + 1)]
    return out


def arch(w, h, n=6):
    """Контур двери и окна: прямоугольник с полукруглым верхом, начинается слева снизу, низ на нуле."""
    r = w / 2; return [(-r, 0), (r, 0)] + [(r * math.cos(a), h - r + r * math.sin(a)) for a in np.linspace(0, math.pi, n + 1)]


def plate(outline, depth, round=.015, at=(0, 0, 0), rot=None, back=False, fat=0.0):
    """Лепёшка по контуру (x, y) против часовой: толщина вдоль +Z, передний край скруглён. fat выгибает середину вперёд, для выпуклых контуров."""
    o = np.array(outline, float); n = len(o); d = unit(np.roll(o, -1, 0) - o); e = unit(d + np.roll(d, 1, 0)); inside = np.stack([-e[:, 1], e[:, 0]], 1); lift = lambda p, z: np.column_stack([p, np.full(len(p), z)])
    rows = [lift(o, 0), lift(o, depth - round), lift(o + inside * round * .35, depth - round * .3), lift(o + inside * round, depth)]; v, f = sheet(np.array(rows)); top = 3 * n
    if fat:
        c = o.mean(0); mid = lift(c + (o + inside * round - c) * .55, depth + fat * .75); v = np.vstack([v, mid, [[*c, depth + fat]]])
        for j in range(n): k = (j + 1) % n; f += [(top + j, top + k, top + n + k, top + n + j), (top + n + j, top + n + k, top + 2 * n)]
    else: f += _cap(o + inside * round, top)
    if back: f += [q[::-1] for q in _cap(o, 0)]
    return put((v, f), at, rot)


def _cap(o, start):
    tri = tessellate_polygon([[Vector((x, y, 0)) for x, y in o]]); out = []
    for a, b, c in tri:
        s = (o[b][0] - o[a][0]) * (o[c][1] - o[a][1]) - (o[b][1] - o[a][1]) * (o[c][0] - o[a][0]); out.append((start + a, start + b, start + c) if s > 0 else (start + a, start + c, start + b))
    return out


def leaf(points, wide, up=(0, 1, 0), rows=5, thick=.035, crease=.35):
    """Толстый лист вдоль линии: к концам сужается, посередине ложбинка. Виден сверху и с торца, низа у него нет."""
    path = curve(points, rows + 1); t = np.linspace(0, 1, rows + 1); d = unit(np.gradient(path, axis=0)); P = []
    for p, q, k in zip(path, d, t):
        side = unit(np.cross(q, np.array(up, float))); nor = np.cross(side, q); w = wide * (math.sin(math.pi * min(1, .10 + .90 * k ** .8)) ** .75 if k < 1 else 0)
        P.append([p - side * w - nor * thick, p - side * w * .92 + nor * thick * .5, p - side * w * .45 + nor * thick, p + nor * thick * (1 - crease * 2) * (w > 0), p + side * w * .45 + nor * thick, p + side * w * .92 + nor * thick * .5, p + side * w - nor * thick])
    return sheet(np.array(P), around=False)


def blade(length, wide, bend=.3):
    """Травинка из двух треугольников."""
    return np.array([(-wide, 0, 0), (0, 0, wide * .8), (wide, 0, 0), (0, length, bend * length)], float), [(0, 1, 3), (1, 2, 3)]


def petal(length, wide, bend=.25, puff=.03):
    """Маленький пухлый листок: лежит вдоль +Y, смотрит на +Z, кончик отогнут вперёд. Четырнадцать треугольников."""
    rows = [(0, .42), (.30, .98), (.66, .94), (.90, .52), (1, 0)]; P = []
    for t, w in rows: z = bend * length * (t ** 2) ; P.append([(-wide * w, length * t, z - puff), (0, length * t, z + puff * (w > 0)), (wide * w, length * t, z - puff)])
    return sheet(np.array(P), around=False)


def dent(r, at=(0, 0, 0), rot=None, sides=12, deep=.8, wide=1.0):
    """Ямка на поверхности: почти плоский кружок, у которого нормали как у чаши. Возвращает точки, грани и нормали."""
    P, N = [], []
    for k in (1, .72, .4, 0):
        a = 2 * math.pi * np.arange(sides) / sides; P.append(np.stack([np.cos(a) * r * k * wide, np.sin(a) * r * k, np.full(sides, .004 - .012 * (1 - k))], 1)); s = min(.94, k * deep * 1.1); N.append(np.stack([-np.cos(a) * s, -np.sin(a) * s, np.full(sides, math.sqrt(1 - s * s))], 1))
    v, f = sheet(np.array(P)); n = np.array(N).reshape(-1, 3); v, f = put((v, f), at, rot); return v, f, n if rot is None else n @ rot.T


# --- части -------------------------------------------------------------------
class Part:
    """Узел модели: куски сетки, ось вращения и формы."""
    def __init__(self, name, at=(0, 0, 0), parent=None, material='matte', rough=.012, shade=1.0, extras=None):
        self.name, self.at, self.parent, self.material, self.rough, self.shade, self.extras = name, np.array(at, float), parent, material, rough, shade, extras or {}
        self.v, self.f, self.c, self.n, self.shapes, self.solid, self.turn, self.how = [], [], [], 0, {}, [], np.eye(3), []
        PARTS.append(self)

    def add(self, verts, faces, paint, wet=0.0, shapes=None, solid=False, soft=1.0, material=None, nor=None):
        """verts: точки, faces: тройки и четвёрки, paint: имя цвета или массив цветов по точкам. shapes: имя -> точки той же сетки. solid: True, если кусок замкнут, или замкнутая форма (точки, грани), внутри которой ничего не видно.
        soft: гладкость нормалей, material: другой материал для куска, nor: готовые нормали."""
        verts = np.asarray(verts, float); c = np.empty((len(verts), 4)); c[:, :3] = lin(paint) if isinstance(paint, str) else paint; c[:, 3] = 1 - np.asarray(wet, float)
        tri = []
        for f in faces: tri += [(f[0], f[1], f[2])] if len(f) == 3 else [(f[0], f[1], f[2]), (f[0], f[2], f[3])]
        self.solid.append(solid); self.v.append(verts); self.c.append(c); self.f.append(np.array(tri, int) + self.n); self.how.append((soft, material or self.material, nor))
        for name in dict.fromkeys([*self.shapes, *(shapes or {})]):
            self.shapes.setdefault(name, [None] * (len(self.v) - 1)); self.shapes[name].append(np.asarray(shapes[name], float) if shapes and name in shapes else None)
        self.n += len(verts); return self

    def world(self):
        p, out = self, np.zeros(3)
        while p: out = out + p.at; p = next((q for q in PARTS if q.name == p.parent), None)
        return out

    def cull(self):
        """Убирает грани, которые целиком сидят внутри другого куска той же части: их никто не увидит."""
        if len(self.v) < 2 or self.shapes: return
        start = np.cumsum([0] + [len(v) for v in self.v]); trees = [None if not s else BVHTree.FromPolygons([tuple(p) for p in s[0]], s[1]) if isinstance(s, tuple) else BVHTree.FromPolygons([tuple(p) for p in v], (f - n).tolist()) for v, f, n, s in zip(self.v, self.f, start, self.solid)]
        for i, v in enumerate(self.v):
            deep = np.zeros(len(v), bool)
            for j, tree in enumerate(trees):
                if j == i or not tree: continue
                for k, q in enumerate(v):
                    at, nor, _, far = tree.find_nearest(Vector(q)); deep[k] |= far > .02 and (Vector(q) - at).dot(nor) < 0
            self.f[i] = self.f[i][~deep[self.f[i] - start[i]].all(1)]

    def bake(self):
        if not self.v: return
        self.cull()
        self.V, self.F, self.C = np.vstack(self.v), np.vstack(self.f), np.vstack(self.c); self.M = np.concatenate([[h[1]] * len(f) for f, h in zip(self.f, self.how)])
        self.S = {k: np.vstack([b if a is None else a for a, b in zip(s + [None] * (len(self.v) - len(s)), self.v)]) for k, s in self.shapes.items()}
        # Нулевые треугольники у полюсов ничего не рисуют.
        a, b, c = (self.V[self.F[:, i]] for i in range(3)); keep = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-9
        for s in self.S.values(): a, b, c = (s[self.F[:, i]] for i in range(3)); keep |= np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-9
        self.F, self.M = self.F[keep], self.M[keep]
        if self.rough:
            bump = lumps(self.V + self.world(), self.rough)[:, None]; self.N = self.look(self.V); self.V = self.V + self.N * bump
            for k in self.S: self.S[k] = self.S[k] + normals(self.S[k], self.F) * bump
        self.N = self.look(self.V); self.SN = {k: normals(s, self.F) for k, s in self.S.items()}

    def look(self, V):
        """Нормали: у каждого куска своя гладкость, у ямок готовые."""
        if all(s == 1 and n is None for s, _, n in self.how): return normals(V, self.F)
        N, at = np.zeros_like(V), 0
        for v, (soft, _, nor) in zip(self.v, self.how):
            end = at + len(v); mine = self.F[(self.F[:, 0] >= at) & (self.F[:, 0] < end)] - at
            if len(mine): N[at:end] = normals(V[at:end], mine, soft) if nor is None else nor
            at = end
        return N


# --- мягкая тень -------------------------------------------------------------
def shade(parts=None, rays=int(os.environ.get('RAYS', 72)), reach=.85, power=.62, skip=lambda p: False, ground=0.0):
    """Из каждой вершины расходятся лучи: чем больше упёрлось, тем темнее. Считаем в обычной позе, с землёй на высоте ground (None: земли нет)."""
    parts = PARTS if parts is None else parts; golden = math.pi * (3 - math.sqrt(5)); dirs = []
    for i in range(rays): z = math.sqrt(1 - (i + .5) / rays); r = math.sqrt(1 - z * z); dirs.append((math.cos(golden * i) * r, math.sin(golden * i) * r, z))
    dirs = np.array(dirs); verts, faces, n = [], [], 0
    for p in parts:
        if not p.v or p.material == 'bubble' or skip(p): continue
        verts.append(p.V @ p.turn.T + p.world()); faces += (p.F + n).tolist(); n += len(p.V)
    floor = [] if ground is None else [(-9, ground, -9), (9, ground, -9), (9, ground, 9), (-9, ground, 9)]; tree = BVHTree.FromPolygons([tuple(v) for v in np.vstack(verts)] + floor, faces + ([(n, n + 1, n + 2, n + 3)] if floor else []))
    for p in parts:
        if not p.v or not p.shade: continue
        V, N = p.V @ p.turn.T + p.world(), p.N @ p.turn.T; x = unit(np.cross(N, np.where(np.abs(N[:, 1:2]) < .9, (0, 1.0, 0), (1.0, 0, 0)))); y = np.cross(N, x)
        ways = dirs[None, :, :1] * x[:, None] + dirs[None, :, 1:2] * y[:, None] + dirs[None, :, 2:] * N[:, None]; from_ = V + N * .012
        dark = np.zeros(len(V)); under = np.zeros(len(V), bool); lit = np.zeros(len(V), bool); lit[p.F[p.M == 'glow'].ravel()] = True; used = np.zeros(len(V), bool); used[p.F.ravel()] = True
        for i in range(len(V)):
            if lit[i] or not used[i]: continue
            o, hit, close = Vector(from_[i]), 0, 0
            for d in ways[i].tolist():
                q = tree.ray_cast(o, d, reach)[3]
                if q is not None: hit += 1 - (q / reach) ** 1.5; close += q < .22 * min(1, reach / .85)
            dark[i] = min(1, hit / rays * 1.15); under[i] = close > rays * .8
        # Точка под щекой или шишкой не видна, но красит грань рядом. Ей отдаём тень соседей снаружи.
        edges = np.vstack([p.F[:, [0, 1]], p.F[:, [1, 2]], p.F[:, [2, 0]]]); edges = np.vstack([edges, edges[:, ::-1]])
        for _ in range(4):
            use = edges[~under[edges[:, 1]] & under[edges[:, 0]]]
            if not len(use): break
            total, count = np.zeros(len(V)), np.zeros(len(V)); np.add.at(total, use[:, 0], dark[use[:, 1]]); np.add.at(count, use[:, 0], 1); done = count > 0; dark[done] = total[done] / count[done]; under[done] = False
        k = (1 - power * p.shade * dark)[:, None]; c = p.C[:, :3]; m = np.maximum(c.max(1, keepdims=True), 1e-4)
        # В тени пластилин не сереет, а густеет: цвет становится насыщеннее.
        p.C[:, :3] = c * k * (c / m) ** ((1 - k) * .55)


def family(part):
    """Часть вместе со всеми, кто на ней держится."""
    out = [part]
    for q in PARTS:
        if q.parent == part.name: out += family(q)
    return out


# --- выгрузка ----------------------------------------------------------------
def write(path, root=None):
    """Свой .glb: положения во float, нормали и цвета в байтах, формы разницей от обычной позы. Three.js читает его без распаковщика. root: общий узел для всех частей, без него каждая старшая часть это отдельная модель."""
    blob, views, acc, meshes, nodes = bytearray(), [], [], [], []
    def push(x, kind, code, target=None, **extra):
        while len(blob) % 4: blob.append(0)
        view = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': x.nbytes}
        if target: view['target'] = target
        if target == 34962: view['byteStride'] = x.shape[1] * x.itemsize
        blob.extend(x.tobytes()); views.append(view); acc.append({'bufferView': len(views) - 1, 'componentType': code, 'count': len(x), 'type': kind, **extra}); return len(acc) - 1
    def place(x): x = x.astype(np.float32); return push(x, 'VEC3', 5126, 34962, min=x.min(0).tolist(), max=x.max(0).tolist())
    def way(x): out = np.zeros((len(x), 4), np.int8); out[:, :3] = np.round(np.clip(x, -1, 1) * 127); return push(out, 'VEC3', 5120, 34962, normalized=True)
    mats = sorted({str(m) for p in PARTS if p.v for m in set(p.M)}, key=list(LOOK).index); shift = 1 if root else 0
    index = {p.name: i + shift for i, p in enumerate(PARTS)}; tops = [index[p.name] for p in PARTS if not p.parent]
    if root: nodes.append({'name': root, 'children': tops})
    for p in PARTS:
        node = {'name': p.name, 'translation': [round(float(x), 5) for x in p.at]}; kids = [index[q.name] for q in PARTS if q.parent == p.name]
        if kids: node['children'] = kids
        if p.extras: node['extras'] = p.extras
        if not np.allclose(p.turn, np.eye(3)): node['rotation'] = [round(float(x), 5) for x in quat(p.turn)]
        if p.v:
            col = np.round(np.clip(p.C, 0, 1) * 255).astype(np.uint8); prims = []
            for mat in sorted(set(p.M), key=list(LOOK).index):
                f, keep = p.F[p.M == mat], np.arange(len(p.V))
                if not p.S: keep, f = np.unique(f, return_inverse=True); f = f.reshape(-1, 3)      # точки без граней не нужны
                prim = {'attributes': {'POSITION': place(p.V[keep]), 'NORMAL': way(p.N[keep]), 'COLOR_0': push(col[keep], 'VEC4', 5121, 34962, normalized=True)}, 'indices': push(f.reshape(-1, 1).astype(np.uint16), 'SCALAR', 5123, 34963), 'material': mats.index(mat)}
                if p.S: prim['targets'] = [{'POSITION': place(s - p.V), 'NORMAL': way(p.SN[k] - p.N)} for k, s in p.S.items()]
                prims.append(prim)
            mesh = {'name': p.name, 'primitives': prims}
            if p.S: mesh['weights'] = [0] * len(p.S); mesh['extras'] = {'targetNames': list(p.S)}
            meshes.append(mesh); node['mesh'] = len(meshes) - 1
        nodes.append(node)
    g = {'asset': {'version': '2.0', 'generator': 'clay.py'}, 'scene': 0, 'scenes': [{'nodes': [0] if root else tops}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}],
         'materials': [{'name': m, 'pbrMetallicRoughness': LOOK[m], **({'alphaMode': 'BLEND'} if m == 'bubble' else {})} for m in mats], 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
    text = json.dumps(g, separators=(',', ':'), ensure_ascii=False).encode(); text += b' ' * (-len(text) % 4); blob += b'\0' * (-len(blob) % 4); path = os.path.join(ROOT, path); os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    tris = {p.name: sum(len(q.F) for q in family(p) if q.v) for p in PARTS if not p.parent} if not root else {p.name: len(p.F) for p in PARTS if p.v}
    print(f'ГОТОВО {os.path.basename(path)}: {"частей" if root else "моделей"} {len(tris)}, треугольников {sum(tris.values())}, {os.path.getsize(path) // 1024} КБ'); print('  ' + ', '.join(f'{k} {v}' for k, v in tris.items()))


def finish(path, reach=.45, power=.62, ground=0.0, view=None):
    """Модели одного файла: у каждой свои нормали и своя тень, потом выгрузка. view: откуда на модель всегда смотрят; грани, которые отвёрнуты от этого взгляда, в файл не идут."""
    for p in PARTS: p.bake()
    for p in PARTS:
        if not p.parent: shade(family(p), reach=reach, power=power, ground=ground)
    for p in PARTS:
        eye = view; q = p
        while q: eye = getattr(q, 'view', eye); q = next((r for r in PARTS if r.name == q.parent), None)      # у модели может быть свой взгляд, None: видна отовсюду
        if eye is None or not p.v: continue
        a, b, c = (p.V[p.F[:, i]] for i in range(3)); keep = unit(np.cross(b - a, c - a)) @ unit(np.array(eye, float)) > -.30; p.F, p.M = p.F[keep], p.M[keep]
    write(path)
