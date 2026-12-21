"""The fighter's sleeveless crossover gi, folded sash and gathered trousers."""

import numpy as np
from numpy import cos, exp, pi, sin

from model import circle, curve, rings, smooth, stroke, xyz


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
    (973, 127, -94, 60), (1020, 133, -105, 73), (1042, 149, -115, 77),
    (1065, 162, -130, 95), (1090, 157, -129, 91), (1145, 160, -140, 92),
    (1185, 166, -146, 103), (1232, 180, -158, 111), (1284, 187, -158, 117),
    (1320, 191, -151, 104), (1356, 193, -140, 88), (1385, 189, -121, 70),
    (1407, 168, -109, 51), (1423, 113, -82, 30), (1430, 65, -68, 18)
], 4).T


# The figure the gi is cut for: heroine.py gives her a bust, a function of (x, y) adding depth to the front.
FIT = dict(bust=None)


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
    if FIT['bust'] is not None and not back:
        depth = depth + FIT['bust'](x, y)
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
    for radius, size, material in [(1, .088, 'emblem'), (.86, .028, 'ivory')]:
        piping(model, 'solar ring '+material, material, arc(a, radius), size*r, back, 4)
    for i, points in enumerate([
        [(-.68,-.29), (-.42,.10), (.51,.64), (.17,.22)],
        [(-.46,-.53), (-.13,-.03), (1.26,.21), (.64,-.06)],
        [(-.17,-.68), (.22,-.29), (.91,-.26), (.36,-.47)],
    ]):
        shape = np.array(points)*[sign*r, r] + [x, y]
        patch(model, 'solar rays', 'emblem', shape, 6+i*1.25, back)


def jacket(model):
    # Uninterrupted outer panels give the badge and the binding a common surface.
    a = circle(72)
    y = np.unique(np.r_[np.arange(976, 1409, 6), 1415, 1423, 1430])[:, None]
    width, rear, front = chest_shape(y)
    x = width*sin(a)
    z = np.where(cos(a) < 0, fabric(x, y, True), fabric(x, y))
    # Dip the front neckline below the sternum insert. The collar rolls
    # over the shoulder on either side without bridging the neck.
    neck = 13*smooth(y,1400,1430)*smooth(abs(x),95,45)*smooth(z,-45,0)
    model.loft('gi', 'gi', xyz(x, y-neck, z), torso)
    # The scoop of the inset crew shirt and the neckline exposed above it.
    q = np.linspace(-1, 1, 25)
    t = np.linspace(0, 1, 33)[:, None]
    y = 1171 + t*(1374 + 31*q*q - 1171)
    x = q*(2 + 104*t)
    panel = xyz(x, y, fabric(x, y)+4)
    layer(model, 'undershirt', 'midnight', panel, panel-[0,0,11])
    y = 1374+31*q*q
    opening = np.column_stack((q*106, y))
    piping(model, 'neck rib', 'edge', opening, 6, offset=6)
    # Cut away the centre of the orange cloth with a curved skin insert
    # blending into the neck. Both ends tuck under the lapel.
    h = y+t*(1437-y)
    w = q*(106-60*t)
    bib = xyz(w, h, fabric(w, h)+5+4*smooth(h,1400,1430))
    layer(model, 'body', 'skin', bib, bib-[0,0,12])
    for side in [-1, 1]:
        path = curve([(5,1387,.15), (23,1391,1.75), (46,1398,1.2), (73,1401,.15)], 4)
        x, y, r = path.T
        model.loft('clavicles', 'umber', stroke(np.column_stack([side*x, y, fabric(x, y)+6.6, r]),
                                               steps=1, flat=.5), torso)
        # One unbroken fold runs from each shoulder. The upper flap crosses
        # his sternum and disappears under the waistband at the opposite hip.
        if side == 1:
            nodes = [(-98,998,18), (-80,1053,21), (-47,1118,23), (0,1186,24)]
        else:
            nodes = [(-2,1192,10), (-26,1230,22)]
        nodes.extend([(side*62,1300,23), (side*96,1366,23),
                      (side*100,1399,22), (side*84,1419,20), (side*66,1427,15),
                      (side*53,1431,9), (side*46,1432,4)])
        x, y, width = curve(nodes, 13).T[:, :, None]
        lift = (20 if side == 1 else 13)*smooth(y, 1002, 1066) - 8*smooth(y, 1041, 1007)
        # Roll over the trapezius instead of pinching down at the last
        # cross-section of the jacket. Sew both edges to that same curve.
        def facing(q):
            u = x + width*q
            front = fabric(u,y)
            turn = 52 - 1.55*(y-1399) - 8*side*q
            z = front + (turn-front)*smooth(y, 1400, 1424)
            return xyz(u, y, z + lift + 4*(1-q*q))

        panel = facing(np.linspace(-1, 1, 11))
        layer(model, 'lapel', 'gi', panel, panel - [0,0,23])
        for f, size in [(-.945, 1.46), (.925, 1.05)]:
            path = facing(f*side)[:, 0] + [0,0,1.15]
            nodes = np.column_stack([path, np.full(len(path), size)])
            model.loft('lapel seam', 'selvedge', stroke(nodes, count=7, steps=1), torso)
    # Brush-shaped shadows at the cloth tension points, following the surface.
    for path in [
        [(143,1192,.2), (116,1174,3.4), (70,1157,3.7), (24,1149,.1)],
        [(155,1137,.1), (118,1110,5.9), (41,1094,.2)],
        [(-146,1260,.1), (-121,1212,4.5), (-78,1178,.1)],
        [(-151,1189,.1), (-130,1164,4.7), (-91,1136,.1)],
        [(-145,1110,.1), (-125,1086,4.3), (-103,1071,.1)],
        [(8,1042,.1), (67,1057,3.2), (100,1074,.1)],
        [(-60,1045,.2), (-22,1072,3.4), (23,1112,.1)],
    ]:
        x, y, r = curve(path, 9).T
        crease = np.column_stack((x, y, fabric(x,y)+2.3, np.maximum(.08,r)))
        model.loft('waist folds', 'selvedge', stroke(crease, steps=1, flat=.45), torso)
    crest(model, 104, 1272, 33)
    crest(model, 0, 1285, 93, True)


def sash(model):
    # Overlapping turns of cloth. A dark welt separates the folds at the knot.
    for i, (y, tilt) in enumerate([(962,-7), (986,11), (1013,-11)]):
        rows = [(y-28,0,-18,135,102), (y-23,0,-18,149+i*2,111+i*2),
                (y-16,0,-18,153+i*2,115+i*2), (y+14,0,-18,154+i*2,114+i*2),
                (y+22,0,-18,151+i*2,112+i*2), (y+24,0,-18,138,94)]
        band(model, 'belt', 'belt', rows, torso, slant=tilt, ripple=3, count=54)
        if i > 0:
            band(model, 'silk edge', 'edge', [(y-13,0,-18,154+i*2,116+i*2),
                 (y-9,0,-18,155+i*2,116+i*2)], torso, slant=tilt, ripple=3, count=54)
    for points in [
        [(-142,975,23,.18),(-122,985,57,2.2),(-86,995,83,2),(-42,998,99,.12)],
        [(-7,997,103,.2),(31,992,102,2.8),(85,998,85,2.7),(137,1007,45,.12)],
        [(-12,967,101,.2),(44,966,97,2.9),(79,963,86,1.9),(111,962,66,.1)]]:
        model.loft('sash tucks', 'midnight', stroke(points, flat=.55), torso)
    # Two broad ends, curved clear of the thighs. Narrow contrast weft stripes.
    def ties(x, y, z):
        swing = smooth(y, 980, 673)
        return {'hips': 1-swing, 'thighR': swing}
    for side in [-1, 1]:
        if side == -1:
            knots = [(-20,994,121,20), (-54,969,134,22), (-88,934,139,23),
                     (-109,886,132,25), (-135,859,121,24), (-159,847,112,23)]
        else:
            knots = [(-16,982,126,22), (-23,944,151,24), (-17,891,156,25),
                     (-4,846,147,24), (-7,787,145,24)]
        p = curve(knots, 6)
        u = np.linspace(-1, 1, 10)
        v = np.gradient(p[:, :2], axis=0)
        v = np.column_stack((-v[:, 1], v[:, 0]))/np.linalg.norm(v, axis=1, keepdims=True)
        x, y = (p[:, None, :2] + (p[:, 3:4]*u)[..., None]*v[:, None]).transpose(2, 0, 1)
        z = p[:, 2:3] + 4*cos(u*3.7+.3)
        cloth = xyz(x, y, z)
        layer(model, 'belt tails', 'belt', cloth, cloth - [0, 0, 8], ties)
        for k, material in [(2, 'gold'), (4, 'edge')]:
            stripe = cloth[-k-1:-k+1]
            layer(model, 'tails '+material, material, stripe+[0, 0, 1.9], stripe-[0, 0, 10], ties)
    for knots in [[(-64,982,90,23,9),(-38,992,113,26,17),(-9,1004,117,26,15),(13,1018,97,17,7)],
                  [(-48,1021,91,20,14),(-37,1009,123,24,17),(-24,983,133,26,14),(-9,968,103,18,7)]]:
        model.loft('knot', 'belt', stroke(knots, count=14), torso)
    for nodes in [
            [(-54,1003,127,.2), (-46,992,141,1.6), (-37,980,144,1.25), (-26,973,132,.2)],
            [(-34,1020,124,.2), (-25,1007,140,1.25), (-15,996,146,1), (-7,981,137,.2)]]:
        model.loft('silk edge', 'edge', stroke(nodes), torso)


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
    # Loose through the hips. At the fork the cloth turns with the legs,
    # keeping a continuous waist while a knee rises to either side.
    band(model, 'pants', 'pants', [(744,0,-15,80,76), (764,0,-15,134,94),
                                    (823,0,-16,170,109), (883,0,-16,175,111),
                                    (933,0,-18,153,103), (980,0,-18,128,88)],
         'hips', steps=4, count=48)
    for s, side in [(1, 'L'), (-1, 'R')]:
        bind = leg_weights(side)
        a = circle(48)
        p = rings([
            (272,96,-12,52,55), (291,96,-10,61,65), (303,96,-9,76,83),
            (317,96,-6,89,93), (332,96,-6,91,98), (347,98,-6,87,91),
            (366,98,-6,93,96), (387,97,-6,89,95), (410,96,-4,87,93),
            (437,96,-4,83,91), (461,94,1,81,88), (482,94,6,83,95),
            (513,94,6,85,95), (568,96,8,88,100), (625,98,6,91,103),
            (699,95,3,94,108), (762,91,0,98,111), (823,89,-5,98,113),
            (879,84,-12,94,108), (925,77,-15,78,97), (970,69,-18,59,75)
        ], count=48, steps=3)
        x, y, z = p.transpose(2, 0, 1)
        # Compressed angular folds break hard at the knee and gather at the cuff.
        relief = (4.7*sin(7*a+smooth(y, 275, 570)*2) + 3*sin(a*5+s))*smooth(y, 249, 291)
        for height, slope, amp, spread in [(325,.41,10,9), (358,-.26,8,10), (394,.4,7,13),
                                           (449,-.36,11,11), (503,.34,9,12), (555,-.36,7,17),
                                           (664,.72,9,24), (744,.77,13,17), (841,.42,9,14), (886,.39,10,15)]:
            h = (y-height-slope*(x-94) - s*7*cos(a))/spread
            relief += amp*(.6*exp(-(h-1.4)**2)-exp(-h**2)) * (.72+.28*cos(a))
        # Shallow pleats on the outside. At the inside seam reduce the
        # amplitude so the trousers stay on their own side in the bind pose.
        x += relief*sin(a)*smooth(y, 956, 823)*smooth(x, 0, 37)
        z += relief*cos(a)*smooth(y, 956, 823)
        p[..., 0] *= s
        model.loft('pants', 'pants', p, bind)
        boots(model, s, bind)


def boots(model, s, bind):
    # Cloth shafts gathered by contrasting cords over a flexible boot.
    shaft = [(90,98,-16,41,45), (105,98,-15,44,49), (119,98,-15,46,51),
             (143,98,-16,44,49), (164,98,-16,46,51), (198,98,-16,48,54),
             (247,97,-14,53,61), (277,96,-12,59,64), (304,96,-11,61,62)]
    band(model, 'boot shafts', 'midnight', [(y,s*x,z,r,d) for y,x,z,r,d in shaft],
         bind, count=32, steps=3)
    for y, r, mat, slope in [(118,48,'gold',5), (129,48,'gold',-6), (278,62,'edge',0), (287,63,'gold',0)]:
        band(model, 'boot cuff '+mat, mat, [(y-5,s*98,-14,r-1,r+5),
             (y,s*98,-14,r+1,r+7), (y+5,s*98,-14,r-1,r+5)], bind, slant=s*slope, count=28)
    front = [(s*x,y,z+d+1.8,3.5) for y,x,z,r,d in shaft]
    model.loft('boot braid', 'gold', stroke(front, count=8), bind)
    for name, mat, rows in [
        ('outsole', 'rubber', [(1,102,42,50,125), (4,102,42,56,131), (11,102,42,57,132), (14,102,42,55,131)]),
        ('midsole', 'gold', [(10,102,42,57,133), (14,102,42,57,134), (19,102,42,55,131)]),
        ('slippers', 'midnight', [(16,102,42,55,131), (28,102,43,55,128), (44,102,37,52,119),
                                 (59,102,20,49,97), (74,101,-4,47,72), (98,99,-16,44,52), (116,98,-16,41,43)]),
    ]:
        p = rings(rows, count=36, steps=2, exponent=.84)
        x, y, z = p.transpose(2, 0, 1)
        x[:] = s*(x + 3*smooth(z, 0, 120) + .095*(x-102)*smooth(z, 0, 111))
        y += 12*smooth(z, 97, 183)
        model.loft(name, mat, p, bind)
    model.loft('boot braid', 'gold', stroke([(*point, 3.6) for point in p[:,0]+[0,1.6,1.5]],
                                            (0,.7,.7), count=8, steps=1), bind)
    # Contrast heel counter. Its top edge echoes the angle of the sash.
    heel = p[2:9, 13:24].copy()
    pad = xyz((heel[..., 0]-s*102)*.049, 0, -3.8)
    layer(model, 'heel counter', 'edge', heel + pad, heel - pad, bind)
    layer(model, 'heel stripe', 'gold', (heel+pad*1.5)[-3:-1], (heel-pad)[-3:-1], bind)


def sleeves(model):
    """Cap sleeves move on the shoulder pivot. The upper binding covers the skin cut."""
    for s, side in [(1, 'L'), (-1, 'R')]:
        arm = 'arm'+side
        def section(y, w, d):
            return (y, s*(170+.213*(1360-y)), -18-.051*(1360-y), w, d)
        rows = [section(*p) for p in [
            (1231,52,60), (1236,57,66), (1253,58,67), (1286,57,64),
            (1321,56,63), (1353,54,60), (1371,48,53), (1391,23,26), (1402,4,4)
        ]]
        band(model, 'base layer', 'midnight', rows, arm, count=32, steps=3)
        band(model, 'sleeve binding', 'edge', [section(1235,60,68), section(1245,61,69)],
             arm, slant=s*3, count=32)
        # A rolled shoulder cap, cut on the bias over the blue undersleeve.
        # The entire opening moves with the arm, including the turned edge.
        a = circle(36)
        rows = [(1308,64,75), (1316,69,79), (1346,71,80), (1371,66,77),
                (1391,59,66), (1409,49,46), (1420,28,24), (1422,8,10)]
        cap = rings([section(*r) for r in rows], count=36, steps=3)
        x, y, z = cap.transpose(2,0,1)
        axis = s*sin(a)
        x[:] -= s*(5+36*smooth(y,1330,1425))
        y += (27*axis+4*cos(3*a))*smooth(y,1385,1308)
        model.loft('shoulder rolls', 'gi', cap, arm)
        seam = cap[2:4].copy()
        out = xyz(sin(a),0,cos(a))
        layer(model, 'arm welts', 'selvedge', seam+out*1.8, seam-out*3, arm)
        fore = 'fore'+side
        def cuff(y, r):
            return (y, s*(278.5-.213*(y-849)), -20-.051*(y-849), r, r+10)
        band(model, 'wrap'+side, 'wraps', [cuff(y,r) for y,r in [
            (839,26),(843,31),(862,32),(891,35),(924,39),(952,42),(973,45),(993,45),(999,42)]],
             fore, count=32, steps=2, slant=4)
        for y, r in [(852,33), (985,46)]:
            band(model, 'wrist binding', 'edge', [cuff(y-4,r), cuff(y+4,r+1)], fore, slant=4, count=30)
