import {
  BODY_BOTTOM, GUARD_OUTLINE, GUARD_SCREWS, GUARD_TOP, HEADSTOCK_FACE, HEADSTOCK_THICKNESS, INCH, JACK, JACK_MOUTH, POST_RADIUS, POSTS, SCALE, STRINGS, stringX, stringZ, SWITCH, TOP,
} from './layout.js';
import { circle, counterclockwise, lerp, placed, roundedRect, Solid, spline, steps } from './shape.js';

/** How far past the nut the string tree is. */
const TREE = 66;
const UP = [0, 0, 1], DOWN = [0, 0, -1];

/** An oval-headed cross-point screw of head radius `r` at `at`, its head facing `dir`: the head to `metal`, its recess to `dark`. */
export function screw(metal, dark, at, dir = UP, r = 3, turn = 0.4) {
  const to = placed(at, dir, [Math.cos(turn), Math.sin(turn), 0.01]);
  metal.lathe([[[r, -0.2], [r, 0.15], [r * 0.93, 0.4], [r * 0.75, 0.66], [r * 0.5, 0.82], [0, 0.88]]], { to, around: 18 });
  for (const a of [[r * 1.05, r * 0.2], [r * 0.2, r * 1.05]]) dark.plate(roundedRect(a[0], a[1], r * 0.08, 1), [[[0, 0.8], [0, 0.9]]], { to });
}

/** The scratchplate: plies cut on a bevel, so the middle one shows as a line. Returns { top, middle }. */
export function buildGuard() {
  const top = new Solid(), middle = new Solid();
  const uv = ([x, y]) => [x / 260 + 0.5, y / 260];
  top.plate(GUARD_OUTLINE, [[[0, TOP], [0, TOP + 0.45], [0.25, TOP + 0.75]]], { top: false, uv });
  middle.plate(GUARD_OUTLINE, [[[0.25, TOP + 0.75], [0.95, TOP + 1.45]]], { top: false, uv });
  top.plate(GUARD_OUTLINE, [[[0.95, TOP + 1.45], [1.7, GUARD_TOP - 0.1]], [[1.7, GUARD_TOP - 0.1], [2, GUARD_TOP]]], { gap: 12, uv });
  return { top, middle };
}

/** The synchronized tremolo: the bent plate and its flange, six bent-steel saddles on their screws, and the springs behind them. */
function buildBridge(metal, dark) {
  const z0 = TOP, z1 = TOP + 1.7;
  metal.plate(roundedRect(83, 43, 3).map(([x, y]) => [x, y - 6]), [[[0, z0], [0, z1 - 0.7], [0.25, z1 - 0.2], [0.8, z1]]]);
  // The flange turned up along the back.
  metal.plate(roundedRect(72, 15, 2.5), [[[0, 0], [0, 1.1], [0.4, 1.6]]], { to: placed([0, -25.9, TOP + 6.9], [0, -1, 0], [1, 0, 0]), bottom: true });
  for (let i = 0; i < 6; i++) {
    const x = stringX(i, 0), r = (STRINGS[i].gauge * INCH) / 2, seat = stringZ(i, 0) - r;
    screw(metal, dark, [x, 9, z1], UP, 3.1, 0.3 + i * 0.7);
    // A saddle: one strip of steel, up from its tab, along under the string and over at the front.
    const set = [-1.2, -0.4, 0.2, -0.9, -0.2, 0.6][i], half = 5.2;
    const path = spline([[-17, seat - 8.5], [-17, seat - 4], [-16.4, seat - 1.4], [-14, seat - 0.6], [-9, seat - 0.5], [-3, seat - 0.25], [-0.4, seat], [1.6, seat - 0.9], [2.7, seat - 3], [3, seat - 5.5]], 5)
      .map(([y, z]) => [y + set, z]);
    const inner = path.map(([y, z], k) => {
      const a = path[Math.max(0, k - 1)], b = path[Math.min(path.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [y + ((b[1] - a[1]) / l) * 1.5, z - ((b[0] - a[0]) / l) * 1.5];
    });
    const core = [x, set - 7, seat - 6];
    const row = (w, line) => line.map(([y, z]) => [x + w, y, z]);
    metal.grid([row(-half, inner), row(-half, path)], { core });
    metal.grid([row(half, inner), row(half, path)], { core });
    metal.grid([row(-half, path), row(0, path), row(half, path)], { core });
    // The slot the string comes up through.
    dark.plate(roundedRect(2.9, 9.5, 1.4), [[[0, 0], [0, 0.55]]], { to: placed([x, set - 7.4, seat - 0.85], [0, -0.03, 1], [1, 0, 0]) });
    for (const m of [-1, 1]) metal.bar([[x + m * 3.5, set - 11.5, z1 - 0.2], [x + m * 3.5, set - 11.5, seat + 0.5]], 1.25, { around: 8 });
    // Its length screw through the flange, and the spring that holds it off.
    const z = seat - 5;
    metal.bar([[x, -27.4, z], [x, set - 15, z]], 1.2, { around: 8 });
    metal.bar(steps(0, 1, 56).map((t) => [x + 2.3 * Math.cos(t * 14 * Math.PI), lerp(-25.6, set - 17.3, t), z + 2.3 * Math.sin(t * 14 * Math.PI)]), 0.4, { around: 5 });
    screw(metal, dark, [x, -27.5, z], [0, -1, 0], 2.5, 0.5 + i);
  }
}

/** The six tuners in line: slotted posts through the face, and on the back their stamped cases and oval buttons. */
function buildTuners(metal, dark) {
  const line = Math.atan2(POSTS[5][0] - POSTS[0][0], POSTS[5][1] - POSTS[0][1]);
  const along = [Math.sin(line), Math.cos(line), 0], out = [-Math.cos(line), Math.sin(line), 0], back = HEADSTOCK_FACE - HEADSTOCK_THICKNESS;
  POSTS.forEach(([x, v], i) => {
    const y = SCALE + v, top = HEADSTOCK_FACE + 13 - i * 0.35, at = (a, b, z) => [x + out[0] * a + along[0] * b, y + out[1] * a + along[1] * b, z];
    metal.lathe([[[4.9, 0], [4.9, 0.8], [4.4, 1.5], [3.3, 1.7]]], { to: placed([x, y, HEADSTOCK_FACE]), around: 24 });
    const h = top - HEADSTOCK_FACE;
    metal.lathe([[[POST_RADIUS, 0], [POST_RADIUS, 3.5], [POST_RADIUS - 0.35, 5], [POST_RADIUS - 0.35, h - 3.4], [POST_RADIUS, h - 2.4], [POST_RADIUS, h - 0.4], [POST_RADIUS - 0.4, h]], [[POST_RADIUS - 0.4, h], [1.4, h]]], { to: placed([x, y, HEADSTOCK_FACE]), around: 20 });
    // The hole down the split post, and the slot across it.
    dark.plate(circle(1.42, 14), [[[0, h - 0.4], [0, h - 0.1]]], { to: placed([x, y, HEADSTOCK_FACE]) });
    dark.plate(roundedRect(1.25, 2 * POST_RADIUS + 0.06, 0.1, 1), [[[0, h - 3.2], [0, h + 0.03]]], { to: placed([x, y, HEADSTOCK_FACE], UP, along) });
    // The case, pressed from one sheet with a rounded crown, its flanges in line with the next one's.
    const case_ = placed(at(-1, 0, back), DOWN, out);
    metal.plate(roundedRect(17, 24.2, 1), [[[0, 0], [0, 0.7], [0.2, 0.9]]], { to: case_ });
    metal.plate(roundedRect(15.5, 14.5, 3.2), [[[0, 0.8], [0.3, 4.5], [0.9, 6.3], [2.2, 7.4], [3.6, 7.8]]], { to: case_ });
    dark.plate(circle(1.1, 12), [[[0, 7.7], [0, 7.85]]], { to: case_ });
    for (const m of [-1, 1]) screw(metal, dark, at(-1, m * 9.7, back - 0.8), DOWN, 1.9, line + 0.6);
    // The worm's shaft out past the edge of the headstock, and its button.
    const z = back - 3.6;
    metal.bar([at(5, 0, z), at(20.5, 0, z)], 2, { around: 12 });
    metal.lathe([[[3.1, 0], [3.3, 0.8], [3.1, 2.2], [2.2, 3.4]]], { to: placed(at(15.4, 0, z), out), around: 16 });
    const flat = placed(at(26, 0, z), out, along), button = [];
    for (const a of steps(-Math.PI / 2, Math.PI / 2, 14)) {
      const c = Math.cos(a), s = Math.sin(a);
      button.push(Array.from({ length: 24 }, (_, j) => {
        const t = (j / 24) * 2 * Math.PI, ca = Math.cos(t), sa = Math.sin(t);
        return flat([9 * Math.abs(c) ** 0.75 * ca, 2.7 * c ** 0.75 * Math.sign(sa) * Math.abs(sa) ** 0.8, 6.2 * Math.sign(s) * Math.abs(s) ** 0.8]);
      }));
    }
    metal.grid(button, { closed: true, core: at(26, 0, z) });
  });
}

/** Knobs in the Strat's pattern: a numbered skirt under a ribbed grip. Each made round its own shaft. */
export function buildKnob() {
  const body = new Solid(), ribs = (a) => 1 - 0.022 * (0.5 - 0.5 * Math.cos(a * 30)) ** 2;
  body.lathe([[[12.8, 0], [12.8, 1.1], [12.5, 1.6]], [[12.5, 1.6], [11.6, 3], [10.7, 4.8], [10.1, 6.6], [9.85, 7.6]]], { around: 64 });
  body.lathe([[[9.85, 7.6], [9.6, 8], [9.45, 12], [9.2, 15.4], [8.8, 16.1]]], { around: 180, ripple: ribs });
  body.lathe([[[8.8, 16.1], [8.3, 16.4], [7.7, 16.35], [7.2, 16.1]], [[7.2, 16.1], [0, 16.1]]], { around: 48 });
  // The band the numbers are printed on: once round (counterclockwise, so that turning up runs up them) is u 0 to 1.
  const numbers = new Solid(), n = 72;
  numbers.grid([[12.45, 1.75], [11.6, 3.06], [10.7, 4.86], [10.15, 6.5]].map(([r, z]) => Array.from({ length: n + 1 }, (_, j) => {
    const a = (j / n) * 2 * Math.PI;
    return [(r + 0.04) * Math.cos(a), (r + 0.04) * Math.sin(a), z];
  })), { core: [0, 0, 2], uv: (p, i, j) => [j / n, i / 3] });
  const label = new Solid();
  label.plate(circle(7, 32), [[[0, 16.1], [0, 16.14]]], { uv: ([x, y]) => [0.5 + x / 14, 0.5 + y / 14] });
  return { body, numbers, label };
}

/** The selector: the slot it runs in, its two screws, and (apart, to be moved) the tip on its lever. */
export function buildSwitch(metal, dark) {
  const dir = [Math.sin(SWITCH.angle), -Math.cos(SWITCH.angle), 0], [x, y] = SWITCH.at;
  dark.plate(roundedRect(25, 2.4, 1.1), [[[0, 0], [0, 0.05]]], { to: placed([x, y, GUARD_TOP], UP, dir) });
  for (const m of [-1, 1]) screw(metal, dark, [x + dir[0] * m * 20.6, y + dir[1] * m * 20.6, GUARD_TOP], UP, 2.9, m);
  const tip = new Solid(), lever = new Solid();
  // (Thin and wide at the foot, waisted, and blunt at the end where the finger flicks it.)
  const sections = [[4.4, 7.6, 3.5], [4.2, 7.2, 5], [3.3, 5.6, 9], [3.3, 5.3, 12.5], [3.6, 5.6, 15], [3.2, 5.2, 16.2], [1.8, 3.4, 16.8], [0.01, 0.01, 16.9]];
  tip.grid(sections.map(([w, h, z]) => roundedRect(w, h, Math.min(w, h) * 0.38, 4).map(([a, b]) => [a, b, z])), { closed: true, core: [0, 0, 10] });
  tip.plate(roundedRect(4.4, 7.6, 1.6, 4), [[[0, 3.5], [0, 3.6]]], { bottom: true, top: false });
  lever.bar([[0, 0, -1], [0, 0, 5]], 1, { around: 8 });
  return { tip, lever, dir };
}

/** The jack's boat-shaped cup, let into the front at a slant: blunt and flat at its upper end, where the socket is, pointed at its lower. */
function buildJack(metal, dark) {
  const { at, angle, length, width, span } = JACK, to = placed([at[0], at[1], TOP], UP, [Math.cos(angle), Math.sin(angle), 0]);
  const side = [[-1, 0], [-0.97, 0.3], [-0.84, 0.68], [-0.6, 0.93], [-0.28, 1], [0.08, 0.93], [0.42, 0.7], [0.72, 0.4], [0.93, 0.14], [1, 0]];
  const outline = counterclockwise(spline([...side, ...side.slice(1, -1).reverse().map(([x, y]) => [x, -y])].map(([x, y]) => [x * length / 2, y * width / 2]), 4, true));
  metal.plate(outline, [[[0, -0.1], [0, 0.7], [0.3, 1.1]]], { to, top: false });
  const mouth = JACK_MOUTH;
  // (The flange between the two, each point of the mouth joined to the edge straight out from it.)
  const rim = mouth.map(([x, y]) => {
    const a = Math.atan2(y, x - 8.5);
    let best = outline[0], least = Infinity;
    for (const p of outline) { const d = Math.abs(Math.atan2(Math.sin(Math.atan2(p[1], p[0] - 8.5) - a), Math.cos(Math.atan2(p[1], p[0] - 8.5) - a))); if (d < least) { least = d; best = p; } }
    return best;
  });
  const core = to([8, 0, -40]);
  metal.grid([rim.map(([x, y]) => to([x * 0.993, y * 0.98, 1.1])), mouth.map(([x, y]) => to([x, y, 1.15]))], { closed: true, core });
  metal.grid([mouth.map(([x, y]) => to([x, y, 1.15])), ...steps(0, 1, 12).slice(1).map((t) => {
    // Deepest under the socket, close to the steep wall it is set in.
    const k = Math.sqrt(1 - t ** 1.7), deep = 1.15 - 17 * Math.sin((t * Math.PI) / 2) ** 0.9;
    return mouth.map(([x, y]) => to([-3 + (x + 3) * k, y * k, deep]));
  })], { closed: true, core });
  const socket = to([-9, 0, -7.6]), dir = [Math.cos(angle) * 0.86, Math.sin(angle) * 0.86, 0.52];
  metal.lathe([[[6.3, -4], [6.3, 2.2], [5.8, 2.6]], [[5.8, 2.6], [3.6, 2.6]]], { to: placed(socket, dir), around: 6 });
  metal.lathe([[[4.6, 0], [4.6, 4.6]], [[4.6, 4.6], [3.2, 4.6]]], { to: placed(socket, dir), around: 24 });
  dark.plate(circle(3.25, 20), [[[0, 4.4], [0, 4.5]]], { to: placed(socket, dir) });
  for (const m of [-1, 1]) screw(metal, dark, to([m * span / 2, 0, 1.05]), UP, 2.7, m);
}

/** A strap button at `at`, standing out along `dir`. */
function strapButton(metal, dark, at, dir) {
  const to = placed(at, dir);
  metal.lathe([[[6.6, -1], [6.4, 0.5], [4.6, 2.2], [3.7, 5], [3.9, 7.4], [6, 9.4], [7.1, 10.4], [7.1, 11.1], [6.3, 12], [3.4, 12.8], [0, 12.9]]], { to, around: 32 });
  screw(metal, dark, to([0, 0, 12.6]), dir, 2.6);
}
/** Where the strap's ends sit: the neck of each button, and the way it stands out. */
export const BUTTONS = Object.freeze({ horn: { at: [-111, 308.2, 0], dir: [0.06, 1, 0] }, end: { at: [2, BODY_BOTTOM + 0.6, 0], dir: [0, -1, 0] } });

/** Everything of metal but the tuners' strings and the arm: { metal, dark, plastic (the back cover) }. */
export function buildHardware() {
  const metal = new Solid(), dark = new Solid(), cover = new Solid();
  buildBridge(metal, dark);
  buildTuners(metal, dark);
  buildJack(metal, dark);
  GUARD_SCREWS.forEach(([x, y], i) => screw(metal, dark, [x, y, GUARD_TOP - 0.1], UP, 2.9, i * 1.3));
  for (const b of Object.values(BUTTONS)) strapButton(metal, dark, b.at, b.dir);
  // The neck plate on the back, its four long screws.
  metal.plate(roundedRect(51, 64, 4).map(([x, y]) => [x, y + 214]), [[[0, 0], [0, 1.1], [0.5, 1.6]]], { to: ([x, y, z]) => [x, y, -TOP - z] });
  for (const x of [-19, 19]) for (const y of [188.6, 239.4]) screw(metal, dark, [x, y, -TOP - 1.5], DOWN, 4, x + y);
  // The cover over the tremolo's springs, with its six string holes.
  cover.plate(roundedRect(88, 146, 5).map(([x, y]) => [x, y + 30]), [[[0, 0], [0, 1], [0.8, 1.8]]], { to: ([x, y, z]) => [x, y, -TOP - z] });
  for (let i = 0; i < 6; i++) dark.plate(roundedRect(7.4, 14, 3.6).map(([x, y]) => [x + (i - 2.5) * 10.9, y - 12]), [[[0, 1.8], [0, 1.84]]], { to: ([x, y, z]) => [x, y, -TOP - z] });
  for (const x of [-38.5, 38.5]) for (const y of [-37, 30, 97]) screw(metal, dark, [x, y, -TOP - 1.7], DOWN, 2.9, x * y);
  // The string tree that holds the top two strings down behind the nut.
  const y = SCALE + TREE, x = (stringX(4, y) + stringX(5, y)) / 2;
  metal.lathe([[[2.3, 0], [2.3, 4.8]]], { to: placed([x, y, HEADSTOCK_FACE]), around: 14 });
  metal.grid(steps(-1, 1, 14).map((t) => [-3.4, -2.6, 2.6, 3.4].map((w) => [x + t * 6.4, y + w, HEADSTOCK_FACE + 6.6 - 1.7 * Math.abs(t) ** 3 - (Math.abs(w) > 3 ? 0.9 : 0)])), { core: [x, y, HEADSTOCK_FACE + 2] });
  screw(metal, dark, [x, y, HEADSTOCK_FACE + 6.5], UP, 2.7, 0.2);
  return { metal, dark, cover };
}

/** The tremolo arm about the hole it screws into (its own origin), reaching up the strings: { arm, tip }. */
export const ARM_AT = Object.freeze([36.6, 1, TOP + 1.7]);
export function buildArm() {
  const arm = new Solid(), tip = new Solid();
  const path = spline([[0, 0, -1], [0, 0, 8], [0.4, 1.4, 14], [2, 8, 21], [5, 22, 26], [9, 50, 29.5], [12, 82, 31], [13, 112, 31.5], [12, 134, 31]], 7);
  arm.bar(path, 2.5, { around: 14 });
  arm.lathe([[[4, 0], [4, 1.6], [3, 2.4]]], { around: 16 });
  const [a, b] = [path[path.length - 10], path[path.length - 1]], dir = b.map((v, i) => v - a[i]);
  tip.lathe([[[2.55, -10], [3.5, -8.5], [4.2, 0], [4.4, 9], [3.6, 12.2], [1.8, 13.4], [0, 13.6]]], { to: placed(b, dir), around: 20 });
  return { arm, tip };
}

/** The six strings from the saddles over the nut to their posts, with their turns round them: { plain, wound }. */
export function buildStrings() {
  const plain = new Solid(), wound = new Solid();
  STRINGS.forEach((s, i) => {
    const r = (s.gauge * INCH) / 2, solid = s.wound ? wound : plain, seat = stringZ(i, 0), nut = stringZ(i, SCALE), around = s.wound ? 10 : 7;
    const [px, v] = POSTS[i], y = SCALE + v, wrap = HEADSTOCK_FACE + 7.6, x = (yy) => stringX(i, yy);
    solid.bar([[x(0), -9, seat - 9], [x(0), -4.6, seat - 3.4], [x(0), -1.6, seat - 0.35], [x(0), 0, seat]], r, { around });
    solid.bar([[x(0), 0, seat], [x(SCALE), SCALE, nut]], r, { around });
    const held = i > 3 ? [[x(SCALE + TREE), SCALE + TREE, HEADSTOCK_FACE + 4.7 - r]] : [];
    solid.bar([[x(SCALE), SCALE, nut], [x(SCALE + 3), SCALE + 3, nut - 0.35], ...held, [x(y), y, wrap]], r, { around });
    const turns = s.wound ? 2.6 : 3.6, k = POST_RADIUS + r - 0.2;
    solid.bar(steps(0, 1, 60).map((t) => { const a = t * turns * 2 * Math.PI; return [px + k * Math.cos(a), y + k * Math.sin(a), wrap - t * turns * 2.1 * r]; }), r, { around });
  });
  return { plain, wound };
}

/** A pick, 30 mm by 26 and a millimeter thick, its point down (−y) and its middle at the origin. */
export function buildPick() {
  const outline = spline([[0, -16.5], [2.2, -14.8], [7, -4], [11.6, 5], [13, 9.5], [10.6, 12.6], [0, 14], [-10.6, 12.6], [-13, 9.5], [-11.6, 5], [-7, -4], [-2.2, -14.8]], 5, true);
  return new Solid().plate(outline, [[[0.35, -0.5], [0, -0.2], [0, 0.2], [0.35, 0.5]]], { bottom: true });
}
