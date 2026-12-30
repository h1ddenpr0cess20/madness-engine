"""Lays a specimen's photograph from below over its photograph from above.

    python scripts/wildlife/register.py <species> <above.jpg> <below.jpg>

The two are of one specimen, so its outline from below, mirrored, is its outline from above, but for how it was put down. This finds
the outlines and the affine map between them, and writes specimens/<species>.png: from above, then from below laid over it, side by
side, clear outside the insect. The photographs are listed, with whose they are, in docs/wildlife.md.
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd
from scipy.optimize import minimize

HERE = os.path.dirname(os.path.abspath(__file__))
WARM = {'peacock': 60, 'red admiral': 60}      # (these two were photographed from below before a brown ground)


def outline(a, warmest=14):
    """Where the insect is in a photograph on a plain white or a dark, softly lit ground."""
    a = a.astype(float)
    ground = np.median(np.r_[a[:20].reshape(-1, 3), a[-20:].reshape(-1, 3)], 0)
    if ground.mean() > 128:
        m = (255 - a.min(-1)) > 22
    else:
        g = nd.gaussian_filter(a.mean(-1), 0.8)
        mean = nd.uniform_filter(g, 7)
        rough = np.sqrt(np.maximum(nd.uniform_filter(g * g, 7) - mean * mean, 0))
        calm = (rough < 1.7) & (a[..., 0] - a[..., 2] < warmest) & (mean < 95)
        l, _ = nd.label(calm)
        edge = np.unique(np.r_[l[0], l[-1], l[:, 0], l[:, -1]])
        m = ~nd.binary_dilation(np.isin(l, edge[edge > 0]), iterations=3)
    m = nd.binary_opening(m, iterations=2)
    l, n = nd.label(m)
    m = l == 1 + np.argmax(nd.sum(m, l, range(1, n + 1)))
    return nd.binary_fill_holes(nd.binary_closing(m, iterations=3))


def main(name, above, below):
    D = np.array(Image.open(above).convert('RGB'))
    V = np.array(Image.open(below).convert('RGB').transpose(Image.FLIP_LEFT_RIGHT))
    d, v = outline(D), outline(V, WARM.get(name, 14))
    f = 4
    a = nd.zoom(d.astype(float), 1 / f, order=1)
    b = nd.gaussian_filter(nd.zoom(v.astype(float), 1 / f, order=1), 2)
    soft = nd.gaussian_filter(a, 2)[::3, ::3]
    ca, cb = np.array(nd.center_of_mass(a)), np.array(nd.center_of_mass(b))
    s = np.sqrt(b.sum() / a.sum())
    warp = lambda p, P: P @ np.array([[s + p[0], p[1]], [p[2], s + p[3]]]).T + cb + p[4:6] * 100
    Y, X = np.mgrid[0:a.shape[0]:3, 0:a.shape[1]:3]
    P = np.stack([Y - ca[0], X - ca[1]], -1)

    def off(p):
        q = warp(p, P)
        return ((nd.map_coordinates(b, [q[..., 0], q[..., 1]], order=1) - soft) ** 2).mean()
    p = minimize(off, np.zeros(6), method='Powell', bounds=[(-0.15, 0.15)] * 4 + [(-0.3, 0.3)] * 2, options=dict(maxiter=8, xtol=1e-4)).x
    Y, X = np.mgrid[0:D.shape[0], 0:D.shape[1]]
    q = warp(p, np.stack([Y / f - ca[0], X / f - ca[1]], -1)) * f
    W = np.stack([nd.map_coordinates(V[..., c].astype(float), [q[..., 0], q[..., 1]], order=1, mode='nearest') for c in range(3)], -1)
    w = nd.map_coordinates(v.astype(float), [q[..., 0], q[..., 1]], order=1) > 0.5
    print(name, 'outlines agree', round((w & d).sum() / (w | d).sum(), 3))
    out = np.concatenate([np.dstack([D, d * 255]), np.dstack([W.clip(0, 255), w * 255])], 1).astype(np.uint8)
    out[out[..., 3] == 0] = 0
    os.makedirs(os.path.join(HERE, 'specimens'), exist_ok=True)
    # (Only what is used of it is kept: the right half, and a little of the left for the body.)
    h, wide = D.shape[:2]
    out = np.concatenate([out[:, 780:wide], out[:, wide + 780:]], 1)
    Image.fromarray(out).save(os.path.join(HERE, 'specimens', f'{name}.webp'), quality=94, method=6)


if __name__ == '__main__':
    main(*sys.argv[1:])
