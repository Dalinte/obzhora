#!/usr/bin/env python3
"""Режет листы art/images/food-*.png и собирает public/ui/food.webp и раскладку в src/ui/pictures.ts.

    python3 tools/pictures.py              собрать лист
    python3 tools/pictures.py проверка.png лист-проверка: всё с именами, 22, 60 и 120 пикселей, на светлом и на зелёном

Имя картинки совпадает с ключом из src/content. Генератор не держит сетку точно, поэтому предметы
ищем по прозрачности: каждый кусок отходит той клетке, где лежит его середина.
"""
import re, sys
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
CELL, COLS, FILL = 176, 8, 168  # клетка листа, картинок в строке, до какого размера растёт предмет
SHEETS = {  # порядок клеток слева направо, сверху вниз; «-» значит, что этот рисунок не нужен
    'food-1': 'charlotte julienne fishchips roast pirozhki gingerbread honeycheese cheesecake berrycream pizza mushroomsoup ukha vareniki crumbs cloche clocheBad',
    'food-2': 'ribs medovik strawberrycake fritters goulash stroganoff frenchmeat unknown spoon cloth salt grater ice wild - gift',
    'food-3': 'apple bread meat cheese fish milk onion mushroom honey potato berry leg fire ash gate plate',
    'icons': 'upgrade star - lock back book gear slow fast - - - - - - -',
}
SMALL = 'sign cloud card ribbonNew ribbonUp label tag hunger frame'.split()  # лист предметов 3×3, остальное с него берёт tools/props.py
DISHES = 'charlotte stroganoff julienne fishchips roast pirozhki gingerbread honeycheese cheesecake berrycream pizza frenchmeat mushroomsoup ukha vareniki goulash ribs medovik strawberrycake fritters unknown'.split()


def clean(im):
    """Генератор ставит непрозрачному около 245 из 255 и оставляет невидимую пыль: растягиваем альфу."""
    a = np.asarray(im.convert('RGBA')).astype(np.float32)
    a[..., 3] = np.clip((a[..., 3] - 14) / (236 - 14), 0, 1) * 255
    return a


def pieces(alpha, step=3):
    """Связные куски маски на уменьшенной картинке: номер куска для каждой точки и список середин."""
    m = alpha[::step, ::step] > 60
    lab = np.zeros(m.shape, np.int32); found = []
    for y, x in zip(*np.nonzero(m)):
        if lab[y, x]: continue
        n = len(found) + 1; lab[y, x] = n; q = deque([(y, x)]); pts = []
        while q:
            cy, cx = q.popleft(); pts.append((cy, cx))
            for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                if 0 <= ny < m.shape[0] and 0 <= nx < m.shape[1] and m[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n; q.append((ny, nx))
        p = np.array(pts); found.append(((p[:, 0].min() + p[:, 0].max()) / 2 * step, (p[:, 1].min() + p[:, 1].max()) / 2 * step, len(pts)))
    return lab, found


def cut(name, keys=None, cols=4, rows=4):
    """Предметы листа по именам. keys: имена клеток, если это не лист еды."""
    keys = keys or SHEETS[name].split()
    a = clean(Image.open(ROOT / f'art/images/{name}.png')); H, W = a.shape[:2]; step = 3
    lab, found = pieces(a[..., 3], step); out = {}
    owner = [0] + [int(cy / H * rows) * cols + int(cx / W * cols) + 1 if n > 12 else 0 for cy, cx, n in found]
    cells = np.array(owner)[lab]
    # Край мягче маски, поэтому клетку расширяем на несколько точек.
    for i, key in enumerate(keys):
        if key == '-': continue
        m = cells == i + 1
        for _ in range(2):
            g = m.copy(); g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]; m = g & ((cells == 0) | (cells == i + 1))
        big = np.repeat(np.repeat(m, step, 0), step, 1)[:H, :W]
        p = a.copy(); p[..., 3] *= big
        im = Image.fromarray(p.round().astype(np.uint8)); out[key] = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 8)).getbbox())
    return out


def shrink(im, w, h):
    """Уменьшаем с умноженной альфой, иначе по краю вылезет цвет невидимых точек."""
    return im.convert('RGBa').resize((max(1, round(w)), max(1, round(h))), Image.LANCZOS).convert('RGBA')


def plate(im):
    """Ширина тарелки: самая широкая строка в нижней трети. По ней все блюда одного масштаба."""
    a = np.asarray(im)[..., 3] > 128
    rows = [np.flatnonzero(r) for r in a[a.shape[0] * 2 // 3:]]
    wide = max((r for r in rows if len(r)), key=lambda r: r[-1] - r[0]); return wide[0], wide[-1] + 1


def place(key, im):
    """Блюда: тарелка одной ширины, стоит на одной высоте. Остальное: по большей стороне, посередине."""
    cell = Image.new('RGBA', (CELL, CELL))
    if key in DISHES:
        l, r = plate(im); k = min(FILL / (r - l), FILL / im.height, FILL / im.width); s = shrink(im, im.width * k, im.height * k)
        x = min(max(CELL / 2 - (l + r) / 2 * k, 2), CELL - s.width - 2); y = min(CELL - 12, CELL - 2) - s.height
        cell.paste(s, (round(x), max(2, round(y))))
    else:
        k = FILL / max(im.size); s = shrink(im, im.width * k, im.height * k); cell.paste(s, ((CELL - s.width) // 2, (CELL - s.height) // 2))
    return cell


def gold(im):
    """Золотой колпак из серебряного: та же лепка, другой цвет. Латунную ручку не трогаем."""
    a = np.asarray(im).astype(np.float32); rgb = a[..., :3]; lum = rgb @ np.array([.3, .59, .11], np.float32)
    grey = np.clip(1 - (rgb.max(-1) - rgb.min(-1) - 18) / 30, 0, 1)[..., None]
    ramp = np.stack([np.interp(lum, [30, 90, 150, 200, 245], c) for c in ([96, 176, 240, 255, 255], [48, 108, 172, 214, 244], [10, 22, 40, 92, 190])], -1)
    a[..., :3] = rgb * (1 - grey) + ramp * grey
    return Image.fromarray(a.round().astype(np.uint8))


def pale(im):
    """Черта голода для красной бирки: на красном красную не видно."""
    a = np.asarray(im).astype(np.float32); rgb = a[..., :3]; red = np.clip((rgb[..., 0] - rgb[..., 1] - 60) / 40, 0, 1)[..., None]
    a[..., :3] = rgb * (1 - red) + np.clip(rgb[..., :1] / 200, .7, 1.08) * np.array([240, 222, 190]) * red
    return Image.fromarray(a.clip(0, 255).round().astype(np.uint8))


MARKS = 'no yes medal-2 medal-4 medal-8 knob music sound -'.split()  # крест, галочка и значки громкости; медали и ползунок берёт tools/props.py


def dark(im):
    """Кремовые части значка становятся деревянными: на листе пергамента крем не виден."""
    a = np.asarray(im).astype(np.float32); k = np.clip((a[..., 2] / np.maximum(a[..., 0], 1) - .5) / .15, 0, 1)[..., None]
    a[..., :3] *= 1 - k + k * np.array([.66, .4, .29]); return Image.fromarray(a.clip(0, 255).round().astype(np.uint8))


def build():
    all_ = {'hunger': cut('small', SMALL, 3, 3)['hunger']}; all_['hungerPale'] = pale(all_['hunger'])
    all_.update({k: dark(v) if k in ('music', 'sound') else v for k, v in cut('marks', MARKS, 3, 3).items() if k in ('no', 'yes', 'music', 'sound')})
    for name in SHEETS: all_.update(cut(name))
    for key in ('wagon', 'again'): one = Image.fromarray(clean(Image.open(ROOT / f'art/images/{key}.png')).round().astype(np.uint8)); all_[key] = one.crop(one.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox())
    all_['again'] = dark(all_['again'])
    all_['clocheNow'] = gold(all_['cloche'])
    keys = [k for k in DISHES] + sorted(k for k in all_ if k not in DISHES)
    rows = -(-len(keys) // COLS); sheet = Image.new('RGBA', (COLS * CELL, rows * CELL)); cells = {}
    for i, k in enumerate(keys):
        cells[k] = place(k, all_[k]); sheet.paste(cells[k], (i % COLS * CELL, i // COLS * CELL))
    out = ROOT / 'public/ui/food.webp'
    for q in range(90, 40, -2):
        sheet.save(out, quality=q, alpha_quality=80, method=6)
        if out.stat().st_size < 300_000: break
    ts = ROOT / 'src/ui/pictures.ts'
    if ts.exists():
        lines = [' '.join(keys[i:i + COLS]) for i in range(0, len(keys), COLS)]
        text = re.sub(r'(// лист:.*?\n).*?(// конец листа)', lambda m: m[1] + f'const COLS = {COLS}\nconst SHEET = `\n' + '\n'.join(lines) + '`.trim().split(/\\s+/)\n' + m[2], ts.read_text(), flags=re.S)
        ts.write_text(text)
    print(f'{out.relative_to(ROOT)}: {len(keys)} картинок, {sheet.width}×{sheet.height}, качество {q}, {out.stat().st_size // 1000} КБ')
    return keys


def check(keys, path):
    """Лист-проверка из готового webp, а не из исходников: видно то же, что увидит игрок."""
    sheet = Image.open(ROOT / 'public/ui/food.webp').convert('RGBA'); font = ImageFont.truetype(str(next(Path('/usr/share/fonts').rglob('DejaVuSans.ttf'))), 13)
    w, h, cols = 228, 306, 8; rows = -(-len(keys) // cols); im = Image.new('RGB', (w * cols, h * rows), '#fdf0d2'); d = ImageDraw.Draw(im)
    for i, k in enumerate(keys):
        x, y = i % cols * w, i // cols * h; c = sheet.crop((i % COLS * CELL, i // COLS * CELL, i % COLS * CELL + CELL, i // COLS * CELL + CELL))
        d.text((x + 8, y + 4), k, '#3b1d12', font)
        for j, bg in enumerate(('#fdf0d2', '#8fae3a')):
            top = y + 24 + j * 138; d.rectangle((x, top, x + w - 3, top + 135), bg)
            for size, sx, sy in ((120, 6, 8), (60, 132, 14), (22, 151, 92)):
                s = shrink(c, size, size); im.paste(s, (x + sx, top + sy), s)
    im.save(path)


if __name__ == '__main__':
    names = build()
    if len(sys.argv) > 1: check(names, sys.argv[1])
