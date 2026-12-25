"""
Traces a pen drawing: every line of it as the path down its middle and half its width along that, in the drawing's own pixels.

    python trace.py <drawing> <out.json> [--sorted|--colored]       (needs scikit-image, scipy and Pillow)

Writes [[[x, y, half width], ...], ...]; or `--sorted`, { ink, hair, solid }: the black lines, those of hair drawn in a dark brown, and
the edges ([[x, y], ...]) of what is filled in black. Its other colors are left out, as if it had never been colored in. `--colored` is for one filled in with colors nearly as dark as its lines: { ink, solid },
the ink being what is dark beside whatever is next to it. figure modules lay these on the forms from where the drawing was seen (kit.Viewpoint).
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d, maximum_filter, zoom
from skimage.measure import approximate_polygon, find_contours, label
from skimage.morphology import skeletonize

FINE = 3        # How many times finer than its pixels it is traced.
AROUND = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)]


def trace(path):
    return lines_of(zoom(np.array(Image.open(path).convert('L')).astype(float), FINE, order=3) < 128)


def trace_sorted(path, dark=110, brown=11, solid=16):
    """The black lines, the hair's and the solid blacks (what a disk `solid` pixels in radius fits in), each apart."""
    # (By its brightest channel: a color is paper then, and the brown still dark.)
    light = np.array(Image.open(path).convert('RGB')).max(2).astype(float)
    ink = zoom(light, FINE, order=1) < dark
    # (Each spot of ink is the hair's if most of it round there is: the edge of a black line is as light as the brown.)
    inked = light < dark
    share = gaussian_filter((inked & (light > brown)).astype(float), 3) / np.maximum(gaussian_filter(inked.astype(float), 3), 1e-6)
    hair = ink & (zoom(share, FINE, order=1) > .62)
    lab = label(hair, connectivity=2)
    hair &= np.bincount(lab.ravel())[lab] >= 4000 * FINE
    lines, fills = parted(ink & ~hair, solid, 11)
    return {'ink': lines, 'hair': lines_of(hair), 'solid': fills}


def trace_colored(path, least=60, solid=5.5):
    """The lines and the solid blacks of a drawing in thin black line, whatever it is filled in with that is lighter than `least`."""
    light = np.array(Image.open(path).convert('RGB')).max(2).astype(float)
    # (Half as light as the lightest pixel touching it: an edge is halfway from the ink to the color it is on, each side of a line by its own.)
    beside = np.maximum(maximum_filter(light, 3), least)
    lines, fills = parted(zoom(light / beside, FINE, order=1) < .5, solid, 3.5)
    return {'ink': lines, 'solid': fills}


def parted(black, solid, line):
    """Ink as its lines and the edges of what is filled in: what a disk `solid` pixels in radius fits in, a `line`'s width of it left to the lines."""
    core = distance_transform_edt(black) > solid * FINE
    blob = distance_transform_edt(~core) <= solid * FINE
    # (What is filled keeps a line's width of itself all round, to be traced as the line it was filled up to.)
    inner = distance_transform_edt(blob) > line * FINE
    fills = [approximate_polygon(q[:, ::-1] / FINE, .4) for q in find_contours(gaussian_filter(blob.astype(float), FINE), .5)]
    return lines_of(black & ~inner), [np.round(q, 1).tolist() for q in fills]


def lines_of(ink):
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
        while path[-1] not in forks and path[-1] not in ends and (path[-1] != start or len(path) < 3):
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
    made = (trace_sorted if '--sorted' in sys.argv else trace_colored if '--colored' in sys.argv else trace)(sys.argv[1])
    with open(sys.argv[2], 'w') as f:
        json.dump(made, f, separators=(',', ':'))
    print(*(f'{len(q)} {k}' for k, q in made.items()) if isinstance(made, dict) else (len(made), 'lines'))
