"""Builds the cars and writes them for the engine: `python scripts/cars/export.py [sedan|suv|pickup ...] [--blend <folder>]`, each a module of
src/vehicles/cars, `PARTS` (the body), `WHEEL` (one, its outside to +x) and `INFO`. Needs Blender's Python (`pip install bpy numpy`)."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import car  # noqa: E402  (it puts the semi's scripts on the path)
import bpy  # noqa: E402
from shop import tidy  # noqa: E402

OUT = os.path.join(HERE, '..', '..', 'src', 'vehicles', 'cars')


def main(names):
    os.makedirs(OUT, exist_ok=True)
    for name in names or list(car.SPECS):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        body, wheel = car.build(name), car.wheel(name)
        path, n = os.path.join(OUT, f'{name}.js'), 0
        with open(path, 'w') as f:
            f.write(f'// The {name} (scripts/cars/car.py). Made by scripts/cars/export.py; do not edit.\n')
            for title, model in (('PARTS', body), ('WHEEL', wheel)):
                parts, k = model.pack()
                n += k * (4 if title == 'WHEEL' else 1)
                f.write(f'export const {title} = [\n' + ''.join('  ' + json.dumps(p, separators=(',', ':')) + ',\n' for p in parts) + '];\n')
            f.write('export const INFO = ' + json.dumps(tidy(body.points)) + ';\n')
        print(name, n, 'triangles', os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    main(sys.argv[1:])
