"""The curved surfaces the tractor's sheet metal is cut from: the cab and sleeper, the raised roof, the hood and bumper, and the side fairings.

They are worked out in `f`, meters back from the front of the bumper, and `y`, up from the road; the tractor's own z is `Z(f)`, from the middle
of its drive axles. Each chart's `find` gives the place on it that is at some f, x or y, which is how outlines are drawn on it.
"""
import math

import numpy as np


from shop import Chart, track

# The plan of the truck: 126 in. from bumper to back of cab with a 72 in. sleeper, on a 228 in. wheelbase.
NOSE = 7.05
FRONT = 1.25                    # the front axle, back from the bumper
WHEELBASE = 5.80
TIRE = 0.510
DOOR = (2.03, 3.02)             # the doors, front to back
BACK = 4.80                     # the back of the sleeper
SEAM = 2.93                     # where the roof is joined to the cab
TOP = 3.96
HEM = 0.87                      # where the hood meets the bumper


def Z(f):
    return NOSE - f


def smooth(a, b, v):
    t = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def table(points, n=2000):
    """A smooth function through points, for arrays."""
    fn = track(points)
    x = np.linspace(points[0][0], points[-1][0], n)
    y = np.array([fn(v) for v in x])
    return lambda v: np.interp(v, x, y)


# ———————————————————————————————————————————— the cab, sleeper and roof

P = 2.5
_th = np.linspace(0, math.pi / 2, 6001)
_x, _t = np.sin(_th) ** (2 / P), 1 - np.cos(_th) ** (2 / P)
_s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(_x) * 1.06, np.diff(_t) * 0.45))])
ARC = float(_s[-1])
_u = np.linspace(0, ARC, 3000)
_xu, _tu = np.interp(_u, _s, _x), np.interp(_u, _s, _t)

_lean = table([(0.9, 1.45), (1.6, 1.45), (1.90, 1.50), (2.03, 1.74), (2.10, 1.80), (2.40, 2.00), (2.72, 2.22), (2.93, 2.40)])
_FT, _Y0 = 4.35, 2.10


def front(y):
    """How far back the middle of the front is at height y."""
    y = np.asarray(y, float)
    t = np.clip((y - _Y0) / (TOP - _Y0), 0, 1)
    at = lambda q: 1 - np.sqrt(1 - q ** 1.9)
    t0 = (SEAM - _Y0) / (TOP - _Y0)
    a = (_FT - 2.40) / (1 - at(t0))
    return np.where(y <= SEAM, _lean(y), _FT - a * (1 - at(t)))


_wide = table([(0.9, 1.085), (1.6, 1.085), (2.05, 1.075), (2.45, 1.045), (2.93, 1.005)])


def width(y, f):
    """Half the width of the cab (at its full) at height y, f back: the sleeper stands out from behind the doors."""
    y, f = np.asarray(y, float), np.asarray(f, float)
    up = smooth(2.80, 3.05, y)
    a, b = 3.02 - 0.55 * up, 3.30 + 0.55 * up
    out = smooth(0, 1, (f - a) / (b - a)) * (0.135 + 0.055 * smooth(2.0, 2.93, y))
    w = np.where(y <= SEAM, _wide(y), 1.005 - 0.035 * (y - SEAM))
    top = np.clip((y - SEAM) / (TOP - SEAM), 0, 1)
    return (w + out) * np.maximum(1 - top ** 3.4, 0) ** (1 / 3.4)


DEEP = 0.45


_REACH, _FROM = 0.78, 2.20


def _along(a, end):
    """How far back of its corner, at `end`, the side is at `a` along the chart: from behind the doors' front on, the same at every height."""
    return np.where(a < _REACH, a * (_FROM + _REACH - end) / _REACH, _FROM + a - end)


def cab_at(u, y):
    u, y = np.asarray(u, float), np.asarray(y, float)
    s, a = np.where(u < 0, -1.0, 1.0), np.abs(u)
    x, t = np.interp(a, _u, _xu), np.interp(a, _u, _tu)
    f = front(y) + DEEP * t + _along(np.maximum(a - ARC, 0), front(y) + DEEP)
    return np.stack([s * x * width(y, f), y, Z(f)], 1)


CAB = Chart(cab_at, 1)


def cab_side(f, y):
    """Where on the cab's chart the left side is at (f, y)."""
    t, end = (f - float(front(y))) / DEEP, float(front(y)) + DEEP
    return (ARC + ((f - end) * _REACH / (_FROM + _REACH - end) if f < _FROM + _REACH else f - _FROM), y) if t >= 1 else (float(np.interp(max(t, 0), _tu, _u)), y)


def cab_front(x, y):
    """Where the cab's front is at (x, y)."""
    w = float(width(y, 2.0))
    return (math.copysign(float(np.interp(abs(x) / w, _xu, _u)), x), y)


def _cast(origin, way, inside, far=3.0):
    """How far along rays the surface of a solid is."""
    lo, hi = np.zeros(len(origin)), np.full(len(origin), far)
    for _ in range(36):
        mid = (lo + hi) / 2
        ok = inside(origin + way * mid[:, None])
        lo, hi = np.where(ok, mid, lo), np.where(ok, hi, mid)
    return origin + way * lo[:, None]


def _in_roof(p):
    x, y, f = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    t = np.clip((f - front(y)) / DEEP, 0, 1)
    nose = np.maximum(1 - (1 - t) ** P, 0) ** (1 / P)
    return (x < width(y, f) * nose) & (y < TOP) & (f > front(y))


_AXIS = 3.9


def roof_at(u, v):
    """The roof, swept up from the seam (v 0) to its middle (v 1.571) about a line down its middle."""
    u, v = np.asarray(u, float), np.asarray(v, float)
    base = cab_at(u, np.full_like(u, SEAM + 1e-6))
    base[:, 2] = Z(base[:, 2])
    o = np.stack([np.zeros_like(u), np.full_like(u, SEAM - 0.0), np.maximum(base[:, 2], _AXIS)], 1)
    d = base - o
    d[:, 1] = 0
    d /= np.linalg.norm(d, axis=1)[:, None]
    way = d * np.cos(v)[:, None] + np.array([0, 1.0, 0]) * np.sin(v)[:, None]
    p = _cast(o, way, _in_roof)
    return np.stack([p[:, 0], p[:, 1], Z(p[:, 2])], 1)


ROOF = Chart(roof_at, 1, 4e-3, math.pi / 2 - 0.012)

# ———————————————————————————————————————————— the hood and bumper

_crown = table([(0.0, 1.42), (0.15, 1.475), (0.40, 1.57), (0.90, 1.745), (1.40, 1.90), (1.90, 2.01)])
_hump = table([(0.0, 0.66), (0.30, 0.70), (0.90, 0.83), (1.50, 1.02), (1.90, 1.085)])
_fender = table([(0.0, 1.06), (0.30, 1.22), (0.70, 1.46), (1.25, 1.65), (1.60, 1.73), (1.90, 1.78)])
_body = table([(0.0, 1.14), (0.5, 1.195), (1.0, 1.205), (1.5, 1.19), (1.9, 1.115)])


def _soft_max(a, b, k):
    h = np.clip(0.5 + 0.5 * (a - b) / k, 0, 1)
    return b + (a - b) * h + k * h * (1 - h)


def _hood(p):
    """How far outside the hood a point is, nearly: the raised middle and the fenders, melted together, behind a bowed and leaning nose."""
    x, y, f = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    up = np.maximum(y - 0.80, 0)
    q = ((x / _hump(f)) ** 4 + (up / (_crown(f) - 0.80)) ** 4) ** 0.25
    mid = (q - 1) * 0.6
    q = ((x / _body(f)) ** 4.0 + (up / (_fender(f) - 0.80)) ** 2.5) ** (1 / 3.0)
    side = (q - 1) * 0.8
    out = -_soft_max(-mid, -side, 0.10)
    lean = 0.055 + 0.115 * smooth(0.55, 1.5, y) + 0.03 * smooth(0.5, 0.2, y)
    nose = lean + 0.62 * (x / 1.2) ** 3.0 + 0.05 * (x / 1.2) ** 2 - f
    return _soft_max(out, nose * 0.9, 0.075)


_MID = 1.30


def hood_at(u, v):
    """The hood (v over 0) and the bumper (under): u is round the nose from its middle, then back along the side; v is up."""
    u, v = np.asarray(u, float), np.asarray(v, float)
    s, a = np.where(u < 0, -1.0, 1.0), np.abs(u)
    turn = np.minimum(a / 1.15, math.pi / 2)
    f0 = _MID + np.maximum(a - 1.15 * math.pi / 2, 0)
    o = np.stack([np.zeros_like(a), HEM + np.minimum(v, 0), f0], 1)
    e = np.maximum(v, 0)
    way = np.stack([np.sin(turn) * np.cos(e), np.sin(e), -np.cos(turn) * np.cos(e)], 1)
    p = _cast(o, way, lambda q: _hood(q) < 0)
    return np.stack([s * p[:, 0], p[:, 1], Z(p[:, 2])], 1)



def looked_up(at, us, vs, n):
    """A chart's function read off a fine table of it (by cubics), which is far quicker than casting rays. It is the same both sides of u = 0."""
    (u0, u1), (v0, v1) = us, vs
    du, dv = (u1 - u0) / (n[0] - 1), (v1 - v0) / (n[1] - 1)
    U, V = np.meshgrid(np.linspace(u0, u1, n[0]), np.linspace(v0, v1, n[1]), indexing='ij')
    G = at(U.ravel(), V.ravel()).reshape(*n, 3)

    def weights(t):
        return np.stack([-0.5 * t + t * t - 0.5 * t ** 3, 1 - 2.5 * t * t + 1.5 * t ** 3, 0.5 * t + 2 * t * t - 1.5 * t ** 3, -0.5 * t * t + 0.5 * t ** 3], 1)

    def quick(u, v):
        u, v = np.asarray(u, float), np.asarray(v, float)
        a = np.clip((np.abs(u) - u0) / du, 1, n[0] - 3 + 0.9999)
        b = np.clip((v - v0) / dv, 1, n[1] - 3 + 0.9999)
        i, j = a.astype(int), b.astype(int)
        A, B = weights(a - i), weights(b - j)
        out = np.zeros((len(u), 3))
        for k in range(4):
            for m in range(4):
                out += G[i + k - 1, j + m - 1] * (A[:, k] * B[:, m])[:, None]
        out[:, 0] *= np.where(u < 0, -1, 1)
        return out
    return quick


hood_at = looked_up(hood_at, (-0.04, 2.5), (-0.68, math.pi / 2 + 0.03), (510, 460))
HOOD = Chart(hood_at, 1, 4e-3, math.pi / 2 - 0.012)


def finder(chart, us, vs, n=(260, 150)):
    """A function that finds the (u, v) of a chart where some of x, y and f are as asked: `find(x=…, y=…)`, `find(f=…, y=…)`."""
    U, V = np.meshgrid(np.linspace(*us, n[0]), np.linspace(*vs, n[1]))
    G = chart.at(U.ravel(), V.ravel())
    U, V = U.ravel(), V.ravel()

    def find(near=None, **want):
        axis = {'x': 0, 'y': 1, 'f': 2}
        k = [axis[a] for a in want]
        to = np.array([Z(w) if a == 'f' else w for a, w in want.items()], float)
        d = ((G[:, k] - to) ** 2).sum(1)
        if near is not None:
            d = d + 1e-3 * ((U - near[0]) ** 2 + (V - near[1]) ** 2)
        i = int(d.argmin())
        q = np.array([U[i], V[i]])
        for _ in range(12):
            e = 1e-3
            p = chart.at(np.array([q[0], q[0] + e, q[0]]), np.array([q[1], q[1], q[1] + e]))[:, k]
            J = np.stack([(p[1] - p[0]) / e, (p[2] - p[0]) / e], 1)
            if np.abs(to - p[0]).max() < 2e-5:
                break
            step = np.linalg.lstsq(J, to - p[0], rcond=None)[0]
            q = q + np.clip(step, -0.05, 0.05)
        return float(q[0]), float(q[1])
    return find


hood_find = finder(HOOD, (0.0, 2.45), (-0.66, 1.5), (260, 220))
roof_find = finder(ROOF, (0.0, 3.4), (0.0, 1.5))


def hood_round(degrees, y):
    """Where the hood is at a height, `degrees` round from its nose."""
    u = math.radians(degrees) * 1.15
    lo, hi = (-0.8, 0.0) if y < HEM else (0.0, 1.4)
    for _ in range(40):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if hood_at(np.array([u]), np.array([mid]))[0, 1] < y else (lo, mid)
    return u, lo


# ———————————————————————————————————————————— the side fairings

def skirt_at(f, y):
    f, y = np.asarray(f, float), np.asarray(y, float)
    x = 1.20 + 0.015 * smooth(1.8, 2.6, f) - 0.05 * smooth(0.55, 0.22, y) ** 2 - 0.02 * smooth(0.95, 1.10, y)
    return np.stack([x, y, Z(f)], 1)


SKIRT = Chart(skirt_at, 1)
