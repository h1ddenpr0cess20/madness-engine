"""Builds the boats and motors in Blender and writes them for the engine.

    python scripts/boats/export.py [work] [name ...]

writes src/vehicles/boats/<name>.js for each boat and src/vehicles/boats/motors.js, and saves them as .blend files in
`work`, if given, to look at. Needs Blender as a Python module (pip install bpy).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import motors  # noqa: E402
from boats import BOATS  # noqa: E402
from kit import write  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'vehicles', 'boats')
COLORS = dict(hull=(0.02, 0.05, 0.20), bottom=(0.7, 0.7, 0.7), cap=(0.05, 0.06, 0.1), accent=(0.8, 0.1, 0.05), accent2=(0.8, 0.8, 0.8), carpet=(0.12, 0.13, 0.15), seat=(0.05, 0.05, 0.06), wood=(0.5, 0.3, 0.12), glass=(0.3, 0.5, 0.6))


def rounded(v):
    if isinstance(v, dict):
        return {k: rounded(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [rounded(x) for x in v]
    if hasattr(v, 'item'):
        v = v.item()
    return round(v, 4) if isinstance(v, float) else v


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def main(args):
    work = args[0] if args and not args[0] in BOATS and args[0] != 'motors' else None
    names = [a for a in args if a in BOATS or a == 'motors'] or [*BOATS, 'motors']
    os.makedirs(OUT, exist_ok=True)
    for name in names:
        fresh()
        if name == 'motors':
            made = {'big': motors.outboard('big', 'big'), 'mid': motors.outboard('mid', 'mid'), 'small': motors.outboard('small', 'small'), 'prop3': motors.propeller(3, wide=1.1), 'prop4': motors.propeller(4, wide=0.95), 'prop5': motors.propeller(5, wide=0.8), 'trolling': motors.trolling(), 'pole': motors.power_pole(), 'paddle': motors.oar(True), 'oar': motors.oar()}
            with open(os.path.join(OUT, 'motors.js'), 'w') as f:
                import json
                f.write('// The motors, propellers and paddles (scripts/boats/motors.py). Made by scripts/boats/export.py; do not edit.\n')
                for i, (k, m) in enumerate(made.items()):
                    parts, tris = m.pack()
                    f.write(f'export const {k.upper()} = {{ info: {json.dumps(rounded(m.points))}, parts: [\n' + ''.join('  ' + json.dumps(p, separators=(',', ':')) + ',\n' for p in parts) + '] };\n')
                    m.objects((i * 1.2, 0, 0), COLORS)
                    print(k, tris, 'triangles')
        else:
            m = BOATS[name]()
            parts, tris = m.pack()
            write(os.path.join(OUT, f'{name}.js'), BOATS[name].__doc__.split(':')[0] + ' (scripts/boats/boats.py).', parts, rounded({'name': name, **m.points}))
            m.objects(colors=COLORS)
            print(name, tris, 'triangles', os.path.getsize(os.path.join(OUT, f'{name}.js')) // 1024, 'KB')
        if work:
            os.makedirs(work, exist_ok=True)
            bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.path.join(work, f'{name}.blend')))


if __name__ == '__main__':
    main(sys.argv[1:])
