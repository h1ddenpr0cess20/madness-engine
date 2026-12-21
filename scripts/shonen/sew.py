"""
Stage 3: sews the training gi (garments.py) onto him and lets it fall as cloth does, in Blender's cloth simulator.

    python sew.py <work dir> [--frames 70] [--preview]

The panels are laid round him (head.blend), their seams joined by sewing springs, which pull each pair of points
together until they meet. He is a collider; gravity pulls the cloth down onto him; the waistbands are drawn in to
his waist over the first frames (the pants' drawstring, then the gi's belt), so the extra cloth gathers there in
folds. The pants are sewn and settled first, and the top over them. Then the seams are welded, and the result saved
as dressed.blend.
"""

import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import bmesh  # noqa: E402  (only once bpy is loaded)
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import blend  # noqa: E402
import garments as G  # noqa: E402


def build(name, panels, seams):
    """One mesh of all the panels, laid round him, facing out, with a sewing edge between each seam's pairs."""
    V, F, flat, offsets, spans = [], [], [], {}, {}
    for p in panels:
        V2, T, sp = p.mesh()
        X = p.place(V2)
        # Facing out from him: each panel's triangles wound so (checked, not assumed).
        n = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
        c = X[T].mean(1)
        out = outward(c)
        if np.mean(np.sum(n * out, axis=1)) < 0:
            T = T[:, [0, 2, 1]]
        n = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
        facing = np.mean(np.sum(n * out, axis=1) > 0)
        if facing < 0.97:
            raise SystemExit(f'{p.name}: only {facing:.0%} of its triangles face out from him')
        offsets[p.name] = len(V)
        spans[p.name] = sp
        F.extend((T + len(V)).tolist())
        V.extend(X.tolist())
        flat.extend(V2.tolist())
    sewing = []
    for (pa, ea), (pb, eb) in seams:
        ia = [offsets[pa] + i for i in spans[pa][ea]]
        ib = [offsets[pb] + i for i in spans[pb][eb]]
        assert len(ia) == len(ib), (pa, ea, pb, eb)
        sewing.extend(zip(ia, ib))
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in blend.to_blender(np.array(V))], [tuple(e) for e in sewing], F)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob, np.array(V), sewing, offsets, spans


def outward(P):
    """Away from his middle (his trunk's axis, or above the crotch... a leg's), level."""
    P = np.asarray(P, float)
    c = np.zeros_like(P)
    c[:, 2] = -0.02
    legs = P[:, 1] < G.PANTS['crotch'] + 0.03
    c[legs, 0] = np.sign(P[legs, 0]) * 0.099
    d = P - c
    d[:, 1] = 0
    return d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)


def surface_hits(objects, P, offset):
    """
    For each point, the outermost of the objects' surfaces straight out from his middle toward it, `offset` beyond.
    (Cast from inside him outward, so an arm hanging beyond is never mistaken for his waist.)
    """
    dg = bpy.context.evaluated_depsgraph_get()
    trees = []
    for ob in objects:
        e = ob.evaluated_get(dg)
        me = e.to_mesh()
        verts = [ob.matrix_world @ v.co for v in me.vertices]
        polys = [tuple(p.vertices) for p in me.polygons]
        trees.append(BVHTree.FromPolygons(verts, polys))
        e.to_mesh_clear()
    d = outward(P)
    out = []
    for p, di in zip(P, d):
        start = np.array([0.0, p[1], -0.02])
        best = 0.0
        for t in trees:
            hit = t.ray_cast(Vector(blend.to_blender(start)), Vector(blend.to_blender(di)), 0.5)
            if hit[0] is not None:
                h = blend.from_blender(np.array(hit[0]))
                best = max(best, float(np.dot(h - start, di)))
        out.append(start + di * (best + offset))
    return np.array(out)


def shoulder_top(body, x):
    """The top of his shoulder at x: the highest point of him there, below his jaw and ears."""
    dg = bpy.context.evaluated_depsgraph_get()
    e = body.evaluated_get(dg)
    best = None
    for z in np.linspace(-0.09, 0.05, 15):
        o = blend.to_blender(np.array([x, 1.47, z]))
        hit = e.ray_cast(Vector(o), Vector((0, 0, -1)), distance=0.4)
        if hit[0]:
            h = blend.from_blender(np.array(hit[1]))
            if best is None or h[1] > best[1]:
                best = h
    return best


def cloth(ob, pin_group, mass=0.3, tension=15, bending=0.5, shrink=0.0, quality=8, self_collide=True):
    mod = ob.modifiers.new('cloth', 'CLOTH')
    s = mod.settings
    s.quality = quality
    s.mass = mass
    s.air_damping = 1.0
    s.bending_model = 'ANGULAR'
    s.tension_stiffness = tension
    s.compression_stiffness = tension
    s.shear_stiffness = tension
    s.bending_stiffness = bending
    s.tension_damping = 5
    s.compression_damping = 5
    s.shear_damping = 5
    s.bending_damping = 0.5
    s.use_sewing_springs = True
    s.sewing_force_max = 2.0
    s.vertex_group_mass = pin_group
    s.pin_stiffness = 1.0
    s.shrink_min = shrink
    c = mod.collision_settings
    c.collision_quality = 4
    c.distance_min = 0.003
    c.use_self_collision = self_collide
    c.self_distance_min = 0.0025
    c.self_friction = 5
    c.self_impulse_clamp = 0.0
    return mod


def simulate(ob, mod, frames):
    scene = bpy.context.scene
    mod.point_cache.frame_start = 1
    mod.point_cache.frame_end = frames
    scene.frame_start, scene.frame_end = 1, frames
    t = time.time()
    for f in range(1, frames + 1):
        scene.frame_set(f)
        if f % 10 == 0:
            print(f'  {ob.name}: frame {f}/{frames} ({time.time() - t:.0f}s)', flush=True)
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg)
    V = np.array([v.co[:] for v in e.data.vertices])
    return blend.from_blender(V)


def cinch(ob, V, pinned, targets, frames=24):
    """The pinned waistband drawn in to its targets over `frames` (a shape key the cloth's pins follow)."""
    ob.shape_key_add(name='Basis')
    k = ob.shape_key_add(name='cinch')
    T = V.copy()
    T[pinned] = targets
    TB = blend.to_blender(T)
    for i, p in enumerate(TB):
        k.data[i].co = Vector(p)
    k.value = 0.0
    k.keyframe_insert('value', frame=1)
    k.value = 1.0
    k.keyframe_insert('value', frame=frames)


def relax(me, skin, iterations=4):
    """
    The settled cloth eased of the simulation's finest crumples (Taubin's smoothing: in, then out again, so it does
    not shrink), its big folds kept; then anywhere that would sink into him put back on him, a hair off his skin.
    """
    from sdf import gradient
    n = len(me.vertices)
    V = np.empty(n * 3)
    me.vertices.foreach_get('co', V)
    V = blend.from_blender(V.reshape(-1, 3))
    E = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get('vertices', E)
    E = E.reshape(-1, 2)
    deg = np.bincount(E.ravel(), minlength=n).astype(float)[:, None]
    deg[deg == 0] = 1

    def lap(X):
        S = np.zeros_like(X)
        np.add.at(S, E[:, 0], X[E[:, 1]])
        np.add.at(S, E[:, 1], X[E[:, 0]])
        return S / deg - X
    for _ in range(iterations):
        V = V + 0.5 * lap(V)
        V = V - 0.53 * lap(V)
    if skin is not None:
        f = skin.field(V)
        inside = f < 0.0025
        if inside.any():
            g = gradient(skin, V[inside])
            g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
            V[inside] += g * (0.0025 - f[inside])[:, None]
    me.vertices.foreach_set('co', blend.to_blender(V).astype(np.float32).ravel())
    me.update()


def cloth_normals(me, rounds=18, keep=0.25):
    """
    The cloth's shading normals, as an anime cloth is shaded: its big folds in two tones, a few clean shapes, not its
    every small crumple split into light and shadow (which reads as noise, or as shine). The normals are diffused over
    the cloth's own surface, edge to edge (so a fold of a few centimeters is flattened in the light and one of ten is
    kept), never across to another layer close by (the gi's fronts, lapped), and a little of each one's own is kept.
    The surface itself, and its outline, keep every fold.
    """
    n = len(me.vertices)
    N0 = np.empty(n * 3)
    me.vertices.foreach_get('normal', N0)
    N0 = N0.reshape(-1, 3)
    E = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get('vertices', E)
    E = E.reshape(-1, 2)
    deg = np.maximum(np.bincount(E.ravel(), minlength=n), 1).astype(float)[:, None]
    N = N0.copy()
    for _ in range(rounds):
        S = np.zeros_like(N)
        np.add.at(S, E[:, 0], N[E[:, 1]])
        np.add.at(S, E[:, 1], N[E[:, 0]])
        N = 0.5 * N + 0.5 * S / deg
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    N = keep * N0 + (1 - keep) * N
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    me.normals_split_custom_set_from_vertices([tuple(v) for v in N])


SKIN = None


def finish(ob, V, sewing, garment, name):
    """The settled cloth as a plain mesh: the seams welded (each pair met halfway), the sewing edges gone."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    layer = bm.verts.layers.int.new('src')  # each vertex's index as sewn (to find the pattern's edges again)
    verts = [bm.verts.new(tuple(p)) for p in blend.to_blender(V)]
    bm.verts.ensure_lookup_table()
    for i, v in enumerate(verts):
        v[layer] = i
    src = ob.data
    for p in src.polygons:
        try:
            bm.faces.new([verts[i] for i in p.vertices])
        except ValueError:
            pass
    targetmap = {}
    for a, b in sewing:
        mid = (verts[a].co + verts[b].co) / 2
        verts[a].co = mid
        targetmap[verts[b]] = verts[a]
    bmesh.ops.weld_verts(bm, targetmap=targetmap)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    relax(me, SKIN)
    out = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(out)
    for p in me.polygons:
        p.use_smooth = True
    cloth_normals(me)
    out['garment'] = garment
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('--frames', type=int, default=70)
    ap.add_argument('--preview', action='store_true')
    ap.add_argument('--only', choices=['pants', 'top'], default=None)
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.open_mainfile(filepath=os.path.join(a.work, 'head.blend'))
    global SKIN
    import figure
    from sdf import prepare
    SKIN = prepare(figure.body_shape())
    scene = bpy.context.scene
    body = bpy.data.objects['body']
    col = body.modifiers.new('collision', 'COLLISION')
    body.collision.thickness_outer = 0.003
    body.collision.cloth_friction = 8.0
    body.collision.damping = 0.5

    # ———— the pants
    t = time.time()
    raw, V, sewing, offsets, spans = build('pants raw', G.pants_panels(), G.PANTS_SEAMS)
    band = np.nonzero(V[:, 1] > G.PANTS['waist'] - 0.030)[0]
    group = raw.vertex_groups.new(name='waist')
    group.add(band.tolist(), 1.0, 'REPLACE')
    targets = surface_hits([body], V[band], 0.004)
    targets[:, 1] = V[band, 1] - 0.004
    cinch(raw, V, band, targets)
    mod = cloth(raw, 'waist', mass=0.25, tension=12, bending=0.4)
    print(f'pants: {len(V)} vertices, {len(sewing)} sewn pairs; simulating')
    Vs = simulate(raw, mod, a.frames)
    pants = finish(raw, Vs, sewing, 'pants', 'pants')
    bpy.data.objects.remove(raw)
    print(f'pants: settled in {time.time() - t:.0f}s, {len(pants.data.vertices)} vertices once welded')

    # ———— the top, over them
    t = time.time()
    pc = pants.modifiers.new('collision', 'COLLISION')
    pants.collision.thickness_outer = 0.003
    pants.collision.cloth_friction = 8.0
    scene.frame_set(1)
    raw, V, sewing, offsets, spans = build('gi raw', G.top_panels(), G.TOP_SEAMS)
    w = G.TOP['waist']
    band = np.nonzero(np.abs(V[:, 1] - w) < 0.018)[0]
    outer = np.zeros(len(V), bool)
    outer[offsets['gi left']:offsets['gi right']] = True
    targets = surface_hits([body, pants], V[band], 0.005)
    targets[outer[band]] += outward(targets[outer[band]]) * 0.005
    # The shoulder seams: each pair drawn together onto the top of his shoulder, where a gi rests (and held there,
    # as the seam would be by the cloth's weight over it).
    pairs = [(i, j) for (i, j) in sewing if abs(V[i, 1] - G.TOP['top']) < 1e-6 and abs(V[j, 1] - G.TOP['top']) < 1e-6]
    seam_targets = {}
    for i, j in pairs:
        x = 0.5 * (V[i, 0] + V[j, 0])
        top = shoulder_top(body, x)
        lift = 0.0045 + (0.004 if outer[i] or outer[j] else 0.0)
        seam_targets[i] = top + np.array([0, lift, 0])
        seam_targets[j] = top + np.array([0, 0.0045, 0])
    pinned = np.concatenate([band, np.array(list(seam_targets), int)])
    goal = np.concatenate([targets, np.array([seam_targets[k] for k in seam_targets])])
    group = raw.vertex_groups.new(name='waist')
    group.add(pinned.tolist(), 1.0, 'REPLACE')
    cinch(raw, V, pinned, goal)
    mod = cloth(raw, 'waist', mass=0.35, tension=25, bending=2.0)
    print(f'gi: {len(V)} vertices, {len(sewing)} sewn pairs; simulating')
    Vs = simulate(raw, mod, a.frames + 20)
    top = finish(raw, Vs, sewing, 'gi', 'gi')
    # The collar's path, as sewn: up his left front's edge and lapel, round the back of his neck, down his right's.
    kept = {b: a for a, b in sewing}

    def run(panel, edge, reverse=False):
        ids = [offsets[panel] + i for i in spans[panel][edge]]
        return [kept.get(i, i) for i in (ids[::-1] if reverse else ids)]
    path = (run('gi left', 'front', True) + run('gi left', 'lapel', True) + run('gi back', 'neck') +
            run('gi right', 'lapel', True) + run('gi right', 'front', True))
    path = [p for k, p in enumerate(path) if k == 0 or p != path[k - 1]]
    top['collar'] = json.dumps(path)
    bpy.data.objects.remove(raw)
    print(f'gi: settled in {time.time() - t:.0f}s, {len(top.data.vertices)} vertices once welded')

    for ob in (body, pants):
        for m in list(ob.modifiers):
            if m.type == 'COLLISION':
                ob.modifiers.remove(m)
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.work, 'dressed.blend'))
    if a.preview:
        top.data.materials.append(blend.material('gi', (0.10, 0.14, 0.32)))
        pants.data.materials.append(blend.material('pants', (0.08, 0.11, 0.27)))
        blend.render_sheet(os.path.join(a.work, 'dressed.png'), views=('front', 'three-quarter', 'side', 'back'))


if __name__ == '__main__':
    main()
