"""
The skin: one atlas for the head, the arms, and whatever else a wardrobe bares. The relief a photograph only hints at is
worked back out of it (creases, the lines of the lips), with the pores over it; and the eyes are set in the shade of their lids.
"""
import io

import numpy as np
import bpy  # noqa: F401 (mathutils comes with it)
from mathutils.bvhtree import BVHTree
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import binary_dilation, gaussian_filter, map_coordinates, zoom

import studio
from figure import bare_arms
from maps import Texels, bell, noise, picture, smooth
from module import Mesh, halves, joined, normals, pack64, quads, unit, unpack64
from suit import block, soften

SKIN, PORES = r"body / Skin", "pores.png"


def image(data, size=None, mode="RGB"):
    """A texture of the source, 0 to 1, v = 0 in the first row."""
    im = Image.open(io.BytesIO(unpack64(data))).convert(mode)
    if size and im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im, np.float32)[::-1] / 255


def bake(fig, size=1536):
    head, arms = fig.mesh(SKIN), bare_arms(fig.sex)
    key = fig.group(SKIN)["map"]
    full = 2 * size
    photo, pores = image(fig.data["textures"][key], full), image(fig.data["textures"][PORES], full, "L")
    there = image(fig.data["textures"][key], full, "L") > 0.02
    lum = photo @ np.array([0.3, 0.6, 0.1], np.float32)
    # Only what is skin counts toward its surroundings, so that no edge is taken for a crease.
    weigh = lambda a, s: gaussian_filter(a * there, s) / np.maximum(gaussian_filter(there.astype(np.float32), s), 1e-3)
    fold = np.clip((weigh(lum, 2.0) - weigh(lum, 14)) / 0.10, -1, 1) * there
    line = np.clip((lum - weigh(lum, 2.5)) / 0.05, -1, 1) * there
    grain = np.clip((pores - weigh(pores, 5)) / 0.25, -1, 1) * there
    px = 1000 / (3600 * full / 3072)                                                   # mm to a texel, near enough everywhere

    studio.fresh()
    both = joined([head, arms]).settled()
    fine, coarse = Texels(both, full), Texels(both, size)
    read = lambda a, uv: map_coordinates(a, [uv[:, 1] * full - 0.5, uv[:, 0] * full - 0.5], order=1, mode="nearest")
    HP, HQ, (Huv,) = studio.subdivide(head.P, quads(head.F), 2, (head.uv,))
    HN = normals(HP, halves(HQ))
    high = studio.model("head", HP + HN * (0.22e-3 * read(fold, Huv))[:, None], HQ)
    limbs = studio.model("arms", arms.P, arms.F)
    eyes = fig.mesh("body / Iris")
    globes = studio.model("eyes", eyes.P, eyes.F)
    owner = np.r_[np.zeros(len(head.F)), np.ones(len(arms.F))]
    n = np.dstack([np.zeros((full, full)), np.zeros((full, full)), np.ones((full, full))]).astype(np.float32)
    ao = np.ones((size, size), np.float32)
    here = np.full((full, full), -1.0)
    here[fine.on] = owner[fine.f]
    herec = np.full((size, size), -1.0)
    herec[coarse.on] = owner[coarse.f]
    for i, (mesh, ob) in enumerate(((head, high), (arms, limbs))):
        target = studio.low_of(mesh.settled())
        n[here == i] = studio.bake(target, ob, full, "NORMAL", reach=0.003)[here == i]
        ao[herec == i] = studio.bake(target, ob, size, "AO", reach=0.003, samples=48, distance=0.05)[..., 0][herec == i]
        studio.bpy.data.objects.remove(target)
    shade = np.where(coarse.on, soften(ao, coarse), 1)
    shade = np.where(herec == 1, 1, shade)                                             # (what an arm lies against changes with every pose)

    P = fine.at(both.P) * 1000
    N = fine.at(both.N)
    # Where two skins nearly touch (lip on lip, an ear on the head) a ray can find the other one, and its normal with it. The
    # relief is a fifth of a millimeter: nothing of it turns the skin this far, so there it is as it was sculpted.
    own = smooth(0.80, 0.90, np.sum(unit(n[fine.on]) * unit(N), axis=1))[:, None]
    n[fine.on] = unit(unit(n[fine.on]) * own + unit(N) * (1 - own))
    face = (here[fine.on] == 0)
    # The lips: where he is red, about the mouth.
    red = photo[..., 0] - 0.55 * (photo[..., 1] + photo[..., 2])
    red = red - weigh(red, 90)
    mouth = (fig.joint["lipUpper"] + fig.joint["lipLower"]) / 2 * 1000
    near = smooth(38, 24, np.linalg.norm((P - mouth) * [1, 1.6, 0.6], axis=1))
    lips = face * near * smooth(0.02, 0.07, gaussian_filter(red, 3)[fine.on])
    crinkle = noise(np.stack([P[:, 0] / 0.75, P[:, 1] / 7, P[:, 2] / 3], 1), 1.0, 5, 2)
    # Fine crossed lines all over, and pores: widest on the nose and the cheeks beside it.
    nose = bell(np.linalg.norm((P - mouth - [0, 42, 0]) * [1, 0.8, 0.5], axis=1), 42) * face
    h = 0.05 * line[fine.on] * (1 - lips) + (0.028 + 0.03 * nose) * grain[fine.on] * (1 - 0.7 * lips) + 0.075 * lips * -np.abs(crinkle) * 2
    h += 0.012 * noise(P, 0.55, 8, 2)
    nrm = unit(unit(n[fine.on]) - fine.gradient(h / 1000))
    flat = np.dstack([np.gradient(-(0.05 * line + 0.028 * grain), axis=1) / px, np.gradient(-(0.05 * line + 0.028 * grain), axis=0) / px, np.ones_like(line)])
    out = unit(np.where(there[..., None], flat, [0, 0, 1.0]))
    # Past the edge of what was baked its own values are carried a little way, for the mips.
    spread = fine.spread(fine.tangent(nrm))
    margin = binary_dilation(fine.on, iterations=6)
    out[margin] = spread[margin]

    T = bell((P[:, 0]) / 1.0, 26) * smooth(0.3, 0.8, N[:, 2]) * (P[:, 1] > mouth[1] + 12) * face
    rough = np.full(len(P), 0.50) + 0.05 * noise(P, 16, 9, 3) - 0.08 * T - 0.05 * nose - 0.15 * lips - 0.10 * grain[fine.on] * 0.6
    R = 0.50 - 0.06 * grain
    R[margin] = fine.spread(rough)[margin]
    hollow = block(fold)
    ao = shade * (1 + 0.12 * np.minimum(hollow, 0))
    # The photograph, sharpened by what was found in it: darker in the pores and the creases, and a little uneven.
    big = image(fig.data["textures"][key])
    up = lambda a: zoom(a, big.shape[0] / full, order=1) if big.shape[0] != full else a
    mottle = np.zeros((full, full), np.float32)
    mottle[fine.on] = noise(P, 5.5, 12, 3)
    tint = 1 + (0.035 * up(grain) + 0.10 * up(line) + 0.04 * up(fold))[..., None] + up(mottle)[..., None] * np.array([0.012, 0.03, 0.028])
    return {
        "map": key, "albedo": picture(np.clip(big * tint, 0, 1), 74),
        "normal": picture(out * 0.5 + 0.5, 70),
        "orm": picture(np.dstack([np.clip(ao, 0, 1), block(R), np.zeros_like(ao)]), 66),
        "eyes": sockets(fig, eyes, globes, high),
    }


def neckline(suit):
    """The edges of the suit's neck, a pair of vertices each."""
    e = np.sort(np.concatenate([suit.F[:, [0, 1]], suit.F[:, [1, 2]], suit.F[:, [2, 0]]]), 1)
    # (Edges are told by where they are: along its UV seams the suit's vertices are double.)
    _, same = np.unique(np.rint(suit.P * 1e4), axis=0, return_inverse=True)
    _, first, count = np.unique(np.sort(same.ravel()[e], 1), axis=0, return_index=True, return_counts=True)
    e = e[first[count == 1]]
    return e[suit.P[e[:, 0], 1] > suit.P[:, 1].max() - 0.12]                           # not its ankles


def under(skin, suit):
    """The skin's faces, less those a suit covers: packed, for when it is worn."""
    A, B = (suit.P[i] for i in neckline(suit).T)
    rim = cKDTree((A[:, None] + (B - A)[:, None] * np.linspace(0, 1, 9)[:, None]).reshape(-1, 3))
    tree = BVHTree.FromPolygons(suit.P.tolist(), suit.F.tolist())
    # How far in from the neck's edge the suit over each point of it is.
    far = np.full(len(skin.P), -1.0)
    for i, p in enumerate(skin.P):
        q, _, _, d = tree.find_nearest(p.tolist(), 0.025)
        if q is not None:
            far[i] = rim.query(np.array(q))[0]
    far = far[skin.F]
    return pack64(skin.F[~((far.min(1) > 0.001) | (far.max(1) > 0.006))].astype("<u2").tobytes())


def sockets(fig, eyes, globes, head, size=256):
    """How much light gets in under the lids and the lashes. (Both eyes are on one picture: the mean of the two.)"""
    lashes = fig.mesh("body / Brows")
    studio.model("lashes", lashes.P, lashes.F)
    total, count = np.zeros((size, size)), np.zeros((size, size))
    for side in (1, -1):
        F = eyes.F[(eyes.P[eyes.F, 0].mean(1) * side) > 0]
        one = Mesh(eyes.P, F, eyes.N, eyes.uv)
        t = Texels(one, size)
        target = studio.low_of(one)
        got = studio.bake(target, globes, size, "AO", reach=0.0015, samples=64, distance=0.03)[..., 0]
        studio.bpy.data.objects.remove(target)
        got = np.clip(gaussian_filter(got[t.near[0], t.near[1]], 1.5), 0, 1)
        total += np.where(t.on, got, 0)
        count += t.on
    ao = np.where(count > 0, total / np.maximum(count, 1), 1)
    # The iris is behind the cornea, which is clear, and took it for a wall: it is as light as the white to its left and right.
    middle = [w.mean() for w in np.nonzero(count)]
    wide = 0.2 * size
    for r in range(int(middle[0] - wide), int(middle[0] + wide) + 1):
        half = np.sqrt(max(wide ** 2 - (r - middle[0]) ** 2, 0))
        a, b = int(middle[1] - half), int(middle[1] + half)
        ao[r, a:b + 1] = np.linspace(ao[r, a], ao[r, b], b - a + 1)
    ao = gaussian_filter(ao, 1) ** 0.7                                                 # (what shades an eye is skin, and bright: light comes off it)
    return picture(np.dstack([ao, np.ones_like(ao), np.zeros_like(ao)]), 70)
