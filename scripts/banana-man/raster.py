"""A small rasterizer: which triangle, and where on it, is under each pixel."""
import numpy as np
from numba import njit


@njit(cache=True)
def _fill(xy, z, f, w, h):
    depth = np.full((h, w), 1e9)
    face = np.full((h, w), -1, np.int64)
    bary = np.zeros((h, w, 3), np.float32)
    for i in range(len(f)):
        a, b, c = f[i]
        x0, y0, x1, y1, x2, y2 = xy[a, 0], xy[a, 1], xy[b, 0], xy[b, 1], xy[c, 0], xy[c, 1]
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-12:
            continue
        for y in range(max(0, int(np.floor(min(y0, y1, y2) - .5))), min(h, int(np.ceil(max(y0, y1, y2) + .5)))):
            for x in range(max(0, int(np.floor(min(x0, x1, x2) - .5))), min(w, int(np.ceil(max(x0, x1, x2) + .5)))):
                px, py = x + .5, y + .5
                u = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area
                v = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area
                t = 1 - u - v
                if u < -1e-6 or v < -1e-6 or t < -1e-6:
                    continue
                d = u * z[a] + v * z[b] + t * z[c]
                if d < depth[y, x]:
                    depth[y, x], face[y, x] = d, i
                    bary[y, x, 0], bary[y, x, 1], bary[y, x, 2] = u, v, t
    return depth, face, bary


def fill(xy, z, faces, w, h):
    """Points in pixels, their depths and triangles: the nearest's depth, triangle and weights for every pixel."""
    return _fill(xy.astype(np.float64), z.astype(np.float64), faces.astype(np.int64), w, h)


def drawn(p, size):
    """Where in the drawing, `size` pixels across, points are."""
    return np.stack([(p[..., 0] + 2) / 4 * size, (2 - p[..., 2]) / 4 * size], -1)
