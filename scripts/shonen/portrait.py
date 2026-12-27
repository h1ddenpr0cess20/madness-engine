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


def set_profile(rows):
    """Draw the head to another profile (rows as PROFILE's): heroine.py's softer jaw and smaller chin."""
    global PROFILE
    PROFILE = curve(rows, 4).T


def profile(y):
    return [np.interp(y, PROFILE[0], q) for q in PROFILE[1:]]


def surface(x, y):
    width, front, back = profile(y)
    side = np.minimum(1, abs(x)/width)
    # Flatter than a sphere across the cheekbones, curving away at the temples.
    z = front - (front-back)*.5*(1-np.sqrt(1-side**2.4))
    z += (10*exp(-((y-1507)/6)**2) + 6*exp(-((y-1519)/21)**2))*exp(-(x/8.3)**2) * FACE.get('nose', 1)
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


# The other shapes his eyes can take (the one above, `bright`, is the default): each its own opening (x from nose to
# temple, the lower and upper edges), where the iris sits in it (x, y of its middle: its size is the same in all),
# and its lines (x, y, radius), drawn on as the default's are: the upper lash line, the stroke round the outer
# corner, the lower lash line, the lid's crease, a line under the eye, and any lashes standing off the lids.
EYE_STYLES = {
    # Long and narrow, the lid heavy and nearly flat across the iris, cut top and bottom, a wing past the corner.
    'sharp': dict(
        lids=[(12, 1540, 1541), (16, 1537.5, 1547), (22, 1535.5, 1553), (30, 1535, 1557), (39, 1536, 1559),
              (48, 1538, 1559.5), (56, 1541, 1558), (62, 1545, 1555), (66, 1549.5, 1551)],
        iris=(37, 1547),
        upper=[(11.5, 1540.5, .09), (16, 1547.6, .8), (22, 1553.7, 1.4), (30, 1557.7, 1.9), (39, 1559.8, 2.2),
               (48, 1560.3, 2.5), (56, 1558.9, 2.8), (62, 1556, 2.9), (66, 1552, 2.2), (70, 1553.6, 1.2),
               (74, 1556, .08)],
        corner=[(62, 1555.5, .3), (66, 1551, 2.0), (64, 1547, 1.2), (60, 1543, .08)],
        lower=[(26, 1535.2, .05), (38, 1535.6, .4), (48, 1537.6, .6), (56, 1540.6, .75), (62, 1544.6, .08)],
        crease=[(18, 1552, .06), (30, 1562, .45), (45, 1564, .5), (58, 1562, .05)],
    ),
    # Half-lidded and gentle: the lid low over the iris, the whole eye drooping toward its outer corner.
    'calm': dict(
        lids=[(13, 1544, 1545), (17, 1539, 1550), (23, 1535, 1554), (31, 1532.5, 1556), (40, 1532, 1556.5),
              (49, 1533, 1555), (56, 1535, 1551.5), (61, 1537.5, 1546), (64, 1539.5, 1540.5)],
        iris=(37, 1545.5),
        upper=[(12.5, 1544, .09), (17, 1550.6, .9), (23, 1555, 1.35), (31, 1557, 1.6), (40, 1557.5, 1.8),
               (49, 1556, 2.0), (56, 1552.5, 2.1), (61, 1547, 1.9), (65, 1540, .3)],
        corner=[(60, 1546, .2), (64, 1541, 1.4), (62, 1538, .6), (58, 1535.5, .06)],
        lower=[(28, 1532, .05), (40, 1531.4, .35), (52, 1533.5, .5), (59, 1536.5, .06)],
        crease=[(18, 1553, .06), (30, 1560, .5), (45, 1561, .55), (58, 1556, .05)],
        under=[(33, 1527.5, .07), (45, 1527, .4), (53, 1529, .07)],
    ),
    # Big, round and wide open, the white showing all round the iris, short lashes ticked under it.
    'round': dict(
        lids=[(14, 1541, 1542), (17, 1536, 1549), (22, 1531.5, 1556), (29, 1528.5, 1561), (37, 1527.5, 1563.5),
              (45, 1528, 1564), (52, 1530.5, 1562.5), (57, 1535, 1559), (61, 1543, 1552), (62.5, 1547, 1548.5)],
        iris=(37, 1546),
        upper=[(13.5, 1541.5, .09), (17, 1549.8, .8), (22, 1557, 1.3), (29, 1562, 1.6), (37, 1564.5, 1.8),
               (45, 1565, 2.0), (52, 1563.5, 2.2), (57, 1560, 2.3), (61, 1553, 1.8), (63, 1548, .3)],
        corner=[(59, 1557, .2), (62.5, 1550, 1.6), (61, 1543.5, .9), (57, 1536, .07)],
        lower=[(24, 1530.4, .05), (34, 1527.2, .45), (45, 1527.4, .6), (53, 1530, .7), (58, 1534.5, .07)],
        crease=[(19, 1557, .06), (30, 1567, .4), (44, 1569.5, .45), (55, 1567.5, .05)],
        lashes=[[(40, 1527, .5), (39.4, 1525, .3), (38.8, 1523.4, .05)],
                [(48, 1527.6, .55), (48.4, 1525.5, .3), (48.8, 1524, .05)],
                [(55, 1531, .5), (56.2, 1529.3, .3), (57.4, 1528, .05)]],
    ),
    # Tilted up hard at the outer corner, the upper line thick and flicked up into a wing: a glare.
    'fierce': dict(
        lids=[(14, 1537, 1538), (18, 1534.5, 1542), (25, 1533, 1547), (33, 1533.5, 1551.5), (42, 1535.5, 1555.5),
              (50, 1539, 1558.5), (57, 1544, 1560), (62, 1550.5, 1559.5), (66, 1557, 1558)],
        iris=(38, 1545.5),
        upper=[(13.5, 1537.5, .09), (18, 1542.7, 1.0), (25, 1548, 1.6), (33, 1552.5, 2.0), (42, 1556.5, 2.4),
               (50, 1559.5, 2.8), (57, 1561.2, 3.1), (62, 1560.6, 3.0), (66, 1559, 2.5), (70, 1562, 1.4),
               (74.5, 1565.5, .08)],
        corner=[(63, 1559.5, .3), (66, 1557, 1.6), (63.5, 1551.5, .9), (59.5, 1545.5, .06)],
        lower=[(26, 1533, .05), (37, 1533.8, .4), (48, 1537.4, .6), (56, 1542.6, .75), (62, 1549.5, .08)],
        crease=[(20, 1547, .06), (33, 1557, .45), (48, 1563, .5), (60, 1565, .05)],
    ),
    # Graphic: a thick, flat-topped upper line, lashes standing off it at the corner, two ticked under the eye.
    'bold': dict(
        lids=[(13, 1541, 1542), (16, 1536.5, 1550), (21, 1533, 1557), (28, 1531, 1561), (37, 1530.5, 1562.5),
              (46, 1531, 1562.5), (54, 1533.5, 1561), (59, 1538, 1558), (62.5, 1546, 1551), (63.5, 1549, 1550)],
        iris=(37, 1547),
        upper=[(12.5, 1541.5, .09), (16, 1551, 1.2), (21, 1558.2, 2.2), (28, 1562.2, 2.8), (37, 1563.7, 3.0),
               (46, 1563.7, 3.1), (54, 1562.2, 3.2), (59, 1559.2, 3.2), (62.5, 1552.2, 2.6), (64, 1549.5, .4)],
        corner=[(61, 1556, .3), (63.5, 1550.5, 1.7), (62, 1545, .9), (58, 1538.5, .06)],
        lower=[(24, 1532.2, .05), (35, 1529.8, .5), (46, 1530.4, .65), (55, 1534, .7), (60, 1539.5, .07)],
        crease=[(19, 1556, .06), (30, 1566, .45), (44, 1568, .5), (56, 1566, .05)],
        lashes=[[(54, 1564, .9), (57, 1568, .5), (60, 1570.5, .06)],
                [(59, 1561, .9), (63, 1564, .5), (66.5, 1565.5, .06)],
                [(62.5, 1553.5, .8), (66.5, 1554.8, .45), (70, 1554.8, .06)]],
        ticks=[[(42, 1529.8, .55), (41.6, 1528, .3), (41.2, 1526.4, .05)],
               [(51, 1531.6, .55), (51.6, 1530, .3), (52.2, 1528.4, .05)]],
    ),
    # Wide and hollow, tall in the middle and drawn down to a point at the nose, the upper line heavy, lashes raked off
    # the outer corner and a bag under the eye: Model XX's.
    'sunken': dict(
        lids=[(12, 1537, 1538), (15, 1534.5, 1547), (20, 1531.5, 1556), (28, 1528.5, 1562.5), (37, 1527.2, 1565.5),
              (46, 1528, 1565.5), (54, 1531, 1562.5), (60, 1536, 1557), (64, 1542, 1550), (65.5, 1545.5, 1546.5)],
        iris=(38, 1548),
        upper=[(10, 1534.5, .08), (13, 1541, 1.0), (16, 1549.5, 1.7), (21, 1558, 2.4), (28, 1564.3, 2.9),
               (37, 1567.4, 3.2), (46, 1567.4, 3.4), (54, 1564.6, 3.5), (60, 1559.4, 3.3), (65, 1551.5, 2.4),
               (69.5, 1547.5, .08)],
        corner=[(62, 1557, .3), (66, 1547.5, 1.9), (64, 1541, 1.1), (59, 1534.5, .06)],
        lower=[(20, 1531, .05), (31, 1527.3, .7), (44, 1527, .95), (54, 1530.4, .9), (61, 1536.4, .08)],
        crease=[(17, 1558, .06), (28, 1569.5, .55), (44, 1573, .6), (57, 1570, .05)],
        under=[(22, 1524.5, .06), (34, 1520.8, .6), (47, 1521.4, .6), (57, 1525.5, .06)],
        lashes=[[(53, 1566, 1.3), (58, 1570.5, .7), (63, 1573, .06)],
                [(59, 1562, 1.4), (65, 1565, .8), (71, 1565.8, .06)],
                [(64, 1554.5, 1.3), (70, 1556, .7), (75.5, 1555, .06)]],
        ticks=[[(36, 1527, .6), (35.4, 1524.4, .3), (34.6, 1522.8, .05)],
               [(45, 1527, .65), (45.4, 1524.2, .35), (45.6, 1522.6, .05)],
               [(53, 1530, .65), (54.6, 1527.4, .35), (55.8, 1526, .05)],
               [(59, 1535, .6), (61.4, 1533, .3), (63, 1532.2, .05)]],
    ),
    # Big and soft, the top of the opening arched high, the upper line thickening out to a lifted wing with three
    # long lashes swept off the outer corner and two short ones under the eye.
    'doe': dict(
        lids=[(13, 1541, 1542), (16, 1536, 1550), (21, 1531.5, 1557), (28, 1528.6, 1562), (37, 1527.6, 1564.6),
              (46, 1528.2, 1565), (53, 1530.8, 1563.4), (58, 1535, 1560), (62, 1542.5, 1554), (64, 1547, 1549)],
        iris=(37.5, 1546.5),
        upper=[(12.5, 1541.5, .09), (16, 1551, 1.0), (21, 1558.4, 1.8), (28, 1563.3, 2.3), (37, 1565.9, 2.6),
               (46, 1566.3, 2.9), (53, 1564.7, 3.2), (58, 1561.4, 3.4), (62, 1555.6, 3.0), (65.5, 1553.5, 2.0),
               (69.5, 1556, .08)],
        corner=[(61, 1557, .3), (64, 1549.5, 1.6), (62.5, 1543.5, .9), (58.5, 1536.5, .06)],
        lower=[(24, 1530, .05), (34, 1527.4, .4), (45, 1527.8, .55), (53, 1530.5, .6), (58.5, 1535, .07)],
        crease=[(19, 1558, .06), (30, 1568, .4), (44, 1570.5, .45), (56, 1568.5, .05)],
        lashes=[[(51, 1566.2, 1.3), (54, 1571.5, .8), (57.5, 1576, .06)],
                [(57, 1563.4, 1.4), (61.5, 1568.4, .85), (66.5, 1571.4, .06)],
                [(61.5, 1558, 1.3), (67, 1561.4, .8), (72.5, 1562.6, .06)]],
        ticks=[[(46, 1527.5, .5), (46.4, 1525.6, .28), (46.8, 1524.2, .05)],
               [(53, 1530.2, .5), (54, 1528.4, .28), (55, 1527.2, .05)]],
    ),
}
# (Traced from a drawing, and laid out by the figure it is of: angst_male.py.)
TRACED = ('cold', 'guarded', 'weary', 'intent', 'steady')
EYES = ('bright', *EYE_STYLES, *TRACED)
# Who the face is drawn for (heroine.py, model_xx.py and angst_male.py set theirs): the brows ('hero', 'heroine' or 'model_xx'), and
# the eye shapes in order, the first his default. The standard brows and cheek lines are drawn with the bright eye.
# ('sunken' is Model XX's alone, model_xx.py, and TRACED both Angsts', angst_male.py, which draws them.) A figure may also
# say how far out its `nose` stands, how far its `smile` turns up, how thick its `lips` are drawn, and give strokes of
# its own for its `brow` (his left's, over each eye) and its `marks` (the nose's and the lip's), in place of the ones here.
FACE = dict(brows='hero', eyes=tuple(e for e in EYES if e not in ('sunken', *TRACED)))


def eye_style(name):
    """The eye style a part is drawn for ('bright' for the default's eyes, lashes and creases), or None."""
    style = name.rsplit(' ', 1)[-1] if ' ' in name else None
    if style in EYE_STYLES or style in TRACED:
        return style
    if name.startswith(('eye', 'lashUp', 'lashLow')) or name == 'lid crease':
        return 'bright'
    return None


def lids_of(name):
    """The opening a part's eye style has (x, lower, upper)."""
    style = eye_style(name)
    return LIDS if style in (None, 'bright') else curve(EYE_STYLES[style]['lids'], 5).T


def eye(model, s, side, style=None):
    if style is not None:
        return styled_eye(model, s, side, style, EYE_STYLES[style])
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
    if 'brow' in FACE:
        return
    b = 'brow'+side
    if FACE['brows'] == 'model_xx':
        # Model XX's: thin, short and level, a little raised at the nose, so the stare is blank and not a frown.
        line([(15, 1573, .1), (23, 1575.5, 1.5), (36, 1577, 1.55), (50, 1575.5, 1.0), (60, 1571.5, .06)], group=b)
    elif FACE['brows'] == 'heroine':
        # Hers: fine, long and arched high over the eye.
        line([(12, 1571, .12), (20, 1575.5, 1.35), (33, 1581, 1.65), (46, 1583, 1.4), (58, 1580.5, .95),
              (67, 1575.5, .06)], group=b)
    else:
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


def styled_eye(model, s, side, style, spec):
    """An eye in one of EYE_STYLES, built as the default is: its sclera on its own opening, its lines over it."""
    lids = curve(spec['lids'], 5).T
    x, low, high = lids
    u = (x - x[0])/(x[-1] - x[0])
    f = np.linspace(0, 1, 11)[:, None]
    y = (1-f)*low + f*high
    dome = sin(pi*u)*sin(pi*f)
    z = surface(x, y) + 1.05 + 3.1*dome
    lens = xyz(s*x, y, z)
    grid = np.concatenate((lens, lens[::-1] - [0, 0, 9]), axis=0)
    cx, cy = spec['iris']
    # (`small`: how many times smaller than the others' his iris is, across and up.)
    kx, ky = spec.get('small', (1, 1))
    uv = np.stack([.5 + (grid[..., 0] - s*cx)*kx/44, .5 - (grid[..., 1]-cy)*ky/IRIS_HEIGHT], axis=-1)
    model.loft(f'eye{side} {style}', 'eye', grid.transpose(1, 0, 2), 'eye'+side, uv=uv.transpose(1, 0, 2), panel=True)

    def line(points, mat='ink', group=f'lashUp{side} {style}', lift=2.1):
        mark(model, group, mat, [(s*x, y, r) for x, y, r in points], lift)

    line(spec['upper'])
    line(spec['corner'])
    for lash in spec.get('lashes', []):
        line(lash)
    line(spec['lower'], group=f'lashLow{side} {style}')
    for tick in spec.get('ticks', []):
        line(tick, group=f'lashLow{side} {style}')
    line(spec['crease'], 'umber', f'lid crease {style}')
    if 'under' in spec:
        line(spec['under'], 'umber', f'lid crease {style}')


def ear(model, s):
    # (`ear`: how much higher it is than the fighter's and how much taller, how far its top leans out, and lines to draw in it for the hollow.)
    spec = FACE.get('ear', {})
    up, tall, lean, back = (spec.get(k, d) for k, d in (('up', 0), ('tall', 1), ('lean', 0), ('back', 0)))

    def point(u, v, depth):
        return [s*(89 + .76*u + .65*depth + lean*v), 1520+up+v*tall, -10-back-.65*u+.76*depth]
    a = circle(22)
    q = np.linspace(-1.54, 1.54, 11)[:, None]
    u, v, d = (12+2.5*sin(q))*cos(q)*sin(a)+7*sin(q), 30*sin(q), 8*cos(q)*cos(a)
    model.loft('body', 'skin', xyz(*point(u, v, d)))
    if 'lines' in spec:
        for path in spec['lines']:
            model.loft('ear hollow', 'umber', stroke([(*point(x, y, 8.6*np.sqrt(max(0, 1-(x/14)**2-(y/33)**2))+.4), r) for x, y, r in path], (s*.65, 0, .76)))
        return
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
        for style in FACE['eyes']:
            eye(model, s, side, None if style == 'bright' else style)
        # The traced brow is shared by all the openings. It needs no fighter's eye underneath.
        for stroke_ in FACE.get('brow', []):
            mark(model, 'brow'+side, 'ink', [(s*x, y, r) for x, y, r in stroke_], 2.1)
    if 'marks' in FACE:
        for name, points, *mat in FACE['marks']:
            mark(model, name, mat[0] if mat else 'umber', points)
        mouth(model)
        return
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
    smile = FACE.get('smile', 1)  # (how far its corners turn up, of the fighter's smirk)
    for name, material, half, lift in [('mouth', 'ink', 1.15*FACE.get('lips', 1), 1.8), ('teethUp', 'teeth', .24, 1.4),
                                       ('teethLow', 'teeth', .23, 1.35), ('tongue', 'tongue', .28, 1.31)]:
        edge = np.maximum(.055, (1-u**2)**.6)
        y = 1469 + smile*4*u*u + smile*1.7*u*u*u + half*edge*(2*t-1)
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
        lids = lids_of(name)
        low = np.interp(a, lids[0], lids[1])
        high = np.interp(a, lids[0], lids[2])
        default = eye_style(name) == 'bright'
        # (The other styles close a sixth of the way up their own opening; lashes standing off the lid keep more of
        # their length, so they lie along the shut lid rather than in a heap on it.)
        seam = 1536 + .012*(a-35)**2 if default else low + .18*(high-low)
        if name.startswith('eye'):
            y1 = seam + .016*(y-seam)
            z1 = surface(x, y1) + .25 - 8*(z < surface(x, y) - 1)
        else:
            upper = name.startswith('lashUp')
            reach = (-3, 3) if default else (-3, 12) if upper else (-12, 3)
            dy = np.clip(y-(high if upper else low), *reach)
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
