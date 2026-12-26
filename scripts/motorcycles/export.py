"""Builds the motorcycles and their engine in Blender and writes them for the engine.

    python scripts/motorcycles/export.py [work] [name ...]

writes src/vehicles/motorcycles/<name>.js for each of `engine`, `cruiser` and `chopper`, and saves them as .blend files in `work`,
if given, to look at (every choice of part at once). Needs Blender as a Python module (pip install bpy).
"""
import importlib
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

from shop import write  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'vehicles', 'motorcycles')
NAMES = ('engine', 'cruiser', 'chopper')


def main(args):
    work = args[0] if args and args[0] not in NAMES else None
    for name in [a for a in args if a in NAMES] or NAMES:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        make = getattr(importlib.import_module(name), name)
        m = make()
        parts, triangles = m.pack()
        path = os.path.join(OUT, f'{name}.js')
        write(path, (make.__doc__ or m.points.get('about', f'The {name}')).split(':')[0].strip().rstrip('.') + f' (scripts/motorcycles/{name}.py).', parts, {'name': name, **m.points})
        print(name, triangles, 'triangles', os.path.getsize(path) // 1024, 'KB')
        if work:
            os.makedirs(work, exist_ok=True)
            m.objects()
            bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.path.join(work, f'{name}.blend')))


if __name__ == '__main__':
    main(sys.argv[1:])
