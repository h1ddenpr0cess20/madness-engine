"""The birds: what each is built like, and how it is colored. Lengths are in meters; shapes are in shares of `size` (the body) or of the part itself."""
import math

import numpy as np

from kit import catmull, ease, grid_faces, mix, rgb, smooth_noise, unit

BLACK = np.array([0.006, 0.006, 0.0075])


def under(name, t, v, vane, edge):
    """The underside of a flight feather, paler along the inner vane."""
    return mix(vane, edge, 0.55 * ease(-0.2, 0.9, v) * ease(0.9, 0.3, t))


class Songbird:
    """A perching bird, about a cardinal's build; the others say how they differ."""
    name = 'songbird'
    size = 0.085
    # From the bill's base to the tail's: forward, up, half width, up from there, down from there.
    perched = [(0.53, 0.44, 0.045, 0.045, 0.05), (0.47, 0.45, 0.095, 0.09, 0.10), (0.37, 0.46, 0.142, 0.145, 0.135), (0.24, 0.42, 0.158, 0.155, 0.15), (0.13, 0.31, 0.185, 0.165, 0.19),
               (0.04, 0.15, 0.230, 0.185, 0.245), (-0.06, -0.03, 0.245, 0.185, 0.265), (-0.17, -0.20, 0.205, 0.15, 0.22), (-0.28, -0.34, 0.125, 0.095, 0.13), (-0.37, -0.44, 0.055, 0.045, 0.055)]
    flying = [(0.70, 0.13, 0.045, 0.045, 0.05), (0.64, 0.135, 0.095, 0.09, 0.10), (0.53, 0.14, 0.140, 0.14, 0.135), (0.40, 0.12, 0.150, 0.145, 0.145), (0.26, 0.07, 0.170, 0.145, 0.17),
              (0.10, 0.03, 0.205, 0.155, 0.205), (-0.10, 0.01, 0.210, 0.15, 0.205), (-0.30, 0.00, 0.170, 0.125, 0.165), (-0.47, 0.00, 0.105, 0.08, 0.105), (-0.60, 0.00, 0.050, 0.04, 0.05)]
    neck = 4
    eye = (1.62, 1.40, 0.041, 0.25, 1.02, 0.60, 0.92)     # station, angle round, radius, how far forward it looks, how far the feathers part, how deep it sits, how open its lids are
    pupil = 0.62
    disc = None                    # the station of the rim of its face, if that is a disc
    iris = staticmethod(lambda x: mix((0.020, 0.008, 0.004), (0.045, 0.020, 0.008), x))
    lid, lid_wide = (0.012, 0.010, 0.010), 0.075
    # The coat: how long its feathers are by station, how much they stand off.
    coat = (0.05, 9.3)
    feather = [(0, 0.045), (1, 0.06), (2, 0.085), (3, 0.12), (4, 0.16), (5, 0.20), (6, 0.22), (7, 0.23), (8, 0.23), (9, 0.18)]
    lift = [(0, 0.015), (3, 0.02), (6, 0.032), (9, 0.03)]
    # The bill, in lengths of itself.
    bill, bill_up, bill_drop = 0.0118, 0.0, 0.22
    culmen = [(-0.25, 0.40), (0.10, 0.44), (0.45, 0.34), (0.78, 0.10), (1.0, -0.16)]
    tomium = [(-0.25, 0.02), (0.12, -0.01), (0.45, 0.02), (0.78, -0.06), (1.0, -0.14)]
    tomium_low = [(-0.25, 0.015), (0.12, -0.015), (0.42, 0.015), (0.70, -0.06), (0.90, -0.12)]
    gonys = [(-0.25, -0.42), (0.10, -0.47), (0.42, -0.39), (0.70, -0.24), (0.88, -0.14)]
    bill_wide = [(0, 0.41), (0.3, 0.37), (0.7, 0.19), (1.0, 0.015)]
    nostril, nostril_out = (0.02, 0.17, 0.045), 0.85
    # The wings.
    chord = 0.094
    primaries, secondaries = 9, 9
    primary_shape = staticmethod(lambda p: 0.78 + 0.22 * math.sin(math.pi * min(1, p * 0.62 + 0.03)) ** 1.5 - 0.10 * max(0, p - 0.72) / 0.28)
    primary_wide, secondary_wide, primary_point = 0.135, 0.17, 0.32
    greater_wide = 0.106
    fold_secondary = 0.76
    wing_deep = 0.36
    wrist, taper = (4.35, 1.95, 1.25), 0.42
    scapulars = 5
    mantle = 0.42                  # how far round from the middle of the back the folded wings start
    halfspan = 0.128
    plan = ((0.0, 0.0), (0.15, -0.13), (0.38, 0.055), (0.55, 0.01))
    fan = (0, 14, 74)
    spread_primary = staticmethod(lambda p: 0.44 + 0.05 * math.sin(math.pi * min(1, p * 0.75)) - 0.045 * max(0, p - 0.7) / 0.3)
    spread_secondary = staticmethod(lambda p: 0.43 - 0.03 * p - 0.10 * max(0, p - 0.75) / 0.25)
    primary_spread_wide, secondary_spread_wide = 0.092, 0.105
    shoulder, rise, arch, thick, sweep = (4.7, 0.45), 0.22, 0.12, 0.045, 0.06
    covert_share, covert_rows, covert_long, median_rows = (0.42, 0.44), 6, 1.0, 1
    # The tail.
    tail, rectrices, tail_wide, tail_point, tail_sweep = 0.100, 6, 0.135, 0.14, -0.02
    tail_spread = dict(perched=0.07, flying=0.34)
    tail_angle = dict(perched=-0.10, flying=0.0)
    tail_shape = staticmethod(lambda j: 1 - 0.09 * j ** 1.5)
    tail_coverts = (0.30, 0.36)
    # The legs: where the hip is (station, angle, how far out the foot is), and what they stand on.
    leg, stand, foot, perch, lean = (6.9, 2.55, 0.13), 0.10, 0.02, 0.0055, 0.55
    tarsus, boot, thigh, thigh_long = 0.021, 0.12, 0.075, 0.13
    toe = (None, 0.00115, 0.00125)
    toes = [(0, 0.0165), (-24, 0.0125), (24, 0.0135), (180, 0.0125)]
    claw = 0.006
    leg_color, claw_color, thigh_color = (0.10, 0.045, 0.030), (0.03, 0.018, 0.014), (0.3, 0.03, 0.01)
    legs_flying = None

    # How hunched it perches: its body's length, and its girth, for those above.
    hunch = (0.90, 1.10)

    def stations(self, pose):
        s = np.array(getattr(self, pose), float)
        if pose == 'perched':
            long, wide = self.hunch
            k = ease(1.5, 4.5, np.arange(len(s)))
            s[:, :2] = s[2, :2] + (s[:, :2] - s[2, :2]) * (1 + (long - 1) * k)[:, None]
            s[:, 2:] *= (1 + (wide - 1) * k)[:, None]
        return s

    def seat(self, bird):
        """Moves what is not where the loft puts it."""

    def keep(self, bird, k, q):
        return np.ones(len(k), bool)

    def extras(self, bird):
        pass

    def paint(self, name, t, v):
        """The color of a flight feather's cell; see plumage.py."""
        raise NotImplementedError


class Cardinal(Songbird):
    """Northern cardinal, Cardinalis cardinalis, male."""
    name, label, latin = 'cardinal', 'Northern cardinal', 'Cardinalis cardinalis'
    RED, DEEP, DUSK = rgb('#d8240f'), rgb('#a81c12'), rgb('#6d4038')
    lid = (0.006, 0.005, 0.005)

    def coat_color(self, k, q, x, y, at):
        c = mix(self.RED, self.DEEP, 0.75 * ease(1.2, 0.5, q) * ease(3.0, 4.6, k))
        # The back's feathers are edged gray; the belly's a little paler.
        gray = ease(1.15, 0.6, q) * ease(3.6, 5, k) * ease(0.55, 1, at['f']) * 0.55
        c = mix(c, rgb('#7e5a52'), gray)
        c = mix(c, rgb('#e2452c'), 0.5 * ease(2.2, 2.9, q) * ease(5, 7, k))
        # The mask: black round the bill, to the eye, and down the chin.
        r = np.hypot((x - 0.62) / 0.60, (y + 0.42) / 0.60)
        chin = np.hypot((x - 0.42) / 0.55, (y + 0.95) / 0.42)
        n = 0.10 * (at['one'] - 0.5)
        m = np.maximum(ease(1.06, 0.92, r + n), ease(1.06, 0.92, chin + n)) * ease(2.7, 2.3, k)
        return mix(c, BLACK, m)

    def covert(self, kind, f, w, P):
        if kind == 'under':
            return mix(rgb('#d9604a'), rgb('#e58d78'), f)
        if kind == 'scapular':
            return mix(self.DEEP, rgb('#7a4f47'), 0.7 * ease(0.5, 1, f))
        return mix(rgb('#a3241a'), rgb('#93392d') if kind == 'median' else rgb('#b03a2c'), 0.6 * ease(0.55, 1, f))

    def paint(self, name, t, v):
        if name.startswith('under'):
            return under(name, t, v, rgb('#a8665a'), rgb('#dd8d7c'))
        if name[0] == 'R':
            return mix(mix(rgb('#a5281b'), rgb('#6e2a22'), ease(-0.1, 0.8, v) * 0.8), rgb('#5b3029'), 0.45 * ease(0.75, 1, t))
        outer = ease(SH(name) + 0.02, SH(name) - 0.06, v)
        dusk = mix(rgb('#4f3a37'), rgb('#6b4a44'), t)
        red = mix(rgb('#b8281a'), rgb('#8d3a30'), ease(0.45, 0.95, t))
        c = mix(dusk, red, outer * (1 - 0.65 * ease(0.7, 0.98, t)) + 0.25 * (1 - outer) * ease(0.6, 0.2, t))
        return mix(c, rgb('#86594f'), 0.6 * ease(0.86, 1, np.abs(v)))

    def bill_color(self, t, y, top):
        return mix(rgb('#d8412a'), rgb('#ee6a48'), 0.6 * y) * (1 - 0.25 * ease(0.8, 1, t))[:, None]

    thigh_color = rgb('#9c3226')
    leg_color = rgb('#7c5148')

    def extras(self, bird):
        bird.crest(0.95, 3.1, 0.85, (-1.30, 2.35), 0.20, lambda k, q: mix(rgb('#d8240f'), rgb('#b81d10'), ease(1.5, 3, k)), 1300)


def SH(name):
    from plumage import SHAFT
    return SHAFT(name)


def bars(t, n, dark, wobble=0.0):
    """Cross bars along a feather: 1 on them, `n` to its length, each a `dark` share of its step."""
    x = (t * n + wobble) % 1
    return ease(0.5 - dark / 2 - 0.05, 0.5 - dark / 2 + 0.05, x) * ease(0.5 + dark / 2 + 0.05, 0.5 + dark / 2 - 0.05, x)


class BlueJay(Songbird):
    """Blue jay, Cyanocitta cristata."""
    name, label, latin = 'blue jay', 'Blue jay', 'Cyanocitta cristata'
    size = 0.105
    bill, bill_drop = 0.0235, 0.10
    culmen = [(-0.2, 0.19), (0.10, 0.205), (0.45, 0.17), (0.80, 0.06), (1.0, -0.06)]
    tomium = [(-0.2, 0.0), (0.12, 0.0), (0.45, 0.005), (0.80, -0.02), (1.0, -0.07)]
    tomium_low = [(-0.2, -0.005), (0.12, -0.005), (0.45, 0.0), (0.78, -0.03), (0.95, -0.06)]
    gonys = [(-0.2, -0.17), (0.12, -0.185), (0.45, -0.16), (0.78, -0.09), (0.95, -0.065)]
    bill_wide = [(0, 0.20), (0.3, 0.17), (0.7, 0.085), (1.0, 0.012)]
    nostril = None
    chord, tail, tail_wide = 0.130, 0.130, 0.15
    tail_shape = staticmethod(lambda j: 1 - 0.17 * j ** 1.6)
    halfspan = 0.185
    tarsus, claw, perch = 0.031, 0.008, 0.008
    toe = (None, 0.0015, 0.0017)
    toes = [(0, 0.024), (-24, 0.018), (24, 0.019), (180, 0.018)]
    leg_color, claw_color = (0.016, 0.015, 0.016), (0.008, 0.007, 0.007)
    BACK, CROWN, AZURE, PALE = rgb('#5f78b4'), rgb('#4a76c4'), rgb('#357cc0'), rgb('#dfe1e6')
    thigh_color = rgb('#c9ccd4')

    def coat_color(self, k, q, x, y, at):
        belly = mix(rgb('#bfc3cf'), rgb('#e6e7e8'), ease(5.6, 7.2, k))
        line = 1.62 - 0.25 * ease(4.5, 7, k)
        c = mix(self.BACK, belly, ease(line - 0.10, line + 0.10, q + 0.10 * (at['one'] - 0.5)))
        # The face, white below a blue crown.
        n = 0.08 * (at['one'] - 0.5)
        crown = ease(0.26, 0.42, y + 0.10 * x + n)
        face = mix(mix(self.PALE, rgb('#f4f4f2'), ease(0.1, 0.3, y)), self.CROWN, crown)
        collar = 3.0 + 0.95 * ease(1.0, 2.9, q)
        c = mix(face, c, ease(collar - 0.12, collar + 0.12, k))
        # The necklace, from behind the crest round the throat; the line through the eye to the bill, and up over it.
        neck = ease(0.40, 0.24, np.abs(k - collar + n)) * ease(0.55, 0.85, q)
        eye = ease(0.10, 0.045, np.abs(y - 0.02 - 0.06 * x)) * ease(-0.72, -0.5, x) * ease(1.05, 0.9, np.abs(x))
        lore = ease(0.15, 0.07, np.abs(x - 0.70 + 0.35 * (y - 0.1))) * ease(0.66, 0.5, y) * ease(-0.15, 0.0, y)
        c = mix(c, BLACK, np.clip(np.maximum(np.maximum(neck, eye * 0.95), lore), 0, 1))
        return mix(c, self.AZURE, 0.6 * ease(7.6, 8.8, k) * ease(1.5, 1.2, q))

    def covert(self, kind, f, w, P):
        if kind == 'under':
            return mix(rgb('#a9b0bd'), rgb('#c3c8d1'), f)
        if kind == 'scapular':
            return mix(self.BACK, rgb('#6f86bd'), 0.6 * f)
        c = mix(self.BACK, rgb('#426fb4'), ease(0.06, 0.24, P[..., 0]) if self.folded_now(P) else 0.5 * f)
        if kind == 'median':
            return mix(mix(rgb('#2f72b6'), BLACK, 0.85 * ease(0.62, 0.68, f) * ease(0.84, 0.78, f)), rgb('#f2f4f6'), ease(0.84, 0.90, f))
        return mix(c, rgb('#20344f'), 0.35 * ease(0.70, 0.76, f) * ease(0.88, 0.82, f))

    @staticmethod
    def folded_now(P):
        return P[..., 0].max() < 1

    def paint(self, name, t, v):
        if name.startswith('under'):
            c = under(name, t, v, rgb('#737a86'), rgb('#a4acb8'))
            return mix(c, rgb('#e8eaee'), ease(0.88, 0.92, t)) if name == 'under tail' else c
        w = 0.05 * v ** 2
        if name[0] == 'R':
            i = int(name[1:])
            c = mix(rgb('#2673b5'), rgb('#4488c4'), ease(1, 0.2, t))
            c = mix(c, BLACK, 0.92 * bars((t * self.tail_shape((i - 1) / 5)) - 0.12 * w, 13, 0.30) * ease(0.22, 0.35, t) * (1 if i < 6 else 0.6))
            c = mix(c, BLACK, 0.9 * ease(0.86, 0.90, t) * (1 if i > 1 else 0))
            return mix(c, rgb('#f4f5f6'), ease(0.905 - 0.018 * i, 0.93 - 0.018 * i, t + w) if i > 1 else t * 0)
        outer = ease(SH(name) + 0.03, SH(name) - 0.03, v)
        if name[0] == 'P' and name != 'primary covert':
            return mix(rgb('#2a2f3a'), mix(rgb('#2d6cae'), rgb('#4f86c4'), t), outer * (1 - 0.5 * ease(0.85, 1, t)))
        if name[0] == 'S':
            blue = mix(rgb('#2a74b8'), rgb('#2f6cb0'), t)
            i = int(name[1:])
            show = np.maximum(outer, 0.0 if i < 6 else 1.0)
            c = mix(rgb('#2a2f3a'), blue, show)
            c = mix(c, BLACK, 0.93 * bars(t - w, 10, 0.24) * ease(0.35, 0.45, t) * show)
            c = mix(c, BLACK, 0.93 * ease(0.86, 0.885, t) * (1 if i > 1 else 0))
            return mix(c, rgb('#f4f5f6'), ease(0.925, 0.945, t - 0.6 * w + 0.03 * outer) * (1 if i > 1 else 0))
        c = mix(rgb('#2a74b8'), rgb('#3a7cbc'), t)
        c = mix(c, BLACK, 0.93 * bars(t - w, 5 if name == 'greater' else 8, 0.24) * ease(0.1, 0.3, t))
        return mix(c, rgb('#f4f5f6'), ease(0.88, 0.92, t - 0.8 * w)) if name == 'greater' else c

    def bill_color(self, t, y, top):
        return np.ones((len(t), 1)) * np.array([0.014, 0.014, 0.016]) * (1 + 0.7 * y[:, None])

    def extras(self, bird):
        bird.crest(1.0, 3.0, 0.75, (-1.85, 1.40), 0.19, lambda k, q: mix(self.CROWN, rgb('#5a7fc6'), ease(1.5, 3, k)), 1100)


class Robin(Songbird):
    """American robin, Turdus migratorius, male."""
    name, label, latin = 'robin', 'American robin', 'Turdus migratorius'
    size = 0.100
    bill, bill_drop = 0.0195, 0.10
    culmen, tomium, tomium_low, gonys = BlueJay.culmen, BlueJay.tomium, BlueJay.tomium_low, BlueJay.gonys
    bill_wide = [(0, 0.20), (0.3, 0.16), (0.7, 0.075), (1.0, 0.012)]
    nostril = (0.12, 0.10, 0.035)
    chord, tail, tail_wide = 0.130, 0.100, 0.145
    halfspan = 0.180
    tarsus, claw, perch = 0.031, 0.007, 0.007
    toe = (None, 0.0014, 0.0016)
    toes = BlueJay.toes
    leg_color, claw_color = (0.075, 0.045, 0.026), (0.02, 0.014, 0.01)
    SLATE, HEAD, BRICK = rgb('#5d5e5e'), rgb('#1f1e1f'), rgb('#a03f1a')
    thigh_color = rgb('#8d5a40')

    def coat_color(self, k, q, x, y, at):
        n = 0.10 * (at['one'] - 0.5)
        breast = mix(mix(self.BRICK, rgb('#cf6a35'), 0.35 * ease(0.6, 1, at['f'])), rgb('#ece8e2'), ease(7.0, 7.7, k + 2 * n))
        c = mix(self.SLATE, breast, ease(1.62, 1.80, q + n))
        head = mix(self.HEAD, rgb('#38383a'), ease(2.8, 3.8, k))
        # The throat, white streaked with black.
        streak = np.sin(q * 34) * 0.5 + 0.5
        throat = ease(2.35, 2.55, q) * ease(3.35, 3.0, k)
        head = mix(head, rgb('#e6e4e0'), throat * ease(0.35, 0.6, streak))
        c = mix(head, c, ease(3.35, 3.9, k + n + 0.4 * ease(1.4, 2.4, q)))
        # Broken white crescents over and under the eye, and a spot before it.
        d = np.hypot(x, y)
        ring = ease(0.40, 0.36, d) * ease(0.25, 0.40, np.abs(y) / np.maximum(d, 1e-6) - 0.25)
        ring = np.maximum(ring, ease(0.10, 0.05, np.hypot(x - 0.52, (y - 0.12) * 1.6)))
        return mix(c, rgb('#f2f0ec'), ring * ease(3, 2.5, k))

    def covert(self, kind, f, w, P):
        if kind == 'under':
            return mix(rgb('#b9552a'), rgb('#cc7547'), f)
        return mix(self.SLATE, rgb('#7b7b79'), 0.55 * ease(0.7, 1, f)) * (0.92 if kind == 'median' else 1)

    def paint(self, name, t, v):
        if name.startswith('under'):
            return under(name, t, v, rgb('#6f6a66'), rgb('#a4968b'))
        if name[0] == 'R':
            i = int(name[1:])
            c = mix(rgb('#2b2a2b'), rgb('#3a3939'), ease(0.2, -0.6, v))
            return mix(c, rgb('#efeeea'), ease(0.95, 0.965, t) * (1 if i >= 5 else 0) * ease(-0.5, 0.1, v))
        outer = ease(SH(name) + 0.03, SH(name) - 0.03, v)
        c = mix(rgb('#383534'), rgb('#5c5a58'), outer * 0.8 + 0.2 * (name[0] == 'S'))
        return mix(c, rgb('#8b8884'), 0.6 * ease(0.88, 1, np.abs(v)) * (v < 0))

    def bill_color(self, t, y, top):
        return mix(rgb('#dba227'), rgb('#3b2c14'), 0.85 * ease(0.82, 0.98, t))


class Kingfisher(Songbird):
    """Common kingfisher, Alcedo atthis, male."""
    name, label, latin = 'kingfisher', 'Common kingfisher', 'Alcedo atthis'
    size = 0.066
    perched = [(0.52, 0.45, 0.06, 0.055, 0.065), (0.45, 0.465, 0.125, 0.115, 0.125), (0.33, 0.47, 0.175, 0.185, 0.165), (0.19, 0.42, 0.190, 0.200, 0.18), (0.09, 0.30, 0.205, 0.185, 0.205),
               (0.02, 0.15, 0.230, 0.185, 0.235), (-0.06, -0.01, 0.235, 0.18, 0.245), (-0.15, -0.16, 0.195, 0.15, 0.205), (-0.25, -0.30, 0.125, 0.10, 0.13), (-0.33, -0.40, 0.06, 0.05, 0.06)]
    flying = [(0.70, 0.13, 0.06, 0.055, 0.065), (0.63, 0.14, 0.125, 0.115, 0.125), (0.49, 0.14, 0.172, 0.175, 0.165), (0.34, 0.11, 0.180, 0.175, 0.175), (0.20, 0.07, 0.190, 0.16, 0.19),
              (0.05, 0.03, 0.205, 0.155, 0.205), (-0.12, 0.01, 0.200, 0.15, 0.195), (-0.30, 0.00, 0.160, 0.12, 0.155), (-0.45, 0.00, 0.105, 0.08, 0.105), (-0.56, 0.00, 0.055, 0.045, 0.055)]
    eye = (1.45, 1.36, 0.048, 0.40, 1.02, 0.60, 0.92)
    bill, bill_drop, bill_up = 0.0385, 0.10, -0.01
    culmen = [(-0.15, 0.115), (0.05, 0.115), (0.5, 0.075), (0.85, 0.022), (1.0, -0.004)]
    tomium = [(-0.15, 0.0), (0.05, 0.0), (0.5, 0.002), (0.85, 0.0), (1.0, -0.006)]
    tomium_low = [(-0.15, -0.004), (0.05, -0.004), (0.5, -0.002), (0.85, -0.004), (0.98, -0.008)]
    gonys = [(-0.15, -0.105), (0.05, -0.105), (0.5, -0.078), (0.85, -0.03), (0.98, -0.010)]
    bill_wide = [(0, 0.115), (0.4, 0.075), (0.8, 0.03), (1.0, 0.006)]
    nostril = (0.05, 0.05, 0.02)
    chord, tail, tail_wide, tail_point = 0.078, 0.036, 0.20, 0.25
    fold_secondary, wing_deep, rectrices = 0.80, 0.40, 6
    primaries, secondaries = 10, 10
    halfspan = 0.115
    tail_coverts = (0.75, 0.62)
    tarsus, claw, perch, stand, boot, hunch = 0.009, 0.0045, 0.006, 0.035, 0.35, (0.70, 1.16)
    toe = (None, 0.0011, 0.0012)
    toes = [(3, 0.0145), (-20, 0.009), (14, 0.0135), (180, 0.008)]            # (its front toes are joined for much of their length)
    leg_color, claw_color = rgb('#d8421c'), (0.02, 0.012, 0.01)
    thigh, thigh_long = 0.07, 0.10
    ORANGE, TEAL, AZURE = rgb('#d9731f'), rgb('#0f7f80'), rgb('#19b8e6')
    thigh_color = rgb('#d9731f')
    gloss = dict(rough=0.45, spec=0.5)

    def coat_color(self, k, q, x, y, at):
        n = 0.08 * (at['one'] - 0.5)
        back = mix(rgb('#0c86b4'), self.AZURE, ease(0.75, 0.25, q) * ease(3.2, 5, k) + 0.6 * ease(1.0, 0.4, q) * ease(7, 8, k))
        c = mix(back, self.ORANGE, ease(1.50, 1.66, q + n))
        c = mix(c, rgb('#e9964a'), 0.5 * ease(2.5, 3.0, q) * ease(4, 6, k))
        # The crown and the stripe under the cheek: dark teal, every feather crossed near its tip with azure.
        f, w = at['f'], at['w']
        cap = mix(rgb('#084b58'), rgb('#3fc4cf'), ease(0.70, 0.76, f) * ease(0.96, 0.88, f) * 0.85)
        top = ease(0.20, 0.32, y - 0.10 * x + n) * ease(4.1, 3.7, k)
        nape = ease(1.32, 1.12, q + n) * ease(2.2, 2.6, k) * ease(4.2, 3.6, k)
        c = mix(c, cap, np.maximum(top, nape))
        stripe = ease(0.24, 0.16, np.abs(y + 0.62 + 0.20 * (x - 0.4))) * ease(0.75, 0.55, x) * ease(4.0, 3.6, k)
        c = mix(c, cap, stripe)
        # The cheek: orange before and behind the eye, then white on the side of the neck; a white throat.
        cheek = ease(0.36, 0.26, np.abs(y + 0.10 - 0.05 * x)) * (k < 4)
        c = mix(c, self.ORANGE, cheek * ease(-1.05, -0.9, x))
        c = mix(c, rgb('#f6f1e6'), cheek * ease(-0.95, -1.1, x) * ease(-1.95, -1.75, x))
        c = mix(c, rgb('#f6f1e6'), ease(2.35, 2.55, q + n) * ease(3.35, 2.95, k))
        c = mix(c, BLACK, ease(0.12, 0.05, np.abs(y - 0.02)) * ease(0.25, 0.4, x) * ease(1.1, 0.9, x))
        return c

    def covert(self, kind, f, w, P):
        if kind == 'under':
            return mix(rgb('#d9843c'), rgb('#e6a467'), f)
        c = mix(self.TEAL, rgb('#0d8f96'), f)
        if kind == 'scapular':
            return mix(rgb('#0e8a95'), rgb('#12a0ab'), f)
        spot = ease(0.80, 0.90, f) * ease(0.35, 0.0, np.abs(w)) * 0.75
        return mix(c, rgb('#58d8e6'), spot)

    def paint(self, name, t, v):
        if name.startswith('under'):
            return under(name, t, v, rgb('#5f544c'), rgb('#b98a63')) if name != 'under tail' else np.ones(t.shape + (3,)) * rgb('#3f4a55')
        if name[0] == 'R':
            return mix(rgb('#0f5d9c'), rgb('#1572b8'), ease(0.4, -0.5, v))
        outer = ease(SH(name) + 0.05, SH(name) - 0.05, v)
        c = mix(rgb('#23262b'), mix(rgb('#0f8088'), rgb('#0d6470'), ease(0.5, 1, t)), np.clip(outer + 0.35 * (name[0] == 'S') + 0.5 * (name == 'greater'), 0, 1))
        return mix(c, rgb('#55d0dd'), 0.9 * ease(0.86, 0.94, t) * ease(0.5, 0.1, np.abs(v + 0.1))) if name == 'greater' else c

    def bill_color(self, t, y, top):
        return mix((0.012, 0.011, 0.012), (0.10, 0.028, 0.012), 0.0 if top else 0.45 * ease(0.35, 0.0, t))


class Hummingbird(Songbird):
    """Ruby-throated hummingbird, Archilochus colubris, male."""
    name, label, latin = 'hummingbird', 'Ruby-throated hummingbird', 'Archilochus colubris'
    size = 0.0345
    perched = [(0.42, 0.56, 0.035, 0.035, 0.035), (0.37, 0.565, 0.085, 0.080, 0.085), (0.27, 0.575, 0.130, 0.130, 0.120), (0.16, 0.54, 0.140, 0.140, 0.135), (0.075, 0.42, 0.145, 0.125, 0.150),
               (0.02, 0.24, 0.175, 0.140, 0.185), (-0.04, 0.05, 0.180, 0.140, 0.190), (-0.11, -0.14, 0.145, 0.115, 0.155), (-0.18, -0.31, 0.090, 0.070, 0.090), (-0.24, -0.43, 0.045, 0.040, 0.045)]
    flying = [(0.47, 0.50, 0.035, 0.035, 0.035), (0.42, 0.505, 0.085, 0.080, 0.085), (0.32, 0.51, 0.130, 0.130, 0.120), (0.21, 0.475, 0.138, 0.138, 0.133), (0.12, 0.37, 0.140, 0.120, 0.145),
              (0.04, 0.21, 0.165, 0.135, 0.175), (-0.05, 0.04, 0.165, 0.130, 0.175), (-0.15, -0.13, 0.135, 0.105, 0.140), (-0.25, -0.28, 0.085, 0.065, 0.085), (-0.33, -0.38, 0.045, 0.040, 0.045)]
    eye = (1.55, 1.40, 0.047, 0.30, 1.02, 0.55, 0.95)
    bill, bill_drop = 0.0185, 0.04
    culmen = [(-0.12, 0.040), (0.08, 0.040), (0.4, 0.030), (0.8, 0.018), (1.0, 0.002)]
    tomium = [(-0.12, 0.0), (0.08, 0.0), (0.4, 0.002), (0.8, 0.0), (1.0, -0.003)]
    tomium_low = [(-0.12, -0.002), (0.08, -0.002), (0.4, 0.0), (0.8, -0.002), (0.98, -0.004)]
    gonys = [(-0.12, -0.036), (0.08, -0.036), (0.4, -0.024), (0.8, -0.016), (0.98, -0.006)]
    bill_wide = [(0, 0.052), (0.3, 0.030), (0.8, 0.018), (1.0, 0.005)]
    nostril = None
    chord, tail, tail_wide, tail_point, rectrices = 0.0385, 0.0225, 0.20, 0.35, 5
    tail_shape = staticmethod(lambda j: 0.80 + 0.20 * j ** 0.8)
    tail_spread = dict(perched=0.14, flying=0.30)
    tail_coverts = (0.42, 0.50)
    primaries, secondaries, primary_wide, secondary_wide = 10, 6, 0.13, 0.12
    primary_shape = staticmethod(lambda p: 0.52 + 0.48 * p ** 0.85)
    fold_secondary, wing_deep, wrist, taper = 0.42, 0.30, (4.5, 1.75, 1.20), 0.30
    greater_wide, scapulars = 0.09, 3
    halfspan = 0.0475
    plan = ((0.0, 0.0), (0.07, -0.06), (0.15, 0.04), (0.33, 0.035))
    fan = (0, 18, 82)
    spread_primary = staticmethod(lambda p: 0.35 + 0.33 * p ** 0.9)
    spread_secondary = staticmethod(lambda p: 0.33 - 0.06 * p)
    primary_spread_wide, secondary_spread_wide, primary_point = 0.095, 0.10, 0.5
    shoulder, rise, arch, sweep, covert_share, covert_rows = (4.7, 0.35), 0.10, 0.05, 0.13, (0.24, 0.40), 5
    leg, stand, foot, hunch = (7.1, 2.55, 0.08), 0.03, 0.02, (0.74, 1.14)
    tarsus, claw, perch, boot = 0.0042, 0.0017, 0.0016, 0.35
    toe = (None, 0.00036, 0.00038)
    toes = [(0, 0.0048), (-24, 0.0040), (24, 0.0042), (180, 0.0038)]
    thigh, thigh_long = 0.030, 0
    leg_color, claw_color, thigh_color = (0.012, 0.010, 0.010), (0.008, 0.007, 0.007), rgb('#c9c6bd')
    GREEN = rgb('#2f7d3a')
    feather = [(0, 0.05), (1, 0.065), (2, 0.085), (3, 0.10), (4, 0.115), (5, 0.14), (6, 0.16), (7, 0.17), (8, 0.18), (9, 0.16)]
    gloss = dict(rough=0.36, metal=0.30, spec=0.6)

    def coat_color(self, k, q, x, y, at):
        n = 0.08 * (at['one'] - 0.5)
        shine = 0.55 + 0.75 * at['one']
        green = mix(rgb('#1d5226'), rgb('#4f7a2c'), 0.6 * ease(0.55, 1, at['f'])) * shine[..., None]
        pale = mix(rgb('#b4b1a8'), rgb('#6f7168'), ease(4.6, 5.8, k) * 0.9)
        side = ease(2.25, 1.75, q + n)
        c = mix(pale, mix(green, rgb('#8a8f78'), 0.35 * ease(1.7, 2.2, q)), side * 0.9)
        # The gorget: ruby, under a black chin and cheek, over a white collar.
        ruby = mix(rgb('#a30f1c'), rgb('#f0301c'), at['one'] * 0.9) * (0.75 + 0.5 * ease(0.4, 0.9, at['f']))[..., None]
        gorget = ease(1.50, 1.68, q + n) * ease(4.35, 4.15, k + n) * ease(0.02, -0.14, y + 0.0 * x)
        c = mix(c, rgb('#f1efe8'), ease(1.45, 1.75, q) * ease(3.9, 4.1, k) * ease(5.2, 4.7, k))
        c = mix(c, ruby, gorget)
        black = np.maximum(ease(1.0, 0.8, np.hypot((x - 0.45) / 0.75, (y + 0.30) / 0.36)), ease(-0.52, -0.40, y) * ease(0.06, -0.08, y) * ease(-1.1, -0.7, x) * (k < 3.2))
        return mix(c, (0.008, 0.012, 0.010), black * ease(3.2, 2.6, k))

    def covert(self, kind, f, w, P):
        if kind == 'under':
            return mix(rgb('#6d7566'), rgb('#8f9484'), f)
        return mix(rgb('#2f7434'), rgb('#6a9238'), 0.7 * ease(0.5, 1, f))

    def paint(self, name, t, v):
        if name.startswith('under'):
            return under(name, t, v, rgb('#4d474a'), rgb('#6d666a'))
        if name[0] == 'R':
            return np.ones(t.shape + (3,)) * (rgb('#2f7434') if name == 'R1' else rgb('#25222a'))
        if name in ('greater', 'primary covert'):
            return mix(rgb('#3a5a38'), rgb('#5f7f3c'), t)
        return mix(rgb('#39343a'), rgb('#4d464e'), 0.6 * ease(0, 1, np.abs(v)))

    def bill_color(self, t, y, top):
        return np.ones((len(t), 1)) * np.array([0.010, 0.010, 0.011])


class Macaw(Songbird):
    """Scarlet macaw, Ara macao."""
    name, label, latin = 'macaw', 'Scarlet macaw', 'Ara macao'
    size = 0.300
    perched = [(0.30, 0.55, 0.075, 0.075, 0.095), (0.27, 0.57, 0.100, 0.100, 0.130), (0.17, 0.585, 0.122, 0.130, 0.150), (0.045, 0.53, 0.132, 0.140, 0.150), (-0.02, 0.38, 0.150, 0.135, 0.165),
               (-0.06, 0.19, 0.190, 0.150, 0.200), (-0.11, -0.01, 0.195, 0.150, 0.205), (-0.17, -0.21, 0.155, 0.120, 0.165), (-0.23, -0.38, 0.095, 0.080, 0.100), (-0.28, -0.52, 0.050, 0.045, 0.050)]
    flying = [(0.62, 0.11, 0.075, 0.075, 0.095), (0.59, 0.125, 0.100, 0.100, 0.130), (0.49, 0.135, 0.122, 0.128, 0.150), (0.35, 0.115, 0.130, 0.130, 0.145), (0.20, 0.07, 0.145, 0.125, 0.150),
              (0.03, 0.03, 0.172, 0.135, 0.175), (-0.17, 0.01, 0.170, 0.130, 0.170), (-0.37, 0.00, 0.135, 0.100, 0.135), (-0.54, 0.00, 0.085, 0.070, 0.085), (-0.67, 0.00, 0.045, 0.040, 0.045)]
    eye = (1.75, 1.35, 0.0215, 0.12, 1.0, 0.52, 0.95)
    iris = staticmethod(lambda x: mix(rgb('#d8cf8a'), rgb('#efe9b4'), x))
    pupil = 0.44
    lid, lid_wide = rgb('#cfa9a0'), 0.11
    coat = (0.35, 9.3)
    feather = [(0, 0.028), (1, 0.034), (2, 0.050), (3, 0.080), (4, 0.115), (5, 0.150), (6, 0.170), (7, 0.180), (8, 0.180), (9, 0.150)]
    bill, bill_up, bill_drop = 0.062, 0.018, 0.30
    # Its upper bill hangs over the lower in a deep hook.
    culmen = [(-0.18, 0.40), (0.12, 0.44), (0.52, 0.30), (0.80, -0.08), (0.86, -0.52), (0.80, -0.80)]
    tomium = [(-0.18, -0.16), (0.08, -0.14), (0.30, -0.10), (0.50, -0.22), (0.64, -0.52), (0.79, -0.80)]
    bill_wide = [(0, 0.30), (0.25, 0.29), (0.6, 0.19), (0.85, 0.08), (1.0, 0.008)]
    tomium_low = [(-0.18, -0.20), (0.0, -0.18), (0.20, -0.15), (0.36, -0.22), (0.50, -0.30)]
    gonys = [(-0.18, -0.52), (-0.02, -0.62), (0.16, -0.66), (0.36, -0.52), (0.50, -0.33)]
    nostril, nostril_out = (-0.02, 0.30, 0.035), 0.55
    chord, tail, tail_wide, tail_point, tail_sweep = 0.390, 0.470, 0.075, 0.42, 0.0
    tail_shape = staticmethod(lambda j: 1 - 0.68 * j ** 0.75)
    tail_spread = dict(perched=0.05, flying=0.16)
    tail_angle = dict(perched=0.02, flying=0.0)
    tail_coverts = (0.24, 0.20)
    primaries, secondaries, primary_wide, secondary_wide = 10, 10, 0.12, 0.15
    fold_secondary, wing_deep, wrist, taper, greater_wide = 0.62, 0.34, (4.3, 1.85, 1.35), 0.42, 0.10
    halfspan = 0.500
    fan = (0, 14, 70)
    hunch = (0.78, 1.14)
    leg, stand, foot, tarsus, perch, boot, lean = (7.2, 2.6, 0.10), 0.05, -0.02, 0.040, 0.019, 0.30, 0.3
    toe = (None, 0.0056, 0.0066)
    toes = [(-14, 0.058), (16, 0.044), (166, 0.052), (-166, 0.036)]           # two forward, two back
    claw = 0.022
    leg_color, claw_color, thigh_color = rgb('#5b534f'), (0.015, 0.013, 0.013), rgb('#c01a14')
    thigh, thigh_long = 0.070, 0.11
    RED, YELLOW, BLUE = rgb('#b9120d'), rgb('#f3b713'), rgb('#1a5cb8')

    def bare_face(self, x, y):
        return ease(1.0, 0.94, np.hypot((x - 0.30) / 0.98, (y + 0.22 + 0.10 * x) / 0.60))

    def coat_color(self, k, q, x, y, at):
        c = mix(self.RED, rgb('#cc2516'), 0.4 * ease(0.5, 1, at['f']))
        c = mix(c, rgb('#5fb4e6'), ease(6.9, 7.5, k) * ease(1.75, 1.4, q))
        c = mix(c, rgb('#5fb4e6'), 0.9 * ease(8.4, 8.9, k) * ease(1.6, 1.9, q))
        face = self.bare_face(x, y) * (k < 3.3)
        skin = rgb('#ecdcd2')
        return mix(c, skin, face)

    def keep(self, bird, k, q):
        L = bird.loft
        x, y = bird.local(L.at(L.s_of(k), np.abs((q + np.pi) % (2 * np.pi) - np.pi)))
        return ~((self.bare_face(x, y) > 0.35) & (k < 3.3))

    def covert(self, kind, f, w, P):
        if kind == 'under':
            return mix(self.RED, rgb('#e0452c'), f)
        if kind == 'scapular':
            return mix(self.RED, rgb('#cc2516'), 0.4 * f)
        if kind == 'median':
            return mix(self.YELLOW, rgb('#3f8f3a'), 0.85 * ease(0.84, 0.95, f))
        if kind == 'primary':
            return mix(self.BLUE, rgb('#2f74c8'), 0.5 * f)
        return self.RED * (0.9 + 0.2 * f[..., None])

    def paint(self, name, t, v):
        if name.startswith('under'):
            if name == 'under tail':
                return mix(rgb('#a8231a'), rgb('#c8402c'), t)
            return under(name, t, v, rgb('#8c2a1e'), rgb('#b8502f'))
        if name[0] == 'R':
            i = int(name[1:])
            blue = ease(1.0 - 0.10 * (i - 1) - 0.02, 1.08 - 0.10 * (i - 1), t + 0.05 * np.abs(v)) if i > 1 else 0 * t
            return mix(mix(rgb('#b3160f'), rgb('#cf2314'), t), rgb('#2c7cc9'), blue)
        if name == 'greater':
            return mix(self.YELLOW, rgb('#2f9148'), ease(0.80, 0.93, t))
        blue = mix(self.BLUE, rgb('#1d3f94'), ease(0.1, 0.8, v))
        return mix(blue, rgb('#0f2350'), 0.5 * ease(0.8, 1, t))

    def bill_color(self, t, y, top):
        if not top:
            return np.ones((len(t), 1)) * np.array([0.012, 0.011, 0.012])
        ivory = mix(rgb('#e9dcc0'), rgb('#d5bf98'), t)
        dark = np.maximum(ease(0.90, 1.0, t), ease(0.24, 0.10, t) * ease(0.40, 0.12, y) + ease(0.50, 0.25, t) * ease(0.10, 0.02, y))
        return mix(ivory, (0.014, 0.012, 0.012), np.clip(dark, 0, 1))

    def extras(self, bird):
        """The faint lines of tiny red feathers across its bare face (it is the red-and-green macaw whose are bold)."""
        r, h, L = bird.rng, bird.head, bird.loft
        for line in range(1, 5):
            y0 = 0.10 - 0.125 * line + (0.10 if line < 1 else 0)
            xs = np.linspace(-0.45, 0.95 - 0.05 * line, 26)
            ys = y0 - 0.10 * xs - 0.10 * (xs - 0.2) ** 2
            keep = (self.bare_face(xs, ys) > 0.6) & (np.hypot(xs, ys) > 0.26)
            if keep.sum() < 3:
                continue
            xs, ys = xs[keep], ys[keep]
            p = bird.eye * [0, 1, 1] + (xs[:, None] * h['fwd'] + ys[:, None] * h['up']) * h['r']
            # Out to the skin.
            q = np.linspace(0.3, 2.9, 160); s = np.linspace(0, L.s_of(3.4), 160)
            S, Q = np.meshgrid(s, q, indexing='ij')
            g = L.at(S, Q)
            i = ((g[None, ..., 1:] - p[:, None, None, 1:]) ** 2).sum(-1).reshape(len(p), -1).argmin(1)
            s_, q_ = S.reshape(-1)[i], Q.reshape(-1)[i]
            for side in (1, -1):
                bird.lay(s_, side * q_, np.full(len(p), 0.012 * bird.unit), 0.02, color=lambda f, w, n: np.ones((n, len(f), 3, 3)) * mix(self.RED, rgb('#ecdcd2'), 0.45), wide=0.20, bone='head')


class BarnOwl(Songbird):
    """Barn owl, Tyto alba."""
    name, label, latin = 'barn owl', 'Barn owl', 'Tyto alba'
    size = 0.205
    # Its face is a shallow dish: the first stations open out almost flat, and its rim is the third.
    perched = [(0.295, 0.50, 0.020, 0.020, 0.028), (0.285, 0.515, 0.095, 0.100, 0.115), (0.270, 0.525, 0.170, 0.165, 0.185), (0.215, 0.53, 0.200, 0.190, 0.205), (0.09, 0.53, 0.188, 0.185, 0.175),
               (-0.005, 0.40, 0.180, 0.150, 0.180), (-0.03, 0.20, 0.200, 0.155, 0.205), (-0.06, 0.00, 0.195, 0.150, 0.200), (-0.11, -0.20, 0.150, 0.115, 0.155), (-0.17, -0.37, 0.090, 0.070, 0.090), (-0.21, -0.49, 0.050, 0.045, 0.050)]
    flying = [(0.625, 0.02, 0.020, 0.020, 0.028), (0.615, 0.035, 0.095, 0.100, 0.115), (0.595, 0.045, 0.170, 0.165, 0.185), (0.535, 0.055, 0.198, 0.185, 0.200), (0.41, 0.06, 0.185, 0.165, 0.180),
              (0.24, 0.045, 0.170, 0.135, 0.170), (0.05, 0.03, 0.180, 0.135, 0.180), (-0.15, 0.015, 0.172, 0.130, 0.172), (-0.34, 0.00, 0.130, 0.100, 0.130), (-0.50, 0.00, 0.080, 0.065, 0.080), (-0.62, 0.00, 0.048, 0.042, 0.048)]
    neck = 5
    eye = (1.12, 1.16, 0.036, 2.6, 1.0, 0.45, 0.80)
    pupil = 0.80
    disc = 2.3
    iris = staticmethod(lambda x: np.asarray(x)[..., None] * 0 + np.array([0.010, 0.006, 0.004]))
    lid, lid_wide = (0.12, 0.060, 0.045), 0.11
    coat = (0.10, 10.3)
    feather = [(0, 0.055), (1, 0.085), (2, 0.080), (3, 0.085), (4, 0.12), (5, 0.15), (6, 0.18), (7, 0.20), (8, 0.21), (9, 0.20), (10, 0.17)]
    lift = [(0, 0.01), (1.8, 0.015), (2.4, 0.13), (3, 0.05), (10, 0.03)]
    bill, bill_up, bill_drop = 0.023, 0.0, 1.05
    culmen = [(-0.30, 0.22), (0.15, 0.30), (0.55, 0.24), (0.85, 0.02), (0.95, -0.28)]
    tomium = [(-0.30, -0.05), (0.15, -0.04), (0.50, -0.04), (0.78, -0.14), (0.93, -0.29)]
    tomium_low = [(-0.30, -0.06), (0.15, -0.05), (0.40, -0.05), (0.60, -0.08), (0.72, -0.13)]
    gonys = [(-0.30, -0.22), (0.15, -0.24), (0.40, -0.22), (0.60, -0.18), (0.72, -0.14)]
    bill_wide = [(0, 0.18), (0.4, 0.15), (0.8, 0.07), (1.0, 0.012)]
    nostril = None
    chord, tail, tail_wide, tail_point = 0.285, 0.115, 0.26, 0.16
    tail_spread = dict(perched=0.10, flying=0.38)
    tail_angle = dict(perched=0.0, flying=0.0)
    tail_coverts = (0.42, 0.55)
    primaries, secondaries, primary_wide, secondary_wide = 10, 10, 0.15, 0.17
    primary_shape = staticmethod(lambda p: 0.72 + 0.28 * min(1, p * 1.25) ** 0.8)
    fold_secondary, wing_deep, wrist, taper, greater_wide = 0.70, 0.40, (5.35, 1.90, 1.30), 0.40, 0.115
    halfspan = 0.440
    plan = ((0.0, 0.0), (0.17, -0.12), (0.42, 0.06), (0.60, 0.03))
    fan = (0, 12, 66)
    primary_spread_wide, secondary_spread_wide = 0.105, 0.125
    spread_primary = staticmethod(lambda p: 0.425 + 0.030 * math.sin(math.pi * min(1, p * 0.72)))
    shoulder = (5.8, 0.45)
    hunch = (0.74, 1.20)
    leg, stand, foot, tarsus, perch, boot, lean = (8.0, 2.65, 0.10), 0.12, 0.03, 0.062, 0.017, 0.80, 0.25
    toe = (None, 0.0034, 0.0038)
    toes = [(0, 0.036), (-28, 0.030), (30, 0.030), (180, 0.021)]
    claw, legs_flying = 0.018, (8.8, 0.08)
    leg_color, claw_color, thigh_color = rgb('#b9a294'), (0.020, 0.016, 0.014), rgb('#f3ece0')
    thigh, thigh_long = 0.075, 0.10
    GOLD, ASH = rgb('#c08a45'), rgb('#77757a')
    # The outline of its face, a heart: down its left half from the notch over the bill to the chin, in half widths of the head.
    HEART = [(0.0, 0.55), (0.20, 0.73), (0.48, 0.80), (0.76, 0.61), (0.90, 0.20), (0.80, -0.28), (0.54, -0.66), (0.24, -0.93), (0.0, -1.02)]
    EYE = (0.40, 0.13)

    def seat(self, bird):
        """Its face is a dish of its own, set on the front of the head; its eyes are in that."""
        L, u = bird.loft, bird.unit
        C, T, U, r = L.frame(L.s_of(3.0))
        a = 0.10
        fwd, up = unit(-T * [0, 1, 1]), U
        fwd, up = unit(fwd * math.cos(a) - up * math.sin(a)), unit(up * math.cos(a) + fwd * math.sin(a))
        bird.dish = dict(at=C + fwd * 0.130 * u, fwd=fwd, up=up, r=0.200 * u)
        bird.eye = self.dished(bird, np.array(self.EYE[0]), np.array(self.EYE[1])) + fwd * 0.006 * u
        bird.head.update(fwd=fwd, up=up, r=0.200 * u, look=unit(np.array([0.42, 0, 0]) + fwd))
        bird.snout = float((self.dished(bird, np.array(0.0), np.array(-0.22)) - L.frame(0.0)[0]) @ fwd) - 0.018 * u

    def dished(self, bird, x, y, out=0.0):
        """The face's surface, at places across and up it."""
        d = bird.dish
        x, y = np.asarray(x, float), np.asarray(y, float)
        z = (-0.42 * np.abs(x / 0.88) ** 2.4 - 0.42 * np.minimum(y + 0.25, 0) ** 2 - 0.75 * np.maximum(y - 0.35, 0) ** 2
             + 0.10 * np.clip(np.hypot(x, y), 0, 1.1) ** 5 - 0.10 * np.exp(-((np.abs(x) - 0.40) ** 2 + (y - 0.10) ** 2) / 0.05)
             + 0.17 * np.exp(-(x / 0.12) ** 2) * ease(0.62, 0.30, y) * ease(-0.45, -0.15, y))
        return d['at'] + (x * d['r'])[..., None] * [1.0, 0, 0] + (y * d['r'])[..., None] * d['up'] + ((z + out) * d['r'])[..., None] * d['fwd']

    def brow(self, bird, a, t, out=0.0):
        """Its forehead: from the upper edge of the face (`a` as in `heart`, but less than 0 on the right) at `t` 0, up between the heart's lobes and back to the crown at 1."""
        d, L = bird.dish, bird.loft
        a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float))
        p = self.heart(np.abs(a).ravel())[0].reshape(a.shape + (2,)) * 1.02
        side = np.where(a < 0, -1.0, 1.0)
        start = self.dished(bird, p[..., 0] * side, p[..., 1], -0.05)
        q = side * np.interp(np.abs(a), [0, 0.12, 0.25, 0.375, 0.5, 0.625, 0.75], [0, 0.22, 0.55, 0.95, 1.4, 1.85, 2.2])
        end, near = (L.at(np.full(a.shape, L.s_of(k)), q, g * bird.unit) for k, g in ((3.35, 0.004), (2.55, 0.022)))
        height = np.sum((end - start) * d['up'], -1, keepdims=True)
        rise = start + d['up'] * np.maximum(height, 0) * 0.75 - d['fwd'] * 0.03 * d['r']
        t = t[..., None]
        v = start * (1 - t) ** 3 + rise * 3 * t * (1 - t) ** 2 + near * 3 * t ** 2 * (1 - t) + end * t ** 3
        way = unit(v - d['at'] + d['fwd'] * 0.9 * d['r'])
        return v + way * (np.asarray(out) * d['r'])[..., None], way

    def heart(self, a):
        """The outline at `a`, from 0 at the notch by 1 at the chin and round to 2; and which way is out from it."""
        a = np.asarray(a, float) % 2
        s, t = np.where(a > 1, -1, 1), np.where(a > 1, 2 - a, a) * (len(self.HEART) - 1)
        p = catmull(self.HEART, t)
        d = unit(catmull(self.HEART, np.minimum(t + 0.03, len(self.HEART) - 1)) - catmull(self.HEART, np.maximum(t - 0.03, 0)))
        m = np.stack([s, np.ones(len(a))], -1)
        return p * m, np.stack([-d[:, 1], d[:, 0]], -1) * m

    def within(self, x, y):
        """How far out in the heart places are: 0 in the middle, 1 at its outline."""
        p = self.heart(np.linspace(0, 1, 90))[0]
        c = np.array([0, -0.05])
        ang, far = np.arctan2(p[:, 0], p[:, 1] - c[1]), np.hypot(p[:, 0], p[:, 1] - c[1])
        i = np.argsort(ang)
        return np.hypot(x, y - c[1]) / np.interp(np.arctan2(np.abs(x), y - c[1]), ang[i], far[i])

    def keep(self, bird, k, q):
        L, d = bird.loft, bird.dish
        p = L.at(L.s_of(k), q) - d['at']
        face = (k < 4.2) & (p @ d['fwd'] > -0.75 * d['r']) & (self.within(p[:, 0] / d['r'], p @ d['up'] / d['r']) < 1.02)
        # (Nor are there any under the feathers of its forehead.)
        return ~(face | ((k < 2.9) & (np.abs((np.asarray(q) + np.pi) % (2 * np.pi) - np.pi) < 1.9)))

    def back(self, one, f, w, seed=0.0):
        """Its back: gold, clouded with fine gray, and a black and white spot at each feather's end."""
        c = mix(self.GOLD, self.ASH, 0.85 * ease(0.30, 0.65, one) * ease(0.15, 0.8, f) + 0.10)
        mid = ease(0.35, 0.0, np.abs(w)) * (one > 0.50)
        c = mix(c, rgb('#1e1a18'), 0.95 * np.exp(-((f - 0.78) / 0.10) ** 2) * mid)
        return mix(c, rgb('#f0ebe2'), 0.95 * ease(0.88, 0.97, f) * mid)

    def coat_color(self, k, q, x, y, at):
        f, w, one = at['f'], at['w'], at['one']
        n = 0.08 * (one - 0.5)
        front = mix(rgb('#ece7dd'), rgb('#dcbd8c'), 0.65 * ease(2.5, 1.8, q) * ease(4.6, 6, k))
        c = mix(self.back(one, f, w), front, ease(1.62, 1.85, q + n))
        # Behind the rim of its face the head is tawny at the sides, white under the chin.
        return mix(c, mix(rgb('#b9783a'), rgb('#e6dac6'), ease(1.9, 2.5, q)), ease(3.9, 3.3, k) * ease(0.7, 1.2, q))

    def covert(self, kind, f, w, P):
        if kind == 'under':
            return np.ones(f.shape + (3,)) * rgb('#f7f3ea')
        one = np.random.default_rng(int(abs(P[0].sum()) * 1e4) % 9999).random(f.shape[0]).reshape(-1, *[1] * (f.ndim - 1)) * np.ones(f.shape)
        return self.back(one, f, w)

    def paint(self, name, t, v):
        if name.startswith('under'):
            c = np.ones(t.shape + (3,)) * rgb('#f1ece2')
            return mix(c, rgb('#a39a90'), 0.45 * bars(t, 6, 0.25) * ease(0.4, 0.6, t))
        y = smooth_noise(t.shape, (90, 18), 77)
        c = mix(rgb('#d9a55c'), rgb('#ecd2a4'), ease(-0.1, 0.8, v))
        c = mix(c, self.ASH, 0.55 * ease(0.45, 0.75, y) * ease(0.3, 0.9, t))
        c = mix(c, rgb('#6f6258'), 0.75 * bars(t - 0.03 * v ** 2, 5.5, 0.26) * ease(0.15, 0.3, t))
        return mix(c, rgb('#f6f1e8'), 0.8 * ease(0.955, 0.985, t) * ease(0.6, 0.2, np.abs(v)))

    def bill_color(self, t, y, top):
        return mix(rgb('#e8d3bd'), rgb('#cdb096'), t)

    def extras(self, bird):
        """Its face: a dish of fine feathers that part from the eyes and the bill, and the ruff of small stiff ones round it."""
        r, d = bird.rng, bird.dish
        front, t = d['fwd'], np.linspace(0, 1, 5)
        white, rust = rgb('#ebe5da'), rgb('#7a3f1d')

        def tint(x, y):
            x = np.abs(x)
            corner = np.exp(-(((x - 0.24) / 0.10) ** 2 + ((y + 0.02 - 0.5 * (x - 0.24)) / 0.11) ** 2))
            return mix(white, rust, 0.80 * corner + 0.30 * np.exp(-(np.hypot(x - 0.40, y - 0.13) / 0.24) ** 2))

        def normal(x, y, e=0.02):
            return unit(np.cross(self.dished(bird, x + e, y) - self.dished(bird, x - e, y), self.dished(bird, x, y + e) - self.dished(bird, x, y - e)))
        # Under them, the dish itself, turned back at its edge.
        a, g = np.meshgrid(np.linspace(0, 2, 97), np.r_[np.linspace(0, 1, 26), 1.05], indexing='ij')
        p = self.heart(a.ravel())[0].reshape(97, 27, 2) * g[..., None] + np.array([0, -0.05]) * (1 - g[..., None])
        v = self.dished(bird, p[..., 0], p[..., 1], np.where(g > 1, -0.30, -0.015))
        bird.add('bare', v, grid_faces(97, 27), np.broadcast_to(front, v.shape), None, (tint(p[..., 0], p[..., 1]) * 0.9).reshape(-1, 3), 'head')
        # The dish's feathers.
        m = 2400
        x, y = r.uniform(0, 0.95, m), r.uniform(-1.05, 0.88, m)
        rim, off = self.within(x, y), np.hypot(x - self.EYE[0], y - self.EYE[1])
        ok = (rim < 0.97) & (off > 0.17)
        x, y, rim, off = x[ok], y[ok], rim[ok], off[ok]
        n = len(x)
        way = np.stack([x - self.EYE[0], y - self.EYE[1]], -1) / off[:, None] * ease(0.75, 0.15, off)[:, None] + np.stack([x, y + 0.05], -1) / np.hypot(x, y + 0.05)[:, None]
        way = unit(way + r.normal(0, 0.10, way.shape))
        long = np.minimum(r.uniform(0.15, 0.24, n), 0.10 + 0.5 * (1.04 - rim))
        X, Y = x[:, None] + way[:, :1] * long[:, None] * t, y[:, None] + way[:, 1:] * long[:, None] * t
        path = self.dished(bird, X, Y, 0.004 + 0.022 * t[None] ** 1.5 + r.uniform(0, 0.012, n)[:, None])
        face = unit(normal(X, Y) * 0.4 + front * 0.8)
        for side in (1, -1):
            s = np.array([side, 1, 1])
            bird.tufts(path[:, 0] * s, unit(path[:, -1] - path[:, 0]) * s, face[:, 0] * s, long * d['r'], tint(X, Y).mean(1), bone='head', wide=0.34, path=path * s, face=face * s)
        # The ridge between the eyes, falling over the bill.
        m = 120
        y, x = r.uniform(-0.16, 0.62, m), r.normal(0, 0.040, m)
        path = self.dished(bird, x[:, None] * np.ones(5), y[:, None] - 0.20 * t[None], 0.010 + 0.03 * t[None] + r.uniform(0, 0.02, m)[:, None])
        face = unit(np.broadcast_to(front, path.shape) + np.sign(x)[:, None, None] * np.array([0.5, 0, 0]))
        bird.tufts(path[:, 0], unit(path[:, -1] - path[:, 0]), face[:, 0], np.full(m, 0.20 * d['r']), mix(white, rgb('#b98a5c'), 0.6 * ease(0.42, 0.62, y)), bone='head', wide=0.30, path=path, face=face)
        # The ruff: rows of short feathers round the heart, standing forward, gold and then brown, and the dish's own white edge.
        for row, (at, lift, dark, m) in enumerate(((1.10, -0.13, 0.15, 150), (1.055, -0.05, 0.35, 170), (1.045, 0.050, 0.85, 200), (0.955, 0.010, None, 190))):
            p, o = self.heart((np.arange(m) + 0.5 * (row % 2)) / m * 2 + r.normal(0, 0.002, m))
            p = p * at + np.array([0, -0.05]) * (1 - at)
            l = 0.13 * r.uniform(0.85, 1.15, m)
            path = self.dished(bird, p[:, :1] + o[:, :1] * l[:, None] * (t - 0.35), p[:, 1:] + o[:, 1:] * l[:, None] * (t - 0.35), lift + 0.030 - (0.42 if dark else 0.0) * l[:, None] * t ** 2)
            out = o[:, :1] * np.array([1.0, 0, 0]) + o[:, 1:] * d['up']
            face = unit(np.broadcast_to(front, path.shape) + out[:, None] * (0.25 + 0.5 * t)[None, :, None])
            c = np.tile(white, (m, 1))
            if dark:
                c = mix(mix(rgb('#c98f4a'), rgb('#4a2814'), dark * r.uniform(0.6, 1.0, m)), white, (0.0 if row == 2 else 0.35) * ease(-0.2, -0.9, p[:, 1]))
            bird.tufts(path[:, 0], unit(path[:, -1] - path[:, 0]), face[:, 0], l * d['r'], c, bone='head', wide=0.62, path=path, face=face, tip=rgb('#3d2010') if row == 2 else None)
        # Its forehead, which fills the space between the heart's lobes and goes back over the crown.
        a, g = np.meshgrid(np.linspace(-0.75, 0.75, 61), np.linspace(0, 1, 14), indexing='ij')
        v, way = self.brow(bird, a, g, np.full(a.shape, -0.01))
        bird.add('bare', v, grid_faces(61, 14), way, None, np.broadcast_to(self.GOLD * 0.8, v.shape).reshape(-1, 3), 'head')
        m = 1000
        a, g = r.uniform(-0.74, 0.74, m), r.uniform(-0.02, 0.92, m)
        path, face = self.brow(bird, a[:, None] * np.ones(5), np.clip(g[:, None] + 0.20 * t, 0, 1.1), 0.004 + (0.05 * t[None] + r.uniform(0, 0.012, m)[:, None]) * ease(1.1, 0.6, g)[:, None])
        c = mix(mix(rgb('#b9783a'), self.GOLD, ease(0.0, 0.35, g) * ease(0.6, 0.3, np.abs(a))), self.ASH, 0.75 * ease(0.35, 0.8, g) * ease(0.55, 0.35, np.abs(a)) * (r.random(m) < 0.45))
        c = mix(c, rgb('#e6dac6'), ease(0.60, 0.74, np.abs(a)))
        bird.tufts(path[:, 0], unit(path[:, -1] - path[:, 0]), face[:, 0], np.full(m, 0.17 * d['r']), c, bone='head', wide=0.62, path=path, face=face)
        # The small dark spots on its breast and flanks.
        m = 120
        L = bird.loft
        s, q = L.s_of(r.uniform(5.6, 8.8, m)), r.uniform(1.95, np.pi + 1.2, m)
        q = np.where(q > np.pi, q - 2 * np.pi, q)
        bird.lay(s, q, np.full(m, 0.021 * bird.unit) * r.uniform(0.7, 1.2, m), 0.03, color=lambda f, w, n: np.ones((n, len(f), 3, 3)) * rgb('#5a493c'), wide=0.75, grow=0.011 * bird.unit, bone='body')


def X_(v):
    return np.asarray(v)[:, None] * np.array([1.0, 0, 0])


class BaldEagle(Songbird):
    """Bald eagle, Haliaeetus leucocephalus, grown."""
    name, label, latin = 'bald eagle', 'Bald eagle', 'Haliaeetus leucocephalus'
    size = 0.420
    perched = [(0.335, 0.56, 0.036, 0.042, 0.050), (0.300, 0.575, 0.082, 0.074, 0.098), (0.205, 0.590, 0.104, 0.092, 0.115), (0.09, 0.565, 0.116, 0.110, 0.125), (0.01, 0.44, 0.140, 0.130, 0.150),
               (-0.035, 0.24, 0.195, 0.165, 0.200), (-0.09, 0.02, 0.210, 0.170, 0.215), (-0.16, -0.20, 0.175, 0.140, 0.180), (-0.24, -0.39, 0.110, 0.090, 0.110), (-0.31, -0.52, 0.060, 0.050, 0.060)]
    flying = [(0.665, 0.06, 0.036, 0.042, 0.050), (0.630, 0.075, 0.082, 0.074, 0.098), (0.535, 0.090, 0.104, 0.090, 0.115), (0.40, 0.085, 0.112, 0.105, 0.125), (0.24, 0.055, 0.135, 0.120, 0.145),
              (0.04, 0.025, 0.178, 0.140, 0.175), (-0.18, 0.005, 0.180, 0.140, 0.175), (-0.40, 0.00, 0.145, 0.110, 0.140), (-0.58, 0.00, 0.095, 0.080, 0.095), (-0.70, 0.00, 0.060, 0.050, 0.060)]
    eye = (1.62, 1.28, 0.0200, 0.62, 1.0, 0.62, 0.80)
    iris = staticmethod(lambda x: mix(rgb('#e8d27a'), rgb('#f4ecc0'), x))
    pupil = 0.46
    lid, lid_wide = (0.16, 0.13, 0.05), 0.10
    feather = [(0, 0.030), (1, 0.042), (2, 0.065), (3, 0.100), (4, 0.135), (5, 0.150), (6, 0.165), (7, 0.170), (8, 0.170), (9, 0.140)]
    lift = [(0, 0.03), (2, 0.05), (3.6, 0.14), (4.4, 0.12), (6, 0.08), (9, 0.05)]
    bill, bill_up, bill_drop = 0.060, 0.006, 0.10
    culmen = [(-0.25, 0.26), (0.10, 0.32), (0.50, 0.33), (0.86, 0.12), (1.0, -0.28), (0.94, -0.58)]
    tomium = [(-0.45, -0.20), (0.05, -0.15), (0.40, -0.10), (0.66, -0.16), (0.82, -0.32), (0.93, -0.585)]
    bill_wide = [(0, 0.27), (0.35, 0.22), (0.7, 0.115), (1.0, 0.012)]
    tomium_low = [(-0.45, -0.21), (0.05, -0.165), (0.36, -0.125), (0.58, -0.17), (0.72, -0.24)]
    gonys = [(-0.45, -0.34), (0.05, -0.36), (0.36, -0.36), (0.58, -0.32), (0.72, -0.255)]
    nostril, nostril_out = (0.20, 0.10, 0.055), 0.92
    chord, tail, tail_wide, tail_point = 0.590, 0.290, 0.21, 0.20
    tail_shape = staticmethod(lambda j: 1 - 0.12 * j ** 1.6)
    tail_spread = dict(perched=0.09, flying=0.46)
    tail_angle = dict(perched=0.0, flying=0.0)
    tail_coverts = (0.34, 0.36)
    primaries, secondaries, primary_wide, secondary_wide, primary_point = 10, 14, 0.10, 0.12, 0.40
    fold_secondary, wing_deep, wrist, taper, greater_wide = 0.74, 0.36, (4.55, 1.85, 1.30), 0.40, 0.085
    primary_shape = staticmethod(lambda p: 0.80 + 0.20 * math.sin(math.pi * min(1, p * 0.62 + 0.03)) ** 1.5)
    halfspan = 1.000
    plan = ((0.0, 0.0), (0.20, -0.09), (0.46, 0.055), (0.635, 0.035))
    fan = (0, 10, 74)
    primary_spread_wide, secondary_spread_wide = 0.058, 0.072
    spread_primary = staticmethod(lambda p: 0.35 + 0.075 * math.sin(math.pi * min(1, p * 0.80)) - 0.05 * max(0, p - 0.75) / 0.25)
    spread_secondary = staticmethod(lambda p: 0.325 - 0.02 * p - 0.06 * max(0, p - 0.75) / 0.25)
    covert_rows, covert_long, rise, arch, thick = 8, 0.75, 0.16, 0.08, 0.030
    hunch = (0.76, 1.16)
    leg, stand, foot, tarsus, perch, boot, lean = (7.3, 2.55, 0.115), 0.12, 0.02, 0.085, 0.030, 0.45, 0.20
    toe = (None, 0.0088, 0.0100)
    toes = [(0, 0.082), (-26, 0.062), (28, 0.066), (180, 0.048)]
    claw, legs_flying = 0.036, (8.3, 0.08)
    leg_color, claw_color, thigh_color = rgb('#e0b02c'), (0.012, 0.011, 0.012), rgb('#3d2c22')
    thigh, thigh_long = 0.095, 0.12
    BROWN = rgb('#40302a')

    def coat_color(self, k, q, x, y, at):
        f = at['f']
        n = 0.5 * (at['one'] - 0.5)
        c = mix(self.BROWN * (0.8 + 0.4 * at['one'][..., None]), rgb('#8a7262'), 0.65 * ease(0.80, 0.97, f) * ease(4.2, 5, k))
        c = mix(c, rgb('#f4f3ee'), ease(8.35, 8.6, k + 0.3 * n))
        white = mix(rgb('#f6f5f0'), rgb('#e9e6dc'), at['one'])
        # (The ragged hem of its hood: whole feathers of the one color or the other.)
        hem = 4.15 + 0.25 * np.cos(q) + n * 0.8 - (f - 0.5) * 0.30
        c = mix(white, c, ease(hem - 0.03, hem + 0.03, k))
        # The bare yellow at the bill's root, and the gray before the eye.
        return mix(c, rgb('#b9b29c'), 0.7 * ease(0.30, 0.10, np.abs(y + 0.10)) * ease(0.35, 0.6, x) * (k < 2.4))

    def covert(self, kind, f, w, P):
        if kind == 'under':
            return mix(self.BROWN, rgb('#5d483c'), f)
        return mix(self.BROWN, rgb('#97806e'), 0.75 * ease(0.78, 0.97, np.maximum(f, 0.86 * np.abs(w) * (f > 0.35))))

    def paint(self, name, t, v):
        n = smooth_noise(t.shape, (40, 6), 5)
        if name == 'under tail' or name[0] == 'R':
            return mix(rgb('#f5f4f0'), rgb('#dcd8cc'), 0.6 * n)
        if name.startswith('under'):
            return under(name, t, v, rgb('#57483f'), rgb('#8b7b6f'))
        c = mix(rgb('#33271f'), rgb('#4b3a31'), n)
        if name[0] == 'P' and name != 'primary covert':
            c = mix(c, rgb('#1d1714'), 0.7 * ease(0.3, 0.8, t))
        return mix(c, rgb('#8d7767'), 0.6 * ease(0.90, 1, np.abs(v)) + 0.5 * ease(0.94, 1, t))

    def bill_color(self, t, y, top):
        return mix(rgb('#eab42e'), rgb('#f3c94f'), y) * (1 - 0.12 * ease(0.2, 0.26, t) * ease(0.32, 0.26, t))[:, None]

    def extras(self, bird):
        """The brow that shades its eye."""
        h, r, R = bird.head, bird.rng, bird.eyer
        look, up, fwd = h['look'], h['up'], h['fwd']
        for side in (1, -1):
            m = np.array([side, 1, 1])
            t = np.linspace(-1, 1, 15)
            P = bird.eye - 1.7 * R * t[:, None] * fwd + (0.86 + 0.20 * t[:, None] - 0.25 * t[:, None] ** 2) * R * up + look * R * (0.30 - 0.55 * t[:, None] ** 2)
            bird.tube('bare', P * m, R * 0.40 * (1 - 0.65 * np.abs(t) ** 2), rgb('#b5ae96') * 0.8, 10, 'head')
            n = 130
            u = r.uniform(-1, 1, n)
            i = np.interp(u, t, np.arange(15))
            q = catmull(P, i) + up * R * r.uniform(0.12, 1.1, n)[:, None] - look * R * r.uniform(0.0, 0.25, n)[:, None]
            d = -fwd + look * 0.10 + up * 0.05
            bird.tufts(q + look * R * 0.18, np.broadcast_to(d, (n, 3)), np.broadcast_to(unit(look + up * 0.6), (n, 3)), np.full(n, R * 1.5) * r.uniform(0.7, 1.2, n), rgb('#f3f1ea'), m, 'head', wide=0.40, curl=0.10)


BIRDS = {b.name: b() for b in (Cardinal, BlueJay, Robin, Kingfisher, Hummingbird, Macaw, BarnOwl, BaldEagle)}
