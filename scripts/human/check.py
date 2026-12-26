"""Check outfit switches, floor contact, framing and the evaluated skirt."""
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
    for number in (2, 3, 4, 1):
        rig['Outfit'] = number
        rig.update_tag()
        bpy.context.view_layer.update()
        visible = {int(obj.name[2]) for obj in rig.children if obj.visible_get()}
        assert visible == {0, number}, (label, number, visible)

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
    for obj in (inside[0], scene.objects['M 0 | body']):
        body = obj.evaluated_get(graph)
        coords = np.empty(len(body.data.vertices) * 3, dtype='f')
        body.data.vertices.foreach_get('co', coords)
        assert np.isfinite(coords).all()
        pts = coords.reshape(-1, 3)
        highest = body.matrix_world @ Vector(pts[pts[:, 2].argmax()])
        assert world_to_camera_view(scene, scene.camera, highest).y < 1, (frame, obj.name)
    skirt = BVHTree.FromObject(panel, graph)
    for obj in inside:
        overlap = skirt.overlap(BVHTree.FromObject(obj, graph))
        if overlap:
            contacts.append((frame, obj.name, len(overlap)))
print('Panel intersections (frame, mesh, triangle pairs)', contacts)
assert not contacts, 'Skirt clipping during fitting sequence'
