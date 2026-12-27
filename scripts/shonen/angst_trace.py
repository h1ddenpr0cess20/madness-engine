"""
Traces the drawing the male Angst (angst_male.py) is made from, pixel by pixel, onto the front of his head.

    python angst_trace.py <drawing> [--out angst_trace.json]          (needs numpy, scipy, Pillow and scikit-image)

The drawing is a head turned a little to his right, his chin down. `VIEW` is where it was seen from: every pixel of it
is cast back through that view onto the head's own front (portrait.surface), so what is traced comes out in the figure's
design coordinates (millimetres, x toward his left, y up) as if he had been drawn square on.

What the lamp lights is found by its color alone, as edges between pixels: `lit`, on the skin, and `sheen`, on the hair, whose hard
shapes are the look of the thing (shade.py turns them into the light the engine draws him with). The thin lines of the face (`PIXELS`)
and both edges of every lock of the hair (`LOCKS`, `OUTLINE`) are followed by hand, their points read off the drawing at seven times its
size. The eye is read off his left, which no hair crosses.
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes, gaussian_filter, label
from skimage.draw import polygon2mask
from skimage.measure import approximate_polygon, find_contours

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

# Turned (yaw, pitch and roll, degrees), pixels to a millimetre, and where the middle of the head falls (x, y).
VIEW = dict(turn=(-6.5, 4.0, 2.0), scale=2.25, at=(451.0, 368.0))
MIDDLE = np.array([0, 1547, 0.])

# x, y and half the width, in the drawing's pixels: from the nose outward, or left to right.
PIXELS = dict(
    # The opening of his left eye, over the top and under the bottom, and the iris in it (its middle and how big).
    lid_top=[(480, 374.5), (490, 367.5), (502, 361), (516, 356), (533, 353.6), (551, 354), (567, 355)],
    lid_low=[(480, 374.5), (490, 377.5), (499, 382), (511, 385.4), (524, 386.4), (538, 385), (552, 378), (562, 367), (567, 355)],
    iris=[(535.8, 360.2, 17.8)],
    lash=[(478.5, 375, .2), (487, 370, 1.9), (499, 362, 2.6), (514, 354.8, 3.0), (532, 350.8, 3.2), (552, 350.4, 3.3),
          (568, 350.6, 3.5), (577, 349.4, 2.4), (584, 347.6, .2)],
    corner=[(577, 351, 2.4), (571, 359, 2.7), (563, 370, 1.8), (553, 379.5, 1.2), (540, 386, .8), (524, 387.6, .7),
            (509, 386.5, .7), (494, 380, .2)],
    crease=[(492, 356, .2), (510, 346.5, .6), (532, 342.4, .8), (556, 340.4, .7), (579, 338.6, .2)],
    under=[(517, 389.6, .1), (536, 389.5, .5), (554, 383.5, .1)],
    # The brows are a bar cut square: the middle of it, and half its depth.
    brow=[(456, 353.5, 2.4), (470, 349.5, 6.1), (497, 339, 6.3), (529, 325, 5.4), (560, 312.5, 4.2), (590, 304.8, 1.2)],
    # The bridge of the nose, the edge of its near side, and the far nostril; the lips, and the shadow under them.
    bridge=[(413.4, 408, .3), (412.6, 435, 1.1), (411, 455, 1.7), (407.5, 474, .3)],
    wedge=[(406, 484, .7), (414, 494, 1.9), (424, 508, .4)],
    nostril=[(442, 499.5, .3), (446, 496.6, .8), (455, 495, .2)],
    lips=[(388, 544.5, .3), (404, 542.4, .9), (426, 543, .9), (446, 543.4, .7), (468, 546, .8), (484, 550.6, .2)],
    lip_shadow=[(419, 571, .3), (436, 572.8, .7), (454, 573.4, .2)],
    ball=[(586, 332.4, 5.6)],
    # The edge of his jaw, drawn heavy under the chin.
    chin=[(392, 607, .3), (406, 621, 1.6), (424, 632, 4), (444, 637, 5.5), (464, 634, 5), (482, 621, 3.6), (503, 600, 2.6), (530, 571, 2.2), (548, 550, .5)],
    # The cigarette, from his lips to its end, and half as thick as it is there.
    cigarette=[(426, 545, 14), (405, 577, 15), (356, 634, 16)],
)
# The locks over his face, left to right: the left edge of each and the right, from the top of the gap on that side of it (where the skin
# first shows) to its point.
LOCKS = [
    ([(265.7, 403), (270, 415), (278, 428), (288, 440), (299, 448), (310, 453)],
     [(300, 256), (293, 272), (286, 293), (279, 316), (275, 330), (271, 350), (270, 368), (274, 390), (281, 412), (290, 430), (300, 444), (310, 453)]),
    ([(300, 256), (298, 275), (294, 300), (291, 320), (290, 345), (290, 360), (292, 380), (290, 395), (285, 414)],
     [(308, 295), (302, 315), (300, 330), (297, 350), (298, 370), (296, 385), (291, 400), (285, 414)]),
    ([(308, 295), (304, 315), (301, 335), (299, 352), (301, 370)], [(355, 238), (346, 260), (336, 282), (326, 305), (317, 324), (312, 335), (307, 352), (301, 370)]),
    ([(355, 238), (351, 260), (346, 290), (340, 315), (334, 335), (330, 350), (327, 362)], [(386, 231), (377, 262), (365, 292), (354, 318), (346, 335), (337, 348), (327, 362)]),
    ([(386, 231), (385.5, 260), (385, 290), (382, 315), (378, 340), (375, 355), (374, 368)], [(393, 333), (389, 346), (383, 358), (374, 368)]),
    ([(393, 333), (391, 345), (386, 358), (384, 365), (380, 385), (372, 403), (360, 417)], [(423, 302), (411, 325), (402, 350), (397, 365), (388, 385), (375, 405), (360, 417)]),
    ([(423, 302), (418, 325), (411, 350), (402, 368), (392, 386), (384, 401)], [(459, 257), (450, 278), (441, 300), (430, 325), (420, 345), (412, 360), (403, 375), (395, 388), (384, 401)]),
    ([(459, 257), (453, 285), (446, 310), (440, 330), (433, 350), (425, 372), (416, 390), (400, 418)],
     [(494, 184), (489, 205), (483, 230), (474, 260), (465, 290), (456, 315), (445, 340), (436, 360), (428, 378), (418, 397), (400, 418)]),
    ([(494, 184), (499, 205), (501, 235), (501, 260), (498, 285), (493, 312), (488, 332), (480, 350), (472, 365), (465, 378)],
     [(526, 186), (525, 215), (525, 240), (520, 265), (513, 290), (505, 315), (499, 330), (490, 347), (478, 365), (465, 378)]),
    ([(526, 186), (535, 210), (546, 240), (553, 268), (558, 290), (560, 315), (560, 335), (559.5, 348)], [(565, 225), (569, 250), (571, 275), (570, 295), (567, 310), (564, 328), (559.5, 348)]),
    ([(565, 225), (575, 255), (584, 280), (589, 300), (593, 325), (595, 345), (594, 362), (591, 378), (585, 392)], [(604, 295), (604, 320), (601, 342), (598, 362), (593, 378), (585, 392)]),
    ([(604, 295), (606, 320), (607, 350), (606, 375), (602, 395), (597, 412), (590, 426), (581, 436)], [(623, 360), (619, 378), (610, 400), (599, 420), (581, 436)]),
    ([(623, 360), (621, 385), (615, 410), (604, 440)], [(648, 310), (647, 335), (642, 355), (636, 378), (627, 400), (616, 422), (604, 440)]),
]
# The locks that make the outline of his hair and what lies behind his face, read off the drawing brightened: how far toward the viewer
# each lies (millimetres from the plane of the drawing through the middle of his head), and its two edges.
OUTLINE = [
    (14, [(265, 47), (215, 90), (180, 150), (150, 200), (125, 235), (85, 250)], [(290, 80), (235, 120), (192, 170), (165, 225), (125, 247), (85, 250)]),
    (22, [(345, 10), (250, 47), (175, 110), (139, 160), (139, 205)], [(347, 13), (252, 50), (178, 112), (142, 161), (139, 205)]),
    (20, [(200, 160), (170, 230), (150, 280), (149, 320), (164, 376)], [(235, 165), (190, 250), (172, 300), (164, 335), (164, 376)]),
    (30, [(215, 190), (180, 240), (172, 320), (177, 370), (157, 412)], [(250, 200), (197, 280), (197, 345), (182, 390), (157, 412)]),
    (22, [(225, 260), (192, 350), (202, 400), (206, 430), (204, 454)], [(255, 260), (220, 350), (217, 400), (204, 454)]),
    (40, [(235, 260), (219, 345), (225, 370), (235, 405), (242, 419)], [(262, 300), (238, 350), (241, 390), (242, 419)]),
    (52, [(240, 250), (238, 340), (247, 395), (257, 422), (268, 443), (281, 461)], [(275, 250), (270, 340), (265.7, 403), (268, 420), (273, 440), (281, 461)]),
    (-8, [(222, 380), (235, 440), (242, 475), (237, 499)], [(258, 380), (258, 460), (246, 490), (237, 499)]),
    (-24, [(262, 420), (270, 465), (279, 490), (282, 515)], [(300, 420), (292, 480), (282, 515)]),
    (-6, [(590, 60), (640, 120), (680, 170), (705, 215), (717, 250), (720, 275), (712, 284)], [(610, 30), (650, 70), (685, 125), (710, 175), (722, 220), (725, 260), (712, 284)]),
    (6, [(556, 27), (605, 26), (635, 42), (650, 65)], [(556, 24), (606, 22), (638, 40), (650, 65)]),
    (-20, [(665, 200), (694, 290), (707, 316), (732, 325)], [(702, 200), (708, 250), (714, 300), (732, 325)]),
    (-28, [(665, 240), (690, 320), (704, 350), (716, 372)], [(698, 240), (704, 320), (709, 355), (716, 372)]),
    (-36, [(655, 300), (676, 370), (682, 405), (697, 427)], [(692, 300), (693, 350), (689, 400), (697, 427)]),
    (-46, [(632, 390), (645, 440), (660, 470), (670, 489)], [(674, 390), (662, 430), (663, 465), (670, 489)]),
    (-50, [(610, 420), (625, 475), (637, 505), (654, 520)], [(655, 420), (647, 465), (640, 500), (654, 520)]),
    (-54, [(588, 420), (603, 500), (615, 530), (627, 547)], [(630, 420), (624, 500), (621, 527), (627, 547)]),
    (-58, [(575, 420), (590, 500), (593, 545), (597, 580)], [(615, 420), (611, 500), (605, 545), (597, 580)]),
]
# Round the hair the lamp lights, just inside its outline (the wall behind is as light as it is).
SHEEN = [(345, 10), (290, 36), (262, 58), (215, 104), (194, 142), (176, 178), (158, 208), (135, 238), (100, 247.5), (130, 246), (165, 226), (174, 226), (160, 262), (152, 292), (153, 330),
         (162, 362), (166, 310), (172, 292), (178, 330), (180, 368), (164, 404), (186, 388), (198, 345), (216, 345), (222, 380), (238, 420), (262, 420), (300, 390), (400, 340), (470, 250), (530, 60), (530, 0), (360, 0)]
# What the lamp lights of his neck, past his chin's shadow.
NECK = [[(338, 572), (349, 598), (353, 607), (346, 624), (366, 636), (382, 664), (386, 683), (378, 693), (366, 692), (350, 676), (330, 640), (326, 600)],
        [(368, 634), (386, 652), (410, 680), (440, 712), (472, 742), (430, 742), (402, 732), (404, 715), (394, 690)]]
# And its deepest shadow, close in under the jaw.
UNDER = [(372, 618), (380, 640), (398, 655), (420, 668), (447, 686), (470, 685), (490, 662), (512, 630), (538, 588), (562, 545), (576, 520), (590, 490), (560, 500), (480, 560), (392, 590)]
# The part of the drawing his face is in (x0, y0, x1, y1).
FACE = (262, 190, 612, 652)


def turn():
    y, p, r = np.radians(VIEW['turn'])
    c, s = np.cos, np.sin
    return (np.array([[c(r), -s(r), 0], [s(r), c(r), 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, c(p), -s(p)], [0, s(p), c(p)]])
            @ np.array([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]]))


def seen(points):
    """Where points of the head (n×3, mm) are in the drawing, in pixels."""
    d = (np.asarray(points, float) - MIDDLE) @ turn().T
    return np.stack([VIEW['at'][0] + VIEW['scale']*d[:, 0], VIEW['at'][1] - VIEW['scale']*d[:, 1]], 1)


def cast(pixels, lift=0.):
    """Pixels (n×2) cast back onto the front of the head, `lift` mm off it: x and y there."""
    from portrait import surface
    R, q = turn(), np.asarray(pixels, float)
    a = (q[:, 0] - VIEW['at'][0])/VIEW['scale']
    b = (VIEW['at'][1] - q[:, 1])/VIEW['scale']
    z = np.full(len(q), 80.)
    for _ in range(60):
        # (Two of the three equations, the depth there guessed and guessed again.)
        d = np.linalg.solve(np.broadcast_to(R[:2, :2], (len(q), 2, 2)), np.stack([a - R[0, 2]*z, b - R[1, 2]*z], 1)[..., None])[..., 0]
        x, y = np.clip(d[:, 0], -88, 88), np.clip(d[:, 1] + MIDDLE[1], 1429, 1685)
        z = .5*z + .5*(surface(x, y) + lift)
    return np.stack([d[:, 0], d[:, 1] + MIDDLE[1]], 1)


def placed(pixels, depth):
    """Pixels (n×2) as points `depth` mm before the plane of the drawing through the middle of his head."""
    q = np.asarray(pixels, float)
    d = np.column_stack([(q[:, 0]-VIEW['at'][0])/VIEW['scale'], (VIEW['at'][1]-q[:, 1])/VIEW['scale'], np.full(len(q), float(depth))])
    return d @ turn() + MIDDLE


def over(pixels, lift):
    """Pixels (n×2) as points on whatever of the head is seen there (the face or the skull), `lift` mm out from it."""
    from model_xx import front
    q = np.asarray(pixels, float)
    depth, out = np.arange(140, -40, -.5), []
    for p in q:
        ray = placed(np.repeat(p[None], len(depth), 0), 0) + np.outer(depth, turn()[2])
        hit = next((d for d, (x, y, z) in zip(depth, ray) if abs(x) < 96 and 1424 < y < 1703 and z <= front(x, y) + lift), np.nan)
        out.append(hit)
    out = np.array(out)
    ok = np.isfinite(out)
    out = np.interp(np.arange(len(out)), np.flatnonzero(ok), out[ok])
    # (Off its bumps: a lock hangs over a brow, it does not follow it.)
    t = np.linspace(-1, 1, len(out))
    out = np.maximum(np.polyval(np.polyfit(t, out, 2), t), out)
    return placed(q, 0) + np.outer(out, turn()[2])


def between(left, right, by_height, n=9):
    """The middle of a lock and half its width (pixels) at `n` places down it, from its two edges."""
    left, right = np.array(left, float), np.array(right, float)
    if by_height:
        # (Above the shallower gap it still lies against the lock beyond.)
        t = np.linspace(0, 1, n)
        y = np.minimum(left[0, 1], right[0, 1]) + (left[-1, 1] - min(left[0, 1], right[0, 1]))*t
        a = np.column_stack([np.interp(y, left[:, 1], left[:, 0]), y])
        b = np.column_stack([np.interp(y, right[:, 1], right[:, 0]), y])
    else:
        def even(p):
            s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
            t = np.linspace(0, s[-1], n)
            return np.column_stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])])
        a, b = even(left), even(right)
    mid = (a+b)/2
    run = np.gradient(mid, axis=0)
    run /= np.linalg.norm(run, axis=1)[:, None]
    return mid, np.abs((b-a)[:, 0]*run[:, 1] - (b-a)[:, 1]*run[:, 0])/2


def edges(mask, least, fine=.45):
    out = []
    for c in find_contours(gaussian_filter(mask.astype(float), .8), .5):
        c = approximate_polygon(c[:, ::-1], fine)
        if len(c) > 5 and np.ptp(c, axis=0).max() > least:
            out.append(c)
    return sorted(out, key=lambda c: -np.ptp(c, axis=0).prod())


def trace(path):
    im = np.array(Image.open(path).convert('RGB')).astype(float)
    light, warm = gaussian_filter(im @ [.3, .59, .11], 1), gaussian_filter(im[..., 0] - im[..., 2], 1.5)
    x0, y0, x1, y1 = FACE
    window = np.zeros(light.shape, bool)
    window[y0:y1, x0:x1] = True
    # The lines drawn over the light do not part it: closed up, so the patch is one shape.
    lit = (light > 128) & (warm > 40) & window
    patches = [binary_fill_holes(label(lit)[0] == k) for k in range(1, label(lit)[1]+1)]
    patches = [p for p in patches if p.sum() > 900]
    out = {
        'lit': [cast(c).round(1).tolist() for p in patches for c in edges(p, 20)[:1]],
    }
    # (Kept in the drawing's own pixels: it is laid on the hair from where it was drawn.)
    combed = (light > 11) & (light < 60) & polygon2mask(light.shape, np.array(SHEEN)[:, ::-1])
    out['sheen'] = [c.round(1).tolist() for c in edges(combed, 6, .35) if len(c) > 6]
    out['neck'], out['chin_shade'] = NECK, [UNDER]
    out['locks'], out['outline'] = [], []
    for i, (l, r) in enumerate(LOCKS):
        mid, half = between(l, r, True)
        out['locks'].append(np.column_stack([over(mid, 9 + 3*(i % 2)), half/VIEW['scale']]).round(2).tolist())
    for depth, l, r in OUTLINE:
        mid, half = between(l, r, False)
        out['outline'].append(np.column_stack([placed(mid, depth), half/VIEW['scale']]).round(2).tolist())
    for name, points in PIXELS.items():
        p = np.array(points, float)
        q = cast(p[:, :2])
        out[name] = (np.column_stack([q, p[:, 2]/VIEW['scale']]) if p.shape[1] == 3 else q).round(2).tolist()
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('drawing')
    ap.add_argument('--out', default=os.path.join(HERE, 'angst_trace.json'))
    a = ap.parse_args()
    # (Cast onto his own head, not the fighter's.)
    import angst_male
    angst_male.configure(drawn=False)
    made = trace(a.drawing)
    with open(a.out, 'w') as f:
        json.dump(made, f, separators=(',', ':'))
    print({k: len(v) for k, v in made.items()})
