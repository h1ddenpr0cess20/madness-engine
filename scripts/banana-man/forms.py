"""
The banana man's forms, as signed distance fields laid out over the drawing.

The space is the drawing's: one unit is 100 of its pixels, x to the right, z up, and y away from the viewer, so a form's
outline seen along +y falls on the drawing's own. Places are given as `at(px, py, y)`, in the drawing's pixels.
"""
import math

import numpy as np
from numba import njit, prange
from skimage.measure import marching_cubes


LINE = .016      # Half the drawing's outline: the forms are laid out to its inner edge, and stand out to its middle.


def at(px, py, y=0.0):
    return np.array(((px - 200) / 100, y, (200 - py) / 100))


# --- fields --------------------------------------------------------------------------------------------------------

def ellipsoid(p, c, r):
    r = np.array(r, float)
    q = p - np.array(c)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def capsule(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def join(k, *fields):
    out = fields[0]
    for f in fields[1:]:
        out = smin(out, f, k)
    return out


def spline(points, n):
    """`n` rows down a Catmull-Rom curve through `points` (each row's every column)."""
    p = np.array(points, float)
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    t = np.linspace(0, len(p) - 3 - 1e-9, n)
    i = t.astype(int)
    f = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


@njit(parallel=True, fastmath=True, cache=True)
def _sweep(p, c, r, n, flat):
    out = np.empty(len(p), np.float64)
    which = np.empty(len(p), np.int64)
    for i in prange(len(p)):
        best, k = 1e9, 0
        for j in range(len(c)):
            x, y, z = p[i, 0] - c[j, 0], p[i, 1] - c[j, 1], p[i, 2] - c[j, 2]
            a = x * n[j, 0] + y * n[j, 1] + z * n[j, 2]
            d = np.sqrt(x * x + y * y + z * z + a * a * (flat[j] * flat[j] - 1)) - r[j]
            if d < best:
                best, k = d, j
        out[i], which[i] = best, k
    return out, which


def sweep(p, c, r, n=None, flat=None):
    """Balls of radius `r` down the points `c`, each flattened `flat` times along its `n`."""
    n = np.zeros_like(c) if n is None else n
    flat = np.ones(len(c)) if flat is None else np.broadcast_to(np.asarray(flat, float), len(c)).copy()
    d, k = _sweep(p.reshape(-1, 3).astype(float), c.astype(float), r.astype(float), n.astype(float), flat)
    return d.reshape(p.shape[:-1]), k.reshape(p.shape[:-1])


def tube(p, rows, n=60):
    """A round tube down (px, py, y, radius in pixels) rows."""
    s = spline(rows, n)
    c = np.stack([(s[:, 0] - 200) / 100, s[:, 2], (200 - s[:, 1]) / 100], -1)
    return sweep(p, c, s[:, 3] / 100)[0]


# --- the banana ----------------------------------------------------------------------------------------------------

# Down his middle: where, how deep and how thick. He leans back, and his foot of a tip swings out in front.
AXIS = ((187, 100, .10, 50), (185, 135, .10, 58), (183, 172, .10, 61), (182, 205, .08, 61.5), (185.5, 232, .05, 61.5), (194, 258, -.02, 57),
        (210, 283, -.12, 50), (230, 303, -.24, 35.5), (249, 319, -.35, 20.5), (258.5, 326, -.41, 12.5), (266, 331.5, -.45, 9))
S = spline(AXIS, 700)
CENTERS = np.stack([(S[:, 0] - 200) / 100, S[:, 2], (200 - S[:, 1]) / 100], -1)
RADII = S[:, 3] / 100
TANGENT = np.gradient(CENTERS, axis=0)
TANGENT /= np.linalg.norm(TANGENT, axis=1, keepdims=True)
TOWARD = np.array((0, -1.0, 0)) - TANGENT * -TANGENT[:, 1:2]        # To the viewer, square to the axis.
TOWARD /= np.linalg.norm(TOWARD, axis=1, keepdims=True)
ACROSS = np.cross(TOWARD, TANGENT)                                   # To the drawing's right (and up, by the tip).
ACROSS *= np.sign(ACROSS[:, :1])
# His five ridges, by their bearing round him from the right, toward the viewer. The drawing shows the first two.
RIDGES = [math.radians(54 + 72 * k) for k in range(5)]
FACETED = np.interp(CENTERS[:, 2], (-1.3, -1.0, -.35, .1), (.5, .62, .55, 0))


def round_him(p, k):
    """The bearing round the axis of points `p`, whose nearest centers are `k`."""
    q = p - CENTERS[k]
    return np.arctan2((q * TOWARD[k]).sum(-1), (q * ACROSS[k]).sum(-1))


def banana(p):
    d, k = sweep(p, CENTERS, RADII)
    a = (round_him(p, k) - RIDGES[0]) % math.radians(72) - math.radians(36)
    flat = 1 - math.cos(math.radians(36)) / np.cos(a)
    flat = flat - 0.05 * np.exp(-((np.abs(a) - math.radians(36)) / .08) ** 2) * -1    # The ridge itself a little blunted.
    return d + np.clip(flat, 0, 1) * FACETED[k] * RADII[k] * 0.7


# --- the head ------------------------------------------------------------------------------------------------------

YAW, ROLL = math.radians(23), math.radians(6)       # He looks to the viewer's right, his crown tipped after.
HEAD = at(194, 140, .02)
_c, _s, _cr, _sr = math.cos(YAW), math.sin(YAW), math.cos(ROLL), math.sin(ROLL)
TURN = np.array(((_c, -_s, 0), (_s, _c, 0), (0, 0, 1))) @ np.eye(3)
TURN = np.array(((_cr, 0, _sr), (0, 1, 0), (-_sr, 0, _cr))) @ TURN     # Head space to the drawing's.


def head_space(p):
    return (p - HEAD) @ TURN


def from_head(q):
    return np.asarray(q, float) @ TURN.T + HEAD


def mirrored(p):
    """The same place on the other side of his face."""
    return from_head(head_space(p) * (-1, 1, 1))


def face(p):
    q = head_space(p)
    s = np.stack([np.abs(q[..., 0]), q[..., 1], q[..., 2]], -1)     # One side does for both.
    d = join(.25, ellipsoid(q, (0, .06, .32), (.565, .55, .62)), ellipsoid(q, (0, .0, -.18), (.575, .56, .50)))
    # The heavy lower face: jowls, the chin's ball, and the roll under them.
    d = smin(d, ellipsoid(s, (.30, -.26, -.42), (.24, .24, .27)), .16)
    d = smin(d, ellipsoid(q, (0, -.17, -.60), (.49, .42, .27)), .07)
    d = smin(d, ellipsoid(q, (0, -.40, -.55), (.265, .225, .245)), .05)
    # The muzzle, cheeks and brow.
    d = smin(d, ellipsoid(q, (0, -.46, -.28), (.21, .15, .16)), .10)
    d = smin(d, ellipsoid(s, (.31, -.35, -.05), (.20, .13, .17)), .14)
    d = smin(d, capsule(s, (.07, -.52, .255), (.31, -.44, .28), .055, .045), .08)
    # The eyes: sockets, balls, lids over them and the bags under.
    d = smax(d, -ellipsoid(s, (.21, -.585, .135), (.145, .10, .075)), .08)
    ball = ellipsoid(s, (.21, -.435, .13), (.115, .10, .09))
    lid = smax(ellipsoid(s, (.21, -.435, .135), (.135, .118, .103)), -(s[..., 2] - .150 + .25 * np.abs(s[..., 0] - .20)), .015)
    d = join(.015, d, ball)
    d = smin(d, lid, .03)
    d = smin(d, ellipsoid(s, (.215, -.475, .035), (.125, .055, .048)), .035)
    # The nose, with its wings and nostrils.
    d = smin(d, capsule(q, (0, -.53, .22), (0, -.70, -.08), .045, .085), .08)
    d = smin(d, ellipsoid(q, (0, -.715, -.115), (.105, .105, .09)), .06)
    d = smin(d, ellipsoid(s, (.115, -.60, -.135), (.065, .095, .07)), .035)
    d = smax(d, -ellipsoid(s, (.06, -.67, -.215), (.036, .055, .035)), .03)
    # The folds from the nose round the mouth, and the mouth, turned down.
    d = smax(d, -capsule(s, (.185, -.60, -.10), (.285, -.555, -.36), .018, .022), .07)
    arch = np.stack([q[..., 0], q[..., 1], q[..., 2] + 1.5 * q[..., 0] ** 2], -1)
    d = smax(d, -capsule(arch, (-.20, -.62, -.375), (.20, -.62, -.375), .016, .016), .05)
    d = smin(d, capsule(arch, (-.12, -.585, -.415), (.12, -.585, -.415), .03, .03), .05)
    # The scowl between his brows.
    d = smax(d, -capsule(s, (.045, -.60, .22), (.05, -.60, .36), .012, .010), .04)
    # The ears, mostly under his hair.
    ear = smax(ellipsoid(s, (.60, .11, -.06), (.075, .12, .21)), -ellipsoid(s, (.68, .06, -.04), (.05, .07, .13)), .04)
    return smin(d, ear, .04)


def skin(p):
    return smin(face(p), banana(p), .05)


def stem(p):
    """The black end of him."""
    a, b = CENTERS[-1], CENTERS[-1] + TANGENT[-1] * .035
    return smax(capsule(p, a, b, .085, .080), (p - b) @ TANGENT[-1] - .05, .03)


# --- hair ----------------------------------------------------------------------------------------------------------

DOME = at(187, 73, .10)


def over(px, py, lift=0.0):
    """How deep the front of his head of hair is, there."""
    x, z = (px - 186) / 74, (py - 95) / 92
    return .12 - .74 * math.sqrt(max(0, 1 - x * x - z * z)) - lift


def lock(p, rows, thick=.45, n=48):
    """A lock of hair down (px, py, half its width in pixels[, lift[, y]]) rows, flat to his head."""
    rows = [(*r[:2], r[4] if len(r) > 4 else over(*r[:2], r[3] if len(r) > 3 else 0), r[2]) for r in rows]
    s = spline(rows, n)
    c = np.stack([(s[:, 0] - 200) / 100, s[:, 2], (200 - s[:, 1]) / 100], -1)
    out = c - at(187, 105, .12)
    t = np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    out -= t * (out * t).sum(1, keepdims=True)
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    return sweep(p, c, np.maximum(s[:, 3], .4) / 100, out, 1 / thick)[0] * thick ** .5


# The drawing's locks. First those over his brow and temple, then the tuft on the far side.
FORELOCK = ((238, 55, 3, .0), (236, 45, 7.5, .06), (222, 31, 11, .08), (201, 29, 11.5, .09), (184, 44, 11, .08), (174, 66, 9, .06), (169, 84, 6.5, .04), (157.5, 100.5, .8, .02))
SWEPT = (((232, 38, 7, .02), (214, 24, 9, .03), (188, 25, 12, .04), (165, 42, 14, .04), (147, 64, 12, .04), (130, 77, 6.5, .03), (113.5, 80.5, .8, .02)),
         ((205, 20, 8, .0), (180, 22, 9, .0), (155, 38, 11, .0), (137, 57, 11, .01), (124, 72, 7, .0), (114, 80, .8, .02)),
         ((176, 60, 9, .02), (160, 78, 11, .02), (141, 90, 9.5, .02), (120, 101, 6.5, .02), (103, 103.5, .8, .02)),
         ((165, 82, 9, .01), (149, 98, 9.5, .01), (131, 111, 9, .01), (114, 120, 5, .01), (100, 122.8, .8, .02)),
         ((155, 92, 5, .0), (147, 106, 6, .0), (138, 117, 6.5, .0), (127, 124, 4, .0)))
TUFT = (((244, 52, 7, 0, -.10), (258, 58, 13, 0, .0), (264, 78, 13.5, 0, .06), (261, 100, 11.5, 0, .10), (257, 120, 6, 0, .13), (256, 127, 2, 0, .14)),
        ((240, 58, 5, 0, -.12), (249, 48, 7, 0, -.06), (262, 51, 9, 0, .02), (270.5, 68, 8, 0, .08), (270, 90, 8, 0, .12), (264, 112, 7, 0, .15), (258, 127, 2, 0, .16)),
        ((238, 64, 5, 0, -.18), (247, 62, 7, 0, -.14), (257, 74, 8, 0, -.06), (262, 94, 8, 0, .02), (259, 114, 6, 0, .08), (256, 126, 2, 0, .1)))


def side_hair(p):
    """Behind his ears and round the nape: a mantle of hair over the banana's back, parted into hanging locks."""
    q = head_space(p)
    c = at(184, 140, .12)
    bearing = np.arctan2(q[..., 0], q[..., 1])           # 0 at the back of his head, + to his left.
    wave = np.abs(np.sin(bearing * 6.5 + .5 * np.sin(p[..., 2] * 3)))
    hem = -.47 + .10 * (1 - np.abs(np.cos(bearing * 3.25 + .4))) + .06 * wave
    d = ellipsoid(p, c + (0, 0, .06), (.70, .70, .95)) - .035 * wave * np.clip((.9 - q[..., 2]) / .7, 0, 1)
    d = smax(d, -(q[..., 2] - hem), .06)
    # In front it stops at the ear, on the far side as on the near.
    near = np.where(q[..., :1] > 0, mirrored(p), p)
    front = np.maximum(near[..., 0] - at(129, 0)[0], -near[..., 1] - .10 + 1e3 * (near[..., 0] < -9))
    d = smax(d, np.minimum(front, .10 - near[..., 1] + 0 * front) * (near[..., 1] < .2) - 1e3 * (near[..., 1] >= .2), .04)
    return d


def roots(p):
    """The hair rising from his hairline, in the shade under the forelock."""
    q = head_space(p)
    d = ellipsoid(q, (0, .06, .32), (.585, .57, .645))
    d = np.maximum(d, -(p[..., 2] - at(0, 64)[2] + .10 * (p[..., 0] - .1) ** 2))
    return np.maximum(d, np.maximum(np.abs(p[..., 0] - at(207, 0)[0]) - .36, p[..., 1] + .1))


def hair(p):
    q = head_space(p)
    dome = ellipsoid(p, DOME, (.535, .60, .565))
    dome = smin(dome, ellipsoid(q, (0, .22, .30), (.57, .55, .60)), .12)
    # Cut away over his brow, to the roots under the forelock, and off the face.
    dome = smax(dome, -ellipsoid(p, at(212, 60, -.58), (.30, .30, .29)), .05)
    dome = smax(dome, -capsule(p, at(186, 66, -.50), at(236, 66, -.36), .21, .17), .03)
    dome = smax(dome, -(q[..., 2] - np.interp(q[..., 1], (-.35, -.05, .15, .4), (.80, .50, .15, -.05))), .05)
    d = smin(dome, side_hair(p), .10)
    d = smin(d, ellipsoid(p, at(243, 78, .26), (.27, .34, .37)), .08)       # Fuller on the far side, behind the tuft.
    for rows in SWEPT:
        d = smin(d, lock(p, rows), .012)
    for rows in TUFT:
        d = smin(d, lock(p, rows, .7), .015)
    # Behind the ear: the strands that hang past his shoulder, and their tips.
    for rows in (((117, 112, 8, 0, -.10), (114, 135, 7, 0, -.10), (109, 152, 4, 0, -.05), (102.5, 162, .8, 0, 0)),
                 ((122, 112, 9, 0, -.05), (119, 145, 10, 0, -.05), (118.5, 170, 9, 0, 0), (120, 184, 4, 0, .05)),
                 ((124, 135, 5, 0, .10), (126, 155, 5, 0, .10), (134.5, 166, .8, 0, .06))):
        d = smin(d, lock(p, rows, .8), .012)
    # The far side of his brow is clear of it, up to the tuft.
    brow = np.interp(-p[..., 2], (-1.36, -1.28, -1.13, -.90), (.47, .53, .55, .585)) - p[..., 0]
    d = np.where((p[..., 2] < 1.38) & (p[..., 0] > .2) & (p[..., 1] < .4), smax(d, brow, .03), d)
    return smin(d, lock(p, FORELOCK, .55), .01)


# --- limbs ---------------------------------------------------------------------------------------------------------

# Drawing's left (his right, the near side), then the drawing's right.
ARMS = {'R': ((140, 187, .10, 7), (120, 192, -.10, 6.8), (103, 203, -.26, 6.8), (91, 220, -.30, 6.8), (85.5, 235, -.32, 6.8), (84.5, 245.5, -.33, 6.8)),
        'L': ((236, 184, .10, 6.6), (247, 197, .08, 6.6), (258, 210.5, .04, 6.6), (269.5, 224, 0, 6.6), (284, 243, -.05, 6.6))}
LEGS = {'R': ((171, 278, -.12, 9), (165, 297, -.29, 8), (162, 313, -.32, 7.6), (157, 326, -.32, 7.4), (152.5, 341, -.32, 7.6)),
        'L': ((226, 292, .16, 8), (233, 312, .20, 7.6), (236, 330, .22, 7.2), (236, 344, .22, 7.4))}


def arm(side):
    return lambda p: tube(p, ARMS[side])


def leg(side):
    return lambda p: tube(p, LEGS[side])


def ring(p, c, axis, big, small, squash=1.0):
    """A cuff: a fat roll round `axis`, its hole filled."""
    axis = np.array(axis, float) / np.linalg.norm(axis)
    q = p - c
    h = q @ axis
    out = np.linalg.norm(q - h[..., None] * axis, axis=-1)
    d = np.hypot(np.maximum(out - (big - small), 0), h * squash) - small
    return d


CUFFS = {'arm R': (at(85, 254, -.33), (.02, -.50, 1), .145, .063), 'arm L': (at(286, 247, -.06), (-.50, .22, .95), .142, .062),
         'leg R': (at(150.3, 347, -.32), (.24, -.50, 1), .137, .064), 'leg L': (at(235.5, 348, .22), (.02, -.50, 1), .137, .064)}


def cuff(name):
    return lambda p: ring(p, *CUFFS[name])


# Each glove's palm, (center, radii), and its digits, thumb first.
GLOVES = {
    'R': ((at(87, 275, -.34), (.150, .105, .155)), (at(88, 263, -.33), (.115, .085, .08)),
          (((95, 268, -.37, 6), (101, 276, -.41, 6), (106, 284, -.43, 5.5), (110, 288.5, -.43, 5)),
           ((94, 280, -.35, 7.2), (96.5, 294, -.36, 6.2), (96.5, 307, -.38, 4.8)),
           ((85, 282, -.34, 7), (85, 296, -.35, 5.8), (87, 304.5, -.37, 4.4)),
           ((77, 278, -.32, 6.6), (73.5, 290, -.32, 5.6), (75, 298, -.34, 4.2)))),
    'L': ((at(298, 264, -.08), (.150, .105, .150)), (at(291, 257, -.07), (.10, .085, .09)),
          (((289, 262, -.12, 6), (285.5, 274, -.17, 6), (285.5, 284, -.19, 5.4), (287, 287, -.19, 4.8)),
           ((299, 270, -.09, 7.2), (302, 284, -.12, 6.6), (301.5, 292, -.14, 6), (300.5, 297, -.15, 5)),
           ((307, 268, -.07, 6.8), (312, 279, -.08, 6), (312.5, 289, -.09, 5), (312, 295, -.10, 3.6)),
           ((304, 268, .0, 6.4), (307, 280, .02, 5.6), (306.5, 291, .02, 4.4)))),
}


def glove(side):
    palm, heel, digits = GLOVES[side]

    def f(p):
        d = join(.08, ellipsoid(p, *palm), ellipsoid(p, *heel))
        fingers = join(.012, *(tube(p, rows, 32) for rows in digits[1:]))
        return smin(smin(d, fingers, .035), tube(p, digits[0], 32), .04)
    return f


SHOES = {'R': ((140, 363.5, -.32), (175, 364.5, -.42)), 'L': ((228.5, 363.5, .22), (267.5, 364.5, .12))}


def shoe(side):
    (hx, hy, hd), (tx, ty, td) = SHOES[side]
    heel, toe = at(hx, hy, hd), at(tx, ty, td)
    sole = at(0, 377.6)[2]

    def f(p):
        d = join(.12, ellipsoid(p, heel, (.125, .125, .145)), ellipsoid(p, toe, (.122, .150, .118)))
        d = smin(d, capsule(p, heel + (.05, 0, -.03), toe - (.05, 0, .02), .10, .105), .05)
        d = smin(d, capsule(p, heel + (.02, 0, .02), heel + (.10, 0, .16), .10, .085), .05)
        return smax(d, sole - p[..., 2], .05)
    return f


def box(*places, pad=.2):
    a = np.array(places)
    return a.min(0) - pad, a.max(0) + pad


def parts():
    """Every form: (name, field, its box's low and high corners, step)."""
    out = [('skin', skin, (-.95, -1.0, -1.45), (.85, .90, 1.75), .0125),
           ('stem', stem, *box(CENTERS[-1], pad=.16), .007),
           ('roots', roots, (-.35, -.7, 1.2), (.55, 0, 1.75), .0115),
           ('hair', hair, (-1.12, -.85, -.05), (.95, 1.0, 2.0), .0115)]
    for side in 'RL':
        out += [(f'arm {side}', arm(side), *box(*(at(*r[:3]) for r in ARMS[side]), pad=.12), .011),
                (f'leg {side}', leg(side), *box(*(at(*r[:3]) for r in LEGS[side]), pad=.12), .011),
                (f'arm cuff {side}', cuff(f'arm {side}'), *box(CUFFS[f'arm {side}'][0], pad=.24), .009),
                (f'leg cuff {side}', cuff(f'leg {side}'), *box(CUFFS[f'leg {side}'][0], pad=.24), .009),
                (f'glove {side}', glove(side), *box(GLOVES[side][0][0], pad=.44), .009),
                (f'shoe {side}', shoe(side), *box(*(at(*q) for q in SHOES[side]), pad=.26), .010)]
    return out


def mesh(field, lo, hi, step):
    lo, hi = np.array(lo, float), np.array(hi, float)
    axes = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
    value = np.stack([field(row) for row in grid])
    v, f, _, _ = marching_cubes(value, LINE, spacing=(step,) * 3)
    return v + lo, f[:, ::-1]


def normals(field, p, h=.006):
    g = np.stack([field(p + e) - field(p - e) for e in np.eye(3) * h], -1)
    return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)
