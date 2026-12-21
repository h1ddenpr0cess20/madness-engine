"""The heroine: the shonen fighter's female counterpart, built by the same pipeline.

She is drawn in his design coordinates (millimetres, y up, +z toward the viewer) with her own face, brows, eye
shape, bust and hair (`configure`, `tresses`). Then she is retargeted (`retarget`): her rest skeleton and every
vertex, normal and face key are moved together, bone by bone through the skin weights, so she is shorter than him,
with narrower shoulders and waist, wider hips, slimmer arms and smaller hands and feet. Her rig keeps his bone
names, so she plays every clip he does.
"""

import bpy
import numpy as np
from numpy import cos, pi, sin

import blend
import portrait
import rig
import uniform
from mane import cap, lock
from model import smooth, unit

# Her overall scale, and each bone's own scale (x, y, z) about its joint, on top of it.
SCALE = 0.94
FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')


def bone_scale(name, head_bones):
    if name in head_bones:
        return (1.03, 1.03, 1.03)  # (an anime heroine's head is large for her height)
    base = name.rstrip('LR') if name[-1:] in 'LR' else name
    base = base.rstrip('123')
    return {
        'hips': (1.07, 1, 1.03), 'spine': (0.88, 1, 0.92), 'chest': (0.90, 1, 0.96),
        'neck': (0.84, 1, 0.86), 'clavicle': (0.84, 1, 1), 'arm': (0.86, 1, 0.86), 'fore': (0.86, 1, 0.86),
        'hand': (0.9, 0.9, 0.9), 'thigh': (0.97, 1, 0.97), 'shin': (0.94, 1, 0.94),
        'foot': (0.93, 0.93, 0.93), 'toes': (0.93, 0.93, 0.93),
        **{f: (0.9, 0.9, 0.9) for f in FINGERS},
    }.get(base, (1, 1, 1))


# Her head's profile (as portrait.PROFILE's rows): his, with a narrower jaw coming to a smaller chin.
PROFILE = [
    (1427,  3,  66,  62), (1431, 12, 74, 41), (1443, 27, 79,  15),
    (1457, 44,  81, -11), (1465, 52, 84, -25), (1472, 58, 86, -38),
    (1484, 67,  86, -68), (1498, 75, 88, -89), (1505, 79, 89, -94),
    (1512, 83,  90,-101), (1526, 87, 90,-113), (1546, 89, 88,-118),
    (1567, 90,  90,-119), (1590, 91, 88,-117), (1624, 87, 76,-106),
    (1656, 71,  52, -89), (1681, 42, 26, -64), (1690,  3,-14, -21),
]

EYES = ('doe', 'bright', 'round', 'calm', 'sharp', 'fierce', 'bold')


def bust(x, y):
    """The depth (mm) her bust adds to the front of the gi: the cloth bridging across between the breasts and
    falling from their fullest point (rather than tucking under), the jacket's own folds and seams riding on it."""
    a = np.abs(x)
    across = np.exp(-(np.maximum(a-50, 0)/42)**2) * (.84 + .16*smooth(a, 0, 50))
    h = y - 1262
    down = np.where(h > 0, np.exp(-(h/52)**2), np.exp(-(h/58)**2))
    return 36 * across * down


def configure():
    """Set the modules she shares with him to draw her (before building)."""
    uniform.FIT['bust'] = bust
    portrait.set_profile(PROFILE)
    portrait.FACE = dict(brows='heroine', eyes=EYES)


# ———————————————————————————————————————————————— her hair

# His skull, as the hair cap is lofted on: an ellipsoid round (0, 1571, -18).
SKULL = np.array([103., 133., 116.])
CENTER = np.array([0., 1571., -18.])


def on_skull(direction, lift):
    """The point `lift` mm out from the skull, along a direction from its center."""
    d = unit(np.asarray(direction, float))
    k = 1 / np.linalg.norm(d / SKULL, axis=-1, keepdims=True)
    return CENTER + d * (k + lift)


def skull_normal(p):
    return unit((np.asarray(p, float) - CENTER) / SKULL**2)


def toward(a, e):
    return np.array([sin(a)*cos(e), sin(e), cos(a)*cos(e)])


def slerp(u, v, t):
    u, v = unit(u), unit(v)
    w = np.arccos(np.clip(u @ v, -1, 1))
    t = np.asarray(t, float)[:, None]
    if w < 1e-6:
        return np.broadcast_to(u, (len(t), 3))
    return (sin((1-t)*w)*u + sin(t*w)*v) / sin(w)


def hairline(a):
    """The elevation of her hairline at azimuth `a` (0 ahead, ±pi behind): high at the brow, low at the nape."""
    a = abs(a)
    return np.interp(a, [0, .9, 1.6, 2.3, pi], [.78, .36, -.2, -.6, -.84])


# Where the ponytail is tied: high at the back of the crown.
TIE = toward(pi, .9)


def tail_weights(x, y, z):
    """The tail turns with her head at the tie and with her chest at its tip."""
    head = smooth(y, 1470, 1590)
    chest = 1 - smooth(y, 1380, 1500)
    return {'head': head, 'neck': np.clip(1-head-chest, 0, 1), 'chest': chest}


def crown(model):
    # Combed back from the hairline all round to the tie, over the top of the head and up from the nape.
    for a in np.linspace(-2.75, 2.75, 23):
        start = toward(a, hairline(a) + .06)
        t = np.linspace(0, 1, 7)
        dirs = slerp(start, TIE, t)
        lift = 4 + 5*sin(pi*t)**.8 - 1.5*t
        pts = np.array([on_skull(d, l) for d, l in zip(dirs, lift)])
        w = 25 + 9*sin(pi*np.minimum(t*1.25, 1)) - 21*t**2
        d = 9 + 4*sin(pi*t) - 5*t**2
        mid = pts[len(pts)//2]
        nodes = [(*p, max(.3, wi), max(.2, di)) for p, wi, di in zip(pts, w, d)]
        lock(model, nodes, skull_normal(mid), shine=.7 if abs(a) < 2.1 else 0)
    # A band wound round where it is tied.
    tie = on_skull(TIE, 14)
    ring = np.linspace(0, 2*pi, 25)[:, None]
    axis = skull_normal(tie)
    side = unit(np.cross(axis, [1, 0, 0]))
    up = np.cross(axis, side)
    for k, r in enumerate((15, 17, 15)):
        path = tie + axis*(k*5 - 3) + 18*(side*cos(ring) + up*sin(ring))*(r/17)
        nodes = np.column_stack([path, np.full(len(path), 4.5)])
        model.loft('hair tie', 'wraps', _tube(nodes))


def _tube(nodes, count=8):
    """A closed tube of the given radius round a closed path."""
    path, r = nodes[:, :3], nodes[:, 3:4]
    tangent = unit(np.roll(path, -1, 0) - np.roll(path, 1, 0))
    n0 = unit(np.cross(tangent, [0, 0, 1]) + 1e-9)
    n1 = np.cross(tangent, n0)
    a = np.linspace(0, 2*pi, count, endpoint=False)
    return path[:, None] + r[:, None]*(n0[:, None]*cos(a)[None, :, None] + n1[:, None]*sin(a)[None, :, None])


def ponytail(model):
    # Out and up from the tie, then down her back to between the shoulder blades, the locks fanning apart.
    root = on_skull(TIE, 12)
    spine = np.array([root, root + [0, 26, -30], root + [0, 10, -76], [0, 1572, -208], [0, 1470, -202],
                      [0, 1390, -192], [0, 1318, -184]])
    for k, (dx, dz, length, w, d, curl) in enumerate([
            (0, 0, 1, 34, 20, 0), (-18, 5, .95, 29, 17, -1), (18, 5, .96, 29, 17, 1), (-10, -13, .9, 27, 16, -1),
            (11, -13, .92, 27, 16, 1), (-27, -4, .84, 23, 14, -1), (27, -4, .85, 23, 14, 1), (0, 14, .8, 26, 15, 0),
            (-14, 15, .74, 21, 13, -1), (15, 15, .76, 21, 13, 1), (0, -20, .82, 24, 14, 0)]):
        n = len(spine)
        u = np.linspace(0, 1, n)[:, None]
        spread = u**.8
        path = spine + spread*[dx, 0, dz]
        # Shorter locks end higher; the tip of each flicks out toward its own side.
        end = 1 + (n-1)*length
        path = np.array([np.interp(np.linspace(0, end-1, n), np.arange(n), path[:, j]) for j in range(3)]).T
        path[-2:, 0] += curl*np.array([5, 13])
        path[-2:, 2] -= np.array([2, 7])
        taper = np.interp(u[:, 0], [0, .17, .5, .83, 1], [.55, .95, 1, .72, .02])
        width = np.maximum(.3, w*taper)
        depth = np.maximum(.2, d*np.interp(u[:, 0], [0, .17, .83, 1], [.6, 1, .8, .02]))
        lock(model, [(*p, wi, di) for p, wi, di in zip(path, width, depth)], (0, .2, -1), shine=.8 if k < 3 else .5,
             binding=tail_weights)


def fringe(model):
    # Swept from a part over her left eye across the brow to her right, ending at the brows; two wisps longer.
    surface = portrait.surface

    def front(x, y, lift):
        skull = CENTER[2] + SKULL[2]*np.sqrt(np.maximum(0, 1 - (x/SKULL[0])**2 - ((y-CENTER[1])/SKULL[1])**2))
        face = surface(x, y) if y < 1688 else -1e9
        return max(skull, face) + lift

    for k, (x0, x1, y1, w, d, shine) in enumerate([
            (36, 92, 1612, 20, 12, .7), (33, 66, 1596, 24, 14, .9), (29, 38, 1590, 25, 15, 1.1),
            (25, 8, 1592, 25, 15, .9), (21, -20, 1597, 25, 15, 1.1), (17, -46, 1602, 24, 14, .8),
            (13, -70, 1610, 22, 13, .8), (10, -92, 1626, 19, 12, .7), (27, 22, 1566, 13, 9, .6),
            (19, -6, 1572, 12, 8, .6)]):
        nodes = []
        for t, lift, wt in [(0, 7, .7), (.3, 17, 1), (.62, 15, .9), (.86, 10, .6), (1, 6, .02)]:
            x = x0 + (x1-x0)*t**1.15
            y = 1696 - 8*t + (y1-1688)*t**1.6
            nodes.append((x, y, front(x, y, lift), max(.3, w*wt), max(.2, d*wt)))
        lock(model, nodes, (0, .35, 1), shine=shine)


def framing(model):
    # A long lock before each ear, framing the face down to the jaw, and a shorter one behind it.
    for s in (-1, 1):
        for p in [
            [(50, 1678, 48, 13, 9), (80, 1630, 60, 15, 10), (90, 1574, 60, 13, 9), (86, 1520, 57, 10, 8),
             (73, 1478, 54, .3, .2)],
            [(62, 1672, 40, 10, 7), (89, 1626, 50, 11, 8), (97, 1566, 46, 9, 7), (96, 1522, 42, .3, .2)],
            [(68, 1664, 22, 15, 10), (97, 1612, 30, 16, 11), (104, 1550, 20, 13, 9), (100, 1502, 14, .3, .2)],
        ]:
            lock(model, [(s*x, y, z, w, d) for x, y, z, w, d in p], (s*.75, 0, .66), shine=.75)


def tresses(model):
    """Her hair: combed back to a high ponytail, a swept fringe, and long locks framing her face."""
    cap(model)
    crown(model)
    ponytail(model)
    fringe(model)
    framing(model)


# ———————————————————————————————————————————————— her proportions

def retarget(model, parts, skeleton, overall=SCALE, bone_scale=bone_scale):
    """Move her rest skeleton, meshes, normals and face keys to her proportions, in place (and in Blender). Another
    figure (model_xx.py) gives its own `overall` scale and `bone_scale`."""
    bones = skeleton['bones']
    names = [b[0] for b in bones]
    parent = {b[0]: b[1] for b in bones}
    pivot = {b[0]: np.array(b[2], float) for b in bones}

    def under(name, top):
        while name is not None:
            if name == top:
                return True
            name = parent[name]
        return False

    head_bones = {n for n in names if under(n, 'head')}
    A = {n: overall*np.array(bone_scale(n, head_bones)) for n in names}
    moved = {}
    for n, p, at in bones:
        moved[n] = pivot[n]*overall if p is None else moved[p] + A[p]*(pivot[n] - pivot[p])
    order = np.array([moved[n] for n in names]), np.array([pivot[n] for n in names]), np.array([A[n] for n in names])

    def points(P, I, W):
        new, old, scale = order
        return np.einsum('nk,nkj->nj', W, new[I] + scale[I]*(P[:, None, :] - old[I]))

    for part in parts:
        I, W = part['I'].astype(int), part['w']
        scale = order[2][I]
        part['P'] = points(part['P'], I, W)
        part['N'] = unit(np.einsum('nk,nkj->nj', W, part['N'][:, None, :] / scale))
        if 'shape' in part:
            key, delta = part['shape']
            part['shape'] = key, np.einsum('nk,nkj->nj', W, scale*delta[:, None, :])
    # The fingers' joints (of the left hand) with their bones; the axes they curl about are unchanged (each hand
    # scales alike all round).
    for finger, data in skeleton['fingers'].items():
        joints = np.array(data['joints'], float)
        ids = np.array([[names.index(f'{finger}{min(j+1, 3)}L')] for j in range(len(joints))])
        data['joints'] = points(joints, ids, np.ones((len(joints), 1))).tolist()
    for b in bones:
        b[2] = [round(float(v), 6) for v in moved[b[0]]]
    skeleton['iris_scale'] = float(A['eyeL'][1])
    # The same in the Blender file: the meshes, their keys and a new armature at her joints.
    old = model.arm
    model.arm = rig.armature(skeleton, bones)
    for bone in model.arm.data.bones:
        bone.use_deform = bone.name != 'root'
    for part in parts:
        ob = bpy.data.objects[part['name']]
        keys = ob.data.shape_keys
        if keys:
            keys.key_blocks['Basis'].data.foreach_set('co', blend.to_blender(part['P']).astype(np.float32).ravel())
            key, delta = part['shape']
            keys.key_blocks[key].data.foreach_set('co', blend.to_blender(part['P']+delta).astype(np.float32).ravel())
        blend.set_verts(ob, part['P'])
        blend.set_normals(ob, part['N'])
        for m in ob.modifiers:
            if m.type == 'ARMATURE':
                m.object = model.arm
    bpy.data.objects.remove(old)
