"""The figure being worked on: its measures, and the surfaces the source has for it."""
from pathlib import Path
import re
import subprocess

import numpy as np
from scipy.spatial import cKDTree

from module import Mesh, normals, quads, read, unit

ROOT = Path(__file__).resolve().parents[2]
# The Blender export this pipeline sculpts on, unless given a newer one: modules kept in the repository's history, by blob.
SOURCE = {"male": "047f85b9e4c3de6fccec966a80ff8866139452b6", "female": "03717c76f64b3da818099fbda0e975c88358c758"}
FIGURES = ("male", "female")


class Figure:
    def __init__(self, sex, source=None):
        self.sex, self.female = sex, sex == "female"
        self.data = load(sex, source)
        self.unit = self.data["height"] / 190          # a centimeter on a figure 190 tall: what the suit was cut in
        self.bone = {b[0]: i for i, b in enumerate(self.data["rig"])}
        self.joint = {b[0]: np.array(b[2]) for b in self.data["rig"]}

    def group(self, pattern):
        return next(g for g in self.data["groups"] if re.match(pattern, re.sub(r"\s+", " ", g["name"])))

    def mesh(self, pattern):
        return Mesh.of(self.group(pattern))

    def share(self, mesh, pattern):
        """How much each vertex hangs on the bones that match."""
        ids = [i for n, i in self.bone.items() if re.match(pattern, n)]
        return (np.isin(mesh.bones, ids) * mesh.weights).sum(1)


def load(sex, source=None):
    """The Blender export's data: from a folder scripts/hero/source/pack.py wrote to, or out of the repository's history."""
    if source:
        return read((Path(source) / f"{sex}.js").read_text())
    return read(subprocess.run(["git", "-C", ROOT, "cat-file", "blob", SOURCE[sex]], check=True, capture_output=True, text=True).stdout)


def bare_arms(sex):
    """The arms and hands the athletes bare, on the same skin as the face."""
    return Mesh.of(read((ROOT / f"src/people/athlete/{sex}.js").read_text())["arms"])


def borrow(P, N, mesh, k=6, keys=None):
    """What a new surface near `mesh` hangs on and how it is reshaped: that of the points of it nearest, the nearer the more."""
    d, i = cKDTree(mesh.P).query(P, k=k)
    w = 1 / np.maximum(d, 1e-4) ** 2
    w /= w.sum(1, keepdims=True)
    count = mesh.bones.max() + 1
    dense = np.zeros((len(P), count))
    for a in range(k):
        for b in range(4):
            np.add.at(dense, (np.arange(len(P)), mesh.bones[i[:, a], b]), w[:, a] * mesh.weights[i[:, a], b])
    bones = np.argsort(-dense, 1)[:, :4]
    weights = np.take_along_axis(dense, bones, 1)
    weights /= weights.sum(1, keepdims=True)
    shapes = {}
    for name, (dp, dn) in mesh.shapes.items():
        if keys is None or name in keys:
            p, n = np.einsum("ij,ijk->ik", w, dp[i]), np.einsum("ij,ijk->ik", w, dn[i])
            if np.abs(p).max() > 1e-4:
                shapes[name] = (p, n)
    return bones, weights, shapes
