"""
The cape: the source's drape, laid out again on an even grid, held clear of what it hangs over, with the folds, creases
and hem of real cloth worked into it. Two sheets, and the turned edge between them.
"""
import numpy as np
import bpy  # noqa: F401 (mathutils comes with it)
from mathutils.bvhtree import BVHTree
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, maximum_filter

from maps import bell, noise, smooth
from module import Mesh, halves, normals, unit
from suit import stitch
from trappings import Ground, Piece, lattice

CLOTH, RIBBON, LINING = 0, 1, 2
SHEETS = ((0, 107, 49, 145, 65), (10486, 15, 18, 21, 33), (11026, 15, 18, 21, 33))       # (first vertex, across, down, and across and down again)


def resample(grid, n, m, order=3):
    """A grid of points (or anything else) on an n by m one."""
    a, b = grid.shape[:2]
    g = np.meshgrid(np.linspace(0, a - 1, n), np.linspace(0, b - 1, m), indexing="ij")
    flat = grid.reshape(a, b, -1)
    out = np.stack([map_coordinates(flat[..., c], g, order=order, mode="nearest") for c in range(flat.shape[2])], -1)
    return out.reshape(n, m, *grid.shape[2:])


def grid_normals(X):
    n, m = X.shape[:2]
    return normals(X.reshape(-1, 3), halves(lattice(n, m))).reshape(n, m, 3)


def clear(X, ground, gap, rounds=5):
    """A sheet moved off what it would touch, and what is round there with it."""
    tree = BVHTree.FromPolygons(ground.P.tolist(), ground.F.tolist())
    for _ in range(rounds):
        push = np.zeros(X.shape)
        for i in np.ndindex(X.shape[:2]):
            q, n, _, d = tree.find_nearest(X[i].tolist(), 0.12)
            if q is None:
                continue
            q, n = np.array(q), np.array(n)
            out = (X[i] - q) @ n
            if out < gap and (out > 0 or d < 0.09):
                push[i] = n * (gap - out)
        if np.abs(push).max() < 5e-4:
            break
        wide = np.stack([gaussian_filter(push[..., c], 1.6, mode="nearest") for c in range(3)], -1)
        much = np.linalg.norm(push, axis=-1, keepdims=True)
        X = X + np.where(much > np.linalg.norm(wide, axis=-1, keepdims=True), push, wide)
        X = np.stack([gaussian_filter(X[..., c], 0.5, mode="nearest") for c in range(3)], -1)
    return X


def bridged(X, N, ground, gap):
    """A strap X raised along N until it is `gap` over what is below it, but stiffly: over the folds there, not into them."""
    up = np.stack([gaussian_filter(N[..., c], 4, mode="nearest") for c in range(3)], -1)
    up = unit(up.reshape(-1, 3)).reshape(X.shape)
    lift = np.array([ground.out(p - d * 0.1, d, 0.25) - 0.1 for p, d in zip(X.reshape(-1, 3), up.reshape(-1, 3))]).reshape(X.shape[:2]) + gap
    lift = gaussian_filter(maximum_filter(np.maximum(lift, 0), 11, mode="nearest"), 2, mode="nearest")
    return X + up * lift[..., None]


def lengths(X):
    """How far across and down each point of a sheet is, mm."""
    a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=2).mean(1))] * 1000
    b = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=1), axis=2).mean(0))] * 1000
    return np.meshgrid(a, b, indexing="ij")


def drape(u, v, seed):
    """The folds a heavy twill falls in (mm), all of them; and those of them big enough for the game mesh."""
    p = lambda a, b, s=0.0: np.stack([u.ravel() / a, v.ravel() / b, np.full(u.size, s)], 1)
    f = lambda a, b, s, o=1: noise(p(a, b, s), 1.0, seed + int(s), o).reshape(u.shape)
    down = smooth(20, 500, v)
    big = 15 * down * f(75, 900, 1) + 5 * smooth(0, 160, v) * f(34, 420, 2)
    ridge = 1 - 2 * np.abs(f(26, 260, 3))
    small = 0.8 * (ridge - 0.3) * smooth(10, 120, v) + 1.1 * f(13, 120, 4) * smooth(700, 60, v)
    # Creases across it where it has been folded and sat on.
    small = small + 0.9 * f(70, 11, 6, 2) * smooth(0.1, 0.5, f(170, 140, 7))
    return big, small


def pieces(fig, ground):
    src = fig.mesh("cape / Mantle")
    chest, mantle = fig.bone["chest"], fig.bone["Mantle"]
    share = (np.isin(src.bones, [mantle]) * src.weights).sum(1)
    out = []
    for k, (at, a, b, n, m) in enumerate(SHEETS):
        size = a * b
        part = lambda V, inner=0: resample(V[at + inner * size: at + (inner + 1) * size].reshape(b, a, -1).transpose(1, 0, 2), n, m)
        X, Y = part(src.P), part(src.P, 1)
        thick = np.clip(np.linalg.norm(X - Y, axis=-1).mean(), 0.0018, 0.004)
        mid = (X + Y) / 2
        nrm = grid_normals(mid)
        face = -np.sign(nrm[..., 2].mean()) if k == 0 else np.sign(nrm[..., 1].mean())    # its back, or over his shoulder
        nrm = nrm * face
        u, v = lengths(mid)
        big, small = drape(u, v, 100 + 10 * k)
        if k:
            big, small = big * 0.1, small * 0.6
        hold = smooth(0, 40, v) if k == 0 else smooth(0, 30, v) * smooth(0, 30, v.max() - v)
        mid = mid + nrm * (big * hold / 1000)[..., None]
        if k == 0:
            mid = clear(mid, ground, 0.010)
            # Its top is a hem, which does not ruffle.
            taut = np.stack([gaussian_filter1d(mid[..., c], 9, axis=0, mode="nearest") for c in range(3)], -1)
            mid = clear(mid + (taut - mid) * smooth(110, 0, v)[..., None], ground, 0.009, 2)
        else:
            mid = bridged(mid, nrm, Ground(ground, under), 0.006)
        nrm = grid_normals(mid) * face
        outer = mid + nrm * thick / 2
        inner = mid - nrm * thick / 2
        if k == 0:
            F = halves(lattice(n, m))
            under = Mesh(outer.reshape(-1, 3), F if face > 0 else F[:, ::-1])          # what the straps lie on
        u, v = lengths(mid)
        W, H = u.max(), v.max()
        shapes = {}
        for name, (dp, dn) in src.shapes.items():
            shapes[name] = (part(dp), part(dn))
        s = np.clip(part(share[:, None])[..., 0], 0, 1)

        def edge(a, b, first=k == 0, W=W, H=H):
            e = np.minimum(a, W - a)
            return np.minimum(e, H - b) if first else e

        def look(a, b, s, k=k, W=W, edge=edge):
            e = edge(a, b)
            band = (e > 9) & (e < 21) if k == 0 else (np.minimum(a, W - a) > 6) & (np.minimum(a, W - a) < 12)
            d = np.abs(e - 15) if k == 0 else np.abs(np.minimum(a, W - a) - 9)
            wide = 6 if k == 0 else 3
            h = drape(a, b, 100 + 10 * k)[1] * (1 if k == 0 else 0.6)
            h = h * smooth(4, 40, e) - 0.35 * bell(e - 27, 0.7) + 0.5 * smooth(0, 2.0, e) + np.where(band, 0.7 * smooth(wide, wide - 0.8, d), 0)
            thread = stitch(a + b, e - 25) + (stitch(a + b, d - wide - 1.6) if k == 0 else 0)
            return np.where(band, RIBBON, CLOTH), h, thread
        plain = lambda a, b, s, look=look, edge=edge: (np.full(a.shape, LINING), -0.8 * look(a, b, s)[1], stitch(a + b, edge(a, b) - 25))
        dense = [int(W / 1.15), int(H / 1.15)]
        hu, hv = np.meshgrid(np.linspace(0, W, dense[0]), np.linspace(0, H, dense[1]), indexing="ij")
        for name, sheet, sign, see, small_ in (("outer", outer, face, look, 1.0), ("lining", inner, -face, plain, 0.3)):
            Q = lattice(n, m)
            Q = Q if sign > 0 else Q[:, ::-1]
            fine = resample(sheet, *dense)
            HQ = lattice(*dense)
            HQ = HQ if sign > 0 else HQ[:, ::-1]
            HP = fine + grid_normals(fine) * sign * (see(hu, hv, hu)[1] / 1000)[..., None]
            flat = np.stack([u.ravel() * (1 if sign > 0 else -1), -v.ravel()], 1) * small_
            ab = np.stack([u.ravel(), v.ravel(), u.ravel()], 1)
            p = Piece("cape", f"{name} {k}", see, (sheet.reshape(-1, 3), Q, flat, ab), (HP.reshape(-1, 3), HQ, np.stack([hu.ravel(), hv.ravel(), hu.ravel()], 1)), mirror=False)
            p.N = (grid_normals(sheet) * sign).reshape(-1, 3)
            out.append(hang(p, s, shapes, n, m, chest, mantle, slice(None)))
        # The edge between the two, turned.
        ring = np.r_[np.arange(n) * m, (n - 1) * m + np.arange(1, m), np.arange(n - 2, -1, -1) * m + m - 1, np.arange(m - 2, -1, -1)]
        A, B = outer.reshape(-1, 3)[ring], inner.reshape(-1, 3)[ring]
        away = unit(np.stack([gaussian_filter(x, 1.0, mode="wrap") for x in ((A + B) / 2 - inward(mid).reshape(-1, 3)[ring]).T], 1))
        C = (A + B) / 2 + away * thick * 0.45
        P = np.stack([A, C, B], 1).reshape(-1, 3)
        g = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))] * 1000
        uv = np.stack([np.repeat(g, 3), np.tile([0, thick * 800, thick * 1600], len(ring))], 1) * [0.4, 0.9]
        Q = lattice(len(ring), 3)
        f = np.cross(P[Q[:, 2]] - P[Q[:, 0]], P[Q[:, 3]] - P[Q[:, 1]])
        if np.einsum("ij,ij->", f, np.repeat(away[:-1], 2, 0)) < 0:
            Q = Q[:, ::-1]
        ab = np.c_[uv, uv[:, 0]]
        none = lambda a, b, s: (np.full(a.shape, CLOTH), 0 * a, 0 * a)
        p = Piece("cape", f"edge {k}", none, (P, Q, uv, ab), (P, Q, ab), mirror=False)
        out.append(hang(p, s, shapes, n, m, chest, mantle, np.repeat(ring, 3)))
    return out


def inward(X):
    """Each edge point's neighbor one step in."""
    n, m = X.shape[:2]
    i, j = np.meshgrid(np.clip(np.arange(n), 1, n - 2), np.clip(np.arange(m), 1, m - 2), indexing="ij")
    return X[i, j]


def hang(p, share, shapes, n, m, chest, mantle, pick):
    s = share.reshape(-1)[pick]
    zero = np.zeros(len(s), int)
    p.hung = (np.stack([zero + mantle, zero + chest, zero, zero], 1), np.stack([s, 1 - s, 0 * s, 0 * s], 1),
              {k: (a.reshape(-1, 3)[pick], b.reshape(-1, 3)[pick]) for k, (a, b) in shapes.items()})
    return p


def finish(P, weight, thread, ab, up, bend):
    """Wool twill, a ribbon woven with metal, and a satin lining: relief (mm), roughness, metalness and tone."""
    u, v = ab[:, 0], ab[:, 1]
    cloth, ribbon, lining = weight[:, CLOTH], weight[:, RIBBON], weight[:, LINING]
    twill = np.sin(2 * np.pi * (u + v) / 2.6)
    slub = noise(np.stack([u / 0.9, v / 14, 0 * u], 1), 1.0, 31)
    braid = np.abs(np.sin(np.pi * (u + v) / 4.2)) * np.abs(np.sin(np.pi * (u - v) / 4.2))
    h = cloth * (0.07 * twill + 0.03 * slub) + ribbon * 0.45 * braid + 0.3 * thread
    blotch = noise(P, 70, 32, 3)
    dust = smooth(250, 0, v.max() - v) * smooth(-0.3, 0.5, noise(P, 22, 33, 3))
    rough = cloth * 0.70 + ribbon * 0.40 + lining * 0.44 + 0.05 * blotch + 0.1 * dust
    metal = ribbon * 0.75 * (1 - thread)
    tone = 0.84 + lining * (0.04 * blotch + 0.06 * bend * smooth(0.4, 0.9, up)) + cloth * (0.035 * twill + 0.03 * slub + 0.05 * blotch + 0.10 * bend * smooth(0.4, 0.9, up)) + ribbon * 0.14 * (braid - 0.5) - 0.07 * dust + 0.12 * thread
    return h, rough, metal, tone
