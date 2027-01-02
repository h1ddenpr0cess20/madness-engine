"""Check evaluated triangle intersections in Horsejak.blend.

Open the .blend in Blender 5.2 and run this in the Text Editor, or use
blender --background Horsejak.blend --python check_horsejak.py
Pass action names after -- to limit the check. All frames are evaluated
at 24 fps. Use --hands to also look for nonadjacent triangles crossing
within either hand and forearm.
"""
from itertools import product
import sys

import bpy
from mathutils.bvhtree import BVHTree


def both(*parts):
    return [f'{part} {side}' for part in parts for side in ('left', 'right')]


# Test surfaces that should remain apart. Adjacent garment seams, the
# attachment of the tail to the seat and the hair roots are intentional joins.
ARMS = both('arm', 'turned cuff')
FEET = both('shoe', 'sole', 'pant hem')
HEAD = ['face', 'nose', 'spectacles', 'neck', 'chin', 'mane', 'ringlets', 'ear L', 'ear R']
CLOTHES = ['shirt', 'shirt buttons', 'shirt placket', 'collar L', 'collar R', 'trousers']
PAIRS = [
    *product(ARMS, HEAD + CLOTHES + FEET + ['tail']),
    *product(FEET, ['tail', 'shirt', 'neck', 'face']),
    *product(['face', 'nose', 'spectacles', 'chin'], CLOTHES + both('sleeve')),
    *product(both('sleeve'), ['trousers', 'tail']),
    ('spectacles', 'face'), ('spectacles', 'sclera L'), ('spectacles', 'sclera R'),
    ('tongue', 'incisors'), ('shirt', 'trousers'), ('shirt', 'tail'), ('shirt placket', 'tail'),
    ('arm left', 'arm right'), ('turned cuff left', 'turned cuff right'),
    ('arm left', 'turned cuff right'), ('arm right', 'turned cuff left'),
    ('arm left', 'sleeve right'), ('arm right', 'sleeve left'),
    ('shoe left', 'shoe right'), ('sole left', 'sole right'),
]


def inspect(names, hands=False):
    scene = bpy.context.scene
    rig, outline = bpy.data.objects['rig'], bpy.data.objects['outline']
    old_action, at, hidden = rig.animation_data.action, scene.frame_current, outline.hide_viewport
    meshes = {n: bpy.data.objects[n] for pair in PAIRS for n in pair}
    vertices = {n: [set(t.vertices) for t in meshes[n].data.polygons] for n in both('arm')} if hands else {}
    checked, flagged = 0, 0
    try:
        outline.hide_viewport = True
        for name in names:
            action = bpy.data.actions[name]
            rig.animation_data.action = action
            for frame in range(int(action.frame_start), int(action.frame_end) + 1):
                scene.frame_set(frame)
                graph = bpy.context.evaluated_depsgraph_get()
                tree = {n: BVHTree.FromObject(mesh, graph) for n, mesh in meshes.items()}
                hits = [(a, b) for a, b in PAIRS if tree[a].overlap(tree[b])]
                for arm, faces in vertices.items():
                    if any(i != j and faces[i].isdisjoint(faces[j]) for i, j in tree[arm].overlap(tree[arm])):
                        hits.append((arm, arm))
                checked += 1
                if hits:
                    flagged += 1
                    print(name, frame, hits, flush=True)
            print('Checked', name, flush=True)
    finally:
        rig.animation_data.action = old_action
        outline.hide_viewport = hidden
        scene.frame_set(at)
    print(len(PAIRS), 'pairs,', checked, 'poses checked,', flagged, 'flagged')
    return flagged


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    targets = [x for x in args if x not in ('--between', '--hands')]
    inspect(targets or sorted(bpy.data.actions.keys()), hands='--hands' in args)
