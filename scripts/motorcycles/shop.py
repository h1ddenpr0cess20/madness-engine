"""What the motorcycles are modeled with: the boats' solids (scripts/boats/kit.py), and what machines need besides.

As there, everything is in meters: x to the left, y up, z ahead. A part is added to the `joint` that carries it and `only` for the
choices that have it; it is modeled where it stands on the machine, and the engine turns it about its joint. Painted panels carry
their own UVs (`uv`), and normals are kept fine enough for chrome.
"""
import base64
import json
import math
import os
import sys
from contextlib import contextmanager

import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'boats'))
from kit import Model as Solids, clamp, ease, lerp, place, spline, track  # noqa: E402,F401

TAU = 2 * math.pi


def unit(v):
    v = np.array(v, float)
    return v / (np.linalg.norm(v) or 1)


def frame(at, up=(0, 1, 0), ahead=(0, 0, 1)):
    """A frame at `at`, its y along `up` and its z as near `ahead` as that allows."""
    y = unit(up)
    z = np.array(ahead, float) - y * np.dot(ahead, y)
    if np.linalg.norm(z) < 1e-6:
        z = np.cross(y, (1, 0, 0) if abs(y[0]) < 0.9 else (0, 0, 1))
    z = unit(z)
    M = np.eye(4)
    M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = np.cross(y, z), y, z, at
    return M


def circle(r, n=32, at=(0, 0), start=0.0):
    return [(at[0] + r * math.cos(start + i / n * TAU), at[1] + r * math.sin(start + i / n * TAU)) for i in range(n)]


def squircle(w, d, power=3.0, n=40, at=(0, 0)):
    """A rounded rectangle 2w by 2d, [(x, z)...]."""
    out = []
    for i in range(n):
        a = (i + 0.5) / n * TAU
        c, s = math.cos(a), math.sin(a)
        r = (abs(c) ** power + abs(s) ** power) ** (-1 / power)
        out.append((at[0] + w * r * c, at[1] + d * r * s))
    return out


def rounded(points, r, per=5):
    """An outline of straight sides with its corners rounded; `r` a radius, or one for each corner."""
    out, n = [], len(points)
    R = [r] * n if np.isscalar(r) else r
    for i, p in enumerate(points):
        p, a, b = np.array(p, float), np.array(points[i - 1], float), np.array(points[(i + 1) % n], float)
        u, v = unit(a - p), unit(b - p)
        half = math.acos(clamp(float(np.dot(u, v)), -1, 1)) / 2
        cut = min(R[i] / math.tan(half), np.linalg.norm(a - p) * 0.48, np.linalg.norm(b - p) * 0.48) if half < 1.55 else 0
        # (A corner of a few degrees is already round: it is a step of a curve.)
        if cut < 1e-6 or half > math.radians(82):
            out.append(tuple(p))
            continue
        rad = cut * math.tan(half)
        mid = p + unit(u + v) * rad / math.sin(half)
        s, e = p + u * cut - mid, p + v * cut - mid
        turn = math.atan2(s[0] * e[1] - s[1] * e[0], float(np.dot(s, e)))
        for k in range(per + 1):
            q = turn * k / per
            out.append((mid[0] + s[0] * math.cos(q) - s[1] * math.sin(q), mid[1] + s[0] * math.sin(q) + s[1] * math.cos(q)))
    return out


def stadium(a, ra, b, rb, n=14):
    """The outline round two circles, `a` of radius `ra` and `b` of `rb`."""
    a, b = np.array(a, float), np.array(b, float)
    d = np.linalg.norm(b - a)
    way, tilt = math.atan2(*(b - a)[::-1]), math.acos((ra - rb) / d)
    arc = lambda c, r, s, e: [(c[0] + r * math.cos(lerp(s, e, i / n)), c[1] + r * math.sin(lerp(s, e, i / n))) for i in range(n + 1)]
    return arc(a, ra, way + tilt, way + TAU - tilt) + arc(b, rb, way - tilt, way + tilt)


def spark(r, core=0.34, n=12, start=0.0, wide=0.115):
    """Claude's burst, `r` across from its middle to its longest ray: an outline of `n` blunt rays, no two neighbors quite alike."""
    long = [1.0, 0.84, 0.95, 0.80, 0.97, 0.86, 1.0, 0.82, 0.93, 0.87, 0.96, 0.81]
    out = []
    for i in range(n):
        a = start + i / n * TAU + 0.028 * math.sin(i * 2.4)
        tip = r * long[i % 12]
        side = np.array([-math.sin(a), math.cos(a)])
        way = np.array([math.cos(a), math.sin(a)])
        w0, w1 = r * wide * 0.62, r * wide * 0.80
        out += [tuple(way * r * core - side * w0), tuple(way * (tip - w1 * 0.5) - side * w1), tuple(way * tip - side * w1 * 0.45), tuple(way * tip + side * w1 * 0.45), tuple(way * (tip - w1 * 0.5) + side * w1), tuple(way * r * core + side * w0)]
    return out


class Model(Solids):
    def __init__(self, name):
        super().__init__(name)
        self.joint, self.when, self.M, self.uv, self.deal = 'body', {}, np.eye(4), {}, {}

    @contextmanager
    def on(self, joint):
        """What is added goes on `joint`."""
        was, self.joint = self.joint, joint
        yield
        self.joint = was

    @contextmanager
    def only(self, **when):
        """What is added is there only with these choices (`a|b`: either)."""
        was, self.when = self.when, {**self.when, **when}
        yield
        self.when = was

    @contextmanager
    def within(self, M):
        """What is added is in frame `M` (4 by 4)."""
        was, self.M = self.M, self.M @ M
        yield
        self.M = was

    def raw(self, part, mat, verts, faces, **kw):
        if not np.allclose(self.M, np.eye(4)):
            verts = [tuple(self.M[:3, :3] @ np.array(v, float) + self.M[:3, 3]) for v in verts]
            if np.linalg.det(self.M[:3, :3]) < 0:
                faces = [tuple(f)[::-1] for f in faces]
        return super().raw(json.dumps([part, self.joint, self.when]), mat, verts, faces, **kw)

    # ———————————————————————————————————————————— more solids

    def skin(self, part, mat, rows, face='out', closed=True, **kw):
        """An open skin over `rows`, turned so that what shows is its outside, or its inside (`face='in'`): away from its rows' middles, or toward."""
        R = [np.array(r, float) for r in rows]
        total = 0.0
        for a, b in zip(R, R[1:]):
            mid = (a.mean(0) + b.mean(0)) / 2
            for j in range(len(a) if closed else len(a) - 1):
                k = (j + 1) % len(a)
                total += float(np.dot(np.cross(b[k] - a[j], b[j] - a[k]), (a[j] + a[k] + b[j] + b[k]) / 4 - mid))
        # (Faces go a, b, b', a': the cross product above is their normal, times two.)
        if (total > 0) != (face == 'out'):
            rows = rows[::-1]
        return self.grid(part, mat, rows, closed=closed, outward=False, **kw)

    def hoop(self, part, mat, profile, at=(0, 0, 0), around=64, closed=True, **kw):
        """A ring about x through `at`: `profile` as (x, radius), joined up on itself unless `closed` is false."""
        rows = []
        for i in range(around):
            a = i / around * TAU
            rows.append([(at[0] + x, at[1] + r * math.cos(a), at[2] + r * math.sin(a)) for x, r in profile])
        rows.append(rows[0])
        return self.grid(part, mat, rows, closed=closed, outward=closed and kw.pop('outward', True), **kw)

    def sheet(self, part, mat, outer, holes, x0, x1, bevel=0.0, **kw):
        """A plate with holes right through it: `outer` and each of `holes` an outline [(z, y)...], from x0 across to x1."""
        loops = [list(outer), *[list(h) for h in holes]]
        points, edges, sides, n = [], [], [], 0
        for k, loop in enumerate(loops):
            area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(loop, loop[1:] + loop[:1]))
            if (area < 0) != (k > 0):
                loop.reverse()
            points += [Vector(p) for p in loop]
            edges += [(n + i, n + (i + 1) % len(loop)) for i in range(len(loop))]
            n += len(loop)
        # (Triangles over all of it, none across an outline; then those in the outline and in none of the holes.)
        out, _, tris, *_ = delaunay_2d_cdt(points, edges, [], 1, 1e-7)
        assert len(out) == n, f'{part}: the outlines of a sheet cross'
        P = np.array([tuple(p) for p in out])
        C = P[np.array(tris)].mean(1)

        def inside(loop):
            L = np.array([tuple(p) for p in loop])
            M = np.roll(L, -1, 0)
            cross = (L[:, 1] > C[:, 1:2]) != (M[:, 1] > C[:, 1:2])
            with np.errstate(divide='ignore', invalid='ignore'):
                at = (M[:, 0] - L[:, 0]) * (C[:, 1:2] - L[:, 1]) / (M[:, 1] - L[:, 1]) + L[:, 0]
            return (cross & (C[:, 0:1] < at)).sum(1) % 2 == 1
        keep = inside(loops[0]) & ~np.any([inside(h) for h in loops[1:]] or [np.zeros(len(C), bool)], 0)
        tris = [t for t, k in zip(tris, keep) if k]
        area = lambda loop: abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(loop, loop[1:] + loop[:1]))) / 2
        covered = sum(area([tuple(out[v]) for v in t]) for t in tris)
        assert abs(covered - area(loops[0]) + sum(area(h) for h in loops[1:])) < 1e-7, f'{part}: the holes of a sheet are not holes'
        solid = [(x0, p[1], p[0]) for p in out] + [(x1, p[1], p[0]) for p in out]
        sides = [(a, b, b + n, a + n) for a, b in edges]
        return self.raw(part, mat, solid, [tuple(t) for t in tris] + [tuple(v + n for v in t) for t in tris] + sides, bevel=bevel, **kw)

    def bolt(self, part, at, way, r=0.005, h=None, mat='bolt', kind='cap'):
        """The head of a bolt on a face at `at`, standing out along `way`: a socket `cap`, a `hex`, a round-topped `acorn` or a `dome`."""
        h = h or r * 1.1
        with self.within(frame(at, way)):
            s = -r * 0.4
            if kind == 'cap':
                self.lathe(part, mat, [(r, s), (r, h * 0.85), (r * 0.85, h), (r * 0.52, h), (r * 0.52, h * 0.35)], around=10, angle=40)
            elif kind == 'hex':
                self.lathe(part, mat, [(r * 1.3, s), (r * 1.3, h * 0.2)], around=14, angle=40)
                self.lathe(part, mat, [(r * 1.1, h * 0.1), (r * 1.1, h * 0.86), (r * 0.9, h)], around=6, angle=20)
            elif kind == 'acorn':
                self.lathe(part, mat, [(r * 1.1, s), (r * 1.1, h * 0.7), (r * 0.95, h * 0.8)], around=6, angle=20)
                self.lathe(part, mat, [(r * 0.94, h * 0.7), (r * 0.90, h * 1.15), (r * 0.66, h * 1.5), (r * 0.30, h * 1.68), (0, h * 1.72)], around=12, angle=60)
            else:
                self.lathe(part, mat, [(r, s), (r, h * 0.2), (r * 0.72, h * 0.76), (r * 0.02, h)], around=10, angle=70)

    def rod(self, part, mat, a, b, r, around=16, bevel=0.0, **kw):
        """A straight round bar from a to b."""
        a, b = np.array(a, float), np.array(b, float)
        with self.within(frame(a, b - a)):
            long = float(np.linalg.norm(b - a))
            c = min(bevel, r * 0.5)
            self.lathe(part, mat, [(r - c, 0), (r, c), (r, long - c), (r - c, long)] if c else [(r, 0), (r, long)], around=around, **{'angle': 40, **kw})

    def pipe(self, part, mat, path, r, around=20, steps=40, wall=0.0022, open_end=True, inner='pipe bore', **kw):
        """A bent tube along a smooth `path`, its far end open and hollow to look into."""
        P = spline(path, steps) if steps else [np.array(p, float) for p in path]
        self.tube(part, mat, P, r, around=around, angle=50, caps='first' if open_end else True, **kw)
        if open_end:
            end, way = P[-1], unit(P[-1] - P[-2])
            rr = r if np.isscalar(r) else r[-1]
            self.mouth(part, mat, end, way, rr, wall, inner, path=P)

    def mouth(self, part, mat, end, way, r, wall=0.0022, inner='pipe bore', deep=0.05, path=None):
        """The open end of a pipe, to go on one left open there: its lip, its bright inside for a finger's breadth, and the dark further in, `deep` down (along `path`, if it bends)."""
        with self.within(frame(end, way)):
            ring = lambda rr, y, n=48: [(rr * math.cos(i / n * TAU), y, rr * math.sin(i / n * TAU)) for i in range(n)]
            self.skin(part, mat, [ring(r, -0.0005), ring(r, 0.002), ring(r - wall * 0.4, 0.003)], angle=50)
            self.skin(part, mat, [ring(r - wall * 0.4, 0.003), ring(r - wall, 0.002)], angle=50)
        # The middle of the pipe, and the way it goes, `d` back from its end.
        end, way = np.array(end, float), unit(way)
        def back(d):
            if path is None:
                return end - way * d, way
            for a, b in zip(path[::-1], path[-2::-1]):
                long = float(np.linalg.norm(a - b))
                if d <= long:
                    return a + (b - a) * (d / long), unit(a - b)
                d -= long
            return path[0], unit(path[1] - path[0])
        across = np.array([0, 1.0, 0]) if abs(way[1]) < 0.9 else np.array([0, 0, 1.0])
        def hoop(d, n=24):
            at, t = (end - way * d, way) if d <= 0 else back(d)
            u = unit(across - t * across.dot(t))
            v = np.cross(t, u)
            return [tuple(at + (r - wall) * (u * math.cos(i / n * TAU) + v * math.sin(i / n * TAU))) for i in range(n)]
        bright = min(0.008, deep / 3)
        self.skin(part, mat, [hoop(-0.002), hoop(bright)], face='in', angle=50)
        rows = [hoop(bright + (deep - bright) * i / 5) for i in range(6)]
        self.skin(part, inner, rows, face='in', angle=50)
        # (Its floor faces out of the pipe, whichever way round the ring was gone.)
        n, middle = 24, back(deep)[0]
        a, b = np.array(rows[-1][0]) - middle, np.array(rows[-1][1]) - middle
        out = np.dot(np.cross(a, b), back(deep)[1]) > 0
        self.raw(part, inner, [tuple(middle), *rows[-1]], [(0, 1 + i, 1 + (i + 1) % n) if out else (0, 1 + (i + 1) % n, 1 + i) for i in range(n)], outward=False, smooth=False)

    # ———————————————————————————————————————————— out

    def collect(self):
        """As the boats', but split at a finer turn of the normal, and with the UVs of the parts that have them."""
        out = []
        for (key, mat), meshes in self.parts.items():
            part, joint, when = json.loads(key)
            into = {}
            deal = self.deal.get((part, mat))
            for me in meshes:
                me.calc_loop_triangles()
                co, cn = np.empty(len(me.vertices) * 3), np.empty(len(me.loops) * 3)
                me.vertices.foreach_get('co', co)
                me.corner_normals.foreach_get('vector', cn)
                co, cn = co.reshape(-1, 3), cn.reshape(-1, 3)
                for t in me.loop_triangles:
                    tri = []
                    to = mat
                    if deal:
                        c = co[list(t.vertices)].mean(0)
                        to = deal((c[0], c[2], -c[1]))
                    pos, nor, idx, seen = into.setdefault(to, ([], [], [], {}))
                    for v, l in zip(t.vertices, t.loops):
                        p, n = co[v], cn[l]
                        k = (*np.round(p, 6), *np.round(n, 3))
                        if k not in seen:
                            seen[k] = len(pos)
                            pos.append((p[0], p[2], -p[1]))
                            nor.append((n[0], n[2], -n[1]))
                        tri.append(seen[k])
                    if len(set(tri)) == 3:
                        idx.append(tri)
            for to, (pos, nor, idx, _) in into.items():
                out.append((part, joint, when, to, np.array(pos), np.array(nor), np.array(idx)))
        return out

    def pack(self):
        """The parts as the engine reads them: positions, normals and UVs in 16 bits, all base64."""
        b64 = lambda a: base64.b64encode(a.tobytes()).decode()
        parts, total = [], 0
        for part, joint, when, mat, P, N, T in self.collect():
            assert len(P) < 65536, f'{part}: too many points'
            assert np.isfinite(P).all() and np.isfinite(N).all(), f'{part}: a point nowhere'
            lo, hi = P.min(0), P.max(0)
            packed = dict(name=part, material=mat)
            if joint != 'body':
                packed['joint'] = joint
            if when:
                packed['when'] = when
            packed.update(lo=[round(float(v), 6) for v in lo], hi=[round(float(v), 6) for v in hi], position=b64(np.round((P - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype('<u2')), fine=True, normal=b64(np.round(N * 32767).astype('<i2')))
            if part in self.uv:
                packed['uv'] = b64(np.round(np.clip([self.uv[part](p) for p in P], 0, 1) * 65535).astype('<u2'))
            packed['index'] = b64(T.astype('<u2'))
            parts.append(packed)
            total += len(T)
        return parts, total


def along(outline):
    """How far along a line of (x, y) points the place nearest to a point is, as a function of the point; and the line's length."""
    P = np.array(outline, float)
    D = P[1:] - P[:-1]
    L = np.maximum((D * D).sum(1), 1e-18)
    S = np.concatenate([[0], np.cumsum(np.sqrt(L))])

    def at(q):
        q = np.array(q, float)
        t = np.clip(((q - P[:-1]) * D).sum(1) / L, 0, 1)
        i = int((((P[:-1] + D * t[:, None]) - q) ** 2).sum(1).argmin())
        return S[i] + t[i] * math.sqrt(L[i])
    return at, S[-1]


def tidy(v):
    """Numbers as they are written: plain, and to a hundredth of a millimeter."""
    if isinstance(v, dict):
        return {k: tidy(x) for k, x in v.items()}
    if isinstance(v, (list, tuple, np.ndarray)):
        return [tidy(x) for x in v]
    if hasattr(v, 'item'):
        v = v.item()
    return round(v, 5) if isinstance(v, float) else v


def write(path, about, parts, info):
    with open(path, 'w') as f:
        f.write(f'// {about} Made by scripts/motorcycles/export.py; do not edit.\n')
        f.write('export const PARTS = [\n')
        for p in parts:
            f.write('  ' + json.dumps(p, separators=(',', ':')) + ',\n')
        f.write('];\n')
        f.write('export const INFO = ' + json.dumps(tidy(info)) + ';\n')
