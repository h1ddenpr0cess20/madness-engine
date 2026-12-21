"""
Stage 1: sculpts the shonen figure's skin (figure.py) into a mesh, in Blender.

    python sculpt.py <work dir> [--step 0.0008] [--faces 80000] [--preview] [--refinish]

The distance field is sampled, its surface found (marching cubes), and the
result brought into Blender, where it is relaxed a little, decimated to a
budget that keeps detail where the form turns, and saved as `body.blend` in the
work directory with the figure's joints and face recorded on the scene.
"""

import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402

import blend  # noqa: E402
import checks  # noqa: E402
import figure  # noqa: E402
from sdf import settle, surface  # noqa: E402


def anime_face_normals(P, N):
    """
    The face shaded as anime faces are: its normals drawn toward those of a smooth egg over it, so light and shadow
    fall across it in clean, simple shapes (the nose, the lips and the eyes keep their own, so they still catch light).
    """
    def ss(t):
        t = np.clip(t, 0.0, 1.0)
        return t * t * (3 - 2 * t)
    c = np.array([0.0, 1.548, -0.012])
    radii = np.array([0.080, 0.118, 0.098])
    Ne = (P - c) / radii ** 2
    Ne /= np.linalg.norm(Ne, axis=1, keepdims=True)
    w = ss((P[:, 2] - 0.000) / 0.035) * ss((1.668 - P[:, 1]) / 0.02) * ss((P[:, 1] - 1.438) / 0.03)
    w *= ss((0.075 - np.abs(P[:, 0])) / 0.015)
    # Only the outer face: never the inside of the mouth or the undersides, which face away from the egg.
    w *= ss((np.einsum('ij,ij->i', N, Ne) - 0.25) / 0.4)
    F = figure.FACE
    e = F['eye']['center']
    for center, r0, r1 in [(F['nose'], 0.010, 0.020), (F['mouth'], 0.010, 0.020),
                           (e, F['eye']['radius'] + 0.003, F['eye']['radius'] + 0.011),
                           (e * [-1, 1, 1], F['eye']['radius'] + 0.003, F['eye']['radius'] + 0.011)]:
        d = np.linalg.norm(P - center, axis=1)
        w *= ss((d - r0) / (r1 - r0))
    out = (1 - w[:, None]) * N + w[:, None] * Ne
    return out / np.linalg.norm(out, axis=1, keepdims=True)


def limb_normals(P, N, radius=0.0045, rounds=14):
    """
    The hands and feet shaded in clean shapes, as anime draws them: each normal there drawn toward those of its
    neighbors that face its own way (within `radius`, `rounds` times over), so the little turns of the skin (the
    tendons, the joins of the wrist) no longer break light and shadow into blotches, while the round of each finger
    and toe (which every neighbor shares) and the gaps between them (where the neighbors face away) stay as they are.
    """
    from scipy.sparse import coo_matrix
    from scipy.spatial import cKDTree

    def ss(t):
        t = np.clip(t, 0.0, 1.0)
        return t * t * (3 - 2 * t)
    m = np.zeros(len(P))
    for side in (1.0, -1.0):
        Q = P * [side, 1, 1]
        u = (Q - figure.WRIST) @ figure.HAND_U
        m = np.maximum(m, ss((u + 0.035) / 0.030) * (Q[:, 0] > 0.10))
    m = np.maximum(m, ss((0.13 - P[:, 1]) / 0.04))
    ids = np.nonzero(m > 0)[0]
    if len(ids) == 0:
        return N
    Q, M = P[ids], N[ids].copy()
    pairs = cKDTree(Q).query_pairs(radius, output_type='ndarray')
    i = np.concatenate([pairs[:, 0], pairs[:, 1], np.arange(len(Q))])
    j = np.concatenate([pairs[:, 1], pairs[:, 0], np.arange(len(Q))])
    d = np.linalg.norm(Q[i] - Q[j], axis=1)
    w = np.exp(-2.0 * (d / radius) ** 2) * np.clip(np.einsum('ij,ij->i', M[i], M[j]), 0.0, None) ** 4
    S = coo_matrix((w, (i, j)), shape=(len(Q), len(Q))).tocsr()
    for _ in range(rounds):
        M = S @ M
        M /= np.linalg.norm(M, axis=1, keepdims=True)
    out = N.copy()
    out[ids] = (1 - m[ids, None]) * N[ids] + m[ids, None] * M
    return out / np.linalg.norm(out, axis=1, keepdims=True)


def unfold(shape, P, F, N, rounds=10):
    """
    Folds the decimation left (faces wound against the surface's own normals) smoothed out: their corners and the
    ring around them drawn toward their neighbors' middle, then settled back onto the surface, until none are left.
    """
    E = F[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2)
    E = np.vstack([E, E[:, ::-1]])
    count = np.bincount(E[:, 0], minlength=len(P)).astype(float)

    def folded():
        fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        return np.einsum('ij,ij->i', fn, N[F].sum(1)) < 0

    bad = folded()
    for _ in range(rounds):
        if not bad.any():
            break
        ids = np.unique(F[bad])
        mark = np.zeros(len(P), bool)
        mark[ids] = True
        ring = np.unique(F[mark[F].any(1)])
        middle = np.zeros_like(P)
        np.add.at(middle, E[:, 0], P[E[:, 1]])
        middle = middle[ring] / count[ring, None]
        P[ring] = 0.4 * P[ring] + 0.6 * middle
        P[ring], N[ring] = settle(shape, P[ring])
        bad = folded()
    return P, N, int(bad.sum())


def finish(shape, body):
    """The decimated skin back onto the sculpture's true surface, unfolded, shaded by its own smooth normals."""
    P, N = settle(shape, blend.verts_of(body))
    F = np.array([p.vertices[:] for p in body.data.polygons])
    P, N, left = unfold(shape, P, F, N)
    blend.set_verts(body, P)
    N = limb_normals(P, anime_face_normals(P, N))
    blend.set_normals(body, N)
    left = max(left, blend.flipped(body, N))
    print(f'sculpt: settled on the surface; {left} faces still turned against it')
    if left > 20:
        raise SystemExit('sculpt: the skin is folded; look at the decimation')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('--step', type=float, default=0.0008)
    ap.add_argument('--faces', type=int, default=80000)
    ap.add_argument('--preview', action='store_true')
    ap.add_argument('--head', action='store_true', help='only the head, undecimated (to work on the face)')
    ap.add_argument('--refinish', action='store_true', help='only settle, unfold and shade body.blend again')
    a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
    os.makedirs(a.work, exist_ok=True)
    if a.refinish:
        shape = figure.body_shape()
        bpy.ops.wm.open_mainfile(filepath=os.path.join(a.work, 'body.blend'))
        finish(shape, bpy.data.objects['body'])
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.work, 'body.blend'))
        return

    t = time.time()
    shape = figure.body_shape()
    # Nothing is sculpted facing the wrong way: every part's direction is checked from the numbers first.
    checks.check()
    lo, hi = figure.HEAD_BOUNDS if a.head else figure.BOUNDS
    V, F = surface(shape, lo, hi, a.step)
    print(f'sculpt: {len(V)} vertices, {len(F)} triangles in {time.time() - t:.1f}s')

    blend.clear_scene()
    body = blend.mesh_object('body', V, F)
    # Relaxed a little (the voxel steps smoothed out, the volume kept), then cut down to the budget.
    sm = body.modifiers.new('relax', 'LAPLACIANSMOOTH')
    sm.lambda_factor = 0.3
    sm.iterations = 1
    sm.use_volume_preserve = True
    # The face's openings, the nose and the hands keep more of their detail than the rest.
    detail = body.vertex_groups.new(name='detail')
    P = blend.verts_of(body)
    e = figure.FACE['eye']['center']
    near_face = np.minimum.reduce([np.linalg.norm(P - c, axis=1) for c in (e, e * [-1, 1, 1], figure.FACE['mouth'], figure.FACE['nose'])])
    near_hand = np.minimum(np.linalg.norm(P - figure.JOINTS['wrist'] - 0.06 * figure.ARM, axis=1),
                           np.linalg.norm(P - figure.JOINTS['wrist'] * [-1, 1, 1] - 0.06 * figure.ARM * [-1, 1, 1], axis=1))
    w = np.clip(1.0 - (near_face - 0.028) / 0.02, 0, 1)
    w = np.maximum(w, 0.6 * np.clip(1.0 - (near_hand - 0.07) / 0.03, 0, 1))
    for value in np.unique(np.round(w, 2)):
        if value <= 0:
            continue
        ids = np.nonzero(np.round(w, 2) == value)[0].tolist()
        detail.add(ids, float(value), 'REPLACE')
    dec = body.modifiers.new('budget', 'DECIMATE')
    dec.vertex_group = 'detail'
    dec.vertex_group_factor = 6.0
    dec.invert_vertex_group = True
    dec.decimate_type = 'COLLAPSE'
    dec.ratio = 1.0 if a.head else min(1.0, a.faces / len(F))
    blend.apply_modifiers(body)
    print(f'sculpt: decimated to {len(body.data.polygons)} faces')
    # Back onto the sculpture's true surface, shaded by its own smooth normals (not the cut-down mesh's facets).
    finish(shape, body)

    # What the later stages need of the figure, kept on the scene.
    record = {
        'joints': {k: list(map(float, v)) for k, v in figure.JOINTS.items()},
        'face': {k: (list(map(float, v)) if not isinstance(v, dict) else {kk: (list(map(float, vv)) if np.ndim(vv) else float(vv)) for kk, vv in v.items()}) if not isinstance(v, float) else v for k, v in figure.FACE.items()},
        'fingers': {k: {'joints': [list(map(float, p)) for p in pts], 'curl': list(map(float, axis))} for k, (pts, axis) in figure.FINGERS.items()},
        'height': figure.HEIGHT,
    }
    bpy.context.scene['shonen'] = json.dumps(record)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.work, 'body.blend'))
    with open(os.path.join(a.work, 'figure.json'), 'w') as f:
        json.dump(record, f, indent=1)

    if a.preview:
        body.data.materials.append(blend.material('skin', (0.93, 0.78, 0.68)))
        if a.head:
            blend.render_sheet(os.path.join(a.work, 'face.png'), focus=(1.55, 0.13), views=('front', 'three-quarter', 'side'))
            return
        blend.render_sheet(os.path.join(a.work, 'body.png'))
        blend.render_sheet(os.path.join(a.work, 'face.png'), focus=(1.55, 0.14), views=('front', 'three-quarter', 'side'))
        blend.render_sheet(os.path.join(a.work, 'hand.png'), focus=(0.80, 0.10, 0.29), views=('front', 'outside', 'below'))


if __name__ == '__main__':
    main()
