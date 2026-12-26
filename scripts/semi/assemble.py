"""Puts the models together as the engine does, for previews and the .blend files."""
import importlib
import math

import numpy as np
from mathutils import Matrix

STOCK = {
    'bumper': 'painted', 'grille': 'chrome', 'wheels': 'polished', 'fairings': 'true', 'bullbar': 'false', 'mirrors': 'black', 'visor': 'false', 'stacks': 'false', 'upper': 'up', 'trailer': 'van', 'load': 'none', 'skirts': 'true', 'tail': 'false', 'screens': 'digital', 'deflector': 'true',
}


TRACK = {'steer': 1.02, 'drive': 0.93, 'trailer': 0.93}
AXLES = {'steer': [5.80], 'drive': [0.66, -0.66], 'trailer': [-11.51, -12.76]}


def models(name, when):
    """What `name` is made of: [(model, where)]."""
    if name.endswith('wheels'):
        import wheels
        name = name[:-7]
        w = wheels.wheel(name)
        return [(w, Matrix.Translation((s * TRACK[name], 0.51, z)) @ Matrix.Diagonal((s, 1, 1, 1))) for z in AXLES[name] for s in (1, -1)] if not when.get('one') else [(w, Matrix.Translation((0, 0.51, 0)))]
    m = getattr(importlib.import_module(name), name)()
    return [(m, Matrix.Translation((0, 0, HITCH)) if name == 'trailer' else Matrix())]


HITCH = 0.30


def about(at, axis, angle):
    T = Matrix.Translation(at)
    return T @ Matrix.Rotation(angle, 4, axis) @ T.inverted()


def mover(when):
    """What turns each joint, for `hood=`, `doors=` and `gates=` from 0 to 1."""
    from body import DOOR_HINGE, HINGE
    from trailer import HALF, REAR

    def move(name, joint):
        if joint == 'hood':
            return about(HINGE, 'X', 1.15 * float(when.get('hood', 0)))
        if joint in ('door left', 'door right'):
            s = 1 if joint == 'door left' else -1
            return about((s * DOOR_HINGE[0], *DOOR_HINGE[1:]), 'Y', -s * 1.15 * float(when.get('doors', 0)))
        if joint in ('gate left', 'gate right'):
            s = 1 if joint == 'gate left' else -1
            return about((s * (HALF - 0.077), 0, REAR - 0.010), 'Y', -s * 4.6 * float(when.get('gates', 0)))
        return None
    return move
