"""
Paint Guy: a watercolor of a bald man with a big black beard, stood up in three dimensions.

His head is the painting's own. painting.py takes the paint off its paper (paint_guy_painting.npz); here a head is made to the
outline it was painted with, and the paint laid round it from where he was painted (SEEN), so that from there he is that painting: his
blotchy skin, the beard, the grin, two brush strokes for eyes, and the few pen marks that stand off beside him. What it does not
show of him is its mirror, and more of the same skin behind. Below his neck he is made up to go with that.
"""
import math
import os

import body
import kit
from kit import B, BACK, E, FACE, FRONT, NONE, capsule, cut, ellipsoid, join, noise, np, sided, spot, step, surface_point, swept, whole
from mathutils import Matrix, Vector

MODULE, TITLE = 'paint', 'Paint Guy'
SEEN = kit.Viewpoint(.32, -.13, .05, 147, (204, 194), FACE)
PAINTING = np.load(os.path.join(kit.HERE, 'paint_guy_painting.npz'))
THROUGH = PAINTING['through'].astype(float) / 220       # How much of the paper's light comes through the paint, at each pixel.


# --- the head ------------------------------------------------------------------------------------------------------------

# The nose, only enough to turn the light: height, how far it stands off, how wide it is.
NOSE = np.array(((0.20, 0.00, 0.10), (0.05, 0.05, 0.10), (-0.10, 0.10, 0.11), (-0.20, 0.12, 0.13), (-0.32, 0.00, 0.15)))


def skull(p):
    d = ellipsoid(p, (0, 0.14, 0.27), (0.745, 0.86, 0.80))
    d = join(d, ellipsoid(p, (0, -0.10, -0.20), (0.70, 0.70, 0.74)), 0.18)
    return join(d, ellipsoid(p, (0, -0.42, -0.74), (0.36, 0.30, 0.26)), 0.24)


def head_form(p):
    """His head with the beard on it, as one."""
    height, width = (np.interp(p[..., 2], NOSE[::-1, 0], NOSE[::-1, k]) for k in (1, 2))
    d = skull(p) - np.where(p[..., 1] < 0, height * np.exp(-(p[..., 0] / width) ** 2), 0)
    d = join(d, ellipsoid(p, (0, -0.32, -0.78), (0.54, 0.52, 0.46)), 0.20)
    d = join(d, ellipsoid(p, (0, -0.46, -0.98), (0.35, 0.34, 0.30)), 0.18)
    for s in (-1, 1):
        d = join(d, ellipsoid(p, (s * 0.76, 0.22, -0.16), (0.11, 0.17, 0.27)), 0.05)
    return d


# --- the paint, round his head -------------------------------------------------------------------------------------------------

MIDDLE, WIDE = FACE + (0, 0, -.10), 768      # What it is wrapped round him from, and how many cells round (half as many from top to bottom).


def paint_round(head):
    """The painting wrapped round his head: rows from under him to over him, cells from behind him round by his right."""
    H, W = WIDE // 2, WIDE
    up, a = np.meshgrid((np.arange(H) + .5) / H * math.pi - math.pi / 2, (np.arange(W) + .5) / W * 2 * math.pi - math.pi, indexing='ij')
    way = np.stack([np.cos(up) * np.sin(a), -np.cos(up) * np.cos(a), np.sin(up)], -1).reshape(-1, 3)
    p, n = np.zeros_like(way), np.zeros_like(way)
    for i, d in enumerate(way):
        hit = head.tree.ray_cast(Vector(MIDDLE), Vector(d))
        p[i], n[i] = hit[0], head.N[head.F[hit[2]]].mean(0)
    n /= np.linalg.norm(n, axis=1, keepdims=True)

    def at(px):
        """The paint at pixels, between them."""
        q = np.clip(px - .5, 0, 398.99)
        i, f = np.floor(q).astype(int), (q % 1)[..., None]
        x, y = i[..., 0], i[..., 1]
        return ((THROUGH[y, x] * (1 - f[:, 0]) + THROUGH[y, x + 1] * f[:, 0]) * (1 - f[:, 1]) + (THROUGH[y + 1, x] * (1 - f[:, 0]) + THROUGH[y + 1, x + 1] * f[:, 0]) * f[:, 1])

    def swatch(box, u, v):
        """More of a patch of it, turned back at its sides."""
        x0, y0, x1, y1 = box
        fold = lambda t, w: np.abs((t + w) % (2 * w) - w)  # noqa: E731
        return at(np.stack([x0 + fold(u, x1 - x0), y0 + fold(v, y1 - y0)], -1))
    flip = np.array((-1, 1, 1))
    direct, other = np.clip(-(n @ SEEN.into), 0, 1), np.clip(-((n * flip) @ SEEN.into), 0, 1)
    for w, q in ((direct, p), (other, (p - FACE) * flip + FACE)):
        for i in np.nonzero(w > .02)[0]:        # (Not where something of him is before it.)
            hit = head.tree.ray_cast(Vector(q[i] - SEEN.into * 5), Vector(SEEN.into))
            if hit[0] is None or (hit[0] - Vector(q[i])).length > .12:
                w[i] = 0
    direct, other = step(direct, .24, .46), step(other, .12, .34)
    other = other * (1 - direct)
    rest = 1 - direct - other
    u, v = a.reshape(-1) * 125, up.reshape(-1) * 130
    low = step(-up.reshape(-1) + .12 * np.sin(a.reshape(-1) * 9), .55, .75) * step(-np.abs(a.reshape(-1)), -2.1, -1.8)
    more = swatch((152, 52, 262, 118), u, v) * (1 - low)[:, None] + swatch((168, 268, 200, 330), u, v) * low[:, None]
    out = at(SEEN.seen(p)) * direct[:, None] + at(SEEN.seen((p - FACE) * flip + FACE)) * other[:, None] + more * rest[:, None]
    return out.reshape(H, W, 3)


def neck_form(p):
    return capsule(p, (0, .22, -1.6), (0, .20, -.1), .54, .52)


def sleeve(p, s):
    """A t-shirt's, loose on the arm and cut off above the elbow."""
    return cut(body.limb(p, body.ARM, .105, s) - .03 * step(-p[..., 2], 2.2, 3.0), -2.98 + .30 * (s * p[..., 0] - 1.5) - p[..., 2], .03)


def collar(y):
    """The height of the neck's edge at a depth."""
    return -.74 + np.where(y < .1, .50, .10) * (y - .1)


shirt_form, shirt_weights = body.one_piece(lambda p: body.trunk_form(p, 1.13, collar), sleeve)


# --- his marks: what Grease Pencil draws --------------------------------------------------------------------------------

def beside(head, q):
    """A line of the painting's that is off the paint, as deep in the picture as what it runs beside."""
    px, depth = SEEN.seen(head.V), (head.V - FACE) @ SEEN.into
    d = np.array([np.median(depth[np.argsort(np.hypot(*(px - r[:2]).T))[:12]]) for r in q])
    d = np.polyval(np.polyfit(np.arange(len(d)), d, 1), np.arange(len(d)))
    return np.concatenate([SEEN.point(q, d), q[:, 2:] / SEEN.scale], 1)


def shirt_strokes():
    out = []
    # The neckline: where the wash pooled along it.
    for lo, hi, r in ((-150, -30, .030), (-8, 120, .024)):
        line = []
        for t in np.radians(np.linspace(lo, hi, 26)):
            q = np.array((0.61 * math.sin(t), 0.10 - 0.60 * math.cos(t), 0.0))
            q[2] = collar(q[1]) - .045
            line.append((*surface_point(shirt_form, q[None])[0][0], r * (0.35 + math.sin(math.pi * (len(line) + 1) / 28))))
        out.append(np.array(line))
    # Folds: each where the cloth is pulled, and no two alike.
    for way, line in ((FRONT, [(1.06, 0, -2.58, .007), (.86, 0, -2.84, .039), (.56, 0, -3.00, .006)]), (FRONT, [(-1.00, 0, -3.98, .007), (-.74, 0, -4.18, .037), (-.40, 0, -4.18, .006)]),
                      (FRONT, [(.30, 0, -4.46, .005), (.55, 0, -4.40, .029), (.78, 0, -4.46, .005)]), (BACK, [(-.95, 0, -2.70, .007), (-.65, 0, -2.98, .037), (-.30, 0, -3.06, .006)]),
                      (BACK, [(.92, 0, -3.95, .007), (.62, 0, -4.18, .035), (.28, 0, -4.14, .006)]), (FRONT, [(1.40, 0, -2.40, .006), (1.55, 0, -2.52, .031), (1.72, 0, -2.48, .006)]),
                      (BACK, [(-1.38, 0, -2.20, .006), (-1.54, 0, -2.36, .031), (-1.72, 0, -2.30, .006)])):
        out += swept(shirt_form, line, way)
    return out


def trouser_strokes():
    form, out = body.trouser_form, []
    for s in (-1, 1):
        out += swept(form, [(s * .60, 0, -4.80, .009), (s * .74, 0, -5.02, .032), (s * .98, 0, -5.22, .009)], FRONT)
        out += swept(form, [(s * .46, 0, -10.24, .007), (s * .66, 0, -10.38, .034), (s * .92, 0, -10.28, .007)], FRONT)
        out += swept(form, [(s * .34, 0, -5.02, .012), (s * .33, 0, -5.42, .028), (s * .55, 0, -5.58, .030), (s * .78, 0, -5.42, .027), (s * .79, 0, -5.02, .010)], BACK, 30)
        out += swept(form, [(s * .42, 0, -8.02, .006), (s * .62, 0, -8.10, .030), (s * .84, 0, -8.04, .006)], BACK)
    out += swept(form, [(.20, 0, -5.50, .007), (.42, 0, -5.38, .032), (.68, 0, -5.42, .006)], FRONT)
    out += swept(form, [(-.44, 0, -7.86, .006), (-.62, 0, -7.95, .028), (-.82, 0, -7.86, .006)], FRONT)
    return out + swept(form, [(.10, 0, -4.80, .012), (.10, 0, -5.12, .030), (.0, 0, -5.46, .006)], FRONT, 18)


def arm_strokes(form, s):
    """The lines between his fingers."""
    out = []
    flip, w = np.array((s, 1, 1)), np.array(B.ARM[2])
    turn = np.array(Matrix.Rotation(-B.HAND_TURN, 3, 'Z'))
    for off, length in ((-.13, .40), (0, .44), (.12, .32)):
        line = [(*((w + turn @ (0.0, off * k, -h)) * flip), r) for k, h, r in ((1, .58, .005), (1.05, .60 + length * .5, .011), (1.1, .60 + length, .004))]
        out += swept(form, line, (turn @ (-1.0, 0, 0)) * flip, 10)
    return out


def shoe_strokes(form, s):
    out, turn = [], math.radians(14)
    for y, w in ((-.66, .12), (-.51, .14), (-.36, .15)):
        line = [(s * (.72 + x * math.cos(turn) - y * math.sin(turn)), .18 + x * math.sin(turn) + y * math.cos(turn), -9, r)
                for x, r in ((-w, .012), (0, .024), (w, .012))]
        out += swept(form, line, (0, 0, -1), 9)
    return out


# --- weights ------------------------------------------------------------------------------------------------------------------

LIP = kit.curve([(212, 262, .02), (222, 266, .02), (233, 272, .02), (245, 278, .02), (256, 280, .02)], 20)      # Under his teeth, in the painting.


def jaw_share(p):
    """How far a point of his head goes with the jaw: what is under the grin, less toward the hinge."""
    q = p - FACE
    return step(-q[..., 2], 0.545, 0.67) * step(-q[..., 1], -0.10, 0.30)


def head_weights(p):
    j = jaw_share(p)
    return {'jaw': j, 'head': 1 - j}


# --- what is baked into each form's points: where the pen touched, and where the wash settled ------------------------------------

def eased(q):
    from scipy.ndimage import gaussian_filter1d
    return gaussian_filter1d(q[:-1], 4, axis=0, mode='wrap')


def round_it(p, x, y):
    """How far round a limb about (x, y) each point is from in front, in parts of 30 cm: what more of his skin is laid by."""
    return np.abs(np.arctan2(p[..., 0] - x, -(p[..., 1] - y))) * np.hypot(p[..., 0] - x, p[..., 1] - y) * E.SCALE / .30


def pen(p, bias=0.0, size=2.1, seed=0.0):
    """How much of a line there is round him at each point: whole for a stretch, then none."""
    return step(noise(p, size, seed) + bias, 0.42, 0.60)


def cloth_wash(dark, seed):
    """A wash of cloth, darker by `dark(p)` where it pooled."""
    return lambda p: 0.46 + 0.16 * noise(p, 1.5, seed) + 0.08 * noise(p, 0.6, seed + 3) + dark(p)


# --- all of him ------------------------------------------------------------------------------------------------------------------

def figure():
    lids = {S: SEEN.point(PAINTING[f'eye{S}'][12:13], -.7)[0] for S in 'LR'}
    fig = kit.Figure(kit.bones(lids, FACE + (0, 0.02, -0.24), SEEN.point(np.array([(234., 268.)]), -.8)[0], 0.20))
    form, draw = fig.form, fig.draw

    def to_painting(v, f):
        move = SEEN.bend(v, f[~((v[f, 0] > .62) & (v[f, 1] > -.10)).any(1)], [eased(PAINTING['edge'])], .5, 60, rest=[(186, 130), (286, 153), (234, 266)])
        return lambda p: move(p) - (.09 * step(p[:, 0], .60, .74) * step(p[:, 1], -.10, .06))[:, None] * SEEN.right
    form('face', 'head', head_form, (-1.1, -1.3, -1.6), (1.1, 1.2, 1.3), .026, .60, head_weights, FACE, lambda p: 0 * p[..., 0], lambda p: 0 * p[..., 0] + .5, bend=to_painting)
    head = fig.unders['face']
    fig.picture = paint_round(head)
    fig.sheet('face lining', 'lining', head.V - head.N * .05, head.F, head_weights)      # (So that where its edge is broken, there is more of him behind.)
    # A patch of plain skin on that, for the rest of him: where it is, and how far from its middle to its sides (cells' share, and as it is on him).
    a = SEEN.on(head, np.array([(205., 88.), (167., 88.), (243., 88.), (205., 62.), (205., 114.)])) - MIDDLE
    u, v = np.arctan2(a[:, 0], -a[:, 1]) / (2 * math.pi) + .5, np.arcsin(a[:, 2] / np.linalg.norm(a, axis=1)) / math.pi + .5
    fig.patch = [u[0], v[0], (u[2] - u[1]) / 2, (v[3] - v[4]) / 2, 38 / 147 * E.SCALE, 26 / 147 * E.SCALE]
    for S in 'LR':
        draw(f'eye {S}', 'brush', SEEN.lay(head, [PAINTING[f'eye{S}'] * (1, 1, 1.08)], .010), 'face', NONE, whole(f'eye{S}'), .010)

    def parting(p):         # The dark of the mouth is drawn out as the jaw drops, from a line under his teeth: its top edge stays, its bottom one goes.
        q = SEEN.seen(p)
        low = np.clip(.5 + (q[:, 1] - np.interp(q[:, 0], LIP[:, 0], LIP[:, 1])) / .03, 0, 1)
        return {'jaw': low, 'head': 1 - low}
    draw('mouth', 'mouth', SEEN.lay(head, [LIP], .006), 'face', NONE, parting, .006)
    fig.wire('pen marks', 'ink', [beside(head, PAINTING[f'pen_{k}']) for k in ('crown', 'ear', 'cheek')], whole('head'))

    form('neck', 'skin', neck_form, (-.8, -.8, -2), (.8, .8, .8), .05, .5, E.neck_weights, NONE, lambda p: round_it(p, 0, .2),
         lambda p: 0.60 + 0.14 * noise(p, .8, 4) + 0.25 * step(p[..., 2], -.75, -.35))
    form('shirt', 'shirt', shirt_form, (-2.4, -1, -5), (2.4, 1.1, -.4), .036, .45, shirt_weights, NONE, lambda p: pen(p, -.10, 1.3, 1),
         cloth_wash(lambda p: 0.26 * step(p[..., 2], -1.25, -.75) + 0.18 * step(-p[..., 2], 4.4, 4.72) + 0.18 * step(np.abs(p[..., 0]) - p[..., 2] * .3, 2.28, 2.5) - 0.14 * spot(p, (.35, -.7, -2.2), (.55, .6, .7)), 5))
    draw('shirt marks', 'fold', shirt_strokes(), 'shirt')
    form('trousers', 'trousers', body.trouser_form, (-1.4, -.8, -11.1), (1.4, .95, -4.2), .040, .45, E.leg_weights, NONE, lambda p: pen(p, -.12, 1.3, 3),
         cloth_wash(lambda p: 0.18 * step(-p[..., 2], 10.2, 10.7) + 0.16 * step(p[..., 2], -5.5, -4.9) - 0.12 * spot(np.abs(p), (.6, .4, 7.9), (.4, .8, .6)), 8))
    draw('trouser marks', 'crease', trouser_strokes(), 'trousers')
    for s, side in ((1, 'left'), (-1, 'right')):
        # (Only as far up his sleeve as can be seen: more of it would come through the cloth as his arm swings.)
        arm = sided(s, lambda p: cut(body.arm_form(p), p[..., 2] + 2.74, .02), (.9, -.8, -6.4), (2.3, .6, -2.5))
        form(f'arm {side}', 'skin', *arm, .026, .45, E.arm_weights, NONE, lambda p, s=s: round_it(p, s * np.interp(-p[..., 2], (1.56, 3.5, 5, 6), (1.27, 1.65, 1.74, 1.78)), np.interp(-p[..., 2], (1.56, 3.5, 5, 6), (.12, .14, -.1, -.2))),
             lambda p, s=s: 0.46 + 0.16 * noise(p, .9, 9 + s) + 0.20 * step(-p[..., 2], 5.0, 5.7) + 0.16 * step(p[..., 2], -3.3, -3.0))
        draw(f'arm marks {side}', 'ink', arm_strokes(arm[0], s), f'arm {side}')
        shoe = sided(s, B.shoe_form, (.1, -1.5, -11.6), (1.7, .8, -10.4))
        form(f'shoe {side}', 'shoe', *shoe, .034, .5, E.foot_weights, NONE, lambda p: pen(p, -.05, .8, 4), cloth_wash(lambda p: 0.16 * step(-p[..., 2], 11.1, 11.35), 12))
        draw(f'laces {side}', 'lace', shoe_strokes(shoe[0], s), f'shoe {side}')
        form(f'sole {side}', 'sole', *sided(s, B.sole_form, (.1, -1.5, -11.6), (1.7, .8, -11.2)), .034, .5, E.foot_weights, NONE, lambda p: pen(p, .0, .8, 4), lambda p: 0.5 + 0 * p[..., 0])
    return fig
