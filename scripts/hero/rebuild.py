"""
Sculpts, bakes and packs the heroes: src/people/hero/{male,female}.js. The athletes wear their gear on the same bodies. See docs/people.md (Heroes: how they are made).

    pip install -r scripts/hero/requirements.txt
    python scripts/hero/rebuild.py                       # everything
    python scripts/hero/rebuild.py male --parts gear     # one part again, the rest as last baked
    python scripts/hero/rebuild.py --source DIR          # on a new export from Blender (scripts/hero/source)
"""
import argparse
import os
import pickle
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
from pathlib import Path
from threading import Lock

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FIGURES = ("male", "female")
PARTS = ("suit", "boots", "gear", "cape", "skin", "hair")
BY = "scripts/hero/rebuild.py"


def make(figure, part, source):
    """One part of one figure, baked: what `pack` puts together."""
    from figure import Figure
    fig = Figure(figure, source)
    if part == "suit":
        import suit
        return suit.build(fig)
    if part == "skin":
        import skin
        return skin.bake(fig)
    if part == "hair":
        import hair
        return hair.bake(fig, [Figure(s, source) for s in FIGURES])
    import boots
    import cape
    import studio
    import suit
    import trappings
    from module import Mesh, halves, joined
    body = suit.cage(fig)[0]
    neck = fig.mesh("body / Skin")
    studio.fresh()
    feet, top = boots.pieces(fig, body)
    shaft = joined([Mesh(p.P, halves(p.Q)) for p in feet[:2]])
    if part == "boots":
        return trappings.bake(fig, feet, boots.held(fig, body), [body], trappings.finish, 1024)
    gear = trappings.pieces(fig, body, neck, [shaft], top)
    if part == "gear":
        return trappings.bake(fig, gear, body, [body, neck, shaft], trappings.finish, 1024)
    worn = joined([Mesh(p.P, halves(p.Q)) for p in gear if p.slot in ("collar", "belt")])
    worn = joined([worn, Mesh(worn.P * [-1, 1, 1], worn.F[:, ::-1])])
    over = joined([Mesh(body.P, body.F), worn])
    return trappings.bake(fig, cape.pieces(fig, over), body, [body, neck], cape.finish, 1536)


def pack(figure, source, work):
    """All of it in the modules the engine loads."""
    import numpy as np
    from figure import Figure
    from module import Mesh, pack64, strongest, unpack64, write
    from skin import under
    fig = Figure(figure, source)
    done = {part: pickle.loads((work / f"{figure}-{part}.pkl").read_bytes()) for part in PARTS}
    data = fig.data
    old = data["groups"]
    skin = done["skin"]
    color = lambda swatch: data["swatches"][swatch]
    look = {"roughness": 1, "metalness": 1}

    def group(name, mesh, slot, atlas, swatch=None):
        return {"name": name, "material": name.split(" / ")[1], "swatch": swatch, "color": color(swatch) if swatch else "ffffff", "map": None, "atlas": atlas, "slot": slot, **look, **mesh.pack()}
    suit_mesh, patterns = done["suit"]
    groups = [group("body / Suit", suit_mesh, "body", "suit")]
    for g in old:
        if g["name"].startswith("body") and not g["name"].split("/")[1].strip().startswith(("Suit", "Boot")):
            if g["swatch"] == "Skin":
                g["under"] = under(Mesh.of(g), suit_mesh)
            groups.append(g)
    for g in old:
        bones, weights = strongest(*(np.frombuffer(unpack64(g[k]), "u1").reshape(-1, 4) for k in ("bones", "weights")))
        g["bones"], g["weights"] = pack64(bones.tobytes()), pack64(weights.tobytes())
    (feet, feet_art), (gear, gear_art), (cape, cape_art) = done["boots"], done["gear"], done["cape"]
    groups.append(group("body / Boots", feet[None, False], "body", "boots"))
    for (slot, stone), mesh in gear.items():
        if slot == "belt":                                                             # stiff: it goes with the hips, whatever the waist does
            mesh.bones, mesh.weights = np.full_like(mesh.bones, fig.bone["hips"]), np.tile([1.0, 0, 0, 0], (len(mesh.P), 1))
        groups.append(group(f"{slot} / Radiance", mesh, slot, "gear", "Core") if stone else group(f"{slot} / Armor", mesh, slot, "gear"))
    groups.append(group("cape / Mantle", cape["cape", False], "cape", "cape"))
    groups += [g for g in old if g["name"].startswith("hair")]
    for g in groups:
        if g["name"].startswith(("body   /   Skin", "body / Skin")):
            g.update(look, metalness=0)
    worn = {g["map"] for g in groups if g["map"]}
    textures = {k: v for k, v in data["textures"].items() if k in worn or k.endswith("_eye.png")}
    textures |= {skin["map"]: skin["albedo"], "skin-normal": skin["normal"], "skin-orm": skin["orm"], "eyes-orm": skin["eyes"]} | done["hair"]
    metals = ["Leather", "Panels", "Alloy", "Core"]
    data.update(
        name="Captain Claude" if figure == "male" else "Lovelace", portrait={"Blink": 0.1}, groups=groups, textures=textures,
        atlases={
            "suit": {"swatches": ["Suit", "Panels", "Leather", "Alloy"], "patterns": patterns},
            "boots": {"swatches": metals, "patterns": {"classic": feet_art}},
            "gear": {"swatches": metals, "patterns": {"classic": gear_art}},
            "cape": {"swatches": ["Cape", "Alloy", "Panels"], "patterns": {"classic": cape_art}},
        })
    data.pop("suit", None)
    print(figure, "hero", write(ROOT / f"src/people/hero/{figure}.js", data, BY) // 1024, "KB")


def main():
    ask = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ask.add_argument("figures", nargs="*", default=FIGURES)
    ask.add_argument("--parts", default=",".join(PARTS), help="which to bake again")
    ask.add_argument("--source", help="a folder with the {male,female}.js that scripts/hero/source/pack.py wrote")
    ask.add_argument("--work", default=HERE / ".work", type=Path, help="where the parts are kept between runs")
    ask.add_argument("--jobs", type=int, default=2, help="how many to bake at once")
    ask.add_argument("--one", action="store_true", help=argparse.SUPPRESS)
    of = ask.parse_args()
    of.work.mkdir(parents=True, exist_ok=True)
    parts = [p for p in of.parts.split(",") if p]
    if of.one:
        start = time.time()
        (of.work / f"{of.figures[0]}-{parts[0]}.pkl").write_bytes(pickle.dumps(make(of.figures[0], parts[0], of.source)))
        print(f"{of.figures[0]} {parts[0]}: {time.time() - start:.0f} s", flush=True)
        return
    threads = max(1, (os.cpu_count() or 2) // of.jobs)

    # Blender keeps one scene to a process: each part has its own. (A suit takes 8 GB: one of them at a time.)
    heavy = Lock()

    def run(job):
        figure, part = job
        command = [sys.executable, __file__, figure, "--parts", part, "--one", "--work", of.work, *(["--source", of.source] if of.source else [])]
        with heavy if part == "suit" else nullcontext():
            out = subprocess.run(command, env={**os.environ, "HERO_THREADS": str(threads)}, capture_output=True, text=True)
        if out.returncode:
            raise RuntimeError(f"{figure} {part} failed:\n{out.stderr[-3000:]}")
        print(out.stdout.strip().splitlines()[-1], flush=True)
    with ThreadPoolExecutor(of.jobs) as pool:
        list(pool.map(run, [(figure, part) for part in reversed(parts) for figure in of.figures]))
    for figure in of.figures:
        pack(figure, of.source, of.work)


if __name__ == "__main__":
    main()
