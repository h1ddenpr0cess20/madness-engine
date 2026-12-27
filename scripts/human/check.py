"""Check the surface maps, outfit switches, stance, framing and skirt."""
import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from mathutils.bvhtree import BVHTree

scene = bpy.context.scene
assert scene.frame_end == 145
assert all(img.packed_file for img in bpy.data.images if img.type == 'IMAGE')
for label in ('F', 'M'):
    rig = scene.objects[label + ' | Outfit control']
    assert len(rig.data.bones) == 66
    # Check the actual shader connections. A packed but unused detail
    # texture would otherwise pass while all creases disappear.
    for name in ('skin', 'denim', 'leather', 'field', 'linen', 'chino', 'varsity', 'sleeves', 'fleece'):
        tree = bpy.data.materials[label + ' | ' + name].node_tree
        bs = tree.nodes.get('Principled BSDF')
        grain = bs.inputs['Normal'].links[0].from_node
        relief = grain.inputs['Normal'].links[0].from_node
        channels = relief.inputs['Height'].links[0].from_node
        atlas = channels.inputs[0].links[0].from_node.image
        assert atlas.colorspace_settings.name == 'Non-Color'
        assert bs.inputs['Roughness'].is_linked and grain.inputs['Strength'].is_linked
        if name == 'skin':
            assert bs.inputs['Subsurface Weight'].default_value > 0
    for part in ('hair', 'brows', 'beard') if label == 'M' else ('hair', 'brows'):
        obj = scene.objects[f'{label} 0 | {part}']
        assert obj.modifiers['Fine strands'].node_group
        edge = obj.data.attributes['Lock edge']
        traced = np.empty(len(edge.data), dtype=bool)
        edge.data.foreach_get('value', traced)
        assert traced.any() and not traced.all()
    assert rig.id_properties_ui('Outfit').as_dict()['max'] == 9
    for number in (*range(2, 10), 1):
        rig['Outfit'] = number
        rig.update_tag()
        bpy.context.view_layer.update()
        visible = [obj for obj in rig.children if obj.visible_get()]
        assert {int(obj.name.split()[1]) for obj in visible} == {0, number}
        graph = bpy.context.evaluated_depsgraph_get()
        for obj in visible:
            mesh = obj.evaluated_get(graph).data
            assert len(mesh.polygons), obj.name
            if obj.name.endswith((' | skirt', ' | miniSkirt', ' | dress')):
                assert 'Panel' in mesh.uv_layers
            if obj.name.endswith((' | varsityJacket', ' | joggers')):
                secondary = 'sleeves' if obj.name.endswith('Jacket') else 'fleeceRib'
                used = {mesh.materials[p.material_index].name for p in mesh.polygons}
                assert label + ' | ' + secondary in used, obj.name

# These meshes use the same rig-local coordinates. Unlike measuring
# distances to the nearest vertex, triangle overlaps catch the edge of
# the shin going through the turned hem between samples on the cloth.
panel = scene.objects['F 1 | skirt']
inside = [scene.objects['F 0 | body'], scene.objects['F 1 | briefs']]
shoes = [scene.objects['F 1 | boots'], scene.objects['M 1 | sneakers']]
contacts = []
for frame in range(scene.frame_start, scene.frame_end + 1):
    scene.frame_set(frame)
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in shoes:
        shoe = obj.evaluated_get(graph)
        floor = min((shoe.matrix_world @ Vector(v)).z for v in shoe.bound_box)
        assert floor >= -0.0001, (frame, obj.name, floor)
        if not 37 <= frame <= 61:
            assert floor < 0.0001, (frame, obj.name, floor)
    inner_edges = []
    for obj in (inside[0], scene.objects['M 0 | body']):
        body = obj.evaluated_get(graph)
        coords = np.empty(len(body.data.vertices) * 3, dtype='f')
        body.data.vertices.foreach_get('co', coords)
        assert np.isfinite(coords).all()
        pts = coords.reshape(-1, 3)
        row = np.array(body.matrix_world[0])
        x = pts @ row[:3] + row[3]
        inner_edges.append(x.max() if obj == inside[0] else x.min())
        highest = body.matrix_world @ Vector(pts[pts[:, 2].argmax()])
        assert world_to_camera_view(scene, scene.camera, highest).y < 1, (frame, obj.name)
    # The two sets of fingers came together in the seated pose and
    # crossed the center line during the return from the overhead reach.
    assert inner_edges[1] - inner_edges[0] > 0.03, (frame, inner_edges)
    skirt = BVHTree.FromObject(panel, graph)
    for obj in inside:
        overlap = skirt.overlap(BVHTree.FromObject(obj, graph))
        if overlap:
            contacts.append((frame, obj.name, len(overlap)))
print('Panel intersections (frame, mesh, triangle pairs)', contacts)
assert not contacts, 'Skirt clipping during fitting sequence'
