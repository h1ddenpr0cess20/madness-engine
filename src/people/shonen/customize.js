/**
 * What can be changed of a shonen figure (shonen.js) without modeling another: the colors, the proportions, the pieces
 * worn over the gi, and the presets of each. Here are the tables and the arithmetic; createShonen puts them on.
 */

/**
 * The surfaces told apart from the one they were modeled in, by part, so each can be colored alone: the brows (from the
 * ink), his right eye (from the left), the boots (from the base layer) and the hairpins (from the crest's ring). `baseSurface` gives the one each is drawn as.
 */
const BASE = Object.freeze({ brow: 'ink', eyeR: 'eye', boots: 'midnight', pins: 'ivory' });
export const baseSurface = (key) => BASE[key] ?? key;
export function surfaceOf({ name, material }) {
  if (/^brow/.test(name)) return 'brow';
  if (/^eyeR/.test(name)) return 'eyeR';
  if (name === 'pins') return 'pins';
  return name === 'boot shafts' || name === 'slippers' ? 'boots' : material;
}

/** The colors that can be set (`setLook`), each with the surface it colors. */
export const COLORS = Object.freeze({
  skin: 'skin', hair: 'hair', iris: 'eye', gi: 'gi', pants: 'pants', belt: 'belt', gold: 'gold', emblem: 'emblem', wraps: 'wraps', midnight: 'midnight',
  highlights: 'glint', roots: 'roots', brows: 'brow', irisR: 'eyeR', boots: 'boots', piping: 'edge', seams: 'selvedge', ring: 'ivory', pins: 'pins', soles: 'rubber', line: 'line',
  cap: 'cap', capStripes: 'stripe', capMesh: 'mesh', patch: 'patch', lettering: 'letters', frames: 'frames', flecks: 'flecks', vest: 'vest', cord: 'lanyard', steel: 'steel', filter: 'filter', paper: 'paper',
  jewelry: 'jewelry', beads: 'bead', tattoo: 'tattoo', tattooColor: 'tattooColor',
});

/**
 * The colors that follow another until they are set themselves: `from`, and how each is made of it (`mul` times it,
 * then `mix` of the way to `to`; linear).
 */
export const LINKS = Object.freeze({
  roots: { from: 'hair', mul: [0.5, 0.5, 0.5] },
  highlights: { from: 'hair', to: [0.39, 0.6, 1], mix: 0.21 },
  irisR: { from: 'iris' },
  seams: { from: 'gi', mul: [0.56, 0.36, 0.45] },
  boots: { from: 'midnight' },
  piping: { from: 'midnight', to: [0.23, 0.42, 0.95], mix: 0.16 },
  flecks: { from: 'frames', mul: [0.16, 0.10, 0.10] },
  beads: { from: 'jewelry' },
});

export function linked(link, color) {
  const { mul = [1, 1, 1], to = color, mix = 0 } = link;
  return color.map((v, i) => { const m = v * mul[i]; return m + (to[i] - m) * mix; });
}

/**
 * The shadow of a surface dyed `color` whose own shadow is `shade`: black cloth and hair have shadows nearly black,
 * which on a pale dye would be holes, so the paler the dye the softer its shadow.
 */
export function shadeFor(color, shade) {
  const pale = Math.min(1, 4 * (0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2]));
  return shade.map((v, i) => v + (Math.max(v, [0.64, 0.5, 0.6][i]) - v) * pale);
}

/**
 * The proportions (`setShape`), each a share of the figure's own: [least, most]. `height` is all of the figure;
 * `neck` how long the neck is; `shoulders` how far apart the arms are set; `chest`, `waist`, `hips`, `arms` and `legs` how thick each is (what is
 * worn on it too); `legLength` how long the legs are; `head`, `hands` and `hair` how big.
 */
export const SHONEN_SHAPE = Object.freeze(Object.fromEntries(Object.entries({
  height: [0.8, 1.2], head: [0.85, 1.3], neck: [0.8, 1.25], shoulders: [0.85, 1.2], chest: [0.88, 1.2], waist: [0.85, 1.2], hips: [0.88, 1.18],
  arms: [0.8, 1.35], legs: [0.85, 1.25], legLength: [0.88, 1.12], hands: [0.85, 1.25], hair: [0.85, 1.35],
}).map(([k, v]) => [k, Object.freeze(v)])));

/** Whole builds, for `setShape`. */
export const SHONEN_BUILDS = Object.freeze({
  own: {},
  lean: { shoulders: 0.95, chest: 0.93, waist: 0.9, hips: 0.94, arms: 0.87, legs: 0.9, legLength: 1.04 },
  athletic: { shoulders: 1.06, chest: 1.05, waist: 0.97, arms: 1.12, legs: 1.05 },
  powerhouse: { height: 1.08, head: 0.95, shoulders: 1.18, chest: 1.17, waist: 1.08, hips: 1.06, arms: 1.32, legs: 1.18, hands: 1.12 },
  tall: { height: 1.1, head: 0.93, legLength: 1.08 },
  young: { height: 0.84, head: 1.16, shoulders: 0.92, chest: 0.95, legLength: 0.93, hands: 1.05 },
});

/** The pieces that can be left off (`setWear`), each with its parts. (Only what has
 * something modeled under it: not the sash, which the gi's collar and the trousers end beneath.) */
export const PIECES = Object.freeze({
  crest: ['solar ring emblem', 'solar ring ivory', 'solar rays'],
  shoulders: ['shoulder rolls', 'arm welts'],
  seams: ['lapel seam', 'collar seam', 'collar edge seam', 'waist folds', 'arm welts'],
  wristbands: ['wrapL', 'wrapR', 'wrist binding'],
  tails: ['belt tails', 'tails gold', 'tails edge'],
  stripes: ['track stripes'],
  jeanSeams: ['jean seams'],
  clothFolds: ['cloth folds'],
  laces: ['laces'],
  bootTrim: ['boot cuff gold', 'boot cuff edge', 'boot braid', 'heel stripe'],
  highlights: ['hair glints'],
  hairTie: ['hair tie'],
  pins: ['pins'],
  stitches: ['stitches'],
  cheekLines: ['cheek hatching'],
});

/** The parts that are a hairstyle: what is put on in place of a figure's own (`setLook({ hairstyle })`). */
export const HAIR_PARTS = new Set(['hair cap', 'roots', 'hair', 'hair glints', 'hair tie', 'pins']);

/** Sets of colors that go together, for `setLook` (`own` puts every color of the clothes back to the figure's). */
const outfit = (gi, pants, belt, gold, emblem, wraps, midnight) => Object.freeze({ gi, pants, belt, gold, emblem, wraps, midnight, boots: null, piping: null, seams: null });
export const SHONEN_OUTFITS = Object.freeze({
  own: outfit(null, null, null, null, null, null, null),
  crimson: outfit('#a51c26', '#23212b', '#17161d', '#e2b24a', '#f3e3c2', '#17161d', '#2c2a36'),
  frost: outfit('#dfe9f2', '#dfe9f2', '#3f7fc4', '#b9c7d6', '#28508a', '#3f7fc4', '#27436e'),
  jade: outfit('#1f8a63', '#f0e9d6', '#20302b', '#d8b45c', '#f0e9d6', '#20302b', '#1b3b34'),
  violet: outfit('#6a3fb0', '#2c2348', '#efc04a', '#efc04a', '#efe6ff', '#2c2348', '#3a2d63'),
  shadow: outfit('#22242c', '#22242c', '#a3202c', '#8b94a3', '#a3202c', '#a3202c', '#15161b'),
  ivory: outfit('#f4ead4', '#f4ead4', '#1d1c22', '#c79a3e', '#1d1c22', '#f4ead4', '#6d5a48'),
});

/** How a surface can be filled in manga (`setTones`): solid black, a dark or a light screen, or paper white. */
export const SHONEN_TONES = Object.freeze(['black', 'dark', 'tone', 'white']);

// The necks were modeled too short, the chin at the collar, and as thick as a post: how much longer and slimmer each is
// worn, and how far it leans forward up its length, as a neck does. (Put on with the proportions, so every figure's skin, hair and joints go with it.)
const NECK = Object.freeze({ long: 1.36, thick: 0.9, lean: 0.15 });
const HEAD = 'head', HAND = /^hand([LR])$/;

/**
 * Where `shape` puts each bone and the skin on it: `bones` ([name, parent, pivot], parents first) to an affine for each,
 * { at, to, S } taking p to to + S·(p − at). A bone is made thicker square to its length, or longer along
 * it, about its joint, wherever its parent has carried that; the head and the hands grow whole, with all that is on them.
 * The feet stay on the ground.
 */
export function warpOf(bones, shape) {
  const { height: h, head, neck, shoulders, chest, waist, hips, arms, legs, legLength, hands } = shape;
  const index = new Map(bones.map(([n], i) => [n, i])), out = [];
  const at = (n) => bones[index.get(n)][2];
  const round = (x, y = 1, z = x) => [x, 0, 0, 0, y, 0, 0, 0, z];
  const along = (from, to, long, thick) => {
    const a = at(from), b = at(to), d = [0, 1, 2].map((i) => b[i] - a[i]), l = Math.hypot(...d);
    return [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => (r === c ? thick : 0) + ((long - thick) * d[r] * d[c]) / (l * l)));
  };
  // (Less at the forearm and shin than above, so wrists and ankles still meet the hands and feet.)
  const less = (v) => 1 + (v - 1) * 0.7;
  for (const [name, parent, pivot] of bones) {
    const p = parent === null ? null : out[index.get(parent)], S = name.slice(-1);
    const to = p ? put(p, pivot) : pivot.slice();
    // What is on the head or a hand goes as it does.
    if (p && (p.whole || name === HEAD || HAND.test(name))) {
      out.push(p.whole ? p : { at: pivot, to, S: name === HEAD ? round(head, head) : round(hands, hands), whole: true });
      continue;
    }
    const M = name === 'hips' ? round(hips) : name === 'spine' ? round(waist) : name === 'chest' ? round(chest)
      : name === 'neck' ? along('neck', HEAD, NECK.long * neck, NECK.thick).map((v, i) => (i === 7 ? v + NECK.lean : v)) : /^clavicle/.test(name) ? round(shoulders, 1, 1)
        : /^arm/.test(name) ? along(name, `fore${S}`, 1, arms) : /^fore/.test(name) ? along(name, `hand${S}`, 1, less(arms))
          : /^thigh/.test(name) ? along(name, `shin${S}`, legLength, legs) : /^shin/.test(name) ? along(name, `foot${S}`, legLength, less(legs))
            : round(1);
    out.push({ at: pivot, to, S: M });
  }
  const foot = index.get('footL'), up = bones[foot][2][1] - out[foot].to[1];
  return out.map((w) => ({ at: w.at, to: [w.to[0] * h, (w.to[1] + up) * h, w.to[2] * h], S: w.S.map((v) => v * h) }));
}

/** The point `p` as affine `w` puts it. */
export function put({ at, to, S }, p) {
  const x = p[0] - at[0], y = p[1] - at[1], z = p[2] - at[2];
  return [to[0] + S[0] * x + S[1] * y + S[2] * z, to[1] + S[3] * x + S[4] * y + S[5] * z, to[2] + S[6] * x + S[7] * y + S[8] * z];
}

function inverse(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C);
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v * k);
}

/**
 * A part's rest data (`rest`: its positions and normals as modeled) taken to `data`'s, each vertex by its bones'
 * affines (`warp`) as they weigh on it. `first`, if given, moves each point before that (the hair's fullness, the bend
 * of the face), by how much of the vertex is the head's (`share`; 1 if not said).
 */
export function warpPart(rest, data, warp, first = null, share = null) {
  const { position: P, normal: N } = rest, { skinIndex: I, skinWeight: W, position: Q, normal: O } = data;
  // (A normal goes by the inverse, transposed.)
  const inv = warp.map((w) => { const T = inverse(w.S); return [T[0], T[3], T[6], T[1], T[4], T[7], T[2], T[5], T[8]]; });
  for (let v = 0; v < data.count; v++) {
    let p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
    let nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2];
    const some = share ? share[v] : 1;
    if (first && some > 0) {
      const o = p, step = 4e-4;
      p = first(o, some);
      // The normal turned as the surface is: by the inverse, transposed, of how the move stretches things here.
      const J = [0, 1, 2].map((a) => { const e = o.slice(); e[a] += step; const f = first(e, some); return f.map((q, i) => (q - p[i]) / step); });
      const T = inverse([...J[0], ...J[1], ...J[2]]);
      const n = [T[0] * nx + T[1] * ny + T[2] * nz, T[3] * nx + T[4] * ny + T[5] * nz, T[6] * nx + T[7] * ny + T[8] * nz];
      if (Number.isFinite(n[0] + n[1] + n[2])) [nx, ny, nz] = n;
    }
    let x = 0, y = 0, z = 0, a = 0, b = 0, c = 0, sum = 0;
    for (let k = 0; k < 4; k++) {
      const w = W[v * 4 + k];
      if (!w) continue;
      const q = put(warp[I[v * 4 + k]], p), T = inv[I[v * 4 + k]];
      sum += w;
      x += w * q[0]; y += w * q[1]; z += w * q[2];
      a += w * (T[0] * nx + T[1] * ny + T[2] * nz); b += w * (T[3] * nx + T[4] * ny + T[5] * nz); c += w * (T[6] * nx + T[7] * ny + T[8] * nz);
    }
    const l = Math.hypot(a, b, c) || 1;
    Q[v * 3] = x / sum; Q[v * 3 + 1] = y / sum; Q[v * 3 + 2] = z / sum;
    O[v * 3] = a / l; O[v * 3 + 1] = b / l; O[v * 3 + 2] = c / l;
  }
}

/** The box round rest data's points: [lowest corner, highest]. */
export function boxOf({ position: P }) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); }
  return [lo, hi];
}

/** Moves rest data out of box `a` into box `b` (one head's hair to another's, by the caps under each). */
export function fitTo(data, [alo, ahi], [blo, bhi]) {
  const k = [0, 1, 2].map((i) => (bhi[i] - blo[i]) / (ahi[i] - alo[i]));
  const { position: P, normal: N } = data;
  for (let v = 0; v < P.length; v += 3) {
    for (let i = 0; i < 3; i++) { P[v + i] = blo[i] + (P[v + i] - alo[i]) * k[i]; N[v + i] /= k[i]; }
    const l = Math.hypot(N[v], N[v + 1], N[v + 2]) || 1;
    N[v] /= l; N[v + 1] /= l; N[v + 2] /= l;
  }
}

/**
 * Hair `full` times as full as it is (1), over a cap in box `cap`: what lies on the head stays there, and a lock is
 * drawn out from it, or in, the more the further it stands off.
 */
export function fuller([lo, hi], full) {
  if (full === 1) return null;
  const c = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2), r = [0, 1, 2].map((i) => (hi[i] - lo[i]) / 2);
  return (p) => {
    const d = p.map((v, i) => v - c[i]), out = Math.hypot(d[0] / r[0], d[1] / r[1], d[2] / r[2]);
    const t = Math.min(1, Math.max(0, (out - 1) / 0.5)), k = 1 + (full - 1) * t * t * (3 - 2 * t);
    return d.map((v, i) => c[i] + v * k);
  };
}

/**
 * The skin of the hands (`rest`, its triangles `index`) runs up each forearm to an open edge inside the arm's end, but
 * for a notch in it at the back, which the wristbands cover: the notch's points are drawn up level with the rest of
 * their edge, along the forearm (from `elbow` to `wrist`, the left's; the right's mirrored), for when they are off.
 */
export function mendCuffs(rest, index, elbow, wrist) {
  const { position: P } = rest, ids = new Map(), of = new Uint32Array(P.length / 3), edges = new Map();
  for (let v = 0; v < of.length; v++) {
    const key = `${P[v * 3]},${P[v * 3 + 1]},${P[v * 3 + 2]}`;
    if (!ids.has(key)) ids.set(key, v);
    of[v] = ids.get(key);
  }
  for (let i = 0; i < index.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = of[index[i + j]], b = of[index[i + ((j + 1) % 3)]], key = a < b ? a * of.length + b : b * of.length + a;
      if (a !== b) edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  const open = new Set();
  for (const [key, n] of edges) if (n === 1) { open.add(Math.floor(key / of.length)); open.add(key % of.length); }
  const d = wrist.map((v, i) => v - elbow[i]), l = Math.hypot(...d);
  for (const m of [1, -1]) {
    const axis = [(m * d[0]) / l, d[1] / l, d[2] / l], edge = [...open].filter((v) => P[v * 3] * m > 0);
    const down = (v) => P[v * 3] * axis[0] + P[v * 3 + 1] * axis[1] + P[v * 3 + 2] * axis[2];
    const at = new Map(edge.map((v) => [v, down(v)])), level = [...at.values()].sort((a, b) => a - b)[edge.length >> 1];
    const low = new Set(edge.filter((v) => at.get(v) > level + 0.02));
    for (let v = 0; v < of.length; v++) {
      if (!low.has(of[v])) continue;
      const by = level - at.get(of[v]);
      for (let j = 0; j < 3; j++) P[v * 3 + j] += axis[j] * by;
    }
  }
}
