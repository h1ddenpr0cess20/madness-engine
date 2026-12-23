"""
Render the ink portrait: python render.py <file.blend> <out prefix> <size> <camera> <bearing> [<bearing> ...]

The camera is "hero" (the drawing's frame) or "whole" (all of him). Each bearing (degrees the camera has gone round him from the drawing's viewpoint) gives <prefix><bearing>.png.
"""
import math
import os
import sys

import bpy

blend, prefix, size, camera, *bearings = sys.argv[1:]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(blend))
scene = bpy.context.scene
scene.camera = bpy.data.objects[camera]
scene.render.resolution_y = int(size)
scene.render.resolution_x = int(size) if camera == 'hero' else int(size) * 5 // 16 * 2     # He stands tall.
for b in bearings:
    bpy.data.objects['orbit'].rotation_euler.z = math.radians(float(b))
    scene.render.filepath = f'{os.path.abspath(prefix)}{int(float(b)):03d}.png'
    bpy.ops.render.render(write_still=True)
