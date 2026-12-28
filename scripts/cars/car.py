"""Three cars of the ordinary kind, a sedan, an SUV and a pickup, built on the semi's shop (scripts/semi/shop.py).

A body is one solid (`_low`) and a cabin on it another (`_high`), and every panel is cut from their skins: along it by `f`, meters back from the
front bumper, and round it by an angle, or, at the nose and the tail, round the corner by an angle and up it by `y`. A panel's edge is
given where it is seen from the side, `(f, y)`, or from above or ahead, and both charts find the same place, so what meets, meets.
"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'semi'))
from shapes import table  # noqa: E402
from shop import TAU, Chart, Model, circle, finer, flat, frame, rounded  # noqa: E402

HALF = math.pi / 2
G, E = 0.002, 0.0025            # half a panel gap, and the radius its edge is turned over


def soft_max(a, b, k):
    h = np.clip(0.5 + 0.5 * (a - b) / k, 0, 1)
    return b + (a - b) * h + k * h * (1 - h)


SPECS = {
    'sedan': dict(
        long=4.72, front=0.93, rear=3.73, tire=0.332, tw=0.225, rim=0.232, track=0.795, floor=0.205, base=0.56, lip=.695, pillar=.80,
        top=[(0, .60), (.10, .70), (.3, .785), (.7, .875), (1.1, .945), (1.45, .985), (2.4, .99), (3.6, 1.03), (4.1, 1.065), (4.5, 1.075), (4.72, 1.05)],
        wide=[(.15, .845), (.24, .872), (.40, .902), (.60, .915), (.74, .921), (.86, .905), (1.0, .872), (1.15, .82)],
        plan=[(0, .955), (.5, .982), (1.0, 1.0), (2.4, 1.005), (3.7, 1.0), (4.3, .975), (4.72, .935)],
        roof=[(1.20, .93), (1.40, 1.03), (1.70, 1.195), (1.98, 1.335), (2.15, 1.392), (2.45, 1.432), (2.8, 1.438), (3.15, 1.405), (3.42, 1.345), (3.75, 1.215), (4.05, 1.09), (4.25, 1.0)],
        house=[(.90, .845), (1.0, .815), (1.2, .73), (1.35, .66), (1.45, .60)], bow=(.20, .16),
        cowl=1.42, ws=(1.43, 2.02), bl=(3.44, 3.96), door=(1.50, 2.56, 3.44), windows=[[(1.72, 1.035), (2.12, 1.325), (2.52, 1.362), (2.52, 1.035)], [(2.60, 1.04), (2.60, 1.362), (3.02, 1.345), (3.36, 1.245), (3.56, 1.10), (3.50, 1.065)]],
        deck=(3.98, 4.58)),
    'suv': dict(
        long=4.62, front=0.90, rear=3.62, tire=0.365, tw=0.235, rim=0.241, track=0.80, floor=0.245, base=0.68, lip=.835, pillar=.84,
        top=[(0, .74), (.10, .84), (.3, .925), (.7, .995), (1.1, 1.045), (1.40, 1.08), (2.4, 1.10), (3.6, 1.14), (4.2, 1.16), (4.62, 1.14)],
        wide=[(.18, .85), (.28, .885), (.46, .92), (.70, .932), (.86, .938), (1.0, .918), (1.1, .89), (1.25, .84)],
        plan=[(0, .955), (.5, .985), (1.0, 1.0), (2.4, 1.003), (3.7, 1.0), (4.3, .985), (4.62, .955)],
        roof=[(1.10, 1.0), (1.35, 1.12), (1.62, 1.31), (1.88, 1.485), (2.06, 1.575), (2.4, 1.635), (2.9, 1.655), (3.5, 1.640), (3.95, 1.60), (4.14, 1.555), (4.30, 1.40), (4.46, 1.20), (4.55, 1.06)],
        house=[(1.0, .87), (1.1, .855), (1.3, .79), (1.5, .72), (1.66, .65)], bow=(.19, .07),
        cowl=1.34, ws=(1.35, 1.93), bl=(4.17, 4.45), door=(1.42, 2.44, 3.34), windows=[[(1.62, 1.14), (2.02, 1.475), (2.40, 1.545), (2.40, 1.14)], [(2.48, 1.145), (2.48, 1.548), (3.26, 1.545), (3.26, 1.165)], [(3.36, 1.17), (3.36, 1.54), (3.88, 1.50), (4.06, 1.36), (4.08, 1.24)]],
        deck=None),
    'pickup': dict(
        long=5.62, front=0.98, rear=4.52, tire=0.395, tw=0.265, rim=0.244, track=0.83, floor=0.33, base=0.80, lip=1.035, pillar=.855,
        top=[(0, .96), (.10, 1.04), (.3, 1.10), (.7, 1.145), (1.1, 1.175), (1.55, 1.20), (2.6, 1.215), (3.6, 1.225), (4.6, 1.235), (5.62, 1.235)],
        wide=[(.25, .90), (.36, .945), (.55, .972), (.80, .980), (1.0, .985), (1.12, .97), (1.25, .93), (1.35, .89)],
        plan=[(0, .965), (.5, .988), (1.0, 1.0), (2.4, 1.0), (4.5, 1.0), (5.3, .99), (5.62, .975)],
        roof=[(1.25, 1.10), (1.50, 1.235), (1.80, 1.44), (2.06, 1.615), (2.24, 1.71), (2.55, 1.775), (3.0, 1.79), (3.40, 1.768), (3.53, 1.70), (3.64, 1.48), (3.76, 1.2), (3.81, 1.05)],
        house=[(1.05, .925), (1.2, .905), (1.4, .84), (1.6, .78), (1.78, .71)], bow=(.19, .035),
        cowl=1.50, ws=(1.52, 2.10), bl=(3.56, 3.735), door=(1.60, 2.66, 3.62), windows=[[(1.90, 1.255), (2.335, 1.60), (2.62, 1.665), (2.62, 1.255)], [(2.70, 1.26), (2.70, 1.675), (3.36, 1.665), (3.46, 1.61), (3.52, 1.28)]],
        deck=None, bed=(3.84, 5.50)),
}


class Car:
    def __init__(self, name):
        s = self.s = SPECS[name]
        self.name, self.L = name, s['long']
        self.top, self.wide, self.plan, self.roof, self.house = (table(s[k]) for k in ('top', 'wide', 'plan', 'roof', 'house'))
        self.ax, self.bx = s['front'] + 0.10, s['rear'] - 0.02
        if name == 'pickup':
            self.bx = 5.0
        self.y0, self.c0 = s['base'], s['base'] + 0.26
        self.SEC = Chart(lambda f, a: self.cast_section(f, a, self.low, self.y0), 1)
        self.HOUSE = Chart(lambda f, a: self.cast_section(f, a, self.high, self.c0), 1)
        self.NOSE = Chart(lambda t, y: self.cast_end(t, y, self.ax, -1), 1)
        self.TAIL = Chart(lambda t, y: self.cast_end(t, y, self.bx, 1), -1)

    def Z(self, f):
        return self.L / 2 - f

    # ———————————————————————————————————————————— the solids

    def low(self, p):
        """How far outside the body a point is, nearly."""
        x, y, f = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        s, big = self.s, self.name == 'pickup'
        # The fenders stand out round the wheels.
        flare = 0
        for at in (s['front'], s['rear']):
            d = np.hypot(f - at, y - s['tire'])
            flare = flare + (0.032 if big else 0.02) * np.exp(-((d - s['tire'] - 0.03) / 0.13) ** 2)
        w = self.wide(y) * self.plan(f) + flare
        # A line pressed along the side, and the hollow under it.
        d = y - (self.top(f) - (0.165 if not big else 0.15))
        w = w - (0.017 if not big else 0.012) * np.exp(np.minimum(d, 0) / 0.11) * (0.5 - 0.5 * np.tanh(d / 0.022)) * np.clip((f - 0.75) / 0.5, 0, 1)
        d = y - (s['floor'] + 0.20 + 0.035 * f)
        w = w - 0.013 * np.exp(-(d / 0.055) ** 2) * np.clip((f - s['front'] - 0.25) / 0.4, 0, 1) * np.clip((s['rear'] - 0.2 - f) / 0.4, 0, 1)
        t = self.top(f)
        crown = 0.055 * (x / 0.9) ** 2
        hood = 0.012 * np.exp(-((x - 0.42 - 0.03 * f) / 0.07) ** 2) * np.clip((self.s['cowl'] + 0.1 - f) / 0.6, 0, 1)
        out = soft_max(x - w, y - (t - crown + hood), 0.11 if not big else 0.085)
        r = x / 0.92
        nose = 0.035 + 0.115 * np.clip(1 - y / t, 0, 1) ** 2 * 0.6 + 0.03 * np.exp(-((y - s['floor'] - 0.12) / 0.09) ** 2) * -1 + 0.045 * r ** 2 + (0.30 if not big else 0.20) * r ** (4.5 if not big else 6)
        slope = 0.32 * np.clip((y - (t - 0.17)) / 0.17, 0, 1) ** 2 * (0.35 if not big else 0.2)
        out = soft_max(out, (nose + slope - f) * 0.9, 0.055)
        tail = 0.03 + 0.05 * np.clip((s['base'] + 0.05 - y) / 0.3, 0, 1) ** 2 * (1 if not big else 0.2) + 0.035 * r ** 2 + (0.26 if not big else 0.10) * r ** (5 if not big else 9) + 0.10 * np.clip((y - s['base'] - 0.12) / 0.5, 0, 1) ** 1.5 * (0 if big else 1)
        return soft_max(out, (f - (self.L - tail)) * 0.9, 0.045)

    def high(self, p):
        x, y, f = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        a, b = self.s['bow']
        q = (x / 0.75) ** 2
        mid = (self.s['ws'][1] + self.s['bl'][0]) / 2
        g = np.where(f < mid, np.minimum(f - a * q, mid), np.maximum(f + b * q, mid))
        return soft_max((y - (self.roof(g) - 0.028 * q)) * 0.82, x - self.house(y) * (1 - 0.07 * np.clip((f - self.s['bl'][0] + 0.2) / 0.7, 0, 1) ** 2), 0.075)

    @staticmethod
    def cast(o, way, inside, far=2.4):
        lo, hi = np.zeros(len(o)), np.full(len(o), far)
        for _ in range(30):
            mid = (lo + hi) / 2
            ok = inside(o + way * mid[:, None]) < 0
            lo, hi = np.where(ok, mid, lo), np.where(ok, hi, mid)
        return o + way * lo[:, None]

    def out(self, p):
        return np.stack([p[:, 0], p[:, 1], self.Z(p[:, 2])], 1)

    def cast_section(self, f, a, solid, y0):
        f, a = np.asarray(f, float), np.asarray(a, float)
        o = np.stack([np.zeros_like(f), np.full_like(f, y0), f], 1)
        return self.out(self.cast(o, np.stack([np.cos(a), np.sin(a), np.zeros_like(a)], 1), solid))

    def cast_end(self, t, y, at, way):
        t, y = np.asarray(t, float), np.asarray(y, float)
        o = np.stack([np.zeros_like(t), y, np.full_like(t, at)], 1)
        return self.out(self.cast(o, np.stack([np.sin(t), np.zeros_like(t), way * np.cos(t)], 1), self.low))

    # ———————————————————————————————————————————— places on them, as (x, y, f)

    def side(self, f, y, solid=None):
        return self.cast(np.array([[0.0, y, f]]), np.array([[1.0, 0, 0]]), solid or self.low)[0]

    def above(self, f, x, solid=None):
        s = solid or self.low
        return self.cast(np.array([[x, self.y0 if s == self.low else self.c0, f]]), np.array([[0.0, 1, 0]]), s)[0]

    def ahead(self, x, y):
        return self.cast(np.array([[x, y, self.ax]]), np.array([[0.0, 0, -1]]), self.low)[0]

    def behind(self, x, y):
        return self.cast(np.array([[x, y, self.bx]]), np.array([[0.0, 0, 1]]), self.low)[0]

    def brink(self, x):
        """Where, over the tail, the deck has turned half way down: f, at x out."""
        f = np.linspace(self.L - 0.40, self.L - 0.02, 180)
        p = self.cast(np.stack([np.full_like(f, x), np.full_like(f, self.y0), f], 1), np.tile([0.0, 1.0, 0.0], (len(f), 1)), self.low)
        k = np.nonzero(-np.gradient(p[:, 1], f) > 0.75)[0]
        return float(f[k[0]])

    def sec(self, p):
        return (p[2], math.atan2(p[1] - self.y0, p[0]))

    def hou(self, p):
        return (p[2], math.atan2(p[1] - self.c0, p[0]))

    def nos(self, p):
        return (math.atan2(p[0], self.ax - p[2]), p[1])

    def tai(self, p):
        return (math.atan2(p[0], p[2] - self.bx), p[1])

    def arch(self, at, r, a, b, n=26):
        """Round a wheel at `at`, from angle a to b (degrees: 0 ahead of it, 90 over it)."""
        R = self.s['tire']
        return [self.side(at - r * math.cos(math.radians(q)), R + r * math.sin(math.radians(q))) for q in np.linspace(a, b, n)]


def line(fn, pts, step=0.04):
    """Places along straight lines between `pts`, each found on the skin by `fn(a, b)`."""
    return [fn(*q) for q in finer(pts, step, False)]


def disc(r, z, y, under=0.3):
    """The inner side of a wheel well: a round, cut off flat a little way below the hub so that it stays clear of the ground."""
    return [(z + r * math.cos(q), y + r * math.sin(q)) for q in np.linspace(-under, math.pi + under, 30)]


def clean(loop, least=2e-3):
    out = [loop[0]]
    for p in loop[1:]:
        if math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > least:
            out.append(p)
    if math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) <= least:
        out.pop()
    return out


def on(chart, u, v, lift=0.0):
    p, n = chart.at(np.array([u]), np.array([v]))[0], chart.normal(np.array([u]), np.array([v]))[0]
    return p + n * lift, n


class Skin(Model):
    """A model whose panels are often half of one: along the middle of the car they run on into their mirror, with no gap."""

    def panel(self, part, mat, chart, outline, holes=(), **kw):
        if kw.get('seam'):
            pad, up = kw.get('gap', 0) + kw.get('edge', 0.003), kw['seam'](0.5, HALF)
            outline = [(p[0], HALF + pad) if up and p[1] > HALF - 1e-4 else (-pad, p[1]) if not up and p[0] < 1e-3 else p for p in outline]
        try:
            return super().panel(part, mat, chart, outline, holes, **kw)
        except AssertionError as e:
            if not os.environ.get('CAR_DEBUG'):
                raise
            print(self.name, part, e)
            import matplotlib
            matplotlib.use('agg')
            import matplotlib.pyplot as plt
            plt.figure(figsize=(12, 9))
            for k, q in enumerate([outline, *holes]):
                q = np.array([*q, q[0]])
                plt.plot(q[:, 0], q[:, 1], '.-', lw=0.6)
                for i in range(0, len(q), 5):
                    plt.text(*q[i], str(i), fontsize=7)
            plt.savefig(os.environ['CAR_DEBUG'] + '-' + part.replace(' ', '_') + '.png')
            plt.close()


def build(name):
    c = Car(name)
    s, m = c.s, Skin(name)
    R, floor, L = s['tire'], s['floor'], c.L
    big = name == 'pickup'
    ra = R + (0.055 if not big else 0.075)
    seam_top = lambda f, a: a > HALF - 1e-4
    # The lines the panels meet on, each as places on the skin.
    lamp_out, hood_x = 0.70 if not big else 0.73, 0.655 if not big else 0.70
    hood_front = [c.ahead(x, s['lip'] + 0.028 * (x / hood_x) ** 2) for x in np.linspace(0, hood_x, 16)]
    # Its back edge keeps to the bow of the windshield.
    rear_of = lambda x: s['cowl'] - 0.03 + s['bow'][0] * 0.92 * (x / 0.75) ** 2
    f_lip, x_back = hood_front[-1][2], hood_x + 0.05
    hood_side = [hood_front[-1]] + [c.above(f, hood_x + (x_back - hood_x) * (f - f_lip) / (rear_of(x_back) - f_lip)) for f in np.linspace(f_lip, rear_of(x_back), 18)[1:]]
    hood_back = [c.above(rear_of(x), x) for x in np.linspace(x_back, 0, 14)]
    d0, d1, d2 = s['door']
    belt = lambda f: float(c.top(np.array([f]))[0]) - 0.052
    sill = floor + 0.115
    af, ar = s['front'], s['rear']
    # Where the arch is at a height, ahead of and behind the wheel.
    ang = lambda y: math.degrees(math.asin(max(-1, min(1, (y - R) / ra))))
    cut_y = floor + (0.33 if not big else 0.38)                      # where the bumper's corner meets the arch
    # From the corner of the hood down and back to the arch: the fender's front edge, and the bumper's.
    corner = hood_front[-1]
    p0, p1 = corner, c.side(af - ra * math.cos(math.radians(ang(cut_y))), cut_y)
    front_cut = []
    for t in np.linspace(0, 1, 16):
        f, y = p0[2] + (p1[2] - p0[2]) * t, p0[1] + (p1[1] - p0[1]) * (t ** 2.4)
        front_cut.append(p0 if t == 0 else p1 if t == 1 else c.side(f, min(y, belt(f) - 0.0)))
    nose_line = hood_front + front_cut[1:]
    with_hole = []

    # ———————————————————————————————————————————— the nose
    low_arch = c.arch(af, ra, ang(cut_y), ang(floor + 0.02), 8)
    bumper = [c.nos(p) for p in nose_line] + [c.nos(p) for p in low_arch[1:]] + [c.nos(c.ahead(x, floor + 0.02)) for x in np.linspace(min(0.60, low_arch[-1][0] - 0.2), 0, 8)]
    ye = float(np.interp(0.4, [0, 1], [hood_front[-1][1], floor]))
    if name == 'sedan':
        lamp = [(0.40, .655), (0.62, .690), (0.77, .708), (0.815, .706), (0.81, .665), (0.75, .622), (0.60, .602), (0.42, .597)]
        grille = [(0, .640), (0.335, .632), (0.37, .60), (0.315, .485), (0.27, .47), (0, .47)]
        intake = [(0, .405), (0.40, .405), (0.50, .345), (0.47, .285), (0, .28)]
        fog = [(0.70, .52), (0.765, .53), (0.735, .33), (0.62, .315)]
    elif name == 'suv':
        lamp = [(0.42, .790), (0.62, .817), (0.765, .835), (0.81, .834), (0.805, .785), (0.76, .748), (0.62, .732), (0.44, .732)]
        grille = [(0, .80), (0.36, .792), (0.385, .75), (0.33, .56), (0.28, .54), (0, .54)]
        intake = [(0, .475), (0.50, .475), (0.56, .41), (0.50, .335), (0, .33)]
        fog = [(0.63, .60), (0.78, .625), (0.78, .53), (0.65, .50)]
    else:
        lamp = [(0.62, .985), (0.80, .99), (0.865, .985), (0.865, .80), (0.82, .755), (0.63, .755)]
        grille = [(0, .985), (0.55, .985), (0.575, .95), (0.555, .70), (0.51, .665), (0, .665)]
        intake = [(0, .50), (0.42, .50), (0.46, .46), (0.42, .405), (0, .405)]
        fog = [(0.60, .545), (0.76, .56), (0.76, .475), (0.60, .465)]
    at_nose = lambda pts, r, closed=True, step=0.035: clean([c.nos(c.ahead(x, y)) for x, y in finer(rounded(pts, r, 5) if r else pts, step, closed)])
    LAMP, FOG = at_nose(lamp, 0.022 if not big else 0.03), at_nose(fog, 0.02)
    mid_seam = lambda t, y: t < 1e-4

    def half_hole(pts, r):
        """A hole that crosses the middle, for the half that is made: its outline without the edge down the middle."""
        q = rounded(pts, [0] + [r] * (len(pts) - 2) + [0], 5)
        return [c.nos(c.ahead(max(x, 0), y)) for x, y in finer(q, 0.035, False)]
    GR, IN = half_hole(grille, 0.03), half_hole(intake, 0.03)
    # The bumper's outline goes down the middle, in round the grille and the intake.
    down = [bumper[-1]] + IN[::-1] + GR[::-1]
    outline = clean(bumper[:-1] + down)
    for q in m.sides():
        m.panel('front bumper', 'body', c.NOSE, outline, [LAMP, FOG], step=0.045, gap=G, edge=E, hem=0.03, hole_hem=0.035, inner='black', thick=0.022, seam=mid_seam)
        for nm, H, mat in (('grille', GR, 'black'), ('intake', IN, 'black')):
            m.panel(nm + ' well', mat, c.NOSE, clean(H), step=0.05, lift=-0.05, hem=0)
            m.ribbon(nm + ' frame', 'chrome' if nm == 'grille' and big else 'black gloss', c.NOSE, H, 0.016 if not big else 0.03, 0.007, step=0.02, lift=0.0)
        tall = (grille[0][1] - grille[-1][1])
        bars = 5 if not big else 4
        for i in range(bars):
            y = grille[-1][1] + tall * (i + 0.7) / (bars + 0.4)
            w = np.interp(y, [grille[-1][1], grille[-3][1] + 0.02, grille[1][1]], [grille[-2][0], grille[-3][0], grille[2][0]]) - 0.012
            m.ribbon('grille bars', 'chrome' if big else 'black gloss', c.NOSE, [c.nos(c.ahead(x, y)) for x in np.linspace(0, w, 12)], 0.012 if not big else 0.035, 0.012, lift=-0.026)
        for i in range(9 if not big else 13):
            x = 0.02 + i * 0.036
            m.ribbon('intake mesh', 'black gloss', c.NOSE, [c.nos(c.ahead(x, y)) for y in np.linspace(intake[-1][1] + 0.004, intake[0][1] - 0.004, 4)], 0.005, 0.006, lift=-0.03)
        for i in range(4):
            y = intake[-1][1] + (intake[0][1] - intake[-1][1]) * (i + 0.5) / 4
            m.ribbon('intake mesh', 'black gloss', c.NOSE, [c.nos(c.ahead(x, y)) for x in np.linspace(0, intake[-2][0] - 0.02, 10)], 0.005, 0.006, lift=-0.03)
        lamps(m, c, LAMP, lamp, FOG, fog, big)
        # The lip under the bumper, in plain black.
        yl = floor + 0.055
        lipline = [c.nos(c.ahead(x, yl)) for x in np.linspace(0, 0.62, 16)]
        m.ribbon('front lip', 'black', c.NOSE, lipline + [c.nos(c.side(f, yl)) for f in np.linspace(c.ahead(0.70, yl)[2], c.side(0.5, yl)[2], 6)], 0.050, 0.012, step=0.04)
    # The badge, the plate and its holder.
    b, n = on(c.NOSE, *c.nos(c.ahead(0, (grille[0][1] + grille[-1][1]) / 2 + 0.01)), -0.012)
    m.turned('badge', 'chrome', [(0.052, -0.004), (0.054, 0.004), (0.050, 0.009), (0.044, 0.006), (0.030, 0.005), (0.026, 0.010), (0.0, 0.012)], b, n, around=36, angle=30)
    py = (intake[0][1] + grille[-1][1]) / 2
    b, n = on(c.NOSE, *c.nos(c.ahead(0, py)), 0.006)
    m.box('plate', 'black', (0, py - 0.035, b[2] + 0.004), (0.325, 0.172, 0.012), 0.004)
    m.box('plate', 'plate', (0, py - 0.035, b[2] + 0.010), (0.305, 0.152, 0.004), 0.0015)
    for i, w in enumerate((0.03, 0.03, 0.012, 0.028, 0.03, 0.022, 0.03)):
        m.box('plate', 'plate ink', (-0.12 + i * 0.04, py - 0.04, b[2] + 0.0125), (w * 0.8, 0.066, 0.002))

    # ———————————————————————————————————————————— hood, fenders, doors, the flanks behind them
    hood = [c.sec(p) for p in hood_front]
    hood[0] = (hood[0][0], HALF)
    outline = hood + [c.sec(p) for p in hood_side[1:]] + [c.sec(p) for p in hood_back[1:-1]] + [(hood_back[-1][2], HALF)]
    f_top = [c.sec(p) for p in hood_side] + [c.sec(c.above(rear_of(x) + 0.004, x)) for x in np.linspace(x_back + 0.015, s['pillar'], 5)]
    door_f = lambda y: d0 + 0.055 * max(0, (y - sill) / (belt(d0) - sill)) ** 2 * (-1)
    fender = f_top + [c.sec(p) for p in line(c.side, [(f, belt(f)) for f in np.linspace(rear_of(s['pillar']) - 0.005, d0 - 0.05, 8)])] + [c.sec(c.side(door_f(y), y)) for y in np.linspace(belt(d0) - 0.02, sill, 14)] + [c.sec(p) for p in c.arch(af, ra, 180 - ang(sill), ang(cut_y), 30)] + [c.sec(p) for p in front_cut[::-1][1:-1]]
    rear_door = lambda y: d2 + (0.0 if not big else 0.0)
    f1 = [c.sec(c.side(door_f(y), y)) for y in np.linspace(sill, belt(d0) - 0.0, 14)] + [c.sec(p) for p in line(c.side, [(f, belt(f)) for f in np.linspace(d0 - 0.053, d1, 14)])][1:] + [c.sec(c.side(d1, y)) for y in np.linspace(belt(d1), sill, 12)][1:] + [c.sec(p) for p in line(c.side, [(d1, sill), (d0, sill)])][1:-1]
    # The rear door, its back edge round the arch.
    back = []
    for y in np.linspace(belt(d2), sill, 22):
        reach = ar - math.sqrt(max(0, (ra + 0.028) ** 2 - (y - R) ** 2)) if y < R + ra + 0.028 else 9
        back.append(c.sec(c.side(min(d2, reach), y)))
    f2 = [c.sec(c.side(d1, y)) for y in np.linspace(sill, belt(d1), 12)] + [c.sec(p) for p in line(c.side, [(f, belt(f)) for f in np.linspace(d1, d2, 12)])][1:-1] + back + [c.sec(p) for p in line(c.side, [(back[-1][0], sill), (d1, sill)])][1:-1]
    # The tail's corner: where the rear bumper meets the arch and goes up to the deck.
    tail_y = cut_y + (0.02 if not big else -0.02)
    deck = s['deck'] or (L - 0.20, L - 0.12)
    end_f = L - (0.20 if not big else 0.15)
    ring = [c.side(ar - (ra + 0.0) * math.cos(math.radians(q)), R + ra * math.sin(math.radians(q))) for q in np.linspace(ang(sill), 180 - ang(tail_y), 32)]
    t0, t1 = ring[-1], c.side(end_f, tail_y + (0.16 if not big else 0.12))
    tail_cut = [t0] + [c.side(t0[2] + (t1[2] - t0[2]) * t, t0[1] + (t1[1] - t0[1]) * t ** 1.4) for t in np.linspace(0, 1, 10)[1:]]
    rise = [c.side(end_f + (0.0 if big else -0.10 * t), t1[1] + (belt(end_f) - 0.012 - t1[1]) * t) for t in np.linspace(0, 1, 10)[1:]]
    deck_x = 0.66
    if s['deck']:
        rim_f = c.brink
        over = [c.above(f, x) for f, x in finer([(rise[-1][2], 0.80), (rim_f(deck_x) - 0.015, deck_x)], 0.03, False)] + [c.above(f, deck_x - 0.0) for f in np.linspace(rim_f(deck_x) - 0.05, deck[0] - 0.01, 14)]
        over += [c.above(f, x) for f, x in finer([(deck[0] - 0.02, deck_x + 0.02), (deck[0] - 0.05, 0.69), (s['bl'][1] - 0.20, 0.74)], 0.03, False)]
    else:
        over = [c.side(f, belt(f)) for f in np.linspace(rise[-1][2] - 0.03, s['bed'][0] + 0.03 if big else d2 + 0.1, 22)]
    rear_edge = [c.sec(c.side(min(d2, ar - math.sqrt(max(0, (ra + 0.028) ** 2 - (y - R) ** 2)) if y < R + ra + 0.028 else 9), y)) for y in np.linspace(sill, belt(d2), 22)]
    quarter = [c.sec(p) for p in over] + ([c.sec(p) for p in line(c.side, [(f, belt(f)) for f in np.linspace(over[-1][2] - 0.03, d2, 12)])] if not big else [c.sec(c.side(s['bed'][0], belt(s['bed'][0])))])
    if big:
        # The bed stands apart from the cab.
        b0 = s['bed'][0]
        fr = [c.sec(c.side(b0, y)) for y in np.linspace(belt(b0) - 0.02, floor + 0.12, 14)]
        quarter = [c.sec(p) for p in over] + [c.sec(p) for p in line(c.side, [(b0 + 0.001, belt(b0))])] + fr + [c.sec(p) for p in line(c.side, [(b0 + 0.02, floor + 0.12), (ar - ra * math.cos(math.radians(ang(floor + 0.12))) - 0.01, floor + 0.12)])] + [c.sec(p) for p in [c.side(ar - ra * math.cos(math.radians(q)), R + ra * math.sin(math.radians(q))) for q in np.linspace(ang(floor + 0.12), 180 - ang(tail_y), 32)]] + [c.sec(p) for p in tail_cut[1:]] + [c.sec(p) for p in rise]
        cab_back = [c.sec(c.side(y=y, f=b0 - 0.045)) for y in np.linspace(sill, belt(b0), 12)]
        rear_pillar = rear_edge + [c.sec(p) for p in line(c.side, [(d2 + 0.02, belt(d2)), (b0 - 0.05, belt(b0))])] + cab_back[::-1] + [c.sec(p) for p in line(c.side, [(b0 - 0.06, sill), (d2 + 0.01, sill)])]
    else:
        quarter = quarter + rear_edge[::-1] + [c.sec(p) for p in ring] + [c.sec(p) for p in tail_cut[1:]] + [c.sec(p) for p in rise]
    for q in m.sides():
        m.panel('hood', 'body', c.SEC, clean(outline), step=0.055, gap=G, edge=E, hem=0.02, inner='black', thick=0.02, seam=seam_top)
        m.panel('fenders', 'body', c.SEC, clean(fender), step=0.045, gap=G, edge=E, hem=0.03, inner='black', thick=0.025)
        for i, d in enumerate((f1, f2)):
            m.panel('doors', 'body', c.SEC, clean(d), step=0.05, gap=G, edge=E, hem=0.035, inner='black', thick=0.03)
            fh = (d1 if i == 0 else back[8][0] if back[8][0] < d2 - 0.02 else d2) - 0.145
            yh = belt(fh) - 0.105
            cup = [c.sec(c.side(fh + a, yh + b)) for a, b in rounded([(-0.095, -0.018), (-0.095, 0.02), (0.055, 0.02), (0.055, -0.018)], 0.018, 4)]
            m.panel('door cups', 'black', c.SEC, cup, step=0.03, lift=0.0015, hem=0)
            h = [on(c.SEC, *c.sec(c.side(fh + a, yh + 0.002)), k)[0] for a, k in ((-0.105, -0.004), (-0.092, 0.022), (-0.02, 0.030), (0.05, 0.022), (0.064, -0.004))]
            m.tube('door handles', 'body' if not big else 'chrome', h, [0.010, 0.012, 0.0125, 0.012, 0.010], smooth_path=22, around=12, flat=0.72)
        m.panel('quarters', 'body', c.SEC, clean(quarter), step=0.045, gap=G, edge=E, hem=0.03, inner='black', thick=0.025)
        if big:
            m.panel('quarters', 'body', c.SEC, clean(rear_pillar), step=0.05, gap=G, edge=E, hem=0.03, inner='black', thick=0.025)
        # Sills under the doors, rubber along the belt, black lips round the arches.
        x0 = float(c.side((d0 + d1) / 2, sill)[0])
        f_a, f_b = af + ra * math.cos(math.radians(ang(floor + 0.05))) , ar - ra * math.cos(math.radians(ang(floor + 0.05)))
        if big:
            f_b = s['bed'][0] - 0.05
        sills = [c.sec(p) for p in line(c.side, [(f_a, floor + 0.02), (f_b, floor + 0.02)])] + [c.sec(p) for p in line(c.side, [(f_b - 0.01, sill), (f_a + 0.01, sill)])]
        m.panel('sills', 'body' if name == 'sedan' else 'black', c.SEC, clean(sills), step=0.05, gap=G, edge=E, hem=0.05)
        for at, a0, a1 in ((af, ang(floor + 0.03), 180 - ang(floor + 0.03)), (ar, ang(floor + 0.03), 180 - ang(floor + 0.03))):
            wide = 0.012 if name == 'sedan' else 0.055 if name == 'suv' else 0.03
            pts = [c.sec(c.side(at - (ra + wide / 2 - 0.004) * math.cos(math.radians(q)), R + (ra + wide / 2 - 0.004) * math.sin(math.radians(q)))) for q in np.linspace(a0 + 1, a1 - 1, 36)]
            m.ribbon('arch lips', 'black', c.SEC, pts, wide, 0.006 if name == 'sedan' else 0.011, step=0.06)
            # The well: a liner in over the wheel.
            face = float(c.side(at, R + ra)[0]) - 0.02
            rows = [[(x, R + (ra + 0.004) * math.sin(q), c.Z(at) + (ra + 0.004) * math.cos(q)) for q in np.linspace(-0.45, math.pi + 0.45, 24)] for x in (face - 0.36, face)]
            m.grid('wheel wells', 'black', rows, outward=False, angle=60)
            m.panel('wheel wells', 'black', flat('x', face - 0.36, 1), disc(ra + 0.004, c.Z(at), R), step=0.3, hem=0)
        belt_line = [c.sec(c.side(f, belt(f) + 0.004)) for f in np.linspace(rear_of(s['pillar']) + 0.08, d2 + (0.10 if not big else 0.0), 26)]
        m.ribbon('belt trim', 'chrome' if name == 'sedan' else 'black gloss', c.SEC, belt_line, 0.016, 0.006, lift=0.003)

    house(m, c, belt, seam_top)
    tail(m, c, rise, tail_cut, t0, over, deck, deck_x, end_f, belt, tail_y, ang, ra)
    inside(m, c, belt)
    under(m, c, ra)
    if big:
        bed(m, c, belt)
    for at, z in (('front', af), ('rear', ar)):
        m.points[at] = [s['track'], R, c.Z(z)]
    m.points.update(length=L, width=1.84 if not big else 2.0, height=float(max(c.roof(np.linspace(1.5, 4, 60)))), radius=R, name=name)
    return m


def lamps(m, c, LAMP, lamp, FOG, fog, big):
    """A headlamp: a dark well, two projectors in bright bezels, the blade of light round them, the amber at its corner, and the lens."""
    m.panel('headlamp well', 'lamp dark', c.NOSE, LAMP, step=0.04, lift=-0.06, hem=0)
    m.panel('headlamp lens', 'lens', c.NOSE, LAMP, step=0.035, gap=0.002, edge=0.002, hem=0.01)
    cx, cy = sum(p[0] for p in lamp) / len(lamp), sum(p[1] for p in lamp) / len(lamp)
    for k, (dx, r, mat) in enumerate(((-0.06, 0.036, 'low beam'), (0.05, 0.033, 'high beam')) if not big else ((-0.01, 0.052, 'low beam'),)):
        p, n = on(c.NOSE, *c.nos(c.ahead(cx + dx, cy + (0.012 * k if not big else 0.03))), 0)
        n = np.array([0.12, 0, 1.0]) / np.linalg.norm([0.12, 0, 1.0])
        q = p - n * 0.052
        m.turned('headlamp', 'chrome', [(r * 0.9, -0.02), (r * 1.16, 0.010), (r * 1.22, 0.018), (r * 1.08, 0.019), (r, 0.004)], q, n, around=32)
        m.turned('headlamp', mat, [(r * 0.95, 0.0), (r * 0.93, 0.012), (r * 0.7, 0.026), (r * 0.35, 0.034), (0.0, 0.036)], q, n, around=32, angle=80)
    low = [(x, y + 0.016) for x, y in lamp[-3:][::-1]] if not big else [(0.65, .785), (0.80, .785), (0.84, .82), (0.84, .95)]
    m.ribbon('headlamp blade', 'daylight', c.NOSE, [c.nos(c.ahead(*p)) for p in finer(low, 0.02, False)], 0.010, 0.008, lift=-0.016)
    m.ribbon('turn lamps', 'turn lamp', c.NOSE, [c.nos(c.ahead(*p)) for p in finer([(lamp[2][0] - 0.02, lamp[2][1] - 0.022), (lamp[4][0] - 0.03, lamp[4][1] + 0.01)] if not big else [(0.66, .965), (0.84, .965)], 0.015, False)], 0.02, 0.008, lift=-0.018)
    m.panel('fog well', 'black', c.NOSE, FOG, step=0.03, lift=-0.03, hem=0)
    p, n = on(c.NOSE, *c.nos(c.ahead(sum(x for x, _ in fog) / 4, sum(y for _, y in fog) / 4)), -0.026)
    m.turned('fog lamps', 'chrome', [(0.034, 0.0), (0.036, 0.012), (0.031, 0.013), (0.026, 0.002)], p, (0, 0, 1), around=26)
    m.turned('fog lamps', 'fog lamp', [(0.030, 0.002), (0.028, 0.010), (0.014, 0.014), (0.0, 0.015)], p, (0, 0, 1), around=26, angle=80)


def house(m, c, belt, seam_top):
    """The cabin: the roof and its pillars, the glass, the mirrors and the wipers."""
    s = c.s
    H, hi = c.HOUSE, c.high
    (w0, w1), (b0, b1) = s['ws'], s['bl']
    big = c.name == 'pickup'
    top = lambda f, x: c.above(f, x, hi)
    sid = lambda f, y: c.side(f, y, hi)
    a, b = s['bow']
    # A place on the windshield (or the glass behind) `t` of the way up it, `x` out: it is bowed, so its edges are further back.
    ws = lambda t, x: top(w0 + (w1 - w0) * t + a * (x / 0.75) ** 2, x)
    bl = lambda t, x: top(b1 + (b0 - b1) * t - b * (x / 0.75) ** 2, x)
    pil = lambda t: (0.735 - 0.165 * t) if not big else (0.80 - 0.135 * t)
    pilb = lambda t: (0.70 - 0.17 * t) if c.name == 'sedan' else (0.69 - 0.10 * t) if c.name == 'suv' else (0.74 - 0.10 * t)
    n = 14
    ws_top, ws_side = [ws(1, x) for x in np.linspace(0, pil(1), n)], [ws(t, pil(t)) for t in np.linspace(1, 0, n)]
    bl_top, bl_side = [bl(1, x) for x in np.linspace(0, pilb(1), n)], [bl(t, pilb(t)) for t in np.linspace(1, 0, n)]
    foot = lambda f: belt(f) - 0.045
    fa, fb = ws_side[-1][2] + 0.03, bl_side[-1][2] - 0.02
    under = [sid(f, foot(f)) for f in np.linspace(fa, fb, 30)]
    H2 = lambda pts: [c.hou(p) for p in pts]
    first, last = c.hou(ws_top[0]), c.hou(bl_top[0])
    outline = [(first[0], HALF)] + H2(ws_top[1:]) + H2(ws_side[1:]) + H2(under) + H2(bl_side[::-1][1:]) + H2(bl_top[::-1][1:-1]) + [(last[0], HALF)]
    windows = [H2([sid(*p) for p in finer(rounded(w, [0.03, 0.09, 0.05, 0.02] if i == 0 else 0.035 if len(w) == 4 else [0.02, 0.03, 0.12, 0.16, 0.03, 0.03][:len(w)], 6), 0.035, True)]) for i, w in enumerate(s['windows'])]
    glass_w = [(first[0], HALF)] + H2(ws_top[1:]) + H2(ws_side[1:]) + H2([ws(0, x) for x in np.linspace(pil(0), 0, n)][1:-1]) + [(ws(0, 0)[2], HALF)]
    glass_b = [(last[0], HALF)] + H2(bl_top[1:]) + H2(bl_side[1:]) + H2([bl(0, x) for x in np.linspace(pilb(0), 0, n)][1:-1]) + [(bl(0, 0)[2], HALF)]
    for q in m.sides():
        m.panel('cabin', 'body', H, clean(outline), [clean(w) for w in windows], step=0.05 if not big else 0.036, gap=G, edge=E, hem=0.025, hole_hem=0.03, inner='lining', thick=0.035 if not big else 0.06, seam=seam_top)
        for nm, g in (('windshield', glass_w), ('back glass', glass_b)):
            m.panel(nm, 'glass', H, clean(g), step=0.05, gap=0.003, edge=0.001, hem=0, lift=-0.003, seam=seam_top)
            edge = clean([p for p in g[1:-1]], 0.004)
            m.ribbon(nm + ' band', 'black gloss', H, edge, 0.05, 0.001, step=0.04, lift=-0.006)
            m.ribbon(nm + ' seal', 'rubber', H, edge, 0.012, 0.003, step=0.04, lift=0.0)
        for w in windows:
            m.panel('side windows', 'glass', H, clean(w), step=0.07, hem=0, lift=-0.010)
            m.ribbon('window seals', 'rubber', H, clean(w), 0.016, 0.005, closed=True, lift=-0.001)
        # The posts between the doors are black, and the doors' own cuts go up through the frame.
        for k in range(len(s['windows']) - 1):
            f0, f1 = s['windows'][k][-2 if k == 0 else 2][0], s['windows'][k + 1][0][0]
            top_y = min(s['windows'][k][2][1], s['windows'][k + 1][1][1]) - 0.004
            lo = s['windows'][k + 1][0][1] + 0.0
            post = [c.hou(sid(f, y)) for f, y in finer([(f0 + 0.005, lo), (f1 - 0.005, lo), (f1 - 0.005, top_y), (f0 + 0.005, top_y)], 0.04, True)]
            m.panel('posts', 'black gloss', H, post, step=0.05, lift=0.0025, hem=0.004, edge=0.001)
        gut = [c.hou(sid(f, float(c.roof(np.array([f]))[0]) - 0.062)) for f in np.linspace(w1 + 0.16, b0 - 0.10, 24)]
        m.ribbon('roof ditch', 'black', H, gut, 0.012, 0.003, lift=-0.001)
        if c.name == 'suv':
            p = [on(H, *c.hou(top(f, 0.565)), k)[0] for f, k in ((2.12, 0.0), (2.18, 0.028), (2.5, 0.032), (2.9, 0.032), (3.3, 0.032), (3.72, 0.028), (3.80, 0.0))]
            m.tube('roof rails', 'alloy', p, 0.014, smooth_path=40, around=12, flat=0.8)
        # The mirror: a pod on a foot at the corner of the window, its glass, its lamp.
        w = s['windows'][0][0]
        foot_p, nn = on(H, *c.hou(sid(w[0] + 0.03, w[1] + 0.02)), 0)
        k = 1.0 if not big else 1.3
        head = foot_p + np.array([0.165 * k, 0.035 * k, -0.02])
        m.tube('mirrors', 'black', [foot_p - (0.02, 0.02, 0), foot_p + (0.045, -0.008, 0.0), head + (-0.06 * k, -0.04, 0.01)], [0.03, 0.024, 0.026], smooth_path=14, around=14, flat=0.6)
        rows = []
        for i in range(13):
            t = i / 12
            r = math.sqrt(max(0.0, 1 - (t * 1.0) ** 2.6)) if i < 12 else 0.02
            rows.append([(head[0] + k * 0.112 * r * math.copysign(abs(math.cos(a_)) ** 0.7, math.cos(a_)), head[1] + k * 0.070 * r * math.copysign(abs(math.sin(a_)) ** 0.7, math.sin(a_)), head[2] - 0.03 + 0.105 * t) for a_ in np.linspace(0, TAU, 33)[:-1]])
        m.grid('mirrors', 'body' if not big else 'black gloss', rows, closed=True, outward=True, angle=60)
        m.raw('mirrors', 'black', rows[0], [tuple(range(32))], outward=False)
        m.raw('mirror glass', 'mirror', [(x * 0.9 + head[0] * 0.1, y * 0.9 + head[1] * 0.1, z - 0.003) for x, y, z in rows[0]], [tuple(range(32))[::-1]], outward=False)
        m.box('mirror lamps', 'turn lamp', (head[0] + 0.055 * k, head[1] - 0.005, head[2] + 0.058), (0.07 * k, 0.008, 0.02), 0.003)
    # The cowl under the windshield and the wipers lying on it.
    q = lambda t, x, k: (lambda p: on(H, *c.hou((abs(p[0]), p[1], p[2])), k)[0] * np.array([math.copysign(1, x), 1, 1]))(ws(t, abs(x)))
    for q_ in m.sides():
        at = lambda d, xs: [c.sec(c.above(s['cowl'] - 0.03 + d + a * 0.92 * (x / 0.75) ** 2, x)) for x in xs]
        cowl = at(-0.012, np.linspace(0, 0.80, 15)) + at(0.13, np.linspace(0.80, 0, 15))
        cowl = [(cowl[0][0], HALF)] + cowl[1:-1] + [(cowl[-1][0], HALF)]
        m.panel('cowl', 'black', c.SEC, clean(cowl), step=0.05, lift=-0.010, hem=0.0, edge=0)
    for x0, x1 in ((0.62, 0.02), (0.02, -0.52)):
        m.tube('wipers', 'black', [q(0.02, x0 - 0.05, 0.012), q(0.055, (x0 + x1) / 2, 0.026), q(0.075, x1 + 0.12, 0.020)], [0.011, 0.007, 0.006], around=8, smooth_path=16)
        m.tube('wipers', 'black', [q(0.055 + 0.045 * (1 - t), x0 - 0.06 + (x1 - x0 + 0.06) * t, 0.008) for t in np.linspace(0, 1, 14)], 0.0055, around=6)
    rows = []
    for t in np.linspace(0, 1, 13):
        f, h = b0 - 0.27 + 0.17 * t, 0.055 * (1 - (1 - t) ** 1.7) * (1 if t < 0.97 else 0.86)
        base = top(f, 0.0)[1] - 0.004
        half = 0.026 * (0.35 + 0.65 * math.sin(math.pi * min(1, t * 1.05 + 0.02)) ** 0.6)
        rows.append([(half * w * (1 - v) ** 0.55, base + max(h, 0.002) * v, c.Z(f + 0.02 * v)) for v, w in ((0, 1), (0.25, 1), (0.55, 1), (0.85, 1), (1, 0), (0.85, -1), (0.55, -1), (0.25, -1), (0, -1))])
    m.grid('aerial', 'body', rows, closed=True, outward=True, caps=True, angle=50)


def tail(m, c, rise, tail_cut, t0, over, deck, deck_x, end_f, belt, tail_y, ang, ra):
    """The back: trunk lid or tailgate, bumper, lamps, plate and pipes."""
    s, L, floor, ar = c.s, c.L, c.s['floor'], c.s['rear']
    big = c.name == 'pickup'
    seam_mid = lambda t, y: t < 1e-4
    seam_top = lambda f, a: a > HALF - 1e-4
    bump_top = tail_cut[-1][1]
    arch = [c.side(ar - ra * math.cos(math.radians(q)), s['tire'] + ra * math.sin(math.radians(q))) for q in np.linspace(180 - ang(tail_y), 180 - ang(floor + 0.03), 8)]
    foot = [c.behind(x, floor + 0.04) for x in np.linspace(min(0.6, arch[-1][0] - 0.2), 0, 8)]
    T = c.tai
    edge = [c.behind(x, bump_top) for x in np.linspace(0, 0.66, 14)] + [c.side(f, bump_top) for f in np.linspace(c.behind(0.72, bump_top)[2], end_f, 5)]
    bumper = [T(p) for p in edge] + [T(p) for p in tail_cut[::-1][1:]] + [T(p) for p in arch[1:]] + [T(p) for p in foot]
    bumper[0], bumper[-1] = (0.0, bumper[0][1]), (0.0, bumper[-1][1])
    # What is over the bumper is a panel to the corner, up to the deck.
    yt = lambda x: belt(end_f) - 0.012
    if s['deck']:
        rim_f = c.brink
        rim = [c.above(rim_f(x), x) for x in np.linspace(0, deck_x, 14)]
        corner = [c.above(f, x) for f, x in finer([(rim_f(deck_x) - 0.015, deck_x + 0.004), (rise[-1][2], 0.80)], 0.03, False)]
        lid = [c.sec(p) for p in rim]
        lid = [(lid[0][0], HALF)] + lid[1:] + [c.sec(c.above(f, deck_x)) for f in np.linspace(rim_f(deck_x) - 0.05, deck[0], 14)] + [c.sec(c.above(deck[0], x)) for x in np.linspace(deck_x - 0.03, 0, 12)[:-1]] + [(deck[0], HALF)]
        shelf = [(s['bl'][1] - 0.08, HALF)] + [c.sec(c.above(s['bl'][1] - 0.08 - 0.16 * (x / 0.75) ** 2, x)) for x in np.linspace(0.05, 0.69, 8)] + [c.sec(c.above(deck[0] - 0.004, x)) for x in np.linspace(0.69, 0.05, 8)] + [(deck[0] - 0.004, HALF)]
    else:
        y1 = belt(L - 0.2) + 0.028
        rim = [c.behind(x, y1 - 0.02 * (x / 0.8) ** 2) if big else c.above(c.brink(x), x) for x in np.linspace(0, 0.80, 16)]
        corner = [c.side(rise[-1][2], rise[-1][1])]
    upper = [T(p) for p in edge] + [T(p) for p in rise] + [T(p) for p in corner[::-1]] + [T(p) for p in rim[::-1]]
    upper[0], upper[-1] = (0.0, upper[0][1]), (0.0, upper[-1][1])
    b = bump_top
    h = rim[0][1] - b
    if c.name == 'sedan':
        lamp = [(0.50, b + 0.10), (0.50, b + h * 0.72), (0.70, b + h * 0.80), (0.775, b + h * 0.80), (0.79, b + 0.13), (0.76, b + 0.085)]
        gap = 0.585
    elif c.name == 'suv':
        lamp = [(0.55, b + 0.20), (0.54, b + h * 0.70), (0.71, b + h * 0.82), (0.775, b + h * 0.82), (0.785, b + 0.23), (0.73, b + 0.17)]
        gap = 0.65
    else:
        lamp = [(0.765, b + 0.13), (0.765, b + h * 0.88), (0.875, b + h * 0.88), (0.89, b + h * 0.6), (0.88, b + 0.13)]
        gap = 0.742
    back = lambda x, y: c.behind(x, y)
    LAMP = clean([T(back(x, y)) for x, y in finer(rounded(lamp, 0.02, 5), 0.03, True)])
    for q in m.sides():
        m.panel('rear bumper', 'body' if not big else 'chrome', c.TAIL, clean(bumper), step=0.045, gap=G, edge=E, hem=0.03, inner='black', thick=0.022, seam=seam_mid)
        m.panel('tail', 'body', c.TAIL, clean(upper), [LAMP], step=0.045, gap=G, edge=E, hem=0.025, hole_hem=0.03, inner='black', thick=0.022, seam=seam_mid)
        # The lid's cut, down beside the lamps.
        cut = [T(back(x, y)) for x, y in finer([(gap, b + 0.004), (gap, b + h * 0.84)], 0.03, False)]
        m.ribbon('lid cut', 'black', c.TAIL, cut, 0.006, 0.0008, lift=0.0004)
        if s['deck']:
            m.panel('trunk lid', 'body', c.SEC, clean(lid), step=0.05, gap=G, edge=E, hem=0.02, inner='black', thick=0.02, seam=seam_top)
            m.panel('shelf', 'body', c.SEC, clean(shelf), step=0.06, gap=G, edge=E, hem=0.01, seam=seam_top, lift=-0.002)
        if c.name == 'suv':
            # Between the foot of the glass and the gate's top edge.
            foot_f = lambda x: s['bl'][1] - 0.07 - s['bow'][1] * (x / 0.75) ** 2
            xs = np.linspace(0, 0.80, 16)
            sh = [c.sec(c.above(foot_f(x), x)) for x in xs] + [c.sec(p) for p in rim][::-1]
            sh[0], sh[-1] = (sh[0][0], HALF), (sh[-1][0], HALF)
            m.panel('shelf', 'body', c.SEC, clean(sh), step=0.05, gap=0.0005, edge=0.001, hem=0.01, seam=seam_top)
        if big:
            m.ribbon('bumper step', 'black', c.TAIL, [T(back(x, bump_top - 0.035)) for x in np.linspace(0, 0.80, 16)], 0.045, 0.006, step=0.05)
        m.panel('tail lamp wells', 'lamp dark', c.TAIL, LAMP, step=0.04, lift=-0.045, hem=0)
        m.panel('tail lamps', 'tail lamp', c.TAIL, LAMP, step=0.035, gap=0.002, edge=0.003, hem=0.012, lift=0.002)
        cx, y0, y1 = sum(p[0] for p in lamp) / len(lamp), min(p[1] for p in lamp), max(p[1] for p in lamp)
        inset_ = [(x, y) for x, y in ((cx - 0.09, y0 + (y1 - y0) * 0.50), (cx + 0.06, y0 + (y1 - y0) * 0.52), (cx + 0.06, y0 + (y1 - y0) * 0.36), (cx - 0.09, y0 + (y1 - y0) * 0.34))] if not big else [(cx - 0.045, y0 + 0.17), (cx + 0.04, y0 + 0.17), (cx + 0.04, y0 + 0.09), (cx - 0.045, y0 + 0.09)]
        m.panel('reverse lamps', 'reverse lamp', c.TAIL, clean([T(back(*p)) for p in finer(rounded(inset_, 0.012, 4), 0.02, True)]), step=0.03, lift=0.0045, hem=0.004, edge=0.001)
        for k in (0.2, 0.68, 0.84):
            y = y0 + (y1 - y0) * k
            m.ribbon('tail lamp ribs', 'red', c.TAIL, [T(back(x, y)) for x in np.linspace(cx - 0.10 if not big else cx - 0.045, cx + (0.07 if not big else 0.04), 8)], 0.006, 0.0025, lift=0.003)
        p, _ = on(c.TAIL, *T(back(0.48, floor + 0.09)), 0)
        m.shell('exhaust', 'exhaust', [(0.034, -0.16), (0.034, 0.016), (0.030, 0.017)], (0.50, floor + 0.005, p[2] + 0.05), (0, 0, -1), around=28)
        m.shell('exhaust', 'black', [(0.030, 0.016), (0.029, -0.10)], (0.50, floor + 0.005, p[2] + 0.05), (0, 0, -1), around=28, face='in')
        r = clean([T(back(x, y)) for x, y in finer(rounded([(0.58, floor + 0.17), (0.74, floor + 0.185), (0.74, floor + 0.15), (0.58, floor + 0.135)], 0.008, 3), 0.03, True)])
        m.panel('reflectors', 'red', c.TAIL, r, step=0.04, lift=0.003, hem=0.004, edge=0.001)
    for q in m.sides():
        # A bar of light from lamp to lamp, and the black valance with its fins.
        if not big:
            yb = b + h * 0.60
            m.ribbon('light bar frame', 'black gloss', c.TAIL, [T(back(x, yb)) for x in np.linspace(0, gap - 0.004, 16)], 0.060, 0.003, step=0.04)
            m.ribbon('light bar', 'tail lamp', c.TAIL, [T(back(x, yb)) for x in np.linspace(0, gap - 0.004, 16)], 0.022, 0.006, step=0.04, lift=0.002)
        val = [T(back(x, floor + 0.045)) for x in np.linspace(0, 0.60, 12)] + [T(back(x, y)) for x, y in ((0.66, floor + 0.10), (0.64, floor + 0.135))] + [T(back(x, floor + 0.155)) for x in np.linspace(0.58, 0, 12)]
        m.panel('valance', 'black', c.TAIL, clean(val), step=0.05, lift=0.005, gap=0, edge=0.003, hem=0.008, seam=seam_mid)
        for x in (0.10, 0.22, 0.34):
            p, _ = on(c.TAIL, *T(back(x, floor + 0.09)), 0)
            m.box('valance', 'black', (x, floor + 0.085, p[2] - 0.004), (0.010, 0.085, 0.05), 0.003)
    py = b + h * (0.26 if not big else 0.0) - (0.0 if not big else 0.12)
    p, n = on(c.TAIL, 0.0005, py, 0.004)
    m.box('plate', 'black', (0, py, p[2] - 0.004), (0.335, 0.18, 0.012), 0.004)
    m.box('plate', 'plate', (0, py, p[2] - 0.011), (0.305, 0.152, 0.004), 0.0015)
    for i, w in enumerate((0.03, 0.03, 0.012, 0.028, 0.03, 0.022, 0.03)):
        m.box('plate', 'plate ink', (0.12 - i * 0.04, py - 0.004, p[2] - 0.0135), (w * 0.8, 0.066, 0.002))
    y = b + h * (0.86 if c.name == 'suv' else 0.74)
    p, n = on(c.TAIL, 0.0005, y, 0.0)
    m.turned('badge', 'chrome', [(0.044, 0), (0.046, 0.005), (0.042, 0.009), (0.036, 0.006), (0.0, 0.007)], p, n, around=32, angle=30)
    if big:
        m.box('tailgate handle', 'black', (0, b + h * 0.86, p[2] - 0.006), (0.20, 0.055, 0.022), 0.008)


def inside(m, c, belt):
    """What is seen through the glass: a floor, the dash and wheel, seats, and the doors' linings."""
    s = c.s
    f0, big = s['cowl'], c.name == 'pickup'
    y = s['floor'] + 0.09
    b = belt(2.4)
    f_end = s['bed'][0] - 0.12 if big else s['bl'][1] + (0.10 if c.name == 'sedan' else -0.05)
    m.box('floor', 'dash dark', (0, y, c.Z((f0 + f_end) / 2)), (1.5, 0.05, f_end - f0), 0.01)
    # The dash: a padded roll with a hood over the gauges, and the console running back from it.
    prof = [(f0 - 0.02, b - 0.42), (f0 + 0.30, b - 0.40), (f0 + 0.36, b - 0.24), (f0 + 0.335, b - 0.09), (f0 + 0.24, b - 0.035), (f0 + 0.02, b - 0.02), (f0 - 0.05, b - 0.04)]
    m.sheet('dash', 'dash dark', [(c.Z(f), v) for f, v in rounded(prof, 0.045, 5)], [], -0.76, 0.76, bevel=0.012, angle=40)
    m.box('dash', 'dash dark', (0.36, b - 0.045, c.Z(f0 + 0.27)), (0.40, 0.09, 0.20), 0.035)
    m.box('dash screen', 'black gloss', (0.0, b - 0.055, c.Z(f0 + 0.335)), (0.25, 0.15, 0.02), 0.008)
    m.box('console', 'dash dark', (0, y + 0.17, c.Z(f0 + 0.78)), (0.23, 0.30, 0.95), 0.035)
    at, way = np.array([0.36, b - 0.13, c.Z(f0 + 0.50)]), np.array([0, 0.42, -1.0])
    with m.within(frame(at, way)):
        ringp = [(0.183 * math.cos(q), 0.0, 0.183 * math.sin(q)) for q in np.linspace(0, TAU, 41)]
        m.tube('steering wheel', 'black', ringp, 0.0155, around=12)
        m.lathe('steering wheel', 'dash dark', [(0.0, 0.012), (0.05, 0.010), (0.062, -0.01), (0.05, -0.04), (0.03, -0.16)], around=24, angle=50)
        for q in (0.15, math.pi - 0.15, -HALF):
            m.tube('steering wheel', 'dash dark', [(0.05 * math.cos(q), -0.006, 0.05 * math.sin(q)), (0.176 * math.cos(q), 0.0, 0.176 * math.sin(q))], [0.02, 0.014], around=10, flat=0.45)
    rows = [(f0 + 1.02, 0.37, 0.50)]
    if big or c.name != 'coupe':
        rows.append((f0 + 1.02 + (0.80 if c.name == 'sedan' else 0.86), 0.34, 0.66))
    for i, (f, x, w) in enumerate(rows):
        for sx in (-1, 1):
            seat(m, c, sx * x, y + (0.02 if i == 0 else 0.03), f, w * (1 if i == 0 else 0.98), b, 0.13 if i and c.name == 'sedan' else 0.0)
    for q in m.sides():
        m.box('door linings', 'lining', (0.785, (y + b) / 2, c.Z((f0 + 0.2 + f_end) / 2)), (0.03, b - y - 0.02, f_end - f0 - 0.35), 0.012)
        m.box('door linings', 'dash dark', (0.755, b - 0.22, c.Z(f0 + 0.95)), (0.07, 0.05, 0.42), 0.02)
    m.box('mirror inside', 'black', (0, float(c.roof(np.array([s['ws'][1] + 0.05]))[0]) - 0.115, c.Z(s['ws'][1] - 0.02)), (0.24, 0.065, 0.03), 0.014)
    if big:
        m.panel('cab back', 'lining', flat('z', c.Z(s['bed'][0] - 0.10), 1), [(-0.80, y), (0.80, y), (0.80, b), (-0.80, b)], step=0.4, hem=0)
        m.panel('cab back', 'body', flat('z', c.Z(s['bed'][0] - 0.05), -1), [(-0.93, s['floor'] + 0.1), (0.93, s['floor'] + 0.1), (0.92, b + 0.02), (-0.92, b + 0.02)], step=0.4, hem=0.01)
    elif c.name == 'sedan':
        m.box('parcel shelf', 'dash dark', (0, b - 0.03, c.Z(s['bl'][1] - 0.18)), (1.42, 0.03, 0.42), 0.01)
    else:
        m.box('cargo floor', 'dash dark', (0, y + 0.30, c.Z(3.95)), (1.36, 0.04, 0.95), 0.01)


def seat(m, c, x, y, f, w, belt, low=0.0):
    """A seat: its cushion and back, each a pad with bolsters, and a headrest on two posts."""
    def pad(at, tilt, wide, long, thick):
        n, k = 14, 12
        Mx = np.eye(4)
        Mx[1:3, 1:3] = [[math.cos(tilt), -math.sin(tilt)], [math.sin(tilt), math.cos(tilt)]]
        Mx[:3, 3] = at
        with m.within(Mx):
            rows = []
            for j in range(k + 1):
                v = -1 + 2 * j / k
                q = max(0.0, 1 - abs(v) ** 5) ** 0.25
                row = []
                for i in range(2 * n):
                    a = i / (2 * n) * TAU
                    cx, cz = math.copysign(abs(math.cos(a)) ** 0.35, math.cos(a)), math.copysign(abs(math.sin(a)) ** 0.6, math.sin(a))
                    bol = 0.030 * max(0, abs(cx) - 0.55) / 0.45 * (cz > 0) + 0.004 * math.cos(v * 14) * (cz > 0.5) * (abs(cx) < 0.6)
                    row.append((cx * wide / 2 * (0.9 + 0.1 * q), cz * thick / 2 * (0.35 + 0.65 * q) + bol * q, v * long / 2))
                rows.append(row)
            m.grid('seats', 'lining dark', rows, closed=True, outward=True, caps=True, angle=70)
    pad((x, y + 0.22, c.Z(f - 0.06)), -0.10, w, 0.52, 0.17)
    pad((x, y + 0.52 - low * 0.6, c.Z(f + 0.27 - low * 0.3)), -HALF + 0.25, w, 0.64 - low, 0.15)
    top = y + 0.90 - low * 1.35
    f -= low * 0.5
    for d in (-0.05, 0.05):
        m.rod('seats', 'alloy', (x + d, top - 0.10, c.Z(f + 0.345)), (x + d, top + 0.02, c.Z(f + 0.365)), 0.006, around=8)
    m.box('headrests', 'lining dark', (x, top + 0.045, c.Z(f + 0.365)), (0.25, 0.155, 0.09), 0.036)


def under(m, c, ra):
    s = c.s
    y = s['floor']
    for q in m.sides():
        fs = [0.16, s['front'] - ra, s['front'] + ra, s['rear'] - ra, s['rear'] + ra, c.L - 0.14]
        for a, b, w in ((fs[0], fs[1], 0.62), (fs[1] - 0.01, fs[2] + 0.01, 0.50), (fs[2], fs[3], 0.80), (fs[3] - 0.01, fs[4] + 0.01, 0.50), (fs[4], fs[5], 0.62)):
            m.box('pan', 'black', (w / 2, y + 0.03, c.Z((a + b) / 2)), (w, 0.02, b - a), 0.003)
        for f in (s['front'], s['rear']):
            m.rod('axles', 'cast', (0.05, s['tire'], c.Z(f)), (s['track'] - 0.06, s['tire'], c.Z(f)), 0.03 if c.name != 'pickup' else 0.045, around=14)
            m.coil('springs', 'cast', (0.52, s['tire'] + 0.02, c.Z(f) + 0.08), (0.50, s['tire'] + 0.34, c.Z(f) + 0.04), 0.05, 0.007, 5)


def bed(m, c, belt):
    """The pickup's bed: ribbed floor, sides, wheel boxes, and rubber along the rails."""
    s = c.s
    f0, f1 = s['bed'][0] + 0.02, s['bed'][1] - 0.04
    y, top = 0.72, belt(4.6) - 0.004
    m.box('bed', 'black', (0, y - 0.02, c.Z((f0 + f1) / 2)), (1.66, 0.03, f1 - f0), 0.003)
    for i in range(13):
        m.box('bed', 'black', (-0.72 + i * 0.12, y + 0.004, c.Z((f0 + f1) / 2)), (0.05, 0.022, f1 - f0 - 0.04), 0.006)
    m.box('bed', 'body', (0, (y + top) / 2, c.Z(f0)), (1.74, top - y, 0.035), 0.008)
    m.box('bed', 'black', (0, (y + top) / 2, c.Z(f1)), (1.66, top - y - 0.02, 0.03), 0.006)
    for q in m.sides():
        m.box('bed', 'black', (0.835, (y + top) / 2, c.Z((f0 + f1) / 2)), (0.02, top - y, f1 - f0), 0.004)
        m.box('bed', 'black', (0.72, y + 0.10, c.Z(s['rear'])), (0.24, 0.22, 0.86), 0.05)
        m.box('bed rails', 'black', (0.878, top + 0.026, c.Z((f0 + f1) / 2)), (0.135, 0.018, f1 - f0 + 0.03), 0.007)
        for f in (f0 + 0.25, f1 - 0.25):
            m.tube('bed', 'alloy', [(0.826, y + 0.30, c.Z(f) - 0.03), (0.805, y + 0.30, c.Z(f) - 0.02), (0.800, y + 0.30, c.Z(f)), (0.805, y + 0.30, c.Z(f) + 0.02), (0.826, y + 0.30, c.Z(f) + 0.03)], 0.006, around=8, smooth_path=12)


def wheel(name):
    """A wheel about its own middle, its outside to +x: a tire with its grooves and blocks, a cast rim with split spokes, brake and nuts."""
    from wheels import ring
    s, m = SPECS[name], Model('wheel')
    R, w, r = s['tire'], s['tw'] / 2, s['rim']
    big = name == 'pickup'
    side = [(w * 0.80, r - 0.004), (w * 0.88, r + 0.004), (w * 0.93, r + 0.014), (w * 1.02, r + 0.036), (w * 1.06, r + (R - r) * 0.52), (w * 1.02, R - 0.026), (w * 0.96, R - 0.011), (w * 0.88, R - 0.004)]
    out = list(side)
    for q in (0.52, 0.17):
        out += [(w * q + 0.0055, R - 0.0008), (w * q + 0.0042, R - 0.0085), (w * q - 0.0042, R - 0.0085), (w * q - 0.0055, R - 0.0006)]
    prof = out + [(-a, b) for a, b in out[::-1]]
    around, rows = 144, []
    for i in range(around + 1):
        a = i / around * TAU
        row = []
        for k, (x, q) in enumerate(prof):
            # Notches across the shoulders, off beat from one side to the other.
            cut = 0.0
            if abs(x) > w * 0.62 and q > R - 0.03:
                cut = (0.004 if not big else 0.010) if (i + (1 if x > 0 else 3)) % 4 == 0 else 0
            row.append((x, (q - cut) * math.cos(a), (q - cut) * math.sin(a)))
        rows.append(row)
    m.grid('tires', 'tire', rows, outward=False, angle=26)
    for sx in (1, -1):
        rr = [[(sx * (w * 1.055 + h), (r + (R - r) * 0.42 + d) * math.cos(i / 64 * TAU), (r + (R - r) * 0.42 + d) * math.sin(i / 64 * TAU)) for d, h in ((-0.004, -0.003), (-0.002, 0.001), (0.002, 0.001), (0.004, -0.003))] for i in range(65)]
        m.grid('tires', 'tire', rr if sx < 0 else [q[::-1] for q in rr], outward=False, angle=60)
    ring(m, 'rims', 'alloy', [(w * 0.90, r - 0.004), (w * 0.94, r + 0.004), (w * 0.95, r - 0.002), (w * 0.90, r - 0.013), (w * 0.72, r - 0.020), (w * 0.45, r - 0.040), (-w * 0.6, r - 0.046), (-w * 0.9, r - 0.010)], around=72)
    # Spokes: five, each split in two toward the rim, dished in to the hub.
    hub, n = 0.070, 5 if not big else 6
    for i in range(n):
        base = i / n * TAU + HALF
        for sgn in (-1, 1):
            rows = []
            for j in range(9):
                t = j / 8
                q = hub * 0.72 + (r - 0.012 - hub * 0.72) * t
                a = base + sgn * (0.055 + 0.17 * t ** 1.2) * (5 / n)
                x = w * (0.62 + 0.26 * t ** 1.5) - 0.010 * math.sin(math.pi * t)
                half = 0.0185 - 0.004 * t
                deep = 0.030 - 0.010 * t
                d, tn = np.array([0, math.cos(a), math.sin(a)]), np.array([0, -math.sin(a), math.cos(a)])
                ctr = d * q + np.array([x, 0, 0])
                rows.append([tuple(ctr + tn * h * half + np.array([u * deep, 0, 0])) for h, u in ((-1.05, -1), (-0.86, -0.18), (-0.62, 0.0), (0.62, 0.0), (0.86, -0.18), (1.05, -1))])
            m.grid('rims', 'alloy', rows, closed=True, outward=True, caps=True, angle=38)
    m.turned('rims', 'alloy', [(hub * 1.12, -0.03), (hub * 1.10, -0.006), (hub, 0.002), (0.040, 0.004), (0.036, -0.004)], (w * 0.62, 0, 0), (1, 0, 0), around=44)
    m.turned('caps', 'black gloss', [(0.034, -0.01), (0.034, 0.003), (0.029, 0.007), (0.0, 0.009)], (w * 0.62, 0, 0), (1, 0, 0), around=32)
    m.turned('caps', 'chrome', [(0.018, 0.0), (0.018, 0.010), (0.014, 0.012), (0.0, 0.0125)], (w * 0.62, 0, 0), (1, 0, 0), around=24)
    for i in range(5):
        a = (i + 0.5) / 5 * TAU + HALF
        m.turned('nuts', 'bolt', [(0.0105, -0.012), (0.0105, 0.004), (0.008, 0.008), (0.0, 0.009)], (w * 0.62, 0.0535 * math.cos(a), 0.0535 * math.sin(a)), (1, 0, 0), around=6, angle=20)
    # The brake behind them.
    ring(m, 'brakes', 'cast', [(w * 0.20, r * 0.70), (w * 0.26, r * 0.70), (w * 0.26, 0.05), (w * 0.40, 0.05), (w * 0.40, 0.0)], around=48)
    with m.within(np.array([[1, 0, 0, w * 0.18], [0, 1, 0, 0.0], [0, 0, 1, -r * 0.62], [0, 0, 0, 1.0]])):
        m.box('brakes', 'red', (0, 0, 0), (0.07, 0.15, 0.055), 0.014)
    return m


def models(name):
    """Everything of one car: [(model, where, left or right)]."""
    s = SPECS[name]
    c, w = build(name), wheel(name)
    Z = lambda f: s['long'] / 2 - f
    return c, w, [(sx * s['track'], s['tire'], Z(f), sx) for f in (s['front'], s['rear']) for sx in (1, -1)]
