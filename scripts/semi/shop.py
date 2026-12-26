"""What the semi is modeled with: the boats' solids (scripts/boats/kit.py), and sheet metal besides.

As there, everything is in meters: x to the left, y up, z ahead. A part is added to the `joint` that carries it and `only` for the
choices that have it; it is modeled where it stands, and the engine turns it about its joint.

Body panels are cut out of one curved surface (a `Chart`: two measures along it in, points out), so that neighbors always meet: each
panel is an outline on the chart, with holes, given its own hemmed edges, an inner skin, and the normals of the whole surface.
"""
import base64
import json
import math
import os
import sys
from contextlib import contextmanager

import bpy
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


def rect(x0, x1, y0, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def area2(loop):
    P = np.asarray(loop, float)
    Q = np.roll(P, -1, 0)
    return float((P[:, 0] * Q[:, 1] - Q[:, 0] * P[:, 1]).sum())


def rounded(points, r, per=5):
    """An outline of straight sides with its corners rounded; `r` a radius, or one for each corner."""
    out, n = [], len(points)
    R = [r] * n if np.isscalar(r) else r
    for i, p in enumerate(points):
        p, a, b = np.array(p, float), np.array(points[i - 1], float), np.array(points[(i + 1) % n], float)
        u, v = unit(a - p), unit(b - p)
        half = math.acos(clamp(float(np.dot(u, v)), -1, 1)) / 2
        if R[i] <= 0 or half > math.radians(85) or half < 0.02:
            out.append(tuple(p))
            continue
        cut = min(R[i] / math.tan(half), np.linalg.norm(a - p) * 0.48, np.linalg.norm(b - p) * 0.48)
        rad = cut * math.tan(half)
        mid = p + unit(u + v) * rad / math.sin(half)
        s, e = p + u * cut - mid, p + v * cut - mid
        turn = math.atan2(s[0] * e[1] - s[1] * e[0], float(np.dot(s, e)))
        for k in range(per + 1):
            q = turn * k / per
            out.append((mid[0] + s[0] * math.cos(q) - s[1] * math.sin(q), mid[1] + s[0] * math.sin(q) + s[1] * math.cos(q)))
    return out


def inset(loop, d):
    """An outline drawn in by `d` all round (out, if negative)."""
    P = np.asarray(loop, float)
    if area2(P) < 0:
        P = P[::-1]
    keep = np.linalg.norm(P - np.roll(P, 1, 0), axis=1) > 1e-7
    P = P[keep]
    a, b = P - np.roll(P, 1, 0), np.roll(P, -1, 0) - P
    a /= np.linalg.norm(a, axis=1)[:, None]
    b /= np.linalg.norm(b, axis=1)[:, None]
    na, nb = np.stack([-a[:, 1], a[:, 0]], 1), np.stack([-b[:, 1], b[:, 0]], 1)
    m = na + nb
    m /= np.maximum((m * na).sum(1), 0.35)[:, None]
    return [tuple(p) for p in P + m * d]


def finer(loop, step, closed=True):
    """An outline with points no further apart than `step`."""
    out, n = [], len(loop)
    for i in range(n if closed else n - 1):
        a, b = np.array(loop[i], float), np.array(loop[(i + 1) % n], float)
        k = max(1, int(math.ceil(np.linalg.norm(b - a) / step)))
        out += [tuple(a + (b - a) * j / k) for j in range(k)]
    return out if closed else out + [tuple(loop[-1])]


def within_loop(C, loop):
    """Which of points C are inside an outline."""
    L = np.asarray(loop, float)
    M = np.roll(L, -1, 0)
    cross = (L[:, 1] > C[:, 1:2]) != (M[:, 1] > C[:, 1:2])
    with np.errstate(divide='ignore', invalid='ignore'):
        at = (M[:, 0] - L[:, 0]) * (C[:, 1:2] - L[:, 1]) / (M[:, 1] - L[:, 1]) + L[:, 0]
    return (cross & (C[:, 0:1] < at)).sum(1) % 2 == 1


def filled(outer, holes=(), step=None, su=1.0):
    """Triangles over an outline and none of its holes: points, triangles, and each outline's points' numbers. `step` puts points inside too."""
    loops = []
    for k, loop in enumerate([outer, *holes]):
        loop = [tuple(p) for p in loop]
        if (area2(loop) < 0) != (k > 0):
            loop.reverse()
        loops.append(loop)
    points, edges, rings, n = [], [], [], 0
    for loop in loops:
        points += loop
        edges += [(n + i, n + (i + 1) % len(loop)) for i in range(len(loop))]
        rings.append(list(range(n, n + len(loop))))
        n += len(loop)
    if step:
        P = np.asarray(loops[0])
        lo, hi = P.min(0), P.max(0)
        nx, ny = max(1, int((hi[0] - lo[0]) / step)), max(1, int((hi[1] - lo[1]) / step))
        X, Y = np.meshgrid(lo[0] + (np.arange(nx) + 0.5) * (hi[0] - lo[0]) / nx, lo[1] + (np.arange(ny) + 0.5) * (hi[1] - lo[1]) / ny)
        X = X + (np.arange(ny)[:, None] % 2 - 0.5) * 0.5 * (hi[0] - lo[0]) / nx
        G = np.stack([X.ravel(), Y.ravel()], 1)
        ok = within_loop(G, loops[0])
        for h in loops[1:]:
            ok &= ~within_loop(G, h)
        G = G[ok]
        B = np.asarray(points[:n])
        if len(G):
            far = np.concatenate([((g[:, None] - B[None]) ** 2).sum(2).min(1) for g in np.array_split(G, max(1, len(G) // 500))])
            points += [tuple(g) for g in G[far > (step * 0.45) ** 2]]
    out, _, tris, orig, *_ = delaunay_2d_cdt([Vector(p) for p in points], edges, [], 1, 1e-7)
    assert len(out) == len(points), f'the outlines cross ({len(points)} points, {len(out)} after)'
    P = np.array([tuple(p) for p in out])
    # (The points may come back in another order.)
    where = {o: i for i, os_ in enumerate(orig) for o in os_}
    rings = [[where[i] for i in r] for r in rings]
    T = np.array(tris)
    C = P[T].mean(1)
    ok = within_loop(C, loops[0])
    for h in loops[1:]:
        ok &= ~within_loop(C, h)
    return P, T[ok], rings


class Chart:
    """A surface: `at(u, v)` gives points for arrays of the two measures along it (in meters, more or less); its outside is du × dv, times `way`. `pole` is the v it comes to a point at."""

    def __init__(self, at, way=1, e=2e-3, pole=None):
        self.at, self.way, self.e, self.pole = at, way, e, pole

    def normal(self, u, v):
        e = self.e
        # (Where the chart comes to a point its measures run together: just short of there is as good.)
        v = v if self.pole is None else np.minimum(v, self.pole)
        a = self.at(u + e, v) - self.at(u - e, v)
        b = self.at(u, v + e) - self.at(u, v - e)
        n = np.cross(a, b) * self.way
        return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


def flat(axis, at, way=1):
    """A flat chart: `axis` 'x' (u is z, v is y), 'z' (u is x, v is y) or 'y' (u is x, v is z), at that far along it; it faces the axis `way`."""
    if axis == 'x':
        return Chart(lambda u, v: np.stack([np.full_like(u, at), v, u], 1), -way)
    if axis == 'z':
        return Chart(lambda u, v: np.stack([u, v, np.full_like(u, at)], 1), way)
    return Chart(lambda u, v: np.stack([u, np.full_like(u, at), v], 1), -way)


class Model(Solids):
    def __init__(self, name):
        super().__init__(name)
        self.joint, self.when, self.M = 'body', {}, np.eye(4)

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

    def sides(self, joints=None):
        """Twice over: the left side, and its mirror on the right. `joints` are what each side's parts go on."""
        was, on = self.M, self.joint
        for i, s in enumerate((1, -1)):
            self.M = was @ np.diag([s, 1.0, 1.0, 1.0])
            if joints:
                self.joint = joints[i]
            yield s
        self.M, self.joint = was, on

    def key(self, part):
        return json.dumps([part, self.joint, self.when])

    def raw(self, part, mat, verts, faces, **kw):
        if not np.allclose(self.M, np.eye(4)):
            verts = [tuple(self.M[:3, :3] @ np.array(v, float) + self.M[:3, 3]) for v in verts]
            if np.linalg.det(self.M[:3, :3]) < 0:
                faces = [tuple(f)[::-1] for f in faces]
        return super().raw(self.key(part), mat, verts, faces, **kw)

    def mesh(self, part, mat, P, N, T):
        """A mesh of triangles with its normals given."""
        P, N, T = np.asarray(P, float), np.asarray(N, float), np.asarray(T, int)
        R = self.M[:3, :3]
        P, N = P @ R.T + self.M[:3, 3], N @ R.T
        if np.linalg.det(R) < 0:
            T = T[:, ::-1]
        a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
        T = T[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-11]
        me = bpy.data.meshes.new(part)
        me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).tolist(), [], T.tolist())
        N = N / np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
        me.shade_smooth()
        me.normals_split_custom_set_from_vertices(np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1).tolist())
        self.parts.setdefault((self.key(part), mat), []).append(me)
        return self

    # ———————————————————————————————————————————— sheet metal

    def panel(self, part, mat, chart, outline, holes=(), step=0.06, gap=0.0, hem=0.018, edge=0.003, inner=None, thick=0.02, lift=0.0, hole_hem=None, edge_mat=None, seam=None, dress=None):
        """A panel of `chart` inside `outline` and outside `holes`, drawn in by `gap`, its edges turned under by `hem` over a radius `edge`; `inner` is the
        material of its other side, `thick` behind it. `lift` stands it off the chart. Along `seam(u, v)` it is joined to its other half: no hem.
        `dress` maps a hole's number to what its hem is covered with inside."""
        loops = []
        for k, loop in enumerate([outline, *holes]):
            loop = inset(loop, (gap + edge) * (1 if k == 0 else -1)) if gap + edge else list(loop)
            loops.append(finer(loop, step * 0.7))
        UV, T, rings = filled(loops[0], loops[1:], step)
        u, v = UV[:, 0], UV[:, 1]
        N = chart.normal(u, v)
        P = chart.at(u, v) + N * lift
        a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
        if float((np.cross(b - a, c - a) * N[T[:, 0]]).sum()) < 0:
            T = T[:, ::-1]
        self.mesh(part, mat, P, N, T)
        if hem:
            for k, ring in enumerate(rings):
                deep = hem if k == 0 or hole_hem is None else hole_hem
                if deep <= 0:
                    continue
                p, n = P[ring], N[ring]
                t = np.roll(p, -1, 0) - np.roll(p, 1, 0)
                e = np.cross(t, n)
                e /= np.maximum(np.linalg.norm(e, axis=1), 1e-9)[:, None]
                sign = 1 if self._outward(UV, ring, chart, e, k == 0) else -1
                e = e * sign
                r = edge
                rows = [(p, n), (p + e * r * 0.7 - n * r * 0.3, n + e), (p + e * r - n * r, e), (p + e * r - n * (r + deep), e)]
                Q = np.concatenate([x for x, _ in rows])
                M = np.concatenate([y / np.linalg.norm(y, axis=1)[:, None] for _, y in rows])
                m, F = len(ring), []
                for i in range(len(rows) - 1):
                    for j in range(m):
                        a, b = i * m + j, i * m + (j + 1) % m
                        F += [(a, b, b + m), (a, b + m, a + m)]
                if seam:
                    on = [seam(*UV[q]) for q in ring]
                    F = [f for f in F if not (on[f[0] % m] and on[f[1] % m] and on[f[2] % m])]
                F = np.array(F)
                cr = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]])
                if float((cr * M[F[:, 0]]).sum()) < 0:
                    F = F[:, ::-1]
                cover = (dress or {}).get(k - 1)
                if cover:
                    far = (F >= m * 3).any(1)
                    self.mesh(part + ' inner', cover, Q, M, F[far])
                    F = F[~far]
                self.mesh(part, edge_mat or mat, Q, M, F)
        if inner:
            self.mesh(part + ' inner', inner, P - N * thick, -N, T[:, ::-1])
        return self

    @staticmethod
    def _outward(UV, ring, chart, e, outer):
        q = UV[ring]
        d = np.roll(q, -1, 0) - np.roll(q, 1, 0)
        away = np.stack([d[:, 1], -d[:, 0]], 1) * (1 if area2(q) > 0 else -1) * (1 if outer else -1)
        away /= np.maximum(np.linalg.norm(away, axis=1), 1e-9)[:, None]
        s = chart.at(q[:, 0] + away[:, 0] * 2e-3, q[:, 1] + away[:, 1] * 2e-3) - chart.at(q[:, 0], q[:, 1])
        return float((s * e).sum()) > 0

    def ribbon(self, part, mat, chart, line, width, high=0.004, closed=False, step=0.05, lift=0.0):
        """A raised strip along `line` on a chart: molding, a seal, a rail."""
        L = np.array(finer(line, step, closed), float)
        t = (np.roll(L, -1, 0) - np.roll(L, 1, 0)) if closed else np.gradient(L, axis=0)
        t /= np.maximum(np.linalg.norm(t, axis=1), 1e-9)[:, None]
        s = np.stack([-t[:, 1], t[:, 0]], 1) * width / 2
        prof = [(-1, -0.4), (-1, 0.55), (-0.72, 1), (0.72, 1), (1, 0.55), (1, -0.4)]
        rows = []
        for a, h in prof:
            q = L + s * a
            rows.append(chart.at(q[:, 0], q[:, 1]) + chart.normal(q[:, 0], q[:, 1]) * (h * high + lift))
        rows = [[r[i] for r in rows] for i in range(len(L))]
        if closed:
            rows.append(rows[0])
        return self.grid(part, mat, rows, closed=True, caps=not closed, angle=50)

    # ———————————————————————————————————————————— more solids

    def sheet(self, part, mat, outer, holes, x0, x1, bevel=0.0, **kw):
        """A plate with holes right through it: `outer` and each of `holes` an outline [(z, y)...], from x0 across to x1."""
        P, T, rings = filled(outer, holes)
        n = len(P)
        solid = [(x0, p[1], p[0]) for p in P] + [(x1, p[1], p[0]) for p in P]
        walls = [(r[i], r[(i + 1) % len(r)], r[(i + 1) % len(r)] + n, r[i] + n) for r in rings for i in range(len(r))]
        return self.raw(part, mat, solid, [tuple(map(int, t)) for t in T] + [tuple(int(v) + n for v in t) for t in T] + walls, bevel=bevel, **kw)

    def bolt(self, part, at, way, r=0.008, h=None, mat='bolt', around=6):
        """The hex head of a bolt on a face at `at`, standing out along `way`, on its washer."""
        h = h or r * 1.3
        with self.within(frame(at, way)):
            self.lathe(part, mat, [(r * 1.35, -h * 0.3), (r * 1.35, h * 0.15)], around=10, angle=40)
            self.lathe(part, mat, [(r * 1.1, 0), (r * 1.1, h * 0.86), (r * 0.85, h)], around=around, angle=20)
        return self

    def dome(self, part, mat, at, way, r=0.005, h=None, around=6):
        """A rivet."""
        h = h or r * 0.5
        with self.within(frame(at, way)):
            ring = [(r * math.cos(i / around * TAU), 0, r * math.sin(i / around * TAU)) for i in range(around)]
            P = np.array([(0, h, 0), *ring])
            N = np.array([(0, 1, 0), *[(p[0] / r * 0.7, 0.7, p[2] / r * 0.7) for p in ring]])
            self.mesh(part, mat, P, N, [(0, 1 + (i + 1) % around, 1 + i) for i in range(around)])
        return self

    def rod(self, part, mat, a, b, r, around=16, bevel=0.0, **kw):
        """A straight round bar from a to b."""
        a, b = np.array(a, float), np.array(b, float)
        with self.within(frame(a, b - a)):
            long = float(np.linalg.norm(b - a))
            c = min(bevel, r * 0.5)
            self.lathe(part, mat, [(r - c, 0), (r, c), (r, long - c), (r - c, long)] if c else [(r, 0), (r, long)], around=around, **{'angle': 40, **kw})
        return self

    def turned(self, part, mat, profile, at, way, around=24, **kw):
        """A lathed solid: `profile` as (radius, along `way`) from `at`."""
        with self.within(frame(at, way)):
            self.lathe(part, mat, profile, around=around, **{'angle': 40, **kw})
        return self

    def shell(self, part, mat, profile, at, way, around=24, face='out', **kw):
        """An open turned skin (no caps), seen from outside or in."""
        rows = [[(r * math.cos(k / around * TAU), h, r * math.sin(k / around * TAU)) for k in range(around)] for r, h in profile]
        if face == 'in':
            rows = rows[::-1]
        with self.within(frame(at, way)):
            self.grid(part, mat, rows, closed=True, outward=False, **{'angle': 40, **kw})
        return self

    def plate(self, part, mat, corners, thick, bevel=0.0, **kw):
        """A flat plate over 3D `corners`, `thick` through (to both sides)."""
        P = [np.array(c, float) for c in corners]
        n = np.zeros(3)
        for a, b in zip(P, P[1:] + P[:1]):
            n += np.cross(a, b)
        n = unit(n) * thick / 2
        k = len(P)
        return self.raw(part, mat, [p - n for p in P] + [p + n for p in P], [tuple(range(k)), tuple(range(k, 2 * k))] + [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)], bevel=bevel, **kw)

    def coil(self, part, mat, a, b, R, r, turns, around=6, per=12):
        """A helix from a to b: a spring, or a curly hose."""
        a, b = np.array(a, float), np.array(b, float)
        with self.within(frame(a, b - a)):
            long, n = float(np.linalg.norm(b - a)), int(turns * per)
            self.tube(part, mat, [(R * math.cos(i / per * TAU), long * i / n, R * math.sin(i / per * TAU)) for i in range(n + 1)], r, around=around)
        return self

    # ———————————————————————————————————————————— out

    def collect(self):
        """Each part's points, normals and triangles, a point split wherever its normal is."""
        out = []
        for (key, mat), meshes in self.parts.items():
            part, joint, when = json.loads(key)
            pos, nor, idx, n = [], [], [], 0
            for me in meshes:
                me.calc_loop_triangles()
                k = len(me.loop_triangles)
                if not k:
                    continue
                co, cn, tv, tl = np.empty(len(me.vertices) * 3), np.empty(len(me.loops) * 3), np.empty(k * 3, int), np.empty(k * 3, int)
                me.vertices.foreach_get('co', co)
                me.corner_normals.foreach_get('vector', cn)
                me.loop_triangles.foreach_get('vertices', tv)
                me.loop_triangles.foreach_get('loops', tl)
                pos.append(co.reshape(-1, 3)[tv])
                nor.append(cn.reshape(-1, 3)[tl])
                n += k * 3
            if not n:
                continue
            P, N = np.concatenate(pos), np.concatenate(nor)
            both = np.concatenate([np.round(P, 5), np.round(N, 2)], 1)
            _, first, back = np.unique(both, axis=0, return_index=True, return_inverse=True)
            T = back.reshape(-1, 3)
            T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]
            P, N = P[first], N[first]
            out.append((part, joint, when, mat, np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1), np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1), T))
        return out

    def pack(self):
        """The parts as the engine reads them: positions and normals in 16 bits, all base64; a part of over 65,535 points is in pieces."""
        b64 = lambda a: base64.b64encode(a.tobytes()).decode()
        parts, total = [], 0
        for part, joint, when, mat, P, N, T in self.collect():
            assert np.isfinite(P).all() and np.isfinite(N).all(), f'{part}: a point nowhere'
            for lot in np.array_split(T, max(1, math.ceil(len(P) / 50000))):
                use, back = np.unique(lot, return_inverse=True)
                p, n, t = P[use], N[use], back.reshape(-1, 3)
                assert len(p) < 65536, f'{part}: too many points'
                lo, hi = p.min(0), p.max(0)
                packed = dict(name=part, material=mat)
                if joint != 'body':
                    packed['joint'] = joint
                if when:
                    packed['when'] = when
                packed.update(lo=[round(float(v), 6) for v in lo], hi=[round(float(v), 6) for v in hi], position=b64(np.round((p - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype('<u2')), normal=b64(np.round(n * 127).astype('i1')), index=b64(t.astype('<u2')))
                parts.append(packed)
                total += len(t)
        return parts, total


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
        f.write(f'// {about} Made by scripts/semi/export.py; do not edit.\n')
        f.write('export const PARTS = [\n')
        for p in parts:
            f.write('  ' + json.dumps(p, separators=(',', ':')) + ',\n')
        f.write('];\n')
        f.write('export const INFO = ' + json.dumps(tidy(info)) + ';\n')
