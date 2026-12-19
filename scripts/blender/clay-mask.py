#!/usr/bin/env python3
"""
Builds a painted clay wall mask in Blender: a bald, ochre-colored face with a
dark goatee and mustache, painted brows and eyes, gray hair at the temples and
a wire hanging loop, on a pale lavender wall.

    blender -b -P scripts/blender/clay-mask.py -- [--render out.png] [--save out.blend]
    python3 scripts/blender/clay-mask.py [--render out.png] [--save out.blend]

The second form needs the `bpy` module (`pip install bpy`). With no options the
scene is only built, which is what you want when running it from Blender's
Text Editor.

Everything is procedural. The face is one height field seen from the front:
a square grid is folded onto a disk and stretched to the mask's outline (so
the rim is smooth and there is no pole at the nose), each point is pushed
toward the viewer by a rounded dome, and the nose, brows, eye sockets, cheeks,
mustache and beard are added on top as smooth bumps and signed-distance
shapes. The paint is drawn with numpy into an image mapped straight on from
the front, from the same shapes, so the color always sits on its relief.

Units: the mask is 2 tall (z from -1 at the chin to 1 at the crown), x runs
to the viewer's right and the viewer looks along +y, so "toward the viewer"
is -y.
"""
import math
import os
import sys

import bpy
import numpy as np

# ---------------------------------------------------------------- options

def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1:] if "--" in argv else argv[1:]
    opts = {"render": None, "save": None, "samples": 96}
    i = 0
    while i < len(argv):
        key = argv[i].lstrip("-")
        if key in opts and i + 1 < len(argv):
            opts[key] = argv[i + 1]
            i += 2
        else:
            i += 1
    opts["samples"] = int(opts["samples"])
    return opts


# ---------------------------------------------------------------- helpers

def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def blob(x, z, cx, cz, sx, sz, p=2.0):
    """A smooth bump of height 1 at (cx, cz) with radii sx, sz."""
    return np.exp(-(np.abs((x - cx) / sx) ** p + np.abs((z - cz) / sz) ** p))


def catmull_rom(points, per_segment=12):
    """A smooth curve through `points` (n, k); the ends are kept."""
    p = np.asarray(points, dtype=float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        for t in np.linspace(0, 1, per_segment, endpoint=False):
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t
                              + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(p[-2])
    return np.array(out)


def mirror_closed(half):
    """Closes a right-half outline that starts and ends on x = 0."""
    half = np.asarray(half, dtype=float)
    left = half[::-1].copy()
    left[:, 0] *= -1
    return np.vstack([half, left[1:-1]])


def polygon_sdf(x, z, poly):
    """Signed distance to a closed polygon: negative inside."""
    poly = np.asarray(poly, dtype=float)
    d = np.full(x.shape, np.inf)
    inside = np.zeros(x.shape, dtype=bool)
    n = len(poly)
    for i in range(n):
        ax, az = poly[i]
        bx, bz = poly[(i + 1) % n]
        ex, ez = bx - ax, bz - az
        wx, wz = x - ax, z - az
        t = np.clip((wx * ex + wz * ez) / (ex * ex + ez * ez + 1e-12), 0, 1)
        d = np.minimum(d, np.hypot(wx - ex * t, wz - ez * t))
        crosses = (az > z) != (bz > z)
        xi = ax + (z - az) * ex / (ez + 1e-12)
        inside ^= crosses & (x < xi)
    return np.where(inside, -d, d)


def stroke_sdf(x, z, points):
    """Signed distance to a brush stroke: points are (x, z, radius)."""
    p = np.asarray(points, dtype=float)
    d = np.full(x.shape, np.inf)
    for i in range(len(p) - 1):
        ax, az, ar = p[i]
        bx, bz, br = p[i + 1]
        ex, ez = bx - ax, bz - az
        wx, wz = x - ax, z - az
        t = np.clip((wx * ex + wz * ez) / (ex * ex + ez * ez + 1e-12), 0, 1)
        d = np.minimum(d, np.hypot(wx - ex * t, wz - ez * t) - (ar + (br - ar) * t))
    return d


def value_noise(x, z, scale, seed):
    """Smooth 2D value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    grid = rng.random((257, 257))
    gx = (x * scale) % 256
    gz = (z * scale) % 256
    ix, iz = np.floor(gx).astype(int), np.floor(gz).astype(int)
    fx, fz = gx - ix, gz - iz
    fx, fz = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)
    a = grid[iz, ix] * (1 - fx) + grid[iz, ix + 1] * fx
    b = grid[iz + 1, ix] * (1 - fx) + grid[iz + 1, ix + 1] * fx
    return a * (1 - fz) + b * fz


def srgb(hex_color):
    """'#rrggbb' to linear RGB."""
    c = np.array([int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


# ---------------------------------------------------------------- the face

# Center the outline is measured from; every ray from it meets the rim once.
CENTER = np.array([0.0, 0.0])
DEPTH = 0.44  # how far the middle of the face stands off the wall


def half_width(z, ears=True):
    """Half the mask's width at height z, with or without the ears."""
    z = np.asarray(z, dtype=float)
    crown = 0.6 * np.sqrt(np.clip(1 - ((z - 0.35) / 0.65) ** 2, 0, 1))
    jaw = np.interp(z, [-1.0, -0.94, -0.85, -0.75, -0.65, -0.45, -0.28, -0.12],
                    [0.0, 0.13, 0.27, 0.38, 0.45, 0.53, 0.575, 0.6])
    w = np.where(z > 0.35, crown, np.where(z < -0.12, jaw, 0.6))
    if not ears:
        return w
    ear = np.clip(1 - ((z - 0.03) / 0.22) ** 2, 0, 1) ** 0.7
    return w + 0.075 * ear


def outline_polar(ears=True):
    """The rim as radius against angle from CENTER, for np.interp."""
    z = np.linspace(-1, 1, 3001)
    w = half_width(z, ears)
    # Soften the corners the piecewise jaw leaves.
    k = np.exp(-np.linspace(-3, 3, 61) ** 2)
    w = np.convolve(np.pad(w, 30, mode="edge"), k / k.sum(), mode="valid")
    w[0] = w[-1] = 0.0
    pts = np.vstack([np.column_stack([w, z]), np.column_stack([-w[::-1], z[::-1]])])
    rel = pts - CENTER
    ang = np.arctan2(rel[:, 1], rel[:, 0])
    rad = np.hypot(rel[:, 0], rel[:, 1])
    order = np.argsort(ang)
    return ang[order], rad[order]


# A peaked tent: it rises from a dip under the nose to a point beside each
# nostril, then slopes straight down to the corners of the mouth.
MUSTACHE = mirror_closed([
    (0.0, -0.318), (0.05, -0.3), (0.12, -0.265), (0.155, -0.255), (0.19, -0.265),
    (0.3, -0.37), (0.4, -0.465), (0.435, -0.502), (0.4, -0.49), (0.3, -0.47),
    (0.2, -0.455), (0.1, -0.447), (0.0, -0.445)])
# The ridge the tent's two slopes meet along.
MUSTACHE_RIDGE = [(0.0, -0.37, 0.0), (0.16, -0.315, 0.0), (0.3, -0.4, 0.0), (0.4, -0.468, 0.0)]

LIP = mirror_closed(catmull_rom([
    (0.0, -0.435), (0.18, -0.438), (0.33, -0.452), (0.41, -0.482), (0.3, -0.492),
    (0.15, -0.49), (0.0, -0.489)], 6))

# The right eye's lids (the left mirrors it): a heavy, nearly level upper lid
# and a deep round lower one, so the opening is a half-moon.
EYE_UPPER = catmull_rom([(0.195, 0.158), (0.25, 0.182), (0.32, 0.193), (0.39, 0.193),
                         (0.445, 0.183)], 10)
EYE_LOWER = catmull_rom([(0.205, 0.148), (0.24, 0.1), (0.3, 0.066), (0.37, 0.072), (0.42, 0.11),
                         (0.445, 0.176)], 10)
IRIS = (0.315, 0.138, 0.05)  # center x, z and radius

BEARD = mirror_closed(catmull_rom([
    (0.0, -0.484), (0.16, -0.486), (0.3, -0.488), (0.415, -0.492), (0.44, -0.56),
    (0.42, -0.65), (0.35, -0.75), (0.25, -0.85), (0.14, -0.94), (0.05, -1.0),
    (0.0, -1.04)], 6))


def relief(x, z):
    """Height above the dome: the sculpted features."""
    ax = np.abs(x)
    h = np.zeros_like(x)

    # Nose: a long, narrow ridge from between the brows that widens and rises
    # toward a rounded tip, with full wings at the nostrils.
    t = np.clip((0.25 - z) / 0.5, 0, 1)
    ridge = (0.028 + 0.14 * t ** 1.4) * np.exp(-np.abs(x / (0.03 + 0.045 * t)) ** 2.4)
    ridge *= smoothstep(0.3, 0.2, z) * smoothstep(-0.31, -0.25, z)
    h += ridge
    h += 0.045 * blob(x, z, 0, -0.228, 0.058, 0.06)
    h += 0.05 * blob(ax, z, 0.098, -0.258, 0.048, 0.04)

    # Brow ridge, eye sockets and eyeballs.
    h += 0.035 * blob(ax, z, 0.3, 0.27, 0.22, 0.065)
    h -= 0.04 * blob(ax, z, 0.3, 0.15, 0.15, 0.085)
    h -= 0.02 * blob(ax, z, 0.165, 0.16, 0.05, 0.06)
    h += 0.026 * blob(ax, z, 0.315, 0.125, 0.1, 0.065)
    # A sculpted upper lid: a fold that stands just above the lid line.
    lid = stroke_sdf(ax, z, [(a, b + 0.012, 0.014) for a, b in EYE_UPPER])
    h += 0.012 * smoothstep(0.02, -0.01, lid)

    # Cheekbones, the hollow under them, temples and the crease before the ear.
    h += 0.03 * blob(ax, z, 0.36, -0.04, 0.13, 0.12)
    h -= 0.015 * blob(ax, z, 0.34, -0.3, 0.1, 0.12)
    h -= 0.03 * blob(ax, z, 0.5, 0.26, 0.09, 0.16)
    h -= 0.02 * blob(ax, z, 0.6, 0.04, 0.03, 0.2)

    # The hair: lip, mustache and goatee, each a raised slab with rounded edges.
    lip = 0.05 * smoothstep(0.0, 0.02, -polygon_sdf(x, z, LIP)) ** 0.5
    inside = smoothstep(0.0, 0.025, -polygon_sdf(x, z, MUSTACHE)) ** 0.4
    ridge_d = stroke_sdf(ax, z, MUSTACHE_RIDGE)
    stache = inside * (0.055 + 0.025 * smoothstep(0.09, 0.0, ridge_d))
    chin_push = 0.02 * np.clip((-0.48 - z) / 0.5, 0, 1)
    beard = (0.055 + chin_push) * smoothstep(0.0, 0.035, -polygon_sdf(x, z, BEARD)) ** 0.4
    h += np.maximum(np.maximum(lip, stache), beard)
    return h


def build_face_mesh(n=520):
    u, v = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, n))
    # Square to disk, then disk to the outline.
    dx = u * np.sqrt(1 - v * v / 2)
    dz = v * np.sqrt(1 - u * u / 2)
    r = np.clip(np.hypot(dx, dz), 0, 1)
    theta = np.arctan2(dz, dx)
    ang, rad = outline_polar()
    rim = np.interp(theta, ang, rad, period=2 * np.pi)
    x = CENTER[0] + r * rim * np.cos(theta)
    z = CENTER[1] + r * rim * np.sin(theta)

    # A dome, flat across the face and steep at the rim, plus the features.
    # The dome follows the head without its ears, so they stand off it as
    # thin flaps instead of bending the cheeks.
    ang0, rad0 = outline_polar(ears=False)
    head = r * rim / np.interp(theta, ang0, rad0, period=2 * np.pi)
    dome = DEPTH * np.clip(1 - np.clip(head, 0, 1) ** 2.6, 0, 1) ** 0.42
    ear = 0.07 * np.clip(1 - r ** 3, 0, 1) ** 0.5 * smoothstep(0.85, 1.0, head)
    dome = np.maximum(dome, ear)
    forehead = 0.05 * blob(x, z, 0, 0.55, 0.5, 0.35)
    edge = smoothstep(1.0, 0.9, r)  # keep the rim on the wall
    depth = dome + (forehead + relief(x, z)) * edge
    co = np.column_stack([x.ravel(), -depth.ravel(), z.ravel()])

    i = np.arange(n * n).reshape(n, n)
    quads = np.column_stack([i[:-1, :-1].ravel(), i[:-1, 1:].ravel(),
                             i[1:, 1:].ravel(), i[1:, :-1].ravel()])

    me = bpy.data.meshes.new("MaskFace")
    me.from_pydata(co, [], quads)
    me.update()
    me.shade_smooth()

    uv = me.uv_layers.new(name="Front")
    loop_vert = np.empty(len(me.loops), dtype=np.int32)
    me.loops.foreach_get("vertex_index", loop_vert)
    vu = (x.ravel() + TEX_EXTENT) / (2 * TEX_EXTENT)
    vv = (z.ravel() + TEX_EXTENT) / (2 * TEX_EXTENT)
    uv.data.foreach_set("uv", np.column_stack([vu, vv])[loop_vert].ravel())
    return me


# ---------------------------------------------------------------- the paint

TEX_SIZE = 2048
TEX_EXTENT = 1.1  # the texture covers x and z from -1.1 to 1.1


def paint_texture():
    s = (np.arange(TEX_SIZE) + 0.5) / TEX_SIZE * 2 * TEX_EXTENT - TEX_EXTENT
    x, z = np.meshgrid(s, s)  # row 0 is the bottom, as Blender stores pixels
    ax = np.abs(x)
    px = 2 * TEX_EXTENT / TEX_SIZE
    soft = 1.5 * px

    def cover(sdf, blur=soft):
        return smoothstep(blur, -blur, sdf)[..., None]

    # Ochre clay, mottled a little, warmer on the cheeks and nose.
    mottle = value_noise(x, z, 14, 1) * 0.6 + value_noise(x, z, 45, 2) * 0.4
    img = srgb("#c98d3c")[None, None, :] * (0.93 + 0.12 * mottle[..., None])
    warm = 0.5 * blob(ax, z, 0.33, -0.08, 0.16, 0.14) + 0.4 * blob(x, z, 0, -0.2, 0.08, 0.1)
    img = img * (1 - 0.12 * warm[..., None]) + srgb("#c4743a") * 0.12 * warm[..., None]

    def lay(color, alpha):
        nonlocal img
        img = img * (1 - alpha) + srgb(color) * alpha

    # Gray hair left at the temples, ragged along its front edge.
    w = half_width(z)
    across = ax / np.maximum(w, 1e-3)
    ragged = 0.03 * (value_noise(x * 3, z, 30, 3) - 0.5)
    hair = smoothstep(0.885, 0.93, across + ragged) * smoothstep(0.22, 0.34, z) * smoothstep(0.8, 0.68, z)
    lay("#4d4646", hair[..., None])

    # Brows: thick in the middle, tapering outward.
    brow = [(0.165, 0.3, 0.024), (0.23, 0.328, 0.032), (0.33, 0.34, 0.03),
            (0.43, 0.322, 0.024), (0.505, 0.288, 0.014), (0.54, 0.262, 0.005)]
    brow = catmull_rom(brow, 10)
    brow_sdf = stroke_sdf(ax, z, brow) + 0.004 * (value_noise(x, z, 160, 4) - 0.5)
    lay("#3d3837", cover(brow_sdf, 2.5 * px))

    # Eyes: the half-moon opening, a dark iris tucked under the upper lid,
    # and the lid lines.
    upper, lower = EYE_UPPER, EYE_LOWER
    up_z = np.interp(ax, upper[:, 0], upper[:, 1], left=-9, right=-9)
    lo_z = np.interp(ax, lower[:, 0], lower[:, 1], left=9, right=9)
    opening = smoothstep(-soft, soft, up_z - z) * smoothstep(-soft, soft, z - lo_z)
    lay("#d09a52", (0.2 * opening)[..., None])
    ix, iz, ir = IRIS
    lay("#3c2420", cover(np.hypot(ax - ix, z - iz) - ir) * opening[..., None])
    lay("#22130f", cover(np.hypot(ax - ix, z - iz) - 0.45 * ir, 3 * px) * opening[..., None])

    up_line = [(px_, pz_, r_) for (px_, pz_), r_ in
               zip(upper, np.interp(np.linspace(0, 1, len(upper)), [0, 0.5, 1], [0.007, 0.017, 0.008]))]
    lay("#3a2e2c", cover(stroke_sdf(ax, z, up_line)))
    # The lid line runs on past the outer corner, thinning.
    tail = catmull_rom([(0.43, 0.186), (0.48, 0.196), (0.52, 0.208)], 8)
    lay("#3a2e2c", cover(stroke_sdf(ax, z, [(a, b, 0.006 - 0.004 * i / (len(tail) - 1))
                                            for i, (a, b) in enumerate(tail)])))
    crease = catmull_rom([(0.21, 0.198), (0.28, 0.222), (0.35, 0.23), (0.42, 0.225), (0.47, 0.214)], 10)
    lay("#6e5450", 0.8 * cover(stroke_sdf(ax, z, [(a, b, 0.0035) for a, b in crease])))
    lo_line = [(a, b, 0.0035 + 0.003 * math.sin(math.pi * i / (len(lower) - 1)))
               for i, (a, b) in enumerate(lower)]
    lay("#6f5866", 0.9 * cover(stroke_sdf(ax, z, lo_line)))

    # Nostrils, a faint shadow line at each.
    nostril = catmull_rom([(0.04, -0.285), (0.075, -0.29), (0.11, -0.278)], 8)
    lay("#7a4a2a", 0.6 * cover(stroke_sdf(ax, z, [(a, b, 0.006) for a, b in nostril]), 3 * px))

    # Goatee, lip and mustache, darkest on top.
    hair_tex = 0.06 * (value_noise(x * 0.5, z * 4, 60, 5) - 0.5)
    lay("#4f4b4b", cover(polygon_sdf(x, z, BEARD), 2 * px))
    lay("#685850", cover(polygon_sdf(x, z, LIP), 2 * px))
    lay("#433f3f", cover(polygon_sdf(x, z, MUSTACHE), 2 * px))
    dark = cover(polygon_sdf(x, z, BEARD), 2 * px) + cover(polygon_sdf(x, z, MUSTACHE), 2 * px)
    img = img * (1 + hair_tex[..., None] * np.clip(dark, 0, 1))

    rgba = np.concatenate([np.clip(img, 0, 1), np.ones((TEX_SIZE, TEX_SIZE, 1))], axis=2)
    image = bpy.data.images.new("MaskPaint", TEX_SIZE, TEX_SIZE, alpha=False, float_buffer=True)
    image.colorspace_settings.name = "Linear Rec.709"
    image.pixels.foreach_set(rgba.astype(np.float32).ravel())
    image.pack()

    # Roughness: clay is matte, the painted hair a little more so.
    rough = 0.58 + 0.14 * np.clip(dark[..., 0] + hair, 0, 1)
    rough_rgba = np.repeat(rough[..., None], 4, axis=2)
    rough_rgba[..., 3] = 1
    rough_img = bpy.data.images.new("MaskRoughness", TEX_SIZE, TEX_SIZE, alpha=False, float_buffer=True)
    rough_img.colorspace_settings.name = "Non-Color"
    rough_img.pixels.foreach_set(rough_rgba.astype(np.float32).ravel())
    rough_img.pack()
    return image, rough_img


# ---------------------------------------------------------------- materials

def clay_material(paint, rough):
    mat = bpy.data.materials.new("PaintedClay")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    uv = nodes.new("ShaderNodeUVMap")
    uv.uv_map = "Front"
    color = nodes.new("ShaderNodeTexImage")
    color.image = paint
    color.extension = "EXTEND"
    rtex = nodes.new("ShaderNodeTexImage")
    rtex.image = rough
    rtex.extension = "EXTEND"
    for tex in (color, rtex):
        links.new(uv.outputs["UV"], tex.inputs["Vector"])
    links.new(color.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])
    bsdf.inputs["Specular IOR Level"].default_value = 0.35

    # Fine unevenness of hand-worked clay.
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 60.0
    noise.inputs["Detail"].default_value = 6.0
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.06
    bump.inputs["Distance"].default_value = 0.01
    links.new(noise.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def simple_material(name, color, roughness, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb(color), 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


# ---------------------------------------------------------------- scene

def build_scene(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    paint, rough = paint_texture()
    face = bpy.data.objects.new("Mask", build_face_mesh())
    face.data.materials.append(clay_material(paint, rough))
    scene.collection.objects.link(face)
    shell = face.modifiers.new("Shell", "SOLIDIFY")
    shell.thickness = 0.035
    shell.offset = 1.0  # grow back toward the wall

    # The wire loop it hangs from, twisted once where it enters the crown.
    curve = bpy.data.curves.new("HangingWire", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 0.008
    curve.bevel_resolution = 4
    spline = curve.splines.new("NURBS")
    pts = []
    for a in np.linspace(-0.5 * math.pi, 1.5 * math.pi, 15):
        pts.append((-0.02 + 0.05 * math.cos(a), 0.005 + 0.012 * math.sin(2 * a), 1.075 + 0.05 * math.sin(a)))
    pts = [(-0.02, 0.01, 0.97)] + pts + [(-0.01, 0.012, 0.97)]
    spline.points.add(len(pts) - 1)
    for p, c in zip(spline.points, pts):
        p.co = (*c, 1.0)
    spline.order_u = 4
    spline.use_endpoint_u = True
    spline.resolution_u = 8
    wire = bpy.data.objects.new("HangingWire", curve)
    wire.data.materials.append(simple_material("Wire", "#9a9a9e", 0.35, metallic=1.0))
    scene.collection.objects.link(wire)

    # The wall behind it.
    wall_me = bpy.data.meshes.new("Wall")
    wall_me.from_pydata([(-4, 0.045, -4), (4, 0.045, -4), (4, 0.045, 4), (-4, 0.045, 4)], [], [(0, 1, 2, 3)])
    wall = bpy.data.objects.new("Wall", wall_me)
    wall.data.materials.append(simple_material("WallPaint", "#d6cdd8", 0.85))
    scene.collection.objects.link(wall)

    # Soft light from the front and a little above-left, as in a room.
    def area(name, loc, size, energy, color=(1, 1, 1)):
        light = bpy.data.lights.new(name, "AREA")
        light.size = size
        light.energy = energy
        light.color = color
        obj = bpy.data.objects.new(name, light)
        obj.location = loc
        direction = -np.array(loc, dtype=float)
        rot = direction_to_euler(direction)
        obj.rotation_euler = rot
        scene.collection.objects.link(obj)

    area("Key", (-2.5, -6.5, 3.2), 5.0, 520, (1.0, 0.97, 0.93))
    area("Fill", (3.5, -6.0, -0.5), 6.0, 180, (0.93, 0.95, 1.0))

    world = bpy.data.worlds.new("Room")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.42, 0.4, 0.44, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35
    scene.world = world

    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = 120
    cam_data.sensor_fit = "VERTICAL"
    cam_data.sensor_height = 24
    cam = bpy.data.objects.new("Camera", cam_data)
    cam.location = (0.0, -12.6, 0.03)
    cam.rotation_euler = (math.radians(90), 0, 0)
    scene.collection.objects.link(cam)
    scene.camera = cam

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 800
    scene.render.resolution_y = 1120
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.0
    return scene


def direction_to_euler(d):
    """Euler rotation pointing an object's -Z along d."""
    from mathutils import Vector
    return Vector(d).to_track_quat("-Z", "Y").to_euler()


def main():
    opts = parse_args()
    scene = build_scene(opts["samples"])
    if opts["save"]:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(opts["save"]))
    if opts["render"]:
        scene.render.filepath = os.path.abspath(opts["render"])
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
