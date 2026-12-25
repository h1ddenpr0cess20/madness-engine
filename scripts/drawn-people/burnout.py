"""
Senator Burnout: a drawing of a tired man in glasses, a scarf and a heavy coat, stood up in three dimensions, as the ink man is.

Everything drawn is the drawing's own: burnout_trace.json is every line of it (trace.py --colored), laid on him from where it was drawn.
His head was drawn turned further to his left (SEEN) than his coat (COAT), so with his head turned that much more (TURN) he is that
drawing again. It was colored in; he is not, but black on white. What it does not show, the back of him and everything below his
pockets, is made up to go with it.
"""
import json
import math
import os

import body
import kit
import senator
from kit import B, BACK, E, FRONT, capsule, cut, ellipsoid, join, np, sided, step, swept, whole
from PIL import Image, ImageDraw
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter1d, map_coordinates, minimum_filter1d
from scipy.spatial import Delaunay
from skimage.measure import approximate_polygon, find_contours, label

MODULE, TITLE = 'burnout', 'Senator Burnout'
FACE = np.array((0.0, -0.28, 0.25))             # Where the middle of his head is.
SCALE = 195
SEEN = kit.Viewpoint(.45, 0, 0, SCALE, (385, 334))
COAT = kit.Viewpoint(.22, 0, 0, SCALE, (361, 334), (0, 0, FACE[2]))
TURN = .23                                      # How much further his head is turned than his coat.
LINE = 2.35 / SCALE                             # Half the pen's width.
INSET = 2.4                                     # How far inside a drawn edge (pixels) his own edge is: the line round him is outside it.
MADE = {'ink': (1, .018, True), 'lace': (1, .026, True)}
BOIL = False                                    # In Blender his lines keep still, as they were traced: blend.py.
FOOT = 1105                                     # Where the drawing is cut off: the line along there is its edge, not his.

with open(os.path.join(kit.HERE, 'burnout_trace.json')) as file:
    TRACE = {k: [np.array(q) for q in v] for k, v in json.load(file).items()}
INK = [q[q[:, 1] < FOOT] for q in TRACE['ink'] if (q[:, 1] < FOOT).sum() > 1]


def at(*places):
    """The traced lines that pass nearest some pixels of the drawing: their places among INK."""
    return [int(np.argmin([np.hypot(*(q[:, :2] - p).T).min() for q in INK])) for p in places]


def boxed(x0, y0, x1, y1):
    return [i for i, q in enumerate(INK) if ((x0, y0) <= q[:, :2].min(0)).all() and (q[:, :2].max(0) <= (x1, y1)).all()]


def path(*places):
    """The lines through some pixels, run together end to end."""
    out = None
    for i in at(*places):
        q = INK[i][:, :2]
        if out is None:
            out = q
            continue
        ends = [np.hypot(*(a - b)) for a in (out[0], out[-1]) for b in (q[0], q[-1])]
        k = int(np.argmin(ends))
        out = np.concatenate([out[::-1] if k < 2 else out, q[::-1] if k % 2 else q])
    return out


def down(q):
    return q if q[0, 1] < q[-1, 1] else q[::-1]


# What is what in it, by a pixel on each line. First his edges, which the line round him draws.
EAR, NAPE = at((225, 303))[0], at((233, 385))[0]
JAW = at((351, 491), (490, 533), (467, 540), (506, 510), (520, 487), (552, 420), (551, 340), (556, 311), (557, 367), (520, 180))
NECK = at((253, 433))
SHOULDERS, COLLAR = at((60, 700), (690, 750)), at((205, 445), (570, 515))
EDGES = {EAR, NAPE, *JAW, *NECK, *SHOULDERS, *COLLAR}
RIMS = {-1: at((390, 307), (390, 371)), 1: at((515, 312), (520, 373), (564, 350), (561, 322))}
WIRES, HINGE = at((456, 328)), at((570, 330))
TEMPLE = at((310, 318), (274, 307))
GLASSES = {*RIMS[-1], *RIMS[1], *WIRES, *HINGE, *TEMPLE}
EYES = {'R': boxed(352, 316, 420, 347), 'L': boxed(482, 324, 535, 352)}
BROWS = {'R': at((385, 274), (427, 292)), 'L': at((500, 275), (479, 300))}
LIP = at((440, 471))[0]
MARKS = at((420, 224), (415, 243), (395, 361), (500, 360), (490, 390), (412, 410), (446, 422), (382, 440), (500, 450), (341, 430), (447, 488))
EAR_LINES = at((240, 322), (244, 350), (256, 343))
ROUND_NECK = at((299, 480), (410, 556))
# The outside of his hair, tufts and all, and where it stops on his head. (His ear is drawn over it.)
CROWN = [i for i, q in enumerate(INK) if i not in EDGES | GLASSES and q[:, 1].max() < 345 and (q[:, 0].max() < 246 and q[:, 0].min() < 217 or q[:, 1].max() < 152 and not (q[:, 1].min() > 123 and 304 < q[:, 0].min() and q[:, 0].max() < 460)
                                                                                    or q[:, 0].min() > 480 and q[:, 0].max() > 566 and q[:, 1].max() < 308 or q[:, 0].min() > 540 and q[:, 1].max() < 290)]
CROWN = sorted({*CROWN, *at((560, 285), (520, 160), (225, 210), (222, 190), (240, 175), (227, 179), (232, 177), (240, 165), (285, 136))})
OTHERS = {*EDGES, *GLASSES, *sum(EYES.values(), []), *sum(BROWS.values(), []), LIP, *MARKS, *EAR_LINES, *ROUND_NECK, *CROWN}
HAIRLINE_MARKS = [i for i, q in enumerate(INK) if i not in OTHERS and q[:, 1].max() < 352 and q[:, 0].min() > 240]
# (Specks where the shadow in his collar was colored in darkest.)
SPECKS = [i for i in boxed(214, 440, 256, 495) if len(INK[i]) < 25]
SHADE = [i for i in boxed(445, 535, 470, 560) if INK[i][:, 0].max() > 455]         # (And the corner of one under his chin, all but its near side.)
OF_COAT = [i for i, q in enumerate(INK) if i not in {*OTHERS, *HAIRLINE_MARKS, *SPECKS, *SHADE} and q[:, 1].max() > 430]
PUPILS = {S: min(TRACE['solid'], key=lambda q: abs(q[:, 0].mean() - x)) for S, x in (('R', 388), ('L', 514))}


def field(edge, wide=832, high=1250):
    """How far points are inside (less than 0) or outside a shape drawn on the coat, seen from where that was drawn: a function of points."""
    page = Image.new('1', (wide, high))
    ImageDraw.Draw(page).polygon([tuple(p) for p in edge], fill=1)
    page = np.array(page)
    far = (distance_transform_edt(~page) - distance_transform_edt(page)) / SCALE

    def off(p):
        px = COAT.seen(p)
        return map_coordinates(far, [px[..., 1], px[..., 0]], order=1, mode='nearest')
    return off


# The opening of his coat, with the scarf in it; and his collar and lapels, down to where they meet.
OPEN_NEAR, OPEN_FAR = down(path((227, 487), (260, 545), (320, 630), (347, 672), (385, 745))), down(path((510, 545), (485, 625), (446, 720), (420, 780)))
in_opening = field(np.concatenate([[(262, 380), (254, 440)], OPEN_NEAR, OPEN_FAR[::-1], [(500, 440), (500, 380)]]))
FOLD_NEAR, FOLD_FAR = down(path((200, 600), (336, 700))), down(path((560, 607)))
in_lapels = field(np.concatenate([[(262, 380)], down(INK[COLLAR[0]][:, :2]), FOLD_NEAR, FOLD_FAR[::-1], down(INK[COLLAR[1]][:, :2])[::-1], [(515, 380)]]))


# --- the head ------------------------------------------------------------------------------------------------------------

# The nose, down its length: height, how far it stands off the face, how wide it is.
NOSE = np.array(((0.10, 0.00, 0.07), (-0.05, 0.05, 0.08), (-0.20, 0.12, 0.09), (-0.33, 0.20, 0.13), (-0.42, 0.20, 0.15), (-0.53, 0.00, 0.15)))
HAIR_DEEP = .10
# Where his hair starts, seen from the side: at each height, how far forward it comes.
HAIRLINE = np.array(((-.60, .75), (-.30, .50), (-.13, .10), (-.06, -.22), (.10, -.34), (.40, -.30), (.70, -.10), (.95, .05), (1.3, .20)))
HAIR_STARTS = PchipInterpolator(*HAIRLINE.T)
EAR_AT = np.array((0.755, 0.18, 0.02))


def skull(p):
    d = ellipsoid(p, (0, 0.14, 0.33), (0.67, 0.82, 0.75))
    d = join(d, ellipsoid(p, (0, -0.22, -0.28), (0.66, 0.50, 0.70)), 0.18)
    # (Flat across the eyes: drawn this far round, the far one would run off a rounder head.)
    d = join(d, capsule(p, (-.36, -.32, 0), (.36, -.32, 0), .34, .34), .16)
    return join(d, ellipsoid(p, (0, -0.36, -0.78), (0.38, 0.30, 0.28)), 0.24)


def ears(p):
    d = None
    for s in (-1, 1):
        ear = ellipsoid(p, EAR_AT * (s, 1, 1), (0.13, 0.16, 0.20))
        ear = cut(ear, 0.035 - np.linalg.norm((p - (EAR_AT + (.15, -.07, .01)) * (s, 1, 1)) / (1, 1.3, 1.9), axis=-1), 0.04)
        d = ear if d is None else np.minimum(d, ear)
    return d


def lobes(p):
    """From each ear down to the jaw: drawn, the one runs into the other."""
    return np.minimum(*(capsule(p, (s * .73, .18, -.06), (s * .32, .30, -.80), .11, .06) for s in (-1, 1)))


def head_alone(p):
    height, width = (PchipInterpolator(NOSE[::-1, 0], NOSE[::-1, k])(np.clip(p[..., 2], NOSE[-1, 0], NOSE[0, 0])) for k in (1, 2))
    return join(skull(p) - np.where(p[..., 1] < 0, height * np.exp(-(p[..., 0] / width) ** 2), 0), ears(p), 0.10)


def head_form(p):
    """His head, and the top of his neck with it, that nothing parts the back of it from his ear: only his jaw stands out over it."""
    behind = step(p[..., 1], 0, .25)
    return join(join(head_alone(p), lobes(p), .16), neck_form(p + FACE), .10 + .22 * behind)


def of_neck(p):
    """How far a point of his head is his neck's."""
    q = p - FACE
    return np.maximum(step(-q[..., 2], .30, .60) * step(q[..., 1], -.02, .22), step(-q[..., 2], 1.10, 1.25))


def bald(p):
    """More than 0 where he has no hair."""
    z = p[..., 2]
    ragged = .07 * np.abs((z * 4.5) % 1 - .5) * step(p[..., 0], .2, .4)
    return (HAIR_STARTS(np.clip(z, HAIRLINE[0, 0], HAIRLINE[-1, 0])) + ragged - p[..., 1]) * .7


def hair_form(p):
    """His hair's own thickness, off his head. It thins out into his head all round, so as to have no edge there but the one that is drawn."""
    full = step(ears(p), .0, .30) * step(-bald(p), 0, .24) * step(p[..., 2], -.52, -.22)
    sunk = .12 - .09 * step(p[..., 2], .45, .80)
    return cut(cut(skull(p) + sunk - (HAIR_DEEP + sunk) * full, bald(p) - .3, .03), -.62 - p[..., 2], .04)


def combed(under, seed=5):
    """
    His hair where the drawing does not show it, in its own hand: short flicks, a few together, combed down and round from the crown,
    blank between; and where it ends on his neck, close together, as along his temple. Each stands off his head toward its tip, that
    the edge of him is as ragged as the drawn one. As two sets: what is behind him, and what the drawing has its own line for.
    """
    rng, behind, over = np.random.default_rng(seed), [], []
    middle, whorl = FACE + (0, .14, .33), np.array((.10, .62, .78))

    def flick(at, way, long, wide, off):
        """From `at` along `way` over his head: thin, thick, thin."""
        count, t = 12, np.linspace(0, 1, 12)
        q, n = under.lay(under.cast(at[None], middle)[0])[:2]
        way = way - n[0] * (way @ n[0])
        side = np.cross(n[0], way / np.linalg.norm(way))
        line = at + np.outer(t * long, way / np.linalg.norm(way)) + np.outer((t * t - t) * long * rng.uniform(-.30, .30), side)
        q, n = under.lay(under.cast(line, middle)[0])[:2]
        q = q + n * (.012 + off * t ** 1.6)[:, None]
        return np.concatenate([q, (wide * (.30 + .75 * np.sin(np.pi * np.clip(t * .8 + .12, 0, 1))))[:, None]], 1), n[count // 2]

    def way_at(n):
        """Round from the crown, and down."""
        away = n - whorl / np.linalg.norm(whorl)
        return away * .9 + np.cross(whorl, n) * .45 * math.exp(-(away @ away) * 2.5) + np.array((0, .10, -.75))

    count = 170
    for k in range(count):
        z = 1 - 2 * (k + .5) / count
        a, r = k * math.pi * (3 - math.sqrt(5)) + rng.uniform(-.12, .12), math.sqrt(1 - z * z)
        n = np.array((r * math.cos(a), r * math.sin(a), z))
        at = under.cast((middle + n)[None], middle)[0][0]
        p = at - FACE
        if bald(p) > -.10 or p[2] < -.24 or ears(p[None])[0] < .16:
            continue
        way = way_at(n)
        side = np.cross(n, way / np.linalg.norm(way))
        for j in range(rng.integers(1, 4)):
            line, out = flick(at + side * (.055 * j + rng.uniform(-.01, .01)) + way * rng.uniform(-.05, .05), way + side * rng.uniform(-.12, .12), rng.uniform(.13, .26), LINE * rng.uniform(.62, .85), .055)
            (behind if out @ SEEN.into > .30 else over).append(line)
    # Where it ends, over his collar: from behind one ear to the other.
    for a in np.linspace(-1.12, 1.12, 34) + rng.uniform(-.03, .03, 34):
        n = np.array((math.sin(a), math.cos(a), 0))
        low = -.36 + .10 * abs(a) ** 2 + rng.uniform(-.07, .07)
        at = under.cast((FACE + (0, .14, low + .16) + n)[None], FACE + (0, .14, low + .16))[0][0]
        if ears((at - FACE)[None])[0] < .07:
            continue
        line, out = flick(at, np.array((-n[0] * .35 + rng.uniform(-.28, .28), 0, -1.0)), rng.uniform(.10, .24), LINE * rng.uniform(.6, .9), .02)
        (behind if out @ SEEN.into > .1 else over).append(line)
    return behind, over


def hair_edge():
    """A line inside all the drawn tufts, from his nape over the top of him to his far temple: what they stand on."""
    p, c = np.concatenate([INK[i] for i in CROWN]), np.array((385, 300))
    q = p[:, :2] - c
    a, r = np.arctan2(q[:, 0], -q[:, 1]), np.hypot(*q.T)
    turn = np.linspace(-1.78, 1.50, 220)
    k = np.argsort(a)
    r = np.interp(turn, a[k], r[k])
    r = gaussian_filter1d(minimum_filter1d(r, 13, mode='nearest'), 7, mode='nearest') - 6
    return np.stack([c[0] + r * np.sin(turn), c[1] - r * np.cos(turn)], 1)


def lip_height(x):
    """How high the line of his mouth is on him, `x` out to his left."""
    return np.interp(x, *LIP_LINE)


def jaw_share(p):
    """All that is under the line of his mouth goes with his jaw: at once between its corners, and by and by across his cheeks."""
    q = p - FACE
    past = step(np.abs(q[..., 0] - LIP_LINE[0].mean()), .80 * np.ptp(LIP_LINE[0]) / 2, 1.35 * np.ptp(LIP_LINE[0]) / 2)
    return step(lip_height(q[..., 0]) - q[..., 2], .01 - .06 * past, .05 + .30 * past) * step(-q[..., 1], -0.10, 0.30)


def lip_line():
    """His mouth as he is made: how far out along it, and how high, off the middle of his head."""
    q, y = INK[LIP], -.62
    p = SEEN.point(q, (y - (SEEN.point(q, np.zeros(len(q))) - SEEN.middle) @ (0, 1, 0)) / SEEN.into[1]) - SEEN.middle
    p = p[np.argsort(p[:, 0])]
    x = np.linspace(p[0, 0], p[-1, 0], 40)
    return np.array((x, np.interp(x, p[:, 0], p[:, 2])))


LIP_LINE = lip_line()


def head_weights(p):
    j, low = jaw_share(p), of_neck(p) * step(FACE[2] - p[..., 2], .45, 1.0)
    out = {k: v * low for k, v in E.neck_weights(p).items()}
    out['jaw'] = out.get('jaw', 0) + j * (1 - low)
    out['head'] = out.get('head', 0) + (1 - j) * (1 - low)
    return out


class Standing:
    """
    Where what is drawn past the edge of him stands: level with that edge, going back `steep` times as far as it goes out; or, over
    him, just clear of him.
    """

    def __init__(self, under, x0, y0, x1, y1, steep=2.0, apart=4):
        self.under, self.steep = under, steep
        self.px = np.stack(np.meshgrid(np.arange(x0, x1, apart), np.arange(y0, y1, apart)), -1).reshape(-1, 2).astype(float)
        self.deep = self.depth(self.px)
        ok = np.isfinite(self.deep)
        self.px, self.deep = self.px[ok], self.deep[ok]

    def depth(self, px):
        return (SEEN.on(self.under, px) - SEEN.middle) @ SEEN.into

    def on(self, px, lift):
        px = np.asarray(px, float)[:, :2]
        away = np.linalg.norm(px[:, None] - self.px[None], axis=-1) / SCALE
        return SEEN.point(px, np.fmin(self.depth(px), (self.deep + self.steep * away).min(1)) - lift)


def hair_card(stand):
    """The paper of the drawn tufts, inside their outline: { points, faces }. It hides the plain edge of the hair they stand on."""
    fine, size = 4, (600, 420)
    page = Image.new('L', (size[0] * fine, size[1] * fine), 0)
    draw = ImageDraw.Draw(page)
    walls = [INK[i] for i in [*CROWN, EAR, NAPE, *JAW, *HINGE, *NECK]]
    for q in walls:
        draw.line([(x * fine, y * fine) for x, y in q[:, :2]], fill=255, width=2)
    # (The bottom of the page is closed off, for only what is over it matters.)
    draw.line([(0, 400 * fine), (size[0] * fine, 400 * fine)], fill=255, width=3)
    # (The ink is let out a little, to close what gaps there are, and what is found inside it by as much again.)
    parts, gap = label(distance_transform_edt(np.array(page) == 0) > 7), 7 / fine
    outside = parts == parts[2, 2]
    y, x = np.mgrid[0:size[1] * fine, 0:size[0] * fine] / fine
    deep = distance_transform_edt(~outside) / fine - gap
    band = (deep > 0) & (deep < 24) & (y < 336)
    # (Not over his forehead, nor his ear.)
    far, ear = down(INK[at((520, 180))[0]]), INK[EAR]
    band &= ~((y > far[0, 1] - 4) & (x > 430) & (x < np.interp(y, far[:, 1], far[:, 0]) + 3.5))
    ear_page = Image.new('1', page.size, 1)
    ImageDraw.Draw(ear_page).line([(a * fine, b * fine) for a, b in ear[:, :2]], fill=0, width=9 * fine)
    ImageDraw.Draw(ear_page).polygon([(a * fine, b * fine) for a, b in ear[:, :2]], fill=0)
    band &= np.array(ear_page)
    edge = [approximate_polygon(q[:, ::-1] / fine, .25) for q in find_contours(np.pad(band, 1).astype(float), .5) if len(q) > 60]
    px = np.concatenate([kit.resample(np.pad(q, ((0, 0), (0, 1))), max(8, int(np.hypot(*np.diff(q, axis=0).T).sum() / 2)))[:-1, :2] for q in edge])
    grid = np.stack(np.meshgrid(np.arange(180, 600, 6), np.arange(90, 330, 6)), -1).reshape(-1, 2)
    grid = grid[band[grid[:, 1] * fine, np.minimum(grid[:, 0] * fine, size[0] * fine - 1)]]
    grid = grid[np.linalg.norm(grid[:, None] - px[None], axis=-1).min(1) > 3]
    px = np.unique(np.round(np.concatenate([px, grid]), 2), axis=0)
    f = Delaunay(px).simplices
    m = np.clip((px[f].mean(1) * fine).astype(int), 0, (size[0] * fine - 1, size[1] * fine - 1))
    f = f[band[m[:, 1], m[:, 0]]]
    v = stand.on(px, .030)
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    f[n @ SEEN.into > 0] = f[n @ SEEN.into > 0][:, ::-1]
    return v, f


def neck_form(p):
    return capsule(p, (0, .14, -1.6), (0, .30, -.1), .44, .42)


# --- his glasses ----------------------------------------------------------------------------------------------------------

def on_glasses(px):
    """Where the glasses' front, wrapped a little round his face, is under pixels."""
    d = np.full(len(px), -.9)
    for _ in range(12):
        p = SEEN.point(px, d)
        d = d - (p[:, 1] - FACE[1] - (-.80 + .26 * p[:, 0] ** 2)) / SEEN.into[1]
    return SEEN.point(px, d)


def glasses(under):
    """Their wire, as it is drawn; and, apart, the arm on his far side, as the near one is."""
    def wire(i):
        return np.concatenate([on_glasses(INK[i][:, :2]), INK[i][:, 2:] / SCALE], 1)
    out = [wire(i) for i in [*RIMS[-1], *RIMS[1], *WIRES, *HINGE]]
    q = np.concatenate([path((310, 318), (274, 307)), np.zeros((0, 2))])
    q = q if q[0, 0] > q[-1, 0] else q[::-1]
    q = kit.resample(np.pad(q, ((0, 0), (0, 1))), 24)[:, :2]
    start, end = on_glasses(q[:1])[0], SEEN.on(under, q[-1:])[0]
    d0, d1 = ((a - SEEN.middle) @ SEEN.into for a in (start, end))
    deep = (SEEN.on(under, q) - SEEN.middle) @ SEEN.into - .04
    p = SEEN.point(q, np.fmin(deep, d0 + (d1 - .05 - d0) * np.linspace(0, 1, len(q))))
    wide = np.full((len(p), 1), 3.7 / SCALE)
    out.append(np.concatenate([p, wide], 1))
    # (Drawn end on it is only the hinge.)
    hinge = on_glasses(INK[HINGE[0]]).mean(0)
    on, n = (a[0] for a in under.lay(p[-1:] * (-1, 1, 1))[:2])
    far = kit.curve([hinge, hinge + SEEN.into * .15, hinge + SEEN.into * .28, on + n * .05], len(p))
    return out, [np.concatenate([far, wide], 1)]


# --- his coat and scarf ----------------------------------------------------------------------------------------------------

CUFF, HEM = -4.80, -5.80


def round_neck(p):
    """His collar, stood up and folded out: wide at the shoulder, closer at the neck."""
    q = p - (0, .18, 0)
    q = np.stack([q[..., 0], q[..., 1] / (.88 - .12 * step(q[..., 1], 0, .5) * step(-q[..., 2], .3, 1.0)), q[..., 2]], -1)
    return capsule(q, (0, 0, -1.0), (0, .14, -.30), 1.02, .72) * .92


def collar_top(y):
    return np.interp(y, (-.55, -.10, .35, .80), (-.44, -.30, -.20, -.17))


def coat_block(p):
    """All of his coat but its sleeves, as if it were solid."""
    d = ellipsoid(p, (0, .10, -2.35), (1.34, .76, 1.50))
    d = join(d, cut(B.column(p, 1.17, .80), p[..., 2] + 1.75, .7), .30)
    for s in (-1, 1):
        d = join(d, capsule(p, (s * .40, .12, -1.06), (s * 1.14, .12, -1.34), .36, .36), .22)
    folded = step(-in_lapels(p), -.02, .10) * front(p)
    d = d - .010 * folded
    leaf = cut(round_neck(p), p[..., 2] - collar_top(p[..., 1]), .02)
    # (Its lower edge: where it is drawn in front, and run into his back behind, with a line for it.)
    leaf = cut(leaf, np.where(p[..., 1] < 0, in_lapels(p), -1.4 - p[..., 2]), .05)
    return join(d, leaf, .22 + .08 * step(p[..., 1], -.1, .3))


def front(p):
    return step(-p[..., 1], -.05, .15)


def trunk(p):
    d = coat_block(p)
    # Open in front down to where his lapels meet, and hollow round his neck.
    # (Lower down the scarf just lies on it.)
    opening = np.maximum(np.maximum(in_opening(p), -1.15 - p[..., 2]), -d - .30 + 9 * step(p[..., 1], .03, .07))
    inside = cut(round_neck(p), -1.02 - p[..., 2], .05) + .13 + 9 * step(-p[..., 1], -.03, .02)
    d = cut(cut(d, -opening, .02), -inside, .03)
    return cut(d, HEM + .35 * np.maximum(0, -B.column(p, 1.14, .77)) - p[..., 2], .03)


def sleeve(p, s):
    d = np.minimum(body.limb(p, body.ARM, .125, s), capsule(p, (s * 1.25, .12, -1.56), (s * 1.38, .12, -2.0), .40, .40))
    return cut(d, CUFF - p[..., 2], .02)


def between(z):
    """How far out the room between his sides and his sleeves is."""
    return np.interp(-z, (2.5, 3.0, 3.5, 5.0), (1.19, 1.235, 1.265, 1.33))


coat_form, coat_weights = body.one_piece(trunk, sleeve, between)
whole_form = body.one_piece(coat_block, sleeve, between)[0]        # (Shut: smooth across its opening, for lines to be laid on.)


def scarf_top(p):
    """The height of its upper edge at each depth, and the hollow inside that his chin is over."""
    inside = step(.70 - np.hypot(p[..., 0], (p[..., 1] - .14) / .9), 0, .16)
    return np.interp(p[..., 1], (-.65, -.45, -.15, .30), (-.95, -.86, -.56, -.30)) - .35 * inside


def scarf_form(p):
    """What fills the opening of his coat, almost flush with it: wound round his neck, its end hanging down in front."""
    end = step(.30 - np.abs(p[..., 0] - .20), 0, .12) * step(-p[..., 1], .1, .3)
    d = np.where(p[..., 1] < .05, np.maximum(coat_block(p) - .012 - .020 * end, in_opening(p) - .03), np.maximum(round_neck(p) + .11, -1.1 - p[..., 2]))
    return cut(cut(d, p[..., 2] - scarf_top(p), .06), -2.45 - p[..., 2], .02)


def collar_edge(coat):
    """The top of his collar in front, from his left: it lies too close to his neck there to have a line round it."""
    out, high = [], np.arange(0, -1.6, -.01)
    for y in np.linspace(.12, -.62, 38):
        for z in high:
            hit = coat.tree.ray_cast(kit.Vector((4, y, z)), kit.Vector((-1, 0, 0)))[0]
            if hit is not None and hit[0] > .22:
                out.append(hit)
                break
    p = gaussian_filter1d(np.array(out), 3.5, axis=0, mode='nearest') + (.045, 0, -.01)
    return [np.concatenate([p, LINE * (.4 + .6 * np.sin(np.pi * np.linspace(.04, .96, len(p))) ** .5)[:, None]], 1)]


def parted(under, strokes, near=.09):
    """Strokes, each broken off where his side and his sleeve are both by it, or it would be drawn out between them as he lifts his arm."""
    def arm(p):
        return sum(x for bone, x in under.lay(p)[2].items() if 'arm' in bone.lower())
    out = []
    for q in strokes:
        fine = kit.resample(q, max(len(q), int(np.linalg.norm(np.diff(q[:, :3], axis=0), axis=1).sum() / .012)))
        about = np.array([arm(fine[:, :3] + way) for way in near * np.concatenate([np.zeros((1, 3)), np.eye(3), -np.eye(3)])])
        torn = (np.ptp(about, 0) > .6) & (fine[:, 2] < -2.3)
        out += [q] if not torn.any() else [p for p in np.split(fine, np.nonzero(np.diff(torn))[0] + 1) if len(p) > 5 and not torn[np.argmin(np.abs(fine[:, :3] - p[0, :3]).sum(1))]]
    return out


def coat_strokes(coat):
    """What the drawing breaks off at its lower edge, carried on; and the rest of the coat."""
    out, seed, thin = [], 0, .006

    def add(points, toward=FRONT, form=coat_form):
        nonlocal seed
        seed += 1
        q = senator.shaky([(p[0], 0, p[1], p[2] if len(p) > 2 else LINE) for p in points], seed, .004)
        out.extend(swept(form, q, toward, len(q)))
    low = [q[q[:, 1].argmax()] for q in (INK[i] for i in at((402, 1050), (456, 1050), (225, 1070), (634, 1090)))]
    edge, stitch, pocket, side = COAT.on(coat, low, .036)[:, [0, 2]]
    add([edge, (edge[0], -4.6), (edge[0] + .02, HEM + .03)])                                   # The placket, to the hem.
    add([(*stitch, .009), (stitch[0], -4.6, .009), (stitch[0] + .02, HEM + .03, .009)])
    add([(*pocket, .009), (pocket[0] - .06, pocket[1] - .20, .009), (pocket[0] - .10, pocket[1] - .42, thin)])      # His pockets.
    add([(-pocket[0] + .10, pocket[1] + .40, .009), (-pocket[0] + .16, pocket[1], .009), (-pocket[0] + .22, pocket[1] - .42, thin)])
    add([side, (side[0], side[1] - .12), (side[0] + .01, side[1] - .3, thin)])
    for s in (-1, 1):
        add([(s * .95, -4.95, thin), (s * .80, -5.12, .009), (s * .62, -5.20, thin)])
        for z, x, long in ((-3.32, 1.43, .26), (-3.53, 1.41, .34)):                              # The crook of each elbow, behind.
            add([(s * x, z, thin), (s * (x + long * .5), z - .055, .010), (s * (x + long), z - .01, thin)], BACK)
    add([(-1.02, -1.02), (-.60, -1.20), (0, -1.27), (.60, -1.20), (1.02, -1.02)], BACK)
    seam = swept(coat_form, [(0, 0, -1.36, .008), (.01, 0, -2.6, .009), (0, 0, -4.1, .009), (0, 0, -4.62, .010)], BACK, 90)     # Its back seam and vent.
    add([(.0, -4.60), (.03, -5.05), (.05, HEM + .05)], BACK)
    for s in (-1, 1):                                                                            # Where each sleeve is sewn in.
        add([(s * 1.00, -1.42, thin), (s * .98, -1.80, .009), (s * 1.05, -2.35, .010), (s * 1.13, -2.62, thin)], BACK)
        add([(s * 1.02, -2.62, thin), (s * .82, -2.80, .009), (s * .60, -2.84, thin)], BACK)
        add([(s * .98, -4.05, thin), (s * .80, -4.20, .008), (s * .55, -4.25, thin)], BACK)
    for s in (-1, 1):                                                                            # A tab at each cuff.
        out.extend(swept(lambda p, s=s: sleeve(p, s), senator.shaky([(s * 1.7, y, CUFF + .24, .009) for y in (-.40, -.2, 0, .2, .32)], 40 + s, .003), (-s, 0, 0), 20))
    return [q for q in out if len(q) > 2], seam


# --- all of him ---------------------------------------------------------------------------------------------------------------

def figure():
    eyes = {S: FACE + (s * .36, -.60, .0) for S, s in (('L', 1), ('R', -1))}
    fig = kit.Figure(kit.bones(eyes, FACE + (0, 0.05, -0.25), FACE + (0, -0.66, -.70), 0.24))
    form, draw, head = fig.form, fig.draw, whole('head')
    SEEN.middle = FACE
    # What is an edge from where he was drawn only, and what is there from everywhere else; and what shows from each side.
    fig.view('drawn', -SEEN.into, 24, 14)
    fig.view('not drawn', -SEEN.into, 14, 24)
    senator.from_the_sides(fig)

    def lines(some):
        return [INK[i] for i in some]
    still = [(388, 332), (514, 336), (470, 400), (440, 471), (420, 230), (300, 260)]
    ear_edge, fits = [INK[EAR], down(INK[NAPE])[:16]], []

    def alone(v, f):
        fits.append(SEEN.bend(v, f, [*ear_edge, *lines(JAW)], INSET, rest=still))
        return fits[0]

    def to_head(v, f):
        def moved(p):
            return p + (fits[0](p) - p) * (1 - of_neck(p))[:, None]
        # (And from his ear down to his collar, where the one runs into the other, both to the one line.)
        jaw = [tuple(q) for i in at((351, 491), (467, 540)) for q in INK[i][::12, :2]]
        last = SEEN.bend(moved(v), f, [INK[EAR], INK[NAPE], *lines(NECK)], INSET, 40, [*still, *jaw, (500, 180), (550, 420), (530, 330)])
        return lambda p: last(moved(p))
    # (What his jaw is brought to its own line with, without his neck in the way.)
    form('head alone', 'paper', head_alone, (-1.2, -1.4, -1.3), (1.2, 1.2, 1.3), .035, .60, head_weights, FACE, bend=alone)
    fig.forms.pop()
    form('face', 'paper', head_form, (-1.2, -1.4, -1.6), (1.2, 1.2, 1.3), .026, .60, head_weights, FACE, bend=to_head)
    form('hair', 'locks', hair_form, (-1.1, -1.1, -.7), (1.1, 1.3, 1.4), .024, .45, head, FACE, bend=lambda v, f: SEEN.bend(v, f, [hair_edge()], 0, rest=still))
    face, both = fig.unders['face'], ('hair', 'face')
    stand = Standing(fig.unders['hair'], 180, 88, 604, 360)
    fig.sheet('hair front', 'card', *hair_card(stand), head, view='drawn')
    fig.wire('hair edge', 'ink', [np.concatenate([stand.on(q, .042), q[:, 2:] / SCALE], 1) for q in lines(CROWN)], head, pencil=True, view='drawn')
    behind, over = combed(fig.under(both))
    fig.wire('hair behind', 'tuft', behind, head, pencil=True)
    fig.wire('hair over', 'tuft', over, head, pencil=True, view='not drawn')
    # (The end of it before his ear, drawn from in front, is a box and no hair from the side.)
    burn = [q for q in lines(HAIRLINE_MARKS) if q[:, 1].max() > 318 or q[:, 0].max() < 265]
    temple = SEEN.lay(fig.under(both), [q for q in lines(HAIRLINE_MARKS) if not any(q is x for x in burn)], .030)
    draw('hair marks', 'ink', temple, both, lift=.030)
    fig.view('about drawn', -SEEN.into, 52, 38)
    draw('hair before his ear', 'ink', SEEN.lay(fig.under(both), burn, .030), both, lift=.030, view='about drawn')
    other = [np.concatenate([fig.under(both).cast(q[:, :3] * (-1, 1, 1), FACE + (0, .14, .2))[0], q[:, 3:]], 1) for q in temple]
    draw('hair marks left', 'ink', other, both, lift=.030, view='not drawn')
    senator.jaw_strokes(fig, SEEN, down(INK[JAW[0]]), (380, 512))
    draw('face marks', 'ink', SEEN.lay(face, lines(MARKS + EAR_LINES), .016), 'face', lift=.016)
    for name, some in senator.ear_strokes(face, ears, SEEN, FACE, (.18, .02), (.16, .20), 1).items():
        draw(f'ear {name}', 'ink', some, 'face', lift=.016, view=name)
    wires, arm = glasses(fig.under(both))
    fig.wire('glasses', 'ink', wires, head, pencil=True)
    fig.wire('glasses arm', 'ink', arm, head, pencil=True, view='not drawn')

    # His mouth is one line, shut. Behind it is the dark of it, folded up: its lower edge, with a lip to it, goes with the jaw.
    q = kit.resample(np.pad(INK[LIP][:, :2], ((0, 0), (0, 1))), 40)[1:-1, :2]
    t = np.linspace(-1, 1, len(q))
    drop, on = (1 - np.abs(t) ** 2.6) ** .6, SEEN.on(face, q)
    out = face.lay(on)[1]
    rows, n = 7, len(q)
    share = np.concatenate([drop * k / (rows - 1) for k in range(rows)])
    # (Clear of the skin that is drawn out behind it, which hangs further out than it does.)
    v = np.concatenate([on + out * (.012 + .022 * (k / (rows - 1)) * drop)[:, None] for k in range(rows)])
    f = np.array([c for k in range(rows - 1) for i in range(k * n, k * n + n - 1) for c in ((i, i + n, i + n + 1), (i, i + n + 1, i + 1))])
    fig.sheet('mouth', 'mouth', v, f, lambda p: {'jaw': share, 'head': 1 - share})
    low = np.concatenate([on + out * (.016 + .022 * drop)[:, None], np.full((n, 1), LINE * .9)], 1)
    fig.wire('lower lip', 'ink', [low], lambda p: {'jaw': np.repeat(drop, len(p) // n), 'head': 1 - np.repeat(drop, len(p) // n)}, pencil=True)
    draw('lip', 'ink', SEEN.lay(face, [INK[LIP]], .018), 'face', weigh=head, lift=.018)
    for S in 'LR':
        draw(f'eye {S}', 'ink', SEEN.lay(face, lines(EYES[S]), .014), 'face', weigh=whole(f'eye{S}'), lift=.014)
        draw(f'brow {S}', 'ink', SEEN.lay(face, lines(BROWS[S]), .014), 'face', weigh=whole(f'brow{S}'), lift=.014)
        fig.sheet(f'pupil {S}', 'mouth', *senator.filled(face, PUPILS[S], .010, SEEN, 4), whole(f'eye{S}'))

    worn = {}

    def to_coat(v, f):
        shoulders = [q[(q[:, 1] < 960)] for q in lines(SHOULDERS)]
        rest = [(400, 700), (300, 800), (520, 800), (400, 1000), (200, 1000), (580, 1000), (60, 1250), (700, 1250), (400, 1400)]
        worn['bend'] = COAT.bend(v, f, [*shoulders, *lines(COLLAR)], INSET, 40, rest)
        return worn['bend']
    form('coat', 'coat', coat_form, (-2.4, -1.2, -6.1), (2.4, 1.3, .3), .042, .95, coat_weights, bend=to_coat)
    form('scarf', 'scarf', scarf_form, (-1.1, -1.2, -2.6), (1.1, 1.2, 0), .040, .8, E.shirt_weights, bend=lambda v, f: worn['bend'])
    form('cloth', 'coat', whole_form, (-2.4, -1.2, -6.1), (2.4, 1.3, .3), .045, .8, coat_weights, bend=lambda v, f: worn['bend'])
    fig.forms.pop()
    cloth = 'cloth'
    draw('neck marks', 'ink', SEEN.lay(face, lines(ROUND_NECK), .016), 'face', lift=.016)
    draw('coat lines', 'ink', parted(fig.under(cloth), COAT.lay(fig.under(cloth), lines(OF_COAT), .036)), cloth, lift=.036)
    marks, seam = coat_strokes(fig.unders['coat'])
    draw('coat marks', 'ink', marks, 'coat', lift=.026)
    draw('coat seam', 'ink', seam, 'coat', lift=.026, view='his back')
    coat = fig.unders['coat']
    fig.wire('collar his left', 'ink', collar_edge(coat), lambda p: coat.lay(p)[2], pencil=True, view='his left')
    form('trousers', 'trousers', body.trouser_form, (-1.4, -.8, -11.1), (1.4, .95, -4.2), .040, .50, E.leg_weights)
    draw('trouser marks', 'ink', senator.trouser_strokes(), 'trousers')
    for s, side in ((1, 'left'), (-1, 'right')):
        hand = sided(s, lambda p: cut(body.arm_form(p), p[..., 2] + 4.45, 0.02), (1.2, -.8, -6.4), (2.3, .6, -4.3))
        form(f'arm {side}', 'paper', *hand, .026, .50, E.arm_weights)
        draw(f'arm marks {side}', 'ink', senator.hand_strokes(hand[0], s), f'arm {side}')
        shoe = sided(s, B.shoe_form, (.1, -1.5, -11.6), (1.7, .8, -10.4))
        form(f'shoe {side}', 'shoe', *shoe, .034, .5, E.foot_weights)
        draw(f'laces {side}', 'lace', senator.lace_strokes(shoe[0], s), f'shoe {side}')
        form(f'sole {side}', 'paper', *sided(s, B.sole_form, (.1, -1.5, -11.6), (1.7, .8, -11.2)), .034, .5, E.foot_weights)
    return fig
