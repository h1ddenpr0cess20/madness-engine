import { circle, placed, roundedRect, Solid, spline, steps } from '../shape.js';
import { along, cymbalShape, hatsApart, STICK, THRONE } from './layout.js';
import { frameOf, gather, wing } from './shells.js';

const UP = [0, 1, 0];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
const sub = (a, b) => a.map((v, i) => v - b[i]);

/** A tube of radius `r` between two points, with a bead round its open top. */
const tube = (metal, a, b, r) => metal.bar([a, along(a, sub(b, a), 0.5), b], r, { around: 20 });
/** The clamp where one tube slides into another at `at`, its wing bolt out along `side`. */
function clampAt(metal, at, r, side = [0, 0, 1]) {
  metal.lathe([[[r + 1, -26], [r + 4.6, -24], [r + 5.4, -20], [r + 5.4, 12], [r + 4, 16], [r - 2, 17]]], { to: placed(at, UP), around: 24 });
  wing(metal, placed(along(at, side, r + 4), side));
}
/** A flat strut from `a` to `b`, `w` wide and `t` thick, its flat facing `face`. */
function strut(metal, a, b, w, t, face) {
  const d = sub(b, a), l = Math.hypot(...d);
  metal.plate(roundedRect(l + w, w, w / 2 - 0.05, 5), [[[0.4, -t / 2], [0, -t / 2 + 0.4], [0, t / 2 - 0.4], [0.4, t / 2]]], { to: placed(along(a, d, 0.5), face, d), bottom: true });
}
/** A double-braced tripod at `base`: three legs of paired struts from a collar `high` up, feet `spread` out, turned by `turn`. */
export function tripod(of, base, { high = 330, spread = 265, turn = 0, r = 14, legs = 3, low = 74 } = {}) {
  const metal = of('metal'), at = (h) => [base[0], h, base[2]];
  metal.lathe([[[r + 1, -16], [r + 8, -13], [r + 8, 13], [r + 1, 16]]], { to: placed(at(high), UP), around: 28 });
  metal.lathe([[[r + 1, -13], [r + 8, -10], [r + 8, 10], [r + 1, 13]]], { to: placed(at(low), UP), around: 28 });
  for (let i = 0; i < legs; i++) {
    const a = turn + (i / 3) * 2 * Math.PI, out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]];
    const hip = along(at(high), out, r + 10), foot = along([base[0], 13, base[2]], out, spread), knee = along(hip, sub(foot, hip), 0.56), hub = along(at(low), out, r + 10);
    for (const m of [-1, 1]) {
      strut(metal, along(hip, side, m * 8.5), along(foot, side, m * 8.5), 13, 2.4, side);
      strut(metal, along(hub, side, m * 5), along(knee, side, m * 5), 12, 2.2, side);
    }
    for (const p of [hip, hub, knee]) metal.bar([along(p, side, -12), along(p, side, 12)], 3.2, { around: 10 });
    of('rubber').lathe([[[9, 14], [13, 11], [15, 3], [14, -13]], [[14, -13], [0, -13]]], { to: placed(foot, UP), around: 20 });
  }
}

/** A cymbal's own shape, about the middle of its bell where it hangs: [the cup, the bow, the edge], z up. */
export function buildCymbal(r) {
  const solid = new Solid(), { bell, cup, bow, thick } = cymbalShape(r), hole = 6;
  const top = [
    ...steps(0, 1, 9).map((t) => { const q = hole + (bell - hole) * t; return [q, -cup * (1 - Math.cos((t * Math.PI) / 2) * 0.96) - 0.2 * t]; }),
    ...steps(0, 1, 26).slice(1).map((t) => [bell + (r - bell) * t, -cup - bow * (0.42 * t + 0.58 * t ** 1.9)]),
  ];
  const n = 120, uv = (row) => (p, i, j) => { const q = row[i][0] / r, a = (j / n) * 2 * Math.PI; return [0.5 + 0.5 * q * Math.cos(a), 0.5 + 0.5 * q * Math.sin(a)]; };
  const ring = ([q, z]) => circle(q, n).map(([x, y]) => [x, y, z]);
  solid.grid(top.map(ring), { closed: true, core: [0, 0, -400], uv: uv(top) });
  const under = top.map(([q, z], i) => [q, z - thick * (1 - 0.35 * (i / top.length))]);
  solid.grid(under.map(ring), { closed: true, core: [0, 0, 400], uv: uv(under) });
  solid.grid([ring(top[top.length - 1]), ring(under[under.length - 1])], { closed: true, core: [0, 0, top[top.length - 1][1]], uv: () => [0.99, 0.5] });
  solid.grid([ring(top[0]), ring(under[0])], { closed: true, core: [40, 0, 0], uv: () => [0.5, 0.5] });
  return solid;
}

/** The stands that do not move: the cymbals', the snare's basket, the hi-hat's, the throne's legs, and the pedals' frames. */
export function buildStands(layout, pedals) {
  const { of, solids } = gather(), metal = of('metal'), { drums, cymbals } = layout;
  for (const name of ['crash', 'ride']) {
    const { at, up, base } = cymbals[name], tilter = along(at, up, -62), out = unit([base[0] - at[0], 0, base[2] - at[2]]), h = tilter[1];
    tripod(of, base, { high: 360, spread: 285, turn: name === 'crash' ? 0.2 : 2.3 });
    // Two sections of tube, leaning in the last of them to the tilter under the bell.
    tube(metal, [base[0], 45, base[2]], [base[0], 620, base[2]], 14);
    clampAt(metal, [base[0], 620, base[2]], 14, out);
    const neck = [base[0], h - 34, base[2]];
    tube(metal, [base[0], 600, base[2]], neck, 10.5);
    metal.bar(spline([neck, [base[0], h - 12, base[2]], [(base[0] + tilter[0]) / 2, h, (base[2] + tilter[2]) / 2], tilter], 6), 6.5, { around: 14 });
    const across = unit([up[2], 0, -up[0]]);
    metal.lathe([[[0.1, -13], [15, -13], [17, -11], [17, 11], [15, 13], [0.1, 13]]], { to: placed(tilter, across), around: 28 });
    wing(metal, placed(along(tilter, across, 13), across));
    metal.bar([along(tilter, up, 6), along(at, up, 34)], 4, { around: 12 });
    metal.lathe([[[4, -26], [14, -25], [16, -21.5], [16, -20]], [[16, -20], [4, -20]]], { to: placed(at, up), around: 24 });
    of('felt').lathe([[[4, -20], [17, -19], [18, -14], [17, -8], [5, -5]]], { to: placed(at, up), around: 24 });
    of('felt').lathe([[[5, 1], [16, 2], [17.5, 6], [16, 10.5], [4, 11]]], { to: placed(at, up), around: 24 });
    metal.lathe([[[4, 11], [11, 11.5], [11, 13], [4, 13.5]]], { to: placed(at, up), around: 24 });
    wing(metal, placed(along(at, up, 10), up));
  }

  // The snare's: a basket of three arms that grip its bottom hoop.
  const { snare } = drums, D = frameOf(snare), middle = D([0, 0, -snare.depth - 118]), base = [middle[0], 0, middle[2]];
  tripod(of, base, { high: 205, spread: 225, turn: 0.52, r: 13 });
  tube(metal, [base[0], 40, base[2]], [base[0], middle[1] - 58, base[2]], 13);
  clampAt(metal, [base[0], 300, base[2]], 13, [1, 0, 0]);
  metal.lathe([[[0.1, -24], [17, -22], [20, -16], [20, 10], [15, 18], [0.1, 20]]], { to: placed(along(middle, UP, -42), snare.up), around: 28 });
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i / 3) * 2 * Math.PI, q = snare.r + 6, at = (k, z) => D([q * k * Math.cos(a), q * k * Math.sin(a), -snare.depth + z]);
    metal.bar(spline([along(middle, UP, -38), at(0.3, -122), at(0.8, -72), at(1.04, -34), at(1.08, 2)], 7), 5.2, { around: 12 });
    of('rubber').bar(spline([at(1.05, -30), at(1.1, -12), at(1.11, 6), at(1.1, 20), at(1.05, 27)], 5), 8.6, { around: 14 });
  }

  // The hi-hat's: its tube over the rod, the spring's housing, two legs clear of the pedal, and the cup the bottom one sits in.
  const hat = cymbals.hihat, [hx, hy, hz] = hat.at, p = pedals.hihat, seat = hy - hatsApart() - 6;
  tripod(of, [hx, 0, hz], { high: 370, low: 205, spread: 285, turn: Math.atan2(p.dir[2], p.dir[0]) - Math.PI / 3, legs: 2 });
  tube(metal, [hx, 168, hz], [hx, 470, hz], 14);
  clampAt(metal, [hx, 470, hz], 14, unit([1, 0, 0.4]));
  tube(metal, [hx, 455, hz], [hx, seat - 20, hz], 10.5);
  metal.lathe([[[10, -24], [22, -14], [27, -8], [27, -5]], [[27, -5], [4, -5]]], { to: placed([hx, seat, hz], UP), around: 28 });
  of('felt').lathe([[[4, -5], [19, -5], [20, -1], [18, 4], [5, 5]]], { to: placed([hx, seat, hz], UP), around: 24 });
// (A yoke stands it over the footboard's toe, on a plate that runs back to the heel.)
  const wide = [p.dir[2], 0, -p.dir[0]];
  metal.plate([[-56, 0], [-46, 0], [-42, 130], [-26, 152], [26, 152], [42, 130], [46, 0], [56, 0], [54, 138], [32, 170], [18, 180], [-18, 180], [-32, 170], [-54, 138]], [[[1.5, -9], [0, -7.5], [0, 7.5], [1.5, 9]]], { to: placed([hx, 3, hz], p.dir, wide), bottom: true });
  metal.plate(roundedRect(p.length + 40, 26, 8), [[[0, 0], [0, 4]], [[0, 4], [1, 5]]], { to: placed([hx - p.dir[0] * 118, 0, hz - p.dir[2] * 118], UP, p.dir) });
  metal.plate(roundedRect(112, 26, 5), [[[0, 0], [0, 5]], [[0, 5], [1, 6]]], { to: placed([hx, 0, hz], UP, wide) });

  // The kick pedal's frame: its plate on the floor, two posts, the axle across them, the clamp on the hoop, and the spring.
  const k = pedals.kick, [ax, ay, az] = k.axle;
  metal.plate(roundedRect(74, k.length + 118, 8), [[[0, 0], [0, 5]], [[0, 5], [1, 6]]], { to: placed([k.heel[0], 0, k.heel[2] + (k.length + 118) / 2 - 58], UP, [1, 0, 0]) });
  for (const m of [-1, 1]) {
    metal.plate([[-19, 0], [19, 0], [15, 40], [11, ay + 4], [6, ay + 14], [-6, ay + 14], [-11, ay + 4], [-15, 40]], [[[1.5, -6], [0, -4.5], [0, 4.5], [1.5, 6]]], { to: placed([ax + m * 54, 2, az], [m, 0, 0], [0, 0, -m]), bottom: true });
    metal.lathe([[[11, 0], [11, 5], [9, 7], [0, 7.5]]], { to: placed([ax + m * 59, ay, az], [m, 0, 0]), around: 20 });
  }
  metal.bar([[ax - 58, ay, az], [ax + 82, ay, az]], 5, { around: 14 });
  metal.plate(roundedRect(62, 78, 7), [[[0, 0], [0, 7]], [[0, 7], [1.5, 9]]], { to: placed([ax, 4, az + 38], UP, [1, 0, 0]) });
  of('rubber').plate(roundedRect(44, 26, 4), [[[0, 0], [0, 6]]], { to: placed([ax, 12, az + 62], UP, [1, 0, 0]) });
  wing(metal, placed([ax + 32, 9, az + 30], [1, 0.3, 0]));
  metal.bar(steps(0, 1, 150).map((t) => [ax + 82 + 8 * Math.cos(t * 28 * Math.PI), 52 + t * 96, az + 8 * Math.sin(t * 28 * Math.PI)]), 1.3, { around: 5 });
  metal.bar([[ax + 82, 30, az], [ax + 82, 54, az]], 2.6, { around: 8 });
  metal.plate(roundedRect(36, 14, 6), [[[0, -3], [0, 3]]], { to: placed([ax + 72, 32, az], UP, [1, 0, 0]), bottom: true });
  metal.bar([[ax + 82, 146, az], [ax + 82, ay + 2, az]], 2.6, { around: 8 });

  tripod(of, [0, 0, 0], { high: 215, spread: 235, turn: -Math.PI / 2, r: 15 });
  tube(metal, [0, 40, 0], [0, 330, 0], 15);
  clampAt(metal, [0, 330, 0], 15, [0, 0, -1]);
  return solids;
}

/** A footboard from its heel hinge at the origin, running along x and up z at no slope: { metal, dark, rubber }. `toe` is where its chain is tied. */
export function buildFootboard({ length, width }, name) {
  const { of, solids } = gather(), metal = of('metal'), half = width / 2;
  const outline = [[4, -half * 0.86], [length * 0.62, -half], [length * 0.9, -half * 0.84], [length, -half * 0.45], [length, half * 0.45], [length * 0.9, half * 0.84], [length * 0.62, half], [4, half * 0.86]];
  metal.plate(spline(outline, 5, true).map(([x, y]) => [Math.max(3, x), y]), [[[0, 0], [0, 4.4]], [[0, 4.4], [1.4, 5.8]]], { bottom: true });
  // Ribs across it for the sole, and a panel with the name let in between.
  for (let i = 0; i < 9; i++) if (i < 3 || i > 5) of('dark').plate(roundedRect(5, width * 0.66, 2.4), [[[0, 5.6], [0, 6.9]], [[0, 6.9], [0.8, 7.6]]], { to: ([x, y, z]) => [x + length * (0.16 + i * 0.09), y, z] });
  of('dark').plate(roundedRect(length * 0.2, width * 0.62, 6), [[[0, 5.6], [0, 6.2]]], { to: ([x, y, z]) => [x + length * 0.52, y, z] });
  metal.bar([[0, -half * 0.8, 1], [0, half * 0.8, 1]], 4.4, { around: 14 });
  if (name === 'hihat') metal.plate(roundedRect(18, width * 0.7, 3), [[[0, -4], [0, 0.5]]], { to: ([x, y, z]) => [x + length - 12, y, z], bottom: true });
  return solids;
}
/** The heel plate a footboard is hinged to, behind the hinge: along x like the footboard, on the floor `down` below it. */
export function buildHeel({ width }, down) {
  const { of, solids } = gather();
  of('metal').plate(roundedRect(74, width * 0.86, 12), [[[0, 0], [0, down - 1]], [[0, down - 1], [2, down + 1.5], [5, down + 2.4]]], { to: ([x, y, z]) => [x - 40, y, z - down] });
  for (const y of [-1, 0, 1]) of('dark').plate(roundedRect(40, 6, 2.9), [[[0, 2.2], [0, 3.4]]], { to: ([x, q, z]) => [x - 40, q + y * 17, z] });
  return solids;
}
/** One link of the roller chain, at the origin, the chain running along z. */
export function buildLink() {
  const metal = new Solid();
  metal.bar([[-3.6, 0, 0], [3.6, 0, 0]], 3, { around: 10 });
  for (const m of [-1, 1]) metal.plate(roundedRect(12.5, 6.4, 3.1, 4), [[[0, 0], [0, 1.1]]], { to: ([x, y, q]) => [m * (3.8 + q), y, x], bottom: true });
  return metal;
}
export const LINK = 9.5;
/** The beater on its axle (the origin, across x): the shaft up z, the felt's face toward y, and the cam the chain runs on. */
export function buildBeater() {
  const { of, solids } = gather(), metal = of('metal');
  metal.bar([[0, 0, -26], [0, 0, 158]], 4, { around: 12 });
  metal.lathe([[[0.1, -13], [11, -13], [12.5, -11], [12.5, 11], [11, 13], [0.1, 13]]], { to: placed([0, 0, 0], [1, 0, 0]), around: 24 });
  metal.lathe([[[4, 0], [8, 1], [8, 15], [4, 16]]], { to: placed([0, 0, 42], [0, 0, 1]), around: 18 });
  metal.plate([...steps(-2.5, 0.75, 16).map((a) => [31 * Math.cos(a), 31 * Math.sin(a)]), [6, 9], [-9, 2]], [[[1, -7], [0, -6], [0, 6], [1, 7]]], { to: ([x, y, z]) => [z, -x, y], bottom: true });
  of('felt').lathe([[[0, 27], [12, 26.5], [21, 24], [25, 18]], [[25, 18], [25, -14]], [[25, -14], [21, -19], [0, -20]]], { to: placed([0, 0, 168], [0, 1, 0]), around: 32 });
  metal.lathe([[[9, -19.6], [9, -22], [6, -23.5], [0, -23.5]]], { to: placed([0, 0, 168], [0, 1, 0]), around: 20 });
  return solids;
}
/** What moves with the hats' rod, about the bell of the top one: the rod, the clutch and its felts. */
export function buildClutch(layout) {
  const { of, solids } = gather(), metal = of('metal'), high = layout.cymbals.hihat.at[1];
  metal.bar([[0, 0, -high + 98], [0, 0, 118]], 3, { around: 10 });
  metal.lathe([[[5.6, -12], [5.6, 34]], [[10, 12], [10, 16], [5.6, 17]], [[9.5, 24], [11, 26], [11, 40], [9.5, 42], [3, 42]]], { around: 20 });
  metal.lathe([[[5, -17], [9, -16.5], [9, -11.5], [5, -11]]], { around: 6 });
  of('felt').lathe([[[5, 1], [14, 2], [15, 5.5], [14, 9], [5, 10]]], { around: 24 });
  of('felt').lathe([[[5, -11], [13, -10.4], [13, -4], [5, -2.5]]], { around: 24 });
  wing(metal, placed([0, 10, 33], [0, 1, 0], [1, 0, 0]), 0.8);
  return solids;
}

/** The throne's seat and the post it goes up and down on, the top of the cushion at the origin. */
export function buildSeat() {
  const { of, solids } = gather(), { r, pad } = THRONE;
  of('cushion').lathe([[[0, 0], [r * 0.5, -0.6], [r * 0.8, -3], [r * 0.93, -9], [r * 0.985, -18], [r, -30], [r, -pad + 26], [r * 0.985, -pad + 10], [r * 0.95, -pad]]], { around: 72 });
  for (const [z, q] of [[-13, 0.968], [-pad + 13, 0.99]]) of('piping').bar(circle(r * q, 72).concat([[r * q, 0]]).map(([x, y]) => [x, y, z]), 3, { around: 8 });
  of('dark').plate(circle(r * 0.95, 48), [[[0, -pad - 9], [0, -pad]]], { bottom: true });
  of('metal').lathe([[[34, -pad - 9], [34, -pad - 13], [18, -pad - 22], [18, -pad - 62], [12.4, -pad - 64], [12.4, -pad - 150]]], { around: 28 });
  wing(of('metal'), placed([0, -17, -pad - 42], [0, -1, 0]));
  return solids;
}

/** A stick, its tip's end at the origin and its butt down −z: { wood, tip, mark }. */
export function buildStick() {
  const wood = new Solid(), tip = new Solid(), { length, r } = STICK, uv = ([x, y, z]) => [(x + y) / 400 + 0.2, z / 400];
  tip.lathe([[[0, 0], [2.6, -0.6], [4.5, -3], [5.2, -6.4], [4.7, -10], [3.4, -12.6], [2.8, -14]]], { around: 20, uv });
  wood.lathe([[[2.8, -13.6], [3, -16], [4.3, -34], [6.2, -74], [r, -104], [r, -length + 5], [r * 0.92, -length + 2], [r * 0.7, -length + 0.5], [0, -length]]], { around: 20, uv });
  return { wood, tip };
}
