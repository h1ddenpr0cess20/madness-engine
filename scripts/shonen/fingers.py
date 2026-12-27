"""
The hands of a figure that shows them bare, gone over again.

The game mesh is cut down to a budget (sculpt.py), which spends it on the palm and leaves four or five points to a fingertip.
`refine` splits what is coarse there until no edge is longer than `EDGE`, each new point on the sculpture's own surface
(figure.hand_shape), so the fingers are round to their ends; `nails` draws the nail of each finger on it.
"""

import numpy as np

import figure
import sdf
from model import stroke

EDGE = .0030          # m: the longest edge left on a finger
FROM = .070           # m down the hand from the wrist: where the fingers' part of it begins (the thumb's sooner)
NAILS = dict(index=.0051, middle=.0053, ring=.0050, pinky=.0043, thumb=.0063)   # half the width of each, m


def refine(source):
    """`source` (points P, triangles T, bones I and weights w of the body, in metres) with its fingers split fine and round."""
    P, T = np.array(source['P'], float), np.array(source['T'], int)
    bones = int(source['I'].max()) + 1
    W = np.zeros((len(P), bones))
    for k in range(4):
        np.add.at(W, (np.arange(len(P)), source['I'][:, k].astype(int)), source['w'][:, k])
    # (The two sides of a seam in the mesh are one point here.)
    _, first, same = np.unique(np.round(P*1e6).astype(int), axis=0, return_index=True, return_inverse=True)
    P, W, T = P[first], W[first], same.ravel()[T]
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]
    shape = figure.hand_shape()

    def left(p):
        return np.abs(p[:, :1])*[1, 0, 0] + p*[0, 1, 1]

    def down(p):
        q = left(p) - figure.WRIST
        u, v = q @ figure.HAND_U, q @ figure.HAND_V
        return np.where(v > .032, u - .030 + FROM, u)*(np.abs(p[:, 0]) > .1) - (np.abs(p[:, 0]) <= .1)

    for _ in range(7):
        E = np.sort(T[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), axis=1)
        edges, of = np.unique(E, axis=0, return_inverse=True)
        of = of.reshape(-1, 3)
        long = np.linalg.norm(P[edges[:, 0]] - P[edges[:, 1]], axis=1) > EDGE
        long &= (down(P[edges[:, 0]]) > FROM) & (down(P[edges[:, 1]]) > FROM)
        if not long.any():
            break
        new = np.full(len(edges), -1)
        new[long] = len(P) + np.arange(long.sum())
        a, b = edges[long].T
        P, W = np.vstack((P, (P[a]+P[b])/2)), np.vstack((W, (W[a]+W[b])/2))
        out = []
        for (i, j, k), m in zip(T.tolist(), new[of].tolist()):
            cut = sum(q >= 0 for q in m)
            if not cut:
                out.append((i, j, k))
                continue
            if cut == 3:
                out += [(i, m[0], m[2]), (m[0], j, m[1]), (m[2], m[1], k), (m[0], m[1], m[2])]
                continue
            # (Turned so its first edge is split, and its last, if only one is not, is whole.)
            while m[0] < 0 or (cut == 2 and m[2] >= 0):
                i, j, k, m = j, k, i, m[1:] + m[:1]
            if cut == 1:
                out += [(i, m[0], k), (m[0], j, k)]
            else:
                out += [(m[0], j, m[1]), (i, m[0], m[1]), (i, m[1], k)]
        T = np.array(out)
        # Evened out over the surface, and back onto it.
        fine = np.nonzero(down(P) > FROM + .004)[0]
        E = np.vstack((T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]))
        E = np.vstack((E, E[:, ::-1]))
        total, count = np.zeros_like(P), np.maximum(1, np.bincount(E[:, 0], minlength=len(P)))
        np.add.at(total, E[:, 0], P[E[:, 1]])
        for _ in range(2):
            Q = .5*P[fine] + .5*total[fine]/count[fine, None]
            sign = np.where(Q[:, :1] < 0, -1, 1)*[1, 0, 0] + [0, 1, 1]
            P[fine] = sdf.settle(shape, Q*sign, 4, .003)[0]*sign
            total[:] = 0
            np.add.at(total, E[:, 0], P[E[:, 1]])
    I = np.argsort(-W, axis=1)[:, :4]
    w = np.take_along_axis(W, I, axis=1)
    return dict(P=P, T=T, I=I, w=w/w.sum(1, keepdims=True))


def nails(model):
    """Each nail as a line drawn round it: up one side, round the root and down the other."""
    shape = figure.hand_shape()
    for name, half in NAILS.items():
        points, axis = figure.FINGERS[name]
        way = points[3] - points[2]
        way = way/np.linalg.norm(way)
        axis = axis - way*(axis @ way)
        axis = axis/np.linalg.norm(axis)
        back = np.cross(way, axis)
        back *= np.sign(back @ -figure.HAND_W) or 1
        path, out = [], []
        for t in np.linspace(-1, 1, 17):
            # (Its root is a third of the way back up the last bone; its free edge a little short of the finger's end.)
            u = -half*1.25 + half*2.5*abs(t)**3.2
            across = half*np.sin(np.clip(t*1.9, -np.pi/2, np.pi/2))
            start = points[3] + way*u + axis*across + back*.02
            hit = sdf.raycast(shape, start, -back, .03)
            if hit is not None:
                path.append(hit + back*.0001)
                out.append(.30*(1-.75*abs(t)**2))
        for m, side in ((1, 'L'), (-1, 'R')):
            q = np.column_stack((np.array(path)*1000*[m, 1, 1], out))
            model.loft('nails', 'umber', stroke(q, back*[m, 1, 1]), f'{name}3{side}')
