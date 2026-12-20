"""
Stage 6: the rigged figure (rigged.blend, weights.npz, bones.json) as the engine's data, src/people/shonen/data.js.

    python export.py <work dir> [--out src/people/shonen/data.js]

Each part is cut to its budget of vertices for the game (Blender's collapse decimation, where it has more), and
takes its normals and its weights from the part as it was made: from the nearest point on the full mesh, between
its corners. So the face keeps its anime shading and nothing is re-weighted by guesswork. Positions are kept as
16-bit steps over the figure's bounds, normals as 8-bit, the four bones and their weights as bytes, the triangles as
16-bit indices, each base64.
"""

import argparse
import base64
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import blend  # noqa: E402
from pose import custom_normals  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))

# The most vertices each part keeps in the game (more are cut down to this).
BUDGET = {'body': 22000, 'hair': 12000, 'hair cap': 5000, 'pants': 9000, 'gi': 9000, 'sandalL': 1800, 'sandalR': 1800,
          'tongue': 800}
# (The swept bands, the collar, the wraps and the hems, are never cut down: decimation zigzags their clean edges. They
# are swept with as few points round their sections as keep them round instead.)
# Which of the engine's materials each part is drawn in (by name, or the garment it is).
MATERIAL = {'body': 'skin', 'eyeL': 'eye', 'eyeR': 'eye', 'teethUp': 'teeth', 'teethLow': 'teeth', 'tongue': 'tongue'}
# Drawn in the order given: the skin first, what is worn over it after.
ORDER = ['body', 'eyeL', 'eyeR', 'lashUpL', 'lashUpR', 'lashLowL', 'lashLowR', 'browL', 'browR', 'teethUp', 'teethLow',
         'tongue', 'hair cap', 'hair', 'pants', 'pants hem', 'gi', 'gi hem', 'collar', 'belt', 'knot', 'belt tails', 'wrapL', 'wrapR',
         'sandalL', 'sandalR']


def material_of(ob):
    n = ob.name
    if n in MATERIAL:
        return MATERIAL[n]
    if n.startswith(('lash', 'brow')):
        return 'ink'
    if n.startswith('hair'):
        return 'hair'
    return ob.get('garment') or 'cloth'


def triangles(ob):
    me = ob.data
    me.calc_loop_triangles()
    T = np.empty(len(me.loop_triangles) * 3, dtype=np.int64)
    me.loop_triangles.foreach_get('vertices', T)
    return T.reshape(-1, 3)


def dense(I, W, bones):
    D = np.zeros((len(I), bones))
    for k in range(4):
        np.add.at(D, (np.arange(len(I)), I[:, k].astype(int)), W[:, k])
    return D


def top4(D):
    I = np.argsort(-D, axis=1)[:, :4]
    w = np.maximum(np.take_along_axis(D, I, axis=1), 0)
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    return I, w


def transfer(P0, T0, values, P):
    """Each value (per vertex of the mesh P0, T0) at the points P: between the corners of the nearest triangle."""
    tree = BVHTree.FromPolygons([Vector(p) for p in P0], [tuple(t) for t in T0])
    out = []
    for p in P:
        loc, _, fi, _ = tree.find_nearest(Vector(p))
        a, b, c = P0[T0[fi]]
        q = np.array(loc)
        v0, v1, v2 = b - a, c - a, q - a
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        den = d00 * d11 - d01 * d01
        if abs(den) < 1e-20:
            bc = np.array([1.0, 0.0, 0.0])
        else:
            v = (d11 * d20 - d01 * d21) / den
            w = (d00 * d21 - d01 * d20) / den
            bc = np.clip([1 - v - w, v, w], 0, 1)
            bc /= bc.sum()
        out.append([bc @ val[T0[fi]] for val in values])
    return [np.array([o[k] for o in out]) for k in range(len(values))]


def cut(ob, budget):
    """A copy of the part decimated to about `budget` vertices: its points and triangles (engine frame)."""
    blend.select_only(ob)
    bpy.ops.object.duplicate()
    copy = bpy.context.active_object
    dec = copy.modifiers.new('budget', 'DECIMATE')
    dec.decimate_type = 'COLLAPSE'
    dec.ratio = budget / len(ob.data.vertices)
    blend.apply_modifiers(copy)
    P, T = blend.verts_of(copy), triangles(copy)
    bpy.data.objects.remove(copy)
    return P, T


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode('ascii')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('--out', default=os.path.join(ROOT, 'src', 'people', 'shonen', 'data.js'))
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.open_mainfile(filepath=os.path.join(a.work, 'rigged.blend'))
    weights = np.load(os.path.join(a.work, 'weights.npz'))
    rig = json.load(open(os.path.join(a.work, 'bones.json')))
    bones = rig['bones']
    parts = []
    for name in ORDER:
        ob = bpy.data.objects.get(name)
        if ob is None or f'{name}.index' not in weights:
            raise SystemExit(f'export: no {name} in rigged.blend, or no weights for it')
        for m in list(ob.modifiers):
            ob.modifiers.remove(m)
        P0, T0 = blend.verts_of(ob), triangles(ob)
        N0 = custom_normals(ob)
        if N0 is None:
            N0 = blend.from_blender(np.array([v.normal[:] for v in ob.data.vertices]))
        D0 = dense(weights[f'{name}.index'], weights[f'{name}.weight'], len(bones))
        uv0 = None
        if material_of(ob) == 'eye' and ob.data.uv_layers:
            loops = np.empty(len(ob.data.loops) * 2)
            ob.data.uv_layers[0].data.foreach_get('uv', loops)
            vi = np.empty(len(ob.data.loops), dtype=np.int64)
            ob.data.loops.foreach_get('vertex_index', vi)
            uv0 = np.zeros((len(P0), 2))
            uv0[vi] = loops.reshape(-1, 2)
        budget = BUDGET.get(name)
        if budget and len(P0) > budget * 1.05:
            P, T = cut(ob, budget)
            vals = transfer(P0, T0, [N0, D0] + ([uv0] if uv0 is not None else []), P)
            N, D = vals[0], vals[1]
            uv = vals[2] if uv0 is not None else None
        else:
            P, T, N, D, uv = P0, T0, N0, D0, uv0
        N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        I, w = top4(D)
        # Facing kept as made: every triangle wound as its normals face (checked, not assumed).
        fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
        against = np.einsum('ij,ij->i', fn, N[T].sum(1)) < 0
        if against.mean() > 0.5:
            T = T[:, [0, 2, 1]]
            against = ~against
        parts.append(dict(name=name, material=material_of(ob), P=P, N=N, T=T, I=I, w=w, uv=uv))
        print(f'export: {name}: {len(P)} vertices, {len(T)} triangles ({against.sum()} wound against their normals)')
    lo = np.min([p['P'].min(0) for p in parts], axis=0) - 0.001
    hi = np.max([p['P'].max(0) for p in parts], axis=0) + 0.001
    out = []
    for p in parts:
        q = np.round((p['P'] - lo) / (hi - lo) * 65535 - 32768).astype(np.int16)
        n8 = np.round(p['N'] * 127).astype(np.int8)
        w8 = np.round(p['w'] * 255)
        w8[:, 0] += 255 - w8.sum(1)  # the bytes sum to 255 exactly
        if len(p['P']) > 65535:
            raise SystemExit(f'export: {p["name"]} has too many vertices for 16-bit indices')
        entry = {
            'name': p['name'], 'material': p['material'], 'count': len(p['P']),
            'position': b64(q), 'normal': b64(n8), 'index': b64(p['T'].astype(np.uint16)),
            'bone': b64(p['I'].astype(np.uint8)), 'weight': b64(w8.astype(np.uint8)),
        }
        if p['uv'] is not None:
            entry['uv'] = b64(np.round(np.clip(p['uv'], 0, 1) * 65535).astype(np.uint16))
        out.append(entry)
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    with open(a.out, 'w') as f:
        f.write('// Generated by scripts/shonen/export.py from the shonen fighter sculpted, sewn and rigged in Blender\n')
        f.write('// (scripts/shonen). Do not edit by hand.\n')
        f.write(f'export const BONES = {json.dumps(bones)};\n')
        f.write(f'export const FINGERS = {json.dumps(rig["fingers"])};\n')
        f.write(f'export const BOUNDS = {json.dumps([[round(float(v), 6) for v in lo], [round(float(v), 6) for v in hi]])};\n')
        f.write('export const PARTS = [\n')
        for e in out:
            f.write('  ' + json.dumps(e) + ',\n')
        f.write('];\n')
    total = sum(p['count'] for p in out)
    print(f'export: {len(out)} parts, {total} vertices, {os.path.getsize(a.out) / 1e6:.2f} MB to {a.out}')


if __name__ == '__main__':
    main()
