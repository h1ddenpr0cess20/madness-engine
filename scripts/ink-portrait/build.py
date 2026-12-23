"""
The man in the striped shirt: an ink drawing (drawing.png) turned into a 3D character, inked in Grease Pencil.

His forms are signed distance fields meshed with marching cubes and left paper white (his hair solid black). The lines
round them come from a live Line Art modifier, so they redraw from wherever the camera stands. The marks on his face
(brows, eyes, nostrils, lips, stubble) are traced out of the drawing itself, each to its center line and width, and
cast from the drawing's viewpoint onto the head, where they stay as Grease Pencil strokes. The shirt's stripes, seams
and collar are strokes drawn round the body.

The drawing stops at his chest. From there down (bare forearms, jeans, sneakers) he is made up to go with it.

One unit is 100 pixels of the drawing, and the camera "hero" sees exactly the drawing's frame. The head and all on it
hang from the empty "head", so it can be turned.

    pip install bpy numpy scipy scikit-image pillow
    python build.py <out.blend>
"""
import math
import os
import random
import sys

import bpy  # Before bmesh, which it brings with it.
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree
from PIL import Image
from scipy.ndimage import distance_transform_edt
from skimage.measure import label, marching_cubes, regionprops
from skimage.morphology import skeletonize

HERE = os.path.dirname(os.path.abspath(__file__))
SIZE = 399
STEP = 0.035

# Where the head sits and how it is turned: to the viewer's right, tipped a little toward his right shoulder.
HEAD = Matrix.Translation((-0.24, -0.20, 0.45)) @ Euler(
    (math.radians(-3), math.radians(-7), math.radians(31)), 'XYZ').to_matrix().to_4x4()
BODY_TURN = math.radians(10)
BODY = Matrix.Translation((0, 0.10, 0)) @ Matrix.Rotation(BODY_TURN, 4, 'Z')
HEM, CUFF, FLOOR = -4.75, -10.75, -11.5      # The shirt's hem, the jeans' and the ground.


# --- forms ---------------------------------------------------------------------------------------------------------

def ellipsoid(p, c, r):
    r = np.array(r)
    q = p - np.array(c)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def capsule(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    ab = b - a
    t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def join(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def cut(a, b, k):
    return -join(-a, -b, k)


def skull(p):
    d = ellipsoid(p, (0, 0.16, 0.26), (0.72, 0.84, 0.74))
    d = join(d, ellipsoid(p, (0, -0.10, -0.18), (0.68, 0.68, 0.71)), 0.15)
    return join(d, ellipsoid(p, (0, -0.42, -0.74), (0.34, 0.28, 0.25)), 0.22)


# The nose, down its length: height, where its ridge is, how far it stands off the face, and how wide it is.
NOSE = np.array(((0.27, -0.15, 0.00, 0.045), (0.20, -0.155, 0.08, 0.045),
                 (0.12, -0.165, 0.12, 0.05), (0.00, -0.135, 0.17, 0.065), (-0.12, -0.09, 0.23, 0.08),
                 (-0.22, -0.075, 0.27, 0.09), (-0.32, -0.075, 0.25, 0.095), (-0.40, -0.08, 0.00, 0.10)))


def nose(p):
    """How far the nose lifts the face. It is a ridge, never a tube, so that only its far side draws a line."""
    ridge, height, width = (np.interp(p[..., 2], NOSE[::-1, 0], NOSE[::-1, k]) for k in (1, 2, 3))
    side = p[..., 0] - ridge
    width = np.where(side < 0, width * 1.7, width)
    return np.where(p[..., 1] < 0, height * np.exp(-(side / width) ** 2), 0)


def head_form(p):
    d = skull(p) - nose(p)
    # Its tip hangs, so that it shows from in front too.
    d = join(d, ellipsoid(p, (-0.075, -0.93, -0.295), (0.100, 0.10, 0.085)), 0.04)
    for s in (-1, 1):
        d = join(d, ellipsoid(p, (s * 0.71, 0.08, -0.16), (0.09, 0.15, 0.22)), 0.04)
    return d


# The hairline: how low the hair comes at each bearing round the head (degrees from the front).
HAIRLINE = ((0, 0.60), (18, 0.59), (30, 0.54), (45, 0.59), (60, 0.57), (68, 0.05), (75, -0.06), (86, -0.03),
            (97, 0.02), (110, -0.32), (140, -0.46), (180, -0.50))


def hair_form(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    lumps = 0.030 * np.sin(7.3 * x + 1.0) * np.sin(6.1 * y + 0.4) + 0.022 * np.sin(11 * z + 5 * x + 4 * y)
    d = join(skull(p) - 0.05, ellipsoid(p, (0, 0.12, 0.48), (0.76, 0.86, 0.60)), 0.1) + lumps
    d = np.minimum(d, skull(p) - 0.04)
    bearing = np.degrees(np.arctan2(x, -(y - 0.1)))
    line = np.interp(np.abs(bearing), *zip(*HAIRLINE))
    line = line + 0.035 * np.sin(bearing * 0.16 + 0.8)
    return cut(d, (line - z) * 0.6, 0.05)


NECK_X = -0.15      # The middle of the neckband.
NECK = ((-0.14, 0.14, -1.45), (-0.20, 0.20, -0.1))


def collar_line(y):
    """The height of the neckband's edge at a depth: scooped in front, high behind."""
    return -0.66 + np.where(y < 0.04, 1.08, 0.25) * (y - 0.04)


SHOULDER, ELBOW = (1.27, 0.12, -1.56), (1.50, 0.10, -2.7)
# The armhole, seen from in front: how far out it is at each height, from the armpit up.
ARMHOLE = ((-2.92, 1.20), (-2.70, 1.11), (-2.40, 1.04), (-2.05, 1.03), (-1.70, 1.11), (-1.40, 1.22), (-1.10, 1.32))


def neck_form(p):
    # Shallower than it is wide, the front of it kept where it is.
    q = p.copy()
    q[..., 1] = -0.37 + (p[..., 1] + 0.37) / 0.80
    return 0.85 * capsule(q, *NECK, 0.57, 0.53)


SLEEVE_AXIS = Vector((ELBOW[0] - SHOULDER[0], ELBOW[1] - SHOULDER[1], ELBOW[2] - SHOULDER[2])).normalized()
SLEEVE = 1.55       # How far down the arm the sleeve comes.


def column(p, rx, ry, y=0.10):
    return (np.hypot(p[..., 0] / rx, (p[..., 1] - y) / ry) - 1) * ry


def sleeve_form(p, s=1):
    top = np.array((s * SHOULDER[0], *SHOULDER[1:]))
    axis = np.array((s * SLEEVE_AXIS.x, SLEEVE_AXIS.y, SLEEVE_AXIS.z))
    return cut(capsule(p, top, top + axis * 2.5, 0.38, 0.41), (p - top) @ axis - SLEEVE, 0.03)


def shirt_form(p, sleeves=True):
    d = ellipsoid(p, (0, 0.10, -2.35), (1.36, 0.74, 1.55))
    trunk = np.maximum(column(p, 1.13 + 0.03 * np.sin(p[..., 2] * 2.6), 0.70), p[..., 2] + 2.3)
    d = join(d, trunk, 0.35)
    for s in (-1, 1):
        d = join(d, capsule(p, (s * 0.42, 0.12, -1.03), (s * 1.16, 0.12, -1.48), 0.38, 0.38), 0.25)
        if sleeves:
            d = join(d, sleeve_form(p, s), 0.16)
    # The neckband stands off the neck.
    d = join(d, cut(neck_form(p) - 0.055, p[..., 2] - collar_line(p[..., 1]), 0.03), 0.10)
    # Hollow underneath, so that the hem's edge is always the outline.
    return cut(d, HEM + 0.35 * np.maximum(0, -column(p, 1.1, 0.68)) - p[..., 2], 0.03)


# His left arm (the viewer's right), hanging; the other is its mirror.
ARM = ((1.27, 0.12, -1.56), (1.65, 0.14, -3.50), (1.74, -0.10, -5.00))
FINGERS = ((-0.19, 0.50, 0.066), (-0.065, 0.58, 0.070), (0.065, 0.54, 0.066), (0.18, 0.42, 0.058))


HAND_TURN = math.radians(48)        # How far the back of the hand is turned to the front.


def arm_form(p):
    d = join(capsule(p, ARM[0], ARM[1], 0.29, 0.235), capsule(p, ARM[1], ARM[2], 0.245, 0.155), 0.12)
    # The hand, in its own space: hanging from the wrist, its back to +x and its thumb to -y.
    q = p - np.array(ARM[2])
    c, s = math.cos(HAND_TURN), math.sin(HAND_TURN)
    q = np.stack([q[..., 0] * c - q[..., 1] * s, q[..., 0] * s + q[..., 1] * c, q[..., 2]], -1)
    d = join(d, ellipsoid(q, (0.01, 0, -0.36), (0.125, 0.25, 0.36)), 0.12)
    for off, length, rad in FINGERS:        # Each bends in toward his leg.
        root = np.array((0.02, off, -0.58))
        knuckle = root + (0.0, off * 0.10, -length * 0.5)
        tip = knuckle + (-0.08, -0.02, -length * 0.48)
        d = join(d, np.minimum(capsule(q, root, knuckle, rad * 1.05, rad), capsule(q, knuckle, tip, rad, rad * .85)), .06)
    thumb = np.array((-0.02, -0.20, -0.24))
    bend = thumb + (-0.04, -0.12, -0.22)
    return join(d, np.minimum(capsule(q, thumb, bend, 0.09, 0.078),
                              capsule(q, bend, bend + (-0.02, 0.02, -0.21), 0.078, 0.062)), 0.05)


HIP, KNEE, ANKLE = (0.53, 0.12, -5.2), (0.62, 0.05, -8.0), (0.70, 0.18, -10.9)


def jeans_form(p):
    d = cut(np.maximum(column(p, 1.05, 0.64), p[..., 2] + 4.36), -5.45 - p[..., 2], 0.35)
    legs = None
    for s in (-1, 1):
        hip, knee, ankle = ((s * q[0], *q[1:]) for q in (HIP, KNEE, ANKLE))
        leg = join(capsule(p, hip, knee, 0.53, 0.40), capsule(p, knee, ankle, 0.40, 0.36), 0.15)
        legs = leg if legs is None else np.minimum(legs, leg)
    # The cloth breaks over the shoe.
    low = np.clip((-9.7 - p[..., 2]) / 1.0, 0, 1)
    legs = legs + low * 0.022 * np.sin(p[..., 2] * 17 + p[..., 0] * 3)
    return cut(join(d, legs, 0.18), CUFF - p[..., 2], 0.04)


def foot(p):
    """Space in his left shoe's terms: x across it, y back along it from the toe, z up from the ground."""
    turn = math.radians(14)
    x, y = p[..., 0] - 0.72, p[..., 1] - 0.18
    return np.stack([x * math.cos(turn) + y * math.sin(turn), -x * math.sin(turn) + y * math.cos(turn),
                     p[..., 2] - FLOOR], -1)


def last(q):
    """The shoe's outline from above, as a distance."""
    flat = q * (1, 1, 0)
    return join(capsule(flat, (0, 0.12, 0), (0.02, -0.45, 0), 0.30, 0.30), capsule(flat, (0.02, -0.45, 0), (0, -0.95, 0),
                0.33, 0.33), 0.1)


def shoe_form(p):
    q = foot(p)
    top = np.interp(q[..., 1], (-1.35, -1.15, -0.75, -0.25, 0.1, 0.5), (0.30, 0.42, 0.50, 0.80, 0.95, 0.95))
    return cut(cut(last(q), (q[..., 2] - top) * 0.7, 0.16), 0.15 - q[..., 2], 0.02)


def sole_form(p):
    q = foot(p)
    edge = last(q) - 0.045
    return cut(cut(edge, q[..., 2] - 0.20, 0.03), -0.15 * np.maximum(0, -edge) - q[..., 2], 0.02)


def mirrored(form):
    return lambda p: form(p * (-1, 1, 1))


def mesh(name, form, lo, hi, place, material, parent=None, step=STEP):
    axes = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]
    p = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
    v, f, _, _ = marching_cubes(form(p), 0, spacing=(step,) * 3, allow_degenerate=False)
    me = bpy.data.meshes.new(name)
    me.from_pydata((v + np.array(lo)).tolist(), [], f.tolist())
    # Line Art takes the turned faces of slivers for outlines, so none may be left.
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=step * 0.12)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=step * 0.05)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if parent:
        ob.parent = parent
    else:
        ob.matrix_world = place
    tree = BVHTree.FromPolygons([place @ q.co for q in me.vertices], [q.vertices[:] for q in me.polygons])
    return ob, tree


def surface(ob):
    """A form's surface in its own space, for drawing on."""
    return BVHTree.FromPolygons([v.co for v in ob.data.vertices], [q.vertices[:] for q in ob.data.polygons])


def flat(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission')
    e.inputs[0].default_value = (*color, 1)
    nt.links.new(e.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    m.diffuse_color = (*color, 1)
    return m


# --- the drawing's marks -------------------------------------------------------------------------------------------

def trace(mask):
    """A mark's center lines, as lists of (x, y, radius) in pixels: its longest path, then what branches off it."""
    m = np.pad(mask, 2)
    width = distance_transform_edt(m)
    left = {tuple(q) for q in np.argwhere(skeletonize(m))}
    out = []
    near = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]

    def walk(start):
        seen, queue = {start: None}, [start]
        for q in queue:
            for a, b in near:
                n = (q[0] + a, q[1] + b)
                if n in left and n not in seen:
                    seen[n] = q
                    queue.append(n)
        path, q = [], queue[-1]
        while q:
            path.append(q)
            q = seen[q]
        return path

    whole = set(left)
    while left:
        path = walk(walk(next(iter(left)))[0])
        left -= set(path)
        if out and len(path) < 4:
            continue
        for end in (0, -1):         # A branch starts from the line it left.
            if out:
                q = path[end]
                touch = [(q[0] + a, q[1] + b) for a, b in near if (q[0] + a, q[1] + b) in whole - left - set(path)]
                if touch:
                    path.insert(0 if end == 0 else len(path), touch[0])
        out.append([(x - 1.5, y - 1.5, max(width[y, x] - 0.35, 0.7)) for y, x in path])
    return out


def smooth(pts, times=2):
    a = np.array(pts, float)
    for _ in range(times):
        if len(a) > 4:
            a[1:-1] = (a[:-2] + 2 * a[1:-1] + a[2:]) / 4
    return a


def face_marks():
    """The marks on the face, but for the nose's line, which the form draws, and the outlines."""
    ink = np.array(Image.open(os.path.join(HERE, 'drawing.png')).convert('L')) < 128
    marks = {'features': [], 'stubble': []}
    for r in regionprops(label(ink, connectivity=2)):
        y0, x0, y1, x1 = r.bbox
        if r.area > 5000 or r.area < 2 or y1 > 252 or y0 < 120 or (x0 == 207 and y1 == 190):
            continue
        dot = r.area < 40
        if dot:
            y, x = r.centroid
            rad = math.sqrt(r.area / math.pi)
            marks['stubble'].append([(x - .4, y + .4, rad), (x + .4, y + .9, rad)])
        else:
            marks['features'] += [smooth([(x + x0, y + y0, w) for x, y, w in q]) for q in trace(r.image)]
    return marks


def cast_marks(strokes, tree):
    """Pixels to points on the head (in its own space), as the hero camera sees them."""
    into, out = HEAD.inverted(), []
    for s in strokes:
        line = []
        for x, y, w in s:
            hit, normal, _, _ = tree.ray_cast(Vector(((x - SIZE / 2) / 100, -5, (SIZE / 2 - y) / 100)), Vector((0, 1, 0)))
            if hit:
                line.append((into @ (hit + normal * 0.012 + Vector((0, -0.02, 0))), w / 100))
        if len(line) > 1:
            out.append(line)
    return out


# --- strokes drawn round the body ----------------------------------------------------------------------------------

def inward(tree, center, direction, reach=3):
    d = direction.normalized()
    hit, normal, _, _ = tree.ray_cast(center + d * reach, -d)
    return hit + normal * 0.014 if hit and (hit - center).dot(d) > 0 else None


def pressed(points, width, rng):
    """A brush line: tapering at its ends, its weight wandering."""
    n, phase = len(points), rng.uniform(0, 6)
    return [(q, width * min(1, 0.3 + 5 * min(i, n - 1 - i) / n) * (1 + 0.22 * math.sin(phase + i * 0.21)))
            for i, q in enumerate(points)]


def runs(points, ok, least=5):
    run = []
    for q in list(points) + [None]:
        if q is not None and ok(q):
            run.append(q)
        else:
            if len(run) >= least:
                yield run
            run = []


def broken(run, rng, chance):
    """Lift the brush now and then."""
    if len(run) > 40 and rng.random() < chance:
        k = rng.randint(len(run) // 8, 7 * len(run) // 8)
        return [run[:k], run[k + 2:]]
    return [run]


BAND = 0.13      # How deep the neckband is.


def shirt_strokes(tree, sleeves=None):
    """
    The shirt's stripes and seams, and each sleeve's, {side: (stripes, seams)}. With the sleeves forms of their own
    (`sleeves`, {side: tree}), the stripes go on round the body and the arm where the one is inside the other.
    """
    rng = random.Random(4)
    stripes, seams, arms = [], [], {1: ([], []), -1: ([], [])}
    deep = 0.05     # How far inside the other a stripe must be to be out of sight.

    def beyond(q, s):       # How far past the armhole a point is.
        return q.x * s - float(np.interp(q.z, *zip(*ARMHOLE)))

    def off_sleeve(q):      # How far a point is outside the nearer sleeve, and how far down it.
        a = Vector((abs(q.x) - SHOULDER[0], q.y - SHOULDER[1], q.z - SHOULDER[2]))
        down = a.dot(SLEEVE_AXIS)
        return (a - SLEEVE_AXIS * down).length - 0.40, down

    def on_trunk(q):
        if sleeves and off_sleeve(q)[0] < -deep and -0.2 < off_sleeve(q)[1] < SLEEVE - deep:
            return True
        side = max(beyond(q, 1), beyond(q, -1))
        return side < -0.03 if q.z > ARMHOLE[0][0] else off_sleeve(q)[0] > 0.03 or off_sleeve(q)[1] > SLEEVE + 0.05

    def band(t, drop, radius):      # A point on the neckband, at a bearing round the neck.
        y = 0.04 + 0.51 * math.sin(t)
        q = Vector((NECK_X + radius * math.cos(t), 0.04 + (radius - 0.07) * math.sin(t), float(collar_line(y)) - drop))
        hit, normal, _, _ = tree.find_nearest(q)
        return hit + normal * 0.014

    def collar(q):      # How far inside the neckband's lower edge a point is.
        x, y = q.x - NECK_X, q.y - 0.04
        edge = band(math.atan2(y, x), BAND, 0.68)
        return min(q.z - edge.z, math.hypot(edge.x - NECK_X, edge.y - 0.04) + 0.12 - math.hypot(x, y))

    z = -0.86
    while z > HEM + 0.14:
        a, b, c, tilt = rng.uniform(0, 6), rng.uniform(0, 6), rng.uniform(.010, .022), rng.uniform(-.025, .025)
        points, start = [], rng.uniform(0, 2 * math.pi)
        for i in range(241):
            t = 2 * math.pi * i / 240 + start
            sag = 0.05 * math.sin(-t)
            h = z + c * math.sin(2 * t + a) + 0.5 * c * math.sin(5 * t + b) + tilt * math.cos(t) - sag
            points.append(inward(tree, Vector((0, 0.10, h)), Vector((math.cos(t), math.sin(t), 0))))
        for run in runs(points, lambda q: on_trunk(q) and collar(q) < -0.03 and q.z > HEM + 0.10):
            for piece in broken(run, rng, 0.35):
                stripes.append(pressed(piece, rng.uniform(0.012, 0.019), rng))
        z -= rng.uniform(0.095, 0.135)

    def in_trunk(q):
        return sleeves and shirt_form(np.array(q), False) < -deep

    for s in (-1, 1):
        cloth = sleeves[s] if sleeves else tree
        top, end = Vector((s * SHOULDER[0], *SHOULDER[1:])), Vector((s * ELBOW[0], *ELBOW[1:]))
        axis = (end - top).normalized()
        u = Vector((0, -1, 0))
        u = (u - axis * u.dot(axis)).normalized()
        v = axis.cross(u)
        k = -0.30
        while k < SLEEVE - 0.14:
            c, a = rng.uniform(.006, .014), rng.uniform(0, 6)
            points = []
            for i in range(121):
                t = 2 * math.pi * i / 120 + math.pi / 2 * s
                d = u * math.cos(t) + v * math.sin(t)
                points.append(inward(cloth, top + axis * (k + c * math.sin(2 * t + a) - 0.06 * math.cos(t) ** 2), d, 0.9))
            for run in runs(points, lambda q: (beyond(q, s) > 0.03 or in_trunk(q)) and off_sleeve(q)[0] < 0.10):
                arms[s][0].append(pressed(run, rng.uniform(0.012, 0.018), rng))
            k += rng.uniform(0.09, 0.125)

        for way in (1, -1):
            seams += drawn(tree, [(s * x, 0, z) for z, x in ARMHOLE], .019, rng, (0, way, 0), 40)

        # The sleeve's hem.
        points = [inward(cloth, top + axis * (SLEEVE - 0.10), Vector((math.cos(t), math.sin(t), 0)), 0.7)
                  for t in np.linspace(0, 2 * math.pi, 61)]
        for run in runs(points, lambda q: off_sleeve(q)[0] < 0.06):
            arms[s][1].append(pressed(run, 0.014, rng))

    points = [inward(tree, Vector((0, 0.1, HEM + 0.09)), Vector((math.cos(t), math.sin(t), 0)))
              for t in np.linspace(math.pi / 2, 2.5 * math.pi, 181)]
    seams.append(pressed([q for q in points if q], 0.015, rng))

    for drop, radius, w in ((0.0, 0.58, 0.019), (BAND, 0.68, 0.021)):
        points = [band(t, drop, radius) for t in np.linspace(math.pi / 2, 2.5 * math.pi, 141)]
        seams.append(pressed([(Vector(q)) for q in smooth(points, 6)], w, rng))
    return stripes, seams, arms


def drawn(tree, points, width, rng, toward=(0, 1, 0), steps=14):
    """A stroke through (x, y, z) points, cast onto a form along a direction."""
    toward, out = Vector(toward).normalized(), []
    p = np.array(points, float)
    for t in np.linspace(0, len(p) - 1, steps):
        q = Vector([float(np.interp(t, range(len(p)), p[:, k])) for k in range(3)])
        hit, normal, _, _ = tree.ray_cast(q - toward * 4, toward)
        if hit:
            out.append(hit + normal * 0.014)
    return [pressed([Vector(q) for q in smooth(out, 3)], width, rng)] if len(out) > 3 else []


def jeans_strokes(tree):
    rng, out = random.Random(9), []
    front, back = (0, 1, 0), (0, -1, 0)
    for s in (-1, 1):
        out += drawn(tree, [(s * .62, 0, -4.70), (s * .70, 0, -4.95), (s * .98, 0, -5.18)], .017, rng)     # Pocket.
        out += drawn(tree, [(s * .16, 0, -5.42), (s * .42, 0, -5.30), (s * .66, 0, -5.34)], .013, rng)     # Creases.
        out += drawn(tree, [(s * .20, 0, -5.62), (s * .40, 0, -5.56)], .011, rng)
        for x, z, w, h in ((.40, -7.75, .30, .07), (.52, -7.98, .34, -.05), (.44, -8.22, .24, .05)):       # Knees.
            out += drawn(tree, [(s * x, 0, z), (s * (x + w / 2), 0, z - .05), (s * (x + w), 0, z + h)], .012, rng)
        for x, z, w, h in ((.42, -9.95, .30, -.10), (.62, -10.18, .34, .10), (.44, -10.40, .36, -.06)):    # Breaks.
            out += drawn(tree, [(s * x, 0, z), (s * (x + w / 2), 0, z - .04), (s * (x + w), 0, z + h)], .013, rng)
            out += drawn(tree, [(s * x, 0, z), (s * (x + w), 0, z + h)], .012, rng, back)
        out += drawn(tree, [(s * .30, 0, -4.98), (s * .30, 0, -5.42), (s * .54, 0, -5.60), (s * .80, 0, -5.42),
                            (s * .80, 0, -4.98), (s * .30, 0, -4.98)], .015, rng, back, 40)                 # Back pocket.
        out += drawn(tree, [(s * .45, 0, -8.05), (s * .80, 0, -7.95)], .013, rng, back)
        # Down the outer seam, and round the cuff.
        side = [(0, q[1], q[2]) for q in (HIP, KNEE, (0, .18, CUFF))]
        out += drawn(tree, [(0, .12, -4.8), *side], .012, rng, (-s, 0, 0), 60)
        c = Vector((s * .70, .18, CUFF + 0.13))
        ring = [inward(tree, c, Vector((math.cos(t), math.sin(t), 0)), .65) for t in np.linspace(0, 2 * math.pi, 61)]
        out.append(pressed([q for q in ring if q], .013, rng))
    out += drawn(tree, [(0, 0, -4.70), (.02, 0, -5.10), (0, 0, -5.50)], .015, rng)                          # Fly.
    out += drawn(tree, [(.16, 0, -4.70), (.16, 0, -5.05), (.03, 0, -5.28)], .012, rng)
    out += drawn(tree, [(0, 0, -4.70), (0, 0, -5.55)], .015, rng, back)
    return out


def arm_strokes(tree, s):
    """The crook of the elbow, and hair on the forearm dotted like his stubble."""
    rng = random.Random(20 + s)
    out = drawn(tree, [(s * 1.52, 0, -3.48), (s * 1.62, 0, -3.54), (s * 1.74, 0, -3.50)], .013, rng)
    out += drawn(tree, [(s * 1.54, 0, -3.42), (s * 1.66, 0, -3.52), (s * 1.78, 0, -3.47)], .012, rng, (0, -1, 0))
    c, w = Vector((s, 1, 1)), Vector(ARM[2])
    turn = Matrix.Rotation(-HAND_TURN, 3, 'Z')
    for off, length in ((-.13, .48), (0, .52), (.12, .40)):         # Between the fingers, on the back of the hand.
        line = [w + turn @ Vector((0, off * k, -h)) for k, h in ((1, .56), (1.1, .60 + length))]
        out += drawn(tree, [q * c for q in line], .010, rng, (turn @ Vector((-1, 0, 0))) * c)
    for _ in range(34):
        z, t = rng.uniform(-4.75, -3.85), rng.uniform(0, 2 * math.pi)
        k = (z - ARM[1][2]) / (ARM[2][2] - ARM[1][2])
        c = Vector((s * (ARM[1][0] + k * (ARM[2][0] - ARM[1][0])), ARM[1][1] + k * (ARM[2][1] - ARM[1][1]), z))
        d = Vector((math.cos(t), math.sin(t), 0))
        ends = [inward(tree, c + Vector((0, 0, -h)), d, 0.6) for h in (0, .03, .06)]
        if all(ends):
            out.append([(q, .010) for q in ends])
    return out


def lace_strokes(tree, s):
    rng, out = random.Random(30), []
    turn = math.radians(14)
    for y, w in ((-.62, .13), (-.48, .14), (-.34, .15)):
        points = []
        for x in (-w, 0, w):
            points.append((s * (.72 + x * math.cos(turn) - y * math.sin(turn)), .18 + x * math.sin(turn) + y * math.cos(turn), -9))
        out += drawn(tree, points, .022, rng, (0, 0, -1), 10)
    return out


# --- Grease Pencil -------------------------------------------------------------------------------------------------

def ink_material(name='ink', color=(0, 0, 0, 1)):
    m = bpy.data.materials.new(name)
    bpy.data.materials.create_gpencil_data(m)
    m.grease_pencil.color = color
    m.grease_pencil.show_stroke = True
    return m


def pencil(name, layers, material):
    gp = bpy.data.grease_pencils.new(name)
    gp.materials.append(material)
    gp.stroke_depth_order = '3D'
    for title, strokes in layers.items():
        layer = gp.layers.new(title)
        layer.use_lights = False
        drawing = layer.frames.new(1).drawing
        if not strokes:
            continue
        drawing.add_strokes([len(s) for s in strokes])
        at = drawing.attributes
        flat_points = [q for s in strokes for q in s]
        at['position'].data.foreach_set('vector', [c for q, _ in flat_points for c in q])
        for key, kind, values in (('radius', 'FLOAT', [w for _, w in flat_points]),
                                  ('opacity', 'FLOAT', [1.0] * len(flat_points))):
            (at.get(key) or at.new(key, kind, 'POINT')).data.foreach_set('value', values)
        for key in ('start_cap', 'end_cap'):
            (at.get(key) or at.new(key, 'INT8', 'CURVE')).data.foreach_set('value', [0] * len(strokes))
    ob = bpy.data.objects.new(name, gp)
    bpy.context.collection.objects.link(ob)
    return ob


def outlines(material, collection):
    """The lines round his forms, found live by Line Art."""
    ob = pencil('outlines', {'outlines': []}, material)
    ob.show_in_front = True
    m = ob.modifiers.new('Line Art', 'LINEART')
    m.source_type = 'COLLECTION'
    m.source_collection = collection
    m.target_layer = 'outlines'
    m.target_material = material
    m.use_contour = True
    m.use_loose = m.use_material = m.use_edge_mark = m.use_intersection = m.use_crease = False
    m.radius = 0.045
    m.chaining_image_threshold = 0.02
    m.smooth_tolerance = 0.2
    return ob


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    forms = bpy.data.collections.new('forms')
    scene.collection.children.link(forms)
    paper, black, ink = flat('paper', (1, 1, 1)), flat('hair', (0, 0, 0)), ink_material()

    empty = bpy.data.objects.new('head', None)
    empty.matrix_world = HEAD
    scene.collection.objects.link(empty)
    head, head_tree = mesh('face', head_form, (-1, -1.3, -1.2), (1, 1.2, 1.2), HEAD, paper, empty, 0.027)
    hair, _ = mesh('hair', hair_form, (-1.1, -1.1, -.8), (1.1, 1.3, 1.4), HEAD, black, empty)
    neck, _ = mesh('neck', neck_form, (-.8, -.7, -2), (.7, .8, .8), BODY, paper)
    shirt, _ = mesh('shirt', shirt_form, (-2.2, -.8, -4.9), (2.2, 1, -.4), BODY, paper, step=.037)
    jeans, _ = mesh('jeans', jeans_form, (-1.4, -.8, -10.9), (1.4, .95, -4.2), BODY, paper, step=.045)
    limbs, laces, hairs = [], [], []
    for s, side in ((1, 'left'), (-1, 'right')):
        def built(name, form, lo, hi, material, step):
            if s < 0:
                form, lo, hi = mirrored(form), (-hi[0], *lo[1:]), (-lo[0], *hi[1:])
            limbs.append(mesh(f'{name} {side}', form, lo, hi, BODY, material, step=step)[0])
            return surface(limbs[-1])
        hairs += arm_strokes(built('arm', arm_form, (.9, -.7, -6.4), (2.1, .6, -1.2), paper, .028), s)
        laces += lace_strokes(built('shoe', shoe_form, (.1, -1.5, -11.6), (1.7, .8, -10.4), black, .035), s)
        built('sole', sole_form, (.1, -1.5, -11.6), (1.7, .8, -11.2), paper, .035)
    for ob in (head, hair, neck, shirt, jeans, *limbs):
        scene.collection.objects.unlink(ob)
        forms.objects.link(ob)

    marks = face_marks()
    marks = {k: cast_marks(v, head_tree) for k, v in marks.items()}
    # The side of his face the drawing does not show: his ear and stubble mirrored.
    for strokes in marks.values():
        strokes += [[(Vector((-q.x, q.y, q.z)), w) for q, w in s] for s in strokes if max(q.x for q, _ in s) < -0.28
                    and (strokes is marks['stubble'] or s[0][0].x < -0.6)]
    face = pencil('face marks', marks, ink)
    face.parent = empty
    stripes, seams, sleeves = shirt_strokes(surface(shirt))
    for of_stripes, of_seams in sleeves.values():
        stripes, seams = stripes + of_stripes, seams + of_seams
    pencil('shirt marks', {'stripes': stripes, 'seams': seams}, ink).matrix_world = BODY
    pencil('body marks', {'jeans': jeans_strokes(surface(jeans)), 'arms': hairs}, ink).matrix_world = BODY
    pencil('laces', {'laces': laces}, ink_material('white ink', (1, 1, 1, 1))).matrix_world = BODY
    outlines(ink, forms)

    # The hero camera hangs from a pivot in his middle: turn "orbit" to go round him.
    orbit = bpy.data.objects.new('orbit', None)
    scene.collection.objects.link(orbit)
    cam = bpy.data.objects.new('hero', bpy.data.cameras.new('hero'))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', SIZE / 100
    cam.location, cam.rotation_euler = (0, -8, 0), (math.pi / 2, 0, 0)
    cam.parent = orbit
    scene.collection.objects.link(cam)
    whole = bpy.data.objects.new('whole', cam.data.copy())      # The same view, drawn back to take in all of him.
    whole.data.ortho_scale = 13.9
    whole.location, whole.rotation_euler, whole.parent = (0, -8, -4.98), cam.rotation_euler, orbit
    scene.collection.objects.link(whole)
    scene.camera = cam
    world = bpy.data.worlds.new('paper')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    scene.world = world
    # Grease Pencil is only hidden behind the forms in a render that keeps their depth.
    scene.view_layers[0].use_pass_z = True
    scene.view_settings.view_transform = 'Standard'
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 8
    scene.render.resolution_x = scene.render.resolution_y = 1080


if __name__ == '__main__':
    build()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(sys.argv[1]), compress=True)
