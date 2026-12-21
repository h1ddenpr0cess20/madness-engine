"""The fighter's sleeveless crossover gi, folded sash and split hip panels."""

import numpy as np
from numpy import cos, exp, pi, sin

from model import circle, curve, power, rings, smooth, stroke, xyz


def torso(x, y, z):
    # One weight field also for facings, embroidery and the layers of the sash.
    chest = smooth(y, 1025, 1220)
    hips = smooth(y, 1125, 971)
    return {'chest': chest, 'hips': hips, 'spine': 1-chest-hips}


def layer(model, name, mat, front, behind, binding=torso):
    """Close a cloth panel on its lining, keeping its cut edges crisp."""
    model.loft(name, mat, np.concatenate((front, behind[:, ::-1]), axis=1), binding, panel=True)


def band(model, name, mat, rows, binding, *, steps=1, count=40, exponent=1, slant=0, ripple=0):
    sections = rings(rows, count, steps, exponent)
    a = circle(count)
    sections[..., 1] += slant*sin(a) + ripple*cos(a*2+.5)
    model.loft(name, mat, sections, binding)


# Section through the judogi, from the waist up over the trapezius.
CHEST = curve([
    (973, 127, -94, 60), (1020, 133, -105, 73), (1042, 151, -120, 83),
    (1060, 157, -126, 89), (1090, 150, -125, 85), (1145, 151, -135, 88),
    (1185, 162, -143, 98), (1232, 170, -155, 109), (1284, 174, -154, 111),
    (1320, 175, -147, 100), (1356, 173, -136, 83), (1385, 158, -118, 69),
    (1407, 143, -100, 46), (1423, 109, -86, 34), (1430, 67, -73, 29)
], 4).T


def chest_shape(y):
    return [np.interp(y, CHEST[0], v) for v in CHEST[1:]]


def fabric(x, y, back=False):
    w, rear, front = chest_shape(y)
    u = np.clip(x/w, -.9999, .9999)
    depth = (front-rear)/2 * np.sqrt(1-abs(u)**2.46)
    # Cloth pulled diagonally into the left seam, loose above the knot.
    fold = np.zeros_like(depth)
    for h, slope, r, amplitude, center, spread in [
            (1061, .24, 9, -10, 30, 100), (1082, -.29, 11, -13, -42, 100),
            (1126, -.45, 7, -8, -70, 73), (1140, .47, 11, -11, 102, 70),
            (1178, .72, 7, -8, 121, 56), (1197, -.20, 10, -8, -92, 81),
            (1214, .23, 10, -7, 98, 69), (1310, .9, 10, -7, -130, 49)]:
        v = (y-h-slope*(x-center))/r
        fold += amplitude*exp(-((x-center)/spread)**2)*(exp(-v*v) - .48*exp(-(v-1.36)**2))
    depth += fold * (.36 if back else 1) * (1-u*u) * (.33 + .67*smooth(abs(x+55), 15, 104))
    return (front+rear)/2 + (-depth if back else depth)


def piping(model, name, mat, path, radius, back=False, offset=0, binding=torso):
    x, y = path.T
    z = fabric(x, y, back) + (-offset if back else offset)
    nodes = np.column_stack([x, y, z, np.full_like(z, radius)])
    model.loft(name, mat, stroke(nodes, count=7, steps=1), binding)


def patch(model, name, mat, outline, offset, back=False):
    """Embroidered patch tacked across the chest, curved with the cloth."""
    a, b, c, d = outline
    t = np.linspace(.01, .99, 17)[:, None]
    # The long diagonal is a ridge, with a facet each side. Sample the
    # longitudinal curvature as well, so no chord can bury itself in the gi.
    ridge = a + (c-a)*t
    def edge(k):
        return np.where(t < .48, a+(k-a)*(t/.48), c+(k-c)*((1-t)/.52))
    x, y = np.stack([edge(b), ridge, edge(d)], axis=1).transpose(2, 0, 1)
    sign = -1 if back else 1
    z = fabric(x, y, back) + sign*(offset + np.array([0, 1, 0]))
    layer(model, name, mat, xyz(x,y,z), xyz(x,y,z-sign*3))


def crest(model, x, y, r, back=False):
    # A broken solar disc and three swept rays, repeated large on the back.
    a = np.linspace(.32, 2*pi-.63, 46)
    sign = -1 if back else 1
    def arc(t, radius):
        return np.column_stack([x + sign*r*radius*cos(t), y+r*radius*sin(t)])
    for radius, size, material in [(1, .068, 'gold'), (.865, .022, 'ivory')]:
        piping(model, 'solar ring '+material, material, arc(a, radius), size*r, back, 4)
    for i, points in enumerate([
        [(-.68,-.29), (-.42,.10), (.51,.64), (.17,.22)],
        [(-.46,-.53), (-.13,-.03), (1.26,.21), (.64,-.06)],
        [(-.17,-.68), (.22,-.29), (.91,-.26), (.36,-.47)],
    ]):
        shape = np.array(points)*[sign*r, r] + [x, y]
        patch(model, 'solar rays', 'gold', shape, 6+i*1.25, back)


def jacket(model):
    # Uninterrupted outer panels give the badge and the binding a common surface.
    a = circle(72)
    y = np.unique(np.r_[np.arange(976, 1409, 6), 1415, 1423, 1430])[:, None]
    width, rear, front = chest_shape(y)
    x = width*sin(a)
    z = np.where(cos(a) < 0, fabric(x, y, True), fabric(x, y))
    model.loft('gi', 'gi', xyz(x, y, z), torso)
    # Compression shirt visible inside the V. A reinforced rib-knit stand collar.
    def bib(u, y):
        x = u * np.interp(y, [1184, 1250, 1380, 1430], [2, 28, 68, 64])
        return xyz(x, y, fabric(x, y)+3.8)
    face = bib(np.linspace(-1, 1, 20), np.linspace(1184, 1428, 38)[:, None])
    layer(model, 'undershirt', 'midnight', face, face - [0, 0, 9])
    band(model, 'undershirt', 'midnight', [
        (1398,0,-22,95,69), (1424,0,-20,77,62), (1433,0,-22,68,65),
        (1446,0,-22,66,64), (1451,0,-22,65,62)], torso, steps=2)
    band(model, 'neck welt', 'edge', [(1445,0,-22,66.5,64.5), (1449,0,-22,66,63.5)], torso)
    # Continuous bound lapels. The overlap continues diagonally into the sash.
    for sign in [-1, 1]:
        if sign == 1:
            nodes = [(-80, 987, 18), (-61, 1073, 19), (-34, 1148, 22), (0, 1201, 22)]
        else:
            nodes = [(-7, 1203, 9), (-14, 1227, 20)]
        nodes.extend([(sign*39, 1285, 23), (sign*72, 1370, 21), (sign*81, 1413, 19), (sign*64, 1425, 17)])
        x, y, width = curve(nodes, 16).T[:, :, None]
        lift = 13 if sign == 1 else 7
        q = np.linspace(-1, 1, 9)
        panel = xyz(x+width*q, y, fabric(x+width*q, y) + lift+2*(1-q*q))
        layer(model, 'lapel', 'midnight', panel, panel - [0, 0, 15])
        for f, mat, size in [(-.84, 'ivory', 3.5), (-.54, 'gold', 1.37), (.85, 'edge', 1.25)]:
            path = np.column_stack([x + f*sign*width, y])
            piping(model, 'lapel '+mat, mat, path, size, offset=lift+2.6)
    crest(model, 97, 1297, 32)
    crest(model, 0, 1289, 91, True)


def sash(model):
    # Two opposing turns meet under a hand-folded knot.
    for i, (y, tilt) in enumerate([(980, -11), (1003, 12)]):
        rows = [(y-26,0,-18,139,95), (y-24,0,-18,151+i*3,109+i*4),
                (y-16,0,-18,154+i*3,112+i*4), (y+13,0,-18,155+i*3,113+i*4),
                (y+22,0,-18,153+i*3,112+i*4), (y+25,0,-18,141,97)]
        band(model, 'belt', 'belt', rows, torso, slant=tilt, ripple=3, count=54)
    band(model, 'silk edge', 'vermilion', [(1015,0,-18,158.5,118), (1019,0,-18,158.5,118)], torso, slant=12, ripple=3)
    # Two broad ends, curved clear of the thighs. Narrow contrast weft stripes.
    def ties(x, y, z):
        swing = smooth(y, 980, 673)
        return {'hips': 1-swing, 'thighR': swing}
    for side in [-1, 1]:
        if side == -1:
            knots = [(-20,994,121,20), (-58,970,134,23), (-104,933,159,25),
                     (-135,881,175,25), (-157,846,151,25), (-189,808,125,25)]
        else:
            knots = [(-16,982,126,22), (-31,944,151,25), (-45,891,177,26),
                     (-49,849,188,27), (-43,784,180,27)]
        p = curve(knots, 6)
        u = np.linspace(-1, 1, 10)
        v = np.gradient(p[:, :2], axis=0)
        v = np.column_stack((-v[:, 1], v[:, 0]))/np.linalg.norm(v, axis=1, keepdims=True)
        x, y = (p[:, None, :2] + (p[:, 3:4]*u)[..., None]*v[:, None]).transpose(2, 0, 1)
        z = p[:, 2:3] + 4*cos(u*3.7+.3)
        cloth = xyz(x, y, z)
        layer(model, 'belt tails', 'belt', cloth, cloth - [0, 0, 8], ties)
        for k, material in [(2, 'gold'), (4, 'vermilion')]:
            stripe = cloth[-k-1:-k+1]
            layer(model, 'tails '+material, material, stripe+[0, 0, 1.9], stripe-[0, 0, 10], ties)
    for knots in [[(-64,982,90,23,9),(-38,992,113,26,17),(-9,1004,117,26,15),(13,1018,97,17,7)],
                  [(-48,1021,91,20,14),(-37,1009,123,24,17),(-24,983,133,26,14),(-9,968,103,18,7)]]:
        model.loft('knot', 'belt', stroke(knots, count=14), torso)
    for nodes in [
            [(-54,1003,127,.2), (-46,992,141,1.6), (-37,980,144,1.25), (-26,973,132,.2)],
            [(-34,1020,124,.2), (-25,1007,140,1.25), (-15,996,146,1), (-7,981,137,.2)]]:
        model.loft('silk edge', 'vermilion', stroke(nodes), torso)


def leg_weights(side):
    def weights(x, y, z):
        ankle = smooth(y, 143, 49)
        knee = smooth(y + z*.14, 554, 414)
        hip = smooth(y, 761, 936)
        toe = smooth(z, 79, 135)*ankle
        return {'hips': hip, 'thigh'+side: (1-hip)*(1-knee), 'shin'+side: knee-ankle,
                'foot'+side: ankle-toe, 'toes'+side: toe}
    return weights


def trousers(model):
    # Dropped crotch with short divided coat skirts. Each side follows its own
    # thigh so there is no fabric being stretched between raised knees.
    band(model, 'pants', 'pants', [(782, 0, -23, 69, 59), (820, 0, -19, 113, 68),
                                    (870, 0, -21, 132, 80), (936, 0, -18, 144, 96),
                                    (990, 0, -18, 135, 85)], 'hips', steps=4)
    for s, side in [(1, 'L'), (-1, 'R')]:
        bind = leg_weights(side)
        a = circle(48)
        p = rings([
            (260,96,-13,45,46), (270,96,-13,57,59), (281,96,-10,69,70),
            (293,97,-8,76,79), (313,96,-6,77,82), (325,98,-6,69,77),
            (345,99,-7,77,89), (361,100,-8,73,85), (398,98,-5,75,86),
            (437,96,-4,71,78), (453,94,0,70,79), (473,94,6,73,84),
            (488,94,6,72,82), (526,95,9,76,87), (565,95,9,78,89),
            (610,95,7,81,94), (714,88,6,89,100), (779,86,2,81,93),
            (842,81,-6,77,86), (904,72,-16,73,74), (951,70,-18,60,78)
        ], count=48, steps=3)
        x, y, z = p.transpose(2, 0, 1)
        # Compressed angular folds break hard at the knee and gather at the cuff.
        relief = (4.7*sin(7*a+smooth(y, 275, 570)*2) + 3*sin(a*5+s))*smooth(y, 249, 291)
        for height, slope, amp, spread in [(304,.41,12,9), (337,-.26,8,10), (394,.4,7,13),
                                           (449,-.36,11,11), (503,.34,9,12), (555,-.36,7,17),
                                           (682,.72,9,18), (725,.77,11,16)]:
            h = (y-height-slope*(x-94) - s*7*cos(a))/spread
            relief += amp*(.6*exp(-(h-1.4)**2)-exp(-h**2)) * (.72+.28*cos(a))
        x += relief*sin(a)*smooth(y, 859, 749)
        z += relief*cos(a)*smooth(y, 859, 749)
        p[..., 0] *= s
        model.loft('pants', 'pants', p, bind)
        # Shin wraps and their contrasting bound ends.
        for i in range(6):
            start = 101 + i*26
            r = 37 + 2.6*i
            band(model, 'puttees', 'wraps', [(start,s*98,-16,r-1,r+2),
                       (start+5,s*98,-16,r+1,r+4), (start+25,s*98,-15,r+3,r+6),
                       (start+31,s*98,-15,r+2,r+5)], bind, slant=(-1)**i*6, ripple=2, count=26)
        for start, r, mat in [(98,42,'midnight'), (249,56,'midnight'), (266,60,'belt')]:
            band(model, 'shin '+mat, mat, [(start-9,s*98,-15,r-1,r+3),
                 (start-6,s*98,-15,r,r+4), (start+10,s*98,-15,r+1,r+5),
                 (start+13,s*98,-15,r,r+4)], bind, count=28)
        boots(model, s, bind)
        skirt(model, s)


def skirt(model, s):
    def drape(x, y, z):
        swing = smooth(y, 970, 761)
        return {'hips': 1-swing, 'thigh'+('L' if s > 0 else 'R'): swing}
    q = np.linspace(0, 1, 23)[:, None]
    a = np.linspace(-.06, pi+.063, 43)[None, :]
    # Open front at the overlap. Lift the hem over the outside seam.
    theta = a + (.196 + .037*s)*cos(a)*q
    y = 985 - (218 - 48*sin(a)**6 - 4*cos(2*a+s*.4))*q
    y = y + 11*sin(2*a)*q
    flare = smooth(q, .125, .736)
    radius = 134 + 65*flare + 3*sin(9*a)*q
    width = 98 + 47*flare + 3*cos(12*a)*q
    x = s*radius*power(sin(theta), .83)
    z = -17 + width*power(cos(theta), .70)
    # Below the hip bone the panels turn around the *leg* as they open.
    lower = smooth(q, .165, .756)
    x += lower*s*6*cos(theta)**2
    z += lower*(9 + 14*sin(2*theta))
    shell = xyz(x, y, z)
    out = xyz(s*sin(theta), 0, cos(theta))
    layer(model, 'gi skirt', 'gi', shell, shell-6*out, drape)
    for name, mat, rows, lift in [('skirt border','midnight',slice(-4, None),2.5),
                                   ('skirt stripe','gold',slice(-3, -1),4.6)]:
        layer(model, name, mat, (shell+out*lift)[rows], (shell-out*8)[rows], drape)


def boots(model, s, bind):
    # A flexible, flat training shoe, rolled sole and reinforced toe box.
    for name, mat, rows in [
        ('outsole', 'rubber', [(1,102,42,50,125), (5,102,42,57,132), (14,102,42,58,133), (22,102,42,55,131)]),
        ('midsole', 'ivory', [(13,102,42,57,133), (18,102,42,58,134), (26,102,42,57,130)]),
        ('slippers', 'midnight', [(20,102,42,56,131), (32,102,43,55,128), (46,102,37,53,119),
                                 (59,102,20,50,97), (74,101,-4,46,72), (98,99,-16,42,50), (114,98,-16,40,42)]),
    ]:
        p = rings(rows, count=36, steps=2, exponent=.74)
        x, y, z = p.transpose(2, 0, 1)
        x[:] = s*(x + 3*smooth(z, 0, 120) + .11*(x-102)*smooth(z, 0, 111))
        y += 12*smooth(z, 97, 183)
        model.loft(name, mat, p, bind)
    # Contrast heel counter. Its top edge echoes the angle of the sash.
    heel = p[2:9, 13:24].copy()
    pad = xyz((heel[..., 0]-s*102)*.049, 0, -3.8)
    layer(model, 'heel counter', 'edge', heel + pad, heel - pad, bind)
    layer(model, 'heel stripe', 'gold', (heel+pad*1.5)[-3:-1], (heel-pad)[-3:-1], bind)
    # Lay the three bands on the actual upper, from medial to lateral edge.
    # Each sample is on an edge of the loft, including at the toe flexion.
    section = p[:, np.arange(-8, 9)]
    for row in [3, 5, 7]:
        edge = section[row:row+2]
        normal = xyz((edge[..., 0]-s*102)/56, .9, (edge[..., 2]+10)/150)
        inner = edge-2*normal
        outer = edge+2.6*normal
        layer(model, 'instep bands', 'belt', outer.transpose(1, 0, 2), inner.transpose(1, 0, 2), bind)


def sleeves(model):
    """Cap sleeves move on the shoulder pivot. The upper binding covers the skin cut."""
    for s, side in [(1, 'L'), (-1, 'R')]:
        arm = 'arm'+side
        def section(y, w, d):
            return (y, s*(170+.213*(1360-y)), -18-.051*(1360-y), w, d)
        rows = [section(*p) for p in [
            (1231,52,60), (1236,57,66), (1253,59,68), (1286,60,69),
            (1321,65,74), (1353,67,76), (1371,62,70), (1399,43,48), (1414,17,20), (1416,3,4)
        ]]
        band(model, 'base layer', 'midnight', rows, arm, count=32, steps=3)
        for y, height, mat, w in [(1238, 13, 'edge', 60), (1256, 5, 'gold', 61)]:
            band(model, 'sleeve '+mat, mat, [section(y-height/2,w,w+9), section(y+height/2,w+.6,w+9.5)],
                 arm, slant=s*3, count=32)
        # The folded gi at the armhole. Its edge runs up and over the shoulder.
        path = curve([(152,1175,1), (158,1230,7), (157,1290,9), (151,1354,10),
                      (140,1384,10), (124,1402,9), (96,1418,4)], 6)
        x, y, width = path.T
        for back in [False, True]:
            sign = -1 if back else 1
            u = np.linspace(-1, 1, 6)
            dx = s*(x[:, None]+width[:, None]*u)
            dy = y[:, None]
            z = fabric(dx, dy, back) + sign*6
            panel = xyz(dx, dy, z)
            layer(model, 'arm binding', 'gi', panel, panel-[0, 0, sign*13])
            piping(model, 'arm welts', 'edge', np.column_stack([s*(x-width*.9), y]), 2.7, back, 7)
        # Winding wrist tapes, tucked into two clean bindings.
        fore = 'fore'+side
        def cuff(y, r):
            return (y, s*(278.5-.213*(y-849)), -20-.051*(y-849), r, r+10)
        for i in range(5):
            y, r = 853+i*21, 27+i*2.7
            band(model, 'wrap'+side, 'wraps', [cuff(y-3,r), cuff(y,r+2),
                 cuff(y+22,r+4), cuff(y+28,r+2)], fore, count=24, slant=(-1)**i*5, ripple=2)
        for y, h, r, mat in [(847, 24, 31, 'midnight'), (863, 10, 33, 'belt'),
                             (974, 41, 45, 'midnight'), (961, 9, 46, 'belt'), (988, 5, 47, 'gold')]:
            band(model, 'bracer '+mat, mat, [cuff(y-h/2,r-1), cuff(y-h/2+2,r),
                 cuff(y+h/2-2,r+1), cuff(y+h/2,r)], fore, slant=3, count=28)
