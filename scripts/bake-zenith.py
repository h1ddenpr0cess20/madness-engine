#!/usr/bin/env python3
"""Pack the two Blender exports from Zenith-Source into lazy ES modules.

    pip install numpy pillow
    node scripts/zenith/sample-actions.mjs SCENES
    python3 scripts/bake-zenith.py SCENES

Run zenith-morphs.py first to fit hair and capture shape keys. Each .zen contains
the rest mesh, rig, skin weights, material swatches, baked textures and
32 clips sampled at 30 fps. See docs/people.md for the source credits.
"""
import base64
import gzip
import io
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

DEST = Path(__file__).resolve().parents[1] / "src/people/zenith"


def encode(data):
    return base64.b64encode(data).decode("ascii")


def webp(png, portrait):
    with Image.open(io.BytesIO(base64.b64decode(png))) as image:
        if not portrait:
            image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        stream = io.BytesIO()
        image.save(stream, "WEBP", quality=95 if portrait else 91, method=5 if portrait else 6)
        return encode(stream.getvalue())


def suit(female):
    """Index the four swatches in the Blender Tailor UVs, bottom row first."""
    width, height = 768, 1536
    x = 80 * np.arange(width) / width
    z = 203 * (1 + np.arange(height)[:, None]) / height
    wing = z - np.minimum((136.8 if female else 138.1) + x * .615, 174 - .92 * x)
    side = x - (7.1 if female else 9.3) - .24 * abs(z - 117.4)
    cut = x - 19.4 - .112 * (77 - z) - (0 if female else 2.2)
    shin = z - .85 * abs(x - (17.5 if female else 17.2))
    leg = (z < 103) & (cut > -5.7)
    cloth, panels, leather, alloy = range(4)
    mask = np.zeros((height, width), dtype=np.uint8)
    mask[leg | (shin < 43) | ((z > 104) & (side > 0))] = leather
    mask[(wing > 0) | (leg & (cut > -3.56)) | ((x > (24 if female else 28)) & (wing > -6))] = panels
    mask[(abs(wing - 5.23) < 1.47) & (x > 6.2)] = cloth
    mask[(abs(wing - .2) < 1.21) | (abs(wing + 2.06) < .23)
         | ((z < 104) & (abs(cut + 5.53) < .29)) | (abs(shin - 42) < .77)
         | (abs(shin - 39.77) < .23) | ((abs(side - .24) < .27) & (z > 104) & (wing < -2))] = alloy
    mask[:, x > (44 if female else 48)] = leather
    # Keep the gloves and boots across cuts. Move the panel seams in the same
    # rest UVs so each design can be recolored without another material.
    patterns = {"zenith": encode(mask)}
    torso = (z > 103) & (z < 174) & (x < (44 if female else 48))
    for name, seam in (("racer", x - 6 - .08 * (z - 103)),
                       ("nova", z - 133 - 1.15 * x),
                       ("eclipse", np.hypot(x, z - 151) - 19)):
        design = mask.copy()
        design[torso] = cloth
        design[torso & (seam > 0)] = panels
        design[torso & ((abs(seam) < .85) | (abs(seam + 2.1) < .28))] = alloy
        design[torso & (side > 3) & (z < 136)] = leather
        patterns[name] = encode(design)
    return dict(width=width, height=height, patterns=patterns)


def morphs(pieces):
    """Shift sparse vertex references as we combine the draw batches."""
    shapes = {}
    start = 0
    for part in pieces:
        for name, (ids, positions, normals) in part.get("shapes", {}).items():
            target = shapes.setdefault(name, [[], [], []])
            target[0].append((np.frombuffer(base64.b64decode(ids), "<u2") + start).astype("<u2").tobytes())
            target[1].append(base64.b64decode(positions))
            target[2].append(base64.b64decode(normals))
        start += len(base64.b64decode(part["p"])) // 6
    return {k: [encode(b"".join(values)) for values in fields] for k, fields in shapes.items()}


def fit_mantle(parts):
    """Leave clearance over the broader shoulders when chest and clavicles rotate."""
    for part in parts:
        if not part["name"].startswith("Mantle"):
            continue
        points = np.frombuffer(base64.b64decode(part["p"]), "<i2").reshape(-1, 3).copy()
        # Coordinates are in tenths of a millimeter, facing +z. Feather the
        # additional clearance away on the back side where the cape drops.
        if "pin fold" in part["name"]:
            y, z = points[:, 1], points[:, 2]
            y += np.rint(165 * np.clip((y - 15500) / 730, 0, 1)).astype("<i2")
            z += np.rint(115 * np.clip(z / 680, 0, 1)).astype("<i2")
        elif "clasp" in part["name"]:
            points[:, 2] += 90
        part["p"] = encode(points)


def batches(parts):
    """Share one draw per material, keeping the optional accessories separate."""
    groups = {}
    for part in parts:
        label = part["name"].split()[0].split(".")[0]
        slot = {"Mantle": "cape", "Crest": "crest", "Hair": "hair", "Belt": "belt",
                "Bracer": "bracers", "Gorget": "collar", "Boot": "cuffs"}.get(label, "body")
        groups.setdefault((slot, part["material"]), []).append(part)

    for (slot, material), pieces in groups.items():
        merged = dict(pieces[0], slot=slot, name=f"{slot} / {material}")
        count, indices = 0, []
        for piece in pieces:
            idx = np.frombuffer(base64.b64decode(piece["index"]), dtype="<u2")
            indices.append(idx + count)
            count += len(base64.b64decode(piece["p"])) // 6
            if count > 65535:
                raise ValueError(f"{material} exceeds the 16-bit vertex limit")
        merged["index"] = encode(np.concatenate(indices).astype("<u2"))
        for key in ("p", "n", "uv", "bones", "weights"):
            merged[key] = encode(b"".join(base64.b64decode(p[key]) for p in pieces))
        merged["shapes"] = morphs(pieces)
        yield merged


def bake(path):
    with gzip.open(path) as stream:
        hero = json.load(stream)
    with gzip.open(path.with_name(path.stem + "-actions.json.gz")) as stream:
        motion = json.load(stream)
    assert motion["bones"] == [bone[0] for bone in hero["rig"] if bone[0] != "Mantle"]
    assert motion["standard"].keys() == hero["clips"].keys()
    hero["clips"] = motion["standard"]
    assert len(hero["limits"]) == 20 and len([p for p in hero["groups"] if "cut" in p]) == 4
    if hero["sex"] == "male":
        fit_mantle(hero["groups"])
    hero["groups"] = list(batches(hero["groups"]))
    skin = next(p["map"] for p in hero["groups"] if p["swatch"] == "Skin")
    hero["textures"] = {key: webp(data, key in (skin, "pores.png", "gleam.png") or key.endswith("_eye.png"))
                        for key, data in hero["textures"].items()}
    hero["suit"] = suit(hero["sex"] == "female")
    raw = json.dumps(hero, separators=(",", ":")).encode()
    data = encode(gzip.compress(raw, compresslevel=6, mtime=0))
    target = DEST / (hero["name"].lower() + ".js")
    target.write_text("// Generated by scripts/bake-zenith.py from the Blender skin. See docs/people.md.\n"
                      f"export default '{data}';\n")
    print(target.name, len(hero["groups"]), "draws,", len(data), "bytes")


if __name__ == "__main__":
    DEST.mkdir(exist_ok=True)
    for figure in ("male", "female"):
        bake(Path(sys.argv[1]) / (figure + ".zen"))
