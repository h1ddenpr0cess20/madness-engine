"""
The shonen figure drawn in Grease Pencil, as a quick sketch is drawn: loose graphite lines over a wash of color on
paper, the shadows hatched.

Line Art finds his lines (the outer silhouette, and inside it each form's contour, creases, where materials meet and
where parts cross), and each line is then drawn again as a hand draws it: in short pieces lifted at the corners,
gone over more than once, each pass a little off the last, wavering, overshooting its ends, pressed hard in the
middle and trailing off. The shadows, those the key light casts and where his forms turn from it, are hatched in
short parallel strokes, crossed where they are deepest, found by casting rays from the camera into the scene. Every
stroke is a real Grease Pencil stroke, on its own layer, so the drawing opens in Blender to be redrawn by hand.

render.py --look pencil uses it; on its own it only builds the drawing:

    python pencil.py <work dir> [--file posed.blend] [--view hero] [--size 1080] [--seed 7] [--mono]
                                [--out pencil.blend]

`--mono` draws him in black and white: graphite lines and hatching, and a wash of grays by each color's lightness.
"""

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.interpolate import poly_3d_calc  # noqa: E402

# The paper (linear): warm, a little toothy.
PAPER = (0.80, 0.735, 0.615)

# Each layer of the drawing, bottom to top: its color (linear), width (pixels at 1080 high, the heaviest pass at
# full pressure), and how many passes each line has.
LAYERS = {
    'hatching': {'color': (0.18, 0.15, 0.30), 'blend': 'MULTIPLY', 'width': 0.85},
    'cloth': {'color': (0.040, 0.026, 0.030), 'width': 1.05, 'passes': (1, 3)},
    'skin': {'color': (0.110, 0.022, 0.012), 'width': 1.05, 'passes': (1, 2)},
    'hair': {'color': (0.008, 0.010, 0.026), 'width': 1.10, 'passes': (1, 3)},
    'silhouette': {'color': (0.014, 0.012, 0.018), 'width': 1.75, 'passes': (2, 4)},
}

# In black and white: every line graphite, the hatching a soft lead's gray.
MONO = {
    'hatching': (0.22, 0.22, 0.24),
    'cloth': (0.030, 0.030, 0.034),
    'skin': (0.040, 0.039, 0.042),
    'hair': (0.016, 0.016, 0.019),
    'silhouette': (0.012, 0.012, 0.014),
}

# Which parts give no lines of their own (painted on, or too small to draw round), only hiding what is behind them.
UNLINED = ('ink', 'umber', 'light', 'glint', 'teeth', 'tongue', 'roots')

# How far round from the light a form is in shadow (the cosine of its normal to the key), as the cel ramp has it.
SHADE = {'gi': 0.30, 'pants': 0.30}
SHADE_DEFAULT = 0.10


def grease_pencils():
    """Blender's Grease Pencil data (5.0 renamed it)."""
    return bpy.data.grease_pencils_v3 if hasattr(bpy.data, 'grease_pencils_v3') else bpy.data.grease_pencils


def family(ob):
    """Which layer an object's lines go on (None for an object drawn without its own lines)."""
    g, n = ob.get('garment'), ob.name
    if n == 'backdrop':
        return None
    if g in UNLINED or n.startswith(('lash', 'brow', 'teeth', 'tongue', 'mouth')):
        return 'occluder'
    if g == 'skin' or n in ('body', 'hands'):
        return 'skin'
    if n.startswith(('hair', 'eye')) or g in ('hair', 'eye'):
        return 'hair'
    return 'cloth'


# ---------------------------------------------------------------- the color under the lines

def _math(nt, op, a, b=None, c=None):
    m = nt.nodes.new('ShaderNodeMath')
    m.operation = op
    for i, v in enumerate([a, b, c]):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            m.inputs[i].default_value = v
        else:
            nt.links.new(v, m.inputs[i])
    return m.outputs[0]


def _mix(nt, fac, a, b, blend='MIX'):
    """Color a to b by fac (each a socket or a value)."""
    from render import sock
    m = nt.nodes.new('ShaderNodeMix')
    m.data_type = 'RGBA'
    m.blend_type = blend
    for name, v, kind in (('Factor', fac, 'VALUE'), ('A', a, 'RGBA'), ('B', b, 'RGBA')):
        s = sock(m.inputs, name, kind)
        if isinstance(v, (int, float)):
            s.default_value = v
        elif isinstance(v, tuple):
            s.default_value = (*v[:3], 1) if len(v) == 3 else v
        else:
            nt.links.new(v, s)
    return sock(m.outputs, 'Result')


def paper_grain(nt, aspect):
    """The paper's tooth and the wash's unevenness, by where on the page (not on him): ~0.85..1.05."""
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (aspect, 1, 1)
    nt.links.new(tc.outputs['Window'], mp.inputs['Vector'])
    fine = nt.nodes.new('ShaderNodeTexNoise')
    fine.inputs['Scale'].default_value = 700
    fine.inputs['Detail'].default_value = 1.5
    fine.inputs['Roughness'].default_value = 0.7
    nt.links.new(mp.outputs[0], fine.inputs['Vector'])
    blot = nt.nodes.new('ShaderNodeTexNoise')
    blot.inputs['Scale'].default_value = 9
    blot.inputs['Detail'].default_value = 3
    nt.links.new(mp.outputs[0], blot.inputs['Vector'])
    tooth = _math(nt, 'MULTIPLY_ADD', fine.outputs['Fac'], 0.22, 0.85)
    wash = _math(nt, 'MULTIPLY_ADD', blot.outputs['Fac'], 0.14, 0.93)
    return _math(nt, 'MULTIPLY', tooth, wash)


def graphite_tone(nt, color):
    """A color as the gray a pencil gives it on this paper: its lightness kept, light enough that the lines and the
    hatching still read over the darkest (black hair is a mid gray; the paper itself, white)."""
    bw = nt.nodes.new('ShaderNodeRGBToBW')
    if isinstance(color, tuple):
        bw.inputs[0].default_value = (*color[:3], 1)
    else:
        nt.links.new(color, bw.inputs[0])
    lightness = _math(nt, 'POWER', bw.outputs[0], 1 / 2.2)
    # (A curve that keeps the light tones apart: on a straight one his skin and its shadow are both near the paper.)
    tone = _math(nt, 'MULTIPLY_ADD', _math(nt, 'POWER', lightness, 1.5), 0.82, 0.16)
    return _mix(nt, 1.0, PAPER, _gray(nt, tone), 'MULTIPLY')


def wash_material(name, lit, shade, threshold=0.42, aspect=0.8, color_node=None, mono=False, skin=False):
    """Color washed on under the pencil: two tones split loosely where the light falls off (the hatching on top does
    the rest of the shading), less even than a cel's, the paper's tooth showing through. `mono` washes it in
    graphite grays instead, each color by its lightness. `skin` is washed on fuller and darker in its shadow (a face
    lifted toward the paper looks washed out)."""
    from render import node_tree
    mat = bpy.data.materials.new(name)
    nt, out = node_tree(mat)
    N, L = nt.nodes, nt.links
    diff = N.new('ShaderNodeBsdfDiffuse')
    to_rgb = N.new('ShaderNodeShaderToRGB')
    L.new(diff.outputs[0], to_rgb.inputs[0])
    bw = N.new('ShaderNodeRGBToBW')
    L.new(to_rgb.outputs['Color'], bw.inputs[0])
    ramp = N.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = threshold - 0.08, (0, 0, 0, 1)
    e[1].position, e[1].color = threshold + 0.08, (1, 1, 1, 1)
    L.new(bw.outputs[0], ramp.inputs['Fac'])
    if color_node is None:
        lit_c, shade_c = tuple(lit), tuple(shade)
    else:
        lit_c, shade_c = color_node(nt)
    if mono:
        lit_c, shade_c = graphite_tone(nt, lit_c), graphite_tone(nt, shade_c)
    light = _mix(nt, 0.0 if skin else 0.06, lit_c, PAPER)
    dark = _mix(nt, 0.0 if skin else 0.15, shade_c, lit_c)
    color = _mix(nt, ramp.outputs['Color'], dark, light)
    color = _mix(nt, 1.0, color, _gray(nt, paper_grain(nt, aspect)), 'MULTIPLY')
    em = N.new('ShaderNodeEmission')
    L.new(color, em.inputs['Color'])
    L.new(em.outputs[0], out.inputs['Surface'])
    return mat


def _gray(nt, value):
    c = nt.nodes.new('ShaderNodeCombineColor')
    for i in range(3):
        nt.links.new(value, c.inputs[i])
    return c.outputs[0]


def paper_material(aspect=0.8):
    """The page: warm paper with its tooth, a little darker toward the corners."""
    from render import node_tree
    mat = bpy.data.materials.new('paper')
    nt, out = node_tree(mat)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Window'], sep.inputs[0])
    dx = _math(nt, 'SUBTRACT', sep.outputs['X'], 0.5)
    dy = _math(nt, 'SUBTRACT', sep.outputs['Y'], 0.5)
    r2 = _math(nt, 'ADD', _math(nt, 'MULTIPLY', dx, dx), _math(nt, 'MULTIPLY', dy, dy))
    vignette = _math(nt, 'MULTIPLY_ADD', r2, -0.35, 1.0)
    shade = _math(nt, 'MULTIPLY', paper_grain(nt, aspect), vignette)
    color = _mix(nt, 1.0, PAPER, _gray(nt, shade), 'MULTIPLY')
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(color, em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return mat


# ---------------------------------------------------------------- the camera's view

class View:
    """The render camera's projection: world points to pixels (x right, y up from the bottom) and depth, and back."""

    def __init__(self, cam, width, height):
        self.cam = cam
        self.W, self.H = width, height
        self.to_cam = np.array(cam.matrix_world.inverted())
        self.to_world = np.array(cam.matrix_world)
        # (The sensor fits the frame's height.)
        self.f = cam.data.lens / cam.data.sensor_height * height
        self.origin = np.array(cam.matrix_world.translation)

    def project(self, P):
        P = np.asarray(P, float)
        C = P @ self.to_cam[:3, :3].T + self.to_cam[:3, 3]
        d = -C[:, 2]
        return np.stack([self.W / 2 + C[:, 0] / d * self.f, self.H / 2 + C[:, 1] / d * self.f, d], axis=1)

    def unproject(self, S):
        S = np.asarray(S, float)
        d = S[:, 2]
        C = np.stack([(S[:, 0] - self.W / 2) / self.f * d, (S[:, 1] - self.H / 2) / self.f * d, -d], axis=1)
        return C @ self.to_world[:3, :3].T + self.to_world[:3, 3]

    def ray(self, x, y):
        """The direction (world) from the camera through pixel (x, y)."""
        c = np.array([(x - self.W / 2) / self.f, (y - self.H / 2) / self.f, -1.0])
        w = self.to_world[:3, :3] @ c
        return w / np.linalg.norm(w)

    def meters(self, px, depth):
        """How many meters `px` pixels are, at `depth`."""
        return px * depth / self.f


# ---------------------------------------------------------------- finding his lines

def trace_lines(scene, objects, family=family, outline=True):
    """His lines, as Line Art finds them: {layer: [stroke points (n×3, world)]}. `family` says which layer each object's
    lines go on, and `outline` whether the whole figure's silhouette is traced too."""
    groups = {}
    figure = bpy.data.collections.new('pencil figure')
    scene.collection.children.link(figure)
    for ob in objects:
        k = family(ob)
        if k is None:
            ob.lineart.usage = 'EXCLUDE'
            continue
        if k == 'occluder':
            ob.lineart.usage = 'OCCLUSION_ONLY'
            continue
        if k not in groups:
            groups[k] = bpy.data.collections.new(f'pencil {k}')
            scene.collection.children.link(groups[k])
        groups[k].objects.link(ob)
        figure.objects.link(ob)
    gp = grease_pencils().new('line art')
    finder = bpy.data.objects.new('line art', gp)
    scene.collection.objects.link(finder)

    def finding(name, source, **flags):
        gp.layers.new(name)
        mat = bpy.data.materials.new(f'line art {name}')
        bpy.data.materials.create_gpencil_data(mat)
        gp.materials.append(mat)
        m = finder.modifiers.new(name, 'LINEART')
        m.source_type = 'COLLECTION'
        m.source_collection = source
        m.target_layer = name
        m.target_material = mat
        m.use_contour = True
        m.use_crease = flags.get('crease', True)
        m.crease_threshold = math.radians(flags.get('crease_angle', 128))
        m.use_material = flags.get('material', True)
        m.use_intersection = flags.get('intersection', True)
        m.use_loose = False
        m.use_edge_mark = False
        if flags.get('silhouette'):
            m.silhouette_filtering = 'GROUP'
        # (Fine enough to keep a short line in the face; joined where the gap is under a pixel or so.)
        m.chaining_image_threshold = 0.002
        m.smooth_tolerance = 0.0
        return m

    if outline:
        finding('silhouette', figure, crease=False, material=False, intersection=False, silhouette=True)
    for k in sorted(groups):
        finding(k, groups[k], crease_angle=118 if k.startswith('cloth') else 128)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = finder.evaluated_get(dg).data
    out = {}
    for layer in ev.layers:
        if not len(layer.frames):
            continue
        d = layer.frames[0].drawing
        n = len(d.attributes['position'].data) if 'position' in d.attributes else 0
        if not n:
            continue  # (nothing of this layer in view)
        P = np.zeros(n * 3)
        d.attributes['position'].data.foreach_get('vector', P)
        P = P.reshape(-1, 3)
        offs = [c.value for c in d.curve_offsets]
        cyc = np.zeros(len(offs) - 1, bool)
        if 'cyclic' in d.attributes:
            d.attributes['cyclic'].data.foreach_get('value', cyc)
        strokes = []
        for i, (a, b) in enumerate(zip(offs, offs[1:])):
            s = P[a:b]
            if cyc[i] and len(s) > 2:
                s = np.vstack([s, s[:1]])
            strokes.append(s)
        out[layer.name] = strokes
    bpy.data.objects.remove(finder)
    grease_pencils().remove(gp)
    return out


# ---------------------------------------------------------------- drawing a line as a hand draws it

def smooth_noise(rng, t, scale, octaves=2):
    """A wavering in -1..1 along t (pixels), changing over `scale` pixels."""
    v = np.zeros_like(t)
    amp, total = 1.0, 0.0
    for _ in range(octaves):
        f = rng.uniform(0.7, 1.4) / scale
        v += amp * np.sin(2 * math.pi * f * t + rng.uniform(0, 2 * math.pi))
        total += amp
        amp *= 0.45
        scale *= 0.45
    return v / total


def resample(S, step):
    """Screen points (x, y, depth) resampled `step` pixels apart, and their lengths along the line."""
    seg = np.linalg.norm(np.diff(S[:, :2], axis=0), axis=1)
    keep = np.concatenate([[True], seg > 1e-6])
    S = S[keep]
    if len(S) < 2:
        return S, np.zeros(len(S))
    seg = np.linalg.norm(np.diff(S[:, :2], axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    L = s[-1]
    n = max(2, int(math.ceil(L / step)) + 1)
    u = np.linspace(0, L, n)
    R = np.stack([np.interp(u, s, S[:, i]) for i in range(3)], axis=1)
    return R, u


def pieces(S, s, rng, scale):
    """A line split where a hand would lift: at its sharp corners, and along a long run every so often."""
    if len(S) < 3:
        return [(S, s)]
    # The turn over a few pixels either side (not point to point, where Line Art's chains jitter).
    k = 3
    turn = np.zeros(len(S))
    for i in range(k, len(S) - k):
        v1 = S[i, :2] - S[i - k, :2]
        v2 = S[i + k, :2] - S[i, :2]
        c = np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-9)
        turn[i] = math.degrees(math.acos(max(-1.0, min(1.0, c))))
    cuts = []
    i = k
    while i < len(S) - k:
        if turn[i] > 62:
            j = i + int(np.argmax(turn[i:i + 2 * k]))
            cuts.append(j)
            i = j + 2 * k
        else:
            i += 1
    out = []
    starts = [0] + cuts
    ends = cuts + [len(S) - 1]
    for a0, b0 in zip(starts, ends):
        seg, ss = S[a0:b0 + 1], s[a0:b0 + 1] - s[a0]
        # A long run is drawn in strokes of 70 to 220 pixels, each taken up a little before the last left off.
        L = ss[-1]
        at = 0.0
        while L - at > 0:
            length = rng.uniform(70, 220) * scale
            if L - at < length * 1.4:
                length = L - at
            lo, hi = at, at + length
            m = (ss >= lo - 1e-6) & (ss <= hi + 1e-6)
            if m.sum() >= 2:
                out.append((seg[m], ss[m] - ss[m][0]))
            at = hi - rng.uniform(-3, 6) * scale
            if length == L - at or hi >= L:
                break
    return out


def extend(S, px):
    """The line drawn on past each end by px[0] before it and px[1] after it, along its ends' directions."""
    def tip(a, b, n):
        d = a - b
        ln = np.linalg.norm(d[:2])
        if ln < 1e-6 or n <= 0:
            return np.zeros((0, 3))
        d = d / ln
        k = max(1, int(n / 2.5))
        return np.array([a + d * n * (i / k) for i in range(1, k + 1)])

    m = min(len(S) - 1, 4)
    head = tip(S[0], S[m], px[0])[::-1]
    tail = tip(S[-1], S[-1 - m], px[1])
    return np.vstack([head, S, tail])


def draw_line(S, rng, scale, width, passes, heavy):
    """A line (screen points) as one to several pencil passes: [(points, radius px, opacity)]."""
    S, s = resample(S, 2.5 * scale)
    if len(S) < 2 or s[-1] < 4 * scale:
        return []
    out = []
    count = int(rng.integers(passes[0], passes[1] + 1))
    L = s[-1]
    for p in range(count):
        main = p == 0
        # Later passes take up part of it, a little off the first and wavering differently.
        if main:
            lo, hi = 0.0, L
        else:
            lo, hi = rng.uniform(0, 0.25) * L, rng.uniform(0.7, 1.0) * L
        m = (s >= lo) & (s <= hi)
        if m.sum() < 2:
            continue
        P, t = S[m].copy(), s[m] - s[m][0]
        over = rng.uniform(0, 1, 2) ** 1.6 * min(20 * scale, 0.35 * L) * (0.55 if main else 1.0)
        if L < 12 * scale:
            over *= 0.2
        P = extend(P, over)
        P, t = resample(P, 2.0 * scale)
        if len(P) < 2:
            continue
        d = np.gradient(P[:, :2], axis=0)
        n = np.stack([-d[:, 1], d[:, 0]], axis=1)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
        drift = rng.normal(0, 0.6 if main else 2.0) * scale
        sway = (0.7 if main else 1.4) * scale * smooth_noise(rng, t, rng.uniform(30, 70) * scale)
        tilt = rng.normal(0, 0.014 if main else 0.03) * (t - t[-1] / 2)  # (a pass at a slightly different slant)
        P[:, :2] += n * (drift + sway + tilt)[:, None]
        # Pressure: pressed on in a few pixels, steady through the middle, eased off to a trailing end.
        on = np.clip(t / (rng.uniform(4, 10) * scale), 0, 1) ** 0.6
        off = np.clip((t[-1] - t) / (rng.uniform(10, 28) * scale), 0, 1) ** 0.8
        press = 0.25 + 0.75 * on * off
        press *= 1 + 0.18 * smooth_noise(rng, t, 40 * scale)
        w = width * scale * (heavy if main else rng.uniform(0.45, 0.75))
        alpha = rng.uniform(0.80, 0.98) if main else rng.uniform(0.28, 0.55)
        out.append((P, np.maximum(0.15, press * w), np.clip(alpha * (0.75 + 0.25 * press), 0, 1)))
    return out


def sketch(lines, view, rng, scale):
    """Every line Line Art found, drawn by hand: {layer: [(world points, radius m, opacity)]}."""
    drawn = {}
    for layer, strokes in lines.items():
        spec = LAYERS[layer]
        out = drawn.setdefault(layer, [])
        for P in strokes:
            if len(P) < 2:
                continue
            S = view.project(P)
            S, s = resample(S, 1.5 * scale)
            if len(S) < 2:
                continue
            for seg, _ in pieces(S, s, rng, scale):
                # (The longest lines, the big forms, are drawn heavier; a short one in the face, lighter.)
                heavy = 0.7 + 0.3 * min(1.0, (seg.shape[0] * 1.5) / 80)
                for Q, rad, alpha in draw_line(seg, rng, scale, spec['width'], spec['passes'], heavy):
                    out.append((view.unproject(Q), view.meters(rad, Q[:, 2]), alpha))
    return drawn


# ---------------------------------------------------------------- hatching the shadows

class Surfaces:
    """What the camera sees at a pixel: the object, the point, the normal there (smooth), and whether it is in shadow."""

    def __init__(self, scene, view, sun, objects):
        self.scene = scene
        self.view = view
        self.dg = bpy.context.evaluated_depsgraph_get()
        self.L = Vector(sun.matrix_world.to_quaternion() @ Vector((0, 0, 1))).normalized()  # toward the light
        self.meshes = {}
        self.figure = {ob.name for ob in objects if family(ob) not in (None,)}

    def mesh(self, ob):
        if ob.name not in self.meshes:
            ev = ob.evaluated_get(self.dg)
            me = ev.data
            M = ob.matrix_world
            R = M.to_3x3().inverted().transposed()
            V = [M @ v.co for v in me.vertices]
            N = [(R @ v.normal).normalized() for v in me.vertices]
            self.meshes[ob.name] = (me, V, N)
        return self.meshes[ob.name]

    def normal(self, ob, index, point, fallback):
        me, V, N = self.mesh(ob)
        if index < 0 or index >= len(me.polygons):
            return fallback
        poly = me.polygons[index]
        vs = list(poly.vertices)
        w = poly_3d_calc([V[i] for i in vs], point)
        n = Vector((0, 0, 0))
        for wi, i in zip(w, vs):
            n += N[i] * wi
        return n.normalized() if n.length > 1e-6 else fallback

    def sample(self, x, y):
        """(level, object, point, depth) at a pixel: level 0 lit, 1 shaded, 2 deep shade (cast, or turned well away)."""
        o = Vector(self.view.origin)
        d = Vector(self.view.ray(x, y))
        hit, loc, nrm, index, ob, _ = self.scene.ray_cast(self.dg, o, d)
        if not hit:
            return 0, None, None, 0
        depth = (loc - o).length
        cast, *_ = self.scene.ray_cast(self.dg, loc + self.L * 0.003 + nrm * 0.001, self.L, distance=10.0)
        if ob.name == 'backdrop':
            return (2 if cast else 0), ob, loc, depth
        k = family(ob)
        g = ob.get('garment')
        if k == 'occluder' or g in ('hair', 'eye', 'roots', 'glint', 'midnight', 'belt', 'wraps', 'emblem', 'rubber') \
                or ob.name.startswith(('eye', 'hair')):
            # (The dark parts, his hair, the navy and the eyes, are not hatched: it would not show, or spoil them.)
            return 0, ob, loc, depth
        n = self.normal(ob, index, loc, nrm)
        if n.dot(d) > 0:
            n = -n
        c = n.dot(self.L)
        th = SHADE.get(g, SHADE_DEFAULT)
        if k == 'skin':
            # (His skin is hatched lightly and one way only: crossed, a face looks dirty, not shaded.)
            return (1 if cast or c < th else 0), ob, loc, depth
        if cast or c < th - 0.45:
            return 2, ob, loc, depth
        if c < th:
            return 1, ob, loc, depth
        return 0, ob, loc, depth


def hatch(surfaces, view, rng, scale, region):
    """Short parallel strokes over the shadows: one set where it is shaded, a second across it where it is deep.
    `region` (x0, y0, x1, y1) is the part of the frame to search."""
    x0, y0, x1, y1 = region
    out = []
    sets = [
        # (angle, spacing px, the least shade it covers)
        (math.radians(58), 5.4, 1),
        (math.radians(-32), 7.6, 2),
    ]
    step = 1.8 * scale
    for angle0, spacing, least in sets:
        spacing *= scale
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        half = math.hypot(x1 - x0, y1 - y0) / 2
        k = int(half / spacing) + 1
        # The hand's angle drifts as it works down the page, and no two strokes are quite parallel.
        drift = smooth_noise(rng, np.arange(-k, k + 1) * spacing, 160 * scale)
        for j in range(-k, k + 1):
            angle = angle0 + math.radians(4.0 * drift[j + k] + rng.normal(0, 1.6))
            dx, dy = math.cos(angle), math.sin(angle)
            nx, ny = -math.sin(angle0), math.cos(angle0)
            off = j * spacing + rng.uniform(-0.25, 0.25) * spacing
            run = []
            ts = np.arange(-half, half, step)
            for t in ts:
                x = cx + dx * t + nx * off
                y = cy + dy * t + ny * off
                if not (x0 <= x <= x1 and y0 <= y <= y1):
                    if run:
                        out.extend(hatch_run(run, rng, scale, dx, dy, nx, ny))
                        run = []
                    continue
                level, ob, loc, depth = surfaces.sample(x, y)
                inside = level >= least
                if inside and run and (ob is not run[-1][3] or abs(depth - run[-1][2]) > 0.04):
                    out.extend(hatch_run(run, rng, scale, dx, dy, nx, ny))
                    run = []
                if inside:
                    run.append((x, y, depth, ob))
                elif run:
                    out.extend(hatch_run(run, rng, scale, dx, dy, nx, ny))
                    run = []
            if run:
                out.extend(hatch_run(run, rng, scale, dx, dy, nx, ny))
    return out


def hatch_run(run, rng, scale, dx, dy, nx, ny):
    """A run of shade along one hatching line, drawn as short flicks: [(screen points, radius px, opacity)]."""
    if len(run) < 3:
        return []
    S = np.array([(x, y, d) for x, y, d, _ in run])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(S[:, :2], axis=0), axis=1))])
    L = s[-1]
    out = []
    at = rng.uniform(0, 4) * scale
    while at < L - 3 * scale:
        length = min(L - at, rng.uniform(16, 46) * scale)
        lo, hi = at, at + length
        # Each flick a little short of or past the shade's edge, at a slightly different slant.
        lo += rng.uniform(-2, 3) * scale
        hi += rng.uniform(-3, 2) * scale
        if hi - lo > 4 * scale:
            n = max(3, int((hi - lo) / (2.0 * scale)))
            u = np.linspace(lo, hi, n)
            P = np.stack([np.interp(u, s, S[:, i]) for i in range(3)], axis=1)
            t = u - u[0]
            bend = rng.normal(0, 0.9) * scale * (t / t[-1]) ** 2  # (a flick curls a little as it leaves)
            slant = rng.normal(0, 0.03) * (t - t[-1] / 2)
            P[:, 0] += nx * (bend + slant)
            P[:, 1] += ny * (bend + slant)
            press = np.clip(t / (3 * scale), 0, 1) ** 0.5 * np.clip((t[-1] - t) / ((t[-1]) * 0.6 + 1e-6), 0, 1) ** 0.7
            press = 0.2 + 0.8 * press
            light = 0.85 if family(run[0][3]) == 'skin' else 1.0
            out.append((P, press * LAYERS['hatching']['width'] * scale * rng.uniform(0.8, 1.15),
                        light * rng.uniform(0.45, 0.8)))
        at = hi + rng.uniform(0.5, 4) * scale
    return out


def figure_region(view, objects, pad=12):
    """The part of the frame his figure and the floor under him cover, in pixels."""
    pts = []
    for ob in objects:
        if family(ob) is None:
            continue
        for c in ob.bound_box:
            pts.append(ob.matrix_world @ Vector(c))
    S = view.project(np.array(pts))
    x0, y0 = S[:, 0].min() - pad, S[:, 1].min() - pad
    x1, y1 = S[:, 0].max() + pad, S[:, 1].max() + pad
    # The floor round his feet, where his shadow falls.
    x0, x1 = x0 - 0.25 * (x1 - x0), x1 + 0.25 * (x1 - x0)
    y0 -= 0.03 * (y1 - y0)
    return max(0, x0), max(0, y0), min(view.W, x1), min(view.H, y1)


# ---------------------------------------------------------------- the drawing itself

def graphite_texture(size=256):
    """The grain a soft pencil leaves on toothy paper: white, its alpha broken up along and across the stroke."""
    rng = np.random.default_rng(3)
    w, h = size, size // 4
    a = rng.random((h, w))
    # Streaks along the stroke (the paper's tooth catching the lead), softened a little across.
    a = (a + np.roll(a, 1, axis=1) + np.roll(a, -1, axis=1) + np.roll(a, 2, axis=1)) / 4
    a = (a + np.roll(a, 1, axis=0)) / 2
    v = np.linspace(-1, 1, h)[:, None]
    edge = np.clip((1 - np.abs(v)) * 2.2, 0, 1)
    alpha = np.clip((a - 0.28) * 2.4, 0, 1) * edge
    alpha = np.clip(alpha * 1.1 + 0.15 * edge, 0, 1)
    img = bpy.data.images.new('graphite', w, h, alpha=True)
    px = np.ones((h, w, 4), np.float32)
    px[..., 3] = alpha
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def build_drawing(scene, drawn, name='pencil sketch', mono=False, layers=None, textured=True):
    """A Grease Pencil object holding the strokes, a layer and a material each, the strokes in front of him (`layers`
    as LAYERS, bottom to top; clean ink rather than graphite where not `textured`)."""
    gp = grease_pencils().new(name)
    gp.stroke_depth_order = '2D'
    ob = bpy.data.objects.new(name, gp)
    scene.collection.objects.link(ob)
    ob.show_in_front = True
    grain = graphite_texture() if textured else None
    for i, (layer, spec) in enumerate((layers or LAYERS).items()):
        mat = bpy.data.materials.new(f'pencil {layer}')
        bpy.data.materials.create_gpencil_data(mat)
        g = mat.grease_pencil
        g.show_stroke, g.show_fill = True, False
        g.mode = 'LINE'
        if textured:
            g.stroke_style = 'TEXTURE'
            g.stroke_image = grain
            g.mix_stroke_factor = 1.0
        g.color = (*(MONO[layer] if mono else spec['color']), 1.0)
        gp.materials.append(mat)
        lay = gp.layers.new(layer)
        if spec.get('blend'):
            lay.blend_mode = spec['blend']
        frame = lay.frames.new(scene.frame_current)
        strokes = drawn.get(layer, [])
        if not strokes:
            continue
        d = frame.drawing
        d.add_strokes([len(P) for P, _, _ in strokes])
        P = np.concatenate([p for p, _, _ in strokes]).astype(np.float32)
        R = np.concatenate([r for _, r, _ in strokes]).astype(np.float32)
        A = np.concatenate([np.broadcast_to(a, len(p)) for p, _, a in strokes]).astype(np.float32)
        for nm, kind, dom in (('radius', 'FLOAT', 'POINT'), ('opacity', 'FLOAT', 'POINT'), ('material_index', 'INT', 'CURVE')):
            if nm not in d.attributes:
                d.attributes.new(nm, kind, dom)
        d.attributes['position'].data.foreach_set('vector', P.ravel())
        d.attributes['radius'].data.foreach_set('value', R)
        d.attributes['opacity'].data.foreach_set('value', A)
        d.attributes['material_index'].data.foreach_set('value', np.full(len(strokes), i, np.int32))
        d.tag_positions_changed()
    return ob


def draw(scene, objects, cam, sun, width, height, seed=7, hatching=True, mono=False):
    """His figure drawn in Grease Pencil, for the camera `cam` at width×height (`mono`: in graphite alone); returns
    the drawing's object."""
    view = View(cam, width, height)
    scale = height / 1080
    rng = np.random.default_rng(seed)
    figure = [ob for ob in objects if ob.type == 'MESH']
    lines = trace_lines(scene, figure)
    drawn = sketch(lines, view, rng, scale)
    if hatching:
        surfaces = Surfaces(scene, view, sun, figure)
        region = figure_region(view, figure)
        flicks = hatch(surfaces, view, rng, scale, region)
        drawn['hatching'] = [(view.unproject(P), view.meters(r, P[:, 2]), a) for P, r, a in flicks]
    print('pencil:', ', '.join(f'{k} {len(v)}' for k, v in drawn.items()), 'strokes')
    return build_drawing(scene, drawn, mono=mono)


def main():
    import render
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('--file', default='posed.blend')
    ap.add_argument('--view', default='hero', choices=list(render.VIEWS))
    ap.add_argument('--size', type=int, default=1080)
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--mono', action='store_true')
    ap.add_argument('--out', default='pencil.blend')
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.open_mainfile(filepath=os.path.join(a.work, a.file))
    render.stage('pencil', a.view, a.size, a.seed, mono=a.mono)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.work, a.out))
    print('pencil: saved', a.out)


if __name__ == '__main__':
    main()
