import { emblem, EMBLEM_NAMES, lettering } from '../athlete/art.js';
import { add, armAlong, cross, dot, lerp, mix, patch, range, shareOf, SIDES, sub, torsoField, unit } from '../athlete/body.js';
import { blown, clamp, cut, even, flip, grid, join, lining, melt, nets, shade, smooth, swell, tube } from '../athlete/cloth.js';
import { METALS } from '../../props/metalglobe.js';

/**
 * Plate armor for a football player: forged by people who only ever had pads to copy, so it goes on over them. Each piece
 * is a choice of his gear (`ARMOR_GEAR`), all of it in one metal (`metal`, any of METALS) with its rolled edges, rivets
 * and crosses in another (`armorTrim`). It is worn with as much or as little of the football gear as there is.
 *
 * Plates are rigid: each goes with one bone, or, for the lames that lie over a joint, partly with each of two. They are
 * shaped to the body as it is measured (`limb`), stood off it by what is worn between, and pushed out over whatever of
 * that comes further out (`clear`: sleeves, pads, socks, the jersey). Each is hung on the points of him nearest it, so it
 * is refitted, as his gear is, when his build changes.
 */
export const ARMOR_GEAR = Object.freeze({
  Helm: ['None', 'Gridiron', 'Barbute', 'Great helm'],
  Crest: ['None', 'Comb', 'Plume'],
  Cuirass: ['None', 'Breastplate', 'Full'],
  Pauldrons: ['None', 'Plate', 'Spiked'],
  'Arm plate': ['None', 'Vambraces', 'Full'],
  'Leg plate': ['None', 'Greaves', 'Full'],
});
const isMetal = (v) => Object.hasOwn(METALS, v);
/** What else the design has: which metal the plates are, and their edges. */
export const ARMOR_SETTINGS = Object.freeze({ metal: ['steel', isMetal], armorTrim: ['brass', isMetal] });

const STRAP = '#4a2f1e';

// ———————————————————————————————————————————————— working the metal

/** The same on the other side. */
const mirror = (p) => {
  const idx = p.idx.slice();
  for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  return { ...p, idx, pos: p.pos.map((v, i) => (i % 3 ? v : -v)), nor: p.nor.map((v, i) => (i % 3 ? v : -v)) };
};
/** Turned, if need be, so its faces look away from `middle(x, y, z)`. */
function outward(p, middle) {
  let sum = 0;
  for (let i = 0; i < p.pos.length; i += 3) {
    const q = [p.pos[i], p.pos[i + 1], p.pos[i + 2]];
    sum += dot(sub(q, middle(...q)), [p.nor[i], p.nor[i + 1], p.nor[i + 2]]);
  }
  return sum < 0 ? flip(p) : p;
}
/** A sheet given a thickness. */
const thick = (p, t = 0.0028) => { const { back, rim } = lining(p, t); return join(p, back, rim); };

/** The open edges of a sheet as loops of points, evened out. */
function edgesOf(p, step = 0.007) {
  const n = p.pos.length / 3, next = new Map(), count = new Map();
  for (let i = 0; i < p.idx.length; i += 3) for (let e = 0; e < 3; e++) { const a = p.idx[i + e], b = p.idx[i + (e + 1) % 3], k = Math.min(a, b) * n + Math.max(a, b); count.set(k, (count.get(k) ?? 0) + 1); }
  for (let i = 0; i < p.idx.length; i += 3) for (let e = 0; e < 3; e++) { const a = p.idx[i + e], b = p.idx[i + (e + 1) % 3]; if (count.get(Math.min(a, b) * n + Math.max(a, b)) === 1) next.set(a, b); }
  const loops = [];
  while (next.size) {
    let v = next.keys().next().value;
    const loop = [];
    while (next.has(v)) { loop.push(p.pos.slice(3 * v, 3 * v + 3)); const w = next.get(v); next.delete(v); v = w; }
    if (loop.length < 8) continue;
    // Spaced evenly along it, then smoothed, so a cut through small faces does not show as a ragged edge.
    const long = loop.reduce((s, q, i) => s + Math.hypot(...sub(loop[(i + 1) % loop.length], q)), 0), m = Math.max(12, Math.round(long / step));
    let out = [], i = 0, at = 0;
    for (let k = 0; k < m; k++) {
      const want = k * long / m;
      let l = Math.hypot(...sub(loop[(i + 1) % loop.length], loop[i]));
      while (at + l < want && i < loop.length - 1) { at += l; i++; l = Math.hypot(...sub(loop[(i + 1) % loop.length], loop[i])); }
      out.push(lerp(loop[i], loop[(i + 1) % loop.length], clamp((want - at) / (l || 1), 0, 1)));
    }
    for (let r = 0; r < 2; r++) out = out.map((q, k) => lerp(q, lerp(out[(k + m - 1) % m], out[(k + 1) % m], 0.5), 0.5));
    loops.push([...out, out[0], out[1]]);
  }
  return loops;
}
/** A sheet that goes right round, its last column of faces joined to its first. */
const hooped = (p, cols) => ({ ...p, idx: p.idx.map((i) => (i % (cols + 1) === cols ? i - cols : i)) });
/** Its edges rolled over a wire. */
const rolled = (p, r = 0.0026) => { const loops = edgesOf(p).map((l) => tube(l, r, 6)); return loops.length ? join(...loops) : null; };
/** A domed rivet at `p`, standing out along `n`. */
const rivet = (p, n, r = 0.0038) => blown(3, (d) => { const o = dot(d, n); return add(add(p, sub(d, n.map((v) => v * o)), r), n, Math.max(-0.2, o) * r * 0.75); });

/** How far out a limb's surface is round the line from `a` to `b`: read by (t down it, turn round it), the turn 0 out to the side and rising toward the front. */
function limb(a, b, sheets, { reach = 0.16, keep = null, hold = false, both = false } = {}) {
  const d = unit(sub(b, a)), L = Math.hypot(...sub(b, a)), fwd = unit(sub([0, 0, 1], d.map((v) => v * d[2]))), out = cross(d, fwd).map((v, _, w) => v * Math.sign(w[0]));
  const R = 20, C = 24, bins = Array.from({ length: R + 1 }, () => new Float64Array(C));
  for (const p of sheets) {
    for (let i = 0; i < p.pos.length; i += 3) {
      // (One side, or, for what is round the middle of him, `both`, the right folded over onto the left.)
      if ((p.pos[i] < 0 && !both) || (keep && !keep(p, i / 3))) continue;
      const q = sub([Math.abs(p.pos[i]), p.pos[i + 1], p.pos[i + 2]], a), t = dot(q, d) / L;
      if (t < -0.12 || t > 1.12) continue;
      const u = dot(q, out), v = dot(q, fwd), r = Math.hypot(u, v), row = clamp(Math.round(t * R), 0, R), c = (Math.round(Math.atan2(v, u) / (2 * Math.PI) * C) + C) % C;
      if (r < reach) bins[row][c] = Math.max(bins[row][c], r);
    }
  }
  // Beyond the end of the suit (especially at the ankle), carry the last measurement through the empty rows.
  let last = bins.find((row) => row.some(Boolean));
  for (const row of bins) {
    if (row.some(Boolean)) last = row;
    else row.set(last);
  }
  for (const row of bins) { const most = Math.max(...row); for (let c = 0; c < C; c++) if (!row[c]) row[c] = Math.max(row[(c + 1) % C], row[(c + C - 1) % C]) || most; }
  const raw = bins.map((r) => r.slice());
  for (let k = 0; k < 4; k++) {
    const was = bins.map((r) => r.slice());
    for (let r = 0; r <= R; r++) for (let c = 0; c < C; c++) bins[r][c] = (was[Math.max(0, r - 1)][c] + was[Math.min(R, r + 1)][c] + was[r][(c + 1) % C] + was[r][(c + C - 1) % C] + 2 * was[r][c]) / 6;
  }
  // (Smoothed, a narrow ridge, a cuff or the edge of a pad, would come out lower than it is: what is to be cleared keeps its peaks.)
  if (hold) for (let r = 0; r <= R; r++) for (let c = 0; c < C; c++) bins[r][c] = Math.max(bins[r][c], raw[r][c]);
  const girth = (t, th) => {
    const f = clamp(t, 0, 1) * R, r = Math.min(R - 1, Math.floor(f)), g = ((th / (2 * Math.PI)) * C % C + C) % C, c = Math.floor(g) % C, e = (c + 1) % C;
    return mix(mix(bins[r][c], bins[r][e], g - Math.floor(g)), mix(bins[r + 1][c], bins[r + 1][e], g - Math.floor(g)), f - r);
  };
  const at = (t, th, off = 0) => add(add(add(a, d, t * L), out, Math.cos(th) * (girth(t, th) + off)), fwd, Math.sin(th) * (girth(t, th) + off));
  const axis = (x, y, z) => add(a, d, dot(sub([x, y, z], a), d));
  return { a, b, d, L, out, fwd, girth, at, axis };
}

/**
 * `p` pushed out from `l`'s axis wherever it is not `gap` clear of what `l` was measured on (the same on either side), the
 * push eased out over the points round it, so a plate made to the body goes over what is worn on it too.
 */
function clear(p, l, gap) {
  const n = p.pos.length / 3, push = new Float64Array(n), out = new Array(n);
  for (let i = 0; i < n; i++) {
    const m = p.pos[3 * i] < 0 ? -1 : 1, q = sub([m * p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 2]], l.a);
    const t = dot(q, l.d) / l.L, u = dot(q, l.out), v = dot(q, l.fwd), r = Math.hypot(u, v) || 1e-6, dir = add(l.out.map((e) => e * u / r), l.fwd, v / r);
    out[i] = [m * dir[0], dir[1], dir[2]];
    push[i] = Math.max(0, l.girth(t, Math.atan2(v, u)) + gap - r);
  }
  if (!push.some((v) => v > 0)) return p;
  const near = Array.from({ length: n }, () => []);
  for (let i = 0; i < p.idx.length; i += 3) for (let e = 0; e < 3; e++) near[p.idx[i + e]].push(p.idx[i + (e + 1) % 3], p.idx[i + (e + 2) % 3]);
  for (let k = 0; k < 4; k++) {
    const was = push.slice();
    for (let i = 0; i < n; i++) if (near[i].length) push[i] = Math.max(was[i], near[i].reduce((sum, j) => sum + was[j], 0) / near[i].length);
  }
  const pos = p.pos.slice();
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) pos[3 * i + a] += out[i][a] * push[i];
  // (Its normals are kept: the push is smooth, and new ones from the faces of a surface made by `nets` would shade in specks.)
  return { ...p, pos };
}
/** What he wears under a plate, as points: `test(p, i)` says which of each piece's are kept. */
const layers = (pieces, test = null) => pieces.filter(Boolean).map((p) => (test ? { pos: p.pos.filter((_, k) => test(p, Math.floor(k / 3))) } : p));
/** What the gear builder `name` in `kit` makes of him, as he is dressed, without its prints. */
const under = (kit, name, body, next) => (kit[name] ? kit[name](body, next).filter((item) => !item.art && item.finish !== 'print').map((item) => item.piece) : []);
/** Every piece hung on the points of him nearest it (`hang`, or `onArms`), so it is refitted when his build changes, as cloth is. */
const hung = (items, on) => items.map((item) => (item.piece.share.some((v) => v > 0) ? item : { ...item, piece: on(item.piece, 0.04) }));

/** A plate bent round a limb, from `t0` to `t1` down it and `th0` to `th1` round it, `off(t, th, u, v)` clear of it. */
const wrap = (l, [t0, t1], [th0, th1], off, rows = 18, cols = 26) => outward(grid(rows, cols, (u, v) => { const t = mix(t0, t1, u), th = mix(th0, th1, v); return l.at(t, th, typeof off === 'number' ? off : off(t, th, u, v)); }), l.axis);

/** The names a pair goes by, and gathering what each part is made of. */
function smith(refit = null) {
  // Rigid pieces keep their bone, but their shape still has to follow changes in the player's build.
  const items = [];
  const put = (name, piece, how, bone, more = {}) => { if (piece?.idx.length) items.push({ name, piece: refit && bone ? refit(piece) : piece, color: null, finish: how, bone, ...more }); };
  /** A plate and its trimmings on the left, and the same on the right; `bone(S)` what each goes with. */
  const pair = (name, piece, how, bone, more) => { if (!piece) return; for (const m of SIDES) put(`${m > 0 ? 'left' : 'right'} ${name}`, m > 0 ? piece : mirror(piece), how, bone(m > 0 ? 'L' : 'R'), more); };
  return { items, put, pair };
}
const metals = ({ metal, armorTrim }) => [`plate ${metal}`, `trim ${armorTrim}`];
/** Bone weights of its own for a piece: `by(S)` lists [bone, share]. */
const shared = (body, p, by) => ({ ...p, w: Array.from({ length: p.pos.length / 3 }, (_, i) => { const w = new Float32Array(body.bones); for (const [b, s] of by(p.pos[3 * i] > 0 ? 'L' : 'R')) w[body.skeleton.index.get(b)] += s; return w; }) });

// ———————————————————————————————————————————————— the helm

/** The helms, on the same hull the football helmet is made on (`H`, gear.js), so they fit whom it fits. */
export function helm(body, next, { shellOf, helmet }) {
  const { gear } = next, [plate, trim] = metals(next);
  if (gear.Helm === 'None') return [];
  const { H } = shellOf(body), { c, k, place, height, reach, normal } = H, { items, put } = smith();
  const top = (u) => { const z = c[2] + u * k, o = [0, c[1], c[2]], d = unit([0, Math.cos(u * 7.4), Math.sin(u * 7.4)]); return { p: add(o, d, reach(o, d)), z }; };

  if (gear.Helm === 'Gridiron') {
    // The football helmet itself, beaten out of sheet: its bars forged, its stripe laid on in the trim.
    const made = helmet(body, { ...next, gear: { ...gear, Helm: 'None', Helmet: 'Matte', Decal: 'None', Visor: 'None', 'Helmet stripe': 'Single', Facemask: gear.Facemask === 'None' ? 'Skill' : gear.Facemask } });
    const as = { shell: plate, stripe: trim, facemask: trim, clips: plate, screws: trim, 'brow bumper': plate, 'nape bumper': plate };
    for (const item of made) items.push(as[item.name] ? { ...item, name: `helm ${item.name}`, color: null, finish: as[item.name] } : item);
    const dots = [];
    for (const m of SIDES) for (const [u, v] of [[0.05, 0.045], [0.02, -0.005], [0.022, -0.04], [-0.02, 0.06], [-0.07, 0.05], [-0.1, 0.01], [-0.095, -0.045], [-0.04, -0.075]]) { const p = H.side(u, v), n = normal(p); dots.push(rivet([m * p[0], p[1], p[2]], [m * n[0], n[1], n[2]])); }
    put('helm rivets', join(...dots), trim, 'head');
  } else if (gear.Helm === 'Barbute') {
    const hull = blown(56, (d) => add(c, d, reach(c, d)));
    // Drawn up to a keel over the crown, and out over the nape.
    const shaped = shade(swell(hull, (x, y, z) => { const [u, v] = place(x, y, z); return 0.004 + 0.013 * Math.exp(-((x / 0.02) ** 2)) * smooth(0.02, 0.09, v) + 0.022 * smooth(-0.055, -0.115, v) * smooth(0.02, -0.06, u); }));
    // The face: a slot for the eyes, wide at the nose, and one down from it that opens over the mouth.
    const face = (x, y, z) => {
      const [u, v] = place(x, y, z), ax = Math.abs(x);
      if (u < 0) return -1;
      const eyes = Math.min(0.0155 - Math.abs(v - 0.002 + 0.1 * Math.max(0, ax - 0.03)), 0.068 - ax), slot = Math.min(mix(0.0095, 0.021, smooth(-0.03, -0.1, v)) - ax, 0.0 - v);
      return -melt(-eyes, -slot, 0.012);
    };
    const shell = cut(shaped, (x, y, z) => { const [u, v] = place(x, y, z); return Math.min(-face(x, y, z), v + 0.118 + 0.1 * Math.min(0, u + 0.02)); });
    put('helm shell', thick(shell, 0.0035), plate, 'head');
    put('helm edges', rolled(shell, 0.0032), trim, 'head');
    const dots = [];
    for (const m of SIDES) for (const u of [0.06, 0.02, -0.02, -0.06]) { const p = H.side(u, 0.052), n = normal(p); dots.push(rivet(add([m * p[0], p[1], p[2]], [m * n[0], n[1], n[2]], 0.004), [m * n[0], n[1], n[2]])); }
    put('helm rivets', join(...dots), trim, 'head');
  } else {
    // A barrel, flat on top, with a cross on its face.
    const w = H.a + 0.006, long = H.b + 0.012, up = body.head.top + 0.034 - c[1], low = c[1] - height(-0.128), P = 14;
    const barrel = blown(60, (d) => {
      const y = d[1] > 0 ? up : low, taper = 1 + 0.06 * d[1], q = ((Math.abs(d[0] / (w * taper)) ** 2.2 + Math.abs(d[2] / (long * taper)) ** 2.2) ** (P / 2.2) + Math.abs(d[1] / y) ** P) ** (-1 / P);
      return add(c, d, q);
    });
    const keeled = shade(swell(barrel, (x, y, z) => 0.009 * Math.exp(-((x / 0.03) ** 2)) * smooth(0, 0.1, z - c[2]) * smooth(height(0.1), height(0.06), y)));
    const eye = height(0.004), front = (z) => z > c[2] + 0.03;
    const slit = (x, y, z) => (front(z) ? Math.min(0.0062 - Math.abs(y - eye), Math.abs(x) - 0.011, 0.082 - Math.abs(x)) : -1);
    const breath = (x, y, z) => { if (!front(z) || y > eye - 0.03) return -1; const gx = Math.abs(x) - 0.03, i = clamp(Math.round(gx / 0.014), 0, 3), j = clamp(Math.round((eye - 0.045 - y) / 0.016), 0, 3); return 0.0033 - Math.hypot(gx - i * 0.014, eye - 0.045 - j * 0.016 - y); };
    const shell = cut(keeled, (x, y, z) => Math.min(-slit(x, y, z), -breath(x, y, z), y - c[1] + low * 0.96));
    put('helm shell', thick(shell, 0.0035), plate, 'head');
    const bar = cut(keeled, (x, y, z) => (front(z) ? Math.min(-slit(x, y, z), Math.max(Math.min(0.0085 - Math.abs(x), height(0.085) - y), Math.min(0.0145 - Math.abs(y - eye), 0.1 - Math.abs(x)))) : -1));
    put('helm cross', thick(swell(bar, 0.0032), 0.004), trim, 'head');
    const band = cut(keeled, (x, y) => 0.006 - Math.abs(y - height(0.092)));
    put('helm band', thick(swell(band, 0.003), 0.004), trim, 'head');
    const hem = cut(keeled, (x, y) => 0.006 - Math.abs(y - (c[1] - low * 0.96 + 0.006)));
    put('helm hem', thick(swell(hem, 0.003), 0.004), trim, 'head');
  }

  if (gear.Crest !== 'None') {
    const plume = gear.Crest === 'Plume', from = plume ? -0.2 : -0.13, to = plume ? 0.105 : 0.095, lift = gear.Helm === 'Great helm' ? 0.012 : 0.002, flat = gear.Helm === 'Great helm';
    const base = (t) => { const { p } = top(mix(from, to, t)); return flat ? [0, Math.min(p[1], body.head.top + 0.03), p[2]] : p; };
    const fin = (tall, wide, ragged) => join(...SIDES.map((m) => outward(grid(ragged ? 10 : 5, 60, (u, v) => {
      const p = base(v), o = unit(sub(p, [0, c[1] - 0.02, c[2]])), e = Math.sin(Math.PI * clamp(v, 0.02, 0.98)) ** 0.4;
      const strand = ragged ? 1 + 0.07 * Math.sin(v * 190) * u + 0.05 * Math.sin(v * 71 + 2) * u : 1;
      return add(add(p, o, lift + tall * e * u * strand), [1, 0, 0], m * wide * (ragged ? Math.sin(Math.PI * Math.min(0.96, 0.25 + 0.75 * u)) * (1 + 0.25 * Math.sin(v * 190)) : 1 - u * 0.75));
    }), (x, y, z) => [0, y, z])));
    if (plume) items.push({ name: 'helm plume', piece: fin(0.085, 0.017, true), color: 'Decal', finish: 'wool', bone: 'head' });
    put('helm comb', fin(plume ? 0.014 : 0.03, plume ? 0.012 : 0.007, false), plume ? trim : plate, 'head');
  }
  return items;
}

// ———————————————————————————————————————————————— the trunk

export function cuirass(body, next, kit) {
  const { PADS } = kit, { gear, number } = next, [plate, trim] = metals(next);
  if (gear.Cuirass === 'None') return [];
  const { joints: J, size: s, hang, bones, skeleton } = body, A = J.arm, P = gear.Jersey === 'None' && gear.Pads === 'None' ? null : PADS[gear.Pads], { items, put } = smith();
  // What is under it: his jersey over his pads, and his belt, his arms left out; and, for a plate that laps over another, that one too.
  const beneath = layers([body.suit, ...under(kit, 'jersey', body, next), ...under(kit, 'pants', body, next)], (p, i) => !p.share || shareOf(body, p, i, body.sets.arm) < 0.6);
  const over = (...plates) => limb(J.hips, J.neck, [...beneath, ...plates], { reach: 0.34, hold: true, both: true });
  const waist = J.hips[1] + 0.105 * s, torso = torsoField(body, { ease: 0.036 * s, chest: ((P?.chest ?? 0) + 0.014) * s });
  // Full in the chest and drawn in to the waist, a keel down the middle to turn a point aside.
  const field = (x, y, z) => {
    const high = smooth(waist, waist + 0.12 * s, y), front = z > 0 ? 1 : 0;
    // The jersey draws in to the belt. Keep room for its folds all the way down to the rolled edge.
    const gap = 0.017 * s * smooth(waist + 0.105 * s, waist, y);
    // The lineman's wider pads pull the jersey out at the sides below the armholes.
    const ribs = gear.Pads === 'Lineman' ? 0.014 * s * smooth(0.12 * s, 0.18 * s, Math.abs(x)) * smooth(waist, waist + 0.07 * s, y) : 0;
    return torso(x, y, z) - gap - ribs - 0.013 * s * front * Math.exp(-((x / (0.035 * s)) ** 2)) * high - 0.01 * s * front * smooth(waist + 0.04 * s, waist + 0.2 * s, y) * smooth(0.19 * s, 0.05 * s, Math.abs(Math.abs(x) - 0.075 * s));
  };
  const span = A[0] + 0.12 * s;
  const whole = nets(field, [-span, waist - 0.03, -0.27 * s], [span, A[1] + 0.07 * s, 0.3 * s], 0.0095);
  const edge = (x, y, z) => {
    const ax = Math.abs(x), neck = A[1] - 0.028 * s - (z > J.neck[2] ? 0.026 * s * smooth(0.09 * s, 0, ax) : 0);
    const arm = mix(neck, A[1] - 0.17 * s, smooth(0.07 * s, A[0] * 0.98, ax) ** 1.4);
    return Math.min(arm - y, y - waist + 0.028 * s * Math.exp(-((x / (0.07 * s)) ** 2)) * (z > 0 ? 1 : 0));
  };
  // The fauld: hoops hung one under another round the hips, each lapping over the one above it, and the breastplate over them all.
  const R = (y) => body.torso(y), hoops = gear.Cuirass === 'Full' ? 3 : 0, drop = 0.047 * s, rounds = [];
  for (let h = 0; h < hoops; h++) {
    const y0 = waist + 0.012 * s - h * drop * 0.86, wide = Math.max(R(J.hips[1] + 0.03 * s).w, R(waist).w) + (0.026 + 0.008 * h) * s, r = R(J.hips[1] + 0.03 * s), zf = r.front + (0.039 + 0.008 * h) * s, zb = r.back - (0.039 + 0.007 * h) * s;
    const round = outward(hooped(grid(5, 60, (u, v) => {
      const a = v * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), n = (Math.abs(c) ** 2.4 + Math.abs(q) ** 2.4) ** (-1 / 2.4), flare = 1 + 0.045 * u;
      // (Cut up in front and behind, so he can lift a knee and sit.)
      return [q * n * wide * flare, y0 - u * drop * (1 - 0.12 * h * Math.abs(c)), (zf + zb) / 2 + c * n * (zf - zb) / 2 * flare];
    }), 60), (x, y) => [0, y, (zf + zb) / 2]);
    rounds.push(clear(round, over(...rounds.slice(-1)), 0.004));
  }
  const sheet = clear(cut(whole, edge), over(...rounds.slice(0, 1)), 0.008), arms = [...body.sets.arm], id = (n) => skeleton.index.get(n);
  /** With the chest and the spine, never the arms. */
  const worn = (p, times = 8) => even(hang({ ...p, w: undefined }, 0.04), body, bones, times, (w) => { let a = 0; for (const b of arms) { a += w[b]; w[b] = 0; } for (const S of 'LR') { a += w[id(`clavicle${S}`)]; w[id(`clavicle${S}`)] = 0; } w[id('chest')] += a; });
  const breast = worn(sheet);
  put('breastplate', breast, plate);
  { const { back, rim } = lining(breast, 0.0035); put('breastplate lining', join(back, rim), plate); }
  put('breastplate edges', worn(rolled(sheet, 0.0036 * s), 2), trim);
  // A raised band under the chest, and rivets round the edge.
  const rib = cut(sheet, (x, y) => 0.0055 * s - Math.abs(y - (waist + 0.035 * s) - 0.05 * x * x));
  put('breastplate band', worn(join(swell(rib, 0.003), lining(swell(rib, 0.003), 0.004).rim), 4), trim);
  const dots = [];
  for (const loop of edgesOf(sheet, 0.042 * s)) {
    for (const q of loop.slice(0, -1)) {
      const g = [0, 1, 2].map((a) => { const e = q.slice(), f = q.slice(); e[a] += 0.004; f[a] -= 0.004; return edge(...e) - edge(...f); }), n = unit([0, 1, 2].map((a) => { const e = q.slice(), f = q.slice(); e[a] += 0.004; f[a] -= 0.004; return field(...e) - field(...f); }));
      dots.push(rivet(add(q, unit(sub(g, n.map((v) => v * dot(n, g)))), 0.013), n));
    }
  }
  put('breastplate rivets', worn(join(...dots), 0), trim);

  // His number, painted on it.
  const text = String(number), two = text.length > 1, chest = A[1] - 0.17 * s;
  if (typeof number === 'number') {
    const art = (w, h) => (colors) => lettering(w, h, text, { fill: colors.Numbers, edge: colors.Jersey, weight: 0.2 });
    for (const [name, at, out, w, h] of [['breastplate number', [0, chest, 0.1], [0, 0, 1], (two ? 0.2 : 0.12) * s, 0.155 * s], ['backplate number', [0, chest, -0.1], [0, 0, -1], (two ? 0.23 : 0.14) * s, 0.18 * s]]) {
      const { piece, uv } = patch(breast, at, out, w, h, 0.001);
      items.push({ name, piece, color: null, finish: 'print', uv, art: art(two ? 640 : 392, 496) });
    }
  }

  // The gorget: two rings that stand round the neck.
  const N = J.neck, rows = [[0.132, -0.028], [0.108, 0.004], [0.086, 0.02], [0.08, 0.042]];
  const ring = outward(hooped(grid(12, 44, (u, v) => {
    const f = u * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(f)), [r, y] = lerp(rows[i], rows[i + 1], f - i), a = v * Math.PI * 2, cz = Math.cos(a);
    return [Math.sin(a) * r * s, A[1] + (0.03 + y - 0.035 * Math.max(0, cz) * (1 - u) + 0.012 * Math.max(0, -cz)) * s, N[2] + 0.004 * s + cz * r * s * (cz > 0 ? 1.06 : 0.98)];
  }), 44), (x, y) => [0, y, N[2]]);
  if (!P) { put('gorget', thick(ring), plate, 'chest'); put('gorget edge', rolled(ring, 0.003), trim, 'chest'); }
  if (gear.Cuirass !== 'Full') return items;

  rounds.forEach((hoop, h) => {
    const own = (p) => shared(body, hang(p), () => [['hips', 0.8 + 0.1 * Math.min(h, 2)], ['spine', 0.2 - 0.1 * Math.min(h, 2)]]);
    put(`fauld ${h + 1}`, own(thick(hoop)), plate);
    put(`fauld edge ${h + 1}`, own(rolled(hoop, 0.0026)), trim);
  });


  const T = limb(J.thigh, J.shin, [body.suit]), thigh = limb(J.thigh, J.shin, layers([body.suit, ...under(kit, 'pants', body, next)], (p, i) => !p.share || shareOf(body, p, i, body.sets.arm) < 0.3), { hold: true });
  const tasset = wrap(T, [-0.07, 0.36], [0.05, 1.75], (t, th, u, v) => (0.032 + 0.016 * u + 0.006 * Math.sin(Math.PI * v)) * s);
  const point = clear(cut(tasset, (x, y, z) => { const t = dot(sub([x, y, z], T.a), T.d) / T.L, th = Math.atan2(dot(sub([x, y, z], T.a), T.fwd), dot(sub([x, y, z], T.a), T.out)); return 0.352 - t - 0.16 * Math.abs(th - 0.9) ** 2; }), thigh, 0.006);
  const half = (S) => [[`thigh${S}`, 0.82], ['hips', 0.18]];
  for (const m of SIDES) {
    const side = (p) => shared(body, hang(m > 0 ? p : mirror(p)), half), S = m > 0 ? 'left' : 'right';
    put(`${S} tasset`, side(thick(point)), plate);
    put(`${S} tasset edge`, side(rolled(point, 0.0028)), trim);
    put(`${S} tasset rivets`, side(join(...[0.35, 0.9, 1.45].map((th) => rivet(T.at(0.0, th, 0.038 * s), unit(sub(T.at(0, th, 1), T.axis(...T.at(0, th, 1)))), 0.0048)))), trim);
    items.push({ name: `${S} tasset strap`, piece: side(thick(wrap(T, [-0.13, 0.0], [0.55, 0.85], 0.03 * s, 6, 4))), color: STRAP, finish: 'leather' });
  }

  return items;
}

// ———————————————————————————————————————————————— the shoulders

export function pauldrons(body, next, kit) {
  const { PADS } = kit, { gear } = next, [plate, trim] = metals(next);
  if (gear.Pauldrons === 'None') return [];
  const { joints: J, size: s } = body, arm = upperArm(body, next, kit), A = J.arm, P = PADS[gear.Jersey === 'None' && gear.Pads === 'None' ? 'None' : gear.Pads], { items, put } = smith();
  const up = P?.up ?? 0.004, out = P?.out ?? 0.002, fat = P ? P.r * s : 0.062 * s;
  // About the cap of the shoulder pad: lames from the collar over the top and down the arm.
  const C = [A[0] + out * 0.7, A[1] + up * 0.75, A[2] - 0.002], rx = fat + (0.035 + out * 0.5) * s, ry = fat + (0.03 + up * 0.3) * s, rz = fat * 1.62 + 0.025 * s, down = unit(sub(J.fore, A));
  const lames = [[-1.02, 0.5, 0.014], [0.36, 0.92, 0.0085], [0.8, 1.3, 0.004], [1.18, 1.72, 0]], share = [0, 0.3, 0.62, 0.92];
  lames.forEach(([from, to, lift], n) => {
    const plain = outward(grid(n ? 7 : 16, 34, (u, v) => {
      // `th` over the shoulder from the neck to the arm, `ph` from the back to the front.
      const th = mix(from, to, u), ph = mix(-1.3, 1.3, v) * (n ? 1 - 0.05 * n : mix(0.62, 1, smooth(0, 0.7, u))), flare = 0.007 * smooth(0.6, 1, u) + (n ? 0 : 0.012 * smooth(0.12, 0, u));
      const x = Math.sin(th) * Math.cos(ph), y = Math.cos(th) * Math.cos(ph), z = Math.sin(ph), r = 1;
      const p = [C[0] + x * (rx + (lift + flare) * s) * r, C[1] + y * (ry + (lift + flare) * s), C[2] + z * (rz + (lift + flare * 0.7) * s)];
      return n > 1 ? add(p, down, 0.012 * s * (n - 1)) : p;
    }), () => C), sheet = n > 1 ? clear(plain, arm, 0.004) : plain;
    const own = (p) => shared(body, body.hang(p), (S) => [[`arm${S}`, share[n]], [`clavicle${S}`, 1 - share[n]]]);
    const dots = [-0.95, 0.95].map((ph) => { const th = mix(from, to, 0.55), d = [Math.sin(th) * Math.cos(ph), Math.cos(th) * Math.cos(ph), Math.sin(ph)]; const p = [C[0] + d[0] * (rx + lift * s), C[1] + d[1] * (ry + lift * s), C[2] + d[2] * (rz + lift * s)]; return rivet(n > 1 ? add(p, down, 0.012 * s * (n - 1)) : p, unit(d), 0.0045); });
    const spikes = gear.Pauldrons === 'Spiked' && n < 2 ? (n ? [[0.64, -0.5], [0.64, 0.5]] : [[0.02, -0.55], [0.12, 0], [0.02, 0.55]]).map(([th, ph]) => {
      const d = [Math.sin(th) * Math.cos(ph), Math.cos(th) * Math.cos(ph), Math.sin(ph)], p = [C[0] + d[0] * (rx + lift * s), C[1] + d[1] * (ry + lift * s), C[2] + d[2] * (rz + lift * s)];
      return tube(range(5, -0.004, 0.05 * s).map((h) => add(p, d, h)), (t) => 0.0125 * s * (1 - 0.93 * t), 10);
    }) : [];
    for (const m of SIDES) {
      const S = m > 0 ? 'left' : 'right', side = (p) => own(m > 0 ? p : mirror(p));
      put(`${S} pauldron ${n + 1}`, side(thick(sheet, 0.003)), plate);
      put(`${S} pauldron edge ${n + 1}`, side(rolled(sheet, 0.0028 * s)), trim);
      put(`${S} pauldron rivets ${n + 1}`, side(join(...dots)), trim);
      if (spikes.length) put(`${S} pauldron spikes ${n + 1}`, side(join(...spikes)), trim);
    }
  });
  // A haute-piece on the shoulder toward the enemy: the left, where a shield is carried.
  if (gear.Pauldrons === 'Plate' && EMBLEM_NAMES.includes(gear.Decal)) {
    const top = items.find((i) => i.name === 'left pauldron 1').piece, at = add(C, [0.5, 0.75, 0.2], rx), { piece, uv } = patch({ ...top }, at, [0.5, 0.75, 0.25], 0.085 * s, 0.085 * s, 0.0012);
    items.push({ name: 'pauldron emblem', piece, color: null, finish: 'decal', uv, art: (colors) => emblem(256, gear.Decal, { fill: colors.Numbers, edge: colors.Jersey }) });
  }
  return items;
}

// ———————————————————————————————————————————————— the arms

/** What is round his upper arm, measured as `limb` does: his sleeves, and the jersey's sleeve too if `jersey` (what goes over it, not under it). */
const upperArm = (body, next, kit, jersey = true) => limb(body.joints.arm, body.joints.fore, layers([body.arms, body.suit, ...(jersey ? under(kit, 'jersey', body, next) : []), ...under(kit, 'arms', body, next)], (p, i) => !p.share || shareOf(body, p, i, body.sets.arm) > 0.5), { hold: true });

export function armPlate(body, next, kit = {}) {
  const { gear } = next, [plate, trim] = metals(next);
  if (gear['Arm plate'] === 'None') return [];
  const { joints: J, size: s, arms: skin } = body, { items, put, pair } = smith(body.onArms);
  // What is under the plate: his sleeves, pads and gloves, and his skin where there are none.
  const Fu = limb(J.fore, J.hand, layers([skin, ...under(kit, 'arms', body, next)]), { hold: true });
  const F = limb(J.fore, J.hand, [skin]), full = gear['Arm plate'] === 'Full', fore = (S) => `fore${S}`, turn = Math.PI;
  // The vambrace: closed round the forearm, flared at the elbow, two straps round it.
  const cuffEnd = 0.86, bell = (t, u) => (0.012 + 0.011 * smooth(0.12, 0, u) + 0.0015 * Math.cos(t * 9)) * s;
  const vam = clear(wrap(F, [full ? 0.17 : 0.13, cuffEnd], [-turn, turn], (t, th, u) => bell(t, u) + 0.004 * s * Math.exp(-(((th - 0.35) / 0.3) ** 2)), 20, 34), Fu, 0.004);
  pair('vambrace', thick(vam), plate, fore);
  pair('vambrace edges', rolled(vam, 0.0025), trim, fore);
  for (const t of [0.34, 0.66]) {
    pair(`vambrace strap ${t}`, thick(clear(wrap(F, [t - 0.028, t + 0.028], [-turn, turn], 0.017 * s, 3, 34), Fu, 0.0075), 0.002), 'leather', fore, { color: STRAP });
    pair(`vambrace buckle ${t}`, clear(join(...[0.02, -0.02].map((d) => rivet(F.at(t + d, -0.5, 0.019 * s), unit(sub(F.at(t, -0.5, 1), F.axis(...F.at(t, -0.5, 1)))), 0.0045))), Fu, 0.0095), trim, fore);
  }
  if (!full) return items;

  // The rerebrace on the upper arm, open on the inside; its top goes up under the jersey's sleeve.
  const U = limb(J.arm, J.fore, [skin, body.suit]), upper = (S) => `arm${S}`;
  const rere = clear(wrap(U, [0.52, 0.83], [-2.0, 2.0], (t, th, u) => (0.014 + 0.006 * smooth(0.8, 1, u)) * s, 12, 28), upperArm(body, next, kit, false), 0.004);
  pair('rerebrace', thick(rere), plate, upper);
  pair('rerebrace edges', rolled(rere, 0.0025), trim, upper);
  // The couter: a cop on the point of the elbow, a fan out to the side of it.
  const E = J.fore, back = unit(sub(F.fwd.map((v) => -v), F.d.map((v) => 0.1 * v))), side = F.out, along = unit(cross(back, side));
  const cop = outward(cut(blown(18, (d) => add(add(add(E, back, d[0] * 0.066 * s), side, d[1] * 0.065 * s), along, d[2] * 0.062 * s)), (x, y, z) => { const q = sub([x, y, z], E); return dot(q, back) + 0.3 * dot(q, side) - 0.004; }), () => E);
  const peaked = clear(shade(swell(cop, (x, y, z) => { const q = sub([x, y, z], E); return 0.01 * s * Math.exp(-((dot(q, along) / (0.016 * s)) ** 2)) * smooth(0, 0.05 * s, dot(q, back)); })), Fu, 0.005);
  pair('couter', thick(peaked), plate, fore);
  pair('couter edge', rolled(peaked, 0.0026), trim, fore);
  const fan = clear(outward(grid(8, 22, (u, v) => { const a = mix(-2.2, 2.2, v), r = u * 0.05 * s * (1 + 0.13 * Math.cos(a * 4)); return add(add(add(E, side, (0.059 + 0.012 * u) * s), back, Math.cos(a) * r - 0.004), along, Math.sin(a) * r); }), () => add(E, side, -1)), Fu, 0.004);
  pair('couter fan', thick(fan), plate, fore);
  pair('couter fan edge', rolled(fan, 0.0022), trim, fore);

  // The gauntlet: a bell cuff on the wrist, a plate on the back of the hand, and a lame along each finger.
  const cuff = clear(wrap(F, [0.74, 1.06], [-turn, turn], (t, th, u) => (0.02 + 0.017 * smooth(0.6, 0, u) - 0.006 * smooth(0.6, 1, u)) * s, 10, 34), Fu, 0.004);
  pair('gauntlet cuff', thick(cuff), plate, fore);
  pair('gauntlet cuff edge', rolled(cuff, 0.0028), trim, fore);
  const { reach } = body, tips = body.sets.tips, far = (x, y, z) => armAlong(body, x, y, z);
  const backs = (p, i, x) => p.nor[3 * i] * Math.sign(x) - 0.22;
  const hand = cut(skin, (x, y, z, i, p) => Math.min(far(x, y, z) - reach + 0.004, backs(p, i, x) * 0.03, (0.3 - shareOf(body, p, i, tips)) * 0.05));
  put('gauntlets', shade(swell(hand, (x, y, z) => 0.0065 + 0.0018 * Math.sin(far(x, y, z) / s * 260))), plate);
  const lames = cut(skin, (x, y, z, i, p) => Math.min(far(x, y, z) - reach - 0.05 * s, backs(p, i, x) * 0.03, (shareOf(body, p, i, tips) - 0.3) * 0.05));
  put('gauntlet lames', shade(swell(lames, (x, y, z) => 0.0048 + 0.0014 * Math.sin(far(x, y, z) / s * 330))), plate);
  return items;
}

// ———————————————————————————————————————————————— the legs

export function legPlate(body, next, kit) {
  const { cleats } = kit, { gear } = next, [plate, trim] = metals(next);
  if (gear['Leg plate'] === 'None') return [];
  const { joints: J, size: s, suit } = body, { items, put, pair } = smith(body.hang), shin = (S) => `shin${S}`, thigh = (S) => `thigh${S}`;
  // What is under it: his pants and their pads, his socks, the collars of his cleats; his hands left out.
  const legs = (...names) => layers([suit, ...names.flatMap((name) => under(kit, name, body, next))], (p, i) => !p.share || shareOf(body, p, i, body.sets.arm) < 0.3);
  const Gu = limb(J.shin, J.foot, legs('pants', 'socks', 'cleats'), { hold: true });
  const G = limb(J.shin, J.foot, [suit]), full = gear['Leg plate'] === 'Full', half = Math.PI / 2, PI = Math.PI;
  // The greave: round the calf when it is a full harness, the front alone when it is not; ridged down the shin.
  const ridge = (th) => 0.007 * s * Math.exp(-(((th - half) / 0.22) ** 2));
  const greave = clear(wrap(G, [0.17, 0.9], full ? [half - PI, half + PI] : [half - 1.75, half + 1.75], (t, th, u) => (0.014 + 0.009 * smooth(0.1, 0, u) + 0.007 * smooth(0.88, 1, u)) * s + ridge(th), 22, 36), Gu, 0.004);
  pair('greave', thick(greave), plate, shin);
  pair('greave edges', rolled(greave, 0.0027), trim, shin);
  for (const t of [0.34, 0.68]) pair(`greave strap ${t}`, thick(clear(wrap(G, [t - 0.022, t + 0.022], full ? [half + 0.9, half + 2 * PI - 0.9] : [half + 1.5, half + 2 * PI - 1.5], (full ? 0.018 : 0.009) * s, 3, 30), Gu, full ? 0.0075 : 0.004), 0.002), 'leather', shin, { color: STRAP });
  // The poleyn: a cop on the knee with a wing to the outside.
  const Q = add(J.shin, [0, 0.004 * s, 0.012 * s]), cop = cut(blown(20, (d) => [Q[0] + d[0] * 0.081 * s, Q[1] + d[1] * 0.084 * s, Q[2] + d[2] * 0.092 * s]), (x, y, z) => z - Q[2] - 0.012 * s + 0.15 * (x - Q[0]));
  const peaked = clear(outward(shade(swell(cop, (x, y, z) => 0.012 * s * Math.exp(-(((x - Q[0]) / (0.015 * s)) ** 2)) * smooth(0.02 * s, 0.07 * s, z - Q[2]))), () => Q), Gu, 0.009);
  // (Its top, under the cuisse, goes partly with the thigh, so a bent knee does not push it out through the cuisse.)
  const kneed = (p) => ({ ...p, w: Array.from({ length: p.pos.length / 3 }, (_, i) => { const w = new Float32Array(body.bones), S = p.pos[3 * i] > 0 ? 'L' : 'R', k = 0.6 * smooth(Q[1] + 0.02 * s, Q[1] + 0.075 * s, p.pos[3 * i + 1]); w[body.skeleton.index.get(`thigh${S}`)] = k; w[body.skeleton.index.get(`shin${S}`)] = 1 - k; return w; }) });
  for (const m of SIDES) {
    const S = m > 0 ? 'left' : 'right', side = (p) => kneed(m > 0 ? p : mirror(p));
    put(`${S} poleyn`, side(thick(peaked)), plate);
    put(`${S} poleyn edge`, side(rolled(peaked, 0.0028)), trim);
  }
  const wing = clear(outward(grid(8, 24, (u, v) => { const a = mix(-2.3, 2.3, v), r = u * 0.05 * s * (1 + 0.12 * Math.cos(a * 4)); return [Q[0] + (0.077 + 0.01 * u) * s, Q[1] + Math.sin(a) * r, Q[2] + 0.012 * s - Math.cos(a) * r]; }), () => [Q[0] - 1, Q[1], Q[2]]), Gu, 0.004);
  pair('poleyn wing', thick(wing), plate, shin);
  pair('poleyn wing edge', rolled(wing, 0.0022), trim, shin);
  if (!full) return items;

  // (The cuisse laps over the top of the poleyn.)
  const T = limb(J.thigh, J.shin, [suit]), Tu = limb(J.thigh, J.shin, [...legs('pants'), peaked], { hold: true });
  const cuisse = clear(wrap(T, [0.3, 0.88], [half - 1.95, half + 1.75], (t, th, u) => (0.027 + 0.005 * smooth(0.1, 0, u) + 0.004 * smooth(0.9, 1, u)) * s + 0.6 * ridge(th), 22, 34), Tu, 0.008);
  pair('cuisse', thick(cuisse), plate, thigh);
  pair('cuisse edges', rolled(cuisse, 0.0028), trim, thigh);
  pair('cuisse strap', thick(clear(wrap(T, [0.52, 0.575], [half + 1.6, half + 2 * PI - 1.8], 0.013 * s, 3, 26), Tu, 0.004), 0.002), 'leather', thigh, { color: STRAP });
  // The sabatons: lames over the cleats, each lapped by the one behind it.
  const uppers = cleats(body, next).filter((i) => ['cleats', 'cleat flashes', 'cleat rand'].includes(i.name)).map((i) => i.piece), heel = [J.foot[0], J.foot[2]], ball = [J.toes[0], J.toes[2]], way = unit([ball[0] - heel[0], 0, ball[1] - heel[1]]);
  const down = (x, z) => (Math.abs(x) - heel[0]) * way[0] + (z - heel[1]) * way[2];
  const shoe = cut(join(...uppers), (x, y, z) => Math.min(y - body.ground - 0.034 * s, body.ground + 0.118 * s - y, down(x, z) + 0.05 * s));
  put('sabatons', shade(swell(shoe, (x, y, z) => { const t = down(x, z) / (0.03 * s); return 0.0045 + 0.0042 * (t - Math.floor(t)); })), plate);
  return items;
}

/** Each part of the armor, and which choices it is built from (as gear.js's PARTS). `kit` has the builders of what it goes on over. */
export const armorParts = (kit) => ({
  helm: { build: (body, next) => helm(body, next, kit), from: ['Helm', 'Crest', 'Facemask', 'metal', 'armorTrim'] },
  cuirass: { build: (body, next) => hung(cuirass(body, next, kit), body.hang), from: ['Cuirass', 'Pads', 'Jersey', 'metal', 'armorTrim', 'number'] },
  pauldrons: { build: (body, next) => hung(pauldrons(body, next, kit), body.hang), from: ['Pauldrons', 'Pads', 'Jersey', 'Sleeves', 'Elbows', 'Decal', 'metal', 'armorTrim'] },
  armPlate: { build: (body, next) => hung(armPlate(body, next, kit), body.onArms), from: ['Arm plate', 'Jersey', 'Pads', 'Sleeves', 'Elbows', 'Gloves', 'metal', 'armorTrim'] },
  legPlate: { build: (body, next) => hung(legPlate(body, next, kit), body.hang), from: ['Leg plate', 'Cleats', 'metal', 'armorTrim'] },
});

/** The gear of a man in full harness, and of one who has only half of it yet. */
export const FOOTBALL_ARMORS = Object.freeze({
  None: Object.freeze({ Helm: 'None', Crest: 'None', Cuirass: 'None', Pauldrons: 'None', 'Arm plate': 'None', 'Leg plate': 'None' }),
  Half: Object.freeze({ Helm: 'Gridiron', Crest: 'None', Cuirass: 'Breastplate', Pauldrons: 'Plate', 'Arm plate': 'Vambraces', 'Leg plate': 'Greaves' }),
  Full: Object.freeze({ Helm: 'Gridiron', Crest: 'Comb', Cuirass: 'Full', Pauldrons: 'Plate', 'Arm plate': 'Full', 'Leg plate': 'Full' }),
  Knight: Object.freeze({ Helm: 'Great helm', Crest: 'None', Cuirass: 'Full', Pauldrons: 'Plate', 'Arm plate': 'Full', 'Leg plate': 'Full' }),
  Warlord: Object.freeze({ Helm: 'Barbute', Crest: 'Plume', Cuirass: 'Full', Pauldrons: 'Spiked', 'Arm plate': 'Full', 'Leg plate': 'Full' }),
});
