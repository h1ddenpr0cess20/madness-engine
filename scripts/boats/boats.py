"""The boats people fish from, each a function returning a Model: hull, decks, seats, helm and fittings.

A boat's origin is on the waterline, amidships; x is to port, y up, z to the bow. Its parts are named by what they are and
their surfaces by what a game can recolor (`src/vehicles/boats.js` has the table). INFO says where people stand and sit,
where the wheel, the motors and the rods go.
"""
import math

import numpy as np
from mathutils import Matrix

from kit import Model, ease, lerp, place, track

TAU = 2 * math.pi


class Hull:
    """A chined hull: half-beams and heights along it, by z."""

    def __init__(self, length, beam, free, draft, bow_rise, sheer, chine, keel, chine_up, stem=0.0, flare=0.02, strakes=0, stations=44, top=None):
        self.L, self.B, self.strakes, self.flare, self.stations = length, beam, strakes, flare, stations
        self.z0, self.z1 = -length / 2, length / 2
        self.bs = lambda z: track(sheer)(self.t(z)) * beam / 2
        self.bc = lambda z: track(chine)(self.t(z)) * beam / 2
        self.yk = lambda z: track(keel)(self.t(z))
        self.yc = lambda z: track(chine_up)(self.t(z))
        self.ys = lambda z: track([(0, free), (0.5, free), (1, free + bow_rise)] if top is None else top)(self.t(z))

    def t(self, z):
        return (z - self.z0) / self.L

    def z(self, t):
        return self.z0 + t * self.L

    def ts(self, a=0.0, b=1.0, n=None):
        """Stations from a to b, closer where the bow turns."""
        n = n or self.stations
        return [a + (b - a) * (1 - (1 - i / (n - 1)) ** 1.5) for i in range(n)]

    def topside(self, z, v, out=0.0):
        """A point of the port side between the chine (v 0) and the sheer (1), `out` off it."""
        bc, yc, bs, ys = self.bc(z), self.yc(z), self.bs(z), self.ys(z)
        x = lerp(bc, bs, v) + self.flare * math.sin(math.pi * v) * min(1, bs * 3)
        y = lerp(yc, ys, v)
        if out:
            dx, dy = bs - bc + self.flare * math.pi * math.cos(math.pi * v), ys - yc
            e = 0.01
            z2 = max(self.z0, min(self.z1 - 1e-3, z + e))
            z3 = max(self.z0, z2 - 2 * e)
            sx = (self.bs(z2) - self.bs(z3)) / (z2 - z3)
            n = np.array([dy, -dx, -sx * dy])
            n /= np.linalg.norm(n)
            return (x + n[0] * out, y + n[1] * out, z + n[2] * out)
        return (x, y, z)

    def bottom(self, z):
        """The port half's bottom from the keel to the chine, stepped by its strakes."""
        bc, yk, yc = self.bc(z), self.yk(z), self.yc(z)
        pts = [(0, yk)]
        fade = 1 - ease(0.72, 0.95, self.t(z))
        # (At the stem it has no width: its points still go up it in order, or its faces fold over each other.)
        up = lambda x, u: lerp(yk, yc, max(0, x) / bc if bc > 1e-6 else u)
        for i in range(self.strakes):
            u = (i + 1) / (self.strakes + 1)
            x, y = bc * u, lerp(yk, yc, u)
            s = 0.022 * fade
            pts += [(max(0, x - s), up(x - s, u)), (x, y - s * 0.9), (x + s * 0.02, y)]
        flat = 0.05 * fade
        pts += [(max(0, bc - flat), up(bc - flat, 1)), (bc, yc - flat * 0.12)]
        return [(x, y, z) for x, y in pts]

    def inside(self, z, y, gap=0.02):
        """How far out from the middle there is room at height y, within the skin."""
        z = max(self.z0, min(self.z1, z))
        yk, yc, ys = self.yk(z), self.yc(z), self.ys(z)
        if y >= yc:
            return self.topside(z, min(1.0, (y - yc) / (ys - yc)))[0] - gap
        return self.bc(z) * max(0.0, (y - yk) / (yc - yk)) - gap

    def lining(self, m, part, mat, top, foot, floor, down, a=0.004, n=34, gap=0.03):
        """
        The inner sides, from the floor to `down` below the sheer: `top` and `foot` in from it there, but never through the skin, and
        on to where they meet at the bow. Returns how far out they are at (z, y), for what is fitted between them.
        """
        rise = lambda q, y: max(0.0, min(1.0, (y - floor) / (self.ys(q) - down - floor)))
        wide = lambda q, y: max(0.0, min(self.bs(q) - lerp(foot, top, rise(q, y)), self.inside(q, y, gap)))
        lo, hi = 0.7, 1.0
        for _ in range(30):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if self.bs(self.z(mid)) > top else (lo, mid)
        def side(q):
            y0, y1 = max(floor, self.yk(q) + 0.04), self.ys(q) - down
            # (A row lies along the chine, where the skin turns: straight across it, they would go out through it.)
            c = max(lerp(y0, y1, 0.2), min(lerp(y0, y1, 0.8), self.yc(q)))
            return [(wide(q, y), y, q) for y in (y1, lerp(c, y1, 0.67), lerp(c, y1, 0.33), c, lerp(y0, c, 0.5), y0)]
        for s in (1, -1):
            m.grid(part, mat, [[(s * x, y, q) for x, y, q in side(self.z(t))][::s] for t in self.ts(a, hi, n)], outward=False, angle=60)
        return wide

    def keep(self, m, *names):
        m.keep(names, self.inside, lambda z: self.yk(max(self.z0, min(self.z1, z))) + 0.03)

    def eye(self, m, y):
        """The bow eye, on the stem at height y."""
        a, b = 0.6, 1.0
        for _ in range(30):
            c = (a + b) / 2
            a, b = (c, b) if self.yk(self.z(c)) < y else (a, c)
        z = self.z(a)
        m.tube('hardware', 'chrome', [(0, y - 0.03, z - 0.05), (0, y - 0.02, z + 0.06), (0, y + 0.05, z + 0.075), (0, y + 0.07, z)], 0.010, around=8, smooth_path=12)

    def skins(self, m, bottom='bottom', side='hull', transom=True):
        zs = [self.z(t) for t in self.ts()]
        for s in (1, -1):
            f = lambda p: (p[0] * s, p[1], p[2])
            m.grid('hull bottom', bottom, [[f(p) for p in self.bottom(z)] for z in zs], angle=24, outward=False) if s == 1 else m.grid('hull bottom', bottom, [[f(p) for p in self.bottom(z)][::-1] for z in zs], angle=24, outward=False)
            row = lambda z: [f(self.topside(z, j / 8)) for j in range(9)]
            m.grid('hull side', side, [row(z) if s == 1 else row(z)[::-1] for z in zs], angle=40, outward=False)
        # The stem: where the two sides stop short of each other, it is closed across.
        if 1e-3 < self.bs(self.z1) < 0.1:
            nose = [self.topside(self.z1, j / 8) for j in range(9)]
            m.grid('hull side', side, [nose, [(-x, y, z) for x, y, z in nose]], outward=False)
        if transom:
            z = self.z0
            half = self.bottom(z) + [self.topside(z, j / 8) for j in range(9)]
            ring = half + [(-x, y, zz) for x, y, zz in half[::-1]]
            m.raw('hull side', side, [(0, (self.yk(z) + self.ys(z)) / 2, z)] + ring, [(0, (i + 1) % len(ring) + 1, i + 1) for i in range(len(ring))], outward=False, angle=20)

    def band(self, m, part, mat, a, b, lo, hi, out=0.006, rows=5):
        """
        Paint on both topsides from station a to b, between heights lo(t) and hi(t): on the hull's own stations, so that its flats
        lie along the hull's and are `out` off them all the way (across them, they would cut through).
        """
        ts = [a, *[t for t in self.ts() if a + 1e-3 < t < b - 1e-3], b]
        for s in (1, -1):
            g = []
            for t in ts:
                u = (t - a) / (b - a)
                r = [self.topside(self.z(t), lerp(lo(u), hi(u), j / (rows - 1)), out) for j in range(rows)]
                r = [(x * s, y, z) for x, y, z in r]
                g.append(r if s == 1 else r[::-1])
            m.grid(part, mat, g, angle=180, outward=False)

    def letter(self, a, b, lo, hi, out=0.012):
        """Where a name is painted on the port side: rows of points, foot to head, bow to stern (as it is read)."""
        return [[list(map(float, self.topside(self.z(lerp(b, a, i / 24)), lerp(lo, hi, j / 4), out))) for i in range(25)] for j in range(5)]

    def outline(self, a, b, inset, n=24, blunt=0.0, wide=None):
        """
        The plan between stations a and b, `inset` in from the sheer (or `wide(z)` out from the middle), and at the bow no narrower than
        `blunt`: port side going forward, starboard back.
        """
        ts = self.ts(a, b, n) if b > 0.7 else [lerp(a, b, i / (n - 1)) for i in range(n)]
        side = [(max(blunt, wide(self.z(t)) if wide else self.bs(self.z(t)) - inset), self.z(t)) for t in ts]
        while len(side) > 2 and side[-1][0] <= blunt + 1e-6 and side[-2][0] <= blunt + 1e-6:
            side.pop()
        # (A blunt end goes on a little, in under what meets over it.)
        if len(side) > 2 and blunt and side[-1][0] <= blunt + 1e-6:
            side[-1] = (blunt, side[-1][1] + 0.015)
        return side + [(-x, z) for x, z in side[::-1] if x > 1e-6]

    def gunwale(self, m, width, down, mat='cap', a=0.0, b=1.0, rise=0.03, rail='rubrail'):
        """The rolled edge of the deck, all round, and the rub rail under it."""
        ts = self.ts(a, b)
        for s in (1, -1):
            g, r = [], []
            for t in ts:
                z = self.z(t)
                x, y = self.bs(z), self.ys(z)
                # (Its ends stand a little out from the transom and the stem, not in the plane of them, and the rail's are in no plane of its own.)
                out = -1 if t == 0 else 1 if t == 1 else 0
                end = z - 0.012 * abs(out)
                z += 0.006 * out
                w = min(width, x)
                # (On the stem it comes down no farther than the rail across it.)
                drop = min(down, 0.05) if t == 1 else down
                prof = [(x + 0.012, y - 0.03), (x + 0.010, y - 0.005), (x - 0.005, y + rise * 0.6), (x - w * 0.3, y + rise), (x - w * 0.75, y + rise), (x - w, y + rise * 0.6), (x - w - 0.004, y - drop)]
                g.append([(s * max(0, px), py, z) for px, py in prof][::s])
                if rail:
                    r.append([(s * (x + 0.008 + 0.022 * math.cos(q)), y - 0.035 + 0.020 * math.sin(q), end) for q in [i / 8 * TAU for i in range(8)]][::s])
            m.grid('gunwale', mat, g, caps=True, angle=50)
            if rail:
                m.grid('rub rail', rail, r, closed=True, caps=True, angle=70)
        # (And across the stem, from one side's rail to the other's.)
        if rail and b == 1:
            x, y = self.bs(self.z1) + 0.030, self.ys(self.z1) - 0.035
            m.tube('rub rail', rail, [(-x, y, self.z1 - 0.012), (-x * 0.6, y, self.z1 + 0.004), (x * 0.6, y, self.z1 + 0.004), (x, y, self.z1 - 0.012)], 0.0225, angle=70)


# ———————————————————————————————————————————————— what goes on them

def bucket_seat(m, x, y, z, wide=0.52, high=0.56, name='seats'):
    """A helm seat: bolstered cushion and back, two-tone."""
    m.box(name, 'seat base', (x, y - 0.10, z), (wide * 0.9, 0.22, 0.46), bevel=0.025)
    m.cushion(name, 'seat', (x, y + 0.055, z + 0.02), (wide * 0.66, 0.12, 0.44))
    m.cushion(name, 'seat', (x, y + 0.36, z - 0.24), (wide * 0.62, 0.10, high), turn=(math.pi / 2 - 0.16 + 0.0, 0, 0))
    for s in (-1, 1):
        m.cushion(name, 'seat trim', (x + s * wide * 0.41, y + 0.07, z + 0.02), (wide * 0.19, 0.155, 0.46))
        m.cushion(name, 'seat trim', (x + s * wide * 0.39, y + 0.34, z - 0.225), (wide * 0.19, 0.14, high * 0.94), turn=(math.pi / 2 - 0.16, 0, 0))
    m.cushion(name, 'seat trim', (x, y + 0.62, z - 0.275), (wide * 0.62, 0.115, 0.13), turn=(math.pi / 2 - 0.16, 0, 0))


def pedestal_seat(m, x, y, z, name='fishing seat', post=0.40):
    """A folding fishing chair on a post."""
    m.lathe(name, 'metal', [(0.10, 0), (0.10, 0.012), (0.045, 0.02), (0.036, 0.03), (0.036, post - 0.05), (0.07, post - 0.02), (0.07, post)], at=(x, y, z), around=18)
    m.cushion(name, 'seat', (x, y + post + 0.05, z + 0.02), (0.44, 0.10, 0.40))
    m.cushion(name, 'seat trim', (x, y + post + 0.27, z - 0.20), (0.44, 0.08, 0.36), turn=(math.pi / 2 - 0.2, 0, 0))
    for s in (-1, 1):
        m.tube(name, 'metal', [(x + s * 0.20, y + post + 0.03, z - 0.05), (x + s * 0.21, y + post + 0.06, z - 0.20), (x + s * 0.20, y + post + 0.24, z - 0.24)], 0.012, smooth_path=8)


def wheel(m, at, tilt, r=0.18):
    """A steering wheel, modeled about its own hub: the game turns it. Returns where it goes."""
    m.tube('wheel', 'black', [(r * math.cos(a), r * math.sin(a), 0) for a in [i / 28 * TAU for i in range(28)]], 0.0155, closed=True, around=10)
    for a in (0.5 * math.pi + 2.2, 0.5 * math.pi - 2.2, 0.5 * math.pi):
        m.tube('wheel', 'metal', [(0.03 * math.cos(a), 0.03 * math.sin(a), 0.012), (r * math.cos(a), r * math.sin(a), 0)], [0.016, 0.010], around=8)
    m.lathe('wheel', 'accent', [(0.045, -0.02), (0.050, 0.0), (0.038, 0.016), (0.012, 0.02)], axis='z', around=20)
    m.lathe('wheel', 'black', [(0.024, -0.12), (0.024, -0.01)], axis='z', around=12)
    return dict(at=list(at), tilt=tilt, r=r)


def finder(m, at, size, turn, stand=True, name='electronics'):
    """A fish finder: its case, and its screen as a part of its own. Returns the screen's corners."""
    w, h = size
    m.box(name, 'black', at, (w + 0.03, h + 0.03, 0.045), bevel=0.012, turn=turn)
    off = 0.0235
    put = lambda x, y, z: place((x, y, z), at, turn)
    for i in range(5):
        p = put(w / 2 + 0.004, h * (0.35 - 0.17 * i), -off - 0.001)
        m.box(name, 'metal', p, (0.008, 0.012, 0.005), bevel=0.002, turn=turn)
    if stand:
        m.box(name, 'black', put(0, -h / 2 - 0.045, 0.01), (0.05, 0.09, 0.03), bevel=0.008, turn=turn)
    # (It faces aft, to who is at it.)
    return [[float(v) for v in put(sx * w / 2 * 0.95, sy * h / 2, -off - 0.002)] for sx, sy in ((1, -1), (-1, -1), (-1, 1), (1, 1))]


def cleat(m, x, y, z, turn=0.0, k=1.0):
    p = lambda q: place(q, (x, y, z), (0, turn, 0))
    m.tube('hardware', 'chrome', [p((0, 0.028 * k, -0.075 * k)), p((0, 0.034 * k, 0)), p((0, 0.028 * k, 0.075 * k))], [0.006 * k, 0.010 * k, 0.006 * k], around=8, smooth_path=7)
    for s in (-1, 1):
        m.tube('hardware', 'chrome', [p((0, 0, s * 0.026 * k)), p((0, 0.03 * k, s * 0.022 * k))], 0.009 * k, around=8)


def lid(m, x, z, w, d, y, latch=True, mat='carpet', turn=0.0, part='hatches'):
    """A deck hatch with its seam round it."""
    m.box(part, 'seam', (x, y + 0.002, z), (w + 0.022, 0.006, d + 0.022), bevel=0.002, turn=(0, turn, 0))
    m.box(part, mat, (x, y + 0.008, z), (w, 0.016, d), bevel=0.006, turn=(0, turn, 0))
    if latch:
        m.box('hardware', 'chrome', place((0, 0.0175, d * 0.5 - 0.055), (x, y, z), (0, turn, 0)), (0.05, 0.006, 0.05), bevel=0.003, turn=(0, turn, 0))


def rail(m, path, r=0.013, part='rails', mat='chrome', posts=None, foot=None, smooth=40):
    m.tube(part, mat, path, r, smooth_path=smooth)
    for p in posts or []:
        m.tube(part, mat, [(p[0], foot(p) if callable(foot) else foot, p[2]), p], r * 0.85)


def lights(m, bow, stern, high=0.9):
    m.lathe('hardware', 'chrome', [(0.035, -0.02), (0.045, 0.0), (0.03, 0.02)], at=(bow[0], bow[1] + 0.015, bow[2]), around=14, squash=(0.7, 1.4))
    m.box('nav red', 'red lamp', (bow[0] + 0.02, bow[1] + 0.022, bow[2]), (0.025, 0.018, 0.05), bevel=0.006)
    m.box('nav green', 'green lamp', (bow[0] - 0.02, bow[1] + 0.022, bow[2]), (0.025, 0.018, 0.05), bevel=0.006)
    if stern:
        m.tube('hardware', 'metal', [stern, (stern[0], stern[1] + high, stern[2])], 0.010, around=8)
        m.lathe('nav white', 'white lamp', [(0.016, 0), (0.022, 0.012), (0.022, 0.045), (0.012, 0.058)], at=(stern[0], stern[1] + high, stern[2]), around=12)


def windscreen(m, x, y, z, w, high, rake, name='windscreens'):
    """A low wraparound screen: `w` across, curving back at its ends."""
    rows = []
    for j in range(6):
        v = j / 5
        rows.append([(x + math.sin(a) * w / 2 * (1 - 0.10 * v), y + high * v * (1 - 0.35 * abs(math.sin(a)) ** 3), z + math.cos(a) * 0.20 - 0.20 - rake * v) for a in [lerp(-1.45, 1.45, i / 20) for i in range(21)]])
    outer = rows
    inner = [[(px * 1.0 + (x - px) * 0.02, py, pz - 0.006) for px, py, pz in r] for r in rows]
    m.grid(name, 'glass', outer, angle=180, outward=False)
    m.grid(name, 'glass', [r[::-1] for r in inner], angle=180, outward=False)
    m.tube(name, 'black', rows[-1], 0.006, around=6)
    m.tube(name, 'black', rows[0], 0.008, around=6)


def rod_holder(m, at, turn, part='rod holders', mat='black'):
    """A rocket-launcher tube. Returns where a rod's butt goes and the way it points."""
    a, b = place((0, 0, 0), at, turn), place((0, 0.24, 0), at, turn)
    m.tube(part, mat, [a, b], 0.024, around=12)
    m.lathe(part, mat, [(0.024, 0), (0.031, 0.006), (0.024, 0.012)], at=b, around=12)
    d = np.array(b) - np.array(a)
    return dict(at=[float(v) for v in a], along=[float(v) for v in d / np.linalg.norm(d)])


def gauges(m, at, turn, n=3, gap=0.085, r=0.032):
    for i in range(n):
        p = place(((i - (n - 1) / 2) * gap, 0, 0), at, turn)
        m.raw('gauges', 'chrome', *disc(p, turn, r, 0.0), bevel=0)
        m.raw('gauges', 'screen dark', *disc(p, turn, r * 0.84, -0.002))
        q = place((r * 0.25, r * 0.3, -0.004), p, turn)
        m.box('gauges', 'red lamp', q, (0.003, r * 1.1, 0.002), bevel=0, turn=(turn[0], turn[1], turn[2] - 0.7))


def disc(at, turn, r, out, n=20):
    v = [place((0, 0, out - 0.004), at, turn)] + [place((math.cos(i / n * TAU) * r, math.sin(i / n * TAU) * r, out), at, turn) for i in range(n)]
    return v, [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]


# ———————————————————————————————————————————————— the bass boat

def bass():
    """A 21-foot fiberglass bass boat: a low padded vee, a long casting deck, twin consoles, a metal-flake hull."""
    m = Model('bass')
    h = Hull(6.40, 2.44, free=0.42, draft=0.3, bow_rise=0.05, strakes=2, stations=52, flare=0.035,
             sheer=[(0, 0.93), (0.12, 0.985), (0.40, 1.0), (0.60, 0.965), (0.75, 0.83), (0.86, 0.61), (0.94, 0.36), (0.985, 0.13), (1, 0.0)],
             chine=[(0, 0.80), (0.12, 0.825), (0.40, 0.83), (0.60, 0.755), (0.75, 0.57), (0.86, 0.345), (0.94, 0.15), (0.985, 0.03), (1, 0.0)],
             keel=[(0, -0.30), (0.50, -0.30), (0.70, -0.27), (0.82, -0.17), (0.91, -0.01), (0.965, 0.18), (1, 0.36)],
             chine_up=[(0, -0.06), (0.45, -0.045), (0.65, 0.02), (0.80, 0.12), (0.91, 0.23), (0.97, 0.315), (1, 0.37)])
    h.skins(m)
    h.gunwale(m, 0.13, 0.05)
    # Its paint: three schemes, a game shows one.
    h.band(m, 'paint sweep', 'accent', 0.02, 0.97, lambda u: lerp(0.10, 0.62, u ** 1.5), lambda u: lerp(0.34, 0.90, u ** 1.1))
    h.band(m, 'paint sweep', 'accent2', 0.02, 0.985, lambda u: lerp(0.40, 0.925, u ** 1.1), lambda u: lerp(0.46, 0.965, u ** 1.1))
    h.band(m, 'paint blade', 'accent', 0.16, 0.93, lambda u: lerp(0.70, 0.12, u) if u < 0.5 else lerp(0.41, 0.80, (u - 0.5) * 2), lambda u: lerp(0.72, 0.93, min(1, u * 1.6)))
    h.band(m, 'paint blade', 'accent2', 0.0, 0.60, lambda u: lerp(0.12, 0.30, u), lambda u: lerp(0.52, 0.32, u))
    h.band(m, 'paint band', 'accent', 0.0, 0.99, lambda u: 0.52, lambda u: 0.80)
    h.band(m, 'paint band', 'accent2', 0.0, 0.99, lambda u: 0.42, lambda u: 0.475)
    z = h.z
    floor, deck, aft = 0.07, 0.40, 0.42
    c0, c1 = 0.335, 0.605   # the cockpit's ends
    lip = 0.125
    # The decks, their carpet, and the well between.
    top = lambda add: lambda x, zz: h.ys(zz) - 0.035 + add
    m.slab('deck', 'cap', h.outline(c1, 1.0, lip, 34, blunt=0.02), top(-0.05), top(0))
    m.slab('carpet', 'carpet', h.outline(c1 + 0.004, 0.955, lip + 0.03, 30), top(-0.002), top(0.008), bevel=0.004)
    m.slab('deck', 'cap', h.outline(0.002, c0, lip, 12), top(-0.05), top(0))
    m.slab('carpet', 'carpet', h.outline(0.075, c0 - 0.004, lip + 0.03, 12), top(-0.002), top(0.008), bevel=0.004)
    m.slab('floor', 'carpet', h.outline(c0 - 0.01, c1 + 0.01, 0.13, 10), floor - 0.04, floor)
    for s in (1, -1):
        g = []
        for i in range(14):
            zz = z(lerp(c0, c1, i / 13))
            x = h.bs(zz) - lip
            g.append([(s * (x + 0.004), h.ys(zz) - 0.03, zz), (s * (x - 0.004), h.ys(zz) - 0.12, zz), (s * (x - 0.02), floor, zz)][::s])
        m.grid('liner', 'liner', g, outward=False, angle=60)
    for t, d in ((c0, 1), (c1, -1)):
        w = h.bs(z(t)) - lip
        m.box('liner', 'liner', (0, (floor + 0.35) / 2 + 0.01, z(t) - d * 0.009), (2 * w, 0.36, 0.024), bevel=0.004)
    y = h.ys(z(0.75)) - 0.027
    # Front deck hatches: rod lockers either side, tackle down the middle, a recessed pan at the bow.
    yf = lambda t: h.ys(z(t)) - 0.027
    lid(m, 0.62, z(0.70), 0.40, 1.02, yf(0.70), turn=-0.10)
    lid(m, -0.62, z(0.70), 0.40, 1.02, yf(0.70), turn=0.10)
    lid(m, 0, z(0.655), 0.62, 0.42, yf(0.655))
    lid(m, 0, z(0.745), 0.62, 0.52, yf(0.745))
    m.box('foot pan', 'black', (0, yf(0.855) + 0.004, z(0.855)), (0.50, 0.012, 0.42), bevel=0.004)
    for i in range(7):
        m.box('foot pan', 'metal', (0, yf(0.855) + 0.011, z(0.855) - 0.16 + 0.053 * i), (0.44, 0.005, 0.012), bevel=0.001)
    # Rear deck: livewells, a day box, battery hatches.
    ya = yf(0.2)
    lid(m, 0, z(0.265), 0.70, 0.46, ya)
    for s in (1, -1):
        lid(m, s * 0.72, z(0.245), 0.46, 0.62, ya)
    lid(m, 0, z(0.15), 1.30, 0.50, ya)
    # A step down from the front deck, and the seats: two buckets and one between.
    m.box('step', 'carpet', (0, floor + 0.09, z(c1) - 0.14), (0.78, 0.18, 0.28), bevel=0.012)
    sz = z(c0) + 0.73
    for s in (-1, 1):
        bucket_seat(m, s * 0.63, 0.31, sz)
    m.cushion('seats', 'seat trim', (0, 0.35, sz - 0.05), (0.40, 0.13, 0.40))
    m.cushion('seats', 'seat trim', (0, 0.60, sz - 0.26), (0.40, 0.09, 0.42), turn=(math.pi / 2 - 0.16, 0, 0))
    m.box('seats', 'seat base', (0, 0.18, sz - 0.05), (0.42, 0.26, 0.42), bevel=0.02)
    # The consoles.
    cz = z(c1) - 0.16
    for s, wide in ((-1, 0.66), (1, 0.62)):
        x = s * 0.70
        prof = [(cz + 0.34, 0.40), (cz + 0.18, 0.60), (cz + 0.02, 0.695), (cz - 0.16, 0.69), (cz - 0.235, 0.60), (cz - 0.215, 0.40), (cz - 0.13, floor), (cz + 0.18, floor), (cz + 0.18, 0.36)]
        m.side('consoles', 'cap', prof, x - wide / 2, x + wide / 2, bevel=0.035, segments=4)
        m.side('consoles', 'dash', [(cz - 0.155, 0.695), (cz - 0.241, 0.602), (cz - 0.224, 0.415), (cz - 0.20, 0.415), (cz - 0.20, 0.60), (cz - 0.15, 0.665)], x - wide / 2 + 0.05, x + wide / 2 - 0.05, bevel=0.006)
        windscreen(m, x, 0.665, cz + 0.13, wide * 0.92, 0.17, 0.10)
    tilt = 0.42
    w = wheel(m, (-0.70, 0.60, cz - 0.335), tilt)
    gauges(m, (-0.70, 0.648, cz - 0.205), (0.80, 0, 0), 3)
    screens = [finder(m, (-0.70, 0.80, cz - 0.10), (0.27, 0.165), (0.22, 0, 0))]
    # The throttle, on the console's side.
    m.box('throttle base', 'black', (-1.005, 0.52, cz - 0.42), (0.06, 0.12, 0.20), bevel=0.015)
    m.tube('throttle', 'metal', [(0, 0, 0), (0.012, 0.11, 0), (0.012, 0.15, 0)], 0.010)
    m.lathe('throttle', 'black', [(0.016, -0.05), (0.021, -0.03), (0.021, 0.04), (0.014, 0.055)], at=(0.012, 0.16, 0), axis='x', around=12)
    # The bow: panel and screen, cleats, lights, grab rails.
    screens.append(finder(m, (0.34, yf(0.905) + 0.17, z(0.905)), (0.25, 0.155), (0.30, 0.35, 0)))
    m.box('electronics', 'cap', (0.30, yf(0.92) + 0.03, z(0.925)), (0.30, 0.07, 0.20), bevel=0.02, turn=(0, 0.3, 0))
    for s in (1, -1):
        zz = z(0.08)
        cleat(m, s * (h.bs(zz) - 0.08), h.ys(zz) + 0.028, zz)
        zz = z(0.80)
        cleat(m, s * (h.bs(zz) - 0.075), h.ys(zz) + 0.028, zz, turn=-s * 0.35)
        zz = z(0.47)
        x = h.bs(zz) - 0.065
        rail(m, [(s * x, h.ys(zz) + 0.02, zz - 0.17), (s * x, h.ys(zz) + 0.07, zz - 0.12), (s * x, h.ys(zz) + 0.07, zz + 0.12), (s * x, h.ys(zz) + 0.02, zz + 0.17)], 0.011, smooth=16, part='hardware')
    lights(m, (0, h.ys(z(0.965)) + 0.02, z(0.965)), (0.92, 0.42, z(0.06)))
    for s in (1, -1):
        # A little chrome at the transom.
        m.lathe('hardware', 'chrome', [(0.02, 0), (0.022, 0.006), (0.010, 0.012)], at=(s * 0.80, 0.18, z(0) - 0.012), axis='z', around=12)
    h.eye(m, 0.16)
    pedestal_seat(m, 0, yf(0.80), z(0.80), 'bow seat', post=0.42)
    pedestal_seat(m, 0, ya + 0.015, z(0.17), 'stern seat', post=0.405)
    straps = []
    for i in range(3):
        for s in (1,):
            straps.append(dict(at=[0.97 - 0.055 * i, yf(0.63) + 0.06 + 0.0 * i, z(0.60)], along=[-0.13, 0.0, 0.99]))
    h.keep(m, 'floor', 'liner', 'consoles', 'step', 'carpet', 'deck')
    m.points = dict(
        length=6.40, beam=2.44, weight=990, maxHp=300, defaultHp=250, motors=2, transom=[0, 0.40, z(0) - 0.0], jack=True, motorSpread=0.62,
        helm=dict(seat=[-0.63, 0.445, sz + 0.02], floor=floor, wheel=w, throttle=[-0.975, 0.55, cz - 0.42], stand=False),
        seats=[[0.63, 0.445, sz + 0.02]],
        spots=[dict(name='bow', at=[0, 0.4362, 2.4], radius=0.3), dict(name='stern', at=[0, ya, -2.7], radius=0.4)],
        trolling=dict(at=[-0.17, h.ys(z(0.955)) + 0.028, z(0.94)], turn=-0.12), poles=[[0.74, 0.42, z(0) - 0.03], [-0.74, 0.42, z(0) - 0.03]],
        screens=screens, letter=h.letter(0.24, 0.62, 0.24, 0.92, out=0.013), stow=straps, waterline=0.0, speed=33.0, planes=True,
    )
    return m


# ———————————————————————————————————————————————— the others

def jon():
    """A 14-foot riveted aluminum jon boat: flat bottomed, square bowed, three benches."""
    m = Model('jon')
    h = Hull(4.30, 1.52, free=0.40, draft=0.1, bow_rise=0.06, flare=0.0, stations=30,
             sheer=[(0, 0.96), (0.3, 1.0), (0.65, 0.99), (0.85, 0.90), (1, 0.76)], chine=[(0, 0.76), (0.3, 0.80), (0.65, 0.78), (0.85, 0.70), (1, 0.58)],
             keel=[(0, -0.12), (0.62, -0.12), (0.80, -0.07), (0.92, 0.08), (1, 0.27)], chine_up=[(0, -0.105), (0.62, -0.105), (0.80, -0.06), (0.92, 0.09), (1, 0.28)])
    h.skins(m, 'hull', 'hull')
    z = h.z
    # The inside, as sheet metal has one; the bow plate, the rolled gunwale.
    t = 0.022
    for s in (1, -1):
        m.grid('liner', 'liner', [[(s * (lerp(h.bc(q), h.bs(q), v) - t), lerp(max(h.yc(q), -0.09) + 0.02, h.ys(q), v), q) for v in (0, 0.33, 0.66, 1)][::-s] for q in [z(u) for u in h.ts(0.004, 0.994, 26)]], outward=False, angle=40)
    m.grid('liner', 'floor', [[(-(h.bc(q) - t), max(h.yk(q), -0.12) + 0.03, q), (h.bc(q) - t, max(h.yk(q), -0.12) + 0.03, q)][::-1] for q in [z(u) for u in h.ts(0.004, 0.994, 26)]], outward=False)
    for q, name in ((z(0) + 0.012, 'transom'), (z(1) - 0.012, 'bow')):
        bs, bc, ys, yk = h.bs(q), h.bc(q), h.ys(q), h.yc(q)
        m.raw('ends', 'hull', [(-bs, ys, q - 0.012), (bs, ys, q - 0.012), (bc, yk - 0.01, q - 0.012), (-bc, yk - 0.01, q - 0.012), (-bs, ys, q + 0.012), (bs, ys, q + 0.012), (bc, yk - 0.01, q + 0.012), (-bc, yk - 0.01, q + 0.012)], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], bevel=0.004)
    m.box('ends', 'wood', (0, 0.26, z(0) + 0.045), (0.50, 0.30, 0.045), bevel=0.006)
    for s in (1, -1):
        m.tube('gunwale', 'trim', [(s * h.bs(z(u)), h.ys(z(u)), z(u) - (0.004 if u == 0 else 0)) for u in h.ts(0, 1, 30)], 0.020, around=8)
        # Ribs pressed into the sides, and spray rails along them.
        h_ = 0.012
        for i in range(9):
            u = 0.08 + 0.098 * i
            m.tube('ribs', 'liner', [(s * (lerp(h.bc(z(u)), h.bs(z(u)), v) - t - h_ * 0.5), lerp(h.yc(z(u)) + 0.02, h.ys(z(u)), v), z(u)) for v in (0.02, 0.5, 0.98)], 0.014, around=6)
    m.tube('gunwale', 'trim', [(-h.bs(z(1)), h.ys(z(1)), z(1)), (h.bs(z(1)), h.ys(z(1)), z(1))], 0.020, around=8)
    m.tube('gunwale', 'trim', [(-h.bs(z(0)), h.ys(z(0)), z(0)), (h.bs(z(0)), h.ys(z(0)), z(0))], 0.018, around=8)
    h.band(m, 'paint band', 'accent', 0.0, 1.0, lambda u: 0.62, lambda u: 0.82, out=0.005)
    h.band(m, 'paint sweep', 'accent', 0.0, 1.0, lambda u: lerp(0.15, 0.55, u), lambda u: lerp(0.35, 0.88, u), out=0.005)
    for u, d in ((0.14, 0.34), (0.47, 0.30)):
        w = h.bs(z(u)) - 0.045
        m.box('benches', 'liner', (0, 0.10, z(u)), (2 * w * 0.94, 0.34, d - 0.02), bevel=0.012)
        m.box('benches', 'carpet', (0, 0.28, z(u)), (2 * w, 0.03, d), bevel=0.01)
    m.slab('bow deck', 'carpet', h.outline(0.70, 0.985, 0.045, 10), 0.27, 0.30, bevel=0.008)
    m.box('bow deck', 'liner', (0, 0.10, z(0.70) + 0.012), (2 * h.bs(z(0.70)) - 0.14, 0.36, 0.02), bevel=0.004)
    lid(m, 0, z(0.80), 0.70, 0.40, 0.30)
    pedestal_seat(m, 0, 0.295, z(0.47), 'middle seat', post=0.14)
    pedestal_seat(m, 0.26, 0.295, z(0.14) + 0.14, 'stern seat', post=0.12)
    for s in (1, -1):
        m.tube('hardware', 'chrome', [(s * 0.34, 0.30, z(1) + 0.012), (s * 0.34, 0.36, z(1) + 0.05), (s * 0.22, 0.36, z(1) + 0.05), (s * 0.22, 0.30, z(1) + 0.012)], 0.009, around=8, smooth_path=12)
    lights(m, (0, h.ys(z(0.985)) + 0.02, z(0.975)), None)
    m.points = dict(length=4.30, beam=1.52, weight=110, maxHp=25, defaultHp=15, motors=1, transom=[0, 0.40, z(0)], jack=False, motorSpread=0,
                    helm=dict(seat=[0.26, 0.50, z(0.14) + 0.16], floor=-0.09, wheel=None, tiller=True, stand=False), seats=[],
                    spots=[dict(name='bow', at=[0, 0.316, z(0.80)], radius=0.25), dict(name='middle', at=[0, -0.09, z(0.31)], radius=0.25)],
                    trolling=dict(at=[-0.12, h.ys(z(1)) - 0.02, z(0.96)], turn=0.0), poles=[], screens=[], letter=h.letter(0.52, 0.86, 0.22, 0.66), stow=[dict(at=[0.50, 0.30, z(0.20)], along=[0.0, 0.04, 1.0])],
                    speed=11.0, planes=True)
    return m


def deepv():
    """An 18-foot aluminum deep-vee for big water: high sides, a full windshield, a walk-through to the bow."""
    m = Model('deepv')
    h = Hull(5.60, 2.36, free=0.62, draft=0.35, bow_rise=0.20, flare=0.03, strakes=2, stations=46,
             sheer=[(0, 0.95), (0.3, 1.0), (0.55, 0.985), (0.72, 0.87), (0.86, 0.61), (0.95, 0.30), (1, 0.03)], chine=[(0, 0.80), (0.3, 0.83), (0.55, 0.78), (0.72, 0.59), (0.86, 0.32), (0.95, 0.10), (1, 0.0)],
             keel=[(0, -0.34), (0.45, -0.34), (0.68, -0.30), (0.82, -0.19), (0.92, 0.06), (1, 0.52)], chine_up=[(0, -0.05), (0.45, -0.03), (0.68, 0.07), (0.82, 0.22), (0.92, 0.40), (1, 0.62)])
    h.skins(m, 'bottom', 'hull')
    h.gunwale(m, 0.16, 0.10, mat='trim', rise=0.025)
    h.band(m, 'paint band', 'accent', 0.0, 0.985, lambda u: 0.48, lambda u: 0.86)
    h.band(m, 'paint band', 'accent2', 0.0, 0.985, lambda u: 0.40, lambda u: 0.445)
    h.band(m, 'paint sweep', 'accent', 0.0, 0.985, lambda u: lerp(0.02, 0.52, u ** 1.3), lambda u: lerp(0.72, 0.92, u))
    h.band(m, 'paint sweep', 'accent2', 0.0, 0.985, lambda u: lerp(0.76, 0.935, u), lambda u: lerp(0.81, 0.97, u))
    z, floor = h.z, -0.02
    room = h.lining(m, 'liner', 'liner', 0.142, 0.21, floor, 0.05)
    # (The floors go a little way in under the lining: edge to edge, the lake would show between.)
    m.slab('floor', 'carpet', h.outline(0.09, 0.70, 0, 18, wide=lambda q: room(q, floor) + 0.01), floor - 0.03, floor)
    top = 0.40
    m.slab('bow deck', 'carpet', h.outline(0.70, 1.0, 0, 26, blunt=0.02, wide=lambda q: room(q, top) + 0.01), top - 0.03, top)
    m.box('liner', 'liner', (0, 0.19, z(0.70)), (2 * h.bs(z(0.70)) - 0.36, 0.42, 0.024), bevel=0.004)
    m.slab('stern deck', 'carpet', h.outline(0.002, 0.10, 0, 6, wide=lambda q: room(q, 0.45) + 0.01), 0.42, 0.45)
    m.box('liner', 'liner', (0, 0.21, z(0.10)), (2 * h.bs(z(0.1)) - 0.34, 0.46, 0.024), bevel=0.004)
    lid(m, 0, z(0.78), 0.80, 0.55, top)
    lid(m, 0, z(0.885), 0.46, 0.34, top)
    lid(m, 0, z(0.32), 0.34, 1.1, floor)
    cz = z(0.62)
    for s in (1, -1):
        x, w = s * 0.66, 0.62
        m.side('consoles', 'liner', [(cz + 0.24, floor), (cz + 0.24, 0.72), (cz + 0.05, 0.78), (cz - 0.20, 0.76), (cz - 0.27, 0.66), (cz - 0.24, 0.45), (cz - 0.12, floor)], x - w / 2, x + w / 2, bevel=0.03, segments=3)
        m.side('consoles', 'dash', [(cz - 0.20, 0.765), (cz - 0.276, 0.665), (cz - 0.25, 0.48), (cz - 0.22, 0.48), (cz - 0.23, 0.66), (cz - 0.18, 0.745)], x - w / 2 + 0.04, x + w / 2 - 0.04, bevel=0.005)
    # The windshield: three panes in a frame, the middle one a gate.
    def pane(a, b, name='windshield'):
        v = [np.array(p, float) for p in (a[0], b[0], b[1], a[1])]
        m.raw(name, 'glass', [*v, *[p + np.array([0, 0, 0.006]) for p in v]], [(0, 1, 2, 3), (7, 6, 5, 4)], outward=False)
        m.tube(name, 'black', [*v, v[0]], 0.011, around=6)
    f = [((-1.02, 0.72, cz - 0.30), (-0.93, 1.02, cz - 0.42)), ((-0.93, 0.74, cz + 0.05), (-0.85, 1.12, cz - 0.17)), ((-0.36, 0.75, cz + 0.16), (-0.35, 1.15, cz - 0.08)), ((0.36, 0.75, cz + 0.16), (0.35, 1.15, cz - 0.08)), ((0.93, 0.74, cz + 0.05), (0.85, 1.12, cz - 0.17)), ((1.02, 0.72, cz - 0.30), (0.93, 1.02, cz - 0.42))]
    for a, b in zip(f, f[1:]):
        pane(a, b)
    w = wheel(m, (-0.66, 0.66, cz - 0.38), 0.45)
    gauges(m, (-0.66, 0.725, cz - 0.232), (0.80, 0, 0), 4, 0.08, 0.030)
    screens = [finder(m, (-0.66, 0.90, cz - 0.06), (0.30, 0.18), (0.25, 0, 0)), finder(m, (0.30, top + 0.22, z(0.90)), (0.22, 0.14), (0.3, 0.3, 0))]
    m.box('throttle base', 'black', (-1.0, 0.50, cz - 0.42), (0.06, 0.12, 0.18), bevel=0.015)
    m.tube('throttle', 'metal', [(0, 0, 0), (0.012, 0.11, 0), (0.012, 0.15, 0)], 0.010)
    m.lathe('throttle', 'black', [(0.016, -0.05), (0.021, -0.03), (0.021, 0.04), (0.014, 0.055)], at=(0.012, 0.16, 0), axis='x', around=12)
    sz = cz - 0.85
    for s in (1, -1):
        m.lathe('seats', 'metal', [(0.12, floor), (0.12, floor + 0.015), (0.04, floor + 0.03), (0.04, 0.24)], at=(s * 0.62, 0, sz), around=16)
        bucket_seat(m, s * 0.62, 0.36, sz, wide=0.50)
    pedestal_seat(m, 0, top + 0.015, z(0.78), 'bow seat', post=0.345)
    rail(m, [(s_ * (h.bs(q) - 0.08), h.ys(q) + e, q) for s_, q, e in ((1, z(0.70), 0.03), (1, z(0.74), 0.17), (1, z(0.88), 0.18), (1, z(0.965), 0.19), (-1, z(0.965), 0.19), (-1, z(0.88), 0.18), (-1, z(0.74), 0.17), (-1, z(0.70), 0.03))], 0.013, posts=[(s_ * (h.bs(z(u)) - 0.08), h.ys(z(u)) + 0.17, z(u)) for s_ in (1, -1) for u in (0.80, 0.90)], foot=lambda p: h.ys(p[2]) + 0.01, smooth=60)
    holders = []
    for s in (1, -1):
        for u in (0.06, 0.20):
            holders.append(rod_holder(m, (s * (h.bs(z(u)) - 0.10), h.ys(z(u)) - 0.02, z(u)), (-0.35, 0, -s * 0.30)))
        cleat(m, s * (h.bs(z(0.03)) - 0.08), h.ys(z(0.03)) + 0.025, z(0.035))
        cleat(m, s * (h.bs(z(0.70)) - 0.08), h.ys(z(0.70)) + 0.022, z(0.66))
    lights(m, (0, h.ys(z(0.975)) + 0.01, z(0.965)), (0.95, 0.62, z(0.05)))
    h.eye(m, 0.22)
    h.keep(m, 'floor', 'liner', 'consoles', 'bow deck', 'stern deck')
    m.points = dict(length=5.60, beam=2.36, weight=720, maxHp=200, defaultHp=150, motors=1, transom=[0, 0.44, z(0)], jack=False, motorSpread=0.5,
                    helm=dict(seat=[-0.62, 0.50, sz + 0.02], floor=floor, wheel=w, throttle=[-0.97, 0.53, cz - 0.42], stand=False), seats=[[0.62, 0.50, sz + 0.02]],
                    spots=[dict(name='bow', at=[0, top, 2.06], radius=0.3), dict(name='cockpit', at=[0, floor, z(0.26)], radius=0.5)],
                    trolling=dict(at=[-0.15, h.ys(z(0.95)) + 0.03, z(0.93)], turn=-0.1), poles=[], screens=screens, letter=h.letter(0.14, 0.50, 0.50, 0.84), stow=holders, speed=22.0, planes=True)
    return m


def center():
    """A 24-foot center console: a deep flared bow, the helm on its feet amidships under a T-top, rods all round."""
    m = Model('center')
    h = Hull(7.30, 2.62, free=0.72, draft=0.42, bow_rise=0.36, flare=0.0, strakes=3, stations=52,
             sheer=[(0, 0.93), (0.25, 1.0), (0.55, 1.0), (0.72, 0.93), (0.86, 0.70), (0.95, 0.38), (1, 0.04)], chine=[(0, 0.82), (0.25, 0.84), (0.55, 0.78), (0.72, 0.56), (0.86, 0.27), (0.95, 0.07), (1, 0.0)],
             keel=[(0, -0.42), (0.45, -0.42), (0.68, -0.37), (0.82, -0.23), (0.92, 0.08), (1, 0.80)], chine_up=[(0, -0.04), (0.45, -0.01), (0.68, 0.12), (0.82, 0.30), (0.92, 0.55), (1, 0.92)])
    h.skins(m)
    h.gunwale(m, 0.19, 0.12, rise=0.02)
    h.band(m, 'paint band', 'accent', 0.0, 0.99, lambda u: 0.70, lambda u: 0.93)
    h.band(m, 'paint band', 'accent2', 0.0, 0.99, lambda u: 0.63, lambda u: 0.67)
    h.band(m, 'paint sweep', 'accent', 0.0, 0.99, lambda u: lerp(0.0, 0.45, u ** 1.6), lambda u: lerp(0.55, 0.90, u ** 1.2))
    h.band(m, 'paint sweep', 'accent2', 0.0, 0.99, lambda u: lerp(0.60, 0.92, u ** 1.2), lambda u: lerp(0.65, 0.95, u ** 1.2))
    z, floor = h.z, 0.06
    room = h.lining(m, 'liner', 'deck', 0.172, 0.235, floor, 0.07)
    # (The floor goes a little way in under the lining: edge to edge, the lake would show between.)
    m.slab('floor', 'deck', h.outline(0.10, 1.0, 0, 34, blunt=0.02, wide=lambda q: room(q, floor) + 0.01), floor - 0.03, floor)
    for s in (1, -1):
        m.cushion('bolsters', 'seat', (s * (h.bs(z(0.27)) - 0.205), 0.60, z(0.27)), (0.05, 0.14, 1.75))
    # The transom: a splash well for the motors, a live well, a fish box in the bow.
    m.slab('stern deck', 'cap', h.outline(0.002, 0.105, 0, 6, wide=lambda q: room(q, 0.545) + 0.01), 0.50, 0.545)
    m.box('liner', 'deck', (0, 0.28, z(0.105)), (2 * h.bs(z(0.1)) - 0.38, 0.52, 0.03), bevel=0.006)
    lid(m, 0.62, z(0.06), 0.50, 0.42, 0.545, mat='cap')
    lid(m, -0.62, z(0.06), 0.50, 0.42, 0.545, mat='cap')
    # (The seat in the bow is as wide as the boat is there, and its foot goes in with the lining.)
    m.slab('bow seat box', 'cap', h.outline(0.79, 1.0, 0, 22, blunt=0.03, wide=lambda q: room(q, 0.42) + 0.01), floor - 0.03, 0.42, bevel=0.02)
    m.slab('bow seat box', 'seat', h.outline(0.795, 1.0, 0, 22, blunt=0.03, wide=lambda q: room(q, 0.49) + 0.005), 0.42, 0.49, bevel=0.022, segments=3)
    m.keep(['bow seat box'], lambda q, y: room(q, y) + 0.01, lambda q: h.yk(q) + 0.04)
    lid(m, 0, z(0.70), 0.70, 0.60, floor, mat='deck')
    # The console.
    cz = z(0.50)
    m.side('consoles', 'cap', [(cz + 0.52, floor), (cz + 0.50, 0.50), (cz + 0.42, 0.98), (cz + 0.26, 1.12), (cz - 0.02, 1.13), (cz - 0.24, 0.96), (cz - 0.26, 0.86), (cz - 0.20, floor)], -0.40, 0.40, bevel=0.05, segments=4)
    m.side('consoles', 'dash', [(cz - 0.03, 1.142), (cz - 0.248, 0.965), (cz - 0.262, 0.90), (cz - 0.20, 0.93), (cz - 0.02, 1.10)], -0.34, 0.34, bevel=0.006)
    m.cushion('consoles', 'seat', (0, 0.54, cz + 0.66), (0.64, 0.12, 0.34))
    m.box('consoles', 'cap', (0, 0.27, cz + 0.64), (0.62, 0.42, 0.32), bevel=0.03)
    m.cushion('consoles', 'seat', (0, 0.78, cz + 0.50), (0.60, 0.07, 0.36), turn=(math.pi / 2 - 0.16, 0, 0))
    windscreen(m, 0, 1.10, cz + 0.26, 0.78, 0.36, 0.14)
    w = wheel(m, (-0.14, 0.98, cz - 0.36), 0.62, 0.19)
    gauges(m, (-0.17, 1.045, cz - 0.150), (0.90, 0, 0), 2)
    screens = [finder(m, (0.17, 1.245, cz - 0.055), (0.30, 0.19), (0.35, 0, 0)), finder(m, (-0.17, 1.245, cz - 0.055), (0.30, 0.19), (0.35, 0, 0))]
    m.box('throttle base', 'black', (0.24, 0.985, cz - 0.24), (0.10, 0.07, 0.12), bevel=0.012, turn=(0.7, 0, 0))
    m.tube('throttle', 'metal', [(0, 0, 0), (0, 0.10, 0)], 0.009)
    m.lathe('throttle', 'black', [(0.014, -0.045), (0.018, -0.03), (0.018, 0.03), (0.014, 0.045)], at=(0, 0.11, 0), axis='x', around=12)
    # The leaning post, with its rod rack.
    lz = cz - 1.28
    for s in (1, -1):
        m.tube('leaning post', 'chrome', [(s * 0.40, floor, lz - 0.18), (s * 0.38, 0.72, lz - 0.10), (s * 0.38, 0.72, lz + 0.14), (s * 0.40, floor, lz + 0.20)], 0.018, smooth_path=0)
    m.cushion('leaning post', 'seat', (0, 0.80, lz), (0.90, 0.13, 0.36))
    m.cushion('leaning post', 'seat trim', (0, 1.04, lz - 0.20), (0.86, 0.08, 0.26), turn=(math.pi / 2 - 0.12, 0, 0))
    m.box('leaning post', 'cap', (0, 0.30, lz), (0.66, 0.44, 0.34), bevel=0.03)
    # The T-top.
    ty = 2.16
    for s in (1, -1):
        m.tube('t-top', 'metal', [(s * 0.44, floor, cz + 0.34), (s * 0.44, 1.10, cz + 0.30), (s * 0.60, ty - 0.12, cz + 0.36), (s * 0.60, ty - 0.03, cz + 0.62)], 0.024, smooth_path=18)
        m.tube('t-top', 'metal', [(s * 0.44, floor, cz - 0.16), (s * 0.44, 1.10, cz - 0.14), (s * 0.60, ty - 0.12, cz - 0.34), (s * 0.60, ty - 0.03, cz - 0.66)], 0.024, smooth_path=18)
        m.tube('t-top', 'metal', [(s * 0.44, 1.02, cz - 0.14), (s * 0.44, 1.02, cz + 0.30)], 0.018)
        m.tube('t-top', 'metal', [(s * 0.80, ty - 0.02, cz - 1.05), (s * 0.80, ty - 0.02, cz + 0.85)], 0.020)
    for q in (-1.0, -0.35, 0.36, 0.80):
        m.tube('t-top', 'metal', [(-0.80, ty - 0.02, cz + q), (0, ty + 0.015, cz + q), (0.80, ty - 0.02, cz + q)], 0.017, smooth_path=10)
    outline = [(math.copysign(abs(math.sin(a)) ** 0.35, math.sin(a)) * 0.90, cz - 0.10 + math.copysign(abs(math.cos(a)) ** 0.35, math.cos(a)) * 1.02) for a in [i / 40 * TAU for i in range(40)]]
    m.slab('t-top', 'canvas', outline, lambda x, q: ty + 0.03 - 0.05 * x * x, lambda x, q: ty + 0.075 - 0.05 * x * x, bevel=0.015)
    m.tube('t-top', 'metal', [(0.55, ty + 0.05, cz - 0.4), (0.55, ty + 1.9, cz - 1.0)], [0.012, 0.004], around=6)
    holders = []
    for i in range(5):
        holders.append(rod_holder(m, (-0.60 + 0.30 * i, ty - 0.10, cz - 1.12), (-0.28, 0, 0), mat='metal'))
    for s in (1, -1):
        for u in (0.12, 0.24, 0.38):
            q = z(u)
            holders.append(rod_holder(m, (s * (h.bs(q) - 0.10), h.ys(q) - 0.21, q), (-0.30, 0, -s * 0.30), mat='chrome'))
        cleat(m, s * (h.bs(z(0.05)) - 0.09), h.ys(z(0.05)) + 0.02, z(0.05), k=1.25)
        cleat(m, s * (h.bs(z(0.56)) - 0.09), h.ys(z(0.56)) + 0.02, z(0.56), k=1.25)
        rail(m, [(s * (h.bs(z(u)) - 0.10), h.ys(z(u)) + e, z(u)) for u, e in ((0.62, 0.02), (0.65, 0.12), (0.78, 0.13), (0.90, 0.13), (0.945, 0.12), (0.965, 0.02))], 0.015, posts=[(s * (h.bs(z(u)) - 0.10), h.ys(z(u)) + 0.12, z(u)) for u in (0.74, 0.86)], foot=lambda p: h.ys(p[2]) + 0.01)
    lights(m, (0, h.ys(z(0.975)) + 0.0, z(0.965)), (0, ty + 0.06, cz - 0.95), 0.25)
    h.eye(m, 0.30)
    h.keep(m, 'floor', 'liner', 'bow seat box', 'stern deck')
    m.points = dict(length=7.30, beam=2.62, weight=1500, maxHp=350, defaultHp=250, motors=3, transom=[0, 0.52, z(0)], jack=False, motorSpread=0.70,
                    helm=dict(seat=[-0.14, 0.86, lz + 0.10], floor=floor, wheel=w, throttle=[0.24, 1.0, cz - 0.27], stand=True), seats=[],
                    spots=[dict(name='bow', at=[0, floor, z(0.72)], radius=0.45), dict(name='stern', at=[0, floor, z(0.19)], radius=0.6)],
                    trolling=None, poles=[], screens=screens, letter=h.letter(0.28, 0.64, 0.22, 0.60), stow=holders, speed=25.0, planes=True)
    return m


def pontoon():
    """A 22-foot pontoon: a deck on two tubes, fenced round, with couches, a helm, a shade and room for everyone's cooler."""
    m = Model('pontoon')
    L, B, deck = 6.80, 2.55, 0.42
    for s in (1, -1):
        rows = []
        for i in range(34):
            t = i / 33
            q = lerp(-L / 2 + 0.05, L / 2 + 0.05, t)
            r = 0.31 * (1 if t < 0.80 else math.sqrt(max(0.0004, 1 - ((t - 0.80) / 0.20) ** 2.2)))
            up = 0.16 * ease(0.78, 1, t)
            rows.append([(s * 0.86 + r * math.cos(a), 0.02 + up + r * math.sin(a), q) for a in [k / 24 * TAU for k in range(24)]])
        m.grid('tubes', 'bottom', rows, closed=True, caps=True, angle=50)
        for i in range(4):
            q = -L / 2 + 0.9 + i * 1.35
            m.lathe('tubes', 'metal', [(0.309, -0.012), (0.317, -0.008), (0.317, 0.008), (0.309, 0.012)], at=(s * 0.86, 0.02, q), axis='z', around=24)
        m.box('frame', 'metal', (s * 0.86, 0.345, -0.1), (0.10, 0.10, L - 0.9), bevel=0.01)
    for i in range(9):
        m.box('frame', 'metal', (0, 0.370, -L / 2 + 0.35 + i * 0.74), (B - 0.16, 0.05, 0.06), bevel=0.006)
    outline = [(-B / 2 + 0.03, -L / 2), (B / 2 - 0.03, -L / 2), (B / 2, -L / 2 + 0.05), (B / 2, L / 2 - 0.42), (B / 2 - 0.30, L / 2 - 0.10), (-B / 2 + 0.30, L / 2 - 0.10), (-B / 2, L / 2 - 0.42), (-B / 2, -L / 2 + 0.05)]
    m.slab('floor', 'carpet', outline, deck - 0.03, deck, bevel=0.006)
    m.slab('frame', 'rubrail', [(x * 1.012, q * 1.004) for x, q in outline], deck - 0.055, deck - 0.02, bevel=0.006)
    # The fence: tubing with panels, gates at the bow, the side and the stern.
    y0, y1 = deck + 0.05, deck + 0.66
    fence = [((B / 2 - 0.05, 2.48), (B / 2 - 0.05, 0.55)), ((B / 2 - 0.05, -0.15), (B / 2 - 0.05, -2.62)), ((-B / 2 + 0.05, 2.48), (-B / 2 + 0.05, -2.62)), ((B / 2 - 0.10, 2.52), (0.38, 2.52)), ((-B / 2 + 0.10, 2.52), (-0.38, 2.52)), ((B / 2 - 0.10, -2.66), (-0.45, -2.66))]
    for (ax, az), (bx, bz) in fence:
        long = math.hypot(bx - ax, bz - az)
        n = max(1, round(long / 0.95))
        p = lambda t, y, out=0.0: (lerp(ax, bx, t) + (math.copysign(out, ax) if abs(ax - bx) < 1e-6 else 0), y, lerp(az, bz, t) + (math.copysign(out, az) if abs(az - bz) < 1e-6 else 0))
        m.tube('fence', 'metal', [p(0, y1), p(1, y1)], 0.019)
        m.tube('fence', 'metal', [p(0, y0), p(1, y0)], 0.016)
        for i in range(n + 1):
            m.tube('fence', 'metal', [p(i / n, deck), p(i / n, y1)], 0.017)
        turn = 0 if abs(az - bz) < 1e-6 else math.pi / 2
        m.box('fence', 'hull', p(0.5, (y0 + y1) / 2), (long - 0.04, y1 - y0 - 0.04, 0.012), bevel=0.003, turn=(0, turn, 0))
        m.box('paint band', 'accent', p(0.5, (y0 + y1) / 2 + 0.10, 0.008), (long - 0.06, 0.15, 0.006), bevel=0.001, turn=(0, turn, 0))
        m.box('paint band', 'accent2', p(0.5, (y0 + y1) / 2 + 0.0, 0.008), (long - 0.06, 0.03, 0.006), bevel=0.001, turn=(0, turn, 0))
    def couch(x, q, w, d, back):
        """Seats w by d with the back on side `back` ('x+', 'x-', 'z-')."""
        m.box('couches', 'seat base', (x, deck + 0.17, q), (w, 0.32, d), bevel=0.03)
        n = max(1, round(max(w, d) / 0.62))
        for i in range(n):
            o = (i + 0.5) / n - 0.5
            along = (o * w, 0) if w > d else (0, o * d)
            size = (w / n - 0.01, 0.13, d) if w > d else (w, 0.13, d / n - 0.01)
            m.cushion('couches', 'seat', (x + along[0], deck + 0.39, q + along[1]), size)
            if back[0] == 'x':
                s = 1 if back[1] == '+' else -1
                m.cushion('couches', 'seat trim' if i % 2 else 'seat', (x + s * (w / 2 - 0.05), deck + 0.63, q + along[1]), (0.12, 0.38, size[2]))
            else:
                m.cushion('couches', 'seat trim' if i % 2 else 'seat', (x + along[0], deck + 0.63, q - d / 2 + 0.05), (size[0], 0.38, 0.12))
    couch(0.92, 1.55, 0.58, 1.70, 'x+')
    couch(-0.92, 1.55, 0.58, 1.70, 'x-')
    couch(0.30, -2.28, 1.80, 0.60, 'z-')
    couch(0.92, -1.28, 0.58, 1.30, 'x+')
    # The helm, to starboard.
    cz = 0.02
    m.side('consoles', 'cap', [(cz + 0.30, deck), (cz + 0.30, deck + 0.62), (cz + 0.20, deck + 0.80), (cz - 0.02, deck + 0.86), (cz - 0.20, deck + 0.74), (cz - 0.22, deck + 0.64), (cz - 0.14, deck)], -1.14, -0.48, bevel=0.04, segments=4)
    m.side('consoles', 'dash', [(cz - 0.03, deck + 0.872), (cz - 0.206, deck + 0.75), (cz - 0.225, deck + 0.66), (cz - 0.16, deck + 0.70), (cz - 0.02, deck + 0.83)], -1.08, -0.54, bevel=0.005)
    windscreen(m, -0.81, deck + 0.83, cz + 0.20, 0.62, 0.20, 0.08)
    w = wheel(m, (-0.81, deck + 0.74, cz - 0.31), 0.55)
    gauges(m, (-0.81, deck + 0.812, cz - 0.128), (0.92, 0, 0), 3)
    screens = [finder(m, (-0.60, deck + 0.99, cz - 0.0), (0.22, 0.14), (0.3, 0, 0))]
    m.box('throttle base', 'black', (-1.165, deck + 0.70, cz - 0.33), (0.05, 0.10, 0.16), bevel=0.012)
    m.tube('throttle', 'metal', [(0, 0, 0), (0.0, 0.14, 0)], 0.009)
    m.lathe('throttle', 'black', [(0.014, -0.045), (0.018, -0.03), (0.018, 0.03), (0.014, 0.045)], at=(0, 0.15, 0), axis='x', around=12)
    sz = cz - 0.86
    m.lathe('seats', 'metal', [(0.13, deck), (0.13, deck + 0.015), (0.04, deck + 0.03), (0.04, deck + 0.24)], at=(-0.81, 0, sz), around=16)
    bucket_seat(m, -0.81, deck + 0.40, sz, wide=0.56)
    # The bimini.
    by = deck + 1.98
    for s in (1, -1):
        for a, b in ((-0.95, -1.75), (-0.95, -0.95), (-0.95, -0.15)):
            m.tube('bimini', 'metal', [(s * (B / 2 - 0.05), y1, a), (s * (B / 2 - 0.09), by - 0.10, b)], 0.014)
    rows = []
    for i in range(16):
        q = lerp(-1.85, -0.05, i / 15)
        rows.append([(math.sin(a) * (B / 2 - 0.05), by + 0.10 * math.cos(a) ** 0.8 - 0.10 - 0.02 * math.sin(i / 15 * math.pi * 2) ** 2, q) for a in [lerp(-1.5, 1.5, k / 16) for k in range(17)]])
    m.grid('bimini', 'canvas', rows + [[(x, y - 0.018, q) for x, y, q in r] for r in rows[::-1]] + [rows[0]], angle=70)
    # A round table with cup holders, a cooler, fishing chairs at the stern gate.
    m.lathe('table', 'metal', [(0.13, deck), (0.13, deck + 0.012), (0.03, deck + 0.025), (0.03, deck + 0.56)], at=(0.0, 0, 1.35), around=16)
    m.lathe('table', 'cap', [(0.26, deck + 0.56), (0.30, deck + 0.565), (0.30, deck + 0.59), (0.27, deck + 0.60)], at=(0.0, 0, 1.35), around=28)
    m.box('cooler', 'accent', (-0.92, deck + 0.17, -1.55), (0.40, 0.32, 0.60), bevel=0.03)
    m.box('cooler', 'cap', (-0.92, deck + 0.36, -1.55), (0.43, 0.07, 0.63), bevel=0.025)
    pedestal_seat(m, 0.92, deck, 2.92, 'bow seat', post=0.36)
    pedestal_seat(m, -0.92, deck, 2.92, 'bow seat', post=0.36)
    holders = [rod_holder(m, (s * (B / 2 + 0.0), y1 - 0.20, q), (-0.2, 0, -s * 0.35)) for s in (1, -1) for q in (2.2, -0.6, -2.3)]
    m.box('ladder', 'metal', (-0.80, deck - 0.03, -L / 2 - 0.10), (0.40, 0.03, 0.22), bevel=0.006)
    lights(m, (0, y1 + 0.0, 2.52), None)
    panel = [[[1.238, y0 + 0.05 + 0.40 * (j / 4) * 0.36 - 0.02, lerp(-0.45, -2.35, 1 - i / 24)] for i in range(25)] for j in range(5)]
    m.points = dict(length=L, beam=B, weight=1000, maxHp=150, defaultHp=90, motors=1, transom=[0, 0.36, -L / 2 + 0.02], jack=False, motorSpread=0.5,
                    helm=dict(seat=[-0.81, deck + 0.54, sz + 0.02], floor=deck, wheel=w, throttle=[-1.14, deck + 0.73, cz - 0.33], stand=False), seats=[[0.88, deck + 0.46, 1.5], [0.3, deck + 0.46, -2.2]],
                    spots=[dict(name='bow', at=[0, deck, 2.92], radius=0.4), dict(name='middle', at=[0, deck, 0.4], radius=0.5)],
                    trolling=dict(at=[-0.30, deck + 0.0, L / 2 - 0.30], turn=0.0), poles=[], screens=screens, letter=[[[p[0], p[1], p[2]] for p in r[::-1]] for r in panel], stow=holders, speed=11.0, planes=False)
    return m


def shell(m, length, beam, depth, rocker, name='hull', mat='hull', inner='liner', rim='trim', full=0.55, n=40, k=14, thick=0.012, tail=0.0):
    """A double-ended open hull (a canoe), round bottomed: its skin, its inside and its gunwales. Returns its shape, a ring of its skin, and where along it they are."""
    wide = lambda t: beam / 2 * (max(0.0, 1 - abs(2 * t - 1) ** (1 / full * 1.35))) ** 0.8
    top = lambda t: depth + rocker * abs(2 * t - 1) ** 3.2
    low = lambda t: 0.9 * rocker * max(0, abs(2 * t - 1) - 0.45) ** 2 * 1.6
    ts = [0.5 - 0.5 * math.cos(math.pi * i / (n - 1)) for i in range(n)]
    # (Its two sides meet at the ends; those of its inside, a skin's thickness sooner.)
    a, b = 0.0, 0.5
    for _ in range(30):
        c = (a + b) / 2
        a, b = (c, b) if wide(c) < thick else (a, c)

    def ring(t, inset=0.0):
        w, hi, lo = max(0.0, wide(t) - inset), top(t), low(t) + inset
        return [(w * math.copysign(abs(math.sin(a)) ** 0.62, math.sin(a)), hi - (hi - lo) * max(0, math.cos(a)) ** 0.62, lerp(-length / 2 + inset * 0.6, length / 2 - inset * 0.6, t)) for a in [lerp(-math.pi / 2, math.pi / 2, j / k) for j in range(k + 1)]]
    m.grid(name, mat, [ring(t) for t in ts], angle=70, outward=False)
    m.grid('inside', inner, [ring(t, thick)[::-1] for t in [a, *[t for t in ts if a < t < 1 - a], 1 - a]], angle=70, outward=False)
    for s in (0, -1):
        m.tube('gunwale', rim, [ring(t)[s] for t in ts], 0.016, around=8)
    return wide, top, low, ring, ts


def canoe():
    """A 16-foot cedar canoe with cane seats: the quiet way out."""
    m = Model('canoe')
    L, B = 4.90, 0.90
    down = 0.12
    wide, top, low, ring, ts = shell(m, L, B, 0.34, 0.22, inner='wood')
    for part in m.parts.values():
        for me in part:
            me.transform(Matrix.Translation((0, 0, -down)))
    t_ = lambda q: q / L + 0.5
    for i in range(27):
        q = -2.0 + i * 0.154
        t = t_(q)
        w, hi, lo = wide(t) - 0.014, top(t), low(t) + 0.014
        m.tube('ribs', 'wood dark', [(w * math.copysign(abs(math.sin(a)) ** 0.62, math.sin(a)), hi - (hi - lo) * max(0, math.cos(a)) ** 0.62 - down, q) for a in [lerp(-1.5, 1.5, j / 14) for j in range(15)]], 0.009, around=6)
    for q in (-1.45, 0.98):
        w = wide(t_(q)) - 0.02
        y = 0.13
        for d in (-0.13, 0.13):
            ww = wide(t_(q + d)) - 0.02
            m.box('seats', 'wood dark', (0, y, q + d), (2 * ww, 0.022, 0.035), bevel=0.005)
        for s in (-1, 1):
            m.box('seats', 'wood dark', (s * 0.17, y, q), (0.035, 0.022, 0.26), bevel=0.005)
        m.box('seats', 'seat', (0, y + 0.004, q), (0.31, 0.012, 0.23), bevel=0.004)
    for q in (-0.35, 2.02, -2.02):
        w = wide(t_(q))
        m.box('thwarts', 'wood dark', (0, top(t_(q)) - down - 0.015, q), (2 * w, 0.022, 0.05), bevel=0.007)
    def flank(t, y):
        """How far out the skin is at height y, on the flats it is made of."""
        side = [(p[1] - down, p[0]) for p in ring(t) if p[0] > 0]
        return float(np.interp(y, *zip(*side)))
    for s in (1, -1):
        g = []
        for t in [0.03, *[t for t in ts if 0.035 < t < 0.965], 0.97]:
            r = [(s * (flank(t, y) + 0.005), y, lerp(-L / 2, L / 2, t)) for y in [top(t) - down - 0.055 - 0.028 * j for j in range(3)]]
            g.append(r[::s])
        m.grid('paint band', 'accent', [r[::-1] for r in g], outward=False, angle=180)
    def skin(t, y):
        # (Its section is a squared-off round: how far out it is at height y.)
        hi, lo = top(t) - down, low(t) - down
        c = ((hi - y) / (hi - lo)) ** (1 / 0.62)
        return wide(t) * (1 - c * c) ** 0.31
    rows = [top(0.5) - down - 0.225 + 0.10 * j / 4 for j in range(5)]
    letter = [[[float(skin(t, y) + 0.004), float(y), float(lerp(-L / 2, L / 2, t))] for t in [lerp(0.66, 0.40, i / 24) for i in range(25)]] for y in rows]
    m.points = dict(length=L, beam=B, weight=30, maxHp=0, defaultHp=0, motors=0, transom=None, paddle='paddle', jack=False, motorSpread=0,
                    helm=dict(seat=[0, 0.15, -1.45], floor=-0.09, wheel=None, stand=False), seats=[[0, 0.15, 0.98]],
                    spots=[dict(name='stern', at=[0, 0.15, -1.45], radius=0, sit=True, floor=-0.09)], trolling=None, poles=[], screens=[], letter=letter, stow=[dict(at=[0.18, 0.0, -1.0], along=[0.05, 0.10, 1.0])], speed=2.4, planes=False)
    return m


def kayak():
    """A 12-foot sit-on-top fishing kayak: a framed seat, foot rails, rod holders, a finder and a crate."""
    m = Model('kayak')
    L, B = 3.85, 0.88
    wide = track([(0, 0.0), (0.05, 0.34), (0.20, 0.76), (0.42, 1.0), (0.60, 0.97), (0.80, 0.66), (0.94, 0.27), (1, 0.0)])
    ztop = track([(0, 0.26), (0.1, 0.20), (0.3, 0.17), (0.6, 0.17), (0.85, 0.25), (1, 0.34)])
    zlow = track([(0, 0.06), (0.10, -0.08), (0.25, -0.12), (0.7, -0.12), (0.9, -0.04), (1, 0.22)])
    ts = [0.5 - 0.5 * math.cos(math.pi * i / 47) for i in range(48)]
    z = lambda t: lerp(-L / 2, L / 2, t)
    well = lambda t: 0.62 * ease(0.27, 0.32, t) * (1 - ease(0.74, 0.79, t))
    aft = lambda t: 0.60 * ease(0.075, 0.10, t) * (1 - ease(0.225, 0.25, t))
    def deck(t):
        w, y = wide(t) * B / 2, ztop(t)
        d = max(well(t), aft(t))
        drop = 0.16 * min(1, well(t) / 0.62) + 0.07 * min(1, aft(t) / 0.6)
        inner = w * 0.72
        return [(w, y - 0.045), (w * 0.985, y - 0.012), (w * 0.93, y), (w * 0.80, y + 0.004), (inner + min(0.012, w * 0.05), y), (inner, y - drop * 0.9 if d else y + 0.006), (inner * 0.6, y - drop if d else y + 0.012), (0, y - drop if d else y + 0.016)]
    def under(t):
        w, y, lo = wide(t) * B / 2, ztop(t), zlow(t)
        return [(0, lo), (w * 0.16, lo + 0.012), (w * 0.30, lo - 0.004 * 0), (w * 0.62, lo + 0.012), (w * 0.86, lerp(lo, y, 0.28)), (w * 0.985, lerp(lo, y, 0.62)), (w, y - 0.045)]
    for s in (1, -1):
        m.grid('hull', 'hull', [[(s * x, y, z(t)) for x, y in under(t)][::s] for t in ts], outward=False, angle=50)
        m.grid('deck', 'cap', [[(s * x, y, z(t)) for x, y in deck(t)][::s] for t in ts], outward=False, angle=38)
        g = [[(s * (lerp(wide(t) * B / 2 * 0.985, wide(t) * B / 2, j / 3) + 0.004), lerp(lerp(zlow(t), ztop(t), 0.62), ztop(t) - 0.045, j / 3), z(t)) for j in range(4)][::s] for t in [0.06, *[t for t in ts if 0.065 < t < 0.945], 0.95]]
        m.grid('paint band', 'accent', g, outward=False, angle=180)
        # Gear tracks, foot braces, handles.
        m.box('tracks', 'metal', (s * 0.375, 0.182, z(0.60)), (0.035, 0.012, 0.42), bevel=0.003)
        m.box('tracks', 'black', (s * 0.265, 0.075, z(0.68)), (0.02, 0.02, 0.42), bevel=0.004)
        m.box('tracks', 'black', (s * 0.225, 0.095, z(0.70)), (0.075, 0.11, 0.03), bevel=0.008, turn=(-0.2, 0, 0))
        m.tube('hardware', 'black', [(s * 0.445, 0.13, z(0.40)), (s * 0.475, 0.12, z(0.415)), (s * 0.475, 0.12, z(0.465)), (s * 0.445, 0.13, z(0.48))], 0.011, around=8, smooth_path=10)
    m.box('floor', 'deck', (0, 0.017, z(0.60)), (0.42, 0.008, 0.95), bevel=0.003)
    # The seat: mesh on an aluminum frame.
    q = z(0.37)
    for s in (1, -1):
        m.tube('seats', 'metal', [(s * 0.21, 0.20, q + 0.24), (s * 0.21, 0.19, q - 0.18), (s * 0.20, 0.34, q - 0.27), (s * 0.18, 0.66, q - 0.36)], 0.013, smooth_path=16)
        m.tube('seats', 'metal', [(s * 0.21, 0.03, q + 0.16), (s * 0.21, 0.19, q + 0.16)], 0.011)
        m.tube('seats', 'metal', [(s * 0.21, 0.03, q - 0.15), (s * 0.21, 0.19, q - 0.15)], 0.011)
    m.cushion('seats', 'seat', (0, 0.205, q + 0.03), (0.42, 0.035, 0.43))
    m.cushion('seats', 'seat trim', (0, 0.46, q - 0.30), (0.38, 0.035, 0.40), turn=(math.pi / 2 - 0.22, 0, 0))
    lid(m, 0, z(0.86), 0.28, 0.44, ztop(0.86) + 0.012, mat='black', latch=False)
    # A milk crate of tackle behind, with rods stood in it.
    cr = z(0.16)
    y = ztop(0.16) - 0.06
    for dx, dz, sx, sz in ((0.17, 0, 0.012, 0.33), (-0.17, 0, 0.012, 0.33), (0, 0.16, 0.34, 0.012), (0, -0.16, 0.34, 0.012)):
        for j in range(3):
            m.box('crate', 'accent2', (dx, y + 0.045 + j * 0.105, cr + dz), (max(sx, 0.012), 0.055, max(sz, 0.012)), bevel=0.003)
        for e in (-1, -0.33, 0.33, 1):
            m.box('crate', 'accent2', (dx + (e * 0.165 if sx > 0.1 else 0), y + 0.14, cr + dz + (e * 0.155 if sz > 0.1 else 0)), (0.022, 0.29, 0.022), bevel=0.003)
    m.box('crate', 'accent2', (0, y + 0.01, cr), (0.34, 0.016, 0.33), bevel=0.003)
    holders = [rod_holder(m, (s * 0.15, y + 0.08, cr - 0.185), (-0.22, 0, -s * 0.12)) for s in (1, -1)]
    holders += [rod_holder(m, (s * 0.37, 0.19, z(0.635)), (0.75, 0, -s * 0.35)) for s in (1,)]
    screens = [finder(m, (-0.30, 0.31, z(0.655)), (0.155, 0.095), (0.35, -0.35, 0))]
    for t in (0.015, 0.985):
        m.tube('hardware', 'black', [(-0.05, ztop(t) + 0.0, z(t) * 0.99), (0, ztop(t) + 0.04, z(t) * 0.99), (0.05, ztop(t) + 0.0, z(t) * 0.99)], 0.010, around=8, smooth_path=8)
    letter = [[[float(wide(t) * B / 2 * lerp(0.93, 0.995, j / 4) + 0.005), float(lerp(lerp(zlow(t), ztop(t), 0.36), lerp(zlow(t), ztop(t), 0.60), j / 4)), float(z(t))] for t in [lerp(0.62, 0.36, i / 24) for i in range(25)]] for j in range(5)]
    m.points = dict(length=L, beam=B, weight=40, maxHp=0, defaultHp=0, motors=0, transom=None, paddle='paddle', jack=False, motorSpread=0,
                    helm=dict(seat=[0, 0.235, q + 0.0], floor=0.02, wheel=None, stand=False), seats=[],
                    spots=[dict(name='seat', at=[0, 0.235, q + 0.0], radius=0, sit=True, floor=0.02), dict(name='standing', at=[0, 0.022, z(0.58)], radius=0.05)], trolling=None, poles=[], screens=screens, letter=letter, stow=holders, speed=2.6, planes=False)
    return m


def drift():
    """A 16-foot wooden drift boat, for rivers: flat bottomed with a great rocker, rowed from the middle, fished from both ends."""
    m = Model('drift')
    L, B = 4.90, 1.90
    wide = track([(0, 0.42), (0.18, 0.74), (0.45, 1.0), (0.68, 0.90), (0.88, 0.45), (1, 0.02)])
    foot = track([(0, 0.26), (0.18, 0.50), (0.45, 0.68), (0.68, 0.60), (0.88, 0.27), (1, 0.01)])
    up = track([(0, 0.92), (0.25, 0.64), (0.5, 0.54), (0.75, 0.66), (1, 1.04)])
    keel = track([(0, 0.30), (0.2, 0.02), (0.45, -0.10), (0.65, -0.06), (0.85, 0.12), (1, 0.42)])
    ts = [i / 41 for i in range(42)]
    z = lambda t: lerp(-L / 2, L / 2, t)
    pt = lambda t, v, inset=0.0: (max(0.0, lerp(foot(t), wide(t), v) * B / 2 - inset), lerp(keel(t), up(t), v) + (inset if v == 0 else 0), z(t))
    for s in (1, -1):
        m.grid('hull', 'hull', [[(s * p[0], p[1], p[2]) for p in (pt(t, j / 5) for j in range(6))][::s] for t in ts], outward=False, angle=50)
        m.grid('inside', 'wood', [[(s * p[0], p[1], p[2]) for p in (pt(t, j / 5, 0.02) for j in range(6))][::-s] for t in ts], outward=False, angle=50)
        m.grid('hull', 'bottom', [[(0, keel(t), z(t)), (s * foot(t) * B / 2, keel(t), z(t))][::s] for t in ts], outward=False)
        m.tube('gunwale', 'wood dark', [(s * (pt(t, 1)[0] + 0.004), up(t), z(t)) for t in ts], 0.026, around=8)
        m.tube('gunwale', 'wood dark', [(s * foot(t) * B / 2, keel(t) + 0.02, z(t)) for t in ts], 0.018, around=6)
        g = [[(s * (p[0] + 0.011), p[1], p[2]) for p in (pt(t, v) for v in (0.70, 0.78, 0.86))][::s] for t in [0.01, *ts[1:-1], 0.98]]
        m.grid('paint band', 'accent', g, outward=False, angle=180)
        for i in range(12):
            t = 0.08 + i * 0.072
            m.tube('ribs', 'wood dark', [(s * p[0], p[1], p[2]) for p in (pt(t, v, 0.03) for v in (0.02, 0.5, 0.97))], 0.013, around=6)
        # Oarlocks.
        q = pt(0.47, 1)
        m.box('oarlocks', 'black', (s * (q[0] - 0.02), q[1] + 0.02, q[2]), (0.06, 0.05, 0.16), bevel=0.008)
        m.tube('oarlocks', 'metal', [(s * q[0] + 0.03 * math.cos(a), q[1] + 0.105 + 0.03 * math.sin(a), q[2]) for a in [lerp(-4.2, 1.1, i / 14) for i in range(15)]], 0.008, around=6)
    # The stem post, over the ends of the sides, with a cap on it over the ends of the gunwales.
    m.box('gunwale', 'wood dark', (0, (keel(1) + up(1)) / 2, z(1) + 0.001), (0.056, up(1) - keel(1) + 0.02, 0.05), bevel=0.006)
    m.box('gunwale', 'wood dark', (0, up(1) + 0.002, z(1) - 0.004), (0.104, 0.068, 0.076), bevel=0.01)
    w = wide(0) * B / 2
    m.raw('hull', 'hull', [(-foot(0) * B / 2, keel(0), z(0)), (foot(0) * B / 2, keel(0), z(0)), (w, up(0), z(0)), (-w, up(0), z(0)), (-foot(0) * B / 2, keel(0), z(0) + 0.025), (foot(0) * B / 2, keel(0), z(0) + 0.025), (w, up(0), z(0) + 0.025), (-w, up(0), z(0) + 0.025)], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    ease_in = lambda y, q: max(0.0, min(1.0, (y - keel(q / L + 0.5)) / (up(q / L + 0.5) - keel(q / L + 0.5))))
    ends = [lerp(0.003, 0.998, i / 39) for i in range(40)]
    fl = lambda x, q: max(0.045, keel(q / L + 0.5) + 0.03)
    m.slab('floor', 'wood', [(foot(t) * B / 2 + 0.03, z(t)) for t in ends] + [(-foot(t) * B / 2 - 0.03, z(t)) for t in ends[::-1]], lambda x, q: fl(x, q) - 0.012, fl, bevel=0)
    room = lambda q, y: lerp(foot(q / L + 0.5), wide(q / L + 0.5), ease_in(y, q)) * B / 2 - 0.018
    low = lambda q: keel(q / L + 0.5) + 0.015
    m.keep(['floor'], room, low)
    for i in range(9):
        m.box('floor', 'wood dark', (-0.40 + i * 0.10, 0.0500, 0.0), (0.006, 0.006, 3.0), bevel=0)
    # The rower's bench, and swivel seats fore and aft behind their knee braces.
    m.box('benches', 'wood dark', (0, 0.36, z(0.40)), (1.46, 0.045, 0.32), bevel=0.01)
    for s in (-1, 1):
        m.box('benches', 'wood dark', (s * 0.52, 0.20, z(0.40)), (0.04, 0.31, 0.28), bevel=0.008)
    m.cushion('benches', 'seat', (0, 0.41, z(0.40)), (0.42, 0.07, 0.30))
    for t, name in ((0.74, 'bow seat'), (0.17, 'stern seat')):
        w = lerp(foot(t), wide(t), 0.5) * B / 2
        m.box('benches', 'wood dark', (0, 0.33 if t > 0.5 else 0.36, z(t)), (2 * w, 0.04, 0.36), bevel=0.01)
        pedestal_seat(m, 0, 0.35 if t > 0.5 else 0.38, z(t), name, post=0.10)
    for t in (0.875,):
        w = lerp(foot(t), wide(t), 0.9) * B / 2
        m.box('benches', 'wood dark', (0, 0.74, z(t)), (2 * w, 0.035, 0.24), bevel=0.012)
    m.keep(['benches', 'ribs'], room, low)
    letter = [[[float(p[0] + 0.008), float(p[1]), float(p[2])] for p in (pt(lerp(0.64, 0.34, i / 24), lerp(0.34, 0.60, j / 4)) for i in range(25))] for j in range(5)]
    m.points = dict(length=L, beam=B, weight=180, maxHp=0, defaultHp=0, motors=0, transom=None, paddle='oars', oarlocks=[[float(pt(0.47, 1)[0]), float(up(0.47)) + 0.105, float(z(0.47))]], jack=False, motorSpread=0,
                    helm=dict(seat=[0, 0.455, z(0.40)], floor=0.05, wheel=None, stand=False), seats=[[0, 0.53, z(0.17)]],
                    spots=[dict(name='bow', at=[0, 0.05, z(0.63)], radius=0.2), dict(name='stern', at=[0, 0.05, z(0.28)], radius=0.2)], trolling=None, poles=[], screens=[], letter=letter, stow=[dict(at=[0.55, 0.40, z(0.30)], along=[0.05, 0.16, 1.0])], speed=2.2, planes=False)
    return m


BOATS = dict(bass=bass, jon=jon, deepv=deepv, center=center, pontoon=pontoon, kayak=kayak, canoe=canoe, drift=drift)
