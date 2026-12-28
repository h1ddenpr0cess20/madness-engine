"""Typefaces as triangles, for lettering painted on things: python scripts/typefaces.py <folder of fonts> writes src/models/typefaces.js,
and python scripts/typefaces.py <folder of fonts> signs writes src/props/strike-sign/typefaces.js (what a picket sign needs besides).

The folder holds brush, racing, marker and block, each a .woff2 or a .ttf (Kaushan Script, Racing Sans One and Anton, SIL Open Font
License 1.1; Permanent Marker, Apache License 2.0). Each glyph's outline is flattened and filled.
"""
import json
import os
import sys

import mapbox_earcut as earcut
import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 !?.,'-&#/+"
FACES = {'brush': 'Kaushan Script', 'racing': 'Racing Sans One', 'marker': 'Permanent Marker'}
# What is written on a sign and not on a boat: money, quotation marks, and the letters of Spanish, French, Portuguese and German.
MORE = "$%:;\"()@=*¡¿€£’“”–—…•ÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕØÚÙÛÜÑÇßáàâäãåéèêëíìîïóòôöõøúùûüñç"


def contours(glyphs, name):
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    out, cur = [], []
    for op, args in pen.value:
        if op == 'moveTo':
            cur = [np.array(args[0], float)]
        elif op == 'lineTo':
            cur.append(np.array(args[0], float))
        elif op == 'curveTo':
            p = [cur[-1], *[np.array(a, float) for a in args]]
            for i in range(1, 6):
                t = i / 5
                cur.append((1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t * t * p[2] + t ** 3 * p[3])
        elif op == 'qCurveTo':
            pts = [np.array(a, float) for a in args if a is not None]
            on = cur[-1]
            for i, c in enumerate(pts[:-1]):
                end = pts[-1] if i == len(pts) - 2 else (c + pts[i + 1]) / 2
                for k in range(1, 5):
                    t = k / 4
                    cur.append((1 - t) ** 2 * on + 2 * (1 - t) * t * c + t * t * end)
                on = end
        elif op in ('closePath', 'endPath'):
            if len(cur) > 2:
                if np.allclose(cur[0], cur[-1]):
                    cur.pop()
                out.append(np.array(cur))
            cur = []
    return out


def area(c):
    x, y = c[:, 0], c[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def inside(c, p):
    on, n = False, len(c)
    for i in range(n):
        a, b = c[i], c[i - 1]
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]:
            on = not on
    return on


def fill(cs):
    """Triangles of the outlines: each outer one with the holes that lie in it."""
    depth = [sum(inside(o, c[0]) for j, o in enumerate(cs) if j != i) for i, c in enumerate(cs)]
    P, T = [], []
    for i, c in enumerate(cs):
        if depth[i] % 2:
            continue
        rings = [c] + [h for j, h in enumerate(cs) if depth[j] == depth[i] + 1 and inside(c, h[0])]
        v = np.vstack(rings)
        t = earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3)
        T += (t + len(P)).tolist()
        P += v.tolist()
    return P, T


def simpler(c, off):
    """The outline with every point left out that is within `off` of the way between its neighbors (Douglas and Peucker's)."""
    def run(a, b):
        if b <= a + 1:
            return []
        d = c[b % len(c)] - c[a]
        n = np.hypot(*d) or 1
        q = c[a + 1:b] - c[a]
        w = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / n if n > 1e-9 else np.hypot(q[:, 0], q[:, 1])
        i = int(np.argmax(w))
        if w[i] <= off:
            return []
        return run(a, a + 1 + i) + [a + 1 + i] + run(a + 1 + i, b)
    far = int(np.argmax(np.hypot(*(c - c[0]).T)))
    return c[[0, *run(0, far), far, *run(far, len(c))]]


def glyphs_of(folder, face, chars, off):
    """Each of `chars` the face has: how far on the next one starts, its points and its triangles; 1000 is the height of a capital."""
    path = next(p for p in (os.path.join(folder, f'{face}.{kind}') for kind in ('woff2', 'ttf')) if os.path.exists(p))
    f = TTFont(path)
    glyphs, cmap = f.getGlyphSet(), f.getBestCmap()
    cap = contours(glyphs, cmap[ord('H')])
    lo, hi = min(c[:, 1].min() for c in cap), max(c[:, 1].max() for c in cap)
    k = 1000 / (hi - lo)
    rows = {}
    for ch in chars:
        if ord(ch) not in cmap:
            continue
        P, T = fill([simpler(c, off / k) for c in contours(glyphs, cmap[ord(ch)])])
        P = [[(x) * k, (y - lo) * k] for x, y in P]
        T = [(a, b, c) if (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]) > 0 else (a, c, b) for a, b, c in T]
        rows[ch] = [round(glyphs[cmap[ord(ch)]].width * k), [round(v) for p in P for v in p], [i for t in T for i in t]]
    print(face, len(rows), 'glyphs', sum(len(r[2]) for r in rows.values()) // 3, 'triangles')
    return rows


def write(path, lines):
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(here, path), 'w') as out:
        out.write('\n'.join(lines + ['};', '']))


def main(folder):
    lines = ['/**', ' * Typefaces as triangles, for `textOn` (models/lettering.js): made by scripts/typefaces.py; do not edit.', ' * brush is drawn from Kaushan Script and racing from Racing Sans One (SIL Open Font License 1.1), marker from Permanent Marker (Apache License 2.0).',
             ' * Each glyph: how far on the next one starts, its points (x, y...) and its triangles; 1000 is the height of a capital.', ' */', 'export const TYPEFACES = {']
    for face in FACES:
        lines.append(f'  {face}: {json.dumps(glyphs_of(folder, face, CHARS, 3.5), separators=(",", ":"))},')
    write('src/models/typefaces.js', lines)


def signs(folder):
    lines = ['/**', ' * What a picket sign is lettered in that models/typefaces.js does not have: made by scripts/typefaces.py; do not edit.',
             ' * block (all of it) is drawn from Anton and brush from Kaushan Script (SIL Open Font License 1.1), marker from Permanent Marker (Apache License 2.0).',
             ' * Each glyph: how far on the next one starts, its points (x, y...) and its triangles; 1000 is the height of a capital.', ' */', 'export const SIGN_TYPEFACES = {']
    for face, chars in (('marker', MORE), ('brush', MORE), ('block', CHARS + MORE)):
        lines.append(f'  {face}: {json.dumps(glyphs_of(folder, face, chars, 5), separators=(",", ":"), ensure_ascii=False)},')
    write('src/props/strike-sign/typefaces.js', lines)


(signs if sys.argv[2:] == ['signs'] else main)(sys.argv[1])
