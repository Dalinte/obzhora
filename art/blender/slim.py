"""Ужимает .glb без потерь на глаз: нормали и цвета в байты, одинаковые вершины сливаются. Вызывает его K.export().
Формат обычный (KHR_mesh_quantization), Three.js читает его без распаковщика."""
import json, struct
import numpy as np

DTYPE = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
KNOWN = {'POSITION', 'NORMAL', 'COLOR_0'}


def slim(path):
    raw = open(path, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; g = json.loads(raw[20:20 + n]); blob = raw[28 + n:]
    # Развёртку, кости и анимацию этот приём не умеет: такой файл остаётся как был.
    if any(set(p['attributes']) != KNOWN or 'indices' not in p for m in g.get('meshes', []) for p in m['primitives']) or g.get('animations') or g.get('skins') or g.get('images'): return
    accessors, views, out = [], [], bytearray()

    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; w = WIDTH[a['type']]
        x = np.frombuffer(blob, DTYPE[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
        return x / np.iinfo(x.dtype).max if a.get('normalized') else x

    def write(x, kind, code, target, **extra):
        while len(out) % 4: out.append(0)
        data = x.tobytes(); view = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data), 'target': target}
        if target == 34962: view['byteStride'] = x.shape[1] * x.itemsize
        views.append(view); out.extend(data); accessors.append({'bufferView': len(views) - 1, 'componentType': code, 'count': len(x), 'type': kind, **extra}); return len(accessors) - 1

    for mesh in g.get('meshes', []):
        for p in mesh['primitives']:
            at = p['attributes']; pos = read(at['POSITION']).astype(np.float32); idx = read(p['indices']).ravel()
            nor = np.zeros((len(pos), 4), np.int8); nor[:, :3] = np.round(read(at['NORMAL']) * 127)
            col = np.full((len(pos), 4), 255, np.uint8); col[:, :3] = np.round(np.clip(read(at['COLOR_0'])[:, :3], 0, 1) * 255)
            row = np.hstack([pos.view(np.uint8).reshape(len(pos), -1), nor.view(np.uint8), col]); _, first, inv = np.unique(row, axis=0, return_index=True, return_inverse=True)
            pos, nor, col, idx = pos[first], nor[first], col[first], inv.ravel()[idx]
            p['attributes'] = {'POSITION': write(pos, 'VEC3', 5126, 34962, min=pos.min(0).tolist(), max=pos.max(0).tolist()), 'NORMAL': write(nor, 'VEC3', 5120, 34962, normalized=True), 'COLOR_0': write(col, 'VEC4', 5121, 34962, normalized=True)}
            small = len(pos) < 65535; p['indices'] = write(idx.astype(np.uint16 if small else np.uint32), 'SCALAR', 5123 if small else 5125, 34963)
    g.update(accessors=accessors, bufferViews=views, buffers=[{'byteLength': len(out)}])
    for key in ('extensionsUsed', 'extensionsRequired'): g[key] = sorted({*g.get(key, []), 'KHR_mesh_quantization'})
    head = json.dumps(g, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4); out += b'\0' * (-len(out) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(out)) + struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(out), b'BIN\0') + out)
