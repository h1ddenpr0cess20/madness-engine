import { armAlong, mix, neckUp, oval, shareOf, SIDES } from '../athlete/body.js';
import { boned, both, cut, even, join, lining, melt, nets, smooth, split, swell } from '../athlete/cloth.js';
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

function socks(body, { gear }) {
  const { size: s, suit, ankle } = body, high = ankle.y + (gear.Socks === 'Crew' ? 0.17 : 0.085) * s, sock = swell(cut(suit, (x, y) => high - y), 0.0032 * s), foot = ankle.y + 0.012 * s;
  // (What they are cut from ends above the shoe. Its last centimeters are drawn down into it.)
  for (let i = 1; i < sock.pos.length; i += 3) if (sock.pos[i] < foot) sock.pos[i] = foot - (foot - sock.pos[i]) * 3.2;
  return [{ name: 'socks', piece: join(sock, lining(cut(sock, (x, y) => y - high + 0.02 * s), 0.003).rim), color: 'Socks', finish: 'knit' }];
}

const shoes = (body, design) => cleats(body, { gear: { Cleats: design.gear.Shoes } }, { studded: false }).map((item) => ({ ...item, name: item.name.replace('cleat', 'shoe'), color: item.color === 'Cleats' ? 'Shoes' : item.color }));

/** Each part: what builds it and which choices it is built from. */
export const PARTS = Object.freeze({
  shirt: { build: shirt, from: [] }, skin: { build: skin, from: [] }, shorts: { build: shorts, from: ['Shorts'] }, socks: { build: socks, from: ['Socks'] }, shoes: { build: shoes, from: ['Shoes'] },
});
