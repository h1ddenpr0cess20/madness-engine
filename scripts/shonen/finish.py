"""Game mesh, articulated on the heat-weighted sculpt and its hand rig."""

import importlib

import numpy as np

import fingers
from mane import mane
from model import Model, rings, smooth
from portrait import expression, portrait
from uniform import jacket, sash, sleeves, trousers


def anatomy(model, p):
    # Drop skin hidden by the uniform and retain the heat weights on the fingers.
    v = p['P'] * 1000
    x, y, _ = v.T
    mask = (y < 989) & (y > 650) & (np.abs(x) > 158 - .21*(y-1070))
    t = p['T'][mask[p['T']].all(1)]
    _, distinct = np.unique(np.sort(t, axis=1), axis=0, return_index=True)
    t = t[np.sort(distinct)]
    keep, idx = np.unique(t.ravel(), return_inverse=True)
    # The sleeve and the deltoid must turn as a unit, including overhead.
    # Fit the cut under the bracer, then sculpt along the elbow centreline.
    for sign, side in [(1, 'L'), (-1, 'R')]:
        def muscles(x, y, z):
            flex = smooth(y-.12*(z+32), 1017, 1152)
            return {'arm'+side: flex, 'fore'+side: 1-flex}
        rows = [(y, sign*(228.6-.213*(y-1084)), depth, width, radius)
                for y, depth, width, radius in [
                    (965,-26,36,41), (992,-27,39,44), (1026,-27,44,47), (1046,-29,44,45),
                    (1070,-33,40,42), (1086,-35,38,43), (1100,-32,38,43), (1132,-25,43,49),
                    (1171,-20,48,54), (1199,-18,50,54), (1221,-19,49,52),
                    (1240,-21,47,51), (1261,-21,41,42)
                ]]
        model.loft('body', 'skin', rings(rows, steps=2), muscles)
    model.loft('body', 'skin', rings([
        (1340, 0, -20, 89, 58), (1390, 0, -20, 63, 57),
        (1420, 0, -22, 53, 54), (1468, 0, -17, 51, 51), (1500, 0, -13, 50, 51)
    ]), lambda x,y,z: {'neck': smooth(y, 1490, 1410), 'head': smooth(y, 1410, 1490)})
    model.add('hands', 'skin', v[keep], idx.reshape(-1, 3), (p['I'][keep], p['w'][keep]))


def build(skeleton, source, who='hero'):
    """Build `who`: 'hero', or another figure to his design with its own face, hair and proportions ('heroine':
    heroine.py, 'model_xx': model_xx.py)."""
    other = None if who == 'hero' else importlib.import_module(who)
    if other:
        other.configure()
    model = Model(skeleton)
    bare = getattr(other, 'BARE_HANDS', False)
    anatomy(model, fingers.refine(source) if bare else source)
    if bare:
        fingers.nails(model)
    portrait(model)
    (other.tresses if other else mane)(model)
    jacket(model)
    sleeves(model)
    trousers(model)
    sash(model)
    parts = model.finish(expression)
    if other:
        other.retarget(model, parts, skeleton)
    return parts
