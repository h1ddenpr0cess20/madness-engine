"""
Senator Banhammer: a paint-program drawing of a shouting man in a suit, stood up in three dimensions, as the ink man is.

Everything drawn is the drawing's own: senator_trace.json is every line of it (trace.py --sorted), wobbles and all, laid on him from
where it was drawn. His head was drawn turned to his left (SEEN) and his suit square on (SUIT), so with his head turned as far
(TURN) he is that drawing again. It was colored in here and there; he is not, but black on white. What it does not show, the
back of his hair and everything from his chest down, is made up to go with it.
"""
import json
import math
import os
import random

import body
import kit
from kit import B, BACK, E, FRONT, capsule, cut, ellipsoid, join, np, sided, step, swept, whole
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import PchipInterpolator
from scipy.spatial import Delaunay
from skimage.measure import points_in_poly

MODULE, TITLE = 'senator', 'Senator Banhammer'
HALF = .5                                       # The drawing is worked from at half its size.
FACE = np.array((0.0, -0.36, 0.25))             # Where the middle of his head is: low, between his shoulders.
TURN = .25
SEEN = kit.Viewpoint(TURN, 0, 0, 500 * HALF, (625 * HALF, 620 * HALF))
SUIT = kit.Viewpoint(0, 0, 0, 500 * HALF, (575 * HALF, 620 * HALF), (0, 0, FACE[2]))
LINE = 6.3 * HALF / SEEN.scale                  # Half the pen's width.
INSET = 2.6                                     # How far inside a drawn edge his own edge is: the line round him is outside it.
MADE = {'ink': (1, .014, True), 'hair': (1, .019, True), 'lace': (1, .026, True)}      # (Fine enough to keep the wobble: export.py.)
BACK_WAY = (0, 1, 0)                            # The way his back is.
BOIL = False                                    # In Blender his lines keep still, as they were traced: blend.py.

with open(os.path.join(kit.HERE, 'senator_trace.json')) as file:
    TRACE = {k: [np.array(q) * HALF for q in v] for k, v in json.load(file).items()}
INK, HAIR = TRACE['ink'], TRACE['hair']


def at(*places):
    """The traced lines that pass nearest some pixels of the drawing: their places among INK."""
    return [int(np.argmin([np.hypot(*(q[:, :2] - np.array(p) * HALF).T).min() for q in INK])) for p in places]


def boxed(lines, x0, y0, x1, y1):
    return [i for i in lines if (np.array((x0, y0)) * HALF <= INK[i][:, :2].min(0)).all() and (INK[i][:, :2].max(0) <= np.array((x1, y1)) * HALF).all()]


# What is what in it, by a pixel on each line. First his edges, which the line round him draws.
NEAR_EAR, FAR_EAR = at((210, 640), (187, 510), (225, 490)), at((1011, 550), (1003, 602), (985, 660))
JAW = at((297, 790), (298, 880), (420, 1040), (700, 1155), (800, 1085), (860, 970), (922, 820), (938, 690))
EAR_TOP = at((262, 492), (302, 518))          # (Its near end is drawn over his hair.)
FAR_SIDE = at((938, 690), (924, 580))           # (Where his head stands before his far ear.)
SHOULDERS = at((130, 1115), (1000, 1125))
HEAD = np.array(((150, 0), (1050, 0), (1050, 700), (948, 736), (925, 890), (900, 935), (828, 1040), (790, 1108), (745, 1148), (580, 1152), (490, 1088), (400, 1008), (322, 930), (290, 840), (290, 765), (150, 760))) * HALF
EDGES = {*NEAR_EAR, *FAR_EAR, *JAW, *FAR_SIDE, *EAR_TOP, *SHOULDERS}
OF_HEAD = [i for i, q in enumerate(INK) if i not in EDGES and points_in_poly(q[len(q) // 2][None, :2], HEAD)[0]]
OF_SUIT = [i for i in range(len(INK)) if i not in EDGES and i not in OF_HEAD and INK[i][:, 1].max() > 930 * HALF]
EYES = {'R': boxed(OF_HEAD, 440, 500, 622, 575), 'L': boxed(OF_HEAD, 762, 512, 900, 578)}
BROWS = {'R': boxed(OF_HEAD, 430, 445, 645, 522), 'L': boxed(OF_HEAD, 742, 452, 895, 525)}
EAR_LINES = at((240, 541), (250, 640))
MARKS = [i for i in OF_HEAD if np.ptp(INK[i][:, :2], 0).max() > 5 and i not in {*EAR_LINES, *sum(EYES.values(), []), *sum(BROWS.values(), [])}]
BLACK = {name: min(TRACE['solid'], key=lambda q: np.hypot(*(q.mean(0) - np.array(p) * HALF))) for name, p in (('pupil R', (545, 542)), ('pupil L', (835, 548)), ('mouth', (665, 925)))}


def over_hair():
    """The outside of his hair, from over his near ear round the top of it to the far one."""
    p, c = np.concatenate(HAIR), np.array((615, 560)) * HALF
    q = p[:, :2] - c
    a, r = np.arctan2(q[:, 0], -q[:, 1]), np.hypot(*q.T) + p[:, 2]
    turn = np.linspace(-1.42, 1.42, 200)
    far = np.array([r[np.abs(a - t) < .03].max(initial=0) for t in turn])
    far = gaussian_filter1d(far, 2.5, mode='nearest')
    return np.stack([c[0] + far * np.sin(turn), c[1] - far * np.cos(turn)], 1), c


# --- the head ------------------------------------------------------------------------------------------------------------

# The nose, down its length: height, how far it stands off the face, how wide it is.
NOSE = np.array(((0.32, 0.00, 0.08), (0.16, 0.05, 0.08), (0.02, 0.11, 0.09), (-0.10, 0.18, 0.13), (-0.19, 0.21, 0.16), (-0.31, 0.00, 0.17)))
HAIR_DEEP = .062
UNDER = 11         # How far inside the outermost loops of it (pixels) the form they are on stops: they stand off it, as hair does.
# Where his hair starts, seen from the side: at each height, how far forward it comes.
HAIRLINE = np.array(((-.60, .75), (-.30, .45), (-.06, .22), (.02, -.30), (.20, -.30), (.34, -.16), (.55, -.08), (.80, -.10), (.93, -.30), (1.3, -.40)))


def skull(p):
    d = ellipsoid(p, (0, 0.14, 0.33), (0.67, 0.82, 0.75))
    d = join(d, ellipsoid(p, (0, -0.04, -0.28), (0.64, 0.68, 0.70)), 0.18)
    return join(d, ellipsoid(p, (0, -0.36, -0.78), (0.36, 0.32, 0.29)), 0.24)


def ears(p):
    d = None
    for s in (-1, 1):       # Big ones, that stand off.
        ear = ellipsoid(p, (s * 0.755, 0.24, 0.0), (0.155, 0.17, 0.265))
        ear = cut(ear, 0.07 - np.linalg.norm((p - (s * 0.93, 0.16, 0.02)) / (1, 1.3, 2.1), axis=-1), 0.04)
        d = ear if d is None else np.minimum(d, ear)
    return d


def head_form(p):
    height, width = (PchipInterpolator(NOSE[::-1, 0], NOSE[::-1, k])(np.clip(p[..., 2], NOSE[-1, 0], NOSE[0, 0])) for k in (1, 2))
    return join(skull(p) - np.where(p[..., 1] < 0, height * np.exp(-(p[..., 0] / width) ** 2), 0), ears(p), 0.045)


def bald(p):
    """More than 0 where he has no hair."""
    return (np.interp(p[..., 2], *HAIRLINE.T) - p[..., 1]) * .7


def scalp_form(p):
    """His hair's own thickness, off his head: blank, for the scribble to lie on."""
    return cut(cut(skull(p) - HAIR_DEEP, bald(p), .03), .03 - ears(p), .02)


def jaw_share(p):
    q = p - FACE
    return step(-q[..., 2], .50, .74) * step(-q[..., 1], -0.10, 0.30)


def head_weights(p):
    j = jaw_share(p)
    return {'jaw': j, 'head': 1 - j}


def filled(under, edge, lift, view=SEEN, fine=6):
    """What is solid black between a traced edge, as a sheet lying on a form: { points, faces }."""
    edge = kit.resample(np.pad(edge, ((0, 0), (0, 1))), max(24, int(np.hypot(*np.diff(edge, axis=0).T).sum() / fine * 2)))[:-1, :2]
    lo, hi = edge.min(0), edge.max(0)
    grid = np.stack(np.meshgrid(np.arange(lo[0], hi[0], fine), np.arange(lo[1], hi[1], fine)), -1).reshape(-1, 2)
    grid = grid[points_in_poly(grid, edge)]
    grid = grid[np.min(np.linalg.norm(grid[:, None] - edge[None], axis=-1), 1) > fine * .5]
    px = np.concatenate([edge, grid])
    f = Delaunay(px).simplices
    f = f[points_in_poly(px[f].mean(1), edge)]
    v = view.on(under, px, lift)
    assert np.isfinite(v).all()
    v = v + under.lay(v)[1] * lift
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    f[n @ view.into > 0] = f[n @ view.into > 0][:, ::-1]
    return v, f


def standing(under, drawn, steep=3.0):
    """
    Lines as they were drawn, standing in the air. Toward the edge of him a line laid on his head would be drawn out along it, away from the eye, so there it is
    let stand off: from one line to the next they go no further back than `steep` times what is between them.
    """
    lines = [kit.resample(q, max(3, int(np.hypot(*np.diff(q[:, :2], axis=0).T).sum() / 3.5) + 1)) if len(q) > 1 else q for q in (np.pad(q[:, :2], ((0, 0), (0, 1))) for q in drawn)]
    wide = [np.interp(np.linspace(0, 1, len(a)), np.linspace(0, 1, len(q)), q[:, 2]) for a, q in zip(lines, drawn)]
    px = np.concatenate(lines)[:, :2]
    deep = (SEEN.on(under, px) - SEEN.middle) @ SEEN.into
    hit = np.isfinite(deep)
    between = np.linalg.norm(px[:, None] - px[None, hit], axis=-1) / SEEN.scale
    p = SEEN.point(px, (deep[hit] + steep * between).min(1) - .014)
    ends = np.cumsum([len(q) for q in lines])[:-1]
    return [np.concatenate([a, w[:, None] / SEEN.scale], 1) for a, w in zip(np.split(p, ends), wide)]


def far_edge(under):
    """The line his head ends at before his far ear: straight down it, for he falls away from the eye there."""
    q = [INK[i] for i in FAR_SIDE]
    deep = (SEEN.on(under, np.concatenate(q)) - SEEN.middle) @ SEEN.into
    return [np.concatenate([SEEN.point(a, np.full(len(a), np.nanpercentile(deep, 85))), a[:, 2:] / SEEN.scale], 1) for a in q]


def scribble(scalp):
    """His hair where the drawing does not show it, in the same hand: a few loops at a time, run together."""
    rng, out, count, middle = random.Random(7), [], 440, np.array((0, .14, .33))
    for k in range(count):
        z = 1 - 2 * (k + .5) / count
        a, r = k * math.pi * (3 - math.sqrt(5)), math.sqrt(1 - z * z)
        n = np.array((r * math.cos(a), r * math.sin(a), z))
        u = np.cross(n, (0.3, 0.2, 1.0))
        u /= np.linalg.norm(u)
        w, turn = np.cross(n, u), rng.uniform(0, 2 * math.pi)
        u, w = u * math.cos(turn) + w * math.sin(turn), w * math.cos(turn) - u * math.sin(turn)
        loops, big, along, spin = rng.uniform(1.6, 2.6), rng.uniform(.038, .062), rng.uniform(.20, .30), rng.choice((-1, 1))
        t = np.linspace(0, 1, 34)
        b = 2 * math.pi * loops * t * spin
        q = middle + n * .8 + np.outer((t - .5) * along + big * np.cos(b), u) + np.outer(big * rng.uniform(.6, .9) * np.sin(b), w)
        p, m = scalp.lay(q + FACE)[:2]
        keep = (bald(p - FACE) < -.02) & (m @ SEEN.into > np.where(SEEN.seen(p)[:, 0] > 860 * HALF, -.45, -.30)) & ((SEEN.seen(p)[:, 1] < 470 * HALF) | (m @ SEEN.into > .2))
        for run in np.split(np.arange(len(t)), np.nonzero(~keep)[0]):
            run = run[keep[run]]
            if len(run) > 5:
                out.append(np.concatenate([p[run], np.full((len(run), 1), LINE * rng.uniform(.85, 1.1))], 1))
    return out


def ear_strokes(face, ears=ears, view=SEEN, middle=FACE, at=(.24, .0), size=(.17, .265), near=3):
    """
    An ear square on, where the drawing does not see it: its rim, the fold inside that, and the hollow, `at` how far back and how high
    it is and `size` across, with the first `near` of those on his near one: { which side it shows from: strokes }.
    """
    def round_(big, turns, back=0.0, wide=1.0, thin=.45):
        t = np.linspace(0, 1, len(turns))
        return [(0, at[0] + back - size[0] * big * math.cos(a) * (.92 if math.sin(a) > 0 else .70), at[1] + size[1] * big * math.sin(a), LINE * wide * (thin + (1 - thin) * math.sin(math.pi * k) ** .5)) for a, k in zip(turns, t)]
    # (Turned from straight ahead of it, 0, up over the top and down behind.)
    lines = [round_(.90, np.linspace(.35, 5.1, 30)), round_(.58, np.linspace(1.0, 4.5, 20), .02, .8),
             [(0, at[0] - size[0] * y, at[1] + size[1] * z, LINE * r) for y, z, r in ((.60, .22, .45), (.36, .06, .85), (.42, -.12, .9), (.20, -.30, .8), (-.10, -.26, .45))]]
    out = {}
    for s, name in ((-1, 'his right'), (1, 'his left')):
        out[name] = [q + (*middle, 0) for line in lines[:near if s < 0 else 3] for q in swept(ears, line, (-s, 0, 0), 30)]
    return out


def from_the_sides(fig, near=46, far=60):
    """What each side of his head shows once he is seen from well round to it, and what his back does."""
    for name, turned in (('his right', -100), ('his left', 100)):
        a = math.radians(turned)
        fig.view(name, (math.sin(a), -math.cos(a), 0), far, near)
    fig.view('his back', BACK_WAY, 80, 62)


def jaw_strokes(fig, view, edge, rows, inside=(4, -3)):
    """
    His jaw from under each ear, where from the side he has no edge: as it was drawn on his near side, `edge` between `rows` (pixels), and
    the same on his other.
    """
    face, middle = fig.unders['face'], view.middle
    q = kit.resample(np.pad(edge[:, :2], ((0, 0), (0, 1))), 60)[:, :2]
    q = gaussian_filter1d(q[(q[:, 1] > rows[0]) & (q[:, 1] < rows[1])], 2.5, axis=0, mode='nearest')
    p = view.on(face, q + inside)
    p = p[np.isfinite(p[:, 0])]
    p = gaussian_filter1d(p, 3, axis=0, mode='nearest')
    wide = LINE * (.35 + .65 * np.sin(np.pi * np.linspace(.05, .95, len(p))) ** .5)
    for s, name in ((1, 'his right'), (-1, 'his left')):
        there, on = face.cast(p * (s, 1, 1), middle + (0, .1, -.2))
        there = gaussian_filter1d(there[on], 2, axis=0, mode='nearest')
        fig.draw(f'jaw {name}', 'ink', [np.concatenate([there, wide[on][:, None]], 1)], 'face', lift=.016, view=name)


def neck_form(p):
    return capsule(p, (0, .24, -1.6), (0, .16, -.1), .47, .46)


# --- his suit --------------------------------------------------------------------------------------------------------------

CUFF, HEM = -4.72, -5.42


def collar(y):
    """The height of his collar's edge at each depth: as it is drawn, down to the knot of his tie."""
    return np.interp(y, (-.50, -.36, -.15, .10, .60), (-.90, -.86, -.70, -.53, -.38))


def trunk(p):
    """A jacket's: padded at the shoulder, straight to the hip."""
    d = ellipsoid(p, (0, .10, -2.35), (1.32, .74, 1.50))
    d = join(d, cut(B.column(p, 1.15, .76), p[..., 2] + 1.75, .7), .30)
    for s in (-1, 1):
        d = join(d, capsule(p, (s * .40, .12, -.97), (s * 1.14, .12, -1.27), .36, .35), .22)
    d = cut(join(d, capsule(p, (0, .16, -1.6), (0, .13, 0), .54, .53), .07), p[..., 2] - collar(p[..., 1]) + .09 * step(p[..., 0], .20, .45), .012)
    # (Hollow underneath, and cut away in front below its button.)
    front = .30 * step(-p[..., 1], .10, .50) * np.exp(-(p[..., 0] / .30) ** 2)
    return cut(d, HEM + front + .35 * np.maximum(0, -B.column(p, 1.12, .73)) - p[..., 2], .03)


def sleeve(p, s):
    d = np.minimum(body.limb(p, body.ARM, .085, s), capsule(p, (s * 1.25, .12, -1.53), (s * 1.38, .12, -2.0), .385, .365))
    return cut(d, CUFF - p[..., 2], .02)


suit_form, suit_weights = body.one_piece(trunk, sleeve, lambda z: np.interp(-z, (2.5, 3.0, 3.5, 5.0), (1.20, 1.245, 1.27, 1.34)))


def ring(form, c, r, axis=(0, 1, 0)):
    """A button: a small circle on a form, about `c` as seen along `axis`."""
    a = np.linspace(0, 2 * math.pi, 15)
    axis = np.array(axis, float)
    side = np.cross(axis, (0, 0, 1.0))
    q = np.array(c) + np.outer(np.cos(a) * r, side) + np.outer(np.sin(a) * r, (0, 0, 1.0))
    return swept(form, np.concatenate([q, np.full((15, 1), .009)], 1), axis, 24)


def shaky(points, seed, much=.010):
    """A line through a few points in the hand the drawing is in, not quite steady."""
    long = np.linalg.norm(np.diff(np.array(points, float)[:, :3], axis=0), axis=1).sum()
    rng, count = np.random.default_rng(seed), max(12, int(long / .03))
    q = kit.curve(points, count)
    for k in (0, 2):
        q[:, k] += gaussian_filter1d(rng.normal(size=count), 2.5) * much * 2
    return q


def suit_strokes():
    """What the drawing breaks off at its lower edge, carried on; and the rest of the suit."""
    w, out, seed = LINE, [], 0

    def add(points, toward=FRONT):
        nonlocal seed
        seed += 1
        q = shaky([(p[0], 0, p[1], p[2] if len(p) > 2 else w) for p in points], seed)
        out.extend(swept(suit_form, q, toward, len(q)))
    ends = {k: SUIT.seen((0, 0, 0)) * 0 + (np.array(p) * HALF - SUIT.at) / SUIT.scale * (1, -1) + (0, FACE[2]) for k, p in
            dict(inR=(347, 1296), inL=(728, 1296), outR=(165, 1291), outL=(901, 1291), tieR=(513, 1297), tieL=(589, 1297), wingR=(413, 1291), wingL=(687, 1297)).items()}
    button = (.0, -3.02)
    add([ends['inR'], (-.36, -1.7), (-.20, -2.4), (.04, -3.0)])                                  # His lapels, to the button.
    add([ends['inL'], (.29, -1.7), (.17, -2.4), (.0, -2.86)])
    add([ends['outR'], (-.80, -1.65), (-.58, -2.3), (-.02, -2.98)])
    add([ends['outL'], (.73, -1.65), (.54, -2.3), (.06, -2.92)])
    add([(.04, -3.0), (.06, -3.8), (.06, -4.55), (.20, -5.02), (.36, HEM + .14)])                # The front edge, cut away at the bottom.
    add([(-.10, -4.75), (-.16, -4.95), (-.30, HEM + .16)])
    add([ends['tieR'], (-.13, -1.7), (-.165, -2.35)])                                            # The tie.
    add([ends['tieL'], (.10, -1.7), (.145, -2.42)])
    for S, s in (('R', -1), ('L', 1)):                                                           # The points of the collar.
        x, z = ends[f'wing{S}']
        add([(x, z), (x + s * .035, z - .07), (x + s * .075, z + .02)])
    out.extend(ring(suit_form, (-.10, 0, button[1] - .06), .042))
    out.extend(ring(suit_form, (-.09, 0, button[1] - .72), .042))
    for s in (-1, 1):       # Pockets, and a fold at each side of the waist.
        add([(s * .46, -3.98), (s * .72, -3.96), (s * .98, -3.92)])
        add([(s * .46, -3.98), (s * .47, -4.10), (s * .48, -4.20), (s * .74, -4.19), (s * .97, -4.13)])
        add([(s * .92, -2.75, .006), (s * .74, -2.98), (s * .52, -3.08, .006)])
        add([(s * .78, -2.62, .006), (s * .62, -2.88), (s * .36, -3.00, .006)], BACK)
    add([(.86, -2.02), (.72, -2.06), (.56, -2.08)])                                              # A breast pocket.
    seam = len(out)
    add([(0, -.90, .010), (0, -2.4, .010), (0, -4.1, .010), (0, -4.32)], BACK)                    # Its back seam and vent.
    seam = [out.pop() for _ in range(len(out) - seam)]
    add([(.0, -4.30), (.05, -4.75), (.06, HEM + .05)], BACK)
    top = len(out)
    add([(x, collar(.62) - .035 - .10 * abs(x / .5) ** 3) for x in np.linspace(-.46, .46, 9)], BACK)   # The edge of his collar on his neck.
    seam += [out.pop() for _ in range(len(out) - top)]
    add([(-.52, -.66), (-.40, -.80), (0, -.88), (.40, -.80), (.52, -.66)], BACK)                 # The collar behind.
    for s in (-1, 1):
        for z, x, long in ((-3.32, 1.45, .22), (-3.53, 1.43, .30)):                              # The crook of each elbow.
            add([(s * x, z, .006), (s * (x + long * .5), z - .055, w), (s * (x + long), z - .01, .006)])
        for k in range(3):
            out.extend(ring(suit_form, (0, .02, CUFF + .13 + k * .12), .026, (-s, 0, 0)))
    return [q for q in out if len(q) > 2], seam


def cuff_form(p):
    return cut(cut(body.limb(p, body.ARM, .052), CUFF - .13 - p[..., 2], .015), p[..., 2] - CUFF - .2, .02)


def trouser_strokes():
    form, out = body.trouser_form, []
    for s in (-1, 1):
        for toward, top in ((FRONT, -5.85), (BACK, -6.1)):       # Pressed.
            out += swept(form, shaky([(s * .56, 0, top, .007), (s * .60, 0, -7.2, .0105), (s * .63, 0, -8.2, .0105), (s * .69, 0, -10.2, .007)], 60 + s, .006), toward, 60)
        out += swept(form, [(s * .46, 0, -10.34, .006), (s * .66, 0, -10.48, LINE), (s * .92, 0, -10.40, .006)], FRONT, 12)
        out += swept(form, [(s * .84, 0, -7.86, .006), (s * .74, 0, -7.98, LINE), (s * .50, 0, -8.02, .006)], FRONT, 12)
    return out


def hand_strokes(form, s):
    """Between his fingers, on the back of the hand."""
    out, flip, w = [], np.array((s, 1, 1)), np.array(B.ARM[2])
    turn = np.array(kit.Matrix.Rotation(-B.HAND_TURN, 3, 'Z'))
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

def figure():
    eyes = {S: FACE + (s * .31, -.55, .148) for S, s in (('L', 1), ('R', -1))}
    fig = kit.Figure(kit.bones(eyes, FACE + (0, 0.05, -0.25), FACE + (0, -0.66, -.56), 0.27))
    form, draw, head = fig.form, fig.draw, whole('head')
    SEEN.middle = FACE
    from_the_sides(fig)

    crown, c = over_hair()
    inner = crown + (c - crown) / np.linalg.norm(c - crown, axis=1, keepdims=True) * (HAIR_DEEP * SEEN.scale + UNDER)
    edges, still = [INK[i] for i in NEAR_EAR + FAR_EAR + JAW[:-1]], [tuple(np.array(p) * HALF) for p in ((530, 540), (830, 548), (710, 700), (680, 850), (660, 960), (640, 330))]
    form('face', 'paper', head_form, (-1.2, -1.4, -1.3), (1.2, 1.2, 1.3), .026, .60, head_weights, FACE, bend=lambda v, f: SEEN.bend(v, f, [*edges, inner[12:-12]], INSET, rest=still))
    form('scalp', 'scalp', scalp_form, (-1.1, -1.1, -.8), (1.1, 1.2, 1.4), .03, .60, head, FACE, bend=lambda v, f: SEEN.bend(v, f, [crown[12:-12]], UNDER, rest=still))
    face, scalp = fig.unders['face'], fig.unders['scalp']
    both = ('scalp', 'face')

    fig.wire('hair', 'hair', standing(fig.under(both), HAIR), head, pencil=True)
    fig.wire('far edge', 'ink', far_edge(fig.under(both)), head, pencil=True)
    draw('hair behind', 'hair', scribble(scalp), 'scalp')
    draw('ear', 'ink', SEEN.lay(fig.under(both), [INK[i] for i in EAR_TOP], .016), both, lift=.016)
    of_ear = SEEN.lay(face, [INK[i] for i in EAR_LINES], .012)
    draw('face marks', 'ink', SEEN.lay(face, [INK[i] for i in MARKS], .016) + of_ear, 'face', lift=.016)
    for name, lines in ear_strokes(face).items():
        draw(f'ear {name}', 'ink', lines, 'face', lift=.016, view=name)
    jaw_strokes(fig, SEEN, np.concatenate([INK[i][:, :2] if INK[i][0, 1] < INK[i][-1, 1] else INK[i][::-1, :2] for i in JAW[:4]]), (338, 556))
    fig.sheet('mouth', 'mouth', *filled(face, BLACK['mouth'], .010), head_weights)
    for S in 'LR':
        draw(f'eye {S}', 'ink', SEEN.lay(face, [INK[i] for i in EYES[S]], .014), 'face', weigh=whole(f'eye{S}'), lift=.014)
        draw(f'brow {S}', 'ink', SEEN.lay(face, [INK[i] for i in BROWS[S]], .014), 'face', weigh=whole(f'brow{S}'), lift=.014)
        fig.sheet(f'pupil {S}', 'mouth', *filled(face, BLACK[f'pupil {S}'], .010, fine=4), whole(f'eye{S}'))

    form('neck', 'paper', neck_form, (-.8, -.8, -2), (.8, .9, .5), .04, .6, E.neck_weights)
    # (Hardly thinned: its front is flat, and left in long faces it would come through what is drawn on it as he bends.)
    form('jacket', 'jacket', suit_form, (-2.4, -1.0, -5.7), (2.4, 1.1, -.2), .045, .95, suit_weights,
         bend=lambda v, f: SUIT.bend(v, f, [q[q[:, 0] < 1080 * HALF] for q in (INK[i] for i in SHOULDERS)], INSET, 40, rest=[tuple(np.array(p) * HALF) for p in ((560, 1100), (340, 1300), (560, 1400), (780, 1300), (-140, 1700), (1260, 1700), (560, 2200))]))
    draw('jacket lines', 'ink', SUIT.lay(fig.unders['jacket'], [INK[i] for i in OF_SUIT], .020), 'jacket', lift=.020)
    marks, seam = suit_strokes()
    draw('jacket marks', 'ink', marks, 'jacket', lift=.030)
    draw('jacket seam', 'ink', seam, 'jacket', lift=.030, view='his back')
    form('trousers', 'trousers', body.trouser_form, (-1.4, -.8, -11.1), (1.4, .95, -4.2), .040, .50, E.leg_weights)
    draw('trouser marks', 'ink', trouser_strokes(), 'trousers')
    for s, side in ((1, 'left'), (-1, 'right')):
        hand = sided(s, lambda p: cut(body.arm_form(p), p[..., 2] + 4.45, 0.02), (1.2, -.8, -6.4), (2.3, .6, -4.3))
        form(f'arm {side}', 'paper', *hand, .026, .50, E.arm_weights)
        draw(f'arm marks {side}', 'ink', hand_strokes(hand[0], s), f'arm {side}')
        form(f'cuff {side}', 'paper', *sided(s, cuff_form, (1.3, -.6, -5.1), (2.1, .5, -4.3)), .030, .5, E.arm_weights)
        shoe = sided(s, B.shoe_form, (.1, -1.5, -11.6), (1.7, .8, -10.4))
        form(f'shoe {side}', 'shoe', *shoe, .034, .5, E.foot_weights)
        draw(f'laces {side}', 'lace', lace_strokes(shoe[0], s), f'shoe {side}')
        form(f'sole {side}', 'paper', *sided(s, B.sole_form, (.1, -1.5, -11.6), (1.7, .8, -11.2)), .034, .5, E.foot_weights)
    return fig
