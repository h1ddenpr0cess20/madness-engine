import { emblem, lettering } from '../athlete/art.js';
import { add, cross, dot, lerp, mix, patch, range, rounded, SIDES, sub, unit, within } from '../athlete/body.js';
import { band, blown, clamp, cut, flip, grid, join, lining, shade, smooth, split, swell, tube } from '../athlete/cloth.js';
import { boneWeights, chinstrap, GEAR, gloves, helmet, helmetOf, jersey, legOf, LIFT, other, pants, PARTS } from './gear.js';

/**
 * What a goalie wears that a skater does not (`Kit: 'Goalie'`): the mask, the pads on his legs, the blocker on the hand that
 * has the stick and the catching glove on the other. Builders as in gear.js; whatever is on one side only, or alike on
 * both, is made for the left and turned over.
 */

/** What can be chosen of it, its default first. */
export const GOALIE_GEAR = Object.freeze({
  Catches: ['Left', 'Right'],
  'Mask cage': ['Cat eye', 'Bars'],
  'Mask paint': ['Flames', 'Bolt', 'Stripes', 'Plain'],
  'Throat guard': ['On', 'None'],
  'Leg pads': ['Chevron', 'Bars', 'Blocks', 'Plain'],
});
export const GOALIE_COLORS = Object.freeze({
  Mask: 'a goalie\'s mask', 'Mask paint': 'what is painted on it', 'Leg pads': 'his leg pads, blocker and catching glove', 'Pad marks': 'the marks on those',
});

/** A box with soft edges, `n` faces across each side: `at(a, b, c)` says where each of its points goes, all three from −1 to 1. */
const slab = (n, at, power = 9) => blown(n, (d) => { const r = d.reduce((t, v) => t + Math.abs(v) ** power, 0) ** (-1 / power); return at(...d.map((v) => v * r)); });

// ———————————————————————————————————————————————— the mask

/** What the mask leaves open, from ahead, on one side: [out from the middle, up from the eyes]. */
const PORT = rounded([[-0.2, 0.034], [0.05, 0.037], [0.074, 0.018], [0.071, -0.024], [0.05, -0.066], [0.036, -0.098], [-0.2, -0.102]], 2);
/** From the side, what is behind the mask and under it: [ahead of the head's middle, up from the eyes]. */
const BEHIND = rounded([[-0.4, 0.4], [-0.03, 0.4], [-0.036, 0.09], [-0.05, 0.03], [-0.03, -0.04], [-0.012, -0.088], [0.03, -0.122], [0.09, -0.154], [0.4, -0.158], [0.4, -0.5], [-0.4, -0.5]], 2);

function maskOf(body) {
  if (body.mask) return body.mask;
  const H = helmetOf(body), { c, a, b, k, place } = H, { head } = body, up = head.top + 0.026 - c[1], nose = head.nose - c[2] + 0.02, chin = head.chin[2] - c[2] + 0.036;
  /** Below nothing inside it: the skull over the brow, then plumb past the nose and in a little to the chin. */
  const field = (x, y, z) => {
    const dy = y - c[1], dz = z - c[2], v = place(x, y, z)[1], ahead = dz > 0;
    const w = (a + 0.004) * mix(1, 0.7, smooth(-0.015, -0.15, v)) * (ahead ? 1 - 0.06 * smooth(0, b, dz) : 1);
    const d = ahead ? mix(mix(Math.max(nose, b + 0.008), b + 0.006, smooth(-0.015, 0.05, v)), chin, smooth(-0.045, -0.13, v)) : b + 0.002;
    const flat = (Math.abs(x / w) ** 2.2 + Math.abs(dz / d) ** 2.2) ** (2.6 / 2.2);
    return flat + (dy > 0 ? (dy / up) ** 2.6 : (-dy / 0.34) ** 6) - 1;
  };
  const reach = (o, d) => { let lo = 0, hi = 0.45; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (field(o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m) < 0) lo = m; else hi = m; } return lo; };
  const o = [0, c[1] - 0.03, c[2]], whole = (n) => blown(n, (d) => add(o, d, reach(o, d)));
  const port = (x, y, z) => (z < c[2] ? -1 : within(PORT, Math.abs(x) / k, place(x, y, z)[1]));
  /** Where the mask's face is, `x` out from the middle at `v`, `out` of it. */
  const front = (x, v, out = 0) => { const y = H.height(v), at = [x, y, c[2]], r = reach(at, [0, 0, 1]); return [x, y, c[2] + r + out]; };
  return (body.mask = { H, whole, port, front, reach });
}

export function mask(body, { gear, number }) {
  if (gear.Helmet === 'None') return [];
  const { H, whole, port, front } = maskOf(body), { c, k, place } = H, items = [], finish = `shell ${gear.Helmet}`;
  const put = (name, piece, color, how, more = {}) => { if (piece.idx.length) items.push({ name, piece, color, finish: how, bone: 'head', ...more }); };
  const behind = (x, y, z) => { const [u, v] = place(x, y, z); return within(BEHIND, u, v); };
  // A lip round the port, a ridge back from the brow, a crease along the jaw.
  const skin = shade(swell(whole(72), (x, y, z) => {
    const [u, v] = place(x, y, z), ax = Math.abs(x), near = port(x, y, z);
    return 0.0038 * smooth(-0.017, -0.003, near) + 0.0034 * smooth(0.013, 0.007, Math.abs(ax - 0.03 - 0.12 * Math.max(0, v - 0.06))) * smooth(0.055, 0.075, v) * smooth(-0.03, 0.0, u) + 0.004 * smooth(0.004, -0.004, v + 0.045 + 0.3 * u) * smooth(0.05, 0.08, ax);
  }));
  const shell = cut(skin, (x, y, z) => -Math.max(port(x, y, z), behind(x, y, z)));
  let rest = shell;
  const zone = (name, color, inside) => { const [on, off] = split(rest, inside); rest = off; put(name, on, color, finish); };
  const wave = (u, n) => 1 - Math.abs(((u * n) % 1 + 1) % 1 * 2 - 1);
  const paints = {
    // Licking back from the port and up from the jaw.
    Flames: (x, y, z) => { const [u, v] = place(x, y, z); return 0.006 + 0.075 * wave(v + 0.35 * u, 24) ** 1.7 * (0.65 + 0.35 * Math.sin(v * 60 + 1)) - (0.075 - u) - 0.05 * smooth(0.07, 0.12, v); },
    // Up from the jaw and back over the ear, bent twice.
    Bolt: (x, y, z) => { const [u, v] = place(x, y, z), at = u - 0.02 + 0.55 * clamp(v + 0.02, -0.2, 0.012) - 1.6 * clamp(v - 0.002, 0, 0.02) + 0.55 * clamp(v - 0.028, 0, 0.1); return 0.004 + 0.13 * clamp(0.1 - v, 0.02, 0.16) - Math.abs(at); },
    Stripes: (x, y, z) => { const ax = Math.abs(x), [, v] = place(x, y, z); return Math.max(0.012 - ax, 0.006 - Math.abs(ax - 0.025), -0.1 - v); },
  };
  if (paints[gear['Mask paint']]) zone('mask paint', 'Mask paint', paints[gear['Mask paint']]);
  put('mask', rest, 'Mask', finish);
  put('mask edge', lining(shell, 0.0055).rim, '#1b1d21', 'rubber');
  // The plate behind, hung on straps, over the padding that is under all of it.
  const plate = cut(skin, (x, y, z) => { const [u, v] = place(x, y, z); return Math.min(-0.062 - u + 0.12 * Math.max(0, v - 0.05), v + 0.055, 0.105 - v); });
  put('mask back', plate, 'Mask', finish);
  put('mask back edge', lining(plate, 0.0055).rim, '#1b1d21', 'rubber');
  const under = cut(whole(34), (x, y, z) => { const [u, v] = place(x, y, z); return Math.min(-0.006 - port(x, y, z), Math.max(v + 0.052, u + 0.03, 0), u > -0.03 ? 0.004 - behind(x, y, z) : v + 0.05); });
  put('mask padding', flip(shade(swell(under, -0.0095))), '#1b1d21', 'foam');
  put('mask lining', shade(swell(under, -0.006)), '#1b1d21', 'foam');
  const straps = [];
  for (const [from, to] of [[[-0.03, 0.02], [-0.075, 0.03]], [[-0.022, -0.035], [-0.075, -0.02]], [[-0.028, 0.085], [-0.07, 0.075]]]) {
    for (const m of SIDES) straps.push(tube(range(8, 0, 1).map((t) => { const [u, v] = lerp(from, to, t), p = [0, H.height(v), c[2] + u * k]; return add(p, [m, 0, 0], maskOf(body).reach(p, [1, 0, 0]) + 0.0015); }), 0.0042, 6));
  }
  put('mask straps', join(...straps), '#24262b', 'cloth');

  // The cage: a frame round the port, and bars over it that bow out from the face.
  const wires = [], bow = (x, v) => 0.004 + 0.008 * Math.max(0, 1 - (x / 0.075) ** 2) * smooth(-0.11, -0.05, v), half = PORT.filter(([u]) => u >= -0.005), ring = [];
  for (const [u, v] of half) ring.push([u, v]);
  const edge = [...ring.map(([u, v]) => front(u * k, v, 0.0045)), ...ring.slice().reverse().map(([u, v]) => front(-u * k, v, 0.0045))];
  put('cage frame', tube([...edge, edge[0]], 0.0026, 8), 'Cage', 'coated');
  const inside = (x, v) => within(PORT, Math.abs(x) / k, v) > -0.001;
  /** A bar through `points` [out, up], as far as it is in the port. */
  const bar = (points, r = 0.0019) => { const on = points.filter(([x, v]) => inside(x, v)); if (on.length > 2) wires.push(tube(on.map(([x, v]) => front(x, v, bow(x, v))), r, 6)); };
  const line = (f, a = -0.09, b = 0.09) => range(60, a, b).map(f), cat = gear['Mask cage'] === 'Cat eye';
  if (cat) {
    // Clear of either eye: a lid over it and a bar under it that meet beside the nose.
    for (const m of SIDES) {
      bar(range(40, 0, 1).map((t) => [m * mix(0.004, 0.08, t), 0.004 + 0.027 * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.7 + 0.006 * t]));
      bar(range(40, 0, 1).map((t) => [m * mix(0.004, 0.08, t), 0.002 - 0.027 * Math.sin(Math.PI * t) ** 0.8 - 0.002 * t]));
    }
    bar(range(20, -0.11, 0.036).map((v) => [0, v]));
  } else {
    for (const v of [0.021, -0.014]) bar(line((x) => [x, v]));
    for (const x of [0, 0.036]) for (const m of x ? SIDES : [1]) bar(range(40, -0.11, 0.045).map((v) => [m * x, v]));
  }
  for (const v of [-0.042, -0.062, -0.082]) bar(line((x) => [x, v + 0.9 * x * x]));
  for (const x of [0.022, 0.044]) for (const m of SIDES) bar(range(30, -0.11, cat ? -0.026 : -0.014).map((v) => [m * (x + 0.08 * (v + 0.05)), v]));
  put('mask cage', join(...wires), 'Cage', 'coated');
  const screws = [[0.058, 0.044], [0.083, -0.004], [0.062, -0.075]].flatMap(([u, v]) => SIDES.map((m) => tube([front(m * u * k, v, 0.002), front(m * u * k, v, 0.0062)], 0.0046, 12)));
  put('mask screws', join(...screws), '#b9bcc2', 'metal');

  const { Decals: decals } = gear;
  if ((decals === 'Emblem' || decals === 'Both') && gear.Crest !== 'None') {
    const { piece, uv } = patch(skin, [0, H.height(0.088), c[2] + 0.09], [0, 0.75, 1], 0.05, 0.05, 0.0008);
    put('mask emblem', piece, null, 'decal', { uv, art: (colors) => emblem(256, gear.Crest, { fill: colors.Crest, edge: colors.Numbers }) });
  }
  if (decals === 'Numbers' || decals === 'Both') {
    const two = String(number).length > 1, { piece, uv } = patch(plate, [0, H.height(0.025), c[2] - 0.09], [0, 0.1, -1], two ? 0.062 : 0.036, 0.048, 0.0008);
    put('mask number', piece, null, 'decal', { uv, art: (colors) => lettering(two ? 256 : 160, 192, String(number), { fill: colors.Numbers, weight: 0.16 }) });
  }
  if (gear['Throat guard'] === 'On') {
    // A clear plate that hangs from the chin.
    const low = -0.148, sheet = grid(10, 24, (p, q) => { const t = (q - 0.5) * 2, x = 0.066 * t * (1 - 0.25 * p ** 3), top = front(0, low, 0)[2]; return [x, H.height(low) - 0.012 - p * 0.075 * Math.sqrt(1 - 0.55 * t * t), top - 0.012 - 0.03 * t * t - 0.012 * p]; });
    put('throat guard', sheet, '#ffffff', 'visor Clear');
    put('throat guard edge', tube(range(30, 0, 1).map((q) => { const t = (q - 0.5) * 2; return [0.066 * t * 0.75, H.height(low) - 0.012 - 0.075 * Math.sqrt(1 - 0.55 * t * t), front(0, low, 0)[2] - 0.024 - 0.03 * t * t]; }), 0.0014, 6), '#dfe9f2', 'plastic');
    put('throat guard ties', join(...SIDES.map((m) => tube([front(m * 0.03, low + 0.012, 0.001), [m * 0.03, H.height(low) - 0.018, front(0, low, 0)[2] - 0.016]], 0.0018, 6))), '#24262b', 'cloth');
  }
  return items;
}

// ———————————————————————————————————————————————— the pads

/** The left leg's pad: { at(a, b, c), place(x, y, z) → [a, b] }, `a` out across it, `b` up it, `c` through it to its face. */
export function padOf(body) {
  if (body.pad) return body.pad;
  const { joints: J, size: s, ground, ankle } = body, leg = legOf(body), y0 = ground + LIFT * 0.75 + 0.012 * s, y1 = J.shin[1] + 0.225 * s, half = 0.137 * s, thick = 0.033 * s;
  const toe = J.toes[2] + 0.106 * s;
  /** How far ahead its back is, at `y`: over the skate's toe, in at the ankle, clear of the shin guard, the knee and the pants. */
  const behind = (y) => { const q = leg(Math.max(y, ankle.y)), on = q.z + q.rz + mix(0.026, 0.052, smooth(J.shin[1] - 0.03 * s, J.shin[1] + 0.07 * s, y)) * s; return mix(on, Math.max(on, toe), smooth(y0 + 0.24 * s, y0 + 0.05 * s, y)); };
  const middle = (y) => leg(Math.max(y, ankle.y)).x + mix(0.022, 0.034, smooth(y0, y1, y)) * s;
  // (Rounded off at the top, and drawn in a little over the skate.)
  const wide = (b) => half * (1 - 0.09 * smooth(-0.55, -1, b) - 0.05 * smooth(0.4, 1, b));
  const at = (a, b, c) => { const y = mix(y0, y1, (b + 1) / 2) - 0.035 * s * Math.max(0, b) ** 4 * a * a, soft = 1 - 0.22 * Math.max(0, c) * a ** 4; return [middle(y) + a * wide(b), y, behind(y) + thick + c * thick * soft]; };
  const place = (x, y) => { const b = clamp((y - y0) / (y1 - y0) * 2 - 1, -1, 1); return [(x - middle(y)) / wide(b), b]; };
  return (body.pad = { at, place, half, thick, y0, y1, middle, behind });
}

export function legPads(body, { gear }) {
  const { joints: J, size: s } = body, P = padOf(body), { at, place, thick } = P, leg = legOf(body), items = [];
  // Stiff, and the shin's, but for the foot of it, which gives with the skate.
  const pair = (p) => { const one = boneWeights(body, p, (x, y) => { const f = 0.94 * smooth(P.y0 + 0.25 * s, P.y0 + 0.11 * s, y); return { shinL: 1 - f, footL: f }; }); return join(one, other(body, one)); };
  const put = (name, piece, color, finish = 'leather') => { if (piece.idx.length) items.push({ name, piece: pair(piece), color, finish }); };
  const seams = [-0.62, -0.36, 0.3, 0.52];
  const whole = shade(swell(slab(40, at), (x, y, z, i, p) => {
    // Stitched across at the ankle and the knee, and down the outer roll.
    const [a, b] = place(x, y), face = smooth(0.2, 0.7, p.nor[3 * i + 2]);
    return -0.0055 * s * face * Math.max(...seams.map((v) => smooth(0.022, 0.004, Math.abs(b - v))), smooth(0.05, 0.012, Math.abs(a - 0.72))) + 0.006 * s * face * smooth(0.74, 0.86, a);
  }));
  const [face, rear] = split(whole, (x, y, z) => z - P.behind(y) - thick * 0.75);
  let rest = face;
  const zone = (color, inside, name = 'leg pad marks') => { const [on, off] = split(rest, (x, y) => inside(...place(x, y))); rest = off; put(name, on, color); };
  const style = gear['Leg pads'];
  if (style === 'Chevron') {
    for (const [color, from, to] of [['Pad marks', -0.31, -0.23], ['Pad marks', -0.11, 0.07], ['Stripe', 0.13, 0.175]]) {
      const [on, off] = band(rest, (x, y) => { const [a, b] = place(x, y); return b - 0.42 * (Math.abs(a + 0.1) - 0.4); }, from, to);
      rest = off;
      put('leg pad marks', on, color);
    }
  } else if (style === 'Bars') for (const v of [-0.78, -0.49, -0.03, 0.41, 0.76]) zone('Pad marks', (a, b) => Math.min(0.07 - Math.abs(b - v), 0.72 - a));
  else if (style === 'Blocks') {
    zone('Pad marks', (a, b) => Math.min(b - 0.52, 2));
    zone('Pad marks', (a, b) => -0.62 - b);
    zone('Stripe', (a, b) => Math.min(a - 0.72, 0.52 - b));
  }
  if (style !== 'Blocks') zone('Pad marks', (a) => a - 0.86, 'leg pad edge');
  put('leg pads', rest, 'Leg pads');
  put('leg pad backs', rear, '#22252b', 'nylon');
  // Behind it: the wings round the calf and the knee, and the straps.
  const wing = (m, y, tall, deep, out) => slab(10, (a, b, c) => { const v = y + b * tall, q = leg(v); return [q.x + m * (q.rx + out) + a * 0.011 * s, v, mix(q.z - deep, P.behind(v) + 0.006, (c + 1) / 2)]; }, 6), knee = J.shin[1];
  put('leg pad wings', join(...SIDES.flatMap((m) => [wing(m, knee - 0.2 * s, 0.1 * s, 0.03 * s, 0.034 * s), wing(m, knee, 0.06 * s, 0.01 * s, 0.043 * s)])), 'Leg pads', 'nylon');
  const straps = [knee - 0.265 * s, knee - 0.15 * s, knee - 0.015 * s].map((y) => {
    const q = leg(y), rx = q.rx + 0.036 * s, rz = q.rz + 0.03 * s, sheet = grid(24, 2, (t, w) => { const e = mix(-0.35, Math.PI + 0.35, t); return [q.x + rx * Math.cos(e), y + (w - 0.5) * 0.024 * s, q.z - rz * Math.sin(e)]; });
    const { back, rim } = lining(sheet, 0.003);
    return join(sheet, back, rim);
  });
  put('leg pad straps', join(...straps), '#24262b', 'cloth');
  return items;
}

// ———————————————————————————————————————————————— the hands

/** The left hand at rest: its wrist, the way its fingers run, the way its palm faces, and across it to the thumb's side. */
export function handOf({ skeleton }) {
  const at = (n) => skeleton.pivots[skeleton.index.get(n)], wrist = at('handL'), run = unit(sub(at('middle1L'), wrist)), over = sub(at('index1L'), at('pinky1L'));
  let palm = unit(cross(run, over));
  if (palm[0] > 0) palm = palm.map((v) => -v);
  const side = unit(cross(palm, run));
  return { wrist, run, palm, thumb: dot(side, over) > 0 ? side : side.map((v) => -v) };
}
/** Where a puck lies in the glove, and against the blocker's board: [along the fingers, toward the thumb, out of the palm] from the wrist, in meters. */
export const POCKET = [0.135, 0.05, 0.05], BOARD = [-0.02, 0.012, -0.105];
export const inHand = (body, [along, thumb, palm], s) => { const H = handOf(body); return add(add(add(H.wrist, H.run, along * s), H.thumb, thumb * s), H.palm, palm * s); };

/** What goes on round the wrist from either: a soft sleeve that bends with it. */
function cuff(body) {
  const { size: s } = body, H = handOf(body), J = body.joints, axis = unit(sub(J.hand, J.fore)), out = unit(add(H.thumb, axis, -dot(H.thumb, axis))), up = cross(axis, out);
  const sheet = grid(16, 36, (p, q) => { const e = q * Math.PI * 2, r = mix(0.042, 0.063, p ** 0.7) * s, o = add(J.hand, axis, mix(0.035, -0.125, p) * s); return add(add(o, out, r * Math.cos(e)), up, r * Math.sin(e)); });
  const { back, rim } = lining(sheet, 0.005 * s);
  return boneWeights(body, join(sheet, back, rim), (x, y, z) => { const h = smooth(-0.05 * s, 0.03 * s, dot(sub([x, y, z], J.hand), axis)); return { handL: h, foreL: 1 - h }; });
}

/** The board across the back of the hand that has the stick, over the glove it is sewn to. */
function blocker(body, { gear }) {
  const { size: s } = body, H = handOf(body), items = [];
  const put = (name, piece, color, finish = 'leather') => { if (piece.idx.length) items.push({ name, piece: boneWeights(body, piece, () => ({ handL: 1 })), color, finish }); };
  const world = (u, v, w) => add(add(add(H.wrist, H.run, (u + BOARD[0]) * s), H.thumb, (v + BOARD[1]) * s), H.palm, w * s);
  const local = (p) => { const d = sub(p, H.wrist); return [dot(d, H.run) / s - BOARD[0], dot(d, H.thumb) / s - BOARD[1], dot(d, H.palm) / s]; };
  // Flat, but for the fingers' end, which turns out a little.
  const L = 0.185, W = 0.101, T = 0.016, lie = (u) => -0.071 - 0.03 * smooth(0.09, 0.19, u);
  const whole = shade(swell(slab(30, (a, b, c) => world(a * L, b * W * (1 - 0.03 * a * a), lie(a * L) - c * T)), (x, y, z, i, p) => {
    const [u, v] = local([x, y, z]), face = smooth(0.3, 0.8, -dot(p.nor.slice(3 * i, 3 * i + 3), H.palm));
    return -0.004 * s * face * Math.max(smooth(0.005, 0.0015, Math.abs(Math.abs(v) - 0.074)), smooth(0.005, 0.0015, Math.abs(u - 0.088)));
  }));
  const [face, rear] = split(whole, (x, y, z) => { const [u, , w] = local([x, y, z]); return lie(u) - w - T * 0.2; });
  let rest = face;
  const zone = (color, inside) => { const [on, off] = split(rest, (x, y, z) => inside(...local([x, y, z]))); rest = off; put('blocker marks', on, color); };
  const style = gear['Leg pads'];
  if (style === 'Chevron') {
    for (const [color, from, to] of [['Pad marks', -0.05, 0.01], ['Stripe', 0.027, 0.043]]) {
      const [on, off] = band(rest, (x, y, z) => { const [u, v] = local([x, y, z]); return u - 0.5 * (Math.abs(v) - 0.05); }, from, to);
      rest = off;
      put('blocker marks', on, color);
    }
  }
  if (style === 'Bars') for (const at of [-0.11, 0, 0.13]) zone('Pad marks', (u) => 0.022 - Math.abs(u - at));
  if (style === 'Blocks') { zone('Pad marks', (u) => u - 0.088); zone('Stripe', (u) => -0.12 - u); }
  put('blocker', rest, 'Leg pads');
  put('blocker back', rear, 'Pad marks');
  // What joins it to the glove, and the thumb's guard.
  put('blocker mount', slab(10, (a, b, c) => world(0.03 + a * 0.085, -BOARD[1] + b * 0.042, -0.036 + c * 0.024), 5), '#22252b', 'foam');
  items.push({ name: 'blocker sleeve', piece: cuff(body), color: 'Pad marks', finish: 'nylon' });
  return items;
}

/** The catching glove: a deep pocket round the whole hand, laced to a web by the thumb, and a cuff that faces out with it. */
function trapper(body, { gear }) {
  const { size: s } = body, H = handOf(body), items = [];
  const put = (name, piece, color, finish = 'leather') => { if (piece.idx.length) items.push({ name, piece: boneWeights(body, piece, () => ({ handL: 1 })), color, finish }); };
  const world = (u, v, w) => add(add(add(H.wrist, H.run, u * s), H.thumb, v * s), H.palm, w * s);
  const local = (p) => { const d = sub(p, H.wrist); return [dot(d, H.run) / s, dot(d, H.thumb) / s, dot(d, H.palm) / s]; };
  const mid = [0.128, 0.034];
  // Round it, `e` from the fingers' way toward the thumb's: how far its rim is, and how much of it is web.
  const web = (e) => smooth(0.42, 0.62, e) * smooth(1.42, 1.22, e), away = (e) => Math.atan2(Math.sin(e), Math.cos(e));
  const rim = (e) => { const g = away(e); return 0.139 + 0.022 * Math.exp(-4 * (g - 0.75) ** 2) - 0.03 * smooth(1.9, 2.8, Math.abs(g)); };
  const deep = (r) => 0.026 + 0.078 * r ** 2.4, thick = (r, e) => mix(mix(0.058, 0.03, smooth(0.35, 0.95, r)), 0.008, web(away(e)) * smooth(0.45, 0.62, r));
  const polar = (rows, w) => grid(rows, 96, (p, q) => { const e = q * Math.PI * 2, r = Math.max(0.02, p), R = rim(e) * r; return world(mid[0] + R * Math.cos(e), mid[1] + R * Math.sin(e), w(r, e)); });
  const of = (p) => { const [u, v] = local(p), e = Math.atan2(v - mid[1], u - mid[0]); return [Math.hypot(u - mid[0], v - mid[1]) / rim(e), e]; };
  const facing = (p, way) => { const i = 3 * Math.floor(p.nor.length / 6); return dot([p.nor[i], p.nor[i + 1], p.nor[i + 2]], H.palm) * way > 0 ? p : flip(p); };
  // (Pleated a little where the pocket folds.)
  const inner = facing(polar(22, (r) => deep(r)), 1), outer = facing(polar(22, (r, e) => deep(r) - thick(r, e) * Math.sqrt(Math.max(0, 1 - r ** 6))), -1);
  const lattice = (x, y, z) => {
    // Above nothing where the web is laced rather than solid.
    const [r, e] = of([x, y, z]), t = (e - 0.52) / 0.8;
    if (t < 0 || t > 1 || r < 0.5 || r > 0.93) return -1;
    const a = Math.abs(((t * 5) % 1) - 0.5), b = Math.abs((((r - 0.5) / 0.43 * 4) % 1) - 0.5);
    return (0.33 - Math.max(a, b)) * 0.05;
  };
  const holes = (p) => cut(p, (x, y, z) => -lattice(x, y, z)), isWeb = (x, y, z) => { const [r, e] = of([x, y, z]); return Math.min((r - 0.47) * 0.13, (e - 0.5) * 0.1, (1.34 - e) * 0.1); };
  const [webIn, palmIn] = split(holes(inner), isWeb), [webOut, back] = split(holes(outer), isWeb);
  put('catcher pocket', palmIn, 'Palms', 'leather');
  put('catcher web', join(webIn, webOut), 'Pad marks', 'leather');
  const [fingers, heel] = split(back, (x, y, z) => { const [r, e] = of([x, y, z]); return Math.min((r - 0.55) * 0.13, (1.0 - Math.abs(e + 0.6)) * 0.1); });
  put('catcher', heel, 'Leg pads');
  put('catcher marks', fingers, gear['Leg pads'] === 'Plain' ? 'Leg pads' : 'Pad marks');
  const around = range(96, 0, 1).map((q) => { const e = q * Math.PI * 2, R = rim(e); return world(mid[0] + R * Math.cos(e), mid[1] + R * Math.sin(e), deep(1) - 0.003); });
  put('catcher edge', tube(around, 0.0078 * s, 8), 'Trim');
  // The laces over the edge.
  put('catcher laces', join(...range(22, 0.03, 0.97).map((q) => { const e = q * Math.PI * 2, R = rim(e), on = (r, w) => world(mid[0] + (R + r) * Math.cos(e), mid[1] + (R + r) * Math.sin(e), deep(1) + w); return tube([on(-0.014, 0.0005), on(-0.004, 0.0062), on(0.007, 0.002), on(0.007, -0.01)], 0.0021 * s, 6); })), 'Laces', 'cloth');
  // The cuff: a board across the inside of the wrist, turned with the pocket, and a sleeve that goes round the arm behind it.
  const board = shade(slab(16, (a, b, c) => world(-0.052 + a * 0.066, 0.012 + b * (0.092 + 0.012 * a), 0.064 + 0.012 * a + c * 0.0125), 8));
  const [mark, plain] = split(board, (x, y, z) => { const [u, v] = local([x, y, z]); return Math.min(0.016 - Math.abs(u + 0.055), 0.075 - Math.abs(v - 0.012)); });
  put('catcher cuff', plain, 'Leg pads');
  put('catcher cuff mark', mark, gear['Leg pads'] === 'Plain' ? 'Leg pads' : 'Pad marks');
  items.push({ name: 'catcher sleeve', piece: cuff(body), color: 'Pad marks', finish: 'nylon' });
  return items;
}

function hands(body, choices) {
  const { gear } = choices;
  if (gear.Gloves === 'None') return gloves(body, choices);
  const catches = gear.Catches === 'Left' ? 1 : -1, S = catches > 0 ? 'left' : 'right', items = [];
  // The arms, and on the stick's side a glove whose back is the blocker's.
  for (const item of gloves(body, { ...choices, gear: { ...gear, Gloves: 'Tapered' } })) if (!item.name.startsWith(`${S} `) && !/glove (trim|cuff)/.test(item.name)) items.push(item);
  const { skeleton } = body;
  for (const [make, m] of [[trapper, catches], [blocker, -catches]]) for (const item of make(body, choices)) items.push({ ...item, name: `${m > 0 ? 'left' : 'right'} ${item.name}`, piece: m > 0 ? item.piece : other({ ...body, skeleton }, item.piece) });
  return items;
}

/** The parts of a hockey player's gear, each a goalie's or a skater's as `Kit` says. */
const either = (goalie, skater) => (body, choices) => (choices.gear.Kit === 'Goalie' ? goalie(body, choices) : skater(body, choices));
const none = () => [];
export const HOCKEY_PARTS = Object.freeze({
  ...PARTS,
  helmet: { build: either(mask, helmet), from: [...PARTS.helmet.from, 'Kit', 'Mask cage', 'Mask paint', 'Throat guard'] },
  chinstrap: { build: either(none, chinstrap), from: [...PARTS.chinstrap.from, 'Kit'] },
  jersey: { build: jersey, from: [...PARTS.jersey.from, 'Kit'] },
  gloves: { build: either(hands, gloves), from: [...PARTS.gloves.from, 'Kit', 'Catches', 'Leg pads'] },
  pants: { build: pants, from: [...PARTS.pants.from, 'Kit'] },
  legPads: { build: either(legPads, none), from: ['Kit', 'Leg pads'] },
});
export const HOCKEY_GEAR = Object.freeze({ ...GEAR, ...GOALIE_GEAR });
