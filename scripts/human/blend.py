"""Build an editable Blender fitting scene from export.mjs, in meters."""
import json
import sys
from pathlib import Path

import bpy
import _cycles
import numpy as np
from mathutils import Matrix, Quaternion, Vector

source, destination = map(Path, sys.argv[sys.argv.index('--') + 1:])
data = json.loads((source / 'index.json').read_text())
raw = np.memmap(source / 'meshes.bin', mode='r', dtype='u1')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_end = 145
scene.unit_settings.system = 'METRIC'
for frame, name in data['markers'].items():
    scene.timeline_markers.new(name, frame=int(frame))

# Y up, facing +Z in the renderer. Blender is Z up, facing -Y.
basis = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
xyz = np.array(basis.to_3x3(), dtype='f').T


def read(ref, width=1, dtype='f'):
    offset, length = ref
    return np.frombuffer(raw, dtype=dtype, count=length, offset=offset).reshape(-1, width)


def collection(parent, name):
    c = bpy.data.collections.new(name)
    parent.children.link(c)
    return c


def add(parent, name, block):
    obj = bpy.data.objects.new(name, block)
    parent.objects.link(obj)
    return obj


def switch(target, prop, rig, look, hide=False):
    driver = target.driver_add(prop).driver
    var = driver.variables.new()
    var.name = 'outfit'
    var.type = 'SINGLE_PROP'
    var.targets[0].id = rig
    var.targets[0].data_path = '["Outfit"]'
    driver.expression = f'outfit {"!=" if hide else "=="} {look}'


def armature(person, parent, label, offset):
    bones = bpy.data.armatures.new(label)
    rig = add(parent, label, bones)
    rig.location.x = offset
    rig['Outfit'] = 1
    choices = ', '.join(f'{i + 1} {s}' for i, s in enumerate(person['looks']))
    rig.id_properties_ui('Outfit').update(min=1, max=len(person['looks']), default=1, description=choices)
    rig['Wardrobe'] = choices
    bones.display_type = 'OCTAHEDRAL'
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    names, parents = person['names'], person['parents']
    points = [basis @ Vector(v) for v in person['pivots']]
    for i, name in enumerate(names):
        b = bones.edit_bones.new(name)
        b.head = points[i]
        child = next((j for j, p in enumerate(parents) if p == i), None)
        delta = points[child] - b.head if child is not None else Vector((0, 0, 0))
        if name == 'root':
            delta = Vector((0, 0.16, 0))
        elif name == 'head':
            delta = Vector((0, 0, 0.15))
        elif name.startswith('hand'):
            delta = points[names.index('middle1' + name[-1])] - b.head
        elif delta.length < 0.001:
            delta = Vector((0, -0.014, 0))
            if '3' in name or name.startswith('toes'):
                delta = (b.head - points[parents[i]]) * 0.75
        b.tail = b.head + delta
        if parents[i] >= 0:
            b.parent = bones.edit_bones[names[parents[i]]]
    bpy.ops.object.mode_set(mode='OBJECT')
    # The engine matrices transform the bind pose directly. Compute the
    # local transforms in Blender's own bone axes, including parent roll.
    rest = [bones.bones[n].matrix_local.copy() for n in names]
    inv = [r.inverted() for r in rest]
    for f, ref in person['animation']:
        skin = [basis @ Matrix(rows).to_4x4() @ basis.transposed()
                for rows in read(ref, 12).reshape(-1, 3, 4)]
        for i, n in enumerate(names):
            p = rig.pose.bones[n]
            local = skin[parents[i]].inverted() @ skin[i] if parents[i] >= 0 else skin[i]
            loc, q, scale = (inv[i] @ local @ rest[i]).decompose()
            # Both figures turn in towards the studio camera. Carry their
            # gaze partway back towards the lens, keeping the eye darts.
            if n in ('eyeL', 'eyeR'):
                up = inv[i].to_3x3() @ Vector((0, 0, 1))
                q = Quaternion(up, -0.27 if offset < 0 else 0.23) @ q
            if q.dot(p.rotation_quaternion) < 0:
                q.negate()
            p.rotation_quaternion = q
            p.location = loc
            p.scale = scale
            # Offset the second figure's blink without shifting its gait.
            frame = max(1, f - 9) if offset > 0 and n.startswith('lid') else f
            p.keyframe_insert('rotation_quaternion', frame=frame, group=n)
            if n in ('root', 'hips') or n.startswith(('brow', 'lip')):
                p.keyframe_insert('location', frame=f, group=n)
    rig.animation_data.action.name = label + ' | fitting sequence'
    return rig


def image_node(tree, spec, color=True, y=420):
    t = tree.nodes.new('ShaderNodeTexImage')
    t.location = (-1130, y)
    t.image = bpy.data.images.load(str(source / spec['file']), check_existing=True)
    if not color:
        t.image.colorspace_settings.name = 'Non-Color'
    if spec['scale'] != [1, 1] or spec['invertV']:
        uv = tree.nodes.new('ShaderNodeTexCoord')
        mapping = tree.nodes.new('ShaderNodeMapping')
        sx, sy = spec['scale']
        mapping.inputs['Scale'].default_value = (sx, -sy if spec['invertV'] else sy, 1)
        if spec['invertV']:
            mapping.inputs['Location'].default_value.y = 1
        tree.links.new(uv.outputs['UV'], mapping.inputs['Vector'])
        tree.links.new(mapping.outputs[0], t.inputs[0])
        uv.location = (-1620, y)
        mapping.location = (-1400, y)
    return t


def viewport_image(mat, spec):
    tree = mat.node_tree
    color = np.array(spec['color'], dtype='f')
    tex = spec['map']
    if tex:
        node = next(n for n in tree.nodes if n.type == 'TEX_IMAGE' and n.image.name == tex['file'])
        if np.all(color == 1) and not tex['invertV']:
            tree.nodes.active = node
            return
        w, h = node.image.size
        pixels = np.empty(w * h * 4, dtype='f')
        node.image.pixels.foreach_get(pixels)
        pixels = pixels.reshape(h, w, 4)
        if tex['invertV']:
            pixels = pixels[::-1].copy()
    else:
        w = h = 4
        pixels = np.ones((h, w, 4), dtype='f')
    pixels[:, :, :3] *= color
    img = bpy.data.images.new('Preview | ' + mat.name, width=w, height=h)
    img.pixels.foreach_set(pixels.ravel())
    img.pack()
    preview = tree.nodes.new('ShaderNodeTexImage')
    preview.location = (-580, 610)
    preview.label = 'Solid viewport only'
    preview.image = img
    tree.nodes.active = preview


def panel_detail(tree):
    # The skirt is a loft with its own UVs. Follow the 13 flutes cut by
    # skirtParts, easing in from the waist. Keep the field periodic across
    # the center seam. The image travels with the cloth through every pose.
    width, height = 1536, 768
    u = (np.arange(width) + 0.5) / width
    v = (np.arange(height)[:, None] + 0.5) / height
    angle = 2 * np.pi * u
    fold = 13 * angle + 2 * np.sin(3 * angle) + 0.55 * np.sin(5 * angle + 6 * v)
    gathering = np.clip((v - 0.08) * 1.45, 0, 1)
    h = gathering * (0.17 * np.sin(fold) - 0.065 * np.cos(2 * fold))
    h += 0.075 * np.sin(23 * angle + 8 * v) * np.exp(-((v - 0.15) / 0.07)**2)
    # Two pressed side seams and a row of stitches just above the hem.
    h -= 0.065 * np.exp(-(np.cos(angle) / 0.013)**2)
    for at in (0.066, 0.968):
        h -= 0.055 * np.exp(-((v - at) / 0.003)**2)
        h += 0.035 * np.exp(-((v - at + 0.004) / 0.0018)**2) * np.sin(340 * angle)**2
    pixels = np.ones((height, width, 4), dtype='f')
    pixels[:, :, 0] = 0.5 + h
    pixels[:, :, 1] = 0.5 - 0.09 * h
    pixels[:, :, 2] = 0.65
    img = bpy.data.images.new('Skirt | folds and seams', width=width, height=height)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(pixels.ravel())
    img.pack()
    atlas = tree.nodes.new('ShaderNodeTexImage')
    atlas.image = img
    atlas.location = (-1130, -110)
    atlas.extension = 'EXTEND'
    uv = tree.nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'Panel'
    uv.location = (-1400, -110)
    tree.links.new(uv.outputs[0], atlas.inputs[0])
    return atlas


def surface(tree, bs, spec):
    # Convert the renderer's lobe weights to Principled. A specular level
    # of 0.5 is the default dielectric reflection in Blender. Its sheen
    # covers a wider angle than the engine's grazing fabric response.
    bs.inputs['Specular IOR Level'].default_value = 0.5 * spec['specular']
    bs.inputs['Coat Weight'].default_value = spec['coat']
    bs.inputs['Coat Roughness'].default_value = spec['coatRoughness']
    bs.inputs['Sheen Weight'].default_value = 0.16 * spec['sheen']
    bs.inputs['Sheen Tint'].default_value = (*spec['sheenColor'], 1)
    bs.inputs['Sheen Roughness'].default_value = spec['sheenRoughness']
    if spec['subsurface']:
        bs.inputs['Subsurface Weight'].default_value = 0.24 * spec['subsurface']
        bs.inputs['Subsurface Scale'].default_value = 0.004
        bs.inputs['Subsurface Radius'].default_value = spec['scatter']
    if spec['name'] == 'skin':
        bs.inputs['Specular IOR Level'].default_value = 0.28
    if spec['name'] in ('leather', 'leather trims'):
        bs.inputs['Specular IOR Level'].default_value = 0.28
        bs.inputs['Coat Weight'].default_value = 0.08
    if spec['name'] == 'dress':
        # The fitting skirt and dress use a matte fabric.
        bs.inputs['Roughness'].default_value = 0.76
        bs.inputs['Specular IOR Level'].default_value = 0.24
    if spec['name'] == 'hair':
        bs.inputs['Anisotropic'].default_value = 0.55

    # Same packed channels as the human's detailMap in the game. The
    # folds and skin creases follow the cut's UVs, while weave and pores
    # use a separate, much finer repeat.
    panel = spec['name'] == 'dress'
    detail = panel or spec['detail']
    if detail:
        atlas = panel_detail(tree) if panel else image_node(tree, spec['detail'], False, -110)
        atlas.label = 'Relief / roughness / grain'
        channels = tree.nodes.new('ShaderNodeSeparateColor')
        channels.location = (-785, -110)
        tree.links.new(atlas.outputs[0], channels.inputs[0])
        rough = tree.nodes.new('ShaderNodeMath')
        rough.operation = 'MULTIPLY'
        rough.use_clamp = True
        rough.inputs[1].default_value = 2 * bs.inputs['Roughness'].default_value
        rough.location = (-300, 0)
        tree.links.new(channels.outputs['Green'], rough.inputs[0])
        tree.links.new(rough.outputs[0], bs.inputs['Roughness'])
        relief = tree.nodes.new('ShaderNodeBump')
        relief.location = (-535, -220)
        relief.inputs['Distance'].default_value = 0.016 if panel else abs(spec['relief'])
        relief.inputs['Strength'].default_value = 0.85
        tree.links.new(channels.outputs['Red'], relief.inputs['Height'])
        tree.links.new(relief.outputs[0], bs.inputs['Normal'])
    if spec['bump']:
        tile = image_node(tree, spec['bump'], False, -585)
        bump = tree.nodes.new('ShaderNodeBump')
        bump.location = (-255, -425)
        bump.inputs['Distance'].default_value = min(0.001, abs(spec['depth']))
        bump.inputs['Strength'].default_value = 0.45
        if detail:
            tree.links.new(channels.outputs['Blue'], bump.inputs['Strength'])
            tree.links.new(relief.outputs[0], bump.inputs['Normal'])
        tree.links.new(tile.outputs[0], bump.inputs['Height'])
        tree.links.new(bump.outputs[0], bs.inputs['Normal'])
        if spec['coat']:
            tree.links.new(bump.outputs[0], bs.inputs['Coat Normal'])


def material(spec, label):
    name = label + ' | ' + spec['name']
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*spec['color'], 1)
    tree = mat.node_tree
    bs = tree.nodes.get('Principled BSDF')
    bs.location = (160, 200)
    tree.nodes.get('Material Output').location = (500, 200)
    bs.inputs['Roughness'].default_value = spec['roughness']
    bs.inputs['Metallic'].default_value = spec['metalness']
    bs.inputs['Alpha'].default_value = spec['opacity']
    ao = tree.nodes.new('ShaderNodeVertexColor')
    ao.layer_name = 'Tint'
    ao.location = (-790, 335)

    def multiply(a, b, x):
        mix = tree.nodes.new('ShaderNodeMixRGB')
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1
        tree.links.new(a, mix.inputs[1])
        if isinstance(b, list):
            mix.inputs[2].default_value = (*b, 1)
        else:
            tree.links.new(b, mix.inputs[2])
        mix.location = (x, 240)
        return mix.outputs[0]

    value = multiply(ao.outputs[0], spec['color'], -570)
    if spec['map']:
        t = image_node(tree, spec['map'])
        value = multiply(value, t.outputs[0], -300)
        if spec['name'] == 'hair':
            tree.links.new(t.outputs['Alpha'], bs.inputs['Alpha'])
    surface(tree, bs, spec)
    tree.links.new(value, bs.inputs['Base Color'])
    if spec['name'] == 'skin':
        # The skin map also paints short hair beneath the hair cards.
        # Keep that pigment at the part, without the wet reflection.
        crown = tree.nodes.new('ShaderNodeAttribute')
        crown.attribute_name = 'Scalp'
        crown.location = (90, 720)
        roots = tree.nodes.new('ShaderNodeBsdfDiffuse')
        roots.location = (130, 420)
        tree.links.new(value, roots.inputs['Color'])
        mix = tree.nodes.new('ShaderNodeMixShader')
        mix.location = (510, 420)
        output = tree.nodes.get('Material Output')
        output.location = (765, 420)
        tree.links.new(crown.outputs['Fac'], mix.inputs[0])
        tree.links.new(bs.outputs[0], mix.inputs[1])
        tree.links.new(roots.outputs[0], mix.inputs[2])
        tree.links.new(mix.outputs[0], output.inputs['Surface'])
    # Solid texture view ignores the shader graph. Supply its active
    # image explicitly so the bump map doesn't replace the garment color.
    viewport_image(mat, spec)
    return mat


def mask(obj, all_faces, visible, look, rig):
    # Store the exact *face* selection. A vertex mask would create gaps at
    # cuffs where a drawn triangle shares corners with a hidden one.
    def ids(faces):
        return np.ascontiguousarray(faces).view('V12').ravel()
    hidden = ~np.isin(ids(all_faces), ids(read(visible, 3, 'I')))
    if not hidden.any():
        return
    name = 'Covered ' + str(look)
    attr = obj.data.attributes.new(name, 'BOOLEAN', 'FACE')
    attr.data.foreach_set('value', hidden)
    group = bpy.data.node_groups.get(name)
    if not group:
        group = bpy.data.node_groups.new(name, 'GeometryNodeTree')
        for direction in ('INPUT', 'OUTPUT'):
            group.interface.new_socket(name='Geometry', in_out=direction, socket_type='NodeSocketGeometry')
        get = group.nodes.new('GeometryNodeInputNamedAttribute')
        get.data_type = 'BOOLEAN'
        get.inputs['Name'].default_value = name
        delete = group.nodes.new('GeometryNodeDeleteGeometry')
        delete.domain = 'FACE'
        incoming = group.nodes.new('NodeGroupInput')
        outgoing = group.nodes.new('NodeGroupOutput')
        incoming.location = (-250, 200)
        get.location = (-250, 0)
        outgoing.location = (250, 200)
        group.links.new(incoming.outputs[0], delete.inputs[0])
        group.links.new(get.outputs[0], delete.inputs['Selection'])
        group.links.new(delete.outputs[0], outgoing.inputs[0])
    mod = obj.modifiers.new(name, 'NODES')
    mod.node_group = group
    for key in ('show_viewport', 'show_render'):
        switch(mod, key, rig, look)


def correctives(obj, points, samples):
    # Retain keys only where a linear interpolation would miss the
    # measured correction by more than 1 mm.
    if not samples:
        return
    deltas = np.zeros((len(samples), len(points), 3), dtype='f')
    for i, (_, ref) in enumerate(samples):
        key = read(ref, 4)
        deltas[i, key[:, 0].astype(int)] = key[:, 1:] @ xyz
    if np.abs(deltas).max() < 0.0005:
        return
    frames = np.array([f for f, _ in samples])
    keep = {0, len(samples) - 1}

    def refine(a, b):
        if b <= a + 1:
            return
        k = ((frames[a+1:b] - frames[a]) / (frames[b] - frames[a])).astype('f')
        predicted = deltas[a] + (deltas[b] - deltas[a]) * k[:, None, None]
        error = np.abs(predicted - deltas[a+1:b]).max(axis=(1, 2))
        if error.max() > 0.001:
            mid = a + 1 + error.argmax()
            keep.add(mid)
            refine(a, mid)
            refine(mid, b)
    refine(0, len(frames) - 1)
    obj.shape_key_add(name='Bind')
    ordered = sorted(keep)
    for j, i in enumerate(ordered):
        if np.abs(deltas[i]).max() < 0.00005:
            continue
        k = obj.shape_key_add(name='Fit %03d' % frames[i], from_mix=False)
        k.data.foreach_set('co', (points + deltas[i]).ravel())
        for neighbor in range(max(0, j-1), min(j+2, len(ordered))):
            k.value = float(neighbor == j)
            k.keyframe_insert('value', frame=int(frames[ordered[neighbor]]))
    keys = obj.data.shape_keys
    keys.name = obj.name + ' | fit'
    if not keys.animation_data:
        return
    for curve in keys.animation_data.action.fcurves:
        for point in curve.keyframe_points:
            point.interpolation = 'LINEAR'


def hair_fibres(obj, uv, color, kind):
    # The engine builds each lock as a strip of vertex pairs. Trace its
    # two long edges *after* the armature. This keeps the fine silhouettes
    # attached even to deforming brows and moving jaws.
    mesh = obj.data
    ends = np.empty(len(mesh.edges) * 2, dtype='i')
    mesh.edges.foreach_get('vertices', ends)
    long_edges = np.abs(ends[::2] - ends[1::2]) == 2
    mesh.attributes.new('Lock edge', 'BOOLEAN', 'EDGE').data.foreach_set('value', long_edges)
    rng = np.random.default_rng(26)
    v = uv[:, 1]
    lock = np.cumsum(v[::2] == 0).repeat(2) - 1
    strand = 2 * lock + np.arange(len(v)) % 2
    spread = rng.uniform(0.25, 1, strand.max() + 1)[strand]
    length = {'hair': 0.004, 'beard': 0.002, 'brows': 0.0007}[kind]
    lift = length * spread * np.sqrt(v) * (0.85 + 0.15 * np.cos(12 * v + spread * 8))
    radius = (0.000042 + 0.000028 * spread) * np.clip(1 - v**3, 0.04, 1)
    for attr, values in (('Lift', lift), ('Radius', radius)):
        mesh.attributes.new(attr, 'FLOAT', 'POINT').data.foreach_set('value', values.astype('f'))
    mat = bpy.data.materials.new(obj.name + ' | strands')
    mat.use_nodes = True
    shader = mat.node_tree
    shader.nodes.remove(shader.nodes.get('Principled BSDF'))
    hair = shader.nodes.new('ShaderNodeBsdfHairPrincipled')
    hair.parametrization = 'COLOR'
    hair.inputs['Color'].default_value = (*color, 1)
    hair.inputs['Roughness'].default_value = 0.4
    shader.links.new(hair.outputs[0], shader.nodes.get('Material Output').inputs[0])

    tree = bpy.data.node_groups.new(obj.name + ' | strands', 'GeometryNodeTree')
    for direction in ('INPUT', 'OUTPUT'):
        tree.interface.new_socket(name='Geometry', in_out=direction, socket_type='NodeSocketGeometry')

    def node(kind, x, y):
        n = tree.nodes.new(kind)
        n.location = (x, y)
        return n

    def field(name, x, y):
        n = node('GeometryNodeInputNamedAttribute', x, y)
        n.data_type = 'BOOLEAN' if name == 'Lock edge' else 'FLOAT'
        n.inputs['Name'].default_value = name
        return n.outputs[0]

    source = node('NodeGroupInput', -930, 260).outputs[0]
    normal = node('GeometryNodeInputNormal', -930, -110)
    scale = node('ShaderNodeVectorMath', -700, -110)
    scale.operation = 'SCALE'
    link = tree.links.new
    link(normal.outputs[0], scale.inputs[0])
    link(field('Lift', -930, -260), scale.inputs['Scale'])
    offset = node('GeometryNodeSetPosition', -485, 80)
    link(source, offset.inputs[0])
    link(scale.outputs[0], offset.inputs['Offset'])
    trace = node('GeometryNodeMeshToCurve', -280, 80)
    link(offset.outputs[0], trace.inputs[0])
    link(field('Lock edge', -490, -190), trace.inputs['Selection'])
    taper = node('GeometryNodeSetCurveRadius', -80, 80)
    link(trace.outputs[0], taper.inputs[0])
    link(field('Radius', -280, -190), taper.inputs['Radius'])
    assign = node('GeometryNodeSetMaterial', 130, 80)
    assign.inputs['Material'].default_value = mat
    link(taper.outputs[0], assign.inputs[0])
    join = node('GeometryNodeJoinGeometry', 360, 260)
    link(source, join.inputs[0])
    link(assign.outputs[0], join.inputs[0])
    link(join.outputs[0], node('NodeGroupOutput', 580, 260).inputs[0])
    obj.modifiers.new('Fine strands', 'NODES').node_group = tree


def piece(item, parent, rig, person, label):
    look = item['look']
    name = f"{label} {look} | {item['name']}"
    mesh = bpy.data.meshes.new(name)
    obj = add(parent, name, mesh)
    obj.parent = rig
    if look:
        for prop in ('hide_render', 'hide_viewport'):
            switch(obj, prop, rig, look, hide=True)
    pts = np.ascontiguousarray(read(item['p'], 3) @ xyz)
    tris = read(item['triangles'], 3, 'I')
    mesh.from_pydata(pts.tolist(), [], tris.tolist(), shade_flat=False)
    mesh.update()
    if item['name'] == 'body':
        # In bind space, so the mask moves with every nod and turn.
        crown = mesh.attributes.new('Scalp', 'FLOAT', 'POINT')
        height = pts[:, 2]
        crown.data.foreach_set('value', np.clip((height - height.max() + 0.052) / 0.014, 0, 1))
    for m in item['materials']:
        mesh.materials.append(material(m, label))
    indices = np.zeros(len(tris), dtype='i')
    for g in item['groups']:
        i = g['start'] // 3
        indices[i:i+g['count']//3] = g['materialIndex']
    mesh.polygons.foreach_set('material_index', indices)
    uv = mesh.uv_layers.new(name='UVMap')
    uv.data.foreach_set('uv', read(item['uv'], 2)[tris.ravel()].ravel())
    if 'skirtStart' in item:
        # The dress bodice shares a material with its skirt but uses the
        # skin layout. Sample a constant point there to keep it smooth.
        panel_uv = read(item['uv'], 2).copy()
        panel_uv[:item['skirtStart']] = (0.5, 0.03)
        layer = mesh.uv_layers.new(name='Panel')
        layer.data.foreach_set('uv', panel_uv[tris.ravel()].ravel())
        mesh.uv_layers.active_index = 0
        mesh.uv_layers[0].active_render = True
    tint = mesh.color_attributes.new(name='Tint', type='FLOAT_COLOR', domain='POINT')
    rgb = np.ones((len(pts), 4), dtype='f')
    rgb[:, :3] = read(item['color'], 3)
    tint.data.foreach_set('color', rgb.ravel())
    names = person['names']
    groups = [obj.vertex_groups.new(name=n) for n in names]
    weights = read(item['weights'], 4)
    joints = read(item['joints'], 4, 'H')
    for slot in range(4):
        for v in np.flatnonzero(weights[:, slot]):
            groups[joints[v, slot]].add([int(v)], float(weights[v, slot]), 'REPLACE')
    correctives(obj, pts, item['keys'])
    deform = obj.modifiers.new('Skin', 'ARMATURE')
    deform.object = rig
    deform.use_deform_preserve_volume = True
    if item['name'] in ('hair', 'beard', 'brows'):
        hair_fibres(obj, read(item['uv'], 2), item['materials'][0]['color'], item['name'])
    for n, ref in item['masks'].items():
        mask(obj, tris, ref, int(n), rig)
    return obj


def plant_feet(shoes):
    # The fitting sequence blends the hip translation linearly, whereas
    # knee flexion shortens the legs along an arc. Align to the evaluated
    # sole after interpolation. The shoes on each rig share a sole height.
    # Record all samples before keying, so no frame inherits an earlier lift.
    corrections = []
    for frame in range(scene.frame_start, scene.frame_end + 1):
        scene.frame_set(frame)
        graph = bpy.context.evaluated_depsgraph_get()
        for obj in shoes:
            shoe = obj.evaluated_get(graph)
            coords = np.empty(len(shoe.data.vertices) * 3, dtype='f')
            shoe.data.vertices.foreach_get('co', coords)
            height = coords[2::3].min()
            # Allow for flight during the transition into a run.
            if 37 <= frame <= 61 and height > 0:
                height = 0
            corrections.append((obj.parent, frame, -height))
    for rig, frame, offset in corrections:
        rig.location.z = offset
        rig.keyframe_insert('location', index=2, frame=frame, group='Floor contact')
    scene.frame_set(1)


rigs = []
for person, label, offset in zip(data['people'], ('F', 'M'), (-0.55, 0.55)):
    folder = collection(scene.collection, label + ' | ' + person['sex'].title())
    rig = armature(person, folder, label + ' | Outfit control', offset)
    rig.rotation_euler.z = 0.43 if label == 'F' else -0.45
    rig.location.y = -0.065 if label == 'F' else 0.065
    rigs.append(rig)
    folders = [collection(folder, f'{label}{i}   {name}')
               for i, name in enumerate(['Figure', *person['looks']])]
    for item in person['pieces']:
        print('Binding', label, item['name'], flush=True)
        piece(item, folders[item['look']], rig, person, label)

plant_feet([scene.objects['F 1 | boots'], scene.objects['M 1 | sneakers']])
studio = collection(scene.collection, 'Studio')
scene.world = bpy.data.worlds.new('Soft fill')
scene.world.color = (0.105, 0.12, 0.15)


def aim(obj, location, focus):
    obj.location = location
    obj.rotation_euler = (Vector(focus) - Vector(location)).to_track_quat('-Z', 'Y').to_euler()


def area(name, location, watts, size, color):
    lamp = bpy.data.lights.new(name, 'AREA')
    lamp.energy, lamp.shape, lamp.size, lamp.color = watts, 'DISK', size, color
    aim(add(studio, name, lamp), location, (0, 0, 1))


area('Window', (-3.5, -2.8, 3.4), 495, 3.1, (1, 0.91, 0.82))
area('Bounce', (3.2, -1.9, 2.4), 85, 4.0, (0.79, 0.89, 1))
area('Overhead', (1.9, 1.6, 4.2), 230, 3.4, (1, 0.95, 0.89))
camera = add(studio, 'Fitting camera', bpy.data.cameras.new('Portrait'))
camera.data.type = 'PERSP'
camera.data.lens = 72
aim(camera, (0, -5.55, 1.52), (0, 0, 1.055))
scene.camera = camera
# Curve the studio floor into the wall, keeping the horizon out of the
# portrait even when the camera is brought up to eye level.
floor = bpy.data.meshes.new('Backdrop')
profile = [(-12, 0)] + [(1.45 + np.sin(a), 1 - np.cos(a))
                       for a in np.linspace(0, np.pi / 2, 25)] + [(2.45, 8)]
floor.from_pydata([(x, y, z) for y, z in profile for x in (-12, 12)], [],
                  [(i, i+1, i+3, i+2) for i in range(0, 2 * len(profile)-2, 2)],
                  shade_flat=False)
mat = bpy.data.materials.new('Warm grey paper')
mat.diffuse_color = (0.14, 0.136, 0.122, 1)
mat.roughness = 0.94
floor.materials.append(mat)
add(studio, 'Floor', floor)
studio.hide_viewport = True
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.cycles.transparent_max_bounces = 16
scene.cycles.use_denoising = _cycles.with_openimagedenoise
scene.render.resolution_x = 1320
scene.render.resolution_y = 1200
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = '//fitting-'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.frame_set(1)
bpy.context.view_layer.objects.active = rigs[0]
rigs[0].select_set(True)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.shading.type = 'SOLID'
            space.shading.light = 'STUDIO'
            space.shading.color_type = 'TEXTURE'
            space.shading.show_cavity = False
            space.shading.show_specular_highlight = False
            space.region_3d.view_perspective = 'PERSP'
            space.region_3d.view_rotation = camera.rotation_euler.to_quaternion()
            space.region_3d.view_distance = 3.45
            space.region_3d.view_location = (0, 0, 1.06)
        elif area.type == 'PROPERTIES':
            area.spaces.active.context = 'OBJECT'
notes = bpy.data.texts.new('READ ME')
notes.write("""MADNESS ENGINE   /   HUMAN FITTING STUDIO

Choose F or M | Outfit control in the Outliner. In Object Properties >
Custom Properties, change Outfit from 1 to 9. Each selection restores the
appropriate skin and shirt faces. Wardrobe lists the choices for that rig.

01  Denim and skirt / Layered jacket    06  Varsity and jeans
02  Casual leather jacket               07  Camp shirt and shorts
03  Business suit                       08  Rollneck with skirt / trousers
04  Dress / Gi                          09  Hoodie and joggers
05  Field jacket and chinos

Play frames 1 through 145 at 24 fps. The markers identify the fitting poses.
For editing, turn overlays on with Shift Alt Z and select the armature.
The meshes have their original UVs, weights and uncut geometry. The Covered
modifiers hide only the faces removed by the engine for each combination.
Bind is the unposed cut. Fit keys are corrections for this sequence.
For new animation, unlink the fitting action from the rig and each Key
data block and reset key values. Custom poses need fresh fit checks.

F12 uses the packed maps, studio lights and camera. The solid viewport
gives a faster geometry preview. The original model and movements are from
madness-engine. The base mesh and weights are from MakeHuman (CC0).
""")
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(destination.resolve()), compress=True)
