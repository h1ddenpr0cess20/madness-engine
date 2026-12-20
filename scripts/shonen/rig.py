"""
Stage 5: rigs the dressed figure (outfit.blend) to the engine's skeleton, saved as rigged.blend and weights.npz.

    python rig.py <work dir>

The 66 bones are the engine's (src/people/human/skeleton.js `bones()`), at this figure's own joints (figure.json), so
every clip the engine has poses him. His skin is weighted by bone heat (Blender's automatic weights) to the body's
bones; his face by hand, from where its parts are: the jaw takes his chin, each lid the skin over the eye above or
below its opening, the brows, the lips and their corners theirs. What he wears takes its weights from the skin
nearest under it (only from the parts it can lie on: the top never from a hand). The eyes, teeth, tongue, lashes,
brows and hair are each held by one bone.
"""

import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

import blend  # noqa: E402
import figure as FIG  # noqa: E402

FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky']
FACE_BONES = {'jaw', 'tongue', 'lipUpper', 'lipLower', 'eyeL', 'eyeR', 'lidUpL', 'lidUpR', 'lidLowL', 'lidLowR',
              'browL', 'browR', 'lipCornerL', 'lipCornerR'}


def mirror(p, m):
    return [p[0] * m, p[1], p[2]]


def bones(fig):
    """[name, parent, pivot], parents first: the engine's list, at this figure's joints."""
    J, FACE = fig['joints'], fig['face']
    eye = FACE['eye']['center']
    out = [['root', None, [0, 0, 0]], ['hips', 'root', J['hips']], ['spine', 'hips', J['spine']],
           ['chest', 'spine', J['chest']], ['neck', 'chest', J['neck']], ['head', 'neck', J['head']],
           ['jaw', 'head', FACE['jaw']], ['tongue', 'jaw', FACE['tongue']], ['lipUpper', 'head', FACE['mouth']],
           ['lipLower', 'jaw', FACE['mouth']]]
    for m in (1, -1):
        S = 'L' if m > 0 else 'R'
        out += [[f'eye{S}', 'head', mirror(eye, m)], [f'lidUp{S}', 'head', mirror(eye, m)],
                [f'lidLow{S}', 'head', mirror(eye, m)], [f'brow{S}', 'head', mirror(FACE['brow'], m)],
                [f'lipCorner{S}', 'head', mirror(FACE['lipCorner'], m)]]
    for m in (1, -1):
        S = 'L' if m > 0 else 'R'
        out += [[f'clavicle{S}', 'chest', mirror(J['clavicle'], m)], [f'arm{S}', f'clavicle{S}', mirror(J['shoulder'], m)],
                [f'fore{S}', f'arm{S}', mirror(J['elbow'], m)], [f'hand{S}', f'fore{S}', mirror(J['wrist'], m)]]
        for name in FINGER_NAMES:
            j = [mirror(p, m) for p in fig['fingers'][name]['joints']]
            out += [[f'{name}1{S}', f'hand{S}', j[0]], [f'{name}2{S}', f'{name}1{S}', j[1]], [f'{name}3{S}', f'{name}2{S}', j[2]]]
        out += [[f'thigh{S}', 'hips', mirror(J['hip'], m)], [f'shin{S}', f'thigh{S}', mirror(J['knee'], m)],
                [f'foot{S}', f'shin{S}', mirror(J['ankle'], m)], [f'toes{S}', f'foot{S}', mirror(J['ball'], m)]]
    assert len(out) == 66, len(out)
    return out


def tails(fig, B):
    """Where each bone of the heat-weighting armature ends: at its chain's next joint, or a short way on."""
    names = [b[0] for b in B]
    piv = {b[0]: np.array(b[2], float) for b in B}
    par = {b[0]: b[1] for b in B}
    kids = {n: [c for c in names if par[c] == n] for n in names}
    prefer = {'hips': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'head'}
    out = {}
    for n in names:
        p = piv[n]
        k = prefer.get(n)
        if n.startswith('hand'):
            k = 'middle1' + n[-1]
        elif n.startswith('clavicle'):
            k = 'arm' + n[-1]
        elif n.startswith(('arm', 'fore', 'thigh', 'shin', 'foot')) or n[:-1].rstrip('123') in FINGER_NAMES:
            ks = [c for c in kids[n] if not c.startswith(tuple(FINGER_NAMES)) or n.startswith(tuple(FINGER_NAMES))]
            k = ks[0] if ks else None
        if k is not None and np.linalg.norm(piv[k] - p) > 0.008:
            out[n] = piv[k]
            continue
        if n == 'head':
            out[n] = p + np.array([0, 0.18, 0])
        elif n.startswith('toes'):
            out[n] = p + np.array([0, 0, 0.05])
        elif n[:-1].rstrip('123') in FINGER_NAMES:
            # A fingertip's last bone: on to the tip.
            S = n[-1]
            name = n[:-2]
            tip = np.array(mirror(fig['fingers'][name]['joints'][3], 1 if S == 'L' else -1))
            out[n] = tip
        else:
            d = p - piv[par[n]] if par[n] else np.array([0, 0.1, 0])
            out[n] = p + (d / max(np.linalg.norm(d), 1e-9)) * 0.03 if np.linalg.norm(d) > 1e-6 else p + np.array([0, 0.03, 0])
    return out


def armature(fig, B):
    data = bpy.data.armatures.new('rig')
    arm = bpy.data.objects.new('rig', data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    T = tails(fig, B)
    eb = {}
    for name, parent, p in B:
        b = data.edit_bones.new(name)
        b.head = Vector(blend.to_blender(np.array(p, float)))
        b.tail = Vector(blend.to_blender(T[name]))
        if parent:
            b.parent = eb[parent]
        b.use_deform = name not in FACE_BONES and name != 'root'
        eb[name] = b
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm


def heat(body, arm, names, scale=10.0):
    """
    The skin's weights by bone heat (N×bones, in `names` order). Worked out on a copy ten times his size, with the
    armature scaled to match: at life size Blender's heat solver fails for every bone (its tolerances are absolute,
    and the face and fingers' small triangles fall under them). The copy keeps the skin's vertices in order.
    """
    blend.select_only(body)
    bpy.ops.object.duplicate()
    proxy = bpy.context.active_object
    for ob in (proxy, arm):
        ob.scale = (scale, scale, scale)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    proxy.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    W = weights_of(proxy, names)
    bpy.data.objects.remove(proxy)
    arm.scale = (1, 1, 1)
    bpy.context.view_layer.update()
    return W


def weights_of(ob, names):
    """The object's weights as an N×bones array (bone order `names`)."""
    W = np.zeros((len(ob.data.vertices), len(names)))
    gi = {g.index: names.index(g.name) for g in ob.vertex_groups if g.name in names}
    for v in ob.data.vertices:
        for g in v.groups:
            if g.group in gi:
                W[v.index, gi[g.group]] = g.weight
    return W


def ss(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def face_weights(P, W, names, fig):
    """His face's own bones, given their part of the skin (taken from the head's)."""
    FACE = fig['face']
    ix = {n: names.index(n) for n in names}
    head = W[:, ix['head']].copy()
    add = {}
    mouth = np.array(FACE['mouth'])
    # The jaw: the chin and the lower lip, the cheeks below the mouth a little, fading toward the jaw's angle and neck.
    below = ss((mouth[1] - 0.0015 - P[:, 1]) / 0.004)
    front = ss((P[:, 2] - (-0.025)) / 0.045)
    under = ss((P[:, 1] - 1.415) / 0.015)
    add['jaw'] = below * front * under * ss((0.072 - np.abs(P[:, 0])) / 0.02)
    # The lips: the skin just over and under the parting.
    d_m = np.linalg.norm((P - mouth) * [0.7, 1.0, 1.0], axis=1)
    lip = ss((0.011 - d_m) / 0.006) * ss((P[:, 2] - (mouth[2] - 0.012)) / 0.006)
    add['lipUpper'] = lip * ss((P[:, 1] - mouth[1]) / 0.002)
    add['lipLower'] = lip * ss((mouth[1] - P[:, 1]) / 0.002)
    C, f, ac, up = FIG.eye_frame()
    o = FIG.EYE_OPENING
    R = FACE['eye']['radius']
    for m in (1, -1):
        S = 'L' if m > 0 else 'R'
        Q = P * np.array([m, 1, 1])  # his right side worked in his left's frame, mirrored
        q = Q - C
        r = np.linalg.norm(q, axis=1)
        av, bv = q @ ac, q @ up
        shell = ss((R + FACE['lid'] + 0.007 - r) / 0.004) * ss((r - R) / 0.0005)
        span = ss((o['half'] + 0.004 - np.abs(av)) / 0.004)
        add[f'lidUp{S}'] = shell * span * ss(bv / 0.002) * ss((o['top'] + 0.010 - bv) / 0.006)
        add[f'lidLow{S}'] = shell * span * ss(-bv / 0.002) * ss((o['bottom'] + 0.007 + bv) / 0.005)
        brow = np.array(FACE['brow'])
        add[f'brow{S}'] = 0.8 * ss((0.020 - np.linalg.norm((Q - brow) * [0.6, 1.0, 1.0], axis=1)) / 0.012) * ss((Q[:, 2] - 0.03) / 0.02)
        corner = np.array(FACE['lipCorner'])
        add[f'lipCorner{S}'] = 0.8 * ss((0.010 - np.linalg.norm(Q - corner, axis=1)) / 0.007)
    total = np.zeros(len(P))
    for n, w in add.items():
        w = w * head  # only out of what the head held
        W[:, ix[n]] = w
        total += w
    over = np.maximum(total, 1.0)
    for n in add:
        W[:, ix[n]] /= over
    W[:, ix['head']] = head - np.minimum(total, head)
    return W


def limit(W, k=4):
    """The four strongest of each vertex's weights, summing to one: (indices N×4, weights N×4)."""
    I = np.argsort(-W, axis=1)[:, :k]
    w = np.take_along_axis(W, I, axis=1)
    w = np.maximum(w, 0)
    s = w.sum(1, keepdims=True)
    w = np.where(s > 0, w / np.maximum(s, 1e-9), np.eye(1, k).repeat(len(W), 0))
    return I.astype(np.uint8), w.astype(np.float32)


def transfer(P, body_P, body_T, body_W, allowed, names):
    """Weights for points P from the skin nearest under them, only from triangles whose bones are all `allowed`."""
    dom = np.argmax(body_W, axis=1)
    ok = np.isin(np.array(names)[dom], list(allowed))
    keep = ok[body_T].all(1)
    T = body_T[keep]
    tree = BVHTree.FromPolygons([Vector(v) for v in blend.to_blender(body_P)], [tuple(t) for t in T])
    out = np.zeros((len(P), body_W.shape[1]))
    for i, p in enumerate(P):
        loc, nrm, fi, d = tree.find_nearest(Vector(blend.to_blender(p)))
        t = T[fi]
        A, Bv, Cv = body_P[t]
        q = blend.from_blender(np.array(loc))
        v0, v1, v2 = Bv - A, Cv - A, q - A
        d00, d01, d11 = v0 @ v0, v0 @ v1, v1 @ v1
        d20, d21 = v2 @ v0, v2 @ v1
        den = d00 * d11 - d01 * d01
        if abs(den) < 1e-18:
            bc = np.array([1.0, 0, 0])
        else:
            v = (d11 * d20 - d01 * d21) / den
            w = (d00 * d21 - d01 * d20) / den
            bc = np.clip(np.array([1 - v - w, v, w]), 0, 1)
            bc /= bc.sum()
        out[i] = bc @ body_W[t]
    return out


def edges_of(ob):
    E = np.empty(len(ob.data.edges) * 2, dtype=np.int64)
    ob.data.edges.foreach_get('vertices', E)
    return E.reshape(-1, 2)


def smooth_weights(ob, W, rounds):
    """Weights diffused over the part's own surface, edge to edge, `rounds` times. Cloth weighted from the skin nearest
    under each point takes that skin's seams too: where the skin under it passes from one bone to the next (a thigh to
    the other at the fly, the hips to a thigh), the cloth would shear as the bones part, and crumple. Over its own
    surface the change is spread out, as cloth spreads a pull."""
    E = edges_of(ob)
    n = len(W)
    count = np.zeros(n)
    np.add.at(count, E[:, 0], 1)
    np.add.at(count, E[:, 1], 1)
    count = np.maximum(count, 1)[:, None]
    for _ in range(rounds):
        acc = np.zeros_like(W)
        np.add.at(acc, E[:, 0], W[E[:, 1]])
        np.add.at(acc, E[:, 1], W[E[:, 0]])
        W = 0.5 * W + 0.5 * acc / count
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)


def armhole_weights(P, body_P, body_T, body_W, names, B):
    """The gi's weights: from the torso's skin, and from the upper arm's only round the armhole. Where his arms hang
    by his sides the skin nearest under the gi's sides, down to the waist, is the inside of his arm: weighted from it,
    the gi's side would follow the arm off his body when he raised it."""
    core = transfer(P, body_P, body_T, body_W, TORSO - {'armL', 'armR'}, names)
    near = transfer(P, body_P, body_T, body_W, TORSO, names)
    pivots = {b[0]: np.array(b[2]) for b in B}
    f = np.zeros(len(P))
    for S in 'LR':
        d = np.linalg.norm(P - pivots[f'arm{S}'], axis=1)
        f = np.maximum(f, 1 - ss((d - 0.07) / 0.07))
    return core * (1 - f[:, None]) + near * f[:, None]


TORSO = {'root', 'hips', 'spine', 'chest', 'neck', 'clavicleL', 'clavicleR', 'armL', 'armR', 'thighL', 'thighR'}
LEGS = {'root', 'hips', 'spine', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'}
RIGID = {  # object name (prefix) → bone
    'eyeL': 'eyeL', 'eyeR': 'eyeR', 'lashUpL': 'lidUpL', 'lashUpR': 'lidUpR', 'lashLowL': 'lidLowL', 'lashLowR': 'lidLowR',
    'browL': 'browL', 'browR': 'browR', 'teethUp': 'head', 'teethLow': 'jaw', 'tongue': 'tongue', 'hair': 'head',
}
# How many rounds each garment's weights are smoothed over its own surface (about a centimeter between its points).
SMOOTH = {'gi': 24, 'collar': 12, 'pants': 30, 'belt tails': 6}
HEMS = {'gi hem': 'gi', 'pants hem': 'pants'}  # each hem → the garment it is stitched to


def dense(I, W, bones):
    D = np.zeros((len(I), bones))
    for k in range(I.shape[1]):
        np.add.at(D, (np.arange(len(I)), I[:, k].astype(int)), W[:, k])
    return D


WORN = {  # object name → the bones whose skin it may take its weights from
    'gi': TORSO, 'collar': TORSO, 'pants': LEGS, 'belt': {'hips', 'spine'}, 'knot': {'hips', 'spine'},
    'belt tails': {'hips', 'thighL', 'thighR'},
    'wrapL': {'foreL', 'handL'}, 'wrapR': {'foreR', 'handR'},
    'sandalL': {'footL', 'toesL'}, 'sandalR': {'footR', 'toesR'},
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    a = ap.parse_args(sys.argv[1:])
    bpy.ops.wm.open_mainfile(filepath=os.path.join(a.work, 'outfit.blend'))
    fig = json.load(open(os.path.join(a.work, 'figure.json')))
    # The face as it was placed when he was sculpted (its depths found on the head then).
    for k, v in fig['face'].items():
        if isinstance(v, dict):
            for kk, vv in v.items():
                FIG.FACE[k][kk] = np.array(vv) if np.ndim(vv) else vv
        elif not isinstance(v, float):
            FIG.FACE[k] = np.array(v)
    B = bones(fig)
    names = [b[0] for b in B]
    t = time.time()
    body = bpy.data.objects['body']
    arm = armature(fig, B)
    W = heat(body, arm, names)
    print(f'rig: bone heat in {time.time() - t:.0f}s')
    P = blend.verts_of(body)
    missing = W.sum(1) < 1e-6
    if missing.mean() > 0.01:
        raise SystemExit(f'rig: bone heat left {missing.sum()} of {len(W)} vertices unweighted')
    if missing.any():
        print(f'rig: {missing.sum()} vertices unweighted by heat; given their nearest weighted neighbor\'s')
        from scipy.spatial import cKDTree
        tree = cKDTree(P[~missing])
        _, j = tree.query(P[missing])
        W[missing] = W[~missing][j]
    W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
    W = face_weights(P, W, names, fig)
    T = np.array([tuple(p.vertices) for p in body.data.polygons])
    out = {'bones': json.dumps(B)}
    I, w = limit(W)
    out['body.index'], out['body.weight'] = I, w
    for ob in bpy.data.objects:
        if ob.type != 'MESH' or ob.name == 'body':
            continue
        n = ob.name
        rigid = next((b for k, b in RIGID.items() if n == k or n.startswith(k)), None)
        if rigid is not None:
            I = np.full((len(ob.data.vertices), 4), names.index(rigid), np.uint8)
            w = np.tile(np.array([1, 0, 0, 0], np.float32), (len(ob.data.vertices), 1))
        elif n in WORN:
            Po = blend.verts_of(ob)
            if WORN[n] is TORSO:
                Wo = armhole_weights(Po, P, T, W, names, B)
            else:
                Wo = transfer(Po, P, T, W, WORN[n], names)
            if n == 'belt tails':
                # Hanging from the knot, the tails move with his hips; a thigh raised under one only nudges it.
                hips = np.zeros_like(Wo)
                hips[:, names.index('hips')] = 1
                Wo = 0.35 * Wo + 0.65 * hips
            Wo = smooth_weights(ob, Wo, SMOOTH.get(n, 0))
            I, w = limit(Wo)
        elif n in HEMS:
            continue  # (weighted from its garment, below)
        else:
            print(f'rig: {n} left unrigged')
            continue
        out[f'{n}.index'], out[f'{n}.weight'] = I, w
        print(f'rig: {n} weighted')
    # A hem moves as the cloth it is stitched to: its weights are that cloth's, at the nearest points.
    from scipy.spatial import cKDTree
    for n, g in HEMS.items():
        ob = bpy.data.objects.get(n)
        if ob is None:
            continue
        Pg = blend.verts_of(bpy.data.objects[g])
        Wg = dense(out[f'{g}.index'], out[f'{g}.weight'], len(names))
        d, j = cKDTree(Pg).query(blend.verts_of(ob), k=4)
        k = 1 / np.maximum(d, 1e-4)
        Wo = np.einsum('ij,ijk->ik', k / k.sum(1, keepdims=True), Wg[j])
        I, w = limit(Wo)
        out[f'{n}.index'], out[f'{n}.weight'] = I, w
        print(f'rig: {n} weighted')
    np.savez_compressed(os.path.join(a.work, 'weights.npz'), **out)
    with open(os.path.join(a.work, 'bones.json'), 'w') as f:
        json.dump({'bones': B, 'fingers': fig['fingers']}, f)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.work, 'rigged.blend'))
    print(f'rig: done in {time.time() - t:.0f}s')


if __name__ == '__main__':
    main()
