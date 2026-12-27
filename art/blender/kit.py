"""Набор форм для низкополигональных зданий. Работает без окна и без рендера:

    blender -b --factory-startup -P art/blender/buildings.py

Пример рецепта:

    import sys, os; sys.path.insert(0, os.path.dirname(__file__))
    import kit as K
    K.start(palette={'wall': '#ead9b5', 'roof': '#b4482f', 'wood': '#6d4629', 'glow': '#ffc766'})
    with K.model('bakery') as m:
        m.box('wall', (.62, .5, .4))
        m.gable('roof', (.74, .62, .26), at=(0, 0, .4))
        m.window(at=(.16, -.25, .16))
        m.door(at=(-.14, -.25, 0))
        with m.move((.2, .1, .5)): m.box('stone', (.1, .1, .3))
    K.export('public/models/buildings.glb')

Правила: клетка 1×1, низ на нуле, перед смотрит на -Y. Цвет и мягкая тень лежат в вершинах.
Материалы общие: matte, metal, glass, glow. Имя цвета с приставкой выбирает материал: 'metal:gold', 'glow:lamp'.
"""
import math, os, random
import bpy, bmesh
from contextlib import contextmanager
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from slim import slim

PAL, MATS, MODELS, RAW = {}, {}, [], {}
SLOTS = ['matte', 'metal', 'glass', 'glow']
AO_RAYS, AO_DIST, AO_POWER = 28, 0.3, 0.8
AO_CELL = .2   # грани крупнее этого делятся, чтобы тень ложилась у углов, а не на всю стену
_dirs = []


def _lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def color(value):
    v = PAL.get(value, value)
    if isinstance(v, str):
        v = v.lstrip('#'); return tuple(_lin(int(v[i:i + 2], 16) / 255) for i in (0, 2, 4))
    return tuple(v[:3])


def start(palette=None, seed=1, metal=(.9, .32), glass=(.1, .12), glow=1.3):
    """Чистая сцена, палитра и четыре общих материала. metal и glass это (металличность, шероховатость)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(seed); PAL.clear(); PAL.update(palette or {}); MATS.clear(); MODELS.clear(); RAW.clear(); _dirs.clear()
    golden = math.pi * (3 - math.sqrt(5))
    for i in range(AO_RAYS):
        z = 1 - (i + .5) / AO_RAYS; r = math.sqrt(1 - z * z)
        _dirs.append(Vector((math.cos(golden * i) * r, math.sin(golden * i) * r, z)))
    for name in SLOTS:
        mat = bpy.data.materials.new(name); mat.use_nodes = True
        nt = mat.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Color'
        nt.links.new(vc.outputs['Color'], b.inputs['Base Color'])
        m, r = {'metal': metal, 'glass': glass}.get(name, (0, .82)); b.inputs['Metallic'].default_value = m; b.inputs['Roughness'].default_value = r
        if name == 'glow':
            nt.links.new(vc.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glow
        MATS[name] = mat


class Model:
    def __init__(self, name):
        self.name, self.bm, self.stack = name, bmesh.new(), [Matrix()]
        # Именно float_color: байтовый слой Blender считает sRGB, и цвета темнеют вдвое.
        self.col = self.bm.loops.layers.float_color.new('Color')

    # --- положение -------------------------------------------------------------
    @contextmanager
    def move(self, at=(0, 0, 0), rot=0, tilt=(0, 0), scale=1):
        """Всё внутри блока сдвинуто, повёрнуто (градусы вокруг Z), наклонено (вокруг X и Y) и отмасштабировано."""
        s = scale if isinstance(scale, (tuple, list)) else (scale,) * 3
        m = Matrix.Translation(at) @ Matrix.Rotation(math.radians(rot), 4, 'Z') @ Matrix.Rotation(math.radians(tilt[0]), 4, 'X') @ Matrix.Rotation(math.radians(tilt[1]), 4, 'Y') @ Matrix.Diagonal((*s, 1))
        self.stack.append(self.stack[-1] @ m)
        try: yield self
        finally: self.stack.pop()

    def ring(self, count, radius, start=0):
        """Обход по кругу: for i, _ in m.ring(8, .4): m.box(...). Предмет смотрит наружу."""
        for i in range(count):
            a = start + 360 * i / count
            with self.move((math.cos(math.radians(a - 90)) * radius, math.sin(math.radians(a - 90)) * radius, 0), rot=a): yield i, a

    # --- основа ----------------------------------------------------------------
    def poly(self, paint, verts, faces, at=(0, 0, 0), rot=0, bevel=0, jitter=.03, smooth=False, tilt=(0, 0), toward=None, recalc=True):
        """Любая форма из вершин и граней. paint: имя цвета, '#hex' или 'metal:имя'. toward: куда смотрит плоская наклейка, без него на -Y. recalc=False для незамкнутых листов."""
        slot, _, c = paint.rpartition(':') if isinstance(paint, str) else ('', '', paint); slot = slot or 'matte'; base = color(c)
        with self.move(at, rot, tilt): M = self.stack[-1].copy()
        tmp = bmesh.new(); vs = [tmp.verts.new(v) for v in verts]
        for f in faces: tmp.faces.new([vs[i] for i in f])
        for v in [v for v in tmp.verts if not v.link_faces]: tmp.verts.remove(v)   # лишние точки не двигаются вместе с формой
        if recalc: bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        # У плоской грани нет «наружу»: без этого она может отвернуться и пропасть.
        if toward or len(faces) == 1:
            tmp.normal_update(); t = Vector(toward or (0, -1, 0)); bmesh.ops.reverse_faces(tmp, faces=[f for f in tmp.faces if f.normal.dot(t) < 0])
        if bevel:
            sharp = [e for e in tmp.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5]
            bmesh.ops.bevel(tmp, geom=sharp, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
        mesh = bpy.data.meshes.new('tmp'); tmp.to_mesh(mesh); tmp.free()
        old = len(self.bm.faces); self.bm.from_mesh(mesh); bpy.data.meshes.remove(mesh); self.bm.faces.ensure_lookup_table()
        new = self.bm.faces[old:]; seen = set()
        for f in new:
            k = 1 + random.uniform(-jitter, jitter); f.material_index = SLOTS.index(slot); f.smooth = smooth
            for l in f.loops:
                l[self.col] = (*(min(1, x * k) for x in base), 1)
                if l.vert not in seen: seen.add(l.vert); l.vert.co = M @ l.vert.co
        if M.determinant() < 0: bmesh.ops.reverse_faces(self.bm, faces=new)
        return new

    # --- простые тела ----------------------------------------------------------
    def box(self, paint, size, at=(0, 0, 0), rot=0, bevel=.012, taper=1, **k):
        """Коробка стоит на точке at. taper меньше 1 сужает верх."""
        x, y, z = size[0] / 2, size[1] / 2, size[2]; t = taper if isinstance(taper, (tuple, list)) else (taper, taper)
        v = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x * t[0], -y * t[1], z), (x * t[0], -y * t[1], z), (x * t[0], y * t[1], z), (-x * t[0], y * t[1], z)]
        return self.poly(paint, v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], at, rot, bevel, **k)

    def lathe(self, paint, profile, sides=12, at=(0, 0, 0), rot=0, turn=0, open=False, **k):
        """Тело вращения: profile это список (радиус, высота) снизу вверх. open=True: без крышек, для колец и чаш."""
        v, f, rows = [], [], []
        for r, z in profile:
            if r < 1e-5: rows.append([len(v)]); v.append((0, 0, z))
            else:
                rows.append(list(range(len(v), len(v) + sides)))
                v += [(math.cos(2 * math.pi * (i + turn) / sides) * r, math.sin(2 * math.pi * (i + turn) / sides) * r, z) for i in range(sides)]
        for a, b in zip(rows, rows[1:]):
            for i in range(sides):
                j = (i + 1) % sides
                if len(a) == 1 and len(b) == 1: continue
                if len(a) == 1: f.append((a[0], b[j], b[i]))
                elif len(b) == 1: f.append((a[i], a[j], b[0]))
                else: f.append((a[i], a[j], b[j], b[i]))
        if len(rows[0]) > 1 and not open: f.append(tuple(reversed(rows[0])))
        if len(rows[-1]) > 1 and not open: f.append(tuple(rows[-1]))
        return self.poly(paint, v, f, at, rot, **k)

    def cyl(self, paint, r, height, at=(0, 0, 0), sides=12, top=None, bevel=0, **k):
        return self.lathe(paint, [(r, 0), (r if top is None else top, height)], sides, at, bevel=bevel, **k)

    def cone(self, paint, r, height, at=(0, 0, 0), sides=10, **k): return self.lathe(paint, [(r, 0), (0, height)], sides, at, **k)

    def dome(self, paint, r, at=(0, 0, 0), sides=12, rows=4, squash=1, **k):
        return self.lathe(paint, [(r * math.cos(math.pi / 2 * i / rows), r * squash * math.sin(math.pi / 2 * i / rows)) for i in range(rows)] + [(0, r * squash)], sides, at, **k)

    def ball(self, paint, r, at=(0, 0, 0), sides=8, rows=5, squash=1, **k):
        p = [(0, -r * squash)] + [(r * math.sin(math.pi * i / rows), -r * squash * math.cos(math.pi * i / rows)) for i in range(1, rows)] + [(0, r * squash)]
        return self.lathe(paint, p, sides, at, **k)

    def extrude(self, paint, outline, depth, at=(0, 0, 0), rot=0, flat=False, **k):
        """Плоский контур (x, z) вытягивается вдоль Y на depth. flat=True: контур (x, y) вытягивается вверх."""
        n = len(outline); d = depth / 2
        if flat: v = [(x, y, 0) for x, y in outline] + [(x, y, depth) for x, y in outline]
        else: v = [(x, -d, z) for x, z in outline] + [(x, d, z) for x, z in outline]
        return self.poly(paint, v, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], at, rot, **k)

    def beam(self, paint, a, b, w=.04, **k):
        """Брус между двумя точками."""
        a, b = Vector(a), Vector(b); d = b - a; q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        self.stack.append(self.stack[-1] @ Matrix.Translation(a) @ q)
        try: return self.box(paint, (w, w, d.length), bevel=k.pop('bevel', .006), **k)
        finally: self.stack.pop()

    # --- крыши -----------------------------------------------------------------
    def gable(self, paint, size, at=(0, 0, 0), rot=0, thick=.045, wall=None, **k):
        """Двускатная крыша, конёк вдоль X. wall закрашивает фронтоны цветом стены."""
        x, y, z = size[0] / 2, size[1] / 2, size[2]
        with self.move(at, rot):
            for s in (-1, 1):
                p = [(s * y, 0), (0, z), (0, z + thick), (s * (y + thick * .9), -thick * .1)]
                self.poly(paint, [(sx * x, a, b) for sx in (-1, 1) for a, b in p], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], bevel=.008, **k)
            if wall: self.poly(wall, [(sx * (x - .05), a, b) for sx in (-1, 1) for a, b in ((-y * .93, 0), (y * .93, 0), (0, z * .97))], [(0, 1, 2), (5, 4, 3), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)])

    def hip(self, paint, size, at=(0, 0, 0), rot=0, ridge=.35, **k):
        """Вальмовая крыша. ridge это доля длины у конька, 0 даёт шатёр."""
        x, y, z = size[0] / 2, size[1] / 2, size[2]; r = x * ridge; e = .04
        v = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, e), (x, -y, e), (x, y, e), (-x, y, e), (-r, 0, z), (r, 0, z)]
        if ridge <= 0: v = v[:8] + [(0, 0, z)]; top = [(4, 5, 8), (5, 6, 8), (6, 7, 8), (7, 4, 8)]
        else: top = [(4, 5, 9, 8), (5, 6, 9), (6, 7, 8, 9), (7, 4, 8)]
        return self.poly(paint, v, [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + top, at, rot, bevel=.008, **k)

    def spire(self, paint, r, height, at=(0, 0, 0), sides=8, flare=.18, **k):
        """Острая крыша башни с отгибом внизу."""
        return self.lathe(paint, [(r, 0), (r * (1 - flare), height * .16), (0, height)], sides, at, turn=.5, **k)

    # --- детали ----------------------------------------------------------------
    def window(self, at=(0, 0, 0), size=(.09, .13), rot=0, frame='wood', pane='glow:glow', arch=False, depth=.025):
        """Окно на стене, которая смотрит на -Y. at это середина низа окна."""
        w, hgt = size
        with self.move(at, rot):
            if arch:
                pts = [(-w / 2, 0), (w / 2, 0)] + [(w / 2 * math.cos(a), hgt - w / 2 + w / 2 * math.sin(a)) for a in (0, math.pi / 4, math.pi / 2, 3 * math.pi / 4, math.pi)]
                big = [(x * 1.32, z if z > 0 else -.02) if z <= 0 else (x * 1.32, z + w * .14) for x, z in pts]
                self.extrude(frame, big, depth); self.extrude(pane, pts, depth, at=(0, -.008, 0), jitter=.06)
            else:
                self.box(frame, (w * 1.35, depth, hgt * 1.2), at=(0, 0, -hgt * .1), bevel=.005); self.box(pane, (w, depth, hgt), at=(0, -.008, 0), bevel=0, jitter=.06)
                self.box(frame, (w * .1, depth, hgt), at=(0, -.013, 0), bevel=0)

    def door(self, at=(0, 0, 0), size=(.13, .23), rot=0, paint='wood', frame='stone'):
        w, hgt = size
        with self.move(at, rot):
            self.box(frame, (w * 1.35, .03, hgt * 1.12), bevel=.006); self.box(paint, (w, .03, hgt), at=(0, -.01, 0), bevel=.006); self.ball('metal:metal', .012, at=(w * .3, -.03, hgt * .5), sides=5, rows=3)

    def chimney(self, at=(0, 0, 0), size=(.1, .1, .28), paint='stone', cap='dark'):
        with self.move(at):
            self.box(paint, size, bevel=.01); self.box(cap, (size[0] * 1.3, size[1] * 1.3, .035), at=(0, 0, size[2]), bevel=.008)

    def steps(self, paint, width, count=3, rise=.03, run=.045, at=(0, 0, 0), rot=0):
        """Ступени поднимаются к стене: верхняя примыкает к точке at, спуск идёт в сторону -Y."""
        with self.move(at, rot):
            for i in range(count): self.box(paint, (width, run * (count - i), rise * (i + 1)), at=(0, -run * (count - i) / 2, 0), bevel=0)

    def fence(self, paint, a, b, height=.12, gap=.1):
        a, b = Vector(a), Vector(b); d = b - a; n = max(1, round(d.length / gap))
        for i in range(n + 1): self.box(paint, (.022, .022, height), at=a + d * (i / n), bevel=0)
        for z in (.45, .8): self.beam(paint, a + Vector((0, 0, height * z)), b + Vector((0, 0, height * z)), .014, bevel=0)

    def tree(self, at=(0, 0, 0), r=.13, height=.36, leaf='leaf', trunk='wood', kind='round'):
        with self.move(at, rot=random.uniform(0, 360)):
            self.cyl(trunk, r * .16, height * .4, sides=5, top=r * .11)
            if kind == 'pine':
                for i in range(3): self.cone(leaf, r * (1 - i * .24), height * .42, at=(0, 0, height * (.22 + i * .24)), sides=7)
            elif kind == 'cypress': self.lathe(leaf, [(0, height * .12), (r * .42, height * .34), (r * .34, height * .7), (0, height * 1.15)], 7)
            else:
                self.ball(leaf, r, at=(0, 0, height * .66), sides=7, rows=4, jitter=.07); self.ball(leaf, r * .66, at=(r * .55, r * .2, height * .52), sides=6, rows=4, jitter=.07)

    def barrel(self, at=(0, 0, 0), r=.055, height=.13, paint='wood', hoop='metal:metal'):
        with self.move(at):
            self.lathe(paint, [(r * .8, 0), (r, height * .5), (r * .8, height)], 9)
            for z in (.2, .72): self.lathe(hoop, [(r * .93, height * z), (r * 1.03, height * (z + .04)), (r * .95, height * (z + .1))], 9)

    def crate(self, at=(0, 0, 0), s=.12, paint='wood', rot=0):
        with self.move(at, rot):
            self.box(paint, (s, s, s), bevel=.004)
            for x in (-1, 1): self.box('dark', (s * .14, s * 1.06, s * 1.03), at=(x * s * .43, 0, 0), bevel=0)

    def gear(self, paint, r, teeth=10, thick=.04, hole=.3, at=(0, 0, 0), rot=0):
        """Шестерня лежит плашмя, ось вверх."""
        pts = []
        for i in range(teeth):
            for da, k in ((-.34, .82), (-.2, 1), (.2, 1), (.34, .82)): a = 2 * math.pi * (i + da) / teeth; pts.append((math.cos(a) * r * k, math.sin(a) * r * k))
        with self.move(at, rot):
            self.extrude(paint, pts, thick, flat=True, jitter=.02); self.cyl('dark', r * hole, thick * 1.15, sides=10)
            for i, _ in self.ring(4, r * .52): self.cyl('dark', r * .13, thick * 1.06, sides=6)

    def sails(self, at=(0, 0, 0), r=.42, blades=4, paint='cloth', wood='wood', turn=20, width=.13):
        """Крылья мельницы, смотрят на -Y."""
        with self.move(at):
            self.lathe(wood, [(.035, 0), (.035, .06), (0, .08)], 7, tilt=(90, 0))
            for i in range(blades):
                with self.move((0, -.05, 0), tilt=(0, turn + 360 * i / blades)):
                    self.box(wood, (.022, .022, r), bevel=0); self.box(paint, (width, .012, r * .74), at=(width * .48, 0, r * .22), bevel=0)
                    for z in (.24, .5, .76, .95): self.box(wood, (width, .018, .012), at=(width * .48, 0, r * z), bevel=0)

    def banner(self, paint, at=(0, 0, 0), size=(.12, .26), rot=0, pole=False):
        w, hgt = size
        with self.move(at, rot):
            if pole: self.cyl('wood', .012, hgt * 2.1, sides=5)
            self.extrude(paint, [(-w / 2, 0), (0, hgt * .16), (w / 2, 0), (w / 2, hgt), (-w / 2, hgt)], .012, at=(w / 2 if pole else 0, 0, hgt if pole else 0))

    # --- сборка ----------------------------------------------------------------
    def finish(self, ao=True, ground=True):
        bm = self.bm
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        raw = bpy.data.meshes.new(self.name + '.raw'); bm.to_mesh(raw); RAW[self.name] = raw
        if ao:
            for _ in range(2):
                long = [e for e in bm.edges if e.calc_length() > AO_CELL and any(f.calc_area() > AO_CELL ** 2 * .9 for f in e.link_faces)]
                if long: bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
            bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
            self._shade(ground)
        mesh = bpy.data.meshes.new(self.name); bm.to_mesh(mesh); bm.free()
        for s in SLOTS: mesh.materials.append(MATS[s])
        used = sorted({p.material_index for p in mesh.polygons})
        remap = {old: new for new, old in enumerate(used)}; idx = [remap[p.material_index] for p in mesh.polygons]
        for i in reversed(range(len(SLOTS))):
            if i not in used: mesh.materials.pop(index=i)
        mesh.polygons.foreach_set('material_index', idx)
        mesh.color_attributes.active_color_index = 0
        ob = bpy.data.objects.new(self.name, mesh); bpy.context.scene.collection.objects.link(ob); MODELS.append(ob); return ob

    def _shade(self, ground):
        """Затенение в вершинах: из каждой вершины расходятся лучи, чем больше упёрлось, тем темнее."""
        bm = self.bm; bm.normal_update(); bm.verts.ensure_lookup_table()
        vs = [v.co.copy() for v in bm.verts]; fs = [[v.index for v in f.verts] for f in bm.faces]
        if ground:
            n = len(vs); vs += [Vector(c) for c in ((-3, -3, -.002), (3, -3, -.002), (3, 3, -.002), (-3, 3, -.002))]; fs.append([n, n + 1, n + 2, n + 3])
        tree = BVHTree.FromPolygons(vs, fs); cache = {}
        for f in bm.faces:
            if SLOTS[f.material_index] == 'glow': continue
            n = f.normal; q = n.to_track_quat('Z', 'Y'); c = f.calc_center_median()
            for l in f.loops:
                key = (l.vert.index, round(n.x, 2), round(n.y, 2), round(n.z, 2)); k = cache.get(key)
                if k is None:
                    p = l.vert.co.lerp(c, .22) + n * .004; hit = 0
                    for d in _dirs:
                        r = tree.ray_cast(p, q @ d, AO_DIST)
                        if r[0] is not None: hit += 1 - r[3] / AO_DIST * .7
                    k = cache[key] = 1 - AO_POWER * max(0, min(1, hit / len(_dirs) * 1.25 - .12))
                r_, g_, b_, a_ = l[self.col]; l[self.col] = (r_ * k, g_ * (k * .985), b_ * (k * .97 + .012), a_)


@contextmanager
def model(name, ao=True, ground=True):
    m = Model(name)
    yield m
    m.finish(ao, ground)


def triangles(ob): return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def ruin(source, name, height=.34, seed=0, dust='#9a8a70', amount=.4, rubble=7):
    """Руина из модели source (имя или объект): стены обломаны на разной высоте, внутри пусто, рядом обломки."""
    src = source if isinstance(source, str) else source.name; rnd = random.Random(f'{name}{seed}')
    out = Model(name); d = Vector(color(dust)); parts = 5; turn = rnd.uniform(0, 1)
    glow = [m.name for m in MATS.values()].index('glow')
    for i in range(parts):
        bm = bmesh.new(); bm.from_mesh(RAW[src]); a0, a1 = (2 * math.pi * (i + turn + k) / parts for k in (0, 1))
        cuts = [(Vector((0, 0, 0)), Vector((math.sin(a0), -math.cos(a0), 0))), (Vector((0, 0, 0)), Vector((-math.sin(a1), math.cos(a1), 0)))]
        am = (a0 + a1) / 2; h = height * rnd.choice((.45, .7, 1, 1.25, 1.5))
        cuts.append((Vector((math.cos(am) * .25, math.sin(am) * .25, h)), Vector((rnd.uniform(-.35, .35), rnd.uniform(-.35, .35), 1)).normalized()))
        for j, (co, no) in enumerate(cuts):
            r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True, dist=1e-5)
            if j < 2: continue
            layer = bm.loops.layers.float_color.active; edges = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_boundary]
            caps = bmesh.ops.holes_fill(bm, edges=edges, sides=0)['faces'] if edges else []
            for f in caps:
                near = [l[layer] for e in f.edges for g in e.link_faces if g is not f for l in g.loops]
                tone = Vector([sum(c[k] for c in near) / len(near) for k in range(3)]) if near else d
                for l in f.loops: l[layer] = (*(tone * .8), 1)
            for f in [f for f in caps if f.calc_area() > .012]:
                try: bmesh.ops.inset_region(bm, faces=[f], thickness=.04, depth=0, use_even_offset=True); bmesh.ops.translate(bm, verts=f.verts, vec=(0, 0, -min(.2, h * .6)))
                except Exception: pass
        mesh = bpy.data.meshes.new('part'); bm.to_mesh(mesh); bm.free(); out.bm.from_mesh(mesh); bpy.data.meshes.remove(mesh)
    out.col = out.bm.loops.layers.float_color.active; tones = []
    for f in out.bm.faces:
        if f.material_index == glow: f.material_index = 0; [l.__setitem__(out.col, (.03, .03, .035, 1)) for l in f.loops]
        for l in f.loops:
            c = Vector(l[out.col][:3]); g = c.x * .3 + c.y * .59 + c.z * .11
            l[out.col] = (*c.lerp(Vector((g, g, g)), .3).lerp(d, amount if f.normal.z > .5 else amount * .5), 1)
        if f.calc_area() > .02: tones.append(tuple(f.loops[0][out.col][:3]))
    for i in range(rubble):
        s = rnd.uniform(.035, .09); a = rnd.uniform(0, 2 * math.pi); r = rnd.uniform(.3, .44); tone = rnd.choice(tones or [tuple(d)])
        out.box(tone, (s, s * rnd.uniform(.6, 1.2), s * rnd.uniform(.5, .9)), at=(math.cos(a) * r, math.sin(a) * r, 0), rot=rnd.uniform(0, 90), bevel=.004)
    out.finish(); return MODELS[-1]


def export(path, names=None):
    """Все модели или названные names складываются в один .glb, каждая отдельным узлом."""
    path = os.path.abspath(path); os.makedirs(os.path.dirname(path), exist_ok=True)
    obs = [o for o in MODELS if not names or o.name in names]
    for o in bpy.context.scene.objects: o.select_set(o in obs)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
        export_vertex_color='MATERIAL', export_texcoords=False, export_animations=False, export_skins=False, export_morph=False)
    slim(path)
    total = sum(triangles(o) for o in obs)
    print(f'ГОТОВО {path}: моделей {len(obs)}, треугольников {total}, {os.path.getsize(path) // 1024} КБ')
    for o in obs: print(f'  {o.name}: {triangles(o)}')
