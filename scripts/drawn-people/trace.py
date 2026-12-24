"""
Traces a pen drawing: every line of it as the path down its middle and half its width along that, in the drawing's own pixels.

    python trace.py <drawing> <out.json>       (needs scikit-image, scipy and Pillow)

Writes [[[x, y, half width], ...], ...]. figure modules lay these on the forms from where the drawing was seen (kit.Viewpoint).
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter1d, zoom
from skimage.measure import label
from skimage.morphology import skeletonize

FINE = 3        # How many times finer than its pixels it is traced.
AROUND = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)]


def trace(path):
    ink = zoom(np.array(Image.open(path).convert('L')).astype(float), FINE, order=3) < 128
    lab = label(ink, connectivity=2)
    ink &= np.bincount(lab.ravel())[lab] >= 14 * FINE
    thick, points = distance_transform_edt(ink), set(map(tuple, np.argwhere(skeletonize(ink))))

    def near(p):
        return [(p[0] + a, p[1] + b) for a, b in AROUND if (p[0] + a, p[1] + b) in points]

    def ways(p):
        on = [(p[0] + a, p[1] + b) in points for a, b in AROUND]
        return sum(not on[i] and on[(i + 1) % 8] for i in range(8))
    forks, ends, used, paths = {p for p in points if ways(p) >= 3}, {p for p in points if len(near(p)) == 1}, set(), []

    def walk(start, then):
        path = [start, then]
        while path[-1] not in forks and path[-1] not in ends:
            on = [q for q in near(path[-1]) if q not in path[-8:] and (q in forks or q not in used)]
            if not on:
                break
            path.append(min(on, key=lambda q: (q not in forks, abs(q[0] - path[-1][0]) + abs(q[1] - path[-1][1]))))
        used.update(q for q in path if q not in forks)
        return path
    for p in [*sorted(ends), *sorted(forks), *sorted(points)]:
        for q in near(p):
            if q not in used and q not in forks and (p not in used or p in ends):
                paths.append(walk(p, q))
    out = []
    for path in paths:
        a = np.array(path, float)
        if len(a) < 4 * FINE and (path[0] in forks or path[-1] in forks):
            continue        # A spur of the thinning, not a line.
        w = np.array([thick[q] for q in path])
        if len(a) > 4:
            soft = min(6, len(a) / 6)
            ends_ = a[[0, -1]]
            a, w = gaussian_filter1d(a, soft, axis=0, mode='nearest'), gaussian_filter1d(w, soft, mode='nearest')
            a[[0, -1]] = ends_
        a, w = np.concatenate([a[::4], a[-1:]]), np.concatenate([w[::4], w[-1:]])
        out.append(np.round(np.stack([a[:, 1] / FINE + .2, a[:, 0] / FINE + .2, w / FINE], 1), 2).tolist())
    return sorted(out, key=len, reverse=True)


if __name__ == '__main__':
    made = trace(sys.argv[1])
    with open(sys.argv[2], 'w') as f:
        json.dump(made, f, separators=(',', ':'))
    print(len(made), 'lines')
