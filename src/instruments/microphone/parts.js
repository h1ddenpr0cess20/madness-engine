import { screw } from '../fittings.js';
import { placed, roundedRect, Solid, spline, steps } from '../shape.js';
import { BALL_DROP, BALL_RADIUS, BASE_RADIUS, BOOM, CLIP_AT, handleRadius, LENGTH, swivel, TILT, WIRELESS } from './layout.js';

const UP = placed([0, 0, 0], [0, 1, 0], [0, 0, 1]);

/** The microphone: its handle, collar, the band round its ball, the woven mesh, and the foam behind it. */
export function buildMicrophone(wireless) {
  const body = new Solid(), metal = new Solid(), mesh = new Solid(), foam = new Solid(), dark = new Solid(), lamp = new Solid();
  const more = wireless ? WIRELESS : 0, top = LENGTH + more, neck = 108 + more, ys = steps(wireless ? 3 : 0.8, neck, 34);
  body.lathe([[[handleRadius(0, wireless) - (wireless ? 3 : 0.8), 0], [handleRadius(1, wireless) - (wireless ? 0.9 : 0.2), wireless ? 0.9 : 0.2], ...ys.map((y) => [handleRadius(y, wireless), y])]], { to: UP, around: 64 });
  if (wireless) {
    // The aerial's cap, the window over its display, and its switch.
    body.lathe([[[0, -9], [5, -8.6], [8.6, -6.4], [10.6, -3], [11.4, 0], [13, 0]]], { to: UP, around: 48 });
    const face = placed([0, 40, handleRadius(40, true) - 0.7], [0, 0, 1], [0, 1, 0]);
    dark.plate(roundedRect(25, 12, 2.4), [[[0, 0], [0, 0.6]], [[0, 0.6], [0.5, 1]]], { to: face });
    lamp.plate(roundedRect(8, 3.2, 0.8), [[[0, 1], [0, 1.08]]], { to: (p) => face([p[0] + 4, p[1], p[2]]) });
    dark.plate(roundedRect(13, 7, 3.4), [[[0, 0], [0, 0.4]], [[0, 0.4], [0.6, 0.9]]], { to: placed([0, 122, handleRadius(122, true) - 0.4], [0, 0, 1], [0, 1, 0]) });
    metal.lathe([[[handleRadius(92, true) + 0.12, 91.2], [handleRadius(92, true) + 0.25, 92], [handleRadius(92, true) + 0.12, 92.8]]], { to: UP, around: 64 });
  } else {
    // The connector: a shell in the tail, a well, and three pins.
    metal.lathe([[[11, 0], [9.6, -0.4], [9.4, 0.4]], [[9.4, 0.4], [9.2, 5]]], { to: UP, around: 40 });
    dark.lathe([[[9.4, 1.2], [0, 1.2]]], { to: UP, around: 32 });
    for (const a of [0.7, 2.44, 4.71]) metal.lathe([[[1.15, 1.2], [1.15, -3.2], [0.6, -4], [0, -4.1]]], { to: placed([4.2 * Math.cos(a), 0, 4.2 * Math.sin(a)], [0, 1, 0]), around: 10 });
  }
  // The collar the ball screws to.
  metal.lathe([[[19.4, neck], [20.3, neck + 0.5], [20.5, neck + 2], [20.5, neck + 4.4], [19.9, neck + 5]]], { to: UP, around: 72 });
  // The ball: mesh from the collar out to the band, and a dome over it.
  const mid = top - BALL_DROP, R = BALL_RADIUS, skirt = steps(0, 1, 16).map((t) => [19.7 + (R - 0.9 - 19.7) * Math.sin((t * Math.PI) / 2) ** 1.15, neck + 5 + (mid - 2.4 - neck - 5) * t]);
  const dome = steps(0, Math.PI / 2, 26).map((a) => [(R - 0.5) * Math.cos(a) ** 0.94, mid + 2.4 + (top - mid - 2.4) * Math.sin(a) ** 0.94]);
  dome[dome.length - 1][0] = 0;
  const around = 96, ring = ([r, y], f = 1) => Array.from({ length: around + 1 }, (_, j) => { const a = (j / around) * 2 * Math.PI; return [r * f * Math.cos(a), y, r * f * Math.sin(a)]; });
  // (The weave lies flat over the dome from its middle out, and runs round the skirt a whole number of times.)
  const arc = dome.map((_, i) => dome.slice(i + 1).reduce((s, p, k) => s + Math.hypot(p[0] - dome[i + k][0], p[1] - dome[i + k][1]), 0));
  mesh.grid(dome.map((p) => ring(p)), { core: [0, mid, 0], uv: ([x, , z], i) => { const r = Math.hypot(x, z) || 1; return [(x / r) * arc[i], (z / r) * arc[i]]; } });
  mesh.grid(skirt.map((p) => ring(p)), { core: [0, mid, 0], uv: ([, y], i, j) => [(j / around) * 144, y] });
  foam.lathe([[...skirt.map(([r, y]) => [r - 1.1, y]), ...dome.map(([r, y]) => [Math.max(0, r - 1.1), y - (r < 6 ? 1.1 : 0.4)])]], { to: UP, around: 48 });
  metal.lathe([[[R - 1.2, mid - 2.7], [R - 0.1, mid - 2.5], [R + 0.35, mid - 1.9], [R + 0.35, mid + 1.9], [R - 0.1, mid + 2.5], [R - 1.2, mid + 2.7]]], { to: UP, around: 96 });
  return { body, metal, mesh, foam, dark, lamp };
}
/** A foam windscreen pulled over the ball. */
export function buildWindscreen(wireless) {
  const s = new Solid(), top = LENGTH + (wireless ? WIRELESS : 0), mid = top - BALL_DROP - 1;
  s.lathe([[[20.8, mid - 31], [23, mid - 33.5], [26.6, mid - 32], [30.4, mid - 24], [33.6, mid - 10], [34.2, mid + 2], [32.4, mid + 14], [27.4, mid + 24.6], [19, mid + 31.6], [9.6, mid + 35], [0, mid + 35.8]]], { to: UP, around: 48 });
  return s;
}

/** The clip: a split sleeve the handle is pushed into, on its swivel. Laid out in the microphone's own frame. */
export function buildClip(wireless) {
  const dark = new Solid(), metal = new Solid(), y0 = CLIP_AT - 21, y1 = CLIP_AT + 21, open = 1.02, a = steps(-Math.PI / 2 - Math.PI + open, -Math.PI / 2 + Math.PI - open, 34);
  const wall = (d) => (y) => a.map((t) => { const r = handleRadius(y, wireless) + d; return [r * Math.cos(t), y, r * Math.sin(t)]; });
  const inner = wall(0.15), outer = wall(2.9), ys = steps(y0, y1, 8), core = [0, CLIP_AT, -handleRadius(CLIP_AT, wireless) - 1.4];
  dark.grid(ys.map(outer), { core: [0, CLIP_AT, 0] });
  for (const y of [y0, y1]) dark.grid([inner(y), outer(y)], { core });
  for (const k of [0, a.length - 1]) dark.grid(ys.map((y) => [inner(y)[k], outer(y)[k]]), { core });
  // Under it, the lug between two cheeks, and the bolt through them.
  const r = handleRadius(CLIP_AT, wireless);
  dark.plate([[-9, -r - 1], [-9, -27], [-6.4, -33.4], [0, -36], [6.4, -33.4], [9, -27], [9, -r - 1]], [[[0.6, -5], [0, -4.4], [0, 4.4], [0.6, 5]]], { to: ([u, v, w]) => [w, CLIP_AT + u, v], bottom: true });
  metal.lathe([[[0, -9.6], [4.4, -9.4], [4.8, -8.8], [4.8, 8.8], [4.4, 9.4], [0, 9.6]]], { to: placed([0, CLIP_AT, -27], [1, 0, 0]), around: 18 });
  return { dark, metal };
}

const tube = (of, at, z0, z1, r, around = 32) => of.lathe([[[r - 0.5, z0], [r, z0 + 0.5], [r, z1 - 0.5], [r - 0.5, z1]], [[r - 0.5, z1], [0, z1]]], { to: placed(at, [0, 1, 0]), around });
/** The yoke the clip swings in and the threaded stem under it, its top at `at`, standing along `dir`. */
function yoke(metal, dark, at, dir) {
  const to = placed(at, dir, [1, 0, 0]);
  for (const m of [-1, 1]) dark.plate([[-8, -24], [8, -24], [8, -4], [5.4, 4.6], [0, 7.4], [-5.4, 4.6], [-8, -4]], [[[0.5, -1.7], [0, -1.2], [0, 1.2], [0.5, 1.7]]], { to: ([u, v, w]) => to([m * 7 + w, u, v]), bottom: true });
  dark.lathe([[[11, -40], [11.6, -39], [11.6, -24.6], [10.8, -23.4]], [[10.8, -23.4], [0, -23.4]]], { to, around: 28 });
  metal.lathe([[[7.9, -52], [7.9, -40]]], { to, around: 20, ripple: (a, z) => 1 + 0.02 * Math.sin(z * 6) });
  metal.lathe([[[13, -50], [13.4, -49], [13.4, -45], [13, -44]], [[13, -44], [7.9, -44]]], { to, around: 48, ripple: (a) => 1 - 0.03 * Math.abs(Math.sin(a * 12)) });
  // The bolt's wing.
  dark.plate(roundedRect(20, 9, 4), [[[0.6, -1.8], [0, -1.2], [0, 1.2], [0.6, 1.8]]], { to: placed(to([14, 0, 0]), [0, 0, 1], [0.3, 1, 0]), bottom: true });
}
/** The grip that locks one tube in another, its top at `at`. */
function clutch(metal, dark, at, r) {
  const to = placed(at, [0, 1, 0]);
  dark.lathe([[[r - 1, -34], [r, -33], [r + 0.6, -6], [r - 2, 0]], [[r - 2, 0], [r - 5, 1]]], { to, around: 90, ripple: (a, h) => (h > -31 && h < -7 ? 1 - 0.035 * Math.abs(Math.sin(a * 15)) : 1) });
  metal.lathe([[[r + 0.4, -38], [r + 0.6, -37], [r + 0.6, -34.6], [r, -34]]], { to, around: 48 });
}

/** A stand for the ball to be `height` up, its middle over the origin: { metal, dark, rubber }, and the clip's place is worked out from the ball. */
export function buildStand(kind, height, length) {
  const metal = new Solid(), dark = new Solid(), rubber = new Solid(), [dy, dz] = swivel(length), pivot = [0, height + dy, dz];
  if (kind === 'straight') {
    const c = [0, 0, dz], over = placed(c, [0, 1, 0]);
    dark.lathe([[[BASE_RADIUS - 5, 3], [BASE_RADIUS - 1, 4], [BASE_RADIUS, 7], [BASE_RADIUS - 1, 11], [BASE_RADIUS - 6, 14], [92, 18.4], [52, 22], [30, 26], [24, 31]], [[24, 31], [16, 32]]], { to: over, around: 96 });
    rubber.lathe([[[BASE_RADIUS - 9, 0], [BASE_RADIUS - 3, 0.4], [BASE_RADIUS - 2, 4]], [[BASE_RADIUS - 9, 0], [0, 0]]], { to: over, around: 72 });
    metal.lathe([[[17, 30], [17.4, 31], [17.4, 38], [16, 40], [11.2, 40.4]]], { to: over, around: 40 });
    const joint = Math.min(pivot[1] - 130, Math.max(560, pivot[1] * 0.62));
    tube(metal, c, 34, joint - 8, 11.1);
    tube(metal, c, joint - 10, pivot[1] - 44, 7.9);
    clutch(metal, dark, [0, joint, dz], 15.5);
    yoke(metal, dark, pivot, [0, 1, 0]);
    return { metal, dark, rubber };
  }
  // The boom: from the clip back and down to the upright, and on past it to its weight.
  const { reach, slope, tail } = BOOM, back = [0, -Math.sin(slope), Math.cos(slope)], start = pivot.map((v, i) => v + back[i] * 38);
  const at = (d) => pivot.map((v, i) => v + back[i] * d), cross = reach / Math.cos(slope), hinge = at(cross);
  yoke(metal, dark, pivot, back.map((v) => -v));
  metal.bar([start, at(cross + tail)], 4.8, { around: 20 });
  const weight = placed(at(cross + tail), back, [1, 0, 0]);
  dark.lathe([[[7, -16], [15, -14], [17, -11], [17, 34], [15, 39], [8, 41]], [[8, 41], [0, 41]], [[7, -16], [0, -16]]], { to: weight, around: 40 });
  // The head it slides and tips in.
  dark.lathe([[[15, -9], [16.4, -8], [16.4, 8], [15, 9]], [[15, 9], [0, 9]], [[15, -9], [0, -9]]], { to: placed([14, hinge[1], hinge[2]], [1, 0, 0]), around: 36 });
  dark.lathe([[[9.6, -17], [10, -16], [10, 16], [9.6, 17]], [[9.6, 17], [4.8, 17.4]], [[9.6, -17], [4.8, -17.4]]], { to: placed(hinge, back), around: 28 });
  dark.plate(Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * 2 * Math.PI, r = 17 + 3 * Math.cos(a * 4); return [r * Math.cos(a), r * Math.sin(a)]; }), [[[1.5, 0], [0, 1.4], [0, 9], [1.8, 11]]], { to: placed([25, hinge[1], hinge[2]], [1, 0, 0]), bottom: true });
  dark.lathe([[[9.8, -34], [11, -33], [11, -8], [9, -4]]], { to: placed([14, hinge[1], hinge[2]], [0, 1, 0]), around: 28 });
  const post = [14, 0, hinge[2]], joint = Math.min(hinge[1] - 160, Math.max(620, hinge[1] * 0.6));
  tube(metal, post, joint - 10, hinge[1] - 30, 7.9);
  tube(metal, post, 118, joint - 8, 11);
  clutch(metal, dark, [post[0], joint, post[2]], 15.5);
  // The tripod: a hub, three legs folded out of it and a foot on each.
  dark.lathe([[[13, 96], [22, 99], [23, 104], [23, 132], [20, 138], [12.4, 140]], [[13, 96], [0, 96]]], { to: placed(post, [0, 1, 0]), around: 40 });
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / 3, d = [Math.cos(a), 0, Math.sin(a)], out = (r, y) => [post[0] + d[0] * r, y, post[2] + d[2] * r];
    dark.plate(roundedRect(26, 17, 5), [[[0.6, -7], [0, -6.4], [0, 6.4], [0.6, 7]]], { to: placed(out(30, 116), [-d[2], 0, d[0]], [d[0], -0.3, d[2]]), bottom: true });
    metal.bar([out(30, 115), out(322, 13)], 6.6, { around: 18 });
    rubber.bar(spline([out(300, 20.6), out(325, 11.8), out(340, 8.4)], 5), (t) => 8.4 - 1.2 * t ** 3, { around: 16 });
    screw(metal, dark, out(30, 116).map((v, k) => v + [-d[2], 0, d[0]][k] * 6.8), [-d[2], 0, d[0]], 4.4, i);
  }
  return { metal, dark, rubber };
}

/** The cable from the tail of a microphone on its stand: down in a loop, round the tube, and away over the floor. */
export function buildCable(kind, height, length) {
  const s = new Solid(), plug = new Solid(), tip = length - BALL_DROP, c = Math.cos(TILT), sn = Math.sin(TILT), [dy, dz] = swivel(length);
  const tail = [0, height - tip * sn, tip * c], out = [0, -sn, c], at = (d) => tail.map((v, i) => v + out[i] * d);
  plug.lathe([[[9, -1], [9.4, 0], [9.4, 34], [8.6, 36]], [[8.6, 36], [6.8, 37], [5.6, 58], [3.6, 60]]], { to: placed(tail, out), around: 32 });
  const straight = kind === 'straight', x = straight ? 0 : 14, z = straight ? dz : dz + BOOM.reach, r = straight ? 14.6 : 14.4;
  const turns = [];
  if (straight) {
    const y0 = height + dy - 300, y1 = 210, n = 3.8;
    for (const t of steps(0, 1, 72)) { const a = 0.6 + t * n * 2 * Math.PI; turns.push([x + r * Math.cos(a), y0 + (y1 - y0) * t, z + r * Math.sin(a)]); }
    turns.push([x + 34, 110, z + 24], [x + 78, 44, z + 50], [x + 134, 9, z + 82]);
  } else {
    // (Along the boom, twice round it, then down the upright.)
    const k = Math.tan(BOOM.slope), low = height + dy;
    for (const t of steps(0, 1, 40)) { const d = 110 + t * 330, a = 1.9 + t * 3 * 2 * Math.PI; turns.push([8.2 * Math.cos(a), low - d * k + 8.2 * Math.sin(a), dz + d]); }
    turns.push([-24, low - 235, z - 16]);
    for (const t of steps(0, 1, 60)) { const a = Math.PI + t * 3 * 2 * Math.PI; turns.push([x + r * Math.cos(a), low - 330 + (230 - low + 330) * t, z + r * Math.sin(a)]); }
    turns.push([x - 70, 120, z + 40], [x - 130, 40, z + 70], [x - 190, 9, z + 90]);
  }
  const [ex, , ez] = turns[turns.length - 1], m = straight ? 1 : -1;
  const floor = [[60, 60], [150, 95], [255, 60], [300, -40], [235, -120], [140, -95], [120, 0], [205, 85], [340, 110], [470, 60]].map(([a, b], i) => [ex + m * a, i === 7 ? 11 : 4, ez + b]);
  s.bar(spline([at(56), at(78), at(120).map((v, i) => v - [0, 60, 0][i]), ...turns, ...floor], 7), 3.1, { around: 8 });
  return { cable: s, plug };
}
