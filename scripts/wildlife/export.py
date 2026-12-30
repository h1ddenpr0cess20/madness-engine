"""Builds the birds and butterflies and writes them out. Needs Blender's Python (`pip install bpy numpy scipy pillow`).

    python scripts/wildlife/export.py <species> ...              the engine's modules, into src/wildlife/data
    python scripts/wildlife/export.py --blend <folder> <species> ...    a .blend and a .glb of each, both poses in it

With no species named, all of them.
"""
import base64
import io
import json
import os
import sys

import bpy
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bird import Bird  # noqa: E402
from birds import BIRDS  # noqa: E402
from butterfly import BUTTERFLIES, build, butterfly_materials, relief  # noqa: E402
from kit import to_srgb  # noqa: E402
from plumage import atlas  # noqa: E402
from studio import bird_materials, fresh  # noqa: E402

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'wildlife', 'data')
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
slug = lambda name: name.replace(' ', '-')


def webp(a, quality):
    f = io.BytesIO()
    Image.fromarray(a).save(f, 'WEBP', quality=quality, method=6, exact=True, alpha_quality=90)
    return base64.b64encode(f.getvalue()).decode()


def packed(model):
    """The model's parts, each what is of one material and hangs on one bone, its points as 16-bit shares of a box."""
    parts = []
    for mat in model.parts:
        a = model.arrays(mat)
        for bone, _, _ in model.bones:
            # (A triangle goes with its first point's bone.)
            f = a['f'][a['b'][a['f'][:, 0]] == bone]
            if not len(f):
                continue
            used, f = np.unique(f, return_inverse=True)
            f = f.reshape(-1, 3)
            v = a['v'][used]
            lo, hi = v.min(0), v.max(0)
            step = np.maximum((hi - lo) / 65535, 1e-12)
            wide = len(used) > 65535
            part = dict(material=mat, bone=bone, low=[float(f'{x:.7g}') for x in lo], step=[float(f'{x:.7g}') for x in step],
                        position=b64(np.round((v - lo) / step).astype('<u2')), normal=b64(np.round(a['n'][used] * 127).astype(np.int8)),
                        color=b64(np.round(to_srgb(a['c'][used]) * 255).astype(np.uint8)), index=b64(f.astype('<u4' if wide else '<u2')))
            if wide:
                part['wide'] = True
            if mat in ('feathers', 'wings'):
                part['uv'] = b64(np.round(np.clip(a['uv'][used], 0, 1) * 65535).astype('<u2'))
            parts.append(part)
    return parts


def write(name, **exports):
    path = os.path.join(OUT, f'{name}.js')
    with open(path, 'w') as f:
        f.write('// Made by scripts/wildlife/export.py; do not edit.\n')
        for title, value in exports.items():
            if isinstance(value, list):
                f.write(f'export const {title} = [\n' + ''.join('  ' + json.dumps(p, separators=(',', ':')) + ',\n' for p in value) + '];\n')
            else:
                f.write(f'export const {title} = ' + json.dumps(value, separators=(',', ':')) + ';\n')
    print(name, os.path.getsize(path) // 1024, 'KB', flush=True)


def described(model, **more):
    v = np.concatenate([model.arrays(k)['v'] for k in model.parts])
    tris = sum(len(model.arrays(k)['f']) for k in model.parts)
    num = lambda p: [round(float(x), 6) for x in p]
    return dict(triangles=tris, low=num(v.min(0)), high=num(v.max(0)), bones=[[n, p, num(at)] for n, p, at in model.bones], **more)


def modules(name):
    os.makedirs(OUT, exist_ok=True)
    if name in BIRDS:
        color, normal = atlas(BIRDS[name])
        write(f'{slug(name)}-pictures', COLOR=webp(color, 90), NORMAL=webp(normal, 82))
        for pose in ('perched', 'flying'):
            b = Bird(BIRDS[name], pose).build()
            stand = b.info['stand']
            write(f'{slug(name)}-{pose}', INFO=described(b, lid=b.info['lid'], stand=dict(at=[round(float(x), 6) for x in stand['at']], round=stand['round'])), PARTS=packed(b))
    else:
        b = build(name, 'flat')
        # (Kept as fine as the photograph for the wings; the relief is softer than the picture, and is kept smaller.)
        n = np.array(Image.fromarray(relief(b.picture)).resize((1024, 1024), Image.LANCZOS))
        write(f'{slug(name)}-pictures', COLOR=webp(b.picture, 90), NORMAL=webp(n, 85))
        write(slug(name), INFO=described(b, stand=round(float(b.info['stand']), 6), folded=b.info['folded'], legs=b.b.legs), PARTS=packed(b))


def blend(name, folder):
    os.makedirs(folder, exist_ok=True)
    s = fresh()
    s.unit_settings.system = 'METRIC'
    far = 0
    bird = name in BIRDS
    mats = bird_materials(BIRDS[name]) if bird else None
    for pose in ('perched', 'flying') if bird else ('open', 'closed', 'flying'):
        b = Bird(BIRDS[name], pose).build() if bird else build(name, pose)
        mats = mats or butterfly_materials(name, b)
        v = np.concatenate([b.arrays(k)['v'] for k in b.parts])
        half = (v[:, 0].max() - v[:, 0].min()) / 2
        c = bpy.data.collections.new(f'{name} {pose}'); s.collection.children.link(c)
        b.objects(mats, (far + half, 0, 0), c)
        far += 2 * half * 1.15 + 0.01
    path = os.path.abspath(os.path.join(folder, slug(name)))
    bpy.ops.wm.save_as_mainfile(filepath=path + '.blend', compress=True)
    bpy.ops.export_scene.gltf(filepath=path + '.glb', export_image_format='WEBP', export_vertex_color='ACTIVE')
    print(name, [os.path.getsize(path + e) // 1024 for e in ('.blend', '.glb')], 'KB', flush=True)


if __name__ == '__main__':
    args = sys.argv[1:]
    folder = None
    if '--blend' in args:
        i = args.index('--blend'); folder = args[i + 1]; del args[i:i + 2]
    for one in args or [*BIRDS, *BUTTERFLIES]:
        blend(one, folder) if folder else modules(one)
