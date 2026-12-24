"""
Fits the forms to the drawing: what is hair, what is him and what is paper is read off it, and the meshes are drawn
across the picture plane, a little at a time, until their edges as it sees them fall on its own (the middle of its lines).
"""
import numpy as np
from scipy.ndimage import binary_dilation, distance_transform_edt, gaussian_filter, label, map_coordinates
from scipy.spatial import cKDTree
from skimage.draw import polygon2mask

import marks as M
import raster as R

PAPER, HIM, HAIR = 0, 1, 2

# Where his hair ends on him, down the middle of the drawing's lines: from the tuft's foot over his brow, round the point of
# the forelock and the slit behind it, down the temple, and round the ear to his shoulder; then back outside him.
HAIRLINE = ((1036, 522), (1031, 490), (1025, 420), (1013, 335), (996, 288), (972, 257), (920, 253), (830, 255), (745, 254), (727, 308),
            (702, 354), (672, 386), (626, 408), (641, 384), (651, 360), (627, 392), (616, 440), (594, 498), (574, 528), (530, 520), (508, 520),
            (501, 560), (500, 596), (509, 632), (541, 662), (526, 682), (519, 722), (450, 752), (200, 752), (200, 0), (1300, 0), (1300, 522))


def read(art, part):
    """Which of the three each of the drawing's pixels is; its lines are shared between what lies either side of them."""
    light = M.lightness(art)
    solid = binary_dilation(light < .36, iterations=1)
    names, n = label(~solid)
    ours = np.bincount(names.ravel(), (part < 0).ravel(), n + 1) / np.maximum(np.bincount(names.ravel(), minlength=n + 1), 1)
    big = np.bincount(names.ravel(), minlength=n + 1) > 600
    paper = (ours > .6) & big
    paper[0] = False
    out = np.where(paper[names], PAPER, HIM)
    near = distance_transform_edt(solid, return_distances=False, return_indices=True)
    out = out[near[0], near[1]]
    k = len(art) / 1600
    out[(out == HIM) & polygon2mask(out.shape, np.array(HAIRLINE)[:, ::-1] * k)] = HAIR
    return out


def edge(mask):
    """A mask's edge: points on it, and the way out of it at each."""
    soft = gaussian_filter(mask.astype(float), 2)
    gy, gx = np.gradient(soft)
    line = mask & ~(np.roll(mask, 1, 0) & np.roll(mask, -1, 0) & np.roll(mask, 1, 1) & np.roll(mask, -1, 1))
    y, x = np.nonzero(line)
    n = -np.stack([gx[y, x], gy[y, x]], -1)
    return np.stack([x, y], -1) + .5, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def drift(have, want, reach, spread, cell=4):
    """How far to move each place in the picture for one mask's edge to go toward another's."""
    (p, n), (q, m) = edge(have), edge(want)
    # Nearest in place and in the way they face, each way about.
    lean = 14
    a, b = np.concatenate([p, n * lean], 1), np.concatenate([q, m * lean], 1)
    d, i = cKDTree(b).query(a, distance_upper_bound=reach)
    e, j = cKDTree(a).query(b, distance_upper_bound=reach)
    at = np.concatenate([p[d < reach], p[j[e < reach]]])
    move = np.concatenate([q[i[d < reach]] - p[d < reach], q[e < reach] - p[j[e < reach]]])
    size = len(have) // cell
    k = np.clip((at / cell).astype(int), 0, size - 1)
    k = k[:, 1] * size + k[:, 0]
    total, near = np.zeros((size, size, 2)), np.zeros((size, size))
    # Close to the edge it goes as the edge there does; farther off, as the edges round about do, less and less.
    for s, weight in ((spread, 1), (spread * 4, .02)):
        count = gaussian_filter(np.bincount(k, minlength=size * size).reshape(size, size).astype(float), s / cell)
        near += weight * count
        for c in range(2):
            total[..., c] += weight * gaussian_filter(np.bincount(k, move[:, c], size * size).reshape(size, size), s / cell)
    field = total / (near + 2e-4)[..., None]
    return lambda xy: np.stack([map_coordinates(field[..., c], [xy[:, 1] / cell - .5, xy[:, 0] / cell - .5], order=1, mode='nearest') for c in range(2)], -1)


def fit(points, faces, names, art, rounds=(60, 50, 40, 32, 24, 18, 14, 10)):
    """The forms' points, moved. `points` and `faces` are each form's."""
    size = len(art)
    points = [p.copy() for p in points]
    start = np.cumsum([0] + [len(p) for p in points])
    F = np.concatenate([f + s for f, s in zip(faces, start)])
    of = np.concatenate([np.full(len(f), k) for k, f in enumerate(faces)])
    locks = [k for k, n in enumerate(names) if n in ('hair', 'roots')]
    want = None
    for turn, reach in enumerate(rounds):
        V = np.concatenate(points)
        _, face, _ = R.fill(R.drawn(V, size), V[:, 1], F, size, size)
        part = np.where(face >= 0, of[face], -1)
        if want is None:
            want = read(art, part)
        have = np.where(part < 0, PAPER, np.where(np.isin(part, locks), HAIR, HIM))
        off = (have != want).mean() * 100
        print(f'  fit {turn}: {off:.2f}% of the picture out of place')
        spread = max(6, reach * .3)
        hair, face, all_of_him = (drift(a, b, reach, spread) for a, b in ((have == HAIR, want == HAIR), (have == HIM, want == HIM), (have != PAPER, want != PAPER)))
        for k, p in enumerate(points):
            step = (hair if k in locks else face if names[k] == 'skin' else all_of_him)(R.drawn(p, size)) * .8 * 4 / size
            p[:, 0] += step[:, 0]
            p[:, 2] -= step[:, 1]
    return points, want
