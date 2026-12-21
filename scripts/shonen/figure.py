"""
The shonen figure: an original anime-style teenage hero, about 1.68 m tall and
6.7 heads high, sculpted as a signed distance field (see sdf.py).

He is drawn the way shonen heroes are: a large rounded cranium over a face that
narrows to a pointed chin, big eyes set wide under a flat brow, a small sharp
nose, a small mouth, a slim neck; an athletic V-shaped trunk (square shoulders,
defined chest, narrow waist) on long legs, toned arms, compact hands and feet.

He stands as every person in the engine is rigged: on y = 0, facing +z, his left
toward +x, the arms 12 degrees out from his sides with the palms toward the
thighs. Every place here is given for his left side; the right is its mirror.

`JOINTS` are where he bends: the pivots of the engine's bones, under the same
names the engine's clips move, so the clips written for that vocabulary pose
him. Everything is in meters.
"""

import numpy as np

from sdf import Box, Carve, Common, Cone, Ellipsoid, Loft, Plane, Sphere, Union, raycast, rotation

HEIGHT = 1.68
A_POSE = np.radians(12.0)

# The primitives checks.py looks at to see which way each part faces, by name (filled as they are built).
PARTS = {}


def _v(*a):
    return np.array(a, dtype=float)


def _unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


# ———————————————————————————————————————————————— joints

# The arm hangs 12° out from the side: down it, the hand, the fingers.
ARM = _v(np.sin(A_POSE), -np.cos(A_POSE), 0.0)
SHOULDER = _v(0.170, 1.360, -0.018)
ELBOW = SHOULDER + 0.282 * ARM + _v(0, 0, -0.014)
WRIST = ELBOW + 0.240 * ARM + _v(0, 0, 0.012)

JOINTS = {
    'hips': _v(0, 0.925, -0.014),
    'spine': _v(0, 1.035, -0.034),
    'chest': _v(0, 1.175, -0.040),
    'neck': _v(0, 1.392, -0.030),
    'head': _v(0, 1.478, -0.020),
    'clavicle': _v(0.022, 1.392, 0.030),
    'shoulder': SHOULDER,
    'elbow': ELBOW,
    'wrist': WRIST,
    'hip': _v(0.088, 0.862, 0.004),
    'knee': _v(0.094, 0.478, 0.012),
    'ankle': _v(0.099, 0.080, -0.020),
    'ball': _v(0.104, 0.022, 0.102),
}

# The hand's own frame: u down the fingers, v toward the thumb (forward), w out of the palm (toward the thigh).
HAND_U = ARM
HAND_V = _v(0, 0, 1.0)
HAND_W = _unit(np.cross(HAND_U, HAND_V))  # (−cos 12°, −sin 12°, 0): in, toward the body (checks.py holds it to that)


def hand_point(u, v, w=0.0):
    return WRIST + u * HAND_U + v * HAND_V + w * HAND_W


# Each finger: where its knuckle is (u, v along the hand), how it splays (radians, toward the thumb +),
# its three bones' lengths, and its radius at the root and the tip.
FINGER_SPEC = {
    # (Spaced a finger's width apart at the knuckles, so they lie side by side and touch, as a hand's do at rest; the
    # knuckles on an arc, the middle finger's farthest, the little finger's well back.)
    'index': dict(at=(0.090, 0.0285), splay=0.03, lengths=(0.041, 0.024, 0.020), r=(0.0095, 0.0071), curl=0.75),
    'middle': dict(at=(0.094, 0.0095), splay=0.0, lengths=(0.045, 0.027, 0.021), r=(0.0098, 0.0073), curl=0.9),
    'ring': dict(at=(0.091, -0.0095), splay=-0.025, lengths=(0.042, 0.026, 0.020), r=(0.0092, 0.0069), curl=1.05),
    'pinky': dict(at=(0.081, -0.0272), splay=-0.06, lengths=(0.032, 0.020, 0.018), r=(0.0080, 0.0061), curl=1.2),
}
# How far each joint is bent at rest, toward the palm: a hand at ease, softly curled, more toward the little finger
# (each finger's `curl` scales it).
REST_CURL = (0.30, 0.46, 0.26)
# How much flatter than wide a finger is (from the back of the hand to its pads).
FINGER_DEPTH = 0.84


def finger_chain(name):
    """[root, middle, end, tip] of a finger of the left hand, and the axis it curls about."""
    s = FINGER_SPEC[name]
    root = hand_point(s['at'][0], s['at'][1])
    # The finger's way out from its knuckle: down the hand, splayed toward the thumb or away.
    d = _unit(np.cos(s['splay']) * HAND_U + np.sin(s['splay']) * HAND_V)
    axis = _unit(np.cross(d, HAND_W))  # curls d toward the palm
    pts = [root]
    angle = 0.0
    for i, L in enumerate(s['lengths']):
        angle += REST_CURL[i] * s['curl']
        di = np.cos(angle) * d + np.sin(angle) * HAND_W
        pts.append(pts[-1] + L * di)
    return pts, axis


# The thumb at rest, joint by joint (u, v, w in the hand's frame): from its root at the wrist (the bone from there
# lies in the thumb's mound) down the hand just in front of the palm, its first joint by the index finger's knuckle,
# its tip turned in to lie against the side of the index finger, as a hand hanging at ease holds it.
THUMB_REST = [(0.012, 0.021, 0.005), (0.050, 0.035, 0.014), (0.079, 0.042, 0.021), (0.102, 0.042, 0.028)]


def thumb_chain():
    """[root, middle, end, tip] of the left thumb, and the axis it curls about (across the palm)."""
    pts = [hand_point(*p) for p in THUMB_REST]
    d = _unit(pts[1] - pts[0])
    axis = _unit(np.cross(d, HAND_W - 0.4 * HAND_V))
    return pts, axis


FINGERS = {name: finger_chain(name) for name in FINGER_SPEC}
FINGERS['thumb'] = thumb_chain()

# ———————————————————————————————————————————————— the face

FACE = {
    'eye': dict(center=_v(0.0335, 1.548, 0.060), radius=0.0158),
    # The lids are a dome over the eyeball: its radius past the eyeball's.
    'lid': 0.0026,
    'mouth': _v(0.0, 1.468, 0.0),  # z found on the face (see `place_face`)
    'nose': _v(0.0, 1.503, 0.0),
    'brow': _v(0.036, 1.567, 0.0),
    'lipCorner': _v(0.017, 1.468, 0.0),
    'jaw': _v(0.0, 1.512, -0.012),
    'tongue': _v(0.0, 1.462, 0.040),
}
# The eye's opening, on the face: half its width, the arcs its upper and lower lids make (radii), how high
# the upper lid stands and how low the lower lies above and below the eye's middle, and its tilt (radians, the
# outer corner up +). A hero's eye: long and narrow, its lids nearly flat, the upper over the top of the iris.
EYE_OPENING = dict(half=0.0172, upper=0.040, lower=0.030, top=0.0082, bottom=0.0080, tilt=0.11, look=_unit(_v(0.20, -0.02, 1.0)))
# Where the eyes look: straight ahead, a touch down (the openings face out round the face; the irises do not).
EYE_GAZE = _unit(_v(0.02, -0.03, 1.0))


# ———————————————————————————————————————————————— the sculpt

# The head's sections, chin to crown: (y, half width, front z, back z, z of the widest, squareness of the front).
# Front view: wide at the cheekbones, a clean V down to a small pointed chin. Side view: an upright forehead, a flat
# brow, the face forward under it, the chin under the mouth; under the jaw the line runs back and up to its angle.
HEAD_ROWS = [
    (1.427, 0.009, 0.061, 0.047, 0.054, 2.0),
    (1.436, 0.017, 0.074, 0.028, 0.055, 2.0),
    (1.448, 0.027, 0.082, 0.004, 0.051, 2.0),
    (1.462, 0.039, 0.085, -0.016, 0.041, 2.1),
    (1.477, 0.050, 0.086, -0.028, 0.028, 2.2),
    (1.492, 0.060, 0.087, -0.056, 0.016, 2.3),
    (1.507, 0.067, 0.087, -0.088, 0.002, 2.4),
    (1.524, 0.074, 0.085, -0.104, -0.006, 2.6),
    (1.548, 0.079, 0.083, -0.113, -0.012, 2.7),
    (1.574, 0.084, 0.084, -0.118, -0.016, 2.5),
    (1.600, 0.087, 0.081, -0.118, -0.020, 2.3),
    (1.626, 0.086, 0.073, -0.113, -0.022, 2.15),
    (1.650, 0.080, 0.059, -0.100, -0.024, 2.05),
    (1.668, 0.068, 0.040, -0.080, -0.024, 2.0),
    (1.681, 0.047, 0.016, -0.055, -0.022, 2.0),
    (1.688, 0.020, -0.006, -0.034, -0.021, 2.0),
    (1.690, 0.004, -0.016, -0.026, -0.021, 2.0),
]


def head_shape():
    """The head without its openings: the lofted skull and face, the nose, the ears."""
    from sdf import Loft
    head = Loft(HEAD_ROWS)
    # The nose: a small ridge from between the eyes to a neat point.
    nose = Union([
        Cone(_v(0, 1.521, 0.0870), _v(0, 1.508, 0.0945), 0.0024, 0.0036),
        Ellipsoid(_v(0, 1.5065, 0.0905), (0.0052, 0.0030, 0.0038)),
    ], k=0.004)
    head = Union([head, nose], k=0.007)
    # The lips: the slightest fullness over the mouth.
    lips = Ellipsoid(_v(0, 1.470, 0.081), (0.017, 0.008, 0.006))
    head = Union([head, lips], k=0.008)
    # The ears: plain, a little flared, the bowl in them pressed in.
    PARTS['ear'] = Ellipsoid(_v(0.080, 1.528, -0.020), (0.0095, 0.027, 0.017), rot=(-0.22, -0.38, 0.0))
    PARTS['ear bowl'] = Ellipsoid(_v(0.0865, 1.525, -0.016), (0.005, 0.017, 0.0095), rot=(-0.22, -0.38, 0.0))
    ear = Carve(PARTS['ear'], PARTS['ear bowl'], k=0.003)
    head = Union([head, ear, ear.mirrored()], k=0.006)
    return head


def place_face(head):
    """Puts the face's parts on the head as sculpted: the mouth, the nose and the brows on its surface."""
    def front(x, y):
        hit = raycast(head, (x, y, 0.2), (0, 0, -1), far=0.2)
        return hit[2]
    FACE['mouth'][2] = front(0.0, FACE['mouth'][1])
    FACE['nose'][2] = front(0.0, FACE['nose'][1])
    FACE['brow'][2] = front(FACE['brow'][0], FACE['brow'][1])
    FACE['lipCorner'][2] = front(FACE['lipCorner'][0], FACE['lipCorner'][1]) - 0.004
    # The eyeball sits with its front just behind where the face is, under its lids' dome.
    e = FACE['eye']
    z = front(e['center'][0], e['center'][1])
    look = EYE_OPENING['look']
    e['center'] = e['center'] + 0  # (copy)
    e['center'][2] = z - e['radius'] * look[2] + 0.0015
    return FACE


def eye_frame():
    """The left eye's frame: (center, out along its look, right-to-left across, up)."""
    e = FACE['eye']
    f = EYE_OPENING['look']
    across = _unit(np.cross(_v(0, 1, 0), f))
    up = np.cross(f, across)
    t = EYE_OPENING['tilt']
    across, up = np.cos(t) * across + np.sin(t) * up, -np.sin(t) * across + np.cos(t) * up
    return e['center'], f, across, up


def gaze_frame():
    """The left eyeball's frame, as eye_frame, but along the gaze and upright (the iris is painted round it)."""
    g = EYE_GAZE
    a = _unit(np.cross(_v(0, 1, 0), g))
    return FACE['eye']['center'], g, a, np.cross(g, a)


def opening_2d(a, b):
    """The eye's opening (lens) as a 2D distance at (a across, b up) from the eye's middle: < 0 inside."""
    o = EYE_OPENING
    half, R1, R2, top, bottom = o['half'], o['upper'], o['lower'], o['top'], o['bottom']
    # The upper lid's arc (a circle centered below), the lower's (centered above), sharpest at the outer corner.
    c1 = top - R1
    c2 = -bottom + R2
    # The upper arc's peak a little toward the outer corner: the lid runs down to the nose, heavy over the iris.
    a1 = a - 0.0030
    d1 = np.sqrt(a1 * a1 + (b - c1) ** 2) - R1
    d2 = np.sqrt(a * a + (b - c2) ** 2) - R2
    # And never past the corners.
    d3 = np.abs(a) - half
    return np.maximum(np.maximum(d1, d2), d3)


class EyeOpening:
    """The prism the eye's opening cuts, out along its look, only as deep as the lids' dome."""

    def __init__(self, depth_in, depth_out):
        C, f, ac, up = eye_frame()
        self.C, self.f, self.ac, self.up = C, f, ac, up
        self.din, self.dout = depth_in, depth_out
        r = FACE['eye']['radius'] + 0.03
        self.lo, self.hi = C - r, C + r

    def field(self, P):
        q = P - self.C
        a, b, n = q @ self.ac, q @ self.up, q @ self.f
        d = opening_2d(a, b)
        # Only from inside the dome out past it.
        depth = np.maximum(self.din - n, n - self.dout)
        return np.maximum(d, depth)

    def mirrored(self):
        from sdf import Mirror
        return Mirror(self)


class MouthSlit:
    """The lips' parting: a thin lens across the mouth, cut back into a small cavity."""

    def __init__(self):
        m = FACE['mouth']
        self.m = m
        r = 0.05
        self.lo, self.hi = m - r, m + r

    def field(self, P):
        q = P - self.m
        x, y, z = q[:, 0], q[:, 1], q[:, 2]
        half = 0.0160
        # A lens: thickest at the middle (closed, a dark line), to nothing at the corners; set firm, the corners level.
        t = np.clip(1 - (x / half) ** 2, 0, 1)
        y0 = -0.0004 * (x / half) ** 2
        open_ = 0.0009 + 0.0005 * t
        d2 = np.maximum(np.abs(y - y0) - open_ * np.sqrt(t + 1e-6), np.abs(x) - half)
        # Back into the head no further than the cavity, out past the lips.
        depth = np.maximum(-0.016 - z, z - 0.02)
        return np.maximum(d2, depth)


def trunk_shape():
    ribs = Ellipsoid(_v(0, 1.232, -0.028), (0.138, 0.165, 0.102))
    back = Ellipsoid(_v(0, 1.250, -0.060), (0.150, 0.125, 0.072))
    upper = Ellipsoid(_v(0, 1.330, -0.014), (0.126, 0.068, 0.088))
    abdomen = Ellipsoid(_v(0, 1.062, -0.018), (0.126, 0.118, 0.086))
    pelvis = Ellipsoid(_v(0, 0.906, -0.020), (0.132, 0.092, 0.088))
    parts = [ribs, back, upper, abdomen, pelvis]
    # The chest: two flat, square plates, their lower edges defined.
    pec = PARTS['pec'] = Ellipsoid(_v(0.058, 1.258, 0.050), (0.074, 0.054, 0.032), rot=(-0.10, 0.12, 0.14))
    lat = Ellipsoid(_v(0.106, 1.215, -0.040), (0.046, 0.110, 0.064), rot=(0, 0, -0.18))
    oblique = Ellipsoid(_v(0.090, 0.990, -0.010), (0.044, 0.078, 0.064), rot=(0, 0, 0.10))
    glute = PARTS['glute'] = Ellipsoid(_v(0.064, 0.868, -0.060), (0.064, 0.072, 0.050))
    trap = Cone(_v(0.030, 1.424, -0.042), _v(0.146, 1.382, -0.032), 0.038, 0.026, up=(0, 1, 0))
    for p in [pec, lat, oblique, glute, trap]:
        parts += [p, p.mirrored()]
    trunk = Union(parts, k=0.045)
    neck = Cone(_v(0, 1.360, -0.030), _v(0, 1.486, -0.026), 0.050, 0.040)
    trunk = Union([trunk, neck], k=0.03)
    # The collarbones: a faint ridge under the skin, from the notch at the neck out to the shoulder.
    def under(x, y, r, rise=0.0022):
        hit = raycast(trunk, (x, y, 0.25), (0, 0, -1), far=0.3)
        return _v(x, y, hit[2] - r + rise)
    clav = Cone(under(0.024, 1.386, 0.0068), under(0.130, 1.384, 0.0062), 0.0068, 0.0062)
    return Union([trunk, clav, clav.mirrored()], k=0.010)


def arm_shape():
    S, E, W = JOINTS['shoulder'], JOINTS['elbow'], JOINTS['wrist']
    delt = Ellipsoid(S + _v(0.008, -0.014, 0.002), (0.052, 0.064, 0.056), rot=(0, 0, A_POSE))
    upper = Cone(S + _v(0, -0.01, 0), E, 0.045, 0.035)
    bicep = PARTS['bicep'] = Ellipsoid(S + 0.52 * (E - S) + _v(-0.002, 0, 0.014), (0.039, 0.078, 0.041), rot=(0, 0, A_POSE))
    tricep = PARTS['tricep'] = Ellipsoid(S + 0.45 * (E - S) + _v(0.004, 0, -0.018), (0.039, 0.085, 0.038), rot=(0, 0, A_POSE))
    elbow = Sphere(E + _v(0, 0, -0.004), 0.035)
    # (The forearm ends short of the wrist, so its round end never stands out of the back of the hand: the hand's
    # own sections carry it on through the wrist.)
    fore = Cone(E, W - 0.035 * ARM, 0.040, 0.026, squash=(0.82, 1.08), up=(0, 0, 1))
    forearm = Ellipsoid(E + 0.28 * (W - E) + _v(0.002, 0, 0.004), (0.039, 0.085, 0.043), rot=(0, 0, A_POSE))
    arm = Union([delt, upper, bicep, tricep, elbow, fore, forearm], k=0.025)
    return Union([arm, hand_shape()], k=0.008)


def hand_shape():
    """
    A hand: the palm lofted from its sections (as wide as the four knuckles, the back gently arched across, the palm
    side fuller and flatter), the thumb's mound and the little finger's pad standing on it round a hollow, the
    knuckles on its back; each finger flattened a little (wider than deep), tapering, its joints melted smooth; the
    thumb out of its mound.
    """
    R = np.stack([HAND_W, HAND_U, HAND_V], axis=1)  # an ellipsoid's radii: through the palm, down it, across it
    # The palm in its own frame: x across it (toward the thumb), y down it from the wrist, z out of the palm.
    frame = (WRIST, np.stack([HAND_V, HAND_U, HAND_W], axis=1))
    palm = Loft([
        # (u, half width, palm side, back, widest at, squareness, middle across)
        # From the forearm's end, through the wrist (wider across than through, flat on its back), to the palm.
        (-0.050, 0.0262, 0.0168, -0.0178, 0.000, 2.0, 0.000),
        (-0.026, 0.0270, 0.0150, -0.0158, 0.000, 2.1, 0.000),
        (-0.008, 0.0275, 0.0136, -0.0138, 0.001, 2.2, 0.001),
        (0.010, 0.031, 0.013, -0.012, 0.001, 2.3, 0.001),
        (0.035, 0.037, 0.0125, -0.0115, 0.001, 2.6, 0.001),
        (0.060, 0.040, 0.0115, -0.0108, 0.000, 2.8, 0.000),
        (0.080, 0.0405, 0.0105, -0.0100, 0.000, 2.8, 0.000),
        (0.093, 0.0365, 0.0080, -0.0080, 0.000, 2.4, 0.001),
    ], frame=frame)
    thenar = PARTS['thenar'] = Ellipsoid(hand_point(0.030, 0.023, 0.010), (0.015, 0.030, 0.018), rot=R)
    hypothenar = Ellipsoid(hand_point(0.048, -0.029, 0.007), (0.009, 0.033, 0.011), rot=R)
    parts = [palm, thenar, hypothenar]
    for name in ['index', 'middle', 'ring', 'pinky']:
        root = FINGERS[name][0][0]
        parts.append(Sphere(root - HAND_W * 0.0040 - HAND_U * 0.003, FINGER_SPEC[name]['r'][0] * 0.82))
    fingers = []
    for name in ['index', 'middle', 'ring', 'pinky', 'thumb']:
        pts, _ = FINGERS[name]
        if name == 'thumb':
            rs, depth = [0.0132, 0.0110, 0.0096, 0.0085], 0.88
        else:
            r0, r1 = FINGER_SPEC[name]['r']
            # Fullest at the knuckle, slimmer through each bone, to the pad.
            rs, depth = [r0, r0 * 0.90 + r1 * 0.10, r0 * 0.40 + r1 * 0.60, r1], FINGER_DEPTH
        segs = [Cone(pts[i], pts[i + 1], rs[i], rs[i + 1], squash=(1.0, depth), up=HAND_W) for i in range(3)]
        fingers.append(Union(segs, k=0.004))
    # The webs between the fingers: skin from knuckle to knuckle, a third of the way down the first bones (farther
    # on the palm side than on the back), so the fingers part below it and not at the knuckles.
    webs = []
    for a, b in [('index', 'middle'), ('middle', 'ring'), ('ring', 'pinky')]:
        pa, pb = FINGERS[a][0], FINGERS[b][0]
        top = 0.5 * (pa[0] + pb[0]) + HAND_W * 0.002
        low = 0.5 * (pa[0] + 0.34 * (pa[1] - pa[0]) + pb[0] + 0.34 * (pb[1] - pb[0])) + HAND_W * 0.003
        webs.append(Cone(top, low, 0.0068, 0.0040, squash=(1.0, 0.75), up=HAND_W))
    hand = Union(parts, k=0.010)
    # The fingers melt into the palm (and their webs into them) but not into each other; the thumb melts deeper
    # into its mound, so the skin from it to the hand is one smooth web, but never into the index finger beside it:
    # each blended onto the palm apart, then the two put together as they are.
    four = Union([Union(fingers[:4], k=0.0), Union(webs, k=0.0)], k=0.004)
    return Union([Union([hand, four], k=0.007), Union([hand, fingers[4]], k=0.011)], k=0.002)


def leg_shape():
    Hp, K, A, B = JOINTS['hip'], JOINTS['knee'], JOINTS['ankle'], JOINTS['ball']
    thigh = Cone(Hp + _v(0.004, 0.02, -0.004), K, 0.075, 0.054)
    quad = Ellipsoid(Hp + 0.45 * (K - Hp) + _v(0.006, 0, 0.024), (0.066, 0.140, 0.062))
    outer = Ellipsoid(Hp + 0.30 * (K - Hp) + _v(0.024, 0, -0.004), (0.046, 0.115, 0.050))
    knee = PARTS['kneecap'] = Ellipsoid(K + _v(0, 0.004, 0.024), (0.038, 0.042, 0.031))
    shin = Cone(K, A + _v(0, 0.012, 0), 0.047, 0.029)
    calf = PARTS['calf'] = Ellipsoid(K + 0.30 * (A - K) + _v(0.004, 0, -0.030), (0.046, 0.096, 0.046))
    # The foot, lofted from its sections front to back as a shoe's last is: the heel standing out behind the ankle,
    # the instep falling from the ankle to the toes, the ball its widest, the sole flat (cut by the ground), the arch
    # on its inner side lifted off the ground; the two ankle bones (the inner higher and farther forward), the heel's
    # cord; and five toes, each flattened, its tip turned down onto its pad, the big toe apart from the rest (where
    # the sandal's thong goes between) and the others stepping back in length to the little toe.
    frame = (_v(A[0], 0.0, 0.0), np.array([[1.0, 0, 0], [0, 0, 1.0], [0, 1.0, 0]]).T)
    last = Loft([
        # (z, half width, top, bottom, widest at, squareness, middle across)
        # (A foot of 15.5% of his height, 26 cm, as a man's is: the ankle a quarter of the way from the heel, the
        # ball of the big toe three quarters, as wide there as two fifths of its length, the heel two thirds as wide.)
        # The heel: its back a round, the bone standing out behind the ankle's cord and curving under onto the sole,
        # its top low behind, where the cord comes down onto it.
        (-0.086, 0.005, 0.038, 0.026, 0.031, 2.0, 0.000),
        (-0.083, 0.014, 0.045, 0.015, 0.030, 2.0, 0.000),
        (-0.077, 0.021, 0.050, 0.007, 0.030, 2.0, 0.000),
        (-0.068, 0.027, 0.057, 0.001, 0.029, 2.0, 0.000),
        (-0.055, 0.030, 0.066, -0.004, 0.029, 2.0, 0.000),
        (-0.040, 0.031, 0.077, -0.004, 0.029, 2.0, 0.000),
        # The instep, full over the arch, falling away to the ball and on to the toes.
        (-0.015, 0.032, 0.086, -0.004, 0.029, 2.2, 0.002),
        (0.015, 0.035, 0.078, -0.004, 0.026, 2.4, 0.004),
        (0.045, 0.041, 0.063, -0.004, 0.021, 2.5, 0.005),
        (0.075, 0.046, 0.046, -0.004, 0.017, 2.6, 0.005),
        (0.098, 0.049, 0.034, -0.004, 0.014, 2.6, 0.004),
        # (Its front on the slant of the toes' joints, falling back on the outer side, so each toe comes out of it in
        # turn, the little toe first.)
        (0.110, 0.044, 0.028, -0.004, 0.012, 2.4, -0.002),
        (0.119, 0.034, 0.023, -0.003, 0.011, 2.2, -0.010),
        (0.126, 0.025, 0.019, -0.002, 0.010, 2.0, -0.015),
    ], frame=frame)
    arch = Ellipsoid(_v(A[0] - 0.034, 0.000, 0.022), (0.016, 0.011, 0.044))
    last = Carve(last, arch, k=0.010)
    inner = Sphere(_v(A[0] - 0.021, A[1] + 0.004, A[2] + 0.004), 0.0085)
    outer_bone = Sphere(_v(A[0] + 0.023, A[1] - 0.008, A[2] - 0.010), 0.0085)
    cord = Cone(_v(A[0], 0.20, -0.040), _v(A[0], 0.046, -0.052), 0.012, 0.011, squash=(1.4, 1.0), up=(0, 0, 1))
    toes, roots = [], []
    # Each toe from its joint at the ball (the joints on a slant, the little toe's well back), fanning a little to its
    # tip: the big toe the longest and apart, the rest touching, each shorter than the one before.
    for (x0, z0, xm, zm, x1, z1, r) in [(-0.031, 0.103, -0.031, 0.136, -0.032, 0.161, 0.0125),
                                        (-0.008, 0.104, -0.007, 0.131, -0.005, 0.153, 0.0082),
                                        (0.008, 0.097, 0.010, 0.121, 0.012, 0.141, 0.0077),
                                        (0.0225, 0.088, 0.025, 0.109, 0.028, 0.127, 0.0072),
                                        (0.0355, 0.077, 0.038, 0.095, 0.042, 0.110, 0.0067)]:
        a0 = _v(B[0] + x0, 0.015, z0)
        a1 = _v(B[0] + xm, 0.017, zm)
        a2 = _v(B[0] + x1, 0.010, z1)
        roots.append(Cone(a0, a1, r, r * 0.96, squash=(1.0, 0.80), up=(0, 1, 0)))
        toes.append(Union([roots[-1], Cone(a1, a2, r * 0.96, r * 0.88, squash=(1.0, 0.78), up=(0, 1, 0))], k=0.003))
    PARTS['toes'] = roots  # (the big toe's first, the little toe's last: checks.py holds them so)
    foot = Union([last, inner, outer_bone, cord], k=0.012)
    foot = Union([foot, Union(toes, k=0.0)], k=0.007)
    leg = Union([thigh, quad, outer, knee, shin, calf], k=0.03)
    leg = Union([leg, foot], k=0.026)
    # A flat sole.
    ground = Plane(_v(0, 0, 0), _v(0, -1, 0), lo=_v(-0.5, -0.05, -0.3), hi=_v(0.5, 2.0, 0.4))
    return Common(leg, ground, k=0.004)


def body_shape():
    """The whole skin, openings and all, and the head as it was before its openings were cut (to put the face on)."""
    head = head_shape()
    place_face(head)
    e = FACE['eye']
    lid = Sphere(e['center'], e['radius'] + FACE['lid'])
    head = Union([head, lid, lid.mirrored()], k=0.006)
    opening = EyeOpening(depth_in=e['radius'] * 0.25, depth_out=e['radius'] + 0.02)
    head = Carve(head, Union([opening, opening.mirrored()]), k=0.0012)
    mouth = MouthSlit()
    cavity = Ellipsoid(FACE['mouth'] + _v(0, -0.004, -0.024), (0.021, 0.014, 0.016))
    head = Carve(head, Union([mouth, cavity], k=0.006), k=0.0015)
    trunk = trunk_shape()
    arm, leg = arm_shape(), leg_shape()
    body = Union([trunk, arm, arm.mirrored()], k=0.022)
    # (The legs joined to each other without blending, so the thighs never web together at the crotch.)
    body = Union([body, Union([leg, leg.mirrored()], k=0.0)], k=0.035)
    body = Union([body, head], k=0.016)
    return body


BOUNDS = (_v(-0.37, -0.004, -0.16), _v(0.37, 1.69, 0.21))
HEAD_BOUNDS = (_v(-0.11, 1.40, -0.135), _v(0.11, 1.69, 0.125))
