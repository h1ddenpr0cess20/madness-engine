import { noise } from '../../models/sdf.js';
import { add, cross, mix, range, SIDES, sub, undershirt, unit } from '../athlete/body.js';
import { blown, cut, flip, grid, join, lining, shade, smooth, split, swell, tube } from '../athlete/cloth.js';
import { cleats, PARTS as FOOTBALL } from '../football/gear.js';
import { helmetOf, sweater } from '../hockey/gear.js';
import { PARTS as REFEREE } from '../referee/gear.js';

/**
 * A soldier's gear, piece by piece, as the players' is (football/gear.js): fatigues, a plate carrier and its pouches, a helmet in its cover, boots.
 * The camouflage is no picture: the cloth is cut along the edges of its blotches, so each is a piece of its own color, as sharp from an inch as from a yard.
 */

/** What can be chosen of the gear, its default first. */
export const SOLDIER_GEAR = Object.freeze({
  Helmet: ['Cover', 'Bare', 'None'],
  Mount: ['On', 'None'],
  Vest: ['Carrier', 'None'],
  Pouches: ['Rifle', 'Medic', 'None'],
  Radio: ['On', 'None'],
  Gloves: ['Full', 'Fingerless', 'None'],
  Knees: ['Pads', 'None'],
  Pattern: ['Woodland', 'Plain'],
  Boots: ['High', 'Mid'],
});
/** The colors of the gear, and what each is on. */
export const SOLDIER_COLORS = Object.freeze({
  Base: 'the fatigues', Patch: 'the larger blotches on them', Dark: 'the smaller', Undershirt: 'what is under them', Belt: 'the belt',
  Vest: 'the carrier', Webbing: 'its webbing and its straps', Pouches: 'what is on it', Helmet: 'the shell, bare, and its rim', Gloves: 'the gloves', Grip: 'their palms', Boots: 'the boots', Soles: 'their soles and laces', Pads: 'the knee pads',
});

/** Cut into the colors of the pattern: [[piece, color], ...]. `size`: how large its blotches are. */
function printed(p, { gear }, size = 1) {
  if (gear.Pattern === 'Plain') return [[p, 'Base']];
  // (Longer level than they are tall, as they are printed.)
  const at = (f, o) => (x, y, z) => { const k = f / size; return noise(x * k + o, y * k * 1.5 + o * 2.3, z * k - o); };
  const [a, b, c, d] = [at(9, 3.1), at(23, 7.7), at(12, 11.3), at(31, 1.9)];
  const [dark, rest] = split(p, (x, y, z) => c(x, y, z) + 0.4 * d(x, y, z) - 0.82), [patch, base] = split(rest, (x, y, z) => a(x, y, z) + 0.35 * b(x, y, z) - 0.67);
  return [[base, 'Base'], [patch, 'Patch'], [dark, 'Dark']];
}

function maker() {
  const items = [], put = (name, piece, color, finish = 'nylon', more = {}) => { if (piece.idx.length) items.push({ name, piece, color, finish, ...more }); };
  return { items, put, print: (name, piece, design, more = {}, size) => { for (const [p, color] of printed(piece, design, size)) put(`${name} ${color.toLowerCase()}`, p, color, 'cloth', more); } };
}
/** A sheet given a thickness `t`, its front as it was. */
const thick = (p, t) => { const { back, rim } = lining(p, t); return join(p, back, rim); };
/** Rounded corners: how far inside a box `w` by `h` (halves) a point off its middle is. */
const inBox = (x, y, w, h, r) => r - Math.hypot(Math.max(0, Math.abs(x) - w + r), Math.max(0, Math.abs(y) - h + r)) + Math.min(0, Math.max(Math.abs(x) - w + r, Math.abs(y) - h + r) * -0.001);

const jackets = new WeakMap();
/** The jacket's cloth, once a body: the carrier is worn on it. */
function jacketOf(body) {
  if (!jackets.has(body)) { const made = sweater(body, { sleeve: body.reach - 0.03 * body.size, below: -0.052, tuck: 0.062 }); jackets.set(body, { ...made, sleeves: swell(made.sleeves, -0.0095 * body.size) }); } // (Cut closer than a hockey sweater.)
  return jackets.get(body);
}

function jacket(body, design) {
  const { size: s, joints: J } = body, { whole, sleeves, hole, up, straight } = jacketOf(body), { items, put, print } = maker();
  const [collar, rest] = split(whole, (x, y, z) => 0.026 * s - hole(x, y, z));
  print('jacket', rest, design);
  put('jacket collar', thick(swell(collar, 0.003), 0.004), 'Base', 'cloth');
  print('jacket sleeves', sleeves, design);
  // A pocket on each upper arm, its flap; the cuffs.
  for (const m of SIDES) {
    const at = (x, y, z) => [straight(x, y, z) - 0.135 * s, z - J.arm[2]], on = (x) => x * m > 0;
    const pocket = cut(sleeves, (x, y, z) => { const [a, b] = at(x, y, z); return on(x) && Math.abs(x) > J.arm[0] ? inBox(a, b, 0.056 * s, 0.05 * s, 0.01) : -1; });
    if (pocket.idx.length) { print('arm pocket', thick(swell(pocket, 0.0055), 0.0055), design); const flap = cut(pocket, (x, y, z) => -at(x, y, z)[0] - 0.026 * s); if (flap.idx.length) put('arm flap', thick(swell(flap, 0.0085), 0.003), 'Base', 'cloth'); }
  }
  put('jacket cuffs', thick(swell(cut(sleeves, (x, y, z) => 0.03 * s - up(x, y, z)), 0.002), 0.004), 'Base', 'cloth');
  return items;
}

function trousers(body, design) {
  const { size: s, joints: J } = body, { items, put, print } = maker(), made = REFEREE.football.trousers.build(body, { ...design, gear: { Trousers: 'Plain', Flag: 'None' } });
  for (const { name, piece: cloth, color, finish } of made) {
    const piece = name === 'trousers' ? swell(cloth, (x, y) => 0.007 * s * smooth(J.hips[1], J.thigh[1] - 0.1 * s, y)) : cloth;
    if (name === 'trousers') {
      print('trousers', piece, design);
      const T = J.thigh, K = J.shin, y0 = mix(T[1], K[1], 0.62);
      for (const m of SIDES) {
        const pocket = cut(piece, (x, y, z) => (x * m > T[0] ? inBox(y - y0, z - mix(T[2], K[2], 0.6), 0.092 * s, 0.075 * s, 0.012) : -1));
        if (!pocket.idx.length) continue;
        print('cargo pocket', thick(swell(pocket, 0.011), 0.011), design);
        const flap = cut(pocket, (x, y) => y - y0 - 0.045 * s); if (flap.idx.length) put('cargo flap', thick(swell(flap, 0.0145), 0.0035), 'Base', 'cloth');
      }
      if (design.gear.Knees === 'Pads') {
        const knee = (x, y, z) => (z > K[2] ? inBox(Math.abs(x) - K[0], y - K[1] - 0.012 * s, 0.056 * s, 0.086 * s, 0.034) : -1), pad = cut(piece, knee);
        put('knee pads', thick(swell(pad, (x, y, z) => 0.008 + 0.012 * smooth(0, 0.03, knee(x, y, z))), 0.01), 'Pads', 'rubber');
        const straps = cut(piece, (x, y, z) => (z < K[2] + 0.052 * s ? 0.0115 * s - Math.min(Math.abs(y - K[1] - 0.056 * s), Math.abs(y - K[1] + 0.036 * s)) : -1));
        put('knee straps', thick(swell(straps, 0.0032), 0.002), 'Pads', 'nylon');
      }
    } else put(name, piece, color === 'Trousers' ? 'Base' : color, finish);
  }
  return items;
}

/** A carrier for a plate in front and one behind, on straps over the shoulders, a belt round the ribs, webbing sewn across it for what hangs there. */
function vest(body, { gear }) {
  if (gear.Vest === 'None') return [];
  const { size: s, joints: J, hang } = body, { items, put } = maker(), { whole } = jacketOf(body), A = J.arm, middle = J.neck[2] + 0.012 * s;
  const top = A[1] - 0.062 * s, low = J.hips[1] + 0.125 * s, tall = (top - low) / 2, y0 = (top + low) / 2;
  const plate = (x, y, z) => { const w = mix(0.145, 0.098, smooth(top - 0.1 * s, top, y)) * s; return Math.abs(z - middle) < 0.035 * s ? -0.02 : inBox(x, y - y0, w, tall, 0.022 * s); };
  const strap = (x, y) => (y > top - 0.03 * s ? 0.028 * s - Math.abs(Math.abs(x) - 0.083 * s) : -1), belt = (x, y) => 0.062 * s - Math.abs(y - low - 0.085 * s);
  const edge = (x, y, z) => Math.max(plate(x, y, z), strap(x, y), belt(x, y));
  // It stands off him, and is flat across the plate.
  const out = (x, y, z) => 0.013 + 0.014 * smooth(0.002, 0.024, plate(x, y, z)), worn = swell(cut(whole, edge), out);
  put('carrier', thick(worn, 0.012), 'Vest', 'nylon');
  // (Each row a little proud of the cloth, stitched down every inch and a half.)
  const rows = range(5, 0, 1).map((t) => mix(low + 0.022 * s, top - 0.075 * s, t));
  const sewn = cut(worn, (x, y, z) => (Math.max(plate(x, y, z), belt(x, y)) < 0.006 ? -1 : 0.0105 * s - Math.min(...rows.map((r) => Math.abs(y - r)))));
  put('webbing', swell(sewn, (x, y, z) => 0.0024 * smooth(0, 0.004, Math.abs((((Math.atan2(x, z - middle) * 0.15 * s) / 0.038 + 100) % 1) - 0.5) * 0.038)), 'Webbing', 'nylon');
  put('shoulder pads', thick(swell(cut(worn, (x, y) => (y > top + 0.012 * s ? 0.034 * s - Math.abs(Math.abs(x) - 0.083 * s) : -1)), 0.006), 0.006), 'Webbing', 'nylon');

  // How far ahead (`m` 1) or behind the carrier is at (x, y).
  const surface = (x, y, m = 1) => { let best = m > 0 ? -1 : 1, d = 9; for (let i = 0; i < worn.pos.length; i += 3) { const e = Math.hypot(worn.pos[i] - x, worn.pos[i + 1] - y); if ((worn.pos[i + 2] - middle) * m > 0 && e < d) { d = e; best = worn.pos[i + 2]; } } return best; };
  const boxes = { Pouches: [], Webbing: [], dark: [] };
  const pouch = (x, y, w, h, d, m = 1, turn = 0) => {
    const z = surface(x, y, m), dir = unit([Math.sin(turn), 0, m * Math.cos(turn)]), side = unit(cross([0, 1, 0], dir)), at = add([x, y, z], dir, d * 0.86);
    boxes.Pouches.push(rounded(at, [side, [0, 1, 0], dir], [w, h, d], 0.006));
    // Its flap, and the tab that pulls it.
    boxes.Pouches.push(rounded(add(add(at, [0, 1, 0], h * 0.72), dir, 0.0035), [side, [0, 1, 0], dir], [w * 1.05, h * 0.34, d * 1.02], 0.005));
    boxes.Webbing.push(rounded(add(add(at, [0, 1, 0], h * 0.38), dir, d + 0.0028), [side, [0, 1, 0], dir], [0.0085, h * 0.24, 0.0016], 0.0012));
  };
  if (gear.Pouches !== 'None') {
    const y = low + 0.062 * s;
    if (gear.Pouches === 'Rifle') for (const x of [-0.088, 0, 0.088]) pouch(x * s, y, 0.0375 * s, 0.071 * s, 0.021 * s, 1, x * 2.4);
    else { pouch(-0.062 * s, y, 0.056 * s, 0.062 * s, 0.032 * s, 1, -0.15); pouch(0.068 * s, y, 0.044 * s, 0.06 * s, 0.026 * s, 1, 0.16); }
    pouch(0.03 * s, top - 0.052 * s, 0.056 * s, 0.03 * s, 0.0105 * s);
    // A pack low on the back.
    pouch(0, y + 0.07 * s, 0.112 * s, 0.108 * s, 0.045 * s, -1); pouch(0, y + 0.02 * s, 0.08 * s, 0.05 * s, 0.014 * s, -1);
    const deep = 0.045 * s * 1.86; for (const list of [boxes.Pouches.slice(-2), boxes.Webbing.slice(-1)]) for (const p of list) for (let i = 2; i < p.pos.length; i += 3) p.pos[i] -= deep;
  }
  if (gear.Radio === 'On') {
    const x = 0.098 * s, y = top - 0.062 * s, z = surface(x, y), at = [x, y, z + 0.016 * s];
    boxes.dark.push(rounded(at, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [0.026 * s, 0.052 * s, 0.016 * s], 0.005)); boxes.dark.push(tube([add(at, [0.014, 0.05, 0]), add(at, [0.014, 0.088, 0])], 0.007, 12), tube(range(9, 0, 1).map((t) => add(at, [0.014 + 0.012 * t * t, 0.088 + 0.15 * t, -0.03 * t * t])), 0.0024, 8), tube([add(at, [-0.012, 0.05, 0]), add(at, [-0.012, 0.06, 0])], 0.0075, 14));
    // The cord to the handset, clipped at the strap.
    boxes.dark.push(tube(range(24, 0, 1).map((t) => add(at, [-0.012 - 0.05 * Math.sin(t * Math.PI) - 0.005 * t, 0.045 - 0.115 * Math.sin(t * Math.PI * 0.9) + 0.02 * t, 0.018 + 0.004 * Math.sin(t * 50)])), 0.0022, 7));
  }
  for (const [color, list] of Object.entries(boxes)) if (list.length) put(color === 'dark' ? 'radio' : color === 'Pouches' ? 'pouches' : 'pouch tabs', hang(join(...list), 0.05), color === 'dark' ? '#1b1c1b' : color, color === 'dark' ? 'plastic' : 'nylon');
  return items;
}
/** A box `half` along `axes`, its edges rounded by `r`. */
function rounded(at, axes, half, r) {
  const sides = [], n = 6;
  for (const a of [0, 1, 2]) for (const m of SIDES) {
    const b = (a + 1) % 3, c = (a + 2) % 3, sheet = grid(n, n, (u, v) => {
      // (Close together toward the edges, where it turns.)
      const e = (t) => { const q = 2 * t - 1; return Math.sign(q) * (1 - (1 - Math.abs(q)) ** 1.8); }, p = [0, 0, 0]; p[a] = m * half[a]; p[b] = e(u) * half[b]; p[c] = m * e(v) * half[c];
      const core = p.map((x, i) => Math.max(-half[i] + r, Math.min(half[i] - r, x))), d = sub(p, core), l = Math.hypot(...d);
      const q = l > 1e-9 ? core.map((x, i) => x + d[i] / l * Math.min(l, r)) : p;
      return axes.reduce((o, axis, i) => add(o, axis, q[i]), at);
    });
    sides.push(sheet);
  }
  const all = join(...sides);
  // Outward, whichever way round the axes go.
  let out = 0; for (let t = 0; t < 30; t += 3) { const [i, j, k] = all.idx.slice(t, t + 3).map((x) => all.pos.slice(3 * x, 3 * x + 3)), f = cross(sub(j, i), sub(k, i)), g = sub(i, at); out += f[0] * g[0] + f[1] * g[1] + f[2] * g[2]; }
  return out < 0 ? flip(all) : all;
}

/** A helmet cut high at the brow and low over the ears, in a cloth cover, with what the goggles go on in front. */
function helmet(body, design) {
  const { gear } = design; if (gear.Helmet === 'None') return [];
  const H = helmetOf(body), { c, k, place, height } = H, { items, put, print } = maker(), bone = { bone: 'head' };
  const line = (u) => mix(-0.05 - 0.05 * Math.max(0, -u - 0.04), 0.035, smooth(0.034, 0.062, u));
  const dome = shade(swell(blown(56, (d) => add(c, d, H.reach(c, d))), (x, y, z) => { const [u, v] = place(x, y, z); return 0.0035 + 0.0055 * smooth(0.03, -0.03, v - line(u)) * smooth(-0.02, 0.05, u) + 0.006 * smooth(0.02, -0.045, v) * smooth(0.05, 0.02, u); }));
  const shell = cut(dome, (x, y, z) => { const [u, v] = place(x, y, z); return v - line(u); }), { rim } = lining(shell, 0.0085);
  if (gear.Helmet === 'Cover') {
    // (Cloth, drawn over it: seamed fore and aft, puckered at the edge.)
    print('helmet cover', swell(shell, (x, y, z) => { const [u, v] = place(x, y, z), turn = Math.atan2(x, z - c[2]); return 0.0022 + 0.0011 * Math.sin(turn * 46) * smooth(0.03, 0, v - line(u)) - 0.0016 * smooth(0.0035, 0, Math.abs(Math.abs(x) - 0.042 * k)) * smooth(0.03, 0.06, v); }), design, bone, 0.8);
    put('helmet band', thick(swell(cut(shell, (x, y, z) => { const [u, v] = place(x, y, z); return 0.0075 - Math.abs(v - line(u) - 0.024); }), 0.0052), 0.003), 'Webbing', 'nylon', bone);
  } else put('helmet', shell, 'Helmet', 'shell Matte', bone);
  put('helmet rim', join(rim, swell(rim, 0.0012)), 'Helmet', 'rubber', bone);
  put('helmet pads', flip(shade(swell(shell, (x, y, z) => -0.0095 - 0.005 * smooth(0.2, 0.6, Math.sin(place(x, y, z)[0] * 70) * Math.cos(x * 60))))), '#26282a', 'foam', bone);
  // Rails at the sides, and the mount.
  const dark = [];
  for (const m of SIDES) dark.push(thick(swell(cut(shell, (x, y, z) => { const [u, v] = place(x, y, z); return x * m > 0 ? inBox(u + 0.02, v - 0.006 - 0.12 * (u + 0.02), 0.05, 0.0075, 0.004) : -1; }), 0.0085), 0.0065));
  if (gear.Mount === 'On') {
    const o = [0, height(0.062), c[2]], z = c[2] + H.reach(o, [0, 0, 1]) + 0.0105, up = unit([0, 1, -0.32]), ahead = unit([0, 0.32, 1]);
    dark.push(rounded([0, height(0.062), z], [[1, 0, 0], up, ahead], [0.02, 0.019, 0.0045], 0.003), rounded([0, height(0.06), z + 0.007], [[1, 0, 0], up, ahead], [0.012, 0.012, 0.005], 0.003));
  }
  put('helmet rails', join(...dark), '#1d1f1e', 'plastic', bone);

  // Its straps: two down each cheek, a cup under the chin.
  const { face, head, skeleton, bones } = body, chin = head.chin, axis = [0, 0, chin[2] - 0.075];
  /** `p`, moved off his face to lie on it. */
  const laid = ([x, y, z], gap) => {
    const a = Math.atan2(x, z - axis[2]); let r = 0;
    for (let i = 0; i < face.pos.length; i += 3) { if (Math.abs(face.pos[i + 1] - y) > 0.007) continue; const b = Math.atan2(face.pos[i], face.pos[i + 2] - axis[2]); if (Math.abs(b - a) < 0.12) r = Math.max(r, Math.hypot(face.pos[i], face.pos[i + 2] - axis[2])); }
    r = Math.max(r, Math.hypot(x, z - axis[2]) * 0.9) + gap; return [Math.sin(a) * r, y, axis[2] + Math.cos(a) * r];
  };
  const straps = [], from = (u, v) => { const o = [0, height(v), c[2] + u * k]; return add(o, [1, 0, 0], H.reach(o, [1, 0, 0]) - 0.004); }, under = [0.021, chin[1] - 0.004, chin[2] - 0.012];
  for (const [u, v] of [[0.026, -0.044], [-0.05, -0.052]]) {
    const a = from(u, v), b = laid([a[0], a[1] - 0.012, a[2]], 0.004), path = range(18, 0, 1).map((t) => { const p = t < 0.12 ? mixed(a, b, t / 0.12) : laid(mixed(b, under, (t - 0.12) / 0.88), 0.0035); return p; });
    // (Evened out, so it is drawn tight.)
    for (let n = 0; n < 6; n++) for (let i = 1; i < path.length - 1; i++) path[i] = path[i].map((q, e) => (path[i - 1][e] + 2 * q + path[i + 1][e]) / 4 + (e === 0 ? 0.0004 : 0));
    const strip = grid(path.length - 1, 2, (t, w) => add(path[Math.round(t * (path.length - 1))], unit([0, 0.55, 0.8]), (w - 0.5) * 0.013));
    for (const m of SIDES) { const p = { ...strip, pos: strip.pos.map((q, i) => (i % 3 ? q : q * m)), nor: strip.nor.map((q, i) => (i % 3 ? q : q * m)) }; straps.push(thick(m > 0 ? p : flip({ ...p, nor: p.nor.map((q) => -q) }), 0.0014)); }
  }
  const cup = grid(10, 6, (t, w) => { const a = mix(-1, 1, t), p = [a * 0.03, chin[1] - 0.006 + 0.007 * a * a, chin[2] - 0.004 - 0.022 * a * a]; return add(add(p, [0, 0.0045 - 0.012 * w, 0.0045 - 0.02 * w]), [0, -0.0015, 0.0015]); });
  const strap = join(...straps, thick(cup, 0.002)), id = (n) => skeleton.index.get(n);
  strap.w = Array.from({ length: strap.pos.length / 3 }, (_, i) => { const w = new Float32Array(bones), q = smooth(chin[1] + 0.01, chin[1] + 0.055, strap.pos[3 * i + 1]); w[id('head')] = q; w[id('jaw')] = 1 - q; return w; });
  put('chin straps', strap, 'Webbing', 'nylon');
  return items;
}
const mixed = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

/** (On a thick flat sole, where the players' have studs.) */
const sole = (p, ground, s) => { const top = cut(p, (x, y) => y - ground - 0.0125 * s); return join(top, { ...top, pos: top.pos.map((v, i) => (i % 3 === 1 ? v - 0.0125 * s : v)) }); };
const boots = (body, design) => cleats(body, { ...design, gear: { Cleats: design.gear.Boots } }).map((item) => ({ ...item, ...(item.name === 'soles' ? { piece: sole(item.piece, body.ground, body.size) } : {}), name: item.name.replace('cleat', 'boot'), color: ['Cleats', 'Trim'].includes(item.color) ? 'Boots' : item.color, finish: item.name === 'cleat collar' ? 'nylon' : item.name === 'cleat flashes' ? 'nylon' : item.finish }));
const arms = (body, design) => FOOTBALL.arms.build(body, { ...design, gear: { Sleeves: 'Bare', Elbows: 'None', Wrists: 'None', Gloves: design.gear.Gloves, 'Arm plate': 'None' } }).map((item) => ({ ...item, color: item.color === 'Trim' ? 'Gloves' : item.color }));

/** Each part of the gear: what builds it and which choices it is built from. */
export const PARTS = Object.freeze({
  helmet: { build: helmet, from: ['Helmet', 'Mount', 'Pattern'] }, jacket: { build: jacket, from: ['Pattern'] }, undershirt: { build: (body) => undershirt(body, 9), from: [] },
  vest: { build: vest, from: ['Vest', 'Pouches', 'Radio'] }, arms: { build: arms, from: ['Gloves'] }, trousers: { build: trousers, from: ['Pattern', 'Knees'] }, boots: { build: boots, from: ['Boots'] },
});
