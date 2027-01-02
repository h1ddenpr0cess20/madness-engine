"""
Writes a drawn person for the engine: src/people/<module>/data.js, which people/<module>.js draws and people/drawn.js moves.

His forms go as they are; his Grease Pencil strokes become ribbons lying on the forms. For one who is painted, each form's
uv is how much pen line there is round a point and how deep the wash lies there, and a stroke's is the way along it and
across it, for the brush that is drawn on it.

    python export.py paint_guy|accountant|senator|burnout|horsejak [<data.js>]
"""
import base64
import importlib
import os
import sys

import kit
import numpy as np
from kit import E, engine_of

# How a stroke's ribbon is made, by material: cells across, how long they are, and whether its ends are rounded off (a pen's; a brush's are drawn in the shader).
MADE = {'mouth': (6, .035, False), 'teeth': (4, .035, False), 'lip': (2, .035, False), 'brush': (3, .035, False), 'hair': (1, .07, False), 'dry': (1, .06, False), 'fold': (3, .035, False), 'crease': (3, .035, False)}
PEN = (1, .026, True)


def ribbon(stroke, under, lift, weigh, across, spacing, capped):
    """A stroke as a band `across` + 1 points wide, its points on the form under it: points, normals, triangles, uv, weights."""
    count = max(4, int(round(np.linalg.norm(np.diff(stroke[:, :3], axis=0), axis=1).sum() / spacing)) + 1)
    line = kit.resample(stroke, count)
    if capped:
        a, b = line[0] - line[1], line[-1] - line[-2]
        a, b = (v[:3] / (np.linalg.norm(v[:3]) or 1) for v in (a, b))
        line = np.concatenate([[(*(line[0, :3] + a * line[0, 3] * .85), line[0, 3] * .45)], line, [(*(line[-1, :3] + b * line[-1, 3] * .85), line[-1, 3] * .45)]])
        count += 2
    p, r = line[:, :3], line[:, 3]
    n = under.lay(p)[1]
    side = np.cross(np.gradient(p, axis=0), n)
    side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
    t = np.linspace(-1, 1, across + 1)
    v, n, w = under.lay((p[:, None] + side[:, None] * r[:, None, None] * t[None, :, None]).reshape(-1, 3), weigh)
    uv = np.stack(np.meshgrid(np.linspace(0, 1, count), (t + 1) / 2, indexing='ij'), -1).reshape(-1, 2)
    k = across + 1
    f = np.array([c for i in range(count - 1) for j in range(across) for q in [i * k + j] for c in ((q, q + 1, q + k + 1), (q, q + k + 1, q + k))])
    turn = np.einsum('ij,ij->i', np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), n[f[:, 0]]) < 0
    f[turn] = f[turn][:, ::-1]
    return v + n * lift, n, f, uv, w


def parts(fig, made_as):
    painted = any(q['uv'] is not None for q in fig.forms)
    for q in fig.forms:
        yield q['name'], q['material'], q['v'], q['n'], q['f'], q['uv'] if q['uv'] is not None or not painted else np.zeros((len(q['v']), 2)), q['weights'], q['view']
    for m in fig.marks:
        assert m['strokes'], m['name']
        made, base = [], 0
        for i, s in enumerate(m['strokes']):
            v, n, f, uv, w = ribbon(s, fig.under(m['on']), m['lift'] + (i % 5) * 0.0012, m['weigh'], *made_as.get(m['material'], PEN))
            made.append((v, n, f + base, uv, w))
            base += len(v)
        V, N, F, U = (np.concatenate([q[k] for q in made]) for k in range(4))
        weights = {k: np.concatenate([w.get(k, np.zeros(len(v))) for v, _, _, _, w in made]) for k in {k for q in made for k in q[4]}}
        yield m['name'], m['material'], V, N, F, U if painted else None, weights, m['view']


def main(who, path=None):
    him = importlib.import_module(who)
    path = path or os.path.join(kit.HERE, '..', '..', 'src', 'people', him.MODULE, 'data.js')
    fig = him.figure()
    names, made = [b[0] for b in fig.bones], list(parts(fig, {**MADE, **getattr(him, 'MADE', {})}))
    every = np.concatenate([engine_of(q[2]) for q in made])
    lo, hi = every.min(0), every.max(0)

    def text(a):
        return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()

    def num(p):
        return '[' + ', '.join(f'{x:.5f}'.rstrip('0').rstrip('.') if abs(x) > 5e-6 else '0' for x in p) + ']'

    rows, points, faces = [], 0, 0
    for name, material, v, n, f, uv, w, view in made:
        assert len(v) < 65536, name
        q = np.round((engine_of(v) - lo) / (hi - lo) * 65535 - 32768).astype('<i2')
        bone, weight = E.packed(w, names)
        laid = '' if uv is None else f"uv: '{text(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2'))}', "
        rows.append(f"  {{ name: '{name}', material: '{material}', {f"view: '{view}', " if view else ''}count: {len(v)}, position: '{text(q)}', normal: '{text(np.round(E.turned(n) * 127).astype(np.int8))}', "
                    f"index: '{text(f.astype('<u2'))}', {laid}bone: '{text(bone)}', weight: '{text(weight)}' }},\n")
        points, faces = points + len(v), faces + len(f)
        print(f'{name:20} {len(v):6} points {len(f):6} faces')
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    picture = getattr(fig, 'picture', None)
    with open(path, 'w') as out:
        out.write(f'/** {him.TITLE} (people/{him.MODULE}.js): his bones, forms and strokes. Written by scripts/drawn-people/export.py; not edited by hand. */\nexport const BONES = [\n')
        for name, parent, at in fig.bones:
            out.write(f"  ['{name}', {repr(parent) if parent else 'null'}, {num(engine_of(at))}],\n")
        out.write('];\nexport const FINGERS = {\n')
        for name, j in E.FINGERS.items():
            out.write(f"  {name}: {{ joints: [{', '.join(num(engine_of(q)) for q in j)}], curl: {num(E.turned(E.CURLS[name]))} }},\n")
        out.write(f'}};\nexport const BOUNDS = [{num(lo)}, {num(hi)}];\nexport const PARTS = [\n{"".join(rows)}];\n')
        if picture is not None:
            # Its light in full and its color at half that size, as pictures are kept: a root of each, so that the darks keep their steps.
            q = np.sqrt(np.clip(picture / 1.15, 0, 1))
            y = q @ (.25, .5, .25)
            half = lambda c: np.round(c.reshape(len(c) // 2, 2, -1, 2).mean((1, 3)) * 127 + 128).astype(np.uint8)  # noqa: E731
            out.write(f"/** The paint round his head (people/drawn/watercolor.js): how much light it lets through. */\nexport const PAINT = {{ width: {q.shape[1]}, height: {q.shape[0]}, middle: {num(engine_of(him.MIDDLE))}, patch: {num(fig.patch)}, "
                      f"light: '{text(np.round(y * 255).astype(np.uint8))}', red: '{text(half(q[..., 0] - y))}', blue: '{text(half(q[..., 2] - y))}' }};\n")
        if fig.views:
            out.write('/** What some parts are only drawn from: toward the eye, off his head at rest, and the cosines of how far from that they start to be there and are all there. */\nexport const VIEWS = {\n')
            for view, (toward, none, full) in fig.views.items():
                out.write(f"  '{view}': {{ toward: {num(E.turned(toward))}, shown: {num((none, full))} }},\n")
            out.write('};\n')
    print(points, 'points', faces, 'faces', os.path.getsize(path) // 1024, 'KB', 'bounds', np.round(lo, 3), np.round(hi, 3))


if __name__ == '__main__':
    main(*sys.argv[1:])
