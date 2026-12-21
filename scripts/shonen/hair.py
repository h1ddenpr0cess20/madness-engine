"""
The shonen hero's hair, made as anime figures' hair is: one smooth mass of big clumps. A cap lies over the skull
inside the hairline, and over it lie the clumps, each a blade (a lens across, wide, thin through, curved to hug the
head) that follows the head from its root, then leaves it and runs to one sharp point.

This module lays the clumps out: where each grows, its path (traced along a shell over the skull, then let go), and
along the path its width, its thickness and which way is out. features.py sweeps each one in Blender (geometry
nodes: Curve to Mesh, the blade's lens as the profile, scaled along the path and turned by its frame).

The cut (an original one): a fringe of five clumps from the top of the head down over the forehead, of different
lengths, the longest falling between the eyes, the outer ones turned out to the temples; a lock before each ear down
to the cheekbone; three clumps standing up and back from the top; the crown's big spikes swept back and a little up,
fanned out; under them the back's spikes, out and down, flicking up at their points; spikes out over the ears; short
points at the nape.

Directions: the engine's frame, y up, he faces +z, his left toward +x.
"""

import numpy as np

from scipy.spatial import cKDTree

import figure as F
from sdf import Node, gradient, prepare, raycast, surface

CENTER = np.array([0.0, 1.578, -0.022])
UP, DOWN = np.array([0.0, 1.0, 0.0]), np.array([0.0, -1.0, 0.0])
FWD, BACK = np.array([0.0, 0.0, 1.0]), np.array([0.0, 0.0, -1.0])


def _unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def smoothstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def direction(azimuth, elevation):
    """A direction from the head's middle: azimuth from the front (+z) toward his left (+x), elevation above level."""
    a, e = np.radians(azimuth), np.radians(elevation)
    return np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])


def side(azimuth):
    """Out to the side the azimuth is on (his left +x, his right -x)."""
    x = np.sin(np.radians(azimuth))
    return np.array([np.sign(x) if abs(x) > 0.2 else 0.0, 0.0, 0.0])


def lift(P):
    """How full the hair's base stands off the skull: fullest over the crown and the back, as hair has body there."""
    q = P - CENTER
    t = smoothstep((P[:, 1] - 1.570) / 0.075)
    back = np.clip(0.5 - 0.5 * q[:, 2] / np.maximum(np.hypot(q[:, 0], q[:, 2]), 1e-9), 0.0, 1.0)
    return 0.0065 + 0.0110 * t * (0.45 + 0.55 * back)


class Skull(Node):
    """
    The head's true distance, out to well off it (as its sculpted field is not, past a centimeter over the crown):
    from its surface, sampled and smoothed (the hair follows the skull's round, not the brow's or the ears' turns),
    each point's distance the mean of how far it stands off the nearest samples' planes.
    """

    def __init__(self, head, step=0.0012, smooth=12):
        lo, hi = F.HEAD_BOUNDS
        V, T = surface(head, np.asarray(lo) - 0.01, np.asarray(hi) + 0.02, step)
        # Smoothed (Taubin's, so it does not shrink), then each sample's normal from its faces.
        E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
        E = np.vstack([E, E[:, ::-1]])
        count = np.maximum(np.bincount(E[:, 0], minlength=len(V)), 1)[:, None]
        for i in range(2 * smooth):
            mean = np.zeros_like(V)
            np.add.at(mean, E[:, 0], V[E[:, 1]])
            V = V + (0.5 if i % 2 == 0 else -0.53) * (mean / count - V)
        fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        N = np.zeros_like(V)
        for j in range(3):
            np.add.at(N, T[:, j], fn)
        self.V, self.N = V, N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        self.tree = cKDTree(V)
        self.lo, self.hi = V.min(0) - 0.2, V.max(0) + 0.2

    def field(self, P):
        d, i = self.tree.query(P, k=8)
        w = np.exp(-((d - d[:, :1]) / 0.0015) ** 2)
        plane = np.einsum('mkj,mkj->mk', P[:, None, :] - self.V[i], self.N[i])
        return (w * plane).sum(1) / w.sum(1)


class Guide(Node):
    """The base's outside, everywhere round the head (past the hairline too): the shell the clumps follow."""

    def __init__(self, skull):
        self.head = skull
        self.lo, self.hi = skull.lo, skull.hi

    def field(self, P):
        return self.head.field(P) - lift(P)


class Cap(Node):
    """The base: the skull's surface lifted (`lift`), inside the hairline, feathered to nothing at its edge."""

    def __init__(self, skull):
        self.head = skull
        lo, hi = F.HEAD_BOUNDS
        self.lo, self.hi = np.asarray(lo) - 0.03, np.asarray(hi) + 0.04

    def hairline(self, P):
        q = P - CENTER
        a = np.abs(np.degrees(np.arctan2(q[:, 0], q[:, 2])))  # 0 at the front
        # Height of the hairline round the head: high on the forehead, dipping at the temples, down over the
        # sideburns before the ear, lifting over it, then low at the nape.
        rows = np.array([[0, 1.618], [25, 1.615], [48, 1.598], [62, 1.570], [72, 1.520], [80, 1.522], [90, 1.556],
                         [108, 1.548], [130, 1.505], [180, 1.492]])
        return np.interp(a, rows[:, 0], rows[:, 1]) - P[:, 1]

    def field(self, P):
        line = self.hairline(P)  # < 0 above the hairline
        e = smoothstep(-line / 0.022)
        return np.maximum(self.head.field(P) - (0.0015 + (lift(P) - 0.0015) * e), line)


class Lock:
    """
    A clump: rooted at (azimuth, elevation) about the head's middle, it grows toward `flow` (a direction in the
    world) along the head, `length` long (or, with `to_y`, until it falls to that height), `width` across at its
    widest and `thick` of that through. From `release` of its length it leaves the head, `lift` off it by its
    point, turning up by `rise`, out from the head by `curl` and aside by `sway`.
    """

    def __init__(self, name, az, el, flow, length=0.1, width=0.05, thick=0.36, release=0.5, lift=0.0, rise=0.0,
                 curl=0.0, sway=0.0, bend=0.22, to_y=None):
        self.name, self.az, self.el, self.flow = name, az, el, _unit(flow)
        self.length, self.width, self.thick, self.release = length, width, thick, release
        self.lift, self.rise, self.curl, self.sway, self.bend, self.to_y = lift, rise, curl, sway, bend, to_y


def profile(lock, s):
    """The clump's outline along it: full from just past its root through half its length, then drawn to a point."""
    w = lock.width * (0.75 + 0.25 * smoothstep(s / 0.22)) * (1 - s ** 2.4) ** 1.05 + 0.0005
    h = w * lock.thick * (1.08 - 0.38 * s) + 0.0004
    return w, h


def trace(guide, lock, root, length, n=36, under=0.55):
    """The clump's middle line, `length` long from `root`, and its outline."""
    s = np.linspace(0, 1, n)
    w, h = profile(lock, s)
    rel = smoothstep((s - lock.release) / max(1 - lock.release, 1e-6))
    # The middle line's height over the shell: its underside resting on it (sunk in at the root), then rising off.
    height = -0.004 * (1 - smoothstep(s / 0.10)) + h / 2 * under + lock.lift * rel ** 1.3
    ds = length / (n - 1)
    P = [root - _unit(gradient(guide, root[None])[0]) * 0.004]
    for i in range(1, n):
        p = P[-1]
        g = _unit(gradient(guide, p[None])[0])
        # Along the head the way of its flow, then (once it leaves it) toward its flow turned up, out and aside.
        on = lock.flow - np.dot(lock.flow, g) * g
        on = _unit(on) if np.linalg.norm(on) > 1e-6 else lock.flow
        free = _unit(lock.flow + lock.rise * UP + lock.curl * g + lock.sway * np.array([1.0, 0, 0]))
        d = _unit((1 - rel[i]) * on + rel[i] * free)
        q = p + d * ds
        if rel[i] < 0.98:
            # Onto the shell at this height (Newton's steps on its distance), never moved farther than a step.
            for _ in range(3):
                gq = gradient(guide, q[None])[0]
                fq = guide.field(q[None])[0]
                if not (0.5 < np.linalg.norm(gq) < 1.5) or abs(fq) > 0.06:
                    break
                move = (1 - rel[i]) * (fq - height[i]) * gq / np.dot(gq, gq)
                q = q - move * min(1.0, ds / max(np.linalg.norm(move), 1e-12))
        P.append(q)
    return np.array(P), w, h


def grow(guide, lock):
    """The clump's middle line, its outline, and its way out of the head at every point."""
    d0 = direction(lock.az, lock.el)
    root = raycast(guide, CENTER + d0 * 0.3, -d0, far=0.3, step=0.0006)
    if root is None:
        raise SystemExit(f'hair: {lock.name} has no head under its root')
    length = lock.length
    if lock.to_y is not None:
        # As long as it takes for its point to fall to its height (by halves: longer, lower).
        lo, hi = 0.04, 0.30
        for _ in range(14):
            length = 0.5 * (lo + hi)
            P, _, _ = trace(guide, lock, root, length)
            lo, hi = (length, hi) if P[-1, 1] > lock.to_y else (lo, length)
    P, w, h = trace(guide, lock, root, length)
    lock.length = length
    # Smoothed (its root and point kept), as where it leaves the head the pull back to its height and its turn out
    # fight, a step at a time, into a zigzag a twist would follow.
    for _ in range(12):
        P[1:-1] = 0.25 * P[:-2] + 0.5 * P[1:-1] + 0.25 * P[2:]
    # Its flat lies on the head while it does; once it leaves, it is carried on along it without twisting (a frame
    # turned only as much as the middle line turns), so it neither turns to face whatever skin it passes over (the
    # brow or the nose under a bang's point) nor spins where a spike turns out from the head.
    s = np.linspace(0, 1, len(P))
    rel = smoothstep((s - lock.release) / max(1 - lock.release, 0.05) * 1.5)
    T = _unit(np.gradient(P, axis=0))
    up = []
    for p, t, r in zip(P, T, rel):
        g = _unit(gradient(guide, p[None])[0])
        g = g - np.dot(g, t) * t  # the head's way out, across the clump (none where the clump itself runs out)
        if not up:
            up.append(_unit(g))
            continue
        u = up[-1] - np.dot(up[-1], t) * t  # the last frame carried on
        u = _unit(u) + (1 - r) * g
        up.append(_unit(u))
    up = np.array(up)
    for _ in range(4):
        up[1:-1] = _unit(0.25 * up[:-2] + 0.5 * up[1:-1] + 0.25 * up[2:])
    return P, w, h, up


def _locks():
    """The cut: each clump's root (azimuth, elevation) and the way it aims at its point (the same)."""
    L = []
    # The fringe: from the top of the head down over the forehead to the brows (the longest between the eyes), each
    # tip standing a little off the brow and turned its own way, the outer ones out to the temples.
    for name, root, aim, to_y, w in [('bang mid', (-6, 66), (-8, -62), 1.548, 0.052),
                                     ('bang left', (20, 64), (18, -58), 1.566, 0.050),
                                     ('bang right', (-32, 62), (-30, -58), 1.572, 0.050),
                                     ('bang far left', (44, 58), (56, -45), 1.582, 0.046),
                                     ('bang far right', (-54, 56), (-63, -45), 1.590, 0.044)]:
        L.append(Lock(name, *root, direction(*aim), length=0.15, to_y=to_y, width=w, thick=0.28, release=0.70,
                      lift=0.010, curl=0.20, bend=0.22))
    for m in (1, -1):
        # Before each ear, down over the temple to the cheekbone.
        L.append(Lock(f'temple {m:+d}', m * 70, 42, direction(m * 78, -80), length=0.15, to_y=1.506, width=0.032,
                      thick=0.30, release=0.80, lift=0.006, curl=0.15, bend=0.30))
        # Over the temples, spikes out to the sides (the width of his silhouette from the front).
        L.append(Lock(f'top side {m:+d}', m * 52, 62, direction(m * 108, 28), length=0.122, width=0.052, thick=0.40,
                      release=0.30, lift=0.050, rise=0.15, curl=0.30))
        # Over the side of the head, behind the temple's lock, down and back to above the ear.
        L.append(Lock(f'side {m:+d}', m * 84, 56, direction(m * 112, -55), length=0.115, width=0.068, thick=0.30,
                      release=0.62, lift=0.016, curl=0.30, bend=0.28))
        # Over the ears, out and back and down.
        L.append(Lock(f'ear {m:+d}', m * 100, 38, direction(m * 125, -32), length=0.112, width=0.052, thick=0.38,
                      release=0.40, lift=0.040, rise=0.10, curl=0.30))
        L.append(Lock(f'ear low {m:+d}', m * 120, 14, direction(m * 140, -45), length=0.095, width=0.046, thick=0.36,
                      release=0.45, lift=0.030, curl=0.30))
    # The top: three clumps standing up and back.
    for name, root, aim in [('top mid', (0, 80), (180, 55)), ('top left', (30, 73), (152, 48)),
                            ('top right', (-30, 73), (-152, 48))]:
        L.append(Lock(name, *root, direction(*aim), length=0.135, width=0.066, thick=0.36, release=0.26, lift=0.065,
                      rise=0.15, curl=0.25))
    # The crown's big spikes, swept back and a little up, fanned out.
    # (Fanned wider than they grow, so that from behind each stands clear in the outline, a star of points, and
    # they do not pile up into one mass.)
    for name, root, aim in [('crown mid', (180, 66), (180, 26)), ('crown left', (148, 60), (138, 20)),
                            ('crown right', (212, 60), (222, 20)), ('crown far left', (122, 50), (104, 12)),
                            ('crown far right', (238, 50), (256, 12))]:
        L.append(Lock(name, *root, direction(*aim), length=0.170, width=0.076, thick=0.36, release=0.25, lift=0.070,
                      rise=0.12, curl=0.25))
    # The back's, under them: out and down, their points flicking up, fanned out over the back of his head (the
    # outer ones out over his ears), so that from behind the hair is a fan of points and not a bowl.
    for name, root, aim in [('back mid', (180, 34), (180, -32)), ('back left', (150, 28), (136, -28)),
                            ('back right', (210, 28), (224, -28)), ('back far left', (126, 20), (114, -22)),
                            ('back far right', (234, 20), (246, -22))]:
        L.append(Lock(name, *root, direction(*aim), length=0.122, width=0.072, thick=0.32, release=0.42, lift=0.040,
                      rise=0.15, curl=0.40))
    # The nape: short points down.
    for name, root, aim in [('nape mid', (180, -2), (180, -66)), ('nape left', (160, 0), (162, -62)),
                            ('nape right', (200, 0), (198, -62)), ('nape far left', (140, 6), (132, -55)),
                            ('nape far right', (220, 6), (228, -55))]:
        L.append(Lock(name, *root, direction(*aim), length=0.075, width=0.048, thick=0.34, release=0.50, lift=0.016,
                      curl=0.40))
    return L


LOCKS = _locks()


def clumps(head, seed=5):
    """
    The hair's base (a distance field, `Cap`) and every clump grown over it: (lock, middle line, width and thickness
    along it, and the way out of the head at each point, which its flat lies across).
    """
    rng = np.random.default_rng(seed)
    skull = Skull(head)
    cap, guide = Cap(skull), Guide(skull)
    out = []
    for lk in LOCKS:
        # A little uneven, as hair always is.
        j = Lock(lk.name, lk.az + rng.uniform(-3, 3), lk.el + rng.uniform(-2, 2), lk.flow, lk.length * rng.uniform(0.94, 1.06),
                 lk.width * rng.uniform(0.95, 1.05), lk.thick, lk.release, lk.lift, lk.rise, lk.curl, lk.sway, lk.bend, lk.to_y)
        P, w, h, up = grow(guide, j)
        out.append((j, P, w, h, up))
    return cap, out


def check(head, paths):
    """
    Every clump grows away from the head: its point stands farther off the skin than its root, it does not head
    into the skin at its end, past its root it stays outside the skin, and each family goes the way it should.
    """
    problems = []
    prepare(head)
    for name, P, length in paths:
        run = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
        if not np.isfinite(P).all() or np.linalg.norm(P - CENTER, axis=1).max() > 0.3 or run > 2.0 * length:
            problems.append(f'{name}: runs {run:.3f} m (it should be {length:.3f}) or strays far off the head')
            continue
        root, tip = head.field(P[[0, -1]])
        if tip <= root:
            problems.append(f'{name}: its point is nearer the skin than its root (it grows into the head)')
        g = _unit(gradient(head, P[-1][None])[0]) if tip < 0.02 else _unit(P[-1] - CENTER)
        if np.dot(_unit(P[-1] - P[-3]), g) < -0.6:
            problems.append(f'{name}: its point dives into the head')
        if np.min(head.field(P[len(P) // 4:])) < 0.0005:
            problems.append(f'{name}: runs inside the head')
        if name.startswith('bang') and (P[-1][2] < 0.02 or P[-1][1] > 1.60):
            problems.append(f'{name}: a bang must fall over the forehead or the temple (before the ears, to the brows)')
        if name.startswith(('crown', 'back', 'nape', 'ear')) and P[-1][2] > P[0][2] + 0.01:
            problems.append(f'{name}: grows forward; it should sweep back')
        if name.startswith(('top', 'crown')) and P[-1][1] < P[0][1] - 0.03:
            problems.append(f'{name}: falls; it should stand up or out')
    if problems:
        raise SystemExit('hair: clumps growing the wrong way:\n  ' + '\n  '.join(problems))
    print(f'checks: all {len(paths)} clumps of the hair grow the way they should')
