"""The trailers: a 53-foot dry van, a refrigerated one and a flatbed, on the same running gear. Their origin is on the ground under the kingpin."""
import math

import numpy as np

from chassis import chamber, spring
from engine import prism
from shop import Model, frame, lerp, rect, rounded, unit

NOSE = 0.914                    # 36 in. from the kingpin to the front
LONG = 16.154                   # 53 ft
REAR = NOSE - LONG
HALF = 1.2954                   # 102 in. wide
COUPLER = 1.194                 # 47 in. to the plate that rides on the fifth wheel
FLOOR = 1.275
ROOF = 4.115                    # 13 ft 6 in.
AXLES = (-11.81, -13.06)
HUB = 0.51
LEGS = -2.80
DECK = 1.44                     # the flatbed's deck
VANS = 'van|reefer'


def lamp(m, mat, at, way, r=0.0, size=None):
    """A lamp in its rubber: round, or a bar."""
    if size:
        with m.within(frame(at, way)):
            w, h = size
            m.slab('lamps', 'rubber', rounded(rect(-w / 2 - 0.006, w / 2 + 0.006, -h / 2 - 0.006, h / 2 + 0.006), h * 0.45, 3), 0, 0.007, bevel=0.0)
            m.slab('lamps', mat, rounded(rect(-w / 2, w / 2, -h / 2, h / 2), h * 0.45, 3), 0.006, 0.018, bevel=0.004)
    else:
        m.turned('lamps', 'rubber', [(r + 0.008, 0), (r + 0.007, 0.007), (r, 0.009)], at, way, around=24)
        m.turned('lamps', mat, [(r, 0.004), (r, 0.013), (r * 0.7, 0.018), (0.0, 0.020)], at, way, around=24, angle=70)


def tape(m, a, b, out, high=0.05, white=0.178, red=0.279, start=0):
    """The red and white reflecting tape along a line, its face toward `out`."""
    a, b, out = np.array(a, float), np.array(b, float), unit(out)
    way, long = unit(b - a), float(np.linalg.norm(b - a))
    up = np.cross(out, way)
    at, k = 0.0, start
    while at < long - 0.02:
        l = min(red if k % 2 == 0 else white, long - at)
        p, q = a + way * at, a + way * (at + l)
        n = np.array([out] * 4)
        P = np.array([p - up * high / 2, q - up * high / 2, q + up * high / 2, p + up * high / 2]) + out * 0.0012
        T = np.array([(0, 1, 2), (0, 2, 3)])
        if float(np.dot(np.cross(P[1] - P[0], P[2] - P[0]), out)) < 0:
            T = T[:, ::-1]
        m.mesh('tape', 'tape red' if k % 2 == 0 else 'tape white', P, n, T)
        at += l
        k += 1


def rivets(m, part, mat, a, b, way, step=0.10, r=0.0065):
    a, b = np.array(a, float), np.array(b, float)
    n = max(1, int(round(np.linalg.norm(b - a) / step)))
    for i in range(n + 1):
        m.dome(part, mat, a + (b - a) * i / n, way, r, r * 0.6, around=5)


def pane(m, part, mat, corners, way):
    """A flat four-cornered face that looks along `way`."""
    P = np.array(corners, float)
    way = unit(way)
    T = np.array([(0, 1, 2), (0, 2, 3)])
    if float(np.dot(np.cross(P[1] - P[0], P[2] - P[0]), way)) < 0:
        T = T[:, ::-1]
    m.mesh(part, mat, P, np.array([way] * 4), T)


def beam(m, part, mat, a, b, high, wide, web=0.007, flange=0.010):
    """An I-beam lying across from a to b (level), its top at their height."""
    a, b = np.array(a, float), np.array(b, float)
    along = unit(b - a)
    out = np.cross((0, 1, 0), along)
    h, w = high, wide / 2
    sec = [(-w, 0), (w, 0), (w, -flange), (web, -flange), (web, -h + flange), (w, -h + flange), (w, -h), (-w, -h), (-w, -h + flange), (-web, -h + flange), (-web, -flange), (-w, -flange)]
    rows = [[p + out * x + np.array([0, y, 0]) for x, y in sec] for p in (a, b)]
    m.grid(part, mat, rows, closed=True, caps=True, angle=20)


# ———————————————————————————————————————————————— what every one of them rides on

def running_gear(m):
    """The tandem: its sliding frame, leaf springs, axles and brakes."""
    top = COUPLER - 0.055
    z0, z1 = AXLES[0] + 1.02, AXLES[1] - 0.98
    for s in m.sides():
        x = 0.53
        # The rail it slides along, full of holes, and the frame that is pinned to it.
        m.side('slider', 'trailer frame', [(z0 + 0.95, top), (z0 + 0.95, top - 0.07), (z1 - 0.55, top - 0.07), (z1 - 0.55, top)], x - 0.05, x + 0.05, bevel=0.006)
        for i in range(24):
            m.turned('slider', 'pipe bore', [(0.016, 0), (0.0, 0.001)], (x + 0.0502, top - 0.035, z0 + 0.86 - i * 0.152), (1, 0, 0), around=12)
        m.side('slider', 'trailer frame', [(z0, top - 0.072), (z0, top - 0.20), (z1, top - 0.20), (z1, top - 0.072)], x - 0.045, x + 0.060, bevel=0.008)
        for z in (z0 + 0.12, AXLES[1] + 0.36):
            m.turned('slider', 'bolt', [(0.020, 0), (0.020, 0.030), (0.012, 0.034)], (x + 0.055, top - 0.11, z), (1, 0, 0), around=14)
        # Hangers ahead, between and behind, with their gussets.
        mid = sum(AXLES) / 2
        for z, w in ((AXLES[0] + 0.62, 0.16), (mid, 0.30), (AXLES[1] - 0.62, 0.16)):
            m.raw('slider', 'trailer frame', [(x - 0.045, 0.63, z - w * 0.35), (x + 0.055, 0.63, z - w * 0.35), (x + 0.055, 0.63, z + w * 0.35), (x - 0.045, 0.63, z + w * 0.35), (x - 0.045, top - 0.19, z - w * 0.7), (x + 0.055, top - 0.19, z - w * 0.7), (x + 0.055, top - 0.19, z + w * 0.7), (x - 0.045, top - 0.19, z + w * 0.7)], prism(4), bevel=0.01)
        m.box('trailer springs', 'cast', (x + 0.005, 0.755, mid), (0.085, 0.09, 0.40), 0.02)
        m.turned('trailer springs', 'bolt', [(0.035, 0), (0.035, 0.02), (0.02, 0.028), (0.0, 0.028)], (x + 0.055, 0.74, mid), (1, 0, 0), around=18)
        for z in AXLES:
            spring(m, 'trailer springs', x + 0.005, 0.655, z + 0.50, z - 0.50, 3, -0.055, 0.076, 0.016)
            for dz in (-0.062, 0.062):
                for dx in (-0.055, 0.055):
                    m.rod('trailer springs', 'bolt', (x + 0.005 + dx, 0.39, z + dz), (x + 0.005 + dx, 0.70, z + dz), 0.010, around=8)
            m.box('trailer springs', 'cast', (x + 0.005, 0.400, z), (0.15, 0.026, 0.17), 0.007)
            m.box('trailer springs', 'cast', (x + 0.005, 0.600, z), (0.11, 0.06, 0.15), 0.01)
            m.rod('trailer springs', 'trailer frame', (x - 0.06, 0.66, z + 0.58), (x - 0.06, 0.60, z + 0.06), 0.018, around=10)
            # The axle's end, its shield, the brake's cam and chamber.
            m.turned('trailer axles', 'trailer frame', [(0.064, 0.0), (0.064, 0.14), (0.056, 0.16)], (0.58, HUB, z), (1, 0, 0), around=22)
            m.turned('trailer axles', 'trailer frame', [(0.205, 0), (0.205, 0.006), (0.09, 0.010)], (0.70, HUB, z), (1, 0, 0), around=36)
            m.rod('trailer axles', 'cast', (0.24, HUB + 0.02, z - 0.13), (0.72, HUB + 0.02, z - 0.13), 0.019, around=12)
            m.box('trailer axles', 'cast', (0.265, HUB + 0.085, z - 0.13), (0.035, 0.17, 0.055), 0.012)
            chamber(m, 'trailer axles', (0.275, HUB + 0.155, z + 0.07), (0, 0.10, 1), 0.080, 0.12, True)
            m.box('trailer axles', 'trailer frame', (0.275, HUB + 0.09, z + 0.045), (0.11, 0.16, 0.02), 0.006)
    for z in AXLES:
        m.rod('trailer axles', 'trailer frame', (-0.60, HUB, z), (0.60, HUB, z), 0.0635, around=28)
    for z in (z0 + 0.04, sum(AXLES) / 2, z1 + 0.04):
        m.box('slider', 'trailer frame', (0, top - 0.14, z), (1.0, 0.11, 0.07), 0.01)
    # Its air tank, valve, and the hoses between; the handle that draws the pins.
    m.turned('air tanks', 'trailer frame', [(0.0, -0.36), (0.08, -0.35), (0.12, -0.31), (0.12, 0.31), (0.08, 0.35), (0.0, 0.36)], (0, 0.90, z0 - 0.22), (1, 0, 0), around=28)
    m.box('air tanks', 'cast', (0, 0.93, sum(AXLES) / 2 + 0.12), (0.14, 0.12, 0.10), 0.02)
    for s in m.sides():
        for z in AXLES:
            m.tube('air hoses', 'rubber', [(0.05, 0.92, sum(AXLES) / 2 + 0.12), (0.16, 0.80, (z + sum(AXLES) / 2) / 2), (0.27, 0.76, z + 0.16), (0.275, HUB + 0.24, z + 0.15)], 0.009, around=6, smooth_path=16)
    m.tube('slider', 'bolt', [(0.50, top - 0.16, z0 + 0.10), (0.90, top - 0.20, z0 + 0.10), (1.18, 0.93, z0 + 0.10), (1.20, 0.90, z0 + 0.10), (1.20, 0.90, z0 + 0.20)], 0.009, around=8)


def coupler(m):
    """The plate that rides on the fifth wheel, its kingpin, and where the lines plug in."""
    m.box('coupler', 'trailer frame', (0, COUPLER + 0.006, 0.02), (1.20, 0.012, 1.72), 0.003)
    m.turned('coupler', 'trim', [(0.045, 0.0), (0.045, -0.022), (0.0254, -0.026), (0.0254, -0.056), (0.0365, -0.060), (0.0365, -0.076), (0.030, -0.080), (0.0, -0.080)], (0, COUPLER, 0), (0, 1, 0), around=28)


def landing_gear(m, top):
    """Two legs on a cross shaft, cranked from the right side. Their feet go up when it is hitched."""
    z = LEGS
    for s in m.sides():
        x = 0.72
        m.box('landing gear', 'trailer frame', (x, (top + 0.60) / 2, z), (0.125, top - 0.60, 0.125), 0.012)
        m.box('landing gear', 'trailer frame', (x, top - 0.09, z), (0.18, 0.17, 0.24), 0.02)
        m.box('landing gear', 'trailer frame', (x, 0.625, z), (0.140, 0.03, 0.140), 0.006)
        m.rod('landing gear', 'trailer frame', (x, 0.72, z - 0.04), (x, top - 0.02, z - 0.95), 0.024, around=10)
        m.rod('landing gear', 'trailer frame', (x - 0.05, 0.74, z), (0.05, top - 0.03, z), 0.022, around=10)
        with m.on('legs'):
            m.box('landing gear', 'bolt', (x, 0.60, z), (0.10, 0.52, 0.10), 0.008)
            m.turned('landing gear', 'cast', [(0.035, -0.09), (0.035, 0.09)], (x, 0.365, z), (1, 0, 0), around=16)
            m.box('landing gear', 'trailer frame', (x, 0.325, z), (0.25, 0.022, 0.26), 0.008)
            for q in (1, -1):
                m.raw('landing gear', 'trailer frame', [(x - 0.012 + q * 0.075, 0.33, z - 0.08), (x + 0.012 + q * 0.075, 0.33, z - 0.08), (x + 0.012 + q * 0.075, 0.33, z + 0.08), (x - 0.012 + q * 0.075, 0.33, z + 0.08), (x - 0.012 + q * 0.075, 0.41, z - 0.035), (x + 0.012 + q * 0.075, 0.41, z - 0.035), (x + 0.012 + q * 0.075, 0.41, z + 0.035), (x - 0.012 + q * 0.075, 0.41, z + 0.035)], prism(4))
    m.rod('landing gear', 'bolt', (-0.72, top - 0.14, z), (0.72, top - 0.14, z), 0.016, around=10)
    m.box('landing gear', 'trailer frame', (-0.83, top - 0.14, z), (0.09, 0.17, 0.15), 0.02)
    m.tube('landing gear', 'bolt', [(-0.86, top - 0.14, z), (-1.18, top - 0.14, z), (-1.19, top - 0.16, z), (-1.19, top - 0.42, z), (-1.20, top - 0.44, z), (-1.27, top - 0.44, z)], 0.011, around=8)
    m.points['legs'] = dict(drop=0.314, at=(0, 0.314, z))


def rear_guard(m, top):
    """The bumper under the back, that keeps a car from going beneath."""
    z = REAR + 0.045
    m.box('rear guard', 'trailer frame', (0, 0.52, z), (2.36, 0.105, 0.09), 0.012)
    tape(m, (1.17, 0.52, z - 0.045), (-1.17, 0.52, z - 0.045), (0, 0, -1), 0.05)
    for s in m.sides():
        m.box('rear guard', 'trailer frame', (0.56, (top + 0.56) / 2, z + 0.01), (0.10, top - 0.56, 0.07), 0.008)
        m.rod('rear guard', 'trailer frame', (0.56, 0.60, z + 0.03), (0.56, top - 0.02, z + 0.62), 0.026, around=10)
        m.box('trailer mud flaps', 'rubber', (0.935, 0.55, AXLES[1] - 0.68), (0.61, 0.76, 0.010), 0.003)
        m.box('trailer mud flaps', 'trailer frame', (0.90, 0.945, AXLES[1] - 0.68), (0.74, 0.04, 0.03), 0.004)
    m.points['trailer flap name'] = [[(x, y, AXLES[1] - 0.6862) for x in np.linspace(1.17, 0.70, 6)] for y in (0.50, 0.60)]


# ———————————————————————————————————————————————— boxes

def box_side(m, kind):
    """One side of a box, from its bottom rail up: sheets four feet wide on their posts, riveted, or the cold one's ribs."""
    x = HALF - 0.012
    low, high = 1.30, ROOF - 0.105
    zf, zb = NOSE - 0.115, REAR + 0.115
    m.side('trailer rails', 'trailer rail', [(NOSE - 0.02, 1.115), (NOSE - 0.02, low + 0.03), (REAR + 0.11, low + 0.03), (REAR + 0.11, 1.115)], x - 0.045, HALF - 0.004, bevel=0.005)
    m.side('trailer rails', 'trailer rail', [(NOSE - 0.10, 1.115), (NOSE - 0.10, 1.150), (REAR + 0.11, 1.150), (REAR + 0.11, 1.115)], x - 0.02, HALF, bevel=0.004)
    # The top rail, rounded over to the roof.
    sec = [(HALF - 0.055, high - 0.01), (HALF - 0.003, high - 0.01), (HALF - 0.003, ROOF - 0.045), (HALF - 0.012, ROOF - 0.018), (HALF - 0.035, ROOF - 0.004), (HALF - 0.085, ROOF - 0.004), (HALF - 0.085, ROOF - 0.03)]
    m.grid('trailer rails', 'trailer rail', [[(a, b, z) for a, b in sec] for z in (NOSE - 0.10, REAR + 0.11)], closed=True, caps=True, angle=40)
    n = 13
    step = (zf - zb) / n
    for i in range(n):
        a, b = zf - i * step, zf - (i + 1) * step
        pane(m, 'trailer sides', 'trailer skin', [(x, low, a), (x, low, b), (x, high, b), (x, high, a)], (1, 0, 0))
    pane(m, 'trailer walls', 'trailer lining', [(x - 0.03, FLOOR, zf + 0.05), (x - 0.03, FLOOR, zb - 0.02), (x - 0.03, ROOF - 0.05, zb - 0.02), (x - 0.03, ROOF - 0.05, zf + 0.05)], (-1, 0, 0))
    rivets(m, 'trailer rivets', 'trailer rail', (HALF - 0.004, low + 0.012, zf), (HALF - 0.004, low + 0.012, zb), (1, 0, 0), 0.16)
    rivets(m, 'trailer rivets', 'trailer rail', (HALF - 0.003, high + 0.012, zf), (HALF - 0.003, high + 0.012, zb), (1, 0, 0), 0.16)
    if kind == 'van':
        for i in range(n + 1):
            z = zf - i * step
            m.box('trailer posts', 'trailer skin', (x + 0.0015, (low + high) / 2, z), (0.005, high - low, 0.076), 0.0)
            for q in (-0.026, 0.026):
                rivets(m, 'trailer rivets', 'trailer skin', (x + 0.004, low + 0.05, z + q), (x + 0.004, high - 0.04, z + q), (1, 0, 0), 0.125)
            # Inside, a track of slots down each post to tie loads to.
            m.box('trailer walls', 'trailer rail', (x - 0.033, (FLOOR + ROOF) / 2, z), (0.008, ROOF - FLOOR - 0.16, 0.06), 0.0)
            for k in range(18):
                pane(m, 'trailer walls', 'pipe bore', [(x - 0.0380, 1.46 + k * 0.14, z + 0.008), (x - 0.0380, 1.46 + k * 0.14, z - 0.008), (x - 0.0380, 1.52 + k * 0.14, z - 0.008), (x - 0.0380, 1.52 + k * 0.14, z + 0.008)], (-1, 0, 0))
        m.box('trailer walls', 'trailer rail', (x - 0.036, FLOOR + 0.15, (zf + zb) / 2), (0.010, 0.30, zf - zb), 0.002)
    else:
        # The cold one's sheets are smooth, over ribs a foot apart, with rivets only at the joints; steps in its scuff liner inside.
        for i in range(n + 1):
            z = zf - i * step
            rivets(m, 'trailer rivets', 'trailer skin', (x, low + 0.05, z), (x, high - 0.04, z), (1, 0, 0), 0.09, 0.005)
            pane(m, 'trailer posts', 'seam', [(x + 0.0007, low, z + 0.017), (x + 0.0007, low, z + 0.014), (x + 0.0007, high, z + 0.014), (x + 0.0007, high, z + 0.017)], (1, 0, 0))
        m.box('trailer walls', 'trailer rail', (x - 0.040, FLOOR + 0.20, (zf + zb) / 2), (0.020, 0.40, zf - zb), 0.004)
        for y in (2.35, 3.2):
            m.box('trailer walls', 'trailer rail', (x - 0.036, y, (zf + zb) / 2), (0.012, 0.09, zf - zb), 0.002)
    # Lamps: amber ahead and at the middle, red behind; tape all along.
    lamp(m, 'marker lamp', (HALF - 0.004, 1.235, NOSE - 0.20), (1, 0, 0), size=(0.034, 0.10))
    lamp(m, 'marker lamp', (HALF - 0.004, 1.235, NOSE - LONG * 0.5), (1, 0, 0), size=(0.034, 0.10))
    lamp(m, 'tail lamp', (HALF - 0.004, 1.235, REAR + 0.22), (1, 0, 0), size=(0.034, 0.10))
    lamp(m, 'marker lamp', (HALF - 0.003, ROOF - 0.075, NOSE - 0.20), (1, 0, 0), size=(0.03, 0.09))
    lamp(m, 'tail lamp', (HALF - 0.003, ROOF - 0.075, REAR + 0.20), (1, 0, 0), size=(0.03, 0.09))
    tape(m, (HALF - 0.004, 1.19, NOSE - 0.30), (HALF - 0.004, 1.19, NOSE - LONG * 0.5 + 0.10), (1, 0, 0))
    tape(m, (HALF - 0.004, 1.19, NOSE - LONG * 0.5 - 0.10), (HALF - 0.004, 1.19, REAR + 0.30), (1, 0, 0))


def nose(m, kind):
    """The front wall, with its rounded corners, and the box the truck's lines plug into."""
    r, x = 0.115, HALF - 0.012
    row = [(x, NOSE - 0.115)] + [(x - r + r * math.cos(a), NOSE - r + r * math.sin(a)) for a in np.linspace(0, math.pi / 2, 9)][1:]
    row += [(-a, b) for a, b in row[::-1]]
    P, N = [], []
    for y in (1.12, ROOF - 0.02):
        for i, (a, b) in enumerate(row):
            P.append((a, y, b))
            t = np.array(row[min(i + 1, len(row) - 1)]) - np.array(row[max(i - 1, 0)])
            if 8 <= i <= 9:
                t = np.array([-1.0, 0.0])
            N.append(unit((t[1], 0, -t[0])))
    n = len(row)
    T = [t for i in range(n - 1) for t in ((i, i + 1, n + i + 1), (i, n + i + 1, n + i))]
    P, N, T = np.array(P), np.array(N), np.array(T)
    if float(np.dot(np.cross(P[T[16][1]] - P[T[16][0]], P[T[16][2]] - P[T[16][0]]), N[T[16][0]])) < 0:
        T = T[:, ::-1]
    m.mesh('trailer nose', 'trailer skin', P, N, T)
    pane(m, 'trailer walls', 'trailer lining', [(x, FLOOR, NOSE - 0.07), (-x, FLOOR, NOSE - 0.07), (-x, ROOF - 0.05, NOSE - 0.07), (x, ROOF - 0.05, NOSE - 0.07)], (0, 0, -1))
    # Rails round its foot and brow.
    for y0, y1 in ((1.115, 1.33), (ROOF - 0.115, ROOF - 0.004)):
        loop = [(a * (1 + 0.009 / HALF), b + 0.008) for a, b in row] + [(a * 0.94, b - 0.05) for a, b in row[::-1]]
        m.slab('trailer rails', 'trailer rail', loop, y0, y1, bevel=0.004, segments=1)
    for y in (1.36, ROOF - 0.14):
        rivets(m, 'trailer rivets', 'trailer skin', (1.14, y, NOSE), (-1.14, y, NOSE), (0, 0, 1), 0.12)
    for k in range(-2, 3) if kind == 'van' else ():
        rivets(m, 'trailer rivets', 'trailer skin', (k * 0.5, 1.42, NOSE), (k * 0.5, ROOF - 0.18, NOSE), (0, 0, 1), 0.14)
    for s in m.sides():
        lamp(m, 'marker lamp', (1.02, ROOF - 0.06, NOSE + 0.008), (0, 0, 1), size=(0.10, 0.034))
    # The gladhands, blue and red, and the seven-way plug.
    y, z = 1.245, NOSE + 0.008
    m.box('nose box', 'trailer frame', (0, y, z + 0.012), (0.62, 0.13, 0.024), 0.008)
    for x_, mat in ((0.22, 'blue'), (-0.22, 'red')):
        m.box('nose box', mat, (x_, y, z + 0.045), (0.06, 0.05, 0.06), 0.012, segments=3)
        m.turned('nose box', mat, [(0.030, 0), (0.032, 0.02), (0.022, 0.03), (0.0, 0.031)], (x_, y + 0.005, z + 0.065), (0, 0.5, 1), around=18)
    m.turned('nose box', 'trim', [(0.036, 0), (0.036, 0.03), (0.030, 0.034), (0.0, 0.034)], (0, y, z + 0.020), (0, 0, 1), around=22)
    m.points['trailer lines'] = dict(blue=(0.22, y + 0.02, z + 0.10), green=(0, y, z + 0.06), red=(-0.22, y + 0.02, z + 0.10))
    if kind == 'van':
        m.turned('nose box', 'trailer rail', [(0.045, -0.16), (0.045, 0.16)], (0.85, 1.62, NOSE + 0.045), (0, 1, 0), around=20)
        m.box('nose box', 'trim', (-0.80, 1.55, NOSE + 0.004), (0.24, 0.17, 0.006), 0.002)


def roof(m):
    """One sheet, a little crowned, on bows that show inside."""
    x = HALF - 0.0851
    n = 8
    zs = (NOSE - 0.075, REAR + 0.10)
    q = [(x - 2 * x * i / n) for i in range(n + 1)]
    y = lambda a: ROOF - 0.004 + 0.006 * (1 - (a / x) ** 2)
    P = [(a, y(a), z) for z in zs for a in q]
    T = [t for i in range(n) for t in ((i, i + 1, n + 2 + i), (i, n + 2 + i, n + 1 + i))]
    P, T = np.array(P), np.array(T)
    if np.cross(P[T[0][1]] - P[T[0][0]], P[T[0][2]] - P[T[0][0]])[1] < 0:
        T = T[:, ::-1]
    m.mesh('trailer roof', 'trailer roof', P, np.array([(0, 1, 0)] * len(P)), T)
    m.mesh('trailer ceiling', 'trailer lining', P - (0, 0.012, 0), np.array([(0, -1, 0)] * len(P)), T[:, ::-1])
    with m.only(trailer='van'):
        for i in range(26):
            m.box('trailer ceiling', 'trailer rail', (0, ROOF - 0.030, NOSE - 0.45 - i * 0.61), (2 * x, 0.028, 0.045), 0.0)
    for i in range(4):
        z = NOSE - 2.2 - i * 3.9
        m.box('trailer lamps', 'trailer rail', (0, ROOF - 0.052, z), (0.22, 0.02, 0.12), 0.004)
        m.box('trailer lamps', 'cab lamp', (0, ROOF - 0.064, z), (0.18, 0.008, 0.085), 0.003)


def floor(m):
    """The floor: hardwood boards with screws, or the cold one's channels for air; crossmembers a foot apart below."""
    x, zf, zb = HALF - 0.045, NOSE - 0.08, REAR + 0.03
    with m.only(trailer='van'):
        for i in range(9):
            w = 2 * x / 9
            a = -x + i * w
            m.box('trailer floor', 'wood' if i % 2 else 'wood light', (a + w / 2, FLOOR - 0.017, (zf + zb) / 2), (w - 0.004, 0.034, zf - zb), 0.0)
        pane(m, 'trailer floor', 'pipe bore', [(x, FLOOR - 0.006, zf), (-x, FLOOR - 0.006, zf), (-x, FLOOR - 0.006, zb), (x, FLOOR - 0.006, zb)], (0, 1, 0))
    with m.only(trailer='reefer'):
        m.box('trailer floor', 'trailer rail', (0, FLOOR - 0.045, (zf + zb) / 2), (2 * x, 0.05, zf - zb), 0.0)
        for i in range(41):
            a = -x + 0.03 + i * (2 * x - 0.06) / 40
            m.box('trailer floor', 'trailer rail', (a, FLOOR - 0.003, (zf + zb) / 2), (0.038, 0.006, zf - zb), 0.0)
            m.box('trailer floor', 'trailer rail', (a, FLOOR - 0.014, (zf + zb) / 2), (0.006, 0.018, zf - zb), 0.0)
    for i in range(52):
        z = NOSE - 0.95 - i * 0.29
        if z < REAR + 0.15:
            break
        beam(m, 'crossmembers', 'trailer frame', (x - 0.004, FLOOR - 0.036, z), (0.004 - x, FLOOR - 0.036, z), 0.100, 0.057)


def skirts(m):
    """Fairings along both sides to keep the air out from under it."""
    for s in m.sides():
        x = lambda z: HALF - 0.03 - 0.10 * max(0, min(1, (z + 5.6) / 1.85)) ** 1.5
        cols = np.linspace(-3.75, -10.35, 30)
        low = lambda z: 0.36 + 0.70 * max(0, (z + 4.65) / 0.90) ** 1.6
        rows = [[(x(z), 1.10, z), (x(z), low(z), z), (x(z) - 0.008, low(z), z), (x(z) - 0.008, 1.10, z)] for z in cols]
        m.grid('trailer skirts', 'skirt', rows, closed=True, caps=True, angle=40, bevel=0.0)
        rows = [[(x(z) + 0.004, low(z) + 0.022, z), (x(z) + 0.004, low(z) - 0.030, z), (x(z) - 0.012, low(z) - 0.030, z), (x(z) - 0.011, low(z) + 0.022, z)] for z in cols]
        m.grid('trailer skirts', 'rubber', rows, closed=True, caps=True, angle=40)
        for i in range(7):
            z = -4.7 - i * 0.92
            m.rod('trailer skirts', 'trailer frame', (x(z) - 0.012, 0.55, z), (0.70, 1.135, z), 0.014, around=8)
            for y in (1.06, 0.62):
                m.bolt('trailer skirts', (x(z), y, z), (1, 0, 0), 0.009)
    m.points['skirt name'] = [[(HALF - 0.0265, y, z) for z in np.linspace(-6.2, -9.4, 9)] for y in (0.52, 0.92)]


def rear(m, kind):
    """The back: its frame and lamps, and two doors that swing right round to the sides."""
    z = REAR
    out, wide = HALF - 0.002, 0.085
    for s in m.sides():
        m.box('rear frame', 'rear frame', (out - wide / 2, (1.10 + ROOF) / 2, z + 0.058), (wide, ROOF - 1.10 - 0.004, 0.116), 0.006)
        tape(m, (out - wide / 2, ROOF - 0.02, z - 0.0002), (out - wide / 2, ROOF - 0.32, z - 0.0002), (0, 0, -1), 0.05, 1, 1, 1)
        tape(m, (out - 0.01, ROOF - 0.026, z - 0.0002), (out - 0.32, ROOF - 0.026, z - 0.0002), (0, 0, -1), 0.05, 1, 1, 1)
        # On the sill: stop and tail, turn, and between them the reversing lamp.
        for x, mat in ((1.08, 'tail lamp'), (0.94, 'tail lamp'), (0.80, 'reverse lamp')):
            lamp(m, mat, (x, 1.165, z - 0.001), (0, 0, -1), 0.050)
        m.box('rear guard', 'rubber', (1.18, 1.03, z + 0.01), (0.14, 0.11, 0.07), 0.012)
        lamp(m, 'tail lamp', (1.08, ROOF - 0.085, z - 0.001), (0, 0, -1), size=(0.09, 0.03))
    m.box('rear frame', 'rear frame', (0, 1.175, z + 0.058), (2 * out - 0.002, 0.155, 0.114), 0.006)
    m.box('rear frame', 'rear frame', (0, ROOF - 0.060, z + 0.058), (2 * out - 0.002, 0.112, 0.114), 0.006)
    for i in range(-1, 2):
        lamp(m, 'tail lamp', (i * 0.17, ROOF - 0.075, z - 0.001), (0, 0, -1), size=(0.09, 0.03))
    tape(m, (0.70, 1.215, z - 0.0005), (-0.70, 1.215, z - 0.0005), (0, 0, -1), 0.04)
    m.box('trailer plate', 'black', (-0.45, 1.135, z - 0.003), (0.32, 0.165, 0.006), 0.002)
    m.box('trailer plate', 'plate', (-0.45, 1.135, z - 0.0075), (0.305, 0.152, 0.004), 0.0015)
    m.points['trailer plate'] = [[(x, y, z - 0.0107) for x in np.linspace(-0.33, -0.57, 4)] for y in (1.105, 1.165)]
    # The doors. They stand proud of the sill and close on their seals; one laps the other at the middle.
    y0, y1 = 1.262, ROOF - 0.124
    edge = out - wide - 0.004
    for s in m.sides(('gate left', 'gate right')):
        w = edge - 0.004
        m.box('gates', 'trailer door', (w / 2 + 0.004, (y0 + y1) / 2, z + 0.028), (w, y1 - y0, 0.050), 0.005)
        m.box('gate seals', 'rubber', (w / 2 + 0.004, (y0 + y1) / 2, z + 0.028), (w + 0.007, y1 - y0 + 0.012, 0.026), 0.004)
        m.box('gates', 'trailer rail', (w / 2 + 0.004, y0 + 0.045, z + 0.0015), (w - 0.02, 0.075, 0.004), 0.001)
        m.box('gates', 'trailer rail', (w / 2 + 0.004, y1 - 0.030, z + 0.0015), (w - 0.02, 0.045, 0.004), 0.001)
        pane(m, 'gates', 'trailer lining', [(0.03, y0 + 0.03, z + 0.0542), (w - 0.02, y0 + 0.03, z + 0.0542), (w - 0.02, y1 - 0.03, z + 0.0542), (0.03, y1 - 0.03, z + 0.0542)], (0, 0, 1))
        tape(m, (w - 0.04, y0 + 0.13, z - 0.0002), (0.03, y0 + 0.13, z - 0.0002), (0, 0, -1), 0.05)
        for i in range(5):
            y = lerp(y0 + 0.14, y1 - 0.12, i / 4)
            m.box('gate hinges', 'bolt', (edge - 0.075, y, z - 0.006), (0.20, 0.062, 0.011), 0.003)
            m.turned('gate hinges', 'bolt', [(0.013, -0.045), (0.013, 0.045)], (edge + 0.014, y, z - 0.010), (0, 1, 0), around=12)
            for q in (0.035, 0.085, 0.135):
                m.bolt('gate hinges', (edge - q, y, z - 0.011), (0, 0, -1), 0.008)
        # Lock rods with cams top and bottom, on their guides; a handle each, in its keeper.
        rods = (0.20, 0.72) if kind == 'reefer' else (0.32,)
        for x in rods:
            m.rod('gate locks', 'bolt', (x, y0 - 0.045, z - 0.045), (x, y1 + 0.045, z - 0.045), 0.0145, around=12)
            for y in (y0 - 0.030, y1 + 0.030):
                m.box('gate locks', 'bolt', (x, y, z - 0.042), (0.060, 0.050, 0.030), 0.006)
                m.box('gate locks', 'rear frame', (x, y + (-0.012 if y < 2 else 0.012), z - 0.014), (0.13, 0.045, 0.024), 0.005)
            for y in np.linspace(y0 + 0.35, y1 - 0.35, 4):
                m.box('gate locks', 'bolt', (x, y, z - 0.022), (0.085, 0.050, 0.044), 0.008)
            h = 1.93
            m.tube('gate locks', 'bolt', [(x, h, z - 0.045), (x + 0.03, h - 0.005, z - 0.062), (x + 0.12, h - 0.02, z - 0.062), (x + 0.40, h - 0.05, z - 0.060)], 0.0105, around=8, smooth_path=10)
            m.box('gate locks', 'bolt', (x + 0.30, h - 0.040, z - 0.030), (0.045, 0.085, 0.060), 0.006)
        m.rod('gate locks', 'bolt', (w - 0.10, 1.62, z - 0.004), (w - 0.10, 1.62, z - 0.06), 0.006, around=8)
        with m.only(tail='true'):
            # Panels folded out behind, drawn in toward their ends: the air closes in after it.
            q = 1.12
            m.raw('tail panels', 'skirt', [(edge - 0.06, 1.45, z - 0.075), (edge - 0.06, y1 - 0.02, z - 0.075), (edge - 0.30, y1 - 0.24, z - q), (edge - 0.30, 1.62, z - q), (edge - 0.072, 1.45, z - 0.075), (edge - 0.072, y1 - 0.02, z - 0.075), (edge - 0.312, y1 - 0.24, z - q), (edge - 0.312, 1.62, z - q)], prism(4), bevel=0.003)
            m.raw('tail panels', 'skirt', [(0.02, y1 - 0.03, z - 0.075), (edge - 0.075, y1 - 0.03, z - 0.075), (edge - 0.315, y1 - 0.245, z - q), (0.02, y1 - 0.245, z - q), (0.02, y1 - 0.042, z - 0.075), (edge - 0.075, y1 - 0.042, z - 0.075), (edge - 0.315, y1 - 0.257, z - q), (0.02, y1 - 0.257, z - q)], prism(4), bevel=0.003)
            for y in (1.75, 3.0):
                m.rod('tail panels', 'bolt', (edge - 0.55, y, z - 0.01), (edge - 0.20, y, z - 0.62), 0.008, around=8)
            m.rod('tail panels', 'bolt', (0.45, y1 - 0.45, z - 0.01), (0.45, y1 - 0.15, z - 0.60), 0.008, around=8)
    m.points['gate name'] = [[[(s * x, y, z - 0.0032) for x in np.linspace(0.96, 0.06, 7)] if s > 0 else [(-x, y, z - 0.0032) for x in np.linspace(0.06, 0.96, 7)] for y in (2.55, 2.95)] for s in (1, -1)]
    m.points['gates'] = dict(at=(edge + 0.014, 0, z - 0.010))


def cooler(m):
    """The refrigerating unit on the front of the cold one, and its tank below."""
    z, d = NOSE + 0.004, 0.42
    y0, y1, w = 1.88, 3.98, 0.975
    r = 0.13

    def ring(k):
        x, dep = w - k, d - k
        return [(x, z), (x, z + dep - r)] + [(x - r + r * math.cos(a), z + dep - r + r * math.sin(a)) for a in np.linspace(0, math.pi / 2, 7)][1:] + [(-(x - r + r * math.cos(a)), z + dep - r + r * math.sin(a)) for a in np.linspace(math.pi / 2, 0, 7)] + [(-x, z)]
    rows = [[(a, y, b) for a, b in ring(k)] for y, k in ((y0, 0.035), (y0 + 0.05, 0.0), (y1 - 0.12, 0.0), (y1 - 0.05, 0.02), (y1, 0.09))]
    m.grid('cooling unit', 'unit', rows, closed=True, caps=True, angle=40)
    f = z + d
    m.box('cooling unit', 'trailer frame', (0, y0 - 0.03, z + 0.14), (1.6, 0.07, 0.28), 0.01)
    # The condenser's grille, the fan's behind it, doors below, their seams, latches and the panel that sets it.
    with m.within(frame((0, 3.33, f), (0, 0, 1), (0, 1, 0))):
        m.slab('cooling unit', 'pipe bore', rounded(rect(-0.70, 0.70, -0.40, 0.40), 0.06, 5), -0.01, 0.002, bevel=0.0)
        for i in range(17):
            m.box('cooling grille', 'trim dark', (0, 0.012, -0.37 + i * 0.0465), (1.38, 0.018, 0.022), 0.003, turn=(0.45, 0, 0))
        for i in range(-2, 3):
            m.box('cooling grille', 'trim dark', (i * 0.33, 0.016, 0), (0.018, 0.012, 0.79), 0.003)
        ring_ = rounded(rect(-0.72, 0.72, -0.42, 0.42), 0.075, 6)
        m.tube('cooling grille', 'unit', [(a, 0.006, b) for a, b in ring_], 0.017, around=8, closed=True)
    for x in (-0.42, 0.42):
        with m.within(frame((x, 2.38, f), (0, 0, 1), (0, 1, 0))):
            m.slab('cooling unit', 'seam', rounded(rect(-0.392, 0.392, -0.412, 0.412), 0.05, 4), -0.004, 0.001, bevel=0.0)
            m.slab('cooling unit', 'unit', rounded(rect(-0.386, 0.386, -0.406, 0.406), 0.046, 4), -0.002, 0.012, bevel=0.006)
            m.box('cooling unit', 'black', (-math.copysign(0.33, x), 0.016, 0.0), (0.045, 0.012, 0.13), 0.004)
    m.box('cooling unit', 'black gloss', (0.62, 2.62, f + 0.014), (0.22, 0.13, 0.008), 0.003)
    m.box('cooling unit', 'screen green', (0.62, 2.635, f + 0.019), (0.15, 0.055, 0.003), 0.001)
    m.points['unit name'] = [[(x, y, f + 0.0135) for x in np.linspace(-0.74, -0.12, 6)] for y in (2.55, 2.68)]
    for s in m.sides():
        for i in range(9):
            m.box('cooling grille', 'trim dark', (w + 0.002, 2.15 + i * 0.04, z + 0.15), (0.010, 0.018, 0.19), 0.003)
    m.tube('cooling unit', 'exhaust', [(-0.66, y1 - 0.08, z + 0.24), (-0.66, y1 + 0.03, z + 0.24), (-0.66, y1 + 0.05, z + 0.20)], 0.026, around=14, smooth_path=8)
    # Its fuel.
    m.turned('unit tank', 'tank', [(0.0, -0.66), (0.20, -0.655), (0.235, -0.63), (0.235, 0.63), (0.20, 0.655), (0.0, 0.66)], (0, 0.835, -4.05), (1, 0, 0), around=36)
    for x in (-0.38, 0.38):
        m.turned('unit tank', 'trailer frame', [(0.240, -0.025), (0.240, 0.025)], (x, 0.835, -4.05), (1, 0, 0), around=36)
        m.box('unit tank', 'trailer frame', (x, 1.10, -4.05), (0.05, 0.10, 0.52), 0.006)


# ———————————————————————————————————————————————— the flatbed

def flatbed(m):
    """Two deep beams that step down behind the kingpin, crossmembers through them, an aluminum deck, winches and a headboard."""
    zf, zb = NOSE, REAR
    prof = [(zf - 0.02, 1.34), (zf - 0.02, COUPLER + 0.012), (-1.45, COUPLER + 0.012), (-2.35, 0.845), (AXLES[0] + 1.4, 0.845), (AXLES[0] + 0.95, COUPLER - 0.055), (zb + 0.12, COUPLER - 0.055), (zb + 0.02, 1.20), (zb + 0.02, 1.34)]
    low = prof[1:-1]
    for s in m.sides():
        x = 0.53
        m.side('bed beams', 'trailer frame', prof, x - 0.005, x + 0.005, bevel=0.0)
        rows = [[(x - 0.065, y, z), (x + 0.065, y, z), (x + 0.065, y + 0.016, z), (x - 0.065, y + 0.016, z)] for z, y in low]
        m.grid('bed beams', 'trailer frame', rows, closed=True, caps=True, angle=20)
        m.box('bed beams', 'trailer frame', (x, 1.345, (zf + zb) / 2), (0.13, 0.014, LONG - 0.06), 0.0)
        for i in range(12):
            z = -2.6 - i * 0.72
            m.box('bed beams', 'trailer frame', (x + 0.033, 1.09, z), (0.058, 0.46, 0.008), 0.0)
        # The side rail with its stake pockets, and the rub rail outside them.
        m.side('bed rails', 'trailer rail', [(zf, 1.285), (zf, DECK), (zb, DECK), (zb, 1.285)], 1.205, 1.222, bevel=0.002)
        m.side('bed rails', 'trailer rail', [(zf, DECK - 0.012), (zf, DECK), (zb, DECK), (zb, DECK - 0.012)], 1.15, 1.236, bevel=0.002)
        m.side('bed rails', 'trailer rail', [(zf, 1.345), (zf, 1.405), (zb, 1.405), (zb, 1.345)], HALF - 0.012, HALF, bevel=0.003)
        for i in range(27):
            z = zf - 0.22 - i * 0.6045
            for q in (-0.038, 0.038):
                m.box('bed rails', 'trailer rail', (1.253, 1.375, z + q), (0.062, 0.11, 0.008), 0.0)
            m.turned('bed rails', 'trailer rail', [(0.018, -0.045), (0.018, 0.045)], (1.258, 1.375, z - 0.302), (0, 1, 0), around=10) if i < 26 else None
        tape(m, (HALF, 1.375, zf - 0.25), (HALF, 1.375, zb + 0.25), (1, 0, 0), 0.05)
        for z, mat in ((zf - 0.12, 'marker lamp'), ((zf + zb) / 2, 'marker lamp'), (zb + 0.12, 'tail lamp')):
            m.box('bed rails', 'trailer rail', (1.245, 1.318, z), (0.05, 0.05, 0.13), 0.004)
            lamp(m, mat, (1.270, 1.318, z), (1, 0, 0), size=(0.03, 0.09))
        # Winches for the straps slide along underneath.
        for i in range(10):
            z = -1.9 - i * 1.28
            for q in (-0.066, 0.066):
                m.box('winches', 'bolt', (1.225, 1.245, z + q), (0.075, 0.10, 0.007), 0.002)
            m.rod('winches', 'belt yellow', (1.225, 1.235, z - 0.056), (1.225, 1.235, z + 0.056), 0.036, around=16)
            m.turned('winches', 'bolt', [(0.026, 0), (0.026, 0.045), (0.018, 0.045)], (1.225, 1.235, z + 0.070), (0, 0, 1), around=14)
        for x_, mat in ((1.06, 'tail lamp'), (0.92, 'tail lamp'), (0.78, 'reverse lamp')):
            lamp(m, mat, (x_, 1.275, zb - 0.013), (0, 0, -1), 0.050)
        m.box('headboard', 'trailer rail', (1.12, 1.95, zf - 0.04), (0.09, 1.02, 0.07), 0.008)
    # Crossmembers through the beams; planks with grooves, and two strips of wood to nail to.
    for i in range(38):
        beam(m, 'crossmembers', 'trailer frame', (1.205, 1.395, zf - 0.20 - i * 0.42), (-1.205, 1.395, zf - 0.20 - i * 0.42), 0.075, 0.05)
    w = 2.31 / 14
    for i in range(14):
        a = -1.155 + (i + 0.5) * w
        wood = i in (3, 10)
        m.box('bed deck', 'wood' if wood else 'trailer rail', (a, DECK - 0.022, (zf + zb) / 2), (w - 0.003, 0.040, LONG - 0.01), 0.0)
        if not wood:
            for q in (-0.055, -0.0275, 0, 0.0275, 0.055):
                m.box('bed deck', 'trailer rail', (a + q, DECK - 0.001, (zf + zb) / 2), (0.007, 0.004, LONG - 0.01), 0.0)
    m.box('bed deck', 'trailer rail', (0, 1.36, zf - 0.006), (2.46, 0.16, 0.012), 0.003)
    m.box('rear frame', 'trailer frame', (0, 1.265, zb + 0.005), (2.46, 0.15, 0.03), 0.005)
    m.box('rear frame', 'trailer rail', (0, 1.395, zb - 0.002), (2.58, 0.090, 0.012), 0.003)
    tape(m, (1.27, 1.395, zb - 0.008), (-1.27, 1.395, zb - 0.008), (0, 0, -1), 0.05)
    for i in range(-1, 2):
        lamp(m, 'tail lamp', (i * 0.17, 1.30, zb - 0.010), (0, 0, -1), size=(0.09, 0.03))
    m.box('trailer plate', 'plate', (-0.45, 1.265, zb - 0.0115), (0.305, 0.13, 0.003), 0.0015)
    m.points['bed plate'] = [[(x, y, zb - 0.0142) for x in np.linspace(-0.33, -0.57, 4)] for y in (1.24, 1.295)]
    # The headboard, of ribbed plate.
    m.box('headboard', 'trailer rail', (0, 1.95, zf - 0.035), (2.20, 1.00, 0.012), 0.002)
    m.box('headboard', 'trailer rail', (0, 2.455, zf - 0.04), (2.34, 0.05, 0.08), 0.008)
    for i in range(12):
        m.box('headboard', 'trailer rail', (-1.0 + i * 0.182, 1.95, zf - 0.020), (0.03, 0.98, 0.022), 0.004)
    z = zf + 0.004
    m.box('nose box', 'trailer frame', (0, 1.365, z + 0.004), (0.62, 0.11, 0.020), 0.006)
    for x_, mat in ((0.22, 'blue'), (-0.22, 'red')):
        m.box('nose box', mat, (x_, 1.365, z + 0.040), (0.06, 0.05, 0.06), 0.012, segments=3)
        m.turned('nose box', mat, [(0.030, 0), (0.032, 0.02), (0.022, 0.03), (0.0, 0.031)], (x_, 1.37, z + 0.060), (0, 0.5, 1), around=18)
    m.turned('nose box', 'trim', [(0.036, 0), (0.036, 0.03), (0.030, 0.034), (0.0, 0.034)], (0, 1.365, z + 0.014), (0, 0, 1), around=22)
    m.points['bed lines'] = dict(blue=(0.22, 1.385, z + 0.09), green=(0, 1.365, z + 0.055), red=(-0.22, 1.385, z + 0.09))
    loads(m)


def strap(m, z, line, w=0.10):
    """A yellow strap over a load, along `line` [(x, y)...], from one side's winch to the other's."""
    rows = [[(x, y, z - w / 2), (x, y, z + w / 2)] for x, y in line]
    m.grid('straps', 'belt yellow', rows, outward=False, angle=20)
    m.grid('straps', 'belt yellow', [r[::-1] for r in rows], outward=False, angle=20)


def loads(m):
    """What it carries: bundles of lumber, or coils of steel on their timbers."""
    with m.only(load='lumber'):
        for row, z in enumerate((-1.68, -6.62, -11.56)):
            for k in range(2):
                y = DECK + 0.09 + k * 0.80
                for q in (-1.9, 0.0, 1.9):
                    m.box('lumber', 'wood', (0, y - 0.045, z + q), (2.36, 0.088, 0.09), 0.004)
                for s in (1, -1):
                    m.box('lumber', 'lumber', (s * 0.60, y + 0.345, z), (1.17, 0.69, 4.86), 0.004)
                    # The boards' ends and edges, one line for each.
                    for j in range(18):
                        yy = y + 0.0385 * j + 0.018
                        for e in (1, -1):
                            m.box('lumber', 'lumber edge', (s * 0.60, yy + 0.019, z + e * 2.4305), (1.165, 0.0035, 0.002), 0.0)
                        m.box('lumber', 'lumber edge', (s * 1.1855, yy + 0.019, z), (0.002, 0.0035, 4.85), 0.0)
                    for j in range(8):
                        for e in (1, -1):
                            m.box('lumber', 'lumber edge', (s * 0.60 - 0.51 + j * 0.146, y + 0.345, z + e * 2.4308), (0.0035, 0.685, 0.002), 0.0)
                        m.box('lumber', 'lumber edge', (s * 0.60 - 0.51 + j * 0.146, y + 0.6905, z), (0.0035, 0.002, 4.85), 0.0)
        top = DECK + 0.09 + 0.80 + 0.70
        for i in range(10):
            z = -1.9 - i * 1.28
            if abs((z + 4.05) % 5.0) < 0.15:
                continue
            strap(m, z, [(1.272, 1.24), (1.272, DECK), (1.196, top - 0.03), (1.165, top), (-1.165, top), (-1.196, top - 0.03), (-1.272, DECK), (-1.272, 1.24)])
    with m.only(load='coils'):
        for z in (-3.2, -6.2, -9.2):
            r, w = 0.80, 1.45
            y = DECK + r + 0.055
            m.shell('steel coils', 'coil', [(0.255, -w / 2), (r - 0.012, -w / 2), (r, -w / 2 + 0.012), (r, w / 2 - 0.012), (r - 0.012, w / 2), (0.255, w / 2)], (0, y, z), (1, 0, 0), around=64, face='in')
            m.shell('steel coils', 'coil', [(0.255, -w / 2), (0.255, w / 2)], (0, y, z), (1, 0, 0), around=40)
            for s in (1, -1):
                for k in range(12):
                    m.shell('steel coils', 'seam', [(0.29 + k * 0.04, 0.0), (0.2925 + k * 0.04, 0.0012), (0.295 + k * 0.04, 0.0)], (s * w / 2, y, z), (s, 0, 0), around=48)
                m.box('steel coils', 'wood', (0, DECK + 0.075, z + s * 0.44), (2.2, 0.15, 0.14), 0.006)
                m.shell('steel coils', 'belt yellow', [(r + 0.003, -0.025), (r + 0.003, 0.025)], (s * 0.45, y, z), (1, 0, 0), around=64, face='in')
                for e in (1, -1):
                    m.tube('steel coils', 'bolt', [(s * 1.215, 1.40, z + e * 1.35), (s * 0.76, y - 0.225, z + e * 0.07), (0, y - 0.235, z + e * 0.02)], 0.012, around=6)


def trailer():
    m = Model('trailer')
    running_gear(m)
    coupler(m)
    with m.only(trailer=VANS):
        landing_gear(m, 1.14)
        rear_guard(m, 1.10)
        roof(m)
        floor(m)
        with m.only(skirts='true'):
            skirts(m)
    with m.only(trailer='flatbed'):
        landing_gear(m, 1.30)
        rear_guard(m, 1.19)
        flatbed(m)
    for kind in ('van', 'reefer'):
        with m.only(trailer=kind):
            for s in m.sides():
                box_side(m, kind)
            nose(m, kind)
            rear(m, kind)
    with m.only(trailer='reefer'):
        cooler(m)
    m.points['trailer name'] = dict(x=HALF - 0.0075, low=1.45, high=3.92, front=NOSE - 0.30, back=REAR + 0.35)
    m.points['trailer axles'] = [(0, HUB, z) for z in AXLES]
    m.points['load bed'] = dict(floor=FLOOR, front=NOSE - 0.10, back=REAR + 0.06, half=HALF - 0.05, roof=ROOF - 0.06, deck=DECK)
    return m
