import { noise } from '../../models/sdf.js';
import { emblem, EMBLEM_NAMES, lettering } from './art.js';
import { band, blown, both, clamp, cut, even, flip, grid, join, K, lining, melt, nets, shade, smooth, split, swell, tube } from './cloth.js';

/**
 * An American football player's gear, piece by piece. Every builder takes the player's measured body (`body`, see
 * measure()) and his gear choices, and returns what it is made of: [{ name, piece, color, finish, bone, uv, art }, ...],
 * where `color` is one of the design's colors, `finish` one of FINISHES (outfit.js) and `art(colors)` paints a decal.
 *
 * All of it is at rest, in meters, in the player's own frame: he stands facing +z, his left toward +x.
 */

/** What can be chosen of the gear, its default first. */
export const GEAR = Object.freeze({
  Helmet: ['Gloss', 'Matte', 'Metallic', 'Chrome', 'None'],
  Facemask: ['Skill', 'Lineman', 'Classic', 'Kicker', 'None'],
  Visor: ['None', 'Clear', 'Smoke', 'Gold', 'Ice'],
  Chinstrap: ['On', 'None'],
  'Helmet stripe': ['Single', 'Triple', 'Wide', 'None'],
  Decal: ['Bolt', 'Star', 'Wing', 'Claws', 'Number', 'None'],
  Jersey: ['Game', 'Practice', 'None'],
  Pads: ['Standard', 'Skill', 'Lineman', 'None'],
  'Jersey stripes': ['Sleeve', 'Shoulder', 'Side', 'None'],
  Sleeves: ['Bare', 'Both', 'Left', 'Right'],
  Elbows: ['None', 'Pads', 'Bands'],
  Wrists: ['Bands', 'Playbook', 'None'],
  Gloves: ['Full', 'Fingerless', 'None'],
  Pants: ['Side stripe', 'Triple stripe', 'Wide panel', 'Plain'],
  Towel: ['Front', 'Back', 'None'],
  Socks: ['Striped', 'Plain', 'Two-tone'],
  Cleats: ['Mid', 'Low', 'High'],
  'Eye black': ['Strips', 'Smears', 'None'],
});

/** The colors of the gear, and what each is on. */
export const GEAR_COLORS = Object.freeze({
  Jersey: 'the jersey', Numbers: 'the numbers and the name', Trim: 'the stripes, the numbers\' edge, the towel\'s hem, the glove cuffs',
  Pants: 'the pants', Stripe: 'the stripe on them', Belt: 'the belt',
  Helmet: 'the shell', Facemask: 'the bars', Decal: 'the emblem and the helmet\'s stripe',
  Undershirt: 'what is under the pads', Sleeves: 'compression sleeves', Gloves: 'the gloves and wristbands', Grip: 'the gloves\' palms',
  Socks: 'the socks', Cleats: 'the cleats', Soles: 'their soles and laces', Pads: 'the shoulder pads, when they show',
});

const SIDES = [1, -1];
const range = (n, a, b) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const mix = (a, b, t) => a + (b - a) * t;
const lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const sub = (a, b) => a.map((v, i) => v - b[i]);
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** How far (x, y, z) is down the arm of its side from the shoulder's joint, along the upper arm, then the forearm. */
export function armAlong({ joints: J }, x, y, z) {
  const p = [Math.abs(x), y, z], up = sub(J.fore, J.arm), L = Math.hypot(...up);
  const u = dot(sub(p, J.arm), up) / L;
  if (u <= L) return u;
  const low = sub(J.hand, J.fore);
  return L + Math.max(0, dot(sub(p, J.fore), low) / Math.hypot(...low));
}

/** How much of point `i` of `p` hangs on the bones in `set`. */
function shareOf(body, p, i, set) {
  let s = 0;
  for (let a = 0; a < K; a++) {
    const v = p.src[K * i + a], w = p.share[K * i + a];
    if (w) for (let b = 0; b < 4; b++) if (set.has(body.skinIndex[4 * v + b])) s += w * body.skinWeight[4 * v + b];
  }
  return s;
}

/** How far up the neck, which leans forward, from its joint. */
const neckUp = ({ joints: J }, y, z) => y + 0.15 * (z - J.neck[2]) - J.neck[1];

/** The body's measures the gear is made to: its joints (left side), its torso's sections, its head. */
export function measure(body) {
  const { skeleton, suit, face } = body;
  const at = (name) => [...skeleton.pivots[skeleton.index.get(name)]];
  const J = Object.fromEntries(['hips', 'spine', 'chest', 'neck', 'head'].map((n) => [n, at(n)]));
  for (const n of ['eye', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toes']) J[n] = at(`${n}L`);
  body.joints = J;
  body.size = J.arm[1] / 1.524;
  const bones = (test) => new Set(skeleton.names.flatMap((n, i) => (test.test(n) ? [i] : [])));
  body.sets = { arm: bones(/^(arm|fore|hand|thumb|index|middle|ring|pinky)/), tips: bones(/^(index|middle|ring|pinky)[23]|^thumb3/) };
  body.upper = Math.hypot(...sub(J.fore, J.arm));
  body.reach = body.upper + Math.hypot(...sub(J.hand, J.fore));

  // The torso, from the waist to the neck, without the arms.
  const lo = J.hips[1] - 0.02, hi = J.neck[1] - 0.03, rows = 26;
  const rings = Array.from({ length: rows + 1 }, () => ({ w: 0, front: -1, back: 1 }));
  for (let i = 0; i < suit.pos.length / 3; i++) {
    const [x, y, z] = suit.pos.slice(3 * i, 3 * i + 3), r = Math.round((y - lo) / (hi - lo) * rows);
    if (r < 0 || r > rows || shareOf(body, suit, i, body.sets.arm) > 0.25) continue;
    const ring = rings[r];
    ring.w = Math.max(ring.w, Math.abs(x));
    ring.front = Math.max(ring.front, z);
    ring.back = Math.min(ring.back, z);
  }
  // (Evened out, so the cloth over it hangs smooth, and read as one curve through them.)
  for (let k = 0; k < 4; k++) {
    const was = rings.map((r) => ({ ...r }));
    for (let r = 1; r < rows; r++) for (const q of ['w', 'front', 'back']) rings[r][q] = (was[r - 1][q] + was[r][q] * 2 + was[r + 1][q]) / 4;
  }
  body.torso = (y) => {
    const f = clamp((y - lo) / (hi - lo), 0, 1) * rows, r = Math.min(rows - 1, Math.floor(f)), t = f - r, v = 1 - t;
    const by = [v ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (3 * v ** 3 - 6 * v * v + 4) / 6, t ** 3 / 6];
    const out = { w: 0, front: 0, back: 0 };
    for (let k = 0; k < 4; k++) {
      const ring = rings[clamp(r - 1 + k, 0, rows)];
      out.w += by[k] * ring.w; out.front += by[k] * ring.front; out.back += by[k] * ring.back;
    }
    return out;
  };

  /** How high the shoulder's slope is, `x` out from the middle. */
  body.traps = (x) => {
    let top = 0;
    for (let i = 0; i < suit.pos.length; i += 3) if (Math.abs(suit.pos[i] - x) < 0.01) top = Math.max(top, suit.pos[i + 1]);
    return top;
  };

  /** How far back the spine is at `y`. */
  body.spine = (y) => {
    let back = 0;
    for (let i = 0; i < suit.pos.length; i += 3) if (Math.abs(suit.pos[i]) < 0.02 && Math.abs(suit.pos[i + 1] - y) < 0.015) back = Math.min(back, suit.pos[i + 2]);
    return back;
  };

  // The ankle, where the suit stops and a shoe takes over.
  let foot = Infinity;
  for (let i = 1; i < suit.pos.length; i += 3) foot = Math.min(foot, suit.pos[i]);
  foot += 0.014 * body.size;
  const box = [9, 9, -9, -9];
  for (let i = 0; i < suit.pos.length; i += 3) {
    const x = suit.pos[i], z = suit.pos[i + 2];
    if (x > 0 && Math.abs(suit.pos[i + 1] - foot) < 0.008) box.splice(0, 4, Math.min(box[0], x), Math.min(box[1], z), Math.max(box[2], x), Math.max(box[3], z));
  }
  body.ankle = { x: (box[0] + box[2]) / 2, y: foot, z: (box[1] + box[3]) / 2, rx: (box[2] - box[0]) / 2, rz: (box[3] - box[1]) / 2 };

  // Where the neck's skin meets the suit's, and how far down the arm its skin starts: raggedly, so each is covered.
  const seam = [Infinity, -Infinity];
  for (let i = 0; i < face.pos.length; i += 3) seam[0] = Math.min(seam[0], neckUp(body, face.pos[i + 1], face.pos[i + 2]));
  for (let i = 0; i < suit.pos.length; i += 3) seam[1] = Math.max(seam[1], neckUp(body, suit.pos[i + 1], suit.pos[i + 2]));
  body.seam = seam;
  body.bare = Infinity;
  for (let i = 0; i < body.arms.pos.length; i += 3) body.bare = Math.min(body.bare, armAlong(body, body.arms.pos[i], body.arms.pos[i + 1], body.arms.pos[i + 2]));

  const head = { top: -1, front: -1, back: 1, wide: 0, nose: -1, chin: [0, 0, 0] }, eye = J.eye[1];
  let chin = Infinity;
  for (let i = 0; i < face.pos.length; i += 3) {
    const [x, y, z] = [face.pos[i], face.pos[i + 1], face.pos[i + 2]];
    head.top = Math.max(head.top, y);
    if (y > eye + 0.02) {
      head.front = Math.max(head.front, z);
      head.back = Math.min(head.back, z);
      head.wide = Math.max(head.wide, Math.abs(x));
    }
    head.nose = Math.max(head.nose, z);
    // The chin: the lowest and most forward of the middle of the face.
    const low = y - 0.9 * z;
    if (Math.abs(x) < 0.008 && y < eye - 0.08 && low < chin && z > J.head[2] + 0.05) { chin = low; head.chin = [0, y, z]; }
  }
  body.head = head;
  return body;
}

// ———————————————————————————————————————————————— the helmet

/** How far inside a round-cornered outline (points in order) a point is. */
function within(outline, u, v) {
  let d = Infinity, inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[j], [bx, by] = outline[i], ex = bx - ax, ey = by - ay;
    const t = clamp(((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey), 0, 1);
    d = Math.min(d, Math.hypot(u - ax - ex * t, v - ay - ey * t));
    if (ay > v !== by > v && u < ex * (v - ay) / ey + ax) inside = !inside;
  }
  return inside ? d : -d;
}
/** An outline's corners rounded off. */
function rounded(points, times = 3) {
  for (let k = 0; k < times; k++) {
    points = points.flatMap((p, i) => { const q = points[(i + 1) % points.length]; return [lerp(p, q, 0.25), lerp(p, q, 0.75)]; });
  }
  return points;
}

/**
 * The helmet's frame, fitted to the head: `hull` is the shell before it is cut open. Places on it are given as a real
 * helmet's would be, from the side: `u` ahead of its middle, `v` up from the eyes, in meters on a head of average size.
 */
function helmetOf(body) {
  const { head, joints: J } = body, eye = J.eye[1];
  // The head's size over an average one: front to back, above the eyes and below them.
  const k = (head.front - head.back) / 0.218, up = (head.top - eye) / 0.11, low = (eye - head.chin[1]) / 0.122;
  const c = [0, eye + 0.008, (head.front + head.back) / 2 - 0.004], a = head.wide + 0.041, b = (head.front - head.back) / 2 + 0.031, top = head.top + 0.027 - c[1];
  const height = (v) => eye + v * (v > 0 ? up : low);
  const place = (x, y, z) => [(z - c[2]) / k, (y - eye) / (y > eye ? up : low)];
  /** Below nothing inside the hull: a full dome, widest behind the ears, its sides drawn in toward the jaw and its back under the skull. */
  const field = (x, y, z) => {
    const dy = y - c[1], dz = z - c[2], under = smooth(0, -0.11, dy);
    const w = a * (1 - 0.09 * under) * (1 - 0.05 * smooth(0, b, dz)), d = dz > 0 ? b : b * (1 - 0.13 * smooth(0.02, -0.09, dy));
    const flat = (Math.abs(x / w) ** 2.25 + Math.abs(dz / d) ** 2.25) ** (2.3 / 2.25);
    return flat + (dy > 0 ? (dy / top) ** 2.3 : (-dy / 0.27) ** 2.3) - 1;
  };
  /** How far out along the direction `d` from `o` the hull is. */
  const reach = (o, d) => {
    let lo = 0, hi = 0.4;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (field(o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m) < 0) lo = m; else hi = m; }
    return lo;
  };
  const normal = (p) => unit([0, 1, 2].map((i) => { const q = p.slice(), r = p.slice(); q[i] += 1e-4; r[i] -= 1e-4; return field(...q) - field(...r); }));
  /** (x, y, z) moved out, level, until it clears the hull by `gap`. */
  const clear = (p, gap) => {
    const o = [0, p[1], c[2]], d = sub(p, o), l = Math.hypot(...d), way = unit(d), r = reach(o, way) + gap;
    return l < r ? add(o, way, r) : p;
  };
  /** The point of the hull's left side at (u, v). */
  const side = (u, v) => { const o = [0, height(v), c[2] + u * k]; return add(o, [1, 0, 0], reach(o, [1, 0, 0])); };
  /** The bars' curve: `th` round from straight ahead toward the left at `v`, `out` of it. It stands off the mouth, and comes in to the brow and the chin. */
  const nose = head.nose - c[2];
  const round = (th, v, out = 0) => {
    const y = height(v), q = 0.88, sn = Math.sin(th), cs = Math.max(0, Math.cos(th)), z0 = 0.02 * k;
    const front = v > -0.05 ? mix(nose + 0.036, nose + 0.012, smooth(-0.05, 0.06, v)) : mix(nose + 0.036, nose + 0.022, smooth(-0.07, -0.125, v));
    return clear([(a + 0.004 + out) * Math.sign(sn) * Math.abs(sn) ** q, y, c[2] + z0 + (front + out - z0) * cs ** q], 0.008 + out);
  };
  return { c, a, b, k, eye, height, place, field, reach, normal, clear, side, round };
}

/** Half as wide as the raised panel down the middle of the crown is at `u`. */
const panel = (u) => mix(0.035, 0.044, smooth(-0.09, 0.08, u));
/** How far from the nearest vent, either side of that panel. */
const vent = (x, u) => Math.min(...[[0.016, 0.06], [-0.058, -0.014]].map(([from, to]) => { const n = clamp(u, from, to); return Math.hypot((Math.abs(x) - panel(n) - 0.013) * 1.25, u - n); }));

/** From the side: the brow, back to the temple, down in front of the ear, out along the jaw, back under it to the nape. */
const FACE_OPENING = rounded([
  [0.4, 0.044], [0.1, 0.043], [0.07, 0.038], [0.045, 0.022], [0.034, -0.006], [0.037, -0.034], [0.052, -0.05], [0.08, -0.058], [0.102, -0.07],
  [0.104, -0.096], [0.08, -0.115], [0.036, -0.117], [-0.012, -0.104], [-0.05, -0.084], [-0.09, -0.076], [-0.4, -0.076], [-0.4, 0.5], [0.4, 0.5],
], 2);

/** The shell, before what is chosen of it. */
function shellOf(body) {
  if (body.shell) return body.shell;
  const H = helmetOf(body), { c, a, place } = H;
  const hull = (n) => blown(n, (d) => add(c, d, H.reach(c, d)));
  // What is raised of it and sunk: the panel over the crown, the hollows its vents are in, a fold that sweeps back over the ear.
  const whole = shade(swell(hull(60), (x, y, z) => {
    const [u, v] = place(x, y, z), w = panel(u), above = smooth(0.082, 0.1, v), over = u > 0 ? above : smooth(-0.01, 0.03, v);
    const crown = smooth(w + 0.005, w - 0.003, Math.abs(x)) * over, hollow = smooth(0.016, 0.006, vent(x, u)) * above;
    const fold = smooth(0.005, -0.004, v - 0.02 + 7 * (u + 0.004) ** 2) * smooth(0.45 * a, 0.62 * a, Math.abs(x));
    return 0.0048 * crown - 0.0028 * hollow + 0.0038 * fold;
  }));
  const open = (x, y, z) => within(FACE_OPENING, ...place(x, y, z));
  return (body.shell = { H, open, whole, faced: cut(whole, open), pads: cut(hull(26), open) });
}

/** A small block, its corners rounded: about `at`, its half-sizes along `axes`. */
const block = (at, axes, size) => blown(6, (d) => {
  const r = (d.reduce((t, v) => t + Math.abs(v) ** 5, 0)) ** (-1 / 5);
  return axes.reduce((p, axis, i) => add(p, axis, d[i] * r * size[i]), at);
});

/** Bars of the facemask, up from the eyes: across ([height in the middle, height at the ends, how far round]) and upright ([how far round, from, to]). */
const MASKS = Object.freeze({
  Skill: { across: [[0.05, 0.018, 1.36], [-0.05, -0.03, 1.36], [-0.076, -0.062, 1.32], [-0.112, -0.094, 1.24]], up: [[0, -0.112, -0.05], [0.42, -0.112, -0.05], [1.02, -0.1, 0.035]] },
  Lineman: { across: [[0.05, 0.018, 1.36], [-0.034, -0.02, 1.38], [-0.06, -0.046, 1.34], [-0.088, -0.074, 1.3], [-0.118, -0.1, 1.22]], up: [[0, -0.118, 0.05], [0.4, -0.118, -0.034], [1.0, -0.106, 0.035]] },
  Classic: { across: [[-0.056, -0.036, 1.36], [-0.096, -0.082, 1.28]], up: [[0, -0.096, -0.056], [0.62, -0.092, -0.05]] },
  Kicker: { across: [[-0.074, -0.052, 1.34]], up: [] },
  None: { across: [], up: [] },
});

function helmet(body, { gear, number }) {
  if (gear.Helmet === 'None') return [];
  const { H, open, whole, faced, pads } = shellOf(body), { c, a, height, place, round, reach, normal } = H;
  // The holes through it: its vents, and one over each ear.
  const holes = cut(faced, (x, y, z) => {
    const [u, v] = place(x, y, z);
    return Math.min(v > 0.08 ? vent(x, u) - 0.0052 : 1, Math.abs(x) > 0.5 * a ? Math.hypot(u + 0.014, v + 0.018) - 0.0115 : 1);
  });
  const { rim } = lining(holes, 0.0045), finish = `shell ${gear.Helmet}`, items = [];
  const put = (name, piece, color, how, more = {}) => items.push({ name, piece, color, finish: how, bone: 'head', ...more });

  const stripes = { Single: [[0, 0.016]], Wide: [[0, 0.03]], Triple: [[0, 0.01], [0.0205, 0.0045], [-0.0205, 0.0045]], None: [] }[gear['Helmet stripe']];
  let plain = holes;
  for (const [x0, r] of stripes) {
    const [stripe, others] = band(plain, (x) => x, x0 - r, x0 + r);
    plain = others;
    put('stripe', stripe, 'Decal', finish);
  }
  put('shell', plain, 'Helmet', finish);
  put('edge', rim, '#17181b', 'rubber');
  // Padded inside, thickest at the brow and the jaw. (The holes are not through the pads.)
  const cushions = swell(pads, (x, y, z) => {
    const [u, v] = place(x, y, z), deep = smooth(0, 0.014, open(x, y, z)) * smooth(0.012, 0.03, Math.hypot(u + 0.014, v + 0.018)), jaw = smooth(-0.03, -0.055, v) * smooth(-0.01, 0.03, u), brow = smooth(0.02, 0.045, v) * smooth(0.02, 0.07, u) * smooth(0.11, 0.08, v);
    return -0.0052 - deep * (0.006 + 0.015 * jaw + 0.013 * brow + 0.002 * Math.sin(u * 130) * Math.sin(v * 130));
  });
  put('padding', flip(shade(cushions)), '#1d2024', 'foam');

  // The bumpers: a plate over the brow, and a strip along the nape.
  const plate = (piece, name, color, lift) => { const out = swell(piece, lift); put(name, join(out, lining(out, lift).rim), color, 'rubber'); };
  const box = (p, q, w, h, r) => r - Math.hypot(Math.max(0, Math.abs(p) - w + r), Math.max(0, Math.abs(q) - h + r));
  plate(cut(whole, (x, y, z) => { const [u, v] = place(x, y, z); return u < 0.05 ? -1 : Math.min(open(x, y, z) - 0.001, box(x, v - 0.055, 0.034, 0.015, 0.006)); }), 'brow bumper', 'Facemask', 0.0028);
  plate(cut(whole, (x, y, z) => { const [u, v] = place(x, y, z); return u > -0.05 ? -1 : box(x, v + 0.066, 0.05, 0.0065, 0.005); }), 'nape bumper', '#1b1c20', 0.0024);

  if (gear.Decal !== 'None') {
    const mid = [c[2] - 0.026 * H.k, height(0.062)], r = 0.047;
    for (const m of SIDES) {
      const patchOf = cut(faced, (x, y, z) => (x * m < 0.35 * a ? -1 : r - Math.max(Math.abs(z - mid[0]), Math.abs(y - mid[1]))));
      // Read from outside: his left side's right is toward his back.
      const uv = (x, y, z) => [0.5 - m * (z - mid[0]) / (2 * r), 0.5 + (y - mid[1]) / (2 * r)];
      // Edged in whatever of the uniform stands out from it.
      const edge = (colors) => (colors.Numbers === colors.Decal ? colors.Trim : colors.Numbers);
      const art = EMBLEM_NAMES.includes(gear.Decal)
        ? (colors) => emblem(512, gear.Decal, { fill: colors.Decal, edge: edge(colors), back: m > 0 })
        : (colors) => lettering(512, 512, String(number), { fill: colors.Decal, edge: edge(colors) });
      put(`decal ${m > 0 ? 'L' : 'R'}`, swell(patchOf, 0.0006), null, 'decal', { uv, art });
    }
  }

  // The bars, and the clips that hold them to the shell, a screw in each.
  const { across, up } = MASKS[gear.Facemask], bars = [], clips = [], screws = [];
  const level = ([mid, end, most], th) => mix(mid, end, smooth(0.25 * most, most, Math.abs(th)));
  for (const bar of across) bars.push(tube(range(44, -bar[2], bar[2]).map((th) => round(th, level(bar, th))), 0.0036, 10));
  for (const [th, from, to] of up) {
    // (They run from bar to bar: each end set on the nearest, a little behind it.)
    const set = (v) => across.map((bar) => level(bar, th)).reduce((p, q) => (Math.abs(q - v) < Math.abs(p - v) ? q : p));
    for (const m of th ? SIDES : [1]) bars.push(tube(range(14, set(from), set(to)).map((v) => round(th * m, v, -0.0026)), 0.0033, 10));
  }
  const clip = (p, along, size) => {
    const o = [0, p[1], c[2]], way = unit(sub(p, o)), at = add(o, way, reach(o, way)), n = normal(at);
    const t = unit(sub(along, n.map((v) => v * dot(along, n)))), w = cross(n, t);
    clips.push(block(add(at, n, 0.006), [t, w, n], size));
    screws.push(tube([add(add(at, n, 0.0104), t, 0.004), add(add(at, n, 0.0126), t, 0.004)], 0.0034, 10));
  };
  for (const bar of across) {
    for (const m of SIDES) {
      const p = round(m * bar[2], level(bar, bar[2])), q = round(m * (bar[2] - 0.1), level(bar, bar[2] - 0.1));
      clip(add(p, unit(sub(p, q)), 0.004), sub(p, q), [0.0125, 0.0068, 0.0066]);
      if (bar[0] > 0) clip(add(round(m * 0.4, bar[0]), [0, 0.006, 0]), [0, 1, 0], [0.0125, 0.0068, 0.0066]);
    }
  }
  if (bars.length) {
    put('facemask', join(...bars), 'Facemask', 'coated');
    put('clips', join(...clips), '#1c1d20', 'plastic');
    put('screws', join(...screws), '#b9bcc2', 'metal');
  }
  if (gear.Visor !== 'None') {
    // Behind the bars, its lower corners cut away over the cheeks.
    const most = 1.12, sheet = grid(14, 44, (p, q) => {
      const th = mix(-most, most, q), e = Math.abs(2 * q - 1) ** 3;
      return round(th, mix(mix(-0.046, -0.012, e), mix(0.047, 0.028, e), p), -0.006);
    });
    put('visor', flip(sheet), '#ffffff', `visor ${gear.Visor}`);
  }
  return items;
}

/** The chinstrap: a cup on the chin, and two straps either side up to the shell. */
function chinstrap(body, { gear }) {
  if (gear.Helmet === 'None' || gear.Chinstrap === 'None') return [];
  const { H } = shellOf(body), { side, clear, normal } = H, chin = body.head.chin, { skeleton, bones, onFace } = body;
  const o = [0, chin[1] + 0.008, chin[2] - 0.02];
  const cup = cut(blown(16, (d) => {
    const r = (Math.abs(d[0]) ** 2.8 + Math.abs(d[1]) ** 2.8 + Math.abs(d[2]) ** 2.8) ** (-1 / 2.8);
    return [o[0] + d[0] * r * 0.034, o[1] + d[1] * r * 0.0235, o[2] + d[2] * r * 0.0335];
  }), (x, y, z) => Math.min(z - o[2] - 0.002, (z - o[2]) * 0.6 - (y - o[1]) * 0.8 + 0.002));
  const { back, rim } = lining(cup, 0.003);
  const straps = [], snaps = [];
  for (const m of SIDES) {
    for (const [u, v, from] of [[0.05, -0.1, -0.008], [0.02, -0.058, 0.004]]) {
      const q = side(u, v), n = normal(q), p = [0.027, o[1] + from, o[2] + 0.016], half = 0.0068;
      // Straight from the cup to the front of the shell's jaw, then over it.
      const turn = add(side(0.106, mix(-0.108, v, 0.45)), [0.0062, 0, 0]);
      const path = (t) => {
        if (t < 0.4) return lerp(p, turn, t / 0.4);
        const g = lerp(turn, q, (t - 0.4) / 0.6);
        return clear(g, 0.0062);
      };
      const strap = grid(20, 2, (t, w) => { const g = add(path(Math.min(1, t)), [0, (w - 0.5) * 2 * half * (t > 0.96 ? 0.6 : 1), 0]); return [m * g[0], g[1], g[2]]; });
      straps.push(m > 0 ? strap : flip(strap));
      const out = [m * n[0], n[1], n[2]], at = [m * q[0], q[1], q[2]];
      snaps.push(tube([add(at, out, 0.004), add(at, out, 0.0085)], 0.0055, 14));
    }
  }
  // The straps go with the jaw at the cup and the head at the shell.
  const strap = join(...straps), id = (n) => skeleton.index.get(n);
  strap.w = Array.from({ length: strap.pos.length / 3 }, (_, i) => {
    const w = new Float32Array(bones), k = smooth(0.03, 0.06, Math.abs(strap.pos[3 * i]));
    w[id('head')] = k;
    w[id('jaw')] = 1 - k;
    return w;
  });
  return [
    { name: 'chin cup', piece: onFace(cup, 0.03), color: '#e9e9e6', finish: 'plastic', bone: 'jaw' },
    { name: 'chin cup lining', piece: onFace(join(back, rim), 0.03), color: '#2a2d33', finish: 'foam', bone: 'jaw' },
    { name: 'chin straps', piece: strap, color: '#e9e9e6', finish: 'cloth' },
    { name: 'snaps', piece: join(...snaps), color: '#b9bcc2', finish: 'metal', bone: 'head' },
  ];
}

// ———————————————————————————————————————————————— the jersey and the pads

/** What each set of shoulder pads adds: how high over the shoulder, how far out past it, how much on the chest. */
const PADS = Object.freeze({
  None: null,
  Skill: { up: 0.016, out: 0.018, chest: 0.014, r: 0.064 },
  Standard: { up: 0.03, out: 0.031, chest: 0.022, r: 0.07 },
  Lineman: { up: 0.044, out: 0.058, chest: 0.032, r: 0.077 },
});

/** How far (|x|, y, z) is outside a capsule from `a` to `b`, thicker front to back by `deep`. */
function capsule(x, y, z, a, b, ra, rb, deep = 1) {
  const p = [x - a[0], y - a[1], (z - a[2]) / deep], d = [b[0] - a[0], b[1] - a[1], (b[2] - a[2]) / deep];
  const t = clamp(dot(p, d) / dot(d, d), 0, 1);
  return Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t) - mix(ra, rb, t);
}

/** Outside a rounded-square section of half-sizes `w` × `d`. */
const oval = (x, z, w, d, n) => ((Math.abs(x / w) ** n + Math.abs(z / d) ** n) ** (1 / n) - 1) * Math.min(w, d);

function torsoField(body, { ease, chest = 0 }) {
  const { joints: J, size: s } = body, waist = J.hips[1] + 0.1 * s, top = J.arm[1] + 0.03 * s;
  return (x, y, z) => {
    const r = body.torso(y), e = mix(0.001, ease, smooth(waist - 0.03, waist + 0.09 * s, y));
    const c = chest * smooth(J.arm[1] - 0.26 * s, J.arm[1] - 0.15 * s, y);
    const front = r.front + e + c, back = r.back - e - c * 0.7;
    return both(oval(x, z - (front + back) / 2, r.w + e + c * 0.4, (front - back) / 2, 2.5), y - top, 0.06 * s);
  };
}

/** The arches over the shoulders and the caps out past them. */
function padField(body, P) {
  const { joints: J, size: s } = body, A = J.arm;
  const inner = [A[0] * 0.42, A[1] + 0.03 * s + P.up * 0.5, A[2] - 0.012], outer = [A[0] + P.out, A[1] + P.up * 0.75, A[2]];
  return (x, y, z) => capsule(Math.abs(x), y, z, inner, outer, (P.r - 0.012) * s, P.r * s, 1.62);
}

/** Outside the hole for the neck: round it, and down in a V in front. */
function neckHole(body, wide, deep) {
  const { joints: J, size: s } = body, N = J.neck;
  return (x, y, z) => {
    if (y < J.arm[1] - 0.1 * s) return 1;
    // (No lower than the top of the back, behind.)
    const least = J.arm[1] + mix(-0.1, 0.062, smooth(N[2] + 0.02, N[2] - 0.04, z)) * s;
    const dz = z - N[2] + 0.012 * s, ring = Math.max(Math.hypot(x, dz * (dz < 0 ? 1.2 : 0.92)) - wide * s, least - y);
    const v = (Math.abs(x) - (y - (J.arm[1] + deep * s)) * 0.8) * 0.78 + 0.12 * s * smooth(N[2] + 0.045 * s, N[2] - 0.02 * s, z);
    return melt(ring, v, 0.03 * s);
  };
}

/** A lettered patch of `piece`, seen from the way `out` points, `w` × `h` about `at`: { piece, uv }. */
function patch(piece, at, out, w, h, lift = 0.0015) {
  const Z = unit(out), X = unit(cross([0, 1, 0], Z)), Y = cross(Z, X);
  const near = cut(piece, (x, y, z, i, p) => Math.min(0.3, dot([p.nor[3 * i], p.nor[3 * i + 1], p.nor[3 * i + 2]], Z) * 0.2, dot(sub([x, y, z], at), Z) + 0.12));
  const flat = (x, y, z) => { const d = sub([x, y, z], at); return [dot(d, X), dot(d, Y)]; };
  const cutOut = cut(near, (x, y, z) => { const [u, v] = flat(x, y, z); return Math.min(w / 2 - Math.abs(u), h / 2 - Math.abs(v)); });
  return { piece: swell(cutOut, lift), uv: (x, y, z) => { const [u, v] = flat(x, y, z); return [0.5 + u / w, 0.5 + v / h]; } };
}

/** How far down the arm the sleeves come. */
const HEMS = Object.freeze({ Game: 0.15, Practice: 0.115 });

function jersey(body, { gear, number, nameplate }) {
  const { joints: J, size: s, hang, bones, skeleton } = body, P = PADS[gear.Pads], A = J.arm;
  if (gear.Jersey === 'None') return P ? barePads(body, P) : [];
  const torso = torsoField(body, { ease: 0.02 * s, chest: (P?.chest ?? 0) * s });
  // Over the slope from the neck to the shoulder, padded or not, clear of the muscle there.
  const inner = 0.06 * s, outer = A[0] * 0.86, r = [0.062 * s, 0.076 * s];
  const from = [inner, body.traps(inner) + 0.013 - r[0], A[2] - 0.008], to = [outer, body.traps(outer) + 0.013 - r[1], A[2]];
  // (And across the hollow between the two, behind the neck.)
  const nape = [0, A[1] + 0.035 * s, body.spine(A[1] + 0.05 * s) - 0.012 + 0.05 * s];
  const slope = (x, y, z) => melt(capsule(Math.abs(x), y, z, from, to, ...r, 1.2), capsule(Math.abs(x), y, z, nape, [inner, nape[1], nape[2]], 0.05 * s, 0.05 * s), 0.03 * s);
  const arch = P && padField(body, P), pads = P ? (x, y, z) => melt(arch(x, y, z), slope(x, y, z), 0.03 * s) : slope;
  // The sleeve: off the cap of the pad, down round the upper arm.
  const down = unit(sub(J.fore, A)), hem = HEMS[gear.Jersey] * s;
  const root = [A[0] + (P?.out ?? 0) * 0.55, A[1] + (P?.up ?? 0) * 0.3, A[2]], tip = add(root, down, hem + 0.06 * s);
  const wide = 0.082 * s;
  const along = (x, y, z) => dot(sub([Math.abs(x), y, z], A), down);
  const wrinkled = (x, y, z) => 0.0045 * noise(x * 15, y * 24, z * 15 + 9) * smooth(A[1] + 0.01 * s, A[1] - 0.06 * s, y);
  /** The trunk, over the shoulders to where the arms go in. */
  const field = (x, y, z) => {
    // Folds: down from the pads to the belt, and round the sleeves.
    const low = smooth(A[1] - 0.1 * s, A[1] - 0.24 * s, y) * smooth(J.hips[1] + 0.05 * s, J.hips[1] + 0.12 * s, y);
    const pull = Math.max(0, 1 - Math.abs(Math.abs(noise(x * 13 + y * 5, y * 4 + 3, z * 11) - 0.05)) * 5);
    return melt(torso(x, y, z), pads(x, y, z), 0.07 * s) - low * (0.008 * noise(x * 22 + y * 8, y * 9 + 3, z * 20) + 0.006 * pull) - wrinkled(x, y, z);
  };
  /** The sleeves, each a tube of its own out from under the shoulder: nothing joins it to the side below the armpit, so the arm can go up. */
  // (Inside the trunk it goes on up, to close the armpit when the arm is raised.)
  const cap = (x, y, z) => pads(x, y, z) + 0.08 * s * smooth(0, -0.03 * s, torso(x, y, z));
  const tubes = (x, y, z) => {
    const a = along(x, y, z), sleeve = both(capsule(Math.abs(x), y, z, root, tip, wide, 0.074 * s, 1.08), a - hem - 0.014 * s, 0.004 * s);
    return melt(sleeve, cap(x, y, z), 0.05 * s) - wrinkled(x, y, z);
  };
  const belt = J.hips[1] + 0.0655 * s, span = A[0] + (P?.out ?? 0) + 0.13 * s;
  const lo = [-span, belt - 0.035, -0.27 * s], hi = [span, A[1] + 0.2 * s, 0.27 * s];
  let whole = nets(field, lo, hi, 0.0115);
  whole = cut(whole, (x, y) => y - belt);
  let sleeves = nets(tubes, [-span, A[1] - 0.24 * s, -0.16 * s], [span, A[1] + 0.2 * s, 0.2 * s], 0.0115);
  // (Up to where it is no more than the shoulder's own cloth.)
  sleeves = cut(sleeves, (x, y, z) => Math.min(hem - along(x, y, z), cap(x, y, z) - wrinkled(x, y, z) - 0.0009, Math.abs(x) - A[0] * 0.5));
  const hole = neckHole(body, P ? 0.069 : 0.066, 0.008);
  whole = cut(whole, hole);
  // Stiff over the pads: they ride on the chest and the collarbones, and follow the arm only part of the way.
  const id = (n) => skeleton.index.get(n);
  const armBones = SIDES.map((m) => ['arm', 'fore'].map((n) => id(`${n}${m > 0 ? 'L' : 'R'}`)));
  const follow = (own) => (w, x, y, z) => {
    // The shoulder's cloth goes with the arm, that of the side below it stays with the chest, and the sleeve is all the arm's.
    const [arm, fore] = armBones[x > 0 ? 0 : 1], want = w[arm] + w[fore];
    let share = want * smooth(0.075 * s, 0.01 * s, along(x, y, z));
    if (own) share = mix(share, 1, smooth(0.002 * s, 0.022 * s, cap(x, y, z)));
    const k = want < 1 ? (1 - share) / (1 - want) : 0;
    for (let b = 0; b < bones; b++) w[b] *= k;
    w[fore] = 0;
    w[arm] = share;
  };
  whole = even(hang(whole, 0.03), body, bones, 4, follow(false));
  sleeves = even(hang(sleeves, 0.03), body, bones, 2, follow(true));
  whole = even(whole, body, bones, 4, P && ((w, x, y, z) => {
    const S = x > 0 ? 'L' : 'R', k = 0.5 * smooth(0.06 * s, -0.03 * s, along(x, y, z)) * smooth(A[1] - 0.09 * s, A[1], y);
    const give = w[id(`arm${S}`)] * k;
    w[id(`arm${S}`)] -= give;
    w[id(`clavicle${S}`)] += give;
  }));

  const items = [], mesh = gear.Jersey === 'Practice' ? 'mesh' : 'jersey';
  const put = (name, piece, color, finish = mesh, more = {}) => { if (piece.idx.length) items.push({ name, piece, color, finish, ...more }); };
  let rest = whole;
  const zone = (name, color, inside, lift = 0) => {
    const [a, b] = split(rest, inside);
    rest = b;
    put(name, lift ? swell(a, lift) : a, color);
  };
  zone('collar', 'Trim', (x, y, z) => 0.017 * s - hole(x, y, z), 0.0012);
  // The stripes on the sleeves are cut from the sleeves alone, those over the shoulders from all of it.
  const style = gear['Jersey stripes'];
  const trunk = rest;
  rest = sleeves;
  const ring = (name, color, from, to) => {
    const [a, b] = band(rest, along, hem - to * s, hem - from * s);
    rest = b;
    put(name, a, color);
  };
  ring('cuffs', 'Trim', -0.05, 0.012);
  if (style === 'Sleeve') {
    ring('sleeve stripe 1', 'Numbers', 0.026, 0.037);
    ring('sleeve stripe 2', 'Trim', 0.043, 0.054);
    ring('sleeve stripe 3', 'Numbers', 0.06, 0.071);
  }
  rest = join(rest, trunk);
  if (style === 'Shoulder') {
    // Bands over the top of each shoulder, front to back.
    const [top, low] = split(rest, (x, y) => y - A[1] + 0.055 * s);
    rest = top;
    for (const [k, color] of [[0, 'Trim'], [0.024, 'Numbers'], [0.048, 'Trim']]) {
      const [a, b] = band(rest, (x) => Math.abs(x) - A[0] * 0.62, (k - 0.0075) * s, (k + 0.0075) * s);
      put(`shoulder stripe ${k}`, a, color);
      rest = b;
    }
    rest = join(rest, low);
  } else if (style === 'Side') {
    zone('side panels', 'Trim', (x, y, z) => {
      const r = body.torso(y), mid = (r.front + r.back) / 2;
      return Math.min((A[1] - 0.09 * s) - y, 0.034 * s + 0.05 * (A[1] - 0.1 * s - y) - Math.abs(z - mid));
    });
  }
  put('jersey', rest, 'Jersey');

  const text = String(number), two = text.length > 1;
  const letters = (w, h, what, weight, edge = true) => (colors) => lettering(w, h, what, { fill: colors.Numbers, edge: edge ? colors.Trim : null, weight });
  const print = (name, at, out, w, h, art) => {
    const { piece, uv } = patch(name.startsWith('shoulder') ? join(whole, sleeves) : whole, at, out, w, h);
    put(name, piece, null, 'print', { uv, art });
  };
  const chest = A[1] - 0.165 * s;
  print('front number', [0, chest, 0.1], [0, 0, 1], (two ? 0.27 : 0.17) * s, 0.21 * s, letters(two ? 640 : 400, 496, text, 0.2));
  print('back number', [0, chest - 0.025 * s, -0.1], [0, 0, -1], (two ? 0.31 : 0.19) * s, 0.245 * s, letters(two ? 640 : 392, 506, text, 0.2));
  if (nameplate && gear.Jersey === 'Game') {
    print('name plate', [0, A[1] - 0.004 * s, -0.1], [0, 0.1, -1], 0.3 * s, 0.046 * s, letters(1024, 157, nameplate, 0.19, false));
  }
  if (P && style !== 'Shoulder') {
    for (const m of SIDES) {
      const cap = [m * (A[0] + P.out * 0.75), A[1] + (P.up + 0.05) * s, A[2]];
      print(`shoulder number ${m > 0 ? 'L' : 'R'}`, cap, [m * 0.62, 0.78, 0], (two ? 0.105 : 0.07) * s, 0.082 * s, letters(two ? 384 : 256, 300, text, 0.2));
    }
  }
  return items;
}

/** The pads by themselves, over the undershirt: a plastic arch either side, laced down the front, caps strapped over the shoulders. */
function barePads(body, P) {
  const { joints: J, size: s, hang, bones } = body, A = J.arm;
  const torso = torsoField(body, { ease: 0.016 * s, chest: P.chest * s }), pads = padField(body, P);
  const span = A[0] + P.out + 0.13 * s;
  let whole = nets((x, y, z) => melt(torso(x, y, z), pads(x, y, z), 0.06 * s), [-span, A[1] - 0.27 * s, -0.26 * s], [span, A[1] + 0.2 * s, 0.26 * s], 0.0115);
  whole = cut(whole, neckHole(body, 0.078, 0.014));
  // Cut round under the chest and up under the arms.
  const edge = (x, y) => y - (A[1] - 0.19 * s + 0.125 * s * smooth(0.1 * s, A[0], Math.abs(x)));
  whole = even(hang(cut(whole, edge), 0.03), body, bones, 6);
  const gap = (x) => Math.abs(x) - 0.009 * s, seam = (x) => Math.abs(x) - A[0] * 0.8;
  const [caps, arches] = split(cut(whole, gap), seam);
  const items = [];
  const put = (name, piece, color, finish) => items.push({ name, piece, color, finish });
  for (const [name, piece, lift] of [['pad arches', cut(arches, (x) => A[0] * 0.8 - 0.002 - Math.abs(x)), 0], ['pad caps', caps, 0.007]]) {
    const out = swell(piece, lift), { back, rim } = lining(out, 0.006);
    put(name, out, 'Pads', 'shell Gloss');
    put(`${name} foam`, join(swell(back, 0.004), rim), '#23262c', 'foam');
  }
  const flat = (p) => ({ ...p, w: undefined });
  const lace = SIDES.flatMap((m) => [0, 1, 2, 3].map((k) => {
    const y = A[1] - (0.045 + 0.032 * k) * s, z = (yy) => { const r = body.torso(yy); return r.front + (0.016 + P.chest) * s + 0.006; };
    return tube([[m * 0.02 * s, y, z(y) - 0.004], [0, y - 0.012 * s, z(y)], [-m * 0.02 * s, y - 0.024 * s, z(y - 0.024 * s) - 0.004]], 0.0022 * s, 6);
  }));
  put('pad laces', hang(flat(join(...lace)), 0.03), 'Trim', 'cloth');
  return items;
}

/** The skin-tight shirt under it all: seen at the neck and up the sleeves, and all of it when nothing is over it. */
function undershirt(body, { gear }) {
  const { joints: J, size: s, suit } = body, bare = gear.Jersey === 'None';
  const shirt = cut(suit, (x, y, z, i, p) => {
    const arm = shareOf(body, p, i, body.sets.arm);
    // (Under a jersey, only what shows of it: at the neck, and down from inside the sleeves.)
    const down = armAlong(body, x, y, z), end = body.bare + 0.032 * s - down;
    if (arm > 0.5) return bare ? end : Math.min(end, down - HEMS[gear.Jersey] * s + 0.035 * s);
    return bare ? y - J.hips[1] - 0.02 : Math.min(y - J.arm[1] + 0.075 * s, 0.14 * s - Math.abs(x));
  });
  // Its collar covers where the neck's skin starts.
  const collar = cut(body.neck, (x, y, z) => { const up = neckUp(body, y, z); return Math.min(up - body.seam[0] + 0.03 * s, body.seam[1] + 0.006 * s - up); });
  return [
    { name: 'undershirt', piece: swell(shirt, 0.001), color: 'Undershirt', finish: 'stretch' },
    { name: 'undershirt collar', piece: swell(collar, 0.0032), color: 'Undershirt', finish: 'stretch' },
  ];
}

// ———————————————————————————————————————————————— the arms

function arms(body, { gear }) {
  const { size: s, arms: skin, bareArms, joints: J, upper, reach } = body, items = [];
  const put = (name, piece, color, finish, more = {}) => { if (piece.idx.length) items.push({ name, piece, color, finish, ...more }); };
  const far = (x, y, z) => armAlong(body, x, y, z);
  const sleeved = (m) => gear.Sleeves === 'Both' || gear.Sleeves === (m > 0 ? 'Left' : 'Right');
  const cuff = reach - 0.03 * s, end = reach - 0.022 * s;
  const gloved = gear.Gloves !== 'None';
  const tips = (p, i) => shareOf(body, p, i, body.sets.tips);

  // Skin where nothing covers it (a little under each edge, so none shows between).
  put('arms', cut(bareArms, (x, y, z, i, p) => {
    const a = far(x, y, z);
    if (gloved) {
      const covered = Math.min(a - cuff - 0.006, gear.Gloves === 'Fingerless' ? (0.42 - tips(p, i)) * 0.05 : 1);
      if (sleeved(x)) return a < cuff ? -1 : -covered;
      return -covered;
    }
    return sleeved(x) ? a - end + 0.006 : 1;
  }), 'Skin', 'skin');

  for (const m of SIDES) {
    const S = m > 0 ? 'left' : 'right';
    const side = (p) => cut(p, (x) => x * m);
    if (sleeved(m)) {
      const sleeve = cut(skin, (x, y, z) => Math.min(x * m, end - far(x, y, z)));
      const [band, body_] = split(sleeve, (x, y, z) => far(x, y, z) - end + 0.012 * s);
      // (Tapered up under the undershirt's own sleeve.)
      put(`${S} sleeve`, swell(body_, 0.0016), 'Sleeves', 'spandex');
      put(`${S} sleeve band`, swell(band, 0.0026), 'Trim', 'spandex');
    }
    if (gear.Elbows !== 'None') {
      const pad = gear.Elbows === 'Pads', half = (pad ? 0.062 : 0.02) * s, mid = pad ? upper + 0.008 : upper + 0.055 * s;
      const band = cut(skin, (x, y, z) => Math.min(x * m, half - Math.abs(far(x, y, z) - mid)));
      const puff = (x, y, z, i, p) => {
        const edge = smooth(0, 0.012 * s, half - Math.abs(far(x, y, z) - mid));
        // The pad itself is behind the elbow.
        const behind = pad ? smooth(-0.1, 0.65, -p.nor[3 * i + 2]) * smooth(0.055 * s, 0.03 * s, Math.abs(far(x, y, z) - mid)) : 0;
        return 0.0022 + 0.0022 * edge + 0.013 * s * behind;
      };
      const made = shade(swell(band, puff)), { rim } = lining(made, 0.003);
      put(`${S} elbow`, join(made, rim), 'Gloves', 'knit');
    }
    if (gear.Wrists !== 'None') {
      const book = gear.Wrists === 'Playbook' && m > 0, half = (book ? 0.05 : 0.027) * s, mid = cuff + (gear.Gloves === 'None' ? -0.012 : 0.003) * s - half;
      const band = cut(skin, (x, y, z) => Math.min(x * m, half - Math.abs(far(x, y, z) - mid)));
      const made = swell(band, (x, y, z) => 0.0028 + 0.003 * smooth(0, 0.01 * s, half - Math.abs(far(x, y, z) - mid)));
      const { rim } = lining(made, 0.004);
      put(`${S} wristband`, join(made, rim), book ? '#1b1d21' : 'Gloves', 'knit');
      if (book) {
        // The plays, under a window on the inside of the forearm, where he can read them.
        const at = lerp(J.fore, J.hand, (mid - upper) / (reach - upper));
        const { piece, uv } = patch(made, at, [-0.15, 0, 1], 0.056 * s, 0.082 * s, 0.0022);
        put('playbook', piece, null, 'card', { uv, art: plays });
      }
    }
    if (gloved) {
      let glove = side(cut(skin, (x, y, z) => far(x, y, z) - cuff));
      if (gear.Gloves === 'Fingerless') glove = cut(glove, (x, y, z, i, p) => 0.42 - tips(p, i));
      const [wrist, hand] = split(glove, (x, y, z) => cuff + 0.03 * s - far(x, y, z));
      put(`${S} glove cuff`, swell(wrist, 0.0032), 'Trim', 'knit');
      const [palm, back] = split(hand, (x, y, z, i, p) => -p.nor[3 * i] * m - 0.12);
      put(`${S} glove`, swell(back, 0.0017), 'Gloves', 'spandex');
      put(`${S} glove palm`, swell(palm, 0.0017), 'Grip', 'grip');
    }
  }
  return items;
}

/** The card in a playbook: rows of calls too small to give away. */
function plays() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f1ea';
  g.fillRect(0, 0, 256, 384);
  for (let r = 0; r < 14; r++) {
    g.fillStyle = r % 7 === 0 ? '#c33c2e' : r % 2 ? '#dfe6ee' : '#f2f1ea';
    g.fillRect(10, 12 + r * 26, 236, 24);
    g.fillStyle = r % 7 === 0 ? '#ffffff' : '#30343c';
    for (let k = 0; k < 2; k++) g.fillRect(18 + k * 118, 21 + r * 26, 46 + (r * 37 + k * 53) % 52, 6);
  }
  return c;
}

// ———————————————————————————————————————————————— the legs

/** The middle of the leg at height `y`: [x, z], for the left. */
function legAt({ joints: J }, y) {
  const [a, b] = y > J.shin[1] ? [J.thigh, J.shin] : [J.shin, J.foot], t = clamp((a[1] - y) / (a[1] - b[1]), 0, 1);
  return [mix(a[0], b[0], t), mix(a[2], b[2], t)];
}

function pants(body, { gear }) {
  const { joints: J, size: s, suit, hang } = body, items = [];
  const put = (name, piece, color, finish = 'spandex') => { if (piece.idx.length) items.push({ name, piece, color, finish }); };
  const top = J.hips[1] + 0.065 * s, knee = J.shin[1], end = knee - 0.085 * s;
  const legs = cut(suit, (x, y, z, i, p) => (shareOf(body, p, i, body.sets.arm) > 0.3 ? -1 : Math.min(top - y, y - end)));
  // The pads in them: a plate on each thigh, a cap on each knee, one over each hip.
  const plate = (x, y, z, i, p) => {
    const [cx, cz] = legAt(body, y), ax = Math.abs(x), front = smooth(0.15, 0.7, p.nor[3 * i + 2]) * (z > cz ? 1 : 0);
    const oval2 = (px, py, w, h) => smooth(1.12, 0.86, (Math.abs(px / w) ** 2.6 + Math.abs(py / h) ** 2.6) ** (1 / 2.6));
    const thigh = oval2(ax - cx - 0.008 * s, y - (J.thigh[1] - 0.17 * s), 0.054 * s, 0.092 * s) * front * 0.0105;
    const cap = oval2(ax - cx, y - knee - 0.004, 0.046 * s, 0.062 * s) * front * 0.0125;
    const hip = oval2(z - J.hips[2] - 0.01, y - J.hips[1] + 0.012 * s, 0.05 * s, 0.055 * s) * smooth(0.4, 0.8, Math.abs(p.nor[3 * i])) * 0.0085;
    return thigh + cap + hip;
  };
  const cloth = shade(swell(legs, (...a) => {
    const [x, y, z] = a, wrinkle = noise(x * 30, y * 38, z * 30) * smooth(0.09 * s, 0.02 * s, Math.abs(y - knee - 0.075 * s)) + 0.8 * noise(x * 26, y * 34 + 7, z * 26) * smooth(0.08 * s, 0.0, Math.abs(y - J.thigh[1] + 0.02));
    return 0.006 + plate(...a) + 0.0018 * wrinkle;
  }));
  // The stripe down the outside of each leg.
  const out = (x, y, z) => { const [, cz] = legAt(body, y); return z - mix(cz, J.hips[2] + 0.012, smooth(J.thigh[1] - 0.05, J.hips[1] + 0.02, y)); };
  const [outside, inside] = split(cloth, (x, y) => Math.abs(x) - legAt(body, y)[0]);
  let rest = outside;
  const stripe = (name, color, from, to) => {
    const [a, b] = band(rest, out, from * s, to * s);
    put(name, a, color);
    rest = b;
  };
  if (gear.Pants === 'Side stripe') { stripe('pants stripe', 'Stripe', -0.016, 0.016); stripe('pants piping', 'Trim', -0.022, 0.022); }
  if (gear.Pants === 'Triple stripe') { stripe('pants stripe', 'Stripe', -0.0075, 0.0075); stripe('pants stripe front', 'Trim', 0.014, 0.0235); stripe('pants stripe back', 'Trim', -0.0235, -0.014); }
  if (gear.Pants === 'Wide panel') stripe('pants panel', 'Stripe', -0.04, 0.04);
  put('pants', join(rest, inside), 'Pants');
  // The band at the knee, and the lining it turns to.
  const hem = cut(cloth, (x, y) => end + 0.014 * s - y);
  put('pants hem', join(swell(hem, 0.001), lining(cut(cloth, (x, y) => end + 0.03 * s - y), 0.004).rim), 'Pants');

  // The belt, its keepers' buckle, and the fly's lace.
  const waist = cut(suit, (x, y, z, i, p) => (shareOf(body, p, i, body.sets.arm) > 0.3 ? -1 : 0.0165 * s - Math.abs(y - top + 0.012 * s)));
  // It bridges the hollow of the back, as the jersey does.
  const belt = shade(swell(waist, (x, y, z) => 0.014 + 0.012 * smooth(0.04 * s, 0.008 * s, Math.abs(x)) * (z < J.hips[2]))), { rim } = lining(belt, 0.006);
  put('belt', join(belt, rim), 'Belt', 'knit');
  const front = (y) => { let z = -1; for (let i = 0; i < belt.pos.length; i += 3) if (Math.abs(belt.pos[i]) < 0.012 && Math.abs(belt.pos[i + 1] - y) < 0.01) z = Math.max(z, belt.pos[i + 2]); return z; };
  const by = top - 0.012 * s, bz = front(by);
  const ring = [[-0.016, -0.014], [0.016, -0.014], [0.016, 0.014], [-0.016, 0.014], [-0.016, -0.014]].map(([x, y]) => [x * s, by + y * s, bz + 0.003]);
  put('buckle', hang(join(...ring.slice(1).map((p, i) => tube([ring[i], lerp(ring[i], p, 0.5), p], 0.0021 * s, 8))), 0.02), '#c9ccd2', 'metal');
  return items;
}

/** The towel, tucked in the belt. */
function towel(body, { gear }) {
  if (gear.Towel === 'None') return [];
  const { joints: J, size: s, skeleton, bones } = body, back = gear.Towel === 'Back', m = back ? -1 : 1;
  const x0 = (back ? -0.075 : 0.062) * s, w = 0.05 * s, y0 = J.hips[1] + 0.05 * s, long = 0.27 * s;
  // Down over the front of the hip and the thigh, clear of both.
  const deep = (y) => {
    let z = -1;
    for (let i = 0; i < body.suit.pos.length; i += 3) {
      if (Math.abs(body.suit.pos[i] - x0) < w && Math.abs(body.suit.pos[i + 1] - y) < 0.02) z = Math.max(z, body.suit.pos[i + 2] * m);
    }
    return z;
  };
  const rows = range(12, 0, 1).map((u) => deep(y0 - u * long) + 0.02 + 0.012 * u);
  for (let i = 1; i < rows.length; i++) rows[i] = Math.max(rows[i], rows[i - 1] - 0.004);
  const cloth = grid(26, 14, (u, v) => {
    const r = u * 12, k = Math.min(11, Math.floor(r)), z = mix(rows[k], rows[k + 1], r - k);
    const fold = 0.0075 * s * Math.sin(v * Math.PI * 4.2 + u * 1.3) * (0.35 + 0.65 * u);
    return [x0 + (v - 0.5) * 2 * w * (0.72 + 0.28 * smooth(0, 0.5, u)), y0 - u * long + 0.006 * Math.sin(v * 5) * u, m * (z + fold)];
  });
  const id = (n) => skeleton.index.get(n), S = x0 > 0 ? 'L' : 'R';
  const n = cloth.pos.length / 3;
  const make = (p) => ({ ...p, w: Array.from({ length: n }, (_, i) => {
    const bw = new Float32Array(bones), k = 0.62 * smooth(0.12, 0.8, (y0 - p.pos[3 * i + 1]) / long);
    bw[id('hips')] = 1 - k;
    bw[id(`thigh${S}`)] = k;
    return bw;
  }) });
  const [hem, rest] = split(make(m > 0 ? cloth : flip(cloth)), (x, y) => y0 - long + 0.034 * s - y);
  const [line, tail] = split(hem, (x, y) => y - (y0 - long + 0.02 * s));
  return [
    { name: 'towel', piece: join(rest, tail), color: '#f4f4f1', finish: 'terry' },
    { name: 'towel stripe', piece: line, color: 'Trim', finish: 'terry' },
  ];
}

function socks(body, { gear }) {
  const { joints: J, size: s, suit, hang } = body, knee = J.shin[1], top = knee - 0.06 * s, foot = J.foot[1];
  const items = [];
  const put = (name, piece, color) => items.push({ name, piece, color, finish: 'knit' });
  let rest = swell(cut(suit, (x, y) => top - y), 0.0022);
  const calf = foot + (knee - foot) * 0.56;
  if (gear.Socks === 'Striped') {
    for (const [k, color] of [[0.026, 'Trim'], [0, 'Numbers'], [-0.026, 'Trim']]) {
      const [ring, others] = band(rest, (x, y) => y - calf - k * s, -0.0085 * s, 0.0085 * s);
      put(`sock stripe ${k}`, ring, color);
      rest = others;
    }
  } else if (gear.Socks === 'Two-tone') {
    const [low, high] = split(rest, (x, y) => calf - 0.03 * s - y);
    put('sock feet', low, '#f3f3f0');
    rest = high;
  }
  // On down into the shoe, where the body's own surface stops.
  const { x: cx, y: low, z: cz, rx, rz } = body.ankle;
  const ends = SIDES.map((m) => {
    const end = grid(6, 24, (u, v) => { const a = v * Math.PI * 2; return [m * cx + (rx + 0.001) * Math.cos(a), low - u * 0.06 * s, cz + (rz + 0.001) * Math.sin(a)]; });
    return hang(end, 0.02);
  });
  put('sock ankles', join(...ends), gear.Socks === 'Two-tone' ? '#f3f3f0' : 'Socks');
  put('socks', rest, 'Socks');
  return items;
}

/** The cleats, built over each foot from its joints. */
function cleats(body, { gear }) {
  const { joints: J, size: s, hang, ground } = body, items = [];
  const heel = [J.foot[0], J.foot[2]], ball = [J.toes[0], J.toes[2]];
  const dir = unit([ball[0] - heel[0], ball[1] - heel[1]]), L = Math.hypot(ball[0] - heel[0], ball[1] - heel[1]);
  /** In the left foot's frame: how far forward of the ankle, how far out to his left, how high off the ground. */
  const local = (x, y, z) => { const a = [x - heel[0], z - heel[1]]; return [dot([...a, 0], [...dir, 0]), a[0] * dir[1] - a[1] * dir[0], y - ground]; };
  const world = (t, u, v) => [heel[0] + dir[0] * t + dir[1] * u, ground + v, heel[1] + dir[1] * t - dir[0] * u];
  const stud = 0.012 * s, plate = 0.008 * s, bed = stud + plate, toe = L + 0.082 * s, back = -0.062 * s;
  // The sole's outline: its half-width and its middle along the foot.
  const wide = (t) => { const k = clamp((t - back) / (toe - back), 0, 1); return s * (0.031 + 0.0165 * smooth(0.3, 0.72, k) - 0.004 * smooth(0.12, 0.38, k) * smooth(0.6, 0.4, k)); };
  const mid = (t) => s * 0.007 * smooth(0, L, t) - s * 0.012 * smooth(L * 0.9, toe, t);
  const foot = (t, u, grow = 0) => {
    const r = wide(t) + grow, a = back + wide(back), b = toe - wide(toe) * 0.95, c = clamp(t, a, b);
    return Math.hypot(t - c, u - mid(c)) - r;
  };
  const high = { Low: 0.1, Mid: 0.132, High: 0.172 }[gear.Cleats] * s, at = body.ankle;
  // The shaft stands round the ankle, a sock's thickness clear of it.
  const lean = local(at.x, at.y, at.z), long = at.rz + 0.0075, broad = at.rx + 0.0065;
  const upper = (x, y, z) => {
    const [t, u, v] = local(x, y, z);
    // How tall the foot is here: the toes low, the instep rising to the ankle.
    const h = s * mix(0.05, 0.098, smooth(toe - 0.035 * s, 0.05 * s, t) ** 1.25), k = clamp((v - bed) / (h - bed), 0, 1);
    const body_ = both(foot(t, u, -0.012 * s * k ** 2), v - h - 0.004, 0.034 * s);
    const shaft = (Math.hypot((t - lean[0]) / long, (u - lean[1]) / broad) - 1) * broad;
    return Math.max(melt(body_, shaft, 0.045 * s), bed - v);
  };
  const lo = world(back, 0, 0).map((v, a) => v - [0.075, 0.01, 0.02][a] * s), hi = world(toe, 0, 0.2 * s).map((v, a) => v + [0.075, 0, 0.02][a] * s);
  const rim = (x, y, z) => { const [t, , v] = local(x, y, z); return high + 0.12 * (t + 0.03 * s) - v; };
  const shoe = cut(nets(upper, lo, hi, 0.0062), rim);
  // The tongue's gap is laced; the sole wraps up over the toe.
  const sole = nets((x, y, z) => { const [t, u, v] = local(x, y, z); return both(foot(t, u, 0.003 * s), Math.abs(v - stud - plate * 0.72) - plate * 0.72, 0.006); }, lo, hi, 0.0062);
  const studs = [[back + 0.022, -0.02], [back + 0.022, 0.02], [back + 0.06, -0.019], [back + 0.06, 0.02], [L - 0.035, -0.032], [L - 0.035, 0.034], [L + 0.005, -0.034], [L + 0.005, 0.032], [L + 0.042, -0.027], [L + 0.042, 0.018], [L + 0.02, 0]]
    .map(([t, u]) => tube([world(t, u * s, stud + 0.003), world(t, u * s, 0.004 * s)], (k) => (0.0078 - 0.0026 * k) * s, 10));
  const laces = [];
  const height = (t) => { let a = bed, b = 0.16 * s; for (let k = 0; k < 18; k++) { const v = (a + b) / 2; if (upper(...world(t, mid(t), v)) < 0) a = v; else b = v; } return a; };
  const onTop = (t, u) => { const base = world(t, mid(t) + u, 0); let a = 0.02 * s, b = height(t) + 0.02; for (let k = 0; k < 18; k++) { const v = (a + b) / 2; if (upper(base[0], ground + v, base[2]) < 0) a = v; else b = v; } return [base[0], ground + a, base[2]]; };
  for (let k = 0; k < 6; k++) {
    const t = mix(0.062, 0.125, k / 5) * s;
    laces.push(tube(range(8, -1, 1).map((q) => { const p = onTop(t + 0.004 * q * q * s, q * 0.019 * s); return [p[0], p[1] + 0.0018, p[2]]; }), 0.0021 * s, 6));
  }
  const [toeCap, main] = split(shoe, (x, y, z) => { const [t, , v] = local(x, y, z); return bed + 0.012 * s + 0.018 * s * smooth(L - 0.02, toe, t) - v; });
  const [sidesOf, over] = split(main, (x, y, z) => { const [t, u] = local(x, y, z); return Math.abs(u - mid(t)) - 0.024 * s; });
  const [flash, others] = band(sidesOf, (x, y, z) => { const [t, , v] = local(x, y, z); return t * 0.75 - (v - bed) * 0.9; }, 0.003 * s, 0.021 * s);
  const plain = join(others, over);
  const top = cut(shoe, (x, y, z) => 0.009 * s - rim(x, y, z));
  const pair = (p) => {
    const other = flip({ ...p, pos: p.pos.map((v, i) => (i % 3 ? v : -v)), nor: p.nor.map((v, i) => (i % 3 ? v : -v)) });
    return hang(join(p, { ...other, nor: other.nor.map((v) => -v) }), 0.012);
  };
  const put = (name, piece, color, finish) => items.push({ name, piece: pair(piece), color, finish });
  put('cleats', plain, 'Cleats', 'leather');
  put('cleat flashes', flash, 'Trim', 'leather');
  put('cleat rand', swell(toeCap, 0.0012), 'Soles', 'rubber');
  put('cleat collar', join(swell(top, 0.0028), lining(swell(top, 0.0028), 0.006).rim), 'Cleats', 'knit');
  put('soles', join(sole, ...studs), 'Soles', 'plastic');
  put('cleat laces', join(...laces), 'Soles', 'cloth');
  return items;
}

// ———————————————————————————————————————————————— the face

function eyeBlack(body, { gear }) {
  if (gear['Eye black'] === 'None') return [];
  const { joints: J, size: s, face } = body, [ex, ey] = J.eye, smear = gear['Eye black'] === 'Smears';
  const mark = cut(face, (x, y, z) => {
    if (z < J.eye[2] - 0.05) return -1;
    const u = Math.abs(x) - ex - 0.004 * s, v = y - ey + 0.0225 * s - 0.12 * u;
    if (!smear) return 0.0025 * s - Math.hypot(Math.max(0, Math.abs(u) - 0.0125 * s), Math.max(0, Math.abs(v) - 0.0028 * s));
    // A thumb's smear down the cheek, ragged at its foot.
    const foot = -(0.03 + 0.008 * Math.sin(u * 900 / s) + 0.006 * Math.sin(u * 2300 / s)) * s;
    return Math.min(0.004 * s - v, v - foot, (0.0165 + 0.12 * Math.min(0, v / s)) * s - Math.abs(u));
  });
  return [{ name: 'eye black', piece: swell(mark, 0.0004), color: '#15140f', finish: 'greasepaint' }];
}

/** Each part of the gear: what builds it and which choices it is built from, so a change rebuilds only what it touches. */
export const PARTS = Object.freeze({
  helmet: { build: helmet, from: ['Helmet', 'Facemask', 'Visor', 'Helmet stripe', 'Decal', 'number'] },
  chinstrap: { build: chinstrap, from: ['Helmet', 'Chinstrap'] },
  jersey: { build: jersey, from: ['Jersey', 'Pads', 'Jersey stripes', 'number', 'nameplate'] },
  undershirt: { build: undershirt, from: ['Jersey'] },
  arms: { build: arms, from: ['Sleeves', 'Elbows', 'Wrists', 'Gloves'] },
  pants: { build: pants, from: ['Pants'] },
  towel: { build: towel, from: ['Towel'] },
  socks: { build: socks, from: ['Socks'] },
  cleats: { build: cleats, from: ['Cleats'] },
  eyeBlack: { build: eyeBlack, from: ['Eye black'] },
});
