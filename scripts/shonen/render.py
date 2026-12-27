"""
Beauty renders of the shonen figure, as he would be shown off: lit in a studio against a dark backdrop, in one of
four looks.

    python render.py <work dir> [--file head.blend] [--look toon|soft|pencil|manga] [--view hero|front|side|back|face]
                                [--size 1080] [--samples 48] [--seed 7] [--mono] [--eyes bright|sharp|calm|...]
                                [--save name.blend] [--out name.png]

`toon` is the anime look he is made for: flat light and shadow in two tones with a soft edge, a rim of light, dark
ink lines round him (an inverted hull: a shell of him pushed out a little, its insides showing). `soft` is a gentle
studio look in Eevee's full shading, for judging the form. `pencil` is a sketch of him in Grease Pencil on paper:
loose graphite lines gone over more than once, a wash of color, the shadows hatched (pencil.py); `--seed` draws it
differently, `--mono` draws it in black and white, and `--save` keeps the scene with the drawing in it, its strokes
there to redraw by hand. `manga` is a black-and-white panel inked in Grease Pencil: solid blacks, screentone and
white scratched lines (manga.py), which Model XX (model_xx.py) is made for. `--eyes` gives him one of the eye shapes portrait.py draws (EYES); the default is `cold` for Angst and `bright` otherwise.

The objects are dressed by name: body (skin), eyeL/eyeR (a painted iris), lash*/brow* (ink), teeth, tongue, hair, and
garments by their 'garment' property (gi, pants, belt, wraps and boot materials).
"""

import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402

import blend  # noqa: E402

# His colors (linear): warm skin, black hair with a blue cast, amber eyes, an orange gi, a navy sash.
PALETTE = {
    'skin': ((1, 0.65, 0.43), (0.74, 0.312, 0.1978)),
    'hair': ((0.026, 0.036, 0.089), (0.0052, 0.0068, 0.0205)),
    'roots': ((0.014, 0.018, 0.046), (0.0046, 0.0054, 0.0189)),
    'glint': ((0.1, 0.157, 0.308), (0.03, 0.0534, 0.1571)),
    'gold': ((1, 0.55, 0.085), (0.58, 0.198, 0.0289)),
    'light': ((1, 0.89, 0.68), (1, 0.89, 0.68)),
    'umber': ((0.5, 0.193, 0.125), (0.305, 0.0772, 0.0612)),
    'ink': ((0.008, 0.005, 0.014), (0.008, 0.005, 0.014)),
    'teeth': ((0.92, 0.9, 0.86), (0.598, 0.558, 0.5762)),
    'tongue': ((0.62, 0.22, 0.22), (0.3472, 0.099, 0.121)),
    'gi': ((1, 0.218, 0.018), (0.67, 0.0894, 0.009)),
    'pants': ((1, 0.218, 0.018), (0.67, 0.0894, 0.009)),
    'belt': ((0.029, 0.078, 0.307), (0.0087, 0.0218, 0.1351)),
    'midnight': ((0.026, 0.058, 0.213), (0.0078, 0.0162, 0.0852)),
    'edge': ((0.055, 0.115, 0.36), (0.0165, 0.0357, 0.1368)),
    'ivory': ((1, 0.92, 0.72), (0.59, 0.4784, 0.4248)),
    'selvedge': ((0.56, 0.064, 0.011), (0.3416, 0.0294, 0.0053)),
    'emblem': ((0.014, 0.024, 0.081), (0.0062, 0.0101, 0.0365)),
    'rubber': ((0.074, 0.051, 0.076), (0.0229, 0.0153, 0.0319)),
    'wraps': ((0.027, 0.075, 0.28), (0.01, 0.024, 0.1232)),
}
IRIS = ((1.0, 0.58, 0.052), (0.14, 0.028, 0.008))


def sock(sockets, name, kind='RGBA'):
    """A Mix node's socket of the given type (it has one of each name per type)."""
    return next(x for x in sockets if x.name == name and x.type == kind)


def node_tree(mat):
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    return nt, out


def toon_material(name, lit, shade, rim=0.35, gloss=0.0, threshold=0.42, soft=0.04, color_node=None):
    """Two tones, light and shadow, split where the light falls off (shadows cast included), with a rim of light."""
    mat = bpy.data.materials.new(name)
    nt, out = node_tree(mat)
    N = nt.nodes
    L = nt.links
    diff = N.new('ShaderNodeBsdfDiffuse')
    diff.inputs['Color'].default_value = (1, 1, 1, 1)
    to_rgb = N.new('ShaderNodeShaderToRGB')
    L.new(diff.outputs[0], to_rgb.inputs[0])
    bw = N.new('ShaderNodeRGBToBW')
    L.new(to_rgb.outputs['Color'], bw.inputs[0])
    ramp = N.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'LINEAR'
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = threshold - soft, (0, 0, 0, 1)
    e[1].position, e[1].color = threshold + soft, (1, 1, 1, 1)
    L.new(bw.outputs[0], ramp.inputs['Fac'])
    mix = N.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    L.new(ramp.outputs['Color'], sock(mix.inputs, 'Factor', 'VALUE'))
    if color_node is None:
        sock(mix.inputs, 'A').default_value = (*shade, 1)
        sock(mix.inputs, 'B').default_value = (*lit, 1)
    else:
        lit_out, shade_out = color_node(nt)
        L.new(shade_out, sock(mix.inputs, 'A'))
        L.new(lit_out, sock(mix.inputs, 'B'))
    color = sock(mix.outputs, 'Result')
    if rim:
        # A rim of light round the edges facing away (fresnel), only where it is lit from behind.
        lw = N.new('ShaderNodeLayerWeight')
        lw.inputs['Blend'].default_value = 0.30
        rr = N.new('ShaderNodeValToRGB')
        rr.color_ramp.elements[0].position = 0.55
        rr.color_ramp.elements[1].position = 0.62
        L.new(lw.outputs['Facing'], rr.inputs['Fac'])
        add = N.new('ShaderNodeMix')
        add.data_type = 'RGBA'
        add.blend_type = 'ADD'
        L.new(rr.outputs['Color'], sock(add.inputs, 'Factor', 'VALUE'))
        L.new(color, sock(add.inputs, 'A'))
        sock(add.inputs, 'B').default_value = (0.55 * rim, 0.62 * rim, 0.85 * rim, 1)
        color = sock(add.outputs, 'Result')
    if gloss:
        g = N.new('ShaderNodeBsdfGlossy')
        g.inputs['Roughness'].default_value = 0.18
        g2 = N.new('ShaderNodeShaderToRGB')
        L.new(g.outputs[0], g2.inputs[0])
        gb = N.new('ShaderNodeRGBToBW')
        L.new(g2.outputs['Color'], gb.inputs[0])
        gr = N.new('ShaderNodeValToRGB')
        gr.color_ramp.elements[0].position = 0.80
        gr.color_ramp.elements[1].position = 0.84
        L.new(gb.outputs[0], gr.inputs['Fac'])
        add = N.new('ShaderNodeMix')
        add.data_type = 'RGBA'
        add.blend_type = 'ADD'
        L.new(gr.outputs['Color'], sock(add.inputs, 'Factor', 'VALUE'))
        L.new(color, sock(add.inputs, 'A'))
        sock(add.inputs, 'B').default_value = (gloss, gloss, gloss * 1.1, 1)
        color = sock(add.outputs, 'Result')
    em = N.new('ShaderNodeEmission')
    L.new(color, em.inputs['Color'])
    L.new(em.outputs[0], out.inputs['Surface'])
    return mat


def soft_material(name, lit, shade, rough=0.5, sss=0.0, sheen=0.0, color_node=None):
    mat = bpy.data.materials.new(name)
    nt, out = node_tree(mat)
    p = nt.nodes.new('ShaderNodeBsdfPrincipled')
    if color_node is None:
        p.inputs['Base Color'].default_value = (*lit, 1)
    else:
        lit_out, _shade = color_node(nt)
        nt.links.new(lit_out, p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough
    if sss:
        p.inputs['Subsurface Weight'].default_value = sss
        p.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.2)
        p.inputs['Subsurface Scale'].default_value = 0.01
    if sheen:
        p.inputs['Sheen Weight'].default_value = sheen
    nt.links.new(p.outputs[0], out.inputs['Surface'])
    return mat


def iris_nodes(nt, flip=False):
    """The eye's colors by its UV (a disc seen from the front): sclera, a dark ring, the iris, the pupil, a highlight."""
    N, L = nt.nodes, nt.links
    tc = N.new('ShaderNodeTexCoord')
    sep = N.new('ShaderNodeSeparateXYZ')
    L.new(tc.outputs['UV'], sep.inputs[0])

    def math_node(op, a, b=None):
        m = N.new('ShaderNodeMath')
        m.operation = op
        for i, v in enumerate([a, b]):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                L.new(v, m.inputs[i])
        return m.outputs[0]

    du = math_node('SUBTRACT', sep.outputs['X'], 0.5)
    dv = math_node('SUBTRACT', sep.outputs['Y'], 0.5)
    if flip:
        dv = math_node('MULTIPLY', dv, -1)
    # (Measured a little short up and down, so the iris is an upright oval, as anime draws it.)
    dvs = math_node('MULTIPLY', dv, 0.86)
    r = math_node('SQRT', math_node('ADD', math_node('MULTIPLY', du, du), math_node('MULTIPLY', dvs, dvs)))
    # Iris color: from dark at the top (the lid's shadow) to bright below, a darker ring at its edge.
    up = math_node('MULTIPLY', math_node('ADD', dv, 0.34), 1.47)  # 0 at the iris's bottom .. 1 at its top
    grad = N.new('ShaderNodeValToRGB')
    g = grad.color_ramp.elements
    g[0].position, g[0].color = 0.15, (*IRIS[0], 1)
    g[1].position, g[1].color = 0.85, (*IRIS[1], 1)
    L.new(up, grad.inputs['Fac'])
    ring = N.new('ShaderNodeValToRGB')
    ring.color_ramp.interpolation = 'CONSTANT'
    rg = ring.color_ramp.elements
    rg[0].position, rg[0].color = 0.0, (0.0, 0.0, 0.0, 1)        # pupil
    rg[1].position, rg[1].color = 0.133, (1.0, 1.0, 1.0, 1)      # iris
    ring.color_ramp.elements.new(0.292).color = (0.25, 0.25, 0.25, 1)  # the iris's dark edge
    ring.color_ramp.elements.new(0.325).color = (2.0, 2.0, 2.0, 1)  # sclera marker
    L.new(r, ring.inputs['Fac'])
    sep_ring = N.new('ShaderNodeSeparateColor')
    L.new(ring.outputs['Color'], sep_ring.inputs[0])
    # (red channel: 0 pupil, 0.25 edge, 1 iris, 2 sclera)
    level = sep_ring.outputs[0]
    iris_col = N.new('ShaderNodeMix')
    iris_col.data_type = 'RGBA'
    L.new(math_node('MINIMUM', level, 1.0), sock(iris_col.inputs, 'Factor', 'VALUE'))
    sock(iris_col.inputs, 'A').default_value = (0.01, 0.005, 0.005, 1)
    L.new(grad.outputs['Color'], sock(iris_col.inputs, 'B'))
    sclera = N.new('ShaderNodeMix')
    sclera.data_type = 'RGBA'
    L.new(math_node('GREATER_THAN', level, 1.5), sock(sclera.inputs, 'Factor', 'VALUE'))
    L.new(sock(iris_col.outputs, 'Result'), sock(sclera.inputs, 'A'))
    sock(sclera.inputs, 'B').default_value = (0.92, 0.92, 0.95, 1)
    # Two highlights, high on the side the key light comes from.
    def spot(cu, cv, size):
        a = math_node('SUBTRACT', sep.outputs['X'], cu)
        b = math_node('SUBTRACT', sep.outputs['Y'], cv)
        d = math_node('SQRT', math_node('ADD', math_node('MULTIPLY', a, a), math_node('MULTIPLY', b, b)))
        return math_node('LESS_THAN', d, size)
    hl = math_node('MAXIMUM', spot(0.60, 0.63, 0.060), spot(0.43, 0.42, 0.026))
    out = N.new('ShaderNodeMix')
    out.data_type = 'RGBA'
    L.new(hl, sock(out.inputs, 'Factor', 'VALUE'))
    L.new(sock(sclera.outputs, 'Result'), sock(out.inputs, 'A'))
    sock(out.inputs, 'B').default_value = (1.4, 1.4, 1.4, 1)
    shade = N.new('ShaderNodeMix')
    shade.data_type = 'RGBA'
    shade.blend_type = 'MULTIPLY'
    sock(shade.inputs, 'Factor', 'VALUE').default_value = 1.0
    L.new(sock(out.outputs, 'Result'), sock(shade.inputs, 'A'))
    sock(shade.inputs, 'B').default_value = (0.75, 0.75, 0.85, 1)
    return sock(out.outputs, 'Result'), sock(shade.outputs, 'Result')


def outline_material():
    mat = bpy.data.materials.new('outline')
    nt, out = node_tree(mat)
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.012, 0.008, 0.010, 1)
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    mat.use_backface_culling = True
    return mat


def dress(look, aspect=0.8, mono=False):
    """Each object its material, by its name or its 'garment' property."""
    mats = {}

    def get(key, **kw):
        if key not in mats:
            lit, shade = PALETTE[key]
            if look == 'pencil':
                import pencil
                th = 0.36 if key in ('gi', 'pants') else 0.30
                mats[key] = pencil.wash_material(key, lit, shade, threshold=th, aspect=aspect, mono=mono,
                                                 skin=key == 'skin')
            elif look == 'toon':
                mats[key] = toon_material(key, lit, shade, **{k: v for k, v in kw.items() if k in ('rim', 'gloss', 'threshold')})
            else:
                mats[key] = soft_material(key, lit, shade, **{k: v for k, v in kw.items() if k in ('rough', 'sss', 'sheen')})
        return mats[key]

    def paint(nt):
        return iris_nodes(nt, flip='hair glints' in bpy.data.objects)

    if look == 'pencil':
        import pencil
        eye = pencil.wash_material('eye', (1, 1, 1), (1, 1, 1), threshold=0.2, aspect=aspect, color_node=paint,
                                   mono=mono)
    elif look == 'toon':
        eye = toon_material('eye', (1, 1, 1), (1, 1, 1), rim=0, threshold=0.2, color_node=paint)
    else:
        eye = soft_material('eye', (1, 1, 1), (1, 1, 1), rough=0.08, color_node=paint)
    out = {}
    for ob in bpy.data.objects:
        if ob.type != 'MESH' or ob.name == 'backdrop':
            continue
        n = ob.name
        g = ob.get('garment')
        if n == 'body' or n.startswith('body.'):
            m = get('skin', sss=0.2, rough=0.45)
        elif n.startswith('eye'):
            m = eye
        elif n.startswith('lash') or n.startswith('brow'):
            m = get('ink', rim=0)
        elif n.startswith('teeth'):
            m = get('teeth', rim=0)
        elif n == 'tongue':
            m = get('tongue', rim=0)
        elif n.startswith('hair') and g not in ('glint', 'roots'):
            m = get('hair', rim=0.14, rough=0.35, sheen=0.3)
        elif g in PALETTE:
            # (Cloth takes no more than a faint rim: on a dark gi a bright one lights every fold's edge, as if it shone.)
            m = get(g, rim=0.05, rough=0.8, sheen=0.6)
        else:
            continue
        ob.data.materials.clear()
        ob.data.materials.append(m)
        flat = look in ('toon', 'pencil')
        if flat and not n.startswith('hair') and g in (None, 'skin', 'ink', 'umber', 'light', 'eye'):
            # Anime skin is not shadowed by its own features (no nose's shadow across the cheek, no speckle where
            # the skin shades itself): the cel ramp over its normals shades it. Hair and clothes still cast theirs.
            ob.visible_shadow = False
        out[n] = ob
    return out


def ink(objects, width=0.0011):
    """Dark lines round him: each object's shell, pushed out `width` and turned inside out, only its inside drawn."""
    mat = outline_material()
    for name, ob in objects.items():
        if name.startswith(('eye', 'lash', 'brow', 'teeth', 'tongue')):
            continue
        if ob.get('garment') in ('ink', 'umber', 'light', 'glint', 'gold', 'edge', 'ivory', 'emblem', 'selvedge'):
            continue
        w = width * (0.8 if name == 'hair' else 1.0)
        ob.data.materials.append(mat)
        sol = ob.modifiers.new('ink', 'SOLIDIFY')
        sol.thickness = -w
        sol.offset = -1.0
        sol.use_flip_normals = True
        sol.use_rim = False
        sol.material_offset = len(ob.data.materials) - 1
        sol.use_quality_normals = True


def studio(look, aspect=0.8):
    """A curved backdrop, dark navy fading lighter to the floor, a key, a fill and two rims (for the pencil, a sheet
    of paper, and the key alone)."""
    scene = bpy.context.scene
    # The backdrop: a floor that sweeps up behind him.
    import bmesh
    me = bpy.data.meshes.new('backdrop')
    bm = bmesh.new()
    rows = []
    for i in range(40):
        t = i / 39
        # Along the sweep: the floor from 3 m in front to 2.5 m behind, then curving up to 6 m high.
        # (Blender's -y is in front of him.)
        if t < 0.5:
            y, z = -3.0 + t / 0.5 * 5.5, 0.0
        else:
            a = (t - 0.5) / 0.5 * (math.pi / 2)
            y, z = 2.5 + math.sin(a) * 2.0, (1 - math.cos(a)) * 2.0 + (8.0 if i == 39 else 0.0)
        rows.append([bm.verts.new((x, y, z - 0.0076)) for x in (-8.0, 8.0)])  # (the floor under his soles)
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0]))
    bm.to_mesh(me)
    bd = bpy.data.objects.new('backdrop', me)
    scene.collection.objects.link(bd)
    for p in me.polygons:
        p.use_smooth = True
    mat = bpy.data.materials.new('backdrop')
    nt, out = node_tree(mat)
    N, L = nt.nodes, nt.links
    if look == 'pencil':
        import pencil
        mat = pencil.paper_material(aspect)
    elif look == 'toon':
        diff = N.new('ShaderNodeBsdfDiffuse')
        to_rgb = N.new('ShaderNodeShaderToRGB')
        L.new(diff.outputs[0], to_rgb.inputs[0])
        bw = N.new('ShaderNodeRGBToBW')
        L.new(to_rgb.outputs[0], bw.inputs[0])
        r = N.new('ShaderNodeValToRGB')
        r.color_ramp.elements[0].position = 0.05
        r.color_ramp.elements[0].color = (0.55, 0.62, 0.80, 1)
        r.color_ramp.elements[1].position = 0.45
        L.new(bw.outputs[0], r.inputs['Fac'])
        tc = N.new('ShaderNodeTexCoord')
        sep = N.new('ShaderNodeSeparateXYZ')
        L.new(tc.outputs['Object'], sep.inputs[0])
        g = N.new('ShaderNodeMapRange')
        L.new(sep.outputs['Z'], g.inputs['Value'])
        g.inputs['From Min'].default_value = 0.0
        g.inputs['From Max'].default_value = 3.0
        gr = N.new('ShaderNodeValToRGB')
        gr.color_ramp.elements[0].color = (0.060, 0.085, 0.14, 1)
        gr.color_ramp.elements[1].color = (0.010, 0.016, 0.034, 1)
        L.new(g.outputs[0], gr.inputs['Fac'])
        mul = N.new('ShaderNodeMix')
        mul.data_type = 'RGBA'
        mul.blend_type = 'MULTIPLY'
        sock(mul.inputs, 'Factor', 'VALUE').default_value = 1.0
        L.new(gr.outputs['Color'], sock(mul.inputs, 'A'))
        L.new(r.outputs['Color'], sock(mul.inputs, 'B'))
        em = N.new('ShaderNodeEmission')
        L.new(sock(mul.outputs, 'Result'), em.inputs['Color'])
        L.new(em.outputs[0], out.inputs['Surface'])
    else:
        p = N.new('ShaderNodeBsdfPrincipled')
        tc = N.new('ShaderNodeTexCoord')
        sep = N.new('ShaderNodeSeparateXYZ')
        L.new(tc.outputs['Object'], sep.inputs[0])
        g = N.new('ShaderNodeMapRange')
        L.new(sep.outputs['Z'], g.inputs['Value'])
        g.inputs['From Max'].default_value = 3.0
        gr = N.new('ShaderNodeValToRGB')
        gr.color_ramp.elements[0].color = (0.20, 0.25, 0.34, 1)
        gr.color_ramp.elements[1].color = (0.02, 0.03, 0.06, 1)
        L.new(g.outputs[0], gr.inputs['Fac'])
        L.new(gr.outputs['Color'], p.inputs['Base Color'])
        p.inputs['Roughness'].default_value = 0.9
        L.new(p.outputs[0], out.inputs['Surface'])
    me.materials.append(mat)

    def light(name, kind, energy, color, rot=None, loc=None, size=None, spot=None):
        ld = bpy.data.lights.new(name, kind)
        ld.energy = energy
        ld.color = color
        if size is not None:
            if kind == 'SUN':
                ld.angle = size
            else:
                ld.shadow_soft_size = size
        if spot is not None:
            ld.spot_size = spot
            ld.spot_blend = 0.6
        ob = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(ob)
        if loc is not None:
            ob.location = loc
        if rot is not None:
            ob.rotation_euler = rot
        return ob

    def aim(ob, target):
        d = Vector(target) - ob.location
        ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

    # (Blender's frame: x his left, -y in front of him, z up.)
    flat = look in ('toon', 'pencil')
    key = light('key', 'SUN', 4.2 if flat else 3.4, (1.0, 0.95, 0.88), size=math.radians(1 if flat else 8))
    key.rotation_euler = (math.radians(50), 0, math.radians(-35))
    if look == 'pencil':
        pass
    elif look == 'toon':
        # Under a sun the cel ramp alone shades him; the world only lifts the shadows a touch.
        rim1 = light('rim', 'SPOT', 900, (0.55, 0.70, 1.0), loc=(1.6, 2.2, 2.4), size=0.3, spot=math.radians(40))
        aim(rim1, (0, 0, 1.0))
    else:
        fill = light('fill', 'AREA', 260, (0.75, 0.82, 1.0), loc=(-2.6, -2.2, 1.6), size=2.0)
        aim(fill, (0, 0, 1.0))
        rim1 = light('rim', 'AREA', 520, (0.6, 0.75, 1.0), loc=(1.8, 2.0, 2.2), size=1.0)
        aim(rim1, (0, 0, 1.2))
        rim2 = light('rim2', 'AREA', 380, (1.0, 0.65, 0.45), loc=(-1.9, 1.6, 1.8), size=1.0)
        aim(rim2, (0, 0, 1.2))
    world = scene.world or bpy.data.worlds.new('World')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (0.012, 0.018, 0.035, 1)
    bg.inputs['Strength'].default_value = 1.0 if look == 'soft' else 0.0


VIEWS = {
    # (camera azimuth from his front toward his left, elevation, framing center height, framing height, lens mm)
    'hero': (28, 2, 0.86, 1.95, 70),
    'front': (0, 0, 0.86, 1.95, 70),
    'side': (90, 0, 0.86, 1.95, 70),
    'back': (180, 0, 0.86, 1.95, 70),
    'face': (22, 2, 1.56, 0.34, 100),
    # The face from below, turned away and looking up (Model XX's portrait).
    'upturned': (46, -21, 1.56, 0.37, 100),
    'bust': (25, 2, 1.40, 0.75, 85),
    # The head alone, all round (to judge the hair's silhouette).
    'head-front': (0, 4, 1.58, 0.44, 100),
    'head-side': (90, 4, 1.58, 0.44, 100),
    'head-back': (160, 8, 1.58, 0.44, 100),
    'head-top': (30, 40, 1.58, 0.44, 100),
    # The hips and legs, close (to judge the pants and the belt).
    'legs': (28, 4, 0.70, 0.95, 85),
    'legs-front': (0, 4, 0.70, 0.95, 85),
    # The belt's knot and its tails, close.
    'belt': (12, 6, 0.90, 0.40, 100),
    # His left hand as he stands at rest (from his left and from the front), and his feet.
    'hand': (60, 6, 0.78, 0.26, 100, 0.29),
    'hand-front': (0, 4, 0.78, 0.26, 100, 0.29),
    'hand-back': (160, 6, 0.78, 0.26, 100, 0.29),
    'feet': (30, 14, 0.07, 0.32, 100, 0.10, 0.05),
    'feet-side': (90, 6, 0.08, 0.34, 100, 0.10, 0.05),
    'palm': (-50, 6, 0.78, 0.26, 100, 0.29),
    'feet-inner': (-90, 6, 0.08, 0.34, 100, 0.10, 0.05),
    'feet-top': (10, 62, 0.04, 0.34, 100, 0.10, 0.05),
}


# Where his eyes are as he stands (the head's views are framed round them).
EYE_HEIGHT = 1.547


def eye_height():
    """How high the figure's eyes are in this scene (hers lower than his), or his where there are none."""
    eyes = [ob for ob in bpy.data.objects if ob.type == 'MESH' and ob.name.startswith('eyeL')]
    if not eyes:
        return EYE_HEIGHT
    return sum((eyes[0].matrix_world @ Vector(c)).z for c in eyes[0].bound_box) / 8


def camera(view, size):
    scene = bpy.context.scene
    az, el, cy, h, lens, *rest = VIEWS[view]
    # The head's views follow the eyes, so a shorter figure's face is framed as his is.
    if view in ('face', 'bust', 'upturned') or view.startswith('head'):
        cy += eye_height() - EYE_HEIGHT
    cx = rest[0] if rest else 0.0
    cz = rest[1] if len(rest) > 1 else 0.0  # (his frame's z: toward his front)
    cam_data = bpy.data.cameras.new('beauty')
    cam_data.lens = lens
    cam_data.sensor_fit = 'VERTICAL'
    cam_data.sensor_height = 24.0
    # Far enough that `h` meters fill the frame's height.
    dist = h / (24.0 / lens)
    cam = bpy.data.objects.new('beauty', cam_data)
    scene.collection.objects.link(cam)
    a, e = math.radians(az), math.radians(el)
    target = Vector((cx, -cz, cy))
    cam.location = target + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam_data.clip_end = 100
    scene.camera = cam
    scene.render.resolution_x = int(size * 0.8) if view not in ('face', 'upturned') and not view.startswith(('head', 'hand', 'feet')) else size
    scene.render.resolution_y = size


def turn_studio(azimuth):
    """The backdrop and the lights turned round him with the camera, so that every view is lit and set as the front is
    (a view from behind shows his back against the backdrop, the key over the camera's shoulder)."""
    from mathutils import Matrix
    turn = Matrix.Rotation(math.radians(azimuth), 4, 'Z')
    # (Their matrices brought up to date first: a light just placed still has the one it was made with, and turning
    # that would undo its aim.)
    bpy.context.view_layer.update()
    for ob in bpy.data.objects:
        if ob.type == 'LIGHT' or ob.name == 'backdrop':
            ob.matrix_world = turn @ ob.matrix_world


def stage(look, view, size, seed=7, mono=False, eyes=None, page='black'):
    """The open scene set for a beauty render: dressed, lit, framed (and, for the pencil, drawn: in black and white
    if `mono`), with his eyes in the shape `eyes` (one of portrait.EYES), the other shapes taken away."""
    from portrait import EYES, eye_style
    if eyes is None:
        eyes = 'cold' if 'eyeL cold' in bpy.data.objects else 'bright'
    if eyes not in EYES:
        raise SystemExit(f'render: no eye shape {eyes!r} (there are {", ".join(EYES)})')
    for ob in list(bpy.data.objects):
        if ob.type in ('CAMERA', 'LIGHT') or eye_style(ob.name) not in (None, eyes):
            bpy.data.objects.remove(ob)
    camera(view, size)
    scene = bpy.context.scene
    aspect = scene.render.resolution_x / scene.render.resolution_y
    if look == 'manga':
        import manga
        # (The screen a little finer for a whole figure than for a face.)
        objects = manga.dress(aspect, 190 if VIEWS[view][3] < 0.8 else 300)
        manga.lay_page(page)
        turn_studio(VIEWS[view][0])
        bpy.context.view_layer.update()
        manga.draw(scene, list(objects.values()), scene.camera, bpy.data.objects['key'], scene.render.resolution_x,
                   scene.render.resolution_y, seed=seed, page=page)
        return
    objects = dress(look, aspect, mono)
    if look == 'toon':
        ink(objects, width=0.0011 if view == 'face' or view.startswith('head') else 0.0016)
    studio(look, aspect)
    turn_studio(VIEWS[view][0])
    if look == 'pencil':
        import pencil
        bpy.context.view_layer.update()
        pencil.draw(scene, list(objects.values()) + [bpy.data.objects['backdrop']], scene.camera,
                    bpy.data.objects['key'], scene.render.resolution_x, scene.render.resolution_y, seed=seed, mono=mono)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('--file', default='head.blend')
    ap.add_argument('--look', default='toon', choices=['toon', 'soft', 'pencil', 'manga'])
    ap.add_argument('--view', default='hero', choices=list(VIEWS))
    ap.add_argument('--size', type=int, default=1080)
    ap.add_argument('--samples', type=int, default=48)
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--mono', action='store_true')
    ap.add_argument('--eyes')
    ap.add_argument('--page', default='black', choices=['black', 'white'], help='the page under --look manga')
    ap.add_argument('--save')
    ap.add_argument('--out')
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.open_mainfile(filepath=os.path.join(a.work, a.file))
    stage(a.look, a.view, a.size, a.seed, a.mono, a.eyes, a.page)
    scene = bpy.context.scene
    engines = scene.render.bl_rna.properties['engine'].enum_items.keys()
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else 'BLENDER_EEVEE_NEXT'  # (its name varies by version)
    ee = scene.eevee
    ee.taa_render_samples = a.samples
    if hasattr(ee, 'use_shadows'):
        ee.use_shadows = True
    if hasattr(ee, 'shadow_resolution_scale'):
        ee.shadow_resolution_scale = 1.0
    scene.render.film_transparent = False
    flat = a.look != 'soft'
    scene.view_settings.view_transform = 'Standard' if flat else 'AgX'
    scene.view_settings.look = 'None' if flat else 'AgX - Medium High Contrast'
    if a.save:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.work, a.save))
    scene.render.filepath = os.path.join(a.work, a.out or f'beauty-{a.look}{"-mono" if a.mono else ""}-{a.view}.png')
    bpy.ops.render.render(write_still=True)
    print('render:', scene.render.filepath)


if __name__ == '__main__':
    main()
