"""
What the suit is hung with: belt and buckle, collar, bracers, boot cuffs, crest and clasps. Each is a profile run round the
body or round an outline, laid on the suit where it really is. The left half is made, and the right mirrored on the same UVs.

A piece is worked in millimeters: `a` along it, `b` over its profile from the hidden edge up and across.
"""
import numpy as np
import bpy  # noqa: F401 (mathutils comes with it)
from mathutils.bvhtree import BVHTree
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter

import studio
from figure import borrow
from maps import Texels, bell, noise, picture, smooth
from module import Mesh, halves, joined, normals, unit
from suit import block, soften, stitch

LEATHER, PANEL, ALLOY, CORE = range(4)
UP = np.array([0.0, 1.0, 0.0])


# ———————————————————————————————— laying things on the body

class Ground:
    """The body things are laid on."""

    def __init__(self, *meshes):
        self.trees = [BVHTree.FromPolygons(m.P.tolist(), m.F.tolist()) for m in meshes]

    def out(self, origin, direction, reach=0.4):
        """How far out from inside the body its surface is."""
        far = 0.0
        for tree in self.trees:
            hit = tree.ray_cast((origin + direction * reach).tolist(), (-direction).tolist(), reach)
            if hit[0] is not None:
                far = max(far, reach - hit[3])
        return far


class Round:
    """The surface about a limb or the trunk: `u` round it (0 to 1, or half of it), `s` along its axis from `at` (mm)."""

    def __init__(self, ground, at, axis, ahead, lo, hi, turn=(0, 2 * np.pi), sway=lambda t: 0 * t, even=(2.2, 1.6), nu=121, ns=25, bridge=0):
        self.lo, self.hi, self.turn = lo, hi, turn
        axis = unit(np.asarray(axis, float))
        e1 = unit(ahead - axis * (ahead @ axis))
        e2 = np.cross(axis, e1)
        e2 = e2 if e2[0] > 0 else -e2                                                  # round to his left
        full = turn[1] - turn[0] > 6
        th, ss = np.linspace(*turn, nu), np.linspace(lo, hi, ns)
        d = np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2
        aim = np.broadcast_to(d[:, None], (nu, ns, 3))
        origin = at + axis * ((ss[None] + sway(th)[:, None]) / 1000)[..., None]
        r = np.array([[ground.out(o, v) for o, v in zip(oo, vv)] for oo, vv in zip(origin, aim)])
        mode = ("wrap" if full else "mirror", "nearest")
        if full:
            r = r[:-1]
        if bridge:
            r = np.maximum(r, gaussian_filter(maximum_filter(r, (bridge, 1), mode=mode), (bridge / 2, 0), mode=mode))
        r = gaussian_filter(r, even, mode=mode)
        if full:
            r = np.concatenate([r, r[:1]])
        self.lay(origin + aim * r[..., None], aim)

    def lay(self, B, aim):
        self.B = B
        full, ns = np.allclose(B[0], B[-1]), B.shape[1]
        du = np.gradient(self.B, axis=0)
        if full:
            du[0] = du[-1] = (self.B[1] - self.B[-2]) / 2
        n = unit(np.cross(du, np.gradient(self.B, axis=1)))
        self.N = n * np.sign(np.einsum("ijk,ijk->ij", n, aim).mean())
        self.long = np.linalg.norm(np.diff(self.B[:, ns // 2], axis=0), axis=1).sum() * 1000

    def at(self, u, s, h):
        g = np.stack([u * (self.B.shape[0] - 1), (s - self.lo) / (self.hi - self.lo) * (self.B.shape[1] - 1)])
        read = lambda F: np.stack([map_coordinates(F[..., c], g, order=3, mode="nearest") for c in range(3)], -1)
        return read(self.B) + unit(read(self.N)) * (h / 1000)[..., None]


class Yoke(Round):
    """The same, for what comes down a neck and out over the shoulders: `s` is how far along the body, `hi` its top edge."""

    def __init__(self, ground, at, axis, lo, hi, lean, nu=121, step=2.0, even=(3, 1.5)):
        self.lo, self.hi = lo, hi
        n = int((hi - lo) / step) + 1
        th = np.linspace(0, np.pi, nu)
        e1 = unit(np.array([0, 0, 1.0]) - axis * axis[2])
        e2 = np.cross(axis, e1)
        e2 = e2 if e2[0] > 0 else -e2
        d = np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2
        B, A = np.empty((nu, n, 3)), np.empty((nu, n, 3))
        for i, v in enumerate(d):
            o = at + axis * (hi + lean(th[i])) / 1000
            p, t = o + v * ground.out(o, v, 0.13), -axis
            for j in range(n):
                m = unit(v * -(t @ axis) + axis * (t @ v))                              # out from the way down, in the same plane
                B[i, j], A[i, j] = p, m
                q = p + t * step / 1000 - m * 0.02
                nxt = q + m * ground.out(q, m, 0.045)
                t = unit(0.6 * t + 0.4 * unit(nxt - p))
                p = p + unit(nxt - p) * step / 1000
        B = np.stack([gaussian_filter(B[..., c], even, mode=("mirror", "nearest")) for c in range(3)], -1)
        B[0, :, 0] = B[-1, :, 0] = 0
        self.lay(B[:, ::-1], A[:, ::-1])
        self.long = np.linalg.norm(np.diff(self.B[:, n // 2], axis=0), axis=1).sum() * 1000


def path(points, corner=0.5, step=None):
    """A profile through `points` (s, h), its corners rounded; with a `step`, evenly laid out: the points, and how far along each is."""
    p = np.asarray(points, float)
    out = [p[0]]
    for a, b, c in zip(p, p[1:], p[2:]):
        r = min(corner, 0.45 * np.linalg.norm(b - a), 0.45 * np.linalg.norm(c - b))
        q0, q1 = b + (a - b) / np.linalg.norm(a - b) * r, b + (c - b) / np.linalg.norm(c - b) * r
        t = np.linspace(0, 1, 5)[:, None]
        out.extend((1 - t) ** 2 * q0 + 2 * t * (1 - t) * b + t * t * q1)
    out.append(p[-1])
    out = np.array(out)
    b = np.r_[0, np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]
    if step is None:
        return out, b
    t = np.linspace(0, b[-1], int(np.ceil(b[-1] / step)) + 1)
    return np.stack([np.interp(t, b, out[:, k]) for k in (0, 1)], 1), t


def filled(line, b, longest):
    """A profile with points between its own, so that none of its runs is longer than that."""
    at = np.concatenate([np.linspace(p, q, int(np.ceil((q - p) / longest)) + 1)[:-1] for p, q in zip(b, b[1:])] + [b[-1:]])
    return np.stack([np.interp(at, b, line[:, k]) for k in (0, 1)], 1), at


def lattice(n, m, closed=False):
    """The quads of an n by m grid."""
    i, j = np.meshgrid(np.arange(n if closed else n - 1), np.arange(m - 1), indexing="ij")
    k = (i + 1) % n
    return np.stack([i * m + j, k * m + j, k * m + j + 1, i * m + j + 1], -1).reshape(-1, 4)


class Piece:
    """One of them: its game mesh and its sculpt, and what its surface is (`look(a, b)`: fabric, engraving in mm, threads)."""

    def __init__(self, slot, name, look, low, high, rigid=None, mirror=True):
        self.slot, self.name, self.look, self.rigid, self.mirror = slot, name, look, rigid, mirror
        self.P, self.Q, self.uv, self.ab = low
        self.HP, self.HQ, self.Hab = high
        self.stone = "stone" in name


def outward(P, Q, toward):
    """The quads wound to face out."""
    n = np.cross(P[Q[:, 2]] - P[Q[:, 0]], P[Q[:, 3]] - P[Q[:, 1]])
    return Q if np.einsum("ij,ij->i", n, toward(P[Q].mean(1))).sum() > 0 else Q[:, ::-1]


def strip(slot, name, on, profile, look, across, form=lambda a, b, s: 0 * a, corner=0.6, step=0.45, **kw):
    """A profile (s, h, mm) run round `on`. `form(a, b, s)`: how far its outside stands out beyond that, in the game mesh as well."""
    def sheet(line, b, n, detail):
        u = np.linspace(0, 1, n)
        U, K = np.meshgrid(u, np.arange(len(line)), indexing="ij")
        s, h = line[K, 0], line[K, 1]
        a, bb = U * on.long, b[K]
        t = np.gradient(line, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        lift = form(a, bb, s)
        if detail:
            lift = lift + look(a, bb, s)[1]
        # The profile's own normal: out where it runs along, sideways where it turns up or down.
        s2, h2 = s - t[K, 1] * lift, h + t[K, 0] * lift
        P = on.at(U.ravel(), s2.ravel(), h2.ravel())
        return P, lattice(n, len(line)), np.stack([a.ravel(), bb.ravel(), s.ravel()], 1)
    lo, lb = path(profile, corner)
    keep = np.r_[True, np.diff(lb) > 0.25]
    # (Fewer points to a corner than the sculpt has, the ends kept.)
    pick = np.flatnonzero(keep)
    turn = np.r_[0, np.abs(np.diff(np.unwrap(np.arctan2(*np.diff(lo[pick], axis=0).T[::-1])))), 0]
    pick = pick[np.r_[True, (turn[1:-1] > 0.12) | (np.diff(lb[pick])[:-1] > 5), True]]
    P, Q, ab = sheet(*filled(lo[pick], lb[pick], 11), across + 1, False)
    hi, hb = path(profile, corner, step)
    HP, HQ, Hab = sheet(hi, hb, int(on.long / step) + 1, True)
    middle = on.B.mean((0, 1))
    toward = lambda c: c - middle
    Q, HQ = outward(P, Q, toward), outward(HP, HQ, toward)
    return Piece(slot, name, look, (P, Q, ab[:, :2], ab), (HP, HQ, Hab), **kw)


class Plane:
    """Where a rigid thing sits: flat, or bent over what is under it, x to his left and y up."""

    def __init__(self, ground, at, look, wide, bend=0.7, n=15, off=0.0, over=88):
        self.w = wide
        z = unit(np.asarray(look, float))
        x = unit(np.cross(UP, z))
        x = x if x[0] > 0 else -x
        y = np.cross(z, x)
        self.x, self.y, self.z = x, y, z
        g = np.linspace(-wide, wide, n)
        r = np.array([[ground.out(at - z * 0.12 + (x * i + y * j) / 1000, z) - 0.12 for j in g] for i in g])
        flat = np.percentile(r[n // 4: -n // 4, n // 4: -n // 4], over)
        r = np.where(r < flat - 0.05, flat - 0.05, r)
        s = 26 / (g[1] - g[0])
        even = gaussian_filter(r, s, mode="nearest")
        for _ in range(6):                                                             # a smooth sheet over what is there, not through it
            even = gaussian_filter(np.maximum(even, r), s / 2.5, mode="nearest")
        self.r = even * bend + flat * (1 - bend) + off / 1000
        self.o = at

    def at(self, x, y, h):
        n = len(self.r)
        g = np.stack([(x + self.w) / (2 * self.w) * (n - 1), (y + self.w) / (2 * self.w) * (n - 1)])
        r = map_coordinates(self.r, g, order=3, mode="nearest")
        return self.o + (self.x * x[..., None] + self.y * y[..., None]) / 1000 + self.z * (r + h / 1000)[..., None]


def inset(poly, d):
    """A convex outline (counterclockwise) drawn in by `d`, corner for corner."""
    n = len(poly)
    e = np.roll(poly, -1, 0) - poly
    e /= np.linalg.norm(e, axis=1, keepdims=True)
    out = np.empty_like(poly)
    for i in range(n):
        p, q = e[i - 1], e[i]
        m = np.array([-p[1], p[0]]) + np.array([-q[1], q[0]])
        out[i] = poly[i] + m / (1 + p @ q) * d
    return out


def depth(poly):
    """From the middle of a convex outline to its nearest side."""
    e = np.roll(poly, -1, 0) - poly
    w = poly.mean(0) - poly
    return np.min(np.abs(e[:, 0] * w[:, 1] - e[:, 1] * w[:, 0]) / np.linalg.norm(e, axis=1))


def boss(slot, name, on, outline, rings, look, per=6, corner=0.35, step=0.3, **kw):
    """
    A solid on an outline: `rings` are (how far in from it, how high), mm, from its foot up and in, the last closed over.
    """
    outline = np.asarray(outline, float)
    if np.sum(outline[:, 0] * np.roll(outline[:, 1], -1) - outline[:, 1] * np.roll(outline[:, 0], -1)) < 0:
        outline = outline[::-1]
    centre, k = outline.mean(0), len(outline)
    e = np.roll(outline, -1, 0) - outline
    reach = depth(outline)
    rings = [r for r in rings if r[0] < reach]

    def sheet(line, b, counts, detail):
        a0 = 0
        cols = []
        for i in range(k):
            t = np.arange(counts[i]) / counts[i]
            cols.append((np.full(counts[i], i), t, a0 + t * np.linalg.norm(e[i])))
            a0 += np.linalg.norm(e[i])
        edge, t, a = (np.concatenate(c) for c in zip(*cols))
        P2 = []
        for d in line[:, 0]:
            q = inset(outline, min(d, reach * 0.985))
            P2.append(q[edge] * (1 - t[:, None]) + np.roll(q, -1, 0)[edge] * t[:, None])
        P2 = np.stack(P2, 1)                                                           # round, in, xy
        h = np.broadcast_to(line[:, 1], P2.shape[:2]).copy()
        A, Bb = np.broadcast_to(a[:, None], h.shape), np.broadcast_to(b, h.shape)
        if detail:
            h += look(A, Bb, np.broadcast_to(line[:, 0], h.shape))[1]
        P = on.at(P2[..., 0].ravel(), P2[..., 1].ravel(), h.ravel())
        # Laid flat, the sides folded out: each ring as far from the middle as it is over the surface.
        far = b[-1] - b
        way = P2[:, 0] - centre
        long = np.linalg.norm(way, axis=1, keepdims=True)
        uv = centre + way[:, None] / long[:, None] * (np.linalg.norm(P2 - centre, axis=2) + np.maximum(far - (reach - line[:, 0]), 0) * 1.0)[..., None]
        n, m = h.shape
        Q = lattice(n, m, closed=True)
        ab = np.stack([A.ravel(), Bb.ravel(), np.broadcast_to(line[:, 0], h.shape).ravel()], 1)
        # The middle, closed over to a point.
        hub = on.at(centre[:1], centre[1:], np.array([h[:, -1].mean()]))
        P, uv, ab = np.r_[P, hub], np.r_[uv.reshape(-1, 2), centre[None]], np.r_[ab, [[0, b[-1], reach]]]
        rim = np.arange(n) * m + m - 1
        return P, Q, uv, ab, np.stack([rim, np.roll(rim, -1), np.full(n, n * m)], 1)

    lens = np.linalg.norm(e, axis=1)
    lo, lb = path(rings, corner)
    turn = np.r_[1, np.abs(np.diff(np.arctan2(*np.diff(lo, axis=0).T[::-1]))), 1]
    pick = np.flatnonzero(turn > 0.12)
    low = sheet(*filled(lo[pick], lb[pick], 9), np.full(k, per), False)
    hi, hb = path(rings, corner, step)
    high = sheet(hi, hb, np.maximum((lens / step).astype(int), 8), True)
    toward = lambda c: np.broadcast_to(on.z, c.shape)
    fan = lambda P, T: outward3(P, T, on.z)
    piece = Piece(slot, name, look, (low[0], outward(low[0], low[1], toward), low[2], low[3]), (high[0], outward(high[0], high[1], toward), high[3]), **kw)
    piece.cap, piece.Hcap = fan(low[0], low[4]), fan(high[0], high[4])
    return piece


def outward3(P, T, z):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    return T if (n @ z).sum() > 0 else T[:, ::-1]


# ———————————————————————————————— the pieces themselves

def rivet(a, pitch, off, d, r):
    """Domed rivets every `pitch`, `d` to the side: how high each stands, 0 to 1."""
    t = np.mod(a - off, pitch) - pitch / 2
    q = np.hypot(t, d) / r
    return np.sqrt(np.clip(1 - q * q, 0, 1)) - 0.35 * bell(q - 1.15, 0.14)


def groove(d, w):
    return -bell(d, w)


def belt(fig, ground):
    k = 0.88 if fig.female else 1.0
    old = fig.mesh("belt / Enamel")
    y = old.P[:, 1]
    front, back, side = (y[c].mean() for c in (old.P[:, 2] > old.P[:, 2].max() - 0.01, old.P[:, 2] < old.P[:, 2].min() + 0.01, np.abs(old.P[:, 0]) > np.abs(old.P[:, 0]).max() - 0.01))
    dip = lambda t: 1000 * (side - (back + front) / 2) * np.sin(t) ** 2 + 1000 * ((front - back) / 2 * np.cos(t) + (front + back) / 2 - side)
    at = np.array([0, side, old.P[:, 2].mean()])
    on = Round(ground, at, UP, np.array([0, 0, 1.0]), -34 * k, 34 * k, (0, np.pi), dip, even=(3, 6), bridge=9)
    H = 26 * k
    profile = [(-H + 1, -3), (-H, 2.2), (-H + 0.8, 5.4), (-H + 5.6, 5.4), (-H + 6.8, 2.9), (H - 6.8, 2.9), (H - 5.6, 5.4), (H - 0.8, 5.4), (H, 2.2), (H - 1, -3)]
    field = H - 7.4
    bare = 47 * k                                                                      # as far as the buckle reaches, and a little
    pitch = (on.long - bare) / 10

    def look(a, b, s):
        edge = np.abs(s)
        fabric = np.where(edge > H - 6.6, ALLOY, LEATHER)
        # Plates let into the strap, their ends cut to a point, riveted at each.
        t = np.mod(a - bare, pitch) - pitch / 2
        inside = np.minimum(field - 1.6 - edge, (pitch / 2 - 1.3 - np.abs(t) - 0.28 * edge) * 0.96)
        fabric = np.where((edge < H - 6.6) & (inside > 0) & (a > bare), PANEL, fabric)
        h = np.where((edge < H - 6.6) & (a > bare), 1.5 * smooth(0, 0.9, inside) - 0.55 * smooth(2.4, 3.1, inside) + 0.5 * smooth(5.2, 5.8, inside), 0)
        pin = rivet(a - bare, pitch, pitch / 2, s, 2.0) * (edge < 4) * (a > bare + pitch / 2)
        h += 0.9 * np.maximum(pin, 0)
        fabric = np.where((np.hypot(np.mod(a - bare - pitch / 2, pitch) - pitch / 2, s) < 2.0) & (a > bare + pitch / 2), ALLOY, fabric)
        # A bead run along the middle of each gold edge.
        rail = np.abs(edge - (H - 3.2))
        h += np.where(edge > H - 6.0, -0.35 * bell(rail - 1.35, 0.22), 0)
        return fabric, h, 0 * a
    parts = [strip("belt", "strap", on, profile, look, 40)]
    # The buckle: a flat thing, square to the strap and clear of its rails.
    low, mid, high = on.at(np.zeros(3), np.array([-H, 0, H]), np.full(3, 5.4))
    lean = np.cross([1.0, 0, 0], high - low)
    worn = Mesh(parts[0].HP, halves(parts[0].HQ))
    face = Plane(Ground(worn), mid, lean, 60, bend=0, n=41, over=100)
    W, T = 36 * k, 33 * k
    parts += gemmed("belt", "buckle", face, [(W, 0), (0, T), (-W, 0), (0, -T)], k, gem=0.40, foot=-9)
    # And a plate behind, where the strap would close.
    rear = Plane(ground, on.at(np.array([1.0]), np.array([0.0]), np.array([0.0]))[0], (0, 0, -1), 60, bend=0.4, off=2.5)
    c, r = 17 * k, 24 * k
    def shut(a, b, d):
        return np.where((d > 5.0) & (d < 9.5), PANEL, ALLOY), 0.8 * groove(d - 5.0, 0.3) + 0.8 * groove(d - 9.5, 0.3), 0 * a
    parts.append(boss("belt", "keeper", rear, [(c, r * 0.55), (c * 0.45, r), (-c * 0.45, r), (-c, r * 0.55), (-c, -r * 0.55), (-c * 0.45, -r), (c * 0.45, -r), (c, -r * 0.55)],
                      [(0, -3), (0, 4.5), (1.2, 6.2), (4.6, 6.4), (5.4, 5.6), (10, 5.8), (14, 6.4)], shut, per=2, rigid=(0, 0), mirror=False))
    return parts


def gemmed(slot, name, on, outline, k, gem=0.4, backing=3.2, mirror=False, tall=1.0, foot=-4):
    """A gem in a stepped gold frame on a leather backing."""
    outline = np.asarray(outline, float)
    reach = depth(outline)
    f = reach * (1 - gem)                                                              # how wide the frame is
    z = tall

    def back(a, b, d):
        return np.full(a.shape, LEATHER), 0 * a, 0 * a

    def frame(a, b, d):
        fabric = np.where((d > f * 0.52) & (d < f * 0.80), PANEL, ALLOY)
        h = 0.45 * groove(d - f * 0.52, 0.25) + 0.45 * groove(d - f * 0.80, 0.25)
        # Milled along the outer face.
        h += np.where((d > f * 0.16) & (d < f * 0.38), 0.22 * (np.abs(np.sin(np.pi * a / 1.5)) - 0.5), 0)
        return fabric, h, 0 * a

    def stone(a, b, d):
        return np.full(a.shape, CORE), 0 * a, 0 * a
    inner = inset(outline, f * 0.93)
    w = reach - f * 0.93
    same = dict(rigid=(0, 0), mirror=mirror)
    return [
        boss(slot, f"{name} backing", on, inset(outline, -backing * k), [(0, foot), (0, 1.8 * z), (0.9, 2.7 * z), (backing * k + 2.5, 2.9 * z)], back, per=3, **same),
        boss(slot, f"{name} frame", on, outline, [(0, 1.5 * z), (0, 4.6 * z), (f * 0.14, 6.2 * z), (f * 0.40, 6.6 * z), (f * 0.50, 5.2 * z), (f * 0.82, 4.4 * z), (f * 0.90, 6.0 * z), (f * 0.98, 6.0 * z), (f * 1.06, 3.2 * z), (f * 1.2, 3.0 * z)], frame, per=4, **same),
        boss(slot, f"{name} stone", on, inner, [(0, 3.0 * z), (0.05, 5.0 * z), (w * 0.34, 7.6 * z), (w * 0.60, 8.6 * z), (w * 0.62, 8.62 * z)], stone, per=3, corner=0.12, **same),
    ]


def collar(fig, ground):
    k = 0.86 if fig.female else 1.0
    old = fig.mesh("collar / Alloy")
    N = fig.joint["neck"]
    top = {q: old.P[c, 1].max() for q, c in (("front", old.P[:, 2] > old.P[:, 2].max() - 0.012), ("back", old.P[:, 2] < old.P[:, 2].min() + 0.012))}
    foot = 72 if fig.female else 62                                                    # low enough to cover the steps the suit's own edge goes in
    axis = unit(np.array([0, 1.0, 0.16]))
    at = np.array([0, (top["front"] + top["back"]) / 2, old.P[:, 2].mean()])
    lean = 500 * (top["front"] - top["back"])
    on = Yoke(ground, at, axis, -(foot + 2) * k, 0, lambda t: lean * np.cos(t) - 2 * np.sin(t) ** 2)
    profile = [(-foot * k, -2.5), (-foot * k, 2.4), ((3 - foot) * k, 3.6), (-33 * k, 4.4), (-30 * k, 3.0), (-28.5 * k, 2.6), (-9, 4.6), (-8.2, 6.2), (-2.2, 6.8), (-0.4, 5.2), (-0.8, 2.6), (-7, 1.4)]
    rib = on.long / 26

    def look(a, b, s):
        fabric = np.where(s > -8.4, ALLOY, np.where(s > -29.5 * k, LEATHER, PANEL))
        fabric = np.where((s < (6.5 - foot) * k) & (s > (3.8 - foot) * k), ALLOY, fabric)
        band = smooth(-27.5 * k, -26 * k, s) * smooth(-10.5, -12, s)
        # Channels quilted up the band; stitched along the yoke.
        h = band * (0.8 * np.abs(np.sin(np.pi * a / rib)) ** 0.5 - 0.5)
        h += 0.5 * groove(s + (foot - 6.6) * k, 0.3) + 0.5 * groove(s + (foot - 3.7) * k, 0.3)
        h += np.where((s > -7.6) & (s < -2), 0.3 * groove(s + 5.0, 0.28), 0)
        thread = stitch(a, s + (foot - 8.4) * k) + stitch(a, s + 34.5 * k)
        return fabric, h, thread

    # Under it the suit's own neckband, so that without a collar the neck is still finished.
    def bound(a, b, s):
        return np.where(s < -44 * k, PANEL, LEATHER), 0.35 * groove(s + 44 * k, 0.3) + 0.35 * groove(s + 19 * k, 0.3), stitch(a, s + (foot - 5) * k) + stitch(a, s + 41 * k)
    band = [((1 - foot) * k, -2.5), ((1 - foot) * k, 1.4), ((2.5 - foot) * k, 2.1), (-45 * k, 2.2), (-43.5 * k, 2.9), (-32 * k, 2.8), (-29 * k, 1.9), (-16 * k, 2.4), (-13.5 * k, 1.4), (-13.5 * k, -2.5)]
    under = strip("body", "neckband", on, band, bound, 34)
    under.apart = "collar"                                                              # seen only when that is off: not in its shade
    return [strip("collar", "collar", on, profile, look, 34), under]


def bracers(fig, ground):
    k = 0.86 if fig.female else 1.0
    E, H = fig.joint["foreL"], fig.joint["handL"]
    along = E - H
    long = np.linalg.norm(along) * 1000
    lo, hi = 0.035 * long, 0.60 * long
    out = np.array([1.0, 0, 0.25])
    peak = 9 * k
    on = Round(ground, H, along, -out, -4, hi + 14, (0, 2 * np.pi), even=(4, 2.6), nu=97)
    half = on.long / 2

    def form(a, b, s):
        # A keel down the outer side, its ends drawn out to points.
        q = np.abs(a - half) / half
        body = smooth(lo - 1, lo + 6, s) * smooth(hi + 1, hi - 6, s)
        return (2.6 * k * np.clip(1 - q / 0.42, 0, 1) ** 1.3 + 0.8 * smooth(lo + 20, hi, s)) * body * (b > 6)
    point = lambda a: peak * np.clip(1 - np.abs(a - half) / half / 0.5, 0, 1)
    profile = [(lo + 7, 0.6), (lo, 1.4), (lo - 0.6, 4.4), (lo + 1.2, 5.8), (lo + 9, 5.8), (lo + 10.6, 3.8), (hi - 13.5, 4.2), (hi - 12, 7.0), (hi - 2, 8.0), (hi, 6.6), (hi - 0.6, 2.0), (hi - 7, 0.6)]
    room = hi - lo

    def look(a, b, s):
        q = np.abs(a - half)
        out = (b > 5) & (b < room + 12)
        v = s + 0.22 * q                                                               # chevrons, their points along the keel
        lame = room / 3.6
        t = np.mod(v - lo - 10, lame)
        field = (s > lo + 11.2) & (s < hi - 14.2)
        fabric = np.where(field, PANEL, ALLOY)
        fabric = np.where(field & (t < 1.6), LEATHER, fabric)
        fabric = np.where(~out, LEATHER, fabric)
        wide = q > half * 0.66
        fabric = np.where(field & wide, LEATHER, fabric)
        lap = 1.1 * smooth(1.4, 2.0, t) * (0.55 + 0.45 * (1 - t / lame))
        h = np.where(field & ~wide, lap - 0.9 * bell(q - half * 0.66, 0.5) + 0.55 * bell(q, 0.8), np.where(field, 0.35 * np.abs(np.sin(np.pi * s / 4.2)), 0))
        band = out & ~field
        mid = np.where(s < lo + 11, lo + 5.1, hi - 7)
        h = np.where(band, 0.4 * groove(np.abs(s - mid) - 2.6, 0.28) + 0.75 * np.maximum(rivet(a, half / 5, 0, s - mid, 1.35), -0.2), h)
        thread = np.where(field & wide, stitch(s, q - half * 0.66 - 2.4), 0)
        return fabric, h, thread
    return [strip("bracers", "bracer", on, profile, look, 40, form=form)]


def cuffs(fig, ground, top):
    """The strap that closes each boot, `top` (m) up the leg."""
    k = 0.9 if fig.female else 1.0
    K, A = fig.joint["shinL"], fig.joint["footL"]
    at = A + (K - A) * ((top - A[1]) / (K[1] - A[1]))
    on = Round(ground, at, K - A, np.array([0, 0, -1.0]), -30 * k, 12, (0, 2 * np.pi), even=(4, 2.6), nu=97)
    half = on.long / 2
    rise = lambda a: 8 * k * np.clip(1 - np.abs(a - half) / half / 0.36, 0, 1)
    profile = [(-25 * k, -1), (-25 * k, 6.0), (-23.4 * k, 7.0), (-9.5, 7.0), (-8.4, 7.6), (-7.4, 9.4), (-1.0, 10.2), (0.8, 8.8), (0.4, 3.4), (-8, 1.5)]

    def look(a, b, s):
        gold = s > -8.0
        fabric = np.where(gold & (b < 60), ALLOY, LEATHER)
        clasp = np.abs(np.abs(a - half) - half * 0.52)
        box = np.maximum(clasp - 7.5, np.abs(s + 16.2 * k) - 6.0)
        fabric = np.where(~gold & (box < 0) & (b < 40), ALLOY, fabric)
        h = np.where(gold, 0.4 * groove(np.abs(s + 4.4) - 1.7, 0.25), 1.3 * smooth(0.0, -1.0, box) - 0.9 * smooth(-2.2, -2.8, box) + 0.7 * smooth(-3.9, -4.4, box))
        thread = np.where(~gold & (box > 1.2), stitch(a, s + 11.4) + stitch(a, s + 22.0 * k), 0)
        return fabric, h, thread
    return [strip("cuffs", "cuff", on, profile, look, 40)]


# The sunburst's rays: which way each points (degrees), how long it is (mm) and how wide at its end. Drawn by hand: no two alike.
RAYS = ((92, 47, 8.4), (63, 43, 7.6), (35, 48, 8.8), (4, 44, 7.8), (-24, 47, 8.6), (-52, 42, 7.6),
        (-81, 48, 8.6), (-113, 43, 7.8), (-141, 47, 8.4), (-172, 45, 8.0), (157, 43, 7.6), (124, 48, 8.8))


def sunburst(fig, ground):
    """The captain's emblem: a burst of enameled rays, each edged in metal on a leather bed."""
    old = fig.mesh("crest / Enamel")
    lo, hi = old.P.min(0), old.P.max(0)
    on = Plane(ground, np.array([0, (lo[1] + hi[1]) / 2 - 0.012, 0.0]), (0, 0.16, 1), 100, bend=1.0, n=51, off=1.0)
    plain = lambda fabric: lambda a, b, d: (np.full(a.shape, fabric), 0 * a, 0 * a)

    def edging(a, b, d):
        return np.full(a.shape, ALLOY), 0.12 * (np.abs(np.sin(np.pi * a / 1.5)) - 0.5) * (d > 0.7), 0 * a
    parts = []
    for i, (way, long, wide) in enumerate(RAYS):
        way, long, w = np.radians(way), long * 1.42, wide * 0.68
        d, n = np.array([np.cos(way), np.sin(way)]), np.array([-np.sin(way), np.cos(way)])
        # From past the middle, so that they grow out of one another, to an end cut on the slant.
        shape = np.array([-d * 2 - n * 2.6, d * 16 - n * 3.9, d * (long - 3) - n * w, d * long - n * w * 0.5, d * (long + 1) + n * w * 0.4, d * (long - 2.4) + n * w, d * 16 + n * 3.9, -d * 2 + n * 2.6])
        z = 0.04 * i                                                                   # (where two cross, one is on top)
        for name, out, rings, look in (
                ("bed", 4.4, [(0, -4), (0, 1.4), (0.8, 2.3), (3, 2.4)], plain(LEATHER)),
                ("edging", 2.1, [(0, 1.5), (0, 3.6), (0.5, 4.2), (3, 4.3)], edging),
                ("ray", 0, [(0, 3.4), (0, 6.0), (0.5, 6.9), (2.2, 8.4), (2.5, 8.5)], plain(PANEL))):
            parts.append(boss("crest", f"{name} {i}", on, inset(shape, -out), [(r, h + z) for r, h in rings], look, per=2, rigid=(0, 0), mirror=False))
    return parts


def crest(fig, ground):
    if not fig.female:
        return sunburst(fig, ground)
    k = 0.86
    old = fig.mesh("crest / Enamel")
    lo, hi = old.P.min(0), old.P.max(0)
    at = np.array([0, (lo[1] + hi[1]) / 2, 0.0])
    on = Plane(ground, at, (0, 0.10, 1), 165, bend=1.0, n=61, off=1.0)
    W, T = 43 * k, 88 * k
    parts = gemmed("crest", "crest", on, [(W, 10 * k), (0, T), (-W, 10 * k), (0, -T)], k, gem=0.42, tall=1.15)
    # Three feathers a side, each shorter than the one above.
    for i, (x0, y0, x1, y1, wide) in enumerate(((37, 34, 128, 67, 13.5), (41, 15, 112, 41, 11.0), (39, -3, 88, 14, 8.5))):
        a, b = np.array([x0, y0]) * k, np.array([x1, y1]) * k
        d = (b - a) / np.linalg.norm(b - a)
        n = np.array([-d[1], d[0]]) * wide * k / 2
        shape = [a - n + d * 2, b - n - d * 11 * k, b + n * 0.5 + d * 3, a + n * 1.05 - d * 5]
        reach = wide * k / 2

        def blade(a, b, d, r=reach):
            return np.full(a.shape, ALLOY), 0.5 * groove(d - r * 0.52, 0.28), 0 * a

        def bed(a, b, d):
            return np.full(a.shape, LEATHER), 0 * a, 0 * a
        z = 1 - 0.12 * i
        parts.append(boss("crest", f"feather {i} bed", on, inset(np.array(shape), -2.4 * k), [(0, -4), (0, 1.4), (0.8, 2.2), (4, 2.3)], bed, per=6, rigid=(0, 0)))
        parts.append(boss("crest", f"feather {i}", on, shape, [(0, 1.2), (0, 3.4 * z), (reach * 0.2, 4.8 * z), (reach * 0.8, 6.6 * z), (reach * 0.92, 6.8 * z)], blade, per=6, rigid=(0, 0)))
    return parts


def clasps(fig, ground):
    """What holds the cape at each shoulder."""
    k = 0.88 if fig.female else 1.0
    old = fig.mesh("cape / Radiance")
    c = old.P[old.P[:, 0] > 0].mean(0)
    m = fig.mesh("cape / Guards")
    g = m.P[:, 0] > 0
    look = unit(m.N[g][np.argsort(-m.P[g][:, 2])[:40]].mean(0) + [0, 0.1, 0.4])
    on = Plane(ground, np.array([c[0], c[1], c[2] - 0.02]), look, 45, bend=0.2, off=6.5)
    return [p for p in gemmed("cape", "clasp", on, np.array([(23, 0), (0, 25), (-23, 0), (0, -25)]) * k, k, gem=0.40, mirror=True, tall=1.0)]


# ———————————————————————————————— all of them on one atlas

def only(fig, mesh, bones, side=0):
    """The part of a surface that hangs on some bones, on his left if it is to be."""
    on = fig.share(mesh, bones) > 0.5
    if side:
        on &= mesh.P[:, 0] > 0
    return Mesh(mesh.P, mesh.F[on[mesh.F].all(1)])


def pieces(fig, body, neck, boots, top):
    """`body`, `neck`: the suit and the skin they are hung on; `boots`: what the cuffs go round, `top` up his leg."""
    trunk = only(fig, body, "hips|spine|chest|neck|clav|thigh|Mantle")
    ground, throat = Ground(trunk), Ground(trunk, neck)
    arm = Ground(only(fig, body, "(up|fore|hand).*L$", 1))
    calf = Ground(only(fig, body, "(thigh|shin|foot|toe).*L$", 1), *boots)
    return [*belt(fig, ground), *collar(fig, throat), *bracers(fig, arm), *cuffs(fig, calf, top), *crest(fig, ground), *clasps(fig, ground)]


def bake(fig, pieces, hold, near, finish, size=2048, quality=78):
    """
    A set of pieces laid out on one atlas and baked. `hold`: what a piece that says nothing of it hangs on; `near`: what
    else shades them. Returns the mesh of each slot, its stones apart, and the maps.
    """
    studio.fresh()
    lows = []
    for p in pieces:
        F = halves(p.Q)
        if hasattr(p, "cap"):
            F = np.r_[F, p.cap]
        m = Mesh(p.P, F, getattr(p, "N", None), p.uv)
        spot = m.P if p.rigid is None else np.broadcast_to(m.P.mean(0), m.P.shape)
        m.bones, m.weights, m.shapes = getattr(p, "hung", None) or borrow(spot, None, hold, 24 if p.rigid is not None else 8)
        lows.append(m)
    packed(lows)
    low = joined(lows).settled()
    fine, coarse = Texels(low, 2 * size), Texels(low, size)
    n = np.zeros((2 * size, 2 * size, 3), np.float32)
    ao = np.zeros((size, size), np.float32)
    owner = np.concatenate([np.full(len(m.F), i) for i, m in enumerate(lows)])
    who, whoc = np.full((2 * size,) * 2, -1), np.full((size,) * 2, -1)
    who[fine.on], whoc[coarse.on] = owner[fine.f], owner[coarse.f]
    ab = fine.at(np.concatenate([p.ab for p in pieces]))
    fabric, thread = np.zeros(len(fine.f), int), np.zeros(len(fine.f))
    # Each is baked from its own sculpt, so that none is mistaken for its neighbor, and shaded by them all.
    for i, m in enumerate(near):
        studio.model(f"near {i}", m.P, m.F)
    made, sculpts, bodies = {}, [], {}
    for p in pieces:
        if id(p.HP) not in made:
            made[id(p.HP)] = solid(p)
        sculpts.append(made[id(p.HP)])
        bodies.setdefault(p.slot, []).append(sculpts[-1])
        if p.mirror:
            bodies[p.slot].append(studio.model("other", p.HP * [-1, 1, 1], p.HQ[:, ::-1]))
    for i, (p, m) in enumerate(zip(pieces, lows)):
        for ob in bodies.get(getattr(p, "apart", None), []):
            ob.location.y = 50
        target = studio.low_of(m.settled())
        n[who == i] = studio.bake(target, sculpts[i], 2 * size, "NORMAL", reach=0.006)[who == i]
        ao[whoc == i] = studio.bake(target, sculpts[i], size, "AO", reach=0.006, samples=24, distance=0.035)[..., 0][whoc == i]
        studio.bpy.data.objects.remove(target)
        for ob in bodies.get(getattr(p, "apart", None), []):
            ob.location.y = 0
        on = who[fine.on] == i
        fabric[on], _, thread[on] = p.look(*ab[on].T)
    shade = soften(ao, coarse)

    # What it is made of, at the texel.
    P = fine.at(low.P) * 1000
    weight = np.eye(4)[fabric]
    nrm = unit(n[fine.on])
    wide = np.dstack([gaussian_filter(fine.spread(nrm)[..., c], 5) for c in range(3)])[fine.on]
    bend = np.clip((1 - np.linalg.norm(wide, axis=1)) * 6, 0, 1)
    up = shade.repeat(2, 0).repeat(2, 1)[fine.on]
    h, rough, metal, tone = finish(P, weight, thread, ab, up, bend)
    nrm = unit(nrm - fine.gradient(h / 1000))
    half = lambda v: block(fine.spread(v))
    art = {
        "normal": picture(fine.spread(fine.tangent(nrm)) * 0.5 + 0.5, quality),
        "orm": picture(np.dstack([shade, half(rough), half(metal)]), 68),
        "mask": picture(half(weight)[..., :3]),
        "tone": picture(np.clip(half(tone) * (0.6 + 0.4 * smooth(0.1, 0.8, shade)) * 0.8, 0, 1), 66),
    }
    slots = {}
    for stone in (False, True):
        for slot in dict.fromkeys(p.slot for p in pieces):
            half_ = [m for p, m in zip(pieces, lows) if p.slot == slot and p.stone == stone]
            if half_:
                other = [mirrored(m, fig) for p, m in zip(pieces, lows) if p.slot == slot and p.mirror and p.stone == stone]
                slots[slot, stone] = joined([m.settled() for m in half_ + other])
    return slots, art


def solid(p):
    ob = studio.model("high", p.HP, p.HQ)
    if hasattr(p, "Hcap"):
        cap = studio.model("cap", p.HP, p.Hcap)
        studio.only(ob, cap)
        studio.bpy.ops.object.join()
    return ob


def mirrored(m, fig):
    """The same on his other side: the bones and the shapes with it, and the UVs shared."""
    swap = {i: fig.bone.get(n[:-1] + {"L": "R", "R": "L"}.get(n[-1], n[-1]), i) for n, i in fig.bone.items()}
    f = np.array([-1.0, 1, 1])
    return Mesh(m.P * f, m.F[:, ::-1], m.N * f, m.uv, np.vectorize(swap.get)(m.bones), m.weights, {k: (p * f, n * f) for k, (p, n) in m.shapes.items()})


def packed(lows, margin=0.006):
    """Shelves: the tallest first, turned to lie along them, every piece at one scale."""
    boxes = []
    for i, m in enumerate(lows):
        lo, hi = m.uv.min(0), m.uv.max(0)
        m.uv = m.uv - lo
        w, h = hi - lo
        if h > w:
            m.uv = np.stack([m.uv[:, 1], w - m.uv[:, 0]], 1)
            w, h = h, w
        boxes.append((h, w, i))
    boxes.sort(reverse=True)

    def lay(side):
        gap, x, y, tall, out = margin * side, margin * side, margin * side, 0, {}
        for h, w, i in boxes:
            if x + w + gap > side:
                x, y, tall = gap, y + tall + gap, 0
            if x + w + gap > side:
                return None
            out[i] = (x, y)
            x, tall = x + w + gap, max(tall, h)
            if y + h + gap > side:
                return None
        return out
    side = max(w for _, w, _ in boxes)
    while (spots := lay(side)) is None:
        side *= 1.01
    for i, m in enumerate(lows):
        m.uv = (m.uv + spots[i]) / side


def finish(P, weight, thread, ab, up, bend):
    """Metal, leather and stone: relief (mm), roughness, metalness and tone."""
    leather, panel, alloy, core = weight.T
    grain = np.abs(noise(P, 1.5, 40, 2)) * 1.6
    speck = noise(P, 0.5, 44)
    # Hairline scratches, every which way.
    scratch = np.zeros(len(P))
    rng = np.random.default_rng(7)
    for i in range(5):
        d = unit(rng.normal(size=3))
        e = unit(np.cross(d, rng.normal(size=3)))
        q = np.stack([P @ d / 26, P @ e / 0.35, np.full(len(P), 3.0 * i)], 1)
        scratch = np.maximum(scratch, smooth(0.62, 0.8, noise(q, 1.0, 70 + i)))
    pits = smooth(0.5, 0.72, noise(P, 1.8, 52, 2))
    h = leather * (-0.10 * grain) + panel * (0.012 * speck - 0.03 * scratch) + alloy * (0.010 * speck - 0.035 * scratch - 0.05 * pits) + 0.32 * thread
    # Worn bright along its edges, dark down in its corners.
    edge = bend * smooth(0.45, 0.8, up) * smooth(-0.35, 0.25, noise(P, 4, 80, 3))
    dirt = bend * smooth(0.75, 0.35, up)
    blotch = noise(P, 24, 81, 3)
    rough = leather * 0.58 + panel * 0.36 + alloy * 0.26 + core * 0.08
    rough += (1 - core) * (0.06 * blotch + 0.22 * dirt + 0.1 * scratch + 0.05 * (grain - 0.4) * leather - 0.05 * edge + 0.2 * thread)
    metal = (alloy + 0.72 * panel) * (1 - thread)
    tone = 1.0 + leather * (0.12 * (0.5 - grain) + 0.25 * edge) + panel * (0.2 * edge - 0.05 * scratch) + alloy * (0.14 * edge - 0.16 * pits - 0.05 * scratch) - 0.4 * dirt + 0.05 * blotch + 0.3 * thread * leather
    return h, rough, metal, tone
