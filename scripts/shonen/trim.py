"""
Stage 4: the gi's trim, on the sewn and settled cloth (dressed.blend), saved as outfit.blend.

    python trim.py <work dir> [--preview]

The collar: a thick band folded over the gi's front edges and round the back of his neck (where his right front laps
under his left, only as far as it shows). The belt: a crimson band round his waist over the gi, tied at the front in a
square knot, its two tails cloth (simulated, falling over the gi). The wraps: a strip of cotton wound up each wrist and
forearm, each turn over half the last. The sandals: straw soles, their cords from between his first two toes over the
top of each foot, round behind his heel.

Every band is swept along a path with a frame worked out from what it lies on (the cloth's or his skin's normal),
and checked to face out once made.
"""

import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import blend  # noqa: E402
import figure as F  # noqa: E402
import sew  # noqa: E402
from sdf import Common, Cone, Plane, Union, prepare, settle, surface  # noqa: E402


def smoothstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def resample(P, step, closed=False):
    """The path through P again, points every `step` along it (Catmull-Rom between them)."""
    P = np.asarray(P, float)
    if closed:
        P = np.concatenate([P, P[:1]])
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(s[-1] / step))
    t = np.linspace(0, s[-1], n, endpoint=not closed)
    return np.stack([np.interp(t, s, P[:, i]) for i in range(3)], axis=1)


def sweep(P, across, up, profile, closed=False):
    """
    A band along the path P: at each point the profile (m×2: along `across`, along `up`) drawn about it. Its triangles
    face out from the path (checked; flipped if the frame had them face in).
    """
    P, A, U = np.asarray(P, float), _unit(across), _unit(up)
    n, m = len(P), len(profile)
    V = (P[:, None, :] + profile[None, :, 0, None] * A[:, None, :] + profile[None, :, 1, None] * U[:, None, :]).reshape(-1, 3)
    Fs = []
    rings = n if closed else n - 1
    for i in range(rings):
        i2 = (i + 1) % n
        for j in range(m):
            j2 = (j + 1) % m
            a, b, c, d = i * m + j, i * m + j2, i2 * m + j2, i2 * m + j
            Fs += [(a, b, c), (a, c, d)]
    if not closed:
        V = np.concatenate([V, P[:1], P[-1:]])
        c0, c1 = len(V) - 2, len(V) - 1
        for j in range(m):
            j2 = (j + 1) % m
            Fs.append((c0, j2, j))
            Fs.append((c1, (n - 1) * m + j, (n - 1) * m + j2))
    Fs = np.array(Fs)
    # Facing out: from the path's point each face belongs to.
    nrm = np.cross(V[Fs[:, 1]] - V[Fs[:, 0]], V[Fs[:, 2]] - V[Fs[:, 0]])
    centers = V[Fs].mean(1)
    k = np.minimum(Fs[:, 0] // m, n - 1)
    if np.mean(np.sum(nrm * (centers - P[k]), axis=1) > 0) < 0.5:
        Fs = Fs[:, [0, 2, 1]]
    return V, Fs


def rounded_rect(w, h, r, count=3):
    """A rectangle w across by h up, its corners rounded by r, counter-clockwise."""
    pts = []
    for cx, cy, a0 in [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]:
        for a in np.radians(np.linspace(a0, a0 + 90, count + 1)):
            pts.append((cx + r * np.cos(a), cy + r * np.sin(a)))
    return np.array(pts)


def circle(r, count=8):
    a = np.linspace(0, 2 * np.pi, count, endpoint=False)
    return np.stack([r * np.cos(a), r * np.sin(a)], axis=1)


def tree(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg)
    me = e.to_mesh()
    verts = [ob.matrix_world @ v.co for v in me.vertices]
    t = BVHTree.FromPolygons(verts, [tuple(p.vertices) for p in me.polygons])
    e.to_mesh_clear()
    return t


def mesh_data(ob):
    V = blend.verts_of(ob)
    N = np.array([v.normal[:] for v in ob.data.vertices])
    return V, blend.from_blender(N)


def add(name, V, T, garment):
    ob = blend.mesh_object(name, V, T)
    for p in ob.data.polygons:
        p.use_smooth = True
    ob['garment'] = garment
    return ob


# ———————————————————————————————————————————————— the collar

def collar(gi):
    path = json.loads(gi['collar'])
    src = np.zeros(len(gi.data.vertices), int)
    gi.data.attributes['src'].data.foreach_get('value', src)
    where = {s: i for i, s in enumerate(src)}
    V, N = mesh_data(gi)
    ids = [where[p] for p in path if p in where]
    P = V[ids]
    Nn = N[ids]
    # Where his right front has gone under his left (past his middle), its collar is hidden: stop it there.
    right_start = int(np.argmin(np.abs(P[:, 0]) + 10 * (np.arange(len(P)) < len(P) // 2)))  # (not used)
    keep = np.ones(len(P), bool)
    half = len(P) // 2
    for i in range(half, len(P)):
        if P[i, 0] > -0.004 and P[i, 1] < 1.38:
            keep[i:] = False
            break
    P, Nn = P[keep], Nn[keep]
    # Smoothed, spaced evenly; the normal taken from the cloth near each point.
    Q = resample(P, 0.006)
    # Smoothed along its length (the cloth's edge is wavy; a collar is stiff), then back onto the cloth.
    for _ in range(12):
        Q[1:-1] = 0.5 * Q[1:-1] + 0.25 * (Q[:-2] + Q[2:])
    t = tree(gi)
    Q = np.array([blend.from_blender(np.array(t.find_nearest(Vector(blend.to_blender(q)))[0])) for q in Q])
    up, into = [], []
    for i, q in enumerate(Q):
        loc, nrm, _idx, _d = t.find_nearest(Vector(blend.to_blender(q)))
        nn = blend.from_blender(np.array(nrm))
        k = np.argmin(np.linalg.norm(P - q, axis=1))
        nn = nn if np.dot(nn, Nn[k]) >= 0 else -nn
        up.append(nn)
    up = _unit(np.array(up))
    T = _unit(np.gradient(Q, axis=0))
    # Into the cloth from its edge: the side the cloth lies on (toward the cloth's nearby points).
    near = V[np.random.default_rng(0).choice(len(V), size=min(len(V), 4000), replace=False)]
    for i, q in enumerate(Q):
        b = _unit(np.cross(up[i], T[i]))
        d = near - q
        close = d[np.linalg.norm(d, axis=1) < 0.05]
        if len(close) and np.mean(close @ b) < 0:
            b = -b
        into.append(b)
    into = _unit(np.array(into))
    # The band: 34 mm wide (4 of it past the edge), 6 mm thick, a little proud of the cloth.
    prof = rounded_rect(0.038, 0.006, 0.0022, count=2)
    prof[:, 0] += 0.015
    prof[:, 1] += 0.0018
    Vc, Tc = sweep(Q, into, up, prof)
    return Vc, Tc


# ———————————————————————————————————————————————— the hems

def boundary_runs(ob):
    """The cloth's open edges, each loop of them in order (vertex indices)."""
    me = ob.data
    E = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get('vertices', E)
    E = E.reshape(-1, 2)
    faces = np.zeros(len(E), int)
    key = {tuple(sorted(e)): i for i, e in enumerate(E)}
    for p in me.polygons:
        vs = list(p.vertices)
        for a, b in zip(vs, vs[1:] + vs[:1]):
            faces[key[tuple(sorted((a, b)))]] += 1
    nb = {}
    for a, b in E[faces == 1]:
        nb.setdefault(a, []).append(b)
        nb.setdefault(b, []).append(a)
    loops, seen = [], set()
    for start in nb:
        if start in seen:
            continue
        loop, prev, cur = [start], None, start
        seen.add(start)
        while True:
            nxt = [v for v in nb[cur] if v != prev and v not in seen]
            if not nxt:
                break
            prev, cur = cur, nxt[0]
            seen.add(cur)
            loop.append(cur)
        if len(loop) > 8:
            loops.append(loop)
    return loops


def hems(ob, covered, width=0.011, thick=0.0042):
    """
    The turned hems of a garment: a narrow band, stitched down, round each of its open edges that nothing else covers
    (the collar and the belt cover theirs). A cloth's edge drawn as one sheet has no thickness to catch the light or
    the ink; a hem has, so the gi's skirt reads over the pants, an armhole round the arm, a cuff at the ankle.
    `covered` is a list of trees (BVHs) of what already covers an edge.
    """
    V, N = mesh_data(ob)
    t = tree(ob)
    Vs, Ts = [], []
    for loop in boundary_runs(ob):
        P = V[loop]
        hidden = np.zeros(len(P), bool)
        for c in covered:
            for i, q in enumerate(P):
                hit = c.find_nearest(Vector(blend.to_blender(q)), 0.016)
                if hit[0] is not None:
                    hidden[i] = True
        # Runs of the loop left showing (the loop is closed: a run may wrap past its start).
        if hidden.all():
            continue
        shift = int(np.argmax(hidden)) if hidden.any() else 0
        order = np.roll(np.arange(len(P)), -shift)
        runs, cur = [], []
        for i in order:
            if hidden[i]:
                if len(cur) > 4:
                    runs.append(cur)
                cur = []
            else:
                cur.append(i)
        closed = not hidden.any()
        if len(cur) > 4:
            runs.append(cur)
        for run in runs:
            Q = resample(P[run], 0.006, closed=closed)
            for _ in range(6):
                if closed:
                    Q = 0.5 * Q + 0.25 * (np.roll(Q, 1, 0) + np.roll(Q, -1, 0))
                else:
                    Q[1:-1] = 0.5 * Q[1:-1] + 0.25 * (Q[:-2] + Q[2:])
            up, into = [], []
            Tg = _unit(np.gradient(Q, axis=0))
            for i, q in enumerate(Q):
                loc, nrm, _f, _d = t.find_nearest(Vector(blend.to_blender(q)))
                Q[i] = blend.from_blender(np.array(loc))
                nn = blend.from_blender(np.array(nrm))
                k = run[int(np.argmin(np.linalg.norm(P[run] - Q[i], axis=1)))]
                nn = nn if np.dot(nn, N[loop[k]]) >= 0 else -nn
                b = _unit(np.cross(nn, Tg[i]))
                # Into the cloth: toward its points near this one, away from the edge.
                d = V[np.linalg.norm(V - Q[i], axis=1) < 0.03] - Q[i]
                if len(d) and np.mean(d @ b) < 0:
                    b = -b
                up.append(nn)
                into.append(b)
            prof = rounded_rect(width, thick, thick * 0.45, count=1)
            prof[:, 0] += width / 2 - 0.0015  # (lapped a hair past the edge, so no gap shows)
            prof[:, 1] += thick * 0.30
            Vh, Th = sweep(Q, np.array(into), np.array(up), prof, closed=closed)
            Ts.append(Th + sum(len(v) for v in Vs))
            Vs.append(Vh)
    if not Vs:
        return None, None
    return np.concatenate(Vs), np.concatenate(Ts)


# ———————————————————————————————————————————————— the belt

BELT_Y = 0.996
BELT_W = 0.044


def belt(objects):
    trees = [tree(ob) for ob in objects]
    ring = []
    for phi in np.linspace(0, 2 * np.pi, 160, endpoint=False):
        d = np.array([np.sin(phi), 0.0, np.cos(phi)])
        r = 0.0
        for dy in np.linspace(-BELT_W / 2, BELT_W / 2, 5):
            start = np.array([0.0, BELT_Y + dy, -0.02])
            for t in trees:
                hit = t.ray_cast(Vector(blend.to_blender(start)), Vector(blend.to_blender(d)), 0.5)
                if hit[0] is not None:
                    r = max(r, float(np.dot(blend.from_blender(np.array(hit[0])) - start, d)))
        ring.append(np.array([0.0, BELT_Y, -0.02]) + d * (r + 0.0034))
    ring = np.array(ring)
    # Smooth the ring (the cloth under it is folded; the belt bridges the folds).
    for _ in range(6):
        ring = 0.5 * ring + 0.25 * (np.roll(ring, 1, 0) + np.roll(ring, -1, 0))
    out = ring - np.array([0, BELT_Y, -0.02])
    out[:, 1] = 0
    up = np.tile([0.0, 1.0, 0.0], (len(ring), 1))
    prof = rounded_rect(0.0058, BELT_W, 0.0024)  # across = out from him, up = up
    V, T = sweep(ring, _unit(out), up, prof, closed=True)
    front = ring[0]
    return V, T, front, ring


def tuck(ob, ring, under, whole=False):
    """
    The cloth under the belt pressed in under it, as a belt tied tight presses it: every point of it that would stand
    out past the belt's inside (`under` meters inside it), over the belt's height and a little beyond (falling off over
    a centimeter), drawn in to there. The belt bridges the cloth's folds; without this they poke out at its edges.
    A sheet is pressed flat; a band with thickness of its own (`whole`, the collar) is pushed in whole, each piece of it
    by the most any part of it near by (9 mm round) stands out, so that it keeps its thickness and its faces.
    """
    V = blend.verts_of(ob)
    c = np.array([0.0, BELT_Y, -0.02])
    R = np.linalg.norm((ring - c)[:, [0, 2]], axis=1)  # the ring's radius round him, at each of its angles
    phi_r = np.arctan2(ring[:, 0] - c[0], ring[:, 2] - c[2])
    order = np.argsort(phi_r)
    phi_r, R = phi_r[order], R[order]
    d = V[:, [0, 2]] - c[[0, 2]]
    r = np.linalg.norm(d, axis=1)
    phi = np.arctan2(d[:, 0], d[:, 1])
    limit = np.interp(phi, phi_r, R, period=2 * np.pi) - 0.0029 - under
    dy = np.abs(V[:, 1] - BELT_Y) - BELT_W / 2
    w = 1 - smoothstep(dy / 0.010)  # 1 over the belt's height, to 0 a centimeter past its edges
    target = np.minimum(r, limit + (1 - w) * 0.05)
    if whole:
        from scipy.spatial import cKDTree
        excess = r - target
        near = cKDTree(V).query_ball_point(V, 0.009)
        push = np.array([excess[n].max() for n in near])
        target = r - push * w
    k = (r > 1e-6) & (target < r)
    V[k, 0] = c[0] + d[k, 0] * (target[k] / r[k])
    V[k, 2] = c[2] + d[k, 1] * (target[k] / r[k])
    blend.set_verts(ob, V)
    return int(k.sum())


def knot(front, tilt=np.radians(7)):
    """
    The square knot at his front, as it shows: a band of the belt (its own section) wrapped round the crossed ends,
    across the front of the belt and back into it, a little tilted, as a knot pulled tight sits. Swept like the belt,
    so its edges are as clean as the belt's and take the same ink.
    """
    c = front + np.array([0.0, 0.0, 0.010])
    core = c + np.array([0.0, 0.0, -0.002])
    a, b = 0.027, 0.0085  # half the knot's width, half its depth round the crossed ends
    th = np.linspace(0, 2 * np.pi, 64, endpoint=False)
    P = core + np.stack([a * np.cos(th), np.zeros_like(th), b * np.sin(th)], axis=1)
    out = _unit(np.stack([np.cos(th) / a, np.zeros_like(th), np.sin(th) / b], axis=1))
    up = np.array([np.sin(tilt), np.cos(tilt), 0.0])
    R = np.array([[np.cos(tilt), -np.sin(tilt), 0], [np.sin(tilt), np.cos(tilt), 0], [0, 0, 1]])
    P = core + (P - core) @ R.T
    out = out @ R.T
    prof = rounded_rect(0.0060, BELT_W * 1.14, 0.0026)  # (taller than the belt, so its edges show over it)
    V, T = sweep(P, out, np.tile(up, (len(P), 1)), prof, closed=True)
    return V, T, None, c


def tails(c, colliders, frames=50):
    """The belt's two ends, hanging from the knot: cloth strips, their tops held."""
    Vs, Ts, pins = [], [], []
    for side in (-1, 1):
        n_across, n_down = 6, 34
        length = 0.27 if side < 0 else 0.245  # (one end a little shorter, as a belt tied by hand is)
        a = np.radians(13 if side < 0 else 17) * side
        down = np.array([np.sin(a) * 0.9, -np.cos(a), 0.0])
        down = _unit(down)
        across = _unit(np.cross(down, [0, 0, 1]))
        top = c + np.array([side * 0.011, -0.006, 0.004])  # (from under the knot's band)
        base = len(Vs) and sum(len(v) for v in Vs)
        grid = []
        for i in range(n_down):
            for j in range(n_across):
                u = (j / (n_across - 1) - 0.5) * BELT_W * 0.95
                grid.append(top + down * (length * i / (n_down - 1)) + across * u + np.array([0, 0, 0.004 * i / n_down]))
        grid = np.array(grid)
        T = []
        for i in range(n_down - 1):
            for j in range(n_across - 1):
                a0 = i * n_across + j
                T += [(a0, a0 + n_across, a0 + n_across + 1), (a0, a0 + n_across + 1, a0 + 1)]
        T = np.array(T)
        # Facing out (+z, toward his front).
        nrm = np.cross(grid[T[:, 1]] - grid[T[:, 0]], grid[T[:, 2]] - grid[T[:, 0]])
        if np.mean(nrm[:, 2]) < 0:
            T = T[:, [0, 2, 1]]
        off = sum(len(v) for v in Vs)
        pins += list(range(off, off + 2 * n_across))
        Vs.append(grid)
        Ts.append(T + off)
    V, T = np.concatenate(Vs), np.concatenate(Ts)
    ob = blend.mesh_object('tails raw', V, T)
    g = ob.vertex_groups.new(name='pin')
    g.add(pins, 1.0, 'REPLACE')
    for o in colliders:
        if not any(m.type == 'COLLISION' for m in o.modifiers):
            o.modifiers.new('collision', 'COLLISION')
            o.collision.thickness_outer = 0.003
    mod = sew.cloth(ob, 'pin', mass=0.4, tension=60, bending=6.0, self_collide=False)
    Vs = sew.simulate(ob, mod, frames)
    bpy.data.objects.remove(ob)
    # Given thickness: the strip doubled, 4 mm apart, its edges closed.
    nrm = np.zeros_like(Vs)
    fn = np.cross(Vs[T[:, 1]] - Vs[T[:, 0]], Vs[T[:, 2]] - Vs[T[:, 0]])
    for k in range(3):
        np.add.at(nrm, T[:, k], fn)
    nrm = _unit(nrm)
    front, back = Vs + nrm * 0.002, Vs - nrm * 0.002
    n = len(Vs)
    VV = np.concatenate([front, back])
    TT = [T, T[:, [0, 2, 1]] + n]
    # Close the rims: every edge on the strip's border joined front to back.
    E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1)
    u, cnt = np.unique(E, axis=0, return_counts=True)
    border = u[cnt == 1]
    directed = {}
    for t in T:
        for x, y in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            directed[(min(x, y), max(x, y))] = (x, y)
    rim = []
    for a0, b0 in border:
        x, y = directed[(a0, b0)]
        rim += [(y, x, x + n), (y, x + n, y + n)]
    TT.append(np.array(rim))
    return VV, np.concatenate(TT)


# ———————————————————————————————————————————————— the wraps

def wraps(skin):
    S, E, W = F.JOINTS['shoulder'], F.JOINTS['elbow'], F.JOINTS['wrist']
    axis = _unit(E - W)
    length = 0.125
    pitch = 0.0128  # (each turn over more than half the last, so no gap opens where the forearm tapers)
    turns = length / pitch
    ref = _unit(np.cross(axis, [0, 0, 1]))
    ref2 = np.cross(axis, ref)
    pts = []
    for t in np.linspace(0, 1, int(turns * 40)):
        th = 2 * np.pi * turns * t
        r = np.cos(th) * ref + np.sin(th) * ref2
        c = W + axis * (-0.012 + length * t)
        pts.append(c + r * 0.06)
    pts = np.array(pts)
    # Onto his skin, a little off it (the strip lies on what is under it).
    P, N = settle(skin, pts, iterations=6, most=0.02)
    P = P + N * 0.0022  # (clear of the skin's ink line, which would show between the turns)
    across = []
    T = _unit(np.gradient(P, axis=0))
    for i in range(len(P)):
        a = axis - np.dot(axis, T[i]) * T[i]
        across.append(a)
    prof = rounded_rect(0.021, 0.0016, 0.0007, count=1)
    V, Tr = sweep(P, _unit(np.array(across)), N, prof)
    return V, Tr


# ———————————————————————————————————————————————— the sandals

def sandal_shape():
    A, B = F.JOINTS['ankle'], F.JOINTS['ball']
    heel = np.array([A[0], 0.0, -0.050])
    toe = np.array([B[0] - 0.006, 0.0, B[2] + 0.036])
    sole2d = Union([Cone(heel, np.array([B[0], 0.0, B[2]]), 0.043, 0.051, up=(0, 1, 0)),
                    Cone(np.array([B[0], 0.0, B[2]]), toe, 0.051, 0.044, up=(0, 1, 0))], k=0.03)
    slab = Union([Plane(np.array([0, 0.0016, 0]), np.array([0, 1.0, 0]), lo=np.array([-0.4, -0.05, -0.3]), hi=np.array([0.4, 0.05, 0.4]))])
    floor = Plane(np.array([0, -0.0075, 0]), np.array([0, -1.0, 0]), lo=np.array([-0.4, -0.05, -0.3]), hi=np.array([0.4, 0.05, 0.4]))
    sole = Common(Common(sole2d, slab, k=0.002), floor, k=0.002)
    # The cords: from between his first two toes, over the top of his foot to either side, round behind his heel.
    skin = F.body_shape()
    r = 0.0032
    gap = np.array([B[0] - 0.013, 0.010, B[2] + 0.022])
    inner = np.array([A[0] - 0.040, 0.006, 0.040])
    outer = np.array([A[0] + 0.045, 0.006, 0.040])
    top = np.array([A[0], 0.055, 0.075])
    cords = []

    def chain(ctrl, steps=24):
        ctrl = np.array(ctrl, float)
        P = resample(ctrl, 0.004)
        for _ in range(4):
            P, N = settle(skin, P, iterations=3, most=0.004)
            P = P + N * (r + 0.0006)
            P[:, 1] = np.maximum(P[:, 1], 0.0016 + r * 0.8)
        return [Cone(P[i], P[i + 1], r, r) for i in range(len(P) - 1)]

    # The thong and the V over his instep.
    cords += chain([gap, gap + np.array([0, 0.018, -0.010]), top + np.array([-0.012, -0.012, 0.010]), inner + np.array([0.004, 0.012, 0.004]), inner])
    cords += chain([gap + np.array([0, 0.018, -0.010]), top + np.array([0.014, -0.010, 0.010]), outer + np.array([-0.004, 0.012, 0.004]), outer])
    # Round behind his heel, from each side, at his ankle's height.
    back = np.array([A[0], 0.044, -0.076])
    cords += chain([inner, inner + np.array([-0.004, 0.030, -0.040]), back, outer + np.array([0.004, 0.030, -0.040]), outer])
    shape = Union([sole, Union(cords, k=0.0015)], k=0.0025)
    return shape


def sandals():
    shape = sandal_shape()
    prepare(shape)
    A, B = F.JOINTS['ankle'], F.JOINTS['ball']
    lo = np.array([A[0] - 0.08, -0.012, -0.11])
    hi = np.array([A[0] + 0.08, 0.075, 0.23])
    V, T = surface(shape, lo, hi, 0.0008)
    return V, T, shape


# ————————————————————————————————————————————————

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('--preview', action='store_true')
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.open_mainfile(filepath=os.path.join(a.work, 'dressed.blend'))
    body, gi, pants = (bpy.data.objects[n] for n in ('body', 'gi', 'pants'))
    t = time.time()

    if 'collar' in gi:
        V, T = collar(gi)
        add('collar', V, T, 'gi')
        print(f'trim: collar, {len(V)} vertices')

    V, T, front, ring = belt([body, pants, gi])
    belt_ob = add('belt', V, T, 'belt')
    moved = [tuck(gi, ring, 0.0008), tuck(pants, ring, 0.0025)]
    if 'collar' in bpy.data.objects:
        moved.append(tuck(bpy.data.objects['collar'], ring, 0.0006, whole=True))
    print(f'trim: tucked under the belt: {moved} points (gi, pants, collar)')
    Vk, Tk, _kshape, c = knot(front)
    add('knot', Vk, Tk, 'belt')
    Vt, Tt = tails(c, [body, pants, gi, belt_ob])
    add('belt tails', Vt, Tt, 'belt')
    print(f'trim: belt, knot and tails ({time.time() - t:.0f}s)')

    skin = F.body_shape()
    prepare(skin)
    covers = [tree(bpy.data.objects[n]) for n in ('collar', 'belt') if n in bpy.data.objects]
    for name, ob in (('gi hem', gi), ('pants hem', pants)):
        Vh, Th = hems(ob, covers)
        if Vh is not None:
            add(name, Vh, Th, ob['garment'])
            print(f'trim: {name}, {len(Vh)} vertices')
    Vw, Tw = wraps(skin)
    add('wrapL', Vw, Tw, 'wraps')
    Vm, Tm = Vw.copy(), Tw[:, [0, 2, 1]]
    Vm[:, 0] *= -1
    add('wrapR', Vm, Tm, 'wraps')
    print(f'trim: wraps ({time.time() - t:.0f}s)')

    Vs, Ts, _ = sandals()
    ob = add('sandalL', Vs, Ts, 'sandals')
    dec = ob.modifiers.new('budget', 'DECIMATE')
    dec.ratio = min(1.0, 5000 / max(1, len(Ts)))
    blend.apply_modifiers(ob)
    Vs2 = blend.verts_of(ob)
    Ts2 = np.array([tuple(p.vertices) for p in ob.data.polygons])
    Vm = Vs2.copy()
    Vm[:, 0] *= -1
    add('sandalR', Vm, Ts2[:, [0, 2, 1]], 'sandals')
    print(f'trim: sandals ({time.time() - t:.0f}s)')

    for o in bpy.data.objects:
        for m in list(getattr(o, 'modifiers', [])):
            if m.type == 'COLLISION':
                o.modifiers.remove(m)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.work, 'outfit.blend'))
    if a.preview:
        colors = {'gi': (0.10, 0.14, 0.32), 'pants': (0.08, 0.11, 0.27), 'belt': (0.6, 0.06, 0.05),
                  'wraps': (0.85, 0.82, 0.72), 'sandals': (0.62, 0.48, 0.26)}
        mats = {k: blend.material(k, v) for k, v in colors.items()}
        for o in bpy.data.objects:
            g = o.get('garment')
            if g in mats and not o.data.materials:
                o.data.materials.append(mats[g])
        blend.render_sheet(os.path.join(a.work, 'outfit.png'), views=('front', 'three-quarter', 'side', 'back'))
        blend.render_sheet(os.path.join(a.work, 'trim.png'), focus=(1.10, 0.36), views=('front', 'three-quarter'))
        blend.render_sheet(os.path.join(a.work, 'feet.png'), focus=(0.10, 0.14, 0.10), views=('front', 'three-quarter', 'outside'))


if __name__ == '__main__':
    main()
