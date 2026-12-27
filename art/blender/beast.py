"""Обжора: все части зверя одним файлом public/models/beast.glb.

    blender -b --factory-startup -P art/blender/beast.py

Оси сразу как в Three.js: Y вверх, зверь смотрит на +Z, клетка равна единице, ноль на земле.
Каждая часть это отдельный узел со своей осью вращения, двигает их src/scene/beast.ts.
Голова слеплена кольцами вокруг пасти. Выражения рта лежат в ней формами: код смешивает их весами.
За какими точками головы идут глаза, брови и щёки, когда рот меняется, записано в extras узла head.
Цвет и мягкая тень лежат в вершинах, прозрачность цвета значит влажность: 1 сухой пластилин, 0 мокрый язык.
"""
import json, math, os, struct, sys
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'models', 'beast.glb')
RAD = math.pi / 180

PAINT = {
    'head': '#b6d9a8', 'back': '#8ebd92', 'paw': '#bcd49a', 'belly': '#f3dfa6', 'lip': '#8a4a3c', 'cheek': '#fb9285', 'knob': '#ffdf62',
    'mouth': '#9c443f', 'deep': '#4e1517', 'tongue': '#f2776f', 'groove': '#d2504f', 'eye': '#fff5e2', 'dark': '#4a2616', 'toe': '#9a5a3e',
    'wing': '#93c395', 'skin': '#fbe8c2', 'rib': '#f6dcab', 'spark': '#fff8e8',
}


# --- мелочи ------------------------------------------------------------------
def lin(value):
    v = PAINT.get(value, value).lstrip('#'); c = np.array([int(v[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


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


def lumps(p, size=1.0, seed=0.0):
    """Неровность руки: плавные вмятины и бугры."""
    out = np.empty(len(p))
    for i, (x, y, z) in enumerate(p):
        out[i] = noise.noise(Vector((x * 1.3 + seed, y * 1.3, z * 1.3))) + .42 * noise.noise(Vector((x * 3.1, y * 3.1 + seed, z * 3.1)))
    return out * size


# --- части -------------------------------------------------------------------
PARTS = []


class Part:
    """Узел модели: куски сетки, ось вращения и формы."""
    def __init__(self, name, at=(0, 0, 0), parent=None, material='matte', rough=.012, shade=1.0, extras=None):
        self.name, self.at, self.parent, self.material, self.rough, self.shade, self.extras = name, np.array(at, float), parent, material, rough, shade, extras or {}
        self.v, self.f, self.c, self.n, self.shapes, self.solid, self.turn = [], [], [], 0, {}, [], np.eye(3)
        PARTS.append(self)

    def add(self, verts, faces, paint, wet=0.0, shapes=None, solid=False):
        """verts: точки, faces: тройки и четвёрки, paint: имя цвета или массив цветов по точкам. shapes: имя -> точки той же сетки. solid: True, если кусок замкнут, или замкнутая форма (точки, грани), внутри которой ничего не видно."""
        verts = np.asarray(verts, float); c = np.empty((len(verts), 4)); c[:, :3] = lin(paint) if isinstance(paint, str) else paint; c[:, 3] = 1 - np.asarray(wet, float)
        tri = []
        for f in faces: tri += [(f[0], f[1], f[2])] if len(f) == 3 else [(f[0], f[1], f[2]), (f[0], f[2], f[3])]
        self.solid.append(solid); self.v.append(verts); self.c.append(c); self.f.append(np.array(tri, int) + self.n)
        for name in set(self.shapes) | set(shapes or {}):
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
        self.V, self.F, self.C = np.vstack(self.v), np.vstack(self.f), np.vstack(self.c)
        self.S = {k: np.vstack([b if a is None else a for a, b in zip(s + [None] * (len(self.v) - len(s)), self.v)]) for k, s in self.shapes.items()}
        # Нулевые треугольники у полюсов ничего не рисуют.
        a, b, c = (self.V[self.F[:, i]] for i in range(3)); keep = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-9
        for s in self.S.values(): a, b, c = (s[self.F[:, i]] for i in range(3)); keep |= np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-9
        self.F = self.F[keep]
        if self.rough:
            bump = lumps(self.V + self.world(), self.rough)[:, None]; self.N = normals(self.V, self.F); self.V = self.V + self.N * bump
            for k in self.S: self.S[k] = self.S[k] + normals(self.S[k], self.F) * bump
        self.N = normals(self.V, self.F); self.SN = {k: normals(s, self.F) for k, s in self.S.items()}


def normals(v, f):
    """Гладкие нормали. Точки, которые совпали местом (шов цвета, полюс), получают общую."""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; n = np.zeros_like(v); face = np.cross(b - a, c - a)
    # Вес угла, а не площади: иначе узкие полюса заваливаются.
    for p, q, r, i in ((a, b, c, 0), (b, c, a, 1), (c, a, b, 2)):
        w = np.arccos(np.clip((unit(q - p) * unit(r - p)).sum(1), -1, 1)); np.add.at(n, f[:, i], unit(face) * w[:, None])
    _, inv = np.unique(np.round(v, 5), axis=0, return_inverse=True); s = np.zeros((inv.max() + 1, 3)); np.add.at(s, inv.ravel(), n); return unit(s[inv.ravel()])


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


def rope(path, radii, sides=8, up=(0, 0, 1), flat=1.0, cap=3):
    """Колбаска вдоль ломаной path с круглыми концами. flat сплющивает её по направлению up."""
    path = np.asarray(path, float); radii = np.broadcast_to(np.asarray(radii, float), (len(path),)); t = unit(np.gradient(path, axis=0)); rows = []
    def ring(p, d, r):
        b = unit(np.cross(d, np.array(up, float))); a = np.cross(b, d); w = 2 * math.pi * np.arange(sides) / sides
        return p + r * (np.cos(w)[:, None] * b + np.sin(w)[:, None] * a * flat)
    for k in range(cap): w = math.pi / 2 * k / cap; rows.append(ring(path[0] - t[0] * radii[0] * math.cos(w), t[0], radii[0] * math.sin(w)))
    for p, d, r in zip(path, t, radii): rows.append(ring(p, d, r))
    for k in range(1, cap + 1): w = math.pi / 2 * k / cap; rows.append(ring(path[-1] + t[-1] * radii[-1] * math.sin(w), t[-1], radii[-1] * math.cos(w) if k < cap else 0))
    return sheet(np.array(rows), flip=True)


def curve(points, n):
    """Плавная линия через точки (Катмулл — Ром)."""
    p = np.asarray(points, float); p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); out = []
    for x in np.linspace(0, len(p) - 3 - 1e-9, n):
        i = int(x); t = x - i; a, b, c, d = p[i:i + 4]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


# --- голова ------------------------------------------------------------------
# Направления от середины головы записаны на развёртке вокруг пасти: (вбок, вверх) в градусах от оси рта.
SECTORS = 42
EYE = (23, 51.5); R_EYE = .305      # где глаз на развёртке и его радиус
_even = 2 * math.pi * (np.arange(SECTORS) + .5) / SECTORS
ANGLES = _even + .30 * np.cos(_even)      # у верхней губы сектора чаще: там волна


def sector(degrees):
    """Номер сектора (дробный) по углу вокруг рта."""
    a = np.concatenate([[ANGLES[-1] - 2 * math.pi], ANGLES, [ANGLES[0] + 2 * math.pi]]); return float(np.interp(degrees * RAD % (2 * math.pi), a, np.arange(-1, SECTORS + 1))) % SECTORS


HEAD = np.array([0, 1.30, 0.0])

# wide, up, low: полуширина рта, верх и низ. mid: где середина. smile: насколько подняты углы. dip: ложбинка под носом. both: идёт ли за ней нижняя губа.
# box: углы рта полнее круга. size: полуоси головы, drop: насколько отвисла челюсть. lip: толщина губы. deep: глубина пасти.
BASE = dict(wide=44, up=39, low=51, mid=-3, smile=0, dip=7.5, both=0, box=.94, size=(1.25, 1.20, 1.18), drop=.16, lip=.058, deep=.98, snout=.13, puff=(0, 0), grind=0, brow=0, socket=1)
SHUT = dict(BASE, wide=47, up=4.6, low=6.4, mid=-9, smile=17, dip=4.5, both=1, box=1, size=(1.27, 1.16, 1.18), drop=-.03, lip=.055, deep=.5, snout=.10)
FACES = {
    'shut': SHUT,
    'wide': dict(BASE, wide=61, up=52, low=63, mid=-4, dip=5, box=.82, size=(1.40, 1.30, 1.10), drop=.26, lip=.07, deep=.74, snout=.09, brow=.10),
    'oh': dict(BASE, wide=21, up=20, low=25, mid=-10, dip=1, box=1, size=(1.22, 1.22, 1.20), drop=.07, lip=.07, deep=.9, snout=.13),
    'sad': dict(SHUT, wide=34, smile=-15, mid=-12, dip=-3, size=(1.25, 1.16, 1.18), snout=.09),
    'puffL': dict(SHUT, puff=(1, 0), wide=38, smile=8),
    'puffR': dict(SHUT, puff=(0, 1), wide=38, smile=8),
    'grind': dict(SHUT, grind=1),
}


def rim(e):
    """Гребень губ на развёртке: замкнутая линия, начинается у левого угла рта и идёт вверх."""
    c, s = np.cos(ANGLES), np.sin(ANGLES); p = e['box']
    u = e['wide'] * np.sign(c) * np.abs(c) ** p; v = np.where(s > 0, e['up'], e['low']) * np.sign(s) * np.abs(s) ** p
    top = step(-.15, .75, s); v = v + e['mid'] + e['smile'] * ((u / e['wide']) ** 2 - .3) - e['dip'] * bell(u, 15) * (top + (1 - top) * e['both'])
    low = 1 - step(-.5, .35, s); u = u + e['grind'] * 7 * low; v = v - e['grind'] * 1.5 * low
    return np.stack([u, v], 1)


def skin(uv, e):
    """Поверхность головы без рта: точка по развёртке."""
    u, v = uv[..., 0], uv[..., 1]; far = np.maximum(np.hypot(u, v), 1e-6); a = far * RAD
    d = np.stack([np.sin(a) * u / far, np.sin(a) * v / far, np.cos(a)], -1); x, y, z = d[..., 0], d[..., 1], d[..., 2]
    sx, sy, sz = e['size']; down = step(.1, -1, y)
    # Груша: внизу у щёк голова шире, макушка чуть приплюснута, челюсть отвисает вниз.
    r = np.stack([x * sx * (1 + .07 * step(.55, -.35, y)), y * sy * (1 + e['drop'] * down) * (1 - .05 * step(.55, 1, y)), z * sz], -1)
    push = e['snout'] * bell(u, 19) * bell(v - 34, 15) - .085 * (bell(np.hypot(u - EYE[0], v - EYE[1]), 13) + bell(np.hypot(u + EYE[0], v - EYE[1]), 13)) * e['socket'] + e['brow'] * bell(v - 62, 20) * bell(u, 50)
    for side, k in zip((1, -1), e['puff']): push = push + k * .42 * bell(u - side * 72, 32) * bell(v + 10, 32) + k * .08 * bell(u - side * 38, 26) * bell(v + 22, 24)
    r = r + d * push[..., None]
    return r + np.array([e['grind'] * .08, 0, 0]) * (step(-.05, -.75, y) * step(-.2, .5, z))[..., None]


WEIGHTS = np.array([.020, .046, .078, .115, .157, .205, .258, .316, .38, .45, .525, .61, .71, .83, 1.0])
ROLL = np.array([150, 118, 88, 60, 32, 8])        # валик губы: от внутренней стороны до гребня


def head(e):
    """Все кольца головы от глотки до затылка. Возвращает строки точек и номер кольца, где кончается зелёное."""
    R = rim(e); crest = skin(R, e); h = .4
    # Рамка у гребня: out вдоль кожи от рта, nor наружу.
    nxt, prv = np.roll(R, -1, 0), np.roll(R, 1, 0); tan = unit(nxt - prv); side = np.stack([tan[:, 1], -tan[:, 0]], 1)
    out = unit(skin(R + side * h, e) - skin(R - side * h, e)); along = unit(skin(R + tan * h, e) - skin(R - tan * h, e)); nor = unit(np.cross(out, along))
    lip = e['lip']; core = crest - nor * lip * .72; rows = []
    roll = [core + lip * (-out * math.sin(a * RAD) + nor * math.cos(a * RAD)) for a in ROLL]
    # Полость: мешок за губами, чуть шире самого рта, к глотке сходится.
    inner = roll[0]; middle = inner.mean(0); q = np.linspace(1, 0, 8)[:-1]
    for k in q:
        w = math.sqrt(max(0, 1 - k ** 2.2)); p = middle + (inner - middle) * (w * (1 + .16 * math.sin(math.pi * k)))
        p[:, 2] = inner[:, 2] * (1 - k) + (middle[2] - e['deep'] * math.sin(k * math.pi / 2)) * k; p[:, 1] = p[:, 1] - .10 * k; rows.append(p)
    rows += roll; cut = len(rows) - len(ROLL) + 1
    back = 180 * np.stack([np.cos(ANGLES), np.sin(ANGLES)], 1)
    for w in WEIGHTS:
        uv = R + (back - R) * w; p = skin(uv, e); far = np.linalg.norm(p - crest, axis=1); rows.append(p + unit(p) * (.012 * bell(far, .14) * min(1, w * 26))[:, None])
    return np.array(rows), cut


def spot(e, uv, base=BASE):
    """Место на голове, которое в обычной позе лежит в точке развёртки uv: кожа едет вместе со ртом, и оно едет с ней."""
    uv = np.array(uv, float); R0, R1 = rim(base), rim(e); back = 180 * np.stack([np.cos(ANGLES), np.sin(ANGLES)], 1); t = np.linspace(0, .9, 361)[:, None, None]
    grid = R0 + (back - R0) * t; i, j = np.unravel_index(np.argmin(np.linalg.norm(grid - uv, axis=2)), grid.shape[:2])
    at = R1[j] + (back[j] - R1[j]) * t[i, 0, 0] + uv - grid[i, j]; h = .5
    p, a, b = skin(at, e), skin(at + (h, 0), e) - skin(at - (h, 0), e), skin(at + (0, h), e) - skin(at - (0, h), e)
    return p, unit(np.cross(a, b))


def aim(n, forward=.4):
    """Поворот детали, которая смотрит вдоль +Z: между нормалью кожи и взглядом вперёд."""
    z = unit(n * (1 - forward) + np.array([0, 0, 1.0]) * forward); x = unit(np.cross([0, 1.0, 0], z)); return np.stack([x, np.cross(z, x), z], 1)


def quat(m):
    w = math.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2; return [(m[2, 1] - m[1, 2]) / (4 * w), (m[0, 2] - m[2, 0]) / (4 * w), (m[1, 0] - m[0, 1]) / (4 * w), w]


def build_head():
    rows, cut = head(BASE); shapes = {k: head(e)[0] for k, e in FACES.items()}; r = len(rows)
    # Шов цвета: кольцо cut удвоено, снаружи зелёное, внутри красное.
    order = list(range(cut + 1)) + list(range(cut, r)); P = rows[order]; col = np.empty((*P.shape[:2], 3)); wet = np.zeros(P.shape[:2])
    for i in range(P.shape[0]):
        if i <= cut: k = i / cut; col[i] = lin('deep') * (1 - k) ** 1.0 + lin('mouth') * k ** 1.0; wet[i] = .12
        else: col[i] = lin('head') * (1 - LIP.get(i - cut, 0)) + lin('lip') * LIP.get(i - cut, 0)
    skull = Part('skull', parent='head', rough=.022); grids = {k: s[order].reshape(-1, 3) for k, s in shapes.items()}
    hidden = lambda i, j: cut + 3 <= i <= cut + 10 and abs((math.degrees(ANGLES[j]) + 90) % 360 - 180 - 180) % 360 < chin((i - 1 - cut) / 13.4) - 17
    faces = [f for i in range(P.shape[0] - 1) if i != cut for j, f in enumerate(ring_faces(i, SECTORS)) if not (hidden(i, j) and hidden(i + 1, j) and hidden(i, (j + 1) % SECTORS) and hidden(i + 1, (j + 1) % SECTORS))]
    skull.add(P.reshape(-1, 3), faces, col.reshape(-1, 3), wet.reshape(-1), grids)
    build_jaw(rows, shapes, cut)


LIP = {1: .9, 2: .45}      # насколько темнее первые кольца за губой


def ring_faces(i, c): return [(i * c + j, i * c + (j + 1) % c, (i + 1) * c + (j + 1) % c, (i + 1) * c + j)[::-1] for j in range(c)]


def chin(b):
    """Полуширина подбородка в градусах: b от губы (0) до низа головы (1)."""
    return 80 * math.sqrt(1 - max(0, (b - .28) / .72) ** 2.4 * .985) * (1 - .24 * max(0, (.28 - b) / .28) ** 2)


def build_jaw(rows, shapes, cut):
    """Кремовая челюсть: лепёшка пластилина поверх зелёной головы. Облегает губу и сходит на нет под подбородком."""
    # Строки и столбцы сгущаются к краю: там лепёшка круто уходит под зелёное, и граница ровная.
    A = np.concatenate([[-1, -.97, -.92], np.linspace(-.83, .83, 14), [.92, .97, 1]]); B = np.array([0, .025, .055, .095, .15, .22, .33, .46, .60, .74, .87, .955, 1]); last = cut + 13.4
    drop = lambda t: np.interp(t, [0, .02, .06, .13], [-.05, -.004, .028, .042])
    def patch(g):
        du = np.roll(g, -1, 1) - np.roll(g, 1, 1); dv = np.gradient(g, axis=0); nor = unit(np.cross(dv, du)); out = np.empty((len(B), len(A), 3))
        for i, b in enumerate(B):
            ring = cut - .4 + (last - cut + .4) * b ** 1.2; wide = chin(b); r0 = min(int(ring), len(g) - 2); fr = ring - r0
            for j, a in enumerate(A):
                sec = sector(270 + wide * a); s0 = int(sec) % SECTORS; s1 = (s0 + 1) % SECTORS; fs = sec - s0
                pick = lambda t: (t[r0, s0] * (1 - fs) + t[r0, s1] * fs) * (1 - fr) + (t[r0 + 1, s0] * (1 - fs) + t[r0 + 1, s1] * fs) * fr
                out[i, j] = pick(g) + unit(pick(nor)) * drop(min((1 - abs(a)) * math.sqrt(wide / 80), 1 - b, b * 1.2 + .004))
        return out
    v, f = sheet(patch(rows), around=False, flip=True)
    dark = np.repeat(np.interp(B, [0, .03, .08, .15], [.9, .7, .2, 0]), len(A))[:, None]; Part('jaw', parent='head', rough=0).add(v, f, lin('belly') * (1 - dark) + lin('lip') * dark, 0, {k: patch(s).reshape(-1, 3) for k, s in shapes.items()})


# --- лицо --------------------------------------------------------------------
SPOTS = {'eye': (EYE, .05, .40), 'brow': ((26, 75.5), .0, .30), 'cheek': ((55, 20), .055, .10), 'horn': ((24, 92), .05, 0)}


def spots():
    """Где стоят глаза, брови, щёки и рога при каждом выражении рта: место и поворот."""
    out = {}
    for name, (uv, sunk, forward) in SPOTS.items():
        for side, s in (('L', 1), ('R', -1)):
            row = {}
            for face, e in {'open': BASE, **FACES}.items():
                p, n = spot(e, (uv[0] * s, uv[1])); m = aim(n, min(.8, forward + (.12 if face == 'wide' else 0))); row[face] = [round(float(x), 4) for x in (*(p - n * sunk), *quat(m))]
            out[name + side] = row
    # Середина рта и нос: туда едет еда, оттуда капает и дуется пузырь.
    out['mouth'] = {}; out['nose'] = {}; out['lip'] = {}
    for face, e in {'open': BASE, **FACES}.items():
        c = skin(rim(e), e).mean(0); p, n = spot(e, (7, 47)); out['mouth'][face] = [round(float(x), 4) for x in (*c, 0, 0, 0, 1)]; out['nose'][face] = [round(float(x), 4) for x in (*p, *quat(aim(n, .3)))]; q = skin(rim(e), e)[round(sector(248)) % SECTORS]; out['lip'][face] = [round(float(x), 4) for x in (*(q + (0, 0, .07)), 0, 0, 0, 1)]
    return out


def build_face(table):
    for side, s in (('L', 1), ('R', -1)):
        at = lambda what: table[what + side]['open'][:3]
        eye = Part('eye' + side, at('eye'), 'head', extras={'flat': .66})
        # Глаз круглый, плоским его делает масштаб узла: зрачок скользит по выпуклости и не отрывается.
        v, f = ball(R_EYE, sides=22, rows=4, cut=.47); eye_ball = Part('white' + side, (0, 0, 0), 'eye' + side, rough=.004, shade=.8); eye_ball.add(v, f, 'eye', .35)
        pupil = Part('pupil' + side, (0, 0, 0), 'eye' + side, rough=0, shade=0); v, f = ball((.124, .134, .034), (0, 0, R_EYE * .965), sides=16, rows=4, cut=.62); pupil.add(v, f, 'dark', .75)
        v, f = ball((.034, .034, .015), (-.044, .052, R_EYE * .965 + .026), sides=7, rows=2, cut=.6); pupil.add(v, f, 'spark', .5)
        for name, up in (('lid', 1), ('under', -1)):
            lid = Part(name + side, (0, 0, 0), 'eye' + side, rough=.004, shade=0); v, f = lid_shell(R_EYE, up); lid.add(v, f, 'head')
        # Зажмуренный глаз это дуга поверх закрытого века: радостный смотрит дугой вверх, спящий повёрнут вниз.
        arc = [(math.cos(a) * .23, math.sin(a) * .19 - .095) for a in np.linspace(math.pi * .97, math.pi * .03, 9)]; arc = [(x, y, math.sqrt((R_EYE * 1.155) ** 2 - x * x - y * y)) for x, y in arc]
        v, f = rope(arc, .040 * (1 - .30 * np.abs(np.linspace(-1, 1, 9)) ** 3), 6, cap=1); Part('wink' + side, (0, 0, 0), 'eye' + side, rough=.003, shade=0).add(v, f, 'dark', .2)
        # Бровь длиннее к виску, к носу толще. Форма flat распрямляет её.
        x = np.linspace(-1, 1, 9); bend = np.stack([x * .25, .10 * (1 - x ** 2) - .04, -.05 * x ** 2], 1); flat = np.stack([x * .25, 0 * x, -.05 * x ** 2], 1); thick = .058 * (1 - .28 * np.abs(x) ** 2.5)
        v, f = rope(bend, thick, 7, cap=2); w, _ = rope(flat, thick, 7, cap=2); Part('brow' + side, at('brow'), 'head', rough=.006, shade=0).add(v, f, 'dark', .15, {'flat': w})
        v, f = ball((.365, .30, .12), sides=22, rows=4, cut=.6); Part('cheek' + side, at('cheek'), 'head', rough=.01, shade=.5).add(v, f, 'cheek')
        horn(side, s, at('horn'))
    for name in ('mouth', 'nose', 'lip'): Part(name, table[name]['open'][:3], 'head')
    p, n = spot(BASE, (0, 92)); hook('forehead', p, n, 'head'); tongue()


def hook(name, at, n, parent):
    """Готовая точка: сюда крепятся перемены зверя, Z смотрит наружу."""
    Part('at-' + name, at, parent).turn = aim(np.array(n, float), 0) if abs(n[1]) < .99 else turn(-90)


def lid_shell(r, up):
    """Веко: половина шара чуть больше глаза, край завёрнут валиком. Крутится вокруг X."""
    rows, sides = [], 14; prof = [(1.0, -4), (1.09, -7.5), (1.17, -3), (1.17, 14), (1.15, 48), (1.14, 89.5)]
    for k, lat in prof: a = lat * RAD; rows.append([(r * k * math.cos(a) * math.cos(t), up * r * k * math.sin(a), up * -r * k * math.cos(a) * math.sin(t)) for t in 2 * math.pi * np.arange(sides) / sides])
    return sheet(np.array(rows))


def horn(side, s, at):
    path = curve([(0, 0, -.12), (0, .0, .10), (s * .02, .035, .27), (s * -.02, .10, .42)], 8); t = np.linspace(0, 1, 8)
    thick = .20 * (1 - .50 * t ** 1.7) * (1 - .10 * bell(t - .50, .07)); v, f = rope(path, thick, 10, up=(0, 1, 0), cap=2)
    Part('horn' + side, at, 'head', rough=.012, shade=.6).add(v, f, 'knob')


def tongue():
    """Язык: толстая лопата с горбом и мягкой ложбинкой. Формы: lick облизывает верхнюю губу, out высунут вперёд, ball убран внутрь."""
    sides = 17; t = np.array([0, .08, .20, .34, .47, .55, .60, .66, .76, .86, .93, .975, 1.0]); n = len(t); tip = np.sqrt(np.clip(1 - np.clip((t - .62) / .38, 0, 1) ** 2.4, 0, 1)); root = np.sqrt(np.clip(1 - np.clip((.2 - t) / .2, 0, 1) ** 2, 0, 1)); ends = tip * root; ends[[0, -1]] = 0
    def body(points, wide, thick, groove=.16, fold=0):
        fine = curve(points, 60); way = np.linspace(0, 1, 60); path = np.stack([np.interp(t, way, fine[:, k]) for k in range(3)], 1); d = np.stack([np.interp(t, way, np.gradient(fine, axis=0)[:, k]) for k in range(3)], 1); d = unit(d); rows = []
        for i, (p, q, k) in enumerate(zip(path, d, ends)):
            nor = unit(np.cross(q, np.array([1.0, 0, 0]))); nor = -nor if nor @ np.array([0, 1, -.6]) < 0 else nor; w, h = np.interp(t[i], np.linspace(0, 1, len(wide)), wide) * k, np.interp(t[i], np.linspace(0, 1, len(thick)), thick) * k ** .75; row = []
            for j in range(sides):
                a = math.pi / 2 + 2 * math.pi * j / sides; x, y = math.cos(a), math.sin(a); up = max(0, y); row.append(p + np.array([1.0, 0, 0]) * x * w + nor * (y * h * (1 - groove * bell(x, .30) * up * step(.02, .3, t[i]) * (1 - step(.72, .98, t[i])) - fold * up * bell(t[i] - .60, .055))))
            rows.append(row)
        return np.array(rows)
    rest = body([(0, -.78, -.50), (0, -.60, -.14), (0, -.62, .26), (0, -.86, .72)], [.46, .62, .66, .60], [.30, .42, .40, .33], fold=.16)
    shapes = {
        'lick': body([(0, -.50, -.30), (0, -.50, .45), (0, -.16, 1.16), (0, .40, 1.34)], [.40, .40, .36, .31], [.24, .22, .15, .13]),
        'out': body([(0, -.46, -.40), (0, -.40, .30), (0, -.52, 1.00), (0, -1.00, 1.36)], [.42, .48, .48, .42], [.26, .26, .20, .15]),
        'ball': body([(0, -.30, -.50), (0, -.26, -.3), (0, -.26, -.1), (0, -.28, .10)], [.30, .34, .34, .28], [.10, .12, .12, .10]),
    }
    Part('at-tongue', (0, -.10, .98), 'tongue')      # сюда на миг ложится съеденное блюдо
    v, f = sheet(rest); col = np.empty((n, sides, 3))
    for i in range(n):
        for j in range(sides): a = math.pi / 2 + 2 * math.pi * j / sides; k = min(1, bell(math.cos(a), .26) * .4 * (math.sin(a) > 0) * (1 - step(.7, .95, t[i])) + .6 * (1 - step(.05, .45, t[i])) + .55 * bell(t[i] - .60, .04) * (math.sin(a) > 0)); col[i, j] = lin('tongue') * (1 - k) + lin('groove') * k
    Part('tongue', (0, 0, 0), 'head', rough=.012, shade=.3).add(v, f, col.reshape(-1, 3), .3, {k: s.reshape(-1, 3) for k, s in shapes.items()})


# --- тело --------------------------------------------------------------------
# Радиус, половина длины и место середины каждого сегмента. Ось сегмента вдоль Z, к голове.
SEGMENTS = [(1.29, .66, -.68), (1.26, .65, -1.36), (1.16, .62, -2.02), (1.00, .56, -2.63), (.78, .49, -3.15)]


def barrel(r, half, w, q, puff=0):
    """Точка пухлой бочки: w от задней стенки к передней (−90…90), q вокруг оси. puff поднимает над поверхностью. Низ приплюснут о землю."""
    k = np.abs(np.cos(w)) ** .86 * (r + puff); y = k * np.sin(q); low = -.78 * r; y = np.where(y < low, low + (y - low) * .6, y)
    return np.stack(np.broadcast_arrays(k * np.cos(q), y, half * np.sin(w)), -1)


def belt(w):
    """Докуда доходит кремовый живот: градусы от низа. Посередине сегмента выше, к складкам опускается."""
    return (78 - 22 * np.sin(w) ** 2) * RAD


def build_body():
    for i, (r, half, z) in enumerate(SEGMENTS, 1):
        seg = Part(f'seg{i}', (0, r * .95, z), rough=.02); sides, rows = (24, 8) if i < 4 else (18, 6)
        w = np.linspace(-math.pi / 2 if i == 5 else -.86, .60 if i == 1 else .86, rows + (3 if i == 5 else 1))[:, None]; q = (2 * math.pi * (np.arange(sides) + .5) / sides)[None]; P, W = barrel(r, half, w, q), w
        if i == 1: P = np.concatenate([P, P[-1:] * (.80, .80, 0) + (0, 0, -.16), P[-1:] * (.56, .56, 0) + (0, 0, -.36), P[-1:] * 0 + (0, 0, -.40)]); W = np.concatenate([w, np.full((3, 1), math.pi / 2)])
        # Зелёное под животом не видно никогда, поэтому его нет.
        v, f = sheet(P); deep = (np.abs(np.angle(np.exp(1j * (q + math.pi / 2)))) < belt(W) - 9 * RAD).ravel(); seg.add(v, [t for t in f if not deep[list(t)].all()], 'back')
        cols = np.concatenate([[-1, -.97, -.90], np.linspace(-.76, .76, 6 if i < 4 else 5), [.90, .97, 1]])
        puff = np.interp(1 - np.abs(cols), [0, .03, .09, .24], [-.05, .012, .036, .042])[None]; v, f = sheet(barrel(r, half, w, -math.pi / 2 + belt(w) * cols[None], puff), around=False); seg.add(v, f, 'belly')
        for s in (1, -1):
            a = (30 if i % 2 else 17) * RAD; n = np.array([s * math.cos(a), math.sin(a), 0]); v, f = ball((.215, .24, .155), n * r * .955, aim(n, 0), sides=18 if i < 4 else 11, rows=3, cut=.52); seg.add(v, f, 'knob')
        if i == 2: hook('back', (0, r, 0), (0, 1, 0), 'seg2')
        if i == 3: hook('left', (r, .1, 0), (1, 0, 0), 'seg3'); hook('right', (-r, .1, 0), (-1, 0, 0), 'seg3')
        k = 1 - .07 * (i - 1); v, f = ball((.18 * k, .23 * k, .19 * k), (0, r * .955, -.02), turn(-90), sides=13, rows=4, cut=.56); seg.add(v, f, 'knob')
    v, f = ball((1.04, 1.02, 1), sides=15, rows=6); Part('neck', (0, 1.26, -.3), rough=.02, shade=.35).add(v, f, 'back')
    r, half, z = SEGMENTS[-1]
    v, f = rope(curve([(0, 0, .15), (0, .06, -.12), (0, .22, -.36), (0, .42, -.46)], 5), np.interp(np.linspace(0, 1, 5), [0, .3, .75, 1], [.36, .33, .18, .15]), 10, up=(1, 0, 0), cap=1); tail = Part('tail', (0, r * .9, z - half * .62), rough=.012); tail.add(v, f, 'back')
    v, f = ball((.19, .19, .19), (0, .52, -.48), sides=10, rows=6); tail.add(v, f, 'knob'); hook('tail', (0, .71, -.48), (0, 1, 0), 'tail')
    for side, s in (('L', 1), ('R', -1)):
        paw(side, s); wing(side, s)
        for i in range(2, 6):
            r, half, z = SEGMENTS[i - 1]; v, f = rope(curve([(0, .16, 0), (s * .10, -.04, .03), (s * .13, -.19, .10)], 4), [.17, .19, .18, .16], 8, up=(0, 0, 1), cap=1)
            leg = Part(f'leg{i - 1}{side}', (s * r * .70, .33, z + .04), rough=.01); leg.add(v, f, 'paw', solid=True); v, f = ball((.115, .09, .08), (s * .15, -.225, .215), sides=7, rows=4); leg.add(v, f, 'toe')


def build_bits():
    """Мелочь вокруг зверя: крошка, капля слюны, пузырь из носа. Код показывает их, когда нужно."""
    v, f = ball((.075, .062, .07), sides=5, rows=4); Part('crumb', shade=0, rough=.03).add(v, f, '#ffffff')
    v, f = rope([(0, .10, 0), (0, .02, 0), (0, -.06, 0)], [.012, .045, .062], 7, cap=1); Part('drop', material='bubble', rough=0, shade=0).add(v, f, '#c2ebff')
    v, f = ball(.5, (0, 0, .5), sides=12, rows=7); Part('bubble', material='bubble', rough=0, shade=0).add(v, f, '#c4e8fb')


def paw(side, s):
    """Передняя лапа: толстая колбаса от плеча к ступне, три пальца шариками."""
    p = Part('paw' + side, (s * 1.02, .84, .02), rough=.016); path = curve([(s * -.12, .10, -.16), (s * .10, -.10, -.04), (s * .18, -.36, .14), (s * .19, -.53, .42)], 7)
    v, f = rope(path, np.interp(np.linspace(0, 1, 7), [0, .3, .6, 1], [.36, .50, .47, .33]), 14, up=(1, 0, 0), cap=3); p.add(v, f, 'paw', solid=True)
    for k in (-1, 0, 1): v, f = ball((.145, .15, .17), (s * .19 + k * .20, -.68, .66 - .075 * abs(k)), turn(6, k * 18), sides=9, rows=6); p.add(v, f, 'toe')


def wing(side, s):
    """Крыло: зелёная рука Г-образно назад, под ней кремовая перепонка с тремя фестонами и двумя рёбрами. Чуть выгнуто наружу."""
    w = Part('wing' + side, (s * .40, 2.30, -1.02), rough=.008, shade=.6); bow = lambda y, z: s * (.10 * bell(z + .45, .7) * bell(y - .5, .6) + .10 * y)
    line = lambda pts, k: np.array([(bow(y, z), y, z) for z, y in curve([(a, b, 0) for a, b in pts], k)[:, :2]])
    arm = line([(.00, -.20), (.10, .22), (.15, .60), (.02, .90), (-.36, 1.02), (-.80, .90), (-1.16, .60)], 14); v, f = rope(arm, np.interp(np.linspace(0, 1, 14), [0, .22, .42, .62, 1], [.14, .155, .195, .145, .05]), 8, up=(1, 0, 0), cap=2); w.add(v, f, 'wing')
    tip = [(-1.15, .59), (-.95, .48), (-.85, .18), (-.62, .26), (-.43, -.09), (-.23, .03), (-.05, -.24)]; low = []
    for a, b, c in ((0, 1, 2), (2, 3, 4), (4, 5, 6)):
        q = np.array([tip[a], tip[b], tip[c]]); t = np.linspace(0, 1, 4)[:-1] if c < 6 else np.linspace(0, 1, 4); low += [(1 - x) ** 2 * q[0] + 2 * x * (1 - x) * q[1] + x * x * q[2] for x in t]
    low = np.array(low); top = curve([(z, y, 0) for z, y in ((-1.15, .60), (-.80, .89), (-.36, .99), (.0, .88), (.12, .58), (.08, .20), (.0, -.20))], len(low))[:, :2]
    for face in (1, -1):
        rows = []
        for t, puff in ((0, .03), (.45, .034), (.9, .032), (1, 0)): q = top * (1 - t) + low * t; rows.append(np.stack([[bow(y, z) for z, y in q] + face * np.full(len(q), puff), q[:, 1], q[:, 0]], 1))
        v, f = sheet(np.array(rows), around=False, flip=face < 0); w.add(v, f, 'skin')
    for a, b in (((.0, .86), (-.84, .21)), ((.08, .66), (-.43, -.05))):
        v, f = rope(line([a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .09), b], 5), np.linspace(.072, .046, 5), 6, up=(1, 0, 0), cap=1); w.add(v, f, 'rib')


# --- мягкая тень -------------------------------------------------------------
def shade(rays=int(os.environ.get('RAYS', 72)), reach=.85, power=.62):
    """Из каждой вершины расходятся лучи: чем больше упёрлось, тем темнее. Считаем в обычной позе, с землёй."""
    golden = math.pi * (3 - math.sqrt(5)); dirs = []
    for i in range(rays): z = math.sqrt(1 - (i + .5) / rays); r = math.sqrt(1 - z * z); dirs.append((math.cos(golden * i) * r, math.sin(golden * i) * r, z))
    dirs = np.array(dirs); verts, faces, n = [], [], 0
    for p in PARTS:
        if not p.v or p.material != 'matte' or p.name in ('crumb', 'neck') or p.name[:-1] in ('lid', 'under', 'wink', 'pupil'): continue
        verts.append(p.V @ p.turn.T + p.world()); faces += (p.F + n).tolist(); n += len(p.V)
    ground = [(-9, 0, -9), (9, 0, -9), (9, 0, 9), (-9, 0, 9)]; tree = BVHTree.FromPolygons([tuple(v) for v in np.vstack(verts)] + ground, faces + [(n, n + 1, n + 2, n + 3)])
    for p in PARTS:
        if not p.v or not p.shade: continue
        V, N = p.V @ p.turn.T + p.world(), p.N @ p.turn.T; x = unit(np.cross(N, np.where(np.abs(N[:, 1:2]) < .9, (0, 1.0, 0), (1.0, 0, 0)))); y = np.cross(N, x)
        ways = dirs[None, :, :1] * x[:, None] + dirs[None, :, 1:2] * y[:, None] + dirs[None, :, 2:] * N[:, None]; from_ = V + N * .012
        dark = np.zeros(len(V)); under = np.zeros(len(V), bool)
        for i in range(len(V)):
            o, hit, close = Vector(from_[i]), 0, 0
            for d in ways[i].tolist():
                q = tree.ray_cast(o, d, reach)[3]
                if q is not None: hit += 1 - (q / reach) ** 1.5; close += q < .22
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


# --- выгрузка ----------------------------------------------------------------
def write(path):
    """Свой .glb: положения во float, нормали и цвета в байтах, формы разницей от обычной позы. Three.js читает его без распаковщика."""
    blob, views, acc, meshes, nodes = bytearray(), [], [], [], []
    def put(x, kind, code, target=None, **extra):
        while len(blob) % 4: blob.append(0)
        view = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': x.nbytes}
        if target: view['target'] = target
        if target == 34962: view['byteStride'] = x.shape[1] * x.itemsize
        blob.extend(x.tobytes()); views.append(view); acc.append({'bufferView': len(views) - 1, 'componentType': code, 'count': len(x), 'type': kind, **extra}); return len(acc) - 1
    def place(x): x = x.astype(np.float32); return put(x, 'VEC3', 5126, 34962, min=x.min(0).tolist(), max=x.max(0).tolist())
    def way(x): out = np.zeros((len(x), 4), np.int8); out[:, :3] = np.round(np.clip(x, -1, 1) * 127); return put(out, 'VEC3', 5120, 34962, normalized=True)
    mats = sorted({p.material for p in PARTS if p.v}, key=('matte', 'bubble').index); look = {'matte': dict(roughnessFactor=.82, metallicFactor=0), 'bubble': dict(roughnessFactor=.16, metallicFactor=0, baseColorFactor=[1, 1, 1, .7])}
    index = {p.name: i + 1 for i, p in enumerate(PARTS)}; nodes.append({'name': 'beast', 'children': [index[p.name] for p in PARTS if not p.parent]})
    for p in PARTS:
        node = {'name': p.name, 'translation': [round(float(x), 5) for x in p.at]}; kids = [index[q.name] for q in PARTS if q.parent == p.name]
        if kids: node['children'] = kids
        if p.extras: node['extras'] = p.extras
        if not np.allclose(p.turn, np.eye(3)): node['rotation'] = [round(float(x), 5) for x in quat(p.turn)]
        if p.v:
            col = np.round(np.clip(p.C, 0, 1) * 255).astype(np.uint8); prim = {'attributes': {'POSITION': place(p.V), 'NORMAL': way(p.N), 'COLOR_0': put(col, 'VEC4', 5121, 34962, normalized=True)},
                'indices': put(p.F.reshape(-1, 1).astype(np.uint16), 'SCALAR', 5123, 34963), 'material': mats.index(p.material)}; mesh = {'name': p.name, 'primitives': [prim]}
            if p.S: prim['targets'] = [{'POSITION': place(s - p.V), 'NORMAL': way(p.SN[k] - p.N)} for k, s in p.S.items()]; mesh['weights'] = [0] * len(p.S); mesh['extras'] = {'targetNames': list(p.S)}
            meshes.append(mesh); node['mesh'] = len(meshes) - 1
        nodes.append(node)
    g = {'asset': {'version': '2.0', 'generator': 'beast.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}],
         'materials': [{'name': m, 'pbrMetallicRoughness': look[m], **({'alphaMode': 'BLEND'} if m == 'bubble' else {})} for m in mats], 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
    text = json.dumps(g, separators=(',', ':'), ensure_ascii=False).encode(); text += b' ' * (-len(text) % 4); blob += b'\0' * (-len(blob) % 4); os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(blob), b'BIN\0') + blob)


def main():
    noise.seed_set(7); table = spots()
    Part('head', HEAD, extras={'spots': table}); build_head(); build_face(table); build_body(); build_bits()
    for p in PARTS: p.bake()
    # Поворот деталей лица для расчёта тени и витрины берём из той же таблицы, что и код.
    for name, row in table.items():
        x, y, z, w = row['open'][3:]; m = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        for q in PARTS:
            if name in (q.name, q.parent): q.turn = m
    shade()
    for p in PARTS:
        if p.parent and p.parent.startswith('eye'): p.turn = np.eye(3)
    write(OUT); total = sum(len(p.F) for p in PARTS if p.v)
    print(f'ГОТОВО beast.glb: частей {sum(1 for p in PARTS if p.v)}, треугольников {total}, {os.path.getsize(OUT) // 1024} КБ')
    print('  ' + ', '.join(f'{p.name} {len(p.F)}' for p in PARTS if p.v))


main()
