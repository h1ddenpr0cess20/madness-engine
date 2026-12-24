"""
Stills and frames of a drawn person from his file (blend.py).

    python render.py <file.blend> <out prefix> <height> <camera> <bearing> <action> [<frame> ...]

The camera is "whole" or "head", `bearing` how far round him it has gone (degrees), and `action` one of his moves; each frame
gives <out prefix><frame>.png (all of the action's, on twos, if none is named).
"""
import math
import os
import sys

import bpy

blend, prefix, height, camera, bearing, action, *frames = sys.argv[1:]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend))
scene, move = bpy.context.scene, bpy.data.actions[action]
bpy.data.objects['rig'].animation_data.action = move
scene.camera = bpy.data.objects[camera]
bpy.data.objects['orbit'].rotation_euler.z = math.radians(float(bearing))
scene.render.resolution_y = int(height)
scene.render.resolution_x = int(height) if camera == 'head' else int(height) * 3 // 8 * 2
for f in [int(f) for f in frames] or range(1, int(move.frame_end), 2):
    scene.frame_set(f)
    scene.render.filepath = f'{os.path.abspath(prefix)}{f:03d}.png'
    bpy.ops.render.render(write_still=True)
