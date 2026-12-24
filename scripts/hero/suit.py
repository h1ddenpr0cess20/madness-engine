"""
The suit: the source's body, re-cut into the panels a tailor would sew it from, with the anatomy under it brought out, its
trim, seams, folds and gloves sculpted at a millimeter, and its knit, stitches and wear drawn at the texel.
"""
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

import studio
from maps import Texels, bell, noise, picture, smooth
from module import Mesh, halves, normals, quads, unit

CLOTH, PANEL, LEATHER, ALLOY = range(4)
PATTERNS = ("classic", "racer", "nova", "eclipse")
CM = 0.01


# ———————————————————————————————— where each thing is, on the tailor's pattern (cm, on a figure 190 tall)

def lines(x, z, female, pattern):
    """
    The suit's design at pattern places: `fabric`, which of the four each is cut from, and `trims`, the raised bands as
    (how far from the band's middle, its half width, where it is).
    """
    top = np.minimum((136.8 if female else 138.1) + x * 0.615, 174 - 0.92 * x)
    wing = z - top
    side = x - (7.1 if female else 9.3) - 0.24 * np.abs(z - 117.4)
    cut = x - 19.4 - 0.112 * (77 - z) - (0 if female else 2.2)
    shin = z - 0.85 * np.abs(x - (17.5 if female else 17.2))
    leg, body, glove = z < 107, z >= 107, x > (44 if female else 48)
    fabric = np.zeros(x.shape, np.uint8)
    fabric[(leg & (cut > -5.53)) | (leg & (shin < 42)) | (body & (side > 0))] = LEATHER
    arm = x > (24 if female else 28)
    trims = []
    if pattern == "classic":
        fabric[(wing > 0) | (body & arm & (wing > -6))] = PANEL
        # An inlay down the yoke, its ends cut on the slant.
        fabric[(np.abs(wing - 5.4) < 0.95) & (x - 0.9 * (wing - 5.4) > 9.6)] = LEATHER
        trims += [(wing + 0.1, 1.15, body), (wing + 2.25, 0.26, body), (side, 0.3, body & (wing < -2.3))]
    fabric[leg & (cut > -3.0)] = PANEL
    if pattern != "classic":
        torso = body & ~glove
        seam = {"racer": x - 6 - 0.08 * (z - 103), "nova": z - 133 - 1.15 * x, "eclipse": np.hypot(x, z - 151) - 19}[pattern]
        fabric[torso] = CLOTH
        fabric[torso & (seam > 0)] = PANEL
        fabric[torso & (side > 3) & (z < 136)] = LEATHER
        trims += [(seam, 0.85, torso & ~((side > 3) & (z < 136))), (seam + 2.1, 0.28, torso & ~((side > 3) & (z < 136)))]
    trims += [(cut + 5.53, 0.3, leg & (shin > 42)), (shin - 42, 0.8, leg), (shin - 39.6, 0.25, leg)]
    fabric[glove] = LEATHER
    for d, w, on in trims:
        fabric[(np.abs(d) < w) & on & ~glove] = ALLOY
    return fabric, trims, glove


def cover(texels, tailor, female, pattern, grid=4):
    """How much of each texel is each fabric, by a grid of tries within it: edges as clean as the texels allow."""
    m, F = texels.mesh, texels.mesh.F
    e, g = m.uv[F[:, 1]] - m.uv[F[:, 0]], m.uv[F[:, 2]] - m.uv[F[:, 0]]
    a, b = tailor[F[:, 1]] - tailor[F[:, 0]], tailor[F[:, 2]] - tailor[F[:, 0]]
    det = e[:, :1] * g[:, 1:] - e[:, 1:] * g[:, :1]
    det = np.where(np.abs(det) < 1e-14, 1e-14, det) * texels.size
    du, dv = ((a * g[:, 1:] - b * e[:, 1:]) / det)[texels.f], ((b * e[:, :1] - a * g[:, :1]) / det)[texels.f]
    at, out = texels.at(tailor), np.zeros((len(texels.f), 4), np.float32)
    for i in range(grid):
        for j in range(grid):
            p = at + du * ((i + 0.5) / grid - 0.5) + dv * ((j + 0.5) / grid - 0.5)
            fabric, _, _ = lines(np.abs(p[:, 0]), p[:, 1], female, pattern)
            for k in range(4):
                out[:, k] += fabric == k
    return out / grid ** 2


# ———————————————————————————————— the form

def charts(fig, m, Q):
    """The panels: front and back of the trunk, of each arm and each leg, and the back and palm of each hand."""
    C, N = m.P[Q].mean(1), unit(m.N[Q].mean(1))
    share = lambda pattern: fig.share(m, pattern)[Q].mean(1)
    hand, arm = share(r"(hand|thumb|index|middle|ring|pinky)") > 0.5, share(r"(arm|fore|hand|thumb|index|middle|ring|pinky)") > 0.5
    leg = C[:, 1] < fig.joint["thighL"][1] - 0.055 * (fig.unit / 0.01)
    side = np.where(C[:, 0] > 0, 1, -1)
    facing = N[:, 2].copy()
    # The backs of the hands look outward.
    out = N[:, 0] * side
    facing[hand] = (0.96 * out + 0.28 * N[:, 2])[hand]
    kind = np.where(hand, 3, np.where(arm, 2, np.where(leg, 1, 0)))
    region = kind * 2 + ((side > 0) & (kind > 0))
    # Evened out over neighbors, so a seam runs clean along the loops.
    edge = {}
    for f, q in enumerate(Q.tolist()):
        for a, b in zip(q, q[1:] + q[:1]):
            edge.setdefault((min(a, b), max(a, b)), []).append(f)
    pairs = np.array([f for f in edge.values() if len(f) == 2])
    pairs = pairs[region[pairs[:, 0]] == region[pairs[:, 1]]]
    n = len(Q)
    count = np.maximum(np.bincount(pairs.ravel(), minlength=n), 1)
    for _ in range(14):
        s = np.bincount(pairs[:, 0], facing[pairs[:, 1]], n) + np.bincount(pairs[:, 1], facing[pairs[:, 0]], n)
        facing = 0.5 * facing + 0.5 * s / count
    chart = region * 2 + (facing > 0)
    for _ in range(12):
        ahead = np.bincount(pairs[:, 0], (chart % 2)[pairs[:, 1]], n) + np.bincount(pairs[:, 1], (chart % 2)[pairs[:, 0]], n)
        front = np.where(ahead * 2 > count, 1, np.where(ahead * 2 < count, 0, chart % 2))
        chart = region * 2 + front
    return chart


def _stroke(x, z, points, w):
    """How near (x, z) is to a line through `points`, 1 on it, gone `w` away."""
    d = np.full(x.shape, 1e9)
    for (ax, az), (bx, bz) in zip(points, points[1:]):
        ex, ez = bx - ax, bz - az
        t = np.clip(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1)
        d = np.minimum(d, np.hypot(x - ax - ex * t, z - az - ez * t))
    return np.exp(-(d / w) ** 2)


def _mound(x, z, cx, cz, rx, rz, turn=0.0, power=2.6):
    c, s = np.cos(turn), np.sin(turn)
    u, v = (x - cx) * c + (z - cz) * s, -(x - cx) * s + (z - cz) * c
    return np.exp(-(np.abs(u / rx) ** power + np.abs(v / rz) ** power))


def anatomy(fig, P, N, arm, tailor):
    """How far the muscles stand out under the cloth, and the lines between them sink (cm)."""
    u = fig.unit
    x, z, y = np.abs(P[:, 0]) / u, P[:, 1] / u, P[:, 2] / u
    f = 1.0 if fig.female else 1.65
    lift = -1.5 if fig.female else 0
    front, back = smooth(-0.05, 0.45, N[:, 2]), smooth(0.05, -0.45, N[:, 2])
    trunk = (1 - arm) * smooth(96, 101, z)
    z1 = z - lift
    h = np.zeros(len(P))
    # The front of the trunk.
    abdomen = np.zeros(len(P))
    rows = (127.6, 121.4, 115.2, 108.2)
    for k, c in enumerate(rows):
        abdomen += _mound(x, z1, 3.35 - 0.15 * k, c, 2.7, 2.75 if k < 3 else 3.4, power=3.2)
    abdomen *= 0.30
    abdomen -= 0.26 * bell(x, 0.75) * smooth(103, 109, z1) * smooth(134, 129, z1)
    abdomen -= 0.15 * _stroke(x, z1, [(6.6, 131), (7.1, 123), (6.9, 115), (5.2, 104)], 0.95)
    if not fig.female:
        chest = 0.34 * _mound(x, z1, 8.0, 141.2, 7.0, 5.4, 0.16, 3.0)
        chest -= 0.32 * _stroke(x, z1, [(1.2, 135.8), (5, 133.8), (10, 134.6), (14.5, 139)], 1.0)
        chest -= 0.28 * bell(x, 0.85) * smooth(133, 137, z1) * smooth(152, 147, z1)
    else:
        chest = -0.12 * _stroke(x, z1, [(1.5, 129.5), (6, 127.4), (11.5, 130)], 1.3)
    sides = np.zeros(len(P))
    for k in range(4):
        cz = 132.5 - 3.7 * k
        sides += 0.2 * _stroke(x, z1, [(12.0 - 0.55 * k, cz - 0.8), (15.2 - 0.5 * k, cz + 1.4)], 1.15)
        sides -= 0.12 * _stroke(x, z1, [(11.6 - 0.55 * k, cz - 2.6), (15.2 - 0.5 * k, cz - 0.4)], 0.6)
    sides += 0.16 * _mound(x, z1, 11.5, 113.5, 3.1, 5.5, 0.2)
    hips = -0.24 * _stroke(x, z1, [(13.6, 108.5), (10, 102.6), (5.2, 96.5)], 1.2)
    clavicle = 0.2 * _stroke(x, z1, [(2.6, 153.2), (9, 154.6), (15.5, 156.2)], 0.9) - 0.12 * _stroke(x, z1, [(4, 150.9), (10, 151.9), (15, 153)], 1.3)
    h += trunk * front * (abdomen + chest + sides + hips + clavicle)
    # The back.
    spine = -0.34 * bell(x, 1.0) * smooth(100, 106, z1) * smooth(156, 148, z1)
    erector = 0.26 * _mound(x, z1, 3.2, 113, 2.2, 10.5)
    lats = 0.26 * _mound(x, z1, 10.6, 130, 5.2, 10.5, -0.22) - 0.2 * _stroke(x, z1, [(4.4, 115), (9.5, 121.5), (15, 134)], 0.95)
    blade = 0.26 * _mound(x, z1, 9.2, 145.4, 4.0, 4.4, 0.4) - 0.2 * _stroke(x, z1, [(4.4, 149), (5.6, 141), (10.4, 138)], 1.0)
    traps = 0.22 * _mound(x, z1, 4.8, 152.5, 4.6, 4.8, -0.5) - 0.15 * _stroke(x, z1, [(1.6, 131), (4.8, 143), (13, 153.5)], 0.8)
    h += trunk * back * (spine + erector + lats + blade + traps)
    # The glutes, and the legs, about each leg's own middle.
    T, K, A = (fig.joint[n] / u for n in ("thighL", "shinL", "footL"))
    down = np.clip((z - A[1]) / (T[1] - A[1]), 0, 1.1)
    legs = (1 - arm) * smooth(98, 92, z)
    cx = np.interp(z, [A[1], K[1], T[1]], [A[0], K[0], T[0]])
    r = P[:, 0] / u * np.sign(P[:, 0]) - cx                        # outward of the leg's middle
    knee = K[1]
    quad = 0.3 * _mound(r, z, 3.9, knee + 21, 3.0, 13) + 0.24 * _mound(r, z, 0.4, knee + 24, 2.5, 14) + 0.36 * _mound(r, z, -3.2, knee + 10.6, 2.7, 5.2, -0.25)
    quad -= 0.16 * _stroke(r, z, [(2.2, knee + 34), (2.3, knee + 18), (1.7, knee + 9)], 0.7) + 0.18 * _stroke(r, z, [(-1.9, knee + 26), (-1.7, knee + 15), (-0.7, knee + 7)], 0.75)
    quad -= 0.22 * _stroke(r, z, [(-2.5, knee + 41), (-4.2, knee + 31), (-5.4, knee + 20)], 1.0)
    cap = 0.34 * _mound(r, z, 0, knee + 1.2, 2.7, 3.0) - 0.17 * _stroke(r, z, [(-3.4, knee + 1), (-2.2, knee - 3), (0, knee - 4), (2.2, knee - 3), (3.4, knee + 1)], 0.8)
    tibia = 0.18 * _stroke(r, z, [(-0.6, knee - 6), (-1.0, knee - 26)], 0.8) + 0.18 * _mound(r, z, 1.9, knee - 15, 1.8, 9)
    calf = 0.36 * _mound(r, z, -2.7, knee - 13.4, 2.7, 7.6) + 0.3 * _mound(r, z, 2.6, knee - 11.6, 2.5, 6.6) - 0.24 * _stroke(r, z, [(0, knee - 4), (0, knee - 19)], 0.7)
    ham = 0.22 * _mound(r, z, 2.6, knee + 19, 2.6, 11) + 0.22 * _mound(r, z, -2.6, knee + 18, 2.6, 12) - 0.16 * _stroke(r, z, [(0, knee + 30), (0, knee + 5)], 0.9)
    glute = -0.22 * _stroke(r, z, [(-7, T[1] - 7.5), (0, T[1] - 8.4), (6, T[1] - 5)], 1.3)
    h += legs * (front * (quad + cap + tibia) + back * (ham + calf + glute))
    # The arms: how far down each, and round from the front.
    S, E, H = (fig.joint[n] / u for n in ("armL", "foreL", "handL"))
    p = np.stack([x, z, y], 1)
    up, low = E - S, H - E
    a = np.clip((p - S) @ up / (up @ up), -0.35, 1)
    b = np.clip((p - E) @ low / (low @ low), 0, 1)
    ahead, out = N[:, 2], N[:, 0] * np.sign(P[:, 0])
    ang = np.arctan2(ahead, out)                                   # 0 outward, + to the front
    about = lambda c, w: np.exp(-((np.angle(np.exp(1j * (ang - c)))) / w) ** 2)
    upper, fore = a < 1, b > 0.0
    delt = 0.3 * bell(a - 0.18, 0.24) * (about(0, 0.5) + 0.7 * about(1.25, 0.45) + 0.7 * about(-1.25, 0.45)) - 0.22 * bell(a - 0.5 + 0.12 * np.abs(ang), 0.075) * about(0, 1.3)
    biceps = 0.4 * bell(a - 0.63, 0.24) * about(1.5, 0.75) - 0.18 * bell(a - 0.68, 0.3) * (about(0.45, 0.17) + about(2.6, 0.18))
    triceps = 0.3 * bell(a - 0.56, 0.24) * (about(-1.0, 0.4) + 0.8 * about(-2.0, 0.4)) - 0.16 * bell(a - 0.72, 0.2) * about(-1.5, 0.16)
    forearm = 0.3 * bell(b - 0.2, 0.2) * about(0.7, 0.6) + 0.22 * bell(b - 0.26, 0.22) * about(2.4, 0.6) - 0.12 * bell(b - 0.3, 0.28) * about(1.5, 0.2)
    h += arm * (np.where(upper, delt + biceps + triceps, 0) + np.where(fore, forearm * smooth(0, 0.08, b), 0))
    return h * f


def folds(fig, P, N, arm):
    """Where the cloth gathers: at the elbows, the armpits, the waist, the groin and behind the knees (cm)."""
    u = fig.unit
    p = np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1) / u
    J = {n: fig.joint[n] / u for n in ("armL", "foreL", "handL", "thighL", "shinL", "footL", "hips")}
    # (Not the same on both sides: nobody's sleeves crease alike.)
    own = P / u
    warp = noise(own, 6.5, 3, 2)
    fine = noise(own, 2.6, 9, 2)
    h = np.zeros(len(P))

    def gather(at, axis, long, face, amount, pitch, lean, on):
        """Creases across `axis` about `at`, on the side that looks along `face`, sharp in the valley and round on the ridge."""
        axis = axis / np.linalg.norm(axis)
        d = p - at
        t = d @ axis
        across = d @ np.cross(axis, face)
        toward = smooth(-0.25, 0.75, np.stack([N[:, 0] * np.sign(P[:, 0]), N[:, 1], N[:, 2]], 1) @ np.asarray(face, float))
        phase = (t + lean * across + 1.7 * warp + 0.5 * fine) / pitch
        ridge = 1 - np.abs(np.sin(np.pi * phase)) ** 0.8
        # Each crease its own depth and length.
        k = np.floor(phase + 0.5)
        own_depth = 0.55 + 0.45 * np.sin(k * 12.9898 + 4.1 * np.sign(P[:, 0]))
        run = smooth(4.6, 1.2, np.abs(across + 1.5 * np.sin(k * 7.7)))
        return -amount * ridge * own_depth * np.exp(-(t / long) ** 2) * toward * run * on

    up, low = J["foreL"] - J["armL"], J["handL"] - J["foreL"]
    h += gather(J["foreL"], up, 4.6, (0.15, 0, 1), 0.24, 2.1, 0.28, arm)
    h += gather(J["foreL"], up, 3.4, (0, 0, -1), 0.13, 1.9, -0.2, arm)
    h += gather(J["foreL"] + 0.62 * low, low, 5.0, (0.6, 0, 0.8), 0.09, 2.4, 0.35, arm)
    h += gather(J["armL"] + np.array([-3.2, -7.5, 1]), np.array([0.75, 0.65, 0]), 4.6, (0.3, -0.3, 0.9), 0.17, 2.5, 0.1, 1)
    h += gather(J["armL"] + np.array([-3.2, -7.5, -1]), np.array([0.75, 0.65, 0]), 4.6, (0.3, -0.3, -0.9), 0.17, 2.6, -0.1, 1)
    leg = J["shinL"] - J["thighL"]
    h += gather(J["shinL"] + np.array([0, 1, 0]), leg, 5.2, (0, 0, -1), 0.26, 2.3, 0.22, 1 - arm)
    h += gather(J["shinL"] + np.array([0, 5, 0]), leg, 2.8, (0, 0, 1), 0.08, 1.9, 0.0, 1 - arm)
    h += gather(J["thighL"] + np.array([-3.5, -3.5, 0]), np.array([0.62, 0.8, 0]), 3.6, (0, 0, 1), 0.2, 2.3, 0.05, 1 - arm)
    h += gather(J["thighL"] + np.array([-2, -9, 0]), np.array([-0.35, 1, 0]), 3.8, (0, 0, -1), 0.2, 2.6, 0.2, 1 - arm)
    waist = np.array([0, 112.0, 0])
    h += gather(waist, np.array([0, 1.0, 0]), 6.0, (1, 0, 0), 0.17, 2.7, 0.16, 1 - arm) * smooth(8, 12, p[:, 0])
    h += gather(waist + [0, 2, 0], np.array([0, 1.0, 0]), 5.0, (0, 0, -1), 0.12, 2.9, 0.12, 1 - arm)
    return h


def trimwork(tailor, female, pattern):
    """The bands, rolled over a cord and stood off the cloth, the panels' edges turned under beside them (cm)."""
    x, z = np.abs(tailor[:, 0]), tailor[:, 1]
    fabric, trims, glove = lines(x, z, female, pattern)
    h = np.zeros(len(x))
    for d, w, on in trims:
        a, on = np.abs(d), on & ~glove
        band = 0.17 * np.clip(1 - np.clip((a - (w - 0.16)) / 0.16, 0, 1) ** 2, 0, 1) * smooth(w + 0.03, w - 0.03, a)
        if w > 0.6:
            # A wide one is dished between two rolled edges.
            band -= 0.07 * smooth(w - 0.26, w - 0.5, a)
        h = np.where(on & (a < w + 0.03), np.maximum(h, band), h)
        h -= 0.07 * np.where(on, bell(a - w - 0.07, 0.07), 0)
    h += 0.06 * (fabric == PANEL)
    return h, fabric, glove


def gloves(fig, P, N, tailor):
    """The gloves: their gauntlet's edge, padded knuckles, and seams (cm)."""
    u, x = fig.unit, np.abs(tailor[:, 0])
    edge = 44 if fig.female else 48
    on = smooth(edge - 0.05, edge + 0.05, x)
    h = 0.1 * on - 0.12 * bell(x - edge, 0.14) + 0.07 * bell(x - edge - 0.55, 0.3) * on - 0.05 * bell(x - edge - 1.2, 0.09)
    p = np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1) / u
    outward = np.stack([N[:, 0] * np.sign(P[:, 0]), N[:, 1], N[:, 2]], 1)
    for finger in ("index", "middle", "ring", "pinky", "thumb"):
        A, B, C = (fig.joint[f"{finger}{k}L"] / u for k in (1, 2, 3))
        back = np.array([0.95, 0.1, -0.05]) if finger != "thumb" else np.array([0.5, 0.2, 0.8])
        axis = unit(B - A)
        dorsal = unit(back - axis * (back @ axis))
        for at, size, tall in ((A, 0.95, 0.24), (B, 0.6, 0.1), (C, 0.5, 0.07))[finger == "thumb":]:
            d = p - at
            t, s = d @ axis, d @ np.cross(axis, dorsal)
            facing = smooth(0.35, 0.8, outward @ dorsal)
            pad = np.exp(-(np.abs(t / size) ** 4 + np.abs(s / (0.8 * size)) ** 4))
            h += on * facing * (tall * pad - 0.05 * bell(np.hypot(t / size, s / (0.8 * size)) - 1.12, 0.1))
        # Creases across the inside of each joint.
        for at in (B, C):
            t = (p - at) @ axis
            near = np.linalg.norm(p - at, axis=1) < 1.6
            h -= on * near * 0.06 * smooth(0.2, 0.7, -(outward @ dorsal)) * (bell(t, 0.1) + 0.6 * bell(t - 0.3, 0.08))
    return h


def sewn_edges(Q, chart):
    """The edges where two panels are sewn together. (The legs' fronts and backs run on into the trunk's.)"""
    edge = {}
    for f, q in enumerate(Q.tolist()):
        for a, b in zip(q, q[1:] + q[:1]):
            edge.setdefault((min(a, b), max(a, b)), []).append(f)
    met = [(e, chart[f[0]], chart[f[1]]) for e, f in edge.items() if len(f) == 2 and chart[f[0]] != chart[f[1]]]
    return np.array([e for e, a, b in met if not ({a // 4, b // 4} == {0, 1} and a % 2 == b % 2)])


def run_of(P, e):
    """How far along its seam each end of the edges is (m)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components, dijkstra
    n = len(P)
    g = coo_matrix((np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) + 1e-9, (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    count, part = connected_components(g, directed=False)
    ends = np.bincount(e.ravel(), minlength=n) == 1
    starts = [next(iter(np.flatnonzero((part == k) & ends)), np.flatnonzero(part == k)[0]) for k in range(count)]
    return dijkstra(g, directed=False, indices=starts, min_only=True)


def seam_points(P, ends, step=0.0006):
    a, b = P[ends[:, 0]], P[ends[:, 1]]
    n = max(2, int(np.ceil(np.linalg.norm(a - b, axis=1).max() / step)))
    t = np.linspace(0, 1, n)[None, :, None]
    return (a[:, None] * (1 - t) + b[:, None] * t).reshape(-1, P.shape[1])


def smooth_seams(P, ends, rounds=30):
    """The seams drawn as one line through each run of edges, their steps evened out."""
    ids, inv = np.unique(ends, return_inverse=True)
    e = inv.reshape(-1, 2)
    p = P[ids].copy()
    n = len(ids)
    count = np.bincount(e.ravel(), minlength=n)[:, None]
    free = (count == 2)
    for _ in range(rounds):
        s = np.stack([np.bincount(e[:, 0], p[e[:, 1], c], n) + np.bincount(e[:, 1], p[e[:, 0], c], n) for c in range(3)], 1)
        p = np.where(free, 0.4 * p + 0.6 * s / count, p)
    return p, e


# ———————————————————————————————— put together

def straightened(tailor, P, Q, fig, rounds=24):
    """The pattern's places evened out over the cloth, so that a line drawn on it runs true. Not over the gloves, nor across where it is cut."""
    e = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]])
    e, sides = np.unique(np.sort(e, 1), axis=0, return_counts=True)
    long = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1) / fig.unit
    whole = np.linalg.norm(tailor[e[:, 0]] - tailor[e[:, 1]], axis=1) < 1.5 * long + 0.15
    hold = np.zeros(len(P), bool)
    hold[e[sides == 1].ravel()] = True
    hold[np.abs(tailor[:, 0]) > (42 if fig.female else 46)] = True
    middle = np.abs(tailor[:, 0]) < 1e-3
    a, b = e[whole].T
    count = np.maximum(np.bincount(a, minlength=len(P)) + np.bincount(b, minlength=len(P)), 1)[:, None]
    t = tailor.copy()
    for i in range(2 * rounds):
        mean = np.stack([np.bincount(a, t[b, c], len(P)) + np.bincount(b, t[a, c], len(P)) for c in (0, 1)], 1) / count
        # In, and nearly as far out again, so that nothing shrinks.
        t = np.where(hold[:, None], t, t + (0.55 if i % 2 == 0 else -0.57) * (mean - t))
        t[middle, 0] = 0
    return t


def rounded(P, N):
    """The bust as a structured suit holds it: the point the bare body comes to replaced by the dome the cloth round it makes."""
    P = P.copy()
    chest = (P[:, 1] > 1.10) & (P[:, 1] < 1.42) & (np.abs(P[:, 0]) > 0.03) & (np.abs(P[:, 0]) < 0.16)
    for side in (-1, 1):
        on = np.flatnonzero(chest & (P[:, 0] * side > 0))
        top = P[on[np.argmax(P[on, 2])]]
        far = np.linalg.norm(P - top, axis=1)
        z = unit(N[(far < 0.05) & (N[:, 2] > 0)].mean(0))
        x = unit(np.cross([0, 1.0, 0], z))
        d = P - top
        a, b, c = d @ x / 0.05, d @ np.cross(z, x) / 0.05, d @ z
        front = (far < 0.065) & (N @ z > 0.2)
        terms = np.stack([np.ones_like(a), a, b, a * a, a * b, b * b], 1)
        ring = front & (far > 0.026)
        fit, *_ = np.linalg.lstsq(terms[ring], c[ring], rcond=None)
        P += (front * smooth(0.045, 0.022, far) * (terms @ fit - c))[:, None] * z
    return P


def cage(fig):
    """The game mesh: the source's quads, its anatomy brought out, and its new UVs."""
    m = fig.mesh("body / Suit")
    Q = quads(m.F)
    tailor = straightened(m.uv * [80, 203], m.P, Q, fig)
    arm = fig.share(m, r"(arm|fore|hand|thumb|index|middle|ring|pinky)")
    h = anatomy(fig, m.P, m.N, arm, tailor) * CM * (fig.unit / 0.01)
    # Nothing moves at the neck and the ankles, where it meets the skin and the boots.
    rim = np.zeros(len(m.P), bool)
    e = np.sort(np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]), 1)
    ue, c = np.unique(e, axis=0, return_counts=True)
    rim[ue[c == 1].ravel()] = True
    h *= smooth(0.004, 0.03, cKDTree(m.P[rim]).query(m.P)[0])
    was = normals(m.P, m.F)
    P = m.P + m.N * h[:, None]
    if fig.female:
        P = rounded(P, m.N)
    N = unit(m.N + normals(P, m.F) - was)
    return Mesh(P, m.F, N, m.uv, m.bones, m.weights, m.shapes), Q, tailor, arm


def build(fig, size=4096, look=False, patterns=PATTERNS, levels=3):
    base, Q, tailor, arm = cage(fig)
    chart = charts(fig, base, Q)
    studio.fresh()
    src, cut, uv = studio.unwrap(base.P, Q, chart, margin=0.0035)
    low = base.take(src, halves(cut), uv).settled()
    cm = CM * (fig.unit / 0.01)

    # The sculpt.
    line, e = smooth_seams(base.P, sewn_edges(Q, chart))
    sewing = seam_points(np.c_[line, run_of(line, e)], e)
    HP, HQ, (T, A) = studio.subdivide(base.P, Q, levels, (tailor, arm))
    HN = normals(HP, halves(HQ))
    A = np.clip(A[:, 0], 0, 1)
    seam = np.minimum(cKDTree(sewing[:, :3]).query(HP, distance_upper_bound=0.02, workers=-1)[0], 0.02) / cm
    form = folds(fig, HP, HN, A) + gloves(fig, HP, HN, T)
    form += 0.035 * noise(HP / cm, 5.0, 21, 3)                                         # nothing worn is perfectly smooth
    # A flat-felled seam: a groove, and the cloth lapped and drawn in beside it.
    felled = -0.1 * bell(seam, 0.09) + 0.05 * bell(seam - 0.32, 0.2)

    def sculpt(pattern):
        trim, _, _ = trimwork(T, fig.female, pattern)
        near = np.max([smooth(w + 0.5, w + 0.1, np.abs(d)) * on for d, w, on in lines(np.abs(T[:, 0]), T[:, 1], fig.female, pattern)[1]], 0)
        h = form * (1 - 0.5 * near) + felled * (1 - near) + trim
        return studio.model("high", HP + HN * (h * cm)[:, None], HQ)

    if look:
        return low, sculpt(patterns[0]), Texels(low, size)

    fine, coarse = Texels(low, size), Texels(low, size // 2)
    frame, target = fine.frame(), studio.low_of(low)
    done = {}
    shade = None
    x, z = np.abs(tailor[src][:, 0]), tailor[src][:, 1]
    torso = fine.spread(fine.at(((z > 101) & (x < (46 if fig.female else 50))).astype(float))) > 0.5
    for pattern in patterns:
        high = sculpt(pattern)
        n = studio.bake(target, high, size, "NORMAL", reach=0.008)
        if shade is None:
            shade = soften(studio.bake(target, high, size // 2, "AO", reach=0.008, samples=24, distance=0.09)[..., 0], coarse)
        # (The mesh too, or every pattern's millions of points stay in memory.)
        dense = high.data
        studio.bpy.data.objects.remove(high)
        studio.bpy.data.meshes.remove(dense)
        d = finish(fig, fine, coarse, frame, n, shade, tailor[src], sewing, pattern, cm)
        over = None if pattern == patterns[0] else torso                               # only what of it is not the first one's
        done[pattern] = {
            "normal": picture(d["normal"] * 0.5 + 0.5, 72, over), "orm": picture(d["orm"], 66, None if over is None else over[::2, ::2]),
            "mask": picture(d["mask"]), "tone": picture(d["tone"], 62)}
        del n, d
    return low, done


def soften(ao, texels):
    """The occlusion's grain evened out, within the islands."""
    img = ao[texels.near[0], texels.near[1]]
    return np.clip(gaussian_filter(img, 1.6), 0, 1)


def finish(fig, fine, coarse, frame, baked, shade, tailor, sewing, pattern, cm):
    """The baked sculpt with its texel's worth on it: the knit, the grain, the stitches; and what its surface is like."""
    female = fig.female
    P, T = fine.at(fine.mesh.P), fine.at(tailor)
    x, z = np.abs(T[:, 0]), T[:, 1]
    weight = cover(fine, tailor, female, pattern, 2)
    _, trims, glove = lines(x, z, female, pattern)
    # Across the cloth, in millimeters, as its panels are laid out.
    jj, ii = np.nonzero(fine.on)
    mm = 1000 / np.median(fine.scale())
    U, V = ii * mm, jj * mm
    h, tone = np.zeros(len(P)), np.zeros(len(P))                                       # mm, and lighter or darker

    # The suit's own cloth: hexagons 4 mm across, pressed up between fine channels.
    hexes = hexagons(U, V, 4.2)
    rise = smooth(0.0, 0.16, hexes)
    h += weight[:, CLOTH] * 0.26 * rise
    tone += weight[:, CLOTH] * (0.10 * rise - 0.08)
    # The panels: a tight diagonal twill under a satin coat.
    twill = np.sin(2 * np.pi * (U + V) / 2.3) * (0.7 + 0.3 * np.sin(2 * np.pi * (U - V) / 4.6))
    h += weight[:, PANEL] * 0.05 * twill
    tone += weight[:, PANEL] * 0.03 * twill
    # What flexes: ribs across it, broken by the grain; and on the hands the grain alone.
    ribs = 1 - np.abs(np.sin(np.pi * V / 3.4)) ** 6
    grain = 1 - np.abs(noise(P * 1000, 1.9, 40, 2)) * 1.6
    h += weight[:, LEATHER] * np.where(glove, 0.09 * grain, 0.24 * ribs + 0.03 * grain)
    tone += weight[:, LEATHER] * np.where(glove, 0.05 * (grain - 0.6), 0.10 * ribs - 0.08)
    # The trim: brushed along, nicked here and there.
    brushed = noise(np.stack([P[:, 0], P[:, 1] * 0.12, P[:, 2]], 1) * 1000, 1.2, 50)
    nicks = smooth(0.42, 0.6, noise(P * 1000, 5.0, 51, 2))
    h += weight[:, ALLOY] * (0.012 * brushed - 0.05 * nicks)
    tone += weight[:, ALLOY] * (0.05 * brushed - 0.12 * nicks)

    # Stitches: two rows along every seam between panels, one each side of a band.
    d, k = cKDTree(sewing[:, :3]).query(P, distance_upper_bound=0.006, workers=-1)
    near = np.isfinite(d)
    run, away = np.zeros(len(P)), np.full(len(P), 9.0)
    run[near], away[near] = sewing[k[near], 3] * 1000, d[near] / cm * 10
    clear = np.ones(len(P))
    thread = np.zeros(len(P))
    for e, w, on in trims:
        a = np.abs(e)
        clear = np.minimum(clear, np.where(on, smooth(w + 0.1, w + 0.5, a), 1))
    thread = np.maximum(thread, stitch(run, away - 3.0) * clear)
    for e, w, on in trims:
        slant = z if np.ptp(z[on & (np.abs(e) < w)] if np.any(on & (np.abs(e) < w)) else [0]) > 25 and w < 0.5 else x * 1.2
        thread = np.maximum(thread, stitch(slant * cm * 1000, (np.abs(e) - w - 0.26) * 10) * on * (weight[:, ALLOY] < 0.01) * ~glove)
    h += 0.32 * thread
    tone += 0.16 * thread

    # Worn: scuffed where it rubs, dulled where it is handled.
    J = fig.joint
    p = np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1)
    N = frame[2]
    rub = bell(np.linalg.norm(p - J["foreL"], axis=1), 0.06) * smooth(0, -0.7, N[:, 2]) + bell(np.linalg.norm(p - J["shinL"], axis=1), 0.08) * smooth(0, 0.7, N[:, 2])
    rub += 0.7 * glove * smooth(0.2, 0.7, noise(P * 1000, 14, 61, 2) + 0.3)
    blotch = noise(P * 1000, 60, 62, 3)
    scuff = np.clip(rub, 0, 1) * smooth(-0.1, 0.5, noise(P * 1000, 7, 63, 3))

    n = unit(baked[fine.on])
    n = unit(n - fine.gradient(h / 1000 * (cm / 0.01)))
    # The hollows the sculpt and the knit make take the dirt and lose the shine.
    hollow = np.clip(-(h - gaussian_filter(fine.spread(h), 6)[fine.on]) / 0.25, 0, 1)
    rough = weight @ np.array([0.66, 0.44, 0.56, 0.27]) + 0.12 * hollow + 0.05 * blotch + 0.14 * scuff - 0.05 * tone + 0.2 * thread + 0.1 * weight[:, ALLOY] * nicks
    metal = weight[:, ALLOY] * (1 - 0.35 * nicks)
    tone = 1 + tone + 0.05 * blotch + 0.14 * scuff - 0.12 * hollow
    half = lambda v: block(fine.spread(v))
    ao = shade * (1 - 0.25 * half(hollow))
    return {
        "normal": fine.spread(fine.tangent(n, frame)),
        "orm": np.dstack([ao, half(rough), half(metal)]),
        "mask": block(fine.spread(weight))[..., :3],
        "tone": np.clip(half(tone) * (0.55 + 0.45 * smooth(0.1, 0.75, ao)) * 0.8, 0, 1),
    }


def block(a):
    """Half the size, each texel the mean of four."""
    return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4


def hexagons(x, y, pitch):
    """How far (as a share of the pitch) from the edge of the hexagon (x, y) is in."""
    x, y = x / pitch, y / pitch
    best, second = np.full(x.shape, 9.0), np.full(x.shape, 9.0)
    r = np.sqrt(3)
    for ox, oy in ((0, 0), (0.5, r / 2)):
        cx, cy = np.round(x - ox) + ox, np.round((y - oy) / r) * r + oy
        for ax in (-1, 0, 1):
            d = (x - cx - ax) ** 2 + (y - cy) ** 2
            second = np.where(d < best, best, np.minimum(second, d))
            best = np.minimum(best, d)
    return (np.sqrt(second) - np.sqrt(best)) / 2


def stitch(run, away, long=3.2, gap=1.1, thick=0.75):
    """A row of stitches: `run` along it and `away` across it (mm)."""
    t = np.mod(run, long + gap) - (long + gap) / 2
    end = np.maximum(np.abs(t) - long / 2 + thick / 2, 0)
    return np.sqrt(np.clip(1 - (np.hypot(end, away) / (thick / 2 * 1.3)) ** 2, 0, 1))
