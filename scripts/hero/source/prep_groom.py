from pathlib import Path
import sys,bpy
src=Path(sys.argv[-1])
for filename in sorted(src.glob('*male*01.blend'))+sorted(src.glob('*male*04.blend')):
    bpy.ops.wm.open_mainfile(filepath=str(filename.resolve()))
    o=next(o for o in bpy.context.scene.objects if o.name.startswith('Hair'))
    o.parent=None;o.animation_data_clear()
    for m in o.modifiers:
        if m.type=='ARMATURE':m.object=None
    for block in [o.data.shape_keys,o.data.materials[0].node_tree]:
        if not block.animation_data:continue
        for fc in block.animation_data.drivers:
            for v in fc.driver.variables:
                for target in v.targets:target.id=None
    bpy.data.libraries.write(str(Path(filename.name).resolve()),{o},compress=True)
