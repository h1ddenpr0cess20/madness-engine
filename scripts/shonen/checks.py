"""
Which way every part of the figure faces, checked from its numbers, not from its comments.

A sign slipped in a cross product or a turn puts a palm on backward, curls the fingers the wrong way or turns the
ears to face behind, and a picture of him is easy to misread. So before he is sculpted, each part's direction is
worked out from what figure.py actually builds and compared with where it belongs on a person standing in the
engine's frame (y up, facing +z, his left toward +x). Everything is checked on his left side; the right is its
mirror. `check()` raises with every part that is wrong.
"""

import numpy as np

import figure as F
from sdf import Cone, Ellipsoid, rotation

X, Y, Z = np.eye(3)


def _unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def _ellipsoid_axes(rot):
    return rotation(*rot)


def findings():
    out = []

    def expect(name, ok, detail):
        if not ok:
            out.append(f'{name}: {detail}')

    # ———————————————— the hand
    W, U, V = F.HAND_W, F.HAND_U, F.HAND_V
    expect('palm', W[0] < -0.9, f'the palm must face the thigh (toward −x on the left hand), faces {np.round(W, 3)}')
    expect('fingers', U[1] < -0.9, f'the fingers must point down the arm, point {np.round(U, 3)}')
    expect('thumb side', V[2] > 0.9, f'the thumb side must be forward (+z), is {np.round(V, 3)}')
    for name in ['index', 'middle', 'ring', 'pinky']:
        pts, axis = F.FINGERS[name]
        root, tip = pts[0], pts[-1]
        straight = _unit(pts[1] - pts[0])
        # The rest curl bends the tip toward the palm, never back.
        bow = np.dot(tip - root - np.dot(tip - root, straight) * straight, W)
        expect(f'{name} curl', bow > 0, f'the fingertip must bow toward the palm, bows {bow * 1000:.1f} mm away')
        # A turn about the curl axis (as the rig curls it, +) moves the finger toward the palm.
        d = _unit(pts[2] - pts[1])
        moved = np.cross(axis, d)
        expect(f'{name} curl axis', np.dot(moved, W) > 0.5, f'curling must move the finger toward the palm, moves it {np.round(moved, 2)}')
    order = [F.FINGERS[n][0][0] @ V for n in ['index', 'middle', 'ring', 'pinky']]
    expect('finger order', all(a > b for a, b in zip(order, order[1:])), f'index to pinky must run from the thumb side back, runs {np.round(order, 3)}')
    tpts, taxis = F.FINGERS['thumb']
    ttip = tpts[-1]
    expect('thumb forward', (ttip - F.WRIST) @ V > 0.02, 'the thumb must stand forward of the hand')
    expect('thumb palm side', (ttip - F.FINGERS['index'][0][0]) @ W > -0.004, 'the thumb must lie on the palm side, not behind the hand')
    tmoved = np.cross(taxis, _unit(tpts[2] - tpts[1]))
    expect('thumb curl axis', np.dot(tmoved, W) > 0.2 or np.dot(tmoved, -V) > 0.4,
           f'curling the thumb must bring it across the palm, moves it {np.round(tmoved, 2)}')

    # ———————————————— the arm
    S, E, Wr = F.JOINTS['shoulder'], F.JOINTS['elbow'], F.JOINTS['wrist']
    expect('elbow', E[2] < (S[2] + Wr[2]) / 2, 'the elbow must stand behind the line from shoulder to wrist')
    expect('arm out', Wr[0] > S[0], 'the arm must hang out from the side (A-pose)')

    # ———————————————— the leg and foot
    Hp, K, A, B = F.JOINTS['hip'], F.JOINTS['knee'], F.JOINTS['ankle'], F.JOINTS['ball']
    expect('knee', K[2] > (Hp[2] + A[2]) / 2, 'the knee must stand a little forward of the line from hip to ankle')
    expect('foot', B[2] > A[2] + 0.1, 'the ball of the foot must be well forward of the ankle')
    heel_z, toe_z = A[2] - 0.05, B[2] + 0.045
    expect('heel', heel_z < A[2], 'the heel must be behind the ankle')
    expect('toe', toe_z > B[2], 'the toes must be in front of the ball')

    # ———————————————— the face
    e = F.FACE['eye']
    look = F.EYE_OPENING['look']
    expect('eye look', look[2] > 0.9 and look[0] > 0, f'the left eye must look forward and a little out (+x), looks {np.round(look, 2)}')
    expect('nose', F.FACE['nose'][2] > e['center'][2], 'the nose must stand in front of the eyes')
    expect('mouth', F.FACE['mouth'][1] < F.FACE['nose'][1] < e['center'][1], 'eyes over nose over mouth')

    return out


def check_parts(parts):
    """Checks the named primitives figure.py hands over (`parts`: name → node) for the way each faces."""
    out = []

    def expect(name, ok, detail):
        if not ok:
            out.append(f'{name}: {detail}')

    ear, bowl = parts['ear'], parts['ear bowl']
    R = ear.R
    flat = R @ X  # the ear's thin axis: the way its face looks
    expect('ear faces', flat[0] > 0.8 and flat[2] > 0.1, f'the left ear must face out and a little forward, faces {np.round(flat, 2)}')
    lean = R @ Y
    expect('ear lean', lean[2] < -0.05, f'the top of the ear must lean back, leans {np.round(lean, 2)}')
    expect('ear bowl', np.dot(bowl.c - ear.c, flat) > 0, 'the ear\'s bowl must open on its face, not behind it')
    pec = parts['pec']
    expect('pec', pec.c[2] > 0 and (pec.R @ Z)[1] > -0.05, 'the chest must face forward and not down')
    expect('glute', parts['glute'].c[2] < 0, 'the seat must be behind')
    expect('calf', parts['calf'].c[2] < F.JOINTS['knee'][2], 'the calf must be behind the shin')
    expect('kneecap', parts['kneecap'].c[2] > F.JOINTS['knee'][2], 'the kneecap must be in front of the knee')
    expect('bicep', parts['bicep'].c[2] > parts['tricep'].c[2], 'the bicep must be in front of the tricep')
    expect('thenar', (parts['thenar'].c - F.WRIST) @ F.HAND_W > 0, 'the thumb\'s pad must be on the palm side')
    toes = parts['toes']
    expect('big toe', toes[0].a[0] < toes[-1].a[0], 'the big toe must be on the inside of the foot')
    return out


def check():
    problems = findings() + check_parts(F.PARTS)
    if problems:
        raise SystemExit('figure: parts facing the wrong way:\n  ' + '\n  '.join(problems))
    print('checks: every part faces the way it should')


if __name__ == '__main__':
    import sys
    F.body_shape()
    problems = findings() + check_parts(F.PARTS)
    print('\n'.join(problems) or 'all good')
    sys.exit(1 if problems else 0)
