"""What the birds and butterflies are modeled with: meshes gathered by material, handed to Blender or packed for the engine.

Everything is laid out as the engine has it, in meters: x to the creature's left, y up, z forward. Blender's own z is up,
so points are turned as they go in.
"""
import bpy
import numpy as np


def ease(a, b, v):
    t = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    """From color `a` to `b` by `t` (an array: one more axis is added for the channels)."""
    t = np.asarray(t, float)[..., None]
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def rgb(h):
    """A color written as sRGB hex, as linear light."""
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def smooth_noise(shape, cells, seed):
    """Smooth noise from 0 to 1, `cells` = (rows, columns) of it over an array of `shape`."""
    g = np.random.default_rng(seed).random((cells[0] + 3, cells[1] + 3))
    y, x = np.linspace(0, cells[0], shape[0]), np.linspace(0, cells[1], shape[1])
    i, j = y.astype(int), x.astype(int)
    f, h = (y - i)[:, None], (x - j)[None]
    f, h = f * f * (3 - 2 * f), h * h * (3 - 2 * h)
    a = g[i][:, j] * (1 - h) + g[i][:, j + 1] * h
    b = g[i + 1][:, j] * (1 - h) + g[i + 1][:, j + 1] * h
    return a * (1 - f) + b * f


def catmull(points, t):
    """Points along a smooth curve through `points`, at `t` (0 to len - 1, an array)."""
    P = np.asarray(points, float)
    P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    t = np.asarray(t, float)
    i = np.clip(np.floor(t).astype(int), 0, len(P) - 4)
    f = (t - i)[..., None]
    a, b, c, d = P[i], P[i + 1], P[i + 2], P[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def grid_faces(rows, cols, closed=False):
    """Two triangles for each square of a grid of points laid out row by row."""
    n = cols if closed else cols - 1
    r, c = np.meshgrid(np.arange(rows - 1), np.arange(n), indexing='ij')
    a = r * cols + c
    b = r * cols + (c + 1) % cols
    d = a + cols
    e = b + cols
    return np.concatenate([np.stack([a, b, e], -1).reshape(-1, 3), np.stack([a, e, d], -1).reshape(-1, 3)])


def normals_of(v, f):
    n = np.zeros_like(v)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], fn)
    return unit(n)


class Creature:
    """The parts of a creature: { material: arrays of points, normals, texture coordinates, colors, triangles and bones }."""

    def __init__(self, name):
        self.name = name
        self.parts = {}
        self.bones = []          # (name, parent, pivot)
        self.info = {}

    def add(self, mat, v, f, n=None, uv=None, color=(1, 1, 1), bone='body'):
        v = np.asarray(v, float).reshape(-1, 3)
        f = np.asarray(f, int).reshape(-1, 3)
        if n is None:
            n = normals_of(v, f)
        else:
            # Every triangle faces the way its points' normals do.
            n = unit(np.asarray(n, float).reshape(-1, 3))
            fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
            bad = (fn * (n[f[:, 0]] + n[f[:, 1]] + n[f[:, 2]])).sum(-1) < 0
            f = f.copy()
            f[bad] = f[bad][:, ::-1]
        uv = np.zeros((len(v), 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2)
        color = np.broadcast_to(np.asarray(color, float), (len(v), 3)) if np.ndim(color) < 2 or np.shape(color)[0] != len(v) else np.asarray(color, float)
        p = self.parts.setdefault(mat, dict(v=[], n=[], uv=[], c=[], f=[], b=[], count=0))
        p['v'].append(v); p['n'].append(n); p['uv'].append(uv); p['c'].append(color)
        p['f'].append(f + p['count']); p['b'].append(np.array([bone] * len(v), dtype=object) if isinstance(bone, str) else np.asarray(bone, dtype=object))
        p['count'] += len(v)

    def tube(self, mat, path, radius, color=(1, 1, 1), around=10, bone='body', squash=None, up=(0, 1, 0), cap=True):
        """A tube along `path` (points), `radius` thick at each; `squash`: its height as a share of its width."""
        P = np.asarray(path, float)
        r = np.broadcast_to(np.asarray(radius, float), (len(P),)).copy()
        color = np.asarray(color, float)
        T = unit(np.gradient(P, axis=0))
        U = np.asarray(up, float)
        X, Y = [], []
        for t in T:
            x = np.cross(U, t)
            if np.linalg.norm(x) < 1e-6:
                x = np.cross((1, 0, 0), t)
            x = unit(x)
            U = np.cross(t, x)
            X.append(x); Y.append(U)
        X, Y = np.array(X), np.array(Y)
        if cap:
            P = np.vstack([P[:1], P, P[-1:]]); r = np.r_[0, r, 0]; X = np.vstack([X[:1], X, X[-1:]]); Y = np.vstack([Y[:1], Y, Y[-1:]])
            if color.ndim == 2:
                color = np.vstack([color[:1], color, color[-1:]])
        a = np.linspace(0, 2 * np.pi, around, endpoint=False)
        s = 1 if squash is None else squash
        v = P[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * X[:, None] + s * np.sin(a)[None, :, None] * Y[:, None])
        c = color if color.ndim == 1 else np.repeat(color, around, 0)
        # Its normals, off the path, leaning as it tapers.
        slope = np.gradient(r) / np.maximum(np.linalg.norm(np.gradient(P, axis=0), axis=1), 1e-9)
        n = (np.cos(a)[None, :, None] * X[:, None] * s + np.sin(a)[None, :, None] * Y[:, None]) - np.clip(slope, -3, 3)[:, None, None] * np.vstack([T[:1], T, T[-1:]] if cap else [T])[:, None]
        self.add(mat, v, grid_faces(len(P), around, True), n=n, color=c, bone=bone)

    def ball(self, mat, at, size, color=(1, 1, 1), n=16, bone='body', axis=None, paint=None):
        """An ellipsoid; `axis`: which way its pole looks; `paint(pole)`: its color by how far round from the pole (0 to pi)."""
        a, b = np.linspace(0, np.pi, n), np.linspace(0, 2 * np.pi, 2 * n, endpoint=False)
        A, B = np.meshgrid(a, b, indexing='ij')
        p = np.stack([np.sin(A) * np.cos(B), np.sin(A) * np.sin(B), np.cos(A)], -1).reshape(-1, 3)
        if axis is not None:
            z = unit(axis); x = unit(np.cross((0, 1, 0), z)); y = np.cross(z, x)
            p = p @ np.array([x, y, z])
        s = np.broadcast_to(np.asarray(size, float), (3,))
        v = p * s + np.asarray(at, float)
        c = color if paint is None else paint(A.reshape(-1))
        self.add(mat, v, grid_faces(n, 2 * n, True), n=p / s, color=c, bone=bone)

    def arrays(self, mat):
        p = self.parts[mat]
        return {k: np.concatenate(p[k]) for k in ('v', 'n', 'uv', 'c', 'f', 'b')}

    # Into Blender

    def objects(self, materials, at=(0, 0, 0), collection=None):
        """Makes the creature's Blender objects, its armature and skin; returns [armature, *meshes]."""
        col = collection or bpy.context.scene.collection
        turn = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
        arm = bpy.data.armatures.new(self.name)
        rig = bpy.data.objects.new(self.name, arm)
        col.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='EDIT')
        for name, parent, pivot in self.bones:
            b = arm.edit_bones.new(name)
            b.head = turn(np.asarray(pivot, float))
            b.tail = b.head + type(b.head)((0, -self.info.get('bone', 0.02), 0))
            if parent:
                b.parent = arm.edit_bones[parent]
        bpy.ops.object.mode_set(mode='OBJECT')
        out = [rig]
        for mat in self.parts:
            a = self.arrays(mat)
            me = bpy.data.meshes.new(f'{self.name} {mat}')
            v, f = turn(a['v']), a['f']
            me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel())
            me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
            me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', (np.arange(len(f)) * 3).astype(np.int32))
            me.update(calc_edges=True)
            uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', a['uv'][f.ravel()].astype(np.float32).ravel())
            ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
            ca.data.foreach_set('color', np.c_[a['c'], np.ones(len(v))].astype(np.float32).ravel())
            me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
            me.normals_split_custom_set_from_vertices(turn(a['n']).astype(np.float32))
            me.materials.append(materials[mat])
            ob = bpy.data.objects.new(me.name, me)
            col.objects.link(ob)
            for b in dict.fromkeys(a['b']):
                g = ob.vertex_groups.new(name=b)
                g.add(np.nonzero(a['b'] == b)[0].tolist(), 1.0, 'REPLACE')
            ob.parent = rig
            m = ob.modifiers.new('rig', 'ARMATURE'); m.object = rig
            out.append(ob)
        rig.location = turn(np.asarray(at, float))
        return out
