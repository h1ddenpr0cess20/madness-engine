"""
The male Angst: a separate figure from the same pipeline, made from a drawing of a man's head as the darker anime films
draw them: long-faced and unsmiling, narrow green eyes under brows like two bars, black hair falling over all of it.

His face is traced (angst_trace.py): the eye, the brows, the nose and the lips are the drawing's own lines, taken off
it pixel by pixel and cast onto the front of this head, and each lock of the fringe ends where one of the drawing's does.
What the drawing does not show (the sides, the back, the rest of him) is designed to go with it. Like Model XX he is
drawn in the fighter's design coordinates (millimetres, y up, +z toward the viewer) with his own face and hair
(`configure`, `tresses`), then retargeted to his own proportions (`retarget`), so he takes every pose the fighter does.

What he wears is not here: a plain tee, jeans and skate shoes are cut to him by the engine, as they are to any of the
figures (src/people/shonen/tracksuit.js, shoes.js), and so are the barbell in his brow (piercings.js) and his cigarette (gear.js).
"""

import json
import os

import numpy as np
from numpy import pi

import heroine
import portrait
import uniform
from heroine import CENTER, on_skull, toward
from mane import cap, lock
from model_xx import front, hanging

HERE = os.path.dirname(os.path.abspath(__file__))
SCALE = 1.0
FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')

# The head's profile (as portrait.PROFILE's rows): long, the cheeks flat, running straight down to a narrow, square-ended chin.
PROFILE = [
    (1422,  3,  67,  61), (1426, 13, 77, 40), (1437, 25, 82,  15),
    (1451, 39,  83, -11), (1461, 47.5, 85.5, -25), (1470, 54, 86, -38),
    (1484, 63,  86, -68), (1498, 71, 88, -89), (1505, 75, 89, -94),
    (1512, 78,  90,-101), (1526, 82, 90,-113), (1546, 85, 88,-118),
    (1567, 86.5,  90,-119), (1590, 88, 88,-117), (1624, 85, 76,-106),
    (1656, 71,  52, -89), (1681, 42, 26, -64), (1690,  3,-14, -21),
]

EYES = portrait.TRACED
# (Nothing on his hands: they are gone over again, finer than the fighter's, with nails drawn on them. fingers.py)
BARE_HANDS = True


def bone_scale(name, head_bones):
    if name in head_bones:
        return (.965, .965, .965)
    base = name.rstrip('LR') if name[-1:] in 'LR' else name
    base = base.rstrip('123')
    return {
        'hips': (.90, 1, .90), 'spine': (.86, 1, .86), 'chest': (.88, 1, .86),
        'neck': (1.06, .76, 1.04), 'clavicle': (.93, 1, 1), 'arm': (.86, 1, .86), 'fore': (.88, 1, .88),
        'hand': (.97, 1, .97), 'thigh': (.90, 1.03, .90), 'shin': (.90, 1.03, .90),
        **{f: (.92, 1.02, .92) for f in FINGERS},
    }.get(base, (1, 1, 1))


# What the engine is told of him, written with his data (export.py): his name, how he is drawn unless asked otherwise,
# what he has on, and his colors (linear, as SHONEN_PALETTE in src/people/shonen.js). The colors are for daylight: the
# noir drawing takes them down into the dark, and lands on the drawing's own (shonen/noir.js).
ENGINE = dict(
    NAME='angst_male', DRAWING='noir', IRIS=[.044, .092, .050], GAZE='flat', COMBED=True,
    OUTFIT=dict(uniform='street', shoes='skate', gear=['cigarette'], piercings=dict(browL='barbell')),
    PALETTE={
        'skin': dict(lit=[.86, .60, .42], shade=[.60, .47, .43]),
        'hair': dict(lit=[.0125, .0165, .0150], shade=[.26, .30, .28], rim=[.010, .012, .011]),
        'roots': dict(lit=[.0045, .0060, .0052], shade=[.40, .42, .42]),
        'glint': dict(lit=[.050, .062, .056], shade=[.30, .32, .32]),
        'umber': dict(lit=[.105, .058, .040], shade=[.61, .50, .50]),
        'ink': dict(lit=[.006, .007, .006]),
        'brow': dict(lit=[.0060, .0125, .0095]),
        'gi': dict(lit=[.0155, .0175, .0170], shade=[.36, .38, .40]),
        'midnight': dict(lit=[.020, .022, .022], shade=[.40, .40, .44]),
        'pants': dict(lit=[.052, .072, .112], shade=[.36, .37, .42]),
        'selvedge': dict(lit=[.40, .20, .075], shade=[.45, .42, .42]),
        'belt': dict(lit=[.030, .021, .016], shade=[.40, .38, .40]),
        'gold': dict(lit=[.46, .47, .47], shade=[.30, .31, .34]),
        'edge': dict(lit=[.060, .066, .070], shade=[.40, .40, .44]),
        'ivory': dict(lit=[.74, .72, .65], shade=[.46, .45, .46]),
        'emblem': dict(lit=[.74, .72, .65], shade=[.46, .45, .46]),
        'wraps': dict(lit=[.018, .019, .020], shade=[.40, .40, .44]),
        'filter': dict(lit=[.50, .19, .016], shade=[.45, .42, .42]),
        'paper': dict(lit=[1, .99, .93], shade=[.60, .60, .55]),
        'ash': dict(lit=[.32, .31, .18], shade=[.55, .55, .5]),
        'rubber': dict(lit=[.78, .75, .66], shade=[.46, .45, .46]),
    })


def traced():
    with open(os.path.join(HERE, 'angst_trace.json')) as f:
        return json.load(f)


# How much smaller than the other figures' his iris is, across and up: theirs fills the eye, his is a man's.
IRIS = 7.9
SMALL = (14.3/IRIS, 17.4/IRIS)


def before(y):
    """The height on this head of what is to be at `y` when his face is its own length (`shorten`)."""
    was = np.linspace(1380, 1700, 641)
    return np.interp(y, was + 1000*np.interp(was/1000, *SHORT.T), was)


def eye_variants():
    """Recut this figure's cold eye. Travel at each corner, rise at the middle of either lid (mm),
    weight of the lash and height of the iris under the lid. Keep the iris round and the original size."""
    own = portrait.EYE_STYLES['cold']
    left, right = own['lids'][0][0], own['lids'][-1][0]
    for name, inner, outer, rise, lower, weight, iris in [
            ('guarded', -2., 3., -1.8, .6, 1.10, -.6),
            ('weary', 1., -4., -2.6, -.5, .95, -1.8),
            ('intent', -.6, .8, -3.6, 1.4, 1.18, -1.1),
            ('steady', .6, -1.9, 1.4, -1.2, .92, -.3)]:
        def shift(x, bow):
            t = np.clip((x-left)/(right-left), 0., 1.)
            return inner*(1-t) + outer*t + 4*t*(1-t)*bow

        def ink(points, bow, thickness=1.):
            return [(x, y+shift(x, bow), r*thickness) for x, y, r in points]

        cx, cy = own['iris']
        spec = dict(own, iris=(cx, cy+iris),
                    lids=[(x, a+shift(x, lower), b+shift(x, rise)) for x, a, b in own['lids']],
                    upper=ink(own['upper'], rise, weight), corner=ink(own['corner'], lower),
                    lower=ink(own['lower'], lower), crease=ink(own['crease'], rise*.8),
                    under=ink(own['under'], lower - (1.5 if name == 'weary' else 0)))
        for key, bow in [('lashes', rise), ('ticks', lower)]:
            if key in own:
                spec[key] = [ink(line, bow) for line in own[key]]
        portrait.EYE_STYLES[name] = spec


def configure(drawn=True):
    """Set the modules he shares with the fighter to draw him (before building); not `drawn`, only his head, to trace the drawing onto."""
    uniform.FIT['bust'] = None
    portrait.set_profile(PROFILE)
    portrait.FACE = dict(brows='angst_male', eyes=EYES, smile=-.42, nose=1.22, lips=.55, ear=dict(up=20, tall=1.12, lean=.26, back=-3, lines=[
        [(-5.6, 15.8, .3), (0, 12, .9), (5.3, 5.5, 1.3), (7, -2, 1.0), (4.3, -7.3, .7), (-6, -12, .15)],
        [(-6.3, 20, .15), (-1.7, 26, .6), (4.0, 28, .2)], [(3.0, 25, .15), (7.0, 19, .5), (8.7, 13, .1)]]))
    if not drawn:
        return
    t = traced()
    top, low = np.array(t['lid_top']), np.array(t['lid_low'])
    xs = np.linspace(top[0, 0], top[-1, 0], 11)
    xs[-2] = xs[-1] - 1.6
    lids = [(x, np.interp(x, *low.T), np.interp(x, *top.T)) for x in xs]
    # (Off the corners, where the two lids meet, the eye is a hair open, or its rim would have no depth to it.)
    lids = [(x, a, max(b, a+.6)) for x, a, b in lids]
    _, iris_y, _ = t['iris'][0]
    # (He looks round at whoever is looking: here straight ahead, the iris in the middle of the eye, as far up under the lid as it is drawn.)
    portrait.EYE_STYLES['cold'] = dict(
        lids=lids, iris=((top[0, 0]+top[-1, 0])/2 + 1.2, iris_y + .2), small=SMALL,
        upper=t['lash'], corner=t['corner'][:4], lower=t['corner'][3:], crease=t['crease'], under=t['under'])
    eye_variants()
    brow = np.array(t['brow'])
    portrait.FACE['brow'] = [brow.tolist(),
                             [(brow[0, 0]+3, brow[0, 1]+1.6, .8), (brow[0, 0]-1.5, brow[0, 1]+1.8, .4), (brow[0, 0]-5, brow[0, 1]+3.6, .05)],
                             [(brow[0, 0]+3, brow[0, 1]-.6, .7), (brow[0, 0]-1, brow[0, 1]-1.2, .35), (brow[0, 0]-4, brow[0, 1]-.6, .05)]]
    # (The nose is drawn from a little to one side of it; here it is on the middle line.)
    portrait.FACE['marks'] = [
        ('nose plane', [(x+1.0, y, r) for x, y, r in t['bridge']]),
        ('nose plane', [(x+1.0, before(y), r) for x, y, r in t['wedge']]),
        ('nose plane', [(x+1.0, y, r) for x, y, r in t['nostril']]),
        ('chin line', [(x+1, before(y), r) for x, y, r in t['chin']], 'ink'),
        ('lip shadow', [(x+1.0, before(y), r) for x, y, r in t['lip_shadow']])]


# How much higher than on the other heads each height of his is (metres): from the nose down his face is shorter than theirs, as the
# drawing's is, with the mouth close under it and the chin close under that. (Below the chin the neck makes it up.)
SHORT = np.array([(1.385, 0), (1.408, .0045), (1.424, .0100), (1.469, .0072), (1.492, .0008), (1.500, 0)])


def shorten(parts, skeleton):
    """Move his face to its own length: every part on the head, its face key, and the joints of the jaw and the lips."""
    head = [i for i, b in enumerate(skeleton['bones']) if b[0] in ('head', 'neck') or 'lip' in b[0] or b[0] in ('jaw', 'tongue')]
    up = lambda y: np.interp(y, *SHORT.T)
    for part in parts:
        on = np.where(np.isin(part['I'].astype(int), head), part['w'], 0).sum(1)
        P = part['P'].copy()
        if 'shape' in part:
            key, delta = part['shape']
            delta = delta.copy()
            delta[:, 1] += on*(up(P[:, 1]+delta[:, 1]) - up(P[:, 1]))
            part['shape'] = key, delta
        P[:, 1] += on*up(P[:, 1])
        part['P'] = P
    for i in head:
        name, _, at = skeleton['bones'][i][:3]
        if name != 'neck':
            skeleton['bones'][i][2] = [at[0], at[1] + float(up(at[1])), at[2]]


def retarget(model, parts, skeleton):
    shorten(parts, skeleton)
    heroine.retarget(model, parts, skeleton, SCALE, bone_scale)


# ———————————————————————————————————————————————— his hair

# Where it all grows from: the whorl, off the middle of his crown to his left.
WHORL = np.array([17., 1719., -20.])


def blade(model, path, width, depth, outward, shine=0.):
    """A lock through `path`, a flat blade as wide as `width` says at each point (half of it), drawn out to a hair at the end."""
    most = max(width)
    lock(model, [(*p, max(.12, w), max(.10, depth*(w/most)**.8)) for p, w in zip(path, width)], outward, shine=shine)


# (The ink round a lock is as black as it is: half the width of the line is left for it at either side.)
INKED = .35


def traced_lock(model, points, depth, shine=.0):
    """A lock where the drawing has it: from the whorl, over the skull, and then through the middle of what is drawn, as wide as that is."""
    points = np.array(points)
    p, w = points[:, :3], points[:, 3]
    most = max(w)
    path, width = [WHORL + [0, -2, 0]], [max(2, most*.22)]
    # (As far off the skull as it is where the drawing takes over, and as wide, so there is no step from the one to the other.)
    off = np.linalg.norm(p[0]-CENTER) - np.linalg.norm(on_skull(p[0]-CENTER, 0)-CENTER)
    first = max(w[0], most*.8)
    for t in (.26, .5, .74, .9):
        q = WHORL*(1-t) + p[0]*t
        path.append(on_skull(q-CENTER, 20 + (off-20)*t))
        width.append(first*(.42 + .74*np.sin(pi*min(t, .74)/1.48)) if t < .8 else first*1.06 + 1.6)
    d = p[len(p)//2] - [0, p[len(p)//2][1], -14]
    path += list(p)
    width += list(np.maximum(.05, w - INKED))
    blade(model, path, width, depth, (d[0], 25, d[2]), shine)


def fringe(model, engine, side):
    """The last locks in the hair mesh. Keep their vertex counts so each can be styled separately."""
    counts = []
    for points in traced()['locks']:
        traced_lock(model, [(side*x, y, z, w) for x, y, z, w in points], 5.5)
        counts.append(len(model.parts['hair'][1][-1][0]))
    engine['FRINGE'] = dict(side=side, counts=counts)


def fall(model, a, end, lift, width, depth, flick=0., lean=0., top=1.15, shine=.5):
    """A lock out of the crown at azimuth `a` (0 ahead, pi behind), over the skull to its widest and hanging from there to the
    height `end`: drawn out to a long point, its tip carried `flick` out and `lean` round."""
    out, along = np.array([np.sin(a), 0, np.cos(a)]), np.array([np.cos(a), 0, -np.sin(a)])
    over = [on_skull(toward(a, e), lift*k) for e, k in ((top, .7), (.92, .95), (.66, 1), (.36, 1))]
    over[0] = over[0]*.6 + WHORL*.4
    low = over[-1]
    path, width_ = list(over), [width*w for w in (.5, .8, 1, 1.08)]
    for t, w in ((.25, .98), (.5, .74), (.72, .44), (.88, .19), (1, .005)):
        # (Hanging from the skull's widest, in toward the neck a little, then turned out at the end.)
        p = low + out*(flick*t**2.4 - 9*np.sin(pi*t*.5)) + along*lean*t**1.6
        p[1] = low[1] + (end-low[1])*t
        path.append(p)
        width_.append(width*w)
    blade(model, path, width_, depth, (out[0], .35, out[2]), shine)


def tresses(model):
    """Left to grow and never combed: in long points, close to his head at his left and thrown out at his right, over the tops of
    the ears and down the back of the neck. The outline of it is the drawing's (`outline`); the back is made up to match."""
    rng = np.random.default_rng(29)
    cap(model, 1.46)
    # Four layers hung from the crown, each shorter over the last (azimuths from behind one temple round to the other).
    for count, reach, end, spread, lift, width, depth, flick, top in [
            (13, 1.26, 1462, 12, 0, 23, 7, 4, 1.05),
            (13, 1.42, 1484, 14, 4, 23, 7, 9, 1.15),
            (12, 1.72, 1520, 16, 8, 24, 7, 12, 1.25),
            (11, 1.95, 1560, 15, 11, 25, 7, 13, 1.32)]:
        for i in range(count):
            a = pi + (i/(count-1)*2 - 1)*reach + rng.normal(0, .035)
            s, right = np.sin(a), max(0, -np.sin(a))
            # (At his left it stops over the ear, or goes behind it; at his right it comes half way down it.)
            stop = (1572 if s > 0 else 1540) if abs(s) > .955 else 0
            fall(model, a, max(stop, end) + rng.uniform(-spread, spread)*(.4 if stop else 1), lift*(1+.35*right), width*rng.uniform(.85, 1.1), depth,
                 flick*(1+.8*right)*rng.uniform(.3, 1.4), rng.uniform(-14, 14), top, .55 if i % 2 else .35)
    # The drawing's own outline, edge for edge.
    for points in traced()['outline']:
        traced_lock(model, points, min(6, 1 + max(p[3] for p in points)*.7))
    # The top, combed over the roots of all of it: long points out of the whorl, turning as they go, none ending where the next does.
    for i in range(30):
        a = i*2*pi/30 + rng.normal(0, .06)
        front = max(0, np.cos(a))
        end = (.98 if front > .2 else .62) - (0, .30, .14, .42)[i % 4]*(1 - .35*front) + rng.normal(0, .04)
        pts, wide = [WHORL + [0, -1, 0]], [2.2]
        for t, l, w in ((.22, 21, 7.5), (.45, 21, 12), (.68, 19.5, 11.5), (.86, 17, 6.5), (1, 13.5, .1)):
            e = 1.42 + (end-1.42)*t
            pts.append(on_skull(toward(a + .42*(t-.2) - .10*np.sin(pi*t)*(i % 3 - 1), e), l + (i % 3)*.9))
            wide.append(w*rng.uniform(.9, 1.15))
        blade(model, pts, wide, 4.6, (np.sin(a), 1.1, np.cos(a)), .55 if i % 2 else .3)
    # Loose at the crown.
    for p in [[(10, 1717, -18, 4, 3), (4, 1727, -6, 3.0, 2.4), (-6, 1733, 6, 1.6, 1.2), (-19, 1733, 19, .1, .1)],
              [(20, 1717, -22, 4, 3), (27, 1726, -14, 3.0, 2.4), (39, 1729, -10, 1.6, 1.2), (56, 1721, -4, .1, .1)],
              [(16, 1717, -30, 4, 3), (12, 1725, -40, 3.0, 2.4), (4, 1725, -56, 1.6, 1.2), (-6, 1716, -72, .1, .1)]]:
        lock(model, p, (0, .6, 1))
    fringe(model, ENGINE, 1)
