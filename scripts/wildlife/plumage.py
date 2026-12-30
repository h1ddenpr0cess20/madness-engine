"""The feathers' picture: one square atlas for a bird, with every flight feather painted in its own cell and the contour feathers' barbs.

A cell is painted by where it is on its feather: `t` from the quill (0) to the tip (1), `v` from the edge of the outer vane (-1)
to that of the inner (1). The picture's rows run down from the tip; its texture coordinates run up from the quill.
"""
import numpy as np

from kit import ease, smooth_noise, to_srgb

SIZE = 2048
WIDE, TALL = 128, 768          # a flight feather's cell
CONTOUR, SHORT = 256, 512      # a contour feather's
# Which cells there are, in order: 16 to a row, two rows of them.
CELLS = [*(f'P{i}' for i in range(1, 11)), *(f'S{i}' for i in range(1, 11)), *(f'R{i}' for i in range(1, 7)), 'greater', 'primary covert', 'alula', 'under primary', 'under secondary', 'under tail']
CONTOURS = 8


def cell(name):
    """Where a cell is in the picture: (u0, v0, u1, v1), v up."""
    e = 1.5 / SIZE
    if isinstance(name, int):
        x, y, w, h = name * CONTOUR, 2 * TALL, CONTOUR, SHORT
    else:
        i = CELLS.index(name)
        x, y, w, h = i % 16 * WIDE, i // 16 * TALL, WIDE, TALL
    return x / SIZE + e, 1 - (y + h) / SIZE + e, (x + w) / SIZE - e, 1 - y / SIZE - e


def barbs(t, v, shaft, long, seed, fine=150):
    """The barbs' ridges, from -1 to 1, leaving the shaft toward the tip; `long`: how long the feather is for its width."""
    d = np.abs(v - shaft)
    n = smooth_noise(t.shape, (9, 5), seed) - 0.5
    return np.sin(2 * np.pi * fine * (t - d * 0.42 / long + n * 0.012))


def flight(paint, name, seed):
    """A flight feather: its color (linear), height and how solid it is."""
    y, x = np.mgrid[0:TALL, 0:WIDE]
    t, v = 1 - (y + 0.5) / TALL, (x + 0.5) / WIDE * 2 - 1
    shaft = SHAFT(name)
    color = np.array(paint(name, t, v), float)
    b = barbs(t, v, shaft, 5.0, seed, 190)
    n = smooth_noise(t.shape, (60, 4), seed + 1) * 0.6 + smooth_noise(t.shape, (14, 3), seed + 2) * 0.4
    d = np.abs(v - shaft)
    quill = np.clip(1 - d / (0.055 * (1.15 - t) + 0.012), 0, 1)
    shade = (1 + 0.075 * b + 0.16 * (n - 0.5)) * (1 - 0.16 * ease(0.12, 0.02, d) * (1 - quill)) * (1 - 0.12 * ease(0.86, 1, np.abs(v)))
    lit = color * shade[..., None]
    tone = color.mean(-1, keepdims=True)
    lit = lit * (1 - quill[..., None] * 0.55) + quill[..., None] * 0.55 * (0.35 * tone + 0.03 + 0.25 * color)
    high = 0.16 * b * (1 - quill) + 1.6 * np.sqrt(quill)
    # Where barbs have come unzipped, near the edge.
    alpha = np.ones(t.shape)
    r = np.random.default_rng(seed + 5)
    for _ in range(3):
        at, side, deep = r.uniform(0.35, 0.93), r.choice([-1, 1]), r.uniform(0.10, 0.28)
        w = np.abs(t - d * 0.42 / 5 * 1.0 - at)
        alpha = np.where((v * side > 1 - deep) & (w < 0.0035 * (v * side - 1 + deep) / deep), 0, alpha)
    return lit, high, alpha


def contour(seed, loose, speckle=None):
    """A contour feather in grays, to be tinted by its points' colors: round-tipped, its barbs coming apart at the edge by `loose`."""
    y, x = np.mgrid[0:SHORT, 0:CONTOUR]
    t, v = 1 - (y + 0.5) / SHORT, (x + 0.5) / CONTOUR * 2 - 1
    r = np.random.default_rng(seed)
    d = np.abs(v)
    n = smooth_noise(t.shape, (9, 5), seed) - 0.5
    line = t - d * 0.30 + n * 0.03
    fine = 58
    b = np.sin(2 * np.pi * fine * line)
    # Each barb is as long as it is.
    k = np.floor(line * fine).astype(int) + 40
    side = (v > 0).astype(int)
    long = r.random((400, 2))[np.clip(k, 0, 399), side]
    # The outline: how far across it reaches at t, round at the tip.
    edge = 0.95 * np.sqrt(np.clip(1 - np.clip((t - 0.50) / 0.48, 0, 1) ** 2.1, 0, 1)) * (0.75 + 0.25 * ease(0, 0.35, t))
    out = d / np.maximum(edge, 1e-3)
    reach = 1 - loose * 0.45 * long ** 1.5
    # Toward their ends the barbs thin and stand apart.
    apart = np.maximum(ease(0.66, 1.0, out), ease(0.80, 0.98, t)) * loose
    alpha = ease(0.03, -0.03, out - reach) * ease(-0.25, 0.25, b - (-1.3 + 1.75 * apart))
    alpha = np.where(t > 0.975, 0, alpha)
    quill = np.clip(1 - d / 0.022, 0, 1) * (t < 0.93)
    shade = 0.95 + 0.03 * np.sin(2 * np.pi * 92 * line) + 0.10 * (smooth_noise(t.shape, (30, 9), seed + 3) - 0.5) + 0.05 * quill
    shade *= 0.86 + 0.14 * ease(0.15, 0.75, t)            # in the shadow of the one over it
    if speckle:
        # The spot belongs to the barbs. It needs no extra surface above the feather.
        at, radius = speckle
        dist = np.hypot(0.25 * v, t - at - 0.03 * d + 0.003 * b)
        shade *= 1 - 0.94 * ease(radius, 0.75 * radius, dist)
    return np.repeat(shade[..., None], 3, -1), 0.05 * b + 0.25 * quill, alpha


def SHAFT(name):
    """Where the shaft runs across a feather, from -1 (outer edge) to 1."""
    if name[0] == 'P' or name in ('alula', 'primary covert', 'under primary'):
        i = int(name[1:]) if name[1:].isdigit() else 7
        return -0.28 - 0.036 * i
    if name[0] == 'R':
        return -0.10 - 0.09 * (int(name[1:]) - 1)
    return {'greater': -0.15, 'under tail': 0.0}.get(name, -0.22)


def atlas(spec):
    """Paints the atlas: (color with alpha, sRGB, uint8), (normals, uint8), each SIZE square, rows from the top."""
    color, high, alpha = np.full((SIZE, SIZE, 3), 0.5), np.zeros((SIZE, SIZE)), np.ones((SIZE, SIZE))
    for i, name in enumerate(CELLS):
        x, y = i % 16 * WIDE, i // 16 * TALL
        c, h, a = flight(spec.paint, name, 100 + i * 7)
        s = (slice(y, y + TALL), slice(x, x + WIDE))
        color[s], high[s], alpha[s] = c, h, a
    marks = (None,) * (CONTOURS - len(spec.speckles)) + spec.speckles
    for i, mark in enumerate(marks):
        c, h, a = contour(900 + i * 11, [0.6, 0.7, 0.75, 0.65, 0.9, 1.0, 1.0, 0.8][i], mark)
        s = (slice(2 * TALL, 2 * TALL + SHORT), slice(i * CONTOUR, (i + 1) * CONTOUR))
        color[s], high[s], alpha[s] = c, h, a
    gx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) * 0.5
    gy = (np.roll(high, -1, 0) - np.roll(high, 1, 0)) * 0.5
    n = np.stack([-gx * 0.9, gy * 0.9, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    rgba = np.dstack([to_srgb(color), alpha])
    return (rgba * 255 + 0.5).astype(np.uint8), ((n * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)
