"""
Signed distance fields: the clay the shonen figure is sculpted in.

A shape is a tree of nodes. The leaves are primitives (spheres, ellipsoids,
capsules that taper from one radius to another, rounded boxes); the branches
blend them (a smooth union melts one form into the next, as a sculptor
smooths clay over a joint), carve one out of another, or keep only where two
overlap. `evaluate` samples the tree on a regular grid, only where each part
can reach, so a finger costs a finger's worth of voxels and not the body's.

Distances are in meters, in the engine's frame: y up, the figure facing +z,
its left toward +x.
"""

import numpy as np

FAR = 1.0  # the value the grid starts at: well outside everything


def _norm(v):
    v = np.asarray(v, dtype=np.float64)
    return v / np.linalg.norm(v)


def rotation(x=0.0, y=0.0, z=0.0):
    """The turn Rz·Ry·Rx (radians), as the engine's rig turns."""
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


def frame_along(axis, up=(0, 0, 1)):
    """A turn whose y axis is `axis` (its x and z made square to it, z as near `up` as it can be)."""
    yv = _norm(axis)
    u = np.asarray(up, dtype=np.float64)
    if abs(np.dot(u, yv)) > 0.95:
        u = np.array([1.0, 0, 0])
    xv = _norm(np.cross(yv, u))
    zv = np.cross(xv, yv)
    return np.stack([xv, yv, zv], axis=1)


class Node:
    """A shape: `lo`/`hi` bound where it is inside or near (in meters); `field(P)` its distance at points P (N×3)."""

    lo = None
    hi = None
    reach = 0.0  # how far out of a part the blends above it can feel it (set by `prepare`)

    def field(self, P):
        raise NotImplementedError

    def mirrored(self):
        """The same shape reflected across x = 0 (the figure's left made its right)."""
        return Mirror(self)


# ———————————————————————————————————————————————— primitives


class Sphere(Node):
    def __init__(self, c, r):
        self.c, self.r = np.asarray(c, float), float(r)
        self.lo, self.hi = self.c - r, self.c + r

    def field(self, P):
        return np.linalg.norm(P - self.c, axis=1) - self.r


class Ellipsoid(Node):
    """An ellipsoid of half-axes `radii`, turned by `rot` (a 3×3 turn, or Euler x, y, z)."""

    def __init__(self, c, radii, rot=None):
        self.c, self.radii = np.asarray(c, float), np.asarray(radii, float)
        R = np.eye(3) if rot is None else (np.asarray(rot, float) if np.ndim(rot) == 2 else rotation(*rot))
        self.R = R
        ext = np.abs(R) @ self.radii
        self.lo, self.hi = self.c - ext, self.c + ext

    def field(self, P):
        q = (P - self.c) @ self.R  # into the ellipsoid's own frame
        k0 = np.linalg.norm(q / self.radii, axis=1)
        k1 = np.linalg.norm(q / (self.radii * self.radii), axis=1)
        return np.where(k1 > 1e-12, k0 * (k0 - 1.0) / np.maximum(k1, 1e-12), -self.radii.min())


class Cone(Node):
    """
    A capsule that tapers: round at `a` with radius `ra`, at `b` with `rb`, its sides tangent to both.
    `squash` (sx, sz) flattens its cross-section about its own axis, a frame whose z is nearest `up`.
    """

    def __init__(self, a, b, ra, rb, squash=(1.0, 1.0), up=(0, 0, 1)):
        self.a, self.b = np.asarray(a, float), np.asarray(b, float)
        self.ra, self.rb = float(ra), float(rb)
        self.squash = np.asarray([squash[0], 1.0, squash[1]], float)
        self.F = frame_along(self.b - self.a, up)
        r = max(ra, rb) * max(1.0, *squash)
        self.lo = np.minimum(self.a, self.b) - r
        self.hi = np.maximum(self.a, self.b) + r

    def field(self, P):
        # In the cone's own frame, squashed so its cross-section is round there.
        q = ((P - self.a) @ self.F) / self.squash
        h = np.linalg.norm(self.b - self.a)
        r1, r2 = self.ra, self.rb
        # Inigo Quilez's round cone, along y.
        b = (r1 - r2) / h
        a = np.sqrt(max(1.0 - b * b, 1e-9))
        qx = np.linalg.norm(q[:, [0, 2]], axis=1)
        qy = q[:, 1]
        k = -b * qx + a * qy
        d = np.where(k < 0.0, np.sqrt(qx * qx + qy * qy) - r1,
                     np.where(k > a * h, np.sqrt(qx * qx + (qy - h) ** 2) - r2, qx * a + qy * b - r1))
        return d * self.squash.min()


class Blade(Node):
    """
    A blade swept along a curve, as a lock of anime hair is: at each of the points `P` (root first) its cross-section
    a lens `width` across and `thick` through (its underside `under` as deep as its top), lying flat across `up`
    (the way out of the head there), its edges curved `bend` down toward its underside, so that it hugs the head.
    A width of about nothing at the last point brings it to a sharp tip.
    """

    def __init__(self, P, width, thick, up, under=0.55, bend=0.0):
        self.P = np.asarray(P, float)
        self.a = np.asarray(width, float) / 2
        self.b = np.asarray(thick, float) / 2
        self.under, self.bend = float(under), float(bend)
        T = np.gradient(self.P, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        U = np.asarray(up, float)
        U = U - np.einsum('ij,ij->i', U, T)[:, None] * T
        self.U = U / np.linalg.norm(U, axis=1, keepdims=True)
        r = max(self.a.max(), self.b.max()) * (1 + self.bend)
        self.lo, self.hi = self.P.min(0) - r, self.P.max(0) + r

    def field(self, Q, chunk=200000):
        out = np.empty(len(Q))
        for c in range(0, len(Q), chunk):
            out[c:c + chunk] = self._field(Q[c:c + chunk])
        return out

    def _field(self, Q):
        from scipy.spatial import cKDTree
        if not hasattr(self, 'tree'):
            self.tree = cKDTree(self.P)
        A, B = self.P[:-1], self.P[1:]
        AB = B - A
        L2 = np.einsum('ij,ij->i', AB, AB)
        S = len(AB)
        # Only the pieces of the middle line round its nearest point.
        _, j = self.tree.query(Q)
        cand = np.clip(j[:, None] + np.arange(-2, 2)[None], 0, S - 1)
        AQ = Q[:, None, :] - A[cand]
        t = np.clip(np.einsum('msk,msk->ms', AQ, AB[cand]) / L2[cand], 0.0, 1.0)
        C = A[cand] + t[..., None] * AB[cand]
        d2 = np.einsum('msk,msk->ms', Q[:, None] - C, Q[:, None] - C)
        k = np.argmin(d2, axis=1)  # the nearest piece of the middle line
        m = np.arange(len(Q))
        i, ti, Ci = cand[m, k], t[m, k], C[m, k]
        a = self.a[i] + (self.a[i + 1] - self.a[i]) * ti
        b = self.b[i] + (self.b[i + 1] - self.b[i]) * ti
        Tn = AB[i] / np.sqrt(L2[i])[:, None]
        U = self.U[i] + (self.U[i + 1] - self.U[i]) * ti[:, None]
        U = U - np.einsum('ij,ij->i', U, Tn)[:, None] * Tn
        U /= np.maximum(np.linalg.norm(U, axis=1, keepdims=True), 1e-9)
        X = np.cross(Tn, U)
        v = Q - Ci
        x, y, z = np.einsum('ij,ij->i', v, X), np.einsum('ij,ij->i', v, U), np.einsum('ij,ij->i', v, Tn)
        a, b = np.maximum(a, 2e-4), np.maximum(b, 2e-4)
        y = y + self.bend * x * x / a
        bb = np.where(y >= 0, b, b * self.under)
        r = np.sqrt((x / a) ** 2 + (y / bb) ** 2)
        g = np.sqrt((x / (a * a)) ** 2 + (y / (bb * bb)) ** 2)
        d = np.where(g > 1e-9, (r - 1.0) * r / np.maximum(g, 1e-9), -np.minimum(a, bb))
        # Past either end of the middle line, as an extrusion's end is (not at the joins between, where a point
        # on the outside of a bend projects onto a join).
        end = ((i == 0) & (ti <= 0.0)) | ((i == len(AB) - 1) & (ti >= 1.0))
        w = np.where(end, np.abs(z), 0.0)
        return np.minimum(np.maximum(d, w), 0.0) + np.hypot(np.maximum(d, 0.0), w)


class Box(Node):
    """A box of half-extents `half`, its edges rounded by `round`, turned by `rot`."""

    def __init__(self, c, half, round=0.0, rot=None):
        self.c, self.half, self.round = np.asarray(c, float), np.asarray(half, float), float(round)
        R = np.eye(3) if rot is None else (np.asarray(rot, float) if np.ndim(rot) == 2 else rotation(*rot))
        self.R = R
        ext = np.abs(R) @ (self.half + self.round)
        self.lo, self.hi = self.c - ext, self.c + ext

    def field(self, P):
        q = np.abs((P - self.c) @ self.R) - self.half
        out = np.linalg.norm(np.maximum(q, 0.0), axis=1)
        inside = np.minimum(np.max(q, axis=1), 0.0)
        return out + inside - self.round


class Plane(Node):
    """Everything below the plane through `p` facing `n` (inside is where n·(x − p) < 0)."""

    def __init__(self, p, n, lo, hi):
        self.p, self.n = np.asarray(p, float), _norm(n)
        self.lo, self.hi = np.asarray(lo, float), np.asarray(hi, float)

    def field(self, P):
        return (P - self.p) @ self.n


def pchip(x, xs, ys):
    """Monotone cubic interpolation (Fritsch–Carlson) of the table (xs, ys) at x: smooth, never overshooting a row."""
    xs, ys = np.asarray(xs, float), np.asarray(ys, float)
    h = np.diff(xs)
    delta = np.diff(ys) / h
    m = np.zeros_like(ys)
    m[0], m[-1] = delta[0], delta[-1]
    for i in range(1, len(xs) - 1):
        if delta[i - 1] * delta[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i])
    x = np.clip(x, xs[0], xs[-1])
    i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)
    t = (x - xs[i]) / h[i]
    h00, h10, h01, h11 = 2 * t**3 - 3 * t**2 + 1, t**3 - 2 * t**2 + t, -2 * t**3 + 3 * t**2, t**3 - t**2
    return h00 * ys[i] + h10 * h[i] * m[i] + h01 * ys[i + 1] + h11 * h[i] * m[i + 1]


class Loft(Node):
    """
    A form stacked from cross-sections, as a head is drawn from its front and side outlines, or a foot on its last.
    Each row of `rows` is (y, half width, front z, back z, z of the widest, squareness[, x of the middle]) in the
    loft's own frame: at height y the section is two half superellipses meeting at its widest, the front one
    `squareness` square (2 an ellipse, more a flatter front). Rows are interpolated smoothly between; the form ends
    at the first and last rows. `frame` (origin, R) sets the loft's frame in the world: R's columns are the world's
    directions of its x, y (the way it is stacked) and z; by default the world's own.
    """

    def __init__(self, rows, x0=0.0, frame=None):
        R = np.asarray(rows, float)
        if R.shape[1] == 6:
            R = np.concatenate([R, np.full((len(R), 1), x0)], axis=1)
        self.R = R
        self.origin, self.M = (np.zeros(3), np.eye(3)) if frame is None else (np.asarray(frame[0], float), np.asarray(frame[1], float))
        # Its bounds in its own frame, then in the world's.
        lo = np.array([(R[:, 6] - R[:, 1]).min(), R[0, 0], R[:, 3].min()])
        hi = np.array([(R[:, 6] + R[:, 1]).max(), R[-1, 0], R[:, 2].max()])
        corners = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
        world = self.origin + corners @ self.M.T
        self.lo, self.hi = world.min(0), world.max(0)

    def section(self, Q):
        """How far out of its cross-section at its height a point (in the loft's frame) is, measured across only."""
        y = np.clip(Q[:, 1], self.R[0, 0], self.R[-1, 0])
        R = self.R
        a = np.maximum(pchip(y, R[:, 0], R[:, 1]), 1e-4)
        zf, zb, zc = pchip(y, R[:, 0], R[:, 2]), pchip(y, R[:, 0], R[:, 3]), pchip(y, R[:, 0], R[:, 4])
        p = pchip(y, R[:, 0], R[:, 5])
        x, z = np.abs(Q[:, 0] - pchip(y, R[:, 0], R[:, 6])), Q[:, 2] - zc
        front = z >= 0
        b = np.where(front, np.maximum(zf - zc, 1e-4), np.maximum(zc - zb, 1e-4))
        pw = np.where(front, p, 2.0)
        r = (np.power(x / a, pw) + np.power(np.abs(z) / b, pw)) ** (1.0 / pw)
        return (r - 1.0) * np.minimum(a, b)

    def field(self, P, h=0.0004):
        Q = (P - self.origin) @ self.M
        # Measured within its rows (past an end, as at that end), so the slope is never taken across an end.
        y = Q[:, 1].copy()
        Q[:, 1] = np.clip(y, self.R[0, 0] + h, self.R[-1, 0] - h)
        d = self.section(Q)
        # Scaled by its own slope, so that near the skin it reads as a distance every way, not only across (where the
        # sections shrink fast, as on the flat of the crown and under the jaw, it would count only across). Farther
        # out, where a slope taken so close says little, the scaling is held to at most a half.
        g = np.zeros_like(Q)
        for i in range(3):
            e = np.zeros(3)
            e[i] = h
            g[:, i] = (self.section(Q + e) - self.section(Q - e)) / (2 * h)
        g = np.maximum(np.linalg.norm(g, axis=1), 0.25)
        t = np.clip(np.abs(d) / 0.03, 0.0, 1.0)
        t = t * t * (3 - 2 * t)
        d = (1 - t) * d / g + t * d / np.minimum(g, 2.0)
        # Capped at its first and last rows as an extrusion is: past an end, the distance is to that end's section
        # (so above the crown it rises as the head falls away, and does not read as a distance across only).
        w = np.maximum(self.R[0, 0] - y, y - self.R[-1, 0])
        return np.minimum(np.maximum(d, w), 0.0) + np.hypot(np.maximum(d, 0.0), np.maximum(w, 0.0))


class Mirror(Node):
    def __init__(self, node):
        self.node = node
        lo, hi = node.lo.copy(), node.hi.copy()
        self.lo = np.array([-hi[0], lo[1], lo[2]])
        self.hi = np.array([-lo[0], hi[1], hi[2]])

    def field(self, P):
        Q = P.copy()
        Q[:, 0] = -Q[:, 0]
        return self.node.field(Q)


# ———————————————————————————————————————————————— blending


def smin(a, b, k):
    """The smooth minimum (polynomial): `a` and `b` melted into each other over about `k`."""
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


class Union(Node):
    """`parts` melted together over `k` (0 for a sharp union)."""

    def __init__(self, parts, k=0.0):
        self.parts, self.k = list(parts), float(k)
        self.lo = np.min([p.lo for p in self.parts], axis=0) - self.k
        self.hi = np.max([p.hi for p in self.parts], axis=0) + self.k

    def field(self, P):
        d = np.full(len(P), FAR)
        for part in self.parts:
            m = _near(P, part, self.k + self.reach)
            if m.any():
                d[m] = smin(d[m], part.field(P[m]), self.k)
        return d


class Carve(Node):
    """`base` with `tool` cut out of it, its edge rounded over `k`."""

    def __init__(self, base, tool, k=0.0):
        self.base, self.tool, self.k = base, tool, float(k)
        self.lo, self.hi = base.lo, base.hi

    def field(self, P):
        d = self.base.field(P)
        m = _near(P, self.tool, self.k + self.reach)
        if m.any():
            d[m] = smax(d[m], -self.tool.field(P[m]), self.k)
        return d


class Common(Node):
    """Only where both `a` and `b` are, the seam rounded over `k`."""

    def __init__(self, a, b, k=0.0):
        self.a, self.b, self.k = a, b, float(k)
        self.lo, self.hi = np.maximum(a.lo, b.lo), np.minimum(a.hi, b.hi)

    def field(self, P):
        return smax(self.a.field(P), self.b.field(P), self.k)


def prepare(node, reach=0.0):
    """
    Tells every part of a shape how far out of it the smooth blends above it can feel it, so that each is worked out
    wherever it changes the whole. (A part left out just past its own blend's reach would show, where an outer, wider
    blend still feels it, as a step in the surface along the edge of its box.)
    """
    node.reach = max(getattr(node, 'reach', 0.0), reach)
    k = getattr(node, 'k', 0.0) if isinstance(node, (Union, Carve, Common)) else 0.0
    for v in vars(node).values():
        for child in (v if isinstance(v, (list, tuple)) else [v]):
            if hasattr(child, 'field') and hasattr(child, 'lo') and child is not node:
                prepare(child, reach + k + 0.002)
    return node


def _near(P, node, k, pad=0.004):
    lo, hi = node.lo - k - pad, node.hi + k + pad
    return np.all((P >= lo) & (P <= hi), axis=1)


# ———————————————————————————————————————————————— sampling


def evaluate(node, lo, hi, step, chunk=4_000_000):
    """
    The field on a regular grid from `lo` to `hi` (meters) every `step`, as a float32 array indexed [ix, iy, iz],
    with the grid's origin. Worked out a slab of x at a time, so memory stays modest.
    """
    lo = np.asarray(lo, float)
    hi = np.asarray(hi, float)
    n = np.ceil((hi - lo) / step).astype(int) + 1
    xs = lo[0] + np.arange(n[0]) * step
    ys = lo[1] + np.arange(n[1]) * step
    zs = lo[2] + np.arange(n[2]) * step
    grid = np.full(n, FAR, dtype=np.float32)
    per = max(1, chunk // (n[1] * n[2]))
    Y, Z = np.meshgrid(ys, zs, indexing='ij')
    YZ = np.stack([Y.ravel(), Z.ravel()], axis=1)
    for i0 in range(0, n[0], per):
        i1 = min(n[0], i0 + per)
        X = np.repeat(xs[i0:i1], len(YZ))
        P = np.concatenate([X[:, None], np.tile(YZ, (i1 - i0, 1))], axis=1)
        m = _near(P, node, 0.0, pad=4 * step)
        d = np.full(len(P), FAR)
        if m.any():
            d[m] = node.field(P[m])
        grid[i0:i1] = d.reshape(i1 - i0, n[1], n[2]).astype(np.float32)
    return grid, lo


def surface(node, lo, hi, step, coarse=4, slab=24):
    """
    The shape's surface as a triangle mesh: (vertices N×3, faces M×3), wound outward.

    Fine enough to keep an eyelid's edge crisp and cheap enough to do for the whole figure: the field is first
    sampled coarsely (`coarse` times `step`), then exactly every `step` only in the band where the surface can be,
    the rest filled in from the coarse samples (whose sign is all marching cubes needs there). The grid is worked a
    slab of x at a time and the slabs' meshes joined where they meet.
    """
    from scipy.ndimage import map_coordinates, minimum_filter
    from skimage.measure import marching_cubes

    prepare(node)
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    cstep = step * coarse
    corigin = lo - 2 * cstep
    cgrid, _ = evaluate(node, corigin, hi + 2 * cstep, cstep)
    # A fine point is worked out exactly when any corner of the coarse cell it lies in is near the surface. (Far from
    # every part the coarse grid holds FAR, not a distance, so it is never interpolated across where it matters; and
    # a squashed part's field runs steeper than a distance, hence the wide band.)
    cnear = minimum_filter(np.abs(cgrid), size=2, origin=-1, mode='nearest')
    band = 2.6 * cstep
    n = np.ceil((hi - lo) / step).astype(int) + 1
    ys, zs = lo[1] + np.arange(n[1]) * step, lo[2] + np.arange(n[2]) * step
    Y, Z = np.meshgrid(ys, zs, indexing='ij')
    Vs, Fs, count = [], [], 0
    top = np.array(cgrid.shape) - 1
    for i0 in range(0, n[0] - 1, slab):
        i1 = min(n[0] - 1, i0 + slab)
        xs = lo[0] + np.arange(i0, i1 + 1) * step
        P = np.empty((len(xs), n[1], n[2], 3))
        P[..., 0] = xs[:, None, None]
        P[..., 1] = Y
        P[..., 2] = Z
        P = P.reshape(-1, 3)
        c = (P - corigin) / cstep
        d = map_coordinates(cgrid, c.T, order=1, mode='nearest')
        cell = np.clip(np.floor(c).astype(int), 0, top)
        m = cnear[cell[:, 0], cell[:, 1], cell[:, 2]] < band
        if m.any():
            d[m] = node.field(P[m])
        g = d.reshape(len(xs), n[1], n[2]).astype(np.float32)
        if g.min() > 0 or g.max() < 0:
            continue
        v, f, _normals, _values = marching_cubes(g, level=0.0, allow_degenerate=False)
        v[:, 0] += i0  # in grid steps still, so where two slabs meet their vertices come out exactly equal
        Vs.append(v)
        Fs.append(f + count)
        count += len(v)
    V, F = np.concatenate(Vs), np.concatenate(Fs)
    V, inverse = np.unique(V, axis=0, return_inverse=True)
    F = inverse.reshape(-1)[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0])]
    # (skimage winds its triangles counter-clockwise seen from outside, the higher values: as they should face.)
    return V * step + lo, F


def gradient(node, P, h=0.0002):
    """The field's gradient at points P (central differences): the outward normal, where the field is a distance."""
    P = np.asarray(P, float)
    g = np.empty_like(P)
    for i in range(3):
        e = np.zeros(3)
        e[i] = h
        g[:, i] = (node.field(P + e) - node.field(P - e)) / (2 * h)
    return g


def settle(node, P, iterations=3, most=0.0008):
    """
    Points near the surface moved onto it (Newton's steps along the gradient, none longer than `most`), with the
    surface's normal there. A mesh cut down to a budget keeps the sculpture's true form and its smooth shading so.
    """
    prepare(node)
    P = np.array(P, float)
    for _ in range(iterations):
        g = gradient(node, P)
        step = node.field(P)[:, None] * g / np.maximum((g * g).sum(1, keepdims=True), 1e-12)
        length = np.linalg.norm(step, axis=1, keepdims=True)
        P -= step * np.minimum(1.0, most / np.maximum(length, 1e-12))
    g = gradient(node, P)
    return P, g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)


def raycast(node, origin, direction, far=0.3, step=0.0005):
    """Where a ray from `origin` along `direction` first meets the shape, or None (marching then bisecting)."""
    prepare(node)
    o, d = np.asarray(origin, float), _norm(direction)
    ts = np.arange(0.0, far, step)
    P = o + ts[:, None] * d
    v = node.field(P)
    hit = np.nonzero(v <= 0)[0]
    if len(hit) == 0:
        return None
    i = hit[0]
    if i == 0:
        return o
    a, b = ts[i - 1], ts[i]
    for _ in range(30):
        m = 0.5 * (a + b)
        if node.field((o + m * d)[None])[0] > 0:
            a = m
        else:
            b = m
    return o + 0.5 * (a + b) * d
