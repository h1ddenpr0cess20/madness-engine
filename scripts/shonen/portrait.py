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


def eye(model, s, side):
    # The shallow domed lens sits just proud of the orbital plane. Double the
    # perimeter back behind the skin so its edge stays hidden in profile.
    u = np.linspace(0, 1, 29)
    x = 12 + 51*u
    low = np.interp(u, [0, .08, .28, .51, .73, .93, 1], [1543, 1538, 1534, 1533, 1534, 1539, 1553])
    high = np.interp(u, [0, .18, .46, .74, .92, 1], [1544, 1551, 1557, 1560, 1560, 1556])
    f = np.linspace(0, 1, 11)[:, None]
    y = (1-f)*low + f*high
    dome = sin(pi*u)*sin(pi*f)
    z = surface(x, y) + 1.5 + 3.8*dome
    lens = xyz(s*x, y, z)
    grid = np.concatenate((lens, lens[::-1] - [0, 0, 9]), axis=0)
    uv = np.stack([.5 + (grid[..., 0] - s*35.8)/40, .5 - (grid[..., 1]-1546.1)/42], axis=-1)
    model.loft('eye'+side, 'eye', grid.transpose(1, 0, 2), 'eye'+side, uv=uv.transpose(1, 0, 2))
    name = 'lashUp'+side

    def line(points, mat='ink', group=name, lift=2.6):
        mark(model, group, mat, [(s*x, y, r) for x, y, r in points], lift)

    line([(11, 1542, .22), (20, 1550, 1.25), (34, 1556.5, 2), (49, 1560, 2.45),
          (60, 1561, 2.7), (68, 1564, .13)])
    line([(52, 1561, .5), (62, 1559, 2.15), (60, 1542, .99), (56, 1537.5, .18)])
    line([(58, 1559, .3), (63, 1557.5, 1.5), (66, 1559, .08)])
    line([(13, 1540, .12), (22, 1534.6, .68), (38, 1533, .69), (50, 1534.3, .8),
          (61, 1540, .99), (65, 1544, .06)], group='lashLow'+side)
    line([(18, 1556, .08), (32, 1562, .49), (50, 1566, .69), (60, 1567, .08)], 'umber', 'lid crease')
    line([(32, 1529, .1), (46, 1528.2, .63), (55, 1530, .08)], 'umber', 'lid crease')
    # A little asymmetry in the brows and a split on his left.
    b = 'brow'+side
    rise = 2 if s == 1 else 0
    brow = [(9, 1559+rise, .25), (18, 1562+rise, 3.7), (40, 1573, 3.6)]
    if s == 1:
        line(brow + [(47, 1575, 2.6)], group=b)
        line([(51, 1576, 2.3), (59, 1577, 1.87), (72, 1575, .08)], group=b)
    else:
        line(brow + [(56, 1577, 2.2), (68, 1576, .08)], group=b)
    line([(8, 1556, .1), (12, 1560, .64), (12, 1567+rise, .08)], 'umber', 'lid crease')
    for i in range(3):
        x = 44 + i*5
        line([(x+5, 1524-i, .06), (x, 1518+i*.32, .68), (x-1, 1517+i*.32, .05)],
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
    # Brushed brass ear cuff.
    a = circle(9)
    t = np.linspace(0, 2*pi, 19)[:, None]
    model.loft('ear cuffs', 'gold', xyz(*point(1+(8+1.65*cos(a))*cos(t), -26+(10+1.65*cos(a))*sin(t), 7+2*sin(a))))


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
        seam = 1536 + .014*(a-33)**2
        if name.startswith('eye'):
            y1 = seam + .016*(y-seam)
            z1 = surface(x, y1) + .25 - 8*(z < surface(x, y) - 1)
        else:
            upper = name.startswith('lashUp')
            low = np.interp(a, [12, 16, 26, 38, 49, 59, 63], [1543, 1538, 1534, 1533, 1534, 1539, 1553])
            high = np.interp(a, [12, 21, 35, 50, 59, 63], [1544, 1551, 1557, 1560, 1560, 1556])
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
