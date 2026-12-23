"""The motors: outboards in three sizes of cowl, a bow-mounted trolling motor, and the propellers they turn.

An outboard's origin is where it clamps to the boat, at the top of the transom: it steers about y there and tilts about x.
Its propeller is modeled about its own shaft, at `prop` in INFO.
"""
import math

from kit import Model, lerp, track

TAU = 2 * math.pi


def oval(w, d, y, z, n=28, power=2.6, front=1.0):
    """A rounded rectangle ring at height y: half width w, half depth d, about z; its front drawn in by `front`."""
    out = []
    for k in range(n):
        a = k / n * TAU
        c, s = math.cos(a), math.sin(a)
        r = (abs(c) ** power + abs(s) ** power) ** (-1 / power)
        x, q = r * s, r * c
        out.append((x * w * (lerp(1, front, max(0, q))), y, z + q * d))
    return out


def lower(m, k, deep):
    """The leg under the cowl: midsection, plates, gearcase and skeg, `k` its size and `deep` how far down the propeller is."""
    y0, z0 = 0.06, -0.30 * k
    leg = track([(y0, (0.105 * k, 0.20 * k, z0)), (-0.18, (0.085 * k, 0.175 * k, z0 - 0.01 * k)), (-deep + 0.33 * k, (0.052 * k, 0.15 * k, z0 - 0.03 * k)), (-deep + 0.10 * k, (0.036 * k, 0.15 * k, z0 - 0.02 * k)), (-deep, (0.030 * k, 0.15 * k, z0))])
    rows = []
    for i in range(22):
        y = lerp(y0, -deep, i / 21)
        w, d, z = leg(y)
        rows.append(oval(w, d, y, z, 24, 2.1, 0.55))
    m.grid('leg', 'leg', rows, closed=True, caps=True, angle=60)
    # The plate over the propeller, and the splash plate above it.
    for y, long, wide, thick in ((-deep + 0.235 * k, 0.30, 0.125, 0.010), (-deep + 0.36 * k, 0.21, 0.085, 0.008)):
        zc = z0 - 0.09 * k
        shape = [(math.sin(a) * wide * k * (0.55 if math.cos(a) > 0.6 else 1), zc + math.cos(a) * long * k) for a in [i / 20 * TAU for i in range(20)]]
        m.slab('leg', 'leg', shape, y - thick, y + thick, bevel=0.004)
    # The gearcase: a torpedo, and the skeg under it.
    zc = z0 + 0.01 * k
    m.lathe('leg', 'leg', [(0.004 * k, 0.245 * k), (0.022 * k, 0.235 * k), (0.042 * k, 0.20 * k), (0.055 * k, 0.13 * k), (0.060 * k, 0.04 * k), (0.060 * k, -0.08 * k), (0.054 * k, -0.17 * k), (0.048 * k, -0.20 * k)], at=(0, -deep, zc), axis='z', angle=50)
    m.side('leg', 'leg', [(zc + 0.10 * k, -deep - 0.03 * k), (zc - 0.02 * k, -deep - 0.21 * k), (zc - 0.10 * k, -deep - 0.23 * k), (zc - 0.13 * k, -deep - 0.21 * k), (zc - 0.13 * k, -deep - 0.03 * k)], -0.009 * k, 0.009 * k, bevel=0.006 * k)
    # Water pickups.
    for s in (-1, 1):
        for i in range(4):
            m.box('leg', 'black', (s * 0.047 * k, -deep + (0.05 + 0.018 * i) * k, zc + (0.13 - 0.008 * i) * k), (0.02 * k, 0.007 * k, 0.05 * k), bevel=0.002)
    return [0, -deep, zc - 0.20 * k]


def bracket(m, k):
    """The clamp and the swivel it turns on, the tilt ram between."""
    for s in (-1, 1):
        m.side('clamp', 'metal', [(0.045, 0.05), (0.045, -0.02), (0.015, -0.03), (0.012, -0.34 * k), (-0.05 * k, -0.36 * k), (-0.09 * k, -0.10 * k), (-0.07 * k, 0.05)], s * 0.115 * k - 0.012, s * 0.115 * k + 0.012, bevel=0.005)
        m.lathe('clamp', 'black', [(0.012, -0.012), (0.012, 0.012)], at=(s * 0.132 * k, -0.12 * k, -0.02 * k), axis='x', around=8)
        m.lathe('clamp', 'black', [(0.012, -0.012), (0.012, 0.012)], at=(s * 0.132 * k, -0.28 * k, -0.01 * k), axis='x', around=8)
    m.tube('clamp', 'chrome', [(0, -0.30 * k, -0.03 * k), (0, -0.04 * k, -0.10 * k)], 0.017 * k)
    m.box('swivel', 'leg', (0, -0.13 * k, -0.115 * k), (0.15 * k, 0.40 * k, 0.09 * k), bevel=0.015)
    m.tube('swivel', 'metal', [(-0.14 * k, 0.03, -0.055 * k), (0.14 * k, 0.03, -0.055 * k)], 0.020 * k)


def outboard(name, style):
    m = Model(name)
    if style == 'big':
        k, deep, top = 1.0, 0.86, 0.80
        sect = [(0.02, (0.17, 0.245, -0.33, 0.80)), (0.07, (0.205, 0.285, -0.335, 0.78)), (0.24, (0.225, 0.325, -0.345, 0.74)), (0.44, (0.222, 0.335, -0.36, 0.70)), (0.60, (0.205, 0.315, -0.375, 0.66)), (0.70, (0.175, 0.27, -0.395, 0.62)), (0.755, (0.125, 0.20, -0.41, 0.6)), (0.775, (0.05, 0.09, -0.42, 0.6))]
    elif style == 'mid':
        k, deep, top = 0.80, 0.72, 0.60
        sect = [(0.02, (0.135, 0.20, -0.26, 0.85)), (0.06, (0.165, 0.235, -0.265, 0.82)), (0.20, (0.178, 0.262, -0.275, 0.78)), (0.36, (0.172, 0.265, -0.285, 0.74)), (0.48, (0.150, 0.235, -0.30, 0.7)), (0.55, (0.110, 0.175, -0.31, 0.66)), (0.578, (0.045, 0.08, -0.315, 0.66))]
    else:
        k, deep, top = 0.56, 0.60, 0.40
        sect = [(0.02, (0.095, 0.15, -0.18, 0.9)), (0.05, (0.118, 0.172, -0.185, 0.88)), (0.14, (0.126, 0.190, -0.19, 0.86)), (0.25, (0.120, 0.188, -0.195, 0.84)), (0.32, (0.100, 0.158, -0.20, 0.8)), (0.355, (0.070, 0.115, -0.205, 0.8)), (0.372, (0.03, 0.05, -0.205, 0.8))]
    at = track(sect)
    ys = [s[0] for s in sect]
    # The apron the cowl sits on, a seam, and the cowl.
    rows, split = [], ys[1] + 0.012
    for i in range(30):
        y = lerp(split, ys[-1], (i / 29) ** 0.8)
        w, d, z, f = at(y)
        rows.append(oval(w, d, y, z, 40, 2.9, f))
    m.grid('cowl', 'cowl', rows, closed=True, caps=True, angle=55)
    w, d, z, f = at(ys[1])
    m.grid('apron', 'leg', [oval(0.09 * k, 0.17 * k, -0.05, z + 0.02, 40, 2.4, 0.7), oval(at(ys[0])[0] * 0.96, at(ys[0])[1] * 0.96, 0.0, z, 40, 2.9, f), oval(w * 0.985, d * 0.985, ys[1] - 0.01, z, 40, 2.9, f), oval(w * 0.985, d * 0.985, split - 0.006, z, 40, 2.9, f)], closed=True, caps=True, angle=40)
    m.grid('apron', 'black', [oval(w * 0.97, d * 0.97, split - 0.008, z, 40, 2.9, f), oval(w * 0.97, d * 0.97, split + 0.004, z, 40, 2.9, f)], closed=True, caps=True)

    def skin(a, y, out=0.0):
        """The cowl's surface at angle `a` (0 to the front) and height y, `out` off it."""
        w, d, z, f = at(y)
        c, s = math.cos(a), math.sin(a)
        r = (abs(c) ** 2.9 + abs(s) ** 2.9) ** (-1 / 2.9)
        return (r * s * lerp(1, f, max(0, r * c)) * (w + out), y, z + r * c * (d + out))
    high = ys[-1]
    # The graphics: a swept blade up each side, and a line over it.
    for s in (-1, 1):
        for part, mat, lo, hi, out in (('cowl blade', 'accent', lambda t: lerp(0.18, 0.40, t ** 1.4), lambda t: lerp(0.21, 0.66, t ** 0.9), 0.003), ('cowl line', 'accent2', lambda t: lerp(0.235, 0.71, t ** 0.9), lambda t: lerp(0.262, 0.745, t ** 0.9), 0.003)):
            rows = []
            for i in range(20):
                t = i / 19
                a = s * lerp(0.55, 2.35, t)
                rows.append([skin(a, lerp(ys[1], high, lerp(lo(t), hi(t), j / 5)), out) for j in range(6)])
            m.grid(part, mat, rows, angle=180)
        # Air intakes at the back.
        for i in range(3 if style != 'small' else 2):
            y = lerp(ys[1], high, 0.60 - 0.09 * i)
            m.tube('vents', 'black', [skin(s * lerp(2.45, 2.95, j / 6), y + 0.02 * j / 6, 0.0) for j in range(7)], 0.008 * k, around=6)
    # Where the name goes: a patch of the cowl's side, as rows of points from its foot to its head.
    letter = [[list(skin(lerp(0.80, 2.15, i / 12), lerp(ys[1], high, lerp(0.10, 0.215, j / 3)), 0.0045)) for i in range(13)] for j in range(4)]
    bracket(m, k)
    prop = lower(m, k, deep)
    if style == 'small':
        # Steered by hand: a tiller with a twist grip, a pull cord and a carrying handle.
        m.tube('tiller', 'leg', [(0, 0.05, -0.05), (0.01, 0.10, 0.12), (0.01, 0.13, 0.34)], [0.022, 0.018, 0.015], smooth_path=12)
        m.lathe('tiller', 'black', [(0.017, 0.0), (0.019, 0.01), (0.017, 0.06), (0.019, 0.12), (0.014, 0.135)], at=(0.01, 0.133, 0.34), axis='z')
        m.tube('tiller', 'black', [(-0.05, 0.24, 0.005), (-0.05, 0.25, 0.03), (0.05, 0.25, 0.03), (0.05, 0.24, 0.005)], 0.010)
    m.points = dict(prop=prop, letter=letter, top=top, size=k, deep=deep)
    return m


def propeller(blades, k=1.0, wide=1.0):
    """A propeller about z, its thrust forward."""
    m = Model(f'propeller {blades}')
    m.lathe('hub', 'prop', [(0.030, 0.085), (0.046, 0.075), (0.050, 0.02), (0.048, -0.06), (0.044, -0.085), (0.036, -0.085)], axis='z', angle=40)
    m.lathe('hub', 'black', [(0.018, -0.07), (0.018, -0.10), (0.010, -0.112)], axis='z', around=8)
    R = 0.185
    for b in range(blades):
        turn = b / blades * TAU
        rows = []
        for face in (1, -1):
            side = []
            for i in range(11):
                t = i / 10
                r = lerp(0.040, R, t)
                chord = (0.075 + 0.085 * math.sin(math.pi * min(1, t * 0.9 + 0.1))) * wide * math.sqrt(max(0.0, 1 - max(0, (t - 0.72) / 0.28) ** 2.2)) + 0.004
                pitch = math.atan2(0.42, TAU * r) + 0.0
                row = []
                for j in range(9):
                    u = j / 8 - 0.5
                    thick = 0.0045 * (1 - (2 * u) ** 2) * (1.3 - t)
                    a = turn + (u * chord * math.cos(pitch)) / r + 0.25 * t * t
                    z = u * chord * math.sin(pitch) + face * thick - 0.028 * t
                    row.append((math.sin(a) * r, math.cos(a) * r, z))
                side.append(row)
            rows.append(side)
        ring = [front + back[::-1] for front, back in zip(*rows)]
        m.grid('blades', 'prop', ring, closed=True, caps=True, angle=70)
    return m


def trolling():
    """A bow trolling motor, down and working: its origin at its mount on the deck, the shaft over the bow ahead of it.

    `head` and `pod` turn on the shaft, at `shaft` in INFO.
    """
    m = Model('trolling')
    z = 0.42
    # The mount: a breakaway bow plate and the arms that lay it down.
    m.box('mount', 'metal', (0, 0.03, -0.02), (0.13, 0.045, 0.62), bevel=0.012)
    m.box('mount', 'black', (0, 0.065, -0.12), (0.10, 0.03, 0.34), bevel=0.01)
    for s in (-1, 1):
        m.side('mount', 'metal', [(-0.02, 0.05), (0.05, 0.05), (z - 0.01, 0.17), (z - 0.01, 0.22), (z - 0.07, 0.22), (-0.02, 0.09)], s * 0.045 - 0.008, s * 0.045 + 0.008, bevel=0.004)
    m.lathe('mount', 'black', [(0.036, 0.10), (0.042, 0.11), (0.042, 0.27), (0.034, 0.28)], at=(0, 0, z), angle=40)
    m.box('mount', 'accent', (0, 0.083, -0.12), (0.06, 0.008, 0.22), bevel=0.003)
    m.tube('shaft', 'shaft', [(0, 0.62, z), (0, -1.02, z)], 0.0145, around=14)
    # The head: a low wedge with an arrow on it for which way it points.
    rows = [oval(w, d, y, z + q, 28, 2.8, 0.7) for y, w, d, q in ((0.60, 0.035, 0.05, 0), (0.625, 0.062, 0.105, 0.005), (0.67, 0.066, 0.115, 0.008), (0.70, 0.055, 0.095, 0.0), (0.712, 0.025, 0.05, -0.01))]
    m.grid('head', 'black', rows, closed=True, caps=True, angle=50)
    m.slab('head', 'accent', [(0, z + 0.075), (0.03, z + 0.01), (0.011, z + 0.015), (0.011, z - 0.05), (-0.011, z - 0.05), (-0.011, z + 0.015), (-0.03, z + 0.01)], 0.706, 0.717, bevel=0.002)
    # The motor, under water.
    m.lathe('pod', 'black', [(0.006, 0.20), (0.030, 0.185), (0.044, 0.14), (0.047, 0.06), (0.047, -0.12), (0.040, -0.17), (0.032, -0.18)], at=(0, -1.06, z), axis='z', angle=40)
    m.side('pod', 'black', [(z + 0.05, -1.10), (z - 0.02, -1.22), (z - 0.06, -1.22), (z - 0.05, -1.10)], -0.006, 0.006, bevel=0.003)
    # The foot pedal, on the deck behind.
    m.box('pedal', 'black', (0.30, 0.045, -1.02), (0.16, 0.03, 0.30), bevel=0.01, turn=(-0.16, 0, 0))
    m.box('pedal', 'metal', (0.30, 0.012, -1.02), (0.19, 0.02, 0.32), bevel=0.006)
    m.box('pedal', 'accent', (0.30, 0.064, -1.02), (0.12, 0.006, 0.22), bevel=0.002, turn=(-0.16, 0, 0))
    m.tube('pedal', 'black', [(0.30, 0.012, -0.86), (0.22, 0.012, -0.55), (0.05, 0.014, -0.30)], 0.007, smooth_path=16, around=6)
    m.points = dict(shaft=[0, 0, z], prop=[0, -1.06, z - 0.18])
    return m


def power_pole():
    """A shallow-water anchor, folded up: its origin at the transom."""
    m = Model('pole')
    m.box('pole', 'black', (0, 0.02, -0.06), (0.09, 0.26, 0.09), bevel=0.012)
    m.tube('pole', 'metal', [(0, 0.08, -0.08), (0, 1.02, -0.17)], 0.021)
    m.tube('pole', 'metal', [(0, 0.02, -0.12), (0, 0.98, -0.21)], 0.014)
    m.lathe('pole', 'black', [(0.03, -0.03), (0.03, 0.03)], at=(0, 1.02, -0.18), axis='x', around=14)
    m.tube('spike', 'pole', [(0, 1.03, -0.16), (0, 0.20, -0.10), (0, -0.05, -0.085)], [0.013, 0.013, 0.007])
    m.box('pole', 'accent', (0, 0.06, -0.107), (0.05, 0.10, 0.006), bevel=0.002)
    return m


def oar(paddle=False):
    """An oar (or a kayak's double paddle) along x, its middle at the origin."""
    m = Model('paddle' if paddle else 'oar')
    half = 1.12
    m.tube('stick', 'shaft', [(-half + 0.35, 0, 0), (half - 0.35 if paddle else 1.25, 0, 0)], 0.0145)
    for s in ((-1, 1) if paddle else (-1,)):
        rows = []
        for i in range(12):
            t = i / 11
            x = s * lerp(half - 0.42, half + 0.08, t)
            w = 0.018 + 0.075 * math.sin(math.pi * min(1, 0.08 + t * 0.78)) ** 0.8 * (1 if t < 0.95 else 0.8)
            rows.append([(x, 0.010 * math.cos(a) + 0.018 * math.sin(math.pi * t), w * math.sin(a)) for a in [q / 14 * TAU for q in range(14)]])
        m.grid('blade', 'blade', rows, closed=True, caps=True, angle=60)
    return m
