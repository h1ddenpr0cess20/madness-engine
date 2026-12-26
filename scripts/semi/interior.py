"""Inside the tractor: the dashboard and its controls, the seats, the doors' linings, and the sleeper with its bunks and cabinets."""
import math

import numpy as np

from body import DOOR_LINE, TUNNEL, WINDOW, side
from shapes import ARC, BACK, CAB, SEAM, Z, cab_front, cab_side, width
from shop import TAU, Model, filled, finer, frame, inset, lerp, rect, rounded, unit
from engine import prism

FLOOR = 1.170
DRIVER = 0.53                   # how far left of the middle the driver sits
SEAT = (DRIVER, 1.665, Z(2.86)) # the middle of the driver's cushion, on top
WHEEL = np.array([DRIVER, 1.925, Z(2.455)])
WAY = unit((0, 0.80, -0.60))    # what the steering wheel turns about, toward the driver


def knob(m, part, mat, at, way, r=0.018, h=0.022, mark=True):
    m.turned(part, mat, [(r * 1.12, 0), (r * 1.12, h * 0.2), (r, h * 0.3), (r * 0.94, h * 0.92), (r * 0.8, h), (0.0, h * 1.02)], at, way, around=24)
    if mark:
        M = frame(at, way, (0, 1, 0))
        with m.within(M):
            m.box(part, 'dash mark', (0, h * 1.03, r * 0.55), (r * 0.12, h * 0.05, r * 0.6), 0.0)


def screw(m, part, at, way):
    m.turned(part, 'trim', [(0.006, 0), (0.0055, 0.002), (0.0, 0.0024)], at, way, around=10)


class Face:
    """A flat face of the dash to set things on: `at` its middle, facing `way`; x to the driver's right along it, y up it."""

    def __init__(self, m, at, way):
        self.m, self.way = m, unit(way)
        right = unit(np.cross(self.way, (0, 1, 0))) * -1
        self.right = right if right[0] < 0 else -right
        self.up = unit(np.cross(self.right, self.way))
        if self.up[1] < 0:
            self.up = -self.up
        self.at = np.array(at, float)

    def p(self, x, y, out=0.0):
        return self.at + self.right * x + self.up * y + self.way * out

    def box(self, part, mat, x, y, w, h, d=0.01, out=0.0, bevel=0.003, **kw):
        M = np.eye(4)
        M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = -self.right, self.up, self.way, self.p(x, y, out)
        if np.linalg.det(M[:3, :3]) < 0:
            M[:3, 0] *= -1
        with self.m.within(M):
            self.m.box(part, mat, (0, 0, d / 2), (w, h, d), bevel, **kw)

    def slab(self, part, mat, loop, d0, d1, bevel=0.003, **kw):
        n = len(loop)
        self.m.raw(part, mat, [self.p(x, y, d0) for x, y in loop] + [self.p(x, y, d1) for x, y in loop], prism(n), bevel=bevel, **kw)

    def vent(self, part, x, y, w, h, n=5):
        """An air vent: a frame, slats across it, and a tab in the middle."""
        self.slab(part, 'dash dark', rounded(rect(x - w / 2, x + w / 2, y - h / 2, y + h / 2), 0.012, 4), -0.0085, 0.002)
        for a, b, c, d in ((x, y + h / 2, w + 0.008, 0.008), (x, y - h / 2, w + 0.008, 0.008), (x - w / 2, y, 0.008, h), (x + w / 2, y, 0.008, h)):
            self.box(part, 'dash bright', a, b, c, d, 0.010, 0.0, 0.0025)
        for i in range(n):
            self.box(part, 'dash dark', x, y - h / 2 + (i + 0.5) * h / n, w - 0.008, 0.005, 0.010, 0.001, 0.001)
        self.box(part, 'dash bright', x, y, 0.010, 0.020, 0.013, 0.001, 0.002)

    def switches(self, part, x, y, cols, rows=1, w=0.030, h=0.044):
        for i in range(cols):
            for j in range(rows):
                a, b = x + (i - (cols - 1) / 2) * (w + 0.004), y + (j - (rows - 1) / 2) * (h + 0.005)
                self.box(part, 'dash dark', a, b, w, h, 0.010, 0.0, 0.003)
                self.box(part, 'dash dark', a, b + h * 0.2, w * 0.86, h * 0.48, 0.0135, 0.0, 0.003)
                self.box(part, 'dash mark', a, b - h * 0.26, w * 0.4, 0.0025, 0.0106, 0.0, 0.0)


def shell_across(m, part, mat, sections, **kw):
    """A skin over side profiles [(x, [(f, y)...])...], every profile of as many points."""
    rows = [[(x, y, Z(f)) for f, y in prof] for x, prof in sections]
    m.grid(part, mat, rows, closed=True, caps=True, **{'angle': 35, **kw})


def dash(m):
    # The pad: from under the windshield to a soft brow, down its face and tucked back to the knees; lower and further off toward the passenger.
    def prof(x):
        out = 0.018 * x ** 2 + 0.050 * max(0.0, (abs(x) - 0.78) / 0.205) ** 2
        lift = 0.030 * math.exp(-((x - DRIVER) / 0.27) ** 4)
        deep = 0.050 * math.exp(-((x - DRIVER) / 0.30) ** 4) - 0.03 * (1 / (1 + math.exp((x + 0.36) * 24)))
        near = 0.05 * max(0.0, (abs(x) - 0.62) / 0.4) ** 1.5
        return [(1.90 + out, 1.40), (1.90 + out, 2.030), (1.985, 2.045 + lift * 0.3), (2.085 + deep * 0.5, 2.052 + lift), (2.165 + deep + near, 2.040 + lift), (2.195 + deep + near, 2.015 + lift), (2.190 + deep + near, 1.990 + lift), (2.170 + deep * 0.4 + near, 1.965), (2.215 + near, 1.760), (2.205 + near, 1.640), (2.13, 1.540), (2.02, 1.470)]
    xs = np.linspace(-0.985, 0.985, 46)
    shell_across(m, 'dash', 'dash', [(x, prof(x)) for x in xs], bevel=0.0, angle=60)
    # Defroster slots under the glass.
    for x in (-0.62, -0.22, 0.22, 0.62):
        m.box('dash', 'dash dark', (x, 2.043, Z(1.955)), (0.32, 0.010, 0.030), 0.004)
        for i in range(12):
            m.box('dash', 'dash', (x - 0.145 + i * 0.0264, 2.047, Z(1.955)), (0.005, 0.008, 0.030), 0.0)
    # From the glass back to the pad.
    near = lambda x, y, d: CAB.at(np.array([cab_front(x, y)[0]]), np.array([y]))[0] + (0, 0, -d)
    m.grid('dash', 'dash dark', [[near(x, 2.115, 0.035), near(x, 2.075, 0.045), (x, 2.036, near(x, 2.05, 0.10)[2]), (x, 2.030, Z(1.96))] for x in np.linspace(-0.93, 0.93, 30)], outward=False)
    m.grid('dash', 'dash dark', [[near(x, 2.115, 0.035), near(x, 2.075, 0.045), (x, 2.036, near(x, 2.05, 0.10)[2]), (x, 2.030, Z(1.96))][::-1] for x in np.linspace(-0.93, 0.93, 30)], outward=False)
    cluster(m)
    center(m)
    passenger(m)
    column(m)
    # The cover over the back of the engine, and carpet up to it.
    w = TUNNEL[0] + 0.035
    m.side('engine cover inside', 'dash', [(Z(1.875), FLOOR), (Z(1.875), 1.74), (Z(2.20), 1.74), (Z(2.31), 1.60), (Z(2.36), 1.42), (Z(2.42), FLOOR)], -w, w, bevel=0.03, segments=3)


def cluster(m):
    """What the driver looks at, through the wheel."""
    f = Face(m, (DRIVER, 1.885, Z(2.232)), (0, 0.30, -1))
    f.slab('instruments', 'dash dark', rounded(rect(-0.235, 0.235, -0.085, 0.118), 0.03, 6), -0.03, 0.004)
    with m.only(screens='digital'):
        f.slab('instruments', 'black gloss', rounded(rect(-0.205, 0.205, -0.066, 0.100), 0.014, 4), 0.003, 0.010)
        m.points['cluster screen'] = [f.p(x, y, 0.0112) for x, y in ((-0.190, -0.050), (0.190, -0.050), (0.190, 0.086), (-0.190, 0.086))]
    with m.only(screens='gauges'):
        dials = []
        for name, x, y, r in (('tach', -0.140, 0.022, 0.066), ('speed', 0.140, 0.022, 0.066)):
            m.turned('dials', 'chrome', [(r + 0.005, 0.0), (r + 0.006, 0.010), (r + 0.001, 0.013), (r - 0.002, 0.003)], f.p(x, y, 0.002), f.way, around=48)
            m.turned('dials', 'dial', [(r, 0.001), (r, 0.0045), (0.0, 0.0046)], f.p(x, y, 0.002), f.way, around=48)
            for i in range(31):
                a = math.radians(225 - 270 * i / 30)
                big = i % 5 == 0
                l = 0.012 if big else 0.006
                M = np.eye(4)
                d = f.right * math.cos(a) + f.up * math.sin(a)
                M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = np.cross(d, f.way), d, f.way, f.p(x, y, 0.0068) + d * (r - 0.004 - l / 2)
                with m.within(M):
                    m.box('dials', 'dash mark', (0, 0, 0), (0.0022 if big else 0.0011, l, 0.0006), 0.0)
            with m.on(f'{name} needle'):
                d = f.right * math.cos(math.radians(225)) + f.up * math.sin(math.radians(225))
                q = np.cross(f.way, d)
                c = f.p(x, y, 0.0095)
                m.raw('needles', 'needle', [c - d * 0.014 - q * 0.0022, c - d * 0.014 + q * 0.0022, c + d * (r - 0.012) + q * 0.0006, c + d * (r - 0.012) - q * 0.0006, *[p + f.way * 0.0016 for p in (c - d * 0.014 - q * 0.0022, c - d * 0.014 + q * 0.0022, c + d * (r - 0.012) + q * 0.0006, c + d * (r - 0.012) - q * 0.0006)]], prism(4))
                m.turned('needles', 'black gloss', [(0.009, 0), (0.008, 0.004), (0.0, 0.005)], c, f.way, around=18)
            dials.append(dict(name=name, at=f.p(x, y, 0.0095), way=f.way))
        m.points['needles'] = dials
        for i, (x, y) in enumerate(((-0.052, 0.076), (-0.052, 0.032), (-0.052, -0.012), (0.052, 0.076), (0.052, 0.032), (0.052, -0.012))):
            m.turned('dials', 'chrome', [(0.0195, 0), (0.020, 0.008), (0.0175, 0.009), (0.0165, 0.004)], f.p(x, y, 0.002), f.way, around=26)
            m.turned('dials', 'dial', [(0.017, 0.001), (0.017, 0.0047), (0.0, 0.0048)], f.p(x, y, 0.002), f.way, around=26)
            f.box('dials', 'needle', x - 0.004, y + 0.004, 0.0014, 0.017, 0.0065, 0.0, 0.0, turn=(0, 0, 0.7 + 0.2 * i))
        f.slab('instruments', 'black gloss', rounded(rect(-0.030, 0.030, -0.030, 0.095), 0.006, 3), 0.002, 0.007)
        m.points['info screen'] = [f.p(x, y, 0.0080) for x, y in ((-0.026, -0.025), (0.026, -0.025), (0.026, 0.090), (-0.026, 0.090))]
    # Switches and a vent either side of the wheel, on the face below the brow.
    g = Face(m, (0.862, 1.845, Z(2.222)), (-0.14, 0.12, -1))
    g.vent('vents', 0, 0.050, 0.130, 0.085)
    g.switches('switches', 0, -0.045, 4)
    h = Face(m, (DRIVER, 1.722, Z(2.212)), (0, -0.06, -1))
    knob(m, 'switches', 'dash dark', h.p(-0.235, 0.0, 0.004), h.way, 0.020)
    m.points.setdefault('lamps', []).append(h.p(-0.235, 0.0))


def center(m):
    """The panel in the middle, turned toward the driver: screen, radio, air conditioning, brake valves and rows of switches."""
    # Its body, from the brow down to the floor.
    left, right = 0.235, -0.335

    def prof(x):
        t = (x - right) / (left - right)
        k = 0.090 * (1 - t) + 0.0 * t
        return [(1.98, 1.30), (1.98, 2.045), (2.15 + k * 0.5, 2.062), (2.215 + k, 2.050), (2.240 + k, 2.025), (2.330 + k, 1.700), (2.350 + k, 1.480), (2.340 + k, 1.330), (2.24 + k, 1.240)]
    xs = np.linspace(right, left, 14)
    shell_across(m, 'center panel', 'dash', [(x, prof(x)) for x in xs], bevel=0.008, angle=40)
    mid = (left + right) / 2
    a, b = prof(left), prof(right)
    A, B = np.array([left, 2.025, Z(a[4][0])]), np.array([right, 2.025, Z(b[4][0])])
    C, D = np.array([left, 1.700, Z(a[5][0])]), np.array([right, 1.700, Z(b[5][0])])
    way = unit(np.cross(A - B, C - A))
    way = way if way[2] < 0 else -way
    f = Face(m, (A + B + C + D) / 4 + way * 0.001, way)
    w = float(np.linalg.norm(A - B)) / 2 - 0.022
    f.slab('center face', 'accent', rounded(rect(-w, w, -0.156, 0.150), 0.02, 5), -0.01, 0.005)
    f.slab('center face', 'dash bright', rounded(rect(-w - 0.005, w + 0.005, -0.161, 0.155), 0.024, 5), -0.012, 0.0025)
    # Vents over the screen, the screen, its knobs.
    f.vent('vents', -0.135, 0.108, 0.215, 0.066, 4)
    f.vent('vents', 0.135, 0.108, 0.215, 0.066, 4)
    f.slab('center screen', 'black gloss', rounded(rect(-0.235, 0.050, -0.092, 0.060), 0.012, 4), 0.004, 0.018)
    m.points['center screen'] = [f.p(x, y, 0.0192) for x, y in ((-0.222, -0.080), (0.037, -0.080), (0.037, 0.048), (-0.222, 0.048))]
    # The brake valves: yellow and square for the tractor, red and eight-sided for the trailer; and the trailer's brake lever.
    for x, mat, n, r in ((0.095, 'yellow', 4, 0.030), (0.180, 'valve red', 8, 0.026)):
        at = f.p(x, -0.040, 0.004)
        m.turned('brake valves', 'dash dark', [(0.022, 0), (0.020, 0.008), (0.008, 0.010), (0.008, 0.032)], at, f.way, around=20)
        M = frame(at + f.way * 0.030, f.way, f.up)
        with m.within(M):
            turn = 0 if n == 4 else TAU / 16
            loop = rounded([(r * 1.12 * math.cos(turn + i / n * TAU), r * 1.12 * math.sin(turn + i / n * TAU)) for i in range(n)], 0.007 if n == 4 else 0.003, 3)
            m.slab('brake valves', mat, loop, 0, 0.016, bevel=0.004)
            m.slab('brake valves', 'dash mark', [(p[0] * 0.5, p[1] * 0.16) for p in loop], 0.0155, 0.0166, bevel=0.0)
    m.box('brake valves', 'dash dark', f.p(0.200, 0.040, 0.010), (0.045, 0.055, 0.02), 0.006)
    m.tube('brake valves', 'dash dark', [f.p(0.200, 0.040, 0.010), f.p(0.200, 0.050, 0.050), f.p(0.200, 0.038, 0.085)], [0.008, 0.007, 0.010], around=10, smooth_path=8)
    f.switches('switches', 0.140, -0.118, 7, 1, 0.027, 0.040)
    f.switches('switches', -0.140, -0.124, 7, 1, 0.027, 0.036)
    # Below: three knobs for the air, a tray, a socket and cup holders.
    E1, F1 = np.array([left, 1.480, Z(a[6][0])]), np.array([right, 1.480, Z(b[6][0])])
    way = unit(np.cross(C - D, E1 - C))
    way = way if way[2] < 0 else -way
    g = Face(m, (C + D + E1 + F1) / 4 + way * 0.001, way)
    g.slab('climate panel', 'dash dark', rounded(rect(-0.215, 0.215, 0.012, 0.092), 0.02, 5), -0.006, 0.005)
    for x in (-0.150, 0.0, 0.150):
        m.turned('climate panel', 'dash bright', [(0.034, 0), (0.034, 0.004), (0.030, 0.005)], g.p(x, 0.052, 0.004), g.way, around=30)
        knob(m, 'climate panel', 'dash dark', g.p(x, 0.052, 0.005), g.way, 0.027, 0.026)
        for i in range(9):
            q = math.radians(210 - 240 * i / 8)
            g.box('climate panel', 'dash mark' if x or i > 4 else 'blue', x + 0.036 * math.cos(q), 0.052 + 0.036 * math.sin(q), 0.003, 0.003, 0.0062, 0.0, 0.0)
    g.slab('center tray', 'dash dark', rounded(rect(-0.215, 0.06, -0.092, -0.008), 0.016, 5), -0.004, 0.004)
    g.slab('center tray', 'pipe bore', rounded(rect(-0.200, 0.045, -0.080, -0.022), 0.012, 4), 0.003, 0.0048)
    for x in (0.115, 0.180):
        m.turned('center tray', 'dash dark', [(0.021, 0), (0.021, 0.006), (0.017, 0.012), (0.0, 0.013)], g.p(x, -0.050, 0.0), g.way, around=20)
    m.box('cup holders', 'dash dark', (mid, 1.352, Z(2.462)), (0.30, 0.030, 0.13), 0.012)
    for x in (-0.07, 0.07):
        m.turned('cup holders', 'dash dark', [(0.046, 0), (0.047, 0.012), (0.041, 0.013), (0.040, 0.002), (0.0, 0.002)], (mid + x, 1.362, Z(2.470)), (0, 1, 0), around=28)
    m.turned('coffee', 'cup', [(0.028, 0), (0.030, 0.004), (0.038, 0.100), (0.0, 0.100)], (mid + 0.07, 1.366, Z(2.470)), (0, 1, 0), around=28)
    m.turned('coffee', 'dash dark', [(0.040, 0.098), (0.041, 0.106), (0.036, 0.112), (0.0, 0.113)], (mid + 0.07, 1.366, Z(2.470)), (0, 1, 0), around=28)


def passenger(m):
    f = Face(m, (-0.665, 1.860, Z(2.215)), (0.0, 0.18, -1))
    f.slab('passenger dash', 'accent', rounded(rect(-0.26, 0.27, 0.018, 0.090), 0.02, 5), -0.02, 0.006)
    f.vent('vents', 0.195, 0.054, 0.115, 0.052, 3)
    f.slab('passenger dash', 'dash', rounded(rect(-0.26, 0.27, -0.200, 0.004), 0.025, 5), -0.03, 0.006, bevel=0.006)
    f.box('passenger dash', 'dash bright', 0.0, -0.030, 0.11, 0.022, 0.008, 0.006, 0.004)
    m.points['dash name'] = [[f.p(x, y, 0.0076) for x in np.linspace(-0.22, 0.10, 5)] for y in (0.036, 0.072)]
    m.tube('passenger dash', 'dash dark', [f.p(-0.10, -0.075, 0.0), f.p(-0.095, -0.08, 0.035), f.p(0.095, -0.08, 0.035), f.p(0.10, -0.075, 0.0)], 0.012, around=10, smooth_path=20)


def column(m):
    """The steering column, its stalks and shroud, the wheel, and the pedals."""
    c = WHEEL
    foot = np.array([DRIVER, 1.42, Z(2.12)])
    m.tube('steering column', 'dash dark', [c - WAY * 0.050, c - WAY * 0.12, c - WAY * 0.24 + (0, -0.01, 0), (DRIVER, 1.63, Z(2.20)), foot], [0.050, 0.060, 0.062, 0.055, 0.035], around=24, smooth_path=20, angle=60)
    m.turned('steering column', 'dash dark', [(0.056, -0.055), (0.062, -0.045), (0.056, -0.032)], c - WAY * 0.02, WAY, around=30)
    # Right, the shifter: a stout stalk with a turning end and a rocker for the engine brake. Left, lamps and wipers.
    r = np.array([-1.0, 0, 0])
    m.tube('stalks', 'dash dark', [c - WAY * 0.085 + r * 0.04, c - WAY * 0.080 + r * 0.10, c - WAY * 0.062 + r * 0.185], [0.011, 0.011, 0.015], around=12, smooth_path=8)
    m.turned('stalks', 'dash dark', [(0.0145, 0), (0.0165, 0.004), (0.0165, 0.034), (0.013, 0.040), (0.0, 0.041)], c - WAY * 0.061 + r * 0.186, r + WAY * 0.2, around=18)
    m.box('stalks', 'dash mark', c - WAY * 0.044 + r * 0.206, (0.012, 0.0012, 0.002), 0.0)
    m.tube('stalks', 'dash dark', [c - WAY * 0.085 - r * 0.04, c - WAY * 0.080 - r * 0.10, c - WAY * 0.066 - r * 0.19], [0.010, 0.009, 0.012], around=12, smooth_path=8)
    with m.on('steering wheel'):
        M = frame(c, WAY, (0, 1, 0))
        with m.within(M):
            R = 0.228
            rim = [(R * math.cos(i / 72 * TAU), 0.0, R * math.sin(i / 72 * TAU)) for i in range(72)]
            m.tube('steering wheel', 'wheel leather', rim, 0.0165, around=14, closed=True)
            for a, w in ((0, 1), (180, 1), (270 - 24, 0.6), (270 + 24, 0.6)):
                q = math.radians(a)
                d = np.array([math.cos(q), 0, math.sin(q)])
                e = np.array([-math.sin(q), 0, math.cos(q)])
                rows = []
                for t, wide, high, thick in ((0.05, 0.050 * w, -0.012, 0.018), (0.11, 0.040 * w, -0.014, 0.014), (0.17, 0.028 * w, -0.008, 0.011), (0.222, 0.024 * w, 0.0, 0.010)):
                    p = d * t + np.array([0, high, 0])
                    rows.append([p - e * wide - (0, thick / 2, 0), p + e * wide - (0, thick / 2, 0), p + e * wide + (0, thick / 2, 0), p - e * wide + (0, thick / 2, 0)])
                m.grid('steering wheel', 'dash bright' if w < 1 else 'dash dark', rows, closed=True, caps=True, bevel=0.004, angle=40)
            pad = rounded([(-0.092, 0.050), (0.092, 0.050), (0.098, 0.0), (0.070, -0.070), (-0.070, -0.070), (-0.098, 0.0)], 0.028, 6)
            m.slab('steering wheel', 'dash', pad, -0.034, 0.012, bevel=0.010, segments=3)
            m.lathe('steering wheel', 'chrome', [(0.030, 0.010), (0.030, 0.0145), (0.027, 0.0155), (0.0, 0.0155)], around=32, squash=(1.0, 0.62))
            for s in (1, -1):
                m.slab('steering wheel', 'dash dark', rounded(rect(s * 0.133 - 0.026, s * 0.133 + 0.026, -0.022, 0.026), 0.008, 4), -0.012, 0.0005, bevel=0.003)
                for i in range(2):
                    for j in range(3):
                        m.box('steering wheel', 'dash mark' if (i + j) % 3 == 0 else 'trim dark', (s * 0.133 - 0.011 + i * 0.022, 0.001, -0.012 + j * 0.014), (0.015, 0.003, 0.009), 0.001)
    m.points['wheel'] = dict(at=WHEEL, way=WAY, radius=0.228)
    # Pedals: the brake hung from above, the throttle standing on the floor; a rest for the left foot.
    with m.on('brake pedal'):
        m.box('pedals', 'rubber', (DRIVER - 0.03, 1.330, Z(2.150)), (0.105, 0.085, 0.022), 0.006, turn=(0.55, 0, 0))
        m.tube('pedals', 'black', [(DRIVER - 0.03, 1.335, Z(2.13)), (DRIVER - 0.03, 1.42, Z(2.05)), (DRIVER - 0.03, 1.55, Z(2.00))], 0.012, around=8, smooth_path=8)
    with m.on('throttle pedal'):
        m.box('pedals', 'rubber', (DRIVER - 0.17, 1.265, Z(2.140)), (0.075, 0.235, 0.018), 0.006, turn=(0.72, 0, 0))
        m.box('pedals', 'black', (DRIVER - 0.17, 1.185, Z(2.215)), (0.085, 0.025, 0.05), 0.006)
        for i in range(6):
            m.box('pedals', 'black', (DRIVER - 0.17, 1.265 + (i - 2.5) * 0.028 + 0.0066, Z(2.140) + (i - 2.5) * 0.0245 - 0.0075), (0.062, 0.008, 0.008), 0.002, turn=(0.72, 0, 0))
    m.box('pedals', 'rubber', (DRIVER + 0.24, 1.255, Z(2.090)), (0.13, 0.20, 0.015), 0.006, turn=(0.70, 0, 0))
    # Where a sole lies on each: a point of its face, how far that leans ahead of upright, and what it turns about.
    face = lambda at, lean, off, hinge=None: dict(at=tuple(np.array(at) + np.array((0, math.sin(lean), -math.cos(lean))) * off), lean=lean, **(dict(hinge=hinge) if hinge else {}))
    m.points['pedals'] = dict(brake=face((DRIVER - 0.03, 1.330, Z(2.150)), 0.55, 0.012, (DRIVER - 0.03, 1.55, Z(2.00))), throttle=face((DRIVER - 0.17, 1.265, Z(2.140)), 0.72, 0.014, (DRIVER - 0.17, 1.180, Z(2.225))), rest=face((DRIVER + 0.24, 1.255, Z(2.090)), 0.70, 0.009))


def seat(m, side, x, turned=0.0):
    """An air-ride seat: its scissor base in a bellows, bolstered cushion and back, headrest, two arms and a belt."""
    M = np.eye(4)
    c, s = math.cos(turned), math.sin(turned)
    M[:3, :3] = [[c, 0, s], [0, 1, 0], [-s, 0, c]]
    M[:3, 3] = (x, 0, SEAT[2])
    f = FLOOR
    with m.within(M):
        m.box('seat bases', 'black', (0, f + 0.03, 0), (0.42, 0.05, 0.44), 0.012)
        # (The bellows stretches, and all above it slides and rises, to fit whoever sits there.)
        with m.on(f'{side} bellows'):
            rows = []
            for i in range(13):
                w = 0.185 + (0.018 if i % 2 else 0.0)
                y = f + 0.055 + i * 0.0175
                rows.append([(px, y, pz) for px, pz in rounded([(-w, -w - 0.01), (w, -w - 0.01), (w, w + 0.01), (-w, w + 0.01)], 0.05, 4)])
            m.grid('seat bases', 'rubber', rows, closed=True, caps=True, angle=70)
        with m.on(f'{side} seat'):
            m.box('seat bases', 'black', (0, f + 0.300, 0.0), (0.46, 0.065, 0.47), 0.02, segments=3)
            for q in (-0.12, -0.04, 0.05):
                m.box('seat bases', 'dash dark', (0.236, f + 0.30, q), (0.015, 0.035, 0.05), 0.005)
            top = SEAT[1]
            m.cushion('seats', 'seat', (0, top - 0.070, 0.02), (0.33, 0.13, 0.52), puff=0.12)
            for q in (1, -1):
                m.cushion('seats', 'seat side', (q * 0.205, top - 0.058, 0.02), (0.12, 0.155, 0.51), turn=(0, 0, q * 0.16), puff=0.10)
            m.cushion('seats', 'seat side', (0, top - 0.075, 0.262), (0.46, 0.12, 0.09), puff=0.05)
            lean = np.eye(4)
            a = 0.20
            lean[:3, :3] = [[1, 0, 0], [0, math.cos(a), math.sin(a)], [0, -math.sin(a), math.cos(a)]]
            lean[:3, 3] = (0, top - 0.02, -0.235)
            with m.within(lean):
                m.box('seat backs', 'black', (0, 0.33, -0.065), (0.40, 0.64, 0.035), 0.016, segments=3)
                for y0, y1 in ((0.03, 0.24), (0.245, 0.43), (0.435, 0.60)):
                    m.cushion('seats', 'seat', (0, (y0 + y1) / 2, 0.0), (0.31, y1 - y0, 0.125), puff=0.02)
                for q in (1, -1):
                    m.cushion('seats', 'seat side', (q * 0.200, 0.29, 0.012), (0.115, 0.55, 0.155), turn=(0, -q * 0.22, 0), puff=0.02)
                m.cushion('seats', 'seat side', (0, 0.665, 0.0), (0.38, 0.13, 0.13), puff=0.02)
                m.cushion('seats', 'seat side', (0, 0.810, 0.004), (0.29, 0.18, 0.115), puff=0.02)
                for q in (0.07, -0.07):
                    m.rod('seat backs', 'trim', (q, 0.66, -0.02), (q, 0.78, -0.02), 0.007, around=8)
                for q in (1, -1):
                    m.cushion('seat arms', 'seat side', (q * 0.300, 0.215, 0.185), (0.075, 0.060, 0.36), turn=(a, 0, 0), puff=0.05)
                    m.turned('seat arms', 'black', [(0.034, -0.02), (0.034, 0.02)], (q * 0.262, 0.19, 0.03), (1, 0, 0), around=20)
            # The belt: from its reel over the shoulder to the buckle.
            m.box('belts', 'black', (0.245, top - 0.11, -0.17), (0.03, 0.10, 0.045), 0.008)
            m.box('belts', 'red', (0.245, top - 0.058, -0.165), (0.024, 0.018, 0.030), 0.004)


def liners(m):
    """The doors' linings, on their doors."""
    for s in m.sides(('door left', 'door right')):
        inner(m, side(DOOR_LINE, 0.05, True), side(WINDOW, 0.04, True))
        card(m)


def inner(m, outline, window):
    """The inside skin of a door, turned to look in."""
    a, h = finer(inset(outline, 0.010), 0.05), finer(inset(window, -0.004), 0.05)
    UV, T, _ = filled(a, [h], 0.05)
    N = CAB.normal(UV[:, 0], UV[:, 1])
    P = CAB.at(UV[:, 0], UV[:, 1]) - N * 0.047
    x = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    if float((x * N[T[:, 0]]).sum()) > 0:
        T = T[:, ::-1]
    m.mesh('door linings', 'lining', P, -N, T)


def card(m):
    """What the hand finds on a door: its card, armrest, switches, pocket, latch and speaker."""
    at = lambda f, y, d: CAB.at(np.array([cab_side(f, y)[0]]), np.array([y]))[0] - CAB.normal(np.array([cab_side(f, y)[0]]), np.array([y]))[0] * d
    rows = [[at(f, y, 0.066) for f in np.linspace(2.085, 2.955, 12)] for y in np.linspace(1.165, 1.935, 10)]
    edge = [[at(f, y, 0.045) for f in np.linspace(2.075, 2.965, 12)] for y in np.linspace(1.155, 1.945, 10)]
    sheet = [*rows]
    ring = lambda G: G[0] + [r[-1] for r in G[1:]] + G[-1][-2::-1] + [r[0] for r in G[-2:0:-1]]
    m.grid('door cards', 'dash', sheet, smooth=True, outward=False)
    m.grid('door cards', 'dash', [r[::-1] for r in sheet], smooth=True, outward=False)
    m.grid('door cards', 'dash', [ring(edge), ring(rows)], closed=True, outward=False)
    m.grid('door cards', 'dash', [ring(rows), ring(edge)], closed=True, outward=False)
    sunk = iter(range(1, 20))      # (Each is let in a little further than the last.)

    def f(f0, y0, w, h, d, mat, bevel=0.006):
        k = 0.001 * next(sunk)
        m.box('door cards', mat, at(f0, y0, 0.066 + (d - k) / 2), (d + k, h, w), bevel, segments=3)

    f(2.52, 1.855, 0.80, 0.085, 0.014, 'accent')
    f(2.56, 1.650, 0.62, 0.075, 0.085, 'dash', bevel=0.022)
    f(2.62, 1.694, 0.40, 0.020, 0.070, 'seat side', bevel=0.008)
    f(2.36, 1.693, 0.13, 0.012, 0.055, 'dash dark')
    for i in range(3):
        f(2.325 + i * 0.034, 1.700, 0.022, 0.010, 0.030, 'dash bright', bevel=0.002)
    f(2.55, 1.300, 0.74, 0.190, 0.055, 'dash', bevel=0.02)
    f(2.55, 1.400, 0.70, 0.020, 0.040, 'pipe bore', bevel=0.004)
    m.tube('door cards', 'dash bright', [at(2.215, 1.775, 0.066), at(2.225, 1.775, 0.090), at(2.31, 1.775, 0.092), at(2.32, 1.775, 0.066)], 0.007, around=8, smooth_path=12)
    p = at(2.86, 1.52, 0.066)
    m.turned('door cards', 'dash dark', [(0.078, -0.012), (0.078, 0.008), (0.066, 0.011), (0.0, 0.004)], p, (-1, 0, 0), around=30)


def rim(m):
    """The strip that covers where the roof's lining meets the walls'."""
    u = float(cab_side(BACK - 0.05, SEAM - 0.04)[0])
    U = np.linspace(-u, u, 90)
    rows = [CAB.at(U, np.full(90, v)) - CAB.normal(U, np.full(90, v)) * d for v, d in ((SEAM - 0.045, 0.049), (SEAM - 0.040, 0.060), (SEAM + 0.028, 0.066), (SEAM + 0.034, 0.052))]
    m.grid('headliner rim', 'lining', [list(map(tuple, r)) for r in rows], outward=False)
    m.grid('headliner rim', 'lining', [list(map(tuple, r))[::-1] for r in rows], outward=False)


def cabin(m):
    """Floor, pillars, the shelf over the windshield, visors, and what holds the seats."""
    w = 1.02
    m.slab('floor', 'floor mat', [(-w, Z(3.05)), (-w, Z(1.90)), (-0.46, Z(1.90)), (-0.46, Z(2.36)), (0.46, Z(2.36)), (0.46, Z(1.90)), (w, Z(1.90)), (w, Z(3.05)), (1.15, Z(3.30)), (1.15, Z(BACK - 0.03)), (-1.15, Z(BACK - 0.03)), (-1.15, Z(3.30))], FLOOR - 0.045, FLOOR, bevel=0.006)
    for i in range(14):
        m.box('floor', 'floor mat', (0, FLOOR + 0.002, Z(2.50 + i * 0.05)), (0.42, 0.005, 0.016), 0.001)
    # The sills of the doors, dressed in bright metal.
    for s in m.sides():
        m.box('sills inside', 'trim', (1.015, FLOOR + 0.004, Z(2.52)), (0.06, 0.010, 0.84), 0.003)
        p = [CAB.at(np.array([cab_side(f, y)[0]]), np.array([y]))[0] + (-0.085, 0, -0.03) for f, y in ((2.18, 2.13), (2.30, 2.34), (2.42, 2.55))]
        m.tube('grab handles', 'dash dark', [p[0] + (0.035, -0.03, 0.02), *p, p[2] + (0.035, 0.03, -0.02)], 0.013, around=10, smooth_path=20)
        q = [(0.955, 1.75, Z(3.06)), (0.930, 1.79, Z(3.07)), (0.930, 2.18, Z(3.07)), (0.955, 2.22, Z(3.06))]
        m.tube('grab handles', 'dash dark', q, 0.013, around=10, smooth_path=20)
        # Behind each door the wall comes in to the seat's belt.
        m.box('belts', 'dash dark', (0.965, 2.33, Z(3.075)), (0.03, 0.10, 0.05), 0.008)
        m.raw('belts', 'belt', [(0.950, 2.33, Z(3.05)), (0.950, 2.33, Z(3.10)), (0.950, 1.30, Z(3.05)), (0.950, 1.30, Z(3.10)), (0.948, 2.33, Z(3.05)), (0.948, 2.33, Z(3.10)), (0.948, 1.30, Z(3.05)), (0.948, 1.30, Z(3.10))], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 2, 6, 4), (1, 5, 7, 3), (0, 4, 5, 1), (2, 3, 7, 6)])
        # Sun visors, folded up under the shelf.
        u = [CAB.at(np.array([cab_front(x, 2.70)[0]]), np.array([2.70]))[0] + (0, 0.02, -0.085) for x in (0.12, 0.80)]
        back, thick = np.array((0, 0.03, -0.15)), np.array((0, 0.016, 0))
        flap = [u[0], u[1], u[1] + back, u[0] + back]
        m.raw('sun visors', 'lining', flap + [p + thick for p in flap], prism(4), bevel=0.006, segments=2)
    shelf(m)
    rim(m)


def shelf(m):
    """The console over the windshield: open cubbies, two doors, the CB radio, and lamps."""
    def prof(x):
        q = 0.16 * (abs(x) / 0.9) ** 2.4
        return [(2.385 + q, 2.800), (2.875, 2.775), (2.920, 2.800), (2.920, 2.835), (2.50 + q, 2.850), (2.42 + q, 2.850)]
    shell_across(m, 'overhead', 'lining', [(x, prof(x)) for x in np.linspace(-0.93, 0.93, 25)], angle=40)
    # (Drawn in and back from where the roof comes down.)
    fit = np.diag([0.92, 0.84, 1.0, 1.0])
    fit[:3, 3] = (0, 2.848 * 0.16, -0.075)
    with m.within(fit):
        top, y0, y1, f0 = 3.13, 2.848, 3.12, 2.80
        m.box('overhead', 'lining', (0, top, Z(2.70)), (1.72, 0.025, 0.24), 0.006)
        for x in (-0.86, -0.50, -0.17, 0.17, 0.50, 0.86):
            m.box('overhead', 'lining', (x, (y0 + y1) / 2, Z(2.70)), (0.024, y1 - y0, 0.24), 0.005)
        m.box('overhead', 'dash dark', (0, (y0 + y1) / 2, Z(2.60)), (1.71, y1 - y0 - 0.01, 0.012), 0.0)
        for s in m.sides():
            m.box('overhead doors', 'accent', (0.68, (y0 + y1) / 2, Z(f0 + 0.022)), (0.328, y1 - y0 - 0.012, 0.018), 0.008, segments=3)
            m.box('overhead doors', 'dash bright', (0.68, y0 + 0.035, Z(f0 + 0.034)), (0.09, 0.016, 0.012), 0.004)
            for i in range(6):
                m.box('overhead net', 'dash dark', (0.335, y0 + 0.02 + i * 0.022, Z(f0 + 0.012)), (0.31, 0.003, 0.003), 0.0)
            for i in range(13):
                m.box('overhead net', 'dash dark', (0.19 + i * 0.0242, y0 + 0.075, Z(f0 + 0.012)), (0.003, 0.115, 0.003), 0.0)
            m.box('cab lamps', 'cab lamp', (0.42, 2.784, Z(2.72)), (0.11, 0.014, 0.07), 0.005)
        c = (0, 2.915, Z(2.735))
        m.box('cb radio', 'dash dark', c, (0.19, 0.055, 0.17), 0.006)
        m.box('cb radio', 'black gloss', (-0.02, 2.920, Z(2.8215)), (0.075, 0.028, 0.004), 0.001)
        m.box('cb radio', 'screen green', (-0.02, 2.920, Z(2.8240)), (0.055, 0.016, 0.002), 0.0)
        for x in (0.045, 0.072):
            knob(m, 'cb radio', 'trim', (x, 2.915, Z(2.820)), (0, 0, -1), 0.009, 0.014, False)
        m.box('cb radio', 'dash dark', (-0.105, 2.880, Z(2.845)), (0.055, 0.075, 0.032), 0.01, segments=3)
        m.coil('cb radio', 'dash dark', (-0.105, 2.845, Z(2.850)), (0.02, 2.775, Z(2.852)), 0.008, 0.0022, 12, around=5, per=8)


def sleeper(m):
    """Behind the seats: the bunk, one that folds down over it, cabinets both sides with a refrigerator, microwave and television, and curtains."""
    zf, zb = Z(3.78), Z(BACK - 0.06)
    mid, deep = (zf + zb) / 2, zf - zb
    # The lower bunk: a box of drawers, its mattress, blanket and pillows.
    y = 1.575
    m.box('bunk', 'cabinet', (0, (FLOOR + y) / 2, mid), (2.28, y - FLOOR, deep), 0.008)
    for x in (-0.56, 0.0, 0.56):
        m.box('bunk', 'accent', (x, 1.375, zf + 0.008), (0.50, 0.27, 0.018), 0.008, segments=3)
        m.box('bunk', 'dash bright', (x, 1.465, zf + 0.021), (0.12, 0.016, 0.014), 0.005)
    m.cushion('mattress', 'mattress', (0, y + 0.085, mid), (2.20, 0.17, deep - 0.02), puff=0.10)
    m.cushion('bedding', 'blanket', (-0.24, y + 0.105, mid), (1.60, 0.165, deep + 0.005), puff=0.10)
    m.cushion('bedding', 'pillow', (0.86, y + 0.235, mid - 0.02), (0.40, 0.12, 0.62), turn=(0, 0, 0.16), puff=0.30)
    # The upper one, down over it, or folded up against the back wall.
    yu = 2.62
    with m.only(upper='down'):
        m.box('upper bunk', 'cabinet', (0, yu, mid - 0.02), (2.16, 0.05, deep - 0.18), 0.015, segments=3)
        m.cushion('upper bunk', 'mattress', (0, yu + 0.085, mid - 0.02), (2.08, 0.12, deep - 0.22), puff=0.10)
        for s in m.sides():
            m.raw('upper bunk', 'belt', [(0.98, yu + 0.02, zf - 0.20), (0.98, yu + 0.02, zf - 0.24), (0.98, 3.35, zb + 0.24), (0.98, 3.35, zb + 0.20), (0.976, yu + 0.02, zf - 0.20), (0.976, yu + 0.02, zf - 0.24), (0.976, 3.35, zb + 0.24), (0.976, 3.35, zb + 0.20)], prism(4))
        for x in (0.40, 0.66):
            m.rod('ladder', 'trim', (x, FLOOR, zf + 0.20), (x, yu + 0.12, zf - 0.12), 0.013, around=10)
        for i in range(5):
            t = (i + 0.7) / 5.6
            m.rod('ladder', 'trim', (0.40, lerp(FLOOR, yu + 0.12, t), lerp(zf + 0.20, zf - 0.12, t)), (0.66, lerp(FLOOR, yu + 0.12, t), lerp(zf + 0.20, zf - 0.12, t)), 0.012, around=10)
    with m.only(upper='up'):
        m.box('upper bunk', 'cabinet', (0, yu + 0.33, zb + 0.10), (2.10, 0.66, 0.05), 0.015, segments=3)
        m.cushion('upper bunk', 'mattress', (0, yu + 0.34, zb + 0.048), (2.02, 0.60, 0.09), puff=0.05)
        for x in (-0.62, 0.62):
            m.box('upper bunk', 'belt', (x, yu + 0.33, zb + 0.128), (0.045, 0.67, 0.004), 0.001)
    # Left: a wardrobe and drawers. Right: the refrigerator, a microwave over it, and a television on an arm.
    zc, dz = Z(3.53), 0.40
    for x, s in ((0.965, 1), (-0.965, -1)):
        m.box('cabinets', 'cabinet', (x, 1.80, zc), (0.36, 1.26, dz), 0.010, segments=3)
        m.box('cabinets', 'lining', (x, 2.445, zc), (0.38, 0.035, dz + 0.02), 0.012, segments=3)
        m.box('cabinets upper', 'cabinet', (x * 1.005, 2.925, zc), (0.32, 0.40, dz), 0.010, segments=3)
    face = 0.965 - 0.18
    for y0, y1 in ((1.20, 1.48), (1.49, 1.70), (1.71, 2.40)):
        m.box('cabinets', 'accent', (face - 0.008, (y0 + y1) / 2, zc), (0.018, y1 - y0 - 0.012, dz - 0.03), 0.007, segments=3)
        m.box('cabinets', 'dash bright', (face - 0.021, y1 - 0.045 if y1 < 2 else 2.02, zc + (0 if y1 < 2 else 0.14)), (0.012, 0.014, 0.10) if y1 < 2 else (0.012, 0.12, 0.014), 0.004)
    m.box('refrigerator', 'black gloss', (-face + 0.010, 1.47, zc), (0.024, 0.52, dz - 0.03), 0.010, segments=3)
    m.box('refrigerator', 'dash bright', (-face + 0.028, 1.64, zc + 0.15), (0.014, 0.16, 0.016), 0.005)
    m.box('microwave', 'black gloss', (-face + 0.010, 1.925, zc), (0.024, 0.30, dz - 0.03), 0.008, segments=3)
    m.box('microwave', 'glass dark', (-face + 0.0225, 1.925, zc + 0.045), (0.004, 0.22, 0.24), 0.001)
    m.box('microwave', 'dash mark', (-face + 0.0232, 2.00, zc - 0.13), (0.002, 0.018, 0.05), 0.0)
    m.box('cabinets', 'accent', (-face + 0.008, 2.255, zc), (0.018, 0.30, dz - 0.03), 0.007, segments=3)
    for s in m.sides():
        m.box('cabinets upper', 'accent', (0.806, 2.925, zc), (0.018, 0.37, dz - 0.03), 0.007, segments=3)
        m.box('cabinets upper', 'dash bright', (0.794, 2.785, zc), (0.012, 0.014, 0.10), 0.004)
        # Curtains gathered at the opening, and at the bunk's windows.
        for x, n in ((0.86, 9),):
            path = [(x - 0.055 + 0.11 * (i / (n * 4 - 1)), Z(3.125) + 0.016 * math.sin(i * math.pi / 2)) for i in range(n * 4)]
            rows = [[(px, y_, pz) for px, pz in path] for y_ in np.linspace(1.24, 2.77, 6)]
            m.grid('curtains', 'curtain', rows, outward=False, angle=80)
            m.grid('curtains', 'curtain', [r[::-1] for r in rows], outward=False, angle=80)
        lamp = (1.09, 2.30, Z(4.60))
        m.box('sleeper lamps', 'dash dark', lamp, (0.03, 0.09, 0.09), 0.01)
        m.tube('sleeper lamps', 'dash dark', [lamp, (1.03, 2.33, Z(4.58)), (0.98, 2.31, Z(4.55))], 0.007, around=8, smooth_path=8)
        m.turned('sleeper lamps', 'cab lamp', [(0.012, -0.02), (0.026, 0.012), (0.024, 0.014), (0.0, 0.012)], (0.98, 2.31, Z(4.55)), (-0.6, -0.8, 0.2), around=18)
    m.rod('curtains', 'trim', (-0.93, 2.785, Z(3.125)), (0.93, 2.785, Z(3.125)), 0.008, around=8)
    # The back wall, padded; its shelf; the sleeper's own controls by the bunk's head.
    m.box('sleeper walls', 'lining', (0, 2.0, zb - 0.018), (2.32, 1.66, 0.02), 0.004)
    for x in np.linspace(-0.88, 0.88, 5):
        m.cushion('sleeper walls', 'headliner', (x, 2.13, zb), (0.42, 0.62, 0.045), puff=0.0)
    m.box('sleeper controls', 'dash dark', (1.135, 1.98, Z(4.02)), (0.025, 0.16, 0.12), 0.008)
    m.box('sleeper controls', 'screen green', (1.121, 2.015, Z(4.02)), (0.003, 0.035, 0.07), 0.0)
    for i in range(3):
        m.box('sleeper controls', 'trim', (1.121, 1.94, Z(3.985 + i * 0.035)), (0.006, 0.02, 0.022), 0.002)


def interior():
    m = Model('interior')
    cabin(m)
    dash(m)
    seat(m, 'driver', DRIVER)
    seat(m, 'passenger', -DRIVER)
    liners(m)
    sleeper(m)
    # (`back`: where the front of the seat's back is, from the middle of its cushion, and how far it leans.)
    back = dict(y=-0.02, z=-0.235 + 0.0714, lean=0.20)
    m.points['driver'] = dict(back=back, seat=SEAT, floor=FLOOR, eyes=(DRIVER, 2.46, Z(2.88)))
    m.points['passenger'] = dict(back=back, seat=(-DRIVER, *SEAT[1:]), floor=FLOOR, eyes=(-DRIVER, 2.46, Z(2.88)))
    return m
