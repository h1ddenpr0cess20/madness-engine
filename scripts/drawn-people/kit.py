"""
What the drawn people are made with: forms (distance fields, meshed) weighted to the engine's bones, and Grease Pencil
strokes laid on them, weighted as the form is under them.

A figure (paint_guy.py, accountant.py, senator.py, burnout.py) is a module with `figure()`, which gives a Figure of everything on him. export.py
turns that into the engine's data and blend.py into a rigged Blender file, so the two are always the same man.

The body under the clothes, the hands and the bones are the ink man's (scripts/ink-portrait), at the joints the engine's
people clips fit. Everything is in his build space: facing -y, z up, a unit about 14 cm.
"""
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'ink-portrait'))
import build as B  # noqa: E402
import export as E  # noqa: E402

FACE = np.array((0.0, -0.24, 0.45))      # Where the head's own middle stands on the body.
FRONT, BACK = (0, 1, 0), (0, -1, 0)      # The ways a stroke is cast onto him.
NONE = np.zeros(3)
engine_of = E.engine                     # Build space to the engine's (facing +z, y up, meters, his soles on 0).
step, ellipsoid, capsule, join, cut, whole = E.step, B.ellipsoid, B.capsule, B.join, B.cut, E.whole


def noise(p, size, seed=0.0):
    """Smooth and shapeless, about -1 to 1, its lumps about `size` across."""
    q = np.asarray(p, float) * (2.2 / size) + seed * np.array((3.1, 5.7, 1.9))
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    a = np.sin(x + 1.7 * np.sin(0.83 * y + 0.6)) * np.sin(1.13 * y + 1.3 * np.sin(0.71 * z)) + np.sin(0.91 * z + 1.5 * np.sin(0.77 * x + 2.1))
    return a / 1.6


def spot(p, c, r):
    """A soft patch round `c`, `r` across each way."""
    return np.exp(-np.sum(((p - np.array(c, float)) / np.array(r, float)) ** 2, -1))


def sided(s, sdf, lo, hi):
    """A form of his left side, or (s < 0) its mirror on his right."""
    return (sdf, lo, hi) if s > 0 else (B.mirrored(sdf), (-hi[0], *lo[1:]), (-lo[0], *hi[1:]))


def bones(eyes, hinge, mouth, corner):
    """The ink man's bones, with a figure's own eyes ({ 'L', 'R' }), jaw and mouth (`corner` out from the middle of it)."""
    out = []
    for name, parent, at in E.bones(eyes):
        if name in ('jaw', 'tongue'):
            at = hinge
        elif name.startswith('lip'):
            at = np.array(mouth) + ((corner if name.endswith('L') else -corner, 0.05, 0.03) if 'Corner' in name else NONE)
        out.append((name, parent, np.array(at, float)))
    return out


# --- strokes ---------------------------------------------------------------------------------------------------------------

def surface_point(form, p, lift=0.0):
    """Points brought onto a form (down its distance's gradient), and the way out of it there."""
    p = np.array(p, float)
    for _ in range(4):
        n = E.outward(form, p)
        p = p - n * form(p)[..., None]
    n = E.outward(form, p)
    return p + n * lift, n


def curve(points, count):
    """A smooth line through a few points (each any number of values), evenly along it."""
    p = np.array(points, float)
    if len(p) > 2:
        q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
        out = []
        for i in range(1, len(q) - 2):
            for t in np.linspace(0, 1, 12, endpoint=False):
                a, b, c, d = q[i - 1:i + 3]
                out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        p = np.array([*out, p[-1]])
    return resample(p, count)


def resample(p, count):
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p[:, :3], axis=0), axis=1))])
    t = np.linspace(0, along[-1], count)
    return np.stack([np.interp(t, along, p[:, k]) for k in range(p.shape[1])], -1)


def swept(form, points, toward, count=18):
    """A stroke through [(x, y, z, radius)], cast onto a form from outside along `toward`: [it], or [] if it misses."""
    toward, line = np.array(toward, float) / np.linalg.norm(toward), curve(points, count)
    t = np.linspace(-4, 3, 1100)
    hit = form(line[:, None, :3] + t[None, :, None] * toward) < 0
    on = hit.any(1)
    if on.sum() < 3:
        return []
    out = line[on]
    out[:, :3] = surface_point(form, out[:, :3] + t[hit[on].argmax(1)][:, None] * toward)[0]
    return [out]


def seen(form, points, count=14):
    """A stroke through [(x, z, radius)] as seen from in front, laid on a form."""
    return swept(form, [(x, 0, z, r) for x, z, r in points], FRONT, count)


def hairs(form, specs, bends=6):
    """
    Short strokes, each starting at `at` on a form and combed `length` along `way` over it, `width` at its thickest:
    [(at, way, length, width)] to as many strokes.
    """
    at, way, length, width = (np.array(v, float) for v in zip(*specs))
    way = way / np.linalg.norm(way, axis=1, keepdims=True)
    lines, p = [], at
    for i in range(bends):
        p, n = surface_point(form, p)
        t = i / (bends - 1)
        lines.append(np.concatenate([p, (width * (0.55 + 0.6 * np.sin(np.pi * min(1, 0.25 + t * 0.75))))[:, None]], 1))
        way = way - n * np.sum(way * n, 1, keepdims=True)
        way = way / np.linalg.norm(way, axis=1, keepdims=True)
        p = p + way * length[:, None] / (bends - 1) + np.stack([0.02 * np.sin(i * 1.3 + at[:, 0] * 9) * length * 4, 0 * width, 0 * width], -1)
    return list(np.stack(lines, 1))


def tube(points, radius, sides=6, closed=False):
    """A wire bent through `points`: its mesh's points, normals and faces."""
    p = np.array(points, float)
    if closed:
        d = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    else:
        d = np.gradient(p, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    u = np.cross(d, (0.11, 0.07, 1.0))
    u /= np.linalg.norm(u, axis=1, keepdims=True)
    w = np.cross(d, u)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    n = np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * w[:, None]
    v, k, f = p[:, None] + n * radius, len(p), []
    for i in range(k if closed else k - 1):
        for j in range(sides):
            a0, a1, b0, b1 = i * sides + j, i * sides + (j + 1) % sides, (i + 1) % k * sides + j, (i + 1) % k * sides + (j + 1) % sides
            f += [(a0, a1, b1), (a0, b1, b0)]
    if not closed:
        for i, turn in ((0, -1), (k - 1, 1)):
            f += [(i * sides, i * sides + j, i * sides + j + 1)[::turn] for j in range(1, sides - 1)]
    v, n, f = v.reshape(-1, 3), n.reshape(-1, 3), np.array(f)
    turn = np.einsum('ij,ij->i', np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), n[f[:, 0]] + n[f[:, 1]] + n[f[:, 2]]) < 0
    f[turn] = f[turn][:, ::-1]
    return v, n, f


# --- from a drawing ----------------------------------------------------------------------------------------------------------

class Viewpoint:
    """
    Where a drawing was seen from: turned `yaw`, `pitch` and `roll` to him, `scale` of its pixels to a unit, and the pixel `at`
    that `middle` (his own space) stands on. Through it the drawing's own lines are laid on him, and he is brought to them.
    """

    def __init__(self, yaw, pitch, roll, scale, at, middle=NONE):
        a, b, c = (np.array(Matrix.Rotation(t, 3, k)) for t, k in ((yaw, 'Z'), (pitch, 'X'), (roll, 'Y')))
        self.turn, self.scale, self.at, self.middle = c @ b @ a, scale, np.array(at, float), np.array(middle, float)
        self.right, self.into, self.up = self.turn

    def seen(self, p):
        """The pixels points are at."""
        q = (np.asarray(p) - self.middle) @ self.turn.T
        return np.stack([self.at[0] + self.scale * q[..., 0], self.at[1] - self.scale * q[..., 2]], -1)

    def point(self, px, depth=0.0):
        """The points under pixels, `depth` into the picture."""
        px = np.asarray(px, float)
        return self.middle + ((px[..., :1] - self.at[0]) * self.right + (self.at[1] - px[..., 1:2]) * self.up) / self.scale + np.asarray(depth)[..., None] * self.into

    def on(self, under, px, lift=0.0):
        """The points of a mesh that show at pixels, `lift` off it there (NaN where there is none)."""
        px = np.asarray(px, float)[:, :2]
        aim, out = px.copy(), np.full((len(px), 3), np.nan)
        for turn in range(3 if lift else 1):
            for i, q in enumerate(self.point(aim, -9.0)):
                hit = under.tree.ray_cast(Vector(q), Vector(self.into))
                out[i] = np.array(hit[0]) if hit[0] is not None else np.nan
            if lift:
                on = np.isfinite(out[:, 0])
                if not on.any():
                    break
                aim[on] += px[on] - self.seen(out[on] + under.lay(out[on])[1] * lift)
        return out

    def lay(self, under, lines, lift=0.0):
        """Traced lines, [(x, y, half width)] in pixels, as strokes on a mesh, which `lift` off it are where they were drawn."""
        out = []
        for q in lines:
            q = np.array(q, float)
            p = self.on(under, q, lift)
            ok = np.isfinite(p[:, 0])
            # (Where the surface falls away under a line, the line does not follow it.)
            ok[1:] &= np.linalg.norm(np.diff(p, axis=0), axis=1) < 6 * np.linalg.norm(np.diff(q[:, :2], axis=0), axis=1) / self.scale + .02
            if ok.sum() > 1:
                out.append(np.concatenate([p[ok], q[ok, 2:] / self.scale], 1))
        return out

    def bend(self, v, f, lines, inset, reach=70, rest=()):
        """
        How to move a mesh so that its outline falls on traced lines, `inset` pixels inside them (the line round him is drawn outside
        his edge): a function of points. `rest`, pixels that stay where they are.
        """
        from PIL import Image, ImageDraw
        from scipy.interpolate import RBFInterpolator
        from scipy.ndimage import median_filter
        fine, size, moves = 2, 1200, []
        at, go = [], []
        for q in lines:
            q = np.array(q, float)[::3, :2]
            way = np.gradient(q, axis=0)
            at.append(q)
            go.append(np.stack([way[:, 1], -way[:, 0]], 1) / np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-9))
        at, go = np.concatenate(at), np.concatenate(go)

        def moved(p):
            for move in moves:
                d = move(self.seen(p).reshape(-1, 2)).reshape(p.shape[:-1] + (2,)) / self.scale
                p = p + d[..., :1] * self.right - d[..., 1:] * self.up
            return p
        for turn in range(4):
            px, page = (self.seen(moved(v)) + 60) * fine, Image.new('1', (size * fine, size * fine))
            draw = ImageDraw.Draw(page)
            for t in px[f]:
                draw.polygon([tuple(c) for c in t], fill=1)
            page, t = np.array(page), np.arange(-reach, reach, .25)
            here = at[:, None] + go[:, None] * t[None, :, None]
            k = np.clip(np.round((here + 60) * fine).astype(int), 0, size * fine - 1)
            inside = page[k[..., 1], k[..., 0]]
            edge = inside[:, 1:] != inside[:, :-1]
            if not turn:        # Which side of each line he is on: the one more of him is on.
                side = np.where(inside[:, t > 0].sum(1) > inside[:, t < 0].sum(1), 1.0, -1.0)
            cost = np.where(edge & ((inside[:, 1:].astype(int) - inside[:, :-1]) * side[:, None] > 0), np.abs(t[1:]), 1e9)
            best = cost.argmin(1)
            ok = cost[np.arange(len(at)), best] < 1e8
            # (Not an edge of something else of him that happens to be nearer.)
            ok &= np.abs(t[best] - median_filter(t[best], 25)) < 6
            d = (side * inset - t[best] - .125)[:, None] * go
            print(f'    outline off by {np.abs(np.where(ok, side * inset - t[best], 0)).mean():.2f} pixels (at most {np.abs(np.where(ok, side * inset - t[best], 0)).max():.1f})')
            if turn == 3:
                break
            P = np.concatenate([at[ok] + (side * inset)[ok, None] * go[ok] - d[ok], *([np.array(rest, float)] if len(rest) else [])])
            D = np.concatenate([d[ok], np.zeros((len(rest), 2))])
            P, first = np.unique(np.round(P, 1), axis=0, return_index=True)
            moves.append(RBFInterpolator(P, D[first], kernel='linear', smoothing=.3, neighbors=None if len(P) < 900 else 60))
        return moved


# --- a figure ---------------------------------------------------------------------------------------------------------------

class Under:
    """A form's thinned mesh, or several as one, to lay strokes on."""

    def __init__(self, V, F, W):
        self.V, self.F, self.W = V, F, W
        self.tree = BVHTree.FromPolygons(V.tolist(), F.tolist())
        n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        N = np.zeros_like(V)
        for k in range(3):
            np.add.at(N, F[:, k], n)
        self.N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

    def cast(self, at, middle):
        """Points brought to the outside of it, straight out from `middle` (or in to it), and which of them there is any of it for."""
        out, on = np.array(at, float), []
        for i, p in enumerate(out):
            way = (p - middle) / np.linalg.norm(p - middle)
            hit = self.tree.ray_cast(Vector(middle + way * 4), Vector(-way))[0]
            on.append(hit is not None)
            if hit is not None:
                out[i] = hit
        return out, np.array(on)

    def lay(self, at, weigh=None):
        """Points brought onto it: where, the way out there, and their weights (as the triangle under each is, or by `weigh`)."""
        hits = [self.tree.find_nearest(Vector(p)) for p in at]
        p, F = np.array([h[0] for h in hits]), self.F[[h[2] for h in hits]]
        a, b, c = (self.V[F[:, k]] for k in range(3))
        u, v, w = b - a, c - a, p - a
        uu, uv, vv, wu, wv = (np.einsum('ij,ij->i', x, y) for x, y in ((u, u), (u, v), (v, v), (w, u), (w, v)))
        den = np.maximum(uu * vv - uv * uv, 1e-18)
        s, t = (vv * wu - uv * wv) / den, (uu * wv - uv * wu) / den
        k = np.clip(np.stack([1 - s - t, s, t], 1), 0, 1)
        k /= k.sum(1, keepdims=True)
        n = np.einsum('ij,ijk->ik', k, self.N[F])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        return p, n, weigh(p) if weigh else {bone: np.einsum('ij,ij->i', k, x[F]) for bone, x in self.W.items()}


class Figure:
    """Everything on him: `forms` [{ name, material, v, n, f, weights, uv }], `marks` [{ name, material, on, strokes, weigh, lift, view }], `bones` and `views`."""

    def __init__(self, bones_):
        # Square on, his neck in the middle (the ink man's drawing has it a little to one side).
        B.NECK, B.NECK_X = ((0, 0.14, -1.45), (0, 0.20, -0.1)), 0.0
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.plain = bpy.data.materials.new('plain')
        self.bones, self.forms, self.marks, self.unders, self.views = bones_, [], [], {}, {}

    def view(self, name, toward, none, full):
        """
        Something is only drawn as his head is seen from about one side: `toward` the eye (his own space), it is not there `none` degrees
        away from that, and all there at `full` (more than `none` for what is drawn from everywhere else). A line traced where a round thing
        turns out of sight is an edge from there alone.
        """
        toward = np.array(toward, float) / np.linalg.norm(toward)
        self.views[name] = toward, float(np.cos(np.radians(none))), float(np.cos(np.radians(full)))

    def add(self, name, material, v, n, f, weights, uv=None, view=None):
        self.forms.append({'name': name, 'material': material, 'v': v, 'n': n, 'f': f, 'weights': weights, 'uv': uv, 'view': view})

    def form(self, name, material, sdf, lo, hi, size, share, weigh, shift=NONE, pen=None, wash=None, bend=None):
        """A distance field as a mesh `size` fine, thinned to `share` of its faces, its points moved by `bend(points, faces)`'s function; `pen` and `wash`, if given, are baked into its uv."""
        ob, _ = B.mesh(name, sdf, lo, hi, Matrix.Identity(4), self.plain, step=size)
        v, f = E.thinned(ob, share)
        n, v = E.outward(sdf, v), v + shift
        w = weigh(v)
        if bend:
            v = bend(v, f)(v)
        self.add(name, material, v, n, f, w, None if pen is None else np.clip(np.stack([pen(v), wash(v)], -1), 0, 1))
        self.unders[name] = Under(v, f, w)

    def sheet(self, name, material, v, f, weigh, n=None, view=None):
        """A mesh of its own making."""
        v, f = np.array(v, float), np.array(f)
        u = Under(v, f, weigh(v))
        self.add(name, material, v, u.N if n is None else n, f, u.W, view=view)
        self.unders[name] = u
        return u

    def draw(self, name, material, strokes, on, shift=NONE, weigh=None, lift=0.012, view=None):
        """Strokes, [points × (x, y, z, radius)], laid on form `on` (or on several, taken as one), each point moving as the form under it does (or by `weigh`)."""
        self.marks.append({'name': name, 'material': material, 'strokes': [s + (*shift, 0) for s in strokes], 'on': on, 'weigh': weigh, 'lift': lift, 'view': view})

    def wire(self, name, material, lines, weigh, pencil=False, view=None):
        """Lines, [points x (x, y, z, radius)], that lie on nothing, drawn where they are; with `pencil`, as Grease Pencil strokes in Blender (blend.py) and not as a mesh."""
        V, F, base = [], [], 0
        for q in lines:
            way = np.gradient(q[:, :3], axis=0)
            side = np.cross(way, (0, 1, .01))
            side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
            V.append(np.stack([q[:, :3] - side * q[:, 3:], q[:, :3] + side * q[:, 3:]], 1).reshape(-1, 3))
            F += [t for i in range(base, base + 2 * len(q) - 2, 2) for t in ((i, i + 1, i + 3), (i, i + 3, i + 2))]
            base += 2 * len(q)
        V = np.concatenate(V)
        self.add(name, material, V, np.tile((0.0, -1.0, 0.0), (len(V), 1)), np.array(F), weigh(V), view=view)
        if pencil:
            self.forms[-1]['lines'] = lines, weigh

    def under(self, on):
        if not isinstance(on, tuple):
            return self.unders[on]
        if on not in self.unders:
            many, base = [self.unders[n] for n in on], 0
            total, F, W = sum(len(u.V) for u in many), [], {}
            for u in many:
                F.append(u.F + base)
                for k, x in u.W.items():
                    W.setdefault(k, np.zeros(total))[base:base + len(u.V)] = x
                base += len(u.V)
            self.unders[on] = Under(np.concatenate([u.V for u in many]), np.concatenate(F), W)
        return self.unders[on]
