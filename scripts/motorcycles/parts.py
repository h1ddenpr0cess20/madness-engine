"""What both motorcycles are put together from: wheels and tires, fenders, tanks and seats, bars and what is on them, and lamps."""
import math

import numpy as np

from shop import TAU, along, circle, clamp, ease, frame, lerp, rounded, spark, spline, squircle, track, unit


# ———————————————————————————————————————————————— wheels

def tire_profile(r, w, bead):
    """The outside of a tire `r` high and `2w` wide on a rim of radius `bead`, from the middle of its tread out: [(x, radius)...]."""
    h = r - bead
    return [(0.0, r), (w * 0.22, r - h * 0.008), (w * 0.44, r - h * 0.035), (w * 0.62, r - h * 0.080), (w * 0.78, r - h * 0.155), (w * 0.90, r - h * 0.260), (w * 0.975, r - h * 0.385), (w, r - h * 0.520), (w * 0.985, r - h * 0.650), (w * 0.93, r - h * 0.780), (w * 0.84, r - h * 0.900), (w * 0.74, r - h * 0.985)]


def tire(m, name, at, r, w, bead, around=96):
    """A tire: its tread cut with four wandering grooves and nicked at the shoulders, its sidewall in bands that can be white."""
    y0, z0 = at
    P = tire_profile(r, w, bead)
    out = spline(P, 45)
    xs, rs = [p[0] for p in out], [p[1] for p in out]
    top = lambda x: float(np.interp(abs(x), xs[:26], rs[:26]))
    deep, half = 0.0042, 0.0022

    def ring(points, part, mat, **kw):
        """A strip round the tire: each point (x, radius, how much of the wander it follows, whether the shoulder's nicks cut it)."""
        rows = []
        for i in range(around + 1):
            a = i / around * TAU
            wander = 0.0021 * (1 if (i // 2) % 2 else -1)
            row = []
            for x, rr, k, nick in points:
                rr = rr - (0.0034 if nick and i % 4 == 0 else 0)
                row.append((x + wander * k, y0 + rr * math.cos(a), z0 + rr * math.sin(a)))
            rows.append(row)
        m.grid(part, mat, rows[::-1], outward=False, **kw)
    tread = [0.17 * w, 0.52 * w]
    marks = []
    for s in (-1, 1):
        for g in tread:
            marks.append(s * g)
    marks.sort()
    line = []
    edge = 0.80 * w
    x = -edge
    line.append((x, top(x), 0, True))
    for g in marks:
        line += [((x + g - half) / 2, top((x + g - half) / 2), 0.4, False), (g - half, top(g - half), 1, False), (g - half * 0.7, top(g) - deep, 1, False), (g + half * 0.7, top(g) - deep, 1, False), (g + half, top(g + half), 1, False)]
        x = g + half
    line += [((x + edge) / 2, top((x + edge) / 2), 0.4, False), (edge, top(edge), 0, True)]
    # On down each side to the bead, all of a piece with the tread; then dealt out in bands, the outer two of which can be white.
    h = r - bead
    wall = [(xs[k], rs[k]) for k in range(len(out)) if xs[k] > edge * 1.0001 or k > 26]
    cuts = [r - h * 0.43, r - h * 0.63, r - h * 0.84]
    for c in cuts:
        for k, (p, q) in enumerate(zip(wall, wall[1:])):
            if q[1] < c < p[1]:
                wall.insert(k + 1, (lerp(p[0], q[0], (p[1] - c) / (p[1] - q[1])), c))
                break
    wall.append((wall[-1][0] * 0.90, bead - 0.002))
    side = [(x, rr, 0, False) for x, rr in wall]
    ring([(-x, rr, k, nick) for x, rr, k, nick in side[::-1]] + line + side, name, 'tire', angle=34)

    def band(p):
        q = math.hypot(p[1] - y0, p[2] - z0)
        if abs(p[0]) <= edge or q >= cuts[0] - 1e-4 or q <= cuts[2]:
            return 'tire'
        return 'whitewall outer' if q > cuts[1] else 'whitewall inner'
    m.deal[name, 'tire'] = band


def rim(m, name, at, bead, w, mat='rims', around=72):
    """A drop-center rim: lipped each side, its well between."""
    lip = bead + 0.0085
    prof = [(-w, lip - 0.0015), (-w - 0.0012, lip), (-w + 0.0015, lip + 0.0008), (-w + 0.0036, lip - 0.0020), (-w + 0.0040, bead - 0.001), (-w * 0.66, bead - 0.004), (-w * 0.50, bead - 0.016), (w * 0.50, bead - 0.016), (w * 0.66, bead - 0.004), (w - 0.0040, bead - 0.001), (w - 0.0036, lip - 0.0020), (w - 0.0015, lip + 0.0008), (w + 0.0012, lip), (w, lip - 0.0015),
            (w - 0.0005, bead - 0.004), (w * 0.70, bead - 0.0085), (w * 0.53, bead - 0.0205), (-w * 0.53, bead - 0.0205), (-w * 0.70, bead - 0.0085), (-w + 0.0005, bead - 0.004)]
    m.hoop(name, mat, prof, at=(0, *at), around=around, angle=38)


def hub(m, name, at, half, r=0.026, flange=0.040, mat='rims'):
    y, z = at
    prof = [(r * 0.62, -half), (r, -half), (r * 1.02, -half + 0.006), (r * 0.92, -half + 0.010), (flange, -half + 0.013), (flange + 0.0012, -half + 0.0145), (flange, -half + 0.0175), (r * 0.86, -half + 0.022), (r * 0.74, -half * 0.35)]
    prof += [(q, -x) for q, x in prof[::-1]]
    m.lathe(name, mat, prof, at=(0, y, z), axis='x', around=36, angle=40)


def wheel(m, name, at, r, w, bead, rim_w, half, teeth=None):
    """A wheel in each of its fashions, turned about `at` (y, z): `half` is half its hub's width."""
    y, z = at
    tire(m, name, at, r, w, bead)
    well = bead - 0.0205
    put = lambda x, q, a: (x, y + q * math.cos(a), z + q * math.sin(a))
    with m.only(wheels='spoke'):
        rim(m, name, at, bead, rim_w)
        hub(m, name, at, half)
        # Forty wires, laced over three: half to each flange, half of those leading and half trailing.
        f = half - 0.0155
        for i in range(40):
            a = i / 40 * TAU
            s = 1 if i % 2 else -1
            lead = 1 if (i // 2) % 2 else -1
            foot = put(s * (f + 0.0026 * lead), 0.0365, a + lead * 0.86)
            head = put(s * 0.006, well + 0.002, a)
            m.rod(name, 'chrome', foot, head, 0.0017, around=6, angle=70)
            tip, way = np.array(head), unit(np.array(foot) - head)
            m.rod(name, 'bolt', tip + way * 0.001, tip + way * 0.016, 0.0031, around=6)
            q = np.array(foot)
            m.rod(name, 'bolt', q - np.array([s * lead * 0.001, 0, 0]), q + np.array([s * lead * 0.0022, 0, 0]), 0.0030, around=7)
    with m.only(wheels='starburst'):
        # Claude's burst for spokes: twelve blunt rays cut from the solid, widening to the rim.
        rim(m, name, at, bead, rim_w)
        cut = []
        n = 12
        for i in range(n):
            a0, a1 = i / n * TAU, (i + 1) / n * TAU
            ray = lambda q: lerp(0.0105, 0.0165, (q - 0.05) / (well - 0.05))
            q0, q1 = 0.062, well - 0.010
            edge = lambda q, a, s: (z + q * math.sin(a) + s * ray(q) * math.cos(a), y + q * math.cos(a) - s * ray(q) * math.sin(a))
            line = [edge(q0, a0, 1), edge(q1, a0, 1)] + [(z + q1 * math.sin(a), y + q1 * math.cos(a)) for a in [lerp(a0, a1, t) for t in (0.30, 0.40, 0.50, 0.60, 0.70)]] + [edge(q1, a1, -1), edge(q0, a1, -1)]
            cut.append(rounded(line, [0.006, 0.010, 0, 0, 0, 0, 0, 0.010, 0.006], 5))
        t = min(0.013, rim_w * 0.5)
        m.sheet(name, 'rims', circle(well + 0.003, 96, (z, y)), cut, -t, t, bevel=0.0028, segments=2, angle=30)
        m.lathe(name, 'rims', [(0.030, -half), (0.033, -half + 0.002), (0.034, -t - 0.012), (0.046, -t - 0.004), (0.048, -t + 0.002), (0.048, t - 0.002), (0.046, t + 0.004), (0.034, t + 0.012), (0.033, half - 0.002), (0.030, half)], at=(0, y, z), axis='x', around=40, angle=40)
    with m.only(wheels='mag'):
        # Five broad cast spokes, each forked at the rim.
        rim(m, name, at, bead, rim_w)
        cut = []
        for i in range(5):
            a = (i + 0.5) / 5 * TAU
            wide = math.pi / 5
            arc = lambda q, a0, a1, k: [(z + q * math.sin(lerp(a0, a1, j / k)), y + q * math.cos(lerp(a0, a1, j / k))) for j in range(k + 1)]
            q1 = well - 0.012
            cut.append(rounded(arc(q1, a - wide * 0.62, a + wide * 0.62, 10) + [(z + 0.068 * math.sin(a), y + 0.068 * math.cos(a))], [0.012] + [0] * 9 + [0.012, 0.014], 6))
            b = i / 5 * TAU
            cut.append(rounded(arc(q1, b - wide * 0.17, b + wide * 0.17, 5) + [(z + (0.55 * q1) * math.sin(b), y + (0.55 * q1) * math.cos(b))], [0.006] + [0] * 4 + [0.006, 0.006], 5))
        t = min(0.018, rim_w * 0.62)
        m.sheet(name, 'rims', circle(well + 0.003, 96, (z, y)), cut, -t, t, bevel=0.004, segments=2, angle=30)
        m.lathe(name, 'rims', [(0.028, -half), (0.031, -half + 0.002), (0.034, -t - 0.006), (0.052, -t + 0.002), (0.052, t - 0.002), (0.034, t + 0.006), (0.031, half - 0.002), (0.028, half)], at=(0, y, z), axis='x', around=40, angle=40)
    with m.only(wheels='solid'):
        # A disc, dished, with a step near its edge and a ring of holes.
        rim(m, name, at, bead, rim_w)
        for s in (-1, 1):
            b = min(half - 0.010, rim_w * 0.62)
            m.lathe(name, 'rims', [(0.030, s * half), (0.034, s * (half - 0.003)), (0.040, s * (b + 0.004)), (0.060, s * b), (well * 0.55, s * (b * 0.72)), (well * 0.72, s * (b * 0.66)), (well * 0.75, s * (b * 0.66 - 0.004)), (well * 0.86, s * (b * 0.58 - 0.004)), (well * 0.89, s * (b * 0.58)), (well + 0.003, s * (b * 0.50))], at=(0, y, z), axis='x', around=72, angle=30)
            for i in range(10):
                a = i / 10 * TAU
                m.bolt(name, put(s * (b * 0.62 - 0.0050), well * 0.805, a), (s, 0, 0), 0.0050, 0.0050, kind='cap')


def disc(m, name, at, x, r, thick=0.005, holes=24):
    """A drilled brake disc on its carrier, in the plane x."""
    y, z = at
    drill = []
    for i in range(holes):
        a = i / holes * TAU
        q = lerp(0.80, 0.93, (i % 3) / 2) * r
        drill.append(circle(0.0042, 8, (z + q * math.sin(a), y + q * math.cos(a))))
    slot = []
    for i in range(6):
        a = (i + 0.5) / 6 * TAU
        w = 0.36
        slot.append(rounded([(z + q * math.sin(a + b), y + q * math.cos(a + b)) for q, b in ((0.40 * r, -w * 0.8), (0.68 * r, -w), (0.68 * r, -w * 0.3), (0.68 * r, w * 0.3), (0.68 * r, w), (0.40 * r, w * 0.8))], [0.006, 0.006, 0, 0, 0.006, 0.006], 4))
    m.sheet(name, 'disc', circle(r, 60, (z, y)), drill + slot + [circle(0.024, 24, (z, y))], x - thick / 2, x + thick / 2, bevel=0.0006, segments=1, angle=30)


def caliper(m, part, at, x, r, angle, mat='cover', out=0.016):
    """A four-pot caliper over the edge of a disc (its middle at x, radius r), at `angle` round the axle `at` from straight up toward the rear."""
    y, z = at
    q = r - 0.018
    with m.within(frame((x, y + q * math.cos(angle), z - q * math.sin(angle)), (0, math.cos(angle), -math.sin(angle)), (0, math.sin(angle), math.cos(angle)))):
        for s in (-1, 1):
            m.box(part, mat, (s * (0.0055 + out / 2 + 0.001), 0.000, 0), (out, 0.056, 0.104), bevel=0.0055, segments=3)
            for dz in (-0.026, 0.026):
                m.lathe(part, mat, [(0.0175, 0), (0.0175, 0.0024), (0.0155, 0.0040), (0.0090, 0.0044)], at=(s * (0.0055 + out + 0.0004), -0.001, dz), axis='x', around=24, angle=40) if s > 0 else m.lathe(part, mat, [(0.0175, 0), (0.0175, -0.0024), (0.0155, -0.0040), (0.0090, -0.0044)], at=(s * (0.0055 + out + 0.0004), -0.001, dz), axis='x', around=24, angle=40)
        m.box(part, mat, (0, 0.0305, 0), (0.030, 0.012, 0.066), bevel=0.0035)
        m.bolt(part, (0, 0.036, -0.022), (0, 1, 0), 0.0038)
        m.bolt(part, (0, 0.036, 0.022), (0, 1, 0), 0.0038)


# ———————————————————————————————————————————————— sheet metal

def fender(m, part, mat, axle, r, half, a0, a1, side, crown=0.018, flare=lambda t: 0.0, sheet=0.0024, n=64, inner='black', p=2.6, only_top=False):
    """
    A fender round the axle (y, z): its inside `r` from it, `2 half` wide, from angle a0 to a1 (from straight up, to the rear), its
    sides `side(t)` deep. Returns the paint's (length, depth) and where a point (across, angle, out from the surface) of it is.
    """
    y0, z0 = axle
    m_ = 9

    def profile(t, inset=0.0):
        # Half a section, from the middle of the crown round the shoulder and down the side: (x, radius).
        R, w, d = r + flare(t) + sheet - inset, half - inset, side(t)
        pts = []
        for j in range(m_ + 1):
            q = j / m_ * math.pi / 2
            pts.append((w * math.sin(q) ** (2 / p), R + crown * math.cos(q) ** (2 / p)))
        for j in range(1, 4):
            pts.append((w, R - d * j / 3))
        return pts
    at = lambda x, rr, t: (x, y0 + rr * math.cos(lerp(a0, a1, t)), z0 - rr * math.sin(lerp(a0, a1, t)))
    ts = [i / n for i in range(n + 1)]
    whole = lambda pts: [(-x, q) for x, q in pts[:0:-1]] + pts
    m.grid(part, mat, [[at(x, q, t) for x, q in whole(profile(t))] for t in ts], outward=False, angle=60)
    thin = lambda pts: [*pts[::3][:-1], *pts[-4:-3], pts[-1]]
    m.grid(part, inner, [[at(x, q, t) for x, q in whole(thin(profile(t, sheet)))][::-1] for t in ts], outward=False, angle=60)
    # Its edge is rolled over a wire.
    rows = [whole(profile(t, sheet / 2)) for t in ts]
    path = [at(*rows[i][0], ts[i]) for i in range(n + 1)] + [at(*q, 1.0) for q in rows[-1][1:-1]] + [at(*rows[i][-1], ts[i]) for i in range(n, -1, -1)] + [at(*q, 0.0) for q in rows[0][-2:0:-1]]
    m.tube(part, mat, path, 0.0032, closed=True, around=7, angle=60)
    look = {}

    def uv(q):
        a = math.atan2(z0 - q[2], q[1] - y0)
        if a < a0 - 0.6:
            a += TAU
        t = clamp((a - a0) / (a1 - a0))
        k = round(t * n)
        if k not in look:
            look[k] = along(profile(k / n))
        return t, look[k][0]((abs(q[0]), math.hypot(q[1] - y0, q[2] - z0))) / deep
    deep = max(along(profile(t))[1] for t in ts)
    m.uv[part] = uv
    return (abs(a1 - a0) * (r + crown), deep), at


FINE = 15    # how many points a pod's section has from its middle to its side


def pod(m, part, mat, z0, z1, half, top, low, mid=None, p=2.4, q=2.6, ends=(4, 4), flat=0.5, n=44, cap=True):
    """
    A smooth hollow body along z from z0 (its rear) to z1: at each part of the way t, `half(t)` wide each side, from `low(t)` up to
    `top(t)`, widest at `mid(t)`; `ends` is how blunt its two ends are. A tank, a seat, a bag. Returns its half-section at a z.
    """
    mid = mid or (lambda t: lerp(low(t), top(t), 0.45))

    def section(t):
        s = 2 * t - 1
        k = ends[1] if s > 0 else ends[0]
        e = max(0.0, 1 - abs(s) ** k) ** (1 / k)
        w, a, b, c = half(t) * e, top(t), low(t), mid(t)
        a, b = c + (a - c) * e, c + (b - c) * e
        pts = []
        for j in range(FINE):
            g = j / FINE * math.pi / 2
            x, h = w * math.sin(g) ** (2 / p), c + (a - c) * math.cos(g) ** (2 / p)
            pts.append((x, h))
        for j in range(9):
            g = j / 8 * math.pi / 2
            pts.append((w * (flat + (1 - flat) * math.cos(g) ** (2 / q)), c + (b - c) * math.sin(g) ** (2 / q)))
        pts.append((0.0, b))
        return pts
    # (Closer together where it closes.)
    ts = [0.5 - 0.5 * math.cos(math.pi * lerp(0.012, 0.988, i / n)) for i in range(n + 1)]
    z = lambda t: lerp(z0, z1, t)
    rows = [[(x, h, z(t)) for x, h in section(t)] + [(-x, h, z(t)) for x, h in section(t)[-2:0:-1]] for t in ts]
    m.grid(part, mat, rows, closed=True, caps=cap, angle=50)
    look = {}
    deep = max(along(section(t))[1] for t in ts)

    def uv(p_):
        t = clamp((p_[2] - z0) / (z1 - z0))
        k = round(t * 200)
        if k not in look:
            look[k] = along(section(k / 200))
        return t, look[k][0]((abs(p_[0]), p_[1])) / deep
    m.uv[part] = uv
    return dict(section=section, long=abs(z1 - z0), deep=deep, z=z)


def patch(shape, s, t0, t1, y0, y1, out=0.0016, cols=24, rows=7):
    """Rows of points over the side `s` of a pod between t0 and t1 and heights y0(t) to y1(t), `out` from it: where lettering goes."""
    grid = []
    for j in range(rows):
        row = []
        for i in range(cols):
            t = lerp(t0, t1, i / (cols - 1))
            sec = shape['section'](t)
            y = lerp(y0(t), y1(t), j / (rows - 1))
            side = sorted([(h, x) for x, h in sec if x > 0.35 * max(q[0] for q in sec)])
            row.append([s * (float(np.interp(y, *zip(*side))) + out), y, shape['z'](t)])
        grid.append(row)
    return grid


# ———————————————————————————————————————————————— the bars

GRIP = 0.128


def bars(m, name, clamp_at, half, neck, r=0.0127):
    """
    Handlebars called `name`: `half` the left side of them from the clamp out, as offsets from `clamp_at`, its last two points the grip's
    inner and outer end. With grips, levers, switches, mirrors and cables down to `neck`. Returns where the hand goes and how.
    """
    c = np.array(clamp_at, float)
    left = [c + np.array(p, float) for p in half]
    # Smooth to where the grip starts, then straight.
    a, b = left[-2], left[-1]
    way = unit(b - a)
    side = spline(left[:-1] + [a + way * 0.02], 44)[:-1]
    side = [p for p in side if np.dot(p - a, way) < -0.002] + [a, a + way * (GRIP + 0.012)]
    flip = lambda p: np.array([-p[0], p[1], p[2]])
    with m.only(bars=name):
        m.tube('bars', 'chrome', [flip(p) for p in side[:0:-1]] + side, r, around=16, angle=50)
        for s in (1, -1):
            o = a if s > 0 else flip(a)
            d = way if s > 0 else flip(way)
            # In the grip's own frame: y out along the bar, z ahead (where the fingers and the lever are), x up or down.
            F = frame(o, d, (0, -0.10, 1))
            with m.within(F):
                m.lathe('grips', 'grips', [(0.0175, 0.000), (0.0215, 0.001), (0.0215, 0.004), (0.0165, 0.006)] + [(0.0168 + (0.0014 if i % 2 else 0) + 0.0012 * math.sin(math.pi * i / 25), 0.009 + i * 0.0042) for i in range(26)] + [(0.0170, GRIP - 0.006), (0.0185, GRIP - 0.004), (0.0185, GRIP)], around=22, angle=24)
                m.lathe('grips', 'chrome', [(0.0180, GRIP + 0.0003), (0.0180, GRIP + 0.006), (0.0150, GRIP + 0.010), (0.0080, GRIP + 0.012), (0, GRIP + 0.0122)], around=24, angle=40)
                # The perch: clamp, lever pivot, switches, reservoir on the brake's side.
                m.lathe('controls', 'chrome', [(0.0210, -0.048), (0.0225, -0.046), (0.0225, -0.004), (0.0210, -0.002)], around=24, angle=40)
                m.box('controls', 'chrome', (0, -0.033, 0.030), (0.024, 0.026, 0.034), bevel=0.004, segments=2)
                piv = (0, -0.034, 0.043)
                m.rod('controls', 'chrome', (-0.0135, piv[1], piv[2]), (0.0135, piv[1], piv[2]), 0.0085, around=18, bevel=0.001)
                m.tube('levers', 'chrome', [piv, (0, -0.012, 0.055), (0, 0.030, 0.0555), (0, 0.080, 0.0540), (0, GRIP - 0.018, 0.0580), (0, GRIP - 0.002, 0.0605)], [0.0068, 0.0066, 0.0058, 0.0058, 0.0060, 0.0066], around=12, smooth_path=24, flat=1.25)
                m.lathe('levers', 'chrome', [(0.0, -0.0095), (0.0055, -0.0080), (0.0090, -0.0030), (0.0095, 0.0010), (0.0080, 0.0058), (0.0040, 0.0088), (0, 0.0095)], at=(0, GRIP + 0.002, 0.0610), around=16, angle=70)
            up = F[:3, 0] * (1 if F[1, 0] > 0 else -1)
            box = o - d * 0.030 + up * 0.026
            if s < 0:
                with m.within(frame(box - d * 0.004, up, d)):
                    m.box('controls', 'chrome', (0, 0.006, 0), (0.034, 0.026, 0.052), bevel=0.006, segments=2)
                    m.box('controls', 'cover', (0, 0.0205, 0), (0.030, 0.004, 0.048), bevel=0.0015)
                    for q in (-0.017, 0.017):
                        m.bolt('controls', (0, 0.0222, q), (0, 1, 0), 0.0024, 0.0018, kind='dome')
            down = o - d * 0.026 - up * 0.024
            with m.within(frame(down, -up, d)):
                m.box('controls', 'black', (0, 0.004, 0), (0.022, 0.016, 0.034), bevel=0.003)
                for q in (-0.008, 0.008):
                    m.rod('controls', 'red lamp' if s < 0 and q > 0 else 'bolt', (-0.009, 0.004, q), (-0.0135, 0.004, q), 0.0036, around=12, bevel=0.0008)
            # A line from the lever's root, in along the bar and down to the neck.
            root = o - d * 0.050 + F[:3, 2] * 0.030
            run = [np.array(p) * np.array([s, 1, 1]) for p in side[::-1] if np.linalg.norm(p - a) > 0.145 and np.dot(p - a, way) < 0 and p[0] > 0.058]
            run = [p + np.array([0, -0.004, 0.0235]) for p in run[::4]]
            end = np.array([s * 0.022, neck[1], neck[2]])
            near = run[-1]
            m.tube('cables', 'wire', [root + d * 0.006, root - d * 0.009, root - d * 0.020, *run, np.array([s * 0.047, lerp(near[1], neck[1], 0.35), max(neck[2], near[2]) + 0.012]), end + np.array([s * 0.010, 0.022, 0.022]), end], 0.0036, around=8, smooth_path=60)
            m.rod('cables', 'bolt', root + d * 0.012, root - d * 0.007, 0.0060, around=8)
            with m.only(mirrors='true'):
                # An oval glass on a bent stem, from the perch.
                foot = o - d * 0.034 + up * 0.018
                head = foot + np.array([s * 0.070, 0.165, 0.040])
                m.tube('mirrors', 'chrome', [foot, foot + up * 0.030, foot + np.array([s * 0.012, 0.085, 0.036]), head + np.array([-s * 0.004, -0.030, 0.014]), head + np.array([0, 0, 0.010])], 0.0046, around=10, smooth_path=18)
                m.lathe('mirrors', 'chrome', [(0.0080, 0), (0.0092, 0.003), (0.0092, 0.016), (0.0070, 0.018)], at=tuple(foot + up * 0.0), around=6, angle=20)
                face = unit((-s * 0.16, 0.10, -1))
                with m.within(frame(head + np.array([0, 0, 0.004]), -face, (0, 1, 0))):
                    ell = lambda k, h: [(0.0600 * k * math.cos(i / 36 * TAU), h, 0.0390 * k * math.sin(i / 36 * TAU)) for i in range(36)]
                    m.skin('mirrors', 'chrome', [ell(1.0, -0.0060), ell(1.04, -0.0045), ell(1.05, 0.0), ell(0.98, 0.0080), ell(0.80, 0.0140), ell(0.50, 0.0180), ell(0.02, 0.0197)], angle=60)
                    m.skin('mirrors', 'chrome', [ell(0.955, -0.0040), ell(0.965, -0.0062)], face='in', angle=60)
                    m.raw('mirrors', 'chrome', ell(0.965, -0.0062) + ell(1.0, -0.0060), [(i, (i + 1) % 36, 36 + (i + 1) % 36, 36 + i) for i in range(36)], outward=False)
                    m.raw('mirrors', 'mirror', [(0, -0.0044, 0), *ell(0.958, -0.0044)], [(0, 1 + i, 1 + (i + 1) % 36) for i in range(36)], outward=False)
    mid = a + way * GRIP * 0.52
    return dict(grip=mid, along=way, r=0.0178)


# ———————————————————————————————————————————————— lamps

def lamp(m, part, at, way, r, deep=None, visor=0.0, bulb='bulb', shell='chrome'):
    """A headlamp at `at` looking along `way`: its shell, rim, reflector, bulb and glass."""
    deep = deep or r * 1.25
    with m.within(frame(at, way, (0, 1, 0))):
        hull = [(r * 0.02, -deep * 1.005), (r * 0.10, -deep), (r * 0.34, -deep * 0.96), (r * 0.62, -deep * 0.80), (r * 0.84, -deep * 0.54), (r * 0.95, -deep * 0.26), (r * 0.98, -0.004), (r * 1.02, -0.003), (r * 1.045, 0.001), (r * 1.045, 0.010), (r * 1.02, 0.0135), (r * 0.965, 0.0145), (r * 0.935, 0.0120), (r * 0.93, 0.0060)]
        # (The rim is open: the reflector is what is seen in it.)
        bowl = [(r * 0.925, 0.0074), (r * 0.88, 0.0070 - r * 0.10), (r * 0.70, -r * 0.40), (r * 0.44, -r * 0.62), (r * 0.16, -r * 0.72), (0.0005, -r * 0.73)]
        ring = lambda q, h, k=48: [(q * math.cos(i / k * TAU), h, q * math.sin(i / k * TAU)) for i in range(k)]
        m.skin(part, shell, [ring(q, h) for q, h in hull], angle=40)
        m.lathe(part, bulb, [(0, -r * 0.30), (r * 0.085, -r * 0.33), (r * 0.12, -r * 0.42), (r * 0.10, -r * 0.54), (r * 0.075, -r * 0.70)], around=16, angle=70)
        m.skin(part, 'reflector', [ring(q, h + 0.0062) for q, h in bowl], face='in', angle=80)
        glass = [(r * 0.930, 0.0110), (r * 0.80, 0.0150 + r * 0.050), (r * 0.55, 0.0150 + r * 0.110), (r * 0.28, 0.0150 + r * 0.145), (0.0005, 0.0150 + r * 0.155)]
        m.skin(part, 'lens', [ring(q, h) for q, h in glass], angle=80)
        if visor:
            rows = []
            for j in range(7):
                k = j / 6
                rows.append([((r * 1.052 + 0.004 * k) * math.sin(q), 0.004 + visor * k * math.cos(q * 0.80) ** 0.9, (r * 1.052 + 0.004 * k - 0.010 * k * k) * math.cos(q)) for q in [lerp(-1.35, 1.35, i / 24) for i in range(25)]])
            thin = [[(x * 0.984, h, z * 0.984) for x, h, z in row] for row in rows]
            m.grid(part, shell, rows + thin[::-1] + [rows[0]], angle=50)


def blinker(m, part, at, way, r=0.024, lamp_='amber lamp'):
    """A bullet turn signal looking along `way`."""
    with m.within(frame(at, way, (0, 1, 0))):
        m.lathe(part, 'chrome', [(0, -r * 1.9), (r * 0.40, -r * 1.75), (r * 0.72, -r * 1.25), (r * 0.94, -r * 0.55), (r, 0), (r * 1.06, 0.001), (r * 1.06, 0.006), (r * 0.95, 0.0072)], around=28, angle=40)
        m.lathe(part, lamp_, [(r * 0.93, 0.004), (r * 0.93, 0.0082), (r * 0.80, 0.0135), (r * 0.45, 0.0175), (0, 0.0188)], around=28, angle=60)


def plate(m, part, at, tilt, hood=True):
    """A license plate: its bracket, its frame, and a light over it. Returns where what is on it goes: its corners, foot to head as read."""
    F = frame(at, (0, math.cos(tilt), math.sin(tilt)), (0, -math.sin(tilt), math.cos(tilt)))
    w, h = 0.089, 0.051
    with m.within(F):
        shape = [(x, y) for x, y in rounded([(-w, -h), (w, -h), (w, h), (-w, h)], 0.008, 4)]
        n = len(shape)
        solid = lambda k, z0, z1: ([(x * k, y * k, z0) for x, y in shape] + [(x * k, y * k, z1) for x, y in shape], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
        m.raw(part, 'plate', *solid(1.0, -0.0014, 0.0004), angle=30)
        m.raw(part, 'black', *solid(0.97, 0.0004, 0.004), angle=30)
        path = [(x * 1.004, y * 1.004, -0.0012) for x, y in shape]
        m.tube(part, 'chrome', path, 0.0030, closed=True, around=8, angle=60)
        for x in (-0.062, 0.062):
            m.bolt(part, (x, h - 0.010, -0.0014), (0, 0, -1), 0.0030, 0.0024, kind='dome')
    corner = lambda x, y: [float(v) for v in (F @ np.array([x, y, -0.0030, 1]))[:3]]
    return [[corner(lerp(0.074, -0.074, i / 6), lerp(-0.030, 0.022, j / 2)) for i in range(7)] for j in range(3)]
