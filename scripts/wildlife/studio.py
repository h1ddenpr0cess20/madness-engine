"""Looks at the creatures: Blender materials, a softly lit studio, and a camera.

    python scripts/wildlife/studio.py <creature> <pose> <out.png> [azimuth] [height] [close] [size] [samples]
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.use_denoising = True
    s.cycles.transparent_max_bounces = 24
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    return s


def image(name, a, data=False):
    """A Blender image from uint8 rows, the top first."""
    a = np.dstack([a, np.full(a.shape[:2], 255, np.uint8)]) if a.shape[2] == 3 else a
    im = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=True, is_data=data)
    im.alpha_mode = 'CHANNEL_PACKED'
    im.pixels.foreach_set((a[::-1].astype(np.float32) / 255).ravel())
    im.update()
    im.pack()
    return im


def material(name, color=None, normal=None, rough=0.6, coat=0.0, sheen=0.0, spec=0.5, through=0.0, metal=0.0, film=0.0, bump=1.0):
    """A material tinted by its points' colors, times the picture `color` (whose alpha cuts it out)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.03
    b.inputs['Sheen Weight'].default_value = sheen
    b.inputs['Sheen Roughness'].default_value = 0.4
    b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['Metallic'].default_value = metal
    a = n.new('ShaderNodeVertexColor'); a.layer_name = 'Color'
    out = a.outputs['Color']
    if color is not None:
        t = n.new('ShaderNodeTexImage'); t.image = color
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = 1
        l.new(t.outputs['Color'], x.inputs['A']); l.new(out, x.inputs['B'])
        out = x.outputs['Result']
        l.new(t.outputs['Alpha'], b.inputs['Alpha'])
    l.new(out, b.inputs['Base Color'])
    if normal is not None:
        t = n.new('ShaderNodeTexImage'); t.image = normal
        x = n.new('ShaderNodeNormalMap'); x.inputs['Strength'].default_value = bump
        l.new(t.outputs['Color'], x.inputs['Color']); l.new(x.outputs['Normal'], b.inputs['Normal'])
    if through:
        d = n.new('ShaderNodeBsdfTranslucent'); x = n.new('ShaderNodeMixShader'); x.inputs[0].default_value = through
        l.new(out, d.inputs['Color'])
        tr = n.new('ShaderNodeBsdfTransparent'); y = n.new('ShaderNodeMixShader')
        l.new(b.outputs[0], x.inputs[1]); l.new(d.outputs[0], x.inputs[2])
        b.inputs['Alpha'].default_value = 1
        for k in list(b.inputs['Alpha'].links):
            src = k.from_socket; l.remove(k)
            l.new(src, y.inputs[0]); l.new(tr.outputs[0], y.inputs[1]); l.new(x.outputs[0], y.inputs[2])
            l.new(y.outputs[0], n['Material Output'].inputs['Surface'])
            break
        else:
            l.new(x.outputs[0], n['Material Output'].inputs['Surface'])
    return m


def shining(m, deep):
    """A morpho's blue is made by its scales' ridges, not by any pigment: it turns toward violet, and dims, as it is seen from the side."""
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    src = b.inputs['Base Color'].links[0].from_socket
    w = n.new('ShaderNodeLayerWeight'); w.inputs['Blend'].default_value = 0.35
    sep = n.new('ShaderNodeSeparateColor'); l.new(src, sep.inputs[0])
    # (Only where it is blue.)
    d = n.new('ShaderNodeMath'); d.operation = 'SUBTRACT'; l.new(sep.outputs[2], d.inputs[0]); l.new(sep.outputs[0], d.inputs[1])
    k = n.new('ShaderNodeMapRange'); k.inputs['From Min'].default_value = 0.10; k.inputs['From Max'].default_value = 0.45; l.new(d.outputs[0], k.inputs[0])
    f = n.new('ShaderNodeMath'); f.operation = 'MULTIPLY'; l.new(k.outputs[0], f.inputs[0]); l.new(w.outputs['Facing'], f.inputs[1])
    x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs['B'].default_value = (*deep, 1)
    l.new(f.outputs[0], x.inputs['Factor']); l.new(src, x.inputs['A']); l.new(x.outputs['Result'], b.inputs['Base Color'])
    g = n.new('ShaderNodeMath'); g.operation = 'MULTIPLY'; g.inputs[1].default_value = 0.55; l.new(k.outputs[0], g.inputs[0]); l.new(g.outputs[0], b.inputs['Metallic'])
    b.inputs['Roughness'].default_value = 0.42


def lights(s, r, at, strength=1.0):
    w = bpy.data.worlds.new('sky'); s.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.68, 0.75, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.75 * strength
    for name, d, size, power, c in (('key', (0.55, -1.0, 0.95), 1.0, 190, (1, 0.96, 0.9)), ('rim', (-0.6, 1.0, 1.0), 0.9, 70, (0.85, 0.92, 1)), ('fill', (-1.2, -0.8, 0.1), 1.6, 22, (1, 1, 1))):
        l = bpy.data.lights.new(name, 'AREA'); l.energy = power * r * r * strength; l.size = size * r * 1.6; l.color = c
        o = bpy.data.objects.new(name, l); s.collection.objects.link(o)
        from mathutils import Vector
        o.location = Vector(at) + Vector(d).normalized() * r * 3
        o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler()


def camera(s, at, r, azimuth, height, lens=85, size=900, samples=40, wide=1.0):
    from mathutils import Vector
    c = bpy.data.cameras.new('camera'); c.lens = lens
    o = bpy.data.objects.new('camera', c); s.collection.objects.link(o); s.camera = o
    a, h = math.radians(azimuth), math.radians(height)
    d = Vector((math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h)))
    far = r / math.tan(math.atan(18 / lens)) * 1.02
    o.location = Vector(at) + d * far
    o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    c.clip_start, c.clip_end = far * 0.01, far * 20
    s.render.resolution_x, s.render.resolution_y = int(size * wide), size
    s.cycles.samples = samples


def bird_materials(spec):
    from plumage import atlas
    color, normal = atlas(spec.paint)
    c, n = image(f'{spec.name} feathers', color), image(f'{spec.name} feather normals', normal, True)
    gloss = getattr(spec, 'gloss', {})
    return dict(feathers=material(f'{spec.name} feathers', c, n, **{**dict(rough=0.62, sheen=0.04, spec=0.35, through=0.08, bump=0.6), **gloss}),
                bare=material(f'{spec.name} skin', rough=0.55, spec=0.4), bill=material(f'{spec.name} bill', rough=0.42, spec=0.45),
                eye=material(f'{spec.name} eye', rough=0.08, coat=1.0, spec=0.6))


def bark():
    """A perch's material: weathered bark."""
    m = bpy.data.materials.new('bark'); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']; b.inputs['Roughness'].default_value = 0.92; b.inputs['Specular IOR Level'].default_value = 0.2
    co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.35, 1, 1)
    t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 9; t.inputs['Detail'].default_value = 9; t.inputs['Roughness'].default_value = 0.65
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.35; r.color_ramp.elements[1].position = 0.68
    r.color_ramp.elements[0].color = (0.035, 0.026, 0.020, 1); r.color_ramp.elements[1].color = (0.24, 0.20, 0.16, 1)
    u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = 0.8; u.inputs['Distance'].default_value = 0.08
    l.new(co.outputs['Object'], mp.inputs[0]); l.new(mp.outputs[0], t.inputs[0]); l.new(t.outputs[0], r.inputs[0]); l.new(r.outputs[0], b.inputs['Base Color'])
    l.new(t.outputs[0], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
    return m


def perch(s, y, z, r, long):
    """A branch to stand on, its top at (y up, z forward), `r` thick."""
    import bmesh
    from kit import grid_faces, smooth_noise
    a, x = np.linspace(0, 2 * np.pi, 48, endpoint=False), np.linspace(-1, 1, 200)
    n = smooth_noise((200, 49), (18, 6), 4)[:, :48]; n[:, -6:] = n[:, -6:] * np.linspace(1, 0, 6) + n[:, :6] * np.linspace(0, 1, 6)
    away = np.clip((np.abs(x) - 0.12) * 3, 0, 1)[:, None]
    R = r * (1 + (n - 0.5) * 0.35 * away + 0.10 * away * np.sin(x * 5)[:, None])
    bend = (0.25 * r * np.sin(x * 4) * away[:, 0] * 2)[:, None]
    v = np.stack([np.repeat(x[:, None] * long, 48, 1), y - r + R * np.cos(a)[None] + bend, z + R * np.sin(a)[None]], -1).reshape(-1, 3) / r
    me = bpy.data.meshes.new('perch')
    me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], -1).tolist(), [], grid_faces(200, 48, True)[:, ::-1].tolist())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.materials.append(bark())
    o = bpy.data.objects.new('perch', me); o.scale = (r, r, r); s.collection.objects.link(o)
    return o


def main(argv):
    name, pose, out = argv[:3]
    az, hi, close, size, samples = [float(v) for v in argv[3:]] + [35, 8, 1, 900, 40][len(argv) - 3:]
    s = fresh()
    from birds import BIRDS
    if name in BIRDS:
        from bird import Bird
        spec = BIRDS[name]
        b = Bird(spec, pose).build()
        print(name, {k: (len(b.arrays(k)['v']), len(b.arrays(k)['f'])) for k in b.parts})
        b.objects(bird_materials(spec))
        v = np.concatenate([b.arrays(k)['v'] for k in b.parts])
        if pose == 'perched':
            perch(s, b.ground, spec.foot * spec.size, spec.perch, 4 * spec.size + 10 * spec.perch)
    else:
        from butterfly import BUTTERFLIES, build, butterfly_materials
        b = build(name, pose)
        print(name, {k: (len(b.arrays(k)['v']), len(b.arrays(k)['f'])) for k in b.parts})
        b.objects(butterfly_materials(name, b))
        v = np.concatenate([b.arrays(k)['v'] for k in b.parts])
    lo, hi_ = v.min(0), v.max(0)
    mid = (lo + hi_) / 2
    r = np.linalg.norm(hi_ - lo) / 2
    if close != 1:
        if close > 1 and hasattr(b, 'eye'):
            mid = (b.eye * [0, 1, 1]) * (1 - 1 / close) + mid / close
        elif close > 1:
            mid = np.array(b.info.get('head', mid)) * (1 - 1 / close) + mid / close
    at = (mid[0], -mid[2], mid[1])
    lights(s, r, at, 0.82 if name in BIRDS else 1.0)
    camera(s, at, r * 0.97 / close, az, hi, size=int(size), samples=int(samples))
    s.world.node_tree.nodes['Background'].inputs[0].default_value = (0.70, 0.74, 0.78, 1)
    s.render.filepath = os.path.abspath(out)
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main(sys.argv[1:])
