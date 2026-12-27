"""The cruiser: a big twin in the classic style. Full fenders, a wide tank with its clock in it, a rigid-looking rear end that isn't."""
import math

import numpy as np

import parts as P
from engine import CLUTCH, GEARBOX, PULLEY, port
from shop import TAU, Model, circle, clamp, ease, frame, lerp, rounded, spark, spline, squircle, stadium, track, unit

ENGINE = np.array([0, 0.285, 0.060])
FRONT, REAR = (0.318, 0.818), (0.318, -0.818)      # the axles (y, z)
TIRE = dict(r=0.318, w=0.063, bead=0.2055)
RAKE = math.atan(0.6249)
AXIS = lambda y: 0.965 - 0.6249 * y                # where the steering axis is at height y
LEG = lambda y: FRONT[1] - 0.6249 * (y - FRONT[0])  # and the fork's legs
UP = np.array([0, math.cos(RAKE), -math.sin(RAKE)])
LEAN = math.radians(9)                             # parked, on its stand
FENDER = 0.340                                     # the fenders' inside


def frame_and_arm(m):
    r = 0.0165
    head = lambda y: np.array([0, y, AXIS(y)])
    m.rod('frame', 'frame', head(0.748), head(0.892), 0.031, around=32, bevel=0.003)
    for y in (0.745, 0.889):
        m.rod('frame', 'chrome', head(y), head(y + 0.004), 0.0335, around=32, bevel=0.0012)
    # Backbone, down to the seat post; the two downtubes, under the engine and up behind it.
    m.tube('frame', 'frame', [(0, 0.822, 0.440), (0, 0.800, 0.300), (0, 0.775, 0.060), (0, 0.735, -0.120), (0, 0.660, -0.235), (0, 0.622, -0.330)], 0.0225, around=18, smooth_path=30)
    for s in (1, -1):
        m.tube('frame', 'frame', [(s * 0.020, 0.772, 0.478), (s * 0.050, 0.690, 0.456), (s * 0.098, 0.500, 0.405), (s * 0.126, 0.280, 0.338), (s * 0.130, 0.176, 0.292), (s * 0.130, 0.146, 0.215), (s * 0.130, 0.145, 0.050), (s * 0.130, 0.145, -0.250), (s * 0.132, 0.156, -0.375), (s * 0.134, 0.215, -0.430), (s * 0.134, 0.340, -0.448), (s * 0.126, 0.480, -0.456), (s * 0.098, 0.575, -0.424), (s * 0.052, 0.616, -0.352), (s * 0.018, 0.626, -0.318)], r, around=16, smooth_path=70)
        # The casting the rear arm turns in.
        m.rod('frame', 'frame', (s * 0.088, 0.318, -0.448), (s * 0.158, 0.318, -0.448), 0.031, around=28, bevel=0.003)
        m.rod('frame', 'chrome', (s * 0.156, 0.318, -0.448), (s * 0.161, 0.318, -0.448), 0.024, around=28, bevel=0.002)
        m.bolt('frame', (s * 0.161, 0.318, -0.448), (s, 0, 0), 0.0095, 0.007, kind='hex')
        m.box('frame', 'frame', (s * 0.072, 0.158, 0.215), (0.120, 0.008, 0.060), bevel=0.002)   # engine mounts
        m.box('frame', 'frame', (s * 0.072, 0.158, -0.080), (0.120, 0.008, 0.070), bevel=0.002)
        # The struts the rear fender hangs from.
        m.side('struts', 'chrome', rounded([(-0.420, 0.512), (-0.420, 0.546), (-0.700, 0.588), (-0.960, 0.560), (-0.966, 0.534), (-0.700, 0.552)], [0.014, 0.014, 0.10, 0.012, 0.012, 0.10], 6), *sorted((s * 0.0975, s * 0.1055)), bevel=0.0022, segments=2)
        for z, y in ((-0.560, 0.5495), (-0.700, 0.5690), (-0.905, 0.5530)):
            m.bolt('struts', (s * 0.1055, y, z), (s, 0, 0), 0.0070, 0.006, mat='chrome', kind='acorn')
            m.rod('struts', 'chrome', (s * 0.0835, y, z), (s * 0.099, y, z), 0.009, around=16)
        m.rod('struts', 'frame', (s * 0.104, 0.529, -0.436), (s * 0.124, 0.529, -0.436), 0.012, around=16)
        # Pegs for whoever is behind.
        with m.only(seat='two-up|king and queen'):
            m.tube('pillion pegs', 'chrome', [(s * 0.128, 0.400, -0.452), (s * 0.176, 0.392, -0.470), (s * 0.196, 0.390, -0.474)], 0.0085, around=12)
            m.rod('pillion pegs', 'rubber', (s * 0.194, 0.390, -0.474), (s * 0.282, 0.390, -0.474), 0.0165, around=20, bevel=0.003)
            m.lathe('pillion pegs', 'chrome', [(0.0135, 0), (0.0150, s * 0.002), (0.0120, s * 0.006), (0, s * 0.0072)], at=(s * 0.281, 0.390, -0.474), axis='x', around=20)
    m.rod('frame', 'frame', (-0.13, 0.150, -0.330), (0.13, 0.150, -0.330), 0.0125, around=14)
    m.rod('frame', 'frame', (-0.126, 0.330, 0.352), (0.126, 0.330, 0.352), 0.0125, around=14)
    # The regulator and an oil cooler's fins, across the downtubes.
    for i in range(9):
        m.box('frame', 'black', (0, 0.366 + i * 0.0105, 0.402 - i * 0.0026), (0.130, 0.0042, 0.040), bevel=0.001)
    m.box('frame', 'black', (0, 0.408, 0.386), (0.110, 0.094, 0.012), bevel=0.002)
    m.rod('frame', 'frame', (-0.112, 0.408, 0.384), (0.112, 0.408, 0.384), 0.0070, around=12)
    # The oil tank under the seat, its filler to the right and its lines down.
    body = [(0.112, 0.098, 0.455), (0.118, 0.103, 0.460), (0.120, 0.105, 0.475), (0.120, 0.105, 0.560), (0.116, 0.101, 0.572), (0.104, 0.090, 0.578)]
    m.grid('oil tank', 'body oil', [[(x, y, z) for x, z in squircle(w, d, 3.6, 44, (0, -0.316))] for w, d, y in body], closed=True, caps=True, angle=45)
    m.lathe('oil tank', 'chrome', [(0.020, 0), (0.020, 0.010), (0.0235, 0.012), (0.0235, 0.022), (0.021, 0.025), (0.008, 0.027), (0, 0.0272)], at=(-0.074, 0.577, -0.292), around=26, angle=40)
    for dx in (-0.012, 0.012):
        m.tube('oil tank', 'rubber', [(-0.040 + dx, 0.458, -0.262), (-0.050 + dx, 0.425, -0.214), (-0.082 + dx * 0.4, 0.360, -0.140), (-0.076 + dx * 0.6, 0.262, -0.058)], 0.0052, around=10, smooth_path=20)

    pivot = ENGINE + np.array([0, *GEARBOX])
    with m.on('swingarm'):
        # The rear arm: a triangle each side, joined ahead of the wheel, hung on the axle.
        for s in (1, -1):
            x = s * 0.1135
            m.tube('swingarm', 'frame', [(x, 0.318, -0.450), (x, 0.316, -0.620), (x, 0.318, -0.790)], 0.0135, around=16)
            m.tube('swingarm', 'frame', [(x, 0.322, -0.800), (x, 0.440, -0.640), (x, 0.464, -0.560), (x, 0.446, -0.514), (x, 0.390, -0.502), (x, 0.320, -0.506)], 0.0105, around=14, smooth_path=26)
            m.side('swingarm', 'frame', rounded([(-0.770, 0.292), (-0.770, 0.346), (-0.866, 0.346), (-0.880, 0.318), (-0.866, 0.292)], 0.014, 5), x - 0.0085, x + 0.0085, bevel=0.002)
            m.rod('swingarm', 'chrome', (s * 0.1215, REAR[0], REAR[1]), (s * 0.1275, REAR[0], REAR[1]), 0.0205, around=24, bevel=0.002)
            # (A low nut to the right: the pipes pass there.)
            m.bolt('swingarm', (s * 0.1275, REAR[0], REAR[1]), (s, 0, 0), 0.0135, 0.012 if s > 0 else 0.006, mat='chrome', kind='acorn' if s > 0 else 'hex')
            m.rod('swingarm', 'steel', (s * 0.060, REAR[0], REAR[1]), (s * 0.1060, REAR[0], REAR[1]), 0.0105, around=16)
        m.rod('swingarm', 'frame', (-0.1135, 0.318, -0.466), (0.1135, 0.318, -0.466), 0.0115, around=14)
        P.caliper(m, 'swingarm', REAR, -0.0800, 0.146, math.radians(-62), out=0.0125)
        m.box('swingarm', 'frame', (-0.100, 0.372, -0.726), (0.020, 0.030, 0.050), bevel=0.004)
        # The belt, round the two pulleys, and the guard over it.
        px, r0, r1 = PULLEY['x'], PULLEY['r'], 0.112
        a, b = (pivot[2], pivot[1]), (REAR[1], REAR[0])
        line = lambda q: stadium(a, r0 + q, b, r1 + q, 40)
        inner, outer = line(0.0006), line(0.0048)
        x0, x1 = px - 0.0095, px + 0.0095
        rows = [[(x0, y, z) for z, y in inner], [(x0, y, z) for z, y in outer], [(x1, y, z) for z, y in outer], [(x1, y, z) for z, y in inner]]
        m.grid('belt', 'belt', [*rows, rows[0]], closed=True, angle=30)
    m.rod('gearbox pulley', 'steel', (0.055, pivot[1], pivot[2]), (px + 0.0098, pivot[1], pivot[2]), r0, around=30)

    # Its stand, turned up along the left rail when it is ridden.
    foot = np.array([0.150, 0.128, 0.170])
    m.rod('frame', 'frame', (0.128, 0.140, 0.170), (0.146, 0.128, 0.170), 0.0125, around=14)
    with m.on('stand'):
        # (It is down when the machine leans `LEAN` to the left on it.)
        tip = np.array([0.248, 0.248 * math.tan(LEAN) - 0.002, 0.205])
        m.tube('stand', 'chrome', [foot, lerp(foot, tip, 0.5) + np.array([0.006, 0.006, 0.004]), tip + np.array([0, 0.008, 0])], [0.0098, 0.0082, 0.0082], around=14, smooth_path=14)
        m.rod('stand', 'chrome', foot + np.array([-0.006, 0.004, 0]), foot + np.array([0.010, -0.007, 0]), 0.0135, around=18, bevel=0.002)
        with m.within(frame(tip, (-math.sin(LEAN), math.cos(LEAN), 0), (0.45, 0, 1))):
            m.box('stand', 'chrome', (0, 0.0045, 0.012), (0.030, 0.009, 0.066), bevel=0.003)
    return pivot, foot, tip


def rear_end(m):
    with m.on('rear wheel'):
        P.disc(m, 'rear wheel', REAR, -0.0800, 0.146)
        m.rod('rear wheel', 'rims', (-0.0760, *REAR), (-0.0540, *REAR), 0.032, around=30, bevel=0.002)
        for i in range(6):
            a = i / 6 * TAU
            m.bolt('rear wheel', (-0.0825, REAR[0] + 0.040 * math.cos(a), REAR[1] + 0.040 * math.sin(a)), (-1, 0, 0), 0.0036)
        # The final drive's rear pulley: toothed, lightened with five windows.
        px = PULLEY['x']
        rim, n = [], 70
        for i in range(n):
            for k, q in ((0.0, 0.1122), (0.44, 0.1122), (0.54, 0.1082), (0.90, 0.1082)):
                a = (i + k) / n * TAU
                rim.append((REAR[1] + q * math.sin(a), REAR[0] + q * math.cos(a)))
        win = []
        for i in range(5):
            a = (i + 0.5) / 5 * TAU
            arc = lambda q, w, k: [(REAR[1] + q * math.sin(a + lerp(-w, w, j / k)), REAR[0] + q * math.cos(a + lerp(-w, w, j / k))) for j in range(k + 1)]
            win.append(rounded(arc(0.092, 0.42, 6) + arc(0.052, 0.34, 3)[::-1], [0.008] + [0] * 5 + [0.008, 0.008, 0, 0, 0.008], 4))
        m.sheet('rear wheel', 'alloy', rim, win + [circle(0.022, 24, (REAR[1], REAR[0]))], px - 0.0085, px + 0.0085, bevel=0, angle=24)
        m.rod('rear wheel', 'rims', (0.0540, *REAR), (0.0772, *REAR), 0.044, around=36, bevel=0.002)
    side = track([(0, 0.030), (0.05, 0.062), (0.16, 0.088), (0.40, 0.108), (0.66, 0.128), (0.86, 0.118), (0.95, 0.078), (1, 0.030)])
    flare = lambda t: 0.020 * ease(0.84, 1.0, t) ** 1.4
    size, at = P.fender(m, 'rear fender', 'body rear', REAR, FENDER, 0.0830, math.radians(-64), math.radians(98), side, crown=0.020, flare=flare, n=60)
    # The tail lamp, a tombstone of red glass in a chrome shell; its turn signals on a bar; the plate below.
    t = 0.845
    q = np.array(at(0, FENDER + 0.0225 + flare(t), t))
    out = unit(np.array([0, q[1] - REAR[0], q[2] - REAR[1]]))
    F = frame(q, out, (0, 1, 0))
    with m.within(F):
        shape = rounded([(-0.036, -0.046), (0.036, -0.046), (0.036, 0.034), (0.018, 0.052), (-0.018, 0.052), (-0.036, 0.034)], [0.010, 0.010, 0.020, 0.014, 0.014, 0.020], 5)
        ring = lambda k, h: [(x * k, h, z * k) for x, z in shape]
        m.skin('tail lamp', 'chrome', [ring(0.80, -0.006), ring(0.90, 0.010), ring(1.0, 0.030), ring(1.04, 0.040), ring(1.04, 0.045), ring(0.96, 0.047)], angle=50)
        m.grid('tail lamp', 'red lamp', [ring(0.965, 0.0445), ring(0.955, 0.0540), ring(0.88, 0.0610), ring(0.60, 0.0640)], closed=True, caps=True, angle=50)
    bar = np.array(at(0, FENDER + 0.024, 0.772))
    for s in (1, -1):
        e = np.array([s * 0.158, bar[1] + 0.012, bar[2] - 0.020])
        m.tube('tail lamp', 'chrome', [(s * 0.060, bar[1] + 0.000, bar[2] + 0.000), (s * 0.100, bar[1] + 0.008, bar[2] - 0.012), e], 0.0072, around=12, smooth_path=10)
        P.blinker(m, 'tail lamp', e + np.array([s * 0.010, 0, -0.016]), (0, 0, -1), 0.029, 'amber lamp')
    t = 0.985
    q = np.array(at(0, FENDER + 0.022 + flare(t), t))
    with m.only(plate='true'):
        letter = P.plate(m, 'plate', q + np.array([0, 0.004, -0.062]), -0.30)
        m.tube('plate', 'chrome', [q + np.array([0, 0.020, 0.002]), q + np.array([0, 0.036, -0.026]), q + np.array([0, 0.030, -0.052])], 0.0060, around=10, smooth_path=8)
    return size, letter


def tank(m):
    """The tank: wide, soft, in one with the console down its middle."""
    z0, z1 = -0.162, 0.400
    half = track([(0, 0.078), (0.14, 0.104), (0.36, 0.153), (0.60, 0.174), (0.80, 0.160), (0.93, 0.132), (1, 0.112)])
    top = track([(0, 0.782), (0.14, 0.814), (0.36, 0.858), (0.62, 0.893), (0.84, 0.902), (1, 0.886)])
    low = track([(0, 0.722), (0.3, 0.720), (0.6, 0.722), (0.85, 0.735), (1, 0.752)])
    mid = lambda t: lerp(low(t), top(t), 0.42)
    body = P.pod(m, 'tank', 'body tank', z0, z1, half, top, low, mid, p=2.35, q=2.7, ends=(3.0, 3.6), flat=0.55, n=52)
    height = lambda z, x=0.0: float(np.interp(abs(x), *zip(*body['section'](clamp((z - z0) / (z1 - z0)))[:P.FINE])))
    # A seam where its halves are welded, underneath the knees' line; its rubber mount at the neck.
    m.lathe('tank', 'rubber', [(0.028, -0.010), (0.032, -0.006), (0.032, 0.012), (0.027, 0.016)], at=(0, 0.8175, 0.4030), axis='z', around=24)
    # The console: a teardrop of chrome laid along the top, the clock in its head.
    cz0, cz1 = -0.120, 0.318
    wide = track([(0, 0.006), (0.12, 0.020), (0.42, 0.031), (0.66, 0.052), (0.80, 0.0665), (0.90, 0.060), (1, 0.010)])
    tall = track([(0, 0.003), (0.10, 0.010), (0.45, 0.018), (0.72, 0.030), (0.86, 0.030), (0.96, 0.016), (1, 0.004)])
    rows = []
    n = 46
    for i in range(n + 1):
        t = 0.5 - 0.5 * math.cos(math.pi * i / n)
        z = lerp(cz0, cz1, t)
        w, h = wide(t), tall(t)
        row = []
        for j in range(25):
            a = lerp(-math.pi / 2, math.pi / 2, j / 24)
            x = w * math.copysign(abs(math.sin(a)) ** 0.72, math.sin(a))
            row.append((x, lerp(height(z, w) - 0.006, height(z) + h, math.cos(a) ** 0.62), z))
        rows.append(row)
    m.skin('console', 'chrome', rows, closed=False, angle=60)
    clock = np.array([0, height(0.226) + 0.0350, 0.226])
    way = unit((0, 1, -0.19))
    F = frame(clock, way, (0, 0, 1))
    with m.within(F):
        r = 0.050
        ring = lambda q, h, k=56: [(q * math.cos(i / k * TAU), h, q * math.sin(i / k * TAU)) for i in range(k)]
        m.skin('console', 'chrome', [ring(r + 0.0035, -0.022), ring(r + 0.0045, 0.000), ring(r + 0.0040, 0.0040), ring(r + 0.0015, 0.0060), ring(r - 0.0010, 0.0056)], angle=50)
        m.skin('console', 'chrome', [ring(r - 0.0010, 0.0056), ring(r - 0.0020, 0.0050), ring(r - 0.0025, -0.0045)], face='in', angle=50)
        m.skin('console', 'lens', [ring(q, h) for q, h in ((r - 0.0022, 0.0030), (r * 0.7, 0.0052), (r * 0.35, 0.0062), (0.0005, 0.0064))], angle=80)
        # (Its face is drawn by the engine: u and v over it.)
        m.raw('clock face', 'dial', [(0, -0.0040, 0), *ring(r - 0.0022, -0.0040, 56)], [(0, 1 + (i + 1) % 56, 1 + i) for i in range(56)], outward=False)
        inv = np.linalg.inv(F)
        m.uv['clock face'] = lambda p: tuple(0.5 + v / (2 * r) * s_ for v, s_ in zip((inv @ np.array([*p, 1]))[[0, 2]], (-1, 1)))
        with m.on('needle'):
            m.tube('needle', 'needle', [(0, -0.0012, -0.010), (0, -0.0012, 0.0)], [0.0016, 0.0016], around=6)
            m.box('needle', 'needle', (0, -0.0012, 0.0170), (0.0018, 0.0010, 0.034), bevel=0, taper=(1, 1))
            m.lathe('needle', 'black', [(0.0052, -0.0022), (0.0052, 0.0002), (0.0040, 0.0010), (0, 0.0012)], around=20, angle=40)
    # The key's switch behind it, the badge on the tail of it; a filler cap each side.
    y = height(0.110) + 0.0225
    m.lathe('console', 'chrome', [(0.0190, -0.006), (0.0190, 0.004), (0.0165, 0.007), (0.0120, 0.0085), (0.0114, 0.0052)], at=(0, y, 0.112), around=28, angle=40)
    m.lathe('console', 'black', [(0.0118, 0.003), (0.0118, 0.0068)], at=(0, y, 0.112), around=20)
    m.box('console', 'bolt', (0, y + 0.013, 0.112), (0.0030, 0.016, 0.020), bevel=0.001)
    for s in (1, -1):
        cap = np.array([s * 0.1000, height(0.196, 0.1000), 0.196])
        lie = lambda x, z: height(z, abs(x))
        n_ = unit((-(lie(cap[0] + 0.006, cap[2]) - lie(cap[0] - 0.006, cap[2])) / 0.012, 1.0, -(lie(cap[0], cap[2] + 0.006) - lie(cap[0], cap[2] - 0.006)) / 0.012))
        with m.within(frame(cap - n_ * 0.004, n_)):
            m.lathe('console', 'chrome', [(0.0330, -0.016), (0.0330, 0.0045), (0.0315, 0.0060), (0.0290, 0.0062)], around=40, angle=40)
            m.lathe('console', 'chrome', [(0.0285, 0.004), (0.0290, 0.0145), (0.0275, 0.0185), (0.0220, 0.0215), (0.0120, 0.0232), (0, 0.0236)], around=40, angle=45)
            for i in range(20):
                a = i / 20 * TAU
                m.rod('console', 'chrome', (0.0288 * math.cos(a), 0.0065, 0.0288 * math.sin(a)), (0.0286 * math.cos(a), 0.0140, 0.0286 * math.sin(a)), 0.0016, around=6)
    # Knee pads; and where the name goes, on each side above the wings.
    name = P.patch(body, 1, 0.905, 0.405, lambda t: lerp(low(t), top(t), 0.36), lambda t: lerp(low(t), top(t), 0.74), out=0.0016)
    return body, height, name, dict(at=clock - way * 0.0, way=way)


def seats(m, height):
    """Its three saddles. Returns where each is sat on."""
    sat = {}
    def pipe(name, shape):
        """Piping round the widest of a cushion, all the way."""
        side = []
        for i in range(41):
            t = 0.5 - 0.5 * math.cos(math.pi * lerp(0.02, 0.98, i / 40))
            x, y = max(shape['section'](t))
            side.append((x + 0.0004, y, shape['z'](t)))
        # (Straight across behind the two ends, just clear of them.)
        ends = [[(x * k, y, z + d) for k in (0.5, 0.0, -0.5)] for (x, y, z), d in ((side[-1], 0.0010), (side[0], -0.0010))]
        m.tube(name, 'piping', [*side, *ends[0], *[(-x, y, z) for x, y, z in side[::-1]], *[(-x, y, z) for x, y, z in ends[1]]], 0.0036, around=7, angle=60, closed=True)

    def saddle(tag, z0, z1, half, top, low, part='seat', p=3.4):
        shape = P.pod(m, f'{part} {tag}', 'seat', z0, z1, half, top, low, lambda t: lerp(low(t), top(t), 0.40), p=p, q=3.2, ends=(2.6, 2.8), flat=0.8)
        pipe(f'{part} {tag}', shape)
        return shape
    f = lambda z: REAR[0] + math.sqrt(max(0.0, (FENDER + 0.0265) ** 2 - (z - REAR[1]) ** 2))   # the top of the rear fender
    front_low = track([(-0.60, 0.600), (-0.50, 0.594), (-0.42, 0.602), (-0.30, 0.660), (-0.16, 0.700)])

    with m.only(seat='solo|two-up'):
        # A bucket, its back turned up, with a skirt of studs.
        z0, z1 = -0.560, -0.120
        z = lambda t: lerp(z0, z1, t)
        half = track([(0, 0.128), (0.18, 0.168), (0.40, 0.176), (0.62, 0.150), (0.82, 0.108), (1, 0.078)])
        top = track([(0, 0.752), (0.10, 0.742), (0.28, 0.692), (0.50, 0.668), (0.72, 0.690), (1, 0.770)])
        low = lambda t: max(front_low(z(t)), 0.600) - 0.0 if z(t) > -0.46 else max(f(z(t)), 0.602)
        saddle('saddle', z0, z1, half, top, lambda t: min(low(t), top(t) - 0.035))
        sat['solo'] = [0, 0.670, -0.330]
        for s in (1, -1):
            for i in range(15):
                t = lerp(0.10, 0.80, i / 14)
                m.bolt('seat saddle', (s * (half(t) * (1 - abs(2 * t - 1) ** (2.6 if t < 0.5 else 2.8)) ** (1 / 2.7) * 0.988 + 0.0004), lerp(low(t), top(t), 0.40) - 0.016, z(t)), (s, 0.05, 0), 0.0042, 0.0035, mat='stud', kind='dome')
    with m.only(seat='two-up'):
        back(m, saddle, f, 'two-up', 0.066, 0.118)
        sat['two-up'] = sat['solo']
    with m.only(seat='king and queen'):
        z0, z1 = -0.566, -0.120
        half = track([(0, 0.140), (0.18, 0.172), (0.40, 0.176), (0.62, 0.148), (0.82, 0.106), (1, 0.078)])
        top = track([(0, 0.842), (0.12, 0.826), (0.26, 0.718), (0.44, 0.672), (0.70, 0.690), (1, 0.770)])
        z = lambda t: lerp(z0, z1, t)
        low = lambda t: min(max(front_low(z(t)), 0.600) if z(t) > -0.46 else max(f(z(t)), 0.602), top(t) - 0.035)
        saddle('king and queen', z0, z1, half, top, low)
        back(m, saddle, f, 'king and queen', 0.100, 0.132)
        sat['king and queen'] = [0, 0.674, -0.330]
    return sat, f


def back(m, saddle, f, tag, thick, wide):
    z0, z1 = -0.930, -0.572
    z = lambda t: lerp(z0, z1, t)
    half = track([(0, wide * 0.78), (0.3, wide), (0.7, wide * 1.04), (1, wide * 0.92)])
    top = lambda t: f(z(t)) + thick + 0.018 * (1 - t)
    # (Its foot is hollowed to the fender's crown, and hangs over it at the sides.)
    saddle(tag, z0, z1, half, top, lambda t: f(z(t)) + 0.0012, part='pillion')


def luggage(m, f):
    with m.only(backrest='true'):
        # A hoop of bar from the struts, with a pad on it.
        x = 0.1125
        path = [(x, 0.556, -0.905), (x, 0.640, -0.925), (x * 0.98, 0.780, -0.958), (x * 0.84, 0.930, -0.996), (x * 0.45, 0.985, -1.010), (0, 0.994, -1.012)]
        m.tube('backrest', 'chrome', path + [(-a, b, c) for a, b, c in path[-2::-1]], 0.0080, around=14, smooth_path=70, angle=50)
        for s in (1, -1):
            m.rod('backrest', 'chrome', (s * 0.104, 0.553, -0.905), (s * 0.1235, 0.553, -0.905), 0.0125, around=18, bevel=0.002)
        with m.within(frame((0, 0.880, -0.9655), (0, 0.236, 0.9715), (0, 0.9715, -0.236))):
            m.cushion('backrest', 'seat', (0, 0.0060, 0), (0.176, 0.046, 0.140))
    with m.only(saddlebags='true'):
        for s in (1, -1):
            bag(m, s)


def bag(m, s):
    """A leather saddlebag: a gusseted box, its lid strapped down with two buckles, studded."""
    x0, x1 = 0.1240, 0.2860
    prof = rounded([(-1.105, 0.440), (-1.120, 0.645), (-0.690, 0.655), (-0.655, 0.440)], [0.060, 0.030, 0.030, 0.050], 8)
    m.side('saddlebags', 'bags', prof, *sorted((s * x0, s * x1)), bevel=0.016, segments=4, angle=50)
    lid = rounded([(-1.128, 0.632), (-1.124, 0.700), (-1.090, 0.716), (-0.715, 0.722), (-0.682, 0.706), (-0.682, 0.640)], [0.004, 0.020, 0.030, 0.030, 0.020, 0.004], 5)
    m.side('saddlebags', 'bags', lid, *sorted((s * (x0 - 0.0035), s * (x1 + 0.006))), bevel=0.012, segments=4, angle=50)
    # The flap down its front, shaped like the wings on the tank.
    flap = rounded([(-1.112, 0.660), (-0.698, 0.660), (-0.706, 0.590), (-0.800, 0.572), (-0.905, 0.520), (-1.010, 0.572), (-1.104, 0.584)], [0.002, 0.002, 0.020, 0.030, 0.045, 0.030, 0.020], 6)
    m.side('saddlebags', 'bags', flap, *sorted((s * (x1 - 0.004), s * (x1 + 0.0056))), bevel=0.0018, angle=35)
    X = x1 + 0.0056
    trim = [(z, y) for z, y in spline([(-1.092, 0.606), (-1.010, 0.592), (-0.905, 0.542), (-0.800, 0.592), (-0.722, 0.608)], 23)]
    for z, y in trim:
        m.bolt('saddlebags', (s * X, y, z), (s, 0, 0), 0.0036, 0.0030, mat='stud', kind='dome')
    for z in (-1.020, -0.790):
        strap = rounded([(z - 0.0145, 0.474), (z - 0.0145, 0.672), (z + 0.0145, 0.672), (z + 0.0145, 0.474), (z, 0.458)], [0.002, 0.004, 0.004, 0.002, 0.003], 3)
        m.side('saddlebags', 'bags', strap, *sorted((s * (X - 0.002), s * (X + 0.0036))), bevel=0.0010, angle=35)
        Y = 0.536
        X2 = X + 0.0036
        hoop = [(s * (X2 + 0.0022), Y + b, z + a) for a, b in rounded([(-0.021, -0.0145), (0.021, -0.0145), (0.021, 0.0145), (-0.021, 0.0145)], 0.006, 4)]
        m.tube('saddlebags', 'chrome', hoop, 0.0024, closed=True, around=8, angle=60)
        m.rod('saddlebags', 'chrome', (s * (X2 + 0.0030), Y - 0.014, z), (s * (X2 + 0.0034), Y + 0.016, z), 0.0016, around=8)
        for y in (0.488, 0.502):
            m.bolt('saddlebags', (s * X2, y, z), (s, 0, 0), 0.0020, 0.0012, mat='stud', kind='dome')
    emb = [(-0.905 + z, 0.6080 + y) for z, y in spark(0.026)]
    m.side('saddlebags', 'stud', emb, *sorted((s * (X - 0.001), s * (X + 0.0016))), bevel=0.0004, segments=1, angle=30)
    # The bracket it hangs from.
    for z in (-0.960, -0.780):
        m.rod('saddlebags', 'chrome', (s * 0.1035, 0.5560, z if z < -0.9 else -0.780), (s * 0.1270, 0.5560, z if z < -0.9 else -0.780), 0.0060, around=12)


def front_end(m):
    """What turns with the bars: yokes, fork, lamps, screen, and on the sliders the wheel and its fender."""
    leg = lambda x, y: np.array([x, y, LEG(y)])
    neck = lambda y: np.array([0, y, AXIS(y)])
    X = 0.1080
    # The yokes: plates across, square to the forks, above and below the steering head.
    for y, th in ((0.724, 0.026), (0.905, 0.022)):
        c = neck(y)
        with m.within(frame(c, UP, (0, 0, 1))):
            gap = float(np.dot(leg(0, y) - c, unit((0, math.sin(RAKE), math.cos(RAKE)))))
            shape = rounded([(-X - 0.040, gap - 0.034), (X + 0.040, gap - 0.034), (X + 0.040, gap + 0.030), (X - 0.02, gap + 0.040), (-X + 0.02, gap + 0.040), (-X - 0.040, gap + 0.030)], [0.026, 0.026, 0.028, 0.02, 0.02, 0.028], 6)
            m.slab('yokes', 'chrome', shape, -th / 2, th / 2, bevel=0.004, segments=3, angle=40)
            m.lathe('yokes', 'chrome', [(0.0330, -th / 2), (0.0330, th / 2)], around=30)
            m.box('yokes', 'chrome', (0, 0, gap / 2 - 0.012), (0.056, th * 0.9, gap * 0.9), bevel=0.003)
    c = neck(0.905) + UP * 0.011
    m.bolt('yokes', c, UP, 0.0170, 0.013, mat='chrome', kind='acorn')
    for s in (1, -1):
        m.rod('fork', 'chrome', leg(s * X, 0.4300), leg(s * X, 0.9180), 0.0205, around=24)
        m.bolt('fork', leg(s * X, 0.9165), UP, 0.0145, 0.008, mat='chrome', kind='hex')
        # The covers over the upper legs, from yoke to yoke and a skirt below.
        a, b = leg(s * X, 0.578), leg(s * X, 0.8930)
        with m.within(frame(a, UP)):
            long = float(np.linalg.norm(b - a))
            m.lathe('fork', 'chrome', [(0.0225, 0.004), (0.0295, 0.0), (0.0305, 0.003), (0.0305, 0.016), (0.0290, 0.019), (0.0290, long - 0.002), (0.0275, long)], around=30, angle=40)
    with m.on('slider'):
        for s in (1, -1):
            # The lower legs, with their caps, lugs and the axle's clamp.
            a, b = leg(s * X, 0.262), leg(s * X, 0.545)
            with m.within(frame(a, UP)):
                long = float(np.linalg.norm(b - a))
                m.lathe('sliders', 'cover', [(0.0150, -0.006), (0.0205, 0.000), (0.0240, 0.012), (0.0250, 0.060), (0.0250, long - 0.034), (0.0280, long - 0.030), (0.0280, long - 0.004), (0.0262, long), (0.0212, long + 0.0005)], around=30, angle=40)
                m.lathe('sliders', 'rubber', [(0.0262, long - 0.001), (0.0245, long + 0.006), (0.0214, long + 0.007)], around=26)
            m.rod('sliders', 'cover', (s * 0.0860, *FRONT), (s * 0.1360, *FRONT), 0.0215, around=26, bevel=0.003)
            m.bolt('sliders', (s * 0.1360, *FRONT), (s, 0, 0), 0.0125, 0.011, mat='chrome', kind='acorn')
            m.rod('sliders', 'steel', (s * 0.058, *FRONT), (s * 0.088, *FRONT), 0.0100, around=16)
            # What holds the fender.
            for y in (0.440, 0.500):
                p = leg(s * 0.0735, y)
                m.rod('sliders', 'cover', p, p + np.array([s * 0.0185, 0, 0]), 0.0090, around=16)
        a = math.radians(52)
        P.caliper(m, 'sliders', FRONT, 0.0700, 0.146, a, out=0.0105)
        q = np.array([0.0930, FRONT[0] + 0.122 * math.cos(a), FRONT[1] - 0.122 * math.sin(a)])
        m.box('sliders', 'cover', q + np.array([-0.001, 0.0, 0.010]), (0.0085, 0.050, 0.050), bevel=0.003)
        side = track([(0, 0.022), (0.05, 0.048), (0.18, 0.074), (0.40, 0.092), (0.62, 0.118), (0.86, 0.122), (0.95, 0.080), (1, 0.028)])
        size, at = P.fender(m, 'front fender', 'body front', FRONT, FENDER - 0.006, 0.0700, math.radians(-68), math.radians(106), side, crown=0.018, flare=lambda t: 0.016 * ease(0.86, 1.0, t) ** 1.4, n=60)
        # A little lamp on its crown, as they used to have.
        t = 0.215
        q = np.array(at(0, FENDER + 0.0125, t))
        n_ = unit(np.array([0, q[1] - FRONT[0], q[2] - FRONT[1]]))
        with m.within(frame(q, n_, (0, 0, 1))):
            teardrop = lambda k, h: [(0.0125 * k * math.sin(i / 28 * TAU), h, 0.034 * k * (math.cos(i / 28 * TAU) * (0.72 if math.cos(i / 28 * TAU) > 0 else 1.25))) for i in range(28)]
            m.grid('front fender', 'chrome', [teardrop(1.12, -0.006), teardrop(1.10, 0.002), teardrop(1.02, 0.0040)], closed=True, caps=True, angle=50)
            m.grid('front fender', 'amber lamp', [teardrop(0.96, 0.0030), teardrop(0.90, 0.0100), teardrop(0.66, 0.0165), teardrop(0.30, 0.0195)], closed=True, caps=True, angle=60)
    # (Both wheels are the one: the engine puts it on each axle.)
    with m.on('wheels'):
        P.wheel(m, 'wheels', (0, 0), rim_w=0.048, half=0.057, **TIRE)
    with m.on('front wheel'):
        P.disc(m, 'front wheel', FRONT, 0.0700, 0.146)
        m.rod('front wheel', 'rims', (0.0530, *FRONT), (0.0680, *FRONT), 0.032, around=30, bevel=0.002)
        for i in range(6):
            a = i / 6 * TAU
            m.bolt('front wheel', (0.0725, FRONT[0] + 0.040 * math.cos(a), FRONT[1] + 0.040 * math.sin(a)), (1, 0, 0), 0.0036)
    # The headlamp in its cowl, and a passing lamp each side of it on a bar.
    ly = 0.812
    front = np.array([0, ly, LEG(ly) + 0.132])
    P.lamp(m, 'headlamp', front, (0, -0.03, 1), 0.0880, deep=0.128, visor=0.030)
    m.box('headlamp', 'chrome', (0, 0.730, LEG(0.730) + 0.066), (0.046, 0.014, 0.080), bevel=0.004, turn=(0.35, 0, 0))
    m.rod('headlamp', 'chrome', (0, 0.722, LEG(0.722) + 0.086), (0, 0.748, LEG(0.748) + 0.092), 0.0120, around=18)
    with m.only(lightbar='true'):
        y = 0.756
        z = LEG(y) + 0.062
        path = [(0.232, y - 0.006, z + 0.022), (0.190, y - 0.010, z + 0.018), (0.110, y - 0.012, z - 0.012), (0, y - 0.024, z + 0.0)]
        m.tube('light bar', 'chrome', path + [(-a, b, c) for a, b, c in path[-2::-1]], 0.0088, around=14, smooth_path=50, angle=50)
        for s in (1, -1):
            c = np.array([s * 0.196, y + 0.066, z + 0.052])
            P.lamp(m, 'light bar', c, (0, -0.03, 1), 0.0560, deep=0.078, visor=0.018)
            m.rod('light bar', 'chrome', (s * 0.196, y - 0.006, z + 0.022), (s * 0.196, y + 0.014, z + 0.030), 0.0095, around=16)
            P.blinker(m, 'light bar', np.array([s * 0.262, y - 0.004, z + 0.040]), (0, 0, 1), 0.0270)
            m.rod('light bar', 'chrome', (s * 0.226, y - 0.006, z + 0.022), (s * 0.262, y - 0.004, z + 0.024), 0.0080, around=14)
    with m.only(windshield='true'):
        screen(m, leg)
    # Its bars.
    top = neck(0.905) + UP * 0.012
    ahead = np.array([0, math.sin(RAKE), math.cos(RAKE)])
    grips = {}
    neck_ = (0, 0.884, LEG(0.812) + 0.074)    # (into the top of the headlamp)
    base = top + UP * 0.052 + ahead * 0.014
    for name, half, lift in BARS:
        c = base + np.array([0, lift[0], lift[1]])
        grips[name] = P.bars(m, name, c, half, neck_)
        with m.only(bars=name):
            for s in (1, -1):
                a, b = top + np.array([s * 0.041, 0, 0]) + ahead * 0.014 - UP * 0.004, c + np.array([s * 0.041, 0, 0])
                m.rod('risers', 'chrome', a, b, 0.0140, around=22)
                m.rod('risers', 'chrome', b - np.array([0.0135, 0, 0]), b + np.array([0.0135, 0, 0]), 0.0215, around=26, bevel=0.0025)
                m.rod('risers', 'chrome', a, a + unit(b - a) * 0.008, 0.0195, around=24, bevel=0.002)
                m.bolt('risers', b + unit(b - a) * 0.0195 + np.array([0, 0, 0.0]), b - a, 0.0045, 0.004)
    return size, grips


BARS = [
    ('beach', [(0, 0, 0), (0.055, 0, 0), (0.110, 0.022, 0.012), (0.185, 0.072, 0.006), (0.270, 0.090, -0.062), (0.335, 0.076, -0.170), (0.390, 0.050, -0.282)], (0, 0)),
    ('drag', [(0, 0, 0), (0.060, 0, 0), (0.160, 0.004, -0.004), (0.240, 0.007, -0.022), (0.372, 0.004, -0.066)], (0.100, -0.120)),
    ('apes', [(0, 0, 0), (0.060, 0, 0), (0.118, 0.040, 0.010), (0.172, 0.150, 0.010), (0.222, 0.262, -0.014), (0.268, 0.310, -0.070), (0.352, 0.290, -0.160)], (0, 0)),
    ('buckhorn', [(0, 0, 0), (0.055, 0, 0), (0.105, 0.045, 0.014), (0.160, 0.135, 0.016), (0.225, 0.166, -0.038), (0.288, 0.120, -0.128), (0.335, 0.062, -0.232)], (0, 0)),
]


def screen(m, leg):
    """A tall clear screen on the fork, its lower part a painted-looking band behind a chrome strip; strapped in leather and studs."""
    rows, n, k = [], 40, 18
    # Straight up its sides and round over the top: each column as high as an arch has it.
    across = [math.sin(lerp(-1, 1, i / n) * math.pi / 2) for i in range(n + 1)]
    arch = [0.880 + 0.545 * (0.50 + 0.50 * max(0.0, 1 - abs(u) ** 2.5) ** (1 / 2.5)) for u in across]
    for j in range(k + 1):
        v = j / k
        row = []
        for u, high in zip(across, arch):
            a, y = 1.15 * u, lerp(0.880 + 0.030 * abs(u) ** 3, high, v)
            w = 0.250 * (0.86 + 0.14 * ease(0.880, 0.985, y))
            row.append((w * math.sin(a) / math.sin(1.15), y, lerp(0.602, 0.442, max(0.0, (y - 0.880) / 0.545) ** 0.94) - 0.205 * (1 - math.cos(a))))
        rows.append(row)
    m.grid('windshield', 'glass', rows, outward=False, angle=80)
    edge = [*[r[0] for r in rows], *rows[-1][1:-1], *[r[-1] for r in rows[::-1]], *rows[0][-2:0:-1]]
    m.tube('windshield', 'chrome', edge, 0.0040, closed=True, around=8, angle=60)
    # A strip across it, and the two stays to the fork.
    # (Level, whatever the rows do.)
    level = lambda c, y: tuple(float(np.interp(y, [r[c][1] for r in rows], [r[c][q] for r in rows])) for q in range(3))
    j = 6
    band = lambda d, o: [(x, y + d, z + o) for x, y, z in [level(c, 1.045) for c in range(n + 1)]]
    m.grid('windshield', 'chrome', [band(-0.017, -0.0030), band(-0.017, 0.0030), band(0.017, -0.0020), band(0.017, -0.0080), band(-0.017, -0.0030)], angle=40)
    for s in (1, -1):
        i = n // 2 + s * 7
        for jj, y in ((2, 0.850), (j, 0.905)):
            p = np.array(rows[jj][i])
            q = np.array([s * 0.1085, y - 0.02, LEG(y - 0.02)])
            m.tube('windshield', 'chrome', [p + np.array([0, 0, -0.002]), p + np.array([0, -0.004, -0.030]), q + np.array([s * 0.006, 0.006, 0.040]), q + np.array([0, 0, 0.030])], 0.0055, around=10, smooth_path=12)
        for y in (0.830, 0.885):
            m.rod('windshield', 'chrome', np.array([s * 0.108, y, LEG(y)]) - UP * 0.009, np.array([s * 0.108, y, LEG(y)]) + UP * 0.009, 0.0372, around=30, bevel=0.002)


def pipes(m):
    """Its exhausts, all down the right: the front cylinder's below, the rear one's above."""
    front, rear = port(True), port(False)
    a, b = front[0] + ENGINE, rear[0] + ENGINE
    fw, rw = front[1], rear[1]
    r = 0.0218
    low = [a - fw * 0.004, a + fw * 0.034, (-0.128, 0.470, 0.302), (-0.168, 0.330, 0.300), (-0.176, 0.246, 0.238), (-0.178, 0.216, 0.130), (-0.180, 0.210, -0.040), (-0.182, 0.210, -0.200)]
    high = [b - rw * 0.004, b + rw * 0.030, (-0.108, 0.500, -0.196), (-0.152, 0.436, -0.224), (-0.174, 0.372, -0.262), (-0.183, 0.338, -0.330)]
    for path in (low, high):
        m.tube('header', 'pipes', path, r, around=22, smooth_path=46, angle=50)
    for o, w in ((a, fw), (b, rw)):
        m.rod('header', 'cover', o + w * 0.001, o + w * 0.009, 0.0295, around=28, bevel=0.002)

    def shield(path, s0, s1):
        """A slotted heat shield half round a pipe."""
        Q = spline(path, 60)[int(s0 * 59):int(s1 * 59) + 1]
        rows = []
        for i, p in enumerate(Q):
            t = unit(Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)])
            out = unit(np.array([-1, 0, 0]) - t * -t[0])
            side = np.cross(t, out)
            e = 1.0 if 0 < i < len(Q) - 1 else 0.93
            rows.append([p + (out * math.cos(k) + side * math.sin(k)) * (r + 0.0058) * e for k in [lerp(-1.75, 1.75, j / 16) for j in range(17)]])
        thin = [[(np.array(p) - q) * 0.93 + q for p in row] for row, q in zip(rows, Q)]
        m.grid('header', 'pipes', [r_ + t_[::-1] for r_, t_ in zip(rows, thin)], closed=True, caps=True, angle=50)
        for f in (0.18, 0.82):
            p = Q[int(f * (len(Q) - 1))]
            t = unit(Q[int(f * (len(Q) - 1)) + 1] - p)
            m.rod('header', 'bolt', p - t * 0.005, p + t * 0.005, r + 0.0070, around=28, bevel=0.0012)
    shield(low, 0.30, 0.60)
    shield(low, 0.68, 0.96)

    def muffler(y, z0, z1, x, kind, rise=0.0):
        w = unit((0, rise, z1 - z0))
        a = np.array([x, y, z0])
        long = abs(z1 - z0)
        with m.within(frame(a, w, (0, 1, 0))):
            if kind == 'fishtail':
                m.lathe('mufflers', 'pipes', [(r + 0.002, -0.020), (r + 0.004, 0.0), (0.030, 0.030), (0.0400, 0.090), (0.0425, 0.140), (0.0425, long * 0.62), (0.0395, long * 0.72), (0.0290, long * 0.80), (0.0270, long * 0.82)], around=36, angle=40)
                rows = []
                for i in range(13):
                    t = i / 12
                    tall, wide = lerp(0.027, 0.066, ease(0, 1, t) * 0.8 + 0.2 * t), lerp(0.027, 0.0125, ease(0, 0.8, t))
                    rows.append([(wide * p, lerp(long * 0.81, long, t) + 0.022 * t * (q * abs(q) if q > 0 else -0.4 * q * q) , tall * q) for p, q in squircle(1, 1, lerp(2, 2.7, t), 40)])
                inside = [[(px * 0.80, py, pz * 0.955) for px, py, pz in row] for row in rows[-1:4:-1]]
                m.skin('mufflers', 'pipes', rows, angle=60)
                m.raw('mufflers', 'pipes', rows[-1] + inside[0], [(i, (i + 1) % 40, 40 + (i + 1) % 40, 40 + i) for i in range(40)], outward=False)
                m.skin('mufflers', 'pipe bore', inside, face='in', angle=60)
            elif kind == 'slash':
                R = 0.0400
                m.lathe('mufflers', 'pipes', [(r + 0.002, -0.020), (r + 0.004, 0.0), (0.0300, 0.026), (R, 0.080), (R, long * 0.70)], around=36, angle=40)
                ring = lambda q, h, slope: [(q * math.cos(i / 36 * TAU), h - slope * q * math.sin(i / 36 * TAU) + 0.0, q * math.sin(i / 36 * TAU)) for i in range(36)]
                m.skin('mufflers', 'pipes', [ring(R, long * 0.69, 0), ring(R, long * 0.95, 1.0), ring(R - 0.0024, long * 0.95, 1.0)], angle=40)
                m.skin('mufflers', 'pipe bore', [ring(R - 0.0024, long * 0.95, 1.0), ring(R - 0.0024, long * 0.72, 0), ring(0.0005, long * 0.71, 0)], face='in', angle=40)
            else:
                R = 0.0385
                m.lathe('mufflers', 'pipes', [(r + 0.002, -0.020), (r + 0.004, 0.0), (0.0290, 0.050), (R, long * 0.40), (0.0415, long - 0.010), (0.0420, long), (0.0412, long + 0.0015)], around=36, angle=40, caps='first')
                m.mouth('mufflers', 'pipes', (0, long, 0), (0, 1, 0), 0.0412, 0.0030)
            m.rod('mufflers', 'bolt', (0, 0.004, 0), (0, 0.016, 0), 0.0305, around=28, bevel=0.0012)
        return a, w
    m.tube('header', 'frame', [(-0.1325, 0.300, -0.446), (-0.150, 0.262, -0.470), (-0.150, 0.250, -0.600)], 0.0070, around=10, smooth_path=10)
    for kind, back in (('fishtail', (-1.210, -1.130)), ('slash', (-0.960, -0.850)), ('drag', (-1.120, -0.980))):
        with m.only(exhaust=kind):
            muffler(0.210, -0.200, back[0], -0.182, kind)
            muffler(0.338, -0.330, back[1], -0.183, kind, rise=0.0)
            for y, z in ((0.210, -0.540), (0.338, -0.600)):
                m.rod('mufflers', 'frame', (-0.147, 0.252, -0.560 if y < 0.3 else -0.596), (-0.155, y + (0.030 if y < 0.3 else -0.030), z), 0.0062, around=10)


def controls(m):
    """The boards the feet go on, the shifter and brake at them, and the guard ahead of the engine."""
    y = 0.300
    pts = {}
    for s in (1, -1):
        c = np.array([s * 0.262, y, 0.265])
        shape = squircle(0.050, 0.150, 3.4, 44, (c[0], c[2]))
        m.slab('boards', 'chrome', shape, y - 0.016, y - 0.006, bevel=0.003, segments=2, angle=40)
        m.slab('boards', 'rubber', squircle(0.0455, 0.1455, 3.4, 44, (c[0], c[2])), y - 0.007, y - 0.0015, bevel=0.0015, angle=40)
        for i in range(9):
            z = c[2] - 0.112 + i * 0.028
            m.box('boards', 'rubber', (c[0], y - 0.0008, z), (0.070, 0.0046, 0.011), bevel=0.0014)
        for z in (0.170, 0.330):
            x = s * (0.129 if z < 0.2 else 0.130)
            foot = (x, 0.150 if z < 0.25 else 0.250, z if z < 0.25 else 0.326)
            m.tube('boards', 'frame', [foot, (s * 0.190, 0.236 if z < 0.25 else 0.262, z), (s * 0.226, y - 0.020, z), (s * 0.262, y - 0.0175, z)], 0.0085, around=12, smooth_path=14)
    # The toe's shifter to the left, the brake's pedal to the right.
    piv = np.array([0.196, 0.330, 0.268])
    m.rod('pedals', 'chrome', (0.150, piv[1], piv[2]), (0.2035, piv[1], piv[2]), 0.0085, around=16)
    m.rod('pedals', 'frame', (0.136, 0.262, 0.330), (0.156, 0.330, 0.268), 0.0080, around=12)
    for z, dy in ((0.440, 0.050),):
        m.tube('pedals', 'chrome', [piv, piv + np.array([0.002, 0.016, (z - piv[2]) * 0.4]), np.array([0.202, piv[1] + dy, z])], [0.0075, 0.0062, 0.0062], around=12, smooth_path=14)
        m.rod('pedals', 'chrome', (0.200, piv[1] + dy, z), (0.215, piv[1] + dy, z), 0.0070, around=14)
        m.rod('pedals', 'rubber', (0.213, piv[1] + dy, z), (0.252, piv[1] + dy, z), 0.0110, around=18, bevel=0.002)
    m.tube('pedals', 'chrome', [(-0.128, 0.262, 0.330), (-0.196, 0.284, 0.300), (-0.204, 0.330, 0.340), (-0.206, 0.352, 0.400), (-0.212, 0.356, 0.426)], 0.0070, around=12, smooth_path=20)
    m.box('pedals', 'rubber', (-0.236, 0.360, 0.428), (0.062, 0.013, 0.044), bevel=0.003, turn=(0.35, 0, 0))
    m.box('pedals', 'chrome', (-0.236, 0.3535, 0.4255), (0.056, 0.008, 0.038), bevel=0.002, turn=(0.35, 0, 0))
    with m.only(guard='true'):
        path = [(0.121, 0.352, 0.366), (0.190, 0.318, 0.412), (0.290, 0.330, 0.446), (0.352, 0.420, 0.440), (0.350, 0.520, 0.428), (0.262, 0.622, 0.430), (0.120, 0.640, 0.442), (0, 0.642, 0.4660)]
        m.tube('guard', 'chrome', path + [(-a, b, c) for a, b, c in path[-2::-1]], 0.0140, around=16, smooth_path=90, angle=50)
    return pts


def cruiser():
    m = Model('cruiser')
    m.points['about'] = 'The cruiser'
    pivot, stand, stand_foot = frame_and_arm(m)
    rear, letter = rear_end(m)
    body, height, name, clock = tank(m)
    sat, f = seats(m, height)
    luggage(m, f)
    with m.on('steer'):
        front, grips = front_end(m)
    pipes(m)
    controls(m)
    paint = lambda p: [round(v, 4) for v in p]
    axle = lambda a: [0, *a]
    m.points.update(
        engine=ENGINE, length=2.42, wheelbase=FRONT[1] - REAR[1], weight=330,
        front=dict(at=axle(FRONT), profile=P.tire_profile(TIRE['r'], TIRE['w'], TIRE['bead'])), rear=dict(at=axle(REAR), profile=P.tire_profile(TIRE['r'], TIRE['w'], TIRE['bead'])),
        steer=dict(at=[0, 0.80, AXIS(0.80)], rake=RAKE, lock=math.radians(30)), swingarm=dict(at=pivot, travel=0.020), fork=0.028,
        stand=dict(at=stand, foot=stand_foot, up=[0.10, 0.03, -1.0]), needle=dict(**clock, on='body'), paint=dict(tank=[body['long'], body['deep']], front=front, rear=rear, oil=[0.6, 0.2]),
        seat=sat, grips=grips, feet=dict(heel=[0.264, 0.3018, 0.120], along=[0.08, 0.0, 1.0], up=[0.0, 1.0, 0.0]), ground=0.155,
        name=name, plate=letter, exhaust=[-0.182, 0.210, -1.2],
    )
    return m
