"""
The female Angst: the male Angst's female counterpart, in the same hand: the same cold eyes, a longer lash on them, finer brows,
a smaller chin, and his black hair left to grow, cut in layers round her face and falling thin to her collarbones.

She is drawn from what was traced for him (angst_male.py, angst_trace.json): his eye, opened wider, and his fringe, turned the
other way. So the light that is traced onto his face in the engine's noir drawing (shade.py, src/people/shonen/noir.js)
falls on hers as well. She has the heroine's bust and near enough her proportions.
"""

import numpy as np
from numpy import pi

import angst_male
import heroine
import portrait
import uniform
from heroine import CENTER, on_skull, toward
from mane import cap, lock

SCALE = .94
EYES = ('cold', 'bright', 'doe', 'round', 'calm', 'sharp', 'fierce', 'bold')
BARE_HANDS = True

# His head, narrower from the cheeks down, to a smaller chin.
PROFILE = [
    (1422,  3,  65.5,  61), (1426, 11.5, 75.5, 40), (1437, 25, 80.5,  15),
    (1451, 40,  82, -11), (1461, 50, 84.5, -25), (1470, 57.5, 85.5, -38),
    (1484, 67,  86, -68), (1498, 74.5, 88, -89), (1505, 78, 89, -94),
    (1512, 80.5,  90,-101), (1526, 84.5, 90,-113), (1546, 87, 88,-118),
    (1567, 87.5,  90,-119), (1590, 88.5, 88,-117), (1624, 85, 76,-106),
    (1656, 71,  52, -89), (1681, 42, 26, -64), (1690,  3,-14, -21),
]

ENGINE = dict(
    angst_male.ENGINE, NAME='angst_female', IRIS=[.085, .125, .175],
    OUTFIT=dict(uniform='street', shoes='skate', piercings=dict(browL='barbell'), close=1),
    PALETTE=dict(angst_male.ENGINE['PALETTE'], skin=dict(lit=[.90, .65, .48], shade=[.60, .47, .44])))


def bone_scale(name, head_bones):
    if name in head_bones:
        return (1., 1., 1.)
    base = name.rstrip('LR') if name[-1:] in 'LR' else name
    base = base.rstrip('123')
    return {
        'hips': (1.08, 1, 1.02), 'spine': (.74, 1, .80), 'chest': (.76, 1, .87),
        'neck': (.86, .78, .88), 'clavicle': (.72, 1, 1), 'arm': (.72, 1, .72), 'fore': (.74, 1, .74),
        'hand': (.86, .92, .86), 'thigh': (.96, 1.04, .95), 'shin': (.84, 1.04, .86),
        'foot': (.92, .92, .92), 'toes': (.92, .92, .92), **{f: (.82, .96, .82) for f in angst_male.FINGERS},
    }.get(base, (1, 1, 1))


# How much wider open than his her eye is, and how much larger the iris in it.
OPEN, IRIS = 1.42, 1.32


def configure():
    """Set the modules she shares with the others to draw her (before building)."""
    angst_male.configure()
    angst_male.WHORL = np.array([-14., 1719., -20.])
    uniform.FIT['bust'] = lambda x, y: .80*heroine.bust(x, y)
    portrait.set_profile(PROFILE)
    face, eye, t = portrait.FACE, portrait.EYE_STYLES['cold'], angst_male.traced()
    top, low = np.array(t['lid_top']), np.array(t['lid_low'])

    def lifted(points, heavier=1., by=1.):
        # (What is drawn on the upper lid goes up with it.)
        return [(x, y + by*(OPEN-1)*max(0, np.interp(x, *top.T) - np.interp(x, *low.T)), r*heavier) for x, y, r in points]
    x1, y1 = top[-1]
    kx, ky = eye['small']
    portrait.EYE_STYLES['cold'] = dict(
        eye, lids=[(x, a, a + (b-a)*OPEN) for x, a, b in eye['lids']],
        iris=(eye['iris'][0], eye['iris'][1] + 1.6), small=(kx/IRIS, ky/IRIS),
        upper=lifted(eye['upper'], 1.35), crease=lifted(eye['crease'], .9),
        # (Two long lashes off the outer corner, swept back, and a short one under them.)
        lashes=[[(x1-6, y1+2.6, .9), (x1+1, y1+5.2, .85), (x1+8.5, y1+10.6, .05)], [(x1-2, y1+1.2, .9), (x1+4, y1+2.6, .7), (x1+10, y1+6.0, .05)]],
        ticks=[[(x1-9, np.interp(x1-9, *low.T)-.2, .4), (x1-6.6, np.interp(x1-9, *low.T)-3.0, .05)], [(x1-4, np.interp(x1-4, *low.T)-.2, .45), (x1-.6, np.interp(x1-4, *low.T)-2.6, .05)]])
    # (Her brows are his, half as heavy, a little higher and less of a scowl.)
    middle = np.mean([p[0] for p in face['brow'][0]])
    face['brow'] = [[(x, y + 5.4 + .20*(middle-x), r*w) for x, y, r in stroke] for stroke, w in zip(face['brow'][:1], (.56,))]
    face.update(nose=.90, lips=1.05, smile=-.20, eyes=EYES)
    face['marks'] = [(name, [(x, y, r*.62) for x, y, r in points[len(points)//2:]] if i == 0 else [(x, y, r*(.8 if name == 'nose plane' else 1)) for x, y, r in points], *ink)
                     for i, (name, points, *ink) in enumerate(face['marks'])]


def retarget(model, parts, skeleton):
    angst_male.shorten(parts, skeleton)
    heroine.retarget(model, parts, skeleton, SCALE, bone_scale)


# ———————————————————————————————————————————————— her hair

def hang(model, a, path, width, depth, shine=.45):
    """A long lock out of the crown at azimuth `a`, over the skull and then through `path`, thinning all the way down it."""
    over = [on_skull(toward(a, e), l) for e, l in ((1.18, 13), (.92, 18), (.62, 18), (.32, 17))]
    over[0] = over[0]*.6 + angst_male.WHORL*.4
    n = len(path)
    wide = [width*w for w in (.45, .78, 1, 1.06)] + [width*(1.02 - (i+1)/n*.96)**.85 if i < n-1 else .05 for i in range(n)]
    out = np.array([np.sin(a), .3, np.cos(a)])
    angst_male.blade(model, over + [np.array(p, float) for p in path], wide, depth, out, shine)


def tresses(model):
    """Layered: short and rough over the crown, as his is, and long and thin under that, down her back and before her shoulders."""
    rng = np.random.default_rng(41)
    cap(model, 1.46)
    # Down the back of her neck and over her shoulder blades, two deep.
    for count, reach, low, width in ((13, 1.06, 1318, 19), (12, 1.16, 1356, 18)):
        for i in range(count):
            u = i/(count-1)*2 - 1
            a = pi + u*reach + rng.normal(0, .03)
            x, z, end = 110*np.sin(a), -18 + 118*np.cos(a), low + 46*abs(u)**2.2 + rng.uniform(-16, 16)
            sway = rng.uniform(-9, 9)
            hang(model, a, [(x*.98, 1548, z - 4), (x*.86, 1486, z*.93), (x*.78 + sway*.3, 1424, z*.92 - 22), (x*.80 + sway*.8, 1424 + (end-1424)*.55, z*.98 - 44), (x*.86 + sway*1.6, end, z - 52)], width*rng.uniform(.85, 1.1), 6, .5 if i % 4 == 1 else 0)
    # Before each shoulder, from behind the temple down past the collarbone, the longest nearest her face.
    for s in (-1, 1):
        for a, x, z, end, bend, width in ((1.34, 103, 6, 1398, 7, 15), (1.16, 99, 22, 1352, 11, 14), (1.00, 92, 38, 1334, 5, 12), (.90, 86, 50, 1376, 12, 9), (.74, 80, 60, 1462, 6, 13)):
            a, end = s*a + rng.normal(0, .03), end + rng.uniform(-9, 9)
            hang(model, a, [(s*x, 1556, z + 6), (s*(x-3), 1498, z + 8), *([(s*(x-14), 1448, z + 10), (s*(x-20) + bend*.4, 1402 if end < 1390 else 1424, z + 17)] if end < 1440 else []), (s*(x-17) + s*bend, end, z + (27 if end < 1440 else 11))], width, 5.5, .5 if a*s > 1 else 0)
    # The short layers over them, thrown out at the ends.
    for count, reach, end, spread, lift, width, flick, top in [
            (13, 1.60, 1486, 14, 9, 22, 13, 1.20), (12, 1.82, 1530, 15, 13, 23, 15, 1.28), (11, 1.98, 1572, 13, 15, 23, 13, 1.34)]:
        for i in range(count):
            a = pi + (i/(count-1)*2 - 1)*reach + rng.normal(0, .035)
            angst_male.fall(model, a, end + rng.uniform(-spread, spread), lift, width*rng.uniform(.85, 1.1), 7, flick*rng.uniform(.4, 1.4), rng.uniform(-14, 14), top, .55 if i % 2 else .35)
    # The top, combed out of the whorl, as his is.
    for i in range(30):
        a = i*2*pi/30 + rng.normal(0, .06)
        ahead = max(0, np.cos(a))
        end = (.98 if ahead > .2 else .62) - (0, .30, .14, .42)[i % 4]*(1 - .35*ahead) + rng.normal(0, .04)
        pts, wide = [angst_male.WHORL + [0, -1, 0]], [2.2]
        for t, l, w in ((.22, 23, 7.5), (.45, 24, 12), (.68, 22.5, 11.5), (.86, 19, 6.5), (1, 14.5, .1)):
            pts.append(on_skull(toward(a - .42*(t-.2) + .10*np.sin(pi*t)*(i % 3 - 1), 1.42 + (end-1.42)*t), l + (i % 3)*.9))
            wide.append(w*rng.uniform(.9, 1.15))
        angst_male.blade(model, pts, wide, 4.6, (np.sin(a), 1.1, np.cos(a)), .55 if i % 2 else .3)
    # A few loose at the crown.
    for p in [[(-8, 1717, -18, 4, 3), (-2, 1728, -8, 3.0, 2.4), (8, 1733, 4, 1.6, 1.2), (21, 1731, 16, .1, .1)],
              [(-18, 1717, -24, 4, 3), (-27, 1726, -20, 3.0, 2.4), (-40, 1728, -16, 1.6, 1.2), (-55, 1719, -12, .1, .1)]]:
        lock(model, p, (0, .6, 1))
    # The fringe that was drawn for him, falling the other way.
    for points in angst_male.traced()['locks']:
        angst_male.traced_lock(model, [(-x, y, z, w) for x, y, z, w in points], 5.5)
