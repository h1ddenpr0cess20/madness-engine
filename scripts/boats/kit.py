"""What the boats and their motors are modeled with: solids built in Blender, beveled and smoothed there, and packed for the engine.

Everything is laid out as the engine has it, in meters: x to port, y up, z to the bow. Blender's own z is up, so a mesh
is turned as it goes in (`to_blender`) and turned back as it comes out; the .blend files stand the right way up.
"""
import base64
import json
import math

import bmesh
import bpy
import numpy as np


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def lerp(a, b, t):
    return a + (b - a) * t


def ease(a, b, v):
    t = clamp((v - a) / (b - a)) if b != a else float(v > a)
    return t * t * (3 - 2 * t)


def spline(points, n):
    """`n` points along a Catmull-Rom curve through `points` (any number of values each), evenly by index."""
    P = [np.array(p, float) for p in points]
    P = [2 * P[0] - P[1], *P, 2 * P[-1] - P[-2]]
    out = []
    for i in range(n):
        s = i / (n - 1) * (len(P) - 3)
        k = min(int(s), len(P) - 4)
        t = s - k
        a, b, c, d = P[k:k + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out


def track(points):
    """A smooth function through [(where, value), ...] (monotone between them, flat past the ends)."""
    points = sorted(points, key=lambda p: p[0])
    xs = [p[0] for p in points]
    ys = [np.array(p[1], float) for p in points]
    n = len(xs)
    d = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(n - 1)]
    m = [d[0]]
    for i in range(1, n - 1):
        same = d[i - 1] * d[i] > 0
        m.append(np.where(same, 2 * d[i - 1] * d[i] / np.where(same, d[i - 1] + d[i], 1), 0))
    m.append(d[-1])

    def at(x):
        if x <= xs[0]:
            return float(ys[0]) if ys[0].ndim == 0 else ys[0]
        if x >= xs[-1]:
            return float(ys[-1]) if ys[-1].ndim == 0 else ys[-1]
        i = max(j for j in range(n - 1) if xs[j] <= x)
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        v = (2 * t ** 3 - 3 * t * t + 1) * ys[i] + (t ** 3 - 2 * t * t + t) * h * m[i] + (3 * t * t - 2 * t ** 3) * ys[i + 1] + (t ** 3 - t * t) * h * m[i + 1]
        return float(v) if np.ndim(v) == 0 else v
    return at


class Model:
    """A thing being modeled: its solids, kept by part (`name`) and surface (`mat`)."""

    def __init__(self, name):
        self.name = name
        self.parts = {}
        self.points = {}

    # ———————————————————————————————————————————— the solids

    def raw(self, part, mat, verts, faces, bevel=0.0, segments=2, angle=32, smooth=True, outward=True, subdivide=0, crease=30):
        """A mesh of `faces` over `verts`: turned to face out, beveled at its hard edges, smooth but for those over `angle`."""
        bm = bmesh.new()
        vs = [bm.verts.new((v[0], -v[2], v[1])) for v in verts]
        for f in faces:
            ids = [k for i, k in enumerate(f) if k != f[i - 1]]
            if len(set(ids)) < 3:
                continue
            try:
                bm.faces.new([vs[k] for k in ids])
            except ValueError:
                pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        if outward:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel > 0:
            hard = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(crease)]
            bmesh.ops.bevel(bm, geom=hard, offset=bevel, segments=segments, profile=0.5, affect='EDGES', clamp_overlap=True)
        me = bpy.data.meshes.new(part)
        bm.to_mesh(me)
        bm.free()
        if subdivide:
            ob = bpy.data.objects.new('tmp', me)
            bpy.context.collection.objects.link(ob)
            m = ob.modifiers.new('s', 'SUBSURF')
            m.levels = m.render_levels = subdivide
            dg = bpy.context.evaluated_depsgraph_get()
            out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
            bpy.data.objects.remove(ob)
            me = out
        if smooth:
            me.shade_smooth()
            me.set_sharp_from_angle(angle=math.radians(angle))
        self.parts.setdefault((part, mat), []).append(me)
        return self

    def keep(self, names, inside, low):
        """Draws the points of parts `names` in to within `inside(z, y)` of the middle, and up to `low(z)`: nothing pokes through a hull."""
        for (part, _), meshes in self.parts.items():
            if part not in names:
                continue
            for me in meshes:
                for v in me.vertices:
                    z = -v.co.y
                    y = max(v.co.z, low(z))
                    w = max(0.0, inside(z, y))
                    v.co = (max(-w, min(w, v.co.x)), v.co.y, y)
                me.update()

    def grid(self, part, mat, rows, closed=False, caps=False, **kw):
        """A skin over `rows` of points; `closed` joins each row round, `caps` fills the first and last, or only the first ('first')."""
        n = len(rows[0])
        verts = [p for r in rows for p in r]
        faces = []
        for i in range(len(rows) - 1):
            for j in range(n if closed else n - 1):
                a, b = i * n + j, i * n + (j + 1) % n
                faces.append((a, b, b + n, a + n))
        if caps:
            faces.append(tuple(range(n)))
            if caps != 'first':
                faces.append(tuple(range((len(rows) - 1) * n, len(rows) * n)))
        return self.raw(part, mat, verts, faces, **kw)

    def box(self, part, mat, at, size, bevel=0.01, turn=(0, 0, 0), taper=(1, 1), **kw):
        """A box `size` about `at`, turned by `turn` (radians, x then y then z); its top `taper` (x, z) as big as its foot."""
        w, h, d = (s / 2 for s in size)
        v = [(x * (taper[0] if y > 0 else 1) * w, y * h, z * (taper[1] if y > 0 else 1) * d) for y in (-1, 1) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        return self.raw(part, mat, [place(p, at, turn) for p in v], f, bevel=bevel, **kw)

    def slab(self, part, mat, outline, y0, y1, bevel=0.008, **kw):
        """
        A flat plate over plan `outline` ([x, z]...), from y0 up to y1 (each a height, or a function of x, z). One the same on
        both sides (up one, back down the other) is faced across from side to side: as one great face, bent, its top would
        be cut into long triangles that go under its foot.
        """
        n = len(outline)
        h0 = y0 if callable(y0) else lambda x, z: y0
        h1 = y1 if callable(y1) else lambda x, z: y1
        v = [(x, h0(x, z), z) for x, z in outline] + [(x, h1(x, z), z) for x, z in outline]
        even = all(abs(x + outline[n - 1 - i][0]) < 1e-6 and abs(q - outline[n - 1 - i][1]) < 1e-6 for i, (x, q) in enumerate(outline))
        flat = [(i, i + 1, n - 2 - i, n - 1 - i) for i in range((n - 1) // 2)] if even else [tuple(range(n))]
        f = flat + [tuple(k + n for k in g) for g in flat] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        return self.raw(part, mat, v, f, bevel=bevel, **kw)

    def side(self, part, mat, outline, x0, x1, bevel=0.01, **kw):
        """A side profile ([z, y]...) from x0 across to x1."""
        n = len(outline)
        v = [(x0, y, z) for z, y in outline] + [(x1, y, z) for z, y in outline]
        f = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        return self.raw(part, mat, v, f, bevel=bevel, **kw)

    def tube(self, part, mat, path, r, around=10, closed=False, smooth_path=0, flat=1.0, caps=True, **kw):
        """A round bar along `path`; `r` a radius, or one for each point."""
        P = [np.array(p, float) for p in (spline(path, smooth_path) if smooth_path else path)]
        n = len(P)
        R = [r] * n if np.isscalar(r) else (list(np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r)))
        rows, side = [], None
        for i, p in enumerate(P):
            a, b = (P[(i + 1) % n], P[i - 1]) if closed else (P[min(n - 1, i + 1)], P[max(0, i - 1)])
            t = (a - b) / (np.linalg.norm(a - b) or 1)
            if side is None:
                side = np.array([0, 1.0, 0]) if abs(t[1]) < 0.9 else np.array([1.0, 0, 0])
            side = side - t * side.dot(t)
            side /= np.linalg.norm(side)
            up = np.cross(t, side)
            rows.append([p + R[i] * (side * math.cos(k / around * 2 * math.pi) * flat + up * math.sin(k / around * 2 * math.pi)) for k in range(around)])
        if closed:
            rows.append(rows[0])
        return self.grid(part, mat, rows, closed=True, caps=False if closed else caps, **kw)

    def lathe(self, part, mat, profile, at=(0, 0, 0), axis='y', around=24, squash=(1, 1), caps=True, **kw):
        """A turned solid: `profile` as (radius, along) about `axis` through `at`; its last end is left open with `caps='first'`."""
        rows = []
        for r, h in profile:
            row = []
            for k in range(around):
                a = k / around * 2 * math.pi
                u, w = r * math.cos(a) * squash[0], r * math.sin(a) * squash[1]
                q = {'y': (u, h, w), 'z': (u, w, h), 'x': (h, u, w)}[axis]
                row.append((at[0] + q[0], at[1] + q[1], at[2] + q[2]))
            rows.append(row)
        return self.grid(part, mat, rows, closed=True, caps=caps, **kw)

    def cushion(self, part, mat, at, size, turn=(0, 0, 0), puff=0.35, taper=(1, 1), levels=2):
        """An upholstered pad: a box rounded all over, fuller in its middle."""
        w, h, d = (s / 2 for s in size)
        n = 3
        verts, faces, ids = [], [], {}

        def vid(i, j, k):
            if (i, j, k) not in ids:
                x, y, z = 2 * i / n - 1, 2 * j / 2 - 1, 2 * k / n - 1
                mid = (1 - x * x) * (1 - z * z)
                y2 = y * (1 + puff * mid * (y > 0))
                tx, tz = (lerp(1, taper[0], (y + 1) / 2), lerp(1, taper[1], (y + 1) / 2))
                ids[(i, j, k)] = len(verts)
                verts.append(place((x * w * tx, y2 * h, z * d * tz), at, turn))
            return ids[(i, j, k)]
        for a in range(n):
            for b in range(n):
                for j in (0, 2):
                    faces.append((vid(a, j, b), vid(a + 1, j, b), vid(a + 1, j, b + 1), vid(a, j, b + 1)))
            for j in range(2):
                for e in (0, n):
                    faces.append((vid(a, j, e), vid(a + 1, j, e), vid(a + 1, j + 1, e), vid(a, j + 1, e)))
                    faces.append((vid(e, j, a), vid(e, j, a + 1), vid(e, j + 1, a + 1), vid(e, j + 1, a)))
        # (Its edges held a little, so it is a pad and not an egg.)
        return self.raw(part, mat, verts, faces, bevel=min(w, h, d) * 0.55, segments=2, crease=50, subdivide=levels - 1, angle=180)

    # ———————————————————————————————————————————— out

    def collect(self):
        """Each part's points, normals and triangles, a point split wherever its normal is."""
        out = []
        for (part, mat), meshes in self.parts.items():
            pos, nor, idx, seen = [], [], [], {}
            for me in meshes:
                me.calc_loop_triangles()
                co = np.empty(len(me.vertices) * 3)
                me.vertices.foreach_get('co', co)
                co = co.reshape(-1, 3)
                cn = np.empty(len(me.loops) * 3)
                me.corner_normals.foreach_get('vector', cn)
                cn = cn.reshape(-1, 3)
                for t in me.loop_triangles:
                    tri = []
                    for v, l in zip(t.vertices, t.loops):
                        p, n = co[v], cn[l]
                        key = (*np.round(p, 5), *np.round(n, 2))
                        if key not in seen:
                            seen[key] = len(pos)
                            pos.append((p[0], p[2], -p[1]))
                            nor.append((n[0], n[2], -n[1]))
                        tri.append(seen[key])
                    if len(set(tri)) == 3:
                        idx.append(tri)
            out.append((part, mat, np.array(pos), np.array(nor), np.array(idx)))
        return out

    def pack(self):
        """The parts as the engine reads them: positions in 16 bits within the part's box, normals in 8, all base64."""
        b64 = lambda a: base64.b64encode(a.tobytes()).decode()
        parts, total = [], 0
        for part, mat, P, N, T in self.collect():
            assert len(P) < 65536, f'{part}: too many points'
            lo, hi = P.min(0), P.max(0)
            q = np.round((P - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype('<u2')
            parts.append(dict(name=part, material=mat, lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi], position=b64(q), normal=b64(np.round(N * 127).astype('i1')), index=b64(T.astype('<u2'))))
            total += len(T)
        return parts, total

    def objects(self, at=(0, 0, 0), colors=None):
        """Puts it in the Blender scene, an object for each part."""
        coll = bpy.data.collections.new(self.name)
        bpy.context.scene.collection.children.link(coll)
        for (part, mat), meshes in self.parts.items():
            m = bpy.data.materials.get(mat)
            if not m:
                m = bpy.data.materials.new(mat)
                m.diffuse_color = (*(colors or {}).get(mat, (0.6, 0.6, 0.6)), 1)
            for i, me in enumerate(meshes):
                me.materials.clear()
                me.materials.append(m)
                ob = bpy.data.objects.new(f'{part}.{mat}.{i}', me)
                ob.location = (at[0], -at[2], at[1])
                coll.objects.link(ob)


def place(p, at, turn):
    x, y, z = p
    a, b, c = turn
    y, z = y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a)
    x, z = x * math.cos(b) + z * math.sin(b), -x * math.sin(b) + z * math.cos(b)
    x, y = x * math.cos(c) - y * math.sin(c), x * math.sin(c) + y * math.cos(c)
    return (x + at[0], y + at[1], z + at[2])


def write(path, about, parts, info):
    """Writes a data module: PARTS and INFO."""
    with open(path, 'w') as f:
        f.write(f'// {about} Made by scripts/boats/export.py; do not edit.\n')
        f.write('export const PARTS = [\n')
        for p in parts:
            f.write('  ' + json.dumps(p, separators=(',', ':')) + ',\n')
        f.write('];\n')
        f.write('export const INFO = ' + json.dumps(info, indent=2) + ';\n')
