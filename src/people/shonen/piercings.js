/**
 * Piercings for any shonen figure (shonen.js's `setPiercings`): where one can go, what can be worn there, and the jewelry itself, fitted
 * to the figure's own brow, nose, lips and ears as they were modeled, so it stays on them whatever is done to the face.
 */
import { ball, faceBefore, maker, sheet } from './solids.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180;
const mix = (a, b, t) => a + (b - a) * t;
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const plus = (a, b, t = 1) => a.map((v, i) => v + b[i] * t);

const RINGS = ['captive', 'hoop', 'horseshoe', 'clicker'], STUDS = ['stud', 'gem', 'spike'];
const LOBE = [...RINGS, ...STUDS, 'barbell', 'plug', 'tunnel', 'cross', 'drop'];
const sides = (name, kinds) => [[`${name}L`, kinds], [`${name}R`, kinds]];

/**
 * The places that can be pierced (`L` his left, `R` his right), each with what can be worn in it, its usual one first: `captive`, a captive
 * bead ring; `hoop`, a plain ring; `horseshoe`, a circular barbell; `clicker`, a hinged ring, its lower half set with beads; `barbell`, a
 * straight one, and `curved`, a curved one, whose ends stand out of the skin; `stud`, `gem` and `spike`; and in a lobe `plug`, `tunnel`, `cross` and `drop`.
 */
export const SHONEN_PIERCINGS = Object.freeze(Object.fromEntries([
  ...sides('brow', ['barbell', 'curved', ...RINGS, 'spike']),
  ['bridge', ['barbell', 'curved', 'spike']],
  ...sides('nostril', ['hoop', 'captive', 'horseshoe', ...STUDS]),
  ['septum', ['horseshoe', 'captive', 'hoop', 'clicker', 'barbell', 'spike']],
  ['medusa', [...STUDS]],
  ...sides('monroe', [...STUDS]),
  ['labret', ['stud', 'gem', 'spike', 'captive', 'hoop', 'horseshoe', 'barbell']],
  ...sides('lip', ['captive', 'hoop', 'horseshoe', ...STUDS, 'barbell']),
  ...sides('cheek', [...STUDS]),
  ...sides('lobe', LOBE), ...sides('lobe2', LOBE.filter((k) => !['plug', 'tunnel'].includes(k))), ...sides('lobe3', [...RINGS, ...STUDS, 'barbell']),
  ...sides('helix', [...RINGS, ...STUDS, 'barbell']), ...sides('helix2', [...RINGS, ...STUDS, 'barbell']),
  ...sides('industrial', ['barbell', 'spike']),
  ...sides('tragus', [...STUDS, 'barbell']), ...sides('conch', [...STUDS, 'barbell']),
].map(([k, v]) => [k, Object.freeze(v)])));

/** Piercing `v` as it is kept, `{ type, size }`, or null for none; throws for one place `site` cannot have. `true` is the usual one there. */
export function piercingOf(site, v) {
  const kinds = Object.hasOwn(SHONEN_PIERCINGS, site) ? SHONEN_PIERCINGS[site] : null;
  if (!kinds) throw new Error(`shonen: no piercing at '${site}' (${Object.keys(SHONEN_PIERCINGS).join(', ')})`);
  if (v == null || v === false) return null;
  const { type = kinds[0], size = 1 } = typeof v === 'object' ? v : { type: v === true ? kinds[0] : v };
  if (!kinds.includes(type)) throw new Error(`shonen: no '${type}' for a pierced ${site} (${kinds.join(', ')})`);
  if (!Number.isFinite(size)) throw new Error(`shonen: the size of a piercing is a number (${size})`);
  return { type, size: Math.min(2.5, Math.max(0.5, size)) };
}

/** His ear on side `s` (1 his left), found in `body` as the closed shell it is: looked at from outside, by where (u back and out, v up, both from its middle) what is foremost there is. */
function earOf({ position: P, index: T, count }, frame, s) {
  // (Whatever holds together, by the points its triangles share, welded where they are drawn apart.)
  const at = new Map(), root = Int32Array.from({ length: count }, (_, v) => { const key = [0, 1, 2].map((q) => Math.round(P[v * 3 + q] * 1e5)).join(); if (!at.has(key)) at.set(key, v); return at.get(key); });
  const top = (v) => { while (root[v] !== v) { root[v] = root[root[v]]; v = root[v]; } return v; };
  for (let i = 0; i < T.length; i += 3) for (const j of [1, 2]) { const a = top(T[i]), b = top(T[i + j]); if (a !== b) root[a] = b; }
  const shells = new Map();
  for (let v = 0; v < count; v++) { const r = top(v); if (!shells.has(r)) shells.set(r, []); shells.get(r).push(v); }
  let mine = null, middle = null;
  for (const list of shells.values()) {
    if (list.length < 40) continue;
    const box = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (const v of list) frame.into([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]).forEach((c, q) => { box[0][q] = Math.min(box[0][q], c); box[1][q] = Math.max(box[1][q], c); });
    const c = [0, 1, 2].map((q) => (box[0][q] + box[1][q]) / 2);
    if (c[0] * s > 0.06 && c[1] > -0.08 && c[1] < 0.05 && box[1][1] - box[0][1] < 0.10 && (!mine || list.length > mine.length)) { mine = list; middle = c; }
  }
  if (!mine) return null;
  const U = unit([0.76 * s, 0, -0.65]), N = unit([0.65 * s, 0, 0.76]), V = [0, 1, 0], own = new Set(mine);
  const flat = new Map(mine.map((v) => { const q = plus(frame.into([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]), middle, -1); return [v, [dot(q, U), q[1], dot(q, N)]]; }));
  const tris = [];
  for (let i = 0; i < T.length; i += 3) if (own.has(T[i])) tris.push([flat.get(T[i]), flat.get(T[i + 1]), flat.get(T[i + 2])]);
  const place = ([u, v, d]) => plus(plus(plus(middle, U, u), V, v), N, d);
  /** How deep it is at (u, v), before (`side` 1) or behind; null past its edge. */
  const depth = (u, v, side = 1) => {
    let best = null;
    for (const [A, B, C] of tris) {
      const D = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
      if (Math.abs(D) < 1e-14) continue;
      const a = ((B[1] - C[1]) * (u - C[0]) + (C[0] - B[0]) * (v - C[1])) / D, b = ((C[1] - A[1]) * (u - C[0]) + (A[0] - C[0]) * (v - C[1])) / D, c = 1 - a - b;
      if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
      const d = a * A[2] + b * B[2] + c * C[2];
      if (best === null || d * side > best * side) best = d;
    }
    return best;
  };
  /** Its edge, `angle` degrees round from straight back (90 is up): how far from its middle. */
  const edge = (angle) => { const c = Math.cos(angle * RAD), e = Math.sin(angle * RAD); let r = 0; for (let t = 0.002; t < 0.06; t += 0.0004) if (depth(c * t, e * t) !== null) r = t; return r; };
  // (Which way its lowest point is: the lobe hangs forward of its middle.)
  const [tip] = [...flat.values()].reduce((best, [u, v]) => (v < best[1] ? [u, v] : best), [0, 0]), tipped = Math.atan2(Math.min(...[...flat.values()].map((q) => q[1])), tip) / RAD;
  return { place, depth, edge, tipped, U, N, V };
}

// Where each hole in the ear is: degrees round its edge from straight back (the lobe's, from its tip), how far in from that, and how wide a ring in it is.
const EAR = Object.freeze({
  lobe: [4, 0.0062, 0.0066], lobe2: [25, 0.0044, 0.0049], lobe3: [47, 0.0038, 0.0043], helix: [44, 0.0036, 0.0056], helix2: [20, 0.0036, 0.0054],
});
// How far under and over the brow a piercing through it comes out.
const LOW = 0.00575, HIGH = 0.00814;
const WIRE = 0.00105, BEAD = 0.0025;

/**
 * What is worn at `site`, `{ type, size }`: its parts, on bone `head`. `body` is the skin as it was modeled, `frame` the head's (face.js's
 * headFrame), `lip` the middle of the line the lips meet in, in it, and `brow` how low and how high the brow is over the outer corner of the eye. In that frame a figure's face is the fighter's size, whoever it is.
 *
 * On a body that is not one of these (hero/piercings.js), `given` says where things are: `lay(x, y)`, as faceBefore's; `ear(s)`, as earOf's; `at`, the
 * points of each place on the face; `septum`, { edge, deep }; how `fine` the jewelry is made; and `held(p)`, told the point it goes in by.
 */
export function pierce(site, { type, size }, head, body, frame, lip, brow = [0.0245, 0.0296], given = null) {
  const fine = given?.fine ?? 1, m = maker(head), k = frame.k, s = site.endsWith('R') ? -1 : 1, name = /^(.*?)[LR]$/.exec(site)?.[1] ?? site;
  const out = (path) => path.map(frame.out), own = `pierced ${site}`;
  const wire = (path, r = WIRE, options = {}) => m.tube(own, 'jewelry', 'jewelry', out(path), typeof r === 'function' ? (t) => r(t) * k : r * k, { around: 10 * fine, ...options });
  const bead = (c, r, material = 'jewelry') => m.add(own, material === 'jewelry' ? 'jewelry' : 'bead', material, ball(frame.out(c), r * k, 8 * fine, 14 * fine));
  /** A shape turned about the way `n` from `c`: how far along and out each of its rings is. */
  const turned = (c, n, rows, material = 'jewelry', around = 18 * fine, part = material) => {
    const u = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), w = cross(n, u);
    m.add(own, part, material, sheet(rows.length, around, (i, j) => { const g = (j / around) * TAU, [t, r] = rows[i]; return frame.out(plus(plus(plus(c, n, t), u, Math.cos(g) * r), w, Math.sin(g) * r)); }, true,
      (_, i, j) => { const g = (j / around) * TAU, a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)], dt = b[0] - a[0], dr = b[1] - a[1]; return plus(plus(n.map((v) => -v * dr), u, Math.cos(g) * dt), w, Math.sin(g) * dt); }));
  };
  /** A cone standing on `c`. */
  const cone = (c, n, r, long) => turned(c, n, [[-0.0006, 0], [-0.0006, r], [0.0004, r], [0.0010, r * 0.86], [long * 0.98, r * 0.07], [long, 0]]);
  const stud = (p, n) => {
    if (type === 'spike') return cone(p, n, BEAD * 0.88 * size, 0.0085 * size);
    if (type === 'gem') {
      // (A cut stone, eight-sided, in a rim.)
      turned(p, n, [[-0.0004, 0], [-0.0004, 0.0030 * size], [0.0011 * size, 0.0030 * size], [0.0013 * size, 0.0026 * size], [0.0009 * size, 0.0024 * size]]);
      turned(p, n, [[0.0008 * size, 0.0025 * size], [0.0016 * size, 0.0024 * size], [0.0023 * size, 0.0014 * size], [0.0023 * size, 0]], given ? 'stone' : 'bead', 8);
      return null;
    }
    return bead(plus(p, n, BEAD * 0.45 * size), BEAD * size);
  };
  /** A ring: `c` its middle, `o` the way out of the hole it goes through, `e` square to that in its plane; `r` how wide. */
  const ring = (c, o, e, r) => {
    const on = (g, by = r) => plus(plus(c, o, Math.cos(g) * by), e, Math.sin(g) * by), thick = WIRE * mix(1, size, 0.35);
    if (type === 'horseshoe') {
      const gap = Math.min(1.1, (BEAD * 1.55) / r) * 0.95;
      wire(Array.from({ length: 40 * fine + 1 }, (_, i) => on(mix(gap, TAU - gap, i / (40 * fine)))), thick);
      for (const g of [gap, TAU - gap]) bead(on(g), BEAD * 0.92 * mix(1, size, 0.5));
      return;
    }
    wire(Array.from({ length: 48 * fine }, (_, i) => on((i / (48 * fine)) * TAU)), thick, { loop: true });
    if (type === 'captive') bead(on(0), BEAD * 0.98 * mix(1, size, 0.5), 'bead');
    if (type === 'clicker') {
      wire(Array.from({ length: 21 }, (_, i) => on(mix(-1.15, 1.15, i / 20))), (t) => thick * (1 + 0.75 * Math.sin(Math.PI * t)));
      for (let i = -2; i <= 2; i++) bead(on(i * 0.42, r + thick * 1.1), thick * (1.35 - 0.12 * Math.abs(i)), 'bead');
    }
  };
  /** A bar in at `a` and out at `b`, going `deep` under the skin between them (or out over it), with a ball or a point on either end. */
  const bar = (a, b, deep, r = BEAD, w = WIRE) => {
    const stand = type === 'spike' ? 0.0004 : r * size + (type === 'curved' ? 0.0017 : 0.0005), ends = [a, b].map(({ p, n }) => plus(p, n, stand));
    const low = [0, 1, 2].map((q) => (a.p[q] + b.p[q]) / 2 - ((a.n[q] + b.n[q]) / 2) * deep), [A, B] = ends;
    wire(Array.from({ length: 21 }, (_, i) => { const t = i / 20; return [0, 1, 2].map((q) => (1 - t) ** 2 * A[q] + 2 * t * (1 - t) * (2 * low[q] - (A[q] + B[q]) / 2) + t * t * B[q]); }), w);
    if (type === 'spike') { const d = unit(plus(b.p, a.p, -1)); cone(ends[0], unit(plus(a.n, d, -0.9)), r * 0.9 * size, 0.0075 * size); cone(ends[1], unit(plus(b.n, d, 0.9)), r * 0.9 * size, 0.0075 * size); } else for (const c of ends) bead(c, r * size);
  };

  const spots = { lobe: 1, lobe2: 1, lobe3: 1, helix: 1, helix2: 1, industrial: 1, tragus: 1, conch: 1 };
  if (spots[name]) {
    const ear = given ? given.ear(s) : earOf(body, frame, s);
    if (!ear) return [];
    const way = (angle) => [Math.cos(angle * RAD), Math.sin(angle * RAD)], hole = (angle, inset) => { const r = Math.max(0.004, ear.edge(angle) - inset), [c, e] = way(angle); return [c * r, e * r]; };
    const faces = ([u, v], side = 1) => ({ p: ear.place([u, v, ear.depth(u, v, side) ?? 0]), n: ear.N.map((q) => q * side) });
    if (name === 'industrial') {
      // One long bar across the top of the ear, over its hollow, through both sides of the rim.
      const UPPER = hole(97, 0.0085), REAR = hole(30, 0.0040), [a, b] = [UPPER, REAR].map((h) => faces(h));
      given?.held(b.p);
      const d = unit(plus(b.p, a.p, -1)), over = Math.max(...[0.25, 0.5, 0.75].map((t) => { const q = [0, 1].map((i) => mix(UPPER[i], REAR[i], t)); return ear.depth(...q) ?? 0; })) + WIRE * 1.2;
      const lift = (p, extra) => { const now = dot(plus(p, ear.place([0, 0, 0]), -1), ear.N); return plus(plus(p, ear.N, Math.max(0, over - now)), d, extra); };
      const ends = [lift(a.p, -0.0050), lift(b.p, 0.0050)];
      wire(ends, WIRE * 1.1);
      if (type === 'spike') { cone(ends[0], d.map((v) => -v), BEAD * 0.9 * size, 0.0075 * size); cone(ends[1], d, BEAD * 0.9 * size, 0.0075 * size); } else for (const c of ends) bead(c, BEAD * 0.95 * size);
      return m.parts();
    }
    if (name === 'tragus' || name === 'conch') {
      const at = ear[name] ?? (name === 'tragus' ? hole(196, 0.0052) : [0.0012, -0.0030]), f = faces(at);
      given?.held(f.p);
      if (STUDS.includes(type)) stud(f.p, f.n);
      else bar(f, faces(at, -1), 0, BEAD * 0.85);
      return m.parts();
    }
    const [round, inset, r] = EAR[name], angle = round + (name.startsWith('lobe') ? ear.tipped : 0), [c, e] = way(name === 'lobe' ? -90 : name === 'lobe2' ? mix(angle, -90, 0.55) : name === 'lobe3' ? mix(angle, -90, 0.35) : angle), h = hole(angle, inset), front = faces(h), o = plus(ear.U.map((v) => v * c), ear.V, e);
    given?.held(front.p);
    if (type === 'barbell') bar(front, faces(h, -1), 0, BEAD * 0.9);
    else if (STUDS.includes(type)) stud(front.p, front.n);
    else if (type === 'plug' || type === 'tunnel') {
      const w = 0.0056 * size, g = hole(angle, 0.0112), flush = faces(g).p;
      // (Proud of the lobe all the way across it, so none of the lobe is before it.)
      const p = plus(flush, front.n, Math.max(0, ...Array.from({ length: 24 }, (_, i) => dot(plus(faces([g[0] + Math.cos((i / 12) * Math.PI) * w * (i % 2 ? 1 : 0.5), g[1] + Math.sin((i / 12) * Math.PI) * w * (i % 2 ? 1 : 0.5)]).p, flush, -1), front.n))));
      if (type === 'plug') { turned(p, front.n, [[-0.0010, w], [0.0012, w], [0.0018, w * 0.90], [0.0018, w * 0.80]]); turned(p, front.n, [[0.0018, w * 0.80], [0.0020, w * 0.55], [0.0022, 0]], 'bead', 24); } else {
        turned(p, front.n, [[-0.0010, w], [0.0012, w], [0.0020, w * 0.93], [0.0020, w * 0.84], [0.0006, w * 0.78]], 'jewelry', 24);
        turned(p, front.n, [[0.0007, w * 0.80], [0.0007, 0]], 'ink', 24, 'hollow');
      }
    } else {
      const wide = r * (RINGS.includes(type) ? size : 0.80), middle = plus(given ? [0, 1, 2].map((i) => (front.p[i] + faces(h, -1).p[i]) / 2) : ear.place([h[0], h[1], 0]), o, wide), low = plus(middle, o, wide);
      ring(middle, o, ear.N, wide);
      if (type === 'cross' || type === 'drop') {
        // Hung from the ring, straight down.
        const at = (t, x = 0) => plus(plus(low, [0, -1, 0], t * size), ear.U, x * size);
        wire([at(-0.0004), at(0.0030)], WIRE * 0.8);
        if (type === 'cross') { wire([at(0.0026), at(0.0190)], WIRE * 1.35 * size, { around: 6 }); wire([at(0.0078, -0.0048), at(0.0078, 0.0048)], WIRE * 1.35 * size, { around: 6 }); } else turned(at(0.0028), [0, -1, 0], [[0, 0], [0.0006, 0.0012], [0.0040, 0.0021], [0.0060, 0.0019], [0.0170, 0.0002], [0.0172, 0]].map(([t, w]) => [t * size, w * size]), 'bead');
      }
    }
    return m.parts();
  }

  // On the face: in by one point of it and out by another.
  const lay = given?.lay ?? faceBefore(body, frame, [-0.09, -0.13, 0.09, 0.06]), y = lip[1];
  const [p, q] = (given ? given.at[name].map(([a, b]) => [a * s, b]) : {
    brow: [[0.0622 * s, brow[0] - LOW], [0.0580 * s, brow[1] + HIGH]], bridge: [[-0.0088, 0.0015], [0.0088, 0.0015]], nostril: [[0.0104 * s, -0.0424], [0.0094 * s, -0.0500]],
    septum: [[0, -0.0440]], medusa: [[0, mix(-0.050, y, 0.52)]], monroe: [[0.0165 * s, mix(-0.050, y, 0.42)]],
    labret: [[0, y - 0.0125], [0, y - 0.0004]], lip: [[0.0138 * s, y - 0.0112], [0.0138 * s, y - 0.0004]], cheek: [[0.0370 * s, -0.0640]],
  }[name]).map(([a, b]) => lay(a, b));
  given?.held(p.p);
  if (name === 'septum') {
    // It goes through the wall between the nostrils, up inside the nose, and comes out of each: of a ring only what hangs below them shows,
    // the rest of it under the skin. (`edge` is where that is: how high the underside of the nose is half way in from its tip to the lip.)
    const under = (h) => lay(0.0046, h).p[2], scan = () => {
      const tip = Math.max(...[-0.036, -0.038, -0.040, -0.042, -0.044].map(under)), foot = under(-0.0530);
      let low = -0.0400;
      while (low > -0.0520 && under(low) > mix(foot, tip, 0.42)) low -= 0.0002;
      return { edge: low, deep: under(low) - WIRE * 0.8 };
    };
    const { edge, deep } = given?.septum ?? scan(), hung = unit([0, -1, 0.24]), r = 0.0056 * size;
    if (type === 'barbell' || type === 'spike') {
      const ends = [-1, 1].map((d) => [d * 0.0070 * mix(1, size, 0.4), edge + 0.0002, deep]);
      wire(ends, WIRE * 1.1);
      ends.forEach((c, i) => (type === 'spike' ? cone(c, [i ? 1 : -1, 0, 0], BEAD * 0.85 * size, 0.0085 * size) : bead(c, BEAD * 0.9 * size)));
    } else ring(plus([0, edge + 0.0052, deep - 0.0052 * 0.24], hung, r), hung, [1, 0, 0], r);
  } else if (STUDS.includes(type) && !(type === 'spike' && (name === 'brow' || name === 'bridge'))) stud(p.p, p.n);
  else if (RINGS.includes(type)) {
    const n = unit(plus(p.n, q.n)), e = plus(q.p, p.p, -1), across = unit(plus(e, n, -dot(e, n))), half = Math.hypot(...e) / 2, r = Math.max(half * 1.08, { brow: 0.0088, nostril: 0.0050 }[name] ?? 0.0064) * size;
    ring(plus([0, 1, 2].map((i) => (p.p[i] + q.p[i]) / 2), n, Math.sqrt(Math.max(0, r * r - half * half)) * 0.55), n, across, r);
  } else bar(p, q, type === 'curved' ? 0.0052 : 0.0028);
  // What is in the lower lip goes down with it when he speaks.
  const speaks = name === 'lip' || name === 'labret';
  return m.parts().map((part) => {
    if (!speaks) return part;
    const delta = new Float32Array(part.position.length);
    for (let v = 1; v < delta.length; v += 3) delta[v] = -0.006 * k;
    return { ...part, shape: 'speak', delta };
  });
}
