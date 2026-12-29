import { armAlong, mix, neckUp, oval, shareOf, SIDES } from '../athlete/body.js';
import { boned, both, cut, even, flip, grid, join, lining, melt, nets, sewn, smooth, split, swell } from '../athlete/cloth.js';
import { cleats } from '../football/gear.js';
import { legOf } from '../hockey/gear.js';

/** What he trains in, piece by piece, as the players' gear is (football/gear.js): a fitted T-shirt, shorts, socks and running shoes, and the rest of him bare. */

/** What can be chosen, its default first. */
export const TRAINER_GEAR = Object.freeze({ Shorts: ['Mid-thigh', 'Knee'], Socks: ['Ankle', 'Crew'], Shoes: ['Low', 'Mid'] });
/** The colors of it, and what each is on. */
export const TRAINER_COLORS = Object.freeze({ Shirt: 'the T-shirt', Collar: 'its collar', Shorts: 'the shorts', Stripe: 'the stripe down them', Socks: 'the socks', Shoes: 'the shoes', Trim: 'the flash on them', Soles: 'their soles and laces' });

/** Fitted, its short sleeves down to where his arms' own skin starts, worn over the shorts. */
function shirt(body) {
  const { joints: J, size: s, suit } = body, hem = J.hips[1] - 0.05 * s, end = body.bare + 0.045 * s;
  const loose = (x, y, z, i, p) => mix(0.0035, 0.021, smooth(J.hips[1] + 0.13 * s, J.hips[1] + 0.01 * s, y) * (1 - shareOf(body, p, i, body.sets.arm))) * s;
  const trunk = cut(suit, (x, y, z, i, p) => (shareOf(body, p, i, body.sets.arm) > 0.5 ? end - armAlong(body, x, y, z) : y - hem));
  const sleeves = cut(body.arms, (x, y, z) => end - armAlong(body, x, y, z));
  const made = swell(join(trunk, sleeves), loose), collar = cut(body.neck, (x, y, z) => { const up = neckUp(body, y, z); return Math.min(up - body.seam[0] + 0.03 * s, body.seam[1] + 0.006 * s - up); });
  const low = cut(made, (x, y, z, i, p) => (shareOf(body, p, i, body.sets.arm) > 0.5 ? 0.02 * s - end + armAlong(body, x, y, z) : hem + 0.03 * s - y));
  return [
    { name: 'shirt', piece: made, color: 'Shirt', finish: 'jersey' }, { name: 'shirt hems', piece: lining(low, 0.003).rim, color: 'Shirt', finish: 'jersey' },
    { name: 'shirt collar', piece: swell(collar, 0.0045), color: 'Collar', finish: 'knit' },
  ];
}

/** `made` with whatever of it is above the hem of `over`, a piece worn over it, drawn in under that and moving as that does. */
function tucked(made, over, hem, body, bones) {
  const { size: s } = body, pos = made.pos.slice(), w = made.w.slice(), near = []; for (let k = 0; k < over.pos.length; k += 3) if (over.pos[k + 1] < hem + 0.14 * s) near.push(k);
  for (let i = 0; i < w.length; i++) {
    const p = pos.slice(3 * i, 3 * i + 3), much = smooth(hem - 0.022 * s, hem - 0.002 * s, p[1]); if (!much) continue;
    let best = 0, least = Infinity; for (const k of near) { const d = (over.pos[k] - p[0]) ** 2 + (over.pos[k + 1] - p[1]) ** 2 + (over.pos[k + 2] - p[2]) ** 2; if (d < least) { least = d; best = k; } }
    const out = [0, 1, 2].reduce((sum, a) => sum + (p[a] - over.pos[best + a]) * over.nor[best + a], 0) + 0.007 * s, theirs = boned(over, best / 3, body, bones);
    if (out > 0) for (let a = 0; a < 3; a++) pos[3 * i + a] -= over.nor[best + a] * out * much;
    w[i] = w[i].map((v, b) => mix(v, theirs[b], much));
  }
  return { ...made, pos, w };
}

/** Light and loose, slit a little at the side. */
function shorts(body, { gear }) {
  const { joints: J, size: s, hang, bones, skeleton } = body, leg = legOf(body), knee = J.shin[1], hem = knee + (gear.Shorts === 'Knee' ? 0.045 : 0.145) * s, top = J.hips[1] + 0.035 * s, crotch = J.thigh[1] - 0.085 * s;
  const field = (x, y, z) => {
    const ax = Math.abs(x), q = leg(y), e = mix(0.013, 0.03, smooth(crotch + 0.05 * s, hem, y)) * s, wave = 0.0035 * s * Math.sin(Math.atan2(z - q.z, ax - q.x) * 5 + 1) * smooth(crotch, hem, y);
    const limb = both(oval(ax - q.x - 0.004 * s, z - q.z, q.rx + e, q.rz + e, 2.1), 0.0035 * s + 0.012 * s * smooth(crotch, crotch - 0.05 * s, y) - ax, 0.008 * s) - wave;
    const r = body.torso(Math.max(y, J.hips[1] - 0.02)), g = 0.011 * s;
    const seat = both(oval(x, z - (r.front + r.back) / 2, r.w + g, (r.front - r.back) / 2 + g, 2.3), crotch + 0.012 * s - y, 0.03 * s);
    return melt(both(limb, y - J.thigh[1] - 0.04 * s, 0.05 * s), seat, 0.03 * s);
  };
  const w = 0.3 * s, rise = (x, y, z) => hem + 0.022 * s * smooth(0.03 * s, 0, Math.abs(z - leg(y).z)) * smooth(0, 0.03 * s, Math.abs(x) - leg(y).x);
  let made = cut(nets(field, [-w, hem - 0.03, -0.24 * s], [w, top + 0.03, 0.26 * s], 0.0115), (x, y, z) => Math.min(y - rise(x, y, z), top - y));
  const id = (n) => skeleton.index.get(n), names = SIDES.map((m) => ['L', 'R'].map((S) => ['thigh', 'shin'].map((n) => id(n + ((S === 'L') === m > 0 ? 'L' : 'R')))));
  made = even(hang(made, 0.03), body, bones, 6, (v, x, y) => {
    // Each leg of them goes with its own thigh, and stays there when the knee bends.
    const [[thigh, shin], across] = names[x > 0 ? 0 : 1], hips = id('hips'), low = smooth(crotch + 0.02 * s, crotch - 0.03 * s, y);
    for (const b of body.sets.arm) { v[y > J.thigh[1] ? hips : thigh] += v[b]; v[b] = 0; }
    v[thigh] += v[shin]; v[shin] = 0;
    for (const b of across) { v[thigh] += v[b] * low; v[b] *= 1 - low; }
  });
  made = tucked(made, shirt(body)[0].piece, J.hips[1] - 0.05 * s, body, bones);
  const [stripe, rest] = split(made, (x, y, z) => Math.min(Math.abs(x) - leg(y).x, 0.013 * s - Math.abs(z - mix(leg(y).z, J.hips[2] + 0.004, smooth(J.thigh[1] - 0.06, J.hips[1], y)))));
  return [
    { name: 'shorts', piece: rest, color: 'Shorts', finish: 'nylon' }, { name: 'shorts stripe', piece: stripe, color: 'Stripe', finish: 'nylon' },
    { name: 'shorts hems', piece: lining(cut(made, (x, y) => hem + 0.05 * s - y), 0.004).rim, color: 'Shorts', finish: 'nylon' },
  ];
}

const skin = (body) => [
  { name: 'arms', piece: body.bareArms, color: 'Skin', finish: 'skin' },
  { name: 'legs', piece: body.bareLegs, color: 'Skin', finish: 'skin' },
];

/** How far out from the middle of the left leg the body goes, `turn` round from his left toward his front, at the height `y`; 0 where it has ended. */
function outTo(body) {
  const { suit } = body, near = []; for (let t = 0; t < suit.idx.length; t += 3) { const q = [0, 1, 2].map((k) => suit.pos.slice(3 * suit.idx[t + k], 3 * suit.idx[t + k] + 3)); if (q.every((p) => p[0] > 0 && p[1] < body.ankle.y + 0.3)) near.push(q); }
  return (x, z, turn, y) => {
    const dx = Math.cos(turn), dz = Math.sin(turn); let far = 0;
    for (const [a, b, c] of near) {
      if (Math.max(a[1], b[1], c[1]) < y || Math.min(a[1], b[1], c[1]) > y) continue;
      // Where the triangle is cut at that height, and where that cut is crossed.
      const cuts = [[a, b], [b, c], [c, a]].filter(([p, q]) => (p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]).map(([p, q]) => { const k = (y - p[1]) / (q[1] - p[1]); return [mix(p[0], q[0], k) - x, mix(p[2], q[2], k) - z]; });
      for (let k = 1; k < cuts.length; k++) { const [p, q] = [cuts[0], cuts[k]], u = p[0] * dz - p[1] * dx, v = q[0] * dz - q[1] * dx; if (u * v > 0 || u === v) continue; const w = u / (u - v), r = mix(p[0], q[0], w) * dx + mix(p[1], q[1], w) * dz; if (r > far) far = r; }
    }
    return far;
  };
}

/** From the shin down into the shoe, which it fills: the ankle and the heel, that the body's own skin stops short of. */
function socks(body, { gear }) {
  const { size: s, ankle, bones, skeleton } = body, high = ankle.y + (gear.Socks === 'Crew' ? 0.17 : 0.085) * s, low = ankle.y - 0.03 * s, whole = ankle.y + 0.038 * s, ROWS = gear.Socks === 'Crew' ? 26 : 18, COLS = 32, leg = legOf(body), far = outTo(body), id = (n) => skeleton.index.get(n);
  const radius = (turn, y) => { const q = leg(y), e = [ankle.rx + 0.0036, ankle.rz + 0.0046], round = 1 / Math.hypot(Math.cos(turn) / e[0], Math.sin(turn) / e[1]), own = far(q.x, q.z, turn, Math.max(y, whole)) + 0.0032 * s; return mix(round, own > 0.01 ? own : round, smooth(ankle.y + 0.012 * s, whole + 0.012 * s, y)); };
  const rings = Array.from({ length: ROWS + 1 }, (_, r) => { const y = mix(high, low, r / ROWS), q = leg(y), k = smooth(whole, ankle.y, y); return { y, x: mix(q.x, ankle.x, k), z: mix(q.z, ankle.z, k), r: Array.from({ length: COLS }, (_v, c) => radius((c / COLS) * Math.PI * 2, y)) }; });
  const items = SIDES.map((m) => {
    const S = m > 0 ? 'L' : 'R'; let p = sewn(grid(ROWS, COLS, (a, b) => { const g = rings[Math.round(a * ROWS)], c = Math.round((m > 0 ? 1 - b : b) * COLS) % COLS, turn = (c / COLS) * Math.PI * 2; return [m * (g.x + Math.cos(turn) * g.r[c]), g.y, g.z + Math.sin(turn) * g.r[c]]; }), COLS);
    if (p.nor[0] * (p.pos[0] - m * rings[0].x) + p.nor[2] * (p.pos[2] - rings[0].z) < 0) p = flip(p);
    p.w = Array.from({ length: p.pos.length / 3 }, (_, i) => { const w = new Float32Array(bones), k = withShin(body, p.pos[3 * i + 1]); w[id(`shin${S}`)] = k; w[id(`foot${S}`)] = 1 - k; return w; });
    return p;
  }), sock = join(...items);
  return [{ name: 'socks', piece: sock, color: 'Socks', finish: 'knit' }, { name: 'sock tops', piece: lining(cut(sock, (x, y) => y - high + 0.012 * s), 0.003).rim, color: 'Socks', finish: 'knit' }];
}
/** How much of what is at the height `y` goes with the shin, about the joint of the ankle; the rest goes with the foot. */
const withShin = ({ joints: J, size: s }, y) => smooth(J.foot[1] + 0.002 * s, J.foot[1] + 0.105 * s, y);

/** A soft collar, that gives with the ankle; the rest of the shoe goes with the foot. */
const shoes = (body, design) => cleats(body, { gear: { Cleats: design.gear.Shoes } }, { studded: false }).map((item) => {
  const { skeleton, ankle, size: s, bones } = body, id = (n) => skeleton.index.get(n);
  const piece = even(item.piece, body, bones, 0, (w, x, y, z) => { const S = x > 0 ? 'L' : 'R', k = withShin(body, y) * smooth(ankle.z + 0.075 * s, ankle.z + 0.02 * s, z); for (let b = 0; b < w.length; b++) w[b] *= 1 - k; w[id(`shin${S}`)] += k; });
  return { ...item, piece, name: item.name.replace('cleat', 'shoe'), color: item.color === 'Cleats' ? 'Shoes' : item.color };
});

/** Each part: what builds it and which choices it is built from. */
export const PARTS = Object.freeze({
  shirt: { build: shirt, from: [] }, skin: { build: skin, from: [] }, shorts: { build: shorts, from: ['Shorts'] }, socks: { build: socks, from: ['Socks'] }, shoes: { build: shoes, from: ['Shoes'] },
});
