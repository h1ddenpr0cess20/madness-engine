"""The engine both motorcycles have: a 45-degree V-twin with its primary drive and gearbox, about the middle of its crankshaft.

The valve gear and pipes are to its right (-x), the primary drive to its left. `heads` is which covers its rockers have, `air` its
air cleaner and `primary` what turns the clutch: a chain in a closed case, or an open belt.
"""
import math

import numpy as np

from shop import TAU, Model, circle, ease, frame, lerp, rounded, spark, squircle, stadium

V = math.radians(22.5)
DECK, HEAD, ROCKER = 0.150, 0.288, 0.362    # how far up its cylinder each begins
CLUTCH = (0.030, -0.285)                    # the clutch's middle (y, z)
GEARBOX = (0.020, -0.300)
PULLEY = dict(x=0.085, r=0.036)             # the final drive's front sprocket, in the gap left for it between gearbox and primary
PORT = dict(x=-0.034, up=0.322, out=0.071)  # where an exhaust pipe leaves its head: across, up the cylinder, out from it


def leaning(front):
    """The frame of a cylinder: y up it, z out of the vee (so that the two are each other's mirror)."""
    s = 1 if front else -1
    M = np.eye(4)
    M[:3, 1] = (0, math.cos(V), s * math.sin(V))
    M[:3, 2] = (0, -math.sin(V), s * math.cos(V))
    return M


def port(front):
    """Where an exhaust pipe starts, and which way it leaves."""
    M = leaning(front)
    at = M[:3, :3] @ np.array([PORT['x'], PORT['up'], PORT['out']])
    way = M[:3, :3] @ np.array([-0.42, -0.30, 1.0])
    return at, way / np.linalg.norm(way)


def fin(m, y, w, d, core, thick=0.0030, power=3.4, n=36, x=0.0, z=0.0, part='cylinders'):
    """One cooling fin: its faces rough, its edge machined."""
    edge = lambda inset, h: [(x + px, h, z + pz) for px, pz in squircle(w - inset, d - inset, power, n)]
    root = lambda h: [(x + core * math.cos((i + 0.5) / n * TAU), h, z + core * math.sin((i + 0.5) / n * TAU)) for i in range(n)]
    c = 0.0006
    y0, y1 = y, y + thick
    m.grid(part, 'cylinder', [root(y1 - 0.0004), edge(c, y1)], closed=True, outward=False, angle=30)
    m.grid(part, 'cylinder', [edge(c, y0), root(y0 + 0.0004)], closed=True, outward=False, angle=30)
    m.grid(part, 'fin', [edge(c, y1), edge(0, y1 - c), edge(0, y0 + c), edge(c, y0)], closed=True, outward=False, angle=30)


def cylinder(m, front):
    """A barrel and its head."""
    with m.within(leaning(front)):
        m.lathe('cylinders', 'cylinder', [(0.060, DECK - 0.006), (0.060, DECK + 0.008), (0.052, DECK + 0.010), (0.052, HEAD)], around=36, angle=40)
        for i in range(11):
            y = DECK + 0.0135 + i * 0.0112
            # (Narrower down in the vee, where the other one is.)
            d = min(0.066, y * math.tan(V) - 0.0035)
            fin(m, y, 0.066, d, 0.051)
        # The head: deeper fins, an exhaust boss outside and an intake boss inside.
        m.lathe('heads', 'cylinder', [(0.055, HEAD - 0.001), (0.055, ROCKER)], around=36, angle=40)
        for i in range(6):
            fin(m, HEAD + 0.003 + i * 0.0112, 0.071, 0.071, 0.054, thick=0.0034, part='heads')
        m.box('heads', 'head', (0, (HEAD + ROCKER) / 2, 0), (0.104, ROCKER - HEAD - 0.004, 0.104), bevel=0.016, segments=3)
        out = np.array([-0.42, -0.30, 1.0])
        at = np.array([PORT['x'], PORT['up'], PORT['out']])
        way = out / np.linalg.norm(out)
        m.rod('heads', 'head', at - way * 0.050, at - way * 0.004, 0.0285, around=24)
        m.rod('heads', 'cover', at - way * 0.006, at + way * 0.004, 0.0315, around=28, bevel=0.0015)
        for s in (-1, 1):
            q = at + np.cross(way, (0, 1, 0)) * s * 0.0245 + way * 0.004
            m.bolt('heads', q, way, 0.0032, kind='hex')
        # The plug, its wire's boot, and the head bolts.
        with m.within(frame((0.062, HEAD + 0.048, 0.012), (0.86, 0.50, 0.0))):
            m.lathe('plugs', 'porcelain', [(0.0055, 0.012), (0.0055, 0.030)], around=12)
            m.lathe('plugs', 'bolt', [(0.0105, 0.004), (0.0105, 0.014), (0.009, 0.016)], around=6, angle=20)
            m.lathe('plugs', 'wire', [(0.0078, 0.027), (0.0082, 0.030), (0.0082, 0.050), (0.0060, 0.055)], around=12, angle=40)
        for x in (-0.052, 0.052):
            m.bolt('heads', (x, ROCKER - 0.002, 0.056 if x > 0 else -0.050), (0, 1, 0), 0.0055, 0.008)
        # Where the pushrods go in: a boss on the right, up to the rockers.
        m.box('heads', 'head', (-0.0765, HEAD + 0.043, 0), (0.034, 0.062, 0.076), bevel=0.009, segments=3)
        rockers(m, front)


def ring_of(w, d, y, power=3.0, n=44, x=0.0, z=0.0):
    return [(x + px, y, z + pz) for px, pz in squircle(w, d, power, n)]


def rockers(m, front):
    """What covers the rockers, in each of four fashions."""
    y = ROCKER
    with m.only(heads='pan'):
        # A pressed lid with a rolled lip and a dome like a skillet's.
        m.grid('rockers', 'head', [ring_of(0.073, 0.064, y - 0.002), ring_of(0.073, 0.064, y + 0.008)], closed=True, caps=True, bevel=0.001)
        rows = [(0.0745, 0.0655, 0.0085), (0.0755, 0.0665, 0.0100), (0.0755, 0.0665, 0.0125), (0.0740, 0.0650, 0.0140), (0.0665, 0.0575, 0.0145), (0.0645, 0.0555, 0.0165), (0.0635, 0.0545, 0.0300), (0.0600, 0.0510, 0.0410), (0.0510, 0.0425, 0.0485), (0.0350, 0.0290, 0.0525), (0.0160, 0.0130, 0.0540)]
        m.grid('rockers', 'rocker', [ring_of(w, d, y + h, 3.2) for w, d, h in rows], closed=True, caps=True, angle=48)
        for px, pz in squircle(0.0703, 0.0613, 3.2, 12):
            m.bolt('rockers', (px, y + 0.0138, pz), (0, 1, 0), 0.0033, 0.0035, kind='dome')
    with m.only(heads='knuckle'):
        # Two shafts across, each with its great nut at the right like the knuckles of a fist.
        m.grid('rockers', 'rocker', [ring_of(w, d, y + h, 3.6) for w, d, h in ((0.066, 0.060, -0.002), (0.068, 0.062, 0.002), (0.068, 0.062, 0.018), (0.060, 0.052, 0.027), (0.050, 0.026, 0.031))], closed=True, caps=True, angle=40)
        for z in (-0.030, 0.030):
            m.rod('rockers', 'rocker', (-0.066, y + 0.026, z), (0.060, y + 0.026, z), 0.0215, around=28, bevel=0.005, angle=50)
            m.rod('rockers', 'cover', (-0.0635, y + 0.026, z), (-0.0705, y + 0.026, z), 0.0235, around=28, bevel=0.0015)
            m.bolt('rockers', (-0.0705, y + 0.026, z), (-1, 0, 0), 0.0165, 0.013, mat='cover', kind='hex')
            m.bolt('rockers', (0.060, y + 0.026, z), (1, 0, 0), 0.0105, 0.007, mat='cover', kind='hex')
        m.rod('rockers', 'cover', (-0.02, y + 0.034, 0), (0.036, y + 0.034, 0), 0.0085, bevel=0.002)
    with m.only(heads='shovel'):
        # A cast box, scooped down its middle, its shaft ends capped.
        m.grid('rockers', 'rocker', [ring_of(w, d, y + h, 4.0) for w, d, h in ((0.070, 0.064, -0.002), (0.0725, 0.0665, 0.001), (0.0725, 0.0665, 0.008), (0.0700, 0.0640, 0.010))], closed=True, caps=True, angle=40)
        half = lambda z0: [(z0 - 0.0285, y + 0.008), (z0 - 0.0285, y + 0.024), (z0 - 0.021, y + 0.040), (z0 - 0.006, y + 0.047), (z0 + 0.008, y + 0.046), (z0 + 0.021, y + 0.036), (z0 + 0.0285, y + 0.020), (z0 + 0.0285, y + 0.008)]
        for z, w in ((-0.031, 0.060), (0.031, 0.064)):
            m.side('rockers', 'rocker', rounded(half(z), 0.008, 4), -w, w, bevel=0.0045, segments=3, crease=50, angle=40)
            m.rod('rockers', 'cover', (-w + 0.002, y + 0.026, z), (-w - 0.006, y + 0.026, z), 0.0130, around=24, bevel=0.002)
            m.bolt('rockers', (-w - 0.006, y + 0.026, z), (-1, 0, 0), 0.0062, 0.005, mat='cover', kind='acorn')
        m.box('rockers', 'rocker', (0, y + 0.018, 0), (0.104, 0.020, 0.020), bevel=0.003)
        for x in (-0.062, 0.062):
            for z in (-0.056, 0.0, 0.056):
                m.bolt('rockers', (x, y + 0.0095, z), (0, 1, 0), 0.0042, 0.005)
    with m.only(heads='twin'):
        # A modern one: three stories, square shouldered, the lid bolted down at its corners.
        for w, d, a, b, c in ((0.0725, 0.0635, -0.002, 0.0155, 0.0015), (0.0700, 0.0610, 0.0170, 0.0335, 0.0015)):
            m.grid('rockers', 'rocker', [ring_of(w - c, d - c, y + a, 5), ring_of(w, d, y + a + c, 5), ring_of(w, d, y + b - c, 5), ring_of(w - c, d - c, y + b, 5)], closed=True, caps=True, angle=40)
        m.grid('rockers', 'gasket', [ring_of(0.0690, 0.0600, y + 0.0150, 5), ring_of(0.0690, 0.0600, y + 0.0175, 5)], closed=True)
        m.grid('rockers', 'gasket', [ring_of(0.0680, 0.0590, y + 0.0330, 5), ring_of(0.0680, 0.0590, y + 0.0352, 5)], closed=True)
        m.grid('rockers', 'rocker', [ring_of(w, d, y + h, 5) for w, d, h in ((0.0715, 0.0625, 0.0348), (0.0730, 0.0640, 0.0363), (0.0730, 0.0640, 0.0420), (0.0690, 0.0600, 0.0480), (0.0560, 0.0470, 0.0515), (0.0530, 0.0440, 0.0505))], closed=True, caps=True, angle=30)
        for x in (-0.0500, 0.0500):
            for z in (-0.0410, 0.0410):
                m.bolt('rockers', (x, y + 0.0505, z), (0, 1, 0), 0.0050, 0.0055)
        for z in (-0.018, 0.0, 0.018):
            m.box('rockers', 'fin', (0, y + 0.0510, z), (0.076, 0.005, 0.007), bevel=0.0018)


def valves(m):
    """The gear case on the right, the tappets and the four pushrod tubes."""
    x = -0.060
    # The case's own bulge, and the ribbed cover on it.
    out = rounded([(-0.108, 0.010), (-0.112, 0.070), (-0.060, 0.112), (0.060, 0.112), (0.112, 0.070), (0.122, 0.022), (0.078, -0.048), (-0.050, -0.058)], [0.02, 0.03, 0.03, 0.03, 0.03, 0.03, 0.04, 0.03], 6)
    m.side('cases', 'case', out, x - 0.020, x + 0.010, bevel=0.004, segments=2, angle=35)
    inner = rounded([(-0.100, 0.012), (-0.104, 0.066), (-0.056, 0.104), (0.056, 0.104), (0.104, 0.066), (0.113, 0.024), (0.074, -0.040), (-0.046, -0.050)], [0.018, 0.028, 0.028, 0.028, 0.028, 0.028, 0.036, 0.028], 6)
    m.side('covers', 'cover', inner, x - 0.034, x - 0.0205, bevel=0.006, segments=4, angle=40)
    for i in range(5):
        z = -0.076 + i * 0.0125
        m.box('covers', 'cover', (x - 0.0345, 0.040, z), (0.006, 0.062 - 0.004 * i, 0.0055), bevel=0.0022)
    # The nose: a round housing with the points under a cover, Claude's burst cut in it.
    c = (0.030, 0.034)
    with m.within(frame((x - 0.033, c[0], c[1]), (-1, 0, 0), (0, 1, 0))):
        m.lathe('covers', 'cover', [(0.052, -0.006), (0.052, 0.002), (0.049, 0.006), (0.044, 0.0085), (0.042, 0.016), (0.040, 0.018)], around=48, angle=40)
        m.lathe('covers', 'cover', [(0.0355, 0.016), (0.0355, 0.0205), (0.034, 0.022), (0.030, 0.0226)], around=48, angle=30)
    emblem(m, 'covers', (x - 0.0550, *c), 0.0225, -1)
    for a in (0.6, 0.6 + TAU / 2):
        m.bolt('covers', (x - 0.0548, c[0] + 0.0305 * math.sin(a), c[1] + 0.0305 * math.cos(a)), (-1, 0, 0), 0.0028, 0.0022, kind='dome')
    for z, y in ((-0.090, 0.022), (-0.093, 0.062), (-0.052, 0.094), (0.004, 0.096), (0.054, 0.093), (0.094, 0.062), (0.101, 0.026), (0.070, -0.029), (-0.042, -0.040)):
        m.bolt('covers', (x - 0.0335, y, z), (-1, 0, 0), 0.0042, 0.0045)
    # The tappet blocks and the tubes up from them.
    for front in (True, False):
        s = 1 if front else -1
        foot = np.array([-0.079, 0.106, s * 0.042])
        for k in (-1, 1):
            a = foot + np.array([0, 0.020, k * 0.0155])
            top = leaning(front)[:3, :3] @ np.array([-0.0800, HEAD + 0.012, k * s * 0.026])
            way = (top - a) / np.linalg.norm(top - a)
            long = float(np.linalg.norm(top - a))
            with m.within(frame(a, way)):
                m.lathe('pushrods', 'cover', [(0.0118, -0.012), (0.0118, 0.006), (0.0106, 0.0078)], around=20, angle=40)
                m.lathe('pushrods', 'chrome', [(0.0094, 0.004), (0.0094, long * 0.46)], around=18, angle=40)
                m.lathe('pushrods', 'chrome', [(0.0112, long * 0.44), (0.0118, long * 0.445), (0.0118, long * 0.475), (0.0104, long * 0.485), (0.0078, long * 0.50)], around=18, angle=40)
                m.lathe('pushrods', 'chrome', [(0.0076, long * 0.47), (0.0076, long)], around=16, angle=40)
                m.lathe('pushrods', 'cover', [(0.0104, long - 0.010), (0.0112, long - 0.008), (0.0112, long + 0.004)], around=18, angle=40)
        with m.within(frame(foot, leaning(front)[:3, 1] * 0.4 + np.array([0, 0.6, 0]))):
            m.box('pushrods', 'cover', (0, 0.002, 0), (0.030, 0.030, 0.062), bevel=0.004, segments=2)
            for dz in (-0.0265, 0.0265):
                m.bolt('pushrods', (-0.0135, 0.0165, dz * 0.92), (0, 1, 0), 0.0032)


def emblem(m, part, at, r, side, thick=0.0016, mat='emblem', deep=0.0012):
    """Claude's burst standing out from a cover, on the side `side` of x, its foot `deep` in it."""
    x = at[0]
    outline = [(at[2] + z, at[1] + y) for z, y in spark(r)]
    m.side(part, mat, outline, x - side * deep, x + side * thick, bevel=0.0004, segments=1, angle=30)


def bottom(m):
    """The crankcase: two halves met down the middle."""
    def half(out):
        ring = [(0.119 * math.cos(a) * 1.0, 0.119 * math.sin(a)) for a in [lerp(math.radians(38), math.radians(-218), i / 40) for i in range(41)]]
        top = []
        for front in (False, True):
            M = leaning(front)
            for dz in ((0.066, -0.060) if not front else (-0.060, 0.066)):
                q = M[:3, :3] @ np.array([0, DECK, dz])
                top.append((q[2], q[1]))
        return [(z * out, y * out) for z, y in ring] + [(z * out, y * out) for z, y in top if True]
    for s in (-1, 1):
        m.side('cases', 'case', rounded(half(1.0), 0.004, 2), *sorted((s * 0.0008, s * 0.050)), bevel=0.0018, angle=35)
        m.side('cases', 'case', rounded(half(0.93), 0.004, 2), *sorted((s * 0.048, s * 0.066)), bevel=0.007, segments=3, angle=35)
    # The seam's bolts and lugs, the mounts fore and aft, the oil pump behind the gear case.
    for a in (-160, -125, -90, -55, -20):
        z, y = 0.124 * math.cos(math.radians(a)), 0.124 * math.sin(math.radians(a))
        m.rod('cases', 'case', (-0.026, y, z), (0.026, y, z), 0.0105, around=18, bevel=0.0015)
        m.bolt('cases', (-0.026, y, z), (-1, 0, 0), 0.0062, 0.006, kind='hex')
        m.bolt('cases', (0.026, y, z), (1, 0, 0), 0.0062, 0.006, kind='hex')
    m.box('cases', 'case', (0, -0.108, 0.0), (0.112, 0.036, 0.215), bevel=0.008, segments=2)
    m.box('cases', 'case', (0, -0.090, 0.130), (0.100, 0.026, 0.060), bevel=0.006)
    m.box('cases', 'case', (0, -0.096, -0.135), (0.100, 0.026, 0.070), bevel=0.006)
    m.box('cases', 'cover', (-0.078, -0.052, -0.088), (0.036, 0.042, 0.052), bevel=0.005, segments=2)
    for dy in (-0.012, 0.012):
        for dz in (-0.017, 0.017):
            m.bolt('cases', (-0.0958, -0.052 + dy, -0.088 + dz), (-1, 0, 0), 0.0036)
    m.lathe('cases', 'cover', [(0.030, 0), (0.032, 0.002), (0.032, 0.056), (0.028, 0.062), (0.012, 0.064)], at=(0.0, -0.075, 0.123), axis='z', around=32, angle=40)  # the oil filter
    m.lathe('cases', 'cover', [(0.0335, 0.004), (0.0335, 0.008)], at=(0.0, -0.075, 0.123), axis='z', around=32, angle=40)


def drive(m):
    """The primary, to the left: chain and clutch in a long case, or an open belt; and the gearbox and starter behind."""
    cy, cz = CLUTCH
    x0 = 0.066
    with m.only(primary='closed'):
        out = lambda r: stadium((0.0, 0.0), 0.094 + r, (cz, cy), 0.114 + r, 20)
        m.side('primary', 'case', out(0), 0.0975, 0.1000, bevel=0.0008, angle=35)
        m.side('primary', 'case', circle(0.0935, 72), x0 - 0.004, 0.0985, bevel=0.003, angle=35)
        m.side('primary', 'gasket', out(-0.0012), 0.0993, 0.1030, bevel=0)
        # (A pressed and polished cover, round-shouldered.)
        steps = [(0, 0.1012), (0.0010, 0.1022), (0.0010, 0.1080), (-0.0010, 0.1100), (-0.0080, 0.1105), (-0.0100, 0.1120), (-0.0115, 0.1260), (-0.0150, 0.1335), (-0.0220, 0.1390), (-0.0300, 0.1410)]
        rings = [[(x, y, z) for z, y in out(r)] for r, x in steps]
        m.grid('primary', 'cover', rings, closed=True, caps=True, angle=42)
        # The derby cover over the clutch and the oval between, each a lid with its screws.
        with m.within(frame((0.1405, cy, cz), (1, 0, 0), (0, 1, 0))):
            m.lathe('primary', 'cover', [(0.0665, -0.004), (0.0665, 0.0036), (0.0650, 0.0052), (0.0565, 0.0060), (0.0550, 0.0072), (0.0530, 0.0080), (0.0300, 0.0092), (0, 0.0096)], around=56, angle=22)
            m.lathe('primary', 'gasket', [(0.0675, -0.002), (0.0675, 0.0014)], around=56, angle=30)
        emblem(m, 'primary', (0.1497, cy, cz), 0.040, 1)
        for i in range(5):
            a = i / 5 * TAU + 0.3
            m.bolt('primary', (0.1460, cy + 0.0608 * math.cos(a), cz + 0.0608 * math.sin(a)), (1, 0, 0), 0.0034, 0.0032)
        oval = lambda r: squircle(0.048 + r, 0.027 + r, 2.4, 36, (-0.098, 0.012))
        tilt = lambda pts, x: [(x, y - (z + 0.098) * 0.105, z) for z, y in pts]
        m.grid('primary', 'cover', [tilt(oval(r), x) for r, x in ((0, 0.1390), (0, 0.1440), (-0.0015, 0.1455), (-0.0080, 0.1460), (-0.0100, 0.1475), (-0.020, 0.1482))], closed=True, caps=True, angle=24)
        for z, y in ((-0.139, 0.0163), (-0.057, 0.0077)):
            m.bolt('primary', (0.1459, y, z), (1, 0, 0), 0.0034, 0.0032)
        ring = out(-0.0045)
        for i in range(0, len(ring), 5):
            z, y = ring[i]
            m.bolt('primary', (0.1102, y, z), (1, 0, 0), 0.0036, 0.0038)
        m.box('primary', 'cover', (0.094, 0.095, -0.040), (0.020, 0.012, 0.012), bevel=0.003)
    with m.only(primary='open'):
        # A belt as wide as a hand, out in the air: the plate behind it, two toothed pulleys, the clutch's springs.
        plate = stadium((0, 0), 0.050, (cz, cy), 0.060, 14)
        holes = [circle(0.017, 16, (z, y)) for z, y in ((-0.155, 0.017), (-0.198, 0.021))]
        m.sheet('primary', 'case', plate, holes, 0.0600, 0.0705, bevel=0.0015, angle=35)
        x1, x2 = 0.102, 0.146
        m.rod('primary', 'steel', (0.064, 0, 0), (0.106, 0, 0), 0.020, around=24)
        m.rod('primary', 'steel', (0.064, cy, cz), (0.106, cy, cz), 0.017, around=24)
        for (y, z), r, teeth in (((0.0, 0.0), 0.053, 34), ((cy, cz), 0.092, 58)):
            rim = []
            for i in range(teeth):
                for k, q in ((0.0, r), (0.42, r), (0.52, r - 0.0045), (0.90, r - 0.0045)):
                    a = (i + k) / teeth * TAU
                    rim.append((z + q * math.cos(a), y + q * math.sin(a)))
            m.side('primary', 'alloy', rim, x1, x2, bevel=0, angle=20)
            for x in (x1 - 0.002, x2 - 0.001):
                m.hoop('primary', 'cover', [(x, r - 0.012), (x + 0.003, r - 0.012), (x + 0.003, r + 0.004), (x, r + 0.004)], at=(0, y, z), around=64, angle=40)
        belt = lambda r: stadium((0, 0), 0.053 + r, (cz, cy), 0.092 + r, 36)
        inner, outer = belt(0.0006), belt(0.0042)
        xa, xb = x1 + 0.0035, x2 - 0.0035
        rows = [[(xa, y, z) for z, y in inner], [(xa, y, z) for z, y in outer], [(xb, y, z) for z, y in outer], [(xb, y, z) for z, y in inner]]
        m.grid('primary', 'belt', [*rows, rows[0]], closed=True, angle=30)
        with m.within(frame((x2, cy, cz), (1, 0, 0), (0, 1, 0))):
            m.lathe('primary', 'cover', [(0.074, 0.000), (0.074, 0.005), (0.072, 0.007), (0.020, 0.007)], around=48, angle=30)
            m.lathe('primary', 'cover', [(0.016, 0.004), (0.016, 0.013), (0.013, 0.017), (0.007, 0.020), (0, 0.021)], around=24, angle=40)
            for i in range(10):
                a = i / 10 * TAU
                m.lathe('primary', 'spring', [(0.0082, 0.006), (0.0082, 0.0105), (0.0066, 0.0125), (0.0050, 0.0125)], at=(0.052 * math.cos(a), 0, 0.052 * math.sin(a)), around=14, angle=40)
                m.bolt('primary', (0.052 * math.cos(a), 0.0124, 0.052 * math.sin(a)), (0, 1, 0), 0.0036, 0.003, kind='hex')
        with m.within(frame((x2, 0, 0), (1, 0, 0), (0, 1, 0))):
            m.lathe('primary', 'cover', [(0.036, 0), (0.036, 0.006), (0.034, 0.008), (0.018, 0.009)], around=36, angle=30)
            m.bolt('primary', (0, 0.0088, 0), (0, 1, 0), 0.013, 0.012, mat='cover', kind='hex')
    # The gearbox: ribbed, lidded, its end cover to the right; the drive's sprocket out to the left behind the primary.
    gy, gz = GEARBOX
    m.box('gearbox', 'case', (-0.012, gy - 0.002, gz), (0.140, 0.128, 0.148), bevel=0.014, segments=3)
    m.box('gearbox', 'cover', (-0.020, gy + 0.066, gz), (0.104, 0.016, 0.116), bevel=0.005, segments=2)
    for i in range(5):
        m.box('gearbox', 'cover', (-0.020, gy + 0.0755, gz - 0.036 + 0.018 * i), (0.080, 0.005, 0.006), bevel=0.002)
    for x in (-0.064, 0.024):
        for z in (-0.048, 0.048):
            m.bolt('gearbox', (x, gy + 0.0735, gz + z), (0, 1, 0), 0.0040)
    lid = rounded([(gz - 0.068, gy - 0.052), (gz - 0.070, gy + 0.030), (gz - 0.030, gy + 0.056), (gz + 0.040, gy + 0.054), (gz + 0.068, gy + 0.020), (gz + 0.060, gy - 0.054)], 0.018, 5)
    m.side('gearbox', 'cover', lid, -0.106, -0.080, bevel=0.007, segments=4, angle=40)
    for z, y in ((-0.055, -0.038), (-0.056, 0.022), (-0.024, 0.043), (0.034, 0.041), (0.054, 0.014), (0.047, -0.041)):
        m.bolt('gearbox', (-0.1055, gy + y, gz + z), (-1, 0, 0), 0.0038, 0.004)
    m.rod('gearbox', 'cover', (-0.104, gy + 0.002, gz), (-0.111, gy + 0.002, gz), 0.024, around=32, bevel=0.002)
    m.rod('gearbox', 'cover', (-0.066, cy + 0.098, cz + 0.128), (0.060, cy + 0.098, cz + 0.128), 0.032, around=32, bevel=0.006, angle=50)  # the starter
    m.rod('gearbox', 'cover', (-0.050, cy + 0.137, cz + 0.112), (0.040, cy + 0.137, cz + 0.112), 0.0145, around=20, bevel=0.003, angle=50)


def intake(m):
    """The carburetor in the vee, and an air cleaner out to the right of it."""
    y = 0.292
    for s in (-1, 1):
        m.rod('intake', 'cover', (-0.030, y, 0), (-0.030, y + 0.006, s * 0.052), 0.0195, around=24)
        m.rod('intake', 'bolt', (-0.030, y + 0.0045, s * 0.036), (-0.030, y + 0.0055, s * 0.044), 0.0215, around=24, bevel=0.001)
    m.rod('intake', 'cover', (-0.020, y, 0), (-0.098, y, 0), 0.0215, around=28, bevel=0.002)
    m.box('intake', 'cover', (-0.074, y, 0), (0.034, 0.058, 0.048), bevel=0.008, segments=3)
    m.box('intake', 'cover', (-0.074, y - 0.044, 0), (0.044, 0.034, 0.042), bevel=0.010, segments=3)  # the float bowl
    m.rod('intake', 'bolt', (-0.074, y - 0.060, 0), (-0.074, y - 0.068, 0), 0.0060, around=12)
    x = -0.098
    with m.only(air='round'):
        # A drum with a ribbed band and a dished lid.
        with m.within(frame((x, y - 0.006, 0), (-1, 0, 0), (0, 1, 0))):
            m.lathe('air cleaner', 'case', [(0.050, -0.004), (0.080, 0.000), (0.084, 0.004), (0.084, 0.008)], around=64, angle=30)
            m.lathe('air cleaner', 'filter', [(0.0795, 0.006), (0.0795, 0.032)], around=64, angle=30)
            m.lathe('air cleaner', 'chrome', [(0.0860, 0.030), (0.0885, 0.032), (0.0885, 0.040), (0.0865, 0.0445), (0.0800, 0.0475), (0.0600, 0.0490), (0.0570, 0.0480), (0.0545, 0.0480), (0.0515, 0.0495), (0.0300, 0.0510), (0, 0.0515)], around=72, angle=28)
        emblem(m, 'air cleaner', (x - 0.0510, y - 0.006, 0), 0.036, -1)
    with m.only(air='teardrop'):
        ring = []
        for i in range(56):
            a = i / 56 * TAU
            r = 0.066 + 0.052 * max(0, math.cos(a)) ** 3.2
            ring.append((-r * math.cos(a) * 1.02 + 0.012, r * math.sin(a) * (0.94 - 0.18 * max(0, math.cos(a)))))
        slim = 0.62
        cut = lambda k, dx, dz=0.0: [(x - dx * slim, y - 0.004 + b * k, a * k + dz) for a, b in ring]
        m.grid('air cleaner', 'case', [cut(0.80, -0.003), cut(0.92, 0.000), cut(0.94, 0.005)], closed=True, caps=True, angle=40)
        m.grid('air cleaner', 'filter', [cut(0.90, 0.004), cut(0.90, 0.026)], closed=True, angle=30)
        m.grid('air cleaner', 'chrome', [cut(0.97, 0.0245), cut(1.0, 0.026), cut(1.0, 0.032), cut(0.975, 0.040), cut(0.90, 0.0465), cut(0.76, 0.0515), cut(0.50, 0.0550), cut(0.38, 0.0556)], closed=True, caps=True, angle=48)
        emblem(m, 'air cleaner', (x - 0.0556 * slim - 0.0004, y - 0.004, 0.0), 0.024, -1, deep=0.004)
    with m.only(air='stack'):
        with m.within(frame((x, y, 0), (-1, 0, 0), (0, 1, 0))):
            prof = [(0.024, -0.006), (0.024, 0.012), (0.027, 0.030), (0.034, 0.044), (0.044, 0.052), (0.050, 0.053), (0.0512, 0.0515), (0.0505, 0.0500), (0.0440, 0.0490), (0.0345, 0.0410), (0.0275, 0.0280), (0.0245, 0.0120), (0.0225, 0.0100)]
            m.lathe('air cleaner', 'chrome', prof[::-1], around=48, angle=60)
            m.lathe('air cleaner', 'pipe bore', [(0.0227, 0.0095), (0.0227, 0.0110)], around=24)
            for r in (0.013, 0.026, 0.038):
                m.lathe('air cleaner', 'chrome', [(r - 0.0012, 0.0532), (r - 0.0012, 0.0550), (r + 0.0012, 0.0550), (r + 0.0012, 0.0532), (r - 0.0012, 0.0532)], around=36, angle=30)
            for i in range(3):
                a = i / 3 * TAU + 0.4
                m.rod('air cleaner', 'chrome', (0.004 * math.cos(a), 0.0541, 0.004 * math.sin(a)), (0.0470 * math.cos(a), 0.0541, 0.0470 * math.sin(a)), 0.0013, around=8)


def electrics(m):
    """The horn in the left of the vee, and the plugs' wires to the coil behind it."""
    y = 0.262
    with m.within(frame((0.030, y, 0), (1, 0, 0), (0, 1, 0))):
        m.lathe('horn', 'cover', [(0.020, 0), (0.024, 0.006), (0.024, 0.018)], around=24, angle=40)
    rows = []
    for k, (h, w, x) in enumerate(((0.066, 0.040, 0.046), (0.070, 0.044, 0.048), (0.070, 0.044, 0.054), (0.064, 0.039, 0.066), (0.050, 0.029, 0.074), (0.026, 0.014, 0.078))):
        # (The waterfall cover: a shield, wide at its head, drawn in at its foot.)
        rows.append([(x, y + 0.004 + b, a * (0.72 + 0.40 * (b + h) / (2 * h))) for a, b in squircle(w, h, 2.7, 40)])
    m.grid('horn', 'chrome', rows, closed=True, caps=True, angle=50)
    for s in (-1, 1):
        M = leaning(s > 0)
        boot = M[:3, :3] @ (np.array([0.062, HEAD + 0.048, 0.012]) + np.array([0.86, 0.50, 0]) / math.hypot(0.86, 0.5) * 0.052)
        path = [boot, boot + np.array([0.022, 0.020, -s * 0.004]), (0.066, 0.392, s * 0.070), (0.040, 0.402, s * 0.026), (0.024, 0.380, s * 0.012)]
        m.tube('plugs', 'wire', path, 0.0038, around=10, smooth_path=22)
    m.box('plugs', 'case', (0.022, 0.362, 0), (0.044, 0.044, 0.052), bevel=0.006, segments=2)


def engine():
    """A 45-degree V-twin, its primary drive and its gearbox: about its crankshaft."""
    m = Model('engine')
    bottom(m)
    valves(m)
    for front in (True, False):
        cylinder(m, front)
    drive(m)
    intake(m)
    electrics(m)
    m.points = dict(clutch=[0, *CLUTCH], pulley=PULLEY)
    return m
