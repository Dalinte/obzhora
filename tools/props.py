#!/usr/bin/env python3
"""Предметы экрана из art/images/{belly,trays,small,wide,menu,marks,meal}.png в public/ui/*.webp.

    python3 tools/props.py        собрать всё и записать размеры и контур живота в src/ui/pictures.ts

Растягиваемым предметам (свиток, скатерть, карточка, табличка, ленты) середину выравниваем:
глубокие вмятины при растяжке превращаются в полосы.
"""
import json, re
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from pictures import MARKS, ROOT, SMALL, clean, cut, shrink

PAPER = np.array([252, 233, 198], np.float32)  # пергамент из палитры: на нём читаются все цвета смысла
arr = lambda im: np.asarray(im.convert('RGBA')).astype(np.float32)
img = lambda a: Image.fromarray(a.clip(0, 255).round().astype(np.uint8))
sizes = {}


def save(name, im, width, q=86):
    if im.width > width: im = shrink(im, width, im.height * width / im.width)
    im.save(ROOT / f'public/ui/{name}.webp', quality=q, alpha_quality=90, method=6); sizes[name] = im.size
    return im


def paper(im):
    """Пергамент светлее: у него синий не ниже половины красного, у латуни и дерева намного ниже."""
    a = arr(im); rgb = a[..., :3]; k = np.clip((rgb[..., 2] / np.maximum(rgb[..., 0], 1) - .42) / .16, 0, 1)[..., None]
    mid = np.median(rgb[(k[..., 0] > .9) & (a[..., 3] > 250)], 0); a[..., :3] = rgb * (1 + k * (PAPER / mid - 1)); return img(a)


def calm(im, box, keep=.3, reach=22):
    """Сгладить вмятины у материала, который занимает середину box (доли ширины и высоты)."""
    a = arr(im); H, W = a.shape[:2]; rgb = a[..., :3]
    mid = np.median(rgb[int(box[1] * H):int(box[3] * H), int(box[0] * W):int(box[2] * W)].reshape(-1, 3), 0)
    w = np.clip(1 - (np.abs(rgb - mid).max(-1) - reach) / 30, 0, 1); w = np.asarray(Image.fromarray((w * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))) / 255
    a[..., :3] = rgb + (mid - rgb) * (1 - keep) * w[..., None]; return img(a)


def grow(m, n):
    for _ in range(abs(n)):
        s = m if n > 0 else ~m; g = s.copy(); g[1:] |= s[:-1]; g[:-1] |= s[1:]; g[:, 1:] |= s[:, :-1]; g[:, :-1] |= s[:, 1:]; m = g if n > 0 else ~g
    return m


def blob(m, seed):
    """Связная область маски вокруг точки seed (x, y): волна заполняет строки и столбцы целиком."""
    out = np.zeros_like(m); out[seed[1], seed[0]] = m[seed[1], seed[0]]
    while True:
        n = out.sum()
        for axis in (0, 1):
            for flip in (False, True):
                o, k = (np.flip(out, axis), np.flip(m, axis)) if flip else (out, m)
                i = np.arange(m.shape[axis]); i = i[:, None] if axis == 0 else i[None, :]
                last_o = np.maximum.accumulate(np.where(o, i, -1), axis); last_gap = np.maximum.accumulate(np.where(~k, i, -1), axis)
                r = k & (last_o > last_gap); out = np.flip(r, axis) if flip else r
        if out.sum() == n: return out


def outline(m, points=64):
    """Контур области по часовой стрелке, сглаженный, points точек. Для SVG."""
    p = np.pad(m, 1); H, W = p.shape; y = int(np.argmax(p.any(1))); x = int(np.argmax(p[y])); start = (y, x); d = 0; path = []
    dirs = [(0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1)]
    while True:
        path.append((x - 1, y - 1))
        for i in range(8):
            t = (d + 6 + i) % 8; ny, nx = y + dirs[t][0], x + dirs[t][1]
            if p[ny, nx]: y, x, d = ny, nx, t; break
        if (y, x) == start: break
    c = np.array(path, float); n = 9; c = sum(np.roll(c, k, 0) for k in range(-n, n + 1)) / (2 * n + 1)
    at = np.linspace(0, len(c), points, endpoint=False).astype(int); return c[at]


def belly():
    im = Image.open(ROOT / 'art/images/belly.png'); a = clean(im); full = img(a); box = full.getbbox(); a = a[box[1]:box[3], box[0]:box[2]]
    k = 660 / a.shape[0]; a = arr(shrink(img(a), a.shape[1] * k, 660)); H, W = a.shape[:2]; rgb = a[..., :3]; yy, xx = np.mgrid[:H, :W]
    glass = (rgb[..., 2] >= rgb[..., 0] - 4) & (a[..., 3] > 200)
    seed = (int(W * .72), int(H * .62)); inner = blob(glass, seed); inner = grow(grow(inner, 3), -3)
    mid = np.median(rgb[grow(inner, -12)], 0)
    # Стекло спереди: белые блики и лёгкая тень у стенки остаются, ровный цвет становится прозрачным.
    light = np.clip((rgb - mid).mean(-1) / (252 - mid.mean()), 0, 1); dark = np.clip((mid - rgb).mean(-1) / mid.mean(), 0, 1)
    soft = np.asarray(Image.fromarray((grow(inner, -1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8))) / 255
    front = a.copy(); al = np.where(light > .04, light, dark * 1.4); tone = np.where((light > .04)[..., None], 255., np.array([110., 60., 40.]))
    front[..., :3] = rgb * (1 - soft[..., None]) + tone * soft[..., None]; front[..., 3] = a[..., 3] * (1 - soft) + al * 255 * soft
    # Стойка отдельно от пузыря, чтобы пузырь мог качнуться. Обе картинки одного размера и кладутся друг на друга.
    fx, fy = xx / W, yy / H
    gut = blob(a[..., 3] > 20, (int(inner.nonzero()[1].min() - 6), int(inner.nonzero()[0][inner.nonzero()[1].argmin()])))
    ring = (fx > .6) & (fy > (.205)); body = (fy > .47) & (fx > .235) & ~((fy > .89) & (fx < .33)); part = gut & (ring | body) | (inner)
    part = grow(part, 1)
    stand = a.copy(); stand[..., 3] *= ~part; front[..., 3] *= part
    save('belly-stand', img(stand), W); save('belly-glass', img(front), W)
    room = grow(inner, 5); pts = outline(room); ys = room.nonzero()[0]
    fill = inner.sum(1); widest = np.flatnonzero(fill > fill.max() * .45)
    return {'width': W, 'height': H, 'path': smooth(pts), 'floor': int(ys.max()), 'ceil': int(widest.min()), 'tint': '#%02x%02x%02x' % tuple(int(v) for v in mid)}


def smooth(p):
    """Плавная замкнутая линия через точки: Катмулл-Ром в кривых Безье."""
    n = len(p); out = [f'M{p[0][0]:.0f} {p[0][1]:.0f}']
    for i in range(n):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % n], p[(i + 2) % n]; u = b + (c - a) / 6; v = c - (d - b) / 6
        out.append('C' + ' '.join(f'{t:.0f}' for t in (*u, *v, *c)))
    return ''.join(out) + 'Z'


BELL = [(31, 350), (36, 359), (42, 365), (60, 374), (80, 379), (120, 385), (160, 388), (200, 390), (270, 391), (360, 388), (400, 385), (440, 380), (480, 374), (505, 366), (518, 359), (524, 350)]


def trays():
    t = cut('trays', 'tray-open tray-shut bell button'.split(), 2, 2)
    def silver(im):
        a = arr(im); rgb = a[..., :3]; grey = np.clip(1 - (rgb.max(-1) - rgb.min(-1) - 88) / 26, 0, 1)[..., None]; lum = rgb.mean(-1, keepdims=True)
        cool = lum * np.array([.98, 1.0, 1.035]); a[..., :3] = rgb * (1 - grey) + np.interp(cool, [0, 60, 110, 170, 215, 255], [0, 62, 128, 206, 240, 255]) * grey; return img(a)
    # Обе картинки подноса на одинаковом холсте: блюдо стоит в одном месте, крышка открывается без прыжка.
    o, s = silver(t['tray-open']), silver(t['tray-shut']); s = shrink(s, o.width, s.height * o.width / s.width); H = max(o.height, s.height)
    for name, im in (('tray-open', o), ('tray-shut', s)):
        c = Image.new('RGBA', (o.width, H)); c.paste(im, (0, H - im.height)); save(name, c, 576)
    save('button', t['button'], 256)
    # Звонок: купол отдельно, он качается. Подставку под ним достраиваем вверх, чтобы не было щели.
    b = arr(shrink(t['bell'], 560, t['bell'].height * 560 / t['bell'].width)); H, W = b.shape[:2]
    # Нижний край купола снят по рисунку: по цвету латунь в тени не отличить от дерева. Новый рисунок звонка: новые точки.
    px, py = zip(*BELL); xl, xr = px[0], px[-1]; X = np.arange(W)[None, :]; Y = np.arange(H)[:, None]; edge = np.interp(np.arange(W), px, py)[None, :]
    top = np.where((X >= xl) & (X <= xr), np.clip(edge + 1.5 - Y, 0, 1), Y < py[0] - 4); base, dome = b.copy(), b.copy(); dome[..., 3] *= top; base[..., 3] *= 1 - top
    for x in range(xl + 4, xr - 4):
        y = int(edge[0, x] + 3); lift = int(26 * max(0, 1 - ((x - (xl + xr) / 2) / ((xr - xl) / 2)) ** 2) ** .5); base[y - lift:y, x] = [84, 38, 24, 255]
    d = np.asarray(img(dome))
    save('bell-dome', Image.fromarray(d), W); save('bell-base', img(base), W)


def splice(b, l, r, mix=24):
    """Вырезать столбцы от l до r и сшить края внахлёст, верхние кромки сводим на одну высоту."""
    t = np.linspace(0, 1, mix)[None, :, None]; A, B = b[:, :l + mix], b[:, r - mix:]
    first = lambda v: int(np.median((v[..., 3] > 128).argmax(0))); B = np.pad(B, ((12, 12), (0, 0), (0, 0))); A = np.pad(A, ((12, 12), (0, 0), (0, 0))); B = np.roll(B, first(A[:, -mix:]) - first(B[:, :mix]), 0)
    pre = lambda v: np.concatenate([v[..., :3] * v[..., 3:] / 255, v[..., 3:]], -1)
    seam = pre(A[:, -mix:]) * (1 - t) + pre(B[:, :mix]) * t; seam[..., :3] = seam[..., :3] * 255 / np.maximum(seam[..., 3:], 1); seam[..., 3] = np.clip((seam[..., 3] - 60) * 1.7, 0, 255)
    return np.concatenate([A[:, :-mix], seam, B[:, mix:]], 1)


def straight(b, corner):
    """Выпрямить бока: между закруглениями левый и правый край стоят ровно, сами закругления едут вместе с ними."""
    b = arr(crop(img(b))); H, W = b.shape[:2]; solid = b[..., 3] > 128; l = solid.argmax(1).astype(float); r = W - 1 - solid[:, ::-1].argmax(1).astype(float); x = np.arange(W); out = b.copy(); y0, y1 = corner, H - 1 - corner
    for y in range(H):
        k = y0 if y < y0 else y1 if y > y1 else y; a, z = 1 + l[y] - l[k], W - 2 + r[y] - r[k]; at = l[y] + (x - a) * (r[y] - l[y]) / (z - a)
        for c in range(4): out[y, :, c] = np.interp(at, x, b[y, :, c], *((0, 0) if c == 3 else ()))
    return out


def crop(im): return im.crop(im.getchannel('A').point(lambda v: 255 * (v > 128)).getbbox())


def small():
    s = cut('small', SMALL, 3, 3)
    save('cloud', calm(paper(s['cloud']), (.3, .25, .8, .6), .55), 420)
    save('card', calm(paper(s['card']), (.2, .2, .8, .8)), 306)
    save('frame', calm(paper(s['frame']), (.2, .3, .8, .7)), 390)
    save('label', calm(paper(s['label']), (.25, .3, .75, .8)), 390)
    save('tag', calm(s['tag'], (.3, .3, .9, .8)), 390)
    t = arr(calm(s['tag'], (.3, .3, .9, .8))); red = np.clip((.6 - t[..., 1] / np.maximum(t[..., 0], 1)) / .08, 0, 1)[..., None]; t[..., :3] = t[..., :3] * (1 - red) + np.clip(t[..., :1] / 192, .55, 1.04) * PAPER * red; save('price', img(t), 390); gold = t.copy(); near = np.clip((t[..., 2] / np.maximum(t[..., 0], 1) - .42) / .16, 0, 1)[..., None]; gold[..., :3] *= 1 - near + near * np.array([1.01, .89, .36]); save('price-gold', img(gold), 390)
    for k, n in (('ribbonNew', 'ribbon-new'), ('ribbonUp', 'ribbon-up')): save(n, calm(s[k], (.3, .2, .7, .7)), 390)
    save('ribbon-warn', dye(calm(s['ribbonNew'], (.3, .2, .7, .7)), [150, 88, 26]), 390)
    # Табличка: гвоздик и колышек отдельно, иначе при растяжке они станут овалом и доской.
    im = s['sign']; W, H = im.size; a = arr(im); solid = a[..., 3] > 128; rows = solid.sum(1); board = int(np.flatnonzero(rows > W * .6).max()) + 1
    pw = np.flatnonzero(solid[min(H - 5, board + 20)]); save('peg', im.crop((int(pw.min()) - 2, board + 2, int(pw.max()) + 3, H)), 90)
    gold = (a[..., 2] < a[..., 0] * .4) & solid & (np.arange(H)[:, None] < H * .35); gy, gx = gold.nonzero(); cx, cy = np.median(gx), np.median(gy); rad = max(gx.max() - gx.min(), gy.max() - gy.min()) / 2 + 1
    pin = im.crop((round(cx - rad), round(cy - rad), round(cx + rad), round(cy + rad))); mask = Image.new('L', (pin.width * 4, pin.height * 4)); ImageDraw.Draw(mask).ellipse((4, 4, pin.width * 4 - 4, pin.height * 4 - 4), fill=255); pin.putalpha(mask.resize(pin.size, Image.LANCZOS)); save('pin', pin, 64)
    b = arr(calm(paper(im), (.2, .4, .8, .7), .3, 55))[:board - 3]
    # Бугорок под гвоздик вырезаем, а по высоте оставляем столько, сколько у таблички без блюда: ниже картинки края мнутся.
    b = straight(splice(b, int(W * .23), int(W * .77)), 46); b = splice(b.transpose(1, 0, 2), int(len(b) * .3), int(len(b) * .7), 8).transpose(1, 0, 2)
    b = crop(img(b)); save('sign', b, 400); save('sign-good', leafy(b), 400)


def dye(im, to):
    """Та же лепка другого цвета: средний цвет предмета становится to, свет и тень остаются."""
    a = arr(im); rgb = a[..., :3]; lum = rgb @ np.array([.3, .59, .11], np.float32); mid = np.median(lum[a[..., 3] > 250]); k = (lum / mid)[..., None]
    a[..., :3] = np.where(k < 1, np.array(to) * k, np.array(to) + (255 - np.array(to)) * (k - 1) * .55); return img(a)


def leafy(im):
    """Зелёный пергамент: сюда можно поставить здание."""
    a = arr(im); a[..., :3] *= np.array([224, 238, 156]) / PAPER; return img(a)


def menu():
    m = cut('menu', '- - board - - btn-red btn-cream btn-green page lawn'.split(), 5, 2); mid = (.25, .25, .75, .7)
    def shade(im, k): a = arr(im); a[..., :3] *= k; return img(a)
    save('board', m['board'], 1240, 84)
    save('btn-red', shade(calm(m['btn-red'], mid, .4), .9), 300); save('btn-green', shade(calm(m['btn-green'], mid, .4), .84), 300)
    save('btn-gold', dye(calm(paper(m['btn-cream']), mid, .4), (243, 186, 66)), 300)
    save('btn-cream', calm(paper(m['btn-cream']), mid, .4), 300); save('page', calm(paper(m['page']), mid, .4), 240); save('lawn', calm(m['lawn'], (.2, .2, .8, .7), .55), 240)


def wide():
    w = cut('wide', ['scroll', 'table', 'cloth'], 1, 3)
    save('scroll', calm(paper(w['scroll']), (.2, .4, .8, .75), .4), 1450, 84)
    save('cloth', calm(w['cloth'], (.1, .3, .9, .7), .45), 1450, 84)
    t = w['table']  # ножки уходят за низ экрана, берём только крышку
    leg = int(t.height * .515); save('table', t.crop((0, 0, t.width, leg)), 1450, 84)


def marks():
    m = cut('marks', MARKS, 3, 3)
    for k, w in (('medal-2', 130), ('medal-4', 170), ('medal-8', 210), ('knob', 110)): save(k, m[k], w)
    w = cut('meal', 'rail honey - - meal -'.split(), 1, 6); save('rail', w['rail'], 700); save('honey', w['honey'], 700); save('meal', w['meal'], 800, 84)


if __name__ == '__main__':
    gut = belly(); trays(); small(); wide(); menu(); marks()
    ts = ROOT / 'src/ui/pictures.ts'; text = ts.read_text()
    block = 'export const PROPS = ' + re.sub(r'"([a-z]+)":', r'\1:', json.dumps({k: list(v) for k, v in sizes.items()})).replace('"', "'") + ' as const\nexport const GUT = ' + re.sub(r'"([a-z]+)":', r'\1:', json.dumps(gut)).replace('"', "'") + '\n'
    if '// предметы:' in text: ts.write_text(re.sub(r'(// предметы:.*?\n).*?(// конец предметов)', lambda m: m[1] + block + m[2], text, flags=re.S))
    total = sum((ROOT / f'public/ui/{n}.webp').stat().st_size for n in sizes)
    for n, v in sizes.items(): print(f'{n:12} {v[0]}×{v[1]}  {(ROOT / f"public/ui/{n}.webp").stat().st_size // 1000} КБ')
    print(f'всего {total // 1000} КБ; живот: дно {gut["floor"]}, верх {gut["ceil"]}')
