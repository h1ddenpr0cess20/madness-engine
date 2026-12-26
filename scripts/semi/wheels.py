"""The semi's wheels, each about its own middle with its axle along x and its outside to the left (+x): steer, drive and trailer tires on
22.5 in. rims, with brake drums and hubs. A dual is a pair a little over a foot apart. `wheels` chooses the rims."""
import math

import numpy as np

from shop import TAU, Model, circle, frame, rounded

R, RIM = 0.510, 0.286           # 295/75R22.5: 40 in. across
WIDE = 0.283
DUAL = 0.171                    # half as far apart as a pair of duals stand


def tire(m, part, kind, x=0.0):
    """A radial: ribs round a steer or trailer tire, lugs across a drive tire; its beads, sidewalls and shoulders."""
    w = WIDE / 2
    side = [(0.076, RIM - 0.004), (0.098, RIM + 0.006), (0.106, RIM + 0.018), (0.118, RIM + 0.050), (0.1385, RIM + 0.098), (w, RIM + 0.128), (0.1395, RIM + 0.160), (0.131, RIM + 0.190), (0.124, R - 0.019), (0.119, R - 0.0085)]
    crown = lambda q: R - 0.0045 * (q / 0.112) ** 2
    deep = 0.022 if kind == 'drive' else 0.0125
    out = [*side]
    if kind == 'drive':
        out += [(0.108, R - deep), (0.05, R - deep + 0.002), (0.0, R - deep + 0.002)]
    else:
        out.append((0.112, crown(0.112)))
        for q in ((0.070, 0.024) if kind == 'steer' else (0.066, 0.022)):
            out += [(q + 0.005, crown(q)), (q + 0.0036, R - deep), (q - 0.0036, R - deep), (q - 0.005, crown(q))]
        out.append((0.0, R))
    prof = out + [(-a, r) for a, r in out[::-1] if a > 0]
    n = 72
    rows = []
    for i in range(n + 1):
        a = i / n * TAU
        rows.append([(x + q, r * math.cos(a), r * math.sin(a)) for q, r in prof])
    m.grid(part, 'tire', rows, outward=False, angle=28)
    # A band and a ring molded in each sidewall.
    for s in (1, -1):
        for r in (RIM + 0.058, RIM + 0.166):
            rows = [[(x + s * (0.1225 + 0.0165 * (r < RIM + 0.1) * 0 + (0.0015 if r < RIM + 0.1 else 0.0165) + h), (r + d) * math.cos(i / 48 * TAU), (r + d) * math.sin(i / 48 * TAU)) for d, h in ((-0.004, -0.002), (-0.002, 0.0022), (0.002, 0.0022), (0.004, -0.002))] for i in range(49)]
            m.grid(part, 'tire', rows if s < 0 else [r_[::-1] for r_ in rows], outward=False, angle=60)
    if kind == 'drive':
        # Four rows of lugs, the outer ones open at the shoulder, each a block with a slant to it.
        N = 46
        for row, (a0, a1, lean) in enumerate(((-0.118, -0.060, 0.16), (-0.054, -0.003, -0.22), (0.003, 0.054, 0.22), (0.060, 0.118, -0.16))):
            verts, faces = [], []
            for i in range(N):
                c = (i + 0.5 * (row % 2)) / N * TAU
                half = 0.41 / N * TAU
                b = len(verts)
                for q, top in ((a0, 0), (a1, 0), (a0, 1), (a1, 1)):
                    for e in (-half, half):
                        t = c + e + lean * (q - (a0 + a1) / 2) / R * 2.2
                        r = (crown(min(abs(q), 0.118)) if top else R - deep - 0.003)
                        verts.append((x + q, r * math.cos(t), r * math.sin(t)))
                faces += [(b + 4, b + 5, b + 7, b + 6), (b, b + 4, b + 6, b + 2), (b + 1, b + 3, b + 7, b + 5), (b, b + 1, b + 5, b + 4), (b + 2, b + 6, b + 7, b + 3)]
            # (Each face turned to look outward from the middle of its lug.)
            V = np.array(verts)
            good = []
            for k, f in enumerate(faces):
                p = V[list(f)]
                mid = V[(k // 5) * 8:(k // 5) * 8 + 8].mean(0)
                good.append(f if np.dot(np.cross(p[1] - p[0], p[2] - p[0]), p.mean(0) - mid) > 0 else f[::-1])
            m.raw(part, 'tire', verts, good, outward=False, smooth=False)


def ring(m, part, mat, prof, x=0.0, around=48, face=1, **kw):
    """A turned skin about x: `prof` as (x, radius), seen from the side `face` says."""
    rows = [[(x + a, r * math.cos(i / around * TAU), r * math.sin(i / around * TAU)) for a, r in prof] for i in range(around + 1)]
    if face < 0:
        rows = rows[::-1]
    m.grid(part, mat, rows, outward=False, **{'angle': 35, **kw})


def disc(m, part, mat, R1, r0, holes, radius, x0, x1, bore, bevel=0.0022):
    """A wheel's disc from x0 to x1, with `holes` hand holes round it at `radius`, each `r0` across."""
    cut = [circle(r0, 13, (radius * math.cos((i + 0.5) / holes * TAU), radius * math.sin((i + 0.5) / holes * TAU))) for i in range(holes)]
    m.sheet(part, mat, circle(R1, 48), [circle(bore, 28), *cut], x0, x1, bevel=bevel, crease=50, angle=30)


SET = 0.160                     # a wheel's disc stands this far out of the middle of its rim


def rim(m, x, f):
    """One wheel: its barrel, and the bowl and disc that stand out of it on side `f` (+1 out)."""
    for name, mat in {'polished|chrome|black|aero': 'alloy', 'steel': 'wheel paint'}.items():
        with m.only(wheels=name):
            w = 0.108
            ring(m, 'rims', mat, [(w, RIM + 0.013), (w + 0.003, RIM + 0.009), (w, RIM - 0.001), (0.090, RIM - 0.012), (0.045, RIM - 0.016), (0.0, RIM - 0.018), (-0.045, RIM - 0.016), (-0.090, RIM - 0.012), (-w, RIM - 0.001), (-w - 0.003, RIM + 0.009), (-w, RIM + 0.013)], x, face=-1, angle=40)
            out = [(0.060, RIM - 0.017), (0.108, RIM - 0.020), (0.132, RIM - 0.028), (0.148, RIM - 0.044), (0.155, 0.229)]
            back = [(a - 0.014, r - 0.006) for a, r in out]
            ring(m, 'rims', mat, [(a * f, r) for a, r in out], x, face=f, angle=50)
            ring(m, 'rims', mat, [(a * f, r) for a, r in back], x, face=-f, angle=50)
            d0, d1 = sorted((x + f * (SET - 0.022), x + f * SET))
            if name != 'steel':
                disc(m, 'rims', mat, 0.2295, 0.0285, 10, 0.193, d0, d1, 0.111, 0.004)
            else:
                disc(m, 'rims', mat, 0.2295, 0.034, 5, 0.190, d0, d1, 0.111, 0.003)


def nuts(m, x, mat='chrome'):
    """Ten nuts on their flange, their studs and washers."""
    for i in range(10):
        a = i / 10 * TAU
        at = (x, 0.1429 * math.cos(a), 0.1429 * math.sin(a))
        with m.within(frame(at, (1, 0, 0), (0, math.cos(a), math.sin(a)))):
            m.lathe('lug nuts', mat, [(0.0225, 0.0), (0.0225, 0.004)], around=16, angle=40)
            m.lathe('lug nuts', mat, [(0.0195, 0.002), (0.0195, 0.022), (0.016, 0.0255)], around=6, angle=20)
            m.lathe('lug nuts', 'bolt', [(0.010, 0.02), (0.010, 0.034), (0.008, 0.036)], around=10, angle=30)


def hub(m, x, kind):
    """The hub in the middle: an oil-bath cap on a steer or trailer axle, or a drive axle's flange and its studs."""
    if kind == 'drive':
        m.lathe('hubs', 'alloy', [(0.108, x - 0.05), (0.108, x + 0.012), (0.092, x + 0.045), (0.083, x + 0.052), (0.083, x + 0.066), (0.055, x + 0.070), (0.048, x + 0.082), (0.0, x + 0.085)], axis='x', around=40, bevel=0.002)
        for i in range(8):
            a = i / 8 * TAU
            m.bolt('hubs', (x + 0.066, 0.068 * math.cos(a), 0.068 * math.sin(a)), (1, 0, 0), 0.009, mat='bolt')
    else:
        m.lathe('hubs', 'alloy', [(0.108, x - 0.05), (0.108, x + 0.010), (0.088, x + 0.028), (0.080, x + 0.040), (0.080, x + 0.058)], axis='x', around=40, bevel=0.002)
        m.lathe('hubs', 'chrome' if kind == 'steer' else 'cast', [(0.074, x + 0.050), (0.074, x + 0.062), (0.060, x + 0.066), (0.058, x + 0.094), (0.050, x + 0.100)], axis='x', around=36)
        m.lathe('hubs', 'lens', [(0.050, x + 0.098), (0.049, x + 0.106), (0.03, x + 0.110), (0.0, x + 0.111)], axis='x', around=30, angle=60)
        m.lathe('hubs', 'red', [(0.013, x + 0.100), (0.013, x + 0.114), (0.0, x + 0.115)], axis='x', around=14)
        for i in range(6):
            a = i / 6 * TAU
            m.bolt('hubs', (x + 0.061, 0.066 * math.cos(a), 0.066 * math.sin(a)), (1, 0, 0), 0.006, mat='bolt')


def drum(m, x0, x1, r=0.216):
    m.lathe('brake drums', 'cast', [(0.10, x0), (r - 0.006, x0), (r, x0 + 0.012), (r, x1 - 0.03), (r + 0.008, x1 - 0.026), (r + 0.008, x1 - 0.006), (r - 0.01, x1), (0.12, x1)], axis='x', around=44)


def wheel(kind):
    """A steer wheel, or a pair of duals for a drive or trailer axle."""
    m = Model(kind)
    if kind == 'steer':
        tire(m, 'tires', 'steer')
        rim(m, 0.0, 1)
        nuts(m, SET)
        hub(m, SET, 'steer')
        drum(m, -0.10, 0.125, 0.21)
        with m.only(wheels='aero'):
            cover(m, 0.112, 0.105)
    else:
        for x, f in ((DUAL, 1), (-DUAL, -1)):
            tire(m, 'tires', kind, x)
        rim(m, DUAL, -1)
        rim(m, -DUAL, 1)
        # (The outer wheel is turned to dish in, the inner out: their discs meet between the tires.)
        nuts(m, DUAL - SET + 0.022)
        hub(m, DUAL - SET + 0.022, kind)
        drum(m, -DUAL - 0.11, -0.03, 0.21)
        with m.only(wheels='aero'):
            cover(m, DUAL + 0.112, 0.03)
    return m


def cover(m, x, high):
    """An aero cover over the whole wheel: a shallow dome with six flutes."""
    n, rows = 96, []
    for r in (RIM + 0.004, RIM - 0.004, 0.262, 0.235, 0.20, 0.165, 0.13, 0.095, 0.07, 0.06, 0.03, 0.001):
        ring_ = []
        for i in range(n):
            a = i / n * TAU
            t = 1 - (r / RIM) ** 2
            w = max(0.0, math.cos(6 * a)) ** 3 * max(0.0, math.sin(math.pi * min(1, max(0, (r - 0.075) / 0.18)))) ** 0.8
            ring_.append((x + 0.004 + high * t + 0.014 * w * -1, r * math.cos(a), r * math.sin(a)))
        rows.append(ring_)
    m.grid('wheel covers', 'cover', [r[::-1] for r in rows[::-1]], closed=True, outward=False, angle=38)
