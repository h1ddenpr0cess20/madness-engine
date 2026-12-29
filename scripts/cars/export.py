"""Builds the cars and writes them for the engine: `python scripts/cars/export.py [sedan|suv|pickup|bus ...] [--blend <folder>]`, each a module of
src/vehicles/cars, `PARTS` (the body), `WHEEL` (one, its outside to +x) and `INFO`. Needs Blender's Python (`pip install bpy numpy`)."""
import base64
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import car  # noqa: E402  (it puts the semi's scripts on the path)
import bus  # noqa: E402
import bpy  # noqa: E402
from shop import tidy  # noqa: E402

OUT = os.path.join(HERE, '..', '..', 'src', 'vehicles', 'cars')


def main(names):
    os.makedirs(OUT, exist_ok=True)
    for name in names or [*car.SPECS, 'bus']:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        body, wheel = (bus.bus(), bus.wheel()) if name == 'bus' else (car.build(name), car.wheel(name))
        path, n = os.path.join(OUT, f'{name}.js'), 0
        with open(path, 'w') as f:
            f.write(f'// The {name} (scripts/cars/{'bus' if name == 'bus' else 'car'}.py). Made by scripts/cars/export.py; do not edit.\n')
            for title, model in (('PARTS', body), ('WHEEL', wheel)):
                parts, k = model.pack()
                # (Of the semi's wheels, the steel ones.)
                parts = [{q: v for q, v in p.items() if q != 'when'} for p in parts if 'steel' in p.get('when', {}).get('wheels', 'steel')]
                k = sum(len(base64.b64decode(p['index'])) // 6 for p in parts)
                n += k * (4 if title == 'WHEEL' else 1)
                f.write(f'export const {title} = [\n' + ''.join('  ' + json.dumps(p, separators=(',', ':')) + ',\n' for p in parts) + '];\n')
            f.write('export const INFO = ' + json.dumps(tidy(body.points)) + ';\n')
        print(name, n, 'triangles', os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    main(sys.argv[1:])
