"""The troll that takes the bait: python scripts/fishing/troll.py writes src/fishing/troll-model.js.

He is sculpted as a field (how far any point is from his skin), every form run softly into the next, skinned by marching cubes,
thinned in Blender, and colored by what each point belongs to. He stands a unit high, hair not counted, y up, facing +z.
"""
import base64
import json
import os
import sys

import bpy
import bmesh
import numpy as np
from skimage.measure import marching_cubes

HERE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
length = lambda p: np.sqrt((p ** 2).sum(-1))


def ball(p, c, r):
    q = (p - np.array(c)) / np.array(r)
    k0 = length(q)
    k1 = length(q / np.array(r)) + 1e-9
    return k0 * (k0 - 1) / k1


def limb(p, a, b, ra, rb):
    a, b = np.array(a, float), np.array(b, float)
    h = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return length(p - a - h[..., None] * (b - a)) - (ra + (rb - ra) * h)


def union(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def cut(a, b, k):
    return -union(-a, b, k)


def noise(p, f, seed=0):
    out, amp = 0, 1
    rng = np.random.default_rng(seed)
    for _ in range(3):
        d = rng.normal(size=(5, 3)) * f
        ph = rng.uniform(0, 6.28, 5)
        out = out + amp * np.sin(p @ d.T + ph).mean(-1)
        f *= 1.9
        amp *= 0.5
    return out


def field(p):
    """His skin, and the things that are colored apart: returns distances by name."""
    q = p.copy()
    q[..., 0] = np.abs(q[..., 0])   # the same on either side
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    # Body: a pot belly, a round bottom, sloping shoulders, no neck to speak of.
    d = ball(q, (0, 0.285, 0.020), (0.165, 0.150, 0.150))
    d = union(d, ball(q, (0, 0.210, -0.005), (0.150, 0.095, 0.130)), 0.06)
    d = union(d, ball(q, (0, 0.415, -0.005), (0.130, 0.085, 0.100)), 0.07)
    d = union(d, ball(q, (0.075, 0.185, -0.075), (0.085, 0.080, 0.075)), 0.035)
    # Head: wide at the jaw, a heavy brow, cheeks up round the grin.
    head = ball(q, (0, 0.665, 0.015), (0.205, 0.185, 0.175))
    head = union(head, ball(q, (0, 0.585, 0.045), (0.185, 0.105, 0.145)), 0.06)
    head = union(head, ball(q, (0.115, 0.625, 0.115), (0.070, 0.058, 0.058)), 0.045)
    head = union(head, ball(q, (0, 0.530, 0.120), (0.085, 0.045, 0.055)), 0.045)
    d = union(d, head, 0.045)
    # Eye sockets, then the brow over them, bunched in the middle.
    eye = np.array((0.078, 0.712, 0.152))
    d = cut(d, ball(q, eye + (0, 0, 0.012), (0.058, 0.060, 0.05)), 0.020)
    d = union(d, limb(q, (0.020, 0.752, 0.186), (0.140, 0.782, 0.130), 0.022, 0.017), 0.022)
    for k in range(3):
        d = cut(d, limb(q, (0, 0.800 + 0.022 * k, 0.168 - 0.018 * k), (0.085, 0.812 + 0.022 * k, 0.140 - 0.018 * k), 0.0035, 0.002), 0.008)
    # Lids, heavy with contempt.
    lid = ball(q, eye, (0.0545, 0.0545, 0.0545))
    lid = np.maximum(lid, -(y - eye[1] - 0.016 + 0.10 * (x - eye[0])))
    d = union(d, lid, 0.006)
    low = np.maximum(ball(q, eye, (0.0535, 0.0535, 0.0535)), (y - eye[1] + 0.036))
    d = union(d, low, 0.008)
    # Nose: broad and drooping, with nostrils.
    nose = limb(q, (0, 0.700, 0.185), (0, 0.640, 0.262), 0.024, 0.047)
    nose = union(nose, ball(q, (0.036, 0.632, 0.225), (0.032, 0.028, 0.032)), 0.02)
    nose = cut(nose, ball(q, (0.022, 0.606, 0.252), (0.011, 0.010, 0.014)), 0.008)
    d = union(d, nose, 0.022)
    # The grin: a wide curved slot, deep, its lips rolled.
    curve = 0.562 + 1.55 * x * x
    front = 0.205 - 2.6 * x * x
    slot = np.sqrt(((y - curve) / 0.021) ** 2 + (np.maximum(0, np.abs(z - front + 0.02) - 0.03) / 0.03) ** 2) - 1
    slot = np.maximum(slot * 0.021, x - 0.142)
    lipx = np.clip(x, 0, 0.150)
    ly = 0.562 + 1.55 * lipx ** 2
    lips = np.minimum(np.sqrt((x - lipx) ** 2 + (y - ly - 0.026) ** 2 + (z - front - 0.004) ** 2), np.sqrt((x - lipx) ** 2 + (y - ly + 0.026) ** 2 + (z - front - 0.002) ** 2)) - 0.012
    d = union(d, lips, 0.022)
    d = cut(d, slot, 0.010)
    d = cut(d, limb(q, (0.150, 0.575, 0.185), (0.168, 0.640, 0.135), 0.004, 0.003), 0.012)
    # Ears: great leaves, cupped, ragged at the back edge.
    a = np.array((0.185, 0.660, -0.005))
    u = q - a
    along = u @ np.array((0.86, 0.42, -0.29))
    up = u @ np.array((-0.44, 0.90, 0.0))
    out = u @ np.array((0.26, 0.128, 0.957))
    w = 0.068 * np.clip(np.sin(np.pi * np.clip((along + 0.03) / 0.27, 0, 1)), 0, 1) ** 0.75
    ear = np.maximum(np.abs(out - 2.2 * up ** 2 + 0.004) - 0.012, np.maximum(np.abs(up) - w, np.maximum(along - 0.235, -along - 0.03)))
    ear = cut(ear, ball(np.stack([along, up, out], -1), (0.095, 0.004, 0.022), (0.082, 0.040, 0.0165)), 0.008)
    d = union(d, ear, 0.018)
    # Arms, flung out to be hugged or to grab, and big mitts of hands.
    arm = limb(q, (0.115, 0.430, 0.0), (0.225, 0.385, 0.030), 0.046, 0.036)
    arm = union(arm, limb(q, (0.225, 0.385, 0.030), (0.310, 0.440, 0.095), 0.036, 0.029), 0.03)
    hand = np.array((0.338, 0.468, 0.118))
    arm = union(arm, ball(q, hand, (0.040, 0.044, 0.030)), 0.022)
    for i, (dx, dy, dz) in enumerate(((0.052, 0.012, 0.034), (0.046, 0.046, 0.034), (0.018, 0.066, 0.032), (-0.026, 0.040, 0.050))):
        k = hand + np.array((dx, dy, dz)) * 0.62
        t = hand + np.array((dx, dy, dz)) * 1.28 + np.array((0, 0, 0.010))
        arm = union(arm, limb(q, hand, k, 0.017, 0.0155), 0.012)
        arm = union(arm, limb(q, k, t, 0.0155, 0.0125), 0.006)
    d = union(d, arm, 0.035)
    # Legs: hardly any; and feet like loaves.
    leg = limb(q, (0.082, 0.170, 0.0), (0.098, 0.055, 0.010), 0.068, 0.047)
    leg = union(leg, ball(q, (0.106, 0.034, 0.050), (0.058, 0.036, 0.094)), 0.03)
    for i in range(4):
        tx = 0.066 + 0.0265 * i
        leg = union(leg, ball(q, (tx, 0.027, 0.140 - 0.0065 * (i - 0.6) ** 2), (0.0165, 0.0185, 0.021)), 0.006)
    d = union(d, leg, 0.035)
    # A navel, and warts.
    d = cut(d, ball(q, (0, 0.275, 0.172), (0.012, 0.015, 0.018)), 0.014)
    for w_ in ((0.055, 0.845, 0.075), (0.150, 0.560, 0.150), (0.120, 0.330, 0.115), (0.020, 0.655, 0.300), (0.190, 0.745, 0.04), (0.255, 0.420, 0.07), (0.06, 0.24, 0.15)):
        # (On one side or the other, never both.)
        s = 1 if int(w_[1] * 1000) % 2 else -1
        d = union(d, ball(p, (s * w_[0], w_[1], w_[2]), (0.013, 0.013, 0.013)), 0.010)
    d = d + 0.0022 * noise(p, 38) + 0.0010 * noise(p, 95, 3)
    # His rag, wrapped low, its hem torn.
    hem = 0.150 + 0.018 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 7) + 0.009 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 17 + 1)
    hips = union(ball(q, (0, 0.225, 0.008), (0.176, 0.125, 0.166)), ball(q, (0.075, 0.180, -0.075), (0.098, 0.090, 0.088)), 0.04)
    hips = union(hips, limb(q, (0.075, 0.170, 0.0), (0.090, 0.10, 0.006), 0.085, 0.080), 0.03)
    fold = 0.004 * np.sin(np.arctan2(p[..., 0], p[..., 2]) * 23 + 14 * y)
    rag = np.maximum(np.maximum(hips + fold, y - 0.238 - 0.03 * z), hem - y)
    return d, rag


def mesh_of(f, step, lo, hi):
    axes = [np.arange(a, b, step) for a, b in zip(lo, hi)]
    out = np.empty([len(a) for a in axes], np.float32)
    Y, Z = np.meshgrid(axes[1], axes[2], indexing='ij')
    for i, x in enumerate(axes[0]):
        out[i] = f(np.stack([np.full_like(Y, x), Y, Z], -1))
    v, t, _, _ = marching_cubes(out, 0.0, spacing=(step,) * 3)
    return v + np.array(lo), t


def thin(v, t, count):
    me = bpy.data.meshes.new('m')
    me.from_pydata(v.tolist(), [], t.tolist())
    ob = bpy.data.objects.new('m', me)
    bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.ratio = min(1, count / len(t))
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bm = bmesh.new()
    bm.from_mesh(out)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(out)
    bm.free()
    bpy.data.objects.remove(ob)
    return np.array([p.co for p in out.vertices]), np.array([p.vertices[:] for p in out.polygons])


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def shades(v, n):
    """How much of each color is at each point: side, belly (pale), mark (dark), flush (nose, ears, knuckles), and how sunk it is."""
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
    pale = smooth(0.17, 0.08, np.hypot(x, (y - 0.29) * 0.9)) * smooth(0.0, 0.10, z) + 0.8 * smooth(0.10, 0.04, np.hypot(x * 0.8, y - 0.53)) * smooth(0.08, 0.14, z)
    pale = np.maximum(pale, 0.7 * smooth(0.02, 0.0, y))
    mark = smooth(0.10, 0.45, noise(v, 26, 9)) * 0.75 * smooth(0.35, -0.3, n[:, 2] - 0.4) + 0.4 * smooth(0.2, 0.5, noise(v, 60, 4))
    flush = np.maximum.reduce([smooth(0.075, 0.03, np.linalg.norm(v - [0, 0.638, 0.262], axis=1)), 0.8 * smooth(0.26, 0.33, x) * smooth(0.60, 0.68, y), smooth(0.05, 0.02, np.linalg.norm(np.stack([x, y, z], -1) - [0.128, 0.628, 0.172], axis=1)) * 0.6, 0.6 * smooth(0.375, 0.40, x) * smooth(0.55, 0.5, y), 0.5 * smooth(0.125, 0.150, z) * smooth(0.06, 0.03, y)])
    curve = 0.562 + 1.55 * x * x
    inside = smooth(0.030, 0.018, np.abs(y - curve)) * (x < 0.15) * smooth(0.0, 0.02, 0.205 - 2.6 * x * x - z) * (z > 0.05)
    d0 = field(v + n * 0.020)[0]
    sunk = np.clip(1 - d0 / 0.020, 0, 1)
    return np.stack([pale, np.clip(mark, 0, 1), flush, np.maximum(inside, 0)], -1), sunk


def normals(f, v):
    e = 0.0025
    g = np.stack([f(v + np.eye(3)[k] * e) - f(v - np.eye(3)[k] * e) for k in range(3)], -1)
    return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)


b64 = lambda a: base64.b64encode(a.tobytes()).decode()


def pack(v, n, t, extra=None):
    lo, hi = v.min(0), v.max(0)
    out = dict(lo=[round(float(c), 5) for c in lo], hi=[round(float(c), 5) for c in hi], position=b64(np.round((v - lo) / (hi - lo) * 65535).astype('<u2')), normal=b64(np.round(n * 127).astype(np.int8)), index=b64(t.astype('<u2')))
    if extra is not None:
        out['shade'] = b64(np.round(np.clip(extra, 0, 1) * 255).astype(np.uint8))
    return out


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    skin, rag = (lambda p: field(p)[0]), (lambda p: field(p)[1])
    lo, hi = (-0.46, -0.02, -0.23), (0.46, 0.90, 0.34)
    v, t = mesh_of(skin, 0.0052, lo, hi)
    v, t = thin(v, t, 26000)
    n = normals(skin, v)
    if ((np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]) * n[t[:, 0]]).sum(1)).mean() < 0:
        t = t[:, ::-1]
    s, sunk = shades(v, n)
    parts = {'SKIN': pack(v, n, t, np.concatenate([s, sunk[:, None]], 1))}
    print('skin', len(v), len(t))
    v, t = mesh_of(rag, 0.006, (-0.24, 0.10, -0.24), (0.24, 0.27, 0.24))
    v, t = thin(v, t, 6000)
    n = normals(rag, v)
    if ((np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]) * n[t[:, 0]]).sum(1)).mean() < 0:
        t = t[:, ::-1]
    parts['RAG'] = pack(v, n, t)
    print('rag', len(v), len(t))
    with open(os.path.join(HERE, 'src/fishing/troll-model.js'), 'w') as f:
        f.write('// The troll, sculpted. Made by scripts/fishing/troll.py; do not edit.\n// `shade` is five bytes a point: how pale, mottled, flushed and inside his mouth it is, and how deep in a crease.\n')
        for k, p in parts.items():
            f.write(f'export const {k} = {json.dumps(p, separators=(",", ":"))};\n')


main()
