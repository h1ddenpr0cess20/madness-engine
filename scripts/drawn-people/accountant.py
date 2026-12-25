"""
The Accountant: a pen drawing of a man in a cap and round wire glasses, stood up in three dimensions, as the ink man is.

His head is the drawing's own: accountant_trace.json is every line of it (trace.py), and each is laid on him from where he was
drawn (SEEN), so that from there he is that drawing. Where it shows an edge of him, the form is brought to it; what it does not
show of him, his other side, is this one's mirror. The drawing stops at his shoulders. From there he is made up to go with it: a
sweatshirt, trousers and black shoes.
"""
import json
import math
import os
import random

import body
import kit
import senator
from kit import B, BACK, E, FACE, FRONT, NONE, capsule, cut, ellipsoid, hairs, join, np, seen, sided, step, surface_point, swept, tube, whole
from mathutils import Matrix, Vector
from scipy.interpolate import PchipInterpolator

MODULE, TITLE = 'accountant', 'The Accountant'
BOIL = False                   # Every line of him is where it was traced: not drawn again, a little off, every few frames.
SEEN = kit.Viewpoint(.32, -.10, -.026, 226, (477, 433))
LINE = 2.9 / SEEN.scale        # Half the pen's width: it hardly changes.
INSET = 2.6                    # How far inside a drawn edge (pixels) his own edge is: the line round him is outside it.

with open(os.path.join(kit.HERE, 'accountant_trace.json')) as file:
    TRACE = [np.array(q) for q in json.load(file)]


def line(*through):
    """The traced lines that pass nearest some pixels, end to end as one."""
    out = None
    for at in through:
        q = min(TRACE, key=lambda q: np.min(np.hypot(*(q[:, :2] - at).T)))
        if out is not None:
            ends = [np.hypot(*(a - b)[:2]) for a in (out[0], out[-1]) for b in (q[0], q[-1])]
            k = int(np.argmin(ends))
            out = out[::-1] if k < 2 else out
            q = q[::-1] if k % 2 else q
            out = np.concatenate([out, q])
        else:
            out = q
    return out


def smooth(q, count):
    """A line drawn again with `count` points, its joins eased."""
    from scipy.ndimage import gaussian_filter1d
    q = kit.resample(np.pad(q, ((0, 0), (0, 3 - q.shape[1]))), count)
    out = gaussian_filter1d(q, 1.5, axis=0, mode='nearest')
    out[0], out[-1] = q[0], q[-1]
    return out


def eased(q, count, soft=5):
    """A line that is drawn in pieces, as one that runs smoothly through them."""
    from scipy.ndimage import gaussian_filter1d
    q = kit.resample(q, count)
    return np.concatenate([gaussian_filter1d(q[:, :2], soft, axis=0, mode='nearest'), q[:, 2:]], 1)


# What is what in it, by a pixel or two on each line.
BILL_EDGE = line((400, 243), (680, 215))                                            # From his near temple round the front of it to his far brow.
BILL_ROOT = line((478, 244))                                                        # Where it meets his forehead.
DOME = line((275, 310), (420, 162))
BUTTON = line((351, 173))
EAR = line((259, 420))
JAW = line((335, 540), (390, 615), (450, 645), (520, 663), (558, 658), (585, 650), (625, 600), (638, 545), (645, 480))
TEMPLE = line((632, 325))
RIMS = {-1: line((455, 453), (455, 341)), 1: line((610, 437), (610, 333), (650, 345), (660, 395))}
BRIDGE, WIRE, HINGES = line((533, 360)), line((355, 381)), [line((390, 372)), line((390, 380)), line((665, 354))]
NECK = {-1: line((372, 660)), 1: line((606, 660))}
COLLAR = line((480, 760))
NOSE_LINES = [line((575, 440)), line((523, 473))]
LIP, UNDER, CHIN = line((540, 528)), line((540, 551)), line((545, 577))
EAR_LINES = [line((295, 418)), line((294, 447))]
LARGE = [BILL_EDGE, BILL_ROOT, DOME, BUTTON, EAR, JAW, TEMPLE, *RIMS.values(), BRIDGE, WIRE, *HINGES, *NECK.values(), COLLAR, *NOSE_LINES, LIP, UNDER, CHIN, *EAR_LINES]
SMALL = [q for q in TRACE if len(q) < 60 and min(np.abs(q[len(q) // 2, :2] - p[:, :2]).sum(1).min() for p in LARGE) > 1.0]
BROWS = {s: [q for q in SMALL if q[:, 1].max() < 350 and (395 < q[0, 0] < 500 if s < 0 else 555 < q[0, 0] < 622)] for s in (-1, 1)}
HAIR = [q for q in SMALL if q[:, 0].max() < 346 and q[:, 1].min() < 408 and q[:, 1].max() < 416]
STUBBLE = [q for q in SMALL if q[:, 1].min() > 395 and not any(q is h for h in HAIR)]


# --- the head ------------------------------------------------------------------------------------------------------------

# The nose, down its length: height, how far it stands off the face, how wide it is.
NOSE = np.array(((0.30, 0.00, 0.06), (0.16, 0.07, 0.06), (0.02, 0.14, 0.075), (-0.12, 0.23, 0.095), (-0.21, 0.25, 0.11), (-0.31, 0.00, 0.12)))


def skull(p):
    d = ellipsoid(p, (0, 0.16, 0.26), (0.73, 0.84, 0.76))
    d = join(d, ellipsoid(p, (0, -0.10, -0.24), (0.69, 0.68, 0.76)), 0.15)
    return join(d, ellipsoid(p, (0, -0.38, -0.79), (0.40, 0.30, 0.27)), 0.24)


def head_form(p):
    height, width = (PchipInterpolator(NOSE[::-1, 0], NOSE[::-1, k])(np.clip(p[..., 2], NOSE[-1, 0], NOSE[0, 0])) for k in (1, 2))
    d = skull(p) - np.where(p[..., 1] < 0, height * np.exp(-(p[..., 0] / width) ** 2), 0)
    for s in (-1, 1):       # Big ears, that stand off.
        ear = ellipsoid(p, (s * 0.745, 0.36, -0.035), (0.150, 0.20, 0.250))
        d = join(d, cut(ear, 0.07 - np.linalg.norm((p - (s * 0.925, 0.28, -0.02)) / (1, 1.4, 2.1), axis=-1), 0.04), 0.045)
    return d


DOME_AT, DOME_R = np.array((0, .17, .40)), np.array((.815, .93, .83))


def rim_of_cap():
    """
    Round the cap's edge from the front (0) to the back (pi), on either side {-1, 1}: [(way round, height)]. In front it is the
    bill's root; from his temple back it is where his hair stops, down to his ear, and from there made up.
    """
    def on_dome(px):
        a, b = SEEN.point(px) / 1 - DOME_AT, SEEN.into
        A, H, C = np.sum((b / DOME_R) ** 2), np.sum(a * b / DOME_R ** 2, -1), np.sum((a / DOME_R) ** 2, -1) - 1
        p = SEEN.point(px, (-H - np.sqrt(np.maximum(H * H - A * C, 0))) / A) - DOME_AT
        return np.arctan2(p[:, 0], -p[:, 1]), p[:, 2] + DOME_AT[2]
    a, z = on_dome(np.concatenate([[(284, 386), (291, 368), (300, 350), (313, 333)], smooth(BILL_ROOT[::-1] if BILL_ROOT[0, 0] > 400 else BILL_ROOT, 60)[:, :2]]))
    near, far = a < 0, a > 0
    k = np.argsort(-a[near])
    A, Z = -a[near][k], z[near][k]
    top = np.interp(0, a, z)
    A, Z = np.concatenate([[0], A, [2.2, 2.7, math.pi]]), np.concatenate([[top], Z, [Z[-1] - .04, Z[-1] - .07, Z[-1] - .08]])
    ok = np.concatenate([[True], np.diff(A) > 1e-3])
    return {-1: (A[ok], Z[ok]), 1: (np.concatenate([[0], a[far]]), np.concatenate([[top], z[far]]))}


def cap_edge(a):
    """The height of the cap's edge, `a` round from the front (his left more than 0)."""
    a = np.asarray(a, float)
    near, far = (np.interp(np.abs(a), *RIM[s]) for s in (-1, 1))
    # (His far side is drawn only as far as his brow: from there it comes round, in one curve, to where the near one is by his ear.)
    (a0, z0), a1, falls = (RIM[1][0][-1], RIM[1][1][-1]), 1.75, (-.55, -.12)
    t = np.clip((a - a0) / (a1 - a0), 0, 1)
    round_ = (2 * t**3 - 3 * t**2 + 1) * z0 + (3 * t**2 - 2 * t**3) * np.interp(a1, *RIM[-1]) + (a1 - a0) * ((t**3 - 2 * t**2 + t) * falls[0] + (t**3 - t**2) * falls[1])
    return np.where(a <= 0, near, np.where(a <= a0, far, np.where(a <= a1, round_, near)))


def dome(rows=30, round_=128):
    """The cap without its bill: from its edge up to its top, on an egg's shape."""
    from scipy.ndimage import gaussian_filter1d
    a = np.linspace(-math.pi, math.pi, round_, endpoint=False)
    low = np.arcsin(np.clip((gaussian_filter1d(cap_edge(a), 1.0, mode='wrap') - DOME_AT[2]) / DOME_R[2], -1, 1))
    V, F = [], []
    for i in range(rows):
        up = low + (math.pi / 2 - low) * (i / rows) ** .9
        V.append(np.stack([np.cos(up) * np.sin(a), -np.cos(up) * np.cos(a), np.sin(up)], 1))
    V = np.concatenate([*V, [(0, 0, 1)]])
    for i in range(rows - 1):
        for j in range(round_):
            q, w = i * round_ + j, i * round_ + (j + 1) % round_
            F += [(q, w, w + round_), (q, w + round_, q + round_)]
    F += [((rows - 1) * round_ + j, (rows - 1) * round_ + (j + 1) % round_, len(V) - 1) for j in range(round_)]
    return V * DOME_R + DOME_AT, V / DOME_R / np.linalg.norm(V / DOME_R, axis=1, keepdims=True), np.array(F), a


def bill_edge():
    """
    The bill's edge, from his near temple round to his far one, on the drawing's line all the way it is seen: it stands over a half
    round out in front of his brow, as deep as brings its far end to where the line turns back.
    """
    q = smooth(BILL_EDGE if BILL_EDGE[0, 0] < 400 else BILL_EDGE[::-1], 160)
    turn, wide, back = int(q[:, 0].argmax()), .80, -.42

    def meets(deep):
        a, b = SEEN.point(q), SEEN.into
        c = np.array((0, back))
        o, d = (a[:, :2] - c) / (wide, deep), b[:2] / (wide, deep)
        A, H, C = d @ d, o @ d, np.sum(o * o, 1) - 1
        return A, H, H * H - A * C
    lo, hi = .5, 2.5
    for _ in range(40):
        deep = (lo + hi) / 2
        if meets(deep)[2][turn] > 0:
            hi = deep
        else:
            lo = deep
    A, H, D = meets(hi)
    root = np.sqrt(np.maximum(D, 0))
    near = np.arange(len(q)) <= turn
    p = SEEN.point(q, (-H + np.where(near, -root, root)) / A)
    print('bill deep', round(hi, 3), 'near end', p[0].round(3), 'far end', p[-1].round(3))
    return p, q


def outside(p, by=1.035):
    """Points brought toward where he is seen from until they are clear of the cap's dome."""
    p = p.copy()
    for _ in range(80):
        within = np.sum(((p - DOME_AT) / DOME_R) ** 2, 1) < by ** 2
        p[within] -= SEEN.into * .008
    return p


def bill():
    """A sheet from the root to the edge, a little arched between them: { points, faces }, the edge and the root."""
    edge, _ = bill_edge()
    # Behind his brow, where it is not seen, it goes on as it does on the other side.
    far = edge[-1]
    near = edge[edge[:, 1] > far[1] + .03]
    near = near[near[:, 0] < 0][::-1] * (-1, 1, 1)
    if len(near):
        t = np.linspace(0, 1, len(near))[:, None]
        near = near + (far - near[0]) * (1 - t)
        edge = np.concatenate([edge, near])
    edge = kit.resample(np.concatenate([edge, np.zeros((len(edge), 1))], 1), 120)[:, :3]
    a = np.linspace(-1, 1, 120)
    span = np.arctan2(edge[[0, -1], 0], -(edge[[0, -1], 1] - DOME_AT[1]))
    turn = np.interp(a, (-1, 0, 1), (span[0], 0, span[1]))
    z = cap_edge(turn)
    up = np.arcsin(np.clip((z - DOME_AT[2]) / DOME_R[2], -1, 1))
    root = np.stack([np.cos(up) * np.sin(turn), -np.cos(up) * np.cos(turn), np.sin(up)], 1) * DOME_R + DOME_AT
    rows, V, F = 12, [], []
    for i in range(rows + 1):
        t = i / rows
        V.append(root * (1 - t) + edge * t + np.array((0, 0, .10)) * (math.sin(math.pi * t) * np.cos(a * math.pi / 2) ** .7)[:, None])
    for i in range(rows):
        for j in range(119):
            q = i * 120 + j
            F += [(q, q + 1, q + 121), (q, q + 121, q + 120)]
    near = np.arange(120) < 60
    edge[near], root[near] = outside(edge[near]), outside(root[near], 1.02)
    for q in edge, root:        # What of it is behind his far brow stays behind it.
        beyond = np.maximum(SEEN.seen(q)[:, 0] - 627, 0) * ((np.arange(120) > 60) & (q[:, 1] > -.45))
        if q is root:
            beyond *= turn > RIM[1][0][-1] - .02
        else:
            beyond *= np.arange(120) > 60 + np.argmax(np.hypot(*(SEEN.seen(q)[60:] - (633, 316)).T) < 6)
        q -= beyond[:, None] / SEEN.scale * SEEN.right
    return np.concatenate(V), np.array(F), edge, root


def neck_form(p):
    return capsule(p, (0, .26, -1.6), (0, .20, -.1), .50, .48)


# --- the glasses: wire, and nothing drawn behind it ------------------------------------------------------------------------------

def on_glasses(px):
    """Where the glasses' front, wrapped a little round his face, is under pixels."""
    d = np.full(len(px), -.9)
    for _ in range(12):
        p = SEEN.point(px, d)
        d = d - (p[:, 1] - FACE[1] - (-.955 + .24 * p[:, 0] ** 2)) / SEEN.into[1]
    return SEEN.point(px, d)


def wire(q):
    """A traced line as wire on the glasses' front."""
    return np.concatenate([on_glasses(q[:, :2]), q[:, 2:] / SEEN.scale], 1)


def closed(q, count=72):
    q = smooth(np.concatenate([q, q[:1]]), count + 1)
    q[0] = q[-1] = (q[0] + q[-1]) / 2
    return q


def lenses():
    """Blank: nothing is drawn through them."""
    V, F = [], []
    for q in RIMS.values():
        rim, base = on_glasses(closed(q)[:-1, :2]) + (0, .012, 0), len(V)
        V += [rim.mean(0) + (0, -.004, 0), *rim]
        F += [(base, base + 1 + (k + 1) % len(rim), base + 1 + k) for k in range(len(rim))]
    return np.array(V), np.array(F)


def arms_of_glasses(face):
    """From each hinge back to his ear: the near one as it is drawn, the far one its mirror."""
    q = smooth(WIRE if WIRE[0, 0] > WIRE[-1, 0] else WIRE[::-1], 24)
    start, on = on_glasses(HINGES[0][:1, :2])[0], SEEN.on(face, [(333, 386)])[0]
    d0, d1 = (start - SEEN.middle) @ SEEN.into, (on - SEEN.middle) @ SEEN.into - .05
    t = np.linspace(0, 1, len(q))
    p = SEEN.point(q, d0 + (d1 - d0) * t)
    back = kit.curve([p[-1], p[-1] * (1, 1, 1) + (-.03, .22, -.01), (-.79, .30, p[-1][2] - .03)], 10)[1:]
    near = np.concatenate([np.concatenate([p, back]), np.full((len(p) + 9, 1), LINE)], 1)
    far = near * (-1, 1, 1, 1)
    hinge = on_glasses(HINGES[2][:, :2]).mean(0)
    far[:, :3] += (hinge - far[0, :3]) * np.linspace(1, 0, len(far))[:, None]
    on = kit.step(np.linspace(0, 1, len(far)), .1, .4)[:, None]      # (Close along his temple, on that side.)
    p, n = face.lay(far[:, :3])[:2]
    far[:, :3] = far[:, :3] * (1 - on) + (p + n * .03) * on
    return [near, far]


# --- what is drawn on him ----------------------------------------------------------------------------------------------------------

def mirrored(strokes, face):
    """The same on his other side, where that is out of the drawing's sight."""
    out = []
    for s in strokes:
        s = s * (-1, 1, 1, 1)
        s[:, :3] = face.cast(s[:, :3], FACE + (0, .12, 0))[0]
        n = face.lay(s[:, :3])[1]
        m = len(s) // 2
        if face.tree.ray_cast(Vector(s[m, :3] + n[m] * .02 - SEEN.into * .01), Vector(-SEEN.into))[0] is not None or n[m] @ SEEN.into > -.05:
            out.append(s)
    return out


def under_cap(strokes):
    """What of them is not up inside his cap."""
    out = []
    for q in strokes:
        p = q[:, :3] - FACE
        q = q[p[:, 2] < cap_edge(np.arctan2(p[:, 0], DOME_AT[1] - p[:, 1])) - .01]
        out += [q] if len(q) > 2 else []
    return out


def nape():
    """What shows under the cap behind, which the drawing does not: a few short strokes."""
    rng, specs = random.Random(21), []
    for row in range(2):
        for k in range(22):
            b = math.radians(118 + 124 * (k + rng.uniform(-.2, .2)) / 21)
            specs.append(((math.sin(b) * .8, .12 - math.cos(b) * .9, float(cap_edge((b + math.pi) % (2 * math.pi) - math.pi)) + .03 - row * .15), (rng.uniform(-.08, .08), 0, -1), rng.uniform(.13, .20), rng.uniform(.0062, .0085)))
    return hairs(head_form, specs, 5)


def cap_back():
    """The opening behind, with its strap: made up."""
    form = lambda p: ellipsoid(p, DOME_AT, DOME_R)  # noqa: E731
    out = swept(form, [(-.27, 0, .165, LINE), (-.25, 0, .33, LINE), (0, 0, .47, LINE), (.25, 0, .33, LINE), (.27, 0, .165, LINE)], BACK, 26)
    return out + swept(form, [(-.27, 0, .245, .011), (0, 0, .25, .011), (.27, 0, .245, .011)], BACK, 16)


# --- his clothes ---------------------------------------------------------------------------------------------------------------

CUFF, RIB = -4.80, B.HEM + .30


def collar_line():
    """The height of the neck's edge at each depth: as it is drawn, his two sides made one."""
    q, wide, deep = smooth(COLLAR, 80), .605, .59
    a, b = SEEN.point(q) + FACE - (0, .10, 0), SEEN.into
    o, d = a[:, :2] / (wide, deep), b[:2] / (wide, deep)
    A, H, C = d @ d, o @ d, np.sum(o * o, 1) - 1
    p = a + ((-H - np.sqrt(np.maximum(H * H - A * C, 0))) / A)[:, None] * b
    tilt = np.polyfit(p[:, 0], p[:, 2], 1)[0]           # (The body leans to one side in it.)
    print('collar leans', round(math.degrees(math.atan(tilt)), 1))
    k = np.argsort(p[:, 1])
    y, z = p[k, 1] + .10, (p[:, 2] - tilt * p[:, 0])[k]
    fit = np.polyfit(y, z, 2)
    return lambda at: np.where(at < y.max(), np.polyval(fit, np.clip(at, y.min() - .1, y.max())), np.polyval(fit, y.max()) + .12 * (at - y.max()))


collar = collar_line()


def trunk(p):
    """A sweatshirt's: it blouses a little over the rib it is gathered into."""
    d = body.trunk_form(p, 1.15, collar, ((.42, .12, -1.18), (1.12, .12, -1.42), .40, .37))
    return d - .045 * step(p[..., 2], RIB - .02, RIB + .10) * step(-p[..., 2], -RIB - 1.0, -RIB - .15)


def sleeve(p, s):
    """Easy down to the forearm, gathered into a cuff."""
    d = np.minimum(body.limb(p, body.ARM, .098, s), capsule(p, (s * 1.27, .12, -1.56), (s * 1.38, .12, -2.0), .395, .37)) - .03 * step(-p[..., 2], 3.9, 4.35) * (1 - step(-p[..., 2], 4.47, 4.60))
    return cut(d + .012 * step(-p[..., 2], 4.50, 4.62), CUFF - p[..., 2], .03)


shirt_form, shirt_weights = body.one_piece(trunk, sleeve)
trouser_form = body.trouser_form


def ring(form, c, tilt=0.0, r=LINE, count=60, reach=1.4):
    """A line right round a form at height c[2]."""
    out = []
    for t in np.linspace(math.pi / 2, 2.5 * math.pi, count):
        way = np.array((math.cos(t), math.sin(t), tilt))
        s = np.linspace(reach, 0, 240)[:, None]
        q = np.array(c) + s * way
        hit = np.nonzero(form(q) < 0)[0]
        if len(hit):
            out.append((*q[hit[0]], r))
    return [np.array(out)]


def neck_edge(shirt):
    """Round the neck of it, on the outside of the cloth."""
    out = []
    for t in np.linspace(math.pi / 2, 2.5 * math.pi, 120):
        way = np.array((math.cos(t), math.sin(t), 0))
        q = np.array((0, .10, 0)) + .6 * way
        q[2] = collar(q[1]) - .022
        on = shirt.cast([q], np.array((0, .10, q[2])))[0][0]
        out.append((*on, LINE))
    return np.array(out)


def shirt_strokes(shirt):
    out = [neck_edge(shirt)] + ring(trunk, (0, .10, RIB), count=110) + ring(trunk, (0, .10, B.HEM + .035), count=110)
    # A few folds, each where the cloth is pulled, and no two alike.
    out += swept(shirt_form, [(1.06, 0, -2.62, .006), (.88, 0, -2.86, LINE), (.60, 0, -3.02, .006)], FRONT, 14)
    out += swept(shirt_form, [(-1.04, 0, -4.02, .006), (-.86, 0, -4.18, LINE), (-.66, 0, -4.23, .006)], FRONT, 12)
    out += swept(shirt_form, [(-1.00, 0, -2.70, .006), (-.72, 0, -2.98, LINE), (-.40, 0, -3.08, .006)], BACK, 14)
    out += swept(shirt_form, [(.98, 0, -3.95, .006), (.74, 0, -4.14, LINE), (.44, 0, -4.18, .006)], BACK, 12)
    for s in (-1, 1):       # The cuffs, and the crook of each elbow.
        out += [q[::-1] for q in ring(lambda p, s=s: sleeve(p, s), (s * 1.73, -.06, -4.56), count=44, reach=.6)]
        for z, x, w in ((-3.34, 1.46, .22), (-3.55, 1.44, .30)):
            out += swept(shirt_form, [(s * x, 0, z, .006), (s * (x + w * .5), 0, z - .055, .0115), (s * (x + w), 0, z - .01, .006)], FRONT, 10)
    return out


def trouser_strokes():
    form, out = trouser_form, []
    for s in (-1, 1):
        out += swept(form, [(s * .62, 0, -4.80, LINE), (s * .76, 0, -5.04, LINE), (s * 1.00, 0, -5.26, .008)], FRONT, 16)      # Pockets.
        out += swept(form, [(s * .30, 0, -5.12, LINE), (s * .56, 0, -5.15, LINE), (s * .82, 0, -5.12, LINE)], BACK, 14)
        out += swept(form, [(s * .40, 0, -8.06, .006), (s * .60, 0, -8.14, .011), (s * .82, 0, -8.08, .006)], BACK, 12)          # Behind the knee.
        out += swept(form, [(s * .46, 0, -10.30, .006), (s * .66, 0, -10.42, LINE), (s * .90, 0, -10.36, .006)], FRONT, 12)      # Over the shoe.
    out += swept(form, [(.24, 0, -5.50, .006), (.42, 0, -5.42, .011), (.62, 0, -5.46, .006)], FRONT, 10)
    out += swept(form, [(.10, 0, -4.80, LINE), (.10, 0, -5.12, LINE), (.075, 0, -5.34, LINE), (.0, 0, -5.46, .008)], FRONT, 20)     # The fly.
    return out + swept(form, [(0, 0, -4.80, LINE), (0, 0, -5.56, .008)], BACK, 16)


def hand_strokes(form, s):
    """Between his fingers, on the back of the hand."""
    out, flip, w = [], np.array((s, 1, 1)), np.array(B.ARM[2])
    turn = np.array(Matrix.Rotation(-B.HAND_TURN, 3, 'Z'))
    for off, length in ((-.13, .46), (0, .50), (.12, .38)):
        line = [(*((w + turn @ (0.0, off * k, -h)) * flip), r) for k, h, r in ((1, .57, .006), (1.05, .60 + length * .5, .0095), (1.1, .60 + length, .006))]
        out += swept(form, line, (turn @ (-1.0, 0, 0)) * flip, 10)
    return out


def lace_strokes(form, s):
    out, turn = [], math.radians(14)
    for y, w in ((-.52, .10), (-.42, .11), (-.32, .12)):
        out += swept(form, [(s * (.72 + x * math.cos(turn) - y * math.sin(turn)), .18 + x * math.sin(turn) + y * math.cos(turn), -9, r)
                            for x, r in ((-w, .010), (0, .013), (w, .010))], (0, 0, -1), 7)
    return out


# --- all of him ---------------------------------------------------------------------------------------------------------------

MOUTH_Z = SEEN.point([(537, 545)])[0][2]


def lip_line():
    """The dark of his mouth as he is made: how far out along it, and how high, off the middle of his head."""
    q = kit.resample(UNDER, 40)
    p = SEEN.point(q, (-.72 - (SEEN.point(q, np.zeros(len(q))) - SEEN.middle) @ (0, 1, 0)) / SEEN.into[1]) - SEEN.middle
    p = p[np.argsort(p[:, 0])]
    x = np.linspace(p[0, 0], p[-1, 0], 40)
    return np.array((x, np.interp(x, p[:, 0], p[:, 2])))


LIP_LINE = lip_line()


def jaw_share(p):
    """All that is under his mouth goes with his jaw: at once between its corners, and by and by across his cheeks."""
    q, wide = p - FACE, np.ptp(LIP_LINE[0]) / 2
    past = step(np.abs(q[..., 0] - LIP_LINE[0].mean()), .80 * wide, 1.35 * wide)
    return step(np.interp(q[..., 0], *LIP_LINE) - q[..., 2], .01 - .06 * past, .05 + .30 * past) * step(-q[..., 1], -0.10, 0.30)


SEEN_AT_HOME = kit.Viewpoint(.32, -.10, -.026, 226, (477, 433))       # (The same, before his head is put on him.)
RIM = rim_of_cap()


def head_weights(p):
    j = jaw_share(p)
    return {'jaw': j, 'head': 1 - j}


def figure():
    eyes = {S: FACE + (s * .352, -.70, .44) for S, s in (('L', 1), ('R', -1))}       # (Where his brows turn: his eyes are not drawn.)
    fig = kit.Figure(kit.bones(eyes, FACE + (0, 0.02, -0.24), FACE + (0, -0.80, MOUTH_Z), 0.235))
    form, draw = fig.form, fig.draw

    sheet = bill()
    SEEN.middle = FACE
    head = whole('head')

    def to_drawing(v, f):
        move = SEEN.bend(v, f[~((v[f, 0] > .62) & (v[f, 1] > -.10)).any(1)], [EAR, eased(JAW, 220), TEMPLE], INSET, rest=[(455, 397), (609, 385), (530, 540), (560, 450), (420, 480)])
        # (And his far ear out of sight, as it is there.)
        return lambda p: move(p) - (.045 * step(p[:, 0], .60, .74) * step(p[:, 1], -.10, .06))[:, None] * SEEN.right
    form('face', 'paper', head_form, (-1.2, -1.4, -1.3), (1.2, 1.2, 1.2), .026, .55, head_weights, FACE,
         bend=to_drawing)
    face = fig.unders['face']
    senator.from_the_sides(fig)
    fig.view('not drawn', -SEEN.into, 8, 17)
    for name, turned in (('off his right', -100), ('off his left', 100)):       # (What his ears are drawn with as one is seen from in front.)
        a = math.radians(turned)
        fig.view(name, (math.sin(a), -math.cos(a), 0), 46, 60)

    v, n, f, turned = dome()
    v = SEEN_AT_HOME.bend(v, f, [DOME, np.array([(627, 300), (629, 316), (633, 335), (638, 352), (641, 370)])[np.arange(5).repeat(1)].repeat(3, 0) + np.tile([[0, 0], [.3, 1], [.6, 2]], (5, 1))], INSET + 2, rest=[tuple(q[:2]) for q in BILL_ROOT[::12]])(v) + FACE
    fig.sheet('cap', 'cap', v, f, head)
    fig.sheet('cap lining', 'bill', (v - v.mean(0)) * .985 + v.mean(0), f, head)
    rim = v[:len(turned)]
    back = np.concatenate([np.nonzero(turned > .74)[0], np.nonzero(turned < -1.18)[0]])
    draw('cap edge', 'ink', [np.concatenate([rim[back], np.full((len(back), 1), LINE)], 1)], 'cap', lift=.018, view='not drawn')
    v, f, edge, root = sheet
    fig.sheet('bill', 'bill', v + FACE, f, head)
    at = SEEN.on(fig.unders['cap'], [(356, 188)])[0]
    knob = E.outward(lambda p: ellipsoid(p, DOME_AT, DOME_R), (at - FACE)[None])[0]
    side = np.cross(knob, SEEN.into)
    side /= np.linalg.norm(side)
    ball = [(math.cos(b) * math.cos(c), math.sin(b) * math.cos(c), math.sin(c)) for c in np.linspace(0, math.pi / 2, 6) for b in np.linspace(0, 2 * math.pi, 16, endpoint=False)]
    ball = [at + (side * x + np.cross(knob, side) * y) * .054 + knob * z * .050 for x, y, z in ball]
    fig.sheet('button', 'cap', ball, [t for i in range(5) for j in range(16) for q, w in [(i * 16 + j, i * 16 + (j + 1) % 16)] for t in ((q, w, w + 16), (q, w + 16, q + 16))], head)

    v, f = lenses()
    fig.sheet('lenses', 'lens', v, f, head)
    fig.wire('glasses', 'ink', [wire(closed(q)) for q in RIMS.values()] + [wire(smooth(BRIDGE, 16))] + [wire(q) for q in HINGES] + arms_of_glasses(face), head, pencil=True)

    def with_edge(p, r=LINE):
        return np.concatenate([p + FACE, np.full((len(p), 1), r)], 1)
    fig.wire('bill lines', 'ink', [with_edge(edge), with_edge(root)], head, pencil=True)
    # Its ends, where they come down to the cap's edge.
    fig.wire('bill end', 'ink', [with_edge(kit.curve([edge[0], (edge[0] + root[0]) / 2 + (0, .03, -.01), root[0]], 8))], head, pencil=True, view='not drawn')
    corner = rim[np.argmin(np.abs(turned - 1.42))]
    end = kit.curve([edge[-7] + FACE, edge[-1] + FACE, (edge[-1] + FACE + corner) / 2 + (0, .05, .02), corner], 16)
    draw('bill end left', 'ink', [np.concatenate([fig.unders['cap'].cast(end, DOME_AT + FACE)[0], np.full((len(end), 1), LINE)], 1)], 'cap', lift=.02, view='not drawn')
    draw('cap marks', 'ink', cap_back(), 'cap', FACE)
    domed = lambda p: ellipsoid(p, DOME_AT, DOME_R)  # noqa: E731
    seams = []
    for a, low in ((180, .50), (118, .22), (-118, .22)):        # Its panels, from the button down.
        a, up = math.radians(a), np.linspace(1.42, math.asin((low - DOME_AT[2]) / DOME_R[2]), 24)
        q = np.stack([np.cos(up) * math.sin(a), -np.cos(up) * math.cos(a), np.sin(up)], 1) * DOME_R + DOME_AT
        seams.append(np.concatenate([surface_point(domed, q)[0] + FACE, np.full((len(q), 1), LINE * .6)], 1))
    draw('cap seams', 'ink', seams, 'cap', view='his back')

    for S, s in (('L', 1), ('R', -1)):
        draw(f'brow {S}', 'ink', SEEN.lay(face, BROWS[s], .012), 'face', NONE, whole(f'brow{S}'))
    lift, over = .021, smooth(LIP if LIP[0, 0] < LIP[-1, 0] else LIP[::-1], 40)
    under = kit.resample(UNDER if UNDER[0, 0] < UNDER[-1, 0] else UNDER[::-1], 40)
    thin = 1.6
    gap = np.stack([(over[:, 0] + under[:, 0]) / 2, (over[:, 1] + under[:, 1] - under[:, 2]) / 2, np.maximum((under[:, 1] - under[:, 2] - over[:, 1]) / 2, .3)], 1)
    # The dark of his mouth is drawn out as his jaw drops: its top edge stays, and its bottom one goes, all but the corners.
    rows, n = 7, len(under)
    drop, down = (1 - np.abs(np.linspace(-1, 1, n)) ** 2.6) ** .6, np.linspace(0, 1, rows)
    share = np.concatenate([drop * k for k in down])
    v, out = [], face.lay(SEEN.on(face, under))[1]
    for k in down:          # (Clear of the skin that is drawn out behind it, which hangs further out than it does.)
        at = under[:, :2] + np.stack([np.zeros(n), under[:, 2] * (2 * k - 1)], 1)
        v.append(SEEN.on(face, at) + out * (.010 + .022 * k * drop)[:, None])
    f = np.array([c for k in range(rows - 1) for i in range(k * n, k * n + n - 1) for c in ((i, i + n, i + n + 1), (i, i + n + 1, i + 1))])
    fig.sheet('mouth', 'mouth', np.concatenate(v), f, lambda p: {'jaw': share, 'head': 1 - share})
    draw('teeth', 'teeth', SEEN.lay(face, [gap], .018), 'face', NONE, head, .018)
    draw('lip over', 'ink', SEEN.lay(face, [over], lift), 'face', NONE, head, lift)
    low = SEEN.on(face, under[:, :2] + np.stack([np.zeros(n), np.maximum(under[:, 2] - thin, 0)], 1)) + out * (.014 + .022 * drop)[:, None]
    low = np.concatenate([low, np.minimum(under[:, 2:], thin) / SEEN.scale], 1)
    fig.wire('lip under', 'ink', [low], lambda p: {'jaw': np.repeat(drop, len(p) // n), 'head': 1 - np.repeat(drop, len(p) // n)}, pencil=True)
    ears, ticks, hair = (SEEN.lay(face, q, .012) for q in (EAR_LINES, STUBBLE, HAIR))
    draw('face marks', 'ink', SEEN.lay(face, [*NOSE_LINES, CHIN], .012) + ticks + mirrored(ticks, face), 'face')
    for name, some in (('right', ears), ('left', mirrored(ears, face))):
        draw(f'ear off his {name}', 'ink', some, 'face', view=f'off his {name}')
    for name, some in senator.ear_strokes(face, head_form, SEEN, FACE, (.36, -.035), (.175, .22), 3).items():
        draw(f'ear {name}', 'ink', some, 'face', lift=.016, view=name)
    senator.jaw_strokes(fig, SEEN, JAW[:int(JAW[:, 1].argmax())] if JAW[0, 0] < JAW[-1, 0] else JAW[:int(JAW[:, 1].argmax()):-1], (500, 645))
    draw('hair', 'hair', hair + under_cap(mirrored(hair, face)) + [q + (*FACE, 0) for q in nape()], 'face')

    def neck_to_drawing(v, f):
        # (One side after the other: the little that is drawn of the far one is not judged by the near one.)
        near, far = (NECK[s][(NECK[s][:, 1] > 592) & (NECK[s][:, 1] < 700)] for s in (-1, 1))
        first = SEEN.bend(v, f, [near], INSET, 60)
        second = SEEN.bend(first(v), f, [far.repeat(3, 0)], INSET, 60, rest=[tuple(q[:2]) for q in near[::6]])

        def within(p):          # (And it stays inside his collar.)
            q = (p[:, :2] - (0, .10)) / (.605, .59)
            out, low = np.linalg.norm(q, axis=1), step(collar(p[:, 1]) - p[:, 2], -.22, .0)
            fit = 1 + low * (np.minimum(1, .90 / np.maximum(out, 1e-6)) - 1)
            return np.concatenate([q * fit[:, None] * (.605, .59) + (0, .10), p[:, 2:]], 1)
        return lambda p: within(second(first(p)))
    form('neck', 'paper', neck_form, (-.8, -.8, -2), (.8, .9, .8), .04, .6, E.neck_weights, bend=neck_to_drawing)
    form('shirt', 'shirt', shirt_form, (-2.4, -.9, -5), (2.4, 1.1, -.4), .036, .50, shirt_weights)
    draw('shirt marks', 'ink', shirt_strokes(fig.unders['shirt']), 'shirt', lift=.018)
    form('trousers', 'trousers', trouser_form, (-1.4, -.8, -11.1), (1.4, .95, -4.2), .040, .50, E.leg_weights)
    draw('trouser marks', 'ink', trouser_strokes(), 'trousers')
    for s, side in ((1, 'left'), (-1, 'right')):
        hand = sided(s, lambda p: cut(body.arm_form(p), p[..., 2] + 4.45, 0.02), (1.2, -.8, -6.4), (2.3, .6, -4.3))
        form(f'arm {side}', 'paper', *hand, .026, .50, E.arm_weights)
        draw(f'arm marks {side}', 'ink', hand_strokes(hand[0], s), f'arm {side}')
        shoe = sided(s, B.shoe_form, (.1, -1.5, -11.6), (1.7, .8, -10.4))
        form(f'shoe {side}', 'shoe', *shoe, .034, .5, E.foot_weights)
        draw(f'laces {side}', 'lace', lace_strokes(shoe[0], s), f'shoe {side}')
        form(f'sole {side}', 'paper', *sided(s, B.sole_form, (.1, -1.5, -11.6), (1.7, .8, -11.2)), .034, .5, E.foot_weights)
    return fig
