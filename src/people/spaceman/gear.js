import { emblemBurst, pinstripes, script } from './art.js';
import { lettering } from '../athlete/art.js';
import { add, armAlong, block, cross, dot, mix, patch, range, rounded, shareOf, SIDES, sub, unit, within } from '../athlete/body.js';
import { band, blown, both, clamp, cut, flip, grid, join, lining, melt, nets, shade, smooth, split, swell, tube } from '../athlete/cloth.js';
import { boneWeights, legOf, other } from '../hockey/gear.js';

/**
 * A ballplayer's spacesuit, piece by piece, as the players' gear is (hockey/gear.js): every builder takes the measured
 * body and the choices, and returns [{ name, piece, color, finish, bone, uv, art }, ...]. At rest, in meters: he stands
 * facing +z, his left toward +x.
 */

/** What can be chosen of the gear, its default first. */
export const GEAR = Object.freeze({
  Helmet: ['On', 'None'],
  Visor: ['Clear', 'Gold', 'Ice', 'Smoke'],
  Bill: ['On', 'None'],
  'Ear flap': ['Left', 'Right', 'Both', 'None'],
  Pinstripes: ['On', 'None'],
  Script: ['On', 'None'],
  Pack: ['On', 'None'],
  'Chest box': ['On', 'None'],
});

/** The colors of the gear, and what each is on. */
export const GEAR_COLORS = Object.freeze({
  Suit: 'the pressure suit', Pinstripes: 'its pinstripes', Panels: 'its side panels, the bill, the crown stripe, the rings\' bands',
  Joints: 'the bellows at the elbows, the knees and the waist', Helmet: 'the shell', Pack: 'the life support', Metal: 'the rings, the buckle, the fittings',
  Gloves: 'the gloves', Palms: 'their palms', Boots: 'the boots', Soles: 'their soles, the belt', Numbers: 'the script and the numbers', Trim: 'their edge',
  Crest: 'the sunburst', Glow: 'everything that is lit',
});

/** How far the soles stand him off the ground past the hero's boots, in meters. */
export const LIFT = 0.03;

const putter = (items, bone) => (name, piece, color, finish, more = {}) => { if (piece.idx.length) items.push({ name, piece, color, finish, ...(bone && { bone }), ...more }); };

/** A flat disc standing `h` out from `o` along `n`, `r` across the middle, its edge eased. */
function disc(o, n, r, h, sides = 40) {
  const u = unit(cross(n, Math.abs(n[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), w = cross(n, u), e = Math.min(h, r) * 0.22;
  const line = [[0.001, h], [r - 2 * e, h], [r - e, h - 0.08 * e], [r - 0.3 * e, h - 0.4 * e], [r, h - e], [r, h - 1.6 * e], [r, 0]];
  const made = grid(line.length - 1, sides, (p, q) => { const [a, b] = line[Math.round(p * (line.length - 1))], t = q * Math.PI * 2; return add(add(add(o, n, b), u, Math.cos(t) * a), w, Math.sin(t) * a); });
  return dot(made.nor.slice(0, 3), n) > 0 ? made : flip(made);
}

/** `p` with its points drawn toward their neighbors' middle, `times` over: a muscled body evened out to what a pressurized suit over it shows. */
function relax(p, times) {
  const n = p.pos.length / 3, near = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < p.idx.length; t += 3) for (let e = 0; e < 3; e++) { near[p.idx[t + e]].add(p.idx[t + (e + 1) % 3]); near[p.idx[t + (e + 1) % 3]].add(p.idx[t + e]); }
  let pos = p.pos.slice();
  for (let k = 0; k < times; k++) {
    const next = pos.slice();
    for (let i = 0; i < n; i++) {
      if (!near[i].size) continue;
      for (let a = 0; a < 3; a++) { let sum = 0; for (const j of near[i]) sum += pos[3 * j + a]; next[3 * i + a] = (pos[3 * i + a] + sum / near[i].size) / 2; }
    }
    pos = next;
  }
  return shade({ ...p, pos });
}

// ———————————————————————————————————————————————— the suit

/** The bellows: soft ridges `pitch` apart within `half` of the joint. */
const bellows = (d, half, pitch) => smooth(half, half * 0.72, Math.abs(d)) * Math.cos(d / pitch * Math.PI * 2);

export function suit(body, { gear }) {
  const { joints: J, size: s, upper, reach } = body, leg = legOf(body), items = [], put = putter(items);
  const cuff = reach - 0.012 * s, boot = body.ankle.y + 0.03 * s, knee = J.shin[1], waist = J.hips[1] + 0.105 * s, belt = J.hips[1] + 0.022 * s;
  const whole = relax(cut(body.suit, (x, y, z, i, p) => (shareOf(body, p, i, body.sets.arm) > 0.5 ? cuff - armAlong(body, x, y, z) : y - boot)), 60);
  const onArm = (i, p) => shareOf(body, p, i, body.sets.arm);
  const elbow = (x, y, z) => armAlong(body, x, y, z) - upper;
  const puffed = shade(swell(whole, (x, y, z, i, p) => {
    const arm = smooth(0.3, 0.7, onArm(i, p)), inward = -Math.sign(x) * p.nor[3 * i];
    const sleeve = 0.0165 + 0.0042 * bellows(elbow(x, y, z), 0.062 * s, 0.0205 * s) + 0.004 * smooth(0.1, 0.02, armAlong(body, x, y, z)) - 0.006 * smooth(reach - 0.1 * s, reach, armAlong(body, x, y, z));
    let trunk = 0.0195 + 0.0036 * bellows(y - waist, 0.05 * s, 0.024 * s) + 0.0046 * bellows(y - knee, 0.07 * s, 0.0235 * s) * smooth(J.thigh[1] - 0.1, knee + 0.1, y);
    trunk += 0.006 * smooth(knee - 0.05, boot, y) - 0.012 * smooth(J.arm[1] + 0.02 * s, J.neck[1], y);
    // (The legs are not let into each other.)
    if (y < J.thigh[1] + 0.02 && inward > 0) trunk = mix(trunk, clamp(Math.abs(x) - 0.007, 0.002, trunk), smooth(0, 0.35, inward));
    return mix(trunk, sleeve, arm) * s;
  }));
  // (Any of the four sources a point of the cloth is measured from is the body's own, so these are asked of the cloth as it hangs.)
  let rest = puffed;
  const zone = (name, color, finish, inside, lift = 0) => { const [on, off] = split(rest, inside); rest = off; put(name, lift ? swell(on, lift) : on, color, finish); };
  const strip = (name, color, finish, along, a, b, lift = 0) => { const [on, off] = band(rest, along, a, b); rest = off; put(name, lift ? swell(on, lift) : on, color, finish); };
  const sleeved = (f) => (x, y, z, i, p) => (onArm(i, p) > 0.5 ? f(x, y, z) : -0.05);
  const bodied = (f) => (x, y, z, i, p) => (onArm(i, p) > 0.5 ? -0.05 : f(x, y, z));

  zone('suit elbows', 'Joints', 'bellows', sleeved((x, y, z) => 0.056 * s - Math.abs(elbow(x, y, z))));
  zone('suit knees', 'Joints', 'bellows', bodied((x, y) => 0.062 * s - Math.abs(y - knee)));
  zone('suit waist', 'Joints', 'bellows', bodied((x, y) => 0.043 * s - Math.abs(y - waist)));
  zone('belt', 'Soles', 'leather', bodied((x, y) => 0.021 * s - Math.abs(y - belt)), 0.004);
  // The bands: round the upper arms, and above the knees.
  for (const [a, b, color] of [[0.152, 0.186, 'Panels'], [0.19, 0.197, 'Crest']]) strip(`sleeve band ${color}`, color, 'pressure', (x, y, z, i, p) => (onArm(i, p) > 0.4 ? armAlong(body, x, y, z) : -1), a * s, b * s, 0.0012);
  for (const [a, b, color] of [[0.095, 0.125, 'Panels'], [0.129, 0.136, 'Crest']]) strip(`leg band ${color}`, color, 'pressure', (x, y, z, i, p) => (onArm(i, p) > 0.4 ? 1 : y - knee), a * s, b * s, 0.0012);
  // The side panels: from under the arms to the belt, and on down the legs' outsides.
  const mid = (y) => { const r = body.torso(y); return (r.front + r.back) / 2; };
  zone('suit side panels', 'Panels', 'pressure', bodied((x, y, z) => {
    if (y > belt) { const r = body.torso(y); return Math.min(0.036 * s - Math.abs(z - mid(y)) - 0.4 * Math.max(0, y - J.arm[1] + 0.12), Math.abs(x) - r.w * 0.6); }
    const q = leg(y); return Math.min(0.026 * s - Math.abs(z - q.z), Math.abs(x) - q.x);
  }));
  // The yoke over the shoulders.
  zone('suit yoke', 'Panels', 'pressure', (x, y) => y - J.arm[1] + 0.004 * s - 0.25 * Math.max(0, 0.13 * s - Math.abs(x)));

  if (gear.Pinstripes === 'On') {
    const turn = (dx, dz) => Math.abs(Math.atan2(dx, dz)) / Math.PI;
    // How many stripes go halfway round: the trunk's, a leg's, an arm's.
    const [trunk, limbs] = split(rest, (x, y, z, i, p) => (onArm(i, p) > 0.5 ? -1 : y - belt)), [arms, legs] = split(limbs, (x, y, z, i, p) => onArm(i, p) - 0.5);
    const art = pinstripes, v = 0.5;
    put('suit trunk', trunk, null, 'striped', { art, uv: (x, y, z) => [(turn(x, (z - mid(y)) * 1.3) * 13) / 16, v] });
    put('suit legs', legs, null, 'striped', { art, uv: (x, y, z) => { const q = leg(y); return [(turn(Math.abs(x) - q.x, z - q.z) * 8) / 16, v]; } });
    const run = (x, y, z) => { const a = armAlong(body, x, y, z), low = a > upper, d = unit(low ? sub(J.hand, J.fore) : sub(J.fore, J.arm)), o = add(low ? J.fore : J.arm, d, low ? a - upper : a); return turn((Math.abs(x) - o[0]) * -d[1] + (y - o[1]) * d[0], z - o[2]); };
    put('suit sleeves', arms, null, 'striped', { art, uv: (x, y, z) => [(run(x, y, z) * 6) / 16, v] });
  } else put('suit', rest, 'Suit', 'pressure');

  // The buckle: a sunburst on a disc.
  const front = body.torso(belt).front + 0.0245 * s, face = [0, belt, front];
  const id = { bone: 'hips' };
  put('buckle', disc(add(face, [0, 0, -0.012]), [0, 0, 1], 0.031 * s, 0.018), 'Metal', 'polished', id);
  put('buckle burst', join(...range(11, 0, 11).map((k) => { const a = k / 12 * Math.PI * 2, r = (k % 2 ? 0.018 : 0.024) * s; return tube([add(face, [0, 0, 0.0068]), add(face, [Math.sin(a) * r, Math.cos(a) * r, 0.0068])], (t) => (0.0032 - 0.0018 * t) * s, 6); })), 'Panels', 'coated', id);

  const print = (name, at, out, w, h, art) => { const { piece, uv } = patch(puffed, at, out, w, h, 0.0022); put(name, piece, null, 'print', { uv, art }); };
  if (gear.Script === 'On') print('chest script', [0, J.arm[1] - 0.088 * s, 0.1], [0, 0.1, 1], 0.33 * s, 0.1 * s, (colors) => script(1024, 310, 'CLAUDE', colors));
  for (const m of SIDES) print(`mission patch ${m > 0 ? 'L' : 'R'}`, [m * (J.arm[0] + 0.04 * s), J.arm[1] - 0.085 * s, J.arm[2]], [m, 0.2, 0.12], 0.078 * s, 0.078 * s, (colors) => emblemBurst(320, colors, true));
  return items;
}

// ———————————————————————————————————————————————— the helmet

/** The helmet's hull: a shell round the head with room for a face and a breath. Places on it are `th` round from ahead toward the left, `h` up from the eyes. */
function hullOf(body) {
  if (body.hull) return body.hull;
  const { head, joints: J, size: s } = body, eye = J.eye[1];
  const c = [0, eye - 0.018 * s, (head.front + head.back) / 2 + 0.002], a = head.wide + 0.05 * s, b = (head.front - head.back) / 2 + 0.05 * s, top = head.top + 0.046 * s - c[1];
  const field = (x, y, z) => {
    const dy = y - c[1], dz = z - c[2], round = (Math.abs(x / a) ** 2.15 + Math.abs(dz / b) ** 2.15) ** (2.3 / 2.15);
    return round + (dy > 0 ? dy / top : -dy / (0.262 * s)) ** 2.3 - 1;
  };
  const reachTo = (o, d) => { let lo = 0, hi = 0.5; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (field(o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m) < 0) lo = m; else hi = m; } return lo; };
  const normal = (p) => unit([0, 1, 2].map((i) => { const q = p.slice(), r = p.slice(); q[i] += 1e-4; r[i] -= 1e-4; return field(...q) - field(...r); }));
  const at = (th, h, out = 0) => { const o = [0, eye + h, c[2]], d = [Math.sin(th), 0, Math.cos(th)], p = add(o, d, reachTo(o, d)); return out ? add(p, normal(p), out) : p; };
  const place = (x, y, z) => [Math.atan2(x, z - c[2]), y - eye];
  const whole = shade(blown(60, (d) => add(c, d, reachTo(c, d))));
  return (body.hull = { c, a, b, eye, at, place, normal, whole, low: -0.158 * s });
}

const WINDOW = rounded([[-1.12, 0.05], [1.12, 0.05], [1.2, -0.03], [0.98, -0.118], [-0.98, -0.118], [-1.2, -0.03]], 4);

export function helmet(body, { gear }) {
  if (gear.Helmet === 'None') return [];
  const { size: s } = body, H = hullOf(body), { c, eye, at, place, normal, whole, low } = H, items = [], put = putter(items, 'head');
  const window = WINDOW.map(([t, h]) => [t, h * s]);
  // (Round the window, angles are taken as lengths, so a distance is one either way.)
  const flat = window.map(([t, h]) => [t * 0.14 * s, h]), open = (x, y, z) => { const [t, h] = place(x, y, z); return within(flat, t * 0.14 * s, h); };
  const shell = cut(whole, (x, y, z) => Math.min(-open(x, y, z), y - eye - low));
  const { back, rim } = lining(shell, 0.006);
  const [stripe, sides] = split(shell, (x, y, z) => { const [, h] = place(x, y, z); return Math.min(0.02 * s - Math.abs(x), h - 0.02, z < c[2] ? h + 0.1 : 1); });
  const [edges, plain] = split(sides, (x, y, z) => { const [, h] = place(x, y, z); return Math.min(0.0275 * s - Math.abs(x), h - 0.02); });
  put('helmet shell', join(plain, rim), 'Helmet', 'shell Gloss');
  put('helmet stripe', swell(stripe, 0.0012), 'Panels', 'shell Gloss');
  put('helmet stripe edges', edges, 'Metal', 'polished');
  put('helmet padding', swell(back, 0), '#1a1c22', 'foam');
  put('visor', swell(cut(whole, (x, y, z) => open(x, y, z) + 0.004), -0.0015), '#ffffff', `visor ${gear.Visor}`);
  const loop = window.map(([t, h]) => at(t, h, 0.001));
  put('visor frame', tube([...loop, loop[0]], 0.0052 * s, 10), 'Metal', 'polished');
  put('visor gasket', tube([...window, window[0]].map(([t, h]) => at(t * 0.965, h * 0.94 - 0.001, 0.0005)), 0.0034 * s, 8), '#17181c', 'rubber');

  // The collar's upper half, which turns with it.
  const ring = (h, out, r) => tube(range(64, 0, Math.PI * 2).map((t) => at(t, h, out)), r, 10);
  put('helmet ring', ring(low, 0.002, 0.0085 * s), 'Metal', 'polished');
  put('helmet ring band', ring(low + 0.0145 * s, 0.0005, 0.0045 * s), 'Panels', 'coated');

  const flaps = { Left: [1], Right: [-1], Both: SIDES, None: [] }[gear['Ear flap']];
  const shape = rounded([[-0.055, 0.052], [0.05, 0.052], [0.064, 0.012], [0.056, -0.05], [0.03, -0.092], [-0.012, -0.1], [-0.04, -0.07], [-0.058, -0.02]], 3).map((p) => p.map((v) => v * s));
  const discs = [], lit = [];
  for (const m of SIDES) {
    const flap = flaps.includes(m), out = flap ? 0.0095 : 0;
    if (flap) {
      const cover = shade(swell(cut(whole, (x, y, z) => (x * m < 0 ? -1 : within(shape, z - c[2], y - eye))), (x, y, z) => 0.0085 * smooth(-0.002, 0.012, within(shape, z - c[2], y - eye)) + 0.0025)), edge = lining(cover, 0.006);
      put(`ear flap ${m > 0 ? 'L' : 'R'}`, join(cover, edge.rim, edge.back), 'Helmet', 'shell Gloss');
      const line = shape.map(([u, h]) => { const p = at(m * (Math.PI / 2 - Math.asin(clamp(u / H.b, -1, 1))), h); return add(p, normal(p), 0.0032); });
      put(`ear flap edge ${m > 0 ? 'L' : 'R'}`, tube([...line, line[0]], 0.0027 * s, 8), 'Panels', 'coated');
    }
    // The radio over each ear.
    const p = at(m * Math.PI / 2, -0.018 * s, out - 0.002), n = normal(at(m * Math.PI / 2, -0.018 * s));
    discs.push(disc(p, n, 0.027 * s, 0.013 * s), disc(add(p, n, 0.012 * s), n, 0.0145 * s, 0.0065 * s));
    const u = unit(cross(n, [0, 1, 0])), w = cross(n, u);
    lit.push(tube(range(40, 0, Math.PI * 2).map((t) => add(add(add(p, n, 0.0135 * s), u, Math.cos(t) * 0.0195 * s), w, Math.sin(t) * 0.0195 * s)), 0.0021 * s, 8));
    // A lamp at each temple.
    const l = at(m * 1.28, 0.074 * s, 0.006), ahead = unit([m * 0.25, 0, 1]), side = unit(cross([0, 1, 0], ahead));
    discs.push(block(l, [side, [0, 1, 0], ahead], [0.012 * s, 0.0095 * s, 0.02 * s]));
    lit.push(disc(add(l, ahead, 0.018 * s), ahead, 0.0072 * s, 0.0032 * s, 20));
  }
  // The aerial.
  const root = at(-2.3, 0.06 * s, -0.001), up = unit([-0.18, 1, -0.32]), tip = add(root, up, 0.135 * s);
  discs.push(tube([root, add(root, up, 0.022 * s)], 0.006 * s, 12), tube([root, tip], 0.0019 * s, 8));
  lit.push(blown(8, (d) => add(tip, d, 0.0058 * s)));
  put('helmet fittings', join(...discs), 'Metal', 'polished');
  put('helmet lights', join(...lit), 'Glow', 'glow');

  if (gear.Bill === 'On') {
    const most = 1.02, bill = grid(14, 36, (p, q) => {
      const th = mix(-most, most, q), e = Math.sin(th) / Math.sin(most), far = 0.092 * s * Math.sqrt(Math.max(0, 1 - e * e)), o = at(th, (0.061 - 0.006 * e * e) * s, -0.004);
      return [o[0] * (1 - 0.03 * p), o[1] - 0.015 * p ** 1.3 * (far / 0.09) - 0.024 * e * e * p * (far / 0.09), o[2] + far * p];
    });
    const turned = lining(bill, 0.0045);
    put('bill', join(bill, turned.back, turned.rim), 'Panels', 'shell Gloss');
    put('bill edge', tube(range(48, 0, 1).map((q) => { const e = Math.sin(mix(-most, most, q)) / Math.sin(most), far = 0.092 * s * Math.sqrt(Math.max(0, 1 - e * e)), o = at(mix(-most, most, q), (0.061 - 0.006 * e * e) * s, -0.004); return [o[0] * 0.97, o[1] - 0.0022 - 0.015 * (far / 0.09) - 0.024 * e * e * (far / 0.09), o[2] + far]; }), 0.0032 * s, 8), 'Metal', 'polished');
  }
  const { piece, uv } = patch(whole, [0, eye + 0.112 * s, c[2] + H.b * 0.8], [0, 0.62, 1], 0.082 * s, 0.082 * s, 0.0032);
  put('helmet crest', piece, null, 'decal', { uv, art: (colors) => emblemBurst(384, colors, true) });
  return items;
}

/** The collar's lower half: a ring on the shoulders. */
export function collar(body, { gear }) {
  const { joints: J, size: s } = body, H = hullOf(body), items = [], put = putter(items, 'chest'), y = H.eye + H.low - 0.02 * s;
  const on = (r, dy) => range(64, 0, Math.PI * 2).map((t) => [Math.sin(t) * r * s, y + dy * s - 0.022 * s * Math.cos(t), mix(J.neck[2], H.c[2], 0.72) + Math.cos(t) * r * 1.12 * s]);
  put('collar ring', tube(on(0.118, 0), 0.013 * s, 14), 'Metal', 'polished');
  put('collar band', tube(on(0.127, -0.017), 0.011 * s, 14), 'Panels', 'coated');
  put('collar seat', tube(on(0.128, -0.036), 0.016 * s, 14), 'Joints', 'bellows');
  if (gear.Helmet !== 'None') put('collar bellows', tube(on(0.112, 0.012), 0.008 * s, 12), 'Joints', 'bellows');
  return items;
}

// ———————————————————————————————————————————————— what he carries

export function pack(body, { gear, number }) {
  if (gear.Pack === 'None') return [];
  const { joints: J, size: s } = body, items = [], put = putter(items, 'chest'), A = J.arm;
  const y = A[1] - 0.17 * s, back = Math.min(body.torso(y).back, body.torso(y + 0.08).back) - 0.022 * s, deep = 0.052 * s, z = back - deep, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const rows = (d) => nets(d, [-0.2 * s, y - 0.27 * s, z - 0.09 * s], [0.2 * s, y + 0.22 * s, z + 0.09 * s], 0.0085);
  const box = (cx, cy, cz, hx, hy, hz, r) => (x, yy, zz) => { const q = [Math.abs(x - cx) - hx + r, Math.abs(yy - cy) - hy + r, Math.abs(zz - cz) - hz + r]; return Math.hypot(...q.map((v) => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - r; };
  const main = box(0, y, z, 0.132 * s, 0.172 * s, deep, 0.026 * s), lid = box(0, y + 0.128 * s, z - 0.01 * s, 0.108 * s, 0.05 * s, deep, 0.022 * s);
  put('pack', rows((x, yy, zz) => melt(main(x, yy, zz), lid(x, yy, zz), 0.012 * s)), 'Pack', 'shell Gloss');
  // Tanks down either side, in their bands.
  const tanks = [], caps = [], bands = [], lit = [], pipes = [];
  for (const m of SIDES) {
    const at = [m * 0.147 * s, y - 0.01 * s, z - 0.004 * s];
    tanks.push(tube(range(20, -0.13 * s, 0.13 * s).map((h) => add(at, Y, h)), (t) => 0.029 * s * Math.sqrt(clamp(1 - ((Math.abs(t - 0.5) - 0.36) / 0.145 > 0 ? ((Math.abs(t - 0.5) - 0.36) / 0.145) ** 2 : 0), 0.05, 1)), 24));
    for (const h of [-0.07, 0.07]) bands.push(tube(range(32, 0, Math.PI * 2).map((t) => add(at, [Math.cos(t) * 0.029 * s, h * s, Math.sin(t) * 0.029 * s])), 0.0036 * s, 8));
    caps.push(tube([add(at, Y, 0.128 * s), add(at, Y, 0.146 * s)], 0.009 * s, 14));
    // A thruster under each.
    const nozzle = add(add(at, Y, -0.142 * s), X, -m * 0.045 * s);
    const way = unit([m * 0.12, -1, -0.35]), wx = unit(cross(way, [0, 0, 1])), wz = cross(way, wx);
    const bell = grid(10, 28, (t, q) => { const r = (0.011 + 0.019 * t ** 0.65) * s, c = q * Math.PI * 2; return add(add(add(nozzle, way, (0.054 * t - 0.014) * s), wx, Math.cos(c) * r), wz, Math.sin(c) * r); }), wall = lining(bell, 0.002 * s);
    caps.push(join(bell, wall.back, wall.rim));
    const mouth = add(nozzle, way, 0.022 * s);
    lit.push(disc(mouth, way, 0.021 * s, 0.006 * s, 28));
    // The hose, round the ribs to the box on the chest.
    const from = [m * 0.1 * s, y - 0.155 * s, z + 0.02 * s], low = y - 0.1 * s, r = body.torso(low);
    pipes.push(tube(range(26, 0, 1).map((t) => {
      const a = mix(-2.5, -0.35, t), e = 0.036 * s, mid = (r.front + r.back) / 2, half = (r.front - r.back) / 2, p = [m * -Math.sin(a) * (r.w + e), mix(low - 0.03 * s, y - 0.075 * s, smooth(0.3, 1, t)), mid + Math.cos(a) * (half + e)];
      const k = smooth(0.2, 0, t); return p.map((v, i) => mix(v, from[i], k));
    }), (t) => (0.0078 + 0.0011 * Math.cos(t * 180)) * s, 12));
  }
  put('pack tanks', join(...tanks), 'Panels', 'coated');
  put('pack bands', join(...bands, ...caps), 'Metal', 'polished');
  put('pack hoses', join(...pipes), 'Joints', 'rubber');
  // Vents, and a light bar over the number.
  put('pack vents', join(...range(4, 0, 4).map((k) => block([0, y - 0.128 * s - 0.0095 * k * s, z - deep], [X, Y, Z], [0.06 * s, 0.0026 * s, 0.0024 * s]))), '#15171b', 'rubber');
  lit.push(block([0, y + 0.152 * s, z - deep - 0.0105 * s], [X, Y, Z], [0.07 * s, 0.0052 * s, 0.003 * s]));
  put('pack lights', join(...lit), 'Glow', 'glow');
  const text = String(number), two = text.length > 1, w = (two ? 0.2 : 0.12) * s, h = 0.165 * s, cy = y - 0.014 * s;
  const sheet = flip(grid(4, 4, (p, q) => [(q - 0.5) * w, cy + (p - 0.5) * h, z - deep - 0.0012]));
  const faced = sheet.nor[2] < 0 ? sheet : flip(sheet);
  put('pack number', faced, null, 'decal', { uv: (x, yy) => [0.5 - x / w, 0.5 + (yy - cy) / h], art: (colors) => lettering(two ? 640 : 384, 528, text, { fill: colors.Numbers, edge: colors.Trim, weight: 0.17 }) });
  return items;
}

/** What he reads and turns on his chest. */
export function chestBox(body, { gear }) {
  if (gear['Chest box'] === 'None') return [];
  const { joints: J, size: s } = body, items = [], put = putter(items, 'chest'), y = J.arm[1] - 0.225 * s, r = body.torso(y), X = [1, 0, 0];
  const lean = unit([0, 0.1, 1]), up = unit(cross(lean, X)), at = [0, y, r.front + 0.034 * s], spot = (u, v, o) => add(add(add(at, X, u * s), up, v * s), lean, o * s);
  put('chest box', block(at, [X, up, lean], [0.074 * s, 0.043 * s, 0.024 * s]), 'Pack', 'shell Gloss');
  put('chest dials', join(...[-0.04, 0.04].map((u) => disc(spot(u, -0.013, 0.02), lean, 0.0115 * s, 0.012 * s, 24)), disc(spot(0, -0.015, 0.02), lean, 0.008 * s, 0.015 * s, 20)), 'Metal', 'polished');
  put('chest screen', block(spot(0, 0.016, 0.0225), [X, up, lean], [0.05 * s, 0.0125 * s, 0.0035 * s]), 'Glow', 'glow');
  put('chest switches', join(...range(4, -0.02, 0.02).map((u) => block(spot(u, -0.034, 0.0225), [X, up, lean], [0.0036 * s, 0.0036 * s, 0.004 * s]))), 'Panels', 'coated');
  return items;
}

// ———————————————————————————————————————————————— the hands and the feet

export function gloves(body) {
  const { size: s, arms: skin, joints: J, reach, skeleton } = body, items = [], put = putter(items);
  const far = (x, y, z) => armAlong(body, x, y, z), start = reach - 0.03 * s, at = (n) => skeleton.pivots[skeleton.index.get(n)];
  const run = unit(sub(at('middle1L'), at('handL')));
  let palm = unit(cross(run, sub(at('index1L'), at('pinky1L'))));
  if (palm[0] > 0) palm = palm.map((v) => -v);
  const axis = unit(sub(J.hand, J.fore)), ox = unit(cross([0, 0, 1], axis)), oz = cross(axis, ox);
  const hoop = (d, r, thick, sides = 12) => tube(range(48, 0, Math.PI * 2).map((t) => add(add(add(J.hand, axis, d * s), ox, Math.cos(t) * r * s), oz, Math.sin(t) * r * 1.06 * s)), thick * s, sides);
  // The gauntlet, flared up over the sleeve.
  const sheet = grid(18, 40, (u, v) => { const a = v * Math.PI * 2, r = (0.036 + 0.016 * u ** 0.7 + 0.002 * Math.cos(u * Math.PI * 6)) * s; return add(add(add(J.hand, axis, (0.016 - 0.082 * u) * s), ox, Math.cos(a) * r), oz, Math.sin(a) * r * 1.06); });
  const k = 3 * 300, outward = dot(sheet.nor.slice(k, k + 3), sub(sheet.pos.slice(k, k + 3), add(J.hand, axis, -0.05 * s))) > 0 ? sheet : flip(sheet);
  const cuffed = (p) => boneWeights(body, p, (x, y, z) => { const h = 0.7 * smooth(reach - 0.05 * s, reach + 0.006 * s, far(x, y, z)); return { handL: h, foreL: 1 - h }; });
  const { back, rim } = lining(outward, 0.004);
  for (const m of SIDES) {
    const S = m > 0 ? 'left' : 'right', turn = (p) => (m > 0 ? p : other(body, p));
    const base = cut(skin, (x, y, z) => Math.min(x * m, far(x, y, z) - start));
    const [inside, outside] = split(base, (x, y, z, i, p) => dot([p.nor[3 * i] * m, p.nor[3 * i + 1], p.nor[3 * i + 2]], palm) - 0.1);
    // (Swelled together, so the two halves meet; the back is quilted.)
    put(`${S} glove palm`, swell(inside, 0.004), 'Palms', 'grip');
    put(`${S} glove`, swell(outside, (x, y, z) => 0.0044 + 0.0022 * smooth(0.02, 0.05, far(x, y, z) - reach) * Math.abs(Math.cos((far(x, y, z) - reach) / 0.021 * Math.PI))), 'Gloves', 'leather');
    put(`${S} gauntlet`, turn(cuffed(join(outward, rim, back))), 'Gloves', 'leather');
    put(`${S} wrist ring`, turn(cuffed(join(hoop(-0.064, 0.0545, 0.0056), hoop(0.012, 0.0405, 0.0042)))), 'Metal', 'polished');
    put(`${S} wrist band`, turn(cuffed(hoop(-0.028, 0.049, 0.0062))), 'Panels', 'coated');
  }
  return items;
}

/** Boots for the Moon, with a ballplayer's stripe. */
export function boots(body) {
  const { joints: J, size: s, hang, ground } = body, items = [];
  const heel = [J.foot[0], J.foot[2]], ball = [J.toes[0], J.toes[2]], dir = unit([ball[0] - heel[0], ball[1] - heel[1]]), L = Math.hypot(ball[0] - heel[0], ball[1] - heel[1]);
  const local = (x, y, z) => { const a = [x - heel[0], z - heel[1]]; return [a[0] * dir[0] + a[1] * dir[1], a[0] * dir[1] - a[1] * dir[0], y - ground]; };
  const world = (t, u, v) => [heel[0] + dir[0] * t + dir[1] * u, ground + v, heel[1] + dir[1] * t - dir[0] * u];
  const bed = 0.042 * s, toe = L + 0.1 * s, back = -0.078 * s, tall = body.ankle.y + 0.115 * s - ground;
  const wide = (t) => { const k = clamp((t - back) / (toe - back), 0, 1); return s * (0.045 + 0.013 * smooth(0.3, 0.75, k)); };
  const foot = (t, u, grow = 0) => { const r = wide(t) + grow, a = back + wide(back), b = toe - wide(toe), c = clamp(t, a, b); return Math.hypot(t - c, u - 0.004 * s) - r; };
  const at = body.ankle, [lt, lu] = local(at.x, at.y, at.z);
  const upper = (x, y, z) => {
    const [t, u, v] = local(x, y, z), over = Math.max(0, v - bed), h = s * mix(0.066, 0.12, smooth(toe - 0.04 * s, 0.03 * s, t) ** 1.2);
    const low = both(foot(t, u, -0.014 * s * clamp(over / h, 0, 1) ** 2), over - h, 0.034 * s);
    const f = t - lt - 0.05 * (over - 0.08 * s), a = at.rz + 0.035 * s, b = at.rx + 0.033 * s, shaft = (Math.hypot(f / a, (u - lu) / b) - 1) * b;
    return melt(low, shaft, 0.045 * s) - 0.0035 * s * Math.max(0, Math.cos(v / (0.03 * s) * Math.PI * 2)) * smooth(0.13 * s, 0.17 * s, v);
  };
  const lo = world(back, 0, 0).map((v, a) => v - [0.1, 0.01, 0.045][a] * s), hi = world(toe, 0, tall).map((v, a) => v + [0.1, 0.02, 0.045][a] * s);
  const boot = cut(nets(upper, lo, hi, 0.0075), (x, y, z) => { const v = local(x, y, z)[2]; return Math.min(v - bed + 0.002, tall - v); });
  const pair = (p) => { const one = boneWeights(body, p, (x, y) => { const k = 0.55 * smooth(ground + 0.12 * s, ground + 0.21 * s, y); return { footL: 1 - k, shinL: k }; }); return hang(join(one, other(body, one)), 0.012); };
  const put = (name, piece, color, finish) => { if (piece.idx.length) items.push({ name, piece: pair(piece), color, finish }); };
  const strap = (x, y, z) => { const [t, , v] = local(x, y, z); return v - bed + 0.55 * (t - L * 0.62); };
  const [toecap, rest] = split(boot, (x, y, z) => { const [t, , v] = local(x, y, z); return t - toe + 0.062 * s + 0.4 * (v - bed); });
  const [on, off] = band(rest, strap, 0.012 * s, 0.05 * s);
  put('boot toe caps', swell(toecap, 0.0022), 'Panels', 'composite');
  put('boot straps', swell(on, 0.0035), 'Panels', 'leather');
  put('boots', off, 'Boots', 'pressure');
  const rimmed = lining(boot, 0.007);
  put('boot linings', join(rimmed.rim, cut(rimmed.back, (x, y, z) => local(x, y, z)[2] - tall + 0.03 * s)), 'Joints', 'bellows');
  const cuff = (dv, grow, r) => tube(range(48, 0, Math.PI * 2).map((q) => { const v = tall + dv * s, over = v - bed; return world(lt + 0.05 * (over - 0.08 * s) + Math.cos(q) * (at.rz + (0.035 + grow) * s), lu + Math.sin(q) * (at.rx + (0.033 + grow) * s), v); }), r * s, 10);
  put('boot cuffs', cuff(-0.006, 0, 0.0085), 'Panels', 'coated');
  put('boot rings', cuff(0.004, -0.001, 0.0048), 'Metal', 'polished');
  // The sole: lugs round its edge, and a lit line over them.
  const sole = nets((x, y, z) => {
    const [t, u, v] = local(x, y, z), lug = 0.0045 * s * smooth(-0.2, 0.2, Math.cos(t / (0.022 * s) * Math.PI * 2)) * smooth(0.024 * s, 0.018 * s, v);
    return both(foot(t, u, 0.0045 * s) + lug, Math.abs(v - bed / 2) - bed / 2 + 0.004 * s * smooth(0.02 * s, 0, v) * smooth(0, 0.4, Math.cos(t / (0.022 * s) * Math.PI * 2 + Math.PI)), 0.006 * s);
  }, lo, world(toe, 0, bed).map((v, a) => v + [0.1, 0.01, 0.045][a] * s), 0.0062);
  put('boot soles', sole, 'Soles', 'rubber');
  const edge = []; { const a = back + wide(back), b = toe - wide(toe); for (let i = 0; i <= 80; i++) { const q = i / 80 * Math.PI * 2, r = (t) => wide(t) + 0.0052 * s; const c = Math.cos(q) > 0 ? b : a; edge.push(world(c + Math.cos(q) * r(c), Math.sin(q) * r(c) + 0.004 * s, bed - 0.009 * s)); if (i < 80 && Math.cos(q) > 0 !== Math.cos((i + 1) / 80 * Math.PI * 2) > 0) for (let k = 1; k < 10; k++) { const t = mix(c, c === a ? b : a, k / 10); edge.push(world(t, Math.sign(Math.sin(q)) * r(t) + 0.004 * s, bed - 0.009 * s)); } } }
  put('boot lights', tube(edge, 0.0024 * s, 8), 'Glow', 'glow');
  return items;
}

/** Each part of the gear: what builds it and which choices it is built from, so a change rebuilds only what it touches. */
export const PARTS = Object.freeze({
  helmet: { build: helmet, from: ['Helmet', 'Visor', 'Bill', 'Ear flap'] },
  collar: { build: collar, from: ['Helmet'] },
  suit: { build: suit, from: ['Pinstripes', 'Script'] },
  pack: { build: pack, from: ['Pack', 'number'] },
  chest: { build: chestBox, from: ['Chest box'] },
  gloves: { build: gloves, from: [] },
  boots: { build: boots, from: [] },
});
