"""Portrait pass. The ink is tapered geometry on the same surface as the eyelids."""

import numpy as np
from numpy import cos, exp, pi, sin

from model import circle, curve, stroke, xyz


# Chin to crown, width and front/back limits. Far more loops across the lids,
# tip of the nose and bowed lower lip than on the hidden half of the skull.
PROFILE = curve([
    (1427,  3,  67,  63), (1431, 14, 76, 41), (1443, 32, 81,  15),
    (1457, 51,  82, -11), (1465, 59, 85, -25), (1472, 64, 86, -38),
    (1484, 71,  86, -68), (1498, 78, 88, -89), (1505, 81, 89, -94),
    (1512, 84,  90,-101), (1526, 87, 90,-113), (1546, 89, 88,-118),
    (1567, 90,  90,-119), (1590, 91, 88,-117), (1624, 87, 76,-106),
    (1656, 71,  52, -89), (1681, 42, 26, -64), (1690,  3,-14, -21),
], 4).T


def profile(y):
    return [np.interp(y, PROFILE[0], q) for q in PROFILE[1:]]


def surface(x, y):
    width, front, back = profile(y)
    side = np.minimum(1, abs(x)/width)
    # Flatter than a sphere across the cheekbones, curving away at the temples.
    z = front - (front-back)*.5*(1-np.sqrt(1-side**2.4))
    z += (10*exp(-((y-1507)/6)**2) + 6*exp(-((y-1519)/21)**2))*exp(-(x/8.3)**2)
    z += 1.35*exp(-((y-1465)/4.4)**2 - (x/14)**2)
    z -= 1.1*exp(-((y-1457)/4.5)**2 - (x/16)**2)
    return z


def mark(model, name, material, points, lift=1.1, binding='head'):
    """Follow the cheek in depth, including under a turned head."""
    x, y, r = curve(points, 4).T
    path = np.column_stack([x, y, surface(x, y)+lift, np.maximum(.09, r)])
    model.loft(name, material, stroke(path, steps=1, flat=.48), binding)


# Both lids, the rim of the sclera and the blink key follow this one drawing.
# x from nose to temple, then the lower and upper edges of the opening.
LIDS = curve([
    (13, 1543, 1544), (15, 1539, 1549), (20, 1534.5, 1554.5),
    (28, 1531.4, 1559), (37, 1530.6, 1561.7), (47, 1531.4, 1562.6),
    (55, 1534.7, 1561.5), (60, 1541, 1559), (62, 1551, 1556)
], 5).T
IRIS_HEIGHT = 46


def eye(model, s, side):
    # Wrap the sclera around the cheek. Its extra depth is greatest at the
    # pupil and vanishes along the lids, even at the outside corner.
    x, low, high = LIDS
    u = (x - x[0])/(x[-1] - x[0])
    f = np.linspace(0, 1, 11)[:, None]
    y = (1-f)*low + f*high
    dome = sin(pi*u)*sin(pi*f)
    z = surface(x, y) + 1.05 + 3.1*dome
    lens = xyz(s*x, y, z)
    grid = np.concatenate((lens, lens[::-1] - [0, 0, 9]), axis=0)
    uv = np.stack([.5 + (grid[..., 0] - s*36)/44, .5 - (grid[..., 1]-1547.8)/IRIS_HEIGHT], axis=-1)
    model.loft('eye'+side, 'eye', grid.transpose(1, 0, 2), 'eye'+side, uv=uv.transpose(1, 0, 2), panel=True)
    name = 'lashUp'+side

    def line(points, mat='ink', group=name, lift=2.1):
        mark(model, group, mat, [(s*x, y, r) for x, y, r in points], lift)

    # Broad arched upper stroke, a blunt outside turn and an open lower lid.
    line([(12.5, 1543, .09), (15, 1549, .9), (20, 1555, 1.45), (28, 1559.6, 1.75),
          (37, 1562.4, 2.1), (47, 1563.1, 2.38), (56, 1562, 2.8),
          (62, 1559, 2.5), (64, 1555, .35)])
    line([(55, 1562, .2), (61, 1559, 2.65), (62, 1550, 1.85), (60, 1541, 1.16),
          (56, 1535.2, .08)])
    line([(24, 1532.1, .05), (35, 1530.4, .49), (45, 1530.9, .74),
          (53, 1533.5, .98), (59, 1539.2, .09)], group='lashLow'+side)
    line([(16, 1556, .07), (27, 1564.4, .54), (42, 1568, .65),
          (55, 1568.2, .06)], 'umber', 'lid crease')
    line([(33, 1526.8, .07), (45, 1526, .48), (53, 1528, .07)], 'umber', 'lid crease')
    b = 'brow'+side
    rise = 1.5 if s == 1 else 0
    brow = [(10, 1564+rise, .18), (19, 1568+rise, 3.15), (38, 1575.4, 3.6)]
    if s == 1:
        line(brow + [(47, 1577.5, 2.7)], group=b)
        line([(51, 1578.2, 2.35), (59, 1579, 1.72), (70, 1575, .08)], group=b)
    else:
        line(brow + [(54, 1578.7, 2.15), (68, 1576, .08)], group=b)
    for i in range(3):
        x = 44 + i*5
        line([(x+5, 1522-i, .06), (x, 1516+i*.32, .58), (x-1, 1515+i*.32, .05)],
             'umber', 'cheek hatching', 1)


def ear(model, s):
    def point(u, v, depth):
        return [s*(89 + .76*u + .65*depth), 1520+v, -10-.65*u+.76*depth]
    a = circle(22)
    q = np.linspace(-1.54, 1.54, 11)[:, None]
    u, v, d = (12+2.5*sin(q))*cos(q)*sin(a)+7*sin(q), 30*sin(q), 8*cos(q)*cos(a)
    model.loft('body', 'skin', xyz(*point(u, v, d)))
    model.loft('ear hollow', 'umber', xyz(*point(u*.75, v*.78, d*.61+4.3)))
    for path in [
        [(-4, -20, 1), (3, -7, 2.3), (2, 3, 2.4), (-3, 9, .4)],
        [(2, -6, .5), (9, 5, 2), (12, 16, 2), (8, 20, 2), (-4, 15, 1)],
    ]:
        model.loft('body', 'skin', stroke([(*point(x, y, 9.2), r) for x, y, r in path], (s*.65, 0, .76)))


def portrait(model):
    y, w, front, back = PROFILE[:, :, None]
    a = circle(96)
    x = w*sin(a)
    z = np.where(cos(a) >= 0, surface(x, y), (front+back)/2 + (front-back)/2*cos(a))
    model.loft('body', 'skin', xyz(x, y, z))
    for s, side in [(1, 'L'), (-1, 'R')]:
        ear(model, s)
        eye(model, s, side)
    mark(model, 'nose plane', 'umber', [(-5, 1506, .08), (-2, 1502, .62),
                                          (2, 1502, 1.05), (6, 1506, .11)])
    mark(model, 'nose glint', 'light', [(-1, 1517, .08), (-1.8, 1510, 1.25), (-1, 1507, .08)])
    mark(model, 'lip shadow', 'umber', [(-9, 1459, .12), (-1, 1458, .9), (8, 1459, .14)])
    mouth(model)


def mouth(model):
    """Thin curved cels tucked inside the lip line. Open them on the Speak key."""
    u = np.linspace(-1, 1, 33)[:, None]
    t = np.array([0, .5, 1])
    x = 24*u
    for name, material, half, lift in [('mouth', 'ink', 1.15, 1.8), ('teethUp', 'teeth', .24, 1.4),
                                       ('teethLow', 'teeth', .23, 1.35), ('tongue', 'tongue', .28, 1.31)]:
        edge = np.maximum(.055, (1-u**2)**.6)
        y = 1469 + 4*u*u + 1.7*u*u*u + half*edge*(2*t-1)
        z = surface(x, y)+lift
        face = xyz(x, y, z)
        mesh = np.concatenate([face, face[:, ::-1] - [0, 0, 1.9]], axis=1)
        model.loft(name, material, mesh, panel=True)


def expression(name, points):
    """Blender relative shape keys. Reproject moving lines onto the cheek in depth."""
    x, y, z = points.T
    a = abs(x)
    if name.startswith(('eye', 'lashUp', 'lashLow')):
        # Follow the curved closed lid. Keep the iris behind the brush line.
        seam = 1536 + .012*(a-35)**2
        if name.startswith('eye'):
            y1 = seam + .016*(y-seam)
            z1 = surface(x, y1) + .25 - 8*(z < surface(x, y) - 1)
        else:
            upper = name.startswith('lashUp')
            low = np.interp(a, LIDS[0], LIDS[1])
            high = np.interp(a, LIDS[0], LIDS[2])
            dy = np.clip(y-(high if upper else low), -3, 3)
            y1 = seam + dy*(.69 if upper else .31)
            z1 = surface(x, y1) + (z-surface(x, y))
        return 'blink', xyz(x, y1, z1)
    if name.startswith('brow'):
        y1 = y + .145*(a-44)
        return 'focus', xyz(x, y1, z+surface(x, y1)-surface(x, y))
    if name == 'lip shadow':
        y1 = y-6
        return 'speak', xyz(x, y1, z+surface(x, y1)-surface(x, y))
    if name in ('mouth', 'teethUp', 'teethLow', 'tongue'):
        # Vertex order within a ring is lip to lip, returning behind the face.
        lane = np.arange(len(x)) % 6
        t = np.minimum(lane, 5-lane)/2
        u = x/24
        r = np.maximum(.02, 1-u*u)
        top = 1465 + 14*r**.73
        bottom = 1465 - 12*r**.7
        if name == 'mouth':
            y1 = bottom + (top-bottom)*t
            lift = 3.3
        elif name == 'teethUp':
            y1 = top - (.9 + 5*(1-t))*r**.55
            lift = 5.25
        elif name == 'teethLow':
            y1 = bottom + (.9 + 2.4*t)*r**.62
            lift = 5.25
        else:
            y1 = bottom + (2.8 + 6*r*t)*r**.62
            lift = 6.29
        x1 = x * (1.12 if name == 'mouth' else 1 if name != 'tongue' else .82)
        return 'speak', xyz(x1, y1, surface(x1, y1) + lift - 1.9*(lane >= 3))
    return None
