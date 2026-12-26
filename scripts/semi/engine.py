"""The tractor's engine bay: a 14.8 liter straight six with its turbocharger, exhaust gas recirculation, intake and fuel system, the radiators
and fan ahead of it, and the twelve-speed automated transmission behind. The driver's (left) side is the cold side, the right the hot one."""
import math

import numpy as np

from shapes import Z
from shop import TAU, Model, circle, finer, frame, lerp, rect, rounded, spline, unit

CRANK = 0.92                    # the middle of the crankshaft, up from the road
F0, F1 = 0.90, 1.97             # the front and back of the block, back from the bumper
BORES = [0.99 + i * 0.166 for i in range(6)]
FAN = (0.0, 1.06, Z(0.635))


def block(m):
    mid, long = Z((F0 + F1) / 2), F1 - F0
    # The block: a section drawn once and pushed along, waisted between a wide crankcase and the deck.
    half = [(0.0, 1.335), (0.185, 1.335), (0.190, 1.30), (0.172, 1.27), (0.172, 1.10), (0.205, 1.05), (0.235, 0.99), (0.240, 0.80), (0.250, 0.79), (0.250, 0.765), (0.0, 0.765)]
    ring = [(x, y) for x, y in half] + [(-x, y) for x, y in half[-2:0:-1]]
    m.grid('block', 'engine', [[(x, y, z) for x, y in ring] for z in (Z(F0), Z(F1))], closed=True, caps=True, bevel=0.006, crease=25)
    for s in m.sides():
        for i, f in enumerate(BORES):
            # Each cylinder's water jacket stands out of the side a little, with a rib between it and the next.
            m.lathe('block', 'engine', [(0.066, 1.10), (0.074, 1.13), (0.074, 1.25), (0.066, 1.28)], at=(0.118, 0, Z(f)), around=22, angle=50)
            m.box('block', 'engine', (0.180, 1.14, Z(f + 0.083)), (0.05, 0.30, 0.014), 0.004)
            m.turned('block', 'bolt', [(0.022, -0.01), (0.022, 0.003), (0.018, 0.004), (0.017, 0.0), (0.0, 0.0)], (0.192, 1.19, Z(f)), (1, 0, 0), around=18)
            m.box('block', 'engine', (0.226, 0.90, Z(f + 0.083)), (0.040, 0.20, 0.016), 0.005)
        for i in range(14):
            m.bolt('pan bolts', (0.243, 0.777, Z(F0 + 0.03 + i * (long - 0.06) / 13)), (0, -1, 0), 0.007)
        m.box('block', 'engine', (0.238, 0.965, mid), (0.018, 0.020, long - 0.04), 0.004)
    # The head, the cam carrier on it, and the black cover over all.
    m.box('head', 'engine', (0, 1.395, mid), (0.40, 0.11, long - 0.01), 0.008)
    m.box('head', 'engine metal', (0, 1.462, mid), (0.415, 0.026, long + 0.01), 0.005)
    for s in m.sides():
        for i, f in enumerate(BORES):
            m.box('head', 'engine', (0.196, 1.395, Z(f)), (0.03, 0.085, 0.095), 0.008)
            m.bolt('head', (0.202, 1.355, Z(f + 0.083)), (1, 0, 0), 0.009)
    rows = []
    for f, k in ((F0 - 0.012, 0.0), (F0 - 0.002, 0.7), (F0 + 0.03, 1.0), (F1 - 0.03, 1.0), (F1 + 0.002, 0.7), (F1 + 0.012, 0.0)):
        top, w = 1.545 + 0.092 * k, 0.176 + 0.022 * k
        rows.append([(-w - 0.006, 1.474, Z(f)), (-w, 1.55, Z(f)), (-w + 0.045, top - 0.012, Z(f)), (-w + 0.075, top, Z(f)), (w - 0.075, top, Z(f)), (w - 0.045, top - 0.012, Z(f)), (w, 1.55, Z(f)), (w + 0.006, 1.474, Z(f))])
    m.grid('valve cover', 'engine cover', rows, closed=True, caps=True, bevel=0.007, segments=3, crease=18)
    for i in range(7):
        f = F0 + 0.10 + i * (long - 0.20) / 6
        for x in (-0.085, 0.085):
            m.box('valve cover', 'engine cover', (x, 1.640, Z(f)), (0.055, 0.010, 0.020), 0.004)
        for s in m.sides():
            m.bolt('valve cover', (0.200, 1.478, Z(f)), (0, 1, 0), 0.007)
            m.box('valve cover', 'engine cover', (0.187, 1.52, Z(f)), (0.018, 0.07, 0.016), 0.004)
    m.box('valve cover', 'engine metal', (0, 1.640, mid), (0.085, 0.008, 0.62), 0.003)
    m.lathe('valve cover', 'yellow', [(0.040, 1.632), (0.040, 1.662), (0.034, 1.668), (0.0, 1.669)], at=(0.0, 0, Z(F1 - 0.10)), around=12, angle=20)
    m.points['engine name'] = [[(x, 1.6448, z) for z in np.linspace(mid - 0.27, mid + 0.27, 6)] for x in (-0.030, 0.030)]
    # The pan: shallow over the axle, deep behind it.
    prof = [(Z(F0 + 0.01), 0.765), (Z(F0 + 0.01), 0.665), (Z(1.50), 0.655), (Z(1.60), 0.46), (Z(F1 - 0.02), 0.455), (Z(F1 - 0.01), 0.765)]
    m.side('oil pan', 'black', prof, -0.20, 0.20, bevel=0.025, segments=3)
    m.box('oil pan', 'black', (0, 0.762, mid), (0.485, 0.016, long - 0.01), 0.004)
    m.turned('oil pan', 'bolt', [(0.016, 0), (0.016, 0.012), (0.012, 0.014), (0.0, 0.014)], (0.0, 0.457, Z(1.80)), (0, -1, 0), around=6)


def gears(m):
    """The gear train's case and the flywheel housing at the back, and the front cover."""
    out = rounded([(-0.26, 0.74), (0.26, 0.74), (0.285, 1.05), (0.22, 1.42), (-0.22, 1.42), (-0.285, 1.05)], 0.06, 5)
    m.raw('gear case', 'engine metal', [(x, y, Z(F1)) for x, y in out] + [(x, y, Z(F1 + 0.10)) for x, y in out], prism(len(out)), bevel=0.010)
    m.turned('gear case', 'engine', [(0.265, 0), (0.275, 0.02), (0.275, 0.12), (0.262, 0.135)], (0, CRANK, Z(F1 + 0.085)), (0, 0, -1), around=48, bevel=0.003)
    for i in range(16):
        a = i / 16 * TAU
        m.bolt('gear case', (0.262 * math.cos(a), CRANK + 0.262 * math.sin(a), Z(F1 + 0.215)), (0, 0, -1), 0.008)
    front_ = rounded([(-0.21, 0.76), (0.21, 0.76), (0.225, 1.00), (0.19, 1.33), (-0.19, 1.33), (-0.225, 1.00)], 0.05, 5)
    m.raw('front cover', 'engine metal', [(x, y, Z(F0)) for x, y in front_] + [(x, y, Z(F0 - 0.045)) for x, y in front_], prism(len(front_)), bevel=0.008)
    for x, y in front_[::4]:
        m.bolt('front cover', (x * 0.94, 1.045 + (y - 1.045) * 0.95, Z(F0 - 0.045)), (0, 0, 1), 0.006)


def prism(n):
    return [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]


def pulley(m, part, x, y, r, z, wide=0.036, mat='black', on=None, hub=True):
    prof = [(r * 0.35, -wide * 0.4), (r - 0.008, -wide * 0.42), (r + 0.004, -wide / 2), (r + 0.004, -wide / 2 + 0.003)]
    n = 6
    for i in range(n):
        a = -wide / 2 + 0.004 + (i + 0.5) * (wide - 0.008) / n
        prof += [(r, a - 0.0012), (r - 0.003, a), (r, a + 0.0012)]
    prof += [(r + 0.004, wide / 2 - 0.003), (r + 0.004, wide / 2), (r - 0.008, wide * 0.42), (r * 0.8, wide * 0.1), (r * 0.45, wide * 0.1), (r * 0.35, wide * 0.5), (r * 0.1, wide * 0.55)]
    m.turned(part, mat, prof, (x, y, z), (0, 0, 1), around=36, angle=30)
    if hub:
        m.bolt(part, (x, y, z + wide * 0.55), (0, 0, 1), min(0.016, r * 0.2))


def belt(m, wheels, z, wide=0.030, thick=0.006):
    """A belt round the outside of `wheels` [(x, y, r)...], taken in order (counterclockwise)."""
    path, n = [], len(wheels)
    for i in range(n):
        (x0, y0, r0), (x1, y1, r1), (x2, y2, r2) = wheels[i - 1], wheels[i], wheels[(i + 1) % n]

        def leave(xa, ya, ra, xb, yb, rb):
            d = math.hypot(xb - xa, yb - ya)
            return math.atan2(yb - ya, xb - xa) - math.pi / 2 + math.asin((rb - ra) / d) * -1
        a, b = leave(x0, y0, r0, x1, y1, r1), leave(x1, y1, r1, x2, y2, r2)
        while b < a - 1e-6:
            b += TAU
        if b - a > TAU:
            b -= TAU
        k = max(2, int((b - a) / 0.16))
        path += [(x1 + (r1 + 0.002) * math.cos(a + (b - a) * j / k), y1 + (r1 + 0.002) * math.sin(a + (b - a) * j / k)) for j in range(k + 1)]
    P = np.array(path)
    t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    N = np.stack([t[:, 1], -t[:, 0]], 1)
    rows = [[(*p, z - wide / 2), (*(p + q * thick), z - wide / 2), (*(p + q * thick), z + wide / 2), (*p, z + wide / 2)] for p, q in zip(P, N)]
    rows.append(rows[0])
    m.grid('belt', 'rubber', rows, closed=True, angle=40)


def front_drive(m):
    z = Z(F0 - 0.085)
    with m.on('crank'):
        m.turned('crank pulley', 'black', [(0.03, -0.045), (0.128, -0.045), (0.132, -0.04), (0.132, -0.022), (0.118, -0.02), (0.118, 0.02), (0.112, 0.024), (0.07, 0.012), (0.05, 0.03), (0.0, 0.03)], (0, CRANK, z), (0, 0, 1), around=44)
        for i in range(8):
            a = i / 8 * TAU
            m.bolt('crank pulley', (0.055 * math.cos(a), CRANK + 0.055 * math.sin(a), z + 0.022), (0, 0, 1), 0.008)
    spots = {'fan': (0.0, 1.235, 0.085), 'pump': (-0.205, 1.115, 0.070), 'alternator': (0.300, 1.300, 0.036), 'cooler': (0.300, 0.930, 0.062), 'idler': (0.165, 1.085, 0.040)}
    for k in ('pump', 'alternator', 'cooler', 'idler', 'fan'):
        x, y, r = spots[k]
        pulley(m, 'pulleys', x, y, r, z, mat='engine metal' if k == 'idler' else 'black')
    belt(m, [(0, CRANK, 0.118), spots['cooler'], spots['alternator'], spots['fan'], spots['pump']], z)
    # The water pump, the alternator, and the air conditioner's compressor.
    x, y, _ = spots['pump']
    m.turned('water pump', 'engine metal', [(0.080, 0), (0.092, 0.012), (0.092, 0.04), (0.07, 0.05), (0.035, 0.055)], (x, y, Z(F0 - 0.015)), (0, 0, 1), around=28)
    m.tube('hoses', 'rubber', [(x - 0.06, y - 0.03, Z(F0 - 0.01)), (x - 0.13, y - 0.12, Z(F0 - 0.05)), (x - 0.15, y - 0.32, Z(0.68)), (-0.33, 0.62, Z(0.50))], 0.032, around=14, smooth_path=24)
    x, y, _ = spots['alternator']
    m.turned('alternator', 'engine metal', [(0.045, 0), (0.078, 0.008), (0.086, 0.025), (0.086, 0.115), (0.075, 0.14), (0.05, 0.15), (0.0, 0.15)], (x, y, Z(F0 - 0.045)), (0, 0, -1), around=30)
    for i in range(12):
        a = i / 12 * TAU
        m.box('alternator', 'black', (x + 0.083 * math.cos(a), y + 0.083 * math.sin(a), Z(F0 + 0.025)), (0.012, 0.012, 0.05), 0.002, turn=(0, 0, a))
    m.box('alternator', 'engine metal', (x - 0.085, y - 0.03, Z(F0 + 0.02)), (0.09, 0.05, 0.06), 0.008)
    x, y, _ = spots['cooler']
    m.turned('air conditioner', 'engine metal', [(0.055, 0), (0.062, 0.01), (0.062, 0.05), (0.057, 0.055), (0.062, 0.06), (0.062, 0.15), (0.05, 0.165), (0.0, 0.165)], (x, y, Z(F0 - 0.055)), (0, 0, -1), around=28)
    for d in (0.02, -0.02):
        m.tube('hoses', 'black', [(x + 0.02, y + 0.055, Z(F0 + 0.06 + d)), (x + 0.06, y + 0.18, Z(F0 + 0.05 + d)), (x + 0.11, y + 0.24, Z(0.80 + d)), (0.42, 1.27, Z(0.50 + d))], 0.010, around=8, smooth_path=22)
    # The fan, on its clutch.
    x, y, zz = FAN
    m.turned('fan hub', 'engine metal', [(0.05, 0), (0.05, 0.09), (0.04, 0.10)], (0, 1.235, z - 0.02), (0, 0, 1), around=24)
    m.box('fan hub', 'engine metal', (0, 1.15, z + 0.03), (0.09, 0.24, 0.05), 0.012)
    with m.on('fan'):
        m.turned('fan', 'engine metal', [(0.03, -0.09), (0.098, -0.045), (0.105, -0.035), (0.105, 0.006), (0.09, 0.022), (0.04, 0.026), (0.0, 0.026)], FAN, (0, 0, 1), around=36)
        for i in range(24):
            a = i / 24 * TAU
            m.box('fan', 'engine metal', (x + 0.078 * math.cos(a), y + 0.078 * math.sin(a), zz + 0.024), (0.04, 0.004, 0.014), 0.001, turn=(0, 0, a))
        m.turned('fan', 'black', [(0.112, -0.03), (0.150, -0.026), (0.155, 0.0), (0.150, 0.026), (0.112, 0.03), (0.104, 0.0)], FAN, (0, 0, 1), around=36)
        for i in range(9):
            a = i / 9 * TAU
            rows = []
            for r in np.linspace(0.145, 0.405, 9):
                t = (r - 0.145) / 0.26
                w, twist, sweep = 0.052 + 0.045 * math.sin(math.pi * min(1, t * 0.75)), 0.80 - 0.28 * t, 0.30 * t * t
                row = []
                for q, h in ((-1, 0), (-0.5, 0.010), (0.1, 0.012), (0.7, 0.006), (1, 0), (0.6, -0.001), (0, 0.004), (-0.5, 0.003)):
                    u, d = q * w, h
                    along, deep = u * math.cos(twist) - d * math.sin(twist), u * math.sin(twist) + d * math.cos(twist)
                    b = a + sweep + along / r
                    row.append((x + r * math.cos(b), y + r * math.sin(b), zz + deep * 0.75))
                rows.append(row)
            m.grid('fan', 'black', rows, closed=True, caps=True, angle=50)


def turbo(m):
    """The hot side: manifold, turbocharger, heat shields, exhaust gas cooler and the pipes to and from them."""
    x0 = -0.245
    for i, f in enumerate(BORES):
        m.tube('exhaust manifold', 'manifold', [(-0.20, 1.395, Z(f)), (-0.235, 1.393, Z(f)), (x0 - 0.028, 1.365, Z(f + (1.40 - f) * 0.10)), (x0 - 0.036, 1.335, Z(f + (1.40 - f) * 0.16))], 0.031, around=14, smooth_path=10)
        m.box('exhaust manifold', 'manifold', (-0.214, 1.395, Z(f)), (0.014, 0.085, 0.10), 0.006)
        for d in (-0.034, 0.034):
            m.bolt('exhaust manifold', (-0.221, 1.395 + d, Z(f + d * 1.1)), (-1, 0, 0), 0.007)
    m.tube('exhaust manifold', 'manifold', [(x0 - 0.040, 1.325, Z(f)) for f in np.linspace(BORES[0] - 0.03, BORES[5] + 0.03, 10)], [0.030, 0.038, 0.040, 0.042, 0.044, 0.044, 0.042, 0.040, 0.038, 0.030], around=16)
    for f in (1.18, 1.56):
        m.turned('exhaust manifold', 'manifold', [(0.049, -0.012), (0.053, -0.008), (0.053, 0.008), (0.049, 0.012)], (x0 - 0.040, 1.325, Z(f)), (0, 0, 1), around=18)
    # The turbocharger hangs under the middle of it, its shaft fore and aft.
    c = np.array([-0.365, 1.14, Z(1.42)])
    m.tube('turbocharger', 'manifold', [(x0 - 0.045, 1.31, c[2] - 0.01), (x0 - 0.075, 1.25, c[2] - 0.03), tuple(c + (0.045, 0.045, -0.055))], [0.045, 0.045, 0.040], around=16, smooth_path=10)
    volute(m, 'manifold', c + (0, 0, -0.060), 0.082, 0.048, -1, -0.5)
    m.turned('turbocharger', 'manifold', [(0.088, -0.045), (0.094, -0.02), (0.094, 0.02), (0.075, 0.04), (0.066, 0.075), (0.072, 0.079), (0.072, 0.092), (0.060, 0.094)], c + (0, 0, -0.06), (0, 0, -1), around=30)
    m.turned('turbocharger', 'engine', [(0.055, -0.045), (0.055, 0.045)], c, (0, 0, 1), around=22)
    volute(m, 'engine metal', c + (0, 0, 0.075), 0.088, 0.044, 1, 2.0)
    m.turned('turbocharger', 'engine metal', [(0.096, -0.035), (0.100, 0.0), (0.092, 0.032), (0.062, 0.045), (0.060, 0.090), (0.066, 0.094), (0.066, 0.104), (0.056, 0.106)], c + (0, 0, 0.075), (0, 0, 1), around=30)
    for a in range(8):
        q = a / 8 * TAU
        m.bolt('turbocharger', c + (0.074 * math.cos(q), 0.074 * math.sin(q), 0.032), (0, 0, 1), 0.006)
    m.tube('turbocharger', 'engine metal', [tuple(c + (0.02, 0.055, 0)), tuple(c + (0.08, 0.10, 0.03)), (-0.22, 1.10, c[2] + 0.08)], 0.010, around=8, smooth_path=12)
    m.tube('turbocharger', 'engine metal', [tuple(c + (0.02, -0.05, 0)), tuple(c + (0.06, -0.16, 0)), (-0.24, 0.90, c[2])], 0.016, around=10, smooth_path=12)
    m.lathe('turbocharger', 'engine metal', [(0.034, -0.03), (0.036, 0.0), (0.030, 0.026), (0.0, 0.03)], at=tuple(c + (-0.10, 0.10, 0.05)), axis='z', around=20)
    # Air in, from the filter at the back on the right, and pressed air out to the cooler in front.
    m.tube('intake duct', 'rubber', [tuple(c + (0, 0, 0.172)), tuple(c + (-0.01, 0.01, 0.24)), tuple(c + (-0.14, 0.10, 0.26)), (-0.62, 1.36, Z(1.24)), (-0.66, 1.42, Z(1.36))], [0.062, 0.064, 0.070, 0.078, 0.085], around=20, smooth_path=30)
    m.tube('charge pipes', 'engine metal', [tuple(c + (-0.02, -0.12, 0.075)), tuple(c + (-0.05, -0.17, 0.10)), (-0.44, 0.96, Z(1.10)), (-0.47, 1.02, Z(0.80)), (-0.455, 1.10, Z(0.52)), (-0.455, 1.10, Z(0.38))], 0.047, around=18, smooth_path=34)
    m.tube('charge pipes', 'engine metal', [(0.455, 1.10, Z(0.38)), (0.455, 1.10, Z(0.52)), (0.47, 1.13, Z(0.72)), (0.44, 1.34, Z(0.92)), (0.345, 1.42, Z(1.02)), (0.315, 1.40, Z(1.12))], 0.047, around=18, smooth_path=34)
    for p, w in (((-0.462, 1.06, Z(0.66)), (0, 0.25, 1)), ((0.465, 1.115, Z(0.62)), (0, 0.1, 1))):
        m.turned('charge pipes', 'rubber', [(0.050, -0.05), (0.053, -0.045), (0.050, -0.02), (0.055, 0.0), (0.050, 0.02), (0.053, 0.045), (0.050, 0.05)], p, w, around=20, angle=70)
        for d in (-0.036, 0.036):
            m.turned('charge pipes', 'bolt', [(0.054, -0.006), (0.056, -0.005), (0.056, 0.005), (0.054, 0.006)], np.array(p) + unit(w) * d, w, around=20)
    # The exhaust, back from the turbine and down to the box under the cab.
    m.tube('downpipe', 'exhaust', [tuple(c + (0, 0, -0.145)), tuple(c + (-0.01, -0.01, -0.24)), (-0.42, 1.02, Z(1.80)), (-0.56, 0.82, Z(1.93)), (-0.66, 0.74, Z(2.03))], 0.060, around=20, smooth_path=34)
    m.turned('downpipe', 'exhaust', [(0.062, -0.05), (0.068, -0.045), (0.062, -0.03), (0.068, -0.015), (0.062, 0), (0.068, 0.015), (0.062, 0.03), (0.068, 0.045), (0.062, 0.05)], (-0.395, 1.09, Z(1.72)), (0.08, 0.35, 1), around=24, angle=80)
    # The gas cooler: a long bright case up beside the cover, its valve at the front, and the pipe across to the cold side.
    m.box('gas cooler', 'exhaust', (-0.300, 1.505, Z(1.47)), (0.115, 0.105, 0.68), 0.018, segments=3)
    for f in (1.18, 1.37, 1.57, 1.76):
        m.box('gas cooler', 'exhaust', (-0.300, 1.505, Z(f)), (0.123, 0.113, 0.014), 0.004)
    m.tube('gas cooler', 'exhaust', [(-0.300, 1.505, Z(1.80)), (-0.300, 1.50, Z(1.88)), (-0.310, 1.42, Z(1.91)), (-0.295, 1.34, Z(1.86))], 0.040, around=16, smooth_path=16)
    m.tube('gas cooler', 'exhaust', [(-0.300, 1.505, Z(1.14)), (-0.29, 1.51, Z(1.02)), (-0.20, 1.50, Z(0.845)), (0.0, 1.475, Z(0.825)), (0.20, 1.45, Z(0.86)), (0.285, 1.42, Z(1.00))], 0.034, around=16, smooth_path=40)
    m.box('gas cooler', 'engine metal', (-0.315, 1.44, Z(1.085)), (0.09, 0.10, 0.10), 0.012)
    m.lathe('gas cooler', 'black', [(0.034, 0), (0.034, 0.05), (0.028, 0.056), (0.0, 0.056)], at=(-0.315, 1.36, Z(1.085)), around=18)


def volute(m, mat, at, R, r, way, start):
    """A snail: a tube that grows round once and leaves along a tangent."""
    at = np.array(at)
    pts, rad = [], []
    for i in range(27):
        t = i / 26
        a = start + way * t * TAU * 0.93
        k = r * (0.42 + 0.58 * t)
        q = R + k * 0.35
        pts.append(at + (q * math.cos(a), q * math.sin(a), 0))
        rad.append(k)
    t = unit(pts[-1] - pts[-2])
    pts += [pts[-1] + t * 0.05, pts[-1] + t * 0.09]
    rad += [rad[-1], rad[-1] * 1.02]
    m.tube('turbocharger', mat, pts, rad, around=16, angle=50)
    m.turned('turbocharger', mat, [(r * 1.0, -0.006), (r * 1.22, -0.005), (r * 1.22, 0.008), (r * 1.0, 0.009)], pts[-1], t, around=20)


def cold_side(m):
    """The driver's side: intake manifold, fuel filters and pump, the controller, starter, compressor, oil module and wiring."""
    m.box('intake manifold', 'engine metal', (0.268, 1.405, Z(1.46)), (0.115, 0.115, 0.96), 0.022, segments=3)
    for i, f in enumerate(BORES):
        m.box('intake manifold', 'engine metal', (0.222, 1.395, Z(f)), (0.06, 0.09, 0.10), 0.012)
        m.box('intake manifold', 'engine metal', (0.326, 1.405, Z(f + 0.02)), (0.012, 0.10, 0.012), 0.003)
        m.bolt('intake manifold', (0.30, 1.464, Z(f)), (0, 1, 0), 0.007)
    m.turned('intake manifold', 'engine metal', [(0.055, -0.02), (0.055, 0.05), (0.062, 0.055), (0.062, 0.07)], (0.305, 1.40, Z(1.12)), (0, 0, 1), around=22)
    m.box('intake manifold', 'black', (0.375, 1.40, Z(1.12)), (0.07, 0.075, 0.075), 0.008)
    # The fuel rail and its six pipes over the manifold, and the pump that fills it.
    m.rod('fuel rail', 'engine metal', (0.245, 1.500, Z(BORES[0] - 0.03)), (0.245, 1.500, Z(BORES[5] + 0.03)), 0.016, around=12, bevel=0.003)
    for f in BORES:
        m.tube('fuel rail', 'bolt', [(0.245, 1.51, Z(f)), (0.243, 1.545, Z(f + 0.01)), (0.215, 1.545, Z(f + 0.02)), (0.190, 1.500, Z(f + 0.025))], 0.0045, around=6, smooth_path=10)
        m.turned('fuel rail', 'bolt', [(0.009, 0), (0.009, 0.014)], (0.245, 1.512, Z(f)), (0, 1, 0), around=6, angle=20)
    m.box('fuel pump', 'engine metal', (0.277, 1.043, Z(1.763)), (0.12, 0.17, 0.20), 0.015)
    m.lathe('fuel pump', 'engine metal', [(0.034, 1.12), (0.034, 1.18), (0.026, 1.19), (0.0, 1.19)], at=(0.285, 0, Z(1.72)), around=18)
    m.lathe('fuel pump', 'engine metal', [(0.034, 1.12), (0.034, 1.18), (0.026, 1.19), (0.0, 1.19)], at=(0.285, 0, Z(1.81)), around=18)
    m.tube('fuel rail', 'bolt', [(0.285, 1.19, Z(1.72)), (0.31, 1.25, Z(1.74)), (0.345, 1.38, Z(1.80)), (0.30, 1.50, Z(1.88)), (0.245, 1.50, Z(1.86))], 0.006, around=8, smooth_path=24)
    # Fuel filters: a cast head with three canisters, the middle one clear.
    m.box('fuel filters', 'engine metal', (0.300, 1.275, Z(1.42)), (0.13, 0.055, 0.34), 0.012)
    for f, mat, r in ((1.31, 'black', 0.047), (1.42, 'bowl', 0.050), (1.53, 'black', 0.047)):
        m.lathe('fuel filters', mat, [(r, 1.265), (r, 1.14), (r - 0.006, 1.12), (0.016, 1.110), (0.012, 1.095), (0.0, 1.095)], at=(0.318, 0, Z(f)), around=26)
        m.lathe('fuel filters', 'black', [(r + 0.004, 1.298), (r + 0.004, 1.32), (r - 0.008, 1.33), (0.018, 1.332), (0.018, 1.345), (0.0, 1.346)], at=(0.318, 0, Z(f)), around=12, angle=25)
    # The controller, bolted to the block on rubber, and its two plugs.
    m.box('controller', 'engine metal', (0.262, 1.06, Z(1.45)), (0.045, 0.17, 0.27), 0.008)
    for i in range(9):
        m.box('controller', 'engine metal', (0.288, 1.06, Z(1.345 + i * 0.026)), (0.010, 0.15, 0.006), 0.002)
    for d in (-0.055, 0.055):
        m.box('controller', 'black', (0.292, 0.985, Z(1.45 + d)), (0.05, 0.05, 0.085), 0.008)
        m.tube('wiring', 'loom', [(0.31, 0.985, Z(1.45 + d)), (0.335, 0.96, Z(1.45 + d * 1.6)), (0.33, 0.99, Z(1.60 + d)), (0.315, 1.18, Z(1.655)), (0.335, 1.33, Z(1.62)), (0.332, 1.475, Z(1.50 + d * 3))], 0.014, around=8, smooth_path=30)
    m.tube('wiring', 'loom', [(0.332, 1.472, Z(f)) for f in np.linspace(1.00, 1.95, 14)], 0.013, around=8)
    for f in BORES:
        m.tube('wiring', 'loom', [(0.332, 1.475, Z(f + 0.05)), (0.30, 1.52, Z(f + 0.05)), (0.22, 1.535, Z(f + 0.045)), (0.185, 1.51, Z(f + 0.045))], 0.006, around=6, smooth_path=10)
    m.tube('wiring', 'loom', [(0.332, 1.472, Z(1.95)), (0.36, 1.55, Z(1.84 + 0.10)), (0.42, 1.70, Z(1.80)), (0.52, 1.82, Z(1.80))], 0.016, around=8, smooth_path=16)
    # The starter, low at the back; the air compressor over it; the oil cooler and filter ahead.
    m.turned('starter', 'black', [(0.050, 0), (0.054, 0.01), (0.054, 0.20), (0.046, 0.215), (0.0, 0.217)], (0.295, 0.80, Z(1.98)), (0, 0, 1), around=26)
    m.turned('starter', 'black', [(0.030, 0), (0.030, 0.12), (0.024, 0.13), (0.0, 0.13)], (0.312, 0.875, Z(1.96)), (0, 0, 1), around=20)
    for d in (0.01, -0.012):
        m.bolt('starter', (0.312 + d, 0.875 + d, Z(1.83)), (0, 0, 1), 0.006, mat='copper')
    m.tube('wiring', 'red', [(0.322, 0.885, Z(1.825)), (0.36, 0.87, Z(1.78)), (0.40, 0.80, Z(1.86)), (0.42, 0.78, Z(2.0))], 0.009, around=8, smooth_path=16)
    m.box('air compressor', 'engine', (0.330, 1.00, Z(1.955)), (0.13, 0.15, 0.11), 0.012)
    for i in range(6):
        m.box('air compressor', 'engine metal', (0.330, 1.09 + i * 0.013, Z(1.955)), (0.13, 0.006, 0.11), 0.002)
    m.box('air compressor', 'engine metal', (0.330, 1.178, Z(1.955)), (0.12, 0.022, 0.10), 0.006)
    m.tube('air compressor', 'bolt', [(0.36, 1.19, Z(1.955)), (0.39, 1.24, Z(1.96)), (0.45, 1.20, Z(1.90)), (0.47, 0.98, Z(1.92))], 0.010, around=8, smooth_path=16)
    m.box('oil module', 'engine metal', (0.258, 0.96, Z(1.14)), (0.06, 0.22, 0.26), 0.012)
    m.lathe('oil module', 'black', [(0.052, 1.22), (0.052, 1.06), (0.046, 1.045), (0.0, 1.045)], at=(0.325, 0, Z(1.07)), around=26)
    m.lathe('oil module', 'black', [(0.056, 1.22), (0.056, 1.245), (0.046, 1.255), (0.020, 1.257), (0.020, 1.272), (0.0, 1.273)], at=(0.325, 0, Z(1.07)), around=12, angle=25)
    for i in range(7):
        m.box('oil module', 'engine metal', (0.292, 0.90 + i * 0.018, Z(1.20)), (0.014, 0.006, 0.14), 0.002)
    m.tube('dipstick', 'bolt', [(0.24, 0.80, Z(1.25)), (0.36, 0.95, Z(1.245)), (0.365, 1.20, Z(1.235)), (0.355, 1.52, Z(1.22))], 0.008, around=8, smooth_path=16)
    m.tube('dipstick', 'yellow', [(0.355, 1.52, Z(1.22)), (0.355, 1.55, Z(1.22)), (0.355, 1.565, Z(1.20)), (0.355, 1.555, Z(1.18)), (0.355, 1.53, Z(1.20))], 0.006, around=8, smooth_path=12)


def cooling(m):
    """The radiators ahead of the engine, the fan's shroud, and the coolant's tank and hoses."""
    for f, w, y0, y1, d, mat in ((0.405, 0.40, 0.46, 1.34, 0.055, 'radiator'), (0.335, 0.40, 0.55, 1.30, 0.045, 'charge cooler'), (0.292, 0.36, 0.66, 1.22, 0.018, 'radiator')):
        m.box('radiator', mat, (0, (y0 + y1) / 2, Z(f)), (2 * w, y1 - y0, d), 0.002)
        n = int((y1 - y0) / 0.021)
        for i in range(n):
            m.box('radiator', mat, (0, y0 + (i + 0.5) * (y1 - y0) / n, Z(f - d / 2)), (2 * w - 0.01, 0.0045, 0.006), 0.0)
    for s in m.sides():
        m.box('radiator', 'black', (0.440, 0.90, Z(0.405)), (0.085, 0.90, 0.085), 0.014, segments=3)
        m.box('radiator', 'engine metal', (0.440, 0.925, Z(0.330)), (0.082, 0.76, 0.062), 0.016, segments=3)
        for i in range(7):
            m.box('radiator', 'black', (0.440, 0.56 + i * 0.113, Z(0.405)), (0.092, 0.012, 0.092), 0.003)
        m.turned('radiator', 'engine metal', [(0.05, 0), (0.05, 0.05)], (0.455, 1.10, Z(0.36)), (0, 0, -1), around=20)
        m.box('radiator', 'black', (0.505, 0.92, Z(0.41)), (0.035, 0.96, 0.10), 0.006)
    m.box('radiator', 'black', (0, 1.372, Z(0.40)), (0.96, 0.05, 0.10), 0.01)
    m.box('radiator', 'black', (0, 0.44, Z(0.40)), (1.00, 0.05, 0.12), 0.01)
    # The shroud goes from the core's square to a ring round the fan.
    n, sq, ringy = 48, [], []
    for i in range(n):
        a = i / n * TAU
        c, s_ = math.cos(a), math.sin(a)
        k = (abs(c / 0.42) ** 12 + abs(s_ / 0.435) ** 12) ** (-1 / 12)
        sq.append((c * k, 0.90 + s_ * k, Z(0.445)))
        ringy.append((FAN[0] + 0.425 * c, FAN[1] + 0.425 * s_, Z(0.585)))
    ring2 = [(x, y, Z(0.655)) for x, y, _ in ringy]
    for f in ('out', 'in'):
        rows = [sq, ringy, ring2] if f == 'in' else [ring2, ringy, sq]
        m.grid('fan shroud', 'black', rows, closed=True, outward=False, angle=30)
    # Hoses, and the white tank they all come from.
    m.tube('hoses', 'rubber', [(-0.10, 1.40, Z(0.89)), (-0.14, 1.42, Z(0.80)), (-0.26, 1.40, Z(0.62)), (-0.33, 1.33, Z(0.46))], 0.030, around=14, smooth_path=20)
    m.box('thermostat', 'engine metal', (-0.10, 1.40, Z(0.885)), (0.13, 0.10, 0.07), 0.014)
    t = (0.70, 1.60, Z(1.66))
    m.box('coolant tank', 'tank white', t, (0.30, 0.22, 0.19), 0.035, segments=4)
    m.lathe('coolant tank', 'black', [(0.034, 1.70), (0.034, 1.735), (0.028, 1.742), (0.0, 1.742)], at=(t[0] - 0.06, 0, t[2]), around=14, angle=25)
    m.box('coolant tank', 'coolant', (t[0], t[1] - 0.045, t[2] + 0.0955), (0.22, 0.09, 0.003), 0.001)
    m.tube('hoses', 'rubber', [(0.62, 1.50, t[2]), (0.56, 1.38, t[2] + 0.02), (0.44, 1.10, Z(1.50)), (0.36, 0.72, Z(1.10)), (0.30, 0.66, Z(0.60)), (0.30, 0.62, Z(0.48))], 0.018, around=10, smooth_path=34)
    m.tube('hoses', 'rubber', [(0.60, 1.70, t[2] + 0.06), (0.52, 1.72, Z(1.50)), (0.42, 1.60, Z(1.10)), (0.30, 1.46, Z(0.62)), (0.24, 1.36, Z(0.46))], 0.010, around=8, smooth_path=34)


def bay(m):
    """What else is under the hood: the air filter, the washer's and the steering's bottles."""
    c = np.array([-0.70, 1.50, Z(1.52)])
    m.turned('air cleaner', 'black', [(0.13, -0.02), (0.142, 0.0), (0.142, 0.30), (0.150, 0.305), (0.150, 0.33), (0.135, 0.345), (0.0, 0.35)], c + (0, 0, 0.16), (0, 0, -1), around=36)
    for d in (0.06, 0.14, 0.22):
        m.turned('air cleaner', 'black', [(0.142, -0.006), (0.148, -0.003), (0.148, 0.003), (0.142, 0.006)], c + (0, 0, 0.16 - d), (0, 0, -1), around=36)
    for i in range(4):
        a = i / 4 * TAU + 0.6
        m.box('air cleaner', 'bolt', c + (0.150 * math.cos(a), 0.150 * math.sin(a), -0.155), (0.012, 0.03, 0.05), 0.003, turn=(0, 0, a))
    m.box('air cleaner', 'black', c + (-0.10, 0.10, 0.0), (0.16, 0.10, 0.22), 0.03)
    m.box('washer bottle', 'tank white', (0.72, 1.33, Z(1.72)), (0.24, 0.22, 0.13), 0.03, segments=3)
    m.lathe('washer bottle', 'blue', [(0.026, 1.43), (0.026, 1.46), (0.020, 1.466), (0.0, 1.466)], at=(0.78, 0, Z(1.72)), around=16)
    m.lathe('steering bottle', 'black', [(0.052, 1.20), (0.055, 1.22), (0.055, 1.33), (0.050, 1.34), (0.028, 1.345), (0.028, 1.365), (0.0, 1.367)], at=(0.52, 0, Z(1.30)), around=24)
    m.tube('hoses', 'rubber', [(0.52, 1.20, Z(1.30)), (0.53, 1.08, Z(1.24)), (0.52, 0.92, Z(1.00)), (0.50, 0.86, Z(0.90))], 0.012, around=8, smooth_path=16)


def transmission(m):
    """The transmission: bell housing, ribbed case, the shifting module on top, and the flange behind."""
    y, z0 = CRANK - 0.02, Z(2.185)
    at = (0, y, z0)
    m.turned('transmission', 'gearbox', [(0.262, 0), (0.268, 0.012), (0.262, 0.03), (0.235, 0.09), (0.195, 0.19), (0.188, 0.21)], at, (0, 0, -1), around=48)
    rows = []
    for d, w, h, q in ((0.20, 0.188, 0.188, 2.4), (0.24, 0.198, 0.195, 3.2), (0.50, 0.198, 0.195, 3.6), (0.54, 0.190, 0.186, 3.2), (0.56, 0.176, 0.172, 2.8), (0.76, 0.160, 0.158, 2.4), (0.80, 0.110, 0.110, 2.0), (0.86, 0.075, 0.075, 2.0)):
        row = []
        for i in range(44):
            a = i / 44 * TAU
            c, s = math.cos(a), math.sin(a)
            r = (abs(c) ** q + abs(s) ** q) ** (-1 / q)
            row.append((w * r * c, y - 0.015 + h * r * s, z0 - d))
        rows.append(row)
    m.grid('transmission', 'gearbox', rows, closed=True, caps=True, angle=35)
    for d in (0.27, 0.32, 0.37, 0.42, 0.47, 0.60, 0.66, 0.72):
        w = 0.202 if d < 0.55 else 0.170
        for s in m.sides():
            m.box('transmission', 'gearbox', (w, y - 0.02, z0 - d), (0.012, 0.26, 0.010), 0.003)
        m.box('transmission', 'gearbox', (0, y - 0.015 - w, z0 - d), (0.24, 0.012, 0.010), 0.003)
    for d in (0.245, 0.555):
        for i in range(14):
            a = (i + 0.5) / 14 * TAU
            r = 0.208 if d < 0.4 else 0.200
            m.bolt('transmission', (r * math.cos(a), y - 0.015 + r * math.sin(a), z0 - d), (0, 0, -1), 0.007)
    m.box('transmission', 'gearbox', (0.02, y + 0.205, z0 - 0.42), (0.20, 0.07, 0.30), 0.016)
    m.box('transmission', 'black', (0.02, y + 0.243, z0 - 0.40), (0.16, 0.02, 0.22), 0.008)
    m.turned('transmission', 'gearbox', [(0.05, 0), (0.05, 0.13), (0.04, 0.14), (0.0, 0.14)], (-0.12, y + 0.17, z0 - 0.30), (0, 0, -1), around=22)
    m.turned('transmission', 'bolt', [(0.09, 0), (0.09, 0.018), (0.05, 0.022), (0.05, 0.05)], (0, y - 0.015, z0 - 0.85), (0, 0, -1), around=30)
    for s in m.sides():
        m.box('engine mounts', 'cast', (0.32, 0.86, Z(2.12)), (0.16, 0.05, 0.12), 0.012)
        m.box('engine mounts', 'rubber', (0.375, 0.82, Z(2.12)), (0.10, 0.05, 0.10), 0.012)
        m.box('engine mounts', 'cast', (0.30, 0.80, Z(0.98)), (0.18, 0.05, 0.10), 0.012)
    m.points['output'] = (0, y - 0.015, z0 - 0.90)


def engine():
    m = Model('engine')
    for make in (block, gears, front_drive, turbo, cold_side, cooling, bay, transmission):
        make(m)
    m.points['fan'] = FAN
    m.points['crank'] = (0, CRANK, Z(F0 - 0.085))
    return m
