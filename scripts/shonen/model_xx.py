"""Model XX: a separate figure from the same pipeline, designed to be drawn as a black-and-white manga panel
(manga.py): shaggy black hair hanging over a pale, hollow-eyed face, stitches down one cheek, a slight build and
black clothes with a white sash and wraps.

Like the heroine he is drawn in the fighter's design coordinates (millimetres, y up, +z toward the viewer) with his
own face, brows, eyes and hair (`configure`, `tresses`), then retargeted to his own proportions (`retarget`), so he
takes every pose the fighter does. The fighter and the heroine are untouched by any of it.
"""

import numpy as np
from numpy import pi

import heroine
import portrait
import uniform
from heroine import CENTER, SKULL, on_skull, toward
from mane import cap, lock
from model import stroke

# A little shorter than the fighter, and slight: narrow shoulders and thin arms under a head large for them.
SCALE = 0.95
FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')

# The head's profile (as portrait.PROFILE's rows): hollow cheeks running straight down to a small, sharp chin.
PROFILE = [
    (1424,  2,  66,  62), (1428, 10, 75, 41), (1441, 23, 80,  15),
    (1455, 38,  81, -11), (1464, 48, 84, -25), (1472, 56, 86, -38),
    (1484, 66,  86, -68), (1498, 75, 88, -89), (1505, 79, 89, -94),
    (1512, 82,  90,-101), (1526, 86, 90,-113), (1546, 88, 88,-118),
    (1567, 89,  90,-119), (1590, 90, 88,-117), (1624, 86, 76,-106),
    (1656, 71,  52, -89), (1681, 42, 26, -64), (1690,  3,-14, -21),
]

# (The bright eye carries the brows, so it is built too; render.py shows one shape at a time.)
EYES = ('sunken', 'bright')


def bone_scale(name, head_bones):
    if name in head_bones:
        return (1.03, 1.03, 1.03)
    base = name.rstrip('LR') if name[-1:] in 'LR' else name
    base = base.rstrip('123')
    return {
        'hips': (0.92, 1, 0.92), 'spine': (0.86, 1, 0.86), 'chest': (0.86, 1, 0.86),
        'neck': (0.78, 1.04, 0.80), 'clavicle': (0.84, 1, 1), 'arm': (0.86, 1, 0.86), 'fore': (0.86, 1, 0.86),
        'hand': (0.92, 1, 0.92), 'thigh': (0.9, 1, 0.9), 'shin': (0.9, 1, 0.9),
        'foot': (0.94, 0.94, 0.94), 'toes': (0.94, 0.94, 0.94),
        **{f: (0.88, 1, 0.88) for f in FINGERS},
    }.get(base, (1, 1, 1))


# What the engine is told of him, written with his data (export.py): his name, that he is drawn as manga unless asked
# otherwise, and his colors for the other drawings (linear, as SHONEN_PALETTE in src/people/shonen.js).
ENGINE = dict(
    NAME='model xx', DRAWING='manga', IRIS=[.42, .40, .44],
    PALETTE={
        'skin': dict(lit=[.80, .72, .70], shade=[.60, .54, .62]),
        'hair': dict(lit=[.012, .012, .016], shade=[.30, .30, .34], rim=[.05, .05, .06]),
        'roots': dict(lit=[.006, .006, .008], shade=[.33, .30, .41]),
        'glint': dict(lit=[.16, .16, .19], shade=[.30, .30, .34]),
        'umber': dict(lit=[.30, .22, .24], shade=[.61, .50, .56]),
        'gi': dict(lit=[.020, .020, .024], shade=[.35, .35, .40]),
        'pants': dict(lit=[.020, .020, .024], shade=[.35, .35, .40]),
        'midnight': dict(lit=[.010, .010, .013], shade=[.35, .35, .40]),
        'rubber': dict(lit=[.030, .030, .034], shade=[.35, .35, .40]),
        **{k: dict(lit=[.80, .79, .78], shade=[.52, .50, .58])
           for k in ('belt', 'wraps', 'gold', 'edge', 'ivory', 'emblem')},
        'selvedge': dict(lit=[.22, .22, .24], shade=[.45, .45, .50]),
    })


def configure():
    """Set the modules he shares with the fighter to draw him (before building)."""
    uniform.FIT['bust'] = None
    portrait.set_profile(PROFILE)
    portrait.FACE = dict(brows='model_xx', eyes=EYES, smile=-.16)


def retarget(model, parts, skeleton):
    heroine.retarget(model, parts, skeleton, SCALE, bone_scale)


# ———————————————————————————————————————————————— his hair

def front(x, y):
    """How far forward the head comes at (x, y): the skull or the face, whichever is in front."""
    skull = CENTER[2] + SKULL[2]*np.sqrt(max(0, 1 - (x/SKULL[0])**2 - ((y-CENTER[1])/SKULL[1])**2))
    return max(skull, portrait.surface(x, y) if 1424 < y < 1688 else -1e9)


def hanging(model, a, end, lift, width, depth, flick, top=1.2, shine=0, lean=0.0):
    """A lock out of the crown at azimuth `a` (0 ahead, π behind), over the skull to its widest and hanging from there
    to the height `end`, its tip flicked out by `flick`."""
    out = np.array([np.sin(a), 0, np.cos(a)])
    along = np.array([np.cos(a), 0, -np.sin(a)])
    over = [on_skull(toward(a, e), lift*k) for e, k in ((top, .5), (.72, 1), (.25, 1))]
    y0 = over[-1][1]
    fall = [(0.45, .9, .3), (0.8, .62, .55), (1, .01, 1)]
    nodes = [(*p, width*w, depth*d) for p, w, d in zip(over, (.55, .95, 1), (.5, 1, 1))]
    for t, w, f in fall:
        p = over[-1] + out*(flick*f - 5*t) + along*(lean*t)
        p[1] = y0 + (end-y0)*t + (abs(flick)*.35 if t == 1 else 0)
        nodes.append((*p, max(.3, width*w), max(.2, depth*w)))
    lock(model, nodes, (out[0], .35, out[2]), shine=shine)


def tresses(model):
    """Shaggy, chin-length and badly cut: three layers hung from the crown, each shorter over the last, and a ragged
    fringe raked across the brow and one eye."""
    rng = np.random.default_rng(13)
    cap(model)
    # (Azimuths from behind one temple round the back to behind the other; the face is the fringe's.)
    for count, reach, end, spread, lift, width, depth, flick, top in [
            (15, 1.90, 1452, 24, 3, 27, 11, 13, 1.1),
            (13, 2.00, 1502, 24, 12, 30, 15, 27, 1.2),
            (11, 2.15, 1562, 20, 21, 32, 17, 38, 1.3)]:
        for i in range(count):
            a = pi + (i/(count-1)*2 - 1)*reach + rng.normal(0, .05)
            hanging(model, a, end + rng.uniform(-spread, spread), lift, width*rng.uniform(.8, 1.15), depth,
                    flick*rng.uniform(.2, 2.0), top, shine=.6, lean=rng.uniform(-34, 34))
    # Tufts broken loose at the crown.
    for a, e, reach, lean in [(-.5, 1.2, 44, -30), (.7, 1.15, 40, 34), (2.4, 1.0, 48, 30), (-2.3, 1.05, 46, -26),
                              (3.1, .9, 42, 8)]:
        d = toward(a, e)
        root, side = on_skull(toward(a, e+.25), 4), np.array([np.cos(a), 0, -np.sin(a)])
        lock(model, [(*root, 20, 9), (*(on_skull(d, 18) + side*lean*.3), 23, 13),
                     (*(on_skull(toward(a, e-.3), reach*.8) + side*lean*.8), 12, 8),
                     (*(on_skull(toward(a, e-.42), reach*1.25) + side*lean*1.4), .3, .2)], d, shine=.6)
    # The fringe, from a part over his left eye: x at the brow and at the tip, the tip's height, half-width, lift.
    for x0, x1, y1, w, lift in [
            (-44, -98, 1500, 19, 15), (-36, -82, 1520, 20, 20), (-29, -66, 1548, 19, 18), (-21, -40, 1531, 18, 24),
            (-13, -24, 1562, 17, 19), (-4, -9, 1541, 16, 25), (6, 4, 1570, 15, 19), (15, 21, 1553, 14, 23),
            (24, 41, 1576, 16, 18), (31, 62, 1563, 18, 22), (38, 80, 1532, 19, 18), (45, 97, 1505, 19, 14),
            (-24, -52, 1518, 6, 28), (10, 14, 1528, 5, 28), (34, 71, 1541, 6, 27)]:
        nodes = []
        for t, k, wt in [(0, .4, .6), (.3, 1, 1), (.6, 1, .85), (.85, .85, .45), (1, .75, .02)]:
            x = x0 + (x1-x0)*t**.9
            y = 1688 + (y1-1688)*t**1.25
            nodes.append((x, y, front(x, y) + lift*k, max(.3, w*wt), max(.2, w*.5*wt)))
        lock(model, nodes, (np.sin(x1/90)*.8, .3, 1), shine=.8)
    # Long locks before the ears, down past the jaw.
    for s, dy in ((-1, 0), (1, 10)):
        for p in [
            [(56, 1676, 42, 14, 9), (88, 1626, 52, 19, 11), (98, 1560, 48, 17, 10), (92, 1496, 45, 11, 8),
             (74, 1446+dy, 52, .3, .2)],
            [(64, 1668, 28, 14, 9), (97, 1618, 36, 18, 11), (106, 1550, 30, 16, 10), (104, 1492, 24, 11, 8),
             (116, 1450+dy, 22, .3, .2)],
        ]:
            lock(model, [(s*x, y, z, w, d) for x, y, z, w, d in p], (s*.75, 0, .66), shine=.6)
    stitches(model)


# ———————————————————————————————————————————————— the stitches

def stitches(model):
    """A cut down his left cheek and another off the corner of his mouth, sewn up with thread; two crossed pins."""
    for path, count in [([(57, 1512), (51, 1497), (45, 1483), (38, 1471)], 6), ([(27, 1476), (33, 1480), (40, 1488)], 0)]:
        p = np.array(path, float)
        portrait.mark(model, 'stitches', 'ink', [(x, y, .5 if 0 < i < len(p)-1 else .1)
                                                 for i, (x, y) in enumerate(p)], 1.2)
        t = np.linspace(0, len(p)-1, count+2)[1:-1]
        for k in t:
            x, y = (np.interp(k, range(len(p)), p[:, j]) for j in (0, 1))
            i = min(int(k), len(p)-2)
            d = (p[i+1]-p[i])/np.linalg.norm(p[i+1]-p[i])
            n = np.array([-d[1], d[0]])*4.6 + d*.8
            portrait.mark(model, 'stitches', 'ink', [(x-n[0], y-n[1], .2), (x, y, .72), (x+n[0], y+n[1], .2)], 1.5)
    # Across a lock of the fringe over his left temple.
    for cx, cy in ((60, 1628), (71, 1609)):
        z = front(cx, cy) + 37
        for s in (-1, 1):
            nodes = [(cx-8, cy-8*s, z+4, 1.1), (cx, cy, z+4+s*.6, 1.3), (cx+8, cy+8*s, z, 1.1)]
            model.loft('pins', 'ivory', stroke(nodes, (.5, .2, .8), steps=2), 'head')
