"""A city bus, built as the cars are (car.py): one solid, its panels cut from its skin; doors on the right, seats and poles behind the glass."""
import math

import numpy as np

from car import E, G, HALF, Car, Skin, clean, line, on, soft_max
from shapes import table
from shop import TAU, circle, finer, flat, frame, rounded

L, FRONT, REAR, TIRE, WIDE, TOP = 11.9, 2.72, 8.70, 0.510, 1.275, 3.06
SILL, BELT, HEAD = 0.34, 1.36, 2.50


class Bus(Car):
    def __init__(self):
        self.name, self.L = 'bus', L
        self.s = dict(tire=TIRE, front=FRONT, rear=REAR)
        self.y0, self.ax, self.bx = 1.60, 1.25, L - 1.25
        from shop import Chart
        self.SEC = Chart(lambda f, a: self.cast_section(f, a, self.low, self.y0), 1)
        self.NOSE = Chart(lambda t, y: self.cast_end(t, y, self.ax, -1), 1)
        self.TAIL = Chart(lambda t, y: self.cast_end(t, y, self.bx, 1), -1)

    def low(self, p):
        x, y, f = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        w = WIDE - 0.045 * np.clip((y - 1.3) / 1.7, 0, 1) ** 2 - 0.02 * np.clip((0.9 - y) / 0.6, 0, 1) ** 2
        # Two creases along it, that die out before the corners.
        run = np.clip((f - 0.70) / 0.35, 0, 1) * np.clip((L - 0.50 - f) / 0.35, 0, 1)
        w = w - 0.007 * run * (np.exp(-((y - 1.12) / 0.012) ** 2) + np.exp(-((y - 0.74) / 0.012) ** 2))
        out = soft_max(x - w, y - (TOP - 0.05 * (x / 1.2) ** 2), 0.40)
        r = x / WIDE
        nose = 0.03 + 0.10 * r ** 2 + 0.13 * r ** 7 + 0.20 * np.clip((y - 1.2) / 1.9, 0, 1) ** 1.5 + 0.03 * np.clip((0.7 - y) / 0.4, 0, 1)
        out = soft_max(out, nose - f, 0.20)
        tail = 0.03 + 0.05 * r ** 2 + 0.09 * r ** 8 + 0.10 * np.clip((y - 1.6) / 1.5, 0, 1) ** 2
        return soft_max(out, f - (L - tail), 0.16)

    def edge(self, x, front=True):
        """Where the roof has turned half way down to the front (or the back), x out."""
        f = np.linspace(0.05, 1.2, 240) if front else np.linspace(L - 1.0, L - 0.03, 240)
        p = self.cast(np.stack([np.full_like(f, x), np.full_like(f, self.y0), f], 1), np.tile([0.0, 1.0, 0.0], (len(f), 1)), self.low)
        g = np.gradient(p[:, 1], f)
        inside = p[:, 1] > self.y0 + 0.8
        k = np.nonzero(inside & np.roll(inside, 1) & (g < 0.8))[0][0] if front else np.nonzero(inside & (-g > 0.8))[0][0]
        return float(f[k])


def bus():
    c, m = Bus(), Skin('bus')
    mid, top = (lambda t, y: t < 1e-4), (lambda f, a: a > HALF - 1e-4)
    ra, F0, F1 = 0.575, 0.62, L - 0.42
    S, N, T = c.sec, c.nos, c.tai
    side = lambda pts, step=0.06, closed=False: [S(c.side(f, y)) for f, y in finer(pts, step, closed)]
    ahead = lambda pts, step=0.05, closed=True: [N(c.ahead(max(x, 0), y)) for x, y in finer(pts, step, closed)]
    behind = lambda pts, step=0.05, closed=True: [T(c.behind(max(x, 0), y)) for x, y in finer(pts, step, closed)]
    ang = lambda y: math.degrees(math.asin((y - TIRE) / ra))
    arch = lambda at, a0, a1, r=ra, n=30: [S(c.side(at - r * math.cos(math.radians(q)), TIRE + r * math.sin(math.radians(q)))) for q in np.linspace(a0, a1, n)]

    # ———————————————————————————————————————————— the roof's edge, front and back, shared by what meets there
    def rim(front):
        x = np.linspace(0, 0.98, 18)
        pts = [c.above(c.edge(v, front), v) for v in x]
        f = F0 if front else F1
        a, b = pts[-1], c.side(f, HEAD - 0.02)
        for t in np.linspace(0, 1, 9)[1:-1]:
            ff = a[2] + (b[2] - a[2]) * t
            # Round the shoulder: between straight up and straight out.
            q = math.atan2(a[1] - c.y0, a[0]) * (1 - t) + math.atan2(b[1] - c.y0, b[0]) * t
            pts.append(c.cast(np.array([[0.0, c.y0, ff]]), np.array([[math.cos(q), math.sin(q), 0.0]]), c.low)[0])
        return pts + [b]
    rf, rb = rim(True), rim(False)
    down = lambda f, a, b, n=16: [c.side(f, y) for y in np.linspace(a, b, n)]

    # ———————————————————————————————————————————— the sides
    seams = [F0, FRONT - ra - 0.05, 4.15, 5.55, 6.95, REAR - ra - 0.05, 10.0, F1]
    for s in m.sides():
        right = s < 0
        doors = [(0.70, 1.92), (5.62, 6.86)] if right else []
        bays = [(0.74, 1.90), (2.06, 3.40), (3.50, 4.72), (4.82, 5.52 if right else 6.0), *([] if right else [(6.10, 7.25)]), (6.98 if right else 7.35, 8.30), (8.40, 9.45), (9.55, 10.6)]
        if right:
            bays = bays[1:]
        W = [side(rounded([(a, BELT + 0.06), (a, HEAD - 0.06), (b, HEAD - 0.06), (b, BELT + 0.06)], 0.07, 5), 0.08, True) for a, b in bays]
        D = [side(rounded([(a, SILL + 0.02), (a, HEAD + 0.02), (b, HEAD + 0.02), (b, SILL + 0.02)], 0.04, 4), 0.07, True) for a, b in doors]
        # Over the belt, and the roof to its middle.
        roof = [(rf[0][2], HALF)] + [S(p) for p in rf[1:]] + [S(p) for p in down(F0, HEAD - 0.06, BELT, 18)]
        base = [(F0, BELT)]
        for a, b in doors:
            # A door stands down through the belt: the panel over it stops at its sides.
            base += [(a - 0.012, BELT), (a - 0.012, HEAD + 0.035), (b + 0.012, HEAD + 0.035), (b + 0.012, BELT)]
        base.append((F1, BELT))
        roof += side(base[1:], 0.07)[0:] + [S(p) for p in down(F1, BELT, HEAD - 0.06, 18)][1:] + [S(p) for p in rb[::-1][:-1]] + [(rb[0][2], HALF)]
        if right:
            # (The first door is hard by the front: what is between is the front's.)
            roof = [(rf[0][2], HALF)] + [S(p) for p in rf[1:]] + side([(F0, HEAD - 0.03), (F0, HEAD + 0.035), (1.932, HEAD + 0.035), (1.932, BELT), (5.608, BELT), (5.608, HEAD + 0.035), (6.872, HEAD + 0.035), (6.872, BELT), (F1, BELT)], 0.07)[2:] + [S(p) for p in down(F1, BELT, HEAD - 0.06, 18)][1:] + [S(p) for p in rb[::-1][:-1]] + [(rb[0][2], HALF)]
        m.panel('sides', 'body', c.SEC, clean(roof), [clean(w) for w in W], step=0.10, gap=0.001, edge=0.002, hem=0.02, hole_hem=0.03, inner='lining', thick=0.05, seam=top)
        for i, w in enumerate(W):
            # (Each by its own name, so one can be broken and its neighbor not.)
            m.panel(f'window {i}{"r" if right else "l"}', 'glass', c.SEC, clean(w), step=0.14, hem=0, lift=-0.012)
            m.ribbon('window seals', 'rubber', c.SEC, clean(w), 0.030, 0.006, closed=True, step=0.09, lift=-0.001)
        for a, b in bays:
            m.ribbon('window bars', 'alloy', c.SEC, side([(a + 0.02, HEAD - 0.36), (b - 0.02, HEAD - 0.36)], 0.12), 0.026, 0.008, step=0.12, lift=-0.008)
        # Under it: panels that come off, each on its own fasteners, cut round the wheels.
        for a, b in zip(seams, seams[1:]):
            for d0, d1 in doors:
                if a < (d0 + d1) / 2 < b:
                    a, b = (a, a) if d0 - a < 0.12 else (a, d0 - 0.012), 0
                    break
            if b == 0:
                rest = [(d1 + 0.012, next(q for q in seams if q > d1 + 0.01))]
                a = None
            else:
                rest = [(a, b)]
            for p, q in rest:
                if q - p < 0.12:
                    continue
                wheel = next((w for w in (FRONT, REAR) if p < w < q or abs(w - p) < 0.9 and p < w), None)
                pts = side([(p, SILL)], 1) + side([(p, SILL), (p, BELT - 0.004), (q, BELT - 0.004), (q, SILL)], 0.07)
                if wheel and p < wheel < q:
                    pts = pts + side([(q, SILL), (wheel + ra * math.cos(math.radians(ang(SILL))), SILL)], 0.07)[1:-1] + arch(wheel, 180 - ang(SILL), ang(SILL)) + side([(wheel - ra * math.cos(math.radians(ang(SILL))), SILL), (p, SILL)], 0.07)[1:-1]
                else:
                    pts = pts + side([(q, SILL), (p, SILL)], 0.07)[1:-1]
                m.panel('skirts', 'body', c.SEC, clean(pts), step=0.08, gap=G, edge=E, hem=0.02, inner='black', thick=0.02)
                for f in np.linspace(p + 0.10, q - 0.10, max(2, int((q - p) / 0.42))):
                    for y in (BELT - 0.05,):
                        P, n = on(c.SEC, *S(c.side(f, y)), 0.0)
                        m.dome('rivets', 'alloy', P, n, 0.009)
        for a, b in doors:
            leaf(m, c, side, S, a, b)
        for at in (FRONT, REAR):
            m.ribbon('arch lips', 'rubber', c.SEC, arch(at, ang(SILL) + 1, 179 - ang(SILL), ra + 0.018), 0.05, 0.018, step=0.07)
            rows = [[(x, TIRE + (ra + 0.01) * math.sin(q), c.Z(at) + (ra + 0.01) * math.cos(q)) for q in np.linspace(-0.3, math.pi + 0.3, 24)] for x in (0.62, 1.24)]
            m.grid('wheel wells', 'black', rows, outward=False, angle=60)
            m.panel('wheel wells', 'black', flat('x', 0.62, 1), circle(ra + 0.01, 30, (c.Z(at), TIRE)), step=0.4, hem=0)
        for y, w in ((BELT + 0.012, 0.03), (SILL + 0.09, 0.05)):
            stretches = [(F0 + 0.02, F1 - 0.02)] if not right and y > 1 else [(1.95, 5.59), (6.89, F1 - 0.02)] if y > 1 else [(3.34, 5.58), (6.9, 8.08), (9.32, F1 - 0.05)] if right else [(3.34, 8.08), (9.32, F1 - 0.05)]
            for a, b in stretches:
                m.ribbon('rub rails', 'rubber', c.SEC, side([(a, y), (b, y)], 0.15), w, 0.012, step=0.15)
        for f in (0.68, 4.2, 7.0, 10.9):
            if not (right and f < 1):
                p, n = on(c.SEC, *S(c.side(f, HEAD + 0.12)), 0.0)
                with m.within(frame(p, n, (0, 1, 0))):
                    m.lathe('side markers', 'marker lamp', [(0.03, 0.0), (0.03, 0.012), (0.02, 0.02), (0.0, 0.022)], around=16, squash=(1.6, 0.7), angle=70)
        front(m, c, ahead, N, rf, down, mid, right)
        back(m, c, behind, T, rb, down, mid)
        mirror(m, c, right)

    # ———————————————————————————————————————————— on the roof
    for f, w, d in ((4.0, 1.50, 2.1), (8.9, 1.62, 2.5)):
        pod(m, c, f, w, d)
    for f in (2.3, 6.45):
        m.box('hatches', 'body', (0, TOP + 0.012, c.Z(f)), (0.72, 0.045, 0.62), 0.016)
        m.box('hatches', 'black', (0, TOP + 0.042, c.Z(f)), (0.16, 0.02, 0.05), 0.006)
    inside(m, c)
    m.box('frame', 'black', (0, 0.35, 0), (1.9, 0.10, L - 1.3), 0.01)
    for f in (FRONT, REAR):
        m.rod('axles', 'cast', (-0.85, TIRE, c.Z(f)), (0.85, TIRE, c.Z(f)), 0.07, around=16)
    m.points['front'], m.points['rear'] = [1.02, TIRE, c.Z(FRONT)], [0.93, TIRE, c.Z(REAR)]
    m.points.update(length=L, width=2 * WIDE, height=3.3, radius=TIRE, name='bus')
    return m


def leaf(m, c, side, S, a, b):
    """A pair of door leaves, folded shut: a frame, tall panes, and rubber where they meet."""
    half = (a + b) / 2
    for p, q in ((a, half), (half, b)):
        out = side(rounded([(p, SILL + 0.02), (p, HEAD + 0.02), (q, HEAD + 0.02), (q, SILL + 0.02)], 0.03, 4), 0.07, True)
        panes = [side(rounded([(p + 0.07, y0), (p + 0.07, y1), (q - 0.07, y1), (q - 0.07, y0)], 0.05, 5), 0.07, True) for y0, y1 in ((0.52, 1.24), (1.34, HEAD - 0.07))]
        m.panel('doors', 'body', c.SEC, clean(out), [clean(x) for x in panes], step=0.09, gap=0.004, edge=0.004, hem=0.035, hole_hem=0.02, lift=-0.022, inner='black', thick=0.03)
        for i, x in enumerate(panes):
            m.panel(f'door glass {p:.1f} {i}', 'glass', c.SEC, clean(x), step=0.12, hem=0, lift=-0.032)
            m.ribbon('door seals', 'rubber', c.SEC, clean(x), 0.024, 0.006, closed=True, step=0.08, lift=-0.022)
    m.ribbon('door seals', 'rubber', c.SEC, side([(half, SILL + 0.04), (half, HEAD)], 0.1), 0.045, 0.010, step=0.1, lift=-0.02)
    m.box('steps', 'black', (1.12, SILL + 0.03, c.Z((a + b) / 2)), (0.34, 0.04, b - a), 0.006)


def front(m, c, ahead, N, rf, down, mid, right):
    F0 = 0.62
    y0 = 0.30
    out = [N(p) for p in rf] + [N(p) for p in down(F0, HEAD - 0.06, y0, 26)] + [N(c.ahead(x, y0)) for x in np.linspace(1.0, 0, 14)]
    ws = rounded([(0, 2.44), (1.03, 2.41), (1.10, 1.30), (0, 1.22)], [0, 0.12, 0.12, 0], 6)
    sign = rounded([(0, 2.83), (0.78, 2.81), (0.84, 2.53), (0, 2.54)], [0, 0.05, 0.05, 0], 5)
    WS, SG = ahead(ws, 0.05, False), ahead(sign, 0.05, False)
    lamp = rounded([(0.70, 0.94), (1.08, 0.99), (1.10, 0.76), (0.70, 0.73)], 0.045, 5)
    LAMP = ahead(lamp, 0.04)
    cut = clean(out + WS[::-1] + SG[::-1])
    m.panel('front', 'body', c.NOSE, cut, [clean(LAMP)], step=0.075, gap=G, edge=E, hem=0.03, hole_hem=0.03, inner='lining', thick=0.03, seam=mid)
    m.panel('windshield', 'glass', c.NOSE, clean(WS), step=0.09, gap=0.003, edge=0.001, hem=0, lift=-0.006, seam=mid)
    m.ribbon('windshield seal', 'rubber', c.NOSE, WS[1:-1], 0.045, 0.008, step=0.06, lift=-0.002)
    m.ribbon('windshield post', 'rubber', c.NOSE, ahead([(0.0, 2.44), (0.0, 1.22)], 0.06, False), 0.045, 0.008, step=0.06, lift=-0.002)
    m.panel('sign', 'black gloss', c.NOSE, clean(SG), step=0.09, gap=0.003, edge=0.001, hem=0, lift=-0.012, seam=mid)
    m.ribbon('sign seal', 'rubber', c.NOSE, SG[1:-1], 0.026, 0.006, step=0.06)
    # Its last run, in little lamps gone out: a grid with a few letters' worth of dots.
    for i in range(26):
        for j in range(7):
            if (i * 7 + j * 5 + i * j) % 11 < 5 and i % 6 != 5:
                p, n = on(c.NOSE, *N(c.ahead(0.03 + i * 0.027, 2.60 + j * 0.028)), -0.011)
                m.dome('sign lamps', 'marker lamp', p, n, 0.008, 0.003)
    m.panel('headlamp well', 'lamp dark', c.NOSE, clean(LAMP), step=0.05, lift=-0.05, hem=0)
    m.panel('headlamp lens', 'lens', c.NOSE, clean(LAMP), step=0.05, gap=0.003, edge=0.002, hem=0.01)
    for x, mat in ((0.79, 'low beam'), (0.92, 'high beam')):
        p, _ = on(c.NOSE, *N(c.ahead(x, 0.855)), -0.048)
        m.turned('headlamp', 'chrome', [(0.048, -0.02), (0.060, 0.012), (0.063, 0.02), (0.055, 0.021), (0.052, 0.005)], p, (0.05, 0, 1), around=30)
        m.turned('headlamp', mat, [(0.050, 0.0), (0.048, 0.012), (0.035, 0.026), (0.0, 0.034)], p, (0.05, 0, 1), around=30, angle=80)
    p, n = on(c.NOSE, *N(c.ahead(1.03, 0.865)), -0.03)
    m.turned('turn lamps', 'turn lamp', [(0.042, 0.0), (0.042, 0.010), (0.028, 0.02), (0.0, 0.022)], p, n, around=24, angle=70)
    # The bumper, thick, in three steps, and the rack for bicycles folded up on it.
    for y, w, hi in ((0.42, 0.16, 0.055), (0.55, 0.05, 0.035)):
        bline = [N(c.ahead(x, y)) for x in np.linspace(0, 1.12, 20)] + [N(c.side(f, y)) for f in np.linspace(c.ahead(1.19, y)[2], F0 + 0.02, 6)]
        m.ribbon('bumper', 'black', c.NOSE, bline, w, hi, step=0.07)
    P = lambda x, y, k: on(c.NOSE, *N(c.ahead(x, y)), k)[0]
    for y in (0.62, 1.04):
        m.tube('bike rack', 'alloy', [P(0, y, 0.12), P(0.35, y, 0.12), P(0.62, y, 0.115)], 0.014, around=10, smooth_path=12)
    for x in (0.30, 0.60):
        m.tube('bike rack', 'alloy', [P(x, 0.55, 0.05), P(x, 0.64, 0.12), P(x, 0.9, 0.125), P(x, 1.05, 0.12)], 0.012, around=10, smooth_path=14)
    # The wipers.
    for k in ((0.12, 0.98),):
        m.turned('wipers', 'black', [(0.028, -0.02), (0.028, 0.02), (0.016, 0.03)], P(k[0], 1.18, 0), (0, 0, 1), around=14)
        m.tube('wipers', 'black', [P(k[0], 1.18, 0.02), P(0.35, 1.42, 0.035), P(0.52, 1.62, 0.02)], 0.009, around=8, smooth_path=12)
        m.tube('wipers', 'black', [P(0.28 + 0.52 * t, 1.30 + 0.68 * t, 0.012) for t in np.linspace(0, 1, 14)], 0.007, around=6)
    for x in (0.0, 0.28):
        p, n = on(c.NOSE, *N(c.ahead(x + 1e-4, 2.90)), 0.0)
        m.turned('roof lamps', 'marker lamp', [(0.030, 0.0), (0.030, 0.012), (0.018, 0.022), (0.0, 0.024)], p, n, around=16, angle=70)


def mirror(m, c, right):
    """Mirrors like ears, hung ahead of the front corners."""
    p = c.out(np.array([c.ahead(1.02, 2.50)]))[0]
    m.tube('mirror arms', 'black', [p - (0, 0, 0.03), p + (0.06, 0.05, 0.14), p + (0.20, 0.04, 0.30), p + (0.27, -0.10, 0.33)], [0.024, 0.022, 0.02, 0.02], around=12, smooth_path=16)
    at = p + (0.27, -0.33, 0.32)
    rows = []
    for t, k in ((0.0, 0.93), (0.012, 1.0), (0.05, 0.99), (0.09, 0.85), (0.115, 0.55), (0.12, 0.05)):
        rows.append([(at[0] + 0.105 * k * math.copysign(abs(math.cos(a)) ** 0.55, math.cos(a)), at[1] + 0.215 * k * math.copysign(abs(math.sin(a)) ** 0.55, math.sin(a)), at[2] + t) for a in np.linspace(0, TAU, 33)[:-1]])
    m.grid('mirrors', 'black gloss', rows, closed=True, outward=True, angle=60)
    m.raw('mirrors', 'black', rows[0], [tuple(range(32))], outward=False)
    for lo, hi in ((-0.18, 0.04), (0.06, 0.18)):
        m.box('mirror glass', 'mirror', (at[0], at[1] + (lo + hi) / 2, at[2] - 0.003), (0.165, hi - lo, 0.006), 0.002)


def back(m, c, behind, T, rb, down, mid):
    F1 = L - 0.42
    y0 = 0.36
    out = [T(p) for p in rb] + [T(p) for p in down(F1, HEAD - 0.06, y0, 24)] + [T(c.behind(x, y0)) for x in np.linspace(1.05, 0, 12)]
    vent = rounded([(0, 1.46), (0.86, 1.46), (0.86, 0.72), (0, 0.72)], [0, 0.05, 0.05, 0], 5)
    glass = rounded([(0, 2.46), (0.84, 2.44), (0.88, 1.80), (0, 1.78)], [0, 0.10, 0.10, 0], 5)
    V, W = behind(vent, 0.06, False), behind(glass, 0.06, False)
    lamps = [(1.045, y) for y in (0.80, 1.00, 1.20, 2.44)]
    m.panel('back', 'body', c.TAIL, clean(out + V[::-1] + W[::-1]), step=0.085, gap=G, edge=E, hem=0.03, inner='lining', thick=0.03, seam=mid)
    m.panel('back glass', 'glass', c.TAIL, clean(W), step=0.1, gap=0.003, edge=0.001, hem=0, lift=-0.008, seam=mid)
    m.ribbon('back seal', 'rubber', c.TAIL, W[1:-1], 0.035, 0.008, step=0.06)
    m.panel('engine well', 'black', c.TAIL, clean(V), step=0.12, lift=-0.06, hem=0)
    for i in range(17):
        y = 0.75 + i * 0.042
        m.ribbon('engine louvers', 'black gloss', c.TAIL, behind([(0.0, y), (0.845, y)], 0.1, False), 0.030, 0.014, step=0.1, lift=-0.018)
    m.ribbon('engine door', 'alloy', c.TAIL, V[1:-1], 0.02, 0.006, step=0.06)
    for i, (x, y) in enumerate(lamps):
        p, n = on(c.TAIL, *T(c.behind(x, y)), 0.0)
        mat = ('tail lamp', 'turn lamp', 'reverse lamp', 'tail lamp')[i]
        m.turned('lamp rims', 'rubber', [(0.082, -0.004), (0.082, 0.010), (0.072, 0.015), (0.070, 0.004)], p, n, around=30)
        m.turned('lamps', mat, [(0.071, 0.002), (0.069, 0.014), (0.045, 0.024), (0.0, 0.027)], p, n, around=30, angle=70)
    bl = [T(c.behind(x, 0.44)) for x in np.linspace(0, 1.12, 18)] + [T(c.side(f, 0.44)) for f in np.linspace(c.behind(1.18, 0.44)[2], F1 - 0.02, 5)]
    m.ribbon('back bumper', 'black', c.TAIL, bl, 0.17, 0.06, step=0.07)
    p, n = on(c.TAIL, 1e-4, 0.63, 0.004)
    m.box('plate', 'black', (0, 0.63, p[2] - 0.004), (0.335, 0.18, 0.012), 0.004)
    m.box('plate', 'plate', (0, 0.63, p[2] - 0.011), (0.305, 0.152, 0.004), 0.0015)
    for i, w in enumerate((0.03, 0.03, 0.012, 0.028, 0.03, 0.022, 0.03)):
        m.box('plate', 'plate ink', (0.12 - i * 0.04, 0.625, p[2] - 0.0135), (w * 0.8, 0.066, 0.002))


def pod(m, c, f, w, d):
    y = TOP - 0.03
    m.box('roof units', 'body', (0, y + 0.13, c.Z(f)), (w, 0.24, d), 0.07)
    for sx in (-0.26, 0.26):
        for sz in (-0.28, 0.28):
            at = (sx * w, y + 0.25, c.Z(f) + sz * d)
            m.turned('roof fans', 'black', [(0.205, -0.01), (0.205, 0.022), (0.185, 0.026), (0.18, 0.004), (0.0, 0.004)], at, (0, 1, 0), around=30)
            for i in range(5):
                m.rod('roof fans', 'alloy', (at[0] - 0.19 * math.cos(math.asin((i - 2) / 2.6)), at[1] + 0.026, at[2] + (i - 2) * 0.072), (at[0] + 0.19 * math.cos(math.asin((i - 2) / 2.6)), at[1] + 0.026, at[2] + (i - 2) * 0.072), 0.004, around=6)
    for i in range(14):
        for s in (1, -1):
            m.box('roof louvers', 'black', (s * (w / 2 + 0.001), y + 0.13, c.Z(f) - d / 2 + 0.16 + i * (d - 0.32) / 13), (0.012, 0.13, 0.03), 0.003)


def inside(m, c):
    """Floor, seats in pairs either side of the aisle, poles and straps, and where the driver sat."""
    fy = 0.42
    # (Narrow between the wheels, whole everywhere else.)
    for a, b, w in ((0.45, FRONT - 0.63, 2.38), (FRONT - 0.63, FRONT + 0.63, 1.17), (FRONT + 0.63, REAR - 0.63, 2.42), (REAR - 0.63, REAR + 0.63, 1.17), (REAR + 0.63, L - 0.45, 2.40)):
        m.box('floor', 'floor mat', (0, fy - 0.02, c.Z((a + b) / 2)), (w, 0.04, b - a), 0.004)
    for a, b, w in ((8.45, REAR + 0.63, 1.17), (REAR + 0.63, 11.35, 2.40)):
        m.box('floor', 'floor mat', (0, fy + 0.16, c.Z((a + b) / 2)), (w, 0.32, b - a), 0.01)
    for s in m.sides():
        for at in (FRONT, REAR):
            # (A shell: the wheel is in it.)
            m.box('wheel boxes', 'lining', (0.60, fy + 0.35, c.Z(at)), (0.03, 0.70, 1.26), 0.01)
            m.box('wheel boxes', 'lining', (0.91, fy + 0.69, c.Z(at)), (0.62, 0.03, 1.26), 0.01)
            for q in (-0.62, 0.62):
                m.box('wheel boxes', 'lining', (0.91, fy + 0.35, c.Z(at) + q), (0.62, 0.70, 0.03), 0.01)
        for f in ([3.75, 4.55, 5.35] + ([] if s < 0 else [6.15]) + [7.25, 8.05, 8.85, 9.75, 10.55]):
            up = fy + (0.32 if f > 8.6 else 0.30 if f == 8.05 else 0)
            for x in (0.60, 1.03):
                chair(m, c, x, up, f)
            m.tube('grab rails', 'yellow', [(0.42, up + 0.92, c.Z(f + 0.23)), (0.42, up + 1.02, c.Z(f + 0.25)), (0.80, up + 1.03, c.Z(f + 0.26)), (1.18, up + 1.02, c.Z(f + 0.25)), (1.18, up + 0.92, c.Z(f + 0.23))], 0.014, around=8, smooth_path=16)
        m.tube('grab rails', 'yellow', [(0.42, 2.16, c.Z(2.3)), (0.42, 2.16, c.Z(10.7))], 0.016, around=10)
        for f in (2.3, 4.15, 5.55, 6.95, 8.4, 10.2):
            m.rod('grab rails', 'yellow', (0.42, fy, c.Z(f)), (0.42, 2.72, c.Z(f)), 0.016, around=10)
        for i in range(12):
            f = 2.7 + i * 0.62
            m.tube('straps', 'black', [(0.42, 2.16, c.Z(f)), (0.42, 1.97, c.Z(f))], 0.008, around=6)
            m.tube('straps', 'black', [(0.42, 1.97, c.Z(f)), (0.42, 1.90, c.Z(f) + 0.055), (0.42, 1.85, c.Z(f) + 0.05), (0.42, 1.85, c.Z(f) - 0.05), (0.42, 1.90, c.Z(f) - 0.055), (0.42, 1.97, c.Z(f))], 0.009, around=6)
        m.box('lights inside', 'headliner', (0.78, 2.70, 0), (0.34, 0.05, L - 2.2), 0.02)
    # The driver's place, on the left, with the farebox by the door.
    m.box('dash', 'dash dark', (0.0, 0.98, c.Z(0.72)), (2.1, 0.42, 0.42), 0.06)
    m.box('dash', 'dash dark', (0.62, 1.22, c.Z(0.86)), (0.80, 0.12, 0.30), 0.04)
    at, way = np.array([0.62, 1.20, c.Z(1.16)]), np.array([0, 0.88, -0.5])
    with m.within(frame(at, way)):
        m.tube('steering wheel', 'black', [(0.235 * math.cos(q), 0.0, 0.235 * math.sin(q)) for q in np.linspace(0, TAU, 41)], 0.016, around=10)
        m.lathe('steering wheel', 'dash dark', [(0.0, 0.01), (0.06, 0.008), (0.05, -0.05), (0.035, -0.4)], around=20, angle=50)
        for q in (0.2, math.pi - 0.2, -HALF):
            m.tube('steering wheel', 'dash dark', [(0.05 * math.cos(q), -0.005, 0.05 * math.sin(q)), (0.23 * math.cos(q), 0, 0.23 * math.sin(q))], 0.014, around=8, flat=0.5)
    m.box('driver seat', 'lining dark', (0.62, 0.92, c.Z(1.62)), (0.50, 0.13, 0.48), 0.05)
    m.box('driver seat', 'lining dark', (0.62, 1.32, c.Z(1.90)), (0.48, 0.72, 0.12), 0.05)
    m.turned('driver seat', 'black', [(0.16, 0), (0.12, 0.05), (0.07, 0.08), (0.07, 0.44)], (0.62, fy, c.Z(1.62)), (0, 1, 0), around=20)
    m.box('screen', 'lining dark', (0.66, 0.92, c.Z(2.13)), (1.02, 1.0, 0.03), 0.01)
    m.box('screen glass', 'glass', (0.66, 1.78, c.Z(2.13)), (1.0, 0.7, 0.012), 0.003)
    m.box('farebox', 'alloy', (-0.42, 0.90, c.Z(1.02)), (0.26, 0.92, 0.26), 0.02)


def chair(m, c, x, y, f):
    """One molded seat: a shell with a pad on it, on a leg to the wall."""
    z = c.Z(f)
    rows = []
    for t in np.linspace(0, 1, 15):
        # From the front of the seat, back, and up the back of it.
        if t < 0.42:
            q = t / 0.42
            p, thick = (0.44 - 0.012 * math.sin(q * math.pi), 0.23 - 0.43 * q), 0.0
        else:
            q = (t - 0.42) / 0.58
            p = (0.44 + 0.02 * q + 0.56 * q ** 1.15, -0.20 - 0.10 * math.sin(q * HALF))
        w = 0.205 * (1 - 0.18 * max(0, (t - 0.8) / 0.2) ** 2 - 0.12 * max(0, (0.1 - t) / 0.1) ** 2)
        rows.append([(x + w * u, y + p[0] + 0.022 * abs(u) ** 3 * (1 if t < 0.45 else 0.2), z + p[1] + (0.03 * abs(u) ** 3 if t > 0.42 else 0)) for u in np.linspace(-1, 1, 9)])
    m.grid('seats', 'blue', rows, outward=False, angle=60)
    m.grid('seats', 'black', [[(a, b - 0.016, d - 0.014) for a, b, d in r] for r in rows[::-1]], outward=False, angle=60)
    m.box('seat pads', 'seat', (x, y + 0.450, z + 0.02), (0.33, 0.028, 0.35), 0.012)
    m.tube('seat legs', 'alloy', [(x, y + 0.42, z), (x, y + 0.2, z - 0.02), (x, y, z - 0.02)], 0.022, around=10)


def wheel():
    """One wheel, the semi's (scripts/semi/wheels.py), on steel."""
    from wheels import wheel as big
    m = big('steer')
    return m
