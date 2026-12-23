"""
The man in the striped shirt: an ink drawing (drawing.png) turned into a 3D character, inked in Grease Pencil.

His forms are signed distance fields meshed with marching cubes and left paper white (his hair solid black). The lines
round them come from a live Line Art modifier, so they redraw from wherever the camera stands. The marks on his face
(brows, eyes, nostrils, lips, stubble) are traced out of the drawing itself, each to its center line and width, and
cast from the drawing's viewpoint onto the head, where they stay as Grease Pencil strokes. The shirt's stripes, seams
and collar are strokes drawn round the body.

One unit is 100 pixels of the drawing, and the camera "hero" sees exactly the drawing's frame. The head and all on it
hang from the empty "head", so it can be turned.

    pip install bpy numpy scipy scikit-image pillow
    python build.py <out.blend>
"""
import math
import os
import random
import sys

import bpy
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
BOTTOM = -2.12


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


def head_form(p):
    d = skull(p)
    d = join(d, capsule(p, (-0.04, -0.64, 0.20), (-0.04, -0.95, -0.27), 0.05, 0.10), 0.12)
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


NECK = ((-0.14, 0.14, -1.45), (-0.20, 0.20, -0.1))


def collar_line(y):
    """The height of the neckband's edge at a depth: scooped in front, high behind."""
    return -0.66 + np.where(y < 0.04, 1.08, 0.25) * (y - 0.04)


SHOULDER, ELBOW = (1.27, 0.12, -1.56), (1.50, 0.10, -2.7)
SEAM_AT = Vector((1.18, 0.12, -1.48))
SEAM_OUT = Vector((0.95, 0.0, -0.24)).normalized()


def neck_form(p):
    # Shallower than it is wide, the front of it kept where it is.
    q = p.copy()
    q[..., 1] = -0.42 + (p[..., 1] + 0.42) / 0.80
    return 0.85 * capsule(q, *NECK, 0.57, 0.53)


def shirt_form(p):
    d = ellipsoid(p, (0, 0.10, -2.35), (1.36, 0.74, 1.55))
    for s in (-1, 1):
        d = join(d, capsule(p, (s * 0.42, 0.12, -1.03), (s * 1.16, 0.12, -1.48), 0.38, 0.38), 0.25)
        d = join(d, capsule(p, (s * SHOULDER[0], *SHOULDER[1:]), (s * ELBOW[0], *ELBOW[1:]), 0.38, 0.38), 0.10)
    # The neckband stands off the neck.
    d = join(d, cut(neck_form(p) - 0.055, p[..., 2] - collar_line(p[..., 1]), 0.03), 0.10)
    return cut(d, BOTTOM - p[..., 2], 0.04)


def mesh(name, form, lo, hi, place, material, parent=None, step=STEP):
    axes = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]
    p = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
    v, f, _, _ = marching_cubes(form(p), 0, spacing=(step,) * 3)
    me = bpy.data.meshes.new(name)
    me.from_pydata((v + np.array(lo)).tolist(), [], f.tolist())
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
                line.append((into @ (hit + normal * 0.012), w / 100))
        if len(line) > 1:
            out.append(line)
    return out


# --- strokes drawn round the body ----------------------------------------------------------------------------------

def inward(tree, center, direction, reach=3):
    d = direction.normalized()
    hit, normal, _, _ = tree.ray_cast(center + d * reach, -d)
    return hit + normal * 0.014 if hit else None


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


def shirt_strokes(tree):
    rng = random.Random(4)
    stripes, seams = [], []

    def beyond(q, s):       # How far past the armhole a point is.
        return (Vector((q.x * s, q.y, q.z)) - SEAM_AT).dot(SEAM_OUT)

    def band(t, drop, radius):      # A point on the neckband, at a bearing round the neck.
        y = 0.04 + 0.51 * math.sin(t)
        q = Vector((-0.15 + radius * math.cos(t), 0.04 + (radius - 0.07) * math.sin(t), float(collar_line(y)) - drop))
        hit, normal, _, _ = tree.find_nearest(q)
        return hit + normal * 0.014

    def collar(q):      # How far inside the neckband's lower edge a point is.
        x, y = q.x + 0.15, q.y - 0.04
        edge = band(math.atan2(y, x), BAND, 0.68)
        return min(q.z - edge.z, math.hypot(edge.x + 0.15, edge.y - 0.04) + 0.12 - math.hypot(x, y))

    z = -0.86
    while z > BOTTOM + 0.04:
        a, b, c, tilt = rng.uniform(0, 6), rng.uniform(0, 6), rng.uniform(.010, .022), rng.uniform(-.025, .025)
        points, start = [], rng.uniform(0, 2 * math.pi)
        for i in range(241):
            t = 2 * math.pi * i / 240 + start
            sag = 0.05 * math.sin(-t)
            h = z + c * math.sin(2 * t + a) + 0.5 * c * math.sin(5 * t + b) + tilt * math.cos(t) - sag
            points.append(inward(tree, Vector((0, 0.10, h)), Vector((math.cos(t), math.sin(t), 0))))
        for run in runs(points, lambda q: max(beyond(q, 1), beyond(q, -1)) < -0.03 and collar(q) < -0.03
                        and q.z > BOTTOM + 0.03):
            for piece in broken(run, rng, 0.35):
                stripes.append(pressed(piece, rng.uniform(0.012, 0.019), rng))
        z -= rng.uniform(0.095, 0.135)

    for s in (-1, 1):
        top, end = Vector((s * SHOULDER[0], *SHOULDER[1:])), Vector((s * ELBOW[0], *ELBOW[1:]))
        axis = (end - top).normalized()
        u = Vector((0, -1, 0))
        u = (u - axis * u.dot(axis)).normalized()
        v = axis.cross(u)
        k = -0.30
        while k < 0.85:
            c, a = rng.uniform(.006, .014), rng.uniform(0, 6)
            points = []
            for i in range(121):
                t = 2 * math.pi * i / 120 + math.pi / 2 * s
                d = u * math.cos(t) + v * math.sin(t)
                points.append(inward(tree, top + axis * (k + c * math.sin(2 * t + a) - 0.06 * math.cos(t) ** 2), d, 0.9))
            for run in runs(points, lambda q: beyond(q, s) > 0.03 and q.z > BOTTOM + 0.03):
                stripes.append(pressed(run, rng.uniform(0.012, 0.018), rng))
            k += rng.uniform(0.09, 0.125)

        # The armhole, round the plane the sleeve is set in.
        out = Vector((SEAM_OUT.x * s, SEAM_OUT.y, SEAM_OUT.z))
        u = Vector((0, -1, 0))
        v = out.cross(u)
        center = Vector((SEAM_AT.x * s, SEAM_AT.y, SEAM_AT.z))
        points = [inward(tree, center, u * math.cos(t) + v * math.sin(t), 1.2)
                  for t in np.linspace(0, 2 * math.pi, 121)]
        for run in runs(points, lambda q: q.z > BOTTOM + 0.02 and abs(beyond(q, s)) < 0.05):
            seams.append(pressed(run, 0.019, rng))

    for drop, radius, w in ((0.0, 0.58, 0.019), (BAND, 0.68, 0.021)):
        points = [band(t, drop, radius) for t in np.linspace(math.pi / 2, 2.5 * math.pi, 141)]
        seams.append(pressed([(Vector(q)) for q in smooth(points, 6)], w, rng))
    return stripes, seams


# --- Grease Pencil -------------------------------------------------------------------------------------------------

def ink_material():
    m = bpy.data.materials.new('ink')
    bpy.data.materials.create_gpencil_data(m)
    m.grease_pencil.color = (0, 0, 0, 1)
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
    head, head_tree = mesh('face', head_form, (-1, -1.3, -1.2), (1, 1.2, 1.2), HEAD, paper, empty)
    hair, _ = mesh('hair', hair_form, (-1.1, -1.1, -.8), (1.1, 1.3, 1.4), HEAD, black, empty)
    neck, _ = mesh('neck', neck_form, (-.8, -.7, -2), (.7, .8, .8), BODY, paper)
    shirt, _ = mesh('shirt', shirt_form, (-2.1, -.8, -2.3), (2.1, 1, -.4), BODY, paper)
    local = BVHTree.FromPolygons([v.co for v in shirt.data.vertices], [q.vertices[:] for q in shirt.data.polygons])
    for ob in (head, hair, neck, shirt):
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
    stripes, seams = shirt_strokes(local)
    pencil('shirt marks', {'stripes': stripes, 'seams': seams}, ink).matrix_world = BODY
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
    whole.data.ortho_scale = 4.4
    whole.location, whole.rotation_euler, whole.parent = (0, -8, -0.27), cam.rotation_euler, orbit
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
