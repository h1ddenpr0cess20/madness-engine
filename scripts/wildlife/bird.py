"""A bird, built feather by feather over a lofted body.

The body is a loft along a bent centerline from the bill's base to the tail's: at each station its middle (z, y), its half width,
and how far it goes up and down from there. Everything on it is placed by station `k` and angle `q` round it (0 along the back,
pi down the belly), so that a marking stays where it is on the bird however the bird is posed.
"""
import math

import numpy as np

from kit import Creature, catmull, ease, grid_faces, unit
from plumage import CONTOURS, SHAFT, cell

X = np.array([1.0, 0, 0])


def track(points):
    xs, ys = np.array([p[0] for p in points], float), np.array([p[1] for p in points], float)
    return lambda x: np.interp(x, xs, ys)


class Loft:
    def __init__(self, stations):
        """`stations`: [(z, y, half width, up, down), ...] from the bill to the tail."""
        self.S = np.array(stations, float)
        self.last = len(self.S) - 1
        k = np.linspace(0, self.last, 800)
        p = catmull(self.S[:, :2], k)
        self.table = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        self.ks = k
        self.long = self.table[-1]

    def s_of(self, k): return np.interp(k, self.ks, self.table)
    def k_of(self, s): return np.interp(s, self.table, self.ks)

    def frame(self, s):
        """The middle, the way to the tail, up, and the radii at a distance along (going straight on past the end)."""
        s = np.asarray(s, float)
        k = self.k_of(np.clip(s, 0, self.long))
        v = catmull(self.S, k)
        e = 0.02
        d = catmull(self.S[:, :2], np.clip(k + e, 0, self.last)) - catmull(self.S[:, :2], np.clip(k - e, 0, self.last))
        d = unit(d)
        over = np.where(s > self.long, s - self.long, np.where(s < 0, s, 0))[..., None]
        c = v[..., :2] + d * over
        zero = np.zeros(s.shape)
        C = np.stack([zero, c[..., 1], c[..., 0]], -1)
        T = np.stack([zero, d[..., 1], d[..., 0]], -1)
        U = np.stack([zero, -d[..., 0], d[..., 1]], -1)
        return C, T, U, np.maximum(v[..., 2:], 1e-5)

    def at(self, s, q, grow=0.0):
        C, _, U, r = self.frame(s)
        q = np.asarray(q, float)
        up = np.where(np.cos(q) > 0, r[..., 1], r[..., 2]) + grow
        return C + ((r[..., 0] + grow) * np.sin(q))[..., None] * X + (up * np.cos(q))[..., None] * U

    def normal(self, s, q, grow=0.0):
        e = self.long * 0.004
        a = self.at(s + e, q, grow) - self.at(s - e, q, grow)
        b = self.at(s, q + 0.02, grow) - self.at(s, q - 0.02, grow)
        return unit(np.cross(b, a)), np.linalg.norm(a, axis=-1) / (2 * e), np.linalg.norm(b, axis=-1) / 0.04


class Bird(Creature):
    def __init__(self, spec, pose, seed=1):
        super().__init__(f'{spec.name} {pose}')
        self.spec, self.pose, self.rng = spec, pose, np.random.default_rng(seed)
        self.unit = spec.size                       # the body's length, bill's base to tail's
        st = np.array(spec.stations(pose), float)
        self.loft = Loft(st * self.unit)
        L = self.loft
        ke, qe = spec.eye[0], spec.eye[1]
        s = L.s_of(ke)
        self.eye = L.at(s, qe)
        C, T, U, r = L.frame(s)
        self.head = dict(at=C, fwd=-T, up=U, r=float(r[0]), look=unit(np.array([math.sin(qe), 0, 0]) + math.cos(qe) * U - T * spec.eye[3]))
        self.eyer = spec.eye[2] * self.unit
        self.snout = 0.0                            # how far its bill stands out from the front of the loft
        spec.seat(self)
        self.info['bone'] = self.unit * 0.2
        self.skeleton()
        # What it stands on is a leg's length under its belly, about the middle of its body.
        self.ground = float(L.at(L.s_of(spec.leg[0]), np.pi)[1]) - spec.stand * self.unit
        self.info['stand'] = dict(at=[0, self.ground, spec.foot * self.unit], round=spec.perch)

    # ---- where things are

    def skeleton(self):
        L, sp = self.loft, self.spec
        at = lambda k, q=0.0, g=0.0: L.at(L.s_of(k), q)
        neck = L.frame(L.s_of(sp.neck))[0]
        self.bones = [('body', None, L.frame(L.s_of(sp.neck + 2))[0]), ('head', 'body', neck), ('tail', 'body', L.frame(L.long)[0])]
        if self.pose == 'flying':
            W = self.wing_plan()
            for side, sx in (('left', 1), ('right', -1)):
                for name, parent, p in (('arm', 'body', W['S']), ('forearm', 'arm', W['E']), ('hand', 'forearm', W['W'])):
                    a = self.spread(np.array(p), 0.0)
                    self.bones.append((f'{name} {side}', parent if parent == 'body' else f'{parent} {side}', a * [sx, 1, 1]))

    def local(self, p):
        """Where points are from the eye, in half widths of the head: (forward, up)."""
        d = np.asarray(p) - self.eye
        return d @ self.head['fwd'] / self.head['r'], d @ self.head['up'] / self.head['r']

    def both(self, mat, v, f, n, uv, color, bone):
        """Adds what is on the left, and its mirror image on the right. `bone`: a name, with or without a side."""
        v, n = np.asarray(v, float).reshape(-1, 3), np.asarray(n, float).reshape(-1, 3)
        color = np.broadcast_to(np.asarray(color, float), (len(v), 3))
        m = np.array([-1, 1, 1])
        named = (lambda side: f'{bone} {side}' if bone in ('arm', 'forearm', 'hand') else bone) if isinstance(bone, str) else (lambda side: [f'{b} {side}' for b in bone])
        self.add(mat, v, f, n, uv, color, named('left'))
        self.add(mat, v * m, f[:, ::-1], n * m, uv, color, named('right'))

    # ---- contour feathers

    def coat(self):
        """Lays the contour feathers from the bill to the tail, each following the body under it."""
        sp, L, r = self.spec, self.loft, self.rng
        long, tuft = track(sp.feather), track(sp.lift)
        s, row, S, Q, F = L.s_of(sp.coat[0]), 0, [], [], []
        end = L.s_of(min(sp.coat[1], L.last))
        while s < end:
            k = float(L.k_of(s))
            l = float(long(k)) * self.unit
            _, _, _, rad = L.frame(s)
            round_ = math.pi * (rad[0] + (rad[1] + rad[2]) / 2)
            n = max(6, int(round_ / (l * 0.27)))
            q = (np.arange(n) + 0.5 * (row % 2)) / n * 2 * np.pi - np.pi
            S.append(np.full(n, s) + r.normal(0, 0.09 * l, n)); Q.append(q + r.normal(0, 0.22, n) * 2 * np.pi / n); F.append(np.full(n, l) * r.uniform(0.85, 1.18, n))
            # (A row for each so much of the surface, which on a flat face opens out much faster than the body goes along.)
            s += l * 0.19 / max(1.0, float(np.mean(L.normal(np.full(8, max(s, 1e-4)), np.linspace(0, np.pi, 8))[1])))
            row += 1
        S, Q, F = np.concatenate(S), np.concatenate(Q), np.concatenate(F)
        S = np.maximum(S, 0)
        k = L.k_of(S)
        keep = sp.keep(self, k, Q)
        if self.pose == 'perched':
            a, d = self.fold_of(S, np.abs(Q))
            c = sp.chord
            deep = sp.wing_deep * c
            keep &= ~((a > 0.08 * c) & (a < 0.58 * c) & (d < -0.07 * c) & (d > -deep * 0.80) & (np.abs(Q) > 0.75))
        p = L.at(S, Q)
        off = np.linalg.norm((p - self.eye * np.where(p[:, :1] < 0, [-1, 1, 1], 1)), axis=1)
        keep &= off > self.eyer * 0.9
        self.lay(S[keep], Q[keep], F[keep], lift=tuft(k[keep]))

    def faced(self, n, s):
        """The normals of a face that is a disc: turned to the front."""
        if not self.spec.disc:
            return n
        t = 0.75 * ease(self.spec.disc + 0.3, self.spec.disc - 0.5, self.loft.k_of(np.clip(s, 0, self.loft.long)))
        return unit(n * (1 - t[..., None]) + self.head['fwd'] * t[..., None])

    def lay(self, S, Q, F, lift, color=None, wide=0.50, grow=0.0, bone=None, rows=5, cells=None, tilt=None):
        """Lays feathers `F` long with their quills at (S, Q) on the body, `lift` of their length off it at the tip."""
        L, sp, r = self.loft, self.spec, self.rng
        n, f, w = len(S), np.linspace(0, 1, rows), np.array([-1.0, 0, 1])
        _, stretch, turn = L.normal(S, Q, grow)
        tilt = r.normal(0, 0.11, n) if tilt is None else tilt
        F = np.asarray(F)
        half = F * wide / 2
        along = F[:, None, None] * (f[None, :, None] - 0.12) - half[:, None, None] * w[None, None] * tilt[:, None, None]
        across = half[:, None, None] * w[None, None] + F[:, None, None] * f[None, :, None] * tilt[:, None, None]
        s = S[:, None, None] + along / np.maximum(stretch, 0.35)[:, None, None]
        q = Q[:, None, None] + across / np.maximum(turn, F * 0.25)[:, None, None]
        s = np.maximum(s, 0)
        nrm = self.faced(L.normal(s, q, grow)[0], s)
        lift = np.broadcast_to(np.asarray(lift, float), (n,)) * r.uniform(0.75, 1.25, n)
        up = F[:, None, None] * (-0.045 + (lift[:, None, None] + 0.045) * f[None, :, None] ** 1.3 - 0.035 * w[None, None] ** 2 + r.uniform(-0.006, 0.006, n)[:, None, None])
        v = L.at(s, q, grow) + nrm * up[..., None]
        # Beyond the rump the coverts taper onto the tail instead of continuing
        # in a blunt tube while the tail slopes away under them.
        if s.max() > L.long:
            C, _, U, _ = L.frame(L.long)
            over = np.maximum(s - L.long, 0)
            t = ease(0, sp.tail * 0.26, over)
            slope = sp.tail_angle.get(self.pose, 0)
            height = (v - C) @ U
            v += (t * (over * math.sin(slope) - height * 0.82))[..., None] * U
        # The feathers round an eye part for it.
        for side in (1, -1):
            e = self.eye * [side, 1, 1]
            look = self.head['look'] * [side, 1, 1]
            d = v - e
            flat = d - (d @ look)[..., None] * look
            dist = np.linalg.norm(flat, axis=-1)
            near = (dist < self.eyer * sp.eye[4]) & (np.abs(d @ look) < self.eyer * 2)
            push = np.where(near, self.eyer * sp.eye[4] / np.maximum(dist, 1e-9) - 1, 0)
            v = v + flat * push[..., None]
        kk = L.k_of(np.clip(s, 0, L.long)) + np.maximum(s - L.long, 0) / L.long * 9
        if color is None:
            hx, hy = self.local(v * np.where(v[..., :1] < 0, [-1, 1, 1], 1))
            c = sp.coat_color(kk, np.abs((q + np.pi) % (2 * np.pi) - np.pi), hx, hy, dict(f=np.broadcast_to(f[None, :, None], kk.shape), w=np.broadcast_to(w[None, None], kk.shape), one=r.random(n)[:, None, None] * np.ones(kk.shape), F=F))
        else:
            c = color(f, w, n)
        c = c * r.uniform(0.92, 1.08, n)[:, None, None, None]
        # Give the two vanes a slight ridge and shade the roots under the next row.
        across = unit(v[:, :, 2] - v[:, :, 0])
        tilted = unit(nrm + 0.14 * w[None, None, :, None] * across[:, :, None])
        c *= (0.75 + 0.25 * ease(0.15, 0.78, f))[None, :, None, None]
        cells = r.integers(0, CONTOURS, n) if cells is None else r.choice(cells, n)
        if sp.speckles:
            # Only the breast and flanks use the marked cells at the end of the atlas.
            k = L.k_of(S)
            breast = (np.abs(Q) > 1.95) & (k > 5.4) & (k < 8.8)
            cells = np.where(breast, cells, cells % (CONTOURS - len(sp.speckles)))
        box = np.array([cell(int(i)) for i in range(CONTOURS)])[cells]
        uv = np.stack([box[:, 0, None, None] + (box[:, 2] - box[:, 0])[:, None, None] * (w[None, None] + 1) / 2 * np.ones((1, rows, 1)),
                       box[:, 1, None, None] + (box[:, 3] - box[:, 1])[:, None, None] * f[None, :, None] * np.ones((1, 1, 3))], -1)
        g = grid_faces(rows, 3)
        faces = (g[None] + (np.arange(n) * rows * 3)[:, None, None]).reshape(-1, 3)
        # Faces are turned to look outward.
        v3 = v.reshape(-1, 3)
        fn = np.cross(v3[faces[:, 1]] - v3[faces[:, 0]], v3[faces[:, 2]] - v3[faces[:, 0]])
        flip = (fn * tilted.reshape(-1, 3)[faces[:, 0]]).sum(-1) < 0
        faces[flip] = faces[flip][:, ::-1]
        if bone is None:
            head = np.repeat(L.k_of(S) < sp.neck, rows * 3)
            bone = np.where(head, 'head', 'body').astype(object)
        self.add('feathers', v3, faces, tilted.reshape(-1, 3), uv.reshape(-1, 2), c.reshape(-1, 3), bone)

    def under(self):
        """What is under the feathers: the body itself, a little smaller, in their colors, so that nothing shows through."""
        L, sp = self.loft, self.spec
        s, q = np.linspace(0, L.long, 60), np.linspace(-np.pi, np.pi, 37)
        A, B = np.meshgrid(s, q, indexing='ij')
        C, _, _, rad = L.frame(A)
        p = L.at(A, B)
        v = p - L.normal(A, B)[0] * (0.05 * rad[..., :1])
        hx, hy = self.local(p * np.where(p[..., :1] < 0, [-1, 1, 1], 1))
        z = np.zeros(A.shape)
        c = sp.coat_color(L.k_of(A), np.abs(B), hx, hy, dict(f=z + 0.5, w=z, one=z + 0.5, F=None)) * 0.6
        n = self.faced(L.normal(A, B)[0], A)
        # Overlapping, tapered ends inside the neck keep it closed when the head turns.
        cut = np.searchsorted(s, L.s_of(sp.neck))
        for bone, rows, taper in (('head', slice(None, cut + 3), np.arange(60) - cut),
                                  ('body', slice(cut - 3, None), cut - np.arange(60))):
            shrink = 0.32 * ease(-1, 3, taper[rows])[:, None, None]
            shell = v[rows] + shrink * (C[rows] - v[rows])
            self.add('bare', shell, grid_faces(*shell.shape[:2]), n[rows], None, c[rows].reshape(-1, 3), bone)
        # Closed at the front, behind the bill.
        front = np.vstack([C[0, :1], v[0]])
        T = L.frame(0.0)[1]
        self.add('bare', front, np.array([[0, i, i + 1] for i in range(1, 37)]), np.tile(-T, (38, 1)), None, np.vstack([c[0, :1], c[0]]), 'head')

    # ---- flight feathers

    def vane(self, name, base, angle, long, wide, place, layer=0.0, sweep=0.0, point=0.5, rows=13, bone='body', under=None, tint=(1, 1, 1), bend=0.0, tuck=0.0):
        """A flight feather in a plane: from `base`, `angle` from the plane's first axis toward its second; `place(points, height)` puts the plane
        in space. The outer vane is on the second axis's side. `sweep` curves it that way, `bend` toward the back of the plane."""
        shaft = (SHAFT(name) + 1) / 2
        # (Closer together toward the tip, to turn it smoothly.)
        m = max(1, rows - 7)
        t = np.r_[np.linspace(0, 1 - point, m, endpoint=False), 1 - point + point * np.sin(np.linspace(0, np.pi / 2, rows - m))]
        v = np.array([0, shaft * 0.5, shaft, shaft + (1 - shaft) * 0.33, shaft + (1 - shaft) * 0.7, 1.0])
        d = np.array([math.cos(angle), math.sin(angle)])
        p = np.array([-d[1], d[0]])
        body = 0.22 + 0.78 * ease(0.0, 0.22, t)
        tip = np.sqrt(np.clip(1 - np.clip((t - (1 - point)) / point, 0, 1) ** 2.2, 0, 1))
        w = wide * body * np.maximum(tip, 0.02)
        T, V = np.meshgrid(t, v, indexing='ij')
        off = (shaft - V) * w[:, None]
        # (Toward the tip the vanes close on the shaft.)
        along = T * long
        P = np.asarray(base, float) + along[..., None] * d + (sweep * long * T ** 2)[..., None] * p + off[..., None] * p
        h = layer - bend * long * T ** 2 - 0.10 * np.abs(off) - tuck * (1 - T)
        X0 = place(P, h)
        e = long * 1e-3
        a, b = place(P + e * d, h) - X0, place(P + e * p, h) - X0
        n = unit(np.cross(a, b))
        out = place(P, h + e) - X0
        n = np.where(((n * out).sum(-1) < 0)[..., None], -n, n)
        n = unit(n + (0.10 * np.sign(shaft - V) * np.abs(V - shaft) / 0.6)[..., None] * unit(b))
        u0, v0, u1, v1 = cell(name)
        uv = np.stack([u0 + (u1 - u0) * V, v0 + (v1 - v0) * T], -1)
        F = grid_faces(rows, len(v))
        X3 = X0.reshape(-1, 3)
        if np.sum(np.cross(X3[F[:, 1]] - X3[F[:, 0]], X3[F[:, 2]] - X3[F[:, 0]]) * n.reshape(-1, 3)[F[:, 0]]) < 0:
            F = F[:, ::-1]
        def put(points, faces, normals, coords, color):
            if bone == 'tail':
                # The central pair overlap. Stagger them by half a layer instead of
                # letting two mirrored vanes occupy the same plane along the shaft.
                mirror = np.array([-1, 1, 1])
                self.add('feathers', points, faces, normals, coords, color, bone)
                self.add('feathers', (points - unit(out) * self.spec.tail * 0.0011) * mirror,
                         faces[:, ::-1], normals * mirror, coords, color, bone)
            else:
                self.both('feathers', points, faces, normals, coords, color, bone)

        put(X0, F, n, uv, tint)
        if under:
            u0, v0, u1, v1 = cell(under)
            uv2 = np.stack([u0 + (u1 - u0) * V, v0 + (v1 - v0) * T], -1)
            put(place(P, h - long * 0.00055), F[:, ::-1], -n, uv2, (1, 1, 1))

    def tail(self):
        sp, L = self.spec, self.loft
        C, T, U, r = (np.asarray(x) for x in L.frame(L.long))
        n, spread, long = sp.rectrices, sp.tail_spread[self.pose], sp.tail
        droop = sp.tail_angle.get(self.pose, 0)
        T2 = T * math.cos(droop) + U * math.sin(droop)
        U2 = U * math.cos(droop) - T * math.sin(droop)
        C = C - T2 * long * 0.10 + U2 * r[1] * 0.15
        place = lambda P, h: C + P[..., :1] * T2 + P[..., 1:] * X + (np.asarray(h) - 0.35 * np.abs(P[..., 1]) ** 2 / long)[..., None] * U2
        for i in range(n, 0, -1):
            j = (i - 1) / max(n - 1, 1)
            l = long * 1.1 * sp.tail_shape(j)
            w = long * sp.tail_wide
            self.vane(f'R{i}', (0, 0.02 * long * (i - 0.5) / n * 3 + w * 0.10 * (i - 1)), spread * (i - 0.5) / (n - 0.5), l, w, place, layer=-long * 0.0022 * (i - 1), sweep=sp.tail_sweep, point=sp.tail_point,
                      rows=15, bone='tail', under='under tail', bend=0.02)
        # The coverts over its base, above and below.
        for up, name, count, share in ((1, 'upper', 3, sp.tail_coverts[0]), (-1, 'lower', 4, sp.tail_coverts[1])):
            for row in range(count):
                m = 7 - row % 2
                S = np.full(m, L.long - (0.4 + row) * 0.20 * share * long)
                q = np.linspace(-1.0, 1.0, m) * (1.0 if up > 0 else 1.15) + (0 if up > 0 else np.pi)
                self.lay(S, q, np.full(m, share * long * (1.0 - 0.10 * row)), 0.02, wide=0.42, rows=7)

    # The wing folded

    def fold_shell(self, s):
        sp, L = self.spec, self.loft
        a = (s - L.s_of(sp.wrist[0])) / sp.chord
        C, T, U, r = L.frame(s)
        r0 = L.frame(L.s_of(sp.wrist[0]))[3]
        gap = self.unit * (0.004 + 0.020 * ease(0, 0.15, a))
        slim = 1 - sp.taper * np.clip(a, 0, 1.1)
        on = ease(0, 0.10, a)
        r = np.stack([r[..., i] + (np.maximum(r[..., i], r0[i] * slim) - r[..., i]) * on + gap for i in range(3)], -1)
        return C, U, r

    def fold_line(self, a):
        """The angle round the body of the folded wing's lower edge, `a` back from the wrist."""
        sp = self.spec
        x = np.clip(a / sp.chord, 0, 1.1)
        return sp.wrist[1] + (sp.wrist[2] - sp.wrist[1]) * x ** 1.2

    def fold_of(self, S, q):
        """Where on the folded wing's plane a place on the body is: back from the wrist, and down from the lower edge."""
        a = S - self.loft.s_of(self.spec.wrist[0])
        r = self.fold_shell(S)[2]
        return a, (q - self.fold_line(a)) * (r[..., 0] + r[..., 1]) / 2

    def folded(self, P, h):
        a, d = P[..., 0], P[..., 1]
        s = self.loft.s_of(self.spec.wrist[0]) + a
        C, U, r = self.fold_shell(s)
        q = self.fold_line(a) + d / ((r[..., 0] + r[..., 1]) / 2)
        # The back stays bare between the two wings: wide at the shoulders, nothing over the rump. The wing thins toward that edge.
        least = 0.12 + self.spec.mantle * ease(0.75, 0.25, a / self.spec.chord)
        q = np.where(q < least + 0.2, least + 0.2 * np.exp(np.minimum((q - least - 0.2) / 0.2, 0)), q)
        thin = ease(least, least + 0.55, q)
        h = np.asarray(h) * (0.25 + 0.75 * thin) - 0.020 * self.unit * (1 - thin) * ease(0, 0.15, a / self.spec.chord)
        # It lies on the body at its front, where the back's and breast's feathers close over it.
        c = self.spec.chord
        on = ease(-0.05, 0.13, a / c)
        g = np.asarray(h) * on - 0.012 * c * (1 - on)
        # Farther back it is flatter than what is under it: bent no tighter than at the shoulder, and its two sides meet over the rump.
        wide = np.maximum(r[..., 0], self.loft.frame(self.loft.s_of(self.spec.wrist[0]))[3][0] * 0.95)
        up = np.where(np.cos(q) > 0, r[..., 1], r[..., 2]) + g
        x = (wide + g) * np.sin(q) + r[..., 0] - wide
        # Keep the folded tips on their own side of the rump, even when tucked
        # under the mantle. An exponential falloff rounded both sides to x = 0.
        least = np.maximum(0.002 * c, 0.012 * c + g)
        x = np.where(x < 2 * least, least + least / (1 + np.maximum(0, 2 - x / least)), x)
        return C + x[..., None] * X + (up * np.cos(q))[..., None] * U

    def fold_wing(self):
        sp, c = self.spec, self.spec.chord
        np_, ns = sp.primaries, sp.secondaries
        total = np_ + ns
        th = c * 0.0010
        deep = sp.wing_deep * c
        for j in range(total):                       # from the outermost primary, which is lowest and undermost, in and up
            primary = j < np_
            x = j / (total - 1)
            if primary:
                i = np_ - j
                name = f'P{i}'
                p = (i - 1) / (np_ - 1)
                base = np.array([(0.05 + 0.15 * p) * c, -deep * (0.03 + 0.30 * (1 - p))])
                reach = c * sp.primary_shape(p)
                tip = np.array([reach, -deep * (0.20 + 0.22 * (1 - p))])
                wide = c * sp.primary_wide
                point = sp.primary_point
            else:
                i = j - np_ + 1
                name = f'S{min(i, 10)}'
                p = (i - 1) / (ns - 1)
                base = np.array([(0.05 + 0.34 * p) * c, -deep * (0.34 + 0.55 * p)])
                reach = c * (sp.fold_secondary + (0.02 if i <= ns - 3 else -0.045 * (i - ns + 2)))
                tip = np.array([reach, -deep * (0.40 + 0.48 * p)])
                wide = c * sp.secondary_wide
                point = 0.22
            d = tip - base
            self.vane(name, base, math.atan2(d[1], d[0]), float(np.linalg.norm(d)), wide, self.folded, layer=th * j, sweep=-0.02, point=point, bend=0.0, tuck=c * 0.004)
        top = th * total
        # Coverts, each row over the one behind it.
        for row, (n, reach0, reach1, long, wide, name) in enumerate(((ns, 0.36, 0.55, 0.30, 0.085, 'greater'),)):
            for i in range(n):
                p = i / (n - 1)
                tip = np.array([(reach0 + (reach1 - reach0) * p) * c, -deep * (0.03 + 0.80 * p)])
                l = long * c
                ang = 0.10 - 0.12 * p
                self.vane(name, tip - l * np.array([math.cos(ang), math.sin(ang)]), ang, l, c * sp.greater_wide, self.folded, layer=top + th * (1 + i * 0.5), point=0.2, rows=8, tuck=c * 0.004)
        for i in range(4):
            tip = np.array([(0.31 + 0.022 * i) * c, deep * (0.02 - 0.05 * i)])
            self.vane('primary covert', tip - np.array([0.2 * c, 0]), 0.0, 0.2 * c, 0.045 * c, self.folded, layer=top * 0.55 + th * i, point=0.3, rows=7)
        self.scales([(0.31, 0.49, 0.15, 'median'), (0.275, 0.45, 0.13, 'median')], top + th * 6, deep)
        self.scales([(0.24 - 0.027 * i, 0.40 - 0.030 * i, 0.10 - 0.0025 * i, 'lesser') for i in range(13)], top + th * 8, deep)
        # The scapulars, from the back over the wing's upper edge.
        r_ = lambda m, x: self.rng.normal(0, x, m)
        n = sp.scapulars * 2
        for i in range(n):
            m, f = 10, 1 - i / n
            a = (-0.10 + 0.46 * f) * c + r_(m, 0.012 * c)
            d = -deep * (0.74 + np.linspace(0, 0.62, m) + r_(m, 0.02))
            self.patch(a, d, np.full(m, (0.15 - 0.05 * (1 - f)) * c), 'scapular', top * f + th * (10 + (n - i) * 0.6))

    def scales(self, rows, height, deep):
        """Rows of small coverts on the folded wing: each (how far back its tips are at the bottom, at the top, how long, which)."""
        c, th = self.spec.chord, self.spec.chord * 0.0010
        for i, (lo, hi, long, kind) in enumerate(rows):
            m = max(6, int(deep / c * 1.05 / (long * 0.27)))
            p = (np.arange(m) + 0.5 * (i % 2)) / m
            a = (lo + (hi - lo) * p - long) * c + self.rng.normal(0, 0.010 * c, m)
            self.patch(a, deep * (0.09 - 1.0 * p) + self.rng.normal(0, 0.006 * c, m), np.full(m, long * c) * self.rng.uniform(0.9, 1.12, m), kind, height + th * i * 0.8)

    def patch(self, a, d, F, kind, height, place=None, bone='body', flip=False, turn=None, wide=0.48):
        """Contour feathers on a wing's plane, their quills at (a, d), pointing along its first axis (or by `turn`)."""
        sp, r, n, rows = self.spec, self.rng, len(a), 6
        place = place or self.folded
        f, w = np.linspace(0, 1, rows), np.array([-1.0, 0, 1])
        tilt = r.normal(0, 0.06, n) + (0 if turn is None else turn)
        x, y = F[:, None, None] * f[None, :, None], F[:, None, None] * wide / 2 * w[None, None]
        co, si = np.cos(tilt)[:, None, None], np.sin(tilt)[:, None, None]
        P = np.stack([a[:, None, None] + x * co - y * si, d[:, None, None] + x * si + y * co], -1)
        h = np.broadcast_to(np.asarray(height, float), (n,))[:, None, None] + F[:, None, None] * (0.022 * f[None, :, None] - 0.03 * (1 - f[None, :, None]) - 0.03 * w[None, None] ** 2) * np.ones((1, rows, 3))
        v = place(P, h)
        e = float(F.mean()) * 1e-2
        A, B, O = place(P + [e, 0], h) - v, place(P + [0, e], h) - v, place(P, h + e) - v
        nn = unit(np.cross(A, B))
        nn = np.where(((nn * O).sum(-1) < 0)[..., None], -nn, nn) * (-1 if flip else 1)
        cells = r.integers(0, 4, n)
        box = np.array([cell(int(i)) for i in range(CONTOURS)])[cells]
        uv = np.stack([box[:, 0, None, None] + (box[:, 2] - box[:, 0])[:, None, None] * (w[None, None] + 1) / 2 * np.ones((1, rows, 1)),
                       box[:, 1, None, None] + (box[:, 3] - box[:, 1])[:, None, None] * f[None, :, None] * np.ones((1, 1, 3))], -1)
        c = sp.covert(kind, np.broadcast_to(f[None, :, None], h.shape), np.broadcast_to(w[None, None], h.shape), P / sp.chord) * r.uniform(0.92, 1.08, n)[:, None, None, None]
        g = grid_faces(rows, 3)
        F3 = (g[None] + (np.arange(n) * rows * 3)[:, None, None]).reshape(-1, 3)
        v3, n3 = v.reshape(-1, 3), nn.reshape(-1, 3)
        fn = np.cross(v3[F3[:, 1]] - v3[F3[:, 0]], v3[F3[:, 2]] - v3[F3[:, 0]])
        bad = (fn * n3[F3[:, 0]]).sum(-1) < 0
        F3[bad] = F3[bad][:, ::-1]
        bones = bone if isinstance(bone, str) else np.repeat(np.asarray(bone, object), rows * 3)
        self.both('feathers', v3, F3, n3, uv.reshape(-1, 2), c.reshape(-1, 3), bones)

    # The wing spread

    def wing_plan(self):
        sp = self.spec
        b = sp.halfspan
        S, E, W, H = (np.array(p, float) * b for p in sp.plan)
        return dict(S=S, E=E, W=W, H=H, b=b)

    def spread(self, P, h):
        """The spread wing's plane: (out from the shoulder, forward) to space, arched along and across."""
        sp, L = self.spec, self.loft
        b = sp.halfspan
        s0 = L.s_of(sp.shoulder[0])
        C, T, U, r = L.frame(s0)
        o, f = P[..., 0], P[..., 1]
        x = np.clip(o / b, -0.2, 1.3)
        # Round the buried ends into each shoulder so the mirrored roots never
        # form a second wing surface through the middle of the back.
        inset = 0.26 * r[0]
        span = r[0] * 0.62 + np.where(o < 0, inset * np.tanh(o / inset), o)
        if sp.name == 'hummingbird':
            # The secondaries narrow sharply at the base of a hovering wing.
            # A full chord here would sweep through the throat on each reversal.
            span += 0.23 * r[0]
            f = f * (0.24 + 0.76 * ease(0.0, 0.36, x))
        lift = b * (sp.rise * x - sp.arch * x ** 2)
        camber = -0.10 * np.clip(-f, 0, None) ** 2 / (0.4 * b)
        return C + X * span[..., None] + U * (r[1] * sp.shoulder[1] + lift + camber + np.asarray(h))[..., None] - T * f[..., None]

    def edge(self, o):
        """The leading edge of the spread wing, by how far out."""
        W = self.wing_plan()
        S, w, H = W['S'], W['W'], W['H']
        pts = np.array([S + [-0.1 * W['b'], -0.02 * W['b']], S, (S + w) / 2 + [0, 0.004 * W['b']], w, H, H + [0.1 * W['b'], -0.07 * W['b']]])
        return np.interp(o, pts[:, 0], pts[:, 1])

    def spread_wing(self):
        sp, r = self.spec, self.rng
        W = self.wing_plan()
        b, S, E, w, H = W['b'], W['S'], W['E'], W['W'], W['H']
        n1, n2 = sp.primaries, sp.secondaries
        th = b * 0.0005
        out, back = lambda deg: math.radians(deg - 90), None
        plan = []
        for i in range(n1, 0, -1):
            p = (i - 1) / (n1 - 1)
            a = sp.fan[1] + (sp.fan[2] - sp.fan[1]) * p ** 0.9
            plan.append((f'P{i}', w + (H - w) * p, a, b * sp.spread_primary(p), b * sp.primary_spread_wide, 'hand', 'under primary', sp.primary_point))
        for i in range(1, n2 + 1):
            p = (i - 1) / (n2 - 1)
            at = w + (E - w) * min(1, p * 1.25) if p <= 0.8 else E + (S - E) * (p - 0.8) / 0.2 * 0.55
            a = sp.fan[1] + (sp.fan[0] - sp.fan[1]) * p ** 0.7
            plan.append((f'S{min(i, 10)}', at, a, b * sp.spread_secondary(p), b * sp.secondary_spread_wide, 'forearm' if p < 0.85 else 'arm', 'under secondary', 0.2))
        thick = lambda P: sp.thick * b * np.clip(1 - P[..., 0] / (H[0] * 1.15), 0.12, 1)
        def airfoil(P, side):
            back_ = self.edge(P[..., 0]) - P[..., 1]
            x = np.clip(back_ / (0.42 * b), 0, 1)
            return side * thick(P) * np.sqrt(x) * (1 - x) ** 1.5 * 2.2
        def cover(P, h, side):
            # Roll the quills under the leading edge. Clamping them all to the
            # edge collapsed triangles onto a line and gave them zero normals.
            edge = self.edge(P[..., 0])
            d = (edge - P[..., 1]) / b
            # Match position and slope where the flat part meets the roll.
            back = np.where(d < 0.025, 0.025 / (1 + np.maximum(0, 1 - d / 0.025)), d)
            Q = np.stack([P[..., 0], edge - back * b], -1)
            on = ease(0, 0.05, back)
            height = airfoil(Q, side) * (0.78 + 0.22 * on) + side * h * on
            return self.spread(Q, height)
        top = lambda P, h: cover(P, h, 1)
        low = lambda P, h: cover(P, h, -1)
        for j, (name, at, a, long, wide, bone, under, point) in enumerate(plan):
            self.vane(name, at, out(a), long, wide, self.spread, layer=th * j, sweep=-sp.sweep if name[0] == 'P' else -0.03, point=point, bone=bone, under=under, bend=-0.035 if name[0] == 'P' else 0.0, rows=15)
            # Its covert, over its quill and under it.
            share = sp.covert_share[0] if name[0] == 'P' else sp.covert_share[1]
            self.vane('primary covert' if name[0] == 'P' else 'greater', at + np.array([0, 0.012 * b]), out(a), long * share, wide * 1.05, top, layer=th * (j + 4), point=0.25, bone=bone, rows=8)
            self.patch(np.array([at[0]]), np.array([at[1]]), np.array([long * share * 0.95]), 'under', th * 3 - 0 * th * j, place=low, bone=[bone], flip=True, turn=out(a), wide=wide / (long * share) * 1.5)
        for i in range(3):
            self.vane('alula', w + np.array([0.0 + 0.012 * i, 0.012 - 0.006 * i]) * b, out(64 - 5 * i), b * (0.15 - 0.02 * i), b * 0.028, top, layer=th * (len(plan) + 6 + i), point=0.4, bone='hand', rows=7)
        # The rest of its coverts, in rows from the back forward to the leading edge and round it.
        rows = sp.covert_rows
        for place, kind, flip in ((top, None, False), (low, 'under', True)):
            for i in range(rows):
                x = 1 - i / (rows - 1)                    # 1 over the quills, 0 at the leading edge
                long = b * (0.075 + 0.055 * x) * sp.covert_long
                m = int((H[0] + 0.06 * b) / (long * 0.34))
                o = (np.arange(m) + 0.5 * (i % 2)) / m * (H[0] + 0.06 * b) - 0.04 * b
                line = np.interp(o, [S[0], E[0], w[0], H[0]], [S[1] * 0.4 + E[1] * 0.6, E[1], w[1], H[1]])
                f0 = self.edge(o)
                f_ = f0 + (line - f0 + 0.01 * b) * x - 0.001 * b
                a = np.interp(o, [0, E[0], w[0], H[0] + 0.05 * b], [sp.fan[0], sp.fan[0] + 6, sp.fan[1] + 14, sp.fan[2] - 6])
                bone = np.where(o < E[0], 'arm', np.where(o < w[0], 'forearm', 'hand'))
                F, hand = np.full(m, long) * r.uniform(0.93, 1.07, m), o > w[0] - 0.03 * b
                for some, which in ((~hand, kind or ('median' if i <= sp.median_rows - 1 else 'lesser')), (hand, kind or 'primary')):
                    self.patch(o[some], f_[some], F[some], which, th * (18 + i * 2), place=place, bone=list(bone[some]), flip=flip, turn=np.radians(a[some] - 90))
        # The two surfaces meet at the leading edge. Overlap the elbow and wrist:
        # a single strip split by the exporter would unzip when the bones turn.
        for bone, start, end in (('arm', -0.06 * b, E[0]), ('forearm', E[0], w[0]), ('hand', w[0], H[0])):
            lap = 0.025 * b
            o, x = np.meshgrid(np.linspace(start - lap, end + lap, 12), np.linspace(0, 1, 9) ** 2, indexing='ij')
            depth = np.interp(o, [0, E[0], w[0], H[0]], [0.16 * b, 0.19 * b, 0.085 * b, 0.024 * b])
            # Recess the part past the joint, including its edge, inside its neighbor.
            lap_weight = ease(0, lap, np.maximum(start - o, o - end))
            P = np.stack([o, self.edge(o) - 0.014 * b * lap_weight - x * depth], -1)
            for kind, side in (('lesser', 1), ('under', -1)):
                v = self.spread(P, airfoil(P, side) * (1 - 0.55 * lap_weight))
                # Smoothly roll the upper surface into the lower one along the front.
                n = unit(np.cross(np.gradient(v, axis=0), np.gradient(v, axis=1)))
                n *= side
                n[:, 0] = unit(np.cross(np.gradient(v[:, 0], axis=0), [0, 1, 0]))
                z = np.zeros(o.shape)
                c = sp.covert(kind, z + 0.5, z, P / sp.chord) * (0.9 - 0.35 * x[..., None])
                self.both('bare', v, grid_faces(*o.shape), n, None, c.reshape(-1, 3), bone)

    # ---- the bare parts

    def eyes(self):
        sp, h = self.spec, self.head
        R = self.eyer
        look, up = h['look'], h['up']
        at = self.eye - look * R * sp.eye[5]
        def paint(a):
            pupil, rim = sp.pupil, 1.12
            c = np.where((a < pupil)[:, None], 0.0015, sp.iris(np.clip((a - pupil) / (rim - pupil), 0, 1)))
            return np.where((a > rim)[:, None], np.asarray(sp.lid) * 0.5, c)
        # A thin spherical lid rotates around the eye, hidden under the brow at rest.
        axis = unit(np.cross(look, up))
        self.info['lid'] = axis.tolist()
        a, b = np.meshgrid(np.linspace(1.16, 3.48, 13), np.linspace(-1.18, 1.18, 17), indexing='ij')
        gaze = np.cos(a)[..., None] * look + np.sin(a)[..., None] * np.cross(axis, look)
        cap = gaze * np.cos(b)[..., None] + axis * np.sin(b)[..., None]
        # Lay the oval rim on the eyeball. A planar ellipse sinks through
        # the cornea at the top and bottom, leaving two detached crescents.
        fw = unit(h['fwd'] - (h['fwd'] @ look) * look)
        a = np.linspace(0, 2 * np.pi, 40, endpoint=False)[:, None]
        arc = 0.86 * (np.cos(a) * fw + sp.eye[6] * np.sin(a) * np.cross(look, fw))
        radial = arc + np.sqrt(1 - (arc * arc).sum(-1, keepdims=True)) * look
        across = unit(np.cross(radial, np.roll(radial, -1, axis=0) - np.roll(radial, 1, axis=0)))
        b = np.linspace(0, 2 * np.pi, 8, endpoint=False)[:, None]
        n = np.cos(b) * radial[:, None] + np.sin(b) * across[:, None]
        ring = at + R * (0.99 * radial[:, None] + sp.lid_wide * n)
        faces = grid_faces(len(a) + 1, len(b), True) % (len(a) * len(b))
        # Continue the skin back into the socket, over the edge of the moving
        # lid. Only the cornea inside the rim should catch a highlight.
        opening = np.arcsin(np.linalg.norm(arc, axis=1))[:, None]
        angle = opening + (1.78 - opening) * np.linspace(0, 1, 5)
        skin = np.cos(angle)[..., None] * look + np.sin(angle)[..., None] * unit(arc)[:, None]
        socket = at + R * 1.045 * skin
        sides = grid_faces(len(a) + 1, skin.shape[1]) % (len(a) * skin.shape[1])
        for side, name in ((1, 'left'), (-1, 'right')):
            m = np.array([side, 1, 1])
            bone = f'lid {name}'
            self.bones.append((bone, 'head', at * m))
            self.add('bare', (at + cap * R * 1.015) * m, grid_faces(*cap.shape[:2]), cap * m, None, sp.lid, bone)
            self.ball('eye', at * m, R * 1.0, n=30, bone='head', axis=look * m, paint=paint)
            self.add('bare', ring * m, faces, n * m, None, sp.lid, 'head')
            self.add('bare', socket * m, sides, skin * m, None, np.asarray(sp.lid) * 0.65, 'head')

    def bill(self):
        """The bill, from the curves of its ridge, its edge and its keel, each (forward, up) in bill lengths from its base."""
        sp, h = self.spec, self.head
        L = sp.bill
        C, T, U, _ = self.loft.frame(0.0)
        tip = sp.bill_drop
        fwd = -T * math.cos(tip) - U * math.sin(tip)
        up = U * math.cos(tip) - T * math.sin(tip)
        C = C + U * sp.bill_up * self.unit + h['fwd'] * self.snout
        t = np.linspace(0, 1, 26)
        a = np.linspace(0, np.pi, 13)
        def half(ridge, edge, wide, color, lower):
            R, M = (catmull(np.array(q), t * (len(q) - 1)) for q in (ridge, edge))
            w = np.interp(t, *np.array(wide).T)
            y = np.sin(a) ** 0.85
            x = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** 0.8
            side = M[:, None] + (R - M)[:, None] * y[None, :, None]
            v = C + (x[None] * w[:, None] * L)[..., None] * X + side[..., :1] * L * fwd + side[..., 1:] * L * up
            # Close the mandible across the mouth, darkening the cutting edge.
            # A second reversed copy of the outer surface showed through the tip.
            inner = C + (x[None, -2:0:-1] * w[:, None] * L)[..., None] * X + M[:, None, :1] * L * fwd + M[:, None, 1:] * L * up
            v = np.concatenate([v, inner], 1)
            F = grid_faces(len(t), v.shape[1], True)
            c = color(np.repeat(t, v.shape[1]), np.tile(np.r_[y, y[-2:0:-1]], len(t)))
            shade = np.r_[0.30 + 0.70 * ease(0, 0.28, y), np.full(len(y) - 2, 0.08)]
            c = c * np.tile(shade, len(t))[:, None]
            self.add('bill', v, F[:, ::-1] if lower else F, None, None, c, 'head')
        half(sp.culmen, sp.tomium, sp.bill_wide, lambda t_, y: sp.bill_color(t_, y, True), False)
        half(sp.gonys, sp.tomium_low, [(p, q * 0.92) for p, q in sp.bill_wide], lambda t_, y: sp.bill_color(t_, y, False), True)
        # The nostrils.
        if sp.nostril:
            tz, ty, s = sp.nostril
            w = np.interp(tz, *np.array(sp.bill_wide).T)
            for side in (1, -1):
                self.ball('bare', C + (side * w * L * sp.nostril_out) * X + tz * L * fwd + ty * L * up, np.array([0.25, 0.6, 1.0]) * s * L, (0.004, 0.003, 0.003), 8, 'head')
        self.mouth = (C, fwd, up)

    def toe(self, path, r, claw, color, nail, bone='body'):
        """A toe along a path of points, padded and scaled, and the claw on its end."""
        def grip(points, radii):
            if self.pose == 'perched':
                # Follow the cylinder even between control points and where the
                # claw curls inward. Leave room for the pad and the breathing motion.
                R = self.spec.perch
                center = np.array([self.ground - R, self.spec.foot * self.unit])
                delta = points[:, 1:] - center
                gap = np.linalg.norm(delta, axis=1) - (R * 1.015 + radii)
                points[:, 1:] -= np.minimum(0, gap)[:, None] * unit(delta)

        P = catmull(np.array(path), np.linspace(0, len(path) - 1, 34))
        t = np.linspace(0, 1, 34)
        rad = r * (1.0 - 0.32 * t) * (1 + 0.11 * np.abs(np.sin(t * np.pi * 8)) ** 0.6 - 0.05)
        ringed = np.asarray(color) * (0.80 + 0.28 * np.abs(np.sin(t * np.pi * 8)))[:, None]
        grip(P, rad)
        self.tube('bare', P, rad, ringed, 9, bone)
        d = unit(P[-1] - P[-4]); down = claw[1]
        long = claw[0]
        s = np.linspace(0, 1, 12)
        C = P[-1] - d * r * 0.5 + long * (np.sin(s * 1.5) * 0.72)[:, None] * d + long * (1 - np.cos(s * 1.5))[:, None] * 0.62 * down
        # Keep the last ring wider than one step of the packed positions.
        taper = r * 0.72 * (1 - s) ** 0.75 + max(1e-6, r * 0.001)
        grip(C, taper)
        self.tube('bill', C, taper, np.asarray(nail) * np.ones((12, 1)), 9, bone)

    def legs(self):
        sp, L = self.spec, self.loft
        if self.pose == 'perched':
            k = sp.leg[0]
            hip = L.at(L.s_of(k), sp.leg[1])
            x = sp.leg[2] * self.unit
            R = sp.perch
            foot = np.array([x, self.ground, sp.foot * self.unit])          # the top of the perch
            up = np.array([0, 1.0, 0])
            heel = foot + unit(np.array([0.0, 1.0, -sp.lean])) * sp.tarsus
            self.shin(heel, foot + up * sp.toe[1] * 0.7, hip)
            c = foot - up * R                                             # the perch's middle
            r = sp.toe[1]
            for ang, long in sp.toes:
                back = abs(ang) > 90
                arc = long / (R + r)
                yaw = math.radians(ang if not back else ang - 180 * np.sign(ang))
                s = np.linspace(0, 1, 6)
                g = s * arc * (-1 if back else 1)
                path = np.stack([foot[0] + math.sin(yaw) * long * s * (1 if not back else -1) * 0.75 * np.cos(s * 0.5), c[1] + (R + r * 0.9) * np.cos(g), c[2] + (R + r * 0.9) * np.sin(g)], -1)
                end = g[-1]
                down = np.array([0, -math.cos(end), -math.sin(end)])
                for side in (1, -1):
                    m = np.array([side, 1, 1])
                    self.toe(path * m, r, (sp.claw * (1.25 if back else 1), unit(down * m)), sp.leg_color, sp.claw_color)
        elif sp.legs_flying:
            k, x = sp.legs_flying
            C, T, U, rad = L.frame(L.s_of(k))
            knee = L.at(L.s_of(k), np.pi - 0.45)
            for side in (1, -1):
                m = np.array([side, 1, 1])
                foot = knee + T * sp.tarsus * 0.95 - U * rad[2] * 0.02
                self.shin(knee, foot, knee - T * sp.tarsus * 0.2 + U * rad[2] * 0.3, only=side)
                for ang, long in sp.toes:
                    back = abs(ang) > 90
                    yaw = math.radians(ang if not back else 0) * 0.45
                    s = np.linspace(0, 1, 6)[:, None]
                    curl = np.sin(s * 1.9)
                    path = foot + T * long * (0.62 * np.sin(s * 1.7)) * (1 if not back else 0.4) - U * long * 0.55 * (1 - np.cos(s * 1.9)) * (1 if not back else 1.1) + X * np.sin(yaw) * long * s
                    self.toe(path * m, sp.toe[1], (sp.claw, unit((-U - T * 0.8) * m)), sp.leg_color, sp.claw_color)

    def shin(self, heel, foot, hip, only=None):
        """The tarsus, with its scutes, and the feathered leg over it."""
        sp = self.spec
        t = np.linspace(0, 1, 40)
        P = heel + (foot - heel) * t[:, None]
        r = sp.toe[2] * (1 + 0.22 * ease(0.12, 0, t) + 0.25 * ease(0.86, 1, t))
        scute = np.abs(np.sin(t * np.pi * 9)) ** 0.5
        thigh = catmull(np.array([hip, hip + (heel - hip) * 0.55, heel + (foot - heel) * sp.boot]), np.linspace(0, 2, 14))
        for side in ((1, -1) if only is None else (only,)):
            m = np.array([side, 1, 1])
            self.tube('bare', P * m, r * (0.95 + 0.07 * scute), np.asarray(sp.leg_color) * (0.72 + 0.32 * scute)[:, None], 12, squash=1.2)
            # The leg's feathers, in rings from its foot up.
            s = np.linspace(1.0, 0.0, 11)
            wide = sp.thigh * self.unit * (0.30 + 0.70 * (1 - s) ** 0.8)
            path = catmull(thigh, s * 13)
            self.tube('bare', path[:7] * m, wide[:7] * 0.8, np.asarray(sp.thigh_color) * 0.6, 10)
            for i in range(7 if sp.thigh_long else 0):
                d = unit(thigh[min(13, int(s[i] * 13) + 1)] - thigh[max(0, int(s[i] * 13) - 1)])
                a0 = unit(np.cross(d, [0.2, 0.1, 1])); b0 = np.cross(d, a0)
                n = 15
                a = (np.arange(n) + 0.5 * (i % 2)) / n * 2 * np.pi
                out = np.cos(a)[:, None] * a0 + np.sin(a)[:, None] * b0
                l = sp.thigh_long * self.unit
                self.tufts(path[i] + out * wide[i] * 0.85, d + out * 0.12, out, np.full(n, l) * self.rng.uniform(0.8, 1.15, n), sp.thigh_color, m, wide=0.36)

    def tufts(self, base, d, out, F, color, m=np.ones(3), bone='body', wide=0.5, curl=0.0, tip=None, path=None, face=None):
        """Loose feathers from `base` along `d`, facing `out`."""
        n, rows = len(base), 6 if path is None else path.shape[1]
        d = unit(d); side = unit(np.cross(d, out)); out = np.cross(side, d)
        f, w = np.linspace(0, 1, rows), np.array([-1.0, 0, 1])
        F = np.asarray(F, float)
        v = 0 if path is not None else base[:, None, None] + F[:, None, None, None] * (f[None, :, None, None] * d[:, None, None] + (wide / 2 * w)[None, None, :, None] * side[:, None, None]
            - (0.06 * w ** 2)[None, None, :, None] * out[:, None, None] - curl * (f ** 2)[None, :, None, None] * out[:, None, None])
        nn = None if path is not None else np.broadcast_to(out[:, None, None], v.shape)
        if path is not None:
            side = unit(np.cross(np.gradient(path, axis=1), face))
            v = path[:, :, None] + ((np.asarray(wide) * F / 2)[:, None, None] * w[None, None])[..., None] * side[:, :, None]
            nn = np.broadcast_to(face[:, :, None], v.shape)
        plain = CONTOURS - len(self.spec.speckles)
        box = np.array([cell(int(i)) for i in range(plain)])[self.rng.integers(0, plain, n)]
        uv = np.stack([box[:, 0, None, None] + (box[:, 2] - box[:, 0])[:, None, None] * (w[None, None] + 1) / 2 * np.ones((1, rows, 1)), box[:, 1, None, None] + (box[:, 3] - box[:, 1])[:, None, None] * f[None, :, None] * np.ones((1, 1, 3))], -1)
        c = np.asarray(color, float)
        c = np.broadcast_to(c if c.ndim == 1 else c[:, None, None], (n, rows, 3, 3)).copy()
        if tip is not None:
            k = ease(0.6, 0.9, f)[None, :, None, None]
            c = c * (1 - k) + np.asarray(tip) * k
        c *= self.rng.uniform(0.9, 1.1, n)[:, None, None, None]
        g = grid_faces(rows, 3)
        faces = (g[None] + (np.arange(n) * rows * 3)[:, None, None]).reshape(-1, 3)
        v3, n3 = (v * m).reshape(-1, 3), (nn * m).reshape(-1, 3)
        fn = np.cross(v3[faces[:, 1]] - v3[faces[:, 0]], v3[faces[:, 2]] - v3[faces[:, 0]])
        bad = (fn * n3[faces[:, 0]]).sum(-1) < 0
        faces[bad] = faces[bad][:, ::-1]
        self.add('feathers', v3, faces, n3, uv.reshape(-1, 2), c.reshape(-1, 3), bone)

    def crest(self, k0, k1, wide, apex, long, color, count=320):
        """Swept crown feathers. The longest grow on the centerline, the shorter ones blend into the nape."""
        L, r, h = self.loft, self.rng, self.head
        k = r.uniform(k0, k1, count)
        q = r.uniform(-wide, wide, count)
        s = L.s_of(k)
        R, up, back = h['r'], h['up'], -h['fwd']
        n = L.normal(s, q)[0]
        root = L.at(s, q) - n * (0.055 * R)
        # The crest streams back in flight. Keep the tips separate even at the highest point.
        u, side = (k - k0) / (k1 - k0), q / wide
        raised = (1 - 0.63 * side ** 2) * (1 - 0.52 * (2 * u - 1) ** 2) * r.uniform(0.65, 1.04, count)
        height = (apex[1] - 0.90) * (0.28 if self.pose == 'flying' else 1)
        reach = -apex[0] + (0.65 if self.pose == 'flying' else 0)
        tip = self.eye * [0, 1, 1] + R * (
            (0.88 + height * raised - 0.30 * side ** 2)[:, None] * up
            + (reach + 0.90 * (u - 0.5) + r.normal(0, 0.10, count))[:, None] * back
            + (side * (0.65 - 0.44 * raised) + r.normal(0, 0.034, count))[:, None] * X)
        t = np.linspace(0, 1, 8)[None, :, None]
        control = 0.5 * (root + tip) + R * (0.32 * n - 0.26 * back)
        path = root[:, None] * (1 - t) ** 2 + 2 * control[:, None] * t * (1 - t) + tip[:, None] * t ** 2
        face = unit(n[:, None] * (1 - t) + (up + side[:, None] * X * 1.3)[:, None] * t)
        F = np.linalg.norm(tip - root, axis=1)
        tint = color(k, np.abs(q)) * r.uniform(0.76, 1.18, count)[:, None]
        self.tufts(root, tip - root, n, F, tint, bone='head', wide=long * R / F, path=path, face=face)

    def build(self):
        sp = self.spec
        self.under()
        self.coat()
        self.eyes()
        self.bill()
        self.tail()
        self.legs()
        if self.pose == 'perched':
            self.fold_wing()
        else:
            self.spread_wing()
        sp.extras(self)
        return self
