"""
The face's parts that are not the skin: the eyeballs, the lash lines, the brows, the teeth and the tongue. Each is
a small mesh (vertices in the engine's frame, triangles, and for the eyes a UV layout the iris is painted on), with
the bone that carries it. Lashes and brows are laid on the skin as sculpted (the distance field), just off it.
"""

import numpy as np

import figure as F
from sdf import raycast


def _unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def normal_at(shape, P, e=2e-4):
    P = np.atleast_2d(P)
    g = np.stack([shape.field(P + d) - shape.field(P - d) for d in np.eye(3) * e], axis=1)
    return _unit(g)


def sphere(center, radius, rings=24, segments=32, frame=None):
    """A UV sphere about `center`, its pole along the frame's look (so its front is the middle of its UVs)."""
    C, f, ac, up = frame
    V, UV = [], []
    for i in range(rings + 1):
        th = np.pi * i / rings  # 0 at the front pole
        for j in range(segments):
            ph = 2 * np.pi * j / segments
            d = np.cos(th) * f + np.sin(th) * (np.cos(ph) * ac + np.sin(ph) * up)
            V.append(center + radius * d)
            # Seen from the front: the iris painted at the middle of the map.
            UV.append((0.5 + 0.5 * np.dot(d, ac), 0.5 + 0.5 * np.dot(d, up)))
    T = []
    for i in range(rings):
        for j in range(segments):
            a, b = i * segments + j, i * segments + (j + 1) % segments
            c, d = a + segments, b + segments
            T += [(a, c, b), (b, c, d)]
    V, T = np.array(V), np.array(T)
    return V, _outward(V, T, center), np.array(UV)


def _outward(V, T, center):
    """Turns each triangle to face away from `center`."""
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    n = np.cross(b - a, c - a)
    flip = np.einsum('ij,ij->i', n, (a + b + c) / 3 - center) < 0
    T = T.copy()
    T[flip] = T[flip][:, [0, 2, 1]]
    return T


def strip(center, side, normal, width, lift=0.0004, thick=0.0006):
    """
    A band along a line of points on the skin (`center`, N×3), `width` across (per point) along `side`, lifted off
    the skin along `normal`: a thin closed slab (top, bottom and its edges), so it has an edge to outline.
    """
    n = len(center)
    w = np.asarray(width, float)[:, None] / 2
    top = center + normal * (lift + thick)
    bot = center + normal * lift
    rows = [top - side * w, top + side * w, bot + side * w, bot - side * w]
    V = np.concatenate(rows)
    T = []
    for r in range(4):
        r1 = (r + 1) % 4
        for i in range(n - 1):
            a, b = r * n + i, r * n + i + 1
            c, d = r1 * n + i, r1 * n + i + 1
            T += [(a, c, b), (b, c, d)]
    # The ends closed.
    for i in [0, n - 1]:
        T += [(0 * n + i, 1 * n + i, 2 * n + i), (0 * n + i, 2 * n + i, 3 * n + i)]
    V, T = np.array(V), np.array(T)
    # Facing out: away from the slab's own middle, point by point.
    mid = np.concatenate([center + normal * (lift + thick / 2)] * 4)
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    nrm = np.cross(b - a, c - a)
    flip = np.einsum('ij,ij->i', nrm, (a + b + c) / 3 - (mid[T[:, 0]] + mid[T[:, 1]] + mid[T[:, 2]]) / 3) < 0
    T[flip] = T[flip][:, [0, 2, 1]]
    return V, T


def project(shape, P, iterations=4):
    """Points pulled onto the skin along its gradient (a few Newton steps), with the skin's normal there."""
    Q = np.array(P, float)
    for _ in range(iterations):
        n = normal_at(shape, Q)
        Q = Q - n * shape.field(Q)[:, None]
    return Q, normal_at(shape, Q)


def band(shape, center, side, width, lift=0.0004, thick=0.0006, rows=7, pull=None):
    """
    A band along a line of points on the skin, `width` across (per point) along `side`, made of `rows` lines across
    it each pulled onto the skin, so it lies on a curved skin (a crease, a dome) without its edges sinking in or
    standing off. A thin closed slab: its top, its underside and its edges.
    """
    n = len(center)
    w = np.asarray(width, float)
    ts = np.linspace(-0.5, 0.5, rows)
    tops, bots = [], []
    for t in ts:
        Q, N = (pull or (lambda P: project(shape, P)))(center + side * (w * t)[:, None])
        tops.append(Q + N * (lift + thick))
        bots.append(Q + N * lift)
    ring = tops + bots[::-1]  # round the slab's cross-section: across the top, back across the underside
    R = len(ring)
    V = np.concatenate(ring)
    T = []
    for r in range(R):
        r1 = (r + 1) % R
        for i in range(n - 1):
            a, b = r * n + i, r * n + i + 1
            c, d = r1 * n + i, r1 * n + i + 1
            T += [(a, c, b), (b, c, d)]
    for i in [0, n - 1]:
        for r in range(1, R - 1):
            T.append((i, r * n + i, (r + 1) * n + i))
    T = np.array(T)
    # Facing out of the slab: away from its middle line.
    mid = np.concatenate([(tops[rows // 2] + bots[rows // 2]) / 2] * R)
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    nrm = np.cross(b - a, c - a)
    cen = (a + b + c) / 3
    flip = np.einsum('ij,ij->i', nrm, cen - (mid[T[:, 0]] + mid[T[:, 1]] + mid[T[:, 2]]) / 3) < 0
    T[flip] = T[flip][:, [0, 2, 1]]
    return V, T


def on_lid(a, b, extra=0.0):
    """The point on the left eye's lid dome at (a across, b up) of the eye's middle."""
    C, f, ac, up = F.eye_frame()
    R = F.FACE['eye']['radius'] + F.FACE['lid'] + extra
    n = np.sqrt(np.maximum(R * R - a * a - b * b, 1e-8))
    return C + a[:, None] * ac + b[:, None] * up + n[:, None] * f


def rim(lower=False, count=40, margin=0.0):
    """The opening's upper (or lower) edge, across the eye from the inner corner to the outer: (a, b) of each point."""
    o = F.EYE_OPENING
    a = np.linspace(-o['half'] + 0.0004, o['half'] - 0.0004, count)
    bs = np.linspace(-0.02, 0.02, 4001)
    out = []
    for ai in a:
        d = F.opening_2d(np.full_like(bs, ai), bs)
        inside = np.nonzero(d < 0)[0]
        b = bs[inside[0]] if lower else bs[inside[-1]]
        out.append(b - margin if lower else b + margin)
    return a, np.array(out)


def onto(shape, P, C):
    """
    Each point of P (on or near the lids' dome) moved along the line out from the eye's middle onto the skin as
    sculpted: to the crossing from inside him to outside nearest the point, within a few millimeters. (Searching
    from the eye's middle would find the opening's hollow first; from far out, the nose.)
    """
    out = []
    ts = np.arange(-0.003, 0.004, 0.00005)
    for p in P:
        d = _unit(p - C)
        v = shape.field(p + ts[:, None] * d)
        crossings = np.nonzero((v[:-1] <= 0) & (v[1:] > 0))[0]
        if len(crossings) == 0:
            out.append(p)
            continue
        i = crossings[np.argmin(np.abs(ts[crossings]))]
        lo, hi = ts[i], ts[i + 1]
        for _ in range(25):
            m = 0.5 * (lo + hi)
            if shape.field((p + m * d)[None])[0] > 0:
                hi = m
            else:
                lo = m
        out.append(p + 0.5 * (lo + hi) * d)
    return np.array(out)


def lashes(shape=None):
    """The upper lash line (thick, flicked out at the corner) and the lower (a short line at the outer half)."""
    C, f, ac, up = F.eye_frame()
    a, b = rim(count=48, margin=0.0005)
    # Out past the outer corner, a flick up and out.
    t = np.linspace(0, 1, 8)[1:]
    a = np.concatenate([a, a[-1] + 0.0055 * t])
    b = np.concatenate([b, b[-1] + 0.0028 * t ** 1.3])
    P = on_lid(a, b)
    if shape is not None:
        P = onto(shape, P, C)
    # Thickest over the outer two-thirds, fine at the inner corner, to a point at the flick.
    s = (a - a[0]) / (a[-1] - a[0])
    width = 0.0009 + 0.0033 * np.clip(s / 0.35, 0, 1) - 0.0039 * np.clip((s - 0.86) / 0.14, 0, 1)
    width = np.maximum(width, 0.0002)
    N = _unit(P - C)
    tangent = _unit(np.gradient(P, axis=0))
    side = _unit(np.cross(N, tangent))
    # Laid upward from the rim: its lower edge on the rim.
    if np.dot(side.mean(0), up) < 0:
        side = -side
    # (Pulled out from the eye's middle onto its lid, not to the nearest skin: near the rim that is the opening's wall.)
    radial = (lambda Q: (lambda R: (R, _unit(R - C)))(onto(shape, Q, C))) if shape is not None else None
    upper = band(shape, P + side * width[:, None] / 2, side, width, lift=0.00025, thick=0.0006, pull=radial) if shape is not None \
        else strip(P + side * width[:, None] / 2, side, N, width, lift=0.0002, thick=0.0006)
    a2, b2 = rim(lower=True, count=24, margin=0.0005)
    keep = a2 > -0.002
    a2, b2 = a2[keep], b2[keep]
    P2 = on_lid(a2, b2)
    if shape is not None:
        P2 = onto(shape, P2, C)
    s2 = (a2 - a2[0]) / (a2[-1] - a2[0])
    w2 = 0.0003 + 0.0006 * np.sin(np.pi * np.clip(s2, 0, 1)) ** 0.5
    N2 = _unit(P2 - C)
    t2 = _unit(np.gradient(P2, axis=0))
    side2 = _unit(np.cross(N2, t2))
    if np.dot(side2.mean(0), up) > 0:
        side2 = -side2
    lower = band(shape, P2 + side2 * w2[:, None] / 2, side2, w2, lift=0.00025, thick=0.0004, rows=3, pull=radial) if shape is not None \
        else strip(P2 + side2 * w2[:, None] / 2, side2, N2, w2, lift=0.0002, thick=0.0004)
    return upper, lower


def brow(shape):
    """The left brow: strong, set low and angled down toward the nose, tapering out."""
    C, f, ac, up = F.eye_frame()
    s = np.linspace(0, 1, 26)
    # Along the brow from its head (by the nose) to its tail.
    # Nearly straight: low over the nose, rising out over the eye and leveling off at its tail.
    x = 0.011 + 0.047 * s
    y = 1.5628 + 0.0105 * s - 0.0040 * s ** 3
    width = 0.0066 * (1 - s) ** 0.5 + 0.0012
    P = []
    for xi, yi in zip(x, y):
        hit = raycast(shape, (xi, yi, 0.2), (0, 0, -1), far=0.25)
        P.append(hit)
    P = np.array(P)
    N = normal_at(shape, P)
    tangent = _unit(np.gradient(P, axis=0))
    side = _unit(np.cross(N, tangent))
    if np.dot(side.mean(0), np.array([0, 1, 0])) < 0:
        side = -side
    return band(shape, P, side, width, lift=0.0005, thick=0.0008)


def teeth(upper=True):
    """A band of teeth round the inside of the lips, upper (on the head) or lower (on the jaw), with small canines."""
    m = F.FACE['mouth']
    R = 0.021
    c = m + np.array([0, 0, -R - 0.003])
    angles = np.linspace(-0.95, 0.95, 31)
    h = 0.0042
    sgn = 1 if upper else -1
    y0 = m[1] + sgn * 0.0018  # (their edges back from the parting: shut, the mouth is a dark line; open, they show)
    V = []
    for th in angles:
        d = np.array([np.sin(th), 0, np.cos(th)])
        p = c + R * d
        # The canines stand a little longer, a third of the way out.
        fang = 0.0016 * np.exp(-((abs(th) - 0.55) / 0.07) ** 2)
        tip = y0 + sgn * 0.0 - sgn * fang
        root = y0 + sgn * h
        for (yy, rr) in [(tip, 0.0), (root, 0.0), (root, -0.0016), (tip, -0.0016)]:
            V.append([p[0] + rr * d[0], yy, p[2] + rr * d[2]])
    V = np.array(V)
    T = []
    n = len(angles)
    for i in range(n - 1):
        for k in range(4):
            a, b = i * 4 + k, i * 4 + (k + 1) % 4
            cc, dd = a + 4, b + 4
            T += [(a, b, cc), (b, dd, cc)]
    T += [(0, 1, 2), (0, 2, 3), ((n - 1) * 4, (n - 1) * 4 + 2, (n - 1) * 4 + 1), ((n - 1) * 4, (n - 1) * 4 + 3, (n - 1) * 4 + 2)]
    T = np.array(T)
    mid = np.array([c[0], y0 + sgn * h / 2, c[2]])
    # Facing out of the band (its own middle line), front face forward.
    a, b, cc = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    cen = (a + b + cc) / 3
    nrm = np.cross(b - a, cc - a)
    ring = c + R * _unit((cen - c) * np.array([1, 0, 1])) - 0.0008 * _unit((cen - c) * np.array([1, 0, 1]))
    ring[:, 1] = mid[1]
    flip = np.einsum('ij,ij->i', nrm, cen - ring) < 0
    T[flip] = T[flip][:, [0, 2, 1]]
    return V, T


def tongue():
    m = F.FACE['mouth']
    c = m + np.array([0, -0.0055, -0.019])
    from sdf import Ellipsoid, surface
    e = Ellipsoid(c, (0.013, 0.0035, 0.016), rot=(0.15, 0, 0))
    V, T = surface(e, c - 0.02, c + 0.02, 0.0008)
    return V, T


def check(shape):
    """Which way the face's parts face: from their numbers, as checks.py checks the body."""
    problems = []
    C, f, ac, up = F.eye_frame()
    (Vu, Tu), _ = lashes(shape)
    if not np.mean(Vu[:, 1]) > C[1]:
        problems.append('the upper lash line must be over the eye')
    bV, _ = brow(shape)
    if not (bV[:, 1].min() > C[1] + 0.008):
        problems.append('the brow must be above the eye')
    inner, outer = bV[:len(bV) // 8], bV[-len(bV) // 8:]
    if not (inner[:, 0].mean() < outer[:, 0].mean()):
        problems.append('the brow must run out from the nose (inner end nearer the middle)')
    tV, _ = teeth(True)
    if not (tV[:, 2].max() < F.FACE['mouth'][2]):
        problems.append('the teeth must be inside the lips')
    if np.dot(ac, [1, 0, 0]) < 0.9:
        problems.append('the left eye\'s across axis must run out to his left (+x)')
    if problems:
        raise SystemExit('face: parts facing the wrong way:\n  ' + '\n  '.join(problems))
    print('checks: the face\'s parts face the way they should')
