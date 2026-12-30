"""The butterflies: wings cut from photographs of museum specimens, and bodies modeled to fit them.

A specimen's picture (register.py) has it from above and, laid over that, from below. In the first the forewing lies over the hind
wing; in the second it is the other way round. So the forewing's outline is taken from the first and the hind wing's from the
second, each along the edge traced here (`fore`, `hind`), and both sides of each wing are whole but for the strip the other wing
covered, which is filled in from beside it. Lengths are measured by the scale in each photograph.
"""
import math
import os

import numpy as np
from PIL import Image
from scipy import ndimage as nd

from kit import Creature, catmull, ease, grid_faces, mix, rgb, unit

HERE = os.path.dirname(os.path.abspath(__file__))
LEFT = 780                          # what was cut from the left of the photographs
SIZE = 2048
BLACK, WHITE = rgb('#141012'), rgb('#e9e6dc')


class Butterfly:
    """`cm`: pixels to the centimeter. `middle`: the body's middle, and `body`: down the photograph, where its palps, its thorax and its abdomen start,
    the abdomen's end, and the half widths of thorax and abdomen. `fore`, `hind`: the edges traced, and `front` the forewing's front one, where an antenna lies along it; `cut`: where the wings leave the body, as (down, across)."""

    def __init__(self, label, latin, cm, middle, body, fore, hind, cut, antenna, legs=4, leg='#1a1512', fur='#2a2018', club=('#15100e', '#15100e'), bands=None, eye='#2a1a14', knob=1.0, shine=None, abdomen=None, fuzz=1.0, curve=0.10, light=(0.68, 0.68, 0.68), folded=0.62, front=((0, 0), (1, 0))):
        self.__dict__.update({k: v for k, v in locals().items() if k != 'self'})


BUTTERFLIES = {
    'monarch': Butterfly('Monarch', 'Danaus plexippus', 172, 950, (575, 645, 820, 1130, 50, 41),
        [(985, 690), (1050, 703), (1110, 716), (1200, 724), (1350, 727), (1480, 726), (1560, 722), (1700, 728)],
        [(1005, 672), (1060, 657), (1110, 660), (1200, 672), (1300, 697), (1395, 720), (1450, 729), (1560, 736), (1700, 742)],
        [(600, 1000), (700, 1000), (780, 1003), (800, 995), (900, 999), (1000, 1001), (1300, 1001)], (1250, 395), light=(0.70, 0.60, 0.55), fur='#1b1513', eye='#120e10'),
    'peacock': Butterfly('European peacock', 'Aglais io', 324, 963, (395, 505, 770, 1015, 64, 44),
        [(1060, 590), (1120, 612), (1200, 630), (1300, 638), (1400, 643), (1500, 651), (1560, 658), (1640, 661), (1800, 668)],
        [(1050, 565), (1100, 546), (1180, 538), (1250, 545), (1330, 556), (1400, 577), (1500, 619), (1560, 650), (1640, 661), (1800, 670)],
        [(450, 1030), (560, 1046), (620, 1050), (700, 1052), (780, 1030), (850, 1028), (950, 1030), (1300, 1030)], (1400, 163), light=(0.74, 0.56, 0.54), front=((1000, 545), (1050, 478), (1100, 406), (1150, 352), (1175, 324), (1240, 274), (1310, 226), (1311, 0)), fur='#5a4620', club=('#5a4a3c', '#e8b060'), eye='#4a2016', leg='#b09a62'),
    'blue morpho': Butterfly('Blue morpho', 'Morpho menelaus', 139, 955, (600, 650, 815, 1110, 43, 34),
        [(1000, 729), (1100, 733), (1200, 736), (1300, 738), (1400, 742), (1480, 754), (1560, 761), (1640, 760), (1800, 768)],
        [(1000, 725), (1050, 714), (1120, 709), (1200, 709), (1270, 713), (1350, 727), (1400, 742), (1470, 756), (1560, 768), (1800, 775)],
        [(560, 1000), (640, 998), (740, 992), (800, 985), (850, 965), (900, 950), (1000, 945), (1100, 945), (1500, 900)], (1058, 358), light=(0.40, 0.42, 0.60), fur='#2c2320', knob=0.45, eye='#1a1414', shine='#2a3fd0', abdomen='#3a2c26'),
    'scarce swallowtail': Butterfly('Scarce swallowtail', 'Iphiclides podalirius', 283, 965, (680, 742, 960, 1275, 62, 53),
        [(1060, 850), (1150, 857), (1280, 862), (1400, 865), (1500, 873), (1600, 871), (1660, 866), (1800, 875)],
        [(1060, 790), (1100, 776), (1150, 777), (1230, 785), (1300, 803), (1370, 832), (1430, 862), (1500, 879), (1600, 881), (1800, 890)],
        [(650, 1040), (760, 1035), (840, 1040), (1000, 1040), (1100, 1050), (1250, 1105), (1400, 1180), (2050, 1180)], (1160, 435), legs=6, fur='#6a6150', eye='#4a4448', leg='#a8925e'),
    'red admiral': Butterfly('Red admiral', 'Vanessa atalanta', 309, 948, (575, 685, 955, 1205, 74, 46),
        [(1050, 787), (1150, 787), (1250, 790), (1350, 796), (1450, 802), (1550, 810), (1650, 811), (1800, 812)],
        [(1030, 775), (1060, 755), (1120, 735), (1190, 725), (1270, 740), (1350, 768), (1430, 795), (1500, 808), (1560, 813), (1800, 818)],
        [(600, 1035), (700, 1025), (780, 1036), (850, 1045), (900, 1036), (1000, 1018), (1100, 1015), (1200, 1040), (1400, 1150), (1600, 1150)], (1200, 285), light=(0.74, 0.62, 0.58), fur='#3a2e22', club=('#1a1412', '#e6b45c'), bands=True, eye='#4a2018', leg='#8a6f48'),
    'apollo': Butterfly('Small apollo', 'Parnassius phoebus', 260, 942, (565, 625, 850, 1110, 66, 50),
        [(1005, 690), (1050, 698), (1100, 704), (1200, 706), (1300, 712), (1380, 717), (1440, 727), (1500, 734), (1560, 734), (1700, 740)],
        [(1005, 690), (1050, 672), (1130, 668), (1200, 672), (1300, 690), (1370, 712), (1430, 729), (1480, 740), (1700, 748)],
        [(560, 1000), (700, 1003), (800, 1005), (850, 1030), (900, 1055), (1000, 1075), (1300, 1090)], (1075, 438), legs=6, fur='#b5a684', club=('#6a6660', '#4a4844'), eye='#1c1a1a', leg='#5a5040', fuzz=2.0, knob=1.25),
    'glassy bluebottle': Butterfly('Glassy bluebottle', 'Graphium cloanthus', 245, 955, (768, 850, 1070, 1415, 60, 41),
        [(1012, 958), (1100, 972), (1250, 974), (1380, 973), (1440, 975), (1500, 975), (1580, 972), (1800, 978)],
        [(1010, 922), (1060, 900), (1110, 900), (1200, 915), (1300, 942), (1390, 976), (1440, 990), (1520, 996), (1800, 1000)],
        [(700, 1020), (850, 1012), (950, 1012), (1060, 1015), (1100, 1010), (1300, 1000), (2050, 1000)], (1142, 410), legs=6, fur='#241c16', eye='#3a2c2a'),
    'emerald cattleheart': Butterfly('Emerald-patched cattleheart', 'Parides sesostris', 203, 955, (578, 660, 850, 1205, 48, 33),
        [(1000, 738), (1050, 752), (1100, 765), (1200, 783), (1300, 787), (1400, 788), (1480, 790), (1560, 787), (1700, 795)],
        [(1000, 730), (1050, 705), (1120, 700), (1200, 705), (1280, 718), (1340, 740), (1390, 773), (1420, 790), (1500, 798), (1700, 802)],
        [(600, 1010), (700, 1003), (780, 1003), (830, 1003), (900, 1003), (1300, 1003)], (1108, 285), legs=6, fur='#171114', eye='#241a1e', curve=-0.13),
}


def specimen(name):
    a = np.array(Image.open(os.path.join(HERE, 'specimens', f'{name}.webp'))).astype(float)
    if name == 'monarch':                   # (The flash's violet glint along the wing's front edge, not a color it has.)
        glint = ease(4, 22, a[..., 2] - a[..., 1] * 1.08)[..., None]
        a[..., :3] = a[..., :3] * (1 - glint) + a[..., 1:2] * np.array([1.45, 1.02, 0.95]) * glint
    # What was lit to look white is not white: the photograph's own light, taken off (`light`, by the color).
    w = a.shape[1] // 2
    light = BUTTERFLIES[name].light
    a[:, :w, :3] *= np.array(light) ** (1 / 2.2)
    a[:, w:, :3] *= np.array((0.66, 0.62, 0.60) if name == 'blue morpho' else light) ** (1 / 2.2)
    a = (a + 0.5).astype(np.uint8)
    return a[:, :w], a[:, w:]


def filled(color, known, soft=5):
    """`color` where it is `known`, and from the nearest of that elsewhere, blurred there."""
    i = nd.distance_transform_edt(~known, return_indices=True, return_distances=False)
    out = color[i[0], i[1]].astype(float)
    blur = np.stack([nd.gaussian_filter(out[..., c], soft) for c in range(3)], -1)
    t = nd.gaussian_filter((~known).astype(float), 1.5)[..., None] * ~known[..., None]
    return out * (1 - t) + blur * t


def wings(name):
    """The four pictures of a butterfly's right-hand wings: { 'fore' or 'hind': (mask, above, below, (left, top)) }, in the photograph's pixels."""
    b = BUTTERFLIES[name]
    above, below = specimen(name)
    h, w = above.shape[:2]
    X, Y = np.meshgrid(np.arange(w) + LEFT, np.arange(h))
    at = lambda line: np.interp(X[0], *np.array(line, float).T)[None]
    clear = X > np.interp(Y[:, 0], *np.array(b.cut, float).T)[:, None]
    md, mv = above[..., 3] > 127, below[..., 3] > 127
    over, under = Y < at(b.fore), Y > at(b.hind)
    out = {}
    for which, mask, d, v in (('fore', md & over & clear & (Y > at(b.front)), md & over & (Y > at(b.front)), mv & ~under), ('hind', mv & under & clear, md & ~over, mv & under)):
        # (Without the antenna, where it runs along the wing.)
        core = nd.binary_opening(mask, iterations=6)
        l, n = nd.label(core)
        core = l == 1 + np.argmax(nd.sum(core, l, range(1, n + 1)))
        mask = nd.binary_dilation(core, iterations=9) & mask
        l, n = nd.label(mask)
        mask = nd.binary_erosion(nd.binary_fill_holes(l == 1 + np.argmax(nd.sum(mask, l, range(1, n + 1)))), iterations=2)
        if which == 'hind':                 # (No sliver where the traced edge runs into the outline.)
            y, x = np.ogrid[-9:10, -9:10]
            mask = np.where(Y < at(b.hind) + 70, nd.binary_opening(mask, x * x + y * y <= 81), mask)
        inside = lambda m: nd.binary_erosion(m & clear, iterations=3)
        r, c = np.nonzero(mask)
        box = (slice(max(r.min() - 6, 0), r.max() + 7), slice(max(c.min() - 6, 0), c.max() + 7))
        out[which] = (mask[box], filled(above[..., :3], inside(d))[box], filled(below[..., :3], inside(v))[box], (box[1].start + LEFT, box[0].start))
    return out


def atlas(name):
    """The wings' picture (color with alpha), and a wing's place in it: { (which, side): (u0, v0, across per pixel, up per pixel, left, top) }."""
    img = np.zeros((SIZE, SIZE, 4), np.uint8)
    place = {}
    for i, (which, (mask, d, v, (x, y))) in enumerate(wings(name).items()):
        for j, (side, a) in enumerate((('above', d), ('below', v))):
            half = SIZE // 2
            k = min(1.0, (half - 8) / max(mask.shape))
            w, h = int(mask.shape[1] * k), int(mask.shape[0] * k)
            c = np.array(Image.fromarray(a.clip(0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS))
            m = np.array(Image.fromarray(nd.gaussian_filter(mask * 255.0, 0.7).astype(np.uint8)).resize((w, h), Image.BILINEAR))
            ox, oy = j * half + 4, i * half + 4
            # The wing's own color runs on under its edge, so that no ground shows at a distance.
            pad = np.pad(c, ((4, half - 4 - h), (4, half - 4 - w), (0, 0)), 'edge')
            img[i * half:(i + 1) * half, j * half:(j + 1) * half, :3] = pad
            img[oy:oy + h, ox:ox + w, 3] = m
            place[which, side] = (ox / SIZE, 1 - oy / SIZE, k / SIZE, -k / SIZE, x, y)
    return img, place


def relief(img):
    """Normals for the wings: the veins and the rows of scales, from how light and dark they are."""
    g = nd.gaussian_filter(img[..., :3].mean(-1), 0.8)
    g = g - nd.gaussian_filter(g, 6)
    gx, gy = nd.sobel(g, 1) * 0.010, nd.sobel(g, 0) * 0.010
    n = np.stack([-gx, gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)


POSES = {
    # How far each wing is raised, and how far each is swung back (radians): the forewing, the hind wing.
    # ('flat' is for the engine, which turns the wings itself: src/wildlife/butterfly.js.)
    'flat': dict(up=(0.0, 0.0), back=(0.0, 0.0)),
    'flying': dict(up=(0.48, 0.429), back=(0.235, 0.0)),
    'open': dict(up=(0.10, 0.07), back=(0.18, 0.0)),
    'closed': dict(up=(1.49, 1.46), back=(None, 0.0)),
}


class Insect(Creature):
    def __init__(self, name, pose, seed=1):
        super().__init__(f'{name} {pose}')
        self.b, self.pose, self.rng = BUTTERFLIES[name], pose, np.random.default_rng(seed)
        b = self.b
        self.m = 0.01 / b.cm                                                # meters to the pixel
        palps, thorax, abdomen, end, wt, wa = b.body
        self.mid = (thorax + abdomen) / 2
        self.rt, self.ra = wt * self.m, wa * self.m
        self.hinge = np.array([self.rt * 0.72, self.rt * 0.42, 0.0])
        # Where the two wings of a side come together, at the edge they were cut along: both are gathered in to there.
        y0 = (b.fore[0][1] + b.hind[0][1]) / 2
        self.gather = np.array([self.rt * 0.72, 0, self.z(y0)])
        zf, zh = self.z(y0) + self.rt * 0.22, self.z(y0) - self.rt * 0.22
        self.root = {'fore': np.array([self.rt * 0.72, self.rt * 0.46, zf]), 'hind': np.array([self.rt * 0.72, self.rt * 0.36, zh])}
        self.bones = [('body', None, (0, 0, 0)), ('abdomen', 'body', (0, 0, self.z(abdomen))), ('head', 'body', (0, 0, self.z(thorax)))]
        for side, s in (('left', 1), ('right', -1)):
            for which in ('fore', 'hind'):
                self.bones.append((f'{which} {side}', 'body', self.root[which] * [s, 1, 1]))
        T = (abdomen - thorax) * self.m
        self.hips = [np.array([self.rt * 0.32, -self.rt * 0.82, z * T]) for z in (0.26, 0.02, -0.20)]
        for side, s in (('left', 1), ('right', -1)):
            for i, hip in enumerate(self.hips):
                self.bones.append((f'leg {i + 1} {side}', 'body', hip * [s, 1, 1]))
        self.info.update(bone=self.rt, folded=b.folded)
        self.picture, self.place = atlas(name)
        self.photos = specimen(name)

    def z(self, y):
        return (self.mid - y) * self.m

    def sample(self, x, y, below):
        """The specimen's own color at places on its body (in pixels from its middle, and down), as linear light."""
        a = self.photos[int(below)]
        i = np.clip(np.round(y).astype(int), 0, a.shape[0] - 1)
        j = np.clip(np.round(self.b.middle + x).astype(int) - LEFT, 0, a.shape[1] - 1)
        c = a[i, j].astype(float)
        ok = c[..., 3] > 127
        s = c[..., :3] / 255
        lin = np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)
        return np.where(ok[..., None], lin, rgb(self.b.fur))

    def turn(self, which, P, n=None, vector=False):
        """Points of a flat wing, turned to the pose about its root."""
        i = 0 if which == 'fore' else 1
        up, back = POSES[self.pose]['up'][i], POSES[self.pose]['back'][i]
        back = self.b.folded if back is None else back
        if self.pose != 'flat' and which == 'hind' and self.b is BUTTERFLIES['blue morpho']:
            back = -0.20
        o = 0 if vector else self.root[which]
        p = P - o
        c, s = math.cos(back), math.sin(back)
        p = np.stack([p[..., 0] * c + p[..., 2] * s, p[..., 1], -p[..., 0] * s + p[..., 2] * c], -1)
        # (Swung back is clockwise from above on this side.)
        c, s = math.cos(up), math.sin(up)
        p = np.stack([p[..., 0] * c - p[..., 1] * s, p[..., 0] * s + p[..., 1] * c, p[..., 2]], -1)
        return p + o

    def wing(self, which):
        b = self.b
        mask = self.picture
        root = self.root[which]
        for side, sgn in (('above', 1), ('below', -1)):
            u0, v0, ku, kv, x0, y0 = self.place[which, side]
            ox, oy = int(round(u0 * SIZE)), int(round((1 - v0) * SIZE))
            half = SIZE // 2
            cell = mask[oy - 4:oy - 4 + half, ox - 4:ox - 4 + half, 3] > 40
            r, c = np.nonzero(cell)
            k = ku * SIZE
            w, h = c.max() - 4 + 4, r.max() - 4 + 4
            step = max(w, h) / 46
            nx, ny = int(w / step) + 2, int(h / step) + 2
            gx, gy = np.meshgrid(np.arange(nx) * step - step * 0.4, np.arange(ny) * step - step * 0.4)
            # Only the squares with wing in them.
            tall = nd.maximum_filter(cell.astype(np.uint8), size=int(step * 1.0) | 1)
            F = grid_faces(ny, nx)
            mid = np.stack([gx.ravel()[F].mean(1), gy.ravel()[F].mean(1)], -1)
            on = tall[np.clip(mid[:, 1].astype(int) + 4, 0, half - 1), np.clip(mid[:, 0].astype(int) + 4, 0, half - 1)] > 0
            F = F[on]
            used = np.unique(F)
            back = np.zeros(nx * ny, int); back[used] = np.arange(len(used))
            F = back[F]
            gx, gy = gx.ravel()[used], gy.ravel()[used]
            uv = np.stack([u0 + gx / SIZE, v0 - gy / SIZE], -1)
            X = (x0 + gx / k - b.middle) * self.m
            Z = self.z(y0 + gy / k)
            P = np.stack([X, np.full(len(X), root[1]), Z], -1)
            # Gathered in to its hinge, from the edge it was cut along.
            g = np.array([self.gather[0], root[1], self.gather[2]])
            d = P - g
            near = np.hypot(d[:, 0], d[:, 2])
            d *= (1 - 0.72 * (1 - ease(0, self.rt * 5.5, near)))[:, None]
            P = g + d
            # Its lie: arched a little, pleated along the veins, its outer edge curling.
            d = P - root
            far = np.hypot(d[:, 0], d[:, 2]); a = np.arctan2(d[:, 2], d[:, 0])
            R = far.max()
            y = R * (0.045 * np.sin(np.clip(far / R, 0, 1) * np.pi * 0.9) + 0.0045 * np.sin(a * 17) * ease(0.15, 0.7, far / R) + 0.012 * np.sin(a * 3.1 + (1 if which == 'fore' else 2)) * (far / R) ** 2)
            P[:, 1] += y + sgn * R * 0.0006 + (R * 0.004 if which == 'fore' else -R * 0.004)
            v = self.turn(which, P)
            n = self.turn_normals(which, P, F, sgn)
            for name, s in (('left', 1), ('right', -1)):
                m = np.array([s, 1, 1])
                self.add('wings', v * m, F, n * m, uv, (1, 1, 1), f'{which} {name}')

    def turn_normals(self, which, P, F, sgn):
        from kit import normals_of
        n = normals_of(P, F)
        n = n * np.where(n[:, 1:2] * sgn < 0, -1, 1)
        return self.turn(which, n, vector=True)

    def strands(self, base, d, long, wide, color, bone='body'):
        """Hairs: narrow curved blades from `base` along `d`."""
        n = len(base)
        d = unit(d)
        side = unit(np.cross(d, self.rng.normal(0, 1, (n, 3))))
        long = np.broadcast_to(np.asarray(long, float), (n,))[:, None]
        droop = np.array([0, -0.18, -0.12]) * long
        v = np.stack([base - side * wide / 2, base + side * wide / 2, base + d * long * 0.55 + droop * 0.3 - side * wide * 0.36, base + d * long * 0.55 + droop * 0.3 + side * wide * 0.36, base + d * long + droop], 1)
        f = np.array([[0, 1, 3], [0, 3, 2], [2, 3, 4]])
        F = (f[None] + (np.arange(n) * 5)[:, None, None]).reshape(-1, 3)
        nn = np.repeat(unit(d * 0.35 + unit(base - np.array([0, 0, 1]) * base[:, 2:] )), 5, 0)
        shade = np.array([0.62, 0.62, 1.0, 1.0, 1.25])
        c = np.repeat(color, 5, 0) * np.tile(shade, n)[:, None]
        self.add('fur', v.reshape(-1, 3), F, nn, None, c, bone)

    def body(self):
        b, r = self.b, self.rng
        palps, thorax, abdomen, end, wt, wa = b.body
        px = self.m
        neck = thorax - (thorax - palps) * 0.10
        head_y = thorax - (thorax - palps) * 0.42
        # The trunk, in the photograph's own widths: (down, half width, half height).
        prof = [(neck, wt * 0.42, wt * 0.42), (thorax + (abdomen - thorax) * 0.12, wt * 0.78, wt * 0.80), (thorax + (abdomen - thorax) * 0.42, wt, wt * 1.05), (thorax + (abdomen - thorax) * 0.75, wt * 0.90, wt * 0.92), (abdomen, wa * 0.72, wa * 0.78),
                (abdomen + (end - abdomen) * 0.18, wa * 0.95, wa), (abdomen + (end - abdomen) * 0.45, wa, wa * 1.05), (abdomen + (end - abdomen) * 0.75, wa * 0.82, wa * 0.86), (end - wa * 0.3, wa * 0.42, wa * 0.42), (end, wa * 0.06, wa * 0.06)]
        t = np.linspace(0, len(prof) - 1, 110)
        p = catmull(prof, t)
        y, w, h = p[:, 0], np.maximum(p[:, 1], 0.5), np.maximum(p[:, 2], 0.5)
        tail = ease(abdomen, end, y)
        # The abdomen's rings, seven or so, each lapping the next.
        ring = ((y - abdomen) / (end - abdomen) * 7.5) % 1
        w = w * (1 - 0.055 * (ring ** 3) * (y > abdomen)); h = h * (1 - 0.055 * (ring ** 3) * (y > abdomen))
        a = np.linspace(0, 2 * np.pi, 41)[:-1]
        cx, cy = np.sin(a)[None] * w[:, None], np.cos(a)[None] * h[:, None]
        v = np.stack([cx * px, cy * px - (tail * wa * 0.35 * px)[:, None], np.repeat(self.z(y)[:, None], 40, 1)], -1)
        low = np.broadcast_to((np.cos(a) < -0.15)[None], cx.shape)
        yy = np.repeat(y[:, None], 40, 1)
        def paint(cx, yy, low):
            c = np.where(low[..., None], self.sample(np.abs(cx) * 0.82, yy, True), self.sample(np.abs(cx) * 0.82, yy, False))
            if b.abdomen:
                k = ease(abdomen - wa, abdomen, yy)
                c = mix(c, rgb(b.abdomen), k)
            return c
        self.paint = paint
        bone = np.where(np.repeat(y > abdomen, 40), 'abdomen', 'body').astype(object)
        nrm = np.stack([cx / w[:, None] ** 2, cy / h[:, None] ** 2, np.zeros_like(cx)], -1)
        self.add('body', v, grid_faces(110, 40, True), unit(nrm), None, (paint(cx, yy, low) * 0.85).reshape(-1, 3), bone)
        # The head: palps, compound eyes, the coiled tongue.
        rh = wt * 0.50 * px
        H = np.array([0, rh * 0.05, self.z(head_y)])
        self.info['head'] = H.tolist()
        self.ball('body', H, np.array([rh * 0.95, rh * 0.95, rh * 0.90]), paint(np.zeros(1), np.array([head_y]), np.zeros(1, bool))[0] * 0.8, 18, 'head')
        eye = rgb(b.eye)
        for s in (1, -1):
            m = np.array([s, 1, 1])
            self.ball('eyes', H + np.array([rh * 0.70 * s, rh * 0.10, rh * 0.18]), np.array([rh * 0.52, rh * 0.64, rh * 0.62]), eye, 24, 'head')
            path = catmull(np.array([H + [rh * 0.20, -rh * 0.55, rh * 0.62], H + [rh * 0.24, -rh * 0.30, rh * 1.10], H + [rh * 0.20, rh * 0.22, rh * 1.42]]), np.linspace(0, 2, 12))
            rad = rh * 0.20 * np.interp(np.linspace(0, 1, 12), [0, 0.4, 0.8, 1], [0.8, 1, 0.65, 0.15])
            pc = paint(np.full(1, wt * 0.18), np.array([palps + (thorax - palps) * 0.2]), np.ones(1, bool))[0]
            self.tube('body', path * m, rad, pc, 10, 'head')
            i = r.integers(1, 11, int(110 * b.fuzz))
            o = unit(r.normal(0, 1, (len(i), 3)))
            self.strands((path[i] + o * rad[i][:, None] * 0.8) * m, o * 0.6 + np.array([0, 0.3, 1.0]), rh * 0.30, rh * 0.03, np.tile(pc, (len(i), 1)) * r.uniform(0.7, 1.4, len(i))[:, None], 'head')
            self.antenna(H, rh, m)
        q = np.linspace(0, 1, 90)
        spiral = q * 2 * np.pi * 2.6
        rr = rh * 0.36 * (1 - 0.72 * q)
        C = H + np.array([0, -rh * 0.62, rh * 0.72])
        self.tube('body', C + np.stack([np.zeros(90), rr * np.cos(spiral), rr * np.sin(spiral)], -1), rh * 0.050 * (1 - 0.5 * q), rgb('#3a2414'), 8, 'head', up=(1, 0, 0))
        # Its fur, each hair the color of the place it grows.
        n = int(6000 * b.fuzz)
        ys = np.r_[r.uniform(neck - 0.35 * (thorax - palps), abdomen + 0.1 * (end - abdomen), n), r.uniform(neck, mix(thorax, abdomen, 0.3), n // 2), r.uniform(abdomen, end - wa * 0.3, int(1500 * b.fuzz ** 1.5))]
        q = r.uniform(-np.pi, np.pi, len(ys))
        i = np.interp(ys, y, np.arange(110)); j = i.astype(int)
        ws, hs = w[j], h[j]
        ahead = ys < neck
        ws = np.where(ahead, wt * 0.46, ws); hs = np.where(ahead, wt * 0.46, hs)
        base = np.stack([np.sin(q) * ws * px, np.cos(q) * hs * px - np.interp(ys, y, tail) * wa * 0.35 * px, self.z(ys)], -1)
        out = np.stack([np.sin(q), np.cos(q), np.zeros(len(q))], -1)
        on_ab = ys > abdomen
        c = paint(np.sin(q) * ws, ys, np.cos(q) < -0.15) * r.uniform(0.75, 1.35, len(ys))[:, None]
        long = np.where(on_ab, wt * 0.13 * b.fuzz ** 1.6, wt * 0.34 * b.fuzz ** 0.6) * r.uniform(0.6, 1.2, len(ys)) * px
        keep = ~((np.abs(np.sin(q)) > 0.72) & (ys < neck - 0.12 * (thorax - palps)))                # (not over the eyes)
        d = out * np.where(on_ab, 0.30, 0.55)[:, None] + np.array([0, 0, -1.0]) + r.normal(0, 0.16, (len(ys), 3))
        bn = np.repeat(np.where(on_ab, 'abdomen', np.where(ahead, 'head', 'body'))[keep], 5).astype(object)
        self.strands(base[keep], d[keep], long[keep], wt * 0.016 * px, c[keep], bn)
        # On its head, between the eyes.
        n = int(900 * b.fuzz)
        o = unit(r.normal(0, 1, (n, 3)) + np.array([0, 0.3, 0.4]))
        o = o[(np.abs(o[:, 0]) < 0.62) | (o[:, 1] > 0.75)]
        c = paint(np.abs(o[:, 0]) * wt * 0.4, np.full(len(o), head_y + 0.2 * (thorax - palps)), o[:, 1] < -0.1) * r.uniform(0.7, 1.4, len(o))[:, None]
        self.strands(H + o * rh * 0.92, o * 0.8 + np.array([0, 0.35, 0.25]) + r.normal(0, 0.15, o.shape), rh * 0.42 * r.uniform(0.6, 1.2, len(o)), rh * 0.026, c, 'head')
        # And over the wings' roots: the shoulders' flaps of scales.
        for s in (1, -1):
            n = int(1100 * b.fuzz)
            ys = r.uniform(thorax + (abdomen - thorax) * 0.10, abdomen, n)
            base = np.stack([np.full(n, self.rt * 0.80) * s, r.uniform(-0.1, 0.62, n) * self.rt, self.z(ys)], -1)
            c = paint(np.full(n, wt * 0.8), ys, np.zeros(n, bool)) * r.uniform(0.7, 1.3, n)[:, None]
            self.strands(base, np.array([s * 0.8, 0.35, -0.75]) + r.normal(0, 0.2, (n, 3)), self.rt * 0.62 * r.uniform(0.5, 1.1, n), wt * 0.018 * px, c)

    def antenna(self, H, rh, m):
        b = self.b
        tip = np.array([(b.antenna[0] - b.middle) * self.m, 0, self.z(b.antenna[1])])
        A = H + np.array([rh * 0.26, rh * 0.72, rh * 0.55])
        d = tip - A; d[1] = np.linalg.norm(d) * 0.34
        across = unit(np.array([d[2], 0, -d[0]]))
        long = np.linalg.norm(d)
        t = np.linspace(0, 1, 60)
        P = A + d * t[:, None] + (across * long * b.curve * 0.5)[None] * (np.sin(t * np.pi) * (0.6 + 0.8 * t))[:, None]
        P[:, 1] -= long * 0.10 * t ** 2
        club = ease(0.80, 0.93, t) * ease(1.02, 0.965, t)
        r = long * 0.0052 * (1 - 0.15 * t) * (1 + 2.0 * b.knob * club)
        c = mix(rgb(b.club[0]), rgb(b.club[1]), ease(0.955, 0.985, t))
        if b.bands:
            c = np.where(((t * 34) % 1 < 0.42)[:, None] & (t < 0.80)[:, None], rgb('#d8d2c4'), c)
        self.tube('body', P * m, r, c, 8, 'head')

    def legs(self):
        """Six legs; the brush-footed butterflies' first two are tufts held to the chest, and they stand on four."""
        b = self.b
        palps, thorax, abdomen, *_ = b.body
        R, T = self.rt, (abdomen - thorax) * self.m
        c = rgb(b.leg)
        stand = self.pose != 'flying'
        self.info['stand'] = -R * 2.6
        for i, z in enumerate((0.26, 0.02, -0.20)):
            small = b.legs == 4 and i == 0
            for s in (1, -1):
                m = np.array([s, 1, 1])
                hip, bone = self.hips[i], f'leg {i + 1} {"left" if s > 0 else "right"}'
                if small:
                    pts = [hip, hip + [R * 0.20, -R * 0.12, R * 0.5], hip + [R * 0.05, R * 0.02, R * 1.0]]
                elif stand:
                    out, fwd = (1.55, 1.75, 1.70)[i], (1.5, 0.35, -1.35)[i]
                    pts = [hip, hip + [R * out * 0.62, R * 0.30, R * fwd * 0.45], hip + [R * out * 1.05, -R * 1.05, R * fwd * 0.85], np.array([R * (0.32 + out * 1.12), -R * 2.56, z * T + R * fwd * 1.05]), np.array([R * (0.32 + out * 1.30), -R * 2.58, z * T + R * fwd * 1.45])]
                else:
                    pts = [hip, hip + [R * 0.55, -R * 0.10, -R * 0.35], hip + [R * 0.45, -R * 0.35, -R * 1.35], hip + [R * 0.40, -R * 0.25, -R * 2.1]]
                P = catmull(np.array(pts), np.linspace(0, len(pts) - 1, 34))
                t = np.linspace(0, 1, 34)
                rad = R * (0.085 if not small else 0.10) * np.interp(t, [0, 0.12, 0.32, 0.6, 1], [0.9, 1.25, 0.8, 0.62, 0.40])
                self.tube('body', P * m, rad, c * (1 - 0.3 * t[:, None]), 8, bone)
                if stand and not small:
                    for k in (-1, 1):
                        e = P[-1]
                        self.tube('body', np.array([e, e + [k * R * 0.05 + R * 0.04, 0, np.sign(z) * R * 0.08], e + [k * R * 0.08 + R * 0.07, -R * 0.05, np.sign(z) * R * 0.12]]) * m, [R * 0.022, R * 0.018, R * 0.004], c * 0.5, 5, bone)
                n = 26 if not small else 90
                j = self.rng.integers(2, 26, n)
                o = unit(self.rng.normal(0, 1, (n, 3)))
                self.strands(P[j] * m + o * rad[j][:, None] * 0.7, (unit(P[np.minimum(j + 1, 33)] - P[j]) * m) + o * 0.8, R * (0.16 if not small else 0.26), R * 0.020, np.tile(c, (n, 1)) * self.rng.uniform(0.7, 1.5, n)[:, None], bone)

    def make(self):
        self.wing('fore'); self.wing('hind')
        self.body()
        self.legs()
        return self


def build(name, pose):
    return Insect(name, pose).make()


def butterfly_materials(name, insect=None):
    from studio import image, material, shining
    b = BUTTERFLIES[name]
    picture = insect.picture if insect else atlas(name)[0]
    wing = material(f'{name} wings', image(f'{name} wings', picture), image(f'{name} wing normals', relief(picture), True), rough=0.66, sheen=0.02, spec=0.15, through=0.22, bump=0.6)
    if b.shine:
        shining(wing, rgb(b.shine))
    return dict(wings=wing, body=material(f'{name} body', rough=0.6, spec=0.35), eyes=material(f'{name} eyes', rough=0.16, spec=0.6, coat=0.4), fur=material(f'{name} fur', rough=0.75, sheen=0.3, spec=0.2, through=0.15))
