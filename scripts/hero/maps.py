"""Texture-space work: which point of a mesh each texel is, the tangent frame the engine shades in, fine relief, and packing."""
import io

import numpy as np
from numba import njit, prange
from PIL import Image
from scipy.ndimage import distance_transform_edt

from module import pack64, unit


@njit(cache=True)
def _raster(uv, F, size, tri, bary):
    for f in range(len(F)):
        x = uv[F[f], 0] * size - 0.5
        y = uv[F[f], 1] * size - 0.5
        d = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
        if abs(d) < 1e-12:
            continue
        for j in range(max(0, int(np.ceil(y.min() - 1e-6))), min(size - 1, int(np.floor(y.max() + 1e-6))) + 1):
            for i in range(max(0, int(np.ceil(x.min() - 1e-6))), min(size - 1, int(np.floor(x.max() + 1e-6))) + 1):
                b = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / d
                c = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / d
                if b >= -1e-6 and c >= -1e-6 and b + c <= 1 + 1e-6:
                    tri[j, i] = f
                    bary[j, i, 0] = 1 - b - c
                    bary[j, i, 1] = b
                    bary[j, i, 2] = c


class Texels:
    """The mesh laid out in its UVs, `size` texels square, v = 0 in the first row."""

    def __init__(self, mesh, size):
        self.mesh, self.size = mesh, size
        self.tri = np.full((size, size), -1, np.int32)
        self.bary = np.zeros((size, size, 3), np.float32)
        _raster(mesh.uv, mesh.F, size, self.tri, self.bary)
        self.on = self.tri >= 0
        self.f = self.tri[self.on]
        self.b = self.bary[self.on]
        _, self.near = distance_transform_edt(~self.on, return_indices=True)

    def at(self, values):
        """A value of each vertex, at each texel that is on the mesh."""
        v = values[self.mesh.F[self.f]]
        return np.einsum("ij,ij...->i...", self.b, v)

    def spread(self, values, fill=0):
        """What is known on the mesh, as an image, carried out past the islands' edges so no mip level bleeds."""
        out = np.zeros((self.size, self.size) + values.shape[1:], np.float32)
        out[self.on] = values
        return out[self.near[0], self.near[1]]

    def frame(self):
        """T, B, N at each texel, as the shader makes them (gfx: bakedNormal): from the triangle and its UVs, square to the smooth normal, neither longer than one."""
        m, F = self.mesh, self.mesh.F
        N = unit(self.at(m.N))
        q0, q1 = (m.P[F[:, 1]] - m.P[F[:, 0]])[self.f], (m.P[F[:, 2]] - m.P[F[:, 0]])[self.f]
        s0, s1 = (m.uv[F[:, 1]] - m.uv[F[:, 0]])[self.f], (m.uv[F[:, 2]] - m.uv[F[:, 0]])[self.f]
        # (Seen from outside: a triangle whose corners run the other way round has its frame turned with it.)
        side = np.sign(np.einsum("ij,ij->i", np.cross(q0, q1), N))[:, None]
        a, b = np.cross(q1, N) * side, np.cross(N, q0) * side
        T, B = a * s0[:, :1] + b * s1[:, :1], a * s0[:, 1:] + b * s1[:, 1:]
        k = np.maximum(np.einsum("ij,ij->i", T, T), np.einsum("ij,ij->i", B, B))[:, None]
        k = 1 / np.sqrt(np.maximum(k, 1e-30))
        return T * k, B * k, N

    def tangent(self, n, frame=None):
        """Normals in the mesh's space as the map that gives them back."""
        T, B, N = frame or self.frame()
        # T and B are square to N but not to each other: solved for, not projected.
        tt, bb, tb = (np.einsum("ij,ij->i", a, b) for a, b in ((T, T), (B, B), (T, B)))
        nt, nb = np.einsum("ij,ij->i", n, T), np.einsum("ij,ij->i", n, B)
        det = np.maximum(tt * bb - tb * tb, 1e-6)
        out = np.stack([(nt * bb - nb * tb) / det, (nb * tt - nt * tb) / det, np.maximum(np.einsum("ij,ij->i", n, N), 0.05)], 1)
        return unit(out)

    def gradient(self, height):
        """The slope, along the surface, of a height (m) known at each texel: a vector in the mesh's space."""
        img = self.spread(height)
        s = self.size
        du = (np.roll(img, -1, 1) - np.roll(img, 1, 1))[self.on] * s / 2
        dv = (np.roll(img, -1, 0) - np.roll(img, 1, 0))[self.on] * s / 2
        # No slope across an island's edge: what is past it is not the neighbor.
        inner = self.on & np.roll(self.on, 1, 0) & np.roll(self.on, -1, 0) & np.roll(self.on, 1, 1) & np.roll(self.on, -1, 1)
        keep = inner[self.on]
        m, F = self.mesh, self.mesh.F
        q0, q1 = m.P[F[:, 1]] - m.P[F[:, 0]], m.P[F[:, 2]] - m.P[F[:, 0]]
        s0, s1 = m.uv[F[:, 1]] - m.uv[F[:, 0]], m.uv[F[:, 2]] - m.uv[F[:, 0]]
        n = np.cross(q0, q1)
        area = np.maximum(np.einsum("ij,ij->i", n, n), 1e-20)[:, None]
        a, b = np.cross(q1, n) / area, np.cross(n, q0) / area
        gu, gv = a * s0[:, :1] + b * s1[:, :1], a * s0[:, 1:] + b * s1[:, 1:]
        return (gu[self.f] * du[:, None] + gv[self.f] * dv[:, None]) * keep[:, None]

    def scale(self):
        """How many texels there are to a meter, at each texel."""
        m, F = self.mesh, self.mesh.F
        a = np.linalg.norm(np.cross(m.P[F[:, 1]] - m.P[F[:, 0]], m.P[F[:, 2]] - m.P[F[:, 0]]), axis=1)
        e, g = m.uv[F[:, 1]] - m.uv[F[:, 0]], m.uv[F[:, 2]] - m.uv[F[:, 0]]
        return (np.sqrt(np.abs(e[:, 0] * g[:, 1] - e[:, 1] * g[:, 0]) / np.maximum(a, 1e-16)) * self.size)[self.f]


def picture(values, quality=None, alpha=None):
    """
    0 to 1, v = 0 in the first row, as an image in base64: a lossless webp, or with a `quality` an avif that keeps every
    channel at its full size (a webp halves the color, and a normal map is all color). `alpha`: where it is, of an overlay.
    """
    a = np.rint(np.clip(values, 0, 1) * 255).astype(np.uint8)[::-1]
    if alpha is not None:
        a = np.dstack([a, np.where(alpha, 255, 0).astype(np.uint8)[::-1]])
    out = io.BytesIO()
    if quality is None:
        Image.fromarray(a).save(out, "WEBP", lossless=True, quality=60, method=4)
    else:
        Image.fromarray(a).save(out, "AVIF", quality=quality, subsampling="4:4:4", speed=6)
    return pack64(out.getvalue())


# ———————————————————————————————— noise

@njit(cache=True)
def _hash(x, y, z, s):
    h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 974634777) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffff) / 0xffffff * 2 - 1


@njit(parallel=True, cache=True)
def _noise(p, seed):
    out = np.empty(len(p))
    for i in prange(len(p)):
        x, y, z = p[i]
        X, Y, Z = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
        x -= X; y -= Y; z -= Z
        u, v, w = x * x * x * (x * (x * 6 - 15) + 10), y * y * y * (y * (y * 6 - 15) + 10), z * z * z * (z * (z * 6 - 15) + 10)
        t = 0.0
        for a in range(2):
            for b in range(2):
                for c in range(2):
                    t += _hash(X + a, Y + b, Z + c, seed) * (u if a else 1 - u) * (v if b else 1 - v) * (w if c else 1 - w)
        out[i] = t
    return out


def noise(p, scale, seed=0, octaves=1, gain=0.5):
    """Smooth noise about 0, features `scale` across (one number, or one for each axis)."""
    p, out, a, total = np.asarray(p, float) / scale + 1000.0, 0, 1.0, 0
    for o in range(octaves):
        out = out + a * _noise(np.ascontiguousarray(p * 2 ** o), seed + 31 * o)
        total += a
        a *= gain
    return out / total


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bell(x, w):
    return np.exp(-(x / w) ** 2)
