"""
The hair's cards: a painted picture for each cut, too soft to hold up near. Which way it runs is read from the paint, and
strands are combed along it, into its shade, its broken edges and a normal map.
"""
import io

import numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import gaussian_filter, sobel

from maps import pack64, picture, smooth
from module import unit, unpack64


@njit(parallel=True, cache=True)
def comb(noise, dx, dy, reach):
    """Noise smeared along a field of directions: each texel the mean of the noise `reach` texels both ways along it."""
    n, m = noise.shape
    out = np.empty((n, m), np.float32)
    for j in prange(n):
        for i in range(m):
            total, weight = noise[j, i], 1.0
            for way in (1.0, -1.0):
                x, y, u, v = float(i), float(j), dx[j, i] * way, dy[j, i] * way
                for step in range(reach):
                    x += u
                    y += v
                    a, b = int(x + 0.5), int(y + 0.5)
                    if a < 0 or b < 0 or a >= m or b >= n:
                        break
                    p, q = dx[b, a], dy[b, a]
                    # (A direction is as good as its opposite: the one that goes on the way it was going.)
                    if p * u + q * v < 0:
                        p, q = -p, -q
                    u, v = p, q
                    w = 1 - step / reach
                    total += noise[b, a] * w
                    weight += w
            out[j, i] = total / weight
    return out


def strands(key, others, size=1536):
    """One cut's card, from the largest picture there is of it."""
    best = max((Image.open(io.BytesIO(unpack64(t[key]))) for t in others if key in t), key=lambda im: im.size[0])
    im = np.asarray(best.convert("RGBA").resize((size, size), Image.LANCZOS), np.float32) / 255
    alpha = im[..., 3]
    lum = im[..., :3] @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    there = (alpha > 0.1).astype(np.float32)
    even = lambda a, s: gaussian_filter(a * there, s) / np.maximum(gaussian_filter(there, s), 1e-3)
    ground = np.maximum(even(lum, 40), 0.01)
    rel = np.where(there > 0, lum / ground, 1)                                         # its shade against what is round it
    # The way it runs: across the steepest change of shade, evened out over a few strands.
    f = gaussian_filter(np.log(np.maximum(rel, 0.05)), 1.0)
    gx, gy = sobel(f, 1) * there, sobel(f, 0) * there
    s = size / 1536 * 11
    xx, yy, xy = (gaussian_filter(v, s) for v in (gx * gx, gy * gy, gx * gy))
    turn = 0.5 * np.arctan2(2 * xy, xx - yy) + np.pi / 2
    dx, dy = np.cos(turn).astype(np.float32), np.sin(turn).astype(np.float32)
    rng = np.random.default_rng(len(key))
    level = lambda a: (a - a.mean()) / a.std()
    fine = level(comb(rng.normal(size=(size, size)).astype(np.float32), dx, dy, 34))
    locks = level(comb(gaussian_filter(rng.normal(size=(size, size)), 2.6).astype(np.float32), dx, dy, 60))
    h = np.clip(0.62 * fine + 0.55 * locks, -2.4, 2.4) + 0.5 * np.clip((rel - even(rel, 5)) / 0.15, -1.5, 1.5)
    # Where it thins out it thins by the strand.
    edge = smooth(0.30, 0.72, alpha + 0.17 * np.clip(fine + 0.6 * locks, -2, 2) * smooth(0.02, 0.3, alpha) * smooth(1.0, 0.8, alpha))
    shade = 0.5 * np.clip(rel, 0.35, 2.2) ** 0.6 * (np.clip(ground / even(lum, 220), 0.5, 1.6)) ** 0.35 * (1 + 0.15 * h)
    gray = np.clip(shade * there + 0.5 * (1 - there), 0, 1)
    out = np.dstack([gray] * 3 + [np.clip(edge, 0, 1)])
    data = io.BytesIO()
    Image.fromarray(np.rint(out * 255).astype(np.uint8)).save(data, "WEBP", quality=80, method=4, exact=False)
    slope = 0.85
    ny, nx = np.gradient(gaussian_filter(h, 0.7))
    normal = unit(np.dstack([-slope * nx, slope * ny, np.ones_like(nx)]))              # (v runs up, the rows down)
    return pack64(data.getvalue()), picture(normal[::-1] * 0.5 + 0.5, 62)


def bake(fig, figures):
    """Every cut the figure can wear: { its picture's name: the picture } and { name-normal: ... }."""
    out = {}
    for group in fig.data["groups"]:
        key = group["map"]
        if group.get("cut") and key and key not in out:
            out[key], out[key.replace("_diffuse.png", "") + "-normal"] = strands(key, [f.data["textures"] for f in figures])
    return out
