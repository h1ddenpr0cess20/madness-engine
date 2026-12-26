"""The chopper: a long, raked, rigid custom. A slim wheel way out in front and a fat one tucked up behind, and as little as will go between them."""
import math

import numpy as np

import parts as P
from engine import GEARBOX, port
from shop import TAU, Model, along, circle, clamp, ease, frame, lerp, rounded, spark, spline, squircle, stadium, track, unit

ENGINE = np.array([0, 0.285, 0.100])
FRONT, REAR = (0.350, 1.040), (0.330, -1.000)
SLIM = dict(r=0.350, w=0.045, bead=0.2720)
FAT = dict(r=0.330, w=0.104, bead=0.2330)
RAKE = math.radians(42)
SLOPE = math.tan(RAKE)
OFFSET = 0.074 / math.cos(RAKE)                     # how far ahead of the steering axis the legs are, level with the ground
LEG = lambda y: FRONT[1] - SLOPE * (y - FRONT[0])
AXIS = lambda y: LEG(y) - OFFSET
UP = np.array([0, math.cos(RAKE), -math.sin(RAKE)])
AHEAD = np.array([0, math.sin(RAKE), math.cos(RAKE)])
NECK = 0.925                                        # the middle of the steering head
CHAIN = -0.1225                                     # which way across the drive's chain is: outside the gearbox, on the right
FENDER = 0.348
LEAN = math.radians(10)                             # parked, on its stand
SPINE = track([(-0.330, 0.668), (-0.10, 0.762), (0.10, 0.834), (0.30, 0.900), (0.40, 0.930)])   # the top tube's height at z


def chassis(m):
    r = 0.0175
    head = lambda y: np.array([0, y, AXIS(y)])
    lo, hi = NECK - 0.062, NECK + 0.062
    m.rod('frame', 'frame', head(lo), head(hi), 0.0315, around=36, bevel=0.003)
    for y in (lo - 0.003, hi):
        m.rod('frame', 'chrome', head(y), head(y + 0.0055), 0.0340, around=36, bevel=0.0012)
    zs = [AXIS(NECK) - 0.010, 0.20, 0.0, -0.20, -0.330]
    m.tube('frame', 'frame', [(0, SPINE(z), z) for z in zs], 0.0235, around=20, smooth_path=26)
    # From the seat the rails part, and run straight down to the axle; the downtube forks under the engine and runs back to it too.
    for s in (1, -1):
        m.tube('frame', 'frame', [(s * 0.010, 0.672, -0.318), (s * 0.060, 0.640, -0.392), (s * 0.110, 0.590, -0.500), (s * 0.140, 0.520, -0.650), (s * 0.1500, 0.436, -0.820), (s * 0.1500, 0.350, -0.985)], r, around=18, smooth_path=44)
        m.tube('frame', 'frame', [(0.0 + s * 0.014, 0.400, 0.478), (s * 0.060, 0.268, 0.442), (s * 0.108, 0.176, 0.378), (s * 0.128, 0.146, 0.270), (s * 0.130, 0.142, 0.050), (s * 0.132, 0.145, -0.250), (s * 0.140, 0.178, -0.520), (s * 0.1490, 0.262, -0.810), (s * 0.1500, 0.318, -0.985)], r, around=18, smooth_path=60)
        m.tube('frame', 'frame', [(s * 0.133, 0.152, -0.405), (s * 0.124, 0.330, -0.420), (s * 0.098, 0.600, -0.440)], 0.0150, around=16, smooth_path=14)
        m.side('frame', 'frame', rounded([(-0.950, 0.300), (-0.950, 0.372), (-1.036, 0.372), (-1.066, 0.330), (-1.036, 0.288)], 0.018, 5), *sorted((s * 0.1430, s * 0.1560)), bevel=0.0025, segments=2)
        m.rod('frame', 'chrome', (s * 0.1555, *REAR), (s * 0.1605, *REAR), 0.0225, around=26, bevel=0.002)
        m.bolt('frame', (s * 0.1600, *REAR), (s, 0, 0), 0.0145, 0.013, mat='chrome', kind='acorn')
        m.box('frame', 'frame', (s * 0.072, 0.1575, 0.255), (0.118, 0.009, 0.060), bevel=0.002)
        m.box('frame', 'frame', (s * 0.072, 0.1575, -0.040), (0.118, 0.009, 0.070), bevel=0.002)
    m.rod('frame', 'steel', (-0.146, *REAR), (0.146, *REAR), 0.0105, around=18)
    m.tube('frame', 'frame', [head(NECK - 0.018), (0, 0.852, 0.420), (0, 0.780, 0.442), (0, 0.690, 0.480), (0, 0.560, 0.500), (0, 0.392, 0.478)], 0.0235, around=20, smooth_path=22)
    # A gusset at the head.
    m.side('frame', 'frame', rounded([(0.400, 0.900), (0.262, 0.872), (0.350, 0.838), (0.420, 0.750), (0.440, 0.780), (0.425, 0.850)], [0.004, 0.004, 0.05, 0.004, 0.004, 0.02], 6), -0.005, 0.005, bevel=0.0015)
    m.rod('frame', 'frame', (-0.128, 0.160, -0.420), (0.128, 0.160, -0.420), 0.0130, around=16)
    m.rod('frame', 'frame', (-0.110, 0.590, -0.500), (0.110, 0.590, -0.500), 0.0130, around=16)
    # Oil in a drum slung across behind the engine, its ends dished and bolted; the battery's box under it.
    c = (0.470, -0.395)
    ends = [(0.0, 0.0990), (0.030, 0.0985), (0.050, 0.0950), (0.060, 0.0880), (0.0630, 0.0800), (0.0655, 0.0790), (0.0655, 0.0755), (0.0640, 0.0745)]
    m.lathe('oil tank', 'body oil', [*[(q, -x) for q, x in ends], *[(q, x) for q, x in ends[::-1]]], at=(0, *c), axis='x', around=48, angle=40)
    for x in (-0.050, 0.050):
        m.hoop('oil tank', 'chrome', [(x - 0.008, 0.0636), (x + 0.008, 0.0636), (x + 0.008, 0.0664), (x - 0.008, 0.0664)], at=(0, *c), around=48, angle=40)
        m.box('oil tank', 'chrome', (x, c[0] - 0.067, c[1]), (0.018, 0.014, 0.022), bevel=0.003)
    m.lathe('oil tank', 'chrome', [(0.0165, -0.006), (0.0165, 0.012), (0.0205, 0.014), (0.0205, 0.022), (0.0180, 0.025), (0, 0.0262)], at=(0.000, c[0] + 0.064, c[1]), around=26, angle=40)
    m.box('oil tank', 'black', (0, 0.352, -0.435), (0.170, 0.096, 0.080), bevel=0.008, segments=2)
    m.box('oil tank', 'chrome', (0, 0.3525, -0.435), (0.0300, 0.1020, 0.0860), bevel=0.003)
    m.box('oil tank', 'frame', (0, 0.296, -0.435), (0.255, 0.010, 0.060), bevel=0.003)
    for dz in (-0.012, 0.012):
        m.tube('oil tank', 'rubber', [(0.030 + dz, c[0] - 0.050, c[1] + 0.036), (0.012 + dz, 0.402, -0.300 + dz), (-0.050 + dz, 0.392, -0.140), (-0.082 + dz * 0.4, 0.330, -0.048 + dz), (-0.080 + dz * 0.5, 0.252, 0.012 + dz)], 0.0052, around=10, smooth_path=22)
    # Its stand.
    foot = np.array([0.152, 0.126, 0.020])
    m.rod('frame', 'frame', (0.130, 0.138, 0.020), (0.148, 0.126, 0.020), 0.0130, around=14)
    with m.on('stand'):
        # (It is down when the machine leans `LEAN` to the left on it.)
        tip = np.array([0.262, 0.262 * math.tan(LEAN) - 0.002, 0.050])
        m.tube('stand', 'chrome', [foot, lerp(foot, tip, 0.5) + np.array([0.006, 0.006, 0.004]), tip + np.array([0, 0.008, 0])], [0.0098, 0.0082, 0.0082], around=14, smooth_path=14)
        m.rod('stand', 'chrome', foot + np.array([-0.006, 0.004, 0]), foot + np.array([0.010, -0.007, 0]), 0.0135, around=18, bevel=0.002)
        with m.within(frame(tip, (-math.sin(LEAN), math.cos(LEAN), 0), (0.45, 0, 1))):
            m.box('stand', 'chrome', (0, 0.0045, 0.012), (0.030, 0.009, 0.066), bevel=0.003)
    return foot, tip


def sprocket(m, part, mat, at, r, teeth, x, thick, windows=0, bore=0.02):
    """A chain's sprocket about `at` (y, z), `r` to the middle of its chain."""
    rim = []
    for i in range(teeth):
        for k, q in ((0.02, r + 0.0040), (0.16, r + 0.0010), (0.30, r - 0.0045), (0.50, r - 0.0058), (0.70, r - 0.0045), (0.84, r + 0.0010), (0.98, r + 0.0040)):
            a = (i + k) / teeth * TAU
            rim.append((at[1] + q * math.sin(a), at[0] + q * math.cos(a)))
    win = []
    for i in range(windows):
        a = (i + 0.5) / windows * TAU
        arc = lambda q, w, k: [(at[1] + q * math.sin(a + lerp(-w, w, j / k)), at[0] + q * math.cos(a + lerp(-w, w, j / k))) for j in range(k + 1)]
        g = 2.5 / windows
        win.append(rounded(arc(r * 0.84, 0.80 * g, 6) + arc(r * 0.50, 0.60 * g, 3)[::-1], [0.007] + [0] * 5 + [0.007, 0.007, 0, 0, 0.007], 4))
    m.sheet(part, mat, rim, win + [circle(bore, 24, (at[1], at[0]))], x - thick / 2, x + thick / 2, bevel=0, angle=24)


def drive(m):
    """The chain and its two sprockets. Of the chain it is one link of each kind that is modeled, about its pin: the engine lays them round, and runs them."""
    a, b = (ENGINE[1] + GEARBOX[0], ENGINE[2] + GEARBOX[1]), REAR
    small, large = 19, 40
    # As many links as it needs, in pairs, and the pitch at which the two sprockets are filled by them.
    pitch, far = 0.0159, math.dist(a, b)
    for _ in range(40):
        ra, rb = small * pitch / TAU, large * pitch / TAU
        wrap = math.acos((rb - ra) / far)
        long = 2 * far * math.sin(wrap) + ra * 2 * wrap + rb * (TAU - 2 * wrap)
        n = int(round(long / 0.0159 / 2)) * 2
        pitch = long / n
    for kind, out in (('chain outer', 0.0048), ('chain inner', 0.0032)):
        with m.on('chain'):
            m.rod(kind, 'chain', (-0.0072, 0, 0), (0.0072, 0, 0), 0.0036, around=7)
            side = [(-0.0052, 0.0030), (-0.0020, 0.0052), (pitch / 2, 0.0036), (pitch + 0.0020, 0.0052), (pitch + 0.0052, 0.0030)]
            for k in (-1, 1):
                m.side(kind, 'chain', side + [(z, -y) for z, y in side[::-1]], *sorted((k * out, k * (out + 0.0013))), bevel=0)
    with m.on('sprocket'):
        sprocket(m, 'gearbox sprocket', 'steel', a, ra, small, CHAIN, 0.0050)
        m.rod('gearbox sprocket', 'steel', (-0.109, *a), (CHAIN - 0.008, *a), 0.0150, around=24)
        m.bolt('gearbox sprocket', (CHAIN - 0.0075, *a), (-1, 0, 0), 0.0135, 0.007, kind='hex')
    m.points['chain'] = dict(x=CHAIN, front=[*a], rear=[*b], radius=[ra, rb], teeth=[small, large], links=n, pitch=pitch)
    with m.on('rear wheel'):
        sprocket(m, 'rear wheel', 'rims', b, rb, large, CHAIN, 0.0050, windows=6, bore=0.024)
        m.rod('rear wheel', 'rims', (-0.1125, *b), (CHAIN + 0.0022, *b), 0.0440, around=36, bevel=0.001)
        for i in range(6):
            q = i / 6 * TAU
            m.bolt('rear wheel', (CHAIN - 0.0024, b[0] + 0.036 * math.cos(q), b[1] + 0.036 * math.sin(q)), (-1, 0, 0), 0.0036)
    # A guard over its upper run.
    m.side('frame', 'chrome', rounded([(-0.330, 0.402), (-0.330, 0.412), (-0.640, 0.4420), (-0.880, 0.4720), (-0.950, 0.4760), (-0.950, 0.4660), (-0.880, 0.4620), (-0.640, 0.4320)], 0.003, 2), CHAIN - 0.012, CHAIN + 0.012, bevel=0.001)
    m.rod('frame', 'chrome', (-0.126, 0.4350, -0.660), (-0.138, 0.505, -0.665), 0.0055, around=10)


def rear_end(m):
    with m.on('rear wheel'):
        P.wheel(m, 'rear wheel', REAR, rim_w=0.088, half=0.1130, **FAT)
        P.disc(m, 'rear wheel', REAR, 0.1230, 0.140)
        m.rod('rear wheel', 'rims', (0.1080, *REAR), (0.1212, *REAR), 0.034, around=30, bevel=0.002)
        for i in range(6):
            a = i / 6 * TAU
            m.bolt('rear wheel', (0.1255, REAR[0] + 0.040 * math.cos(a), REAR[1] + 0.040 * math.sin(a)), (1, 0, 0), 0.0036)
    P.caliper(m, 'frame', REAR, 0.1230, 0.140, math.radians(-48), out=0.0095)
    a = math.radians(-48)
    q = np.array([0.1390, REAR[0] + 0.118 * math.cos(a), REAR[1] - 0.118 * math.sin(a)])
    m.box('frame', 'frame', q + np.array([0.0020, 0.002, 0.0]), (0.010, 0.056, 0.062), bevel=0.003)
    # A fender cut close: from the seat to a flick of a tail.
    side = track([(0, 0.014), (0.10, 0.034), (0.45, 0.046), (0.80, 0.040), (0.94, 0.024), (1, 0.010)])
    flare = lambda t: 0.050 * ease(0.70, 1.0, t) ** 1.6
    size, at = P.fender(m, 'rear fender', 'body rear', REAR, FENDER, 0.1180, math.radians(-42), math.radians(66), side, crown=0.024, flare=flare, n=60, p=2.9)
    for s in (1, -1):
        m.tube('struts', 'chrome', [(s * 0.1590, 0.3560, -1.000), (s * 0.1480, 0.500, -1.055), (s * 0.1260, 0.655, -1.120)], 0.0080, around=14, smooth_path=16)
        m.rod('struts', 'chrome', (s * 0.1150, 0.655, -1.120), (s * 0.1320, 0.655, -1.120), 0.0120, around=18, bevel=0.002)
        m.bolt('struts', (s * 0.1320, 0.655, -1.120), (s, 0, 0), 0.0070, 0.006, mat='chrome', kind='acorn')
        m.rod('struts', 'chrome', (s * 0.1440, 0.3560, -1.000), (s * 0.1660, 0.3560, -1.000), 0.0105, around=18, bevel=0.002)
        p = at(s * 0.1175, FENDER - 0.012, 0.085)
        m.tube('struts', 'frame', [p, (s * 0.1360, p[1] - 0.004, p[2] + 0.002), (s * 0.1470, 0.540, -0.752), (s * 0.1475, 0.470, -0.745)], 0.0085, around=14, smooth_path=16)
    # The lamp on its tail: a cat's eye in a chrome lid.
    t = 0.800
    q = np.array(at(0, FENDER + 0.0262 + flare(t), t))
    n_ = unit(np.array([0, q[1] - REAR[0], q[2] - REAR[1]]))
    with m.within(frame(q, n_, (0, 1, 0))):
        eye = lambda k, h, e=0.0: [((0.050 * k) * math.copysign(abs(math.cos(i / 40 * TAU)) ** 1.0, math.cos(i / 40 * TAU)), h, 0.021 * k * math.sin(i / 40 * TAU) * (1 - 0.45 * abs(math.cos(i / 40 * TAU)) ** 1.5) + e) for i in range(40)]
        m.skin('tail lamp', 'chrome', [eye(1.10, -0.008), eye(1.14, 0.010), eye(1.13, 0.018), eye(1.02, 0.0205)], angle=50)
        m.grid('tail lamp', 'red lamp', [eye(1.03, 0.0180), eye(1.0, 0.0235), eye(0.84, 0.0290), eye(0.50, 0.0320)], closed=True, caps=True, angle=60)
    with m.only(plate='true'):
        # The plate stood on edge at the left of the axle, as low as the law lets it.
        c = np.array([0.2300, 0.340, -1.110])
        letter = P.plate(m, 'plate', c, -0.10)
        m.tube('plate', 'chrome', [(0.1580, 0.330, -1.046), (0.205, 0.332, -1.066), (0.2300, 0.340, -1.104)], 0.0070, around=12, smooth_path=10)
    return size, letter, at, flare


def tanks(m):
    """Three tanks, over the top tube. Returns their shapes."""
    out, names, tops = {}, {}, {}
    def make(tag, z0, z1, half, top, low, name, **kw):
        t_ = lambda z: (z - z0) / (z1 - z0)
        with m.only(tank=tag):
            shape = P.pod(m, f'tank {tag}', 'body tank', z0, z1, half, top, low, kw.pop('mid', None), n=52, **kw)
            o = shape['section']
            up = lambda z: float(np.interp(0, *zip(*o(clamp(t_(z)))[:P.FINE])))
            tops[tag] = up
        out[tag] = shape
        names[tag] = P.patch(shape, 1, *name[:2], *[(lambda f: lambda t: lerp(low(t), top(t), f))(f) for f in name[2:]], out=0.0016)
        return shape, up
    # Stretched: drawn out from the head back over the seat's nose.
    z0, z1 = -0.250, 0.358
    at = lambda z0, z1: lambda t: SPINE(lerp(z0, z1, t))
    spine = at(z0, z1)
    s1, up1 = make('stretched', z0, z1, track([(0, 0.042), (0.15, 0.062), (0.40, 0.118), (0.64, 0.148), (0.84, 0.126), (1, 0.092)]), lambda t: spine(t) + track([(0, 0.026), (0.2, 0.038), (0.6, 0.082), (0.85, 0.080), (1, 0.060)])(t), lambda t: spine(t) - track([(0, 0.030), (0.4, 0.050), (0.75, 0.062), (1, 0.034)])(t), (0.880, 0.430, 0.34, 0.76), p=2.2, q=2.4, ends=(2.6, 3.0), flat=0.4)
    # A peanut: small and high.
    z0, z1 = -0.090, 0.308
    spine2 = at(z0, z1)
    s2, up2 = make('peanut', z0, z1, track([(0, 0.052), (0.2, 0.082), (0.55, 0.108), (0.82, 0.100), (1, 0.074)]), lambda t: spine2(t) + track([(0, 0.052), (0.4, 0.098), (0.8, 0.108), (1, 0.090)])(t), lambda t: spine2(t) - 0.018, (0.880, 0.300, 0.30, 0.70), p=2.3, q=2.6, ends=(2.6, 2.8), flat=0.6)
    # A coffin: flat sides, hard edges, widest at its shoulders.
    z0, z1 = -0.170, 0.296
    spine3 = lambda t: SPINE(lerp(z0, z1, t))
    w = lambda t: 0.052 + (0.128 - 0.052) * t / 0.68 if t < 0.68 else 0.128 - (0.128 - 0.080) * (t - 0.68) / 0.32
    with m.only(tank='coffin'):
        rows = []
        ts = [0, 0.02, *[0.04 + 0.62 * i / 12 for i in range(13)], 0.68, *[0.70 + 0.27 * i / 6 for i in range(7)], 0.985, 1]
        sec = lambda t: [(0, spine3(t) + 0.098), (w(t) * 0.30, spine3(t) + 0.0955), (w(t) * 0.60, spine3(t) + 0.090), (w(t) * 0.66, spine3(t) + 0.087), (w(t) * 0.96, spine3(t) + 0.049), (w(t), spine3(t) + 0.040), (w(t), spine3(t) + 0.010), (w(t) * 0.98, spine3(t) - 0.020), (w(t) * 0.90, spine3(t) - 0.028), (0, spine3(t) - 0.028)]
        rows = [[(x, y, lerp(z0, z1, t)) for x, y in sec(t)] + [(-x, y, lerp(z0, z1, t)) for x, y in sec(t)[-2:0:-1]] for t in ts]
        m.grid('tank coffin', 'body tank', rows, closed=True, caps=True, bevel=0.005, segments=3, crease=16, angle=40)
        deep = max(along(sec(t))[1] for t in ts)
        look = {}

        def uv(p):
            t = clamp((p[2] - z0) / (z1 - z0))
            k = round(t * 100)
            if k not in look:
                look[k] = along(sec(k / 100))
            return t, look[k][0]((abs(p[0]), p[1])) / deep
        m.uv['tank coffin'] = uv
    out['coffin'] = dict(long=z1 - z0, deep=deep)
    # (Its name along the slope of its shoulder.)
    row = lambda f: [[w(t) * lerp(0.94, 0.68, f) + 0.0008, spine3(t) + lerp(0.0525, 0.0845, f) + 0.0004, lerp(z0, z1, t)] for t in [lerp(0.640, 0.200, i / 23) for i in range(24)]]
    names['coffin'] = [row(j / 6) for j in range(7)]
    tops['coffin'] = lambda z: SPINE(z) + 0.098
    # Each one's filler cap, spun and knurled.
    for tag, z, x in (('stretched', 0.232, 0), ('peanut', 0.200, 0), ('coffin', 0.215, 0)):
        with m.only(tank=tag):
            y = tops[tag](z)
            e = 0.01
            tilt = unit((0, 1, -(tops[tag](z + e) - tops[tag](z - e)) / (2 * e)))
            with m.within(frame(np.array([x, y, z]) - tilt * 0.004, tilt)):
                m.lathe('filler', 'chrome', [(0.0310, 0.000), (0.0310, 0.0060), (0.0295, 0.0078), (0.0265, 0.0080)], around=40, angle=40)
                m.lathe('filler', 'chrome', [(0.0255, 0.0060), (0.0260, 0.0160), (0.0245, 0.0200), (0.0190, 0.0225), (0.0100, 0.0236), (0, 0.0238)], around=40, angle=45)
                for i in range(20):
                    a = i / 20 * TAU
                    m.rod('filler', 'chrome', (0.0258 * math.cos(a), 0.0085, 0.0258 * math.sin(a)), (0.0256 * math.cos(a), 0.0152, 0.0256 * math.sin(a)), 0.0015, around=6)
                m.slab('filler', 'emblem', [(a, b) for a, b in spark(0.0150)], 0.0225, 0.0252, bevel=0.0004, segments=1, angle=30)
    return out, names


def seats(m, at, flare):
    """Its saddles, over the rails and up on the fender. Returns where each is sat on."""
    sat = {}

    def saddle(tag, z0, z1, half, top, low, part='seat', p=3.4, ends=(2.6, 2.8)):
        shape = P.pod(m, f'{part} {tag}', 'seat', z0, z1, half, top, low, lambda t: lerp(low(t), top(t), 0.40), p=p, q=3.2, ends=ends, flat=0.8)
        for s in (1, -1):
            line = []
            for t in [0.5 - 0.5 * math.cos(math.pi * lerp(0.02, 0.98, i / 40)) for i in range(41)]:
                sec = shape['section'](t)
                k = max(range(len(sec)), key=lambda j: sec[j][0])
                line.append((s * (sec[k][0] + 0.0004), sec[k][1], shape['z'](t)))
            m.tube(f'{part} {tag}', 'piping', line, 0.0036, around=7, angle=60)
        return shape
    f = lambda z: REAR[0] + math.sqrt(max(0.0, (FENDER + 0.0305) ** 2 - (z - REAR[1]) ** 2))
    rail = track([(-0.80, 0.560), (-0.62, 0.560), (-0.50, 0.618), (-0.40, 0.668), (-0.33, 0.704), (-0.25, 0.732)])
    z0, z1 = -0.690, -0.258
    z = lambda t: lerp(z0, z1, t)
    base = lambda zz: max(rail(zz), f(zz) + 0.002 if zz < -0.655 else 0)
    with m.only(seat='solo|two-up'):
        half = track([(0, 0.118), (0.20, 0.154), (0.42, 0.158), (0.60, 0.112), (0.80, 0.058), (1, 0.044)])
        top = track([(0, 0.732), (0.10, 0.722), (0.26, 0.672), (0.44, 0.654), (0.62, 0.676), (0.80, 0.722), (0.90, 0.748), (1, 0.764)])
        saddle('saddle', z0, z1, half, top, lambda t: min(base(z(t)), top(t) - 0.028))
        sat['solo'] = sat['two-up'] = [0, 0.656, -0.520]
    # (Behind: a pad down the fender's crown.)
    za, zb = -1.055, -0.700
    zz = lambda t: lerp(za, zb, t)
    with m.only(seat='two-up'):
        wide = track([(0, 0.060), (0.3, 0.082), (0.7, 0.104), (1, 0.104)])
        saddle('pad', za, zb, wide, lambda t: f(zz(t)) + lerp(0.040, 0.052, t), lambda t: f(zz(t)) + 0.0012, part='pillion')
    with m.only(seat='king and queen'):
        half = track([(0, 0.112), (0.20, 0.152), (0.42, 0.158), (0.60, 0.112), (0.80, 0.058), (1, 0.044)])
        top = track([(0, 0.862), (0.12, 0.842), (0.24, 0.700), (0.42, 0.658), (0.62, 0.676), (0.80, 0.722), (0.90, 0.748), (1, 0.764)])
        saddle('king and queen', z0, z1, half, top, lambda t: min(base(z(t)), top(t) - 0.028))
        wide = track([(0, 0.080), (0.3, 0.104), (0.7, 0.112), (1, 0.104)])
        top2 = track([(0, 0.140), (0.18, 0.128), (0.42, 0.078), (0.8, 0.080), (1, 0.086)])
        saddle('king and queen', za, zb, wide, lambda t: f(zz(t)) + top2(t), lambda t: f(zz(t)) + 0.0012, part='pillion')
        sat['king and queen'] = [0, 0.662, -0.500]
    with m.only(sissybar='true'):
        # A tall bar of twisted square stock, Claude's burst at the top of it.
        x = 0.1700
        path = [(x, 0.356, -1.0), (x, 0.480, -1.040), (x * 0.95, 0.700, -1.118), (x * 0.82, 0.900, -1.186), (x * 0.58, 1.080, -1.246), (x * 0.24, 1.225, -1.292), (0.012, 1.275, -1.307)]
        for s in (1, -1):
            m.tube('sissy bar', 'chrome', [(s * a, b, c) for a, b, c in path], 0.0085, around=12, smooth_path=50, angle=50)
            m.rod('sissy bar', 'chrome', (s * 0.1580, 0.356, -1.0), (s * 0.1800, 0.356, -1.0), 0.0140, around=20, bevel=0.002)
        way = unit((0, 1.275 - 0.356, -0.307))
        flat = frame((0, 1.300, -1.3155), unit((0, -way[2], way[1])) * -1, way)
        with m.within(flat):
            m.slab('sissy bar', 'emblem', [(a, b) for a, b in spark(0.052)], -0.0066, 0.0066, bevel=0.0012, segments=1, angle=30)
            m.lathe('sissy bar', 'chrome', [(0.0140, -0.0094), (0.0140, 0.0094)], around=24)
        for h in (0.850, 0.965):
            q = [p_ for p_ in spline(path, 80) if p_[1] >= h][0]
            m.rod('sissy bar', 'chrome', (-q[0], q[1], q[2]), (q[0], q[1], q[2]), 0.0065, around=12)
        q = [p_ for p_ in spline(path, 80) if p_[1] >= 0.908][0]
        with m.within(frame((0, 0.908, q[2] + 0.018), way, (0, -way[2], way[1]))):
            m.cushion('sissy bar', 'seat', (0, 0, 0.012), (0.176, 0.170, 0.042))
    return sat


def front_end(m):
    leg = lambda x, y: np.array([x, y, LEG(y)])
    neck = lambda y: np.array([0, y, AXIS(y)])
    X = 0.0980
    lo, hi = NECK - 0.082, NECK + 0.080
    gap = 0.074
    for y, th in ((lo, 0.030), (hi, 0.024)):
        c = neck(y)
        with m.within(frame(c, UP, (0, 0, 1))):
            # (Square to the fork: the legs come through `gap` ahead of the head.)
            shape = rounded([(-X - 0.033, gap - 0.030), (-0.036, -0.036), (0.036, -0.036), (X + 0.033, gap - 0.030), (X + 0.033, gap + 0.030), (X - 0.030, gap + 0.034), (-X + 0.030, gap + 0.034), (-X - 0.033, gap + 0.030)], [0.024, 0.030, 0.030, 0.024, 0.026, 0.02, 0.02, 0.026], 6)
            m.slab('yokes', 'chrome', shape, -th / 2, th / 2, bevel=0.004, segments=3, angle=40)
            for s in (1, -1):
                m.bolt('yokes', (s * (X + 0.0325), 0, gap + 0.004), (s, 0, 0), 0.0050, 0.005)
    c = neck(hi) + UP * 0.012
    m.bolt('yokes', c, UP, 0.0170, 0.013, mat='chrome', kind='acorn')
    # (How high the legs are where each yoke has them.)
    ytop = float((neck(hi) + AHEAD * gap)[1])
    ylow = float((neck(lo) + AHEAD * gap)[1])
    for s in (1, -1):
        m.rod('fork', 'chrome', leg(s * X, 0.560), leg(s * X, ytop + 0.0105), 0.0215, around=28)
        m.bolt('fork', leg(s * X, ytop + 0.0100), UP, 0.0150, 0.008, mat='chrome', kind='hex')
    with m.on('slider'):
        for s in (1, -1):
            a, b = leg(s * X, 0.300), leg(s * X, 0.700)
            with m.within(frame(a, UP)):
                long = float(np.linalg.norm(b - a))
                m.lathe('sliders', 'cover', [(0.0140, -0.010), (0.0195, -0.004), (0.0240, 0.010), (0.0252, 0.060), (0.0252, long * 0.62), (0.0268, long * 0.66), (0.0268, long - 0.030), (0.0292, long - 0.026), (0.0292, long - 0.004), (0.0272, long), (0.0222, long + 0.0005)], around=32, angle=40)
                m.lathe('sliders', 'rubber', [(0.0270, long - 0.001), (0.0252, long + 0.006), (0.0224, long + 0.007)], around=28)
            m.rod('sliders', 'cover', (s * 0.0780, *FRONT), (s * 0.1270, *FRONT), 0.0215, around=26, bevel=0.003)
            m.bolt('sliders', (s * 0.1270, *FRONT), (s, 0, 0), 0.0125, 0.011, mat='chrome', kind='acorn')
            m.rod('sliders', 'steel', (s * 0.050, *FRONT), (s * 0.080, *FRONT), 0.0100, around=16)
        a = math.radians(56)
        P.caliper(m, 'sliders', FRONT, 0.0620, 0.146, a, out=0.0095)
        q = np.array([0.0820, FRONT[0] + 0.122 * math.cos(a), FRONT[1] - 0.122 * math.sin(a)])
        m.box('sliders', 'cover', q + np.array([-0.0010, 0.0, 0.010]), (0.0085, 0.050, 0.056), bevel=0.003)
        with m.only(frontfender='true'):
            # A sliver of a fender behind the wheel's crown.
            side = track([(0, 0.008), (0.12, 0.022), (0.5, 0.030), (0.88, 0.024), (1, 0.008)])
            size, at = P.fender(m, 'front fender', 'body front', FRONT, SLIM['r'] + 0.014, 0.0560, math.radians(-18), math.radians(76), side, crown=0.014, flare=lambda t: 0.012 * ease(0.86, 1.0, t), n=44)
            for s in (1, -1):
                for t in (0.42, 0.60):
                    p = np.array(at(s * 0.0555, SLIM['r'] + 0.006, t))
                    y = 0.560 if t < 0.5 else 0.500
                    m.tube('front fender', 'chrome', [p, p + np.array([s * 0.010, -0.004, 0.004]), leg(s * (X - 0.010), y) + np.array([0, 0, -0.031])], 0.0055, around=10, smooth_path=8)
    with m.on('front wheel'):
        P.wheel(m, 'front wheel', FRONT, rim_w=0.034, half=0.048, **SLIM)
        P.disc(m, 'front wheel', FRONT, 0.0620, 0.146)
        m.rod('front wheel', 'rims', (0.0430, *FRONT), (0.0600, *FRONT), 0.032, around=30, bevel=0.002)
        for i in range(6):
            a = i / 6 * TAU
            m.bolt('front wheel', (0.0645, FRONT[0] + 0.040 * math.cos(a), FRONT[1] + 0.040 * math.sin(a)), (1, 0, 0), 0.0036)
    # One small lamp, hung low between the legs.
    lamp_at = leg(0, ylow - 0.030) + np.array([0, 0.0, 0.118])
    P.lamp(m, 'headlamp', lamp_at, (0, -0.02, 1), 0.0680, deep=0.112, visor=0.0)
    root = neck(lo) + AHEAD * (gap + 0.020) - UP * 0.012
    m.rod('headlamp', 'chrome', root, lamp_at + np.array([0, 0.050, -0.052]), 0.0105, around=16)
    neck_ = tuple(lamp_at + np.array([0, 0.050, -0.052]) + np.array([0, 0.004, 0]))
    base = neck(hi) + UP * 0.012 + AHEAD * 0.036
    grips = {}
    for name, half, lift in BARS:
        c = base + UP * lift[0] + np.array([0, 0, lift[1]])
        grips[name] = P.bars(m, name, c, half, neck_)
        with m.only(bars=name):
            for s in (1, -1):
                a, b = base + np.array([s * 0.041, 0, 0]) - UP * 0.004, c + np.array([s * 0.041, 0, 0])
                m.rod('risers', 'chrome', a, b, 0.0140, around=22)
                m.rod('risers', 'chrome', b - np.array([0.0135, 0, 0]), b + np.array([0.0135, 0, 0]), 0.0215, around=26, bevel=0.0025)
                m.rod('risers', 'chrome', a, a + unit(b - a) * 0.010, 0.0195, around=24, bevel=0.002)
                m.bolt('risers', b + unit(b - a) * 0.0195, b - a, 0.0045, 0.004)
    # A clock the size of a pocket watch, by the riser.
    F = frame(neck(hi) + UP * 0.046 - AHEAD * 0.012, unit(UP * 0.72 + np.array([0, 0, -0.55])), (0, 0, 1))
    clock(m, F, 0.0310)
    m.rod('console', 'chrome', neck(hi) + UP * 0.010 - AHEAD * 0.022, F[:3, 3] - F[:3, 1] * 0.020, 0.0075, around=14)
    return (size, grips, dict(at=F[:3, 3], way=F[:3, 1]))


def clock(m, F, r):
    """A little speedometer in a cup, in frame `F`: its face is drawn by the engine, its needle turned by it."""
    with m.within(F):
        ring = lambda q, h, k=44: [(q * math.cos(i / k * TAU), h, q * math.sin(i / k * TAU)) for i in range(k)]
        m.skin('console', 'chrome', [ring(0.0005, -0.0320), ring(r * 0.55, -0.0310), ring(r * 0.92, -0.0220), ring(r + 0.0030, -0.0060), ring(r + 0.0034, 0.0030), ring(r + 0.0015, 0.0052), ring(r - 0.0010, 0.0050)], angle=50)
        m.skin('console', 'chrome', [ring(r - 0.0010, 0.0050), ring(r - 0.0018, 0.0042), ring(r - 0.0022, -0.0045)], face='in', angle=50)
        m.skin('console', 'lens', [ring(q, h) for q, h in ((r - 0.0019, 0.0026), (r * 0.7, 0.0040), (r * 0.35, 0.0047), (0.0005, 0.0049))], angle=80)
        m.raw('clock face', 'dial', [(0, -0.0040, 0), *ring(r - 0.0020, -0.0040, 44)], [(0, 1 + (i + 1) % 44, 1 + i) for i in range(44)], outward=False)
        inv = np.linalg.inv(m.M)
        m.uv['clock face'] = lambda p: tuple(0.5 + v / (2 * r) * s_ for v, s_ in zip((inv @ np.array([*p, 1]))[[0, 2]], (-1, 1)))
        with m.on('needle'):
            m.box('needle', 'needle', (0, -0.0014, r * 0.30), (0.0014, 0.0009, r * 0.90), bevel=0)
            m.lathe('needle', 'black', [(0.0036, -0.0024), (0.0036, 0.0000), (0.0028, 0.0008), (0, 0.0010)], around=16, angle=40)


BARS = [
    ('apes', [(0, 0, 0), (0.060, 0, 0), (0.112, 0.045, 0.010), (0.160, 0.175, -0.044), (0.205, 0.288, -0.160), (0.250, 0.330, -0.270), (0.332, 0.306, -0.380)], (0.045, 0)),
    ('drag', [(0, 0, 0), (0.060, 0, 0), (0.150, 0.006, -0.020), (0.226, 0.010, -0.074), (0.352, 0.000, -0.166)], (0.170, -0.120)),
    ('beach', [(0, 0, 0), (0.055, 0, 0), (0.110, 0.022, 0.000), (0.190, 0.066, -0.050), (0.262, 0.080, -0.170), (0.316, 0.070, -0.310), (0.366, 0.046, -0.436)], (0.045, 0)),
    ('zed', [(0, 0, 0), (0.060, 0, 0), (0.150, 0.004, 0.0), (0.168, 0.030, -0.008), (0.186, 0.186, -0.190), (0.200, 0.208, -0.220), (0.230, 0.214, -0.232), (0.350, 0.194, -0.296)], (0.045, 0)),
]


def pipes(m):
    front, rear = port(True), port(False)
    a, b = front[0] + ENGINE, rear[0] + ENGINE
    fw, rw = front[1], rear[1]
    r = 0.0225
    for o, w in ((a, fw), (b, rw)):
        m.rod('header', 'cover', o + w * 0.001, o + w * 0.009, 0.0295, around=28, bevel=0.002)
    ways = {
        # Straight, close together, cut off ahead of the axle.
        'drag': ([a - fw * 0.004, a + fw * 0.034, (-0.126, 0.462, 0.338), (-0.168, 0.335, 0.306), (-0.186, 0.240, 0.226), (-0.188, 0.214, 0.150), (-0.190, 0.210, -0.100), (-0.190, 0.210, -0.420), (-0.190, 0.210, -0.720)],
                 [b + rw * 0.004, b + rw * 0.028, (-0.110, 0.500, -0.158), (-0.158, 0.440, -0.178), (-0.184, 0.360, -0.196), (-0.190, 0.290, -0.262), (-0.191, 0.268, -0.360), (-0.191, 0.266, -0.520), (-0.191, 0.266, -0.660)]),
        # Side by side and rising to the back, like a pair of barrels.
        'shotgun': ([a - fw * 0.004, a + fw * 0.034, (-0.126, 0.462, 0.338), (-0.170, 0.345, 0.308), (-0.190, 0.262, 0.232), (-0.194, 0.250, 0.130), (-0.196, 0.268, -0.100), (-0.198, 0.312, -0.500), (-0.200, 0.362, -0.900), (-0.200, 0.398, -1.180)],
                    [b + rw * 0.004, b + rw * 0.028, (-0.116, 0.505, -0.158), (-0.166, 0.452, -0.172), (-0.192, 0.392, -0.206), (-0.197, 0.352, -0.290), (-0.198, 0.362, -0.500), (-0.200, 0.410, -0.900), (-0.200, 0.4455, -1.180)]),
        # Short, dropped, and turned out at the ends.
        'turnout': ([a - fw * 0.004, a + fw * 0.034, (-0.126, 0.462, 0.338), (-0.168, 0.335, 0.306), (-0.186, 0.240, 0.226), (-0.188, 0.212, 0.150), (-0.190, 0.206, -0.050), (-0.196, 0.202, -0.240), (-0.226, 0.194, -0.330), (-0.262, 0.186, -0.376)],
                    [b + rw * 0.004, b + rw * 0.028, (-0.110, 0.500, -0.158), (-0.158, 0.440, -0.178), (-0.186, 0.360, -0.190), (-0.192, 0.290, -0.250), (-0.196, 0.262, -0.330), (-0.202, 0.254, -0.430), (-0.230, 0.246, -0.520), (-0.266, 0.238, -0.566)]),
    }
    for kind, paths in ways.items():
        with m.only(exhaust=kind):
            for path in paths:
                m.pipe('header', 'pipes', path, [r] * 3 + [r + 0.0016] * 6, around=24, steps=64 if kind == 'shotgun' else 54)
            for p in paths:
                Q = spline(p, 160)
                q = min((v for v in Q[40:]), key=lambda v: abs(v[2] - (-0.280)))
                if p is paths[0]:
                    m.tube('header', 'chrome', [(-0.1330, 0.152, -0.285), (-0.156, 0.166, -0.285), (q[0] + 0.004, q[1] - 0.022, q[2])], 0.0070, around=12, smooth_path=8)
                else:
                    o = min((v for v in spline(paths[0], 160)[40:]), key=lambda v: abs(v[2] - (-0.280)))
                    m.rod('header', 'chrome', o + (q - o) * 0.30, o + (q - o) * 0.70, 0.0070, around=12)
            if kind == 'shotgun':
                Q0, Q1 = [min((v for v in spline(p, 200)[40:]), key=lambda v: abs(v[2] - (-0.960))) for p in paths]
                m.rod('header', 'chrome', Q0 + (Q1 - Q0) * 0.30, Q0 + (Q1 - Q0) * 0.70, 0.0070, around=12)
                m.tube('header', 'chrome', [(-0.1540, 0.366, -0.962), (-0.172, 0.368, -0.962), (Q0[0] + 0.0225, Q0[1], -0.962)], 0.0060, around=10, smooth_path=6)


def controls(m):
    """Forward controls: a peg each side out ahead of the engine, the shifter's toe to the left and the brake's to the right."""
    y, z = 0.380, 0.306
    for s in (1, -1):
        m.tube('pegs', 'chrome', [(s * 0.106, 0.180, 0.382), (s * 0.162, 0.226, 0.380), (s * 0.182, 0.312, 0.346), (s * 0.186, y, z)], [0.0125, 0.0115, 0.0105, 0.0105], around=16, smooth_path=16)
        m.rod('pegs', 'chrome', (s * 0.176, y, z), (s * 0.196, y, z), 0.0165, around=24, bevel=0.003)
        m.rod('pegs', 'rubber', (s * 0.195, y, z), (s * 0.332, y, z), 0.0175, around=22, bevel=0.002)
        for i in range(6):
            m.hoop('pegs', 'chrome', [(s * (0.207 + i * 0.0218) - 0.0022, 0.0165), (s * (0.207 + i * 0.0218) + 0.0022, 0.0165), (s * (0.207 + i * 0.0218) + 0.0022, 0.0190), (s * (0.207 + i * 0.0218) - 0.0022, 0.0190)], at=(0, y, z), around=22, angle=40)
        m.lathe('pegs', 'chrome', [(0.0195, 0), (0.0195, s * 0.004), (0.0160, s * 0.0070), (0, s * 0.0078)], at=(s * 0.3315, y, z), axis='x', around=24, angle=50)
        # The toe pedal and its rod back along the frame.
        toe = np.array([s * 0.294, y + 0.108, z + 0.128])
        m.tube('pedals', 'chrome', [(s * 0.180, y - 0.030, z + 0.010), (s * 0.184, y + 0.010, z + 0.050), (s * 0.196, y + 0.080, z + 0.112), toe - np.array([s * 0.052, 0, 0]), toe - np.array([s * 0.030, 0, 0])], 0.0066, around=12, smooth_path=18)
        m.rod('pedals', 'rubber' if s > 0 else 'chrome', toe - np.array([s * 0.032, 0, 0]), toe + np.array([s * 0.024, 0, 0]), 0.0105, around=18, bevel=0.002)
        m.rod('pedals', 'chrome', (s * 0.168, y - 0.030, z + 0.010), (s * 0.186, y - 0.030, z + 0.010), 0.0095, around=16)
        m.rod('pedals', 'steel', (s * 0.170, y - 0.052, z + 0.004), (s * 0.150, 0.190, 0.020), 0.0036, around=8)
        m.rod('pedals', 'chrome', (s * 0.174, y - 0.032, z + 0.010), (s * 0.170, y - 0.056, z + 0.004), 0.0052, around=10)
        m.rod('pedals', 'steel', (s * 0.150, 0.190, 0.020), (s * 0.128, 0.150, 0.020), 0.0060, around=10)
    # (The sole lies on the peg and against the toe's pedal, the peg just ahead of the heel.)
    line = unit(np.array([0, 0.108, 0.128]))
    up = np.array([0, line[2], -line[1]])
    peg, pedal = np.array([0.288, y, z]) + up * 0.0200, np.array([0.288, y + 0.108, z + 0.128]) + up * 0.0110
    along_ = unit(pedal - peg)
    return dict(heel=peg - along_ * 0.072, along=along_, up=[0, along_[2], -along_[1]])


def chopper():
    m = Model('chopper')
    stand, stand_foot = chassis(m)
    drive(m)
    rear, letter, at, flare = rear_end(m)
    tank, names = tanks(m)
    sat = seats(m, at, flare)
    with m.on('steer'):
        front, grips, needle = front_end(m)
    pipes(m)
    feet = controls(m)
    m.points.update(
        about='The chopper', engine=ENGINE, length=2.74, wheelbase=FRONT[1] - REAR[1], weight=265,
        front=dict(at=[0, *FRONT], profile=P.tire_profile(SLIM['r'], SLIM['w'], SLIM['bead'])), rear=dict(at=[0, *REAR], profile=P.tire_profile(FAT['r'], FAT['w'], FAT['bead'])),
        steer=dict(at=[0, NECK, AXIS(NECK)], rake=RAKE, lock=math.radians(28)), swingarm=None, fork=0.035, stand=dict(at=stand, foot=stand_foot, up=[0.06, 0.05, -1.0]),
        needle=dict(**needle, on='steer'), paint=dict(front=front, rear=rear, oil=[0.6, 0.2], tank={k: [v['long'], v['deep']] for k, v in tank.items()}),
        seat=sat, grips=grips, feet=feet, ground=0.140, name=names, plate=letter, exhaust=[-0.19, 0.210, -0.72],
    )
    return m
