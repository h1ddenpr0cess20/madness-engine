"""
Stage 6: author the game-resolution fighter in Blender, save it and pack the engine asset.

    python export.py <work dir> [--out src/people/shonen/data.js] [--from-asset] [--figure heroine|model_xx|angst_male|angst_female]

Start from the sculpt's rigged.blend, weights.npz and bones.json. With --from-asset,
reuse the skeleton and heat-weighted hands in the existing export. This allows
iterations on the rest of the character without repeating the high-poly sculpt.
With --figure, build another figure from his asset (which --from-asset is then implied to
mean): `heroine`, his female counterpart (heroine.py), to src/people/shonen/heroine.js, or
`model_xx` (model_xx.py), to src/people/shonen/model_xx.js, `angst_male` (angst_male.py), to
src/people/shonen/angst_male.js, or `angst_female` (angst_female.py), to src/people/shonen/angst_female.js.
--out says otherwise.
"""

import argparse
import base64
import importlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import blend  # noqa: E402
from finish import build  # noqa: E402
from portrait import EYE_STYLES, IRIS_HEIGHT, eye_style  # noqa: E402
from render import dress  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))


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


def foundation(work):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(work, 'rigged.blend'))
    with open(os.path.join(work, 'bones.json')) as f:
        rig = json.load(f)
    ob = bpy.data.objects['body']
    for m in list(ob.modifiers):
        ob.modifiers.remove(m)
    p, t = blend.verts_of(ob), triangles(ob)
    with np.load(os.path.join(work, 'weights.npz')) as data:
        weights = dense(data['body.index'], data['body.weight'], len(rig['bones']))
    if len(p) > 23100:
        hi, faces = p, t
        p, t = cut(ob, 22000)
        weights, = transfer(hi, faces, [weights], p)
    indices, w = top4(weights)
    return rig, dict(P=p, T=t, I=indices, w=w)


def read_asset(path):
    # Only read JSON emitted by write(). Do not execute the JS module in Blender.
    with open(path) as f:
        records = {}
        for line in f:
            if line.startswith('export const PARTS'):
                break
            if line.startswith('export const '):
                key, value = line.removeprefix('export const ').split(' = ', 1)
                records[key] = json.loads(value.strip().removesuffix(';'))
        hand = None
        for line in f:
            if not line.startswith('  {'):
                continue
            entry = json.loads(line.strip().removesuffix(','))
            if entry['name'] in ('hands', 'body'):
                hand = entry
            if entry['name'] == 'hands':
                break
    if hand is None:
        raise ValueError(f'No sculpted hands in {path}')

    def array(key, dtype, columns):
        return np.frombuffer(base64.b64decode(hand[key]), dtype).reshape(-1, columns)

    low, high = np.array(records['BOUNDS'])
    p = low + (array('position', '<i2', 3).astype(float)+32768)*(high-low)/65535
    source = dict(P=p, T=array('index', '<u2', 3).astype(int),
                  I=array('bone', 'u1', 4).astype(int), w=array('weight', 'u1', 4)/255.)
    return dict(bones=records['BONES'], fingers=records['FINGERS']), source


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work', type=os.path.abspath)
    ap.add_argument('--out', type=os.path.abspath)
    ap.add_argument('--from-asset', action='store_true', help="reuse the rig and hands in his asset (data.js)")
    ap.add_argument('--figure', choices=['hero', 'heroine', 'model_xx', 'angst_male', 'angst_female'], default='hero')
    a = ap.parse_args(sys.argv[1:])
    his = os.path.join(ROOT, 'src', 'people', 'shonen', 'data.js')
    a.out = a.out or (his if a.figure == 'hero' else os.path.join(os.path.dirname(his), f'{a.figure}.js'))
    os.makedirs(a.work, exist_ok=True)
    rig, source = read_asset(his) if a.from_asset or a.figure != 'hero' else foundation(a.work)
    parts = build(rig, source, a.figure)
    dress('toon')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.work, 'fighter.blend'))
    weights = {p['name'] + suffix: p[key] for p in parts for suffix, key in [('.index', 'I'), ('.weight', 'w')]}
    np.savez_compressed(os.path.join(a.work, 'fighter.npz'), **weights)
    with open(os.path.join(a.work, 'bones.json'), 'w') as f:
        json.dump(rig, f)
    write(a.out, rig, parts, {} if a.figure == 'hero' else getattr(importlib.import_module(a.figure), 'ENGINE', {}))


def write(path, rig, parts, about):
    """The engine's module of the figure (`about`: anything more it exports, by name)."""
    bones = rig['bones']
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
        if eye_style(p['name']):
            # (The eye shape the part is drawn for: the game shows one shape's eyes, lashes and creases at a time.)
            entry['eyes'] = eye_style(p['name'])
            small = EYE_STYLES.get(entry['eyes'], {}).get('small')
            if small and p['uv'] is not None:
                # (How much shorter its iris is than IRIS_HEIGHT: a lid closing slides over it by that much more of the map.)
                entry['iris'] = round(small[1], 4)
        if p['uv'] is not None:
            entry['uv'] = b64(np.round(np.clip(p['uv'], 0, 1) * 65535).astype(np.uint16))
        if 'shape' in p:
            key, delta = p['shape']
            # Signed steps of two micrometres. No shape data on rigid parts.
            q = np.round(delta * 500000)
            assert np.max(np.abs(q)) <= 32767, p['name']
            entry.update(shape=key, delta=b64(q.astype(np.int16)))
        out.append(entry)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        f.write('// Generated by scripts/shonen/export.py from the shonen fighter modeled and rigged in Blender\n')
        f.write('// (scripts/shonen). Do not edit by hand.\n')
        f.write(f'export const BONES = {json.dumps(bones)};\n')
        f.write(f'export const FINGERS = {json.dumps(rig["fingers"])};\n')
        f.write(f'export const BOUNDS = {json.dumps([[round(float(v), 6) for v in lo], [round(float(v), 6) for v in hi]])};\n')
        # (In metres, as the face keys move the lids: scaled with a retargeted head.)
        f.write(f'export const IRIS_HEIGHT = {round(IRIS_HEIGHT/1000*rig.get("iris_scale", 1), 6)};\n')
        for key, value in about.items():
            f.write(f'export const {key} = {json.dumps(value)};\n')
        f.write('export const PARTS = [\n')
        for e in out:
            f.write('  ' + json.dumps(e) + ',\n')
        f.write('];\n')
    total = sum(p['count'] for p in out)
    print(f'export: {len(out)} parts, {total} vertices, {os.path.getsize(path) / 1e6:.2f} MB to {path}')


if __name__ == '__main__':
    main()
