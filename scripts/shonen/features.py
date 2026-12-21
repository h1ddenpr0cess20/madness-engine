"""
Stage 2: the face's parts and the hair, made on the sculpted figure (body.blend) and saved with it (head.blend).

    python features.py <work dir> [--preview]

Every part is checked for which way it faces before it is made (checks.py, face.check, hair.check).
"""

import argparse
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402

import blend  # noqa: E402
import checks  # noqa: E402
import face  # noqa: E402
import figure  # noqa: E402
import hair  # noqa: E402
from sdf import prepare, settle, surface  # noqa: E402


def mirrored(V, T):
    V = V.copy()
    V[:, 0] = -V[:, 0]
    return V, T[:, [0, 2, 1]]


def add(name, V, T, mat, uv=None):
    ob = blend.mesh_object(name, V, T)
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.materials.append(mat)
    if uv is not None:
        layer = ob.data.uv_layers.new(name='UVMap')
        loops = np.empty(len(ob.data.loops), dtype=np.int32)
        ob.data.loops.foreach_get('vertex_index', loops)
        layer.data.foreach_set('uv', np.asarray(uv, np.float32)[loops].ravel())
    ob['bone'] = name
    return ob


def lock_profile(thick, bend, n=20):
    """
    A clump's cross-section (Curve to Mesh's profile, at a half-width of one): a lens, fuller on top than under, its
    edges curved down toward the head. (The profile's x is the way out of the head, its y across.)
    """
    cu = bpy.data.curves.new(f'lock profile {thick:.2f} {bend:.2f}', 'CURVE')
    cu.dimensions = '2D'
    sp = cu.splines.new('POLY')
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    across = np.cos(a)
    out = np.where(np.sin(a) >= 0, thick, 0.55 * thick) * np.sin(a) - bend * across ** 2
    sp.points.add(n - 1)
    for p, x, y in zip(sp.points, out, across):
        p.co = (x, y, 0.0, 1.0)
    sp.use_cyclic_u = True
    ob = bpy.data.objects.new(cu.name, cu)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def sweep_nodes(profile, count=64):
    """
    Geometry nodes sweeping each chain of a mesh into a clump: a smooth (Catmull-Rom) curve through its points,
    resampled; its flat across each point's `up`, its half-width each point's `radius`; the profile swept along it,
    its ends closed, shaded smooth.
    """
    ng = bpy.data.node_groups.new(f'sweep {profile.name}', 'GeometryNodeTree')
    ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N, L = ng.nodes, ng.links
    gi, go = N.new('NodeGroupInput'), N.new('NodeGroupOutput')

    def attribute(name, kind):
        n = N.new('GeometryNodeInputNamedAttribute')
        n.data_type = kind
        n.inputs['Name'].default_value = name
        return n.outputs['Attribute']
    curve = N.new('GeometryNodeMeshToCurve')
    L.new(gi.outputs[0], curve.inputs['Mesh'])
    smooth = N.new('GeometryNodeCurveSplineType')
    smooth.spline_type = 'CATMULL_ROM'
    L.new(curve.outputs[0], smooth.inputs['Curve'])
    resample = N.new('GeometryNodeResampleCurve')
    resample.inputs['Count'].default_value = count
    L.new(smooth.outputs[0], resample.inputs['Curve'])
    normal = N.new('GeometryNodeSetCurveNormal')
    normal.inputs['Mode'].default_value = 'Free'
    L.new(resample.outputs[0], normal.inputs['Curve'])
    L.new(attribute('up', 'FLOAT_VECTOR'), normal.inputs['Normal'])
    info = N.new('GeometryNodeObjectInfo')
    info.inputs['Object'].default_value = profile
    mesh = N.new('GeometryNodeCurveToMesh')
    L.new(normal.outputs[0], mesh.inputs['Curve'])
    L.new(info.outputs['Geometry'], mesh.inputs['Profile Curve'])
    L.new(attribute('radius', 'FLOAT'), mesh.inputs['Scale'])
    mesh.inputs['Fill Caps'].default_value = True
    shade = N.new('GeometryNodeSetShadeSmooth')
    L.new(mesh.outputs[0], shade.inputs['Mesh'])
    L.new(shade.outputs[0], go.inputs[0])
    return ng


def hair_normals(P, N, center, radii=(0.118, 0.128, 0.128), amount=0.40):
    """
    The hair shaded as anime hair is: its normals drawn toward those of an egg round the head, so light and shadow
    fall over it in big clean shapes across the clumps (each clump still turns enough to show itself).
    """
    E = (P - center) / np.asarray(radii) ** 2
    E /= np.linalg.norm(E, axis=1, keepdims=True)
    out = (1 - amount) * N + amount * E
    return out / np.linalg.norm(out, axis=1, keepdims=True)


def facing_out(P, N, count=240, seed=0):
    """The share of the mesh's outermost points, each the farthest out in one of `count` directions all round, whose
    normals face out that way (a closed surface faced out has all of them)."""
    rng = np.random.default_rng(seed)
    d = rng.normal(size=(count, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    tip = np.argmax(P @ d.T, axis=0)
    return float(np.mean(np.einsum('ij,ij->i', N[tip], d) > 0))


def make_hair(head, material, step=0.0009, cap_budget=9000):
    """
    The hair (hair.py): its base off its distance field, and its clumps, each a curve Blender sweeps (geometry
    nodes' Curve to Mesh) with a lens for its profile, tapering to its point.
    """
    cap, grown = hair.clumps(head)
    hair.check(head, [(lk.name, P, lk.length) for lk, P, w, h, up in grown])
    lo, hi = np.array([-0.13, 1.47, -0.16]), np.array([0.13, 1.73, 0.12])
    V, T = surface(cap, lo, hi, step)
    base = add('hair cap', V, T, material)
    dec = base.modifiers.new('budget', 'DECIMATE')
    dec.ratio = min(1.0, cap_budget / len(T))
    blend.apply_modifiers(base)
    P, N = settle(cap, blend.verts_of(base))
    blend.set_verts(base, P)
    blend.set_normals(base, hair_normals(P, N, hair.CENTER))
    base['bone'] = 'head'
    # The clumps, a family at a time (each family's lens its own: the fringe's thinner and more curved).
    families = {}
    for lk, P, w, h, up in grown:
        families.setdefault((round(lk.thick * 0.95, 3), round(lk.bend, 3)), []).append((P, w, up))
    parts = []
    for (thick, bend), chains in families.items():
        V, E, radius, ups = [], [], [], []
        for P, w, up in chains:
            k = len(V)
            V += [blend.to_blender(p) for p in P]
            E += [(k + i, k + i + 1) for i in range(len(P) - 1)]
            radius += list(w / 2)
            ups += [blend.to_blender(u) for u in up]
        me = bpy.data.meshes.new('hair lines')
        me.from_pydata([tuple(v) for v in V], E, [])
        me.attributes.new('radius', 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(radius, np.float32))
        me.attributes.new('up', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.asarray(ups, np.float32).ravel())
        ob = bpy.data.objects.new('hair lines', me)
        bpy.context.scene.collection.objects.link(ob)
        profile = lock_profile(thick, bend)
        ob.modifiers.new('sweep', 'NODES').node_group = sweep_nodes(profile)
        blend.apply_modifiers(ob)
        bpy.data.objects.remove(profile)
        parts.append(ob)
    for ob in bpy.context.selected_objects:
        ob.select_set(False)
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    locks = parts[0]
    locks.name = locks.data.name = 'hair'
    locks.data.materials.clear()
    locks.data.materials.append(material)
    Pl = blend.verts_of(locks)
    Nl = np.array([blend.from_blender(v.normal) for v in locks.data.vertices])
    # Faced out, checked, not assumed: the sweep winds each clump as its profile runs, and Blender's renders shade a
    # surface seen from behind as if from in front (so a clump turned inside out looks right there), but the game
    # draws only front faces, shades by the normals and pushes its ink line out along them.
    if facing_out(Pl, Nl) < 0.5:
        locks.data.flip_normals()
        locks.data.update()
        Nl = np.array([blend.from_blender(v.normal) for v in locks.data.vertices])
    share = facing_out(Pl, Nl)
    if share < 0.9:
        raise SystemExit(f'hair: only {share:.0%} of its outermost points face out')
    blend.set_normals(locks, hair_normals(Pl, Nl, hair.CENTER))
    locks['bone'] = 'head'
    return locks, len(grown)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('--preview', action='store_true')
    ap.add_argument('--hair-step', type=float, default=0.0009)
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.open_mainfile(filepath=os.path.join(a.work, 'body.blend'))

    shape = figure.body_shape()
    checks.check()
    head = figure.head_shape()
    face.check(shape)

    M = {
        'eye': blend.material('eye', (0.95, 0.95, 0.97), 0.3),
        'lash': blend.material('lash', (0.04, 0.03, 0.03)),
        'brow': blend.material('brow', (0.10, 0.07, 0.06)),
        'teeth': blend.material('teeth', (0.96, 0.95, 0.92)),
        'tongue': blend.material('tongue', (0.72, 0.32, 0.32)),
        'hair': blend.material('hair', (0.12, 0.10, 0.13), 0.4),
    }
    e = figure.FACE['eye']
    frame = figure.gaze_frame()
    V, T, UV = face.sphere(e['center'], e['radius'], frame=frame)
    add('eyeL', V, T, M['eye'], UV)
    Vm, Tm = mirrored(V, T)
    UVm = UV.copy()
    UVm[:, 0] = 1 - UVm[:, 0]
    add('eyeR', Vm, Tm, M['eye'], UVm)
    (Vu, Tu), (Vl, Tl) = face.lashes(shape)
    add('lashUpL', Vu, Tu, M['lash'])
    add('lashUpR', *mirrored(Vu, Tu), M['lash'])
    add('lashLowL', Vl, Tl, M['lash'])
    add('lashLowR', *mirrored(Vl, Tl), M['lash'])
    Vb, Tb = face.brow(shape)
    add('browL', Vb, Tb, M['brow'])
    add('browR', *mirrored(Vb, Tb), M['brow'])
    add('teethUp', *face.teeth(True), M['teeth'])
    add('teethLow', *face.teeth(False), M['teeth'])
    add('tongue', *face.tongue(), M['tongue'])

    t = time.time()
    ob, count = make_hair(head, M['hair'], a.hair_step)
    print(f'hair: {count} clumps, {len(ob.data.polygons)} faces, in {time.time() - t:.1f}s')

    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.work, 'head.blend'))
    if a.preview:
        body = bpy.data.objects['body']
        if not body.data.materials:
            body.data.materials.append(blend.material('skin', (0.96, 0.82, 0.72)))
        blend.render_sheet(os.path.join(a.work, 'head.png'), focus=(1.57, 0.15), views=('front', 'three-quarter', 'side', 'back'))
        blend.render_sheet(os.path.join(a.work, 'eyes.png'), focus=(1.55, 0.045), views=('front', 'three-quarter'))


if __name__ == '__main__':
    main()
