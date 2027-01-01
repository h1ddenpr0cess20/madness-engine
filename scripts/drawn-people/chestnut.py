"""Chestnut, sculpted in the drawn people's space. Run export.py chestnut and blend.py chestnut."""
from math import cos, pi, sin

import body
import kit
from kit import B, E, cut, np, sided, step, whole
from scipy.interpolate import PchipInterpolator, CubicSpline

MODULE, TITLE, BOIL = 'chestnut', 'Chestnut', False
VERTICAL_EYES = True
COLORS = dict(ink='#0b0806', paper='#fff9ec', skin='#e9a659', muzzle='#ae815e', ear='#d98a42',
              mane='#693a1c', lock='#794421', tail='#814a26', shirt='#5969a2',
              trousers='#403c3e', shoe='#905b34', sole='#ffe4b8', frames='#1b2a46', buttons='#7484b4',
              dark='#150e10', tongue='#e77d70', ivory='#fff9eb', mark='#0b0806')
BARE = {'ear', 'mark', 'dark', 'tongue', 'ivory'}
HEAD = whole('head')
SIDES = [(1, 'L'), (-1, 'R')]


def angles(n):
    return np.linspace(-pi, pi, n, endpoint=False)


def grid(points, loop=False, caps=False, reverse=False):
    """Rows from low to high. The seam of a closed loop shares vertices."""
    p = np.array(points, float)
    h, w = p.shape[:2]
    f = []
    for j in range(h - 1):
        for i in range(w if loop else w - 1):
            a, b = j * w + i, j * w + (i + 1) % w
            f.extend(((a, b, b + w), (a, b + w, a + w)))
    if caps:
        for i in range(1, w - 1):
            a = w * (h - 1)
            f.extend(((0, i + 1, i), (a, a + i, a + i + 1)))
    return p.reshape(-1, 3), np.array(f)[:, ::-1 if reverse else 1]


def group(fig, name, mat, meshes, weights):
    v, f, offset = [], [], 0
    for points, triangles in meshes:
        v.append(points)
        f.append(triangles + offset)
        offset += len(points)
    return fig.sheet(name, mat, np.concatenate(v), np.concatenate(f), weights)


def cord(controls, n=24, sides=8, loop=False):
    """A variable-width strand on a transported frame. Closed paths use a fixed plane."""
    c = np.array(controls)
    if loop:
        c = np.vstack([c, c[0]])
    p = CubicSpline(np.arange(len(c)), c, bc_type='periodic' if loop else 'natural')(
        np.linspace(0, len(c) - 1, n, endpoint=not loop))
    d = np.roll(p[:, :3], -1, 0) - np.roll(p[:, :3], 1, 0) if loop else np.gradient(p[:, :3], axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    axis = np.eye(3)[np.argmin(np.max(abs(d), axis=0))]
    u = []
    for a in d:
        b = axis - np.dot(axis, a) * a
        b /= np.linalg.norm(b)
        u.append(b)
        if not loop:
            axis = b
    t = angles(sides)
    rings = p[:, None, :3] + np.maximum(.001, p[:, None, 3:4]) * (
        np.cos(t)[None, :, None] * np.array(u)[:, None] + np.sin(t)[None, :, None] * np.cross(d, u)[:, None])
    if loop:
        v, f = grid(np.concatenate([rings, rings[:1]]), True)
        return v[:-sides], f % (n * sides)
    return grid(rings, True, True)


def disk(surface, count=32, radial=5):
    """A decal bent around a surface, with one point in the center."""
    t = angles(count)
    p = [[surface(r * cos(a), r * sin(a)) for a in t] for r in np.linspace(0, 1, radial + 1)[1:]]
    v, f = grid(p, True, reverse=True)
    return np.vstack([v, surface(0, 0)]), np.vstack([f, [(len(v), k, (k + 1) % count) for k in range(count)]])


def mount(fig, name, mat, mesh, weigh=HEAD):
    return fig.sheet(name, mat, *mesh, weigh)


# The head is built up from the chin. The cross-sections give the width, back, forehead and
# additional length of the bridge. Two rows on either side of the mouth follow the smile.
PROFILE = [
    (-.86, .025, -.902, -.96, .00), (-.83, .212, -.51, -1.174, .02),
    (-.71, .455, -.07, -1.22, .21), (-.56, .605, .24, -1.14, .39),
    (-.48, .668, .32, -1.09, .46), (-.36, .744, .42, -1.045, .49),
    (-.26, .796, .505, -1.04, .635), (-.18, .842, .56, -1.045, .792),
    (-.05, .88, .63, -1.04, .83), (.09, .91, .682, -1.03, .829),
    (.23, .925, .735, -1.02, .75), (.43, .94, .795, -1.02, .51),
    (.68, .955, .864, -1.026, .23), (.93, .964, .913, -1.02, .06),
    (1.24, .946, .91, -1.003, .0), (1.52, .88, .85, -.953, .0),
    (1.74, .777, .762, -.843, .0), (1.92, .613, .59, -.68, .0),
    (2.08, .34, .32, -.39, .0), (2.145, .024, -.015, -.063, .0)]
SKULL = PchipInterpolator(np.array(PROFILE)[:, 0], np.array(PROFILE)[:, 1:], axis=0)
CORNER = pi * 11 / 48
LOW, HIGH = -.48, -.26


def skull(a, z, lift=0):
    w, back, front, nose = SKULL(z)
    k = max(0, cos(a))
    q = min(1, abs(a / CORNER))
    amount = (1 - step(abs(a), CORNER, 1.47))
    smile = amount * q ** 2 * np.interp(z, [-.86, -.71, LOW, HIGH, .05, .55], [0, .13, .47, .25, .13, 0])
    x = w * sin(a) + .115 * nose * sin(2 * a) * k
    y = .5 * (back + front + (front - back) * cos(a)) - nose * k ** 3.5
    if z == LOW:
        edge = step(abs(a), .38, CORNER) * (1 - step(abs(a), CORNER, 1.28))
        ux, uy, _ = skull(a, HIGH)
        x, y = x + edge * (ux - x), y + edge * (uy - y)
    return np.array([x + lift * sin(a), y - lift * cos(a), z + smile])


def mouth_point(u, v, offset=0):
    """v from lower lip to upper lip. Recess the inside behind the projecting muzzle."""
    a = u * CORNER
    p = skull(a, LOW) * (1 - v) + skull(a, HIGH) * v
    p[1] += .095 * (1 - u * u) * sin(pi * v) - offset
    return p


def expression(a, z):
    """The chin follows the hinge, the sides relax into the cheeks, the nose stays put."""
    q = min(1, abs(a) / CORNER)
    jaw = (1 - step(z, LOW, HIGH)) * (1 - step(abs(a), .32, 1.6)) * (1 - .57 * q ** 3)
    pull = step(abs(a), .23, CORNER) * (1 - step(abs(a), CORNER, 1.15)) * (1 - step(abs(z + .37), .10, .36))
    lip = (1 - step(abs(z + .37), .11, .245)) * (1 - step(abs(a), .4, .83)) * .58
    return {'jaw': jaw * (1 - lip) * (1 - pull), 'head': (1 - jaw) * (1 - lip) * (1 - pull),
            'lipLower': jaw * lip * (1 - pull), 'lipUpper': (1 - jaw) * lip * (1 - pull),
            'lipCornerL': pull if a > 0 else 0., 'lipCornerR': pull if a <= 0 else 0.}


def mapping(rows):
    return {k: np.array([w[k] for w in rows]) for k in rows[0]}


def head(fig):
    # Leave out the strip spanned by the mouth. The opening is real, with a flexible lining.
    a = angles(96)
    z = np.r_[np.linspace(-.86, LOW, 11), np.linspace(HIGH, .4, 14), np.linspace(.45, 2.145, 30)]
    v, f = grid([[skull(t, h) for t in a] for h in z], True, True)
    f = np.delete(f, np.arange((10 * len(a) + 37) * 2, (10 * len(a) + 59) * 2), axis=0)
    weights = mapping([expression(t, h) for h in z for t in a])
    surface = mount(fig, 'face', 'skin', (v, f), lambda _: weights)

    def follow(p):
        return surface.lay(p)[2]

    # The two lobes of the coffee-colored nose, and the patch on the chin.
    for upper, title in [(True, 'nose'), (False, 'chin')]:
        def patch(u, t):
            b = abs(u)
            peak = (.30 - .115 * np.exp(-(b / .23) ** 2)) * (1 - b ** 6)
            start = HIGH if upper else LOW
            end = peak - .24 * b ** 4 if upper else -.77 + .29 * b ** 3
            return skull(CORNER * u, start + t * (end - start), .01)
        mesh = grid([[patch(u, t) for u in np.linspace(-1, 1, 45)] for t in np.linspace(.001, 1, 13)], reverse=not upper)
        mount(fig, title, 'muzzle', mesh, follow)
    U = np.linspace(-1, 1, 23)
    V = np.linspace(0, 1, 9)
    w = mapping([expression(CORNER * u, LOW * (1 - v) + HIGH * v) for v in V for u in U])
    mount(fig, 'mouth lining', 'dark', grid([[mouth_point(u, v) for u in U] for v in V]), lambda _: w)
    # The ink follows either lip right out to the corners.
    for z, label, bone in [(LOW, 'lower', 'lipLower'), (HIGH, 'upper', 'lipUpper')]:
        controls = [(*skull(u * CORNER, z, .016), .012 + .008 * (1 - u * u)) for u in U]
        mount(fig, f'{label} lip', 'mark', cord(controls, 46), follow)

    teeth = []
    for i in range(-3, 3):
        def enamel(x, y):
            u = (i + .5 + np.sign(x) * abs(x) ** .52 * .45) * .257
            return mouth_point(u, .783 + .195 * np.sign(y) * abs(y) ** .48, .024 + .01 * (1 - x*x))
        teeth.append(disk(enamel, 24, 4))
    group(fig, 'incisors', 'ivory', teeth, whole('lipUpper'))
    mount(fig, 'tongue', 'tongue', disk(lambda x, y: mouth_point(.525 * x + .031, .198 + .195 * y, .039), 36), whole('tongue'))
    mount(fig, 'tongue crease', 'mark', cord([(*mouth_point(.01 + y * .12, y, .047), r)
                                               for y, r in [(.15, .003), (.26, .008), (.38, .01)]], 9), whole('tongue'))
    nostrils, creases = [], []
    for s, S in SIDES:
        nostrils.append(disk(lambda x, y: skull(s * (.222 + (.063 if s == -1 else .054) * x + (.009 if s == -1 else .005) * y), .058 + .093 * y, .034)))
        for line in [[(.66, -.25, .006), (.715, -.255, .021), (.796, -.257, .004)],
                     [(.72, -.09, .004), (.83, -.125, .011), (.885, -.225, .004)],
                     [(.74, .85, .003), (.827, .90, .01), (.95, .89, .002)],
                     [(.74, .83, .004), (.81, .83, .008), (.93, .795, .002)],
                     [(1.0, -.59, .004), (1.26, -.46, .012), (1.48, -.225, .003)],
                     [(.212, .705, .003), (.249, .541, .01), (.278, .407, .003)]]:
            creases.append(cord([(*skull(s * x, y, .013), r) for x, y, r in line], 14, 6))
    creases.append(cord([(*skull(u, -.628 - .027 * cos(u * 9), .019), .016 - .013 * (u / .39) ** 2)
                         for u in np.linspace(-.39, .39, 11)], 22))
    group(fig, 'nostrils', 'mark', nostrils, HEAD)
    group(fig, 'smile and cheeks', 'mark', creases, follow)


def eyes(fig):
    glasses = []
    for s, S in SIDES:
        def eye(x, y, lift=.0):
            return skull(s * .47 + x * .239, .889 + .093 * y - s * x * .034, lift + .037 - .021 * x * x)

        # The pupil sits just under the sleepy upper lid. A blink compresses the opening
        # about the lash line, while the two lids can also move independently.
        mount(fig, 'sclera ' + S, 'ivory', disk(eye, 40), whole('eye' + S))
        mount(fig, 'pupil ' + S, 'dark', disk(lambda x, y: eye(-.2 + .177 * x, .322 + .496 * y, .008), 24, 3), whole('eye' + S))
        for sign, key in [(1, 'lidUp'), (-1, 'lidLow')]:
            line = [(*eye(cos(t), sign * sin(t), .013), .009 + (.008 if sign == 1 else .002) * sin(t))
                    for t in np.linspace(0, pi, 13)]
            mount(fig, key + S, 'mark', cord(line, 28), whole(key + S))
        brow = [(s * a, z, r) for a, z, r in [(.176, 1.248, .003), (.29, 1.273, .012), (.438, 1.292, .01), (.525, 1.279, .002)]]
        mount(fig, 'brow ' + S, 'mark', cord([(*skull(a, z, .03), r) for a, z, r in brow], 18), whole('brow' + S))

        rim = [(.113, 1.023), (.18, 1.093), (.45, 1.125), (.727, 1.097), (.813, 1.031),
               (.798, .833), (.739, .694), (.604, .608), (.423, .589), (.233, .644), (.139, .745), (.11, .9)]
        glasses.append(cord([(s * x * .943, -1.274 + .403 * x*x, z, .038 if z > 1 else .031) for x, z in rim], 64, 10, True))
        glasses.append(cord([(s * x, y, z, r) for x, y, z, r in [(.736, -1.03, 1.036, .05), (.87, -.907, 1.041, .038),
            (.946, -.55, 1.034, .033), (.969, -.14, 1.027, .032), (.97, .273, 1.03, .032), (.93, .46, .91, .036), (.899, .479, .811, .02)]], 26))
    glasses.append(cord([(x, -1.275, 1.083 - 2.01 * x*x, .038) for x in np.linspace(-.13, .13, 7)], 18))
    group(fig, 'spectacles', 'frames', glasses, HEAD)


def ears(fig):
    for s, S in SIDES:
        rows = [[.659, .005, 1.68, .132, .123], [.712, -.007, 1.853, .207, .16],
                [.765, -.028, 2.14, .237, .145], [.811, -.028, 2.398, .169, .108],
                [.857, -.008, 2.616, .064, .06], [.876, .005, 2.665, .008, .014]]
        ear = PchipInterpolator(np.arange(len(rows)), rows)
        def point(a, u, lift=0):
            x, y, z, w, d = ear(u)
            return [s * (x + w * sin(a)), y - d * cos(a) + .077 * max(0, cos(a)) ** 5 * sin(pi * u / 5) - lift, z]
        mount(fig, 'ear ' + S, 'skin', grid([[point(t, h) for t in angles(32)] for h in np.linspace(0, 5, 25)], True, True, s < 0))
        mount(fig, 'ear bowl ' + S, 'ear', disk(lambda x, y: point(.65 * x, 2.5 + y * 1.5, .009)))
        fold = [(*point(a, u, .018), r) for a, u, r in [(-.355, .98, .004), (-.421, 1.82, .017),
                (-.277, 2.54, .012), (-.1, 3.32, .009), (.16, 4.17, .002)]]
        mount(fig, 'ear fold ' + S, 'mark', cord(fold), HEAD)


def curls(fig):
    """A fitted hairline, radiating whorls at the crown and cascading locks at each temple."""
    random = np.random.default_rng(23)
    def hairline(a):
        return np.interp(abs(a), [0, .44, .9, 1.15, 1.42, 1.84, 2.3, pi],
                         [1.865, 1.89, 1.74, 1.47, .885, .37, .14, .075])

    def cap(a, h, lift=0):
        z = hairline(a) + (2.143 - hairline(a)) * h
        v = skull(a, z, .111 + .065 * sin(pi * h))
        v[2] += .14 * h
        normal = v - [0, .08, 1.10]
        return v + lift * normal / np.linalg.norm(normal)
    mount(fig, 'mane', 'mane', grid([[cap(a, h) for a in angles(64)] for h in np.linspace(-.018, 1, 23)], True, True))
    hairline_ink = [(*cap(a, .001, .013), .012) for a in angles(105)]
    mount(fig, 'hairline', 'mark', cord(hairline_ink, 179, 6, True))
    locks, waves = [], []

    def whorl(c, normal, r, rotation, side, width):
        normal = normal / np.linalg.norm(normal)
        right = np.cross([0, 0, 1], normal)
        right /= np.linalg.norm(right)
        up = np.cross(normal, right)
        points = []
        for t in np.linspace(0, 1, 16):
            a = rotation + side * (t * 5.98)
            p = c + (right * cos(a) + up * sin(a) * .89) * r * (1.24 - 1.031 * t) + normal * (-.047 + .186 * t)
            points.append([*p, width * (.049 + .95 * sin(pi * (t ** 1.35)) ** .67)])
        return cord(points, 26, 8)

    for h, count in [(.052, 23), (.24, 21), (.434, 19), (.63, 17), (.82, 15), (.935, 11)]:
        for i in range(count):
            a = (i + .33 + h * 2.3) * 2 * pi / count - pi
            if abs(a) < 1.22 and h < .82:
                continue
            c = cap(a, h + random.uniform(-.04, .04), .036)
            n = c - [0, .05, 1.11]
            lock = whorl(c, n, random.uniform(.143, .222), random.uniform(0, 6.28), random.choice([-1, 1]), random.uniform(.065, .095))
            (locks if random.random() > .3 else waves).append(lock)
    for i, (x, y, z, r, rotation) in enumerate([
        (-.39, -.415, 2.05, .19, 2.3), (-.22, -.36, 2.227, .138, .31), (.016, -.297, 2.264, .16, .84),
        (.242, -.354, 2.21, .168, 1.13), (.413, -.39, 2.095, .142, 2.5),
        (-.26, -.618, 2.02, .17, .13), (.32, -.63, 2.011, .193, -.63),
        (.142, -.726, 1.977, .177, -.96), (-.104, -.792, 2.02, .139, 1.07),
        (.105, -.81, 1.97, .154, -.52), (.326, -.77, 1.995, .158, .22),
        (.476, -.688, 2.05, .135, 1.55), (.57, -.612, 1.997, .145, -1.22),
        (-.27, -.34, 2.27, .183, 2.6), (.235, -.71, 2.098, .196, 1.8),
        (.602, -.614, 1.928, .179, -.6), (.031, -.843, 2.094, .17, .04),
        (.345, -.83, 1.938, .168, 4.16), (.095, -.427, 2.31, .152, .75)]):
        (locks if i % 2 else waves).append(whorl(np.array([x, y, z]), np.array([.18, -1., .17]), r, rotation, 1 if i % 3 else -1, .077))
    for s, S in SIDES:
        for i in range(6):
            h = 1.71 - .192 * i
            control = [(1.56 - .087 * (5-i), h + .134, .019), (1.54 - .062 * (5-i), h + .013, .077),
                       (1.585, h - .093, .1), (1.81, h - .088, .08), (1.87, h + .01, .05), (1.796, h + .063, .006)]
            (locks if i % 2 else waves).append(cord([(*skull(a * s, z, .172), r) for a, z, r in control], 22, 8))
    group(fig, 'ringlets', 'mane', locks, HEAD)
    group(fig, 'forelock and waves', 'lock', waves, HEAD)


def figure():
    eyes_at = {S: skull(s * .47, .889, .04) for s, S in SIDES}
    bones = kit.bones(eyes_at, [0, -.268, -.021], [0, -1.56, -.37], .5)
    for i, (name, parent, p) in enumerate(bones):
        if name.startswith('brow'):
            p = skull(.36 if name.endswith('L') else -.36, 1.27, .049)
        if name.startswith('lipCorner'):
            p = skull(CORNER if name.endswith('L') else -CORNER, HIGH)
        if name == 'tongue':
            p = mouth_point(0, .2)
        bones[i] = (name, parent, p)
    fig = kit.Figure(bones)
    head(fig)
    eyes(fig)
    ears(fig)
    curls(fig)
    dress(fig)
    fit_drawing(fig)
    details(fig)
    moving_lines(fig)
    return fig


# One tailored shell with an open neckline, a split front and a longer, curved hem.
CUT = np.array([
    [-5.64, 1.404, .882], [-5.27, 1.399, .895], [-4.96, 1.407, .883],
    [-4.70, 1.355, .853], [-4.36, 1.322, .83], [-3.71, 1.304, .82],
    [-3.16, 1.278, .819], [-2.45, 1.325, .838], [-1.97, 1.373, .835],
    [-1.64, 1.417, .811], [-1.407, 1.397, .766], [-1.182, 1.262, .703],
    [-.913, .713, .55], [-.856, .62, .519]])
WIDTH = PchipInterpolator(CUT[:, 0], CUT[:, 1:])


def hem(a):
    return .655 * sin(a) ** 2 + .051 * sin(3 * a) + .08 * (1 - cos(a))


def opening(z):
    return .51 * step(z, -2.098, -1.04) + .154 * np.clip((-z - 4.83) / .81, 0, 1)


def cotton(a, z, more=0):
    w, d = WIDTH(z)
    gather = np.exp(-((z + 4.674 + .41 * sin(a)) / .43)**2)
    k = .039 * sin(16 * z + sin(a * 3) * 4.1) * gather + .01 * sin(7 * a + z)
    # The shirt is cut up at the back around the dock of the tail.
    vent = .71 * step(-cos(a), .7, .929)
    return np.array([(w + k + more) * sin(a), .095 - (d + k + more) * cos(a), z + (hem(a) + vent) * (1 - step(z, -5.64, -4.47))])


def blouse(fig):
    rows = np.unique(np.r_[np.linspace(-5.64, -.856, 61), -4.83, -2.098])
    panels = [[cotton(t, z) for t in np.linspace(opening(z), 2*pi - opening(z), 81)] for z in rows]
    # The two sides meet at the placket.
    mount(fig, 'shirt', 'shirt', grid(panels), E.shirt_weights)
    seams = []
    for sign in (-1, 1):
        seams.append(cord([(*cotton(sign * opening(z), z, .008), .017) for z in rows], 86))
    seams.append(cord([(*q, .02) for q in panels[0]], 100))
    group(fig, 'shirt placket', 'mark', seams, E.shirt_weights)
    buttons = []
    for z in [-2.292, -3.038, -3.794, -4.56]:
        buttons.append(cord([(*cotton(.077, z, k), r) for k, r in [(.0, .045), (.038, .052), (.06, .047)]], 6, 16))
    group(fig, 'shirt buttons', 'buttons', buttons, E.shirt_weights)
    # Undershirt and two collar leaves, curved away from the roll.
    def bib(u, v):
        z = (-2.22 + .515 * u*u) * (1 - v) + (-1.515 + .416 * u*u) * v
        return cotton(u * (opening(z) + .106), z, -.038)
    p = [[bib(u, v) for u in np.linspace(-1, 1, 37)] for v in np.linspace(0, 1, 18)]
    mount(fig, 'undershirt', 'paper', grid(p), E.shirt_weights)
    mount(fig, 'crew neck', 'mark', cord([(*(bib(u, .86) - [0, .012, 0]), .008) for u in np.linspace(-1, 1, 15)]), E.shirt_weights)
    for s, S in SIDES:
        edge = np.array([[.35, -.717, -1.289, .967, -.668, -1.49],
                         [.438, -.674, -1.134, .989, -.516, -1.271],
                         [.573, -.414, -.897, .885, -.246, -.996],
                         [.653, .056, -.746, .83, .028, -.884],
                         [.49, .548, -.732, .676, .606, -1.014],
                         [0, .831, -.736, 0, .931, -1.111]])
        cuts = CubicSpline(np.arange(len(edge)), edge)(np.linspace(0, 5, 31))
        leaf = [[(q[:3]*(1-t) + q[3:]*t + np.array([.048, -.047, .039]) * sin(pi*t)) * [s, 1, 1]
                 for t in np.linspace(0, 1, 11)] for q in cuts]
        mount(fig, 'collar ' + S, 'shirt', grid(leaf, reverse=s < 0), E.shirt_weights)
        trim = [cord([(*v, .015) for v in path], 35) for path in (leaf[0], [r[0] for r in leaf], [r[-1] for r in leaf])]
        group(fig, 'collar piping ' + S, 'mark', trim, E.shirt_weights)
    # Folds laid down in the drawing's own pixel coordinates.
    draw_folds(fig, 'shirt', 'shirt folds', [
        [(381,772),(405,767),(432,757),(448,748)], [(415,796),(451,792),(490,779),(522,758)],
        [(576,797),(597,789),(617,778),(635,769)], [(579,837),(599,819),(621,804),(639,794)],
        [(350,423),(368,424),(386,429)]], .011)


def draw_folds(fig, on, name, lines, width, view=None):
    under = fig.under(on)
    view = view or kit.Viewpoint(.4, -.086, 0, 104, (512, 286))
    marks = []
    for line in lines:
        p = CubicSpline(np.arange(len(line)), line)(np.linspace(0, len(line)-1, 24))
        r = (.13 + .87 * np.sin(np.linspace(0, pi, len(p))) ** .75) * width * view.scale
        marks.extend(view.lay(under, [np.c_[p, r]]))
    if marks:
        fig.draw(name, 'ink', marks, on, lift=.009)


def neck(fig):
    # Extend into the head, with a broad base tucked behind the collar.
    profile = [[-1.87, .095, .491, .48], [-1.605, .095, .579, .545], [-1.304, .081, .585, .623],
               [-.815, .09, .63, .63], [-.32, .033, .672, .659], [.23, -.016, .767, .60], [.64, .0, .72, .54]]
    p = PchipInterpolator(np.arange(len(profile)), profile)(np.linspace(0, len(profile)-1, 32))
    mount(fig, 'neck', 'skin', grid([[(x * sin(a), y - d * cos(a), z) for a in angles(48)] for z, y, x, d in p], True, True), E.neck_weights)


def hand_space(p):
    """Back of the hand toward +x, thumb toward -y. Mirror before turning."""
    q = p - B.ARM[2]
    c, s = cos(B.HAND_TURN), sin(B.HAND_TURN)
    return np.stack((q[..., 0]*c - q[..., 1]*s, q[..., 0]*s + q[..., 1]*c, q[..., 2]), -1)


def bare_arm(p):
    """Join each digit to the palm, with open space between neighboring fingers."""
    q = hand_space(p)
    palm = kit.ellipsoid(q, (.01, 0, -.345), (.113, .242, .301))
    palm = kit.join(palm, kit.capsule(q, (.02, -.176, -.534), (.02, .161, -.53), .084, .079), .084)
    palm = kit.join(palm, body.limb(p, body.ARM), .101)
    fingers = []
    for (off, length, _), radius in zip(B.FINGERS, (.054, .057, .053, .046)):
        # A wide knuckle and a tapered, rounded pad about the existing grip pivots.
        root = np.array((.02, off * 1.043, -.568))
        joint = np.array((.02, off * 1.16, -.58 - length * .5))
        pad = joint + (-.08, -.016, -.48 * length)
        fingers.append(kit.join(kit.capsule(q, root, joint, radius * 1.08, radius),
                                kit.capsule(q, joint, pad, radius, radius * .84), .009))
    thumb = kit.join(kit.capsule(q, (-.02,-.2,-.24), (-.06,-.354,-.46), .082, .061),
                     kit.capsule(q, (-.06,-.354,-.46), (-.078,-.355,-.67), .061, .051), .013)
    palm = kit.join(palm, thumb, .038)
    return kit.join(palm, np.minimum.reduce(fingers), .026)


def arm_skin(p):
    """Blend along the digit, never across the gap to another digit."""
    w = E.arm_weights(p)
    side = 'L' if p[0, 0] > 0 else 'R'
    q = hand_space(p * ([1, 1, 1] if side == 'L' else [-1, 1, 1]))
    depth = -q[:, 2]
    # Roll into the palm gradually when the supporting hand turns on a grip.
    wrist = np.clip((depth + .445) / .78, 0, 1)
    palm = 1 - w['fore' + side]
    w['fore' + side] = 1 - wrist
    for name in w:
        if name.endswith(side) and not name.startswith('fore'):
            w[name] *= wrist / np.maximum(1.e-9, palm)
    w['hand' + side] += wrist * (palm < 1.e-9)
    offset = q[:, 1] + .016 * step(depth, .82, 1.1)
    # Keep some shared influence in the webbing, fading out before the first bend.
    lane = offset / (1.043 + .117 * step(depth, .568, .83))
    blend = .033 - .028 * step(depth, .657, .742)
    edges = [step(lane, x-blend, x+blend) for x in (-.1275, 0, .1225)]
    shares = [1-edges[0], edges[0]-edges[1], edges[1]-edges[2], edges[2]]
    thumb = step(-q[:, 1], .258, .296) * (1 - step(depth, .74, .82))
    distal = step(depth, .465, .557)
    thumb = thumb * (1-distal) + distal * (E.to_segment(q, (-.06,-.354,-.46), (-.078,-.355,-.67)) < .069)
    tip = step(depth, .37, .493)
    for name in w:
        if name.endswith(side) and name.startswith(('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')):
            w[name] *= 1 - tip
    # Spread the inside of each bend over the whole joint to avoid a pinched crease.
    def through(z, span):
        return np.clip(.5 + .5 * (depth-z)/span, 0, 1)
    for i, (name, (_, length, _)) in enumerate(zip(('index', 'middle', 'ring', 'pinky'), B.FINGERS)):
        share = tip * shares[i] * (1-thumb)
        knuckle = through(.576, .106)
        first = through(.58 + length*.5, .16*length)
        second = through(.58 + length*.74, .11*length)
        for bone, value in zip(('hand', name+'1', name+'2', name+'3'), (1-knuckle, knuckle-first, first-second, second)):
            w[bone + side] += share * value
    roll = through(.46, .09)
    w['thumb2' + side] += tip * thumb * (1-roll)
    w['thumb3' + side] += tip * thumb * roll
    return w


def sleeves(fig, s, side):
    def tube(name, color, radii):
        specs = PchipInterpolator(np.arange(len(radii)), radii)(np.linspace(0, len(radii)-1, len(radii)*3))
        mesh = []
        for z, x, y, w, d, tilt in specs:
            row = []
            for a in angles(32):
                r = .014 * sin(3*a + 4*z) + .007 * sin(5*a - z)
                row.append([s * (x + (w + r) * sin(a)), y - (d + r) * cos(a), z + tilt * sin(a) - .025 * cos(a)])
            if name == 'sleeve':
                row = [[x + .079*s, y, z] for x,y,z in row]
            mesh.append(row)
        weigh = E.arm_weights if name == 'sleeve' else whole('foreL' if s > 0 else 'foreR')
        return mount(fig, f'{name} {side}', color, grid(mesh, True, True, s < 0), weigh)
    tube('sleeve', 'shirt', [
        [-3.613,1.669,.121,.274,.266,.01], [-3.48,1.64,.138,.456,.444,.01],
        [-3.33,1.6,.143,.473,.467,.004], [-3.127,1.605,.131,.406,.417,-.11],
        [-2.862,1.59,.14,.43,.466,-.058], [-2.307,1.48,.12,.482,.502,.03],
        [-1.897,1.359,.121,.533,.564,.05], [-1.56,1.236,.121,.52,.545,-.06],
        [-1.26,1.151,.108,.404,.43,-.109], [-1.101,1.052,.1,.252,.29,-.115],
        [-1.035,1.01,.101,.039,.068,-.02]])
    tube('turned cuff', 'shirt', [
        [-3.963,1.681,.082,.39,.384,.012], [-3.923,1.681,.082,.476,.477,.024],
        [-3.735,1.67,.096,.445,.452,.073], [-3.598,1.653,.119,.408,.416,.066],
        [-3.535,1.65,.13,.445,.455,.057], [-3.435,1.635,.139,.461,.468,.048],
        [-3.396,1.63,.145,.44,.451,.042], [-3.371,1.624,.146,.39,.404,.03]])
    folds = []
    for z, x, y, w, span, m, tilt in [(-3.575,1.65,.127,.423,1.6,0,.058),(-3.744,1.67,.095,.414,.93,.19,.08),
                                       (-3.124,1.606,.136,.45,.723,.242,.16),(-2.89,1.591,.137,.47,.62,-.74,-.254),
                                       (-2.05,1.39,.117,.561,.46,.69,-.263)]:
        if z > -3.22:
            continue
        folds.append(cord([ (s*(x+w*sin(a)),y-w*cos(a),z+tilt*sin(a)+.022*cos(3*a),
                           .002 + .011 * sin(pi*i/14)) for i,a in enumerate(np.linspace(m-span,m+span,15))], 25, 6))
    group(fig,'sleeve folds ' + side, 'mark', folds, E.arm_weights)
    def exposed(p):
        gain = .065 * (1 - step(-p[..., 2], 4.66, 5.08))
        if s < 0:
            gain += .024 * (1 - step(-p[..., 2], 4.89, 5.17))
        return cut(bare_arm(p) - gain, p[..., 2] + 3.855, .01)
    arm = sided(s, exposed, (1.17, -.58, -6.29), (2.157, .585, -3.71))
    fig.form('arm ' + side, 'skin', *arm, .0115, .255, arm_skin)
    # Ease the weight changes on the actual surface, across connected
    # triangles only, so a fingertip cannot pick up its neighbor's bones.
    v, f, w = (fig.forms[-1][k] for k in ('v', 'f', 'weights'))
    a, b = f.ravel(), np.roll(f, 1, axis=1).ravel()
    count = np.bincount(a, minlength=len(v)).clip(min=1)
    for _ in range(5):
        v[:] = .64 * v + .36 * np.stack([np.bincount(a, col[b], minlength=len(v)) / count for col in v.T], axis=1)
    w.update(arm_skin(v))
    for weights in w.values():
        if not weights.any():
            continue
        for _ in range(2):
            weights[:] = .66 * weights + .34 * np.bincount(a, weights[b], minlength=len(v)) / count
    under = fig.unders['arm ' + side] = kit.Under(v, f, w)
    fig.forms[-1]['n'] = under.N


def denim(p):
    q = p.copy()
    h = -p[..., 2]
    widen = np.interp(h, [4, 5.6, 7.76, 8.12, 8.35, 9.1, 10.15, 10.51, 10.9],
                         [1.185,1.197,1.119,1.145,1.084,1.123,1.12,1.172,1.169])
    q[..., 0] /= widen
    q[..., 1] /= 1.145
    q[..., 2] += .29 * step(h, 4.78, 5.72) * (1-step(h, 6.1, 7.93))
    return body.trouser_form(q) - .012 * np.sin(p[..., 2] * 13 + p[..., 0] * 4) * step(h, 7.63, 8.01)


def shoes(fig, s, side):
    def welt(form):
        def shaped(p):
            q = p.copy()
            q[..., 0] = .72 + (q[..., 0] - .72) / 1.146
            q[..., 1] /= 1.071
            if form == B.shoe_form:
                shrink = step(q[...,2],-11.18,-10.78)
                q[...,0] = .72 + (q[...,0]-.72)*(1+.42*shrink)
                q[...,1] = .18 + (q[...,1]-.18)*(1+.55*shrink)
                return cut(form(q), p[...,2]+10.73, .046)
            return form(q)
        return shaped
    for title, sdf in [('shoe', B.shoe_form), ('sole', B.sole_form)]:
        spec = sided(s, welt(sdf), (.079,-1.533,-11.65), (1.75,.811,-10.403))
        fig.form(title + ' ' + side, title, *spec, .031, .44, E.foot_weights)
    def upper(x, y, h):
        a = 14 * pi / 180
        v = np.array([[.72 + x * cos(a) - y * sin(a), .18 + x * sin(a) + y * cos(a), -10.7]])
        point = v - [0, 0, max(0, -y-.27)*.38]
        q = kit.surface_point(welt(B.shoe_form), point)[0][0]
        return q * (s,1,1) + (0,0,h)
    laces = []
    for y, w in [(-.729,.194), (-.592,.187), (-.454,.171)]:
        laces.append(cord([(*upper(x*w, y+.026*(1-x*x), .028),.027) for x in np.linspace(-1,1,11)], 17))
    group(fig, 'laces ' + side, 'shoe', laces, E.foot_weights)
    seams = [cord([(*upper(i*.324, -.889 - .06*i*i, .009), .009) for i in np.linspace(-1,1,17)], 28, 6)]
    group(fig, 'vamp ' + side, 'mark', seams, E.foot_weights)


def tail(fig):
    # Root below the back hem. Each ribbon tapers along its own curl.
    profile = np.array([[.0,.245,-5.22],[-.259,1.045,-5.31],[-.726,1.371,-5.503],
                        [-.981,1.596,-5.977],[-1.002,1.783,-6.512],[-1.229,1.906,-7.097],
                        [-1.235,1.961,-7.444],[-1.011,1.941,-7.94]])
    hair = []
    for i, (offset, width, end, curl) in enumerate([(-.29,.144,4.69,-.217), (-.145,.155,7.11,.36),
            (0,.165,7.224,.138), (.146,.161,6.73,.072), (.29,.133,6.59,.12), (.004,.177,6.976,.101)]):
        c = []
        for t in np.linspace(0, 1, 17):
            x, y, z = CubicSpline(np.arange(len(profile)), profile)(t*end)
            f = step(t, .03, .4)
            x += offset*f + curl*step(t, .8, 1)
            y += (.1 if i == 5 else -.13 + .08*(i%2)) * f
            z += .082*sin(t*2*pi+i)*f
            c.append((x,y,z,width*(.95+.12*sin(6*t+i))*(1-.992*step(t,.835,1))))
        hair.append(cord(c, 42, 10))
    group(fig, 'tail', 'tail', hair, whole('hips'))


def dress(fig):
    neck(fig)
    blouse(fig)
    fig.form('trousers', 'trousers', denim, (-1.49,-.82,-11.07), (1.49,1.033,-4.25), .044, .338, E.leg_weights)
    front, back = [], []
    for s, side in [(1, 'left'), (-1, 'right')]:
        sleeves(fig, s, side)
        shoes(fig, s, side)
        for line in [[(.67,-5.292),(.884,-5.634),(1.115,-5.775)], [(.471,-8.569),(.686,-8.423),(.895,-8.31)],
                     [(.441,-10.439),(.678,-10.372),(.967,-10.461)], [(.45,-10.641),(.736,-10.564),(.97,-10.572)],
                     [(.262,-5.892),(.522,-5.78),(.777,-5.652)]]:
            front += kit.seen(denim, [(s*x,z,r) for (x,z),r in zip(line,[.002,.014,.003])])
        for line in [[(.38,-8.111),(.639,-8.023),(.984,-8.149)], [(.364,-5.36),(.625,-5.41),(.986,-5.337)],
                     [(.362,-5.381),(.394,-5.815),(.647,-5.889),(.938,-5.787),(.965,-5.331)]]:
            back += kit.swept(denim, [(s*x,0,z,.009) for x,z in line], kit.BACK)
    front += kit.seen(denim,[(.078,-4.86,.009),(.081,-5.403,.013),(.014,-5.68,.002)])
    fig.draw('denim seams', 'ink', front+back, 'trousers')
    tail(fig)


def fit_drawing(fig):
    """Fit in the drawing's camera, then bring the offsets back into bind space.

    The trace records pairs of points in the 1024 by 1536 frame. Each source
    landmark on the initial sculpt carries the target point from the drawing.
    """
    import json
    from pathlib import Path
    from scipy.interpolate import RBFInterpolator

    def load(suffix):
        return json.loads(Path(__file__).with_name(f'chestnut_{suffix}.json').read_text())

    matrices = {k: np.array(v).reshape(3, 4) for k, v in load('pose').items()}
    fit = {}
    for name, pairs in load('trace').items():
        xy = np.array(pairs, float)
        fit[name] = RBFInterpolator(xy[:, :2], xy[:, 2:] - xy[:, :2], smoothing={'head': 115, 'expression': 245, 'sleeves': 630, 'hand': 155, 'boots': 250}.get(name, 920))
    project = np.array([[1,0,0],[0,-cos(.097),sin(.097)]])
    scale = 104 / E.SCALE

    def move(v, weights, name, share=1):
        p = kit.engine_of(v)
        m = sum(w[:, None, None] * matrices.get(k, matrices['head'] if name in ('head', 'expression') else matrices['hand' + ('L' if k.endswith('L') else 'R')]) for k, w in weights.items())
        R = m[:, :, :3]
        at = np.einsum('nij,nj->ni', R, p) + m[:, :, 3]
        offset = fit[name]((at @ project.T)*scale + [504, 1481])
        d = np.einsum('nji,nj->ni', R, offset @ project) / 104
        return v + np.column_stack([d[:,0], -d[:,2], d[:,1]]) * share

    def hem_weights(v, w, cloth):
        # The fabric gathers vertically at the hips when the legs rise.
        # Blend the fly smoothly from the pelvis onto the legs below it.
        x, y, z = v.T
        leg = np.zeros_like(z) if cloth else step(-z, 4.93, 5.94)
        width = .155 + .035 * step(z, -6.42, -5.64)
        left, use = step(x, -width, width), (z < -4.31) & (z > -6.69)
        for joint, weight in [('hips', 1-leg), ('thighL', leg*left), ('thighR', leg*(1-left))]:
            w.setdefault(joint, np.zeros_like(x))[use] = weight[use]

    # Preserve hand mechanics, ankle height and neutral leg separation across clips.
    head_part = True
    for q in fig.forms:
        v, w, key = q['v'], q['weights'], q['name']
        if key == 'neck':
            head_part = False
        if head_part:
            v = move(v, w, 'head')
            v = move(v, w, 'expression', .38 + .54 * step(v[:, 2:3], -.65, -.23))
            if key in ('mane', 'ringlets', 'forelock and waves', 'hairline'):
                v[:,0] += .14 * step(-v[:,0], .45, .93) * step(v[:,2], .34, .78) * (1-step(v[:,2],1.34,1.95))
            if key == 'spectacles':
                # Rake the lower rims forward and sweep the temples past the cheeks.
                v[:,1] -= .098 * step(-v[:,1], .85, 1.13) * step(1.1-v[:,2], .16, .56)
                v[:,0] += np.sign(v[:,0]) * .068 * step(v[:,1], -1., -.39)
        elif key == 'tail':
            v = move(v, w, 'tail', step(-v[:, 2:3], 5.24, 5.9))
            v[:, 2] += .18 * step(-v[:,2], 7.05, 8.07)
            v[:, 0] += .06 * step(-v[:,2], 7.3, 7.8)
            v[:, 2] += .069 * step(-v[:,2], 7.3, 7.8)
            # Let the locks curl back under the tip towards the hind leg.
            v[:, 0] += .243 * step(-v[:, 2], 7.22, 7.79)
            v[:, 1] += .078 * step(-v[:, 2], 6.22, 7.32)
        elif key == 'neck':
            v = move(v, w, 'head', step(v[:, 2:3], -1.22, .1))
        elif key == 'trousers':
            v = move(v, w, 'trousers', .62 * step(v[:, 2:3], -10.63, -8.61))
            # Taper the waistband inside the shirt on all sides.
            tuck = step(v[:,2], -5.88, -4.92)
            v[:,0] *= 1 - tuck * .115
            v[:,1] *= 1 - tuck * .22
            waist = .207 * step(v[:,2], -5.37, -4.83)
            v[:,1] += np.maximum(.23 - v[:,1], 0) * waist
            v[:,0] *= 1 - .083 * waist
            # Keep the fly behind the two front panels as the legs turn out.
            fly = step(-v[:,1], .05, .54) * step(.68 - abs(v[:,0]), 0, .44)
            v[:,1] += .183 * fly * step(v[:,2], -6.14, -5.66) * (1 - step(v[:,2], -5.11, -4.78))
            hem_weights(v, w, False)
            belt = step(v[:,2], -5.68, -4.45)
            v[:,2] += .927 * belt
            v[:,0] *= 1 - .026 * belt
            v[:,1] += (.1-v[:,1]) * (.066*belt)
            # The back panel needs space over the seat at the peak of a stride.
            v[:,1] -= .164 * step(v[:,1], .16,.64) * step(v[:,2], -6.35,-5.62)
            v[:,0] *= 1 - .026 * step(v[:,2],-6.44,-5.54)
            # Bind the hidden top of the waistband to the lower spine. It
            # follows the fabric over it during a sideways trunk bend.
            inside = step(v[:,2], -4.39, -3.65)
            v[:,0] *= 1 - .115 * inside
            v[:,1] += (.09-v[:,1]) * (.14*inside)
            w['spine'] = inside * .71
            w['hips'] -= w['spine']
        elif key == 'arm right':
            v = move(v, w, 'forearm', .28 * step(v[:, 2:3], -5.8, -4.8) * step(-v[:, 2:3], 4.04, 4.62))
            v[:, 0] -= .044 * step(v[:, 2], -4.96, -4.47) * step(-v[:, 2], 3.918, 4.1)
            v = move(v, w, 'hand', .72 * step(-v[:, 2:3], 3.78, 4.28) * step(v[:, 2:3], -5.2, -4.8))
            v[:,0] -= .052 * step(-v[:,2], 3.95,4.41) * (1 - step(-v[:,2], 4.94,5.36))
        elif key.startswith(('sleeve', 'turned cuff')):
            v = move(v, w, 'sleeves', .73)
            if key == 'turned cuff right':
                v[:,2] -= .112 * step(-v[:,2],3.4,3.985)
                v[:,0] -= .034
        elif key.startswith(('shoe', 'sole', 'laces', 'vamp')):
            v = move(v, w, 'boots', .32 * step(-v[:, 2:3], 10.48, 11.38))
            v[:,2] = np.maximum(v[:,2], -11.557)
            if key.startswith('sole'):
                v[:,2] += .011 * step(v[:,2], -11.54, -11.45)
        elif key.startswith(('shirt','collar','undershirt','crew')):
            v = move(v, w, 'jacket', .76)
            if key == 'shirt buttons':
                v[:,1] -= .016
            if key.startswith('shirt'):
                v[:,2] -= .162 * step(v[:,2], -1.45, -.81) * step(-v[:,1], .018, .51)
                v[:,1] -= .024 * step(-v[:,2],4.56,5.48) * step(-v[:,1],.1,.58)
                hem_weights(v, w, True)
                v[:,1] += (v[:,1] - .1) * .045 * step(-v[:,2], 3.95, 5.38)
        else:
            continue
        old = fig.unders[key]
        under = kit.Under(v, q['f'], w)
        for mark in fig.marks:
            if mark['on'] == key:
                for line in mark['strokes']:
                    pts = line[:, :3]
                    ids = [old.tree.find_nearest(kit.Vector(x))[2] for x in pts]
                    pts += (v - old.V)[old.F[ids]].mean(axis=1)
        q['v'], q['n'], fig.unders[key] = v, under.N, under
    for i, (n, parent, p) in enumerate(fig.bones):
        if n.startswith(('eye', 'lid', 'brow', 'lip', 'tongue')):
            p = move(p[None], HEAD(p[None]), 'head')
            fig.bones[i] = n, parent, move(p, HEAD(p), 'expression')[0]


def correctives(arm):
    """Key the two cloth controls with the action so they follow the rig in Blender."""
    import bpy
    for name in ['shirt', 'shirt placket', 'shirt buttons', 'shirt folds', 'tail', 'tail locks']:
        ob = bpy.data.objects[name]
        tail = name.startswith('tail')
        prop = 'trail' if tail else 'gather'
        ob.shape_key_add(name='Basis')
        key = ob.shape_key_add(name='Tail sweep' if tail else 'Gather hem')
        v = np.array([p.co for p in ob.data.vertices])
        if tail:
            up, back = v[:, 2] - .857, v[:, 1] - .09
            v[:, 2] += (cos(1.18)-1)*up + sin(1.18)*back
            v[:, 1] += (cos(1.18)-1)*back - sin(1.18)*up
        else:
            lift = np.maximum(0, 1.074-v[:, 2])
            v[:, 2] += lift * .759
            v[:, 0] *= 1 - .074 * np.minimum(1, lift * 4.5)
        key.data.foreach_set('co', v.astype('f').ravel())
        driver = key.driver_add('value').driver
        driver.type = 'AVERAGE'
        control = driver.variables.new()
        control.type = 'SINGLE_PROP'
        control.targets[0].id = arm
        control.targets[0].data_path = f'["{prop}"]'


def moving_lines(fig):
    """Give the two sets of lines that change shape the same deformation as the fabric and tail."""
    for mark in list(fig.marks):
        if mark['name'] not in ('shirt folds', 'tail locks'):
            continue
        surface = fig.under(mark['on'])
        lines = []
        for line in mark['strokes']:
            pts, nor, _ = surface.lay(line[:, :3])
            path = np.c_[pts + nor * .009, line[:, 3] * 1.13]
            if len(path) >= 3:
                lines.append(cord(path, max(9, len(path)), 6))
        group(fig, mark['name'], 'mark', lines, lambda v: surface.lay(v)[2])
        fig.marks.remove(mark)



def studio(scene, arm, line, linear):
    """The camera matches the pixel grid used to fit the portrait."""
    import bpy
    from mathutils import Vector

    correctives(arm)
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (*linear('#fff6e5'), 1)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 8
    scene.cycles.use_denoising = False
    scene.render.resolution_x, scene.render.resolution_y = 1024, 1536
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.filepath = '//Chestnut-'
    scene.render.fps = 24
    scene.render.dither_intensity = 0.18
    cam = bpy.data.objects.new('Portrait', bpy.data.cameras.new('Portrait'))
    scene.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.sensor_fit = 'VERTICAL'
    pixel = E.SCALE / 104
    cam.data.ortho_scale = 1536 * pixel
    up = Vector((0, sin(.097), cos(.097)))
    toward = Vector((0, -cos(.097), sin(.097)))
    cam.rotation_euler = toward.to_track_quat('Z', 'Y').to_euler()
    cam.location = 10 * toward + pixel * (713 * up + Vector((8, 0, 0)))
    scene.camera = cam
    cam.parent = bpy.data.objects['orbit']
    for name, z, height in [('whole', .961, 2.148), ('head', 1.665, .635)]:
        ob = bpy.data.objects[name]
        ob.data.type, ob.data.ortho_scale = 'ORTHO', height
        ob.location = (0, -8, z + 8*np.tan(.097))
        ob.rotation_euler = (pi/2-.097, 0, 0)
    line.modifiers['Line Art'].radius = .00463
    bpy.data.objects['chin'].lineart.usage = 'EXCLUDE'
    line.modifiers['Line Art'].smooth_tolerance = .11
    line.modifiers['without specks'].show_render = False
    line.modifiers['without specks'].show_viewport = False
    bpy.data.objects['nose'].lineart.usage = 'EXCLUDE'
    # The soft oval of paper under the feet lives outside the rig.
    from blend import flat
    me = bpy.data.meshes.new('Contact')
    me.from_pydata([(.345*cos(t),.415*sin(t),-.002) for t in angles(96)], [], [list(range(96))])
    me.materials.append(flat('Shadow', linear('#d8c6b1')))
    patch = bpy.data.objects.new('Contact', me)
    scene.collection.objects.link(patch)
    patch.visible_shadow = False
    # Keep the shadow behind the rig, including in floor poses.
    patch.parent = bpy.data.objects['orbit']
    patch.location.z = -.174
    patch.location.y = .174 / np.tan(.097)
    for o in scene.objects:
        if o.type == 'EMPTY':
            o.hide_set(True)
    arm.animation_data.action = bpy.data.actions['portrait']
    arm.show_in_front = False
    arm.select_set(True)
    scene.frame_start, scene.frame_end = 1, 24
    scene.frame_set(1)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.overlay.show_overlays = False
                space.shading.type = 'SOLID'
                space.shading.light = 'FLAT'
                space.shading.color_type = 'MATERIAL'
                space.region_3d.view_perspective = 'CAMERA'
                space.region_3d.view_camera_zoom = 12
    info = bpy.data.texts.new('Chestnut • Read me')
    info.write('Full-body drawn character for Madness Engine.\n\n'
               'Select rig, then choose an action in the Action Editor. Portrait is the drawing pose.\n'
               'Switch to whole for movement, or head for the facial performance. Rotate orbit around Z for inspection.\n'
               'Render with F12 for paper color, Grease Pencil strokes and camera-dependent ink.\n'
               'The two grips are hidden in the viewport. Enable overlays to view the armature.\n')


def details(fig):
    """Additional tapered pen strokes, hand traced in the reference frame.
    Attach each one to its own surface to keep it there in motion.
    """
    import json
    from pathlib import Path
    matrices = json.loads(Path(__file__).with_name('chestnut_pose.json').read_text())

    def page(bone):
        M = np.array(matrices[bone]).reshape(3,4)
        basis = np.array([[1,0,0],[0,-sin(.097),-cos(.097)],[0,cos(.097),-sin(.097)]])
        turn = basis @ M[:, :3] @ np.array([[1,0,0],[0,0,1],[0,-1,0]])
        origin = basis @ (M[:, :3] @ kit.engine_of(np.zeros(3)) + M[:, 3]) * 104 / E.SCALE
        view = kit.Viewpoint(0,0,0,104,(504 + origin[0], 1481 - origin[2]))
        view.turn = turn
        view.right, view.into, view.up = turn
        return view

    draw_folds(fig, ('ringlets', 'forelock and waves', 'mane'), 'temple curls', [
        [(571,110),(585,115),(604,128),(614,125),(618,117)],
        [(581,118),(595,132),(616,139),(629,135),(628,130)],
        [(585,125),(594,142),(612,151),(623,150)],
        [(588,145),(600,159),(618,163),(630,155),(627,145)],
        [(589,163),(597,176),(609,178),(623,170),(634,177),(634,190)],
        [(588,174),(599,187),(612,191),(619,184),(612,180)],
        [(590,191),(606,208),(617,209),(625,197)],
        [(593,202),(606,216),(619,217),(636,199)],
        [(596,216),(607,229),(625,229),(634,221)],
        [(605,232),(618,240),(620,254)], [(610,263),(622,265),(625,256)],
        [(458,95),(461,81),(472,73),(479,75)],[(474,78),(469,91),(481,101),(493,98),(490,91),(477,90)],
        [(483,76),(487,63),(502,61),(511,72),(509,85)],
        [(489,73),(494,68),(508,77),(511,95),(500,103)],
        [(514,113),(526,102),(523,89),(514,84)],
        [(518,72),(531,70),(544,84),(543,98),(534,105)],
        [(535,66),(551,65),(565,75),(559,95)],
        [(407,140),(417,133),(421,123)],[(397,160),(408,166),(415,158)]], .0115, page('head'))
    draw_folds(fig, 'tail', 'tail locks', [
        [(346,865),(315,886),(293,916),(287,951),(283,980),(269,997)],
        [(331,889),(314,917),(305,945),(302,974),(292,992),(277,1004)],
        [(348,894),(334,924),(330,956),(337,989),(338,1014),(326,1040),(311,1068),(313,1097),(329,1118)],
        [(285,1017),(274,1040),(272,1069),(279,1092)],
        [(321,969),(324,992),(316,1016),(297,1041),(290,1067),(297,1096),(305,1112)],
        [(353,935),(348,974),(354,1010),(341,1048),(327,1071),(333,1094)]], .0145, page('hips'))

    draw_folds(fig, 'sleeve right', 'right sleeve creases', [
        [(325,435),(343,441),(363,462),(378,492),(387,539),(388,563)],
        [(303,592),(316,576),(331,567),(351,565)],
        [(351,515),(365,529),(378,547),(388,572)]], .012, page('armR'))
    draw_folds(fig, 'sleeve left', 'left sleeve creases', [
        [(659,492),(658,535),(646,581),(634,619),(636,653)],
        [(645,659),(665,646),(678,629)]], .011, page('armL'))
    # Cuff rims and shoe welt follow the actual cross sections on either side.
    for side, S in [('left','L'),('right','R')]:
        # The trouser hem overlaps the shoe. Draw its edge on the pants, never on the foot.
        c = np.array([.761 if S == 'L' else -.761, .17, -10.759])
        way = np.array([[sin(a),-cos(a),0] for a in angles(54)])
        rim = [fig.unders['trousers'].tree.ray_cast(kit.Vector(c + d * .614), kit.Vector(-d))[0] for d in way]
        hem_line = [(*np.array(q)+d*.012,.016) for q,d in zip(rim,way) if q is not None]
        mount(fig, 'pant hem ' + side, 'mark', cord(hem_line, 64, 7, True), E.leg_weights)
        cuff = fig.unders['turned cuff ' + side].V.reshape(-1,32,3)
        rings = [cord([(*q,r) for q in cuff[i]], 48,6,True) for i,r in [(2,.02),(14,.016)]]
        # Draw the fold crest over the roll, following its visible outer rim.
        rings.append(cord([(*q,.014) for q in cuff[19]], 50, 7, True))
        group(fig, 'cuff seams ' + side, 'mark', rings, whole('fore' + S))
        sole = fig.unders['sole ' + side]
        c = np.array([.835 if S=='L' else -.835, -.25, -11.334])
        way = np.array([[sin(a),-cos(a),0] for a in angles(82)])
        pos = [sole.tree.ray_cast(kit.Vector(c + d * 2), kit.Vector(-d))[0] for d in way]
        edge = [(*np.array(q)+d*.004,.015) for q,d in zip(pos,way) if q is not None]
        mount(fig, 'welt ' + side, 'mark', cord(edge, 112,7,True), E.foot_weights)

