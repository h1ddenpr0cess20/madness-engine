"""Sample Blender's fitted shape keys and alternate hairstyles for bake-zenith.py.

    blender -b --factory-startup -P scripts/zenith-morphs.py -- KIT SCENES

KIT is the extracted Zenith source folder. SCENES contains male.blend,
female.blend and one build per alternate HAIR setting, e.g. malebob01.blend.
"""
import base64
import gzip
import json
from pathlib import Path
import sys

import bpy
import numpy as np
from runpy import run_path

paint_waist = run_path(str(Path(__file__).with_name("zenith") / "waist.py"))["paint_waist"]
portrait = run_path(str(Path(__file__).with_name("zenith") / "portrait.py"))

kit, scenes = map(lambda s: Path(s).resolve(), sys.argv[sys.argv.index("--") + 1:])
cuts = {"short01": "quiff", "short04": "crop", "bob01": "bob", "ponytail01": "ponytail"}


def encode(values, dtype):
    return base64.b64encode(np.asarray(values, dtype=dtype).tobytes()).decode()


def surface(mesh, attr):
    values = np.empty(len(mesh.vertices) * 3, "f")
    mesh.vertices.foreach_get(attr, values)
    return values.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]


def waist_weights(group, obj, mesh, ids, bones, unit):
    """Resample the painted vertices after subdivision and UV splitting."""
    lookup = {g.index: bones.index(g.name) for g in obj.vertex_groups if g.name in bones}
    indices, weights = [np.frombuffer(base64.b64decode(group[k]), "u1").copy().reshape(-1, 4)
                        for k in ("bones", "weights")]
    for i, index in enumerate(ids):
        vertex = mesh.vertices[index]
        if not obj.name.startswith("Belt") and not 82 < vertex.co.z / unit < 124:
            continue
        values = sorted(((w.weight, lookup[w.group]) for w in vertex.groups
                         if w.group in lookup and w.weight > .0001), reverse=True)[:4]
        total = sum(w for w, _ in values)
        assert total > 0, obj.name
        indices[i] = weights[i] = 0
        for j, (w, bone) in enumerate(values):
            indices[i, j] = bone
            weights[i, j] = round(w / total * 255)
        weights[i, 0] = 255 - sum(map(int, weights[i, 1:]))
    group.update(bones=encode(indices, "u1"), weights=encode(weights, "u1"))


def channels(mesh, material, index):
    """Use the original exporter's vertex order, including splits at UV seams."""
    mesh.calc_loop_triangles()
    tris = [t for t in mesh.loop_triangles if t.material_index == index]
    vertex = np.array([list(t.vertices) for t in tris]).ravel()
    if material.name.startswith("Suit"):
        attr = np.empty(len(mesh.vertices) * 3, "f")
        mesh.attributes["Tailor"].data.foreach_get("vector", attr)
        coords = attr.reshape(-1, 3)[vertex]
        uv = np.column_stack((abs(coords[:, 0]) / 80, coords[:, 2] / 203))
    elif any(node.type == "TEX_IMAGE" for node in material.node_tree.nodes):
        loops = np.array([list(t.loops) for t in tris]).ravel()
        values = np.empty(len(mesh.loops) * 2, "f")
        mesh.uv_layers.active.data.foreach_get("uv", values)
        uv = values.reshape(-1, 2)[loops]
    else:
        uv = np.zeros((len(vertex), 2))
    packed = np.column_stack((vertex, np.rint(np.clip(uv, 0, 1) * 65535).astype(int)))
    unique, inverse = np.unique(packed, axis=0, return_inverse=True)
    return unique[:, 0], unique[:, 1:], inverse


def capture(hero, path, style=None):
    bpy.ops.wm.open_mainfile(filepath=str(path))
    scene = bpy.context.scene
    rig = next(o for o in scene.objects if o.type == "ARMATURE")
    rig.data.pose_position = "REST"
    objects = [o for o in scene.objects if o.parent == rig and o.type == "MESH"
               and o.data.shape_keys and (not style or o.name.startswith("Hair"))]
    unit = hero["height"] / 190
    if not style:
        body = next(o for o in objects if o.name.startswith("Anatomy"))
        portrait["refine"](body, hero["sex"] == "female", unit)
    for obj in objects:
        paint_waist(obj, unit)
        for md in obj.modifiers:
            if md.type == "SUBSURF" and not obj.name.startswith(("Anatomy", "Eyes", "Hair", "Boots")):
                md.show_viewport = False
            if md.type in ("BEVEL", "CLOTH", "COLLISION"):
                md.show_viewport = False
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    groups = {(g["name"], g["material"]): g for g in hero["groups"]}
    records = []
    for obj in objects:
        mesh = obj.evaluated_get(graph).data
        positions = surface(mesh, "co")
        normals = surface(mesh, "normal")
        for j, material in enumerate(mesh.materials):
            ids, uv, faces = channels(mesh, material, j)
            if style:
                group = next(g for g in hero["groups"] if g["swatch"] == "Hair").copy()
                name = style + "_diffuse.png"
                hero["textures"][name] = base64.b64encode((kit / "data/parts" / name).read_bytes()).decode()
                head = [b[0] for b in hero["rig"]].index("head")
                group.update(name=obj.name, material=material.name, map=name, cut=cuts[style],
                             p=encode(np.rint(positions[ids] * 10000), "<i2"),
                             n=encode(np.rint(normals[ids] * 127), "i1"),
                             uv=encode(uv, "<u2"), index=encode(faces, "<u2"),
                             bones=encode([head, 0, 0, 0] * len(ids), "u1"),
                             weights=encode([255, 0, 0, 0] * len(ids), "u1"))
                hero["groups"].append(group)
            else:
                group = groups[obj.name, material.name]
                if group["swatch"] == "Suit" or obj.name.startswith("Belt"):
                    waist_weights(group, obj, mesh, ids, [b[0] for b in hero["rig"]], unit)
                if group["swatch"] == "Hair":
                    group["cut"] = cuts[obj.name.split()[-1]]
                    hero["cut"] = group["cut"]
                original = np.frombuffer(base64.b64decode(group["p"]), "<i2").reshape(-1, 3)
                if group["swatch"] == "Skin":
                    assert np.array_equal(uv, np.frombuffer(base64.b64decode(group["uv"]), "<u2").reshape(-1, 2))
                    group.update(p=encode(np.rint(positions[ids] * 10000), "<i2"),
                                 n=encode(np.rint(normals[ids] * 127), "i1"))
                else:
                    assert np.max(abs(original - positions[ids] * 10000)) < 1.2, obj.name
                if obj.name.startswith(("Brows", "Lashes")):
                    # A lash can be thinner than the body export's 0.1 mm grid.
                    # Pack the strands about a common head origin at 0.01 mm.
                    origin = [0, 1.78 * unit * 100, .15]
                    local = np.rint((positions[ids] - origin) * 100000)
                    assert np.max(abs(local)) < 32768
                    group.update(origin=origin, p=encode(local, "<i2"))
                if obj.name.startswith("Eyes"):
                    center, height = portrait["eye_center"](hero["sex"] == "female")
                    plane = positions[ids, :2] / unit
                    plane[:, 0] -= np.sign(plane[:, 0]) * center
                    plane[:, 1] -= height
                    uv = np.clip(.5 + plane / 4, 0, 1)
                    group.update(uv=encode(np.rint(uv * 65535), "<u2"), color="ffffff")
            group["shapes"] = {}
            records.append((obj, group, ids, positions[ids], normals[ids]))

    for key, default in list(rig.items()):
        if not isinstance(default, float):
            continue
        affected = [r for r in records if key in r[0].data.shape_keys.key_blocks]
        if not affected:
            continue
        settings = rig.id_properties_ui(key).as_dict()
        hero["limits"][key] = [round(v, 3) for v in (settings["min"], settings["max"], default)]
        end = 0 if key == "Wind" else 1
        rig[key] = float(end)
        rig.update_tag()
        bpy.context.view_layer.update()
        for obj, group, ids, positions, normals in affected:
            mesh = obj.evaluated_get(graph).data
            dp = (surface(mesh, "co")[ids] - positions) / (end - default)
            dn = (surface(mesh, "normal")[ids] - normals) / (end - default)
            delta = np.rint(dp * 10000)
            tilt = np.clip(np.rint(dn * 63), -127, 127)
            hit = np.flatnonzero(np.any((delta != 0) | (tilt != 0), axis=1))
            if len(hit):
                group["shapes"][key] = [encode(hit, "<u2"), encode(delta[hit], "<i2"), encode(tilt[hit], "i1")]
        rig[key] = default
        rig.update_tag()
    if not style:
        bpy.context.view_layer.update()
        portrait["bake_portrait"](hero, rig, body, unit)


for sex in ("male", "female"):
    with gzip.open(kit / "runtime" / (sex + ".zen")) as stream:
        actor = json.load(stream)
    actor["limits"] = {}
    capture(actor, scenes / (sex + ".blend"))
    for code, cut in cuts.items():
        if cut != actor["cut"]:
            capture(actor, scenes / (sex + code + ".blend"), code)
    actor["eyes"] = "bluegreen" if sex == "female" else "lightblue"
    with gzip.open(scenes / (sex + ".zen"), "wt", compresslevel=2) as stream:
        json.dump(actor, stream, separators=(",", ":"))
