"""Renders a model as it is built, to look at: `python scripts/semi/preview.py <out.png> <what> [view ...] [key=value ...]`.

`what` is one of the models, or several joined by +; a view is from VIEWS; a key is a choice of parts (`trailer=van`), `hood=0..1` or `size=960`.
"""
import importlib
import json
import math
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
# Where from, where to (in the engine's frame), and the lens in mm.
VIEWS = {
    'front34': ((5.6, 2.3, 13.2), (0.1, 1.75, 4.3), 40), 'side': ((16, 2.0, 4.2), (0, 1.9, 4.2), 60), 'front': ((0, 1.9, 19), (0, 1.9, 5), 80), 'rear34': ((6.5, 3.2, -5), (0, 1.6, 2), 38),
    'nose': ((2.3, 1.7, 10.2), (0.3, 1.1, 6.3), 45), 'top': ((0.01, 15, 4.0), (0, 0, 3.4), 60), 'hero': ((8.5, 2.2, 14.5), (0.4, 1.7, 1.0), 38), 'long': ((30, 3.2, -3.5), (0, 2.0, -4.2), 42), 'back': ((5.5, 2.6, -21), (0, 1.9, -13), 35),
    'under': ((3.5, -1.8, 8), (0, 0.7, 3), 30), 'photo': ((4.6, 2.35, 13.4), (0.3, 1.85, 4.6), 45),
}


def surfaces():
    src = "import('./src/vehicles/semi/finish.js').then((m) => console.log(JSON.stringify({ ...m.SEMI_SURFACES, ...m.TRAILER_SURFACES })))"
    return json.loads(subprocess.run(['node', '-e', src], cwd=os.path.join(HERE, '..', '..'), capture_output=True, text=True, check=True).stdout)


def linear(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def material(name, table):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    color, rough, metal = table.get(name, ['#ff00ff', 0.5, 0])
    if name not in table:
        print('no surface', name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*linear(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if name in ('glass', 'lens', 'lamp glass'):
        b.inputs['Alpha'].default_value = 0.25 if name != 'glass' else 0.4
    if name == 'body':
        b.inputs['Coat Weight'].default_value = 0.8
    m.diffuse_color = (*linear(color), 1)
    return m


def show(model, when, table, move=lambda joint: None):
    """Puts the parts that go with `when` in the scene, in its frame; `move(joint)` a matrix for one, in the engine's frame."""
    turn = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    for (key, mat), meshes in model.parts.items():
        part, joint, need = json.loads(key)
        if not all(str(when.get(k)) in v.split('|') for k, v in need.items()):
            continue
        M = move(joint)
        for me in meshes:
            me.materials.clear()
            me.materials.append(material(mat, table))
            ob = bpy.data.objects.new(part, me)
            if M is not None:
                ob.matrix_world = turn @ M @ turn.inverted()
            bpy.context.scene.collection.objects.link(ob)


def stage(size=(1280, 760), samples=24, sky=0.9):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 6
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('sky')
    s.world = w
    w.use_nodes = True
    t = w.node_tree
    g, c, r = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeValToRGB')
    t.links.new(g.outputs['Generated'], c.inputs[0])
    t.links.new(c.outputs[2], r.inputs[0])
    e = r.color_ramp.elements
    e[0].position, e[0].color = 0.0, (0.10, 0.095, 0.09, 1)
    e[1].position, e[1].color = 1.0, (0.30, 0.50, 0.95, 1)
    m = r.color_ramp.elements.new(0.03)
    m.color = (0.85, 0.90, 1.0, 1)
    t.links.new(r.outputs[0], t.nodes['Background'].inputs[0])
    t.nodes['Background'].inputs[1].default_value = sky
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle = 3.2, 0.03
    sun.rotation_euler = (math.radians(48), math.radians(10), math.radians(38))
    s.collection.objects.link(sun)
    me = bpy.data.meshes.new('ground')
    me.from_pydata([(-80, -80, 0), (80, -80, 0), (80, 80, 0), (-80, 80, 0)], [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new('ground', me)
    me.materials.append(material('ground', {'ground': ['#77756f', 0.9, 0]}))
    s.collection.objects.link(ob)
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    s.collection.objects.link(cam)
    s.camera = cam
    return cam


def look(cam, eye, to, lens):
    e, t = Vector((eye[0], -eye[2], eye[1])), Vector((to[0], -to[2], to[1]))
    cam.location = e
    cam.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    cam.data.clip_start = 0.02


def main(args):
    out, what, rest = args[0], args[1].split('+'), args[2:]
    when = {'sleeper': 'true', **{k: v for k, v in (a.split('=', 1) for a in rest if '=' in a)}}
    views = [a for a in rest if '=' not in a] or ['front34']
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import assemble
    table = surfaces()
    move = assemble.mover(when)
    for name in what:
        for model, base in assemble.models(name, when):
            show(model, {**assemble.STOCK, **when}, table, lambda j, base=base, name=name: base @ (move(name, j) or Matrix()))
    size = tuple(int(v) for v in when.get('size', '1280x760').split('x'))
    cam = stage(size, int(when.get('samples', 24)))
    if 'lamp' in when:
        for at in ((0, 2.70, 4.6), (0, 2.9, 3.0)):
            o = bpy.data.objects.new('lamp', bpy.data.lights.new('lamp', 'POINT'))
            o.data.energy, o.data.shadow_soft_size = 14 * float(when['lamp']), 0.25
            o.location = (at[0], -at[2], at[1])
            bpy.context.scene.collection.objects.link(o)
    for v in views:
        eye, to, lens = VIEWS[v] if v in VIEWS else [tuple(float(x) for x in p.split(',')) if ',' in p else float(p) for p in v.split('/')]
        look(cam, eye, to, lens)
        if 'under' in v:
            bpy.data.objects['ground'].hide_render = True
        path = out if len(views) == 1 else out.replace('.png', f'-{views.index(v)}.png')
        bpy.context.scene.render.filepath = os.path.abspath(path)
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main(sys.argv[1:])
