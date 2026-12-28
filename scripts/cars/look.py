"""Renders a car as it is built, to look at: `python scripts/cars/look.py <out.png> <sedan|suv|pickup> [front34|rear34|side|nose|wheel ...]`."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import car  # noqa: E402  (it puts the semi's scripts on the path)
import bpy  # noqa: E402
import preview  # noqa: E402
from mathutils import Matrix  # noqa: E402

VIEWS = {'front34': ((4.2, 1.55, 6.0), (0.1, 0.62, 0.25), 50), 'rear34': ((4.4, 1.9, -5.8), (0, 0.65, -0.3), 50), 'side': ((11, 1.1, 0), (0, 0.72, 0), 75), 'nose': ((1.5, 1.05, 4.6), (0.3, 0.6, 2.2), 45), 'wheel': ((2.6, 0.7, 2.6), (0.85, 0.42, 1.4), 60), 'far': ((5.6, 1.8, 7.4), (0.1, 0.85, 0.2), 50), 'farback': ((5.4, 2.6, -7.0), (0, 0.8, -0.4), 50), 'bus': ((8.6, 2.4, 10.4), (0, 1.35, 1.6), 45), 'door': ((-8.0, 2.2, 10.0), (0, 1.35, 1.6), 45), 'busback': ((7.6, 2.8, -11.0), (0, 1.3, -1.5), 45), 'busnear': ((3.6, 1.6, 7.6), (0.6, 1.3, 4.4), 40), 'arch': ((2.4, 0.9, -2.4), (0.85, 0.5, -1.4), 60), 'cowl': ((1.9, 2.0, 1.6), (0.6, 1.0, 0.7), 50), 'deck': ((1.8, 1.9, -3.0), (0.6, 0.95, -1.7), 50), 'top': ((3.0, 6.5, 3.0), (0, 0.6, 0), 45), 'tail': ((-1.6, 1.2, -4.8), (-0.25, 0.65, -2.2), 45)}


def main(out, name, *views):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    table = {**preview.surfaces(), 'lining dark': ['#26272b', 0.8, 0], 'alloy': ['#b8bcc0', 0.3, 1]}
    if name == 'bus':
        import bus
        from wheels import wheel as big
        body, wheel = bus.bus(), big('steer')
        at = [(x * s, y, z, s) for x, y, z in (body.points['front'], body.points['rear']) for s in (1, -1)]
    else:
        body, wheel, at = car.models(name)
    preview.show(body, {}, table)
    for x, y, z, s in at:
        preview.show(wheel, {'wheels': 'steel'}, table, lambda j, x=x, y=y, z=z, s=s: Matrix.Translation((x, y, z)) @ Matrix.Rotation(0 if s > 0 else 3.14159265, 4, 'Y'))
    cam = preview.stage((900, 560), 10)
    for v in views or ['front34']:
        preview.look(cam, *VIEWS[v])
        bpy.context.scene.render.filepath = os.path.abspath(out.replace('.png', f'-{v}.png'))
        bpy.ops.render.render(write_still=True)


main(*sys.argv[1:])
