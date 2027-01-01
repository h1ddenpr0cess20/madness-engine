"""
A drawn person as a Blender file to animate: his forms painted, his strokes and the line round him live Grease Pencil, all on
the engine's own skeleton, with an action for every move the engine has.

    node moves.mjs paint work/paint.json                    # (or accountant, senator, burnout) his moves, as the engine poses him
    python blend.py paint_guy work/paint.json work/paint-guy.blend

In the file: "rig" (pick its action in the Action Editor), "forms", the Grease Pencil object "strokes" (a layer for each set of
them, on the rig by vertex weights) and "outline" (Line Art, drawn again from wherever the camera is). "grip L" and "grip R"
are where a handle lies in each closed fist, up it along their z. The cameras "whole" and "head" hang from "orbit".
So does "eye", by which the strokes that are only drawn from one side of him come and go: to see him with another camera, parent it to that.
"""
import importlib
import json
import math
import os
import sys

import bpy
import kit
import numpy as np
from kit import E
from mathutils import Matrix, Quaternion, Vector

FPS = 24
PAPER = (0.492, 0.476, 0.458)
C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], float)       # The engine's axes (y up, facing +z) to Blender's (z up, facing -y).

# What each is drawn in (sRGB), and for a wash how thin and thick it is laid, its blotches, its edge and its shadow: as in src/people/{paint,accountant,senator,burnout}.js and drawn/watercolor.js.
PAINT = {'shirt': '#44719a', 'trousers': '#66615f', 'shoe': '#4a3a33', 'sole': '#b9b3aa', 'brush': '#4b423f', 'fold': '#44719a', 'crease': '#66615f',
         'mouth': '#1d1415', 'lace': '#b9b3aa', 'ink': '#1a1617'}
WASHES = {'shirt': (.35, 1.45, .95, .45, .45), 'trousers': (.42, 1.55, .70, .55, .45), 'shoe': (.42, 1.55, .55, .40, .35), 'sole': (.42, 1.55, .40, .60, .30)}
# What has the painting's own paint on it: all round his head, and more of its skin on his limbs.
OWN = {'head': 'round', 'lining': 'round', 'skin': 'patch'}
# What is drawn already, or has no line round it: it only hides the lines behind it.
BARE = {*OWN, 'ink', 'bill', 'lens', 'scalp', 'mouth', 'card', 'scarf'}
PEN = {'paper': '#ffffff', 'cap': '#ffffff', 'bill': '#ffffff', 'lens': '#ffffff', 'shirt': '#ffffff', 'jacket': '#ffffff', 'coat': '#ffffff', 'scarf': '#ffffff', 'locks': '#ffffff', 'card': '#ffffff', 'scalp': '#ffffff', 'trousers': '#ffffff', 'shoe': '#000000',
       'mouth': '#000000', 'tuft': '#000000', 'teeth': '#ffffff', 'ink': '#000000', 'hair': '#000000', 'lace': '#ffffff'}


def linear(code):
    c = [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c]


def placed(p):
    """Build space to the file's: meters, his soles on the floor."""
    q = np.asarray(p, float) * E.SCALE
    q[..., 2] -= E.GROUND * E.SCALE
    return q


# --- materials -----------------------------------------------------------------------------------------------------------

def nodes(m):
    m.use_nodes = True
    m.node_tree.nodes.clear()
    make, link = m.node_tree.nodes.new, m.node_tree.links.new

    def node(kind, *inputs, out=0, **props):
        n = make(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for i, v in enumerate(inputs):
            if v is None:
                continue
            if isinstance(v, bpy.types.NodeSocket):
                link(v, n.inputs[i])
            else:
                n.inputs[i].default_value = v
        return n.outputs[out] if len(n.outputs) else n
    return node, lambda color: node('ShaderNodeOutputMaterial', node('ShaderNodeEmission', color, 1.0))


def flat(name, color):
    m = bpy.data.materials.new(name)
    _, end = nodes(m)
    end((*color, 1))
    m.diffuse_color = (*color, 1)
    return m


def wash(name, color, thin, thick, blotch, edge, shade):
    """A watercolor wash: pigment over paper, deeper where it was baked deep, in blotches, along its edge and away from the light."""
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    node, end = nodes(m)

    def math_(op, a, b=0.0):
        return node('ShaderNodeMath', a, b, operation=op)

    def ramp(v, lo, hi):
        return node('ShaderNodeMapRange', v, lo, hi, 0.0, 1.0, interpolation_type='SMOOTHSTEP')

    def noise(at, scale):
        return node('ShaderNodeTexNoise', at, None, scale, 2.0)
    rest = node('ShaderNodeAttribute', attribute_name='rest', out=1)
    laid = node('ShaderNodeAttribute', attribute_name='wash', out=2)
    window = node('ShaderNodeTexCoord', out='Window')
    broad, second, tooth = noise(rest, 7.0), noise(node('ShaderNodeVectorMath', rest, (3.1, 1.7, 5.3), operation='ADD'), 4.0), noise(window, 260.0)
    facing = math_('SUBTRACT', 1.0, node('ShaderNodeLayerWeight', 0.5, out='Facing'))
    lit = node('ShaderNodeVectorMath', node('ShaderNodeNewGeometry', out='Normal'), Vector((-0.46, -0.62, 0.62)).normalized(), operation='DOT_PRODUCT', out='Value')
    depth = math_('ADD', math_('MULTIPLY', laid, thick - thin), thin)
    depth = math_('MULTIPLY', depth, math_('ADD', math_('MULTIPLY', math_('SUBTRACT', broad, 0.5), 2.6 * blotch), 1.0))
    for v, k in ((ramp(second, 0.52, 0.55), .26 * blotch), (math_('SUBTRACT', 1.0, ramp(facing, 0.10, 0.34)), edge * .8), (math_('SUBTRACT', 1.0, ramp(lit, -.55, .62)), shade), (math_('SUBTRACT', tooth, 0.5), 1.1)):
        depth = math_('ADD', depth, math_('MULTIPLY', v, k))
    depth = math_('MAXIMUM', depth, 0.0)
    each = [math_('MULTIPLY', math_('POWER', min(1.0, max(.012, c / p)), depth), p) for c, p in zip(color, PAPER)]
    end(node('ShaderNodeCombineColor', *each))
    return m


def own_paint(name, how, fig, middle):
    """The painting's own paint, from the picture of it laid round his head: just as it is there, or a patch of its skin laid on by where a point is."""
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*linear('#d3a789'), 1)
    node, end = nodes(m)

    def math_(op, *a):
        return node('ShaderNodeMath', *a, operation=op)

    def parts(v):
        n = m.node_tree.nodes.new('ShaderNodeSeparateXYZ')
        m.node_tree.links.new(v, n.inputs[0])
        return n.outputs
    picture = bpy.data.images.get('paint round his head')
    if picture is None:
        H, W = fig.picture.shape[:2]
        picture = bpy.data.images.new('paint round his head', W, H, float_buffer=True, is_data=True)
        picture.pixels.foreach_set(np.concatenate([fig.picture, np.ones((H, W, 1))], -1).astype(np.float32).ravel())
        picture.pack()
    rest = node('ShaderNodeAttribute', attribute_name='rest', out=1)
    if how == 'round':
        way = parts(node('ShaderNodeVectorMath', node('ShaderNodeVectorMath', rest, tuple(placed(middle)), operation='SUBTRACT'), operation='NORMALIZE'))
        u = math_('ADD', math_('DIVIDE', math_('ARCTAN2', way[0], math_('MULTIPLY', way[1], -1.0)), 2 * math.pi), .5)
        v = math_('ADD', math_('DIVIDE', math_('ARCSINE', way[2]), math.pi), .5)
    else:
        up, about = parts(rest)[2], node('ShaderNodeAttribute', attribute_name='about', out=2)
        pu, pv, wide, high, over, tall = fig.patch
        # (To and fro over the patch, so that it has no seam.)
        across = math_('ADD', math_('MULTIPLY', about, .30), math_('MULTIPLY', math_('SINE', math_('MULTIPLY', up, 23.0)), .013))
        u = math_('ADD', math_('MULTIPLY', math_('SUBTRACT', math_('PINGPONG', math_('DIVIDE', across, over), 2.0), 1.0), wide), pu)
        v = math_('ADD', math_('MULTIPLY', math_('SUBTRACT', math_('PINGPONG', math_('DIVIDE', up, tall), 2.0), 1.0), high), pv)
    paint = node('ShaderNodeTexImage', node('ShaderNodeCombineXYZ', u, v, 0.0), image=picture)
    end(node('ShaderNodeVectorMath', paint, PAPER, operation='MULTIPLY'))
    return m


def stroke_material(name, color):
    m = bpy.data.materials.new(name)
    bpy.data.materials.create_gpencil_data(m)
    m.grease_pencil.color = (*color, 1)
    m.grease_pencil.show_stroke = True
    return m


# --- the rig ---------------------------------------------------------------------------------------------------------------

def rig(scene, bones, vertical_eyes=False):
    arm = bpy.data.armatures.new('rig')
    ob = bpy.data.objects.new('rig', arm)
    scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    at = {name: Vector(placed(p)) for name, _, p in bones}
    kids = {}
    for name, parent, _ in bones:
        kids.setdefault(parent, []).append(name)
    for name, parent, _ in bones:
        b = arm.edit_bones.new(name)
        ahead = [at[k] for k in kids.get(name, []) if (at[k] - at[name]).length > .012]
        # To the next joint, or on the way he was going.
        way = (ahead[0] - at[name]) if ahead else (at[name] - at[parent]).normalized() * .03 if parent else Vector((0, 0, .1))
        if name in ('hips', 'head'):
            way = Vector((0, 0, .12 if name == 'hips' else .2))
        # Keep nonuniform eyelid scaling on the same axis in Blender as in the engine.
        if vertical_eyes and name.startswith(('eye', 'lid')):
            way = Vector((0, 0, .025))
        b.head, b.tail = at[name], at[name] + way
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.display_type = 'STICK'
    ob.show_in_front = True
    for b in ob.pose.bones:
        b.rotation_mode = 'QUATERNION'
    return ob


def animate(ob, bones, given):
    """An action for each move, keyed as often as the engine was asked."""
    names, rest = [b[0] for b in bones], {b.name: np.array(b.matrix_local) for b in ob.data.bones}
    parents = {name: parent for name, parent, _ in bones}
    order = [given['names'].index(n) for n in names]
    # What turns a joint's matrix (rest to posed, in his space) to a pose bone's own.
    before = {n: np.linalg.inv(rest[n]) @ (rest[parents[n]] if parents[n] else np.eye(4)) for n in names}
    ob.animation_data_create()
    made, moved = [], set()
    for move in given['moves']:
        M = np.array(move['frames']).reshape(len(move['frames']), -1, 3, 4)[:, order]
        full = np.zeros((*M.shape[:2], 4, 4))
        full[..., :3, :], full[..., 3, 3] = M, 1
        full = C @ full @ C.T
        posed = {n: full[:, i] @ rest[n] for i, n in enumerate(names)}
        keys = {}
        for n in names:
            basis = before[n] @ (np.linalg.inv(posed[parents[n]]) @ posed[n] if parents[n] else posed[n])
            loc, scale = basis[:, :3, 3], np.linalg.norm(basis[:, :3, :3], axis=1)
            quats = [Matrix((b[:3, :3] / s).tolist()).to_quaternion() for b, s in zip(basis, scale)]
            for a, b in zip(quats, quats[1:]):
                b.make_compatible(a)
            keys[n] = {'location': loc, 'rotation_quaternion': np.array([tuple(q) for q in quats]), 'scale': scale}
            moved |= {(n, k) for k, at in (('location', 0), ('scale', 1)) if np.abs(keys[n][k] - at).max() > 1e-4}
        made.append((move, keys))
    step = FPS / given['rate']
    for move, keys in made:
        action = bpy.data.actions.new(move['name'])
        action.use_fake_user = True
        ob.animation_data.action = action
        frames = 1 + np.arange(len(move['frames'])) * step
        for n, channels in keys.items():
            for path, values in channels.items():
                if path != 'rotation_quaternion' and (n, path) not in moved:
                    continue
                for a in range(values.shape[1]):
                    v, f = values[:, a], frames
                    if np.ptp(v) < 1e-5:
                        v, f = v[:1], f[:1]
                    curve = action.fcurve_ensure_for_datablock(ob, f'pose.bones["{n}"].{path}', index=a, group_name=n)
                    curve.keyframe_points.add(len(v))
                    curve.keyframe_points.foreach_set('co', np.stack([f, v], 1).ravel())
                    curve.keyframe_points.foreach_set('interpolation', [1] * len(v))        # Linear.
                    curve.update()
        if move.get('shapes'):
            for key in move['shapes'][0]:
                ob[key] = 0.0
                curve = action.fcurve_ensure_for_datablock(ob, f'["{key}"]', index=0, group_name='Clothing')
                values = [s[key] for s in move['shapes']]
                curve.keyframe_points.add(len(frames))
                curve.keyframe_points.foreach_set('co', np.stack([frames, values], 1).ravel())
                curve.keyframe_points.foreach_set('interpolation', [1] * len(frames))
                curve.update()
        action.use_frame_range = True
        action.frame_start, action.frame_end, action.use_cyclic = 1, float(frames[-1]), move['loop']
    return [m['name'] for m, _ in made]


# --- his forms and strokes ----------------------------------------------------------------------------------------------------

def solid(q, material, arm, into, bare=BARE):
    me = bpy.data.meshes.new(q['name'])
    v = placed(q['v'])
    me.from_pydata(v.tolist(), [], q['f'].tolist())
    me.materials.append(material)
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices(q['n'].tolist())
    me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', v.ravel())
    ob = bpy.data.objects.new(q['name'], me)
    into.objects.link(ob)
    ob.lineart.usage = 'OCCLUSION_ONLY' if q['material'] in bare else 'INHERIT'
    groups = dict(q['weights'])
    if q['uv'] is not None:
        me.attributes.new('wash', 'FLOAT', 'POINT').data.foreach_set('value', q['uv'][:, 1])
        # (On his own paint uv.x is how far round a limb a point is.)
        me.attributes.new('about', 'FLOAT', 'POINT').data.foreach_set('value', q['uv'][:, 0])
        if q['material'] not in bare:
            groups['pen'] = q['uv'][:, 0]
    for name, w in groups.items():
        g = ob.vertex_groups.new(name=name)
        for i in np.nonzero(w > .004)[0]:
            g.add([int(i)], float(w[i]), 'REPLACE')
    m = ob.modifiers.new('rig', 'ARMATURE')
    m.object, m.use_deform_preserve_volume = arm, True
    ob.parent = arm
    return ob


def pencil(name, arm):
    gp = bpy.data.grease_pencils.new(name)
    gp.stroke_depth_order = '3D'
    ob = bpy.data.objects.new(name, gp)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = arm
    return ob


def sight(arm, fig):
    """What is drawn from some way round him only (kit.Figure.view): a function that has a layer (or a form) come and go with where he is seen from: the empty "eye"."""
    if not fig.views:
        return None

    def empty(name, at):
        ob = bpy.data.objects.new(name, None)
        ob.empty_display_size, ob.hide_render = .02, True
        bpy.context.scene.collection.objects.link(ob)
        ob.parent, ob.parent_type, ob.parent_bone = arm, 'BONE', 'head'
        bpy.context.view_layer.update()
        ob.matrix_world = Matrix.Translation(at)
        ob.hide_set(True)
        return ob
    eye = bpy.data.objects.new('eye', None)      # (A driver does not hear of it when the scene's own camera moves.)
    eye.empty_display_size, eye.location = .1, (0, -5, 1.5)
    bpy.context.scene.collection.objects.link(eye)
    middle = placed(next(p for name, _, p in fig.bones if name == 'head'))
    head, eyes = empty('head at', middle), {name: empty(f'seen {name}', middle + toward) for name, (toward, _, _) in fig.views.items()}

    def come_and_go(what, path, name, how='{}'):
        _, none, full = fig.views[name]
        driver = what.driver_add(path).driver
        for i in range(3):
            for var, ob in (('abc'[i], head), ('uvw'[i], eyes[name]), ('xyz'[i], eye)):
                v = driver.variables.new()
                v.name, v.type = var, 'TRANSFORMS'
                v.targets[0].id, v.targets[0].transform_type, v.targets[0].transform_space = ob, 'LOC_' + 'XYZ'[i], 'WORLD_SPACE'
        # (Nothing but sums, which Blender works out without leave to run scripts.)
        driver.expression = how.format(f'clamp((((x-a)*(u-a)+(y-b)*(v-b)+(z-c)*(w-c))/sqrt((x-a)*(x-a)+(y-b)*(y-b)+(z-c)*(z-c))-{none:.4f})/{full - none:.4f},0,1)')
    return come_and_go


def strokes(fig, arm, colors, shaken, seen):
    """All his strokes in one Grease Pencil object: a layer for each set, its points riding the rig as the form under them does."""
    ob = pencil('strokes', arm)
    gp, slots = ob.data, {}
    loose = [{'name': q['name'], 'material': q['material'], 'view': q['view'], 'strokes': q['lines'][0], 'weigh': q['lines'][1]} for q in fig.forms if 'lines' in q]
    for q in loose + fig.marks:
        layer = gp.layers.new(q['name'])
        layer.use_lights = False
        if q['view']:
            seen(layer, 'opacity', q['view'])
        drawing = layer.frames.new(1).drawing
        slot = slots.get(q['material'])
        if slot is None:
            slot = slots[q['material']] = len(slots)
            gp.materials.append(stroke_material(f"{q['material']} stroke", linear(colors[q['material']])))
        drawing.add_strokes([len(s) for s in q['strokes']])
        line = np.concatenate(q['strokes'])
        # (Clear of the skin by a little more than its lift, for a stroke here is turned to the camera.)
        if 'on' in q:
            p, n, w = fig.under(q['on']).lay(line[:, :3], q['weigh'])
            p = p + n * (q['lift'] + .012)
        else:
            p, w = line[:, :3], q['weigh'](line[:, :3])
        at = drawing.attributes
        at['position'].data.foreach_set('vector', placed(p).ravel())
        for key, values in (('radius', line[:, 3] * E.SCALE), ('opacity', np.ones(len(line)))):
            (at.get(key) or at.new(key, 'FLOAT', 'POINT')).data.foreach_set('value', values)
        (at.get('material_index') or at.new('material_index', 'INT', 'CURVE')).data.foreach_set('value', [slot] * len(q['strokes']))
        for name, x in w.items():
            if name not in ob.vertex_groups:
                ob.vertex_groups.new(name=name)
            on = np.nonzero(x > .004)[0]
            if len(on):
                drawing.set_vertex_weights(name, on.tolist(), x[on].tolist(), assign_mode='REPLACE')
    m = ob.modifiers.new('rig', 'GREASE_PENCIL_ARMATURE')
    m.object, m.use_deform_preserve_volume = arm, True
    if shaken:
        boil(ob, .06)
    return ob


def boil(ob, much):
    """Drawn again every few frames, never quite the same."""
    m = ob.modifiers.new('boil', 'GREASE_PENCIL_NOISE')
    m.factor, m.factor_strength, m.factor_thickness, m.use_random, m.step, m.noise_scale = much, 0, much, True, 4, .1


def without_specks(ob, least):
    """Leaves out what Line Art finds that is shorter than `least` (meters): specks where a form is all but flat to the eye, and no edge of him."""
    group = bpy.data.node_groups.new('without specks', 'GeometryNodeTree')
    for way in ('INPUT', 'OUTPUT'):
        group.interface.new_socket('Geometry', in_out=way, socket_type='NodeSocketGeometry')
    make, link = group.nodes.new, group.links.new
    given, long, short, leave, out = (make(k) for k in ('NodeGroupInput', 'GeometryNodeSplineLength', 'FunctionNodeCompare', 'GeometryNodeDeleteGeometry', 'NodeGroupOutput'))
    short.operation, leave.domain = 'LESS_THAN', 'CURVE'
    short.inputs[1].default_value = least
    link(long.outputs['Length'], short.inputs[0])
    link(short.outputs[0], leave.inputs['Selection'])
    link(given.outputs[0], leave.inputs['Geometry'])
    link(leave.outputs[0], out.inputs[0])
    ob.modifiers.new('without specks', 'NODES').node_group = group


def outline(forms, color, radius, broken):
    """The line round him, found live by Line Art; `broken`, only as much of it as the pen drew (each form's "pen" weights)."""
    ob = pencil('outline', None)
    layer = ob.data.layers.new('outline')
    layer.use_lights = False
    layer.frames.new(1)
    material = stroke_material('outline', color)
    ob.data.materials.append(material)
    ob.show_in_front = True
    m = ob.modifiers.new('Line Art', 'LINEART')
    m.source_type, m.source_collection, m.target_layer, m.target_material = 'COLLECTION', forms, 'outline', material
    m.use_contour = True
    m.use_loose = m.use_material = m.use_edge_mark = m.use_intersection = m.use_crease = False
    m.radius, m.chaining_image_threshold, m.smooth_tolerance = radius, .02, .2
    if broken:
        ob.vertex_groups.new(name='pen')
        m.source_vertex_group, m.use_output_vertex_group_match_by_name = 'pen', True
        t = ob.modifiers.new('pen', 'GREASE_PENCIL_THICKNESS')
        t.use_uniform_thickness, t.use_weight_factor, t.vertex_group_name, t.thickness_factor = False, True, 'pen', 1.0
    else:
        without_specks(ob, .022)
    return ob


# --- the file ---------------------------------------------------------------------------------------------------------------------

def main(who, moves, path):
    him = importlib.import_module(who)
    fig, given = him.figure(), json.load(open(moves))
    for ob in list(bpy.data.objects):       # (What he was sculpted in.)
        bpy.data.objects.remove(ob)
    scene, painted = bpy.context.scene, any(q['uv'] is not None for q in fig.forms)
    colors = getattr(him, 'COLORS', PAINT if painted else PEN)
    forms = bpy.data.collections.new('forms')
    scene.collection.children.link(forms)
    arm = rig(scene, fig.bones, getattr(him, 'VERTICAL_EYES', False))
    made, seen = {}, sight(arm, fig)
    for q in fig.forms:
        if 'lines' in q:
            continue
        key = q['material']
        if key not in made:
            made[key] = own_paint(key, OWN[key], fig, him.MIDDLE) if painted and key in OWN else wash(key, linear(colors[key]), *WASHES[key]) if painted and key in WASHES else flat(key, linear(colors[key]))
        ob = solid(q, made[key], arm, forms, getattr(him, 'BARE', BARE))
        if q['view']:
            for hide in ('hide_render', 'hide_viewport'):
                seen(ob, hide, q['view'], '{}<.4')
    # (One whose strokes are all another drawing's, line for line, is left as that drew them.)
    shaken = getattr(him, 'BOIL', True)
    strokes(fig, arm, colors, shaken, seen)
    line = outline(forms, linear(colors['ink']), .0045 if painted else .0036, painted)
    if shaken:
        boil(line, .05)

    for S, m in given['grips'].items():
        g = bpy.data.objects.new(f'grip {S}', None)
        g.empty_display_type, g.empty_display_size = 'SINGLE_ARROW', .1
        scene.collection.objects.link(g)
        g.parent, g.parent_type, g.parent_bone = arm, 'BONE', f'hand{S}'
        rest = np.eye(4)
        rest[:3] = np.array(m).reshape(3, 4)
        bpy.context.view_layer.update()
        g.matrix_world = Matrix((C @ rest @ C.T).tolist())

    names = animate(arm, fig.bones, given)
    arm.animation_data.action = bpy.data.actions['walk']
    scene.frame_start, scene.frame_end = 1, int(bpy.data.actions['walk'].frame_end) - 1
    scene.render.fps = FPS

    orbit = bpy.data.objects.new('orbit', None)
    scene.collection.objects.link(orbit)
    if seen:
        bpy.data.objects['eye'].parent = orbit
    for name, z, away, lens in (('whole', .92, 8.2, 85), ('head', 1.52, 2.6, 85)):
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        cam.data.lens, cam.data.sensor_fit = lens, 'VERTICAL'
        cam.location, cam.rotation_euler, cam.parent = (0, -away, z), (math.pi / 2, 0, 0), orbit
        scene.collection.objects.link(cam)
    scene.camera = bpy.data.objects['whole']
    world = bpy.data.worlds.new('paper')
    world.node_tree.nodes['Background'].inputs[0].default_value = (*(PAPER if painted else (1, 1, 1)), 1)
    scene.world = world
    scene.view_layers[0].use_pass_z = True      # (Grease Pencil is only hidden behind the forms in a render that keeps their depth.)
    scene.view_settings.view_transform = 'Standard'
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 8
    scene.render.resolution_x, scene.render.resolution_y = 1080, 1440
    if hasattr(him, 'studio'):
        him.studio(scene, arm, line, linear)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(path), compress=True)
    print(len(names), 'actions', len(fig.marks), 'layers of strokes', os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    main(*sys.argv[1:])
