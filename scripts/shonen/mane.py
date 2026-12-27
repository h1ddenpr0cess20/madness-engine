"""Layered, wind-swept locks and their inset cel highlights."""

import numpy as np
from numpy import cos, pi, sin

from model import circle, curve, stroke, unit, xyz


def lock(model, points, outward=(0, 0, 1), *, shine=0, mat='hair', lean=.13, binding='head'):
    """A blade with a broken ridge. Place a pair of tapered glints on the lit half. `binding` as Model.add's."""
    data = curve(points, 5)
    path = data[:, :3]
    tangent = unit(np.gradient(path, axis=0))
    across = unit(np.cross(tangent, outward))
    normal = np.cross(across, tangent)
    w = np.maximum(data[:, 3], .34)
    d = np.maximum(data[:, 4], .25)
    section = np.array([(-1, 0), (-.76, .56), (-.42, .86), (lean, 1), (.72, .54),
                        (1, 0), (.66, -.65), (0, -1), (-.66, -.65)])
    v = (path[:, None] + (w[:, None]*section[:, 0])[..., None]*across[:, None]
         + (d[:, None]*section[:, 1])[..., None]*normal[:, None])
    model.loft(mat, mat, v, binding)
    if not shine:
        return
    for offset, amplitude, first, last in [(-.33, .132, .20, .67), (-.62, .055, .31, .53)]:
        start, end = int(first*len(v)), int(last*len(v))
        t = np.linspace(0, 1, end-start)
        along = []
        for i, a in enumerate(t, start):
            u = offset + .24*(a-.5)
            h = np.interp(u, section[:6, 0], section[:6, 1])
            r = amplitude*w[i]*(sin(pi*a)**.8)*shine
            p = path[i] + across[i]*(u*w[i]) + normal[i]*(h*d[i]+.55)
            along.append((*p, max(.08, r), .55 + .25*r))
        model.loft('hair glints', 'glint', stroke(along, outward, steps=1, count=6), binding)


def cap(model, front=1.26):
    """The dark cap the locks grow from. The hairline climbs in front of the ear, covering the nape at the back. `front`: how high it is over the brow."""
    a = circle(48)
    q = np.linspace(0, 1, 15)[:, None]
    bottom = -.88 + front*np.maximum(cos(a), 0)**.7 + .60*sin(a)**10
    angle = bottom + q*(1.55-bottom)
    model.loft('hair cap', 'roots', xyz(103*sin(a)*cos(angle), 1571 + 133*sin(angle),
                                        -18 + 116*cos(a)*cos(angle)))


def mane(model):
    cap(model)
    # Crown spiralling toward the right, with successive tufts breaking away.
    for i in range(11):
        yaw = (i-5)*.425
        x, z = sin(yaw), -cos(yaw)
        side = np.array([x, .18, z])
        def node(r, y, bend, w, d):
            return [r*x + bend*cos(yaw), y, r*z - 22 + bend*sin(yaw), w, d]
        lock(model, [node(44, 1670, -8, 30, 16), node(91, 1646, -5, 39, 28),
                     node(114, 1600, 7, 32, 24), node(130, 1566+(i%3)*8, 13, 21, 16),
                     node(151+8*(i%2), 1552+(i%3)*14, 19, .3, .2)], side, mat='roots')
        if abs(yaw) < 1.43:
            lock(model, [node(82, 1600, -8, 25, 14), node(105, 1555, 0, 30, 20),
                         node(111, 1513+(i%2)*9, 7, 18, 14), node(130, 1496+(i%3)*10, 24, .3, .2)],
                 side, mat='roots')
    for i in range(10):
        a = (i-4.5)*.47
        x, z = sin(a), -cos(a)
        side = np.array([x, .7, z])
        def node(r, y, bend, w, d):
            return [r*x + bend*cos(a), y, r*z - 20 + bend*sin(a), w, d]
        lock(model, [node(18, 1688, -21, 29, 14), node(68, 1681, -13, 41, 28),
                     node(103, 1650, 1, 38, 24), node(131, 1627+(i%3)*7, 13, 21, 14),
                     node(158+15*(i%2), 1637+(i%3)*12, 29, .3, .3)], side, shine=.7)
    # Higher, asymmetrical peaks across the crown.
    for p in [
        [(-79,1630,-33,26,20), (-93,1674,-35,32,24), (-101,1701,-29,21,16), (-128,1723,-20,.2,.2)],
        [(-41,1665,-59,30,24), (-55,1695,-39,36,28), (-61,1728,-21,22,17), (-79,1762,-12,.2,.2)],
        [(-21,1660,-67,28,26), (-10,1715,-63,40,31), (25,1747,-62,22,19), (43,1784,-46,.3,.3)],
        [(23,1666,-67,27,28), (65,1704,-73,44,34), (106,1718,-79,23,19), (142,1752,-94,.3,.3)],
        [(26,1646,0,29,28), (81,1673,-4,38,27), (124,1680,-17,24,20), (171,1703,-26,.2,.2)],
    ]:
        lock(model, p, (0, .4, 1), shine=.83)
    # Temple locks hug the face before turning back over the ears.
    for s in [-1, 1]:
        for p in [
            [(44,1664,45,24,17), (86,1612,53,26,21), (91,1558,39,17,14), (82,1509,32,.3,.2)],
            [(38,1669,31,23,21), (87,1650,39,32,24), (111,1601,30,22,17), (142,1588,15,.2,.2)],
            [(55,1654,46,21,14), (88,1624,55,21,16), (99,1584,46,13,11), (116,1554,36,.2,.2)],
        ]:
            lock(model, [(s*x, y, z, w, d) for x, y, z, w, d in p], (s*.7, 0, 1), shine=.69)
    # One long forelock across the brow and a shorter split fringe above the other eye.
    for i, p in enumerate([
        [(1,1660,24,24,22), (-47,1673,62,42,24), (-92,1658,55,26,18), (-147,1662,34,.2,.2)],
        [(29,1676,42,17,18), (-25,1696,68,33,26), (-64,1698,50,19,17), (-98,1719,35,.2,.2)],
        [(3,1684,41,23,15), (49,1687,69,37,22), (97,1661,52,23,16), (142,1660,21,.2,.2)],
        [(-12,1679,58,19,17), (-56,1648,81,28,21), (-75,1603,75,19,15), (-85,1541,58,.2,.2)],
        [(5,1674,65,18,15), (-28,1649,88,28,19), (-44,1619,95,21,14), (-58,1575,80,.2,.2)],
        [(12,1684,62,17,15), (50,1658,89,32,20), (77,1623,76,19,15), (97,1577,64,.2,.2)],
        [(11,1681,72,14,13), (41,1653,100,25,19), (53,1619,100,18,14), (68,1588,89,.2,.2)],
        [(26,1679,73,14,13), (28,1650,100,25,16), (25,1621,106,17,12), (33,1585,97,.2,.2)],
        [(45,1685,45,17,13), (17,1689,84,28,21), (-9,1651,107,29,23),
         (-12,1608,116,20,13), (-3,1549,109,.2,.2)],
        [(13,1692,47,13,10), (2,1716,62,15,12), (11,1745,59,8,7), (8,1766,38,.2,.2)],
    ]):
        lock(model, p, shine=1.1 if i in (4, 6, 8) else .75)
