"""
The boots: an upper lofted over a last, armored at the shin, toe and instep, on a cleated sole. The left one is made,
and the right mirrored. The foot's own frame is in millimeters from under the ankle: X to his left, Y up from the ground, Z to the toe.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates

import studio
from maps import bell, noise, smooth
from module import Mesh, halves, joined, unit
from suit import stitch
from trappings import ALLOY, LEATHER, PANEL, UP, Ground, Piece, groove, lattice, only, outward, rivet

SEAM = 1.72                                                                             # radians round from the front


def curve(*points):
    x, y = zip(*points)
    return PchipInterpolator(x, y, extrapolate=True)


class Last:
    """What the boot is made over: a foot's shape, and his leg."""
    half = curve((0, 0), (0.012, 14), (0.05, 25), (0.12, 32), (0.24, 35), (0.4, 37), (0.55, 42), (0.70, 48), (0.80, 47.5), (0.88, 42), (0.94, 33), (0.98, 22), (1, 9))
    mid = curve((0, -4), (0.3, -3), (0.5, -5), (0.7, -9), (0.85, -14), (1, -20))
    top = curve((0, 60), (0.06, 82), (0.2, 118), (0.36, 122), (0.45, 108), (0.55, 90), (0.66, 76), (0.78, 68), (0.88, 63), (0.94, 59), (0.98, 53), (1, 47))
    bottom = curve((0, 26), (0.3, 25), (0.45, 20), (0.6, 14), (0.75, 13), (0.88, 16), (1, 23))   # the top of the sole

    def __init__(self, fig, suit):
        old = fig.mesh("body / Boot")
        P = old.P[old.P[:, 0] > 0]
        self.A, toes, self.K = fig.joint["footL"], fig.joint["toesL"], fig.joint["shinL"]
        d = (toes - self.A) * [1, 0, 1]
        self.z = unit(d)
        self.x = np.cross(UP, self.z)
        self.o = np.array([self.A[0], P[:, 1].min(), self.A[2]])
        q = self.local(P)
        self.heel, self.toe = q[:, 2].min() + 2, q[:, 2].max()
        self.k = (self.toe - self.heel) / 290
        # His leg, from the ankle up, as far round as it is.
        self.low = max(suit.P[:, 1].min() + 0.012 - self.o[1], 0.13) * 1000
        shin = only(fig, suit, "(thigh|shin|foot).*L$", 1)
        leg = Ground(shin)
        self.high = 400.0
        q = self.local(shin.P[np.unique(shin.F)])
        rows = np.arange(self.low, self.high + 1, 20)
        mid = np.array([(s.min(0) + s.max(0)) / 2 for s in (q[np.abs(q[:, 1] - y) < 16] for y in rows)])
        self.middle = [np.polyfit(rows, mid[:, c], 2) for c in (0, 2)]
        th, ys = np.linspace(0, 2 * np.pi, 97), np.linspace(self.low, self.high, 40)
        r = np.array([[leg.out(self.world(self.core(y)[None])[0], self.x * np.sin(t) + self.z * np.cos(t), 0.12) * 1000 for y in ys] for t in th[:-1]])
        r = gaussian_filter(np.maximum(r, 34 * self.k), (3, 1.5), mode=("wrap", "nearest"))
        self.r = np.concatenate([r, r[:1]])

    def local(self, P):
        d = P - self.o
        return np.stack([d @ self.x, d @ UP, d @ self.z], -1) * 1000

    def world(self, q):
        return self.o + (q[..., :1] * self.x + q[..., 1:2] * UP + q[..., 2:] * self.z) / 1000

    def core(self, y):
        """The middle of his leg, y mm up."""
        y = np.asarray(y, float)
        x, z = (np.polyval(c, np.clip(y, self.low, self.high)) * smooth(10, self.low, y) for c in self.middle)
        return np.stack([x, y, z], -1)

    def leg(self, q):
        """How far outside the shaft a point is."""
        y = np.clip(q[..., 1], self.low, self.high)
        c = self.core(q[..., 1])
        dx, dz = q[..., 0] - c[..., 0], q[..., 2] - c[..., 2]
        g = [np.mod(np.arctan2(dx, dz), 2 * np.pi) / (2 * np.pi) * (len(self.r) - 1), (y - self.low) / (self.high - self.low) * (self.r.shape[1] - 1)]
        r = map_coordinates(self.r, g, order=1, mode="nearest")
        slack = 5.5 + 3.5 * smooth(230, 330, q[..., 1]) + 3.0 * smooth(170, 120, q[..., 1])
        r = r * (1 - 0.38 * smooth(118, 55, q[..., 1]) - 0.3 * smooth(55, 25, q[..., 1]))
        return np.maximum(np.hypot(dx, dz) - r - slack, 22 - q[..., 1])

    def foot(self, q):
        u = np.clip((q[..., 2] - self.heel) / (self.toe - self.heel), 0.0005, 0.9995)
        w, top, low = self.half(u) * self.k, self.top(u) * (0.35 + 0.65 * self.k), self.bottom(u)
        rise = np.clip((q[..., 1] - low) / (top - low), 0, 1)
        # Fullest low down, and drawn in over the instep.
        w = np.maximum(w * (1 - 0.30 * smooth(0.25, 1.1, rise) * smooth(0.95, 0.6, u) + 0.03 * bell(rise - 0.25, 0.2)), 0.5)
        x = np.abs(q[..., 0] - self.mid(u) * self.k) / w
        h = np.maximum((top - low) * 0.62, 1)
        y = (q[..., 1] - (top - h)) / h
        y = np.where(y < 0, y * 0.45, y)
        n = 2.5
        past = np.maximum(np.maximum(q[..., 2] - self.toe, self.heel - q[..., 2]), 0)
        f = ((x ** n + np.abs(y) ** n) ** (1 / n) - 1) * np.maximum(np.minimum(w, h), 24) + past
        return np.maximum(f, low - 5 - q[..., 1])

    def __call__(self, q):
        a, b = self.leg(q), self.foot(q)
        s = 26 * self.k
        t = np.clip(0.5 + 0.5 * (b - a) / s, 0, 1)
        return b * (1 - t) + a * t - s * t * (1 - t)


def loft(last, top, steps, around):
    """Points round the last: down the leg, over the ankle and out to the toe. (`steps`: mm along, `around`: how many to a loop.)"""
    k = last.k
    a, b = last.core(top), last.core(172.0)
    bend = [b, last.core(120.0) + [0, 0, 10 * k], np.array([-3, 66, 62 * k]), np.array([-6 * k, 48, 100 * k])]
    tip = np.array([last.mid(1.0) * k, 35, last.toe])
    t = np.linspace(0, 1, 200)[:, None]
    arc = (1 - t) ** 3 * bend[0] + 3 * t * (1 - t) ** 2 * bend[1] + 3 * t * t * (1 - t) * bend[2] + t ** 3 * bend[3]
    line = np.concatenate([a + (b - a) * np.linspace(0, 1, 100)[:, None], arc[1:], bend[3] + (tip - bend[3]) * np.linspace(0, 1, 100)[1:, None]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    end = s[-1]
    # Even steps, closing up toward the toe as it turns under.
    round_ = 34 * k
    n = int((end - round_) / steps)
    tail = int(np.pi / 2 * round_ / steps)
    at = np.r_[np.linspace(0, end - round_, n + 1), end - round_ * (1 - np.sin(np.linspace(0, np.pi / 2, tail + 1)[1:-1] * 0.985))]
    c = np.stack([np.interp(at, s, line[:, i]) for i in range(3)], 1)
    d = np.gradient(line, s, axis=0)
    d = unit(np.stack([np.interp(at, s, gaussian_filter(d[:, i], 14, mode="nearest")) for i in range(3)], 1))
    d[:, 0] *= 0.3
    d = unit(d)
    side = np.broadcast_to([1.0, 0, 0], d.shape)
    front = unit(np.cross(side, d))
    front *= np.sign(front[:1, 2:])
    side = unit(np.cross(front, d))
    side *= np.sign(side[:, :1])
    phi = np.linspace(-np.pi, np.pi, around + 1)[:-1]
    way = front[:, None] * np.cos(phi)[None, :, None] + side[:, None] * np.sin(phi)[None, :, None]
    lo = np.zeros(way.shape[:2])
    hi = np.full(way.shape[:2], 170.0)
    # The first way out: a coarse walk, then halving.
    r = np.zeros_like(lo)
    open_ = np.ones(lo.shape, bool)
    for step in np.arange(3, 171, 3.0):
        out = last(c[:, None] + way * step) > 0
        new = open_ & out
        hi[new], lo[new] = step, step - 3
        open_ &= ~out
    for _ in range(14):
        r = (lo + hi) / 2
        out = last(c[:, None] + way * r[..., None]) > 0
        hi, lo = np.where(out, r, hi), np.where(out, lo, r)
    q = c[:, None] + way * r[..., None]
    P = np.concatenate([q.reshape(-1, 3), tip[None]])
    m, w = len(at), around
    i, j = np.meshgrid(np.arange(m - 1), np.arange(w), indexing="ij")
    Q = np.stack([i * w + j, i * w + (j + 1) % w, (i + 1) * w + (j + 1) % w, (i + 1) * w + j], -1).reshape(-1, 4)
    rim = (m - 1) * w + np.arange(0, w, 2)
    cap = np.stack([rim, rim + 1, (m - 1) * w + (np.arange(0, w, 2) + 2) % w, np.full(w // 2, m * w)], 1)
    S = np.r_[np.repeat(at, w), end]
    F = np.r_[np.tile(np.abs(phi), m), 0]
    return P, np.r_[Q, cap], np.stack([S, F], 1), (np.interp(172.0, line[::-1, 1], s[::-1]), s[298], end)


def upper(fig, last, top, k):
    P, Q, sf, (bend, instep, end) = loft(last, top, 6.0, 64)
    HP, HQ, Hsf, _ = loft(last, top, 0.62, 640)
    toecap = end - 62 * k
    strap = bend + (instep - bend) * 0.42

    def look(s, f, y):
        around = f * 44 * k
        fabric = np.full(s.shape, LEATHER)
        h, thread = np.zeros(s.shape), np.zeros(s.shape)
        # The shin plate, drawn to a point at the instep and lapped twice.
        w = np.interp(s, [30, 90, bend - 6, bend + 34 * k], [1.18, 1.10, 0.92, 0.0])
        d = np.minimum((w - f) * 44 * k * 0.95, s - 30)
        plate = d > 0
        h += np.where(plate, 2.6 * smooth(0, 1.4, d) - 0.6 * smooth(4.6, 5.4, d) + 0.35 * smooth(8.6, 9.4, d), 0)
        fabric = np.where(plate, np.where(d < 4.9, ALLOY, PANEL), fabric)
        lames = np.mod(s + around * 0.55 - 92, 74 * k)
        h += np.where(d > 9.4, -0.9 * bell(lames - 1, 0.55) + 0.6 * smooth(16, 1, lames) * smooth(0.6, 1.6, lames), 0)
        h += np.where(d > 9.4, 0.5 * bell(around, 1.0), 0)
        # The toe cap, and three lames over the instep above it.
        t = s - toecap - 0.22 * around
        cap = t > 0
        h = np.where(cap, 2.0 * smooth(0, 1.2, t) - 0.5 * smooth(4.4, 5.2, t), h)
        fabric = np.where(cap, np.where(t < 4.8, ALLOY, PANEL), fabric)
        first, wide = strap + 17 * k, 1.12
        pitch = (toecap - first) / 3
        v = s - first + 0.18 * around
        lame = np.mod(v, pitch)
        e = np.minimum((wide - f) * 44 * k, 99)
        on = (v > 0) & (t < -1) & (e > 0) & ~plate
        h = np.where(on, np.minimum(smooth(0, 1.2, e), smooth(0, 1.0, lame)) * (0.9 + 1.5 * (1 - lame / pitch)), h)
        fabric = np.where(on, np.where((lame < 2.6), ALLOY, PANEL), fabric)
        h += np.where(on, 0.9 * rivet(lame - pitch / 2 + 4, 8, 0, e - 6, 2.2) * (np.abs(lame - pitch / 2) < 3.9), 0)
        # A strap round the ankle, over all of it, buckled outside.
        q = np.abs(s - strap)
        band = 10.5 * k
        h = np.where(q < band, h * 0.35 + 2.8 * smooth(band, band - 1.3, q), h)
        fabric = np.where(q < band, LEATHER, fabric)
        box = np.maximum(np.abs(around - 62 * k) - 9, q - band - 2.2)
        frame = box < 0
        h = np.where(frame, np.where(box > -3.2, 4.6 * smooth(0, -1.0, box), np.where(np.abs(around - 62 * k) < 1.3, 4.0, 2.8)), h)
        fabric = np.where(frame & ((box > -3.4) | (np.abs(around - 62 * k) < 1.5)), ALLOY, fabric)
        thread = np.where((q < band) & ~frame, stitch(around, q - band + 2.4), 0)
        # The quarters, sewn up the sides; the counter over the heel.
        bare = ~plate & ~cap & ~on & (q > band + 0.5)
        side = (f - SEAM) * 44 * k
        h += np.where(bare, -0.7 * bell(side, 0.6) + 0.4 * smooth(0.4, 1.4, side) * smooth(16, 6, side), 0)
        thread = np.where(bare, np.maximum(thread, stitch(s, side - 3) + stitch(s, side - 5.4)), thread)
        c = (f - 2.0) * 44 * k - 0.004 * (y - 40) ** 2 * (y > 40)
        counter = bare & (s > strap)
        h += np.where(counter, 0.9 * smooth(0, 0.9, c), 0)
        thread = np.where(counter, np.maximum(thread, stitch(y, c - 3)), thread)
        # Padding ribbed up the calf.
        calf = bare & (s > 34) & (s < strap - band - 6) & (f > 2.02)
        rib = np.abs(np.sin(np.pi * s / (11 * k)))
        h += np.where(calf, (1.5 * rib ** 0.6 - 0.9) * smooth(2.02, 2.14, f), 0)
        return fabric, h, thread
    PW, HW = last.world(P), last.world(HP)
    # What the sole covers is not made.
    u = lambda q: np.clip((q[:, 2] - last.heel) / (last.toe - last.heel), 0, 1)
    under = lambda p: p[:, 1] < last.bottom(u(p)) - 2
    Q, HQ = Q[~under(P)[Q].all(1)], HQ[~under(HP)[HQ].all(1)]
    axis = lambda c: c - last.world(np.stack([np.zeros(len(c)), np.maximum(last.local(c)[:, 1], 60), np.clip(last.local(c)[:, 2], 0, 0.62 * last.toe) * (last.local(c)[:, 1] < 90)], 1))
    Q, HQ = outward(PW, Q, axis), outward(HW, HQ, axis)
    chart = (sf[Q, 1].mean(1) > SEAM).astype(int)
    src, cut, uv = studio.unwrap(PW, Q, chart)
    e = PW[src][cut]
    area = lambda q: np.abs(np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1])) if q.shape[2] == 2 else np.linalg.norm(np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1]), axis=1)
    flat = np.concatenate([uv[cut], np.zeros((*cut.shape, 1))], 2)
    scale = np.sqrt(area(e).sum() / area(flat).sum()) * 1000
    ab = np.c_[sf, P[:, 1]]
    Hab = np.c_[Hsf, HP[:, 1]]
    HN = Mesh(HW, halves(HQ)).N
    HW = HW + HN * (look(*Hab.T)[1] / 1000)[:, None]
    PN = Mesh(PW, halves(Q)).N                                                         # (whole, before it was cut)
    pieces = []
    for c in (0, 1):                                                                   # packed apart, the two charts
        on = (sf[src[cut], 1].mean(1) > SEAM) == bool(c)
        ids, back = np.unique(cut[on], return_inverse=True)
        p = Piece(None, f"upper {c}", look, (PW[src[ids]], back.reshape(-1, 4), uv[ids] * scale, ab[src[ids]]), (HW, HQ, Hab))
        p.N = PN[src[ids]]
        pieces.append(p)
    return pieces


def sole(last, k):
    """A welt, a rand and cleats."""
    def outline(n, out):
        # Round the last's own edge, evenly.
        a = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, 2000))
        z = last.heel + a * (last.toe - last.heel)
        w, m = last.half(a) * k, last.mid(a) * k
        p = np.concatenate([np.stack([m + w, z], 1), np.stack([m - w, z], 1)[-2:0:-1]])
        p = np.stack([gaussian_filter(p[:, i], 12, mode="wrap") for i in (0, 1)], 1)
        d = np.gradient(np.r_[p[-1:], p, p[:1]], axis=0)[1:-1]
        nrm = unit(np.stack([d[:, 1], -d[:, 0]], 1))
        p = p + nrm * out
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[p, p[:1]], axis=0), axis=1))]
        g = np.linspace(0, s[-1], n + 1)
        c = np.r_[p, p[:1]]
        return np.stack([np.interp(g, s, c[:, i]) for i in (0, 1)], 1), g
    frac = lambda z: np.clip((z - last.heel) / (last.toe - last.heel), 0, 1)

    def ground(u):
        # Flat under the heel and the ball; hollow at the waist; the toe sprung.
        return 9 * smooth(0.27, 0.31, u) * smooth(0.52, 0.42, u) + 9 * smooth(0.78, 1.0, u) ** 1.5

    outs = [(-7, 0.0), (3.6, 0.0), (4.6, 0.10), (4.6, 0.26), (3.4, 0.34), (3.4, 0.86), (2.2, 1.0)]   # (out, down)

    def wall(n, m):
        prof = np.array(outs)
        t = np.r_[0, np.cumsum(np.hypot(np.diff(prof[:, 0]), np.diff(prof[:, 1]) * 20))]
        v = t if m is None else np.linspace(0, t[-1], m)
        o, down = np.interp(v, t, prof[:, 0]), np.interp(v, t, prof[:, 1])
        base, g = outline(n, 0)
        ring = [outline(n, x)[0] for x in o]
        q = np.stack(ring, 1)
        u = frac(base[:, 1])[:, None]
        y = (last.bottom(u) + 3.0) * (1 - down) + ground(u) * down
        P = np.stack([q[..., 0], np.broadcast_to(y, q.shape[:2]), q[..., 1]], -1)
        a = np.broadcast_to(g[:, None], q.shape[:2])
        b = np.broadcast_to(v, q.shape[:2])
        return P.reshape(-1, 3), lattice(n + 1, len(v)), np.stack([a.ravel(), b.ravel(), P[..., 1].ravel()], 1), t

    def side(a, b, y):
        h = 0.5 * groove(b - 17.5, 0.5) + np.where(b > 21, 0.45 * (np.abs(np.sin(np.pi * a / 5)) - 0.5) * smooth(21, 22, b), 0)
        return np.full(a.shape, LEATHER), h, stitch(a, b - 6.5, 4.2, 1.4) * (b < 10.6)

    def tread(x, z, e):
        """Chevron cleats, cut off by the edge."""
        u = frac(z)
        v = np.mod(z + 0.55 * np.abs(x), 15.0)
        cleat = smooth(0, 1.2, v) * smooth(10.2, 9.0, v) * smooth(1.2, 2.4, np.abs(np.mod(np.abs(x), 60) - 0))
        rim = smooth(7.5, 6.3, e)
        flat = smooth(0.29, 0.32, u) * smooth(0.50, 0.46, u)
        return np.full(x.shape, LEATHER), -3.4 * (1 - np.maximum(cleat, rim)) * (1 - flat), 0 * x

    def under(n, m):
        edge, _ = outline(n, 2.2)
        spine = np.stack([np.interp(np.clip(edge[:, 1], last.heel + 26 * k, last.toe - 34 * k), np.linspace(last.heel, last.toe, 50), gaussian_filter(last.mid(np.linspace(0, 1, 50)) * k, 3)),
                          np.clip(edge[:, 1], last.heel + 26 * k, last.toe - 34 * k)], 1)
        t = np.linspace(0, 1, m)[None, :, None]
        q = edge[:, None] * (1 - t) + spine[:, None] * t
        y = ground(frac(edge[:, 1]))[:, None] * (1 - t[..., 0]) + ground(frac(q[..., 1])) * t[..., 0]
        P = np.stack([q[..., 0], y, q[..., 1]], -1)
        e = np.linalg.norm(q - edge[:, None], axis=-1)
        return P.reshape(-1, 3), lattice(n + 1, m), np.stack([q[..., 0].ravel(), q[..., 1].ravel(), e.ravel()], 1), q.reshape(-1, 2)
    P, Q, ab, _ = wall(72, None)
    HP, HQ, Hab, _ = wall(1400, 70)
    mid = last.world(np.array([[0, 20, 80.0 * k]]))[0]
    away = lambda c: (c - mid) * [1, 0, 1] + UP * 1e-3
    down = lambda c: np.broadcast_to(-UP, c.shape)

    def raised(P, Q, look, ab, way):
        W = last.world(P)
        Q = outward(W, Q, way)
        N = Mesh(W, halves(Q)).N
        return W + N * (look(*ab.T)[1] / 1000)[:, None], Q
    W = last.world(P)
    pieces = [Piece(None, "rand", side, (W, outward(W, Q, away), ab[:, :2], ab), (*raised(HP, HQ, side, Hab, away), Hab))]
    P, Q, ab, uv = under(72, 7)
    HP, HQ, Hab, _ = under(1400, 110)
    W = last.world(P)
    pieces.append(Piece(None, "tread", tread, (W, outward(W, Q, down), uv, ab), (*raised(HP, HQ, tread, Hab, down), Hab)))
    return pieces


def pieces(fig, suit):
    """Both of them, and how high up his leg they come (m)."""
    last = Last(fig, suit)
    top = fig.mesh("cuffs / Alloy").P[:, 1].max() + 0.028 - last.o[1]
    return [*upper(fig, last, top * 1000, last.k), *sole(last, last.k)], top + last.o[1]


def held(fig, suit):
    """What a boot goes with: the shoe the figure was modeled in, and his leg."""
    old = fig.mesh("body / Boot")
    leg = only(fig, suit, "(shin|foot|toe).*")
    keep = np.unique(leg.F)
    back = np.full(len(suit.P), -1)
    back[keep] = np.arange(len(keep))
    part = Mesh(suit.P[keep], back[leg.F], suit.N[keep], None, suit.bones[keep], suit.weights[keep], {k: (p[keep], n[keep]) for k, (p, n) in suit.shapes.items()})
    return joined([old, part])
