"""What the tractor stands on: frame, axles and suspension, driveline, tanks, batteries and exhaust, fifth wheel, deck and lamps behind."""
import math

import numpy as np

from shapes import FRONT, WHEELBASE, Z
from shop import TAU, Model, circle, frame, lerp, rect, rounded, spline, unit
from body import tread
from engine import prism

RAIL = 0.43                     # half the frame's width, outside
TOP, FOOT = 0.985, 0.715        # the rails' top and bottom
TANDEM = (0.66, -0.66)
HUB = 0.51
FIFTH = (0.0, 1.20, 0.30)       # the fifth wheel: the top of its plate, where the kingpin sits


def rails(m):
    z0, z1 = Z(0.42), -1.58
    for s in m.sides():
        # A channel, open inward.
        t, w = 0.010, 0.088
        prof = [(RAIL, FOOT), (RAIL, TOP), (RAIL - w, TOP), (RAIL - w, TOP - t), (RAIL - t, TOP - t), (RAIL - t, FOOT + t), (RAIL - w, FOOT + t), (RAIL - w, FOOT)]
        m.grid('frame', 'frame', [[(x, y, z) for x, y in prof] for z in (z0, z1)], closed=True, caps=True, bevel=0.003, segments=1)
        # (The ends are cut up at the back.)
        for z in np.arange(z1 + 0.10, z0 - 0.9, 0.155):
            for y in (0.79, 0.91):
                if (int(z * 7) + int(y * 10)) % 3:
                    m.turned('frame bolts', 'bolt', [(0.0125, 0), (0.0125, 0.008), (0.010, 0.010), (0.0, 0.010)], (RAIL, y, z), (1, 0, 0), around=6, angle=20)
    for z in (Z(2.95), 2.55, 1.95, 1.22, 0.0, -1.20, -1.56):
        m.box('crossmembers', 'frame', (0, 0.85, z), (2 * RAIL - 0.02, 0.20, 0.012), 0.003)
        for s in m.sides():
            m.box('crossmembers', 'frame', (0.0, 0.85 + 0.10 * s, z - 0.03), (2 * RAIL - 0.02, 0.012, 0.07), 0.003)
        for s in m.sides():
            m.raw('crossmembers', 'frame', [(RAIL - 0.012, 0.75, z), (RAIL - 0.012, 0.95, z), (RAIL - 0.18, 0.95, z), (RAIL - 0.012, 0.75, z - 0.14), (RAIL - 0.012, 0.95, z - 0.14), (RAIL - 0.18, 0.95, z - 0.14)], prism(3), bevel=0.004)
    m.tube('crossmembers', 'frame', [(-RAIL, 0.72, Z(0.62)), (-0.36, 0.56, Z(0.62)), (0.36, 0.56, Z(0.62)), (RAIL, 0.72, Z(0.62))], 0.040, around=12, smooth_path=16)
    for s in m.sides():
        m.box('tow hooks', 'frame', (0.40, 0.58, Z(0.38)), (0.06, 0.20, 0.16), 0.012)


def spring(m, part, x, y, za, zb, leaves, arc, w=0.09, t=0.017):
    """A stack of leaves from za to zb, sagging by `arc` at its middle, with eyes at its ends."""
    for k in range(leaves):
        cut = 0.16 * k * (1 if leaves > 2 else 0.5)
        top, foot, n = [], [], 21
        for i in range(n):
            q = -1 + 2 * i / (n - 1)
            q *= 1 - cut
            z = lerp(za, zb, (q + 1) / 2)
            h = y + arc * q * q - k * (t + 0.003)
            top.append((z, h))
            foot.append((z, h - t))
        m.side(part, 'frame', top + foot[::-1], x - w / 2, x + w / 2, bevel=0.003, segments=1, angle=25)
    for z in (za, zb):
        m.turned(part, 'frame', [(0.032, -w / 2 - 0.004), (0.032, w / 2 + 0.004)], (x, y + arc + 0.006, z), (1, 0, 0), around=20, bevel=0.003)


def shock(m, part, a, b, r=0.034):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    m.rod(part, 'black', a + d * 0.42, b, r, around=18, bevel=0.006)
    m.rod(part, 'black', a + d * 0.30, a + d * 0.62, r + 0.007, around=18, bevel=0.004)
    m.rod(part, 'chrome', a, a + d * 0.45, 0.012, around=10)
    for p in (a, b):
        m.turned(part, 'rubber', [(0.024, -0.03), (0.024, 0.03)], p, (1, 0, 0), around=14)


def front_axle(m):
    z = WHEELBASE
    # The beam: an I dropped between its ends, forged in one.
    path = [(-0.86, HUB + 0.035), (-0.74, HUB + 0.045), (-0.62, HUB - 0.005), (-0.50, HUB - 0.075), (-0.36, HUB - 0.088), (0.0, HUB - 0.088), (0.36, HUB - 0.088), (0.50, HUB - 0.075), (0.62, HUB - 0.005), (0.74, HUB + 0.045), (0.86, HUB + 0.035)]
    P = spline(path, 41)
    sec = [(-0.055, 0.055), (0.055, 0.055), (0.055, 0.036), (0.014, 0.024), (0.014, -0.024), (0.055, -0.036), (0.055, -0.055), (-0.055, -0.055), (-0.055, -0.036), (-0.014, -0.024), (-0.014, 0.024), (-0.055, 0.036)]
    rows = []
    for i, p in enumerate(P):
        t = unit(P[min(40, i + 1)] - P[max(0, i - 1)])
        rows.append([(p[0] - t[1] * v, p[1] + t[0] * v, z + u) for u, v in sec])
    m.grid('front axle', 'frame', rows, closed=True, caps=True, bevel=0.004, angle=35)
    for s in m.sides():
        # (The knuckle turns with its wheel.)
        with m.on('knuckle left' if s > 0 else 'knuckle right'):
            m.turned('knuckles', 'frame', [(0.055, -0.13), (0.055, 0.13), (0.04, 0.14), (0.0, 0.14)], (0.862, HUB, z), (0.06, 1, 0), around=22, bevel=0.004)
            m.turned('knuckles', 'frame', [(0.075, 0), (0.060, 0.03), (0.045, 0.12), (0.04, 0.20)], (0.875, HUB, z), (1, 0, 0), around=24)
            m.box('knuckles', 'frame', (0.875, HUB, z), (0.06, 0.24, 0.12), 0.02)
            m.tube('knuckles', 'frame', [(0.86, HUB - 0.09, z - 0.02), (0.82, HUB - 0.12, z - 0.10), (0.79, HUB - 0.12, z - 0.17)], [0.032, 0.026, 0.028], around=12, smooth_path=10)
            m.turned('knuckles', 'frame', [(0.215, 0), (0.215, 0.006), (0.09, 0.008)], (0.905, HUB, z), (1, 0, 0), around=40)
            chamber(m, 'knuckles', (0.76, HUB + 0.14, z + 0.10), (0.25, 0, 1), 0.075, 0.10)
        spring(m, 'front springs', 0.40, 0.555, z + 0.74, z - 0.78, 2, 0.12)
        m.box('front springs', 'cast', (0.40, 0.500, z), (0.13, 0.055, 0.16), 0.01)
        for dz in (-0.055, 0.055):
            m.tube('front springs', 'bolt', [(0.34, 0.40, z + dz), (0.34, 0.57, z + dz), (0.34, 0.597, z + dz), (0.36, 0.606, z + dz), (0.44, 0.606, z + dz), (0.46, 0.597, z + dz), (0.46, 0.57, z + dz), (0.46, 0.40, z + dz)], 0.0095, around=8)
        m.box('front springs', 'frame', (0.405, 0.73, z + 0.75), (0.07, 0.17, 0.13), 0.012)
        m.box('front springs', 'frame', (0.405, 0.75, z - 0.78), (0.07, 0.19, 0.13), 0.012)
        shock(m, 'front shocks', (0.50, 0.48, z - 0.10), (0.485, 0.93, z - 0.16))
    m.rod('steering', 'frame', (-0.79, HUB - 0.125, z - 0.17), (0.79, HUB - 0.125, z - 0.17), 0.020, around=14)
    for s in m.sides():
        m.turned('steering', 'cast', [(0.028, -0.03), (0.034, -0.01), (0.034, 0.02), (0.02, 0.035)], (0.79, HUB - 0.125, z - 0.17), (0, 1, 0), around=18)
    # The steering gear on the left rail, its arm and the link back to the knuckle, and the shaft up to the wheel.
    m.box('steering', 'cast', (0.50, 0.84, z + 0.42), (0.14, 0.20, 0.24), 0.03, segments=3)
    m.turned('steering', 'cast', [(0.075, -0.17), (0.082, -0.15), (0.082, 0.15), (0.075, 0.17)], (0.51, 0.84, z + 0.42), (0, 0.35, 1), around=26)
    m.tube('steering', 'frame', [(0.585, 0.80, z + 0.42), (0.60, 0.70, z + 0.40), (0.60, 0.60, z + 0.37)], [0.032, 0.022, 0.026], around=12, smooth_path=8)
    m.rod('steering', 'frame', (0.60, 0.59, z + 0.37), (0.68, 0.605, z - 0.02), 0.018, around=12)
    m.rod('steering', 'bolt', (0.52, 0.89, z + 0.26), (0.60, 1.30, Z(1.86)), 0.014, around=10)
    for p in ((0.52, 0.89, z + 0.26), (0.595, 1.27, Z(1.83))):
        m.turned('steering', 'cast', [(0.026, -0.035), (0.028, 0.0), (0.026, 0.035)], p, (0.08, 0.41, -0.78), around=14)


def chamber(m, part, at, way, r=0.082, long=0.13, spring_side=False):
    """A brake chamber: two dished halves clamped together (and the parking spring's behind)."""
    prof = [(r * 0.35, -long * 0.55), (r * 0.8, -long * 0.42), (r * 0.97, -0.012), (r * 1.09, -0.010), (r * 1.09, 0.010), (r * 0.97, 0.012), (r * 0.8, long * 0.36), (r * 0.5, long * 0.45)]
    if spring_side:
        prof = prof[:-1] + [(r * 0.86, long * 0.5), (r * 1.09, long * 0.52), (r * 1.09, long * 0.68), (r * 0.99, long * 0.7), (r * 0.99, long * 1.25), (r * 0.8, long * 1.42), (0.0, long * 1.45)]
    m.turned(part, 'black', prof, at, way, around=26, angle=35)
    m.rod(part, 'bolt', np.array(at) - unit(way) * long * 0.55, np.array(at) - unit(way) * long * 1.1, 0.008, around=8)


def drive_axle(m, z, first):
    """A drive axle's housing round its gears, with its air springs, arms, shocks and brakes."""
    rows = []
    for x in np.linspace(-0.62, 0.62, 45):
        q = min(1, abs(x) / 0.24)
        bowl = math.sqrt(max(0, 1 - q ** 2.2)) if q < 1 else 0
        r = 0.066 + bowl * 0.142
        sq = 5 - 3 * bowl
        ring = []
        for i in range(36):
            a = i / 36 * TAU
            c, s = math.cos(a), math.sin(a)
            k = (abs(c) ** sq + abs(s) ** sq) ** (-1 / sq)
            ring.append((x, HUB + r * s * k, z + r * c * k * 0.96))
        rows.append(ring)
    m.grid('drive axles', 'frame', rows, closed=True, caps=True, angle=40)
    m.turned('drive axles', 'frame', [(0.180, 0), (0.180, 0.014), (0.165, 0.045), (0.12, 0.075), (0.06, 0.088), (0.0, 0.09)], (0, HUB, z - 0.155), (0, 0, -1), around=40)
    for i in range(12):
        a = i / 12 * TAU
        m.bolt('drive axles', (0.168 * math.cos(a), HUB + 0.168 * math.sin(a), z - 0.168), (0, 0, -1), 0.009)
    m.turned('drive axles', 'cast', [(0.17, 0), (0.17, 0.02), (0.14, 0.05), (0.10, 0.15), (0.075, 0.19), (0.06, 0.21), (0.06, 0.25)], (0.0, HUB + 0.02, z + 0.14), (0, 0.22 if first else 0.12, 1), around=34)
    if first:
        # (The front one passes the drive on, over its gears, to the one behind.)
        m.box('drive axles', 'cast', (0, HUB + 0.16, z + 0.12), (0.20, 0.16, 0.22), 0.04, segments=3)
    for s in m.sides():
        m.turned('drive axles', 'frame', [(0.066, 0), (0.060, 0.08), (0.060, 0.285)], (0.60, HUB, z), (1, 0, 0), around=22)
        # The trailing arm: from its hanger ahead, under the axle, to the air spring behind.
        arm = [(z + 0.52, 0.60), (z + 0.30, 0.585), (z + 0.08, 0.612), (z - 0.10, 0.612), (z - 0.30, 0.55), (z - 0.46, 0.545)]
        top = spline(arm, 24)
        m.side('suspension', 'frame', [tuple(p) for p in top] + [(p[0], p[1] - 0.034) for p in top[::-1]], 0.385 - 0.045, 0.385 + 0.045, bevel=0.005, segments=1, angle=30)
        m.box('suspension', 'frame', (0.395, 0.68, z + 0.52), (0.085, 0.24, 0.13), 0.012)
        m.turned('suspension', 'bolt', [(0.028, -0.06), (0.028, 0.06)], (0.39, 0.585, z + 0.52), (1, 0, 0), around=16)
        for dz in (-0.075, 0.075):
            for dx in (-0.052, 0.052):
                m.rod('suspension', 'bolt', (0.385 + dx, 0.400, z + dz), (0.385 + dx, 0.655, z + dz), 0.010, around=8)
        m.box('suspension', 'cast', (0.385, 0.425, z), (0.15, 0.03, 0.20), 0.008)
        air = (0.385, 0.555, z - 0.40)
        m.lathe('air springs', 'rubber', [(0.070, 0.0), (0.088, 0.02), (0.094, 0.05), (0.085, 0.07), (0.112, 0.082), (0.128, 0.11), (0.130, 0.145), (0.118, 0.172), (0.09, 0.178)], at=air, around=34, angle=60)
        m.lathe('air springs', 'frame', [(0.098, 0.176), (0.098, 0.190), (0.0, 0.190)], at=air, around=30)
        m.box('air springs', 'frame', (0.40, 0.77, z - 0.40), (0.08, 0.06, 0.20), 0.01)
        shock(m, 'drive shocks', (0.52, 0.545, z - 0.17), (0.475, 0.90, z - 0.30))
        m.rod('suspension', 'frame', (0.12, 0.735, z - 0.02), (0.40, 0.80, z + 0.36), 0.024, around=12)
        for dz, w in ((-0.17, 1),):
            chamber(m, 'brake chambers', (0.60, HUB + 0.12, z + (0.20 if first else 0.20)), (0, 0.25, 1), 0.080, 0.13, True)
        m.rod('brake chambers', 'frame', (0.60, HUB + 0.05, z + 0.03), (0.74, HUB + 0.05, z + 0.03), 0.016, around=10)
        m.turned('brake chambers', 'frame', [(0.205, 0), (0.205, 0.006), (0.09, 0.008)], (0.72, HUB, z), (1, 0, 0), around=36)


def joint_yoke(m, part, at, way):
    """A universal joint."""
    m.turned(part, 'cast', [(0.075, -0.075), (0.075, -0.060), (0.05, -0.05), (0.045, -0.03)], at, way, around=24)
    m.turned(part, 'cast', [(0.045, 0.03), (0.05, 0.05), (0.075, 0.060), (0.075, 0.075)], at, way, around=24)
    M = frame(at, way)
    for axis in (0, 2):
        m.turned(part, 'cast', [(0.0, -0.068), (0.026, -0.066), (0.026, 0.066), (0.0, 0.068)], at, M[:3, axis], around=14)
    with m.within(M):
        for s in (1, -1):
            m.box(part, 'cast', (0.052 * s, -0.02, 0), (0.018, 0.07, 0.05), 0.006)
            m.box(part, 'cast', (0, 0.02, 0.052 * s), (0.05, 0.07, 0.018), 0.006)


def shafts(m, out):
    """The drive shafts: transmission to center bearing, on to the front drive axle, and between the axles. Each turns about its own line."""
    a = np.array(out)
    b = np.array([0, 0.815, 2.36])
    c = np.array([0, HUB + 0.135, TANDEM[0] + 0.47])
    d, e = np.array([0, HUB + 0.115, TANDEM[0] - 0.33]), np.array([0, HUB + 0.055, TANDEM[1] + 0.47])
    lines = {}
    for name, p, q in (('shaft front', a, b), ('shaft rear', b, c), ('shaft between', d, e)):
        w = unit(q - p)
        with m.on(name):
            joint_yoke(m, 'drive shafts', p + w * 0.075, w)
            m.rod('drive shafts', 'frame', p + w * 0.14, q - w * 0.14, 0.050, around=28)
            m.turned('drive shafts', 'cast', [(0.050, -0.02), (0.044, 0.02), (0.036, 0.06)], q - w * 0.16, w, around=24)
            m.box('drive shafts', 'bolt', (p + q) / 2 + frame(p, w)[:3, 0] * 0.051, (0.006, 0.02, 0.05), 0.001)
            if name != 'shaft front':
                joint_yoke(m, 'drive shafts', q - w * 0.075, w)
        lines[name] = dict(at=p, way=w)
    m.turned('center bearing', 'rubber', [(0.05, -0.022), (0.085, -0.026), (0.085, 0.026), (0.05, 0.022)], b, (0, 0, 1), around=28)
    m.box('center bearing', 'frame', (0, 0.90, b[2]), (0.24, 0.05, 0.06), 0.008)
    m.points['shafts'] = lines


def tank(m, side_, f0, f1):
    """A fuel tank slung from the rail: round, bright, on two straps, with its cap."""
    r, y, x = 0.305, 0.625, 0.795
    z0, z1 = Z(f1), Z(f0)
    mid = (z0 + z1) / 2
    prof = [(0.02, z0 - 0.030), (r * 0.55, z0 - 0.026), (r - 0.035, z0 - 0.010), (r - 0.006, z0 + 0.012), (r, z0 + 0.035), (r, z1 - 0.035), (r - 0.006, z1 - 0.012), (r - 0.035, z1 + 0.010), (r * 0.55, z1 + 0.026), (0.02, z1 + 0.030)]
    m.lathe('fuel tanks', 'tank', prof, at=(x, y, 0), axis='z', around=56, angle=35)
    for z in (z0 + 0.045, z1 - 0.045):
        m.lathe('fuel tanks', 'tank', [(r, z - 0.012), (r + 0.004, z - 0.008), (r + 0.004, z + 0.008), (r, z + 0.012)], at=(x, y, 0), axis='z', around=56, angle=60)
    for z in (z0 + 0.32, z1 - 0.32):
        m.lathe('tank straps', 'trim', [(r + 0.001, z - 0.033), (r + 0.006, z - 0.033), (r + 0.006, z + 0.033), (r + 0.001, z + 0.033)], at=(x, y, 0), axis='z', around=56, angle=30)
        m.lathe('tank straps', 'rubber', [(r + 0.0005, z - 0.040), (r + 0.003, z - 0.040), (r + 0.003, z + 0.040), (r + 0.0005, z + 0.040)], at=(x, y, 0), axis='z', around=56, angle=30)
        m.box('tank brackets', 'frame', (RAIL + 0.032, 0.72, z), (0.064, 0.50, 0.06), 0.01)
        m.box('tank brackets', 'frame', (0.60, 0.352, z), (0.36, 0.05, 0.06), 0.01, turn=(0, 0, 0.28))
    p = (x + r * 0.62, y + r * 0.785, z1 - 0.18)
    m.turned('fuel tanks', 'tank', [(0.052, -0.03), (0.052, 0.02), (0.046, 0.022)], p, (0.62, 0.785, 0), around=26)
    m.turned('fuel tanks', 'green' if side_ > 0 else 'green', [(0.058, 0.016), (0.058, 0.040), (0.048, 0.046), (0.0, 0.047)], p, (0.62, 0.785, 0), around=18, angle=25)


def underneath(m):
    """Tanks, batteries, exhaust fluid and the exhaust's own box, either side of the frame; the air tanks between."""
    for s in m.sides():
        tank(m, s, 3.12, 4.98)
    # Left, under the door: the batteries' box and the blue-capped fluid tank. Right: the exhaust's filter and catalyst in one bright case.
    m.box('battery box', 'black', (0.715, 0.66, Z(2.28)), (0.53, 0.42, 0.56), 0.02, segments=3)
    for i in range(6):
        m.box('battery box', 'black', (0.982, 0.52 + i * 0.056, Z(2.28)), (0.008, 0.02, 0.48), 0.003)
    m.box('battery box', 'black', (0.715, 0.880, Z(2.28)), (0.55, 0.03, 0.59), 0.01)
    m.box('fluid tank', 'black', (0.715, 0.64, Z(2.83)), (0.52, 0.44, 0.42), 0.05, segments=4)
    m.turned('fluid tank', 'blue', [(0.040, 0), (0.040, 0.035), (0.032, 0.042), (0.0, 0.043)], (0.90, 0.850, Z(2.83)), (0.35, 0.9, 0), around=16, angle=25)
    m.box('exhaust box', 'exhaust', (-0.73, 0.68, Z(2.55)), (0.51, 0.46, 0.92), 0.05, segments=4)
    for f in (2.20, 2.42, 2.66, 2.88):
        m.box('exhaust box', 'exhaust', (-0.73, 0.68, Z(f)), (0.522, 0.472, 0.022), 0.05, segments=4)
    for y in (0.565, 0.795):
        m.turned('exhaust box', 'exhaust', [(0.105, 0), (0.105, 0.010), (0.095, 0.016), (0.0, 0.018)], (-0.73, y, Z(3.01)), (0, 0, -1), around=30)
    for x in (-0.62, -0.84):
        m.turned('exhaust box', 'exhaust', [(0.03, 0), (0.03, 0.025), (0.02, 0.03), (0.0, 0.03)], (x, 0.60, Z(2.085)), (0, 0, 1), around=6, angle=20)
    with m.only(stacks='false'):
        m.tube('tail pipe', 'exhaust', [(-0.56, 0.62, Z(2.96)), (-0.40, 0.60, Z(3.14)), (-0.30, 0.60, Z(3.4)), (-0.30, 0.60, Z(4.9)), (-0.30, 0.58, Z(5.10)), (-0.36, 0.50, Z(5.22))], 0.062, around=20, smooth_path=40)
        m.turned('tail pipe', 'pipe bore', [(0.056, -0.02), (0.056, 0.003), (0.0, 0.003)], (-0.36, 0.50, Z(5.22)), (-0.35, -0.62, -0.7), around=20)
    with m.only(stacks='true'):
        for s in m.sides():
            x, z = 0.80, Z(5.42)
            m.tube('stacks', 'chrome', [(0.36, 0.62, Z(5.0)), (0.52, 0.70, Z(5.26)), (x - 0.04, 0.80, z), (x, 0.98, z), (x, 1.20, z)], 0.062, around=22, smooth_path=26)
            m.rod('stacks', 'chrome', (x, 1.20, z), (x, 3.55, z), 0.064, around=32)
            m.turned('stacks', 'chrome', [(0.075, 0), (0.088, 0.02), (0.088, 1.42), (0.075, 1.44)], (x, 1.42, z), (0, 1, 0), around=32)
            for i in range(11):
                for j in range(5):
                    a = 0.5 + j * 0.42 - 0.35
                    with m.within(frame((x + 0.0885 * math.sin(a), 1.52 + i * 0.12, z - 0.0885 * math.cos(a)), (math.sin(a), 0, -math.cos(a)), (0, 1, 0))):
                        m.lathe('stacks', 'pipe bore', [(0.011, 0), (0.011, 0.0008), (0.0, 0.0009)], around=10, squash=(1, 3.2))
            m.tube('stacks', 'chrome', [(x, 3.54, z), (x, 3.70, z), (x, 3.80, z - 0.03), (x, 3.90, z - 0.11)], [0.064, 0.064, 0.066, 0.070], around=28, smooth_path=16)
            m.turned('stacks', 'pipe bore', [(0.060, 0), (0.060, 0.0022), (0.0, 0.0024)], (x, 3.90, z - 0.11), (0, 0.62, -0.55), around=24)
            m.box('stacks', 'frame', (x, 0.96, z), (0.24, 0.02, 0.22), 0.006)
            m.box('stacks', 'frame', (0.60, 0.94, z), (0.34, 0.05, 0.08), 0.008)
    for z in (1.70, 2.12):
        m.lathe('air tanks', 'black', [(0.02, -0.36), (0.09, -0.352), (0.118, -0.32), (0.122, -0.30), (0.122, 0.30), (0.118, 0.32), (0.09, 0.352), (0.02, 0.36)], at=(0, 0.60, z), axis='x', around=34)
        for x in (-0.2, 0.2):
            m.box('air tanks', 'frame', (x, 0.70, z), (0.04, 0.10, 0.20), 0.006)
    with m.only(fairings='false'):
        # Without the fairings: ladders of bright treads down the tanks and boxes, and a plain bright side to hide them.
        for s in m.sides():
            for y, x, d in ((0.955, 1.02, 0.22), (0.46, 1.10, 0.20)):
                tread(m, 'open steps', x, y, 2.02, 3.06, d)
            tread(m, 'open steps', 0.98, 0.965, 3.16, 4.94, 0.20)
            for f in (2.06, 3.02):
                m.box('open steps', 'trim', (1.085, 0.70, Z(f)), (0.03, 0.52, 0.05), 0.006)


def fifth_wheel(m):
    x, y, z = FIFTH
    # The plate: a horseshoe, dished down to the back where the trailer rides up, with its throat to the kingpin.
    out = [(-0.44, 0.24), (-0.36, 0.34), (-0.16, 0.42), (0.16, 0.42), (0.36, 0.34), (0.44, 0.24), (0.46, 0.02), (0.44, -0.14), (0.34, -0.50), (0.23, -0.55), (0.055, -0.05), (0.034, 0.03), (0.0, 0.045), (-0.034, 0.03), (-0.055, -0.05), (-0.23, -0.55), (-0.34, -0.50), (-0.44, -0.14)]
    out = rounded(out, [0.05, 0.08, 0.1, 0.1, 0.08, 0.05, 0.1, 0.1, 0.04, 0.03, 0.05, 0.02, 0.02, 0.02, 0.05, 0.03, 0.04, 0.1], 4)
    low = lambda a, b: y - 0.10 * max(0.0, (-0.14 - b) / 0.40) ** 1.3
    m.slab('fifth wheel', 'cast', [(a, b + z) for a, b in out], lambda a, b: low(a, b - z) - 0.034, lambda a, b: low(a, b - z), bevel=0.006)
    m.slab('fifth wheel', 'grease', [(a * 0.93, z + b * 0.93 + 0.004) for a, b in rounded([(-0.42, 0.20), (-0.15, 0.39), (0.15, 0.39), (0.42, 0.20), (0.42, 0.0), (0.09, 0.0), (0.05, 0.075), (-0.05, 0.075), (-0.09, 0.0), (-0.42, 0.0)], 0.03, 4)], y - 0.004, y + 0.0015, bevel=0.0)
    for s in m.sides():
        m.box('fifth wheel', 'cast', (0.40, y - 0.085, z + 0.03), (0.05, 0.13, 0.62), 0.012)
        m.box('fifth wheel', 'cast', (0.0, y - 0.06, z + 0.16 * s + 0.06), (0.80, 0.07, 0.03), 0.008)
        m.raw('fifth wheel', 'cast', [(0.385, y - 0.20, z - 0.16), (0.385, y - 0.20, z + 0.16), (0.385, y - 0.06, z + 0.07), (0.385, y - 0.06, z - 0.07), (0.455, y - 0.20, z - 0.16), (0.455, y - 0.20, z + 0.16), (0.455, y - 0.06, z + 0.07), (0.455, y - 0.06, z - 0.07)], prism(4), bevel=0.012)
        m.turned('fifth wheel', 'bolt', [(0.034, 0), (0.034, 0.025), (0.025, 0.03), (0.0, 0.03)], (0.455, y - 0.105, z), (1, 0, 0), around=18)
        # It slides on toothed rails.
        m.box('fifth wheel', 'frame', (0.42, TOP + 0.013, z), (0.13, 0.022, 1.30), 0.004)
        for i in range(24):
            m.box('fifth wheel', 'cast', (0.372, TOP + 0.034, z - 0.60 + i * 0.052), (0.03, 0.022, 0.026), 0.003)
    m.tube('fifth wheel', 'frame', [(0.10, y - 0.075, z + 0.10), (0.30, y - 0.085, z + 0.16), (0.55, y - 0.085, z + 0.18), (0.60, y - 0.085, z + 0.15), (0.59, y - 0.085, z + 0.12)], 0.010, around=8, smooth_path=16)


def deck(m):
    """Behind the sleeper: the deck to stand on, the post the trailer's lines hang from, quarter fenders and splash guards, and the lamps."""
    m.box('deck', 'tread', (0, TOP + 0.022, 1.72), (0.98, 0.030, 0.82), 0.006)
    for i in range(12):
        for j in range(9):
            m.box('deck', 'tread', (-0.42 + i * 0.076, TOP + 0.039, 1.38 + j * 0.085), (0.044, 0.004, 0.010), 0.001, turn=(0, 0.8 if (i + j) % 2 else -0.8, 0))
    m.rod('line post', 'chrome', (0, TOP + 0.03, 1.98), (0, 1.98, 1.98), 0.018, around=14)
    m.box('line post', 'black', (0, 1.96, 1.965), (0.30, 0.055, 0.05), 0.01)
    for x, mat in ((-0.11, 'blue'), (0.0, 'green'), (0.11, 'red')):
        m.turned('line post', mat, [(0.017, 0), (0.017, 0.030), (0.012, 0.035)], (x, 1.945, 1.945), (0, -0.4, -1), around=12)
    m.points['lines'] = {k: (x, 1.93, 1.91) for k, x in (('blue', -0.11), ('green', 0.0), ('red', 0.11))}
    for s in m.sides():
        # Fenders round the front of the first pair of tires.
        z = TANDEM[0]
        rows = []
        for i in range(17):
            a = math.radians(8 + i * 70 / 16)
            r = 0.585
            c, q = z + r * math.cos(a), HUB + r * math.sin(a)
            n = (0, math.sin(a), math.cos(a))
            rows.append([(0.60, c, q, 0), (0.605, c, q, 0.012), (1.225, c, q, 0.012), (1.245, c, q, -0.02), (1.238, c, q, -0.02), (1.22, c, q, 0.0)])
            rows[-1] = [(x, y_ + n[1] * d, z_ + n[2] * d) for x, z_, y_, d in rows[-1]]
        m.grid('quarter fenders', 'black', rows, closed=True, caps=True, angle=40)
        m.rod('quarter fenders', 'frame', (RAIL, 0.90, z + 0.50), (0.90, 0.905, z + 0.42), 0.020, around=10)
        m.box('mud flaps', 'rubber', (0.935, 0.50, TANDEM[1] - 0.66), (0.61, 0.72, 0.010), 0.003)
        m.box('mud flaps', 'trim', (0.935, 0.285, TANDEM[1] - 0.668), (0.60, 0.05, 0.004), 0.001)
        m.rod('mud flaps', 'frame', (RAIL - 0.05, 0.875, TANDEM[1] - 0.66), (1.235, 0.875, TANDEM[1] - 0.66), 0.016, around=10)
        m.points['flap name'] = [[(sx, y_, TANDEM[1] - 0.6665) for sx in xs] for y_ in (0.44, 0.52) for xs in [np.linspace(1.16, 0.71, 6)]]
        for x, mat in ((0.33, 'tail lamp'), (0.215, 'tail lamp'), (0.10, 'reverse lamp')):
            m.turned('tail lamps', 'rubber', [(0.056, -0.014), (0.056, 0.006), (0.050, 0.010)], (x, 0.80, -1.605), (0, 0, -1), around=26)
            m.turned('tail lamps', mat, [(0.050, 0), (0.050, 0.010), (0.034, 0.015), (0.0, 0.017)], (x, 0.80, -1.605), (0, 0, -1), around=26, angle=70)
    m.box('tail lamps', 'frame', (0, 0.80, -1.592), (0.86, 0.15, 0.014), 0.004)
    m.box('rear plate', 'plate', (0, 0.66, -1.598), (0.305, 0.152, 0.004), 0.0015)
    m.box('rear plate', 'black', (0, 0.665, -1.592), (0.33, 0.185, 0.010), 0.004)
    m.points['rear plate'] = [[(x, y, -1.6012) for x in np.linspace(0.12, -0.12, 4)] for y in (0.627, 0.693)]


def chassis():
    m = Model('chassis')
    rails(m)
    front_axle(m)
    for i, z in enumerate(TANDEM):
        drive_axle(m, z, i == 0)
    shafts(m, (0, 0.885, Z(2.185) - 0.90))
    underneath(m)
    fifth_wheel(m)
    deck(m)
    m.points.update(hitch=FIFTH, knuckles=[(0.862, HUB, WHEELBASE), (-0.862, HUB, WHEELBASE)])
    return m
