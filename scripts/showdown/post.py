"""Finishes the showdown in Blender's compositor: what render.mjs drew goes in, the film's frames come out.

    pip install bpy==5.3.1 pillow      (or run it with `blender -b -P`)
    python scripts/showdown/post.py <folder> --font Bangers.ttf [--from 0] [--to 60] [--every 1] [--part 0/3]

In order: shock waves bend the picture, what moves is blurred along its way (from the motion the engine wrote down), what
is out of focus goes soft, the light alone blooms, streaks and throws beams, and then the lens, the grade, the grain and
the lettering. Frames already there are left alone.
"""
import argparse
import json
import math
import os
import sys

import bpy
import numpy as np
from PIL import Image, ImageDraw, ImageFont

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser()
ap.add_argument('folder')
ap.add_argument('--font', required=True)
ap.add_argument('--from', dest='start', type=float, default=0)
ap.add_argument('--to', type=float, default=1e9)
ap.add_argument('--every', type=int, default=1)
ap.add_argument('--part', default='0/1')
ap.add_argument('--out', default='final')
args = ap.parse_args(argv)
film = json.load(open(os.path.join(args.folder, 'film.json')))
FPS, W, H = film['fps'], film['width'], film['height']
MOST, FAR = 96 * W / 1920, 400.0
os.makedirs(os.path.join(args.folder, args.out), exist_ok=True)
path = lambda kind, f: os.path.join(args.folder, kind, f'{f:04d}.' + ('png' if kind == 'data' else 'jpg'))

# How each shot is seen: where it is focused (meters), how soft the rest goes (pixels), how strong the bloom and streaks are.
LOOK = {
    'mine': dict(focus=1.9, soft=15), 'cap': dict(focus=1.9, soft=15), 'catch': dict(focus=2.6, soft=13), 'spire': dict(focus=3.3, soft=12),
    'heist': dict(focus=9, soft=4), 'landing': dict(focus=6, soft=4), 'volley': dict(focus=6, soft=5), 'charge': dict(focus=4.6, soft=7), 'punch': dict(focus=5, soft=8),
    'brawl': dict(focus=4.4, soft=8), 'aim': dict(focus=6.5, soft=5), 'fall': dict(focus=4.6, soft=7), 'brake': dict(focus=6.8, soft=4), 'dive': dict(focus=5, soft=3), 'clash': dict(focus=6.5, soft=6),
    'relight': dict(bloom=1.3), 'blackout': dict(bloom=1.2),
}
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (v - a) / (b - a))))


# ——— The compositor, wired once; each frame only changes its pictures and its numbers.
scene = bpy.context.scene
scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = W, H, 100
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 98
scene.render.compositor_device = 'CPU'
scene.render.use_compositing = True
for o in list(bpy.data.objects):
    if o.type != 'CAMERA':
        bpy.data.objects.remove(o)
tree = bpy.data.node_groups.new('finish', 'CompositorNodeTree')
scene.compositing_node_group = tree
tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
nodes, links = tree.nodes, tree.links


def node(kind, inputs=None, **props):
    n = nodes.new(kind)
    for k, v in props.items():
        setattr(n, k, v)
    for k, v in (inputs or {}).items():
        socket = n.inputs[k]
        if isinstance(v, bpy.types.NodeSocket):
            links.new(v, socket)
        else:
            socket.default_value = v
    return n


def picture(name, data=True, half=False):
    img = bpy.data.images.new(name, W // 2 if half else W, H // 2 if half else H, alpha=True, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color' if data else 'Linear Rec.709'
    return img, node('CompositorNodeImage', image=img).outputs['Image']


def mix(kind, a, b, factor=1.0):
    n = node('ShaderNodeMix', data_type='RGBA', blend_type=kind, clamp_result=False)
    n.inputs[0].default_value = factor
    links.new(a, n.inputs[6])
    links.new(b, n.inputs[7])
    return n.outputs[2]


beauty, beauty_out = picture('beauty', False)
# (What is soft anyway is worked out at half the size.)
light, light_out = picture('light', False, half=True)
speed_half, speed_half_out = picture('speed of light', half=True)
speed, speed_out = picture('speed')
coc, coc_out = picture('softness', half=True)
veil, veil_out = picture('how much is soft')
bend, bend_out = picture('bend')
finish, finish_out = picture('finish')
words, words_out = picture('words', False)

moved = node('CompositorNodeVecBlur', {'Image': beauty_out, 'Speed': speed_out, 'Samples': 14, 'Shutter': 0.4})
moved_light = node('CompositorNodeVecBlur', {'Image': light_out, 'Speed': speed_half_out, 'Samples': 10, 'Shutter': 0.4})
def size(socket, factor):
    return node('CompositorNodeScale', {'Image': socket, 'Type': 'Relative', 'X': factor, 'Y': factor, 'Interpolation': 'Bilinear'}).outputs[0]


soft = node('CompositorNodeDefocus', {'Image': size(moved.outputs[0], 0.5), 'Z': node('CompositorNodeSeparateColor', {'Image': coc_out}).outputs[0]}, use_zbuffer=False, blur_max=9, z_scale=1, bokeh='HEXAGON')
focused = mix('MIX', moved.outputs[0], size(soft.outputs[0], 2.0))
links.new(node('CompositorNodeSeparateColor', {'Image': veil_out}).outputs[0], focused.node.inputs[0])
bloom = node('CompositorNodeGlare', {'Image': moved_light.outputs[0], 'Type': 'Bloom', 'Quality': 'Medium', 'Threshold': 0.12, 'Smoothness': 0.5, 'Strength': 1.0, 'Size': 0.62})
halo = node('CompositorNodeGlare', {'Image': moved_light.outputs[0], 'Type': 'Fog Glow', 'Quality': 'Low', 'Threshold': 0.55, 'Smoothness': 0.3, 'Strength': 1.0, 'Size': 0.8})
# An anamorphic lens: every bright thing drawn out sideways, bluer the further.
streak = node('CompositorNodeGlare', {'Image': moved_light.outputs[0], 'Type': 'Streaks', 'Quality': 'Medium', 'Threshold': 0.8, 'Smoothness': 0.2, 'Strength': 1.0, 'Streaks': 2, 'Streaks Angle': 0.0, 'Iterations': 4, 'Fade': 0.955, 'Color Modulation': 0.12, 'Saturation': 1.2, 'Tint': (0.55, 0.78, 1, 1)})
beams = node('CompositorNodeGlare', {'Image': moved_light.outputs[0], 'Type': 'Sun Beams', 'Quality': 'Medium', 'Threshold': 0.5, 'Smoothness': 0.3, 'Strength': 1.0, 'Size': 0.35, 'Jitter': 0.3})
ghosts = node('CompositorNodeGlare', {'Image': moved_light.outputs[0], 'Type': 'Ghosts', 'Quality': 'Low', 'Threshold': 0.95, 'Smoothness': 0.1, 'Strength': 1.0, 'Iterations': 3, 'Color Modulation': 0.5})
gain = {}


def scaled(name, socket):
    n = node('CompositorNodeExposure', {'Image': socket})
    gain[name] = n.inputs['Exposure']
    return n.outputs[0]


lit = focused
for name, n in (('bloom', bloom), ('halo', halo), ('streak', streak), ('beams', beams), ('ghosts', ghosts)):
    lit = mix('ADD', lit, scaled(name, size(n.outputs['Glare'], 2.0)))
bent = node('CompositorNodeDisplace', {'Image': lit, 'Displacement': bend_out, 'Interpolation': 'Bilinear', 'Extension X': 'Extend', 'Extension Y': 'Extend'})
lens = node('CompositorNodeLensdist', {'Image': bent.outputs[0], 'Distortion': 0.012, 'Dispersion': 0.008, 'Fit': True})
exposed = node('CompositorNodeExposure', {'Image': lens.outputs[0]})
balance = node('CompositorNodeColorBalance', {'Image': exposed.outputs[0]})
colors = {(s.name, s.type): s for s in balance.inputs}
colors['Lift', 'RGBA'].default_value = (0.998, 1.0, 1.004, 1)
colors['Gamma', 'RGBA'].default_value = (1.03, 1.02, 1.0, 1)
colors['Gain', 'RGBA'].default_value = (1.16, 1.12, 1.08, 1)
rich = node('CompositorNodeHueSat', {'Image': balance.outputs[0], 'Saturation': 1.03})
curve = node('CompositorNodeCurveRGB', {'Image': rich.outputs[0]})
line = curve.mapping.curves[3]
for x, y in ((0.02, 0.018), (0.2, 0.215), (0.6, 0.66)):
    line.points.new(x, y)
curve.mapping.update()
aged = mix('MULTIPLY', curve.outputs[0], finish_out)
over = node('CompositorNodeAlphaOver', {'Background': aged, 'Foreground': words_out, 'Straight Alpha': True})
out = nodes.new('NodeGroupOutput')
links.new(over.outputs[0], out.inputs[0])


def fill(img, rgb, alpha=None):
    """Rows go up in Blender and down in a picture."""
    buffer = np.ones((*rgb.shape[:2], 4), np.float32)
    buffer[..., :rgb.shape[2]] = rgb[::-1]
    if alpha is not None:
        buffer[..., 3] = alpha[::-1]
    img.pixels.foreach_set(buffer.ravel())
    img.update()


def load(kind, f):
    return np.asarray(Image.open(path(kind, f)).convert('RGB'), np.float32) / 255


linear = lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
rng = np.random.default_rng(7)


def noise():
    g = rng.normal(0, 1, (H, W)).astype(np.float32)
    g = (g + np.roll(g, 1, 0) + np.roll(g, 1, 1) + np.roll(g, (1, 1), (0, 1))) / 2
    return g


grain = [noise() for _ in range(6)]
vignette = 1 - 0.34 * np.clip((((XX / W - 0.5) * 1.25) ** 2 + ((YY / H - 0.5) * 1.15) ** 2) * 2.1, 0, 1) ** 1.4


def middle(f):
    """Where the light is on frame `f`, in pixels from the top left."""
    if not os.path.exists(path('glow', f)):
        return W / 2, H / 2
    g = np.asarray(Image.open(path('glow', f)).convert('L').resize((192, 108)), np.float32) / 255
    g = np.clip(g - 0.85, 0, 1) ** 2
    if g.sum() < 0.05:
        return W / 2, H / 2
    y, x = np.mgrid[0:108, 0:192]
    return float((x * g).sum() / g.sum()) * W / 192, float((y * g).sum() / g.sum()) * H / 108


hits = [dict(h, center=middle(math.ceil(h['at'] * FPS) + 1)) for h in film['hits']]


# ——— The lettering.
INK = {'story': ('#fff3c4', '#14100a'), 'sam': ('#3dffb0', '#04120c'), 'cap': ('#ffb173', '#1c0a02')}


def lettering(t):
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for said in film['lines']:
        if not said['from'] <= t < said['to']:
            continue
        s, left = t - said['from'], said['to'] - t
        pop = 1 + 0.35 * math.exp(-s * 16) * math.cos(s * 30)
        fade = min(1, s / 0.06, left / 0.12 if said['to'] < film['length'] else 1)
        story = said['who'] == 'story'
        text = said['text'].upper()
        big = int(H * (0.062 if story else 0.105))
        font = ImageFont.truetype(args.font, big)
        x0, y0, x1, y1 = font.getbbox(text, stroke_width=0)
        pad = big
        card = Image.new('RGBA', (x1 - x0 + 3 * pad, y1 - y0 + 3 * pad), (0, 0, 0, 0))
        d = ImageDraw.Draw(card)
        at = (pad * 1.5 - x0, pad * 1.5 - y0)
        ink, dark = INK[said['who']]
        if story:
            # A caption box, as a comic has them, its text typed in.
            box = [pad * 0.85, pad * 0.95, card.width - pad * 0.85, card.height - pad * 0.95]
            d.rectangle([v + big * 0.13 for v in box], fill='#000000b0')
            d.rectangle(box, fill=ink, outline=dark, width=max(2, big // 14))
            d.text(at, text[:int(1 + s * 34)], font=font, fill=dark)
            layer.alpha_composite(card, (int(W * 0.045), int(H * (0.07 if t < 30 else 0.78))))
            continue
        for off, color, wide in ((big * 0.07, '#000000', big // 7), (0, dark, big // 8)):
            d.text((at[0] + off, at[1] + off), text, font=font, fill=color, stroke_width=wide, stroke_fill=color)
        d.text(at, text, font=font, fill='#ffffff', stroke_width=big // 26, stroke_fill=ink)
        card = card.resize((max(1, int(card.width * pop)), max(1, int(card.height * pop))), Image.LANCZOS).rotate(2.2 if said['who'] == 'cap' else -2.2, Image.BICUBIC, expand=True)
        if fade < 1:
            card.putalpha(card.getchannel('A').point(lambda v: int(v * fade)))
        layer.alpha_composite(card, (max(0, (W - card.width) // 2), min(H - card.height, int(H * 0.865 - card.height / 2))))
    return layer


wait_words = None
part, parts = map(int, args.part.split('/'))
frames = [f for f in range(round(args.start * FPS), min(round(args.to * FPS), round(film['length'] * FPS)), args.every)]
# (A second at a time to each part, as they were rendered.)
frames = [f for f in frames if (f // FPS) % parts == part]
for count, f in enumerate(frames):
    target = path(args.out, f)
    if os.path.exists(target):
        continue
    if not all(os.path.exists(path(k, f)) for k in ('beauty', 'glow', 'data')):
        print('not rendered yet:', f, flush=True)
        continue
    t = f / FPS
    shot = [s for s in film['shots'] if s['from'] <= t + 1e-6][-1]
    look = {'focus': None, 'soft': 0, 'bloom': 1.0, **LOOK.get(shot['name'], {})}
    picture_in, glow, data = linear(load('beauty', f)), linear(load('glow', f)), load('data', f)
    # Past white where there is light, so it blooms as light does and not as paint.
    fill(beauty, picture_in + 0.3 * glow ** 3)
    small = (glow[::2, ::2] + glow[1::2, ::2] + glow[::2, 1::2] + glow[1::2, 1::2]) / 4
    fill(light, small * (1 + 1.6 * small))
    sky = data[..., 2] < 0.002
    v = data[..., :2] * 2 - 1
    v = np.sign(v) * v * v * MOST
    v[np.abs(v) < 0.15] = 0
    v[sky] = 0
    far = np.where(sky, FAR, data[..., 2] ** 2 * FAR)
    # Blender takes where each point was, from here, and up as up.
    fill(speed, np.dstack([-v[..., 0], v[..., 1], np.zeros((H, W), np.float32)]), np.zeros((H, W), np.float32))
    fill(speed_half, np.dstack([-v[::2, ::2, 0] / 2, v[::2, ::2, 1] / 2, np.zeros((H // 2, W // 2), np.float32)]), np.zeros((H // 2, W // 2), np.float32))
    if look['focus']:
        blur = np.clip(np.abs(1 - look['focus'] / np.maximum(far, 0.1)) - 0.12, 0, 1.2) * look['soft'] * W / 1920
    else:
        blur = np.zeros((H, W), np.float32)
    fill(coc, np.dstack([blur[::2, ::2] / 2] * 3))
    fill(veil, np.dstack([np.clip((blur - 1) / 1.5, 0, 1)] * 3))
    soft.mute = not look['focus']
    # The waves the hits send through the air.
    push = np.zeros((H, W, 3), np.float32)
    kick, beam, sun = 0.0, 0.0, None
    for h in hits:
        s = t - h['at']
        if not 0 <= s < 0.8 or h['at'] < shot['from']:
            continue
        slow = 2.2 if h['kind'] == 'clash' else 1
        age = s / slow
        kick = max(kick, h['force'] * math.exp(-11 * age))
        if h['force'] >= 0.55:
            beam, sun = max(beam, h['force'] * math.exp(-5 * age)), h['center']
            r, wide = (1 - math.exp(-4.2 * age)) * W * 0.62, W * (0.03 + 0.05 * age)
            dx, dy = XX - h['center'][0], YY - h['center'][1]
            d = np.hypot(dx, dy) + 1e-3
            a = 46 * W / 1920 * h['force'] * math.exp(-3.4 * age) * np.exp(-((d - r) / wide) ** 2) * np.sin((d - r) / wide * 1.6)
            push[..., 0] += a * dx / d
            push[..., 1] -= a * dy / d
    fill(bend, push)
    lens.inputs['Dispersion'].default_value = 0.008 + 0.075 * kick
    lens.inputs['Distortion'].default_value = 0.012 + 0.035 * kick
    exposed.inputs['Exposure'].default_value = 0.10 + 0.18 * kick ** 2
    if sun:
        beams.inputs['Sun Position'].default_value = (sun[0] / W, 1 - sun[1] / H)
    level = lambda x: math.log2(max(x, 1e-4))
    gain['bloom'].default_value = level(0.30 * look['bloom'] * (1 - 0.45 * beam))
    gain['halo'].default_value = level(0.12 * (1 - 0.5 * beam))
    gain['streak'].default_value = level(0.10 + 0.22 * beam)
    gain['beams'].default_value = level(0.24 * beam)
    gain['ghosts'].default_value = level(0.02 + 0.05 * beam)
    beams.mute = not beam
    g = grain[(f // 1) % 6]
    if f % 2:
        g = g[:, ::-1]
    tone = 0.2126 * picture_in[..., 0] + 0.7152 * picture_in[..., 1] + 0.0722 * picture_in[..., 2]
    fade = smooth(-0.02, 0.55, t) * (1 - smooth(film['length'] - 0.18, film['length'], t))
    fill(finish, ((vignette + 0.036 * g / (1 + 3 * tone)) * fade)[..., None].repeat(3, 2))
    layer = np.asarray(lettering(t), np.float32) / 255
    if layer[..., 3].any() or wait_words is None or wait_words:
        fill(words, linear(layer[..., :3]), layer[..., 3])
        wait_words = bool(layer[..., 3].any())
    scene.render.filepath = target
    bpy.ops.render.render(write_still=True)
    if count % 24 == 0:
        print(f'{f} done, {len(frames) - count} to go', flush=True)
