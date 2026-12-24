"""
The banana man: a cartoon (drawing.png) turned into a 3D character, drawn in Grease Pencil.

His forms (forms.py) are signed distance fields laid out over the drawing, meshed, and fitted to its edges (align.py), in
plain unlit color. All that is drawn on them is Grease Pencil. The drawing's ink, eyes, spots and wrinkles are traced
between its pixels (marks.py) and cast from its viewpoint onto the forms. The lines round him are the drawing's own from
that viewpoint; as the camera leaves it (by 3 degrees), live Line Art modifiers take over and redraw them from wherever it
stands. What the drawing does not show is its other side mirrored, where he has one (the face), and drawn to match where
he has not (the banana's back, the back of his hair).

One unit is 100 pixels of the original drawing, and the camera "hero" sees exactly its frame. Turn the empty "orbit"
about z to go round him. (drawing.png is the original, 400 pixels across, enlarged four times by Real-ESRGAN.)

    pip install bpy numpy scipy scikit-image numba shapely pillow
    python build.py <out.blend>
"""
import math
import os
import random
import sys
from concurrent.futures import ThreadPoolExecutor

import bpy  # Before bmesh, which it brings with it.
import bmesh
import numpy as np
import shapely
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image

import align as A
import forms as F
import marks as M
import raster as R

HERE = os.path.dirname(os.path.abspath(__file__))
OUTLINE = .039          # How heavy the lines round him are.


def linear(c):
    c = np.asarray(c, float)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


# --- forms ---------------------------------------------------------------------------------------------------------

def painted(name):
    """Unlit, in the color its points were given."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    c, e = nt.nodes.new('ShaderNodeAttribute'), nt.nodes.new('ShaderNodeEmission')
    c.attribute_name = 'paint'
    nt.links.new(c.outputs['Color'], e.inputs[0])
    nt.links.new(e.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return m


def cleaned(v, f, step):
    """Line Art takes the turned faces of slivers for outlines, so none may be left."""
    bm = bmesh.new()
    me = bpy.data.meshes.new('form')
    me.from_pydata(v.tolist(), [], f.tolist())
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=step * .25)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=step * .1)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(2):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', v)
    f = np.empty(len(me.polygons) * 3, int)
    me.polygons.foreach_get('vertices', f)
    return me, v.reshape(-1, 3), f.reshape(-1, 3)


class Forms:
    """All of him: his meshes, which is seen where in the drawing, and rays cast onto them."""

    def __init__(self, art):
        self.size = size = len(art)
        listed = F.parts()
        self.names = [q[0] for q in listed]
        with ThreadPoolExecutor(4) as pool:
            raw = list(pool.map(lambda q: F.mesh(*q[1:]), listed))
        self.mesh, self.v, self.f = zip(*(cleaned(v, f, q[4]) for (v, f), q in zip(raw, listed)))
        self.v, _ = A.fit(self.v, self.f, self.names, art)
        for me, v in zip(self.mesh, self.v):
            me.vertices.foreach_set('co', v.ravel())
            me.update()
        self.start = np.cumsum([0] + [len(v) for v in self.v])
        V = np.concatenate(self.v)
        faces = np.concatenate([f + s for f, s in zip(self.f, self.start)])
        self.of = np.concatenate([np.full(len(f), k) for k, f in enumerate(self.f)])
        self.depth, face, _ = R.fill(R.drawn(V, size), V[:, 1], faces, size, size)
        self.part = np.where(face >= 0, self.of[face], -1)
        self.tree = BVHTree.FromPolygons(V.tolist(), faces.tolist())
        self.trees = [BVHTree.FromPolygons(v.tolist(), f.tolist()) for v, f in zip(self.v, self.f)]

    def seen(self, p, slack=.03):
        """Whether the drawing shows these points."""
        q = np.clip(R.drawn(np.asarray(p), self.size).astype(int), 0, self.size - 1)
        return np.asarray(p)[..., 1] < self.depth[q[..., 1], q[..., 0]] + slack

    def cast(self, xy, lift):
        """The drawing's points on him: [(place, which form)], None off him."""
        out = []
        for x, y in xy:
            hit, n, face, _ = self.tree.ray_cast(Vector(((x + .5) / self.size * 4 - 2, -5, 2 - (y + .5) / self.size * 4)), Vector((0, 1, 0)))
            out.append(hit and (hit + n * lift * .5 + Vector((0, -lift * .8, 0)), self.of[face]))
        return out


def vivid(a):
    return (a.max(-1) - a.min(-1)) / np.maximum(a.max(-1), 1e-3)


def own_colors(names):
    """What colors in the drawing can be a form's, so that none takes its neighbor's where they are a little off it."""
    peel, gray, white = (lambda a: (vivid(a) > .60) & (M.lightness(a) > .42)), (lambda a: vivid(a) < .60), (lambda a: (vivid(a) < .52) & (a.max(-1) > .75))
    kinds = {'skin': peel, 'arm L': peel, 'arm R': peel, 'leg L': peel, 'leg R': peel, 'hair': gray, 'roots': gray, 'stem': lambda a: vivid(a) < 0}
    return {k: kinds.get(name, white) for k, name in enumerate(names)}


def tint(forms, k, under, art):
    """A form's color at each of its points: the drawing's where it shows them, and spread from there where it does not."""
    v, f, name = forms.v[k], forms.f[k], forms.names[k]
    n = np.zeros_like(v)
    face = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3):
        np.add.at(n, f[:, i], face)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    if n[np.argmin(v[:, 1]), 1] > 0:
        n = -n

    def looked_up(p):
        q = np.clip(R.drawn(p, forms.size).astype(int), 0, forms.size - 1)
        return under[k][q[:, 1], q[:, 0]]

    if name == 'stem':        # Black, and gray where it was cut (or as the drawing has it).
        shown = forms.seen(v) & (n[:, 1] < -.2)
        q = np.clip(R.drawn(v, forms.size).astype(int), 0, forms.size - 1)
        drawn = art[q[:, 1], q[:, 0]]
        q = v - F.CENTERS[-1]
        end = (n @ F.TANGENT[-1] > .3) & (np.linalg.norm(q - (q @ F.TANGENT[-1])[:, None] * F.TANGENT[-1], axis=1) < .055)
        return np.where((shown & (vivid(drawn) < .75))[:, None], drawn, np.where(end[:, None], (.36, .33, .27), (.13, .09, .05)))
    if k not in under:
        return np.tile((.95, .66, .08), (len(v), 1))
    color = looked_up(v)
    known = forms.seen(v) & (n[:, 1] < np.where((name == 'hair') | (name == 'skin') & (v[:, 2] > -.40), -.45, -.30))
    want = np.tile(np.median(color[known], 0), (len(v), 1))
    pull = np.full(len(v), .004)
    if name == 'skin':
        # The other side of his face is this one's.
        other = F.mirrored(v)
        turned = F.mirrored(v + n) - other
        head = ~known & forms.seen(other) & (turned[:, 1] < -.25) & (v[:, 2] > -.40)
        color[head] = looked_up(other[head])
        head &= (v[:, 2] < .4) | (M.lightness(color) > .6)      # (But for the shade his hair throws there.)
        # Down the banana, the side in the light and the side out of it.
        _, c = F.sweep(v, F.CENTERS, F.RADII)
        a = np.degrees(F.round_him(v, c)) % 360
        shade = known & (a > 135) & (v[:, 2] < -.3)
        bright = known & (a < 120) & (a > 60) & (v[:, 2] < -.3)
        lit = np.clip((np.minimum((a - 54) % 360, (126 - a) % 360 * 0 + 360) < 72) + (a > 342) + (a < 54), 0, 1)[:, None]
        want = np.median(color[shade], 0) * (1 - lit) + np.median(color[bright], 0) * lit
        pull[:] = .02
        # (Which gives way to this side's own, by degrees, where they meet.)
        want[head], pull[head] = color[head], .25
        pull[~known & ~head & (v[:, 2] > -.4)] = .004
    if name == 'hair':
        want = np.tile(np.percentile(color[known], 60, axis=0), (len(v), 1))
    # Let it settle between the points that are known.
    edge = np.concatenate([f[:, (0, 1)], f[:, (1, 2)], f[:, (2, 0)]])
    count = np.bincount(edge.ravel(), minlength=len(v))[:, None]
    color[~known] = want[~known]
    for _ in range(160):
        total = np.stack([np.bincount(edge[:, 0], color[edge[:, 1], j], len(v)) + np.bincount(edge[:, 1], color[edge[:, 0], j], len(v)) for j in range(3)], -1)
        new = total / np.maximum(count, 1) * (1 - pull[:, None]) + want * pull[:, None]
        color[~known] = new[~known]
    return color


# --- what is drawn on him ------------------------------------------------------------------------------------------

LIFT = (.004, .006, .008, .011)      # How far off him each kind of mark lies: shades, darker ones, lights and ink.


def laid(forms, edge, lift, jump=.05):
    """
    A piece of a mark set on him: flat, square to nothing but the slope of him there, and just far enough out that none of
    him comes through it. Where it lies across the brink of a form, it goes with the nearer side.
    """
    x0, y0, x1, y1 = *edge.min(0), *edge.max(0)
    inside = np.stack(np.meshgrid(np.linspace(x0, x1, 6), np.linspace(y0, y1, 6)), -1).reshape(-1, 2)
    inside = inside[shapely.contains_xy(shapely.Polygon(edge).buffer(1), inside)]
    q = np.concatenate([edge, inside])
    hits = forms.cast(q, 0)
    y = np.array([h[0].y if h else np.nan for h in hits])
    on = ~np.isnan(y)
    if on.sum() < 4:
        return None, None
    order = np.sort(y[on])
    gaps = np.flatnonzero(np.diff(order) > jump)
    good = on & (np.nan_to_num(y, nan=1e3) <= (order[gaps[0]] if len(gaps) else order[-1]))
    if good.sum() < 4:
        good = on
    flat = np.stack([(q[:, 0] + .5) / forms.size * 4 - 2, 2 - (q[:, 1] + .5) / forms.size * 4, np.ones(len(q))], -1)
    middle = flat[good].mean(0) * (1, 1, 0)
    slope = np.linalg.solve((flat - middle)[good].T @ (flat - middle)[good] + np.diag((1e-6, 1e-6, 0)), (flat - middle)[good].T @ y[good])
    plane = np.clip((flat - middle) @ slope, y[good].min() - .004, y[good].max() + .004)
    out = max(0, (plane - y)[good].max()) + lift * min(2.5, math.hypot(1, *slope[:2]))
    n = len(edge)
    return [Vector((x, d - out, z)) for (x, z, _), d in zip(flat[:n], plane[:n])], hits[int(np.argmax(good))][1]


def traced(forms, shapes):
    """The drawing's marks on him: [([the edges of its pieces], color, which form it is on)]."""
    out = []
    # (His limbs, gloves and shoes are lined by Line Art, and by `creased`.)
    inked = [k for k, name in enumerate(forms.names) if name in ('skin', 'hair', 'roots')]
    skin = forms.names.index('skin')
    for edges, color, level in shapes:
        px, py = np.concatenate(edges).mean(0) / forms.size * 400
        cast = [(p, k) for p, k in (laid(forms, e, LIFT[level]) for e in edges) if k in inked]
        for form in {k for _, k in cast}:
            if form == skin and px < 134 and 152 < py < 186:        # The hair behind his ear, a little past where it is on him.
                continue
            out.append(([p for p, k in cast if k == form], color, form))
    return out


# Between his fingers, and over the toes of his shoes: (px, py) in the original drawing.
CREASES = {'glove R': (((73.5, 282), (73.8, 292), (75.5, 301)), ((82.5, 282), (84, 294), (86.5, 306)), ((97.5, 273), (96, 282), (97, 292))),
           'glove L': (((291.5, 262), (296, 273), (295.5, 288)), ((307, 269), (310, 280), (308, 298))),
           'shoe R': (((147.5, 361), (152.5, 356), (164, 352.8)),), 'shoe L': (((241, 361), (246, 356.8), (256, 353.2)),)}


def outlined(forms, shapes):
    """All the drawing's lines, set about as deep as what they go round."""
    out = []
    for edges, color, _ in shapes:
        flat = []
        for e in edges:
            y = [h and h[0].y for h in forms.cast(e, 0)]
            on = [q for q in y if q is not None]
            if on:
                deep = min(on)
            else:
                x, z = (e[:, 0].mean() + .5) / forms.size * 4 - 2, 2 - (e[:, 1].mean() + .5) / forms.size * 4
                deep = min((forms.tree.find_nearest(Vector((x, d, z))) for d in (-.4, 0, .3)), key=lambda h: h[3])[0].y
            flat.append([Vector(((x + .5) / forms.size * 4 - 2, deep - .01, 2 - (z + .5) / forms.size * 4)) for x, z in e])
        out.append((flat, color, 0))
    return out


def creased(forms, ink):
    out = []
    for name, lines in CREASES.items():
        k = forms.names.index(name)
        for way in ((1, -1) if name.startswith('glove') else (1,)):         # On the backs of his hands as on the palms.
            for line in lines:
                points = []
                for px, py in F.spline(line, 26):
                    x, _, z = F.at(px, py)
                    hit, n, _, _ = forms.trees[k].ray_cast(Vector((x, -5 * way, z)), Vector((0, way, 0)))
                    if hit:
                        points.append(hit + n * .006 + Vector((0, -.010 * way, 0)))
                if len(points) > 5:
                    n = len(points)
                    out.append((points, [.017 * (.3 + .7 * (i + .5) / n) for i in range(n)], ink, k))
    return out


def other_side(forms, filled):
    """The face's marks again, on the side of it the drawing hides."""
    skin = forms.names.index('skin')

    def across(points):
        p = np.array(points)
        if F.head_space(p)[:, 0].max() > -.12 or p[:, 2].min() < -.15:
            return None
        q = F.mirrored(p)
        if forms.seen(q, .05).mean() > .25:
            return None
        out = []
        for a in q:
            hit, n, _, far = forms.trees[skin].find_nearest(Vector(a))
            if far > .08:
                return None
            out.append(hit + n * .014)
        return out

    turned = [([across(p) for p in edges], c, k) for edges, c, k in filled if k == skin]
    return [([p for p in edges if p], c, k) for edges, c, k in turned if any(edges)]


def onto(forms, k, center, way, lift=.012):
    """The outside of form `k`, out from `center` along `way`."""
    way = Vector(way).normalized()
    hit, n, _, _ = forms.trees[k].ray_cast(Vector(center) + way * 3, -way)
    return hit and hit + way * lift


def tapered(points, radius, color, k):
    n = len(points)
    return points, [radius * (.25 + .75 * math.sin(math.pi * (i + .5) / n) ** .6) for i in range(n)], color, k


def round_the_back(forms, ink, spot):
    """The banana's other ridges and their spots, and the back of his hair, where the drawing cannot show them."""
    rng = random.Random(5)
    skin, hair = forms.names.index('skin'), forms.names.index('hair')
    drawn, filled = [], []

    def hidden(points):
        run = []
        for q in points:
            if q is None or forms.seen(np.array(q), .02):
                if len(run) > 5:
                    yield run
                run = []
            else:
                run.append(q)
        if len(run) > 5:
            yield run

    def peel(i, a, lift=.012):
        return onto(forms, skin, F.CENTERS[i], F.ACROSS[i] * math.cos(a) + F.TOWARD[i] * math.sin(a), lift)

    below = int(np.argmax(F.CENTERS[:, 2] < .02))
    last = int(np.argmax(F.CENTERS[:, 2] < -1.24))
    for a in F.RIDGES[2:]:
        for run in hidden([peel(i, a) for i in range(below, last, 6)]):
            drawn.append(tapered(run, .017, ink, skin))
    for i in range(130):
        at, a = rng.randint(below, last - 25), math.radians(rng.uniform(150, 395))
        big = i < 26
        long = rng.uniform(.045, .085) if big else rng.uniform(.008, .020)
        wide = long * rng.uniform(.38, .6)
        ring = []
        for u in np.linspace(0, 2 * math.pi, 17)[:-1]:
            j = min(max(at + int(round(long * math.cos(u) * (1 + .12 * math.sin(3 * u + i)) / .0062)), 0), len(F.CENTERS) - 1)
            ring.append(peel(j, a + wide * math.sin(u) / max(F.RADII[at], .15), .007))
        if all(ring) and not forms.seen(np.array(ring), .05).any():
            filled.append(([ring], spot, skin))
    # His hair, combed from the crown down his back: long lines between the locks, and short ones in them.
    crown = Vector(F.DOME) + Vector((0, .10, 0))
    for i in range(33):
        main = i % 3 == 0
        way = F.YAW + math.radians(-122 + 244 * (i + .5 + rng.uniform(-.25, .25)) / 33)
        first = rng.uniform(.10, .22) if main else rng.uniform(.30, .72)
        last = rng.uniform(.90, 1.0) if main else first + rng.uniform(.14, .30)
        sweep, bend = rng.uniform(.10, .18), rng.uniform(0, 6)
        points = []
        for s in np.linspace(first, last, 44):
            b = way + sweep * math.sin(s * 4.5 + (0 if main else bend * .2)) + .10 * math.copysign(s * s, way - F.YAW)
            out = Vector((-math.sin(b), math.cos(b), 0))
            if s < .5:
                rise = math.radians(78 - 156 * s)
                points.append(onto(forms, hair, crown, out * math.cos(rise) + Vector((0, 0, math.sin(rise)))))
            else:
                points.append(onto(forms, hair, crown - Vector((0, 0, (s - .5) * 2.1)), out))
        for run in hidden(points):
            drawn.append(tapered(run, .021 if main else .013, ink, hair))
    return drawn, filled


# --- Grease Pencil -------------------------------------------------------------------------------------------------

def pen(name, fill=False):
    m = bpy.data.materials.new(name)
    bpy.data.materials.create_gpencil_data(m)
    g = m.grease_pencil
    if fill:
        g.show_fill = True
    g.color = g.fill_color = (*linear((.115, .070, .025)), 1)
    return m


def pencil(name, material, layers=()):
    gp = bpy.data.grease_pencils.new(name)
    gp.materials.append(material)
    gp.stroke_depth_order = '3D'
    ob = bpy.data.objects.new(name, gp)
    bpy.context.scene.collection.objects.link(ob)
    for title in layers:
        layer = gp.layers.new(title)
        layer.use_lights = False
        layer.frames.new(1)
    return ob


def put(ob, layer, curves, filled=False):
    """Lines (points, radii, color) or fills ([the edges of its pieces], color) into a layer."""
    if not curves:
        return
    if filled:
        curves = [(edge, c[1]) for c in curves for edge in c[0]]
    drawing = ob.data.layers[layer].frames[0].drawing
    drawing.add_strokes([len(c[0]) for c in curves])
    at = drawing.attributes

    def write(key, kind, domain, values, field='value'):
        (at.get(key) or at.new(key, kind, domain)).data.foreach_set(field, np.asarray(values, np.float32 if kind.startswith('FLOAT') else int).ravel())

    write('position', 'FLOAT_VECTOR', 'POINT', [tuple(q) for c in curves for q in c[0]], 'vector')
    total = sum(len(c[0]) for c in curves)
    write('opacity', 'FLOAT', 'POINT', np.ones(total))
    if filled:
        write('radius', 'FLOAT', 'POINT', np.full(total, .001))
        write('cyclic', 'BOOLEAN', 'CURVE', np.ones(len(curves)))
        write('fill_id', 'INT', 'CURVE', np.arange(1, len(curves) + 1))
        write('hide_stroke', 'BOOLEAN', 'CURVE', np.ones(len(curves)))
        write('fill_color', 'FLOAT_COLOR', 'CURVE', [(*linear(c[1]), 1) for c in curves], 'color')
    else:
        write('radius', 'FLOAT', 'POINT', [r for c in curves for r in c[1]])
        write('vertex_color', 'FLOAT_COLOR', 'POINT', [(*linear(c[2]), 1) for c in curves for _ in c[0]], 'color')
        for key in ('start_cap', 'end_cap'):
            write(key, 'INT8', 'CURVE', np.zeros(len(curves)))


def line_art(name, collection, material, radius, meets=False):
    """The lines round the forms in a collection, or (`meets`) those where they run into others."""
    ob = pencil(name, material, ['lines'])
    ob.show_in_front = True         # Line Art has already left out what is hidden.
    m = ob.modifiers.new('Line Art', 'LINEART')
    m.source_type, m.source_collection = 'COLLECTION', collection
    m.target_layer, m.target_material = 'lines', material
    m.use_contour, m.use_intersection = not meets, meets
    m.use_loose = m.use_material = m.use_edge_mark = m.use_crease = False
    m.silhouette_filtering = 'INDIVIDUAL'
    m.radius = radius
    m.chaining_image_threshold = .01
    m.smooth_tolerance = .15
    m.stroke_depth_offset = .03
    return ob


def flat_card(name, points, color, y, parent):
    """Something of the picture's backdrop: it turns with the camera."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(p[0], y, p[1]) for p in points], [], [list(range(len(points)))])
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission')
    e.inputs[0].default_value = (*linear(color), 1)
    nt.links.new(e.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    ob.parent = parent
    ob.lineart.usage = 'EXCLUDE'
    bpy.context.scene.collection.objects.link(ob)
    return ob


def oval(px, py, rx, ry, n=160):
    return [((px + rx * math.cos(t) - 200) / 100, (200 - py + ry * math.sin(t)) / 100) for t in np.linspace(0, 2 * math.pi, n + 1)[:-1]]


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    art = np.asarray(Image.open(os.path.join(HERE, 'drawing.png')).convert('RGB'), float) / 255
    forms = Forms(art)
    skin, roots, hair = (forms.names.index(k) for k in ('skin', 'roots', 'hair'))
    under, blots, patches, whole = M.taken_apart(art, forms.part, own_colors(forms.names), (hair, roots), forms.names.index('stem'), [(skin, roots)])
    print(len(blots), 'marks in ink', len(patches), 'patches')

    solid = bpy.data.collections.new('forms')
    scene.collection.children.link(solid)
    cuffs, locks = bpy.data.collections.new('cuffs'), bpy.data.collections.new('hair')      # Lined where they meet the rest.
    solid.children.link(cuffs)
    solid.children.link(locks)
    paint = painted('paint')
    for k, name in enumerate(forms.names):
        me = forms.mesh[k]
        me.name = name
        color = np.concatenate([linear(tint(forms, k, under, art)), np.ones((len(forms.v[k]), 1))], 1)
        me.attributes.new('paint', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', color.astype(np.float32).ravel())
        me.materials.append(paint)
        ob = bpy.data.objects.new(name, me)
        (cuffs if 'cuff' in name else locks if name == 'hair' else solid).objects.link(ob)
        if name == 'roots':
            ob.lineart.usage = 'OCCLUSION_ONLY'

    marks, shades = traced(forms, blots), traced(forms, patches)
    ink = np.array((.115, .070, .025))
    spots = [c for edges, c, k in shades if k == skin and max(q.z for q in edges[0]) < -.4]
    lines, back = round_the_back(forms, ink, np.median(spots, 0) * .88)
    ink_pen, fill_pen = pen('ink'), pen('fill', True)
    for name, kinds in (('shades', {'drawn': shades, 'other side': other_side(forms, shades), 'behind': back}),
                        ('ink', {'drawn': marks, 'other side': other_side(forms, marks)})):
        ob = pencil(name, fill_pen, list(kinds))
        for layer, shapes in kinds.items():
            put(ob, layer, shapes, True)
    put(pencil('strokes', ink_pen, ['behind']), 'behind', lines)
    creases = pencil('creases', ink_pen, ['creases'])
    put(creases, 'creases', creased(forms, ink))
    contours = pencil('contours', fill_pen, ['contours'])
    contours.show_in_front = True
    put(contours, 'contours', outlined(forms, whole), True)
    turned = [creases, line_art('outlines', solid, ink_pen, OUTLINE), line_art('cuff lines', cuffs, ink_pen, OUTLINE * .9, True),
              line_art('hem', locks, ink_pen, OUTLINE * .9, True)]
    # The edge of his nose and brow, as he turns.
    face = bpy.data.collections.new('face')
    solid.children.link(face)
    solid.objects.unlink(bpy.data.objects['skin'])
    face.objects.link(bpy.data.objects['skin'])
    profile = line_art('profile', face, ink_pen, OUTLINE * .55)
    profile.modifiers[0].silhouette_filtering = 'NONE'
    turned.append(profile)

    # The cameras hang from a pivot in his middle: turn "orbit" to go round him.
    orbit = bpy.data.objects.new('orbit', None)
    scene.collection.objects.link(orbit)
    # From the drawing's viewpoint he has the drawn lines round him; turned from it, those that Line Art finds.
    for ob in (contours, *turned):
        for key in ('hide_render', 'hide_viewport'):
            d = ob.driver_add(key).driver
            d.type = 'SCRIPTED'
            turn = d.variables.new()
            turn.name, turn.type = 'turn', 'TRANSFORMS'
            turn.targets[0].id, turn.targets[0].transform_type = orbit, 'ROT_Z'
            d.expression = 'cos(turn) < 0.9986' if ob is contours else 'cos(turn) >= 0.9986'
    cam = bpy.data.objects.new('hero', bpy.data.cameras.new('hero'))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', 4
    cam.location, cam.rotation_euler, cam.parent = (0, -8, 0), (math.pi / 2, 0, 0), orbit
    scene.collection.objects.link(cam)
    scene.camera = cam
    paper = np.median(art[:60, :60].reshape(-1, 3), 0)
    flat_card('disc', oval(199, 196, 179, 179), np.median(art[700:900, 110:200].reshape(-1, 3), 0), 4, orbit)
    flat_card('shadow', oval(200, 376.5, 103, 8), (.90, .58, .16), 3.9, orbit)
    world = bpy.data.worlds.new('paper')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (*linear(paper), 1)
    scene.world = world
    # Grease Pencil is only hidden behind the forms in a render that keeps their depth.
    scene.view_layers[0].use_pass_z = True
    scene.view_settings.view_transform = 'Standard'
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 8
    scene.render.resolution_x = scene.render.resolution_y = 1200


if __name__ == '__main__':
    build()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(sys.argv[1]), compress=True)
