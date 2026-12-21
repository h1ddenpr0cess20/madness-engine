"""
Puts the exported fighter (or the rigged sculpt before export) in a pose from the engine's own clips, saved as posed.blend for the
beauty renders.

    python pose.py <work dir> <clip> [t] [time] [--stance karate] [--attack jab] [--bow zarei] [--hands fist] [--figure heroine]

The pose is worked out by the engine itself (pose.mjs poses him with createShonen): what is rendered here is
what the game will show. Each object is moved as the engine skins it (every vertex by its four bones' matrices).
"""

import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402

import blend  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))


def matrices(work, args):
    out = subprocess.run(['node', os.path.join(HERE, 'pose.mjs'), os.path.join(work, 'bones.json'), *args],
                         cwd=ROOT, capture_output=True, text=True, check=True).stdout
    d = json.loads(out)
    return np.array(d['matrices'], float).reshape(-1, 3, 4)


def skin(P, N, I, W, M):
    """Linear blend of each vertex's bones' matrices (the normals turned by the blend's turn)."""
    A = np.einsum('vk,vkij->vij', W, M[I.astype(int)])
    Pp = np.einsum('vij,vj->vi', A[:, :, :3], P) + A[:, :, 3]
    Np = np.einsum('vij,vj->vi', A[:, :, :3], N) if N is not None else None
    if Np is not None:
        Np /= np.maximum(np.linalg.norm(Np, axis=1, keepdims=True), 1e-9)
    return Pp, Np


def custom_normals(ob):
    me = ob.data
    if not me.has_custom_normals:
        return None
    loops = np.empty(len(me.loops) * 3)
    me.corner_normals.foreach_get('vector', loops)
    loops = loops.reshape(-1, 3)
    vi = np.empty(len(me.loops), dtype=np.int64)
    me.loops.foreach_get('vertex_index', vi)
    N = np.zeros((len(me.vertices), 3))
    np.add.at(N, vi, loops)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    return blend.from_blender(N)


def main():
    work = sys.argv[1]
    args = sys.argv[2:]
    final = os.path.exists(os.path.join(work, 'fighter.blend'))
    bpy.ops.wm.open_mainfile(filepath=os.path.join(work, 'fighter.blend' if final else 'rigged.blend'))
    M = matrices(work, args)
    data = np.load(os.path.join(work, 'fighter.npz' if final else 'weights.npz'))
    for ob in list(bpy.data.objects):
        if ob.type == 'ARMATURE':
            bpy.data.objects.remove(ob)
    for ob in bpy.data.objects:
        if ob.type != 'MESH' or f'{ob.name}.index' not in data:
            continue
        for m in list(ob.modifiers):
            ob.modifiers.remove(m)
        ob.parent = None
        if ob.data.shape_keys:
            ob.shape_key_clear()
        I, W = data[f'{ob.name}.index'], data[f'{ob.name}.weight']
        P = blend.verts_of(ob)
        N = custom_normals(ob)
        Pp, Np = skin(P, N, I, W, M)
        blend.set_verts(ob, Pp)
        if Np is not None:
            blend.set_normals(ob, Np)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(work, 'posed.blend'))
    print('pose: saved posed.blend')


if __name__ == '__main__':
    main()
