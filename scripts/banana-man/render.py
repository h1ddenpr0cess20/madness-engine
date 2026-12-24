"""
Render the banana man: python render.py <file.blend> <out prefix> <size> <bearing> [<bearing> ...]

Each bearing (degrees the camera has gone round him from the drawing's viewpoint) gives <prefix><bearing>.png.
"""
import math
import os
import sys

import bpy

blend, prefix, size, *bearings = sys.argv[1:]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend))
scene = bpy.context.scene
scene.render.resolution_x = scene.render.resolution_y = int(size)
for b in bearings:
    bpy.data.objects['orbit'].rotation_euler.z = math.radians(float(b))
    scene.render.filepath = f'{os.path.abspath(prefix)}{int(float(b)):03d}.png'
    bpy.ops.render.render(write_still=True)
