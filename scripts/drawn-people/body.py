"""
The body under a drawn person's clothes, and the clothes: limbs that swell and taper along their length as limbs do, a top cut in
one piece with its sleeves, and trousers. In build space, on the ink man's joints.
"""
from kit import B, E, capsule, cut, ellipsoid, join, np, step

# Down his left arm and leg: where the middle of it is, and how thick it is there.
ARM = ((1.27, .12, -1.56, .290), (1.43, .125, -2.30, .280), (1.57, .135, -3.05, .238), (1.65, .14, -3.50, .218), (1.68, .07, -3.95, .232), (1.72, -.04, -4.60, .178), (1.74, -.10, -5.00, .148))
LEG = ((.50, .14, -5.05, .530), (.56, .11, -6.00, .500), (.60, .06, -7.10, .435), (.62, .04, -8.00, .388), (.645, .09, -8.80, .385), (.68, .15, -9.90, .352), (.70, .15, -10.95, .350))


def limb(p, stations, more=0.0, sign=1):
    """A form round a line of joints, as thick at each as it says (and `more`), running straight from one to the next."""
    d = None
    for a, b in zip(stations, stations[1:]):
        c = capsule(p, (sign * a[0], *a[1:3]), (sign * b[0], *b[1:3]), a[3] + more, b[3] + more)
        d = c if d is None else np.minimum(d, c)
    return d


def arm_form(p):
    """His left arm, bare, and the ink man's hand on the end of it."""
    return join(limb(p, ARM), cut(B.arm_form(p), p[..., 2] + 4.94, .04), .05)


def trunk_form(p, waist=1.13, collar=None, shoulder=((.42, .12, -1.03), (1.18, .12, -1.42), .38, .38)):
    """A top without its sleeves: shoulders, chest and a body that hangs straight from it, clear of what is under it at the hem."""
    d = ellipsoid(p, (0, .10, -2.35), (1.36, .74, 1.55))
    d = join(d, np.maximum(B.column(p, waist, .72), p[..., 2] + 2.3), .35)
    for s in (-1, 1):
        a, b, *thick = shoulder
        d = join(d, capsule(p, (s * a[0], *a[1:]), (s * b[0], *b[1:]), *thick), .25)
    if collar:      # Cut close round the neck, with no band to it.
        d = cut(join(np.minimum(d, capsule(p, (0, .24, -1.8), (0, .22, -.8), .60, .58)), capsule(p, (0, .10, -1.6), (0, .10, 0), .605, .60), .07), p[..., 2] - collar(p[..., 1]), .012)
    else:
        d = join(d, cut(B.neck_form(p) - .055, p[..., 2] - B.collar_line(p[..., 1]), .03), .10)
    return cut(d, B.HEM + .35 * np.maximum(0, -B.column(p, waist - .03, .69)) - p[..., 2], .03)


def one_piece(trunk, sleeve, between=None):
    """
    A top and its sleeves as one form with no seam to come apart, and how each point of it is moved. With `between`, how far out the
    middle of the room between them is at each height, both are rounded off to either side of that: a sleeve cut to the shape of
    his side is hollow there, and is all ink seen along it.
    """
    def apart(p):
        # (Below the armpit they are two things, with room between them however he stands.)
        a, b, low = trunk(p), np.minimum(sleeve(p, 1), sleeve(p, -1)), step(-p[..., 2], 2.45, 2.95)
        if between:
            off = np.abs(p[..., 0]) - between(p[..., 2])
            return cut(a, off + .05 - .6 * (1 - low), .16), cut(b, .05 - off - .6 * (1 - low), .16), low
        return a, np.maximum(b, .10 * low - a - .5 * (1 - low)), low

    def form(p):
        a, b, low = apart(p)
        k = .16 * (1 - low) + .004
        return np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)

    def weights(p):
        a, b, low = apart(p)
        share = step((a - b) / (.20 - .18 * low), -1, 1)
        out = {k: v * (1 - share) for k, v in E.shirt_weights(p).items()}
        for k, v in E.arm_weights(p).items():
            out[k] = out.get(k, 0) + v * share
        return out
    return form, weights


def trouser_form(p):
    d = cut(np.maximum(B.column(p, 1.05, .62), p[..., 2] + 4.36), -5.35 - p[..., 2], .35)
    legs = np.minimum(limb(p, LEG), limb(p, LEG, sign=-1))
    # A little longer than his leg: it gives over the shoe.
    low = np.clip((-9.9 - p[..., 2]) / .9, 0, 1)
    legs = legs + low * .018 * np.sin(p[..., 2] * 11 + p[..., 0] * 2)
    return cut(join(d, legs, .16), B.CUFF - .08 - p[..., 2], .03)
