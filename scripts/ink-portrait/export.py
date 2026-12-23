"""
The ink man rigged for the engine: writes src/people/ink/data.js, which people/ink.js draws and moves.

He is built as build.py builds him, but standing square (his head to the front, his neck in the middle), at real size,
on the human's bones by name (people/human/skeleton.js) at his own joints, so every clip the human plays poses him.
Each form is thinned for the game and weighted to the bones by where on him it is; every pen stroke becomes a ribbon
lying on the form it was drawn on, weighted as the form is under it, so that it moves with the cloth or the skin.

    python export.py [<data.js>]
"""
import base64
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import build as B

OUT = os.path.join(B.HERE, '..', '..', 'src', 'people', 'ink', 'data.js')
HEIGHT = 1.78
GROUND = B.FLOOR - 0.057       # (His soles are a little rounded underneath.)
SCALE = HEIGHT / (1.56 - GROUND)
FACE_AT = np.array((0.0, -0.24, 0.45))       # Where the head's own middle stands on the body.


def engine(p):
    """Build space (facing -y, z up) to the engine's (facing +z, y up, meters, his soles on 0)."""
    p = np.asarray(p, float)
    return np.stack([p[..., 0], p[..., 2] - GROUND, -p[..., 1]], -1) * SCALE


def turned(n):
    n = np.asarray(n, float)
    return np.stack([n[..., 0], n[..., 2], -n[..., 1]], -1)


# --- bones ---------------------------------------------------------------------------------------------------------

def hand_point(local):
    """A point of his left hand, from the hand's own space (arm_form's)."""
    return np.array(B.ARM[2]) + np.array(Matrix.Rotation(-B.HAND_TURN, 3, 'Z') @ Vector(local))


def finger_joints():
    out = {}
    root, bend = np.array((-0.02, -0.20, -0.24)), np.array((-0.06, -0.32, -0.46))
    out['thumb'] = [root, (root + bend) / 2, bend, bend + (-0.02, 0.02, -0.21)]
    for name, (off, length, _) in zip(('index', 'middle', 'ring', 'pinky'), B.FINGERS):
        root = np.array((0.02, off, -0.58))
        knuckle = root + (0.0, off * 0.10, -length * 0.5)
        tip = knuckle + (-0.08, -0.02, -length * 0.48)
        out[name] = [root, knuckle, (knuckle + tip) / 2, tip]
    curls = {}
    for name, joints in out.items():
        d = joints[3] - joints[0]
        axis = np.cross(d / np.linalg.norm(d), (-1.0, 0, 0))        # Closing toward the palm (-x).
        curls[name] = np.array(Matrix.Rotation(-B.HAND_TURN, 3, 'Z') @ Vector(axis / np.linalg.norm(axis)))
    return {k: [hand_point(q) for q in v] for k, v in out.items()}, curls


FINGERS, CURLS = finger_joints()
SHOE = 0.18, -0.55      # Where the shoe hangs from, and how far forward of that it bends.
turn = math.radians(14)
BALL = (0.72 - SHOE[1] * math.sin(turn), SHOE[0] + SHOE[1] * math.cos(turn), B.FLOOR + 0.22)


def bones(eyes):
    at = {'spine': (0, .10, -4.10), 'chest': (0, .12, -2.95), 'neck': (0, .10, -1.00), 'head': (0, .02, -.02)}
    jaw, mouth = FACE_AT + (0, -.15, -.45), FACE_AT + (0, -.72, -.62)
    out = [('root', None, (0, 0, GROUND)), ('hips', 'root', (0, .10, -4.75)), ('spine', 'hips', at['spine']),
           ('chest', 'spine', at['chest']), ('neck', 'chest', at['neck']), ('head', 'neck', at['head']),
           ('jaw', 'head', jaw), ('tongue', 'jaw', jaw), ('lipUpper', 'head', mouth), ('lipLower', 'jaw', mouth)]
    for s, S in ((1, 'L'), (-1, 'R')):
        eye = eyes[S]
        out += [(f'{n}{S}', 'head', eye) for n in ('eye', 'lidUp', 'lidLow', 'brow')]
        out.append((f'lipCorner{S}', 'head', mouth + (.16 * s, 0, 0)))
    for s, S in ((1, 'L'), (-1, 'R')):
        def side(p):
            return (p[0] * s, p[1], p[2])
        out += [(f'clavicle{S}', 'chest', side((.18, .05, -1.22))), (f'arm{S}', f'clavicle{S}', side((1.20, .12, -1.52))),
                (f'fore{S}', f'arm{S}', side(B.ARM[1])), (f'hand{S}', f'fore{S}', side(B.ARM[2]))]
        for name, j in FINGERS.items():
            for k in range(3):
                out.append((f'{name}{k + 1}{S}', f'{name}{k}{S}' if k else f'hand{S}', side(j[k])))
        out += [(f'thigh{S}', 'hips', side((.53, .10, -5.10))), (f'shin{S}', f'thigh{S}', side(B.KNEE)),
                (f'foot{S}', f'shin{S}', side((.70, .18, -10.80))), (f'toes{S}', f'foot{S}', side(BALL))]
    return out


# --- weights: each form's, by where a point of it is -----------------------------------------------------------------

def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def chain(value, *stops):
    """Down a line of bones: [(bone, the value it hands over at, over how much)], the last with none."""
    out, left = {}, np.ones_like(value)
    for name, at, over in stops[:-1]:
        go = step(value, at - over, at + over)
        out[name] = out.get(name, 0) + left * (1 - go)
        left = left * go
    out[stops[-1][0]] = left
    return out


def mixed(*pairs):
    out = {}
    for w, share in pairs:
        for k, v in w.items():
            out[k] = out.get(k, 0) + v * share
    return out


def sides(x, over):
    left = step(x, -over, over)
    return (('L', left), ('R', 1 - left))


def leg_weights(p):
    x, z = p[..., 0], p[..., 2]
    parts = []
    for S, share in sides(x, 0.16):
        # The seat gives to the thigh later in the middle, where the legs join.
        inner = np.clip(1 - np.abs(x) / 0.5, 0, 1)
        parts.append((chain(-z, ('hips', 5.05 + 0.30 * inner, 0.42), (f'thigh{S}', -B.KNEE[2], 0.38), (f'shin{S}',)), share))
    return mixed(*parts)


def shirt_weights(p):
    x, z = p[..., 0], p[..., 2]
    trunk = chain(-z, ('neck', 0.72, 0.22), ('chest', 3.05, 0.55), ('spine', 4.05, 0.45), ('hips',))
    # The skirt of it goes as the jeans under it do.
    skirt = step(-z, 3.95, 4.45)
    trunk = mixed((trunk, 1 - skirt), (leg_weights(p), skirt))
    out, total = [], np.zeros_like(x)
    for s, S in ((1, 'L'), (-1, 'R')):
        # The shoulders lift with the arms.
        lift = 0.75 * step(x * s, 0.45, 1.05) * step(z, -2.10, -1.40)
        out.append(({f'clavicle{S}': np.ones_like(x)}, lift))
        total = total + lift
    return mixed((trunk, 1 - total), *out)


def to_segment(p, a, b):
    a, b = np.array(a, float), np.array(b, float)
    t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1)


def arm_weights(p):
    s = np.where(p[..., 0] > 0, 1.0, -1.0)
    q = p * np.stack([s, np.ones_like(s), np.ones_like(s)], -1)
    axis = np.array(B.ARM[2]) - np.array(B.ARM[1])
    axis = axis / np.linalg.norm(axis)
    wrist = (q - np.array(B.ARM[2])) @ axis
    w = chain(-q[..., 2], ('arm', -B.ARM[1][2], 0.24), ('all',))
    past = step(wrist, -0.12, 0.14)
    w['fore'], w['hand'] = w.pop('all') * (1 - past), step(-q[..., 2], 4.4, 4.5) * past
    # The hand: each finger's bones near it, blended with its neighbors where they are joined, into the palm at the knuckles.
    names, near = [], []
    for name, j in FINGERS.items():
        for k in range(3):
            names.append(f'{name}{k + 1}')
            near.append(to_segment(q, j[k], j[k + 1]))
    near = np.stack(near, -1)
    pull = 1 / np.maximum(near, 0.02) ** 8
    pull = pull / pull.sum(-1, keepdims=True)
    long = np.array(Matrix.Rotation(-B.HAND_TURN, 3, 'Z') @ Vector((0, 0, -1)))
    down = (q - np.array(B.ARM[2])) @ long
    thumb = sum(pull[..., names.index(f'thumb{k}')] for k in (1, 2, 3))
    reach = np.maximum(step(down, 0.50, 0.68) * (1 - thumb),
                       step(-to_segment(q, *(FINGERS['thumb'][k] for k in (1, 3))), -0.15, -0.07) * thumb)
    for k, name in enumerate(names):
        w[name] = w['hand'] * pull[..., k] * reach
    w['hand'] = w['hand'] * (1 - reach)
    out = {}
    for name, v in w.items():
        out[f'{name}L'], out[f'{name}R'] = v * (s > 0), v * (s < 0)
    return out


def foot_weights(p):
    s = np.where(p[..., 0] > 0, 1.0, -1.0)
    q = B.foot(p * np.stack([s, np.ones_like(s), np.ones_like(s)], -1))
    toes = step(-q[..., 1], -SHOE[1] - 0.16, -SHOE[1] + 0.16)
    return {'toesL': toes * (s > 0), 'footL': (1 - toes) * (s > 0), 'toesR': toes * (s < 0), 'footR': (1 - toes) * (s < 0)}


def neck_weights(p):
    return chain(p[..., 2], ('chest', -1.0, 0.25), ('neck', -0.25, 0.35), ('head',))


def whole(bone):
    return lambda p: {bone: np.ones(p.shape[:-1])}


def packed(weights, names):
    """The four heaviest bones on each point, and their weights in 255ths, summing to 255."""
    W = np.zeros((len(next(iter(weights.values()))), len(names)))
    for k, v in weights.items():
        W[:, names.index(k)] += v
    order = np.argsort(-W, 1, kind='stable')[:, :4]
    w = np.take_along_axis(W, order, 1)
    w = w / w.sum(1, keepdims=True)
    b = np.floor(w * 255).astype(int)
    b[:, 0] += 255 - b.sum(1)
    order[b == 0] = 0
    return order.astype(np.uint8), b.astype(np.uint8)


# --- forms and strokes ----------------------------------------------------------------------------------------------

def outward(form, p, h=0.012):
    """The way out of a form at points `p`: its distance's gradient."""
    g = np.stack([form(p + e) - form(p - e) for e in np.eye(3) * h], -1)
    return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)


def thinned(ob, share):
    m = ob.modifiers.new('thin', 'DECIMATE')
    m.ratio = share
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    v = np.array([q.co for q in me.vertices])
    return v, np.array([t.vertices for t in me.loop_triangles])


def ribbons(strokes, form, spacing):
    """Strokes, [(point, radius)] each, as flat ribbons on `form` (dots as disks): points, normals, triangles."""
    V, N, F = [], [], []
    for s in strokes:
        p, w = np.array([q for q, _ in s], float), np.array([r for _, r in s], float)
        base = sum(len(v) for v in V)
        if len(s) == 2:         # A dot.
            c, r = p.mean(0), w.mean()
            n = outward(form, c[None])[0]
            u = np.cross(n, (0, 0, 1.0) if abs(n[2]) < 0.9 else (1.0, 0, 0))
            u /= np.linalg.norm(u)
            a = np.linspace(0, 2 * np.pi, 9)[:-1, None]
            ring = c + r * (np.cos(a) * u + np.sin(a) * np.cross(n, u))
            V.append(ring)
            N.append(np.tile(n, (8, 1)))
            F += [(base, base + k, base + k + 1) for k in range(1, 7)]
            continue
        along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        count = max(3, int(round(along[-1] / spacing)) + 1)
        t = np.linspace(0, along[-1], count)
        p = np.stack([np.interp(t, along, p[:, k]) for k in range(3)], -1)
        w = np.interp(t, along, w)
        # Rounded off past each end.
        a, b = p[0] - p[1], p[-1] - p[-2]
        a, b = a / (np.linalg.norm(a) or 1), b / (np.linalg.norm(b) or 1)
        p = np.concatenate([[p[0] + a * w[0] * .85], p, [p[-1] + b * w[-1] * .85]])
        w = np.concatenate([[w[0] * .45], w, [w[-1] * .45]])
        n = outward(form, p)
        d = np.gradient(p, axis=0)
        across = np.cross(d, n)
        across /= np.maximum(np.linalg.norm(across, axis=1, keepdims=True), 1e-9)
        k = len(p)
        V.append(np.stack([p - across * w[:, None], p + across * w[:, None]], 1).reshape(-1, 3))
        N.append(np.repeat(n, 2, 0))
        for i in range(k - 1):
            q = base + 2 * i
            F += [(q, q + 1, q + 3), (q, q + 3, q + 2)]
    V, N, F = np.concatenate(V), np.concatenate(N), np.array(F)
    # Every face turned out, as the form is.
    turn = np.einsum('ij,ij->i', np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), N[F[:, 0]]) < 0
    F[turn] = F[turn][:, ::-1]
    return V, N, F


def main(path):
    # Square on, his neck in the middle (the drawing has it a little to one side).
    B.NECK, B.NECK_X = ((0, 0.14, -1.45), (0, 0.20, -0.1)), 0.0
    bpy.ops.wm.read_factory_settings(use_empty=True)
    plain, still = bpy.data.materials.new('plain'), Matrix.Identity(4)
    parts, under = [], {}

    def form(name, material, sdf, lo, hi, step_, share, weigh, shift=None):
        ob, _ = B.mesh(name, sdf, lo, hi, still, plain, step=step_)
        v, f = thinned(ob, share)
        n = outward(sdf, v)
        if shift is not None:
            v = v + shift
        w = weigh(v)
        parts.append((name, material, v, n, f, w))
        under[name] = BVHTree.FromPolygons(v.tolist(), f.tolist()), v, f, w
        return ob

    def ink(name, material, strokes, sdf, on, spacing=0.07, lift=0.012, shift=None, weigh=None):
        """Strokes laid on form `on` as it was thinned, each point moving as the triangle under it does (or by `weigh`)."""
        v, n, f = ribbons(strokes, sdf, spacing)
        if shift is not None:
            v = v + shift
        tree, V, F, W = under[on]
        share = {k: np.zeros(len(v)) for k in W}
        for i, p in enumerate(v):
            at, _, face, _ = tree.find_nearest(Vector(p))
            a, b, c = V[F[face]]
            at = np.array(at)
            k = np.linalg.lstsq(np.stack([b - a, c - a], 1), at - a, rcond=None)[0]
            k = np.clip((1 - k.sum(), *k), 0, 1)
            for bone, w in W.items():
                share[bone][i] = w[F[face]] @ k / k.sum()
            v[i] = at + n[i] * lift
        parts.append((name, material, v, n, f, weigh(v) if weigh else share))

    # The head, in its own space, then set on the neck.
    form('face', 'paper', B.head_form, (-1, -1.3, -1.2), (1, 1.2, 1.2), .027, .34, whole('head'), FACE_AT)
    form('hair', 'hair', B.hair_form, (-1.1, -1.1, -.8), (1.1, 1.3, 1.4), .035, .40, whole('head'), FACE_AT)
    _, tree = B.mesh('cast', B.head_form, (-1, -1.3, -1.2), (1, 1.2, 1.2), B.HEAD, plain, step=.027)
    marks = {k: B.cast_marks(v, tree) for k, v in B.face_marks().items()}
    for strokes in marks.values():
        strokes += [[(Vector((-q.x, q.y, q.z)), w) for q, w in s] for s in strokes if max(q.x for q, _ in s) < -0.28
                    and (strokes is marks['stubble'] or s[0][0].x < -0.6)]
    # The eyes and the mouth on bones of their own, to blink and speak; the rest still on the head.
    eyes, mouth, rest = {'L': [], 'R': []}, [], []
    for s in marks['features']:
        c = np.mean([q for q, _ in s], 0)
        if c[2] < -0.45 and -0.28 < c[0] < 0.2:
            mouth.append(s)
        elif -0.02 < c[2] < 0.135 and 0.1 < abs(c[0]) < 0.6:
            eyes['L' if c[0] > 0 else 'R'].append(s)
        else:
            rest.append(s)
    lids = {S: np.array([q for s in e for q, _ in s]) for S, e in eyes.items()}
    lids = {S: FACE_AT + (e[:, 0].mean(), e[:, 1].mean(), e[:, 2].max() - 0.03) for S, e in lids.items()}
    lip = np.array([q for s in mouth for q, _ in s])
    middle = FACE_AT[2] + lip[:, 2].mean()

    def lips(p):
        low = step(-p[..., 2], -middle - 0.02, -middle + 0.05)
        return {'lipLower': low, 'head': 1 - low}

    fine = {'spacing': 0.022, 'lift': 0.012, 'shift': FACE_AT}
    for S in 'LR':
        ink(f'eye {S}', 'ink', eyes[S], B.head_form, 'face', weigh=whole(f'eye{S}'), **fine)
    ink('mouth', 'ink', mouth, B.head_form, 'face', weigh=lips, **fine)
    ink('face marks', 'ink', rest + marks['stubble'], B.head_form, 'face', **fine)

    form('neck', 'paper', B.neck_form, (-.8, -.7, -2), (.8, .8, .8), .05, .5, neck_weights)
    # The sleeves apart from the shirt's body, each seated in its shoulder, so that an arm lifts out of the armhole.
    sleeves = {}
    for s, side in ((1, 'left'), (-1, 'right')):
        lo, hi = ((.7, -.5, -3.4), (2.1, .8, -1)) if s > 0 else ((-2.1, -.5, -3.4), (-.7, .8, -1))
        sleeves[s] = B.surface(form(f'sleeve {side}', 'paper', lambda p, s=s: B.sleeve_form(p, s), lo, hi, .04, .30, whole(f"arm{'L' if s > 0 else 'R'}")))
    body = lambda p: B.shirt_form(p, False)
    shirt = form('shirt', 'paper', body, (-2.2, -.8, -4.9), (2.2, 1, -.4), .04, .30, shirt_weights)
    stripes, seams, arms = B.shirt_strokes(B.surface(shirt), sleeves)
    ink('stripes', 'ink', stripes + seams, body, 'shirt', spacing=.10)
    for s, side in ((1, 'left'), (-1, 'right')):
        ink(f'stripes {side}', 'ink', arms[s][0] + arms[s][1], lambda p, s=s: B.sleeve_form(p, s), f'sleeve {side}', spacing=.08)
    jeans = form('jeans', 'paper', B.jeans_form, (-1.4, -.8, -10.9), (1.4, .95, -4.2), .045, .30, leg_weights)
    ink('jeans marks', 'ink', B.jeans_strokes(B.surface(jeans)), B.jeans_form, 'jeans', spacing=.10)
    for s, side in ((1, 'left'), (-1, 'right')):
        def sided(sdf, lo, hi):
            return (sdf, lo, hi) if s > 0 else (B.mirrored(sdf), (-hi[0], *lo[1:]), (-lo[0], *hi[1:]))
        arm = sided(B.arm_form, (.9, -.8, -6.4), (2.3, .6, -1.2))
        ob = form(f'arm {side}', 'paper', *arm, .028, .30, arm_weights)
        ink(f'arm marks {side}', 'ink', B.arm_strokes(B.surface(ob), s), arm[0], f'arm {side}', spacing=.05)
        shoe = sided(B.shoe_form, (.1, -1.5, -11.6), (1.7, .8, -10.4))
        ob = form(f'shoe {side}', 'shoe', *shoe, .035, .35, foot_weights)
        ink(f'laces {side}', 'lace', B.lace_strokes(B.surface(ob), s), shoe[0], f'shoe {side}', spacing=.05)
        form(f'sole {side}', 'paper', *sided(B.sole_form, (.1, -1.5, -11.6), (1.7, .8, -11.2)), .035, .35, foot_weights)

    rig = bones(lids)
    names = [b[0] for b in rig]
    every = np.concatenate([engine(p[2]) for p in parts])
    lo, hi = every.min(0), every.max(0)
    text = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
    rows, points, faces = [], 0, 0
    for name, material, v, n, f, w in parts:
        assert len(v) < 65536, name
        q = np.round((engine(v) - lo) / (hi - lo) * 65535 - 32768).astype('<i2')
        bone, weight = packed(w, names)
        rows.append(f"  {{ name: '{name}', material: '{material}', count: {len(v)}, position: '{text(q)}', "
                    f"normal: '{text(np.round(turned(n) * 127).astype(np.int8))}', index: '{text(f.astype('<u2'))}', "
                    f"bone: '{text(bone)}', weight: '{text(weight)}' }},\n")
        points, faces = points + len(v), faces + len(f)
        print(f'{name:18} {len(v):6} points {len(f):6} faces')
    num = lambda p: '[' + ', '.join(f'{x:.5f}'.rstrip('0').rstrip('.') if abs(x) > 5e-6 else '0' for x in p) + ']'
    with open(path, 'w') as out:
        out.write('/** The ink man (people/ink.js): his bones, forms and pen strokes. Written by scripts/ink-portrait/export.py; not edited by hand. */\n')
        out.write('export const BONES = [\n')
        for name, parent, at in rig:
            out.write(f"  ['{name}', {repr(parent) if parent else 'null'}, {num(engine(at))}],\n")
        out.write('];\nexport const FINGERS = {\n')
        for name, j in FINGERS.items():
            out.write(f"  {name}: {{ joints: [{', '.join(num(engine(q)) for q in j)}], curl: {num(turned(CURLS[name]))} }},\n")
        out.write(f'}};\nexport const BOUNDS = [{num(lo)}, {num(hi)}];\nexport const PARTS = [\n{"".join(rows)}];\n')
    print(points, 'points', faces, 'faces', os.path.getsize(path) // 1024, 'KB', 'bounds', np.round(lo, 3), np.round(hi, 3))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else OUT)
