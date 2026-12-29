import { armAlong, mix, neckUp, oval, shareOf, SIDES } from '../athlete/body.js';
import { boned, both, cut, even, flip, join, lining, melt, nets, smooth, split, swell } from '../athlete/cloth.js';
import { cleats, collarOf, lastOf } from '../football/gear.js';
import { legOf } from '../hockey/gear.js';

/** What he trains in, piece by piece, as the players' gear is (football/gear.js): a fitted T-shirt, shorts, socks and running shoes, and the rest of him bare. */

/** What can be chosen, its default first. */
export const TRAINER_GEAR = Object.freeze({ Shorts: ['Mid-thigh', 'Knee'], Socks: ['Ankle', 'Crew'], Shoes: ['Low', 'Mid'] });
/** The colors of it, and what each is on. */
export const TRAINER_COLORS = Object.freeze({ Shirt: 'the T-shirt', Collar: 'its collar', Shorts: 'the shorts', Stripe: 'the stripe down them', Socks: 'the socks', Shoes: 'the shoes', Trim: 'the flash on them', Soles: 'their soles and laces' });

/** Under the shoulders, where the cloth is pulled straight from his ribs to his arm as that goes up. */
const underArm = ({ joints: J, size: s, skeleton }) => {
  const trunk = ['chest', 'spine', 'clavicleL', 'clavicleR'].map((n) => skeleton.index.get(n));
  // (How far down from the joint, and in from it: the outside of the shoulder stays round. It comes on slowly, or the cloth folds where it starts.)
  return (x, y, z, w) => { const aside = Math.max(-0.03 * s, Math.abs(x) - J.arm[0]); return smooth(-0.06 * s, 0.085 * s, 0.85 * (J.arm[1] - y) - 0.9 * aside) * smooth(0, 0.25, trunk.reduce((sum, i) => sum + w(i), 0)); };
};

/** Fitted, its short sleeves down to where his arms' own skin starts, worn over the shorts. */
function shirt(body) {
  const { joints: J, size: s, suit } = body, hem = J.hips[1] - 0.05 * s, end = body.bare + 0.045 * s;
  const loose = (x, y, z, i, p) => mix(0.0035, 0.021, smooth(J.hips[1] + 0.13 * s, J.hips[1] + 0.01 * s, y) * (1 - shareOf(body, p, i, body.sets.arm))) * s;
  const trunk = cut(suit, (x, y, z, i, p) => (shareOf(body, p, i, body.sets.arm) > 0.5 ? end - armAlong(body, x, y, z) : y - hem));
  const sleeves = cut(body.arms, (x, y, z) => end - armAlong(body, x, y, z));
  const made = swell(join(trunk, sleeves), loose), collar = cut(body.neck, (x, y, z) => { const up = neckUp(body, y, z); return Math.min(up - body.seam[0] + 0.03 * s, body.seam[1] + 0.006 * s - up); });
  const low = cut(made, (x, y, z, i, p) => (shareOf(body, p, i, body.sets.arm) > 0.5 ? 0.02 * s - end + armAlong(body, x, y, z) : hem + 0.03 * s - y));
  return [
    { name: 'shirt', piece: made, color: 'Shirt', finish: 'jersey', taut: underArm(body) }, { name: 'shirt hems', piece: lining(low, 0.003).rim, color: 'Shirt', finish: 'jersey' },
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

/** The left one of a pair made into the right. */
const mirrored = (p) => { const over = (v, i) => (i % 3 ? v : -v), nor = p.nor.map(over); return { ...flip({ ...p, pos: p.pos.map(over) }), nor }; };

/** From the shin down into the shoe: the ankle, the heel and the instep, that the body's own skin stops short of. The foot of it is the shoe's own shape, drawn in, so that it fills the shoe's mouth. */
function socks(body, { gear }) {
  const { size: s, ankle, bones, skeleton } = body, high = ankle.y + (gear.Socks === 'Crew' ? 0.17 : 0.085) * s, whole = ankle.y + 0.038 * s, leg = legOf(body), far = outTo(body), id = (n) => skeleton.index.get(n);
  const { local, upper } = lastOf(body, { studded: false }), collar = collarOf(body, gear.Shoes), ROWS = 48, COLS = 48, low = ankle.y - 0.1 * s, top = high + 0.02 * s;
  const radius = (turn, y) => { const q = leg(y), e = [ankle.rx + 0.0036, ankle.rz + 0.0046], round = 1 / Math.hypot(Math.cos(turn) / e[0], Math.sin(turn) / e[1]), own = far(q.x, q.z, turn, Math.max(y, whole)) + 0.0032 * s; return mix(round, own > 0.01 ? own : round, smooth(ankle.y + 0.012 * s, whole + 0.012 * s, y)); };
  const rings = Array.from({ length: ROWS + 1 }, (_, r) => { const y = mix(low, top, r / ROWS), q = leg(y), k = smooth(whole, ankle.y, y); return { x: mix(q.x, ankle.x, k), z: mix(q.z, ankle.z, k), r: Array.from({ length: COLS }, (_v, c) => radius((c / COLS) * Math.PI * 2, y)) }; });
  /** How far outside the shin (x, y, z) is, between the rings that were measured. */
  const shin = (x, y, z) => {
    const h = Math.min(ROWS - 1e-6, Math.max(0, ((y - low) / (top - low)) * ROWS)), r = Math.floor(h), [a, b] = [rings[r], rings[r + 1]], k = h - r, dx = x - mix(a.x, b.x, k), dz = z - mix(a.z, b.z, k);
    const c = ((Math.atan2(dz, dx) / (Math.PI * 2) + 1) % 1) * COLS, i = Math.floor(c) % COLS, j = (i + 1) % COLS, f = c - Math.floor(c); return Math.hypot(dx, dz) - mix(mix(a.r[i], a.r[j], f), mix(b.r[i], b.r[j], f), k);
  };
  const field = (x, y, z) => {
    const [t, , v] = local(x, y, z), shoe = upper(x, y, z) + 0.0045 * s, over = v - collar(t), limb = melt(shin(x, y, z), both(shoe, over - 0.004 * s, 0.022 * s), 0.03 * s);
    // Under the collar all of it is inside the shoe.
    return both(limb, shoe - 0.06 * s * smooth(-0.002 * s, 0.022 * s, over), 0.01 * s);
  };
  // (No farther along the foot than its instep: past that the shoe bends with the toes, and nothing of it is seen.)
  const kept = (x, y, z) => { const [t, , v] = local(x, y, z); return Math.min(high - y, 0.078 * s - t, v - 0.045 * s); };
  const left = cut(nets(field, [ankle.x - 0.08 * s, low, ankle.z - 0.12 * s], [ankle.x + 0.08 * s, top, ankle.z + 0.17 * s], 0.0055), kept), items = SIDES.map((m) => {
    const S = m > 0 ? 'L' : 'R', p = m > 0 ? { ...left } : mirrored(left);
    p.w = Array.from({ length: p.pos.length / 3 }, (_, i) => { const w = new Float32Array(bones), k = withShin(body, p.pos[3 * i + 1]); w[id(`shin${S}`)] = k; w[id(`foot${S}`)] = 1 - k; return w; });
    return p;
  }), sock = join(...items);
  return [{ name: 'socks', piece: sock, color: 'Socks', finish: 'knit' }, { name: 'sock tops', piece: lining(cut(sock, (x, y) => y - high + 0.012 * s), 0.003).rim, color: 'Socks', finish: 'knit' }];
}
/** How much of what is at the height `y` goes with the shin, about the joint of the ankle; the rest goes with the foot. */
const withShin = ({ joints: J, size: s }, y) => smooth(J.foot[1] - 0.02 * s, J.foot[1] + 0.07 * s, y);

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
