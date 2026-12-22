import { lettering } from '../athlete/art.js';
import { add, armAlong, block, cross, lerp, mix, oval, patch, range, SIDES, sub, undershirt, unit } from '../athlete/body.js';
import { blown, both, clamp, cut, even, flip, grid, join, lining, melt, nets, shade, smooth, split, swell, tube } from '../athlete/cloth.js';
import { cleats } from '../football/gear.js';
import { chinstrap, helmet, helmetOf, legOf, skates, sweater } from '../hockey/gear.js';

/**
 * A referee's gear, for football or hockey, piece by piece, as the players' is (football/gear.js, hockey/gear.js): the
 * stripes, the black trousers, and what each game puts on his head and his feet.
 */

/** What can be chosen of the gear in each game, its default first. */
export const REFEREE_GEAR = Object.freeze({
  football: Object.freeze({
    Cap: ['On', 'None'],
    Sleeves: ['Short', 'Long'],
    Whistle: ['Finger', 'Lanyard', 'None'],
    Flag: ['Belt', 'None'],
    Trousers: ['Side stripe', 'Plain'],
    Shoes: ['Low', 'Mid'],
  }),
  hockey: Object.freeze({
    Helmet: ['Gloss', 'Matte', 'None'],
    Face: ['Visor', 'None'],
    Armbands: ['On', 'None'],
    Whistle: ['Finger', 'Lanyard', 'None'],
    Trousers: ['Plain', 'Side stripe'],
    Skates: ['Pro', 'Classic'],
    Steel: ['Steel', 'Black', 'Gold'],
  }),
});

const SHIRT = { Shirt: 'the shirt', Stripes: 'its stripes and its collar', Numbers: 'the number', Trousers: 'the trousers', Piping: 'the stripe on them', Belt: 'the belt', Whistle: 'the whistle' };
/** The colors of the gear, and what each is on. */
export const REFEREE_COLORS = Object.freeze({
  football: Object.freeze({ ...SHIRT, Cap: 'the cap', Undershirt: 'what is under the shirt', Shoes: 'the shoes', Soles: 'their soles', Laces: 'the laces', Flag: 'the penalty flag' }),
  hockey: Object.freeze({ ...SHIRT, Helmet: 'the shell', Armbands: 'the armbands', Undershirt: 'what is under the shirt', Skates: 'the boots', Holders: 'what holds the steel', Laces: 'the laces' }),
});

/** How wide each stripe is, and how much cloth a painting of them covers, in meters. */
const STRIPE = 0.042, SPREAD = 28 * STRIPE;
function stripes({ Shirt, Stripes }) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d'), n = Math.round(SPREAD / STRIPE), w = 2048 / n;
  canvas.width = 2048;
  canvas.height = 8;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? Stripes : Shirt; g.fillRect(Math.round(i * w), 0, Math.ceil(w) + 1, 8); }
  return canvas;
}
/** Round a body `r` wide, `a` off its middle: how far that is over the cloth. */
const over = (a, r) => r * Math.asin(clamp(a / r, -0.985, 0.985));

/** The number on a plain square of its own, to be read among the stripes. */
function panel(w, h, text, { Shirt, Numbers }) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  canvas.width = w;
  canvas.height = h;
  g.fillStyle = Shirt;
  g.fillRect(4, 4, w - 8, h - 8);
  g.drawImage(lettering(w, h, text, { fill: Numbers, weight: 0.18, gap: 0.42 }), w * 0.07, h * 0.07, w * 0.86, h * 0.86);
  return canvas;
}

function shirt(body, { gear, number }) {
  const { joints: J, size: s, hang, reach, upper } = body, A = J.arm, ice = Boolean(gear.Skates), long = ice || gear.Sleeves === 'Long';
  const { whole, sleeves, field, hole, up, straight, trunk } = sweater(body, { sleeve: long ? reach - 0.035 * s : upper - 0.035 * s, below: -0.052, tuck: 0.062 });
  const items = [], put = (name, piece, color, finish, more = {}) => { if (piece.idx.length) items.push({ name, piece, color, finish, ...more }); };
  const [collar, rest] = split(whole, (x, y, z) => 0.02 * s - hole(x, y, z));
  put('shirt collar', swell(collar, 0.0014), 'Stripes', 'knit');
  const half = trunk(A[1] - 0.18 * s).w, art = stripes;
  put('shirt', rest, null, 'striped', { art, uv: (x) => [0.5 + (over(x, half) + STRIPE / 2) / SPREAD, 0.5] });
  let arms = sleeves;
  if (gear.Armbands === 'On') {
    const [band, off] = split(arms, (x, y, z) => 0.036 * s - Math.abs(straight(x, y, z) - 0.155 * s));
    put('armbands', swell(band, 0.0016), 'Armbands', 'cloth');
    arms = off;
  }
  // The stripes go down the sleeves.
  const round = (x, y, z) => {
    const a = armAlong(body, x, y, z), low = a > upper, t = clamp(low ? (a - upper) / (reach - upper) : a / upper, 0, 1), d = unit(low ? sub(J.hand, J.fore) : sub(J.fore, A));
    // (Over the shoulder, from further in, so they run on up it side by side.)
    const inward = 0.6 * Math.max(0, 0.02 * s - straight(x, y, z)), p = add(lerp(low ? J.fore : A, low ? J.hand : J.fore, t), [d[1], -d[0], 0], inward);
    return Math.abs(Math.atan2(z - p[2], (y - p[1]) * d[0] - (Math.abs(x) - p[0]) * d[1])) / Math.PI;
  };
  put('shirt sleeves', arms, null, 'striped', { art, uv: (x, y, z) => [0.5 + (round(x, y, z) * 6 + 0.5) * STRIPE / SPREAD, 0.5] });
  put('shirt cuffs', join(swell(cut(sleeves, (x, y, z) => 0.02 * s - up(x, y, z)), 0.0014), lining(cut(sleeves, (x, y, z) => 0.03 * s - up(x, y, z)), 0.004).rim), 'Stripes', 'knit');
  const text = String(number), two = text.length > 1, { piece, uv } = patch(whole, [0, A[1] - 0.17 * s, -0.1], [0, 0, -1], (two ? 0.24 : 0.14) * s, 0.2 * s);
  put('back number', piece, null, 'print', { uv, art: (colors) => panel(two ? 512 : 300, 427, text, colors) });

  if (gear.Whistle === 'Lanyard') {
    // Round the neck, lying on the shirt, the whistle on his chest.
    const lie = (x, y, m) => { let out = 0.32, l = J.neck[2]; for (let i = 0; i < 20; i++) { const z = (out + l) / 2; if (field(x, y, J.neck[2] + m * (z - J.neck[2])) < 0) l = z; else out = z; } return J.neck[2] + m * (l - J.neck[2]); };
    const low = A[1] - 0.17 * s, high = A[1] + 0.062 * s;
    const front = range(18, 0, 1).map((t) => { const y = mix(low, high, t), x = 0.074 * s * t ** 0.8; return [x, y, lie(x, y, 1) + 0.004]; }), top = front.at(-1), last = [0, A[1] + 0.088 * s, J.neck[2] - 0.078 * s];
    const behind = range(9, 0, 1).slice(1).map((t) => { const a = t * Math.PI / 2; return [top[0] * Math.cos(a) * (1 + 0.1 * Math.sin(2 * a)), mix(top[1], last[1], Math.sin(a)) + 0.006 * s * Math.sin(2 * a), mix(top[2], last[2], 1 - Math.cos(a))]; });
    const way = [...front, ...behind], ring = [...way, ...way.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])];
    put('lanyard', hang(tube(ring, 0.0021, 7), 0.02), 'Stripes', 'cloth');
    items.push({ name: 'whistle', piece: whistle([0, low - 0.024 * s, front[0][2] + 0.008], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], s), color: 'Whistle', finish: 'plastic', bone: 'chest' });
  }
  return items;
}

/** A pealess whistle: its mouthpiece along the first of `axes`, its chamber behind it. */
function whistle(at, [along, across, up], s) {
  return join(
    block(add(at, along, -0.008 * s), [along, across, up], [0.014 * s, 0.0085 * s, 0.0045 * s]),
    tube([add(add(at, along, 0.009 * s), across, -0.009 * s), add(add(at, along, 0.009 * s), across, 0.009 * s)], 0.0088 * s, 16),
    tube(range(13, 0, Math.PI * 2).map((a) => add(add(add(at, along, 0.021 * s), along, 0.004 * s * Math.cos(a)), up, 0.004 * s * Math.sin(a))), 0.0011 * s, 6),
  );
}

/** Bare from the sleeves down. */
function arms(body, { gear }) {
  const { size: s, bareArms, reach, upper, skeleton } = body, from = gear.Skates || gear.Sleeves === 'Long' ? reach - 0.13 * s : upper - 0.16 * s;
  const items = [{ name: 'arms', piece: cut(bareArms, (x, y, z) => armAlong(body, x, y, z) - from), color: 'Skin', finish: 'skin' }];
  if (gear.Whistle === 'Finger') {
    // On two fingers of his right hand, by a ring.
    const at = (n) => skeleton.pivots[skeleton.index.get(`${n}R`)], a = lerp(at('index1'), at('index2'), 0.5), b = lerp(at('middle1'), at('middle2'), 0.5), run = unit(sub(at('middle2'), at('middle1')));
    let out = unit(cross(run, sub(at('index1'), at('pinky1'))));
    if (out[0] > 0) out = out.map((v) => -v);
    const mid = lerp(a, b, 0.5), wide = unit(sub(b, a));
    items.push({ name: 'whistle', piece: whistle(add(mid, out, 0.02 * s), [run, wide, out], s), color: 'Whistle', finish: 'metal', bone: 'middle1R' });
    items.push({ name: 'whistle ring', piece: tube(range(21, 0, Math.PI * 2).map((t) => add(add(mid, wide, 0.0185 * s * Math.cos(t)), out, 0.0118 * s * Math.sin(t))), 0.0014 * s, 6), color: 'Whistle', finish: 'metal', bone: 'middle1R' });
  }
  return items;
}

/** Black, straight, to the shoes. */
function trousers(body, { gear }) {
  const { joints: J, size: s, hang, bones, skeleton } = body, leg = legOf(body), items = [], ice = Boolean(gear.Skates), knee = J.shin[1];
  const top = J.hips[1] + 0.066 * s, crotch = J.thigh[1] - 0.085 * s, hem = ice ? body.ankle.y + 0.012 * s : body.ankle.y - 0.035 * s;
  const field = (x, y, z) => {
    const ax = Math.abs(x), q = leg(y), low = smooth(knee, hem, y), e = mix(0.017, ice ? 0.03 : 0.026, low) * s, front = z > q.z ? low * (ice ? 0.044 : 0.02) * s : 0;
    // A crease down the front, a break at the shoe, folds behind the knee.
    const crease = 0.0035 * s * smooth(0.006 * s, 0, Math.abs(ax - q.x)) * smooth(crotch - 0.05, knee, y), fold = 0.004 * noise1(y * 60 + 5 * Math.sin(ax * 20 + z * 25)) * Math.max(low, smooth(0.1 * s, 0, Math.abs(y - knee)) * 0.8);
    const limb = both(oval(ax - q.x, z - q.z, q.rx + e, q.rz + e + front, 2.1), 0.0035 * s + 0.012 * s * smooth(crotch, crotch - 0.05 * s, y) - ax, 0.008 * s) - crease - fold;
    const r = body.torso(Math.max(y, J.hips[1] - 0.02)), g = 0.012 * s;
    const seat = both(oval(x, z - (r.front + r.back) / 2, r.w + g, (r.front - r.back) / 2 + g, 2.3), crotch + 0.012 * s - y, 0.03 * s);
    return melt(both(limb, y - J.thigh[1] - 0.04 * s, 0.05 * s), seat, 0.03 * s);
  };
  const w = 0.3 * s;
  let made = cut(nets(field, [-w, hem - 0.03, -0.24 * s], [w, top + 0.03, 0.26 * s], 0.0115), (x, y, z) => Math.min(y - hem - (ice ? 0 : 0.012 * s * smooth(0, 0.06 * s, z - leg(y).z)), top - y));
  const id = (n) => skeleton.index.get(n), names = SIDES.map((m) => ['L', 'R'].map((S) => ['thigh', 'shin', 'foot'].map((n) => id(n + ((S === 'L') === m > 0 ? 'L' : 'R')))));
  made = even(hang(made, 0.03), body, bones, 4, (v, x, y) => {
    // Each leg of them is its own leg's, and none of it the foot's.
    const [[thigh, shin, foot], across] = names[x > 0 ? 0 : 1], hips = id('hips'), low = smooth(crotch + 0.02 * s, crotch - 0.03 * s, y);
    for (const b of body.sets.arm) { v[y > J.thigh[1] ? hips : thigh] += v[b]; v[b] = 0; }
    v[shin] += v[foot];
    v[foot] = 0;
    for (const b of across) { v[y > knee ? thigh : shin] += v[b] * low; v[b] *= 1 - low; }
  });
  const put = (name, piece, color, finish = 'nylon') => { if (piece.idx.length) items.push({ name, piece, color, finish }); };
  if (gear.Trousers === 'Side stripe') {
    const [stripe, rest] = split(made, (x, y, z) => Math.min(Math.abs(x) - leg(y).x, 0.0145 * s - Math.abs(z - mix(leg(y).z, J.hips[2] + 0.004, smooth(J.thigh[1] - 0.06, J.hips[1], y)))));
    put('trouser stripe', stripe, 'Piping');
    put('trousers', rest, 'Trousers');
  } else put('trousers', made, 'Trousers');
  put('trouser hems', lining(cut(made, (x, y) => hem + 0.04 * s - y), 0.005).rim, 'Trousers');
  {
    const girth = body.torso(J.hips[1] + 0.062 * s), g = 0.0175 * s;
    const belt = cut(nets((x, y, z) => oval(x, z - (girth.front + girth.back) / 2, girth.w + g, (girth.front - girth.back) / 2 + g, 2.4), [-0.27 * s, top - 0.05 * s, -0.24 * s], [0.27 * s, top + 0.05 * s, 0.26 * s], 0.009), (x, y) => 0.019 * s - Math.abs(y - J.hips[1] - 0.062 * s));
    // (None of it is the hands', that hang by it.)
    const waist = (piece) => even(hang(piece, 0.03), body, bones, 0, (v) => { for (const b of body.sets.arm) { v[id('hips')] += v[b]; v[b] = 0; } });
    put('belt', waist(join(belt, lining(belt, 0.005).rim)), 'Belt', 'leather');
    if (ice) return items;
    let front = -1;
    for (let i = 0; i < belt.pos.length; i += 3) if (Math.abs(belt.pos[i]) < 0.012) front = Math.max(front, belt.pos[i + 2]);
    const y = J.hips[1] + 0.062 * s, h = 0.019 * s, b = 0.026 * s;
    put('belt buckle', hang(tube([[-b, y - h, front + 0.003], [b, y - h, front + 0.003], [b, y + h, front + 0.003], [-b, y + h, front + 0.003], [-b, y - h, front + 0.003]], 0.0026, 8), 0.02), '#c9ccd2', 'metal');
    if (gear.Flag === 'Belt') {
      // Tucked in at the right, ready to throw.
      const x0 = -0.085 * s, zOf = (x, yy) => { let z = 0.3, l = J.hips[2]; for (let i = 0; i < 18; i++) { const m = (z + l) / 2; if (field(x, yy, m) < 0) l = m; else z = m; } return l; };
      const cloth = grid(12, 8, (p, q) => { const yy = y + 0.004 - 0.135 * s * p, x = x0 + (q - 0.5) * mix(0.035, 0.075, p) * s; return [x, yy + 0.012 * s * Math.abs(q - 0.5) * p, zOf(x, yy) + 0.013 + 0.006 * Math.sin(q * 11 + p * 2) * p]; });
      const { back, rim } = lining(cloth, 0.0015);
      put('penalty flag', waist(join(cloth, back, rim)), 'Flag', 'cloth');
    }
  }
  return items;
}
const noise1 = (t) => Math.sin(t) * Math.sin(t * 0.37 + 1.3);

/** A fitted cap with a curved bill. */
function cap(body, { gear }) {
  if (gear.Cap === 'None') return [];
  const H = helmetOf(body), { c, k, place, height } = H, items = [], put = (name, piece, color, finish = 'cloth') => items.push({ name, piece, color, finish, bone: 'head' });
  // The edge: over the brow, down a little to the nape.
  const line = (u) => 0.036 + 0.1 * u - 0.9 * Math.max(0, -u - 0.03) ** 1.4;
  const crown = shade(swell(blown(44, (d) => add(c, d, H.reach(c, d))), (x, y, z) => {
    const [u, v] = place(x, y, z), turn = Math.atan2(x, z - c[2]), seam = Math.min(...[0, 1, 2, 3, 4, 5].map((i) => Math.abs(Math.atan2(Math.sin(turn - Math.PI / 6 - i * Math.PI / 3), Math.cos(turn - Math.PI / 6 - i * Math.PI / 3))))) * Math.hypot(x, z - c[2]);
    return -0.0105 - 0.0012 * smooth(0.003, 0, seam) + 0.004 * smooth(0.06, 0.1, v) * smooth(0, 0.08, u);
  }));
  const shell = cut(crown, (x, y, z) => { const [u, v] = place(x, y, z); return v - line(u); });
  put('cap', join(shell, lining(shell, 0.003).rim), 'Cap');
  put('cap lining', flip(swell(shell, -0.003)), '#1b1d21');
  const button = add(c, [0, 1, 0], H.reach(c, [0, 1, 0]) - 0.0105);
  put('cap button', tube([button, add(button, [0, 1, 0], 0.003)], 0.0062, 14), 'Cap');
  const bill = grid(12, 30, (p, q) => {
    const th = mix(-1.12, 1.12, q), way = [Math.sin(th), 0, Math.cos(th)], u0 = Math.cos(th) * 0.1, o = [0, height(line(u0)) + 0.002, c[2]], r = H.reach(o, way) - 0.0115, e = Math.sin(th) / Math.sin(1.12);
    const far = 0.074 * k * Math.sqrt(Math.max(0, 1 - e * e)), at = add(o, way, r);
    return [at[0] * (1 - 0.02 * p), at[1] - 0.012 * p ** 1.3 * (far / 0.07) - 0.02 * e * e * p * (far / 0.074), at[2] + far * p];
  });
  const { back, rim } = lining(bill, 0.0032);
  put('cap bill', join(bill, back, rim), 'Cap');
  return items;
}

const under = (body, { gear }) => undershirt(body, gear.Skates ? 0.4 * body.size : 9);
const shod = (body, design) => cleats(body, { ...design, gear: { ...design.gear, Cleats: design.gear.Shoes } }).map((item) => ({ ...item, color: item.color === 'Cleats' ? 'Shoes' : item.color }));
const headed = (body, design) => { const all = { ...design, gear: { 'Visor tint': 'Clear', 'Ear guards': 'On', Chinstrap: 'On', Decals: 'None', Crest: 'None', ...design.gear } }; return [...helmet(body, all), ...chinstrap(body, all)]; };

const shared = { undershirt: { build: under, from: [] } };
/** Each part of the gear in each game: what builds it and which choices it is built from. */
export const PARTS = Object.freeze({
  football: Object.freeze({
    cap: { build: cap, from: ['Cap'] }, shirt: { build: shirt, from: ['Sleeves', 'Whistle', 'number'] }, arms: { build: arms, from: ['Sleeves', 'Whistle'] },
    ...shared, trousers: { build: trousers, from: ['Trousers', 'Flag'] }, shoes: { build: shod, from: ['Shoes'] },
  }),
  hockey: Object.freeze({
    helmet: { build: headed, from: ['Helmet', 'Face'] }, shirt: { build: shirt, from: ['Armbands', 'Whistle', 'number'] }, ...shared,
    arms: { build: arms, from: ['Whistle'] }, trousers: { build: trousers, from: ['Trousers'] }, skates: { build: skates, from: ['Skates', 'Steel'] },
  }),
});
