"""Builds the truck and its trailers and writes them for the engine: `python scripts/semi/export.py [model ...] [--blend <folder>]`.

Each model is a module of src/vehicles/semi, `PARTS` and `INFO`. With --blend, the truck is also saved as Blender has it, put together, a collection for each model:
a .blend to open, look at and render. Needs Blender's Python (`pip install bpy numpy`).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402

import assemble  # noqa: E402
import body  # noqa: E402
import chassis  # noqa: E402
import engine  # noqa: E402
import interior  # noqa: E402
import preview  # noqa: E402
import shapes  # noqa: E402
import trailer  # noqa: E402
import wheels  # noqa: E402
from shop import tidy, write  # noqa: E402

OUT = os.path.join(HERE, '..', '..', 'src', 'vehicles', 'semi')
ABOUT = {
    'body': 'The hood, cab, sleeper, doors, bumper, grilles, lamps and fairings (scripts/semi/body.py)', 'engine': 'The engine, its cooling pack and its transmission (scripts/semi/engine.py)', 'chassis': 'The frame, axles, tanks, fifth wheel and all that hangs from them (scripts/semi/chassis.py)',
    'interior': 'The dashboard, seats and sleeper (scripts/semi/interior.py)', 'wheels': 'The wheels, by where they go (scripts/semi/wheels.py)', 'trailer': 'The dry van and the refrigerated trailer (scripts/semi/trailer.py)', 'flatbed': 'The flatbed and its loads (scripts/semi/trailer.py)',
}
HULL = dict(length=shapes.Z(0) + 1.6, wheelbase=shapes.WHEELBASE, radius=shapes.TIRE, front=shapes.Z(0), back=-1.6, top=shapes.TOP, seam=shapes.SEAM, track=assemble.TRACK, tandem=assemble.AXLES['drive'])


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make(name):
    """A model's parts, packed, with what the engine is told of it."""
    if name == 'wheels':
        # (What two of them have alike is there once, for both.)
        found = {}
        for kind in ('steer', 'drive', 'trailer'):
            for part in wheels.wheel(kind).pack()[0]:
                found.setdefault(json.dumps(part), (part, []))[1].append(kind)
        return [{'name': part['name'], 'on': kinds, **part} for part, kinds in found.values()], {}
    m = {'body': body.body, 'engine': engine.engine, 'chassis': chassis.chassis, 'interior': interior.interior, 'trailer': trailer.trailer, 'flatbed': trailer.trailer}[name]()
    parts, _ = m.pack()
    if name in ('trailer', 'flatbed'):
        # (What every trailer has is in both: only one of them is loaded.)
        parts = [p for p in parts if (p.get('when', {}).get('trailer') == 'flatbed') == (name == 'flatbed') or 'trailer' not in p.get('when', {})]
    info = {k: v for k, v in m.points.items()}
    if name == 'body':
        info.update(HULL)
    return parts, tidy(info)


def blend(folder, kinds=('van', 'reefer', 'flatbed')):
    """The whole of it as it comes, saved for Blender."""
    os.makedirs(folder, exist_ok=True)
    table = preview.surfaces()
    for kind in kinds:
        fresh()
        when = {**assemble.STOCK, 'sleeper': 'true', 'trailer': kind, 'load': 'lumber' if kind == 'flatbed' else 'none'}
        move = assemble.mover(when)
        scene = bpy.context.scene
        for name in ('body', 'interior', 'engine', 'chassis', 'steer wheels', 'drive wheels', 'trailer', 'trailer wheels'):
            for model, base in assemble.models(name, when):
                before = set(scene.collection.objects)
                preview.show(model, when, table, lambda j, base=base, name=name: base @ (move(name, j) or Matrix()))
                into = bpy.data.collections.get(name) or bpy.data.collections.new(name)
                if into.name not in scene.collection.children:
                    scene.collection.children.link(into)
                for ob in set(scene.collection.objects) - before:
                    scene.collection.objects.unlink(ob)
                    into.objects.link(ob)
        cam = preview.stage()
        preview.look(cam, *preview.VIEWS['hero'])
        for me in [m for m in bpy.data.meshes if not m.users]:
            bpy.data.meshes.remove(me)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.path.join(folder, f'semi-{kind}.blend')), compress=True)


def main(args):
    folder = None
    if '--blend' in args:
        i = args.index('--blend')
        folder, args = args[i + 1], args[:i] + args[i + 2:]
    os.makedirs(OUT, exist_ok=True)
    for name in args or ([] if folder else ABOUT):
        fresh()
        parts, info = make(name)
        path = os.path.join(OUT, f'{name}.js')
        write(path, ABOUT[name], parts, info)
        print(name, len(parts), 'parts', os.path.getsize(path) // 1024, 'KB')
    if folder:
        blend(folder)


if __name__ == '__main__':
    main(sys.argv[1:])
