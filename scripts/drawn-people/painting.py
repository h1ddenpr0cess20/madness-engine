"""
Takes a watercolor apart: how much of the paper's light each of its pixels lets through, what of it is painted, and the lines in it.

    python painting.py <painting> <out.npz>      (needs scikit-image, scipy and Pillow)

`through` (height x width x 3, 1 where the paper is bare), `edge` (the outline of his head and beard as painted), `eyes` and `pen`
(paths down their middles, [x, y, half width]). All in the painting's own pixels.
"""
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import binary_closing, binary_dilation, binary_fill_holes, binary_opening, distance_transform_edt, gaussian_filter, gaussian_filter1d
from skimage.measure import find_contours, label, regionprops
from skimage.restoration import inpaint_biharmonic

PEN = {'crown': (138, 52), 'ear': (83, 212), 'cheek': (309, 228), 'collar': (64, 372)}      # A pixel in the middle of each pen mark.
EYES = {'R': (186, 130), 'L': (286, 153)}
NECK = ((60, 345), (100, 318), (126, 304), (150, 330), (175, 347), (205, 362), (232, 370), (236, 400), (60, 400))


def middle(blob, count=32):
    """The path down the middle of a long blob, and half its width along that."""
    y, x = np.nonzero(blob)
    p = np.stack([x, y], 1).astype(float)
    c = p.mean(0)
    way = np.linalg.svd(p - c, full_matrices=False)[2][0]
    way = way if way @ (1, .3) > 0 else -way
    along, side = (p - c) @ way, (p - c) @ np.array((-way[1], way[0]))
    at = np.linspace(along.min(), along.max(), count)
    mid, wide = np.zeros(count), np.zeros(count)
    for i, t in enumerate(at):
        s = side[np.abs(along - t) < max((at[1] - at[0]) * .9, 1.0)]
        mid[i], wide[i] = (s.max() + s.min()) / 2, (s.max() - s.min() + 1) / 2
    mid, wide = gaussian_filter1d(mid, .7), np.maximum(gaussian_filter1d(wide, .5) - .35, .4)
    wide[[0, -1]] *= .45
    return np.stack([*(c + at[:, None] * way + mid[:, None] * np.array((-way[1], way[0]))).T + .5, wide], 1)


def main(path, out):
    seen = np.array(Image.open(path).convert('RGB')).astype(float) / 255
    light = np.where(seen <= .04045, seen / 12.92, ((seen + .055) / 1.055) ** 2.4)
    H, W = seen.shape[:2]
    warm, lum = seen[..., 0] - seen[..., 2], seen.mean(-1)
    soft = gaussian_filter(warm, 1.5)
    skin, dark, blue = soft > .105, gaussian_filter(lum, .7) < .47, soft < -.03
    painted = skin | dark | blue
    # The paper: where nothing is painted, its light fitted smoothly over the whole of it.
    bare = ~binary_dilation(painted, iterations=9)
    y, x = np.mgrid[0:H, 0:W] / H
    basis = np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], -1)
    paper = np.stack([basis @ np.linalg.lstsq(basis[bare], light[bare][:, k], rcond=None)[0] for k in range(3)], -1)
    print('paper (linear)', light[bare].mean(0).round(3), 'bare', bare.mean().round(2))
    # The pen's marks are lines of their own, off to the side of the paint.
    pen, ink = {}, np.zeros((H, W), bool)
    for name, (px, py) in PEN.items():
        marks = label(gaussian_filter(lum, .5) < (.26 if name == 'collar' else .40))
        near = [r for r in regionprops(marks) if np.hypot(r.coords[:, 1] - px, r.coords[:, 0] - py).min() < 6 and r.area > 40]
        blob = marks == min(near, key=lambda r: r.area).label
        print(name, blob.sum(), 'pixels')
        pen[name] = middle(blob)
        ink |= blob
    eyes, lids = {}, np.zeros((H, W), bool)
    marks = label(gaussian_filter(lum, .5) < .47)
    for name, (px, py) in EYES.items():
        blob = marks == marks[py, px] if marks[py, px] else None
        eyes[name] = middle(blob)
        lids |= blob
    through = np.clip(light / paper, .004, 1.15)
    hole = binary_dilation(lids, iterations=3) | binary_dilation(ink, iterations=2)
    through = np.clip(inpaint_biharmonic(through, hole, channel_axis=-1), .004, 1.15)
    # His head and beard, without his neck: what is skin below the beard.
    from skimage.draw import polygon
    below = np.zeros((H, W), bool)
    rr, cc = polygon([q[1] for q in NECK], [q[0] for q in NECK], (H, W))
    below[rr, cc] = True
    head = (skin | (dark & ~binary_dilation(ink, iterations=2))) & ~blue & ~(below & ~dark)
    head &= ~(below & (gaussian_filter(lum, 1.2) > .36))
    head &= ~((x * H < 122) & (y * H > 300))
    head = binary_opening(binary_fill_holes(binary_closing(np.pad(head, 20), iterations=9)[20:-20, 20:-20]) & ~(below & (gaussian_filter(lum, 1.2) > .36)), iterations=5)
    parts = label(head)
    head = parts == np.bincount(parts.ravel())[1:].argmax() + 1
    edge = max(find_contours(gaussian_filter(head.astype(float), 1.0), .5), key=len)[:, ::-1] + .5
    np.savez_compressed(out, through=np.round(through * 220).astype(np.uint8), edge=edge.astype(np.float32), head=head, paper=light[bare].mean(0),
                        **{f'eye{k}': v for k, v in eyes.items()}, **{f'pen_{k}': v for k, v in pen.items()})
    if len(sys.argv) > 3:       # A look at what was found.
        big = Image.fromarray((np.clip(through, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).resize((W * 3, H * 3), 3)
        from PIL import ImageDraw
        d = ImageDraw.Draw(big)
        d.line([tuple(q * 3) for q in edge], fill=(0, 200, 0), width=2)
        for q in [*eyes.values(), *pen.values()]:
            d.line([tuple(p[:2] * 3) for p in q], fill=(255, 0, 255), width=2)
            for a, b, w in q:
                d.ellipse([a * 3 - w * 3, b * 3 - w * 3, a * 3 + w * 3, b * 3 + w * 3], outline=(255, 0, 255))
        big.save(sys.argv[3])


if __name__ == '__main__':
    main(*sys.argv[1:3])
