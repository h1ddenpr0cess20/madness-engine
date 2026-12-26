"""The tractor's outside: hood, grille, bumper and lamps, cab, doors and glass, the raised roof and sleeper, its extenders, mirrors and side fairings."""
import math

import numpy as np

from shapes import ARC, BACK, CAB, DEEP, DOOR, FRONT, HEM, HOOD, ROOF, SEAM, SKIRT, TOP, Chart, Z, cab_front, cab_side, front, hood_find, hood_round, roof_find, width
from shop import Model, circle, finer, flat, frame, rect, rounded, spline, unit

HALF = math.pi / 2
G, E = 0.0025, 0.003            # half a panel gap, and the radius its edge is turned over
WING = 1.15 * HALF              # where the hood's chart goes from round the nose to back along the side
HINGE = (0.0, 0.50, Z(0.12))    # what the hood tips forward about
DOOR_HINGE = (1.06, 1.5, Z(DOOR[0] + 0.02))
LAMPS = [0.0, 0.17, -0.17, 0.74, -0.74]


def side(points, step=0.05, closed=False):
    """(f, y) places on the cab's side, along straight lines as seen from the side, on its chart."""
    return [cab_side(f, y) for f, y in finer(points, step, closed)]


def ahead(points, step=0.05, closed=False):
    """(x, y) places on the cab's front."""
    return [cab_front(x, y) for x, y in finer(points, step, closed)]


def nose(points, step=0.04, closed=False):
    """(x, y) places on the front of the hood or bumper, seen from ahead."""
    out, near = [], None
    for x, y in finer(points, step, closed):
        near = hood_find(near=near or (x * 1.1, y - HEM), x=max(x, 0), y=y) if x > 1e-6 else (0.0, hood_find(near=(0, y - HEM), x=0.0005, y=y)[1])
        out.append(near)
    return out


def flank(points, step=0.05, closed=False):
    """(f, y) places on the side of the hood or bumper."""
    out, near = [], None
    for f, y in finer(points, step, closed):
        near = hood_find(near=near or (1.6, y - HEM), f=f, y=y)
        out.append(near)
    return out


def roofed(points, step=0.05, closed=False):
    out, near = [], None
    for f, y in finer(points, step, closed):
        near = roof_find(near=near or (ARC + f - 2.9, y - SEAM), f=f, y=y)
        out.append(near)
    return out


def arch(r, a, b, n=26):
    """Round the front wheel, from angle a to b (degrees, 0 ahead of it, 90 over it)."""
    return [(FRONT - r * math.cos(math.radians(a + (b - a) * i / n)), 0.51 + r * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]


GRILLE = rounded([(-0.49, 1.395), (0.49, 1.395), (0.435, 0.475), (-0.435, 0.475)], [0.06, 0.06, 0.07, 0.07], 6)
GRILLE_HALF = [(0.0, 1.395)] + [p for p in GRILLE if p[0] > 0] + [(0.0, 0.475)]
WINDSHIELD = rounded([(-0.935, 2.075), (0.935, 2.075), (0.865, 2.725), (-0.865, 2.725)], [0.07, 0.07, 0.07, 0.07], 6)
DOOR_LINE = rounded([(DOOR[0], 1.115), (DOOR[0], 1.97), (2.475, 2.805), (DOOR[1], 2.805), (DOOR[1], 1.115)], [0.05, 0.12, 0.10, 0.07, 0.07], 6)
WINDOW = rounded([(2.165, 1.975), (2.175, 2.085), (2.525, 2.705), (2.945, 2.705), (2.945, 1.995), (2.60, 1.965)], [0.03, 0.10, 0.09, 0.075, 0.09, 0.3], 6)
PORT = rounded([(4.09, 1.93), (4.09, 2.47), (4.36, 2.47), (4.36, 1.93)], 0.085, 6)
PORT_DOOR = rounded([(3.96, 1.80), (3.96, 2.63), (4.50, 2.63), (4.50, 1.80)], 0.07, 6)
LOCKER = rounded([(3.90, 1.24), (3.90, 1.66), (4.56, 1.66), (4.56, 1.24)], 0.06, 6)
TEAR = rounded([(3.72, 3.485), (3.98, 3.53), (4.24, 3.45), (4.42, 3.22), (4.47, 3.02), (4.20, 3.10), (3.92, 3.29)], [0.05, 0.2, 0.2, 0.2, 0.03, 0.3, 0.3], 6)


def hood(m):
    pad = G + E
    on_seam = lambda u, v: abs(u) < 1e-4 or v > HALF - 1e-4
    grille = nose(GRILLE_HALF)
    # (The grille's edge from its top, in the middle, down to where the hood ends.)
    edge = [p for p in grille if p[1] > 0]
    k = len(edge)
    cut = lambda a, b: a[0] + (b[0] - a[0]) * (0 - a[1]) / (b[1] - a[1])
    at_hem = cut(grille[k - 1], grille[k])
    over = flank(arch(0.63, 34.85, 145.15), 0.04)
    outline = [(-pad, edge[0][1]), *edge[1:], (at_hem, 0.0)] + [(over[0][0], 0.0)] + over[1:-1] + [(over[-1][0], 0.0)] + [(WING + 0.53, 0.0), (WING + 0.50, 0.7), (WING + 0.46, HALF + pad), (-pad, HALF + pad)]
    lamp = headlamp_line()
    vent = flank(rounded([(1.10, 1.555), (1.66, 1.665), (1.745, 1.795), (1.70, 1.80), (1.14, 1.60)], [0.015, 0.04, 0.02, 0.02, 0.015], 4), 0.04, True)
    for s in m.sides():
        m.panel('hood', 'body', HOOD, outline, [lamp, vent], step=0.05, gap=G, edge=E, hem=0.022, inner='under hood', thick=0.016, seam=on_seam, hole_hem=0.05)
        # The vent: black slats in a bright-edged slot.
        m.panel('hood vent', 'black', HOOD, vent, step=0.05, lift=-0.035, hem=0)
        for t in (0.25, 0.5, 0.75):
            a, b = np.array(flank([(1.14, 1.578 + 0 * t)])[0]), np.array(flank([(1.71, 1.73)])[0])
            d = (t - 0.5) * 0.09
            m.ribbon('hood vent', 'black gloss', HOOD, [tuple(a + (b - a) * q + np.array([0, d * (0.35 + q)])) for q in np.linspace(0.06, 0.94, 8)], 0.012, 0.012, lift=-0.022)
        m.ribbon('hood vent trim', 'trim', HOOD, flank([(1.13, 1.606), (1.40, 1.69), (1.70, 1.807)]), 0.010, 0.004)
        # The hood's own mirror, on its long arm.
        foot = HOOD.at(*[np.array([v]) for v in hood_find(f=1.00, y=1.545)])[0]
        head = np.array([1.10, 1.875, Z(0.62)])
        m.tube('hood mirrors', 'black', [foot - (0.02, 0.05, 0), foot + (0.015, 0.025, 0.02), foot + (head - foot) * (0.5, 0.36, 0.5), head + (-0.02, -0.12, -0.05), head + (0.0, -0.06, -0.01)], [0.036, 0.034, 0.024, 0.018, 0.018], smooth_path=18, around=12, flat=0.7)
        m.lathe('hood mirrors', 'mirror cap', [(0.0, -0.058), (0.05, -0.055), (0.085, -0.036), (0.098, 0.0), (0.098, 0.022), (0.088, 0.03)], at=tuple(head), axis='z', around=28, squash=(1.0, 0.82), angle=60)
        m.lathe('hood mirrors glass', 'mirror', [(0.087, 0.0285), (0.05, 0.036), (0.0, 0.039)], at=tuple(head), axis='z', around=28, squash=(1.0, 0.82), angle=70)
        headlamp(m, lamp)
    # (The mirrors look back: turned about where they stand.)
    grill(m)


def headlamp_line():
    """The headlamp's outline: low and pointed by the grille, swept up round the corner."""
    pts = [(33, 0.925), (43, 0.905), (56, 0.945), (66.5, 1.055), (69.5, 1.165), (66, 1.185), (55, 1.135), (44, 1.055), (35, 0.965)]
    P = np.array([hood_round(a, y) for a, y in pts])
    return rounded([tuple(p) for p in P], [0.02, 0.12, 0.12, 0.05, 0.02, 0.05, 0.2, 0.2, 0.02], 5)


def headlamp(m, line):
    # A deep dark well, the lens over it, and what is inside: two projectors, a light blade and the amber turn lamp.
    m.panel('headlamp well', 'lamp dark', HOOD, line, step=0.05, lift=-0.055, hem=0)
    m.panel('headlamp lens', 'lens', HOOD, line, step=0.05, gap=0.002, edge=0.002, hem=0.012, lift=0.0)
    for a, y, r, mat in ((46, 0.982, 0.046, 'low beam'), (56, 1.032, 0.042, 'high beam')):
        u, v = hood_round(a, y)
        p, n = HOOD.at(np.array([u]), np.array([v]))[0], unit((0.18, 0, 1))
        c = p - n * 0.062
        m.turned('headlamp', 'chrome', [(r * 0.86, -0.02), (r * 1.18, 0.012), (r * 1.22, 0.02), (r * 1.08, 0.021), (r, 0.006)], c, n, around=28)
        m.turned('headlamp', mat, [(r * 0.94, 0.0), (r * 0.93, 0.012), (r * 0.7, 0.027), (r * 0.35, 0.035), (0.0, 0.037)], c, n, around=28, angle=80)
    blade = [hood_round(a, y) for a, y in ((36, 0.94), (44, 0.925), (55, 0.962), (63.5, 1.045))]
    m.ribbon('headlamp blade', 'daylight', HOOD, blade, 0.012, 0.008, lift=-0.014)
    turn = [hood_round(a, y) for a, y in ((61.5, 1.05), (65.3, 1.075), (67.6, 1.155), (62.5, 1.145))]
    m.panel('turn lamps', 'turn lamp', HOOD, rounded(turn, 0.012, 3), step=0.03, lift=-0.02, hem=0.02)


def grill(m):
    ring = nose(GRILLE_HALF, 0.03)
    whole = [(-u, v) for u, v in ring[::-1]][:-1] + ring[1:]
    whole = [p for i, p in enumerate(whole) if i == 0 or np.hypot(*(np.array(p) - whole[i - 1])) > 1e-4]
    m.panel('grille back', 'black', HOOD, whole, step=0.07, lift=-0.075, hem=0)
    for style, mat in (('chrome', 'chrome'), ('black', 'black gloss'), ('mesh', 'chrome'), ('billet', 'chrome')):
        with m.only(grille=style):
            m.ribbon('grille frame', mat, HOOD, whole, 0.040, 0.016, closed=True, step=0.03, lift=0.002)
    wide = lambda y: np.interp(y, [0.475, 1.395], [0.435, 0.49]) - 0.012
    # The top of the frame is a deep bright brow that carries the badge.
    for style, mat in (('chrome|mesh|billet', 'chrome'), ('black', 'black gloss')):
        with m.only(grille=style):
            brow = nose([(0.0, 1.385), (0.462, 1.385), (0.468, 1.29), (0.0, 1.268)], 0.04)
            m.panel('grille brow', mat, HOOD, [(-u, v) for u, v in brow[::-1] if u > 1e-6] + brow, step=0.05, lift=0.006, hem=0.03, edge=0.006)
    for style, mat in (('chrome', 'chrome'), ('black', 'black gloss')):
        with m.only(grille=style):
            for i in range(5):
                y = 1.165 - i * 0.142
                w = wide(y)
                bar = nose([(0.0, y + 0.027), (w, y + 0.030), (w, y - 0.020), (0.0, y - 0.024)], 0.05)
                m.panel('grille bars', mat, HOOD, [(-u, v) for u, v in bar[::-1] if u > 1e-6] + bar, step=0.05, lift=-0.008, hem=0.034, edge=0.007)
    with m.only(grille='billet'):
        for i in range(16):
            y = 1.235 - i * 0.047
            w = wide(y)
            line = nose([(0.0, y), (w, y)], 0.05)
            m.ribbon('grille bars', 'chrome', HOOD, [(-u, v) for u, v in line[:0:-1]] + line, 0.013, 0.02, lift=-0.015)
    slats = 25
    for i in range(slats):
        x = -0.445 + 0.89 * i / (slats - 1)
        with m.only(grille='chrome|black|billet'):
            m.ribbon('grille slats', 'black gloss', HOOD, [(math.copysign(u, x), v) for u, v in nose([(abs(x), 1.27), (abs(x) * 0.93, 0.51)], 0.12)], 0.006, 0.014, lift=-0.052)
    with m.only(grille='mesh'):
        for k in (-1, 1):
            for i in range(-13, 14):
                pts = [(i * 0.066 + k * t * 0.36, 0.50 + t * 0.77) for t in np.linspace(0, 1, 24)]
                pts = [p for p in pts if abs(p[0]) < wide(p[1])]
                if len(pts) > 2:
                    m.ribbon('grille mesh', 'chrome', HOOD, [(math.copysign(u, x), v) for (x, _), (u, v) in zip(pts, nose([(abs(x), y) for x, y in pts], 9))], 0.010, 0.008, lift=-0.02 + 0.002 * k)
    # The badge: a dark oval in a bright ring. (What it says is written on it by the engine.)
    c = HOOD.at(np.array([0.0]), np.array([nose([(0, 1.330)])[0][1]]))[0]
    n = HOOD.normal(np.array([0.0]), np.array([nose([(0, 1.330)])[0][1]]))[0]
    M = frame(c + n * 0.006, n, (0, 1, 0))
    with m.within(M):
        m.lathe('badge', 'chrome', [(0.105, -0.004), (0.105, 0.006), (0.098, 0.009), (0.093, 0.0065)], around=40, squash=(1, 0.36), angle=50)
        m.lathe('badge', 'black gloss', [(0.0935, 0.0), (0.0935, 0.0072), (0.0, 0.0085)], around=40, squash=(1, 0.36), angle=60)
    grid = [[M @ np.array([x, 0.0095, y, 1]) for x in np.linspace(-0.078, 0.078, 5)] for y in (-0.016, 0.016)]
    m.points['badge'] = [[p[:3] for p in (row if M[0, 0] > 0 else row[::-1])] for row in grid]


def bumper(m):
    pad = G + E
    on_seam = lambda u, v: abs(u) < 1e-4
    grille = nose(GRILLE_HALF)
    low = [p for p in grille if p[1] < 0]
    k = len(grille) - len(low)
    a, b = grille[k - 1], grille[k]
    at_hem = a[0] + (b[0] - a[0]) * (0 - a[1]) / (b[1] - a[1])
    arc = flank(arch(0.63, 34.85, -10), 0.05)
    split = 0.415 - HEM
    front_of = lambda y: flank([(FRONT - math.sqrt(0.63 ** 2 - (y - 0.51) ** 2), y)])[0]
    end = front_of(0.415)
    arc = [p for p in arc if p[1] > split + 0.01]
    upper = [(-pad, split), end, *arc[::-1][:-1], (arc[0][0], 0.0), (at_hem, 0.0), *low[:-1], (-pad, low[-1][1])]
    fog = [hood_round(q, y) for q, y in ((37, 0.565), (55, 0.60), (58, 0.665), (39, 0.655))]
    fog = rounded(fog, 0.02, 4)
    foot = 0.245 - HEM
    lower = [(-pad, foot), (front_of(0.30)[0] - 0.06, foot), front_of(0.30), end, (-pad, split)]
    for s in m.sides():
        for style, mat in (('painted', 'body'), ('chrome', 'chrome'), ('black', 'black')):
            with m.only(bumper=style):
                m.panel('bumper', mat, HOOD, upper, [fog], step=0.05, gap=G, edge=E, hem=0.03, inner='black', thick=0.02, seam=on_seam, hole_hem=0.04)
        m.panel('bumper lower', 'black', HOOD, lower, step=0.06, gap=G, edge=E, hem=0.03, seam=on_seam)
        m.panel('fog lamp well', 'black gloss', HOOD, fog, step=0.05, lift=-0.045, hem=0)
        u, v = hood_round(46, 0.622)
        p, n = HOOD.at(np.array([u]), np.array([v]))[0], unit((0.3, 0, 1))
        m.turned('fog lamps', 'chrome', [(0.030, -0.04), (0.036, -0.012), (0.033, -0.009), (0.030, -0.02)], p, n, around=20)
        m.turned('fog lamps', 'fog lamp', [(0.031, -0.03), (0.031, -0.016), (0.018, -0.011), (0.0, -0.010)], p, n, around=20, angle=70)
        # A tow-hook cover, and the wheel's arch lined in black.
        m.panel('tow covers', 'black', HOOD, rounded(rect(0.545, 0.615, 0.47 - HEM, 0.54 - HEM), 0.01, 3), step=0.05, lift=0.002, hem=0.004)
        rows = []
        for f, y in arch(0.645, -12, 182, 30):
            rows.append([(x, y, Z(f)) for x in (1.165, 1.10, 0.90, 0.72)])
        m.grid('wheel arch', 'black', rows, outward=False, angle=60)
        m.grid('wheel arch', 'black', [r[::-1] for r in rows], outward=False, angle=60)
    # The license plate, on a bracket low in the grille.
    p = HOOD.at(np.array([0.0]), np.array([0.40 - HEM]))[0]
    m.box('front plate', 'black', (0, 0.36, p[2] + 0.010), (0.33, 0.175, 0.012), 0.004)
    m.box('front plate', 'plate', (0, 0.36, p[2] + 0.018), (0.305, 0.152, 0.004), 0.0015)
    m.points['front plate'] = [[(x, y, p[2] + 0.0208) for x in np.linspace(-0.12, 0.12, 4)] for y in (0.327, 0.393)]


def cab(m):
    back = BACK - 0.02
    half = side([(back, 1.085), (1.845, 1.085), (1.845, 1.90)]) + ahead([(0.98, 2.018), (0.0, 2.018)], 0.08)[:-1]
    top = side([(back, SEAM), (back, 1.085)], 0.08)[:-1]
    crown = [(u, SEAM) for u in np.linspace(cab_side(back, SEAM)[0], 0, 40)][1:-1]
    left = half + [(0.0, 2.018)]
    # Round the whole cab: the foot of the left side, over the cowl, the right side's foot, and home along the seam under the roof.
    outline = left + [(-u, v) for u, v in half[::-1]] + [(-u, v) for u, v in top[::-1]] + [(-u, SEAM) for u, _ in crown] + [(0.0, SEAM)] + [(u, SEAM) for u, _ in crown[::-1]] + top
    clean = [outline[0]]
    for p in outline[1:]:
        if np.hypot(p[0] - clean[-1][0], p[1] - clean[-1][1]) > 1e-3:
            clean.append(p)
    glass = ahead(WINDSHIELD, 0.05, True)
    door, port, locker = side(DOOR_LINE, 0.05, True), side(PORT_DOOR, 0.05, True), side(LOCKER, 0.05, True)
    flip = lambda loop: [(-u, v) for u, v in loop]
    m.panel('cab', 'body', CAB, clean, [glass, door, flip(door), port, flip(port), locker, flip(locker)], step=0.06, gap=G, edge=E, hem=0.03, hole_hem=0.050, inner='lining', thick=0.048, dress={0: 'dash dark', 3: 'lining', 4: 'lining'})
    # The windshield: one piece, with a black band baked round it, in a rubber seal; the cowl and its wipers under it.
    m.panel('windshield', 'glass', CAB, glass, step=0.07, gap=0.004, edge=0.001, hem=0, lift=-0.004)
    m.panel('windshield band', 'black gloss', CAB, glass, [ahead(rounded([(-0.88, 2.135), (0.88, 2.135), (0.815, 2.675), (-0.815, 2.675)], 0.06, 6), 0.05, True)], step=0.05, gap=0.004, edge=0.0, hem=0, lift=-0.0055, inner='black', thick=0.004)
    m.ribbon('windshield seal', 'rubber', CAB, glass, 0.020, 0.005, closed=True, lift=-0.002)
    cowl = [(-0.93, 2.022), (0.93, 2.022), (0.93, 2.062), (-0.93, 2.062)]
    m.panel('cowl', 'black', CAB, ahead(cowl, 0.06, True), step=0.05, lift=0.004, hem=0.006)
    for x0, lean in ((0.50, (0.06, 0.0)), (-0.18, (0.03, 0.03))):
        q = lambda x, y, out: (lambda u, v: CAB.at(np.array([u]), np.array([v]))[0] + CAB.normal(np.array([u]), np.array([v]))[0] * out)(*cab_front(x, y))
        name = 'wiper left' if x0 > 0 else 'wiper right'
        with m.on(name):
            tip = (x0 - 0.52, 2.115)
            m.turned('wipers', 'black', [(0.022, -0.02), (0.022, 0.016), (0.014, 0.026)], q(x0, 2.052, 0.0), CAB.normal(np.array([cab_front(x0, 2.052)[0]]), np.array([2.052]))[0], around=14)
            m.tube('wipers', 'black', [q(x0, 2.052, 0.018), q(x0 - 0.12, 2.066, 0.030), q(x0 - 0.30, 2.106, 0.028), q(x0 - 0.33, 2.115, 0.016)], 0.0065, around=8)
            m.tube('wipers', 'black', [q(tip[0] + 0.56 * t, 2.108 + 0.018 * (1 - t), 0.014) for t in np.linspace(0, 1, 9)], 0.006, around=6)
        # (Leaned, so that the blade keeps to the glass, which is curved, all the way up.)
        way = CAB.normal(np.array([cab_front(x0, 2.10)[0]]), np.array([2.30]))[0]
        e1 = np.cross(way, (0, 1, 0)) / np.linalg.norm(np.cross(way, (0, 1, 0)))
        way = way + lean[0] * e1 + lean[1] * np.cross(way, e1)
        m.points.setdefault('wipers', {})[name] = dict(at=q(x0, 2.052, 0.0), way=way / np.linalg.norm(way))
    # The five lamps over the windshield.
    for x in LAMPS:
        u, _ = cab_front(x, 2.85)
        p, n = CAB.at(np.array([u]), np.array([2.852]))[0], CAB.normal(np.array([u]), np.array([2.852]))[0]
        with m.within(frame(p, n, (0, 1, 0))):
            m.lathe('roof lamps', 'black', [(0.024, -0.006), (0.024, 0.004), (0.020, 0.007)], around=20, squash=(0.8, 2.0), angle=50)
            m.lathe('roof lamps', 'marker lamp', [(0.0195, 0.0), (0.0195, 0.012), (0.013, 0.020), (0.0, 0.023)], around=20, squash=(0.8, 2.0), angle=70)
    for s in m.sides():
        sleeper_side(m, port, locker)
        # Seals behind the gaps, so that daylight doesn't show through them, and the sill the fairings hang from.
        for f0 in (back,):
            m.ribbon('seals', 'rubber', CAB, side([(f0, 1.09), (f0, SEAM)], 0.1), 0.03, 0.004, lift=-0.012)
        m.ribbon('seals', 'rubber', ROOF, [(cab_side(back, SEAM)[0], v) for v in np.linspace(0, 1.0, 14)], 0.03, 0.004, lift=-0.012)
        m.box('sills', 'black', (1.10, 1.075, Z(3.46)), (0.14, 0.05, 3.2), 0.004)
    firewall(m)
    # The seam under the roof, sealed.
    u = cab_side(back, SEAM)[0]
    m.ribbon('roof seam', 'rubber', CAB, [(q, SEAM) for q in np.linspace(-u, u, 60)], 0.007, 0.002, lift=-0.003, step=0.2)
    # The back wall of the sleeper.
    w = lambda y: float(width(y, BACK)) - 0.012
    ys = [*np.linspace(1.085, SEAM, 10), *(SEAM + (TOP - SEAM) * (1 - (1 - np.linspace(0, 0.997, 16)[1:]) ** 2))]
    wall = [(w(y), y) for y in ys] + [(-w(y), y) for y in ys[::-1]]
    m.panel('back wall', 'body', flat('z', Z(BACK - 0.016), -1), wall, step=0.3, hem=0.0, edge=0.0, inner='headliner', thick=0.03)
    for x in (-0.72, -0.24, 0.24, 0.72):
        m.box('back wall ribs', 'body', (x, 2.25, Z(BACK - 0.010)), (0.07, 2.1, 0.016), 0.006)
    # The name on the doors, on the roof over the windshield, and the number on the hood's side.
    m.points['door name'] = [[CAB.at(np.array([cab_side(f, y)[0]]), np.array([y]))[0] + (0.0035, 0, 0) for f in np.linspace(2.12, 2.80, 7)] for y in (1.72, 1.865)]
    m.points['door line'] = [[CAB.at(np.array([cab_side(f, y)[0]]), np.array([y]))[0] + (0.0035, 0, 0) for f in np.linspace(2.18, 2.74, 7)] for y in (1.60, 1.665)]
    m.points['sleeper name'] = [[CAB.at(np.array([cab_side(f, y)[0]]), np.array([y]))[0] + (0.004, 0, 0) for f in np.linspace(3.34, 3.88, 6)] for y in (2.02, 2.20)]


TUNNEL = (0.47, 1.70)           # the bay the back of the engine sits in, half as wide and as high


def firewall(m):
    """The front of the cab, behind the engine."""
    at = 1.865
    w, t = 1.055, TUNNEL
    outer = [(-w, 1.095), (-t[0], 1.095), (-t[0], t[1]), (t[0], t[1]), (t[0], 1.095), (w, 1.095), (w - 0.01, 1.92), (0.93, 2.02), (-0.93, 2.02), (-w + 0.01, 1.92)]
    m.panel('firewall', 'body', flat('z', Z(at), 1), outer, step=0.3, hem=0.05, edge=0.004)
    m.box('firewall', 'body', (0, 2.01, Z(at - 0.05)), (1.86, 0.02, 0.16), 0.004)
    # What is on it: the heater's box, the brake valve, a junction block, and the wiring along it.
    m.box('firewall fittings', 'black', (-0.73, 1.70, Z(at - 0.07)), (0.40, 0.34, 0.14), 0.02)
    m.box('firewall fittings', 'black', (0.70, 1.80, Z(at - 0.05)), (0.30, 0.18, 0.10), 0.012)
    m.turned('firewall fittings', 'cast', [(0.05, 0), (0.05, 0.06), (0.035, 0.07), (0.035, 0.13), (0.0, 0.135)], (0.72, 1.52, Z(at)), (0, 0, 1), around=20)
    m.tube('firewall fittings', 'black', [(-0.50, 1.86, Z(at - 0.03)), (-0.2, 1.80, Z(at - 0.03)), (0.2, 1.80, Z(at - 0.03)), (0.55, 1.83, Z(at - 0.03))], 0.018, around=8, smooth_path=20)


def sleeper_side(m, port, locker):
    w = side(PORT, 0.04, True)
    m.panel('bunk doors', 'body', CAB, port, [w], step=0.06, gap=G, edge=E, hem=0.02, hole_hem=0.012, lift=0.006)
    m.panel('bunk windows', 'glass', CAB, w, step=0.08, hem=0, lift=-0.004)
    m.ribbon('bunk window seals', 'rubber', CAB, w, 0.030, 0.008, closed=True, lift=0.006)
    m.panel('lockers', 'body', CAB, locker, step=0.07, gap=G, edge=E, hem=0.02, lift=0.004)
    p = CAB.at(np.array([cab_side(4.24, 1.60)[0]]), np.array([1.60]))[0]
    m.box('locker latches', 'black', (p[0] + 0.006, 1.60, p[2]), (0.012, 0.032, 0.09), 0.004)


def doors(m):
    line, window = side(DOOR_LINE, 0.05, True), side(WINDOW, 0.04, True)
    pocket = side(rounded([(2.845, 1.445), (2.845, 1.735), (2.945, 1.735), (2.945, 1.445)], 0.035, 5), 0.03, True)
    for s in m.sides(('door left', 'door right')):
        m.panel('doors', 'body', CAB, line, [window, pocket], step=0.06, gap=G, edge=E, hem=0.048, hole_hem=0.050, dress={0: 'lining'})
        m.panel('door windows', 'glass', CAB, window, step=0.08, hem=0, lift=-0.012)
        m.ribbon('door window seals', 'rubber', CAB, window, 0.022, 0.006, closed=True, lift=-0.001)
        m.panel('door handles', 'black', CAB, pocket, step=0.05, lift=-0.032, hem=0)
        h = CAB.at(np.array([cab_side(2.90, y)[0] for y in (1.50, 1.59, 1.68)]), np.array([1.50, 1.59, 1.68]))
        m.tube('door handles', 'trim', [h[0] - (0.03, 0.005, 0), h[0] + (0.008, 0.012, 0), h[1] + (0.013, 0, 0), h[2] + (0.008, -0.012, 0), h[2] - (0.03, -0.005, 0)], 0.013, around=12, smooth_path=18, flat=0.75)
        m.turned('door handles', 'chrome', [(0.011, -0.004), (0.011, 0.002), (0.008, 0.003)], CAB.at(np.array([cab_side(2.895, 1.40)[0]]), np.array([1.40]))[0], (1, 0, 0), around=16)
        mirror(m)
        with m.only(visor='true'):
            # (Wind deflectors over the side windows.)
            m.ribbon('window visors', 'glass dark', CAB, side([(2.30, 2.33), (2.53, 2.735), (2.94, 2.735)], 0.04), 0.075, 0.022, lift=0.004)


def mirror(m):
    base = CAB.at(np.array([cab_side(2.13, 1.93)[0]]), np.array([1.93]))[0]
    m.box('mirror mounts', 'black', (base[0] + 0.012, 1.925, base[2] - 0.02), (0.05, 0.13, 0.20), 0.018)
    c = np.array([1.375, 2.33, Z(1.93)])
    m.tube('mirror arms', 'black', [base + (0.01, 0.0, -0.02), base + (0.10, 0.012, 0.02), (1.27, 2.0, Z(1.99)), (1.345, 2.07, Z(1.95)), (1.37, 2.14, Z(1.93))], [0.045, 0.036, 0.030, 0.028, 0.028], smooth_path=20, around=14, flat=0.62)
    # The head: a rounded shell, deepest at its middle, with a flat glass over a small wide-angle one behind.
    rows = []
    for k, (t, d) in enumerate([(0.02, 0.0), (0.16, 0.004), (0.42, 0.014), (0.70, 0.034), (0.90, 0.060), (1.0, 0.090), (1.0, 0.104)][::-1]):
        a, b = 0.118 * t ** 0.55, 0.272 * t ** 0.32
        ring = []
        for i in range(40):
            q = 2 * math.pi * (i + 0.5) / 40
            cs, sn = math.cos(q), math.sin(q)
            r = (abs(cs) ** 5 + abs(sn) ** 5) ** (-0.2)
            ring.append((c[0] + a * r * cs * (1 + 0.04 * sn), c[1] + b * r * sn, c[2] + 0.104 - d - 0.04))
        rows.append(ring)
    m.grid('mirror heads', 'mirror cap', rows, closed=True, caps=True, angle=60)
    glass = lambda y0, y1: rounded(rect(c[0] - 0.098, c[0] + 0.098, c[1] + y0, c[1] + y1), 0.022, 5)
    chart = flat('z', c[2] - 0.0425, -1)
    m.panel('mirror heads', 'black', chart, rounded(rect(c[0] - 0.110, c[0] + 0.110, c[1] - 0.262, c[1] + 0.262), 0.03, 5), step=0.2, hem=0.0, edge=0.0)
    for y0, y1 in ((-0.085, 0.245), (-0.245, -0.100)):
        m.panel('mirror glass', 'mirror', chart, glass(y0, y1), step=0.2, hem=0.003, edge=0.001, lift=0.003)
    m.points.setdefault('mirrors', []).append(c)


def roof(m):
    back = BACK - 0.02
    ub = cab_side(back, SEAM)[0]
    pad = G + E
    tear = roofed(TEAR, 0.04, True)
    on_seam = lambda u, v: abs(u) < 1e-4 or v > HALF - 1e-4
    for s in m.sides():
        m.panel('roof', 'body', ROOF, [(-pad, 0.0), (ub, 0.0), (ub, HALF + pad), (-pad, HALF + pad)], [tear], step=0.06, gap=G, edge=E, hem=0.02, seam=on_seam, inner='headliner', thick=0.05, hole_hem=0.052, dress={0: 'lining'})
        m.panel('roof windows', 'glass dark', ROOF, tear, step=0.07, hem=0, lift=-0.006)
        m.ribbon('roof window seals', 'rubber', ROOF, tear, 0.018, 0.005, closed=True, lift=-0.001)
        # The extenders behind it: two panels a side, each with a soft rubber edge, that close the gap to the trailer.
        lo, hi = cab_side(BACK - 0.02, SEAM)[0], cab_side(BACK + 0.40, SEAM)[0]
        end = cab_side(BACK + 0.47, SEAM)[0]
        low = lambda a, b: side([(a, 1.085), (b, 1.085), (b, SEAM), (a, SEAM)], 0.12, True)
        high = lambda a, b: [(a, 0.0), (b, 0.0), (b, 0.80), (a, 1.02)]
        m.panel('extenders', 'body', CAB, low(BACK - 0.02, BACK + 0.40), step=0.1, gap=G, edge=E, hem=0.018, inner='body', thick=0.022)
        m.panel('extender edges', 'rubber', CAB, low(BACK + 0.40, BACK + 0.47), step=0.1, gap=0.001, edge=E, hem=0.014, inner='rubber', thick=0.018)
        m.panel('extenders', 'body', ROOF, high(lo, hi), step=0.1, gap=G, edge=E, hem=0.018, inner='body', thick=0.022)
        m.panel('extender edges', 'rubber', ROOF, [(hi, 0.0), (end, 0.0), (end, 0.76), (hi, 0.80)], step=0.1, gap=0.001, edge=E, hem=0.014, inner='rubber', thick=0.018)
        for y in (1.5, 2.2, 2.8):
            x = float(width(y, BACK + 0.2)) - 0.03
            m.rod('extender braces', 'black', (x, y, Z(BACK + 0.22)), (0.80, y, Z(BACK - 0.01)), 0.012, around=8)
    # The name goes over the brow.
    v = [float(q) for q in (0.30, 0.52)]
    m.points['roof name'] = [[ROOF.at(np.array([u]), np.array([q]))[0] + ROOF.normal(np.array([u]), np.array([q]))[0] * 0.004 for u in np.linspace(-0.62, 0.62, 9)] for q in v]


def visor(m):
    """A drop visor over the windshield, for those who like one."""
    with m.only(visor='true'):
        rows = []
        for x in np.linspace(-0.93, 0.93, 25):
            u, _ = cab_front(x, 2.77)
            a = CAB.at(np.array([u]), np.array([2.765]))[0]
            n = unit(CAB.normal(np.array([u]), np.array([2.765]))[0] * (1, 0, 1))
            top, low = a + n * 0.004, a + n * 0.13 + (0, -0.12, 0)
            rows.append([top, top + n * 0.02 + (0, 0.006, 0), low + (0, 0.012, 0) + n * 0.006, low, low - n * 0.008 + (0, 0.004, 0), top - (0, 0.014, 0)])
        m.grid('sun visor', 'trim', rows, closed=True, caps=True, angle=40)


def fairings(m):
    """The side fairings, with their steps let into them, and the rubber under them."""
    fwd = [(f, y) for f, y in arch(0.665, 148, 192, 14)]
    top, foot = 1.062, 0.305
    fwd = [(f, y) for f, y in fwd if foot + 0.03 < y < top - 0.03]
    first = [(1.845, top)] + [(max(f, 1.845) if y > 0.9 else f, y) for f, y in fwd] + [(fwd[-1][0] + 0.02, foot), (3.10, foot), (3.10, top)]
    steps = [rounded(rect(2.10, 2.98, 0.78, 1.015), 0.03, 4), rounded(rect(2.06, 2.98, 0.385, 0.60), 0.03, 4)]
    to = lambda loop: [(Z(f), y) for f, y in loop]
    chart = Chart(lambda z, y: np.stack([SKIRT.at(Z(0) - z, y)[:, 0], y, z], 1), -1)
    fill = [rounded(rect(f, f + 0.13, 0.85, 1.03), 0.025, 4) for f in (3.20, 3.72)]
    with m.only(fairings='true'):
        for s in m.sides():
            m.panel('side fairings', 'body', chart, to(first), [to(h) for h in steps], step=0.08, gap=G, edge=E, hem=0.03, hole_hem=0.02)
            m.panel('side fairings', 'body', chart, to(rect(3.10, 4.12, foot, top)), [to(h) for h in fill], step=0.09, gap=G, edge=E, hem=0.03, inner='black', thick=0.018)
            m.panel('side fairings', 'body', chart, to(rect(4.12, 5.14, foot, top)), step=0.09, gap=G, edge=E, hem=0.03, inner='black', thick=0.018)
            m.panel('fairing rubber', 'rubber', chart, to([(1.93, foot), (1.95, 0.205), (5.12, 0.205), (5.12, foot)]), step=0.1, gap=0.001, edge=E, hem=0.012, inner='rubber', thick=0.014)
            m.ribbon('fairing line', 'body', chart, to([(2.0, 0.715), (5.10, 0.655)]), 0.024, 0.005, step=0.2)
            for h in fill:
                m.panel('fuel doors', 'black', chart, to(h), step=0.08, lift=-0.05, hem=0)
                m.grid('fuel doors', 'black', [[(1.205, y, Z(a)), (1.150, y, Z(a))] for a, y in h + h[:1]], outward=False)
            for h, deep in zip(steps, (0.20, 0.17)):
                a, b = min(p[0] for p in h), max(p[0] for p in h)
                lo, hi = min(p[1] for p in h), max(p[1] for p in h)
                x1 = 1.205
                x0 = x1 - deep
                m.box('step wells', 'black', (x0 - 0.01, (lo + hi) / 2, Z((a + b) / 2)), (0.02, hi - lo, b - a), 0.002)
                m.box('step wells', 'black', ((x0 + x1) / 2 - 0.01, hi + 0.004, Z((a + b) / 2)), (deep, 0.012, b - a + 0.01), 0.002)
                for f in (a, b):
                    m.box('step wells', 'black', ((x0 + x1) / 2 - 0.012, (lo + hi) / 2, Z(f)), (deep - 0.012, hi - lo, 0.012), 0.002)
                tread(m, 'steps', (x0 + x1) / 2 + 0.004, lo + 0.012, a + 0.015, b - 0.015, deep)


def tread(m, part, x, y, a, b, deep, mat='tread'):
    """A step: a plate with rows of raised grips."""
    m.box(part, mat, (x, y, Z((a + b) / 2)), (deep, 0.022, b - a), 0.005)
    n = int((b - a) / 0.055)
    for i in range(n):
        for j in range(3):
            f = a + (i + 0.5 + 0.25 * (j % 2)) * (b - a) / n
            if f < b - 0.02:
                m.turned(part, mat, [(0.012, 0.0), (0.0105, 0.0045), (0.0075, 0.005)], (x - deep * 0.3 + j * deep * 0.3, y + 0.0108, Z(f)), (0, 1, 0), around=8)


def bullbar(m):
    """A tube guard ahead of the grille."""
    with m.only(bullbar='true'):
        z = Z(-0.12)
        top = [(-0.55, 0.36, z - 0.02), (-0.55, 0.52, z), (-0.55, 0.86, z), (-0.49, 1.00, z), (-0.38, 1.03, z), (0.38, 1.03, z), (0.49, 1.00, z), (0.55, 0.86, z), (0.55, 0.52, z), (0.55, 0.36, z - 0.02)]
        m.tube('bull bar', 'bar', top, 0.032, around=14, smooth_path=60)
        for s in m.sides():
            m.tube('bull bar', 'bar', [(0.55, 0.76, z), (0.80, 0.76, z - 0.05), (1.06, 0.75, z - 0.27), (1.13, 0.68, z - 0.36), (1.13, 0.52, z - 0.36), (1.05, 0.44, z - 0.27), (0.80, 0.42, z - 0.06), (0.55, 0.42, z)], 0.028, around=12, smooth_path=44)
            m.tube('bull bar', 'black', [(0.42, 0.42, z), (0.42, 0.42, Z(0.25)), (0.42, 0.55, Z(0.55))], 0.028, around=10)
        m.rod('bull bar', 'bar', (-0.55, 0.76, z), (0.55, 0.76, z), 0.024, around=12)
        m.rod('bull bar', 'bar', (-0.55, 0.42, z), (0.55, 0.42, z), 0.028, around=12)


def body():
    m = Model('body')
    with m.on('hood'):
        hood(m)
    bumper(m)
    cab(m)
    doors(m)
    roof(m)
    visor(m)
    fairings(m)
    bullbar(m)
    m.points['hinges'] = {'hood': HINGE, 'door left': DOOR_HINGE, 'door right': (-DOOR_HINGE[0], *DOOR_HINGE[1:])}
    return m
