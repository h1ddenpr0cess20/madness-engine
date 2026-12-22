import { circle, placed, roundedRect, Solid, spline, steps, tessellate } from '../shape.js';
import { along } from './layout.js';

/** Solids by what they are made of, each made the first time it is asked for. */
export function gather() {
  const solids = {};
  return { solids, of: (name) => (solids[name] ??= new Solid()) };
}

/** `strip` ([radius, height]s) turned round z with a seam, so that a wrap or a veneer runs round it: a whole number of 400 mm repeats. */
export function turned(solid, strip, { to, around = 96, extra } = {}) {
  const c = Math.max(1, Math.round((strip[0][0] * 2 * Math.PI) / 400)), zs = strip.map((p) => p[1]);
  solid.grid(strip.map(([r, z]) => Array.from({ length: around + 1 }, (_, j) => { const a = (j / around) * 2 * Math.PI; return to([r * Math.cos(a), r * Math.sin(a), z]); })), {
    core: to([0, 0, (Math.min(...zs) + Math.max(...zs)) / 2]), uv: (p, i, j) => [strip[i][1] / 400, (j / around) * c],
  });
  if (extra) for (const [, z] of strip) for (let j = 0; j <= around; j++) extra.push(z);
}
/** A flat face of radius `r` at height `z`, its texture laid over the whole of it. `hole`: [x, y, radius] cut in it. */
export function disc(solid, r, z, { to, around = 96, crown = 0, facing = 1, flip = 1, hole = null } = {}) {
  const uv = (q) => [0.5 + (flip * q[0]) / (2 * r), 0.5 + q[1] / (2 * r)];
  if (hole) {
    const { points, tris } = tessellate(circle(r, around), 26, circle(hole[2], 48).map(([x, y]) => [x + hole[0], y + hole[1]]));
    solid.mesh(points.map(([x, y]) => to([x, y, z])), tris, { core: to([0, 0, z - facing]), uv: (p, i) => uv(points[i]) });
    return;
  }
  const rows = [1, 0.985, 0.95, 0.8, 0.55, 0.28, 0.001].map((k) => circle(r * k, around).map(([x, y]) => [x, y, z + facing * crown * (1 - k * k)]));
  solid.grid(rows.map((row) => row.map(to)), { closed: true, core: to([0, 0, z - facing * 30]), uv: (p, i, j) => uv(rows[i][j]) });
}

/** A drum's own frame: z out of the head that is played, x across it. */
export const frameOf = (d) => placed(d.at, d.up, d.x);
/** The same drum's other head, seen from outside it. */
const other = (D, depth) => ([x, y, z]) => D([x, -y, -depth - z]);
/** At angle `a` round the shell and height `z` on it: z out from the shell, x up it. */
export const onShell = (D, r, a, z) => { const P = placed([r * Math.cos(a), r * Math.sin(a), z], [Math.cos(a), Math.sin(a), 0], [0, 0, 1]); return (p) => D(P(p)); };

/** A triple-flanged steel hoop round a head of radius `r`, its top a little over the head. */
function hoop(metal, D, r) {
  metal.lathe([[[r + 18, -10], [r + 9.5, -10], [r + 7.2, -8.6], [r + 6.8, -6], [r + 6.8, 6.2], [r + 7.6, 8.2], [r + 9.6, 9.1], [r + 11.6, 9.3], [r + 12.3, 10.3], [r + 11.6, 11.3], [r + 9, 11.5], [r + 6, 10.6], [r + 4.5, 8],
    [r + 4.5, -12.3], [r + 18, -12.3], [r + 18, -10]]], { to: D, around: 96 });
}
/** A head of film over its collar. */
function head(solid, D, r, options = {}) {
  solid.lathe([[[r + 3.6, -7], [r + 3, -2.5], [r + 1.4, -0.4], [r, 0]]], { to: D, around: 96, uv: () => [0.02, 0.5] });
  disc(solid, r, 0, { to: D, crown: 0.5, ...options });
}
/** A key rod through the hoop's flange into its lug, `r` out from the drum's middle at angle `a`, from height `top` down to `end`. */
function rod(metal, D, r, a, top, end) {
  const x = r * Math.cos(a), y = r * Math.sin(a), at = (z) => D([x, y, z]);
  metal.bar([at(end), at(top)], 2.7, { around: 8 });
  metal.lathe([[[6.4, 0], [6.4, 1.2]], [[6.4, 1.2], [5.2, 1.2], [5.2, 3.6], [4.4, 4.6]], [[4.4, 4.6], [0, 4.6]]], { to: placed(at(top), D([0, 0, 1]).map((v, i) => v - D([0, 0, 0])[i])), around: 16 });
  const P = placed([x, y, top + 4.5], [0, 0, 1], [Math.cos(a + 0.7), Math.sin(a + 0.7), 0]);
  metal.plate(roundedRect(6, 6, 0.8, 2), [[[0, 0], [0, 6]], [[0, 6], [0.7, 6.8]]], { to: (p) => D(P(p)) });
}
/** A cast lug: a rounded foot on the shell and the barrel the rod screws into, open toward `way` (1 up, -1 down). */
function lug(metal, D, r, a, z, length, reach) {
  const to = onShell(D, r, a, z);
  metal.plate(roundedRect(length, 21, 8), [[[0, -2], [0, 3]], [[0, 3], [0.8, 5], [2.6, 7.4], [5.4, 9.4], [8.6, 10.4]]], { to });
  metal.lathe([[[0.1, -length / 2 + 3], [4.4, -length / 2 + 3.4], [6.4, -length / 2 + 6], [7.1, -4], [7.1, length / 2 - 8], [6.2, length / 2 - 3], [6.2, length / 2 + 2]], [[6.2, length / 2 + 2], [2.6, length / 2 + 2]]],
    { to: (p) => to([p[2], p[1], reach + p[0]]), around: 20 });
}

const RODS = 13.4;
/** The shell of drum `d` and the wood inside it, as thick as `ply`; each outer point's height goes in `heights` as a share of the depth. */
function shell(solid, inner, D, d, heights, ply = 6.5) {
  const { r, depth } = d, own = [];
  turned(solid, steps(-depth + 3, -3, 18).map((z) => [r, z]), { to: D, extra: own });
  for (const z of own) heights.push(-z / depth);
  const wall = r - ply;
  inner.lathe([[[r, -3], [r - 1.6, -0.2], [r - 2.6, -0.2], [wall, -4]], [[r, -depth + 3], [r - 1.6, -depth + 0.2], [r - 2.6, -depth + 0.2], [wall, -depth + 4]]], { to: D, around: 96 });
  // (Seen from inside, through a clear head: it faces the middle.)
  const c = Math.max(1, Math.round((wall * 2 * Math.PI) / 400)), rows = steps(-depth + 4, -4, 3), n = 96;
  inner.grid(rows.map((z) => Array.from({ length: n + 1 }, (_, j) => { const a = (j / n) * 2 * Math.PI; return D([wall * Math.cos(a), wall * Math.sin(a), z]); })), { core: D([0, 0, -depth / 2]), uv: (p, i, j) => [rows[i] / 400, (j / n) * c] });
  const last = inner.nor.length - rows.length * (n + 1) * 3;
  for (let i = last; i < inner.nor.length; i++) inner.nor[i] *= -1;
  const from = inner.idx.length - (rows.length - 1) * n * 6;
  for (let i = from; i < inner.idx.length; i += 3) [inner.idx[i + 1], inner.idx[i + 2]] = [inner.idx[i + 2], inner.idx[i + 1]];
}
/** The vent and the badge round it, at angle `a`. */
function vent(of, D, r, a, z, wide = 46) {
  const to = onShell(D, r, a, z), h = wide / 2, bend = (x, y) => Math.sqrt(Math.max(0, r * r - y * y)) - r, n = 36;
  // Bent round the shell, its long way across it.
  const ring = (k, up) => Array.from({ length: n }, (_, j) => { const t = (j / n) * 2 * Math.PI, y = h * k * Math.cos(t), x = (h * k * Math.sin(t)) / 2; return [x, y, bend(x, y) + up]; });
  const rows = [ring(1, 0), ring(1, 0.7), ring(0.75, 0.75), ring(0.4, 0.75), ring(0.01, 0.75)];
  of('badge').grid(rows.map((row) => row.map(to)), { closed: true, core: to([0, 0, -20]), uv: (p, i, j) => [0.5 - rows[i][j][1] / wide, 0.5 + rows[i][j][0] / h] });
  of('metal').lathe([[[5.4, 0.7], [5.2, 1.9], [4.2, 2.4], [3.3, 1.8], [3.1, 0.4]]], { to, around: 20 });
  of('dark').plate(circle(3.2, 14), [[[0, 0.6], [0, 0.95]]], { to });
}

/** Either tom, the floor tom or the snare: shell, heads, hoops and lugs. */
function drum(of, d, heights) {
  const D = frameOf(d), { r, depth, lugs, name } = d, B = other(D, depth), snare = name === 'snare';
  shell(of(snare ? 'snareShell' : 'shell'), of(snare ? 'snareInner' : 'inner'), D, d, heights);
  hoop(of('metal'), D, r); hoop(of('metal'), B, r);
  head(of('batter'), D, r); head(of('reso'), B, r);
  for (let i = 0; i < lugs; i++) {
    const a = ((i + 0.5) / lugs) * 2 * Math.PI, metal = of('metal');
    if (depth < 220) {
      // One long lug takes both rods on a shallow drum.
      const long = Math.min(depth - 62, 96);
      lug(metal, D, r, a, -depth / 2, long, RODS); 
      metal.lathe([[[6.2, long / 2], [6.2, long / 2 - 3]], [[6.2, -long / 2 - 2], [6.2, -long / 2 + 6]], [[6.2, -long / 2 - 2], [2.6, -long / 2 - 2]]], { to: ((to) => (p) => to([p[2], p[1], RODS + p[0]]))(onShell(D, r, a, -depth / 2)), around: 20 });
      rod(metal, D, r + RODS, a, -9.6, -depth / 2 + long / 2 - 4);
      rod(metal, B, r + RODS, -a, -9.6, -depth / 2 + long / 2 - 4);
    } else {
      const long = 58, z = -72;
      lug(metal, D, r, a, z, long, RODS); lug(metal, B, r, -a, z, long, RODS);
      rod(metal, D, r + RODS, a, -9.6, z + 20); rod(metal, B, r + RODS, -a, -9.6, z + 20);
    }
  }
  return D;
}

/** The kick: its heads upright, wood hoops held by claws, spurs, and the toms' post on top. `front` is how its front head is cut. */
function kick(of, d, heights, port) {
  const D = frameOf(d), { r, depth, lugs, turn } = d, B = other(D, depth);
  shell(of('shell'), of('inner'), D, d, heights, 8);
  head(of('batter'), D, r);
  const F = B, metal = of('metal');
  of('front').lathe([[[r + 3.6, -7], [r + 3, -2.5], [r + 1.4, -0.4], [r, 0]]], { to: F, around: 96, uv: () => [0.02, 0.02] });
  // (Read from the front, where it is turned about: across is the other way.)
  disc(of('front'), r, 0, { to: F, crown: 0.5, flip: d.x[0] > 0 ? 1 : -1, hole: port ? [r * 0.42, r * 0.42, 64] : null });
  if (port) of('dark').lathe([[[68, -0.4], [68, 1.6], [66, 2.4], [63, 1.6], [62.5, -1]]], { to: (p) => F([p[0] + r * 0.42, p[1] + r * 0.42, p[2]]), around: 40 });
  for (const E of [D, B]) {
    of('hoop').lathe([[[r + 4, -11], [r + 13, -11], [r + 14.5, -9.5], [r + 14.5, 25], [r + 13, 27], [r + 5.5, 27], [r + 4, 25.5], [r + 4, -11]]], { to: E, around: 96 });
    const own = [];
    turned(of('shell'), [[r + 14.7, 3.5], [r + 14.7, 14.5]], { to: E, extra: own });
    for (let i = 0; i < own.length; i++) heights.push(0.5);
    for (let i = 0; i < lugs; i++) {
      const a = turn + (i / lugs) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
      // (Extruded along the hoop: x out from the drum, y along its axis.)
      const to = ([x, y, z]) => E([x * c - z * s, x * s + z * c, y]);
      metal.plate([[r + 15, -8], [r + 17.8, -8], [r + 17.8, 27.5], [r + 16.4, 30], [r + 3, 30], [r + 1.6, 28.4], [r + 1.6, 23], [r + 4, 23], [r + 4, 27.3], [r + 15, 27.3]], [[[0, -10], [0, 10]]], { to, bottom: true });
      metal.plate([[r + 17, 3], [r + 31, 4], [r + 31, 9], [r + 17, 14]], [[[0, -6.5], [0, 6.5]]], { to, bottom: true });
      rod(metal, E, r + 25, a, 9, -40);
      lug(metal, E, r, a, -74, 62, 25);
      metal.plate(roundedRect(40, 9, 4), [[[0, 6], [0, 22]]], { to: onShell(E, r, a, -74) });
    }
  }
  // Spurs, from low on each side out to the floor in front.
  for (const m of [-1, 1]) {
    const y = d.at[1] - r * 0.42, x = d.at[0] + m * r * Math.sqrt(1 - 0.42 ** 2), z = d.at[2] + depth - 92, out = [m * 0.9, -0.42, 0], foot = [x + m * 92, 7, z + 128];
    metal.plate(roundedRect(58, 40, 9), [[[0, -4], [0, 7]], [[0, 7], [2.5, 11], [7, 13]]], { to: placed([x, y, z], out, [0, 0, 1]) });
    metal.lathe([[[0.1, -17], [12, -17], [14, -14], [14, 14], [12, 17], [0.1, 17]]], { to: placed([x + m * 20, y - 9, z], [foot[0] - x, foot[1] - y, foot[2] - z]), around: 20 });
    metal.bar([[x + m * 14, y + 6, z - 14], [x + m * 20, y - 9, z], along([x + m * 20, y - 9, z], [foot[0] - x - m * 20, foot[1] - y + 9, foot[2] - z], 0.93)], 6.2, { around: 14 });
    of('rubber').lathe([[[7, -34], [10.5, -31], [12.5, -4], [9, 2], [0, 4]]], { to: placed(foot, [foot[0] - x - m * 20, foot[1] - y + 9, foot[2] - z]), around: 18 });
  }
  return D;
}

/** What makes a snare of a drum: its wires, the lever that throws them off, and the butt they are tied to on the other side. */
function snares(of, d) {
  const D = frameOf(d), { r, depth } = d, metal = of('metal'), z = -depth - 2.4;
  for (let i = 0; i < 20; i++) { const y = (i - 9.5) * 2.5; of('wires').bar([D([-r * 0.86, y, z]), D([r * 0.86, y, z])], 0.95, { around: 5 }); }
  for (const m of [-1, 1]) {
    metal.plate(roundedRect(14, 54, 3), [[[0, 0], [0, 1.4]]], { to: ([x, y, q]) => D([x + m * r * 0.86, y, z + 1 - q]), bottom: true });
    of('dark').plate(roundedRect(r * 0.2, 26, 1), [[[0, 0], [0, 0.5]]], { to: ([x, y, q]) => D([x + m * r * 0.95, y, z + 1 - q]), bottom: true });
    const to = onShell(D, r, m > 0 ? 0 : Math.PI, -depth / 2 - 14);
    metal.plate(roundedRect(m > 0 ? 62 : 40, 34, 5), [[[0, -4], [0, 9]], [[0, 9], [1.5, 12], [4, 13.5]]], { to });
    metal.plate(roundedRect(15, 40, 4), [[[0, 12], [0, 20]], [[0, 20], [2, 22]]], { to: ([x, y, q]) => to([x - 13, y, q]) });
    if (m < 0) continue;
    metal.plate(roundedRect(74, 13, 6), [[[0, 15], [0, 18.5]], [[0, 18.5], [1.4, 20]]], { to: ([x, y, q]) => to([x + 22, y + 9, q]) });
    metal.lathe([[[7, 0], [7, 9], [6, 10]], [[6, 10], [0, 10]]], { to: ([x, y, q]) => to([q + 30, y - 8, 16 + x]), around: 18, ripple: (a) => 1 - 0.05 * Math.cos(a * 14) });
  }
}

/** The clamp on a shell that an arm or a leg goes through, at angle `a`: a cast foot, the block, and its wing bolt. */
function bracket(of, D, r, a, z, side = 1) {
  const to = onShell(D, r, a, z), metal = of('metal');
  metal.plate(roundedRect(64, 42, 7), [[[0, -5], [0, 4]], [[0, 4], [2, 6.5], [5, 7.5]]], { to });
  metal.plate(roundedRect(34, 28, 6), [[[0, 6], [0, 30]], [[0, 30], [2, 32.5], [5, 33.5]]], { to });
  for (const x of [-24, 24]) metal.lathe([[[4, 7], [4, 9], [2.8, 10], [0, 10.2]]], { to: ([p, q, h]) => to([p + x, q, h]), around: 14 });
  wing(metal, ([x, y, q]) => to([x, side * (14 + q), 20 + y]));
  return to([0, 0, 20]);
}
/** A wing bolt standing out along z from its seat. */
export function wing(metal, to, size = 1) {
  const k = size;
  metal.lathe([[[3.4 * k, -4], [3.4 * k, 6 * k]], [[6.4 * k, 5 * k], [6.4 * k, 12 * k], [5 * k, 14 * k], [0, 14.5 * k]]], { to, around: 14 });
  const half = spline([[0, 5], [5, 5], [11, 10], [17, 15.5], [18.5, 20], [15.5, 22], [10.5, 18], [6, 14], [0, 13]], 4).map(([x, y]) => [x * k, y * k]);
  const outline = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  metal.plate(outline, [[[0.6, -2.4], [0, -1.6], [0, 1.6], [0.6, 2.4]]], { to: ([x, y, z]) => to([x, z, y]), bottom: true });
}

/**
 * All five drums, by what each part is made of. Besides the solids: `heights`, how far down its shell each of the shells' points is
 * (0 to 1), and `snareHeights`, the snare's.
 */
export function buildDrums(layout, port) {
  const { of, solids } = gather(), { drums } = layout, heights = [], snareHeights = [];
  kick(of, drums.kick, heights, port);
  for (const n of ['tom1', 'tom2', 'floor']) {
    const D = drum(of, drums[n], heights), { r, depth, at } = drums[n];
    // The badge faces the audience.
    vent(of, D, r, n === 'floor' ? -1.25 : -Math.PI / 2 + (n === 'tom1' ? 0.42 : -0.42), -depth / 2, 48);
    if (n === 'floor') {
      for (const a of [0.5 / 8 + 0.0625, 0.4, 0.735].map((t) => t * 2 * Math.PI)) {
        const hold = bracket(of, D, r, a, -depth * 0.52), up = drums[n].up;
        const down = (hold[1] - 24) / up[1];
        of('metal').bar([along(hold, up, 88), along(hold, up, 80), along(hold, up, -down)], 4.8, { around: 14 });
        of('rubber').lathe([[[5.4, 22], [8, 19], [10, 5], [15, 1.5], [15.5, 0]], [[15.5, 0], [0, 0]]], { to: placed([along(hold, up, -hold[1] / up[1])[0], 0, along(hold, up, -hold[1] / up[1])[2]], [0, 1, 0]), around: 20 });
      }
      continue;
    }
    // Held off the post on the kick by an arm down through its bracket.
    const post = layout.mount, flat = D([0, 0, 0]), px = D([1, 0, 0]).map((v, i) => v - flat[i]), py = D([0, 1, 0]).map((v, i) => v - flat[i]);
    const to = post.map((v, i) => v - at[i]), a = Math.atan2(to[0] * py[0] + to[2] * py[2], to[0] * px[0] + to[2] * px[2]);
    const side = n === 'tom1' ? 1 : -1, hold = bracket(of, D, r, a, -depth * 0.55, -side), up = drums[n].up, top = along(hold, up, 62), clamp = [post[0] + side * 17, layout.tomTop - 34, post[2]];
    of('metal').bar([along(hold, up, -34), along(hold, up, 34), ...spline([along(hold, up, 44), top, along(top, [(clamp[0] - top[0]), clamp[1] - top[1], clamp[2] - top[2]], 0.35), clamp], 7)], 5.6, { around: 14 });
    of('metal').lathe([[[0.1, -16], [13, -16], [15, -13], [15, 13], [13, 16], [0.1, 16]]], { to: placed(clamp, [side, 0, -0.2]), around: 24 });
    wing(of('metal'), placed(along(clamp, [0, 1, 0], 14), [0, 1, 0.2], [0, 0, 1]));
  }
  const D = drum(of, drums.snare, snareHeights);
  vent(of, D, drums.snare.r, -Math.PI / 2 + 0.32, -drums.snare.depth / 2, 40);
  snares(of, drums.snare);
  // The toms' post, on its plate on the kick.
  const [x, y, z] = layout.mount, metal = of('metal');
  metal.plate(roundedRect(74, 92, 12), [[[0, -10], [0, 0]], [[0, 0], [2, 3], [6, 4]]], { to: placed([x, y - 9, z], [0, 1, 0]) });
  metal.lathe([[[25, -7], [25, 26], [23, 29]], [[23, 29], [13, 29]], [[12.7, 20], [12.7, layout.tomTop - y - 12], [11, layout.tomTop - y - 9], [0, layout.tomTop - y - 9]]], { to: placed([x, y, z], [0, 1, 0]), around: 28 });
  wing(metal, placed([x, y + 13, z + 24], [0, 0, 1]));
  return { solids, heights, snareHeights };
}
