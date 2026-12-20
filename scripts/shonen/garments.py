"""
The training gi's sewing patterns, as a tailor cuts them, and where each panel is laid round him before it is sewn.

Each panel is a flat outline in pattern space: u across (meters along the cloth, from the panel's middle or its side
seam), y up (meters, his height at that row). The outline is a chain of named edges; a seam joins an edge of one
panel to an edge of another, sampled at the same number of points, so that sewing pairs point for point. The panel is
meshed in triangles of about `EDGE` (Shewchuk's Triangle), then laid round him: wrapped on a curved wall about his
body (an elliptic tube about his trunk, or about each leg below the crotch), so that the cloth is no longer or
shorter in 3D than cut, the panels' seams fall close together, and nothing starts inside him or round his arms.

The top: a back panel and two fronts, the left lapping over the right (as a gi is always closed), sleeveless with
deep armholes, shoulders seamed over the top of him, the sides seamed under the arms. The pants: a front and a back
panel for each leg, joined at the sides, up the inside of each leg, and at the middle front and back above the
crotch; cut loose, gathered at the waist by their drawstring.

Directions (as everywhere here): the engine's frame, y up, he faces +z, his left toward +x.
"""

import numpy as np

EDGE = 0.012  # the cloth's triangles' size (m)


def smoothstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


class Ellipse:
    """A horizontal ellipse about (cx, cz), semi-axes a (across, x) and b (front to back, z), measured by arc length."""

    def __init__(self, cx, cz, a, b):
        self.cx, self.cz, self.a, self.b = cx, cz, a, b
        self.th = np.linspace(-np.pi, np.pi, 1441)
        P = self.at(self.th)
        seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
        self.s = np.concatenate([[0.0], np.cumsum(seg)])
        self.s -= np.interp(0.0, self.th, self.s)  # 0 at the front middle (θ = 0)

    def at(self, th):
        th = np.asarray(th, float)
        return np.stack([self.cx + self.a * np.sin(th), self.cz + self.b * np.cos(th)], axis=-1)

    def theta(self, s):
        """The angle (0 at the front, +π/2 at his left side) at arc length s from the front, + toward his left."""
        return np.interp(s, self.s, self.th)

    def length(self, th0, th1):
        return float(np.interp(th1, self.th, self.s) - np.interp(th0, self.th, self.s))


class Panel:
    def __init__(self, name, garment):
        self.name, self.garment = name, garment
        self.edges = []  # (name, points N×2), in order round the outline, each from its start to (not incl.) its end

    def edge(self, name, pts):
        self.edges.append((name, np.asarray(pts, float)))

    def outline(self):
        """The outline's points in order, and for each edge the indices of its points (its end included)."""
        pts, spans = [], {}
        for name, e in self.edges:
            start = len(pts)
            pts.extend(e)
            spans[name] = list(range(start, start + len(e)))
        n = len(pts)
        for name in spans:
            spans[name] = spans[name] + [(spans[name][-1] + 1) % n]
        return np.array(pts), spans

    def mesh(self, edge=EDGE):
        import triangle

        P, spans = self.outline()
        n = len(P)
        segs = np.stack([np.arange(n), (np.arange(n) + 1) % n], axis=1)
        area = 0.43 * edge * edge
        t = triangle.triangulate({'vertices': P, 'segments': segs}, f'pq28a{area:.8f}Y')
        V2, T = t['vertices'], t['triangles']
        assert np.allclose(V2[:n], P), 'the outline must stay as it was given (seam points in place)'
        # Wound so the cloth's front faces out from him once laid.
        return V2, T, spans

    def place(self, uv):
        raise NotImplementedError


def line(p, q, count):
    """`count` points from p toward q (q not included: it begins the next edge)."""
    t = np.linspace(0, 1, count + 1)[:-1]
    p, q = np.asarray(p, float), np.asarray(q, float)
    return p + t[:, None] * (q - p)


def curve(f, t0, t1, count):
    """`count` points along f(t) from t0 toward t1 (t1 not included)."""
    return np.array([f(t) for t in np.linspace(t0, t1, count + 1)[:-1]])


def samples(length, edge=EDGE):
    return max(2, int(round(length / edge)))


# ———————————————————————————————————————————————— the top

TOP = dict(hem=0.775, arm=1.140, top=1.462, notch=0.080, neck_x=0.072, waist=1.000, overlap=0.125, lap_at=1.030)


def top_ellipse(y, layer=0.0):
    """The wall the top is laid on at height y: close round his chest, wider over his hips (and the pants)."""
    t = smoothstep((1.02 - y) / 0.20)  # 0 above the waist .. 1 at the hips
    a = 0.166 + 0.040 * t + layer
    b = 0.136 + 0.030 * t + layer
    return Ellipse(0.0, -0.024, a, b)


class TopPanel(Panel):
    def __init__(self, name, side, layer=0.0):
        """side: 'back', 'left' (his left front, lapping over) or 'right' (his right front, under)."""
        super().__init__(name, 'gi')
        self.side, self.layer = side, layer
        o = TOP
        Ehem, Earm, Etop = top_ellipse(o['hem'], layer), top_ellipse(o['arm'], layer), top_ellipse(o['top'], layer)
        q = lambda E: E.length(0.0, np.pi / 2)  # a quarter round: the front middle (or back) to the side seam

        def neck_u(E, back=False):
            th = np.arcsin(o['neck_x'] / E.a)
            return E.length(0.0, th)

        n_side = samples(o['arm'] - o['hem'])
        E0 = top_ellipse(o['top'])  # (counts from the bare wall, so a lapping panel's seams pair with the back's)
        n_sh = samples(q(E0) - o['notch'] - neck_u(E0))
        self.counts = dict(side=n_side, shoulder=n_sh)
        if side == 'back':
            Q = lambda y: q(top_ellipse(y, layer))
            # Round from his right side seam, across the hem, up his left side, the left armhole, over the shoulder,
            # the back of the neck, and back down the right.
            self.edge('hem', line((-q(Ehem), o['hem']), (q(Ehem), o['hem']), samples(2 * q(Ehem))))
            self.edge('side L', curve(lambda y: (Q(y), y), o['hem'], o['arm'], n_side))
            self.edge('arm L', curve(lambda t: self._armhole(t, Q, +1), 0, 1, samples(o['top'] - o['arm'] + 0.06)))
            sh = q(Etop) - o['notch']
            nk = neck_u(Etop, back=True)
            self.edge('shoulder L', line((sh, o['top']), (nk, o['top']), n_sh))
            self.edge('neck', curve(lambda t: (nk * (1 - 2 * t), o['top'] - 0.014 * np.sin(np.pi * t)), 0, 1,
                                    samples(2 * nk)))
            self.edge('shoulder R', line((-nk, o['top']), (-sh, o['top']), n_sh))
            self.edge('arm R', curve(lambda t: self._armhole(1 - t, Q, -1), 0, 1, samples(o['top'] - o['arm'] + 0.06)))
            self.edge('side R', curve(lambda y: (-Q(y), y), o['arm'], o['hem'], n_side))
        else:
            m = 1 if side == 'left' else -1  # his left front runs to +u (his left), lapping across to -u
            Q = lambda y: q(top_ellipse(y, layer))
            lap = -o['overlap']
            sh = q(Etop) - o['notch']
            nk = neck_u(Etop)
            # Pattern drawn for his left front; his right is its mirror (u → -u), its outline walked the other way.
            edges = []
            edges.append(('hem', line((lap, o['hem']), (q(Ehem), o['hem']), samples(q(Ehem) - lap))))
            edges.append(('side', curve(lambda y: (Q(y), y), o['hem'], o['arm'], n_side)))
            edges.append(('arm', curve(lambda t: self._armhole(t, Q, +1), 0, 1, samples(o['top'] - o['arm'] + 0.06))))
            edges.append(('shoulder', line((sh, o['top']), (nk, o['top']), n_sh)))
            # The lapel: from the neck down across his chest to where it crosses, then straight down to the hem.
            p0, p1 = np.array([nk, o['top']]), np.array([lap, o['lap_at']])
            lap_len = np.linalg.norm(p1 - p0)
            edges.append(('lapel', line(p0, p1, samples(lap_len))))
            edges.append(('front', line(p1, (lap, o['hem']), samples(o['lap_at'] - o['hem']))))
            if m == 1:
                for name, e in edges:
                    self.edge(name, e)
            else:
                # Mirrored: the same points, u negated, walked in reverse (so the outline stays counter-clockwise).
                pts, spans = [], []
                for name, e in edges:
                    spans.append((name, len(pts), len(e)))
                    pts.extend(e)
                pts = np.array(pts)
                pts[:, 0] *= -1
                # Reverse the ring, keeping each edge's points together (each edge now runs end → start).
                N = len(pts)
                new = []
                for name, s0, c in reversed(spans):
                    idx = [(s0 + c - i) % N for i in range(c)]  # from the edge's end (the next edge's start) back
                    new.append((name, pts[idx]))
                for name, e in new:
                    self.edge(name, e)

    def _armhole(self, t, Q, sign):
        """The armhole from the top of the side seam (t=0), curving in, then up to the shoulder's end (t=1)."""
        o = TOP
        y0, y1 = o['arm'], o['top']
        y = y0 + (y1 - y0) * t
        # In from the side seam by `notch`, quickly (a deep round notch under the arm), then straight up.
        d = o['notch'] * np.sin(np.clip(t / 0.22, 0, 1) * np.pi / 2)
        return (sign * (Q(y) - d), y)

    def place(self, uv):
        u, y = uv[:, 0], uv[:, 1]
        out = np.zeros((len(uv), 3))
        for i, (uu, yy) in enumerate(zip(u, y)):
            E = top_ellipse(yy, self.layer)
            th = E.theta(uu)
            if self.side == 'back':
                th = np.pi - th if uu >= 0 else -np.pi - th
            x, z = E.at(th)
            out[i] = (x, yy, z)
        return out


# ———————————————————————————————————————————————— the pants

PANTS = dict(waist=1.012, hem=0.105, crotch=0.735, blend=0.125)


def pelvis_ellipse(y):
    return Ellipse(0.0, -0.022, 0.188, 0.152)


def leg_ellipse(y, side=1):
    t = smoothstep((0.74 - y) / 0.60)  # tapering a little to the ankle
    return Ellipse(side * 0.099, -0.004, 0.093 - 0.010 * t, 0.130 - 0.014 * t)


class PantsPanel(Panel):
    """One of the four: (front or back) × (his left or right)."""

    def __init__(self, name, front, side):
        super().__init__(name, 'pants')
        self.front, self.sideX = front, side
        o = PANTS
        n_side = samples(o['waist'] - o['hem'])
        n_in = samples(o['crotch'] - o['hem'])
        n_mid = samples(o['waist'] - o['crotch'] + 0.05)
        self.counts = dict(side=n_side, inseam=n_in, middle=n_mid)
        U = self.width
        # Pattern drawn with the side seam at u = 0 and the inner edge at u = U(y) (> 0), for each panel.
        edges = [
            ('hem', line((U(o['hem']), o['hem']), (0.0, o['hem']), samples(U(o['hem'])))),
            ('side', curve(lambda y: (0.0, y), o['hem'], o['waist'], n_side)),
            ('waist', line((0.0, o['waist']), (U(o['waist']), o['waist']), samples(U(o['waist'])))),
            ('middle', curve(lambda y: (U(y), y), o['waist'], o['crotch'], n_mid)),
            ('inseam', curve(lambda y: (U(y), y), o['crotch'], o['hem'], n_in)),
        ]
        # Walked counter-clockwise in (u, y), as Triangle and the seams expect.
        pts = np.concatenate([e for _, e in edges])
        area = 0.5 * np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1])
        if area < 0:
            N = len(pts)
            spans, s0 = [], 0
            for name, e in edges:
                spans.append((name, s0, len(e)))
                s0 += len(e)
            new = []
            for name, s0, c in reversed(spans):
                idx = [(s0 + c - i) % N for i in range(c)]
                new.append((name, pts[idx]))
            edges = new
        for name, e in edges:
            self.edge(name, e)

    def section(self, y, count=241):
        """The curve the panel is laid on at height y, from the side seam (first) to its inner edge (last)."""
        o = PANTS
        w = smoothstep((y - o['crotch']) / o['blend'])  # 0 at and below the crotch .. 1 a hand above it
        m = self.sideX
        P = pelvis_ellipse(y)
        L = leg_ellipse(y, m)
        s = np.linspace(0, 1, count)
        if self.front:
            thP = m * (np.pi / 2) * (1 - s)          # his side → his front middle
            thL = m * (np.pi / 2) * (1 - 2 * s)      # his side → round the front of the leg → its inside
        else:
            thP = m * (np.pi / 2 + (np.pi / 2) * s)  # his side → the back middle
            thL = m * (np.pi / 2 + np.pi * s)        # his side → round the back of the leg → its inside
        C = (1 - w) * L.at(thL) + w * P.at(thP)
        return C

    def width(self, y):
        C = self.section(y)
        return float(np.sum(np.linalg.norm(np.diff(C, axis=0), axis=1)))

    def place(self, uv):
        out = np.zeros((len(uv), 3))
        cache = {}
        for i, (u, y) in enumerate(uv):
            key = round(y, 5)
            if key not in cache:
                C = self.section(y)
                s = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
                cache[key] = (C, s)
            C, s = cache[key]
            x = np.interp(u, s, C[:, 0])
            z = np.interp(u, s, C[:, 1])
            out[i] = (x, y, z)
        return out


def top_panels():
    return [TopPanel('gi back', 'back'), TopPanel('gi left', 'left', layer=0.009), TopPanel('gi right', 'right')]


def pants_panels():
    return [PantsPanel('pants front L', True, 1), PantsPanel('pants back L', False, 1),
            PantsPanel('pants front R', True, -1), PantsPanel('pants back R', False, -1)]


# Seams: (panel, edge) ↔ (panel, edge), and whether one runs against the other.
TOP_SEAMS = [
    (('gi left', 'side'), ('gi back', 'side L')),
    (('gi right', 'side'), ('gi back', 'side R')),
    (('gi left', 'shoulder'), ('gi back', 'shoulder L')),
    (('gi right', 'shoulder'), ('gi back', 'shoulder R')),
]
PANTS_SEAMS = [
    (('pants front L', 'side'), ('pants back L', 'side')),
    (('pants front R', 'side'), ('pants back R', 'side')),
    (('pants front L', 'inseam'), ('pants back L', 'inseam')),
    (('pants front R', 'inseam'), ('pants back R', 'inseam')),
    (('pants front L', 'middle'), ('pants front R', 'middle')),
    (('pants back L', 'middle'), ('pants back R', 'middle')),
]
