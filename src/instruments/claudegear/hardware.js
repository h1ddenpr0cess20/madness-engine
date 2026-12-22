import { screw, strapButton } from '../fittings.js';
import { circle, inward, placed, roundedRect, Solid, spline, steps } from '../shape.js';
import { backAt, frontAt } from './body.js';
import {
  BODY_BOTTOM, BODY_OUTLINE, HEADSTOCK_THICKNESS, INCH, JACK_AT, onHead, POST_RADIUS, POSTS, SCALE, STRINGS, stringX, stringZ, TOP,
} from './layout.js';

const UP = [0, 0, 1], DOWN = [0, 0, -1];
const headDir = (d) => { const o = onHead([0, 0, 0]); return onHead(d).map((v, i) => v - o[i]); };

/** The cast bridge: a deep tray in one piece, each string over a saddle of its own in its own channel, hooked in behind. */
function buildBridge(metal, dark) {
  const z0 = TOP - 0.2, w = 80, low = -27, high = 29, mid = (low + high) / 2;
  metal.plate(roundedRect(w, high - low, 5).map(([x, y]) => [x, y + mid]), [[[0, z0], [0, z0 + 2.6]], [[0, z0 + 2.6], [0.4, z0 + 3.2], [1, z0 + 3.5]]]);
  // The block across the back that the strings are hooked in, and the walls between them.
  metal.plate(roundedRect(w - 2, 13, 2.6).map(([x, y]) => [x, y + low + 7.5]), [[[0, z0 + 3], [0, z0 + 12]], [[0, z0 + 12], [0.8, z0 + 13.6], [2.4, z0 + 14.2]]]);
  for (let i = 0; i <= 4; i++) {
    const x = (i - 2) * 19;
    metal.plate(spline([[low + 9, 3], [low + 9, 14], [-6, 13.4], [8, 9.6], [20, 5.4], [27, 3]], 4).map(([y, z]) => [y, z0 + z]), [[[0.5, -1.6], [0, -1.1], [0, 1.1], [0.5, 1.6]]], { to: placed([x, 0, 0], [1, 0, 0], [0, 1, 0]), bottom: true });
  }
  for (let i = 0; i < 4; i++) {
    const r = (STRINGS[i].gauge * INCH) / 2, x = stringX(i, 0), seat = stringZ(i, 0) - r, set = [-2.4, -1.2, 0, 1][i], half = 7.6;
    const floor = z0 + 3.4;
    // The saddle: a barreled block with the string's groove over it.
    const top = [[-11, floor], [-11, seat - 3.2], [-10, seat - 2.1], [-5, seat - 1], [-1.4, seat - 0.15], [0, seat], [1.6, seat - 0.5], [3.4, seat - 2.4], [4, seat - 4], [4, floor]].map(([y, z]) => [y + set, z]);
    metal.grid(steps(-1, 1, 14).map((t) => top.map(([y, z], k) => [x + t * half, y, k === 0 || k === top.length - 1 ? z : z - 1.8 * Math.abs(t) ** 3 - (Math.abs(t) < 0.16 ? 0.5 * r : 0)])), { core: [x, set - 4, floor + 2] });
    for (const m of [-1, 1]) {
      metal.mesh(top.map(([y, z], k) => [x + m * half, y, k === 0 || k === top.length - 1 ? z : z - 1.8]), top.slice(2).map((_, k) => [0, k + 1, k + 2]), { core: [x, set - 4, floor + 2] });
      dark.plate(circle(1.35, 10), [[[0, 0], [0, 0.1]]], { to: placed([x + m * 5.1, set - 6.6, seat - 2], [m * 0.12, -0.12, 1]) });
      metal.lathe([[[2, 0], [2, 0.7], [1.5, 1.1]], [[1.5, 1.1], [0, 1.1]]], { to: placed([x + m * 5.1, set - 6.6, seat - 2.6], [m * 0.12, -0.12, 1]), around: 12 });
    }
    // Its length screw through the block, and the slot the string's ball drops into.
    metal.bar([[x + 5.4, low + 8, floor + 3], [x + 5.4, set - 10, floor + 3]], 1.4, { around: 8 });
    screw(metal, dark, [x + 5.4, low + 0.9, floor + 3], [0, -1, 0], 2.5, i);
    dark.plate(roundedRect(r * 2 + 1.4, 12.6, 1), [[[0, 0], [0, 0.08]]], { to: placed([x, low + 7.5, z0 + 14.15], UP) });
    dark.plate(circle(4.1, 18), [[[0, 0], [0, 0.08]]], { to: placed([x, low + 7, z0 + 14.18], UP) });
  }
  for (const m of [-1, 1]) for (const y of [high - 4.5]) screw(metal, dark, [m * 28.5, y, z0 + 3.4], UP, 3, m);
  screw(metal, dark, [0, high - 4.5, z0 + 3.4], UP, 3, 1);
}

/** The sealed tuners, two a side: posts with bushings, cast cases behind, and big rounded buttons. */
function buildTuners(metal, dark) {
  const up = headDir(UP), down = up.map((v) => -v), along = headDir([0, 1, 0]);
  POSTS.forEach(([x, v], i) => {
    const m = i < 2 ? -1 : 1, way = m < 0 ? -0.12 : 0.1, out = headDir([m * Math.cos(way), Math.sin(Math.abs(way)) * 0.6, 0]), post = onHead([x, v, 0]);
    metal.lathe([[[10, 0], [10, 0.9], [9.2, 1.7], [7, 2]], [[7, 2], [7, 3.4], [6.2, 4], [POST_RADIUS, 4.1]]], { to: placed(post, up, along), around: 32 });
    metal.lathe([[[POST_RADIUS, 0], [POST_RADIUS, 6], [POST_RADIUS - 0.8, 8.5], [POST_RADIUS - 0.8, 13], [POST_RADIUS + 0.7, 16.5], [POST_RADIUS + 0.7, 18.4], [POST_RADIUS, 19]], [[POST_RADIUS, 19], [1.8, 19]]], { to: placed(post, up, along), around: 28 });
    dark.plate(circle(1.9, 16), [[[0, 18.7], [0, 18.95]]], { to: placed(post, up, along) });
    dark.plate(roundedRect(2.9, 2 * POST_RADIUS + 1.44, 0.2, 1), [[[0, 14], [0, 19.03]]], { to: placed(post, up, out) });
    const back = onHead([x, v, -HEADSTOCK_THICKNESS]), case_ = placed(back, down, out);
    metal.plate(spline([[-12, 0], [-9, -10], [2, -12.4], [12, -9.4], [16, 0], [12, 9.4], [2, 12.4], [-9, 10]], 6, true), [[[0, -0.4], [0, 6.2]], [[0, 6.2], [0.7, 8], [2.2, 9.4], [4.4, 10]]], { to: case_ });
    dark.plate(roundedRect(5.4, 0.9, 0.1, 1), [[[0, 9.8], [0, 10.05]]], { to: case_ });
    const at = (d, h = -HEADSTOCK_THICKNESS - 5) => onHead([x, v, h]).map((q, k) => q + out[k] * d);
    const edge = (m < 0 ? 38 : 35) - Math.abs(x) + 10;
    metal.lathe([[[4.6, 12], [4.6, 17], [3.4, 19]], [[2.6, 14], [2.6, edge]], [[3.4, edge - 5], [4.2, edge - 3], [3.6, edge + 1]]], { to: placed(at(0), out, along), around: 18 });
    // The button: a rounded paddle, thick in the middle, wider at its end.
    const flat = placed(at(edge + 9.5), out, along), rows = steps(-1, 1, 16).map((t) => {
      const c = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 3.2)), wide = 11.5 + 2.4 * t;
      return Array.from({ length: 28 }, (_, j) => { const a = (j / 28) * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a); return flat([wide * c * Math.sign(ca) * Math.abs(ca) ** 0.9, 3.6 * c ** 0.8 * Math.sign(sa) * Math.abs(sa) ** 0.8, 10.5 * t]); });
    });
    metal.grid(rows, { closed: true, core: at(edge + 9.5) });
  });
}

/** A knob: a turned barrel with a knurled side and a domed cap, and the line that shows where it is set. */
export function buildKnob() {
  const body = new Solid(), mark = new Solid();
  body.lathe([[[9.6, 0], [9.6, 1], [9.2, 1.6]]], { around: 48 });
  body.lathe([[[9.2, 1.6], [9.05, 13.4]]], { around: 200, ripple: (a) => 1 - 0.02 * Math.abs(Math.sin(a * 25)) });
  body.lathe([[[9.05, 13.4], [8.8, 14.4], [8, 15.1]], [[8, 15.1], [7.4, 14.8], [4, 15.3], [0, 15.5]]], { around: 48 });
  mark.plate(roundedRect(1.2, 6, 0.5, 3).map(([x, y]) => [x, y + 5]), [[[0, 14.9], [0, 15.35]]]);
  return { body, mark };
}
/** A mini toggle's lever about its pivot, up z, and the nut it stands in. */
export function buildToggle() {
  const nut = new Solid(), lever = new Solid();
  nut.lathe([[[5.4, 0], [5.4, 2]], [[5.4, 2], [3.2, 2]]], { around: 6 });
  nut.lathe([[[3.1, 0], [3.1, 4], [2.6, 4.4]], [[2.6, 4.4], [0, 4.4]]], { around: 20 });
  lever.lathe([[[1.1, 2], [1.3, 8], [1.7, 12], [1.5, 13.2], [0, 13.8]]], { around: 14 });
  return { nut, lever };
}

const near = (at) => { let best = 0; BODY_OUTLINE.forEach((p, i) => { if (Math.hypot(p[0] - at[0], p[1] - at[1]) < Math.hypot(BODY_OUTLINE[best][0] - at[0], BODY_OUTLINE[best][1] - at[1])) best = i; }); return best; };
/** Where the strap's ends sit: the neck of each button, and the way it stands out. */
export const BUTTONS = Object.freeze({ horn: { at: [-113.4, 430, -1.5], dir: [-0.06, 1, 0] }, end: { at: [2, BODY_BOTTOM + 2.4, 0], dir: [0, -1, 0] } });

/** Everything of metal but the strings: { metal, dark, cover (the plates on the back) }. */
export function buildHardware() {
  const metal = new Solid(), dark = new Solid(), cover = new Solid();
  buildBridge(metal, dark);
  buildTuners(metal, dark);
  for (const b of Object.values(BUTTONS)) strapButton(metal, dark, b.at, b.dir);
  // The jack, a barrel let into the edge under the controls.
  const i = near(JACK_AT), p = BODY_OUTLINE[i], n = inward(BODY_OUTLINE)[i], out = [-n[0], -n[1], 0], to = placed([p[0] - out[0] * 0.8, p[1] - out[1] * 0.8, -3], out);
  metal.lathe([[[9, 0], [9, 1.4], [8.2, 2.2]], [[8.2, 2.2], [6.4, 2.2], [6.2, 3], [4.4, 3]]], { to, around: 32 });
  dark.plate(circle(4.4, 20), [[[0, 2.6], [0, 2.95]]], { to });
  // The neck's bolts, each in a ferrule of its own, following the sculpted heel.
  for (const [x, y] of [[-19, 218], [16, 216], [-19, 262], [11, 254]]) {
    const z = backAt(x, y);
    metal.lathe([[[7.4, -0.6], [7.4, 0.5], [6.6, 1.1], [5.2, 1.1]]], { to: placed([x, y, z], DOWN), around: 28 });
    screw(metal, dark, [x, y, z - 0.5], DOWN, 4.6, x + y);
  }
  // Two covers on the back: the controls' cavity, and the box its battery goes in.
  const down = ([x, y, z]) => [x, y, -TOP - z];
  cover.plate(spline([[62, 96], [92, 100], [121, 84], [142, 52], [144, 24], [128, 0], [98, -14], [70, -10], [56, 14], [54, 60]], 6, true), [[[0, -0.4], [0, 1]], [[0, 1], [0.7, 1.7]]], { to: down });
  cover.plate(roundedRect(64, 40, 4).map(([x, y]) => [x - 4, y + 18]), [[[0, -0.4], [0, 1.2]], [[0, 1.2], [0.9, 2.1]]], { to: down });
  cover.plate(roundedRect(16, 7, 2).map(([x, y]) => [x - 4, y + 34]), [[[0, 2], [0, 3]], [[0, 3], [0.6, 3.6]]], { to: down });
  for (const [x, y] of [[66, 88], [118, 79], [138, 26], [98, -8], [61, 18]]) screw(metal, dark, [x, y, -TOP - 1.6], DOWN, 2.7, x);
  return { metal, dark, cover };
}
/** Where each knob and toggle stands on the front. */
export const seatOf = ([x, y]) => [x, y, frontAt(x, y)];

/** The four strings from the bridge over the nut to their posts, with their turns round them. */
export function buildStrings() {
  const wound = new Solid(), silk = new Solid();
  STRINGS.forEach((s, i) => {
    const r = (s.gauge * INCH) / 2, seat = stringZ(i, 0), nut = stringZ(i, SCALE), around = 12, x = (y) => stringX(i, y), set = [-2.4, -1.2, 0, 1][i];
    wound.bar(spline([[x(0), -24, TOP + 12.4], [x(0), -14 + set, TOP + 13], [x(0), -5 + set, seat - 0.8], [x(0), set, seat]], 4), r, { around });
    wound.bar([[x(0), set, seat], [x(SCALE), SCALE, nut]], r, { around });
    const [px, v] = POSTS[i], m = i < 2 ? 1 : -1, wrap = 13 - r, k = POST_RADIUS - 0.8 + r * 0.92, meet = onHead([px + m * k, v, wrap]);
    silk.bar([[x(SCALE), SCALE, nut], [x(SCALE) * 1.005, SCALE + 3.6, nut - 0.6], meet], r * 0.96, { around });
    const turns = 2.2;
    silk.bar(steps(0, 1, 60).map((t) => { const a = (m > 0 ? 0 : Math.PI) + m * t * turns * 2 * Math.PI; return onHead([px + k * Math.cos(a), v + k * Math.sin(a), Math.max(5 + r, wrap - t * turns * 2 * r * 0.75)]); }), r * 0.92, { around: 10 });
  });
  return { wound, silk };
}
