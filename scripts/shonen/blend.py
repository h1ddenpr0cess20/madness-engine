"""
Blender helpers for the shonen pipeline: moving between the engine's frame and
Blender's, making and reading meshes quickly, and rendering preview sheets.

The engine is y up, facing +z; Blender is z up, and a figure there faces −y
(front view). So engine (x, y, z) is Blender (x, −z, y).
"""

import math
import os

import bpy
import numpy as np
from mathutils import Vector


def to_blender(P):
    P = np.asarray(P, float)
    return np.stack([P[..., 0], -P[..., 2], P[..., 1]], axis=-1)


def from_blender(P):
    P = np.asarray(P, float)
    return np.stack([P[..., 0], P[..., 2], -P[..., 1]], axis=-1)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mesh_object(name, verts, faces, collection=None, engine=True):
    """A mesh object from vertices (N×3, the engine's frame unless `engine` is false) and polygons (M×k)."""
    V = to_blender(verts) if engine else np.asarray(verts, float)
    F = np.asarray(faces, dtype=np.int64)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    k = F.shape[1]
    me.loops.add(len(F) * k)
    me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set('loop_start', np.arange(0, len(F) * k, k, dtype=np.int32))
    me.update(calc_edges=True)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    (collection or bpy.context.scene.collection).objects.link(ob)
    return ob


def verts_of(ob, engine=True, evaluated=False):
    """An object's vertices in world space (the engine's frame unless `engine` is false)."""
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data if evaluated else ob.data
    V = np.empty(len(me.vertices) * 3, dtype=np.float64)
    me.vertices.foreach_get('co', V)
    V = V.reshape(-1, 3)
    M = np.array(ob.matrix_world)
    V = V @ M[:3, :3].T + M[:3, 3]
    return from_blender(V) if engine else V


def set_verts(ob, verts, engine=True):
    V = to_blender(verts) if engine else np.asarray(verts, float)
    ob.data.vertices.foreach_set('co', V.astype(np.float32).ravel())
    ob.data.update()


def set_normals(ob, normals, engine=True):
    """Smooth shading by the given vertex normals (the engine's frame unless `engine` is false)."""
    N = to_blender(normals) if engine else np.asarray(normals, float)
    me = ob.data
    for p in me.polygons:
        p.use_smooth = True
    me.normals_split_custom_set_from_vertices([tuple(n) for n in N])


def flipped(ob, normals, engine=True):
    """How many faces wind against the vertex normals given: a fold the decimation left."""
    N = to_blender(normals) if engine else np.asarray(normals, float)
    me = ob.data
    V = np.array([v.co[:] for v in me.vertices])
    count = 0
    for p in me.polygons:
        ids = list(p.vertices)
        fn = np.cross(V[ids[1]] - V[ids[0]], V[ids[2]] - V[ids[0]])
        if np.dot(fn, N[ids].sum(0)) < 0:
            count += 1
    return count


def triangles_of(ob):
    """An object's faces as triangles (M×3 vertex indices) and which polygon each came from."""
    me = ob.data
    me.calc_loop_triangles()
    T = np.empty(len(me.loop_triangles) * 3, dtype=np.int32)
    me.loop_triangles.foreach_get('vertices', T)
    P = np.empty(len(me.loop_triangles), dtype=np.int32)
    me.loop_triangles.foreach_get('polygon_index', P)
    return T.reshape(-1, 3), P


def select_only(ob):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def apply_modifiers(ob):
    select_only(ob)
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob], selected_editable_objects=[ob]):
        for m in list(ob.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)


def material(name, color, roughness=0.6):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (*color, 1.0)
        bsdf.inputs['Roughness'].default_value = roughness
    return m


# ———————————————————————————————————————————————— previews

VIEWS = {
    'front': (0.0, 0.0),
    'three-quarter': (math.radians(35), math.radians(4)),
    'side': (math.radians(90), 0.0),
    'back': (math.radians(180), 0.0),
    'outside': (math.radians(90), 0.0),
    'below': (math.radians(20), math.radians(-60)),
}


def render_sheet(path, objects=None, views=('front', 'three-quarter', 'side'), focus=None, size=900, shading='STUDIO'):
    """
    Renders each view of the scene with Workbench to `path` (one PNG per view, `-<view>` before .png).
    `focus` is (center y, half height) in meters of the engine's frame: what to frame (default: all of him).
    """
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = shading
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_cavity = False
    scene.display.shading.show_object_outline = False
    scene.display.render_aa = '8'
    scene.render.film_transparent = False
    scene.world = scene.world or bpy.data.worlds.new('World')
    scene.display.shading.background_type = 'VIEWPORT'
    scene.display.shading.background_color = (0.82, 0.84, 0.88)
    cy, half, cx = (*(focus or (0.84, 0.88)), 0.0)[:3]
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    cam_data = bpy.data.cameras.get('preview') or bpy.data.cameras.new('preview')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 2 * half
    cam = bpy.data.objects.get('preview') or bpy.data.objects.new('preview', cam_data)
    if cam.name not in scene.collection.objects:
        scene.collection.objects.link(cam)
    scene.camera = cam
    hidden = []
    if objects is not None:
        for o in scene.objects:
            if o.type == 'MESH' and o not in objects and not o.hide_render:
                o.hide_render = True
                hidden.append(o)
    out = []
    for view in views:
        yaw, pitch = VIEWS[view]
        # Engine: the camera on a circle round him, in front (+z) at yaw 0, turning toward his left (+x).
        d = 4.0
        eye = np.array([cx + d * math.sin(yaw) * math.cos(pitch), cy + d * math.sin(pitch), d * math.cos(yaw) * math.cos(pitch)])
        loc = Vector(to_blender(eye))
        target = Vector(to_blender(np.array([cx, cy, 0.0])))
        cam.location = loc
        cam.rotation_euler = (target - loc).to_track_quat('-Z', 'Y').to_euler()
        base, ext = os.path.splitext(path)
        scene.render.filepath = f'{base}-{view}{ext}'
        bpy.ops.render.render(write_still=True)
        out.append(scene.render.filepath)
    for o in hidden:
        o.hide_render = False
    return out
