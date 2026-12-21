"""
A figure drawn in Grease Pencil as a black-and-white manga panel: solid blacks, one flat screentone for the skin, and
ink. Model XX (model_xx.py) is designed for it.

    python render.py <work dir> --file posed.blend --look manga --eyes sunken --view upturned [--page white]
                     [--save panel.blend]

Everything dark (hair, clothes) is spotted solid black on a black page, so only the ink tells it apart: white lines,
found by Line Art, kept where a form's edge is turned to the light behind him, and broken, swelling and tapering as a
scratched line does, with a shine down a lock here and there. The skin is a halftone screen fixed to the page. Shadows
are feathered: strokes laid side by side, so heavy in the dark that they close to black, drawn out to points toward the light. Loose hairs are white
scratches. Every mark is a Grease Pencil stroke on its own layer (`feathering`, `ink`, `scratches`, `strays`), so the
drawing can be redrawn by hand; the blacks, the tone and the eyes are the materials under them.
"""

import math

import bpy
import numpy as np
from mathutils import Vector

import pencil

BLACK = (0.0, 0.0, 0.0)
WHITE = (0.90, 0.90, 0.90)

# Bottom to top: color and width (pixels of radius at 1080 high).
LAYERS = {
    'feathering': {'color': BLACK},
    'ink': {'color': BLACK, 'width': 1.7},
    'scratches': {'color': WHITE, 'width': 1.35},
    'strays': {'color': WHITE, 'width': 0.9},
}

# Which garments are left paper white, or toned as the skin; the rest are black.
PALE = {'belt', 'wraps', 'ivory', 'emblem', 'light', 'teeth', 'selvedge', 'gold', 'edge'}
TONED = {'skin', 'tongue'}
# The page direction (x right, y up) the light behind him comes from.
RIM = np.array([-0.88, 0.48])


def tone_of(ob):
    """What an object is filled with: 'black', 'white', 'tone', 'eye', or None for what is left out."""
    g, n = ob.get('garment'), ob.name
    if n == 'backdrop' or g == 'glint':
        return None
    if n.startswith('eye'):
        return 'eye'
    if g in TONED or n in ('body', 'hands'):
        return 'tone'
    return 'white' if g in PALE else 'black'


def family(ob):
    """Which lines an object gives: black ones round what is pale, white ones on what is black."""
    g, n = ob.get('garment'), ob.name
    fill = tone_of(ob)
    if fill is None:
        return None
    if fill == 'eye' or g in ('ink', 'umber', 'roots', 'tongue') or (fill == 'white' and g not in ('belt', 'wraps')):
        return 'occluder'
    if fill == 'black':
        return 'hair' if n.startswith('hair') else 'cloth dark'
    return 'skin' if fill == 'tone' else 'cloth pale'


# ---------------------------------------------------------------- the fills

def flat(name, color):
    from render import node_tree
    mat = bpy.data.materials.new(name)
    nt, out = node_tree(mat)
    em = nt.nodes.new('ShaderNodeEmission')
    if isinstance(color, tuple):
        em.inputs['Color'].default_value = (*color, 1)
    else:
        nt.links.new(color(nt), em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return mat


def screentone(aspect, lines=190, gray=0.40):
    """A halftone screen: black dots set at 45° on white, `lines` rows to the page's height, covering `gray` of it."""
    def nodes(nt):
        m = pencil._math
        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(tc.outputs['Window'], sep.inputs[0])
        x, y = m(nt, 'MULTIPLY', sep.outputs['X'], aspect*lines), m(nt, 'MULTIPLY', sep.outputs['Y'], lines)
        r = math.sqrt(0.5)
        u = m(nt, 'MULTIPLY', m(nt, 'ADD', x, y), r)
        v = m(nt, 'MULTIPLY', m(nt, 'SUBTRACT', x, y), r)
        du, dv = (m(nt, 'SUBTRACT', m(nt, 'FRACT', k), 0.5) for k in (u, v))
        d = m(nt, 'SQRT', m(nt, 'ADD', m(nt, 'MULTIPLY', du, du), m(nt, 'MULTIPLY', dv, dv)))
        radius = math.sqrt(gray/math.pi)
        k = nt.nodes.new('ShaderNodeMapRange')
        nt.links.new(d, k.inputs['Value'])
        k.inputs['From Min'].default_value, k.inputs['From Max'].default_value = radius-.07, radius+.07
        k.inputs['To Min'].default_value, k.inputs['To Max'].default_value = 0.012, WHITE[0]
        return pencil._gray(nt, k.outputs[0])
    return nodes


def eye_image(size=768):
    """The eye by its UV (v down from the top): a big rough-edged black iris rolled up under the lid, and one torn
    shard of light. Gray (0.5) is the white of the eye, which is toned."""
    v, u = np.mgrid[0:size, 0:size] / (size - 1.0)
    x, y = (u - .5)*44 + 1.5, (.5 - v)*46 - 3.2  # (millimeters from the iris's middle, y up)
    a = np.arctan2(y, x)
    ragged = .35*np.sin(23*a) + .3*np.sin(41*a+1) + .2*np.sin(67*a+2)
    r = np.hypot(x/.93, y)
    aa = 44/size*1.5

    def below(d):
        return np.clip(.5 - d/aa, 0, 1)

    img = np.full((size, size), .5)
    # The lid's shadow on the white, a row of strokes falling off downward.
    img *= 1 - below(9.5 + 2.2*np.sin(2.9*x) - y)*below(np.abs(((x*1.15) % 1.5) - .75) - .42)
    img *= 1 - below(r - 16.2 - ragged)
    # Light caught in the bottom of the iris: thin rays up toward the pupil.
    rays = np.abs(((a*19/np.pi) % 1) - .5)*r*np.pi/19 - .34*np.clip((r-9.5)/4, 0, 1)
    img = np.maximum(img, below(rays)*below(11.2 + 1.3*np.sin(9*a) - r)*below(r-14.2)*below(y+7))
    # The shard: a heart torn at its point.
    for pts in ([(-12.0, 4.6), (-8.4, 9.8), (-2.6, 6.4), (3.0, 9.6), (7.4, 4.4), (4.4, -1.6), (0.8, -8.6),
                 (-3.0, -3.6), (-8.4, -2.0)], [(5.6, -5.6), (9.0, -4.4), (7.8, -8.6)]):
        inside = np.zeros_like(img, bool)
        for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
            cross = ((y0 > y) != (y1 > y)) & (x < (x1-x0)*(y-y0)/(y1-y0+1e-12) + x0)
            inside ^= cross
        img[inside] = 1.0
    return img


def eye_material(aspect, rows):
    size = 768
    im = bpy.data.images.new('manga eye', size, size)
    im.colorspace_settings.name = 'Non-Color'
    px = np.ones((size, size, 4), np.float32)
    px[..., :3] = eye_image(size)[..., None]  # (row 0 is v = 0, the top of the eye: portrait.py's v runs down)
    im.pixels.foreach_set(px.ravel())
    im.pack()

    def nodes(nt):
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = im
        tex.extension = 'EXTEND'
        bw = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(tex.outputs['Color'], bw.inputs[0])
        # (Black, the tone at gray, white: a lighter screen than the skin's, so the eyes stand out of it.)
        k = bw.outputs[0]
        shard = pencil._math(nt, 'MAXIMUM', pencil._math(nt, 'MULTIPLY_ADD', k, 2.0, -1.0), 0.0)
        ground = pencil._math(nt, 'MINIMUM', pencil._math(nt, 'MULTIPLY', k, 2.0), 1.0)
        tone = pencil._mix(nt, ground, BLACK, screentone(aspect, rows, .14)(nt))
        return pencil._mix(nt, shard, tone, WHITE)
    return flat('manga eye', nodes)


def dress(aspect, rows=190):
    """Fill every object, the screentone `rows` to the page; {name: object} of what is drawn."""
    fills = {'black': flat('spot black', BLACK), 'white': flat('paper white', WHITE),
             'tone': flat('screentone', screentone(aspect, rows)), 'eye': eye_material(aspect, rows)}
    out = {}
    for ob in bpy.data.objects:
        if ob.type != 'MESH':
            continue
        fill = tone_of(ob)
        if fill is None:
            ob.hide_render = ob.hide_viewport = True
            continue
        ob.data.materials.clear()
        ob.data.materials.append(fills[fill])
        out[ob.name] = ob
    return out


def lay_page(page='black'):
    """The page he is on, black or white, and the lamp the shadows are found by (it lights nothing: every fill is flat)."""
    scene = bpy.context.scene
    world = scene.world or bpy.data.worlds.new('World')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (*(WHITE if page == 'white' else BLACK), 1)
    key = bpy.data.objects.new('key', bpy.data.lights.new('key', 'SUN'))
    key.rotation_euler = (math.radians(48), 0, math.radians(-48))
    scene.collection.objects.link(key)
    return key


# ---------------------------------------------------------------- the ink

def smoothstep(x, a, b):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


class Inker:
    def __init__(self, scene, view, sun, objects, rng, scale):
        self.scene, self.view, self.rng, self.scale = scene, view, rng, scale
        self.surfaces = pencil.Surfaces(scene, view, sun, objects)
        self.dg, self.L, self.origin = self.surfaces.dg, self.surfaces.L, Vector(view.origin)

    def look(self, x, y):
        d = Vector(self.view.ray(x, y))
        hit, loc, nrm, index, ob, _ = self.scene.ray_cast(self.dg, self.origin, d)
        return (loc, nrm, index, ob, d) if hit else None

    def outward(self, S, n):
        """Which way (±1 along n) is out of the form at each point of a line, and 0 where neither side is behind."""
        out = np.zeros(len(S))
        reach = 3.0*self.scale
        for i in range(0, len(S), 3):
            depths = []
            for s in (1, -1):
                h = self.look(*(S[i, :2] + n[i]*reach*s))
                depths.append((h[0]-self.origin).length if h else 1e3)
            if abs(depths[0]-depths[1]) > 0.0015:
                out[i:i+3] = 1 if depths[0] > depths[1] else -1
        return out

    def stroke(self, S, radius, alpha=1.0):
        return self.view.unproject(S), self.view.meters(radius, S[:, 2]), alpha

    def line(self, P, width, white, least=.30):
        """A traced line inked: whole and swelling in black, or, in white, only where its edge meets the light (turned
        to it by at least about `least`)."""
        rng, scale = self.rng, self.scale
        S, s = pencil.resample(self.view.project(P), 2.0*scale)
        if len(S) < 4 or s[-1] < (14 if white else 5)*scale:
            return []
        out = []
        for S, s in pencil.pieces(S, s, rng, scale*2.2):
            if len(S) < 4:
                continue
            d = np.gradient(S[:, :2], axis=0)
            n = np.stack([-d[:, 1], d[:, 0]], axis=1)
            n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
            L = s[-1]
            ends = np.clip(np.minimum(s, L-s)/(min(26*scale, L*.45)), 0, 1)**.75
            press = ends*(.8 + .35*pencil.smooth_noise(rng, s, 60*scale))
            if white:
                facing = self.outward(S, n)*(n @ RIM)
                broken = pencil.smooth_noise(rng, s, 75*scale, 3)
                keep = smoothstep(facing + .42*broken, least, least+.65)
                # The side turned from it, only in glimpses, and thin.
                far = .62*smoothstep(-facing + .8*broken, .85, 1.4)
                press = press*np.maximum(keep, far)
            S = S.copy()
            S[:, :2] += n*(.5*scale*pencil.smooth_noise(rng, s, 45*scale))[:, None]
            r = width*scale*press
            # Broken where the pen lifts.
            on = r > .16*scale
            edges = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
            for a, b in zip(edges[::2], edges[1::2]):
                if b-a >= (8 if white else 4):
                    out.append(self.stroke(S[a:b], r[a:b]))
        return out

    def shade(self, x, y):
        """How dark it is at a pixel, 0..1 (None off the pale parts), with the depth and the object there."""
        h = self.look(x, y)
        if h is None:
            return None
        loc, nrm, index, ob, d = h
        fill = tone_of(ob)
        if fill != 'tone' and ob.get('garment') not in ('belt', 'wraps'):
            return None
        n = self.surfaces.normal(ob, index, loc, nrm)
        if n.dot(d) > 0:
            n = -n
        dark = float(smoothstep(-n.dot(self.L), -.30, .28))
        # What the hair and the jaw cast is darkest where it starts and fades with the distance it falls.
        hit, at, _, _, caster, _ = self.scene.ray_cast(self.dg, loc + self.L*.003 + nrm*.001, self.L, distance=2.0)
        # (No feature of the face shades the skin right beside it: a nose's shadow is a blot.)
        if hit and family(caster) != 'occluder' and not (tone_of(caster) == 'tone' and (at-loc).length < .035):
            dark = max(dark, 1 - .55*min(1, (at-loc).length/.09))
        return dark, (loc-self.origin).length, ob, loc

    def feather(self, region, angle, spacing=4.6):
        """The shadows in strokes laid side by side at `angle`: closed to black in the dark, drawn out to points."""
        rng, scale = self.rng, self.scale
        spacing *= scale
        x0, y0, x1, y1 = region
        cx, cy, half = (x0+x1)/2, (y0+y1)/2, math.hypot(x1-x0, y1-y0)/2
        dx, dy = math.cos(angle), math.sin(angle)
        step, k = 2.4*scale, int(half/spacing)+1
        out = []
        for j in range(-k, k+1):
            off = (j + rng.uniform(-.16, .16))*spacing
            reach = rng.uniform(-.13, .13)  # (no two strokes stop at the same place)
            run = []

            def end():
                if len(run) >= 4:
                    S = np.array([p[:3] for p in run])
                    r = np.array([p[3] for p in run])
                    r = np.convolve(np.pad(r, 2, 'edge'), np.ones(5)/5, 'valid')
                    t = np.arange(len(r))*step
                    r = np.minimum(r, .2*scale + np.minimum(t, t[-1]-t)*.35)
                    out.append(self.stroke(S, r))
                run.clear()
            for t in np.arange(-half, half, step):
                x, y = cx + dx*t - dy*off, cy + dy*t + dx*off
                got = self.shade(x, y) if x0 <= x <= x1 and y0 <= y <= y1 else None
                dark = max(0, got[0]+reach) if got else 0
                radius = spacing*.68*float(smoothstep(dark, .22, .85))
                if radius < .22*scale or (run and (got[2] is not run[-1][4] or abs(got[1]-run[-1][5]) > .03)):
                    end()
                if radius >= .22*scale:
                    z = self.view.project(np.array([got[3][:]]))[0, 2]
                    run.append((x, y, z, radius, got[2], got[1]))
            end()
        return out

    def shine(self, glints, share):
        """Fine white strokes down the locks where they catch the light, along the middle of the cel look's glints."""
        rng, scale, out = self.rng, self.scale, []
        me = glints.data
        V = np.array([glints.matrix_world @ v.co for v in me.vertices])
        near = list(range(len(V)))  # (each glint is its own island of the mesh)

        def root(i):
            while near[i] != i:
                near[i] = near[near[i]]
                i = near[i]
            return i
        for e in me.edges:
            a, b = (root(i) for i in e.vertices)
            near[max(a, b)] = min(a, b)
        islands = {}
        for i in range(len(V)):
            islands.setdefault(root(i), []).append(i)
        for ids in islands.values():
            if rng.random() > share or len(ids) < 24:
                continue
            path = V[ids][:len(ids)//6*6].reshape(-1, 6, 3).mean(1)  # (rings of six, end to end)
            S, s = pencil.resample(self.view.project(path), 2*scale)
            seen = []
            for x, y, depth in S:
                h = self.look(x, y)
                seen.append(h is not None and h[3].name == 'hair'
                            and abs(self.view.project(np.array([h[0][:]]))[0, 2] - depth) < .006)
            if len(S) < 10 or np.mean(seen) < .9:
                continue
            t = s/s[-1]
            out.append(self.stroke(S, scale*rng.uniform(.5, 1.0)*np.maximum(.05, np.sin(math.pi*t)**.7)))
        return out

    def loose(self, hair, count):
        """Hairs come loose round the outside of the hair: long white scratches, curving off its edge."""
        rng, scale = self.rng, self.scale
        edge = []
        for P in hair:
            S, _ = pencil.resample(self.view.project(P), 6*scale)
            if len(S) < 6:
                continue
            d = np.gradient(S[:, :2], axis=0)
            n = np.stack([-d[:, 1], d[:, 0]], axis=1)
            n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
            for i in range(2, len(S)-2, 4):
                if abs(d[i, 1]) < .55*np.linalg.norm(d[i]):
                    continue  # (it hangs: none fly out level from the crown)
                for s in (1, -1):
                    if (n[i]*s) @ RIM > .25 and self.look(*(S[i, :2] + n[i]*s*7*scale)) is None:
                        edge.append((S[i], n[i]*s, d[i]/(np.linalg.norm(d[i])+1e-9)))
        out = []
        for i in rng.permutation(len(edge))[:count]:
            p, n, d = edge[i]
            d = d if d[1] < 0 else -d  # (hair falls)
            L = self.hair_size*rng.uniform(.10, .34)
            t = np.linspace(0, 1, 28)
            bow = rng.uniform(.03, .15)*L
            path = (p[:2] + np.outer((t-.45)*L, d) + np.outer(bow*(1-(2*t-1)**2) + rng.uniform(1, 9)*scale, n)
                    + np.outer(rng.uniform(-.05, .3)*L*t**2, n))
            S = np.column_stack([path, np.full(len(t), p[2])])
            r = LAYERS['strays']['width']*scale*rng.uniform(.6, 1.25)*np.sin(math.pi*t**rng.uniform(.6, 1.3))**.8
            out.append(self.stroke(S, np.maximum(r, .05)))
        return out


def draw(scene, objects, cam, sun, width, height, seed=7, page='black'):
    """The figure inked in Grease Pencil for the camera `cam` at width×height, on a black or white `page`; returns the
    drawing's object."""
    view = pencil.View(cam, width, height)
    scale = height/1080
    rng = np.random.default_rng(seed)
    figure = [ob for ob in objects if ob.type == 'MESH']
    lines = pencil.trace_lines(scene, figure, family=family, outline=False)
    ink = Inker(scene, view, sun, figure, rng, scale)
    head = view.project(np.array([ob.matrix_world @ Vector(c) for ob in figure if ob.name == 'hair cap'
                                  for c in ob.bound_box]))
    ink.hair_size = np.ptp(head[:, 1])
    # (Far off, the lines thin with him, or a whole figure would clog.)
    near = float(np.clip((ink.hair_size/height)/.55, .42, 1))
    drawn = {k: [] for k in LAYERS}
    drawn['feathering'] = ink.feather(pencil.figure_region(view, figure, pad=4), math.radians(38), 4.6*max(near, .6))
    for k in ('skin', 'cloth pale'):
        for P in lines.get(k, []):
            drawn['ink'] += ink.line(P, LAYERS['ink']['width']*near, False)
    for k in ('hair', 'cloth dark'):
        for P in lines.get(k, []):
            drawn['scratches'] += ink.line(P, LAYERS['scratches']['width']*near*(1 if k == 'hair' else .9), True,
                                          .30 if k == 'hair' else .30*near-.10)
    glints = bpy.data.objects.get('hair glints')
    if glints:
        drawn['scratches'] += ink.shine(glints, .5*near)
    drawn['strays'] = ink.loose(lines.get('hair', []), 26 if near > .8 else 12)
    print('manga:', ', '.join(f'{k} {len(v)}' for k, v in drawn.items()), 'strokes')
    layers = {**LAYERS, 'strays': {'color': BLACK}} if page == 'white' else LAYERS
    return pencil.build_drawing(scene, drawn, 'manga ink', layers=layers, textured=False)
