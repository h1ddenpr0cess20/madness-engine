"""Lofts and brush strokes for the fighter's final Blender meshes.

All design coordinates are millimetres, y up, +z toward the viewer. Build in
sections, group by material and skin the assembled meshes on the original rig.
"""

import bpy
import numpy as np
from numpy import cos, pi, sin

import blend
import rig


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def curve(points, steps=4):
    """Catmull-Rom with linearly extrapolated end tangents."""
    p = np.asarray(points, float)
    pad = np.vstack((2*p[0]-p[1], p, 2*p[-1]-p[-2]))
    a, b, c, d = (pad[i:i+len(p)-1, None] for i in range(4))
    t = np.arange(steps)[None, :, None] / steps
    v = b + 0.5*t*((c-a) + t*((2*a-5*b+4*c-d) + t*(3*b-3*c+d-a)))
    return np.vstack((v.reshape(-1, p.shape[1]), p[-1]))


def xyz(x, y, z):
    return np.stack(np.broadcast_arrays(x, y, z), axis=-1)


def circle(count):
    return np.arange(count)[None, :] * (2*pi/count)


def power(x, p):
    return np.sign(x)*np.abs(x)**p


def rings(rows, count=32, steps=3, exponent=1):
    """y, x and z centres, half-width and half-depth at each section."""
    y, x, z, w, d = curve(rows, steps).T[:, :, None]
    a = circle(count)
    return xyz(x + w*power(sin(a), exponent), y, z + d*power(cos(a), exponent))


def strip_indices(rows, cols, close):
    i = np.arange(rows * cols).reshape(rows, cols)
    if close:
        i = np.column_stack([i, i[:, 0]])
    a, b, c, d = (u.ravel() for u in (i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]))
    return np.vstack((np.column_stack([a, b, c]), np.column_stack([c, d, a])))


def stroke(nodes, face=(0, 0, 1), count=8, steps=3, flat=1):
    """Tapered stroke in space, rolled to face the given direction."""
    c = curve(nodes, steps)
    path = c[:, :3]
    tangent = unit(np.gradient(path, axis=0))
    side = unit(np.cross(tangent, face))
    front = np.cross(side, tangent)
    r = np.maximum(c[:, 3:4], .07)
    depth = np.maximum(c[:, 4:5], .07) if c.shape[1] == 5 else r * flat
    angle = circle(count)
    return (path[:, None, :] + side[:, None, :]*(r*sin(angle))[..., None]
            + front[:, None, :]*(depth*cos(angle))[..., None])


class Model:
    def __init__(self, skeleton):
        blend.clear_scene()
        self.bones = skeleton['bones']
        self.names = [b[0] for b in self.bones]
        self.arm = rig.armature(skeleton, self.bones)
        for bone in self.arm.data.bones:
            bone.use_deform = bone.name != 'root'
        self.parts = {}

    def add(self, name, material, v, t, binding='head', uv=None, normals=None):
        """binding is a bone name, a weight field, or the sculpt's original four weights."""
        if isinstance(binding, str):
            binding = {binding: 1}
        if callable(binding):
            binding = binding(*v.T)
        if isinstance(binding, dict):
            weights = np.column_stack([np.broadcast_to(w, len(v)) for w in binding.values()])
            order = np.argsort(-weights, axis=1, kind='stable')[:, :4]
            ids = np.array([self.names.index(n) for n in binding])[order]
            weights = np.take_along_axis(weights, order, axis=1).astype(float).clip(0)
            if np.any(weights.sum(1) < 1e-6):
                raise ValueError(f'{name} has unweighted vertices')
            weights /= weights.sum(1, keepdims=True)
            pad = [(0, 0), (0, 4 - weights.shape[1])]
            binding = np.pad(ids, pad), np.pad(weights, pad)
        existing, chunks = self.parts.setdefault(name, (material, []))
        assert material == existing, name
        chunks.append((v, t, *binding, uv, normals))

    def loft(self, name, material, grid, binding='head', *, uv=None, normals=None, panel=False):
        """Wind each closed section outwards, independently of the path and reflection."""
        m, n = grid.shape[:2]
        v = grid.reshape(-1, 3)
        t = strip_indices(m, n, True)
        if panel:
            # A triangle fan would bridge the hollow inside a curved lapel or hem.
            i = np.arange(n//2-1)
            fan = np.vstack((np.column_stack((i, n-i-1, i+1)),
                             np.column_stack((i+1, n-i-1, n-i-2))))
        else:
            i = np.arange(1, n-1)
            fan = np.column_stack((i*0, i+1, i))
        t = np.vstack((t, fan, fan[:, ::-1]+n*(m-1)))
        a, b, c = (v[t] - v.mean(0)).transpose(1, 0, 2)
        if (np.cross(a, b) * c).sum() < 0:
            t = t[:, ::-1]
        self.add(name, material, v, t, binding, None if uv is None else uv.reshape(-1, 2), normals)

    def finish(self, expression):
        """Store game-resolution objects, UVs, custom normals and editable armature groups."""
        out = []
        for name, (material, chunks) in self.parts.items():
            vs, ts, ids, ws, uvs, normals = zip(*chunks)
            offsets = np.cumsum([0] + [len(v) for v in vs])
            t = np.vstack([faces + start for faces, start in zip(ts, offsets)])
            ob = blend.mesh_object(name, np.vstack(vs)/1000, t)
            me = ob.data
            if len(me.vertices) != offsets[-1] or len(me.polygons) != len(t):
                raise ValueError(f'{name}: Blender rejected invalid topology {len(me.vertices)}, {offsets[-1]} {len(me.polygons)} vs {len(t)}')
            ob['garment'] = material
            n = blend.from_blender(np.array([v.normal[:] for v in me.vertices]))
            for start, stop, ns in zip(offsets, offsets[1:], normals):
                if ns is not None:
                    n[start:stop] = ns
            if np.any(np.linalg.norm(n, axis=1) < .1):
                raise ValueError(f'{name}: collapsed normal')
            n = unit(n)
            blend.set_normals(ob, n)
            uv = None
            if uvs[0] is not None:
                uv = np.vstack(uvs)
                layer = me.uv_layers.new(name='UVMap')
                layer.data.foreach_set('uv', uv[t.ravel()].astype(np.float32).ravel())
            indices, weights = np.vstack(ids), np.vstack(ws)
            groups = {i: ob.vertex_groups.new(name=self.names[i]) for i in np.unique(indices[weights > 0])}
            for i, (bones, amounts) in enumerate(zip(indices, weights)):
                for bone, w in zip(bones, amounts):
                    if w > 0:
                        groups[bone].add([i], float(w), 'REPLACE')
            deform = ob.modifiers.new('Fighter', 'ARMATURE')
            deform.object = self.arm
            deform.use_deform_preserve_volume = True
            points = blend.verts_of(ob)
            part = dict(name=name, material=material, P=points, N=n, T=t, I=indices, w=weights, uv=uv)
            shape = expression(name, points * 1000)
            if shape:
                key, target = shape
                ob.shape_key_add(name='Basis')
                morph = ob.shape_key_add(name=key)
                morph.data.foreach_set('co', blend.to_blender(target/1000).astype(np.float32).ravel())
                part['shape'] = key, target/1000 - points
            out.append(part)
        return out
