"""Blender, as the pipeline uses it: subdividing, unwrapping, and baking a sculpt onto a game mesh in Cycles."""
import os

import bpy
import numpy as np

from module import halves


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.render.threads_mode = "FIXED"
    scene.render.threads = int(os.environ.get("HERO_THREADS", os.cpu_count()))
    return scene


def model(name, P, faces, uv=None):
    """An object of points and faces (all of as many corners). `uv` is by vertex."""
    mesh = bpy.data.meshes.new(name)
    faces = np.asarray(faces)
    k, n = faces.shape[1], len(faces)
    mesh.vertices.add(len(P))
    mesh.vertices.foreach_set("co", np.asarray(P, np.float32).ravel())
    mesh.loops.add(n * k)
    mesh.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel())
    mesh.polygons.add(n)
    mesh.polygons.foreach_set("loop_start", np.arange(0, n * k, k, dtype=np.int32))
    mesh.update(calc_edges=True)
    mesh.shade_smooth()
    if uv is not None:
        layer = mesh.uv_layers.new(name="UV")
        layer.uv.foreach_set("vector", np.asarray(uv, np.float32)[faces.ravel()].ravel())
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    return ob


def only(ob, *others):
    bpy.ops.object.select_all(action="DESELECT")
    for o in (*others, ob):
        o.select_set(True)
    bpy.context.view_layer.objects.active = ob


def subdivide(P, Q, levels, fields=()):
    """Catmull-Clark: the points and quads, and each of `fields` (one or more numbers a vertex) carried along with them."""
    ob = model("cage", P, Q)
    fields = [np.asarray(f, np.float32).reshape(len(P), -1) for f in fields]
    for i, f in enumerate(fields):
        for c in range(f.shape[1]):
            ob.data.attributes.new(f"f{i}_{c}", "FLOAT", "POINT").data.foreach_set("value", f[:, c].copy())
    mod = ob.modifiers.new("s", "SUBSURF")
    mod.levels = mod.render_levels = levels
    mod.quality = 3
    mod.boundary_smooth = "PRESERVE_CORNERS"
    mesh = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    n = len(mesh.vertices)
    co = np.empty(3 * n, np.float32)
    mesh.vertices.foreach_get("co", co)
    idx = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", idx)
    out = []
    for i, f in enumerate(fields):
        cols = []
        for c in range(f.shape[1]):
            v = np.empty(n, np.float32)
            mesh.attributes[f"f{i}_{c}"].data.foreach_get("value", v)
            cols.append(v)
        out.append(np.stack(cols, 1).astype(float))
    bpy.data.objects.remove(ob)
    return co.reshape(-1, 3).astype(float), idx.reshape(-1, 4), out


def unwrap(P, Q, chart, angle=None, margin=0.004, size=4096):
    """
    UVs for quads cut apart where their charts differ, each laid flat with the least stretch and turned so that up (y)
    is up, all at one scale. Returns the vertices the seams make, as (which vertex each was, its quads, its UVs).
    """
    ob = model("unwrap", P, Q)
    me = ob.data
    only(ob)
    edge = {}
    for f, q in enumerate(Q.tolist()):
        for a, b in zip(q, q[1:] + q[:1]):
            edge.setdefault((min(a, b), max(a, b)), []).append(f)
    seam = np.array([len(edge[k := (min(e), max(e))]) != 2 or chart[edge[k][0]] != chart[edge[k][1]] for e in (tuple(e.vertices) for e in me.edges)])
    me.edges.foreach_set("use_seam", seam)
    me.uv_layers.new(name="UV")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", iterations=60, margin=0.001)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.empty(2 * len(me.loops), np.float32)
    me.uv_layers[0].uv.foreach_get("vector", uv)
    uv = uv.reshape(-1, 4, 2).astype(float)
    # Upright: each island turned to where the height runs up it.
    parts = islands(Q, seam_split(Q, chart, edge))
    for k in range(parts.max() + 1):
        on = parts == k
        a, h = uv[on].reshape(-1, 2), P[Q[on]].reshape(-1, 3)[:, 1]
        g = np.linalg.lstsq(np.c_[a - a.mean(0), np.ones(len(a))], h, rcond=None)[0][:2]
        t = np.arctan2(g[0], g[1])
        c, s = np.cos(t), np.sin(t)
        uv[on] = (uv[on] - a.mean(0)) @ np.array([[c, s], [-s, c]])
    me.uv_layers[0].uv.foreach_set("vector", uv.astype(np.float32).ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=False, scale=True, margin_method="FRACTION", margin=margin, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.empty(2 * len(me.loops), np.float32)
    me.uv_layers[0].uv.foreach_get("vector", uv)
    bpy.data.objects.remove(ob)
    return split(Q, parts, uv.reshape(-1, 4, 2))


def seam_split(Q, chart, edge):
    return [(f[0], f[1]) for f in edge.values() if len(f) == 2 and chart[f[0]] == chart[f[1]]]


def islands(Q, pairs):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    p = np.array(pairs)
    return connected_components(coo_matrix((np.ones(len(p)), (p[:, 0], p[:, 1])), shape=(len(Q),) * 2), directed=False)[1]


def split(Q, part, uv):
    """One vertex for each place on the UVs."""
    key = np.c_[Q.ravel(), np.repeat(part, 4), np.rint(uv.reshape(-1, 2) * 65535)]
    _, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return Q.ravel()[first], inverse.reshape(-1, 4), uv.reshape(-1, 2)[first].astype(float)


def bake(low, high, size, kind="NORMAL", reach=0.01, samples=1, also=(), distance=0.1):
    """
    A Cycles bake of `high` onto `low`'s UVs, as floats, v = 0 in the first row: its normals in the model's space, how
    open to the light it is ("AO", over `distance`), or its point attribute named `kind`. `also` stands by and shades it.
    """
    scene = bpy.context.scene
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    image = bpy.data.images.new("bake", size, size, alpha=False, float_buffer=True, is_data=True)
    paint = bpy.data.materials.new("low")
    paint.use_nodes = True
    node = paint.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    paint.node_tree.nodes.active = node
    low.data.materials.clear()
    low.data.materials.append(paint)
    if kind not in ("NORMAL", "AO"):
        glow = bpy.data.materials.new("glow")
        glow.use_nodes = True
        tree = glow.node_tree
        tree.nodes.clear()
        out, emit, attr = (tree.nodes.new(t) for t in ("ShaderNodeOutputMaterial", "ShaderNodeEmission", "ShaderNodeAttribute"))
        attr.attribute_name = kind
        tree.links.new(attr.outputs["Color"], emit.inputs["Color"])
        tree.links.new(emit.outputs[0], out.inputs[0])
        high.data.materials.clear()
        high.data.materials.append(glow)
    if kind == "AO":
        scene.world = scene.world or bpy.data.worlds.new("w")
        scene.world.light_settings.distance = distance
    only(low, high)
    bpy.ops.object.bake(
        type=kind if kind in ("NORMAL", "AO") else "EMIT", use_selected_to_active=True, cage_extrusion=reach, max_ray_distance=2 * reach,
        margin=0, use_clear=True, **({"normal_space": "OBJECT"} if kind == "NORMAL" else {}))
    out = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(out)
    bpy.data.images.remove(image)
    out = out.reshape(size, size, 4)[..., :3]
    return out * 2 - 1 if kind == "NORMAL" else out


def low_of(mesh):
    return model("low", mesh.P, mesh.F, mesh.uv)


def shot(objects, path, at, frm, fov=28, size=(900, 1100), samples=24):
    """A clay render, to look at a sculpt by. `at` and `frm` as (x, y, z) and (azimuth, elevation, distance)."""
    from mathutils import Matrix, Vector
    scene = bpy.context.scene
    clay = bpy.data.materials.new("clay")
    clay.use_nodes = True
    b = clay.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.42, 0.36, 0.33, 1)
    b.inputs["Roughness"].default_value = 0.45
    for o in objects:
        o.data.materials.clear()
        o.data.materials.append(clay)
        o.hide_render = False
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    az, el, d = frm
    cam.location = Vector(at) + Vector((np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el))) * d
    # (Up is y here, and Blender's own tracking keeps z up.)
    back = (cam.location - Vector(at)).normalized()
    right = Vector((0, 1, 0)).cross(back).normalized()
    cam.rotation_euler = Matrix((right, back.cross(right), back)).transposed().to_euler()
    cam.data.sensor_fit = "VERTICAL"
    cam.data.angle = np.radians(fov)
    scene.collection.objects.link(cam)
    scene.camera = cam
    lights = []
    for loc, power, wide in (((1.6, 2.6, 2.0), 60, 0.5), ((-2.4, 1.8, 0.4), 45, 0.4), ((0.5, 2.2, -2.5), 50, 0.6)):
        l = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA"))
        l.location = loc
        l.rotation_euler = (Vector(at) - l.location).to_track_quat("-Z", "Y").to_euler()
        l.data.energy, l.data.size = power, wide
        scene.collection.objects.link(l)
        lights.append(l)
    scene.world = scene.world or bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.25, 0.27, 0.3, 1)
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for o in (cam, *lights):
        bpy.data.objects.remove(o)
