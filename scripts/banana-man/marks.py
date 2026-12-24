"""
The drawing taken apart: its ink as lines and blots, its spots, wrinkles and whites of the eyes as patches of color, and
the plain color under them all. Everything is in the pixels of drawing.png, which is four times the original's size.
"""
import numpy as np
import shapely
from scipy.interpolate import splev, splprep
from scipy.ndimage import (binary_dilation, distance_transform_edt, gaussian_filter, label, median_filter,
                           zoom)
from skimage.measure import find_contours, regionprops

INK = .32, .28      # Darker than these is ink: on him, and in his hair.


def lightness(a):
    return a @ (.30, .59, .11)


def patched(a, good):
    """The image with everything not `good` taken from the nearest that is."""
    near = distance_transform_edt(~good, return_distances=False, return_indices=True)
    return a[near[0], near[1]]


def path(c):
    """A closed run of points as a smooth curve through them, to a small part of a pixel."""
    c = c[:-1]
    if len(c) < 9:
        return c
    along = np.linalg.norm(np.diff(c, axis=0, append=c[:1]), axis=1).sum()
    curve, _ = splprep(np.concatenate([c, c[:1]]).T, s=len(c) * .012, per=True)
    return np.stack(splev(np.linspace(0, 1, max(12, int(along / .8)), endpoint=False), curve), -1)


TILE = 9            # A mark is cut into pieces of about this size, for a fill is flat and he is not.


def pieces(tone, mask):
    """
    A mark's edges, traced where `tone` crosses 0 between one pixel and the next: `mask` only says which mark it is. Its
    own edge if it is small, and if not those of the pieces it is cut into.
    """
    mine = binary_dilation(np.pad(mask, 3))
    level = np.where(mine, tone, np.minimum(tone, -.02))
    out = []
    for c in find_contours(level, 0):
        if len(c) > 4 and (c[0] == c[-1]).all():
            shape = shapely.Polygon(path(c[:, ::-1] - 3)).buffer(0)
            if shape.area > 2.5:
                out.append(shape)
    if not out:
        return []
    out.sort(key=lambda c: -c.area)
    whole = out[0]
    for hole in out[1:]:
        whole = whole.symmetric_difference(hole)
    h, w = mask.shape
    if max(h, w) <= TILE * 1.3 and whole.geom_type == 'Polygon' and not whole.interiors:
        cut = [whole]
    else:       # (Each a little over the next, so that no light shows between.)
        cut = [whole.intersection(shapely.box(x - .4, y - .4, x + TILE + .4, y + TILE + .4))
               for y in np.arange(-4, h + 4, TILE) for x in np.arange(-4, w + 4, TILE)]
    out = []
    for c in cut:
        for g in getattr(c, 'geoms', [c]):
            if g.geom_type == 'Polygon' and g.area > .6:
                out.append(shapely.get_coordinates(shapely.segmentize(g.exterior.simplify(.03), 3))[:-1])
    return out


def taken_apart(art, part, of_its_own, hair, stem, soft_edges=()):
    """
    `art`, the drawing (0 to 1), and `part`, which form is seen at each of its pixels (-1 for none). Gives the plain
    color for each form, {part: image}, taken only from what is `of_its_own` color, {part: (art) -> mask}; the ink's marks;
    the patches of other color; and all his lines with those round him. A mark is ([the edges of its pieces], color, level).
    """
    size = len(art)
    light = lightness(art)
    ink = light < np.where(np.isin(part, hair), INK[1], INK[0])
    # The lines round the forms are left out: Line Art draws those.
    seam = np.zeros_like(ink)
    for a, b in ((part[1:], part[:-1]), (part[:, 1:], part[:, :-1])):
        change = a != b
        for i, j in soft_edges:
            change &= ~(((a == i) & (b == j)) | ((a == j) & (b == i)))
        if a.shape[1] == size:
            seam[1:] |= change
        else:
            seam[:, 1:] |= change
    off = distance_transform_edt(~seam)
    band = off < 16
    thick = binary_dilation(ink, iterations=2)
    under, patches, fits = {}, [], np.ones_like(ink)
    base = np.zeros_like(art)
    for k in np.unique(part[part >= 0]):
        mine = part == k
        own = of_its_own[k](art) if k in of_its_own else True
        fits[mine] = (np.zeros_like(ink) | own)[mine]
        good = mine & ~thick & (off > 9) & own
        if good.sum() < 200:
            good = mine & ~thick & own
        if good.sum() < 50:
            continue
        # (Only round where it is: a form is a small part of the drawing.)
        ys, xs = np.nonzero(mine)
        box = tuple(slice(max(0, q.min() // 4 * 4 - 40), min(size, q.max() // 4 * 4 + 44)) for q in (ys, xs))
        full = patched(art[box], good[box])
        small = median_filter(full[2::4, 2::4], size=(17, 17, 1) if k in hair else (9, 9, 1))
        small = gaussian_filter(small, (1.2, 1.2, 0))
        under[k] = np.zeros_like(art)
        under[k][box] = np.clip(zoom(small, (4, 4, 1), order=1), 0, 1)
        base[mine] = under[k][mine]
    rest = light - lightness(base)
    clear = (part >= 0) & ~binary_dilation(ink, iterations=1) & (off > 9) & fits
    around = lambda field, box: np.pad(field, 3, mode='edge')[box[0]:box[2] + 6, box[1]:box[3] + 6]
    light, rest = gaussian_filter(light, .5), np.where(np.isin(part, hair), gaussian_filter(rest, 2), gaussian_filter(rest, .9))
    faint = np.where(np.isin(part, hair), -.045, -.03)
    for level, tone in enumerate((faint - rest, -.11 - rest, rest - .05)):
        mask = tone > 0
        # (The lights are the whites of his eyes and the like; his hair's are only the edges of its lines.)
        names, _ = label(mask & clear & ((level < 2) | ~np.isin(part, hair)))
        for r in regionprops(names):
            y0, x0, y1, x1 = r.bbox
            if r.area >= (60 if part[y0:y1, x0:x1][r.image][0] in hair else 7) and max(y1 - y0, x1 - x0) < 260 and (edges := pieces(around(tone, r.bbox), r.image)):
                patches.append(([e + (x0, y0) for e in edges], art[y0:y1, x0:x1][r.image].mean(0), level))
    blots = []
    dark = np.where(np.isin(part, hair), INK[1], INK[0]) - light
    names, _ = label((dark > 0) & ~band & (part >= 0), np.ones((3, 3)))
    for r in regionprops(names):
        y0, x0, y1, x1 = r.bbox
        long, near = max(y1 - y0, x1 - x0), off[y0:y1, x0:x1][r.image]
        if r.area < 5 or (long < 40 and near.min() < 17 and near.max() < 23):
            continue
        round_it = (slice(max(0, y0 - 6), y1 + 6), slice(max(0, x0 - 6), x1 + 6))
        if fits[round_it][~thick[round_it]].mean() < .75:       # It lies in some neighbor's color, and is its.
            continue
        if edges := pieces(around(dark, r.bbox), r.image):
            blots.append(([e + (x0, y0) for e in edges], np.percentile(art[y0:y1, x0:x1][r.image], 35, axis=0), 3))
    # And every line of him, those round his forms with the rest, as they are from this one viewpoint.
    whole = []
    dark = np.where(part == hair[1], .24, np.where(np.isin(part, hair), INK[1] + .03 * (off < 9), .36))
    dark = np.where(part == stem, .20, dark) - light
    names, _ = label((dark > 0) & (distance_transform_edt(part < 0) < 16), np.ones((3, 3)))
    for r in regionprops(names):
        y0, x0, y1, x1 = r.bbox
        if r.area >= 60 and (edges := pieces(around(dark, r.bbox), r.image)):
            whole.append(([e + (x0, y0) for e in edges], (.115, .070, .025), 3))
    return under, blots, patches, whole
