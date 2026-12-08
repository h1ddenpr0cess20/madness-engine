/**
 * A baseball at real size: two figure-eight covers of white leather sewn together along one closed seam with 108
 * double stitches of red waxed thread. The seam is a real groove (the covers' edges rolled down into it, a little
 * pillowed beside it), each stitch is a twisted two-ply thread laid over the leather from its hole to the middle of
 * the seam, the holes are punched into the leather, and the covers carry a stamp. The leather, the second cover, both
 * threads, the ink, the number of stitches and how they are laid, the mud and the wear all change at any time.
 *
 *     const ball = createBaseball(GFX);                                  // the official ball: white, red stitches
 *     scene.add(ball.group);
 *     ball.setColors({ leather: '#e9ff3b', stitches: '#111111' });       // an optic-yellow practice ball
 *     ball.setStitching({ count: 88, pattern: 'split', style: 'flat' }); // fewer, two-color, flat-seamed
 *     ball.setColors({ stitches2: '#1f3f9e' });                          // the second thread ('split' or 'alternate')
 *     ball.setMud(0.6).setWear(0.4);                                     // rubbed up for a game, a few innings on it
 *
 * Dimensions are in meters (one engine unit is one meter): a 9⅛ inch circumference, 5⅛ ounces. It is centered on its
 * origin. The seam is the curve `seamPoint(t)` (t from 0 to 1 round it); spun about `axes.fourSeam` the seam crosses
 * the leading edge four times a turn, about `axes.twoSeam` twice.
 */
import { ballNoise } from './bowling-ball.js';
import { canvas as paintCanvas, random, texture } from '../textures/painters.js';

export const BASEBALL_DIMENSIONS = Object.freeze({
  circumference: 0.23178,
  radius: 0.23178 / (2 * Math.PI),
  mass: 0.145,
  stitches: 108,
  unit: 'm',
});

/** The ways the stitches are laid: one thread, one thread a side, or the two threads by turns. */
export const BASEBALL_STITCH_PATTERNS = Object.freeze(['solid', 'split', 'alternate']);
/** How the seam is made: a raised seam (the official ball: deep groove, proud stitches) or a flat one (a practice ball). */
export const BASEBALL_SEAM_STYLES = Object.freeze(['raised', 'flat']);

/** Finished looks: the colors and the stitching together. */
export const BASEBALL_PALETTES = Object.freeze({
  official: Object.freeze({ leather: '#f3efe4', stitches: '#c41e2a', ink: '#16233f', pattern: 'solid', style: 'raised' }),
  vintage: Object.freeze({ leather: '#e7dcc1', stitches: '#b3202a', stitches2: '#1d2f6b', ink: '#3a2a1a', pattern: 'alternate', style: 'raised' }),
  college: Object.freeze({ leather: '#f5f3ec', stitches: '#c41e2a', ink: '#1a1a1a', pattern: 'solid', style: 'flat' }),
  optic: Object.freeze({ leather: '#e4f24a', stitches: '#121212', ink: '#121212', pattern: 'solid', style: 'flat' }),
  allstar: Object.freeze({ leather: '#f3efe4', stitches: '#c41e2a', stitches2: '#1f3f9e', ink: '#1f3f9e', pattern: 'split', style: 'raised' }),
  midnight: Object.freeze({ leather: '#22252c', stitches: '#39d0ff', ink: '#39d0ff', pattern: 'solid', style: 'raised' }),
  twotone: Object.freeze({ leather: '#f3efe4', cover2: '#c41e2a', stitches: '#f3efe4', ink: '#16233f', pattern: 'solid', style: 'raised' }),
  chrome: Object.freeze({ leather: '#b9bec7', stitches: '#ff2d95', ink: '#2a2d35', pattern: 'solid', style: 'raised' }),
});

const R = BASEBALL_DIMENSIONS.radius;
const MM = 0.001;
const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = (value, label) => { if (typeof value !== 'string' || !HEX.test(value)) throw new TypeError(`baseball: ${label} must be a six-digit hex color`); return value; };

// ———————————————————————————————————————————————— the seam

/**
 * The seam on the unit sphere: x = a cos t + b cos 3t, y = a sin t − b sin 3t, z = 2√(ab) sin 2t, which lies on the
 * sphere whenever a + b = 1, and splits it into two congruent covers. b sets how fat the covers' lobes are.
 */
const SEAM_B = 0.32;
const SEAM_A = 1 - SEAM_B;
const SEAM_K = 2 * Math.sqrt(SEAM_A * SEAM_B);
const rawSeam = (t) => [
  SEAM_A * Math.cos(t) + SEAM_B * Math.cos(3 * t),
  SEAM_A * Math.sin(t) - SEAM_B * Math.sin(3 * t),
  SEAM_K * Math.sin(2 * t),
];

/** The seam sampled evenly by length: unit points, tangents and the across-seam direction into cover A. */
const SEAM = (() => {
  const M = 4096, fine = 16 * M;
  const pts = [];
  for (let i = 0; i < fine; i++) pts.push(rawSeam((i / fine) * Math.PI * 2));
  const acc = [0];
  for (let i = 1; i <= fine; i++) {
    const p = pts[i - 1], q = pts[i % fine];
    acc.push(acc[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
  }
  const total = acc[fine];
  const P = new Float64Array(M * 3), T = new Float64Array(M * 3), N = new Float64Array(M * 3);
  let j = 0;
  for (let i = 0; i < M; i++) {
    const want = (i / M) * total;
    while (acc[j + 1] < want) j++;
    const f = (want - acc[j]) / (acc[j + 1] - acc[j]);
    const p = pts[j], q = pts[(j + 1) % fine];
    let x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f, z = p[2] + (q[2] - p[2]) * f;
    const l = Math.hypot(x, y, z);
    P[i * 3] = x / l; P[i * 3 + 1] = y / l; P[i * 3 + 2] = z / l;
  }
  for (let i = 0; i < M; i++) {
    const a = ((i + M - 1) % M) * 3, b = ((i + 1) % M) * 3, o = i * 3;
    let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2];
    // Kept on the surface: the part along the point taken off.
    const d = tx * P[o] + ty * P[o + 1] + tz * P[o + 2];
    tx -= d * P[o]; ty -= d * P[o + 1]; tz -= d * P[o + 2];
    const l = Math.hypot(tx, ty, tz);
    T[o] = tx / l; T[o + 1] = ty / l; T[o + 2] = tz / l;
    // Across: the point × the tangent, on the surface and square to the seam.
    N[o] = P[o + 1] * T[o + 2] - P[o + 2] * T[o + 1];
    N[o + 1] = P[o + 2] * T[o] - P[o] * T[o + 2];
    N[o + 2] = P[o] * T[o + 1] - P[o + 1] * T[o];
  }
  return { M, P, T, N, length: total };
})();

/** The seam's length on the ball, in meters. */
export const BASEBALL_SEAM_LENGTH = SEAM.length * R;

/** The seam's frame at `s` (0 to 1 round it, by length): unit point, tangent and across, interpolated. */
function seamFrame(s, out = { P: [0, 0, 0], T: [0, 0, 0], N: [0, 0, 0] }) {
  const M = SEAM.M, x = (((s % 1) + 1) % 1) * M;
  const i = Math.floor(x) % M, k = (i + 1) % M, f = x - Math.floor(x);
  for (const key of ['P', 'T', 'N']) {
    const A = SEAM[key], o = out[key];
    let l = 0;
    for (let c = 0; c < 3; c++) { o[c] = A[i * 3 + c] + (A[k * 3 + c] - A[i * 3 + c]) * f; l += o[c] * o[c]; }
    l = Math.sqrt(l);
    for (let c = 0; c < 3; c++) o[c] /= l;
  }
  return out;
}

/** The point `d` meters across the seam from its point at `s`, on a sphere of radius `r` (+ into cover A). */
function onSurface(s, d, r, F = seamFrame(s)) {
  const a = d / R, c = Math.cos(a), sn = Math.sin(a);
  return [(F.P[0] * c + F.N[0] * sn) * r, (F.P[1] * c + F.N[1] * sn) * r, (F.P[2] * c + F.N[2] * sn) * r];
}

/**
 * Where unit direction (x, y, z) is from the seam: `s`, the nearest seam point (0 to 1), and `d`, how far it is from it
 * over the surface in meters (+ in cover A, − in cover B).
 */
const COARSE = 8;
function nearestSeam(x, y, z) {
  const { M, P } = SEAM;
  let best = -2, bi = 0;
  for (let i = 0; i < M; i += COARSE) {
    const d = x * P[i * 3] + y * P[i * 3 + 1] + z * P[i * 3 + 2];
    if (d > best) { best = d; bi = i; }
  }
  for (let i = bi - COARSE; i <= bi + COARSE; i++) {
    const j = ((i % M) + M) % M;
    const d = x * P[j * 3] + y * P[j * 3 + 1] + z * P[j * 3 + 2];
    if (d > best) { best = d; bi = j; }
  }
  // Between the two samples either side: the nearest point by a parabola through three dots.
  const dot = (j) => { j = ((j % M) + M) % M; return x * P[j * 3] + y * P[j * 3 + 1] + z * P[j * 3 + 2]; };
  const a = dot(bi - 1), b = best, c = dot(bi + 1), den = a - 2 * b + c;
  const off = den < 0 ? clamp((0.5 * (a - c)) / den, -0.5, 0.5) : 0;
  const s = (((bi + off) / M) % 1 + 1) % 1;
  const F = seamFrame(s);
  const along = clamp(x * F.P[0] + y * F.P[1] + z * F.P[2], -1, 1);
  const side = x * F.N[0] + y * F.N[1] + z * F.N[2];
  return { s, d: Math.sign(side || 1) * Math.acos(along) * R };
}

/** Counts how often the seam crosses the plane square to unit `axis`: twice for the two-seam spin, four times for the four-seam. */
function crossings(axis) {
  const { M, P } = SEAM;
  let n = 0, prev = Math.sign(P[(M - 1) * 3] * axis[0] + P[(M - 1) * 3 + 1] * axis[1] + P[(M - 1) * 3 + 2] * axis[2]);
  for (let i = 0; i < M; i++) {
    const v = Math.sign(P[i * 3] * axis[0] + P[i * 3 + 1] * axis[1] + P[i * 3 + 2] * axis[2]);
    if (v && prev && v !== prev) n++;
    if (v) prev = v;
  }
  return n;
}

/** The spin axes: z gives four crossings a turn (by the curve's symmetry); the diagonal between x and y gives two. */
const AXES = Object.freeze({ fourSeam: Object.freeze([0, 0, 1]), twoSeam: Object.freeze([Math.SQRT1_2, Math.SQRT1_2, 0]) });

/** The middles of the covers' four lobes, the places farthest from the seam: two in each cover. */
const LOBES = (() => {
  const found = [];
  const n = 6000;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), ph = i * 2.399963229728653;
    const v = [r * Math.cos(ph), y, r * Math.sin(ph)];
    found.push({ v, ...nearestSeam(v[0], v[1], v[2]) });
  }
  found.sort((p, q) => Math.abs(q.d) - Math.abs(p.d));
  const picked = [];
  for (const f of found) {
    if (picked.every((p) => p.v[0] * f.v[0] + p.v[1] * f.v[1] + p.v[2] * f.v[2] < 0.5)) picked.push(f);
    if (picked.length === 4) break;
  }
  return picked;
})();

// ———————————————————————————————————————————————— the leather's relief and color

/** How the seam is made, per style: the groove's depth and width, the pillow beside it, the thread's size and lift. */
const STYLE = {
  raised: { groove: 0.8 * MM, grooveWidth: 0.95 * MM, pillow: 0.16 * MM, thread: 0.52 * MM, lift: 0.62, hole: 0.34 * MM },
  flat: { groove: 0.42 * MM, grooveWidth: 0.8 * MM, pillow: 0.05 * MM, thread: 0.46 * MM, lift: 0.3, hole: 0.22 * MM },
};
/** The band of leather either side of the seam that is its own fine mesh, and the stitch holes' distance from the seam. */
const BAND = 8.5 * MM;
const HOLE_OUT = 3.7 * MM;

/** The leather's height above the sphere at `d` across the seam: the groove, and the pillow the covers make beside it. */
function seamRelief(d, st) {
  const groove = -st.groove * Math.exp(-((d / st.grooveWidth) ** 2));
  const pillow = st.pillow * Math.exp(-(((Math.abs(d) - 3.1 * MM) / (2.4 * MM)) ** 2)) * (1 - smooth(5.5 * MM, BAND - 0.5 * MM, Math.abs(d)));
  return groove + pillow;
}

/** A pore texture for the leather's bump: fine pits, a soft pebbling, tileable. Null without a canvas. */
const poreCache = new WeakMap();
function poreMap(GFX) {
  if (typeof document === 'undefined') return null;
  if (poreCache.has(GFX)) return poreCache.get(GFX);
  const S = 512, [c, ctx] = paintCanvas(S), rnd = random(5157);
  ctx.fillStyle = '#9a9a9a';
  ctx.fillRect(0, 0, S, S);
  const dot = (x, y, r, color) => {
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      ctx.beginPath(); ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
    }
  };
  // The pebble: soft light and dark patches.
  for (let i = 0; i < 2600; i++) {
    const v = Math.round(128 + (rnd() - 0.5) * 70);
    dot(rnd() * S, rnd() * S, 3 + rnd() * 7, `rgba(${v},${v},${v},0.22)`);
  }
  // The pores: small pits.
  for (let i = 0; i < 5200; i++) dot(rnd() * S, rnd() * S, 0.7 + rnd() * 1.3, `rgba(40,40,40,${0.25 + rnd() * 0.45})`);
  const t = texture(GFX, c, { srgb: false, wrap: true });
  poreCache.set(GFX, t);
  return t;
}
/** The pore texture is this many meters a repeat. */
const PORE_TILE = 0.012;

const toLinear = (GFX, h) => { const c = new GFX.Color(h); return [c.r, c.g, c.b]; };
const MUD = '#c9ad83', SCUFF = '#8f877a', GRASS = '#6d8a3a';

/**
 * The leather's color at unit point (x, y, z), `d` across the seam: its cover's color, the groove's shadow, the mud
 * rubbed in, scuffs and the odd grass stain. Written into `out`.
 */
function leatherColor(GFX, look, x, y, z, d, out) {
  const base = d >= 0 ? look.leatherLin : look.cover2Lin;
  let r = base[0], g = base[1], b = base[2];
  // Leather is not quite even: a faint mottle.
  const mottle = 0.965 + 0.07 * ballNoise(x * 9 + 3, y * 9, z * 9 + 7);
  r *= mottle; g *= mottle; b *= mottle;
  if (look.mud > 0) {
    const n = ballNoise(x * 3.1 + 11, y * 3.1 + 2, z * 3.1);
    const k = look.mud * (0.55 + 0.45 * n) * 0.85;
    r += (look.mudLin[0] * (r / Math.max(base[0], 0.05)) - r) * k * 0.6 + (look.mudLin[0] - r) * k * 0.4;
    g += (look.mudLin[1] - g) * k * 0.55;
    b += (look.mudLin[2] - b) * k * 0.6;
  }
  if (look.wear > 0) {
    const n = ballNoise(x * 7.3 + 5, y * 7.3 + 9, z * 7.3 + 1);
    const scuff = smooth(0.78 - look.wear * 0.2, 0.86 - look.wear * 0.2, n) * look.wear * 0.75;
    r += (look.scuffLin[0] - r) * scuff; g += (look.scuffLin[1] - g) * scuff; b += (look.scuffLin[2] - b) * scuff;
    const gs = smooth(0.82, 0.9, ballNoise(x * 2.3 + 19, y * 2.3 + 4, z * 2.3 + 13)) * look.wear * 0.55;
    r += (look.grassLin[0] - r) * gs; g += (look.grassLin[1] - g) * gs; b += (look.grassLin[2] - b) * gs;
  }
  // Down in the groove the light is shut out; the dirt gathers there too.
  const shade = 1 - 0.42 * Math.exp(-((d / (1.25 * MM)) ** 2)) - 0.12 * look.mud * Math.exp(-((d / (2.5 * MM)) ** 2));
  out[0] = r * shade; out[1] = g * shade; out[2] = b * shade;
  return out;
}

// ———————————————————————————————————————————————— the meshes

/** The ball's body away from the seam: a cube-sphere (even triangles, no pinched poles), the seam band sunk under the band mesh. */
function bodyGeometry(GFX, n) {
  const faces = [
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ];
  const pos = [], uv = [], seamD = [], index = [];
  const sunk = BAND - 2.2 * MM;
  const span = (R * Math.PI) / 2 / PORE_TILE;
  for (let f = 0; f < 6; f++) {
    const [F, U, V] = faces[f], start = pos.length / 3;
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const u = Math.tan(((i / n) * 2 - 1) * Math.PI / 4), v = Math.tan(((j / n) * 2 - 1) * Math.PI / 4);
        let x = F[0] + U[0] * u + V[0] * v, y = F[1] + U[1] * u + V[1] * v, z = F[2] + U[2] * u + V[2] * v;
        const l = Math.hypot(x, y, z);
        x /= l; y /= l; z /= l;
        const { d } = nearestSeam(x, y, z);
        const r = Math.abs(d) < sunk ? R - 1.5 * MM : R;
        pos.push(x * r, y * r, z * r);
        uv.push((i / n) * span, (j / n) * span);
        seamD.push(d);
      }
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = start + j * (n + 1) + i, b = a + 1, c = a + n + 1, e = c + 1;
        // Triangles wholly under the band are dropped; those that reach out of it stay, sloping under it.
        const under = [a, b, c, e].every((k) => Math.abs(seamD[k]) < sunk - 1.2 * MM);
        if (!under) index.push(a, b, e, a, e, c);
      }
    }
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(uv), 2));
  // The normals are the sphere's (the sunk vertices are hidden under the band).
  const nrm = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) { const l = Math.hypot(pos[i], pos[i + 1], pos[i + 2]); nrm[i] = pos[i] / l; nrm[i + 1] = pos[i + 1] / l; nrm[i + 2] = pos[i + 2] / l; }
  g.setAttribute('normal', new GFX.BufferAttribute(nrm, 3));
  g.setAttribute('color', new GFX.BufferAttribute(new Float32Array(pos.length), 3));
  g.setIndex(index);
  g.userData = { seamD: Float32Array.from(seamD) };
  return g;
}

/** The rows across the band: close together through the groove and the holes, wider toward its edges. */
function bandRows() {
  const rows = [];
  const half = [];
  for (let d = 0; d < 5.25 * MM - 1e-9; d += 0.25 * MM) half.push(d);
  for (let d = 5.25 * MM; d < BAND - 1e-9; d += 0.6 * MM) half.push(d);
  half.push(BAND);
  for (let i = half.length - 1; i > 0; i--) rows.push(-half[i]);
  for (const d of half) rows.push(d);
  return rows;
}

/** Where the stitch holes are: each V's two holes at `s` (0 to 1), one either side; the V's point is `lead` ahead. */
function stitchLayout(count) {
  const step = 1 / count;
  return { step, lead: step * 0.62, holes: Array.from({ length: count }, (_, i) => (i + 0.25) * step) };
}

/** The band along the seam: the groove, the pillow and the punched holes, fine enough to hold them. */
function bandGeometry(GFX, count, st, detail) {
  const rows = bandRows(), nr = rows.length;
  const perStitch = Math.max(5, Math.round(10 * detail));
  const ns = count * perStitch;
  const { step } = stitchLayout(count);
  const holeR = 0.55 * MM, stepM = step * SEAM.length * R;
  const pos = new Float32Array(ns * nr * 3), uv = new Float32Array(ns * nr * 2), seamD = new Float32Array(ns * nr);
  const F = { P: [0, 0, 0], T: [0, 0, 0], N: [0, 0, 0] };
  for (let i = 0; i < ns; i++) {
    const s = i / ns;
    seamFrame(s, F);
    // The nearest stitch's holes, for the dimple each makes.
    const k = Math.round(s / step - 0.25);
    for (let j = 0; j < nr; j++) {
      const d = rows[j];
      let h = seamRelief(d, st);
      for (const kk of [k - 1, k, k + 1]) {
        const hs = (kk + 0.25) * step;
        const along = (s - hs) * SEAM.length * R;
        if (Math.abs(along) > stepM) continue;
        const across = Math.abs(d) - HOLE_OUT;
        h -= st.hole * Math.exp(-((along * along + across * across) / (holeR * holeR)));
      }
      const p = onSurface(s, d, R + h + 0.00002, F);
      const o = (i * nr + j);
      pos[o * 3] = p[0]; pos[o * 3 + 1] = p[1]; pos[o * 3 + 2] = p[2];
      uv[o * 2] = (s * SEAM.length * R) / PORE_TILE; uv[o * 2 + 1] = d / PORE_TILE;
      seamD[o] = d;
    }
  }
  const index = [];
  for (let i = 0; i < ns; i++) {
    const i2 = (i + 1) % ns;
    for (let j = 0; j < nr - 1; j++) {
      const a = i * nr + j, b = i2 * nr + j, c = a + 1, e = b + 1;
      index.push(a, c, b, b, c, e);
    }
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(pos, 3));
  g.setAttribute('uv', new GFX.BufferAttribute(uv, 2));
  g.setAttribute('color', new GFX.BufferAttribute(new Float32Array(pos.length), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // Outward facing: the band is wound so; check one triangle against its position and turn it if not.
  const nrm = g.getAttribute('normal');
  if (nrm.getX(0) * pos[0] + nrm.getY(0) * pos[1] + nrm.getZ(0) * pos[2] < 0) {
    for (let t = 0; t < index.length; t += 3) { const x = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = x; }
    g.setIndex(index);
    g.computeVertexNormals();
  }
  // The band's two edges meet the body: there its normals are the sphere's, so no line shows.
  for (let i = 0; i < ns; i++) {
    for (const j of [0, nr - 1]) {
      const o = i * nr + j, l = Math.hypot(pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]);
      nrm.setXYZ(o, pos[o * 3] / l, pos[o * 3 + 1] / l, pos[o * 3 + 2] / l);
    }
  }
  nrm.needsUpdate = true;
  g.userData = { seamD };
  return g;
}

/**
 * The stitches: for each V, two arms of thread, each from its hole up over the leather and down into the middle of the
 * seam ahead. A thread is two plies twisted together, a little flattened where it is drawn tight to the leather.
 * `colorOf(stitch, side)` says which thread (0 or 1) each arm is.
 */
function stitchGeometry(GFX, count, st, detail, which) {
  const { lead, holes } = stitchLayout(count);
  const along = Math.max(8, Math.round(16 * detail)), around = Math.max(6, Math.round(10 * detail));
  const arms = count * 2, per = (along + 1) * (around + 1);
  const pos = new Float32Array(arms * per * 3), nrm = new Float32Array(arms * per * 3), col = new Float32Array(arms * per * 3);
  const thread = new Float32Array(arms * per);
  const index = [];
  const rT = st.thread, rnd = random(count * 31 + 7);
  const F = { P: [0, 0, 0], T: [0, 0, 0], N: [0, 0, 0] };
  const centre = (u, s0, s1, side) => {
    const s = s0 + (s1 - s0) * u, d = side * HOLE_OUT * (1 - u);
    seamFrame(s, F);
    const lift = smooth(0, 0.16, u) * (1 - smooth(0.8, 1, u));
    // Up out of its hole, over the leather (pressed half into it), and down into the groove at the V's point.
    const h = seamRelief(d, st) + rT * (st.lift * lift - (1 - lift) * 1.3);
    return onSurface(s, d, R + h, F);
  };
  let arm = 0;
  for (let k = 0; k < count; k++) {
    const s0 = holes[k], s1 = s0 + lead;
    const tone = 0.93 + rnd() * 0.1;
    for (const side of [1, -1]) {
      const base = arm * per;
      const twist = (rnd() * Math.PI * 2);
      const pts = [];
      for (let a = 0; a <= along; a++) pts.push(centre(a / along, s0, s1, side));
      for (let a = 0; a <= along; a++) {
        const u = a / along, p = pts[a];
        const q0 = pts[Math.max(0, a - 1)], q1 = pts[Math.min(along, a + 1)];
        let tx = q1[0] - q0[0], ty = q1[1] - q0[1], tz = q1[2] - q0[2];
        let l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l;
        // Up is out of the ball; the side is square to both.
        l = Math.hypot(p[0], p[1], p[2]);
        let ux = p[0] / l, uy = p[1] / l, uz = p[2] / l;
        const dd = ux * tx + uy * ty + uz * tz;
        ux -= dd * tx; uy -= dd * ty; uz -= dd * tz;
        l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
        const sx = ty * uz - tz * uy, sy = tz * ux - tx * uz, sz = tx * uy - ty * ux;
        const lift = smooth(0, 0.16, u) * (1 - smooth(0.8, 1, u));
        const shade = (0.5 + 0.5 * lift) * tone;
        for (let b = 0; b <= around; b++) {
          const phi = (b / around) * Math.PI * 2;
          // Two plies: the round of the thread is lobed twice, and the lobes wind along it.
          const ply = 1 + 0.085 * Math.cos(2 * phi - u * Math.PI * 2 * 4.5 - twist);
          const cw = Math.cos(phi) * rT * 1.22 * ply, ch = Math.sin(phi) * rT * 0.78 * ply;
          const o = (base + a * (around + 1) + b) * 3;
          pos[o] = p[0] + sx * cw + ux * ch; pos[o + 1] = p[1] + sy * cw + uy * ch; pos[o + 2] = p[2] + sz * cw + uz * ch;
          let nx = sx * Math.cos(phi) / 1.22 + ux * Math.sin(phi) / 0.78, ny = sy * Math.cos(phi) / 1.22 + uy * Math.sin(phi) / 0.78, nz = sz * Math.cos(phi) / 1.22 + uz * Math.sin(phi) / 0.78;
          l = Math.hypot(nx, ny, nz);
          nrm[o] = nx / l; nrm[o + 1] = ny / l; nrm[o + 2] = nz / l;
          // The ply's crown catches more light than the groove between plies.
          const lit = shade * (0.88 + 0.12 * Math.cos(2 * phi - u * Math.PI * 2 * 4.5 - twist));
          col[o] = col[o + 1] = col[o + 2] = lit;
          thread[base + a * (around + 1) + b] = which(k, side);
        }
      }
      for (let a = 0; a < along; a++) {
        for (let b = 0; b < around; b++) {
          const i0 = base + a * (around + 1) + b, i1 = i0 + 1, i2 = i0 + around + 1, i3 = i2 + 1;
          index.push(i0, i2, i1, i1, i2, i3);
        }
      }
      arm++;
    }
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(pos, 3));
  g.setAttribute('normal', new GFX.BufferAttribute(nrm, 3));
  g.setAttribute('color', new GFX.BufferAttribute(col, 3));
  g.setIndex(index);
  // Each arm's winding is made the same way round: if the first faces in, all are turned.
  const p = pos, o = index;
  const ax = p[o[1] * 3] - p[o[0] * 3], ay = p[o[1] * 3 + 1] - p[o[0] * 3 + 1], az = p[o[1] * 3 + 2] - p[o[0] * 3 + 2];
  const bx = p[o[2] * 3] - p[o[0] * 3], by = p[o[2] * 3 + 1] - p[o[0] * 3 + 1], bz = p[o[2] * 3 + 2] - p[o[0] * 3 + 2];
  const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
  if (cx * nrm[o[0] * 3] + cy * nrm[o[0] * 3 + 1] + cz * nrm[o[0] * 3 + 2] < 0) {
    for (let t = 0; t < o.length; t += 3) { const x = o[t + 1]; o[t + 1] = o[t + 2]; o[t + 2] = x; }
    g.setIndex(o);
  }
  g.userData = { shade: Float32Array.from(col.filter((_, i) => i % 3 === 0)), thread };
  return g;
}

// ———————————————————————————————————————————————— the stamps

/** A patch of the sphere over lobe `lobe`, `w` by `h` meters, its text running along the cover's length (toward `partner`). */
function stampGeometry(GFX, lobe, partner, w, h) {
  const c = lobe.v;
  // Along the text: toward the cover's other lobe, on the surface; up on the stamp is square to that.
  let rx = partner.v[0] - c[0], ry = partner.v[1] - c[1], rz = partner.v[2] - c[2];
  const dd = rx * c[0] + ry * c[1] + rz * c[2];
  rx -= dd * c[0]; ry -= dd * c[1]; rz -= dd * c[2];
  let l = Math.hypot(rx, ry, rz); rx /= l; ry /= l; rz /= l;
  const ux = c[1] * rz - c[2] * ry, uy = c[2] * rx - c[0] * rz, uz = c[0] * ry - c[1] * rx;
  const nx = 24, ny = 16, pos = [], uv = [], nrm = [], index = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = (i / nx - 0.5) * w, y = (j / ny - 0.5) * h;
      let px = c[0] * R + rx * x + ux * y, py = c[1] * R + ry * x + uy * y, pz = c[2] * R + rz * x + uz * y;
      l = Math.hypot(px, py, pz);
      const r = R + 0.00004;
      pos.push((px / l) * r, (py / l) * r, (pz / l) * r);
      nrm.push(px / l, py / l, pz / l);
      uv.push(i / nx, j / ny);
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, cc = a + nx + 1, d = cc + 1;
    index.push(a, b, d, a, d, cc);
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  return g;
}

/** The maker's stamp: the name in an oval, OFFICIAL BALL over it, stars under. Null without a canvas. */
function paintStamp(GFX, { text, ink, mud, kind }) {
  if (typeof document === 'undefined' || !text) return null;
  const W = 768, H = 480, [c, ctx] = paintCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = ink; ctx.strokeStyle = ink;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (kind === 'maker') {
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.ellipse(W / 2, H / 2, W * 0.45, H * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(W / 2, H / 2, W * 0.42, H * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '700 40px "Helvetica Neue", Arial, sans-serif';
    ctx.letterSpacing = '8px';
    ctx.fillText('OFFICIAL BALL', W / 2, H * 0.27);
    const size = Math.min(150, (W * 0.72) / Math.max(3, text.length) * 1.7);
    ctx.font = `italic 900 ${size}px Georgia, "Times New Roman", serif`;
    ctx.letterSpacing = '2px';
    ctx.fillText(text.toUpperCase(), W / 2, H * 0.52);
    ctx.font = '700 34px Arial, sans-serif';
    ctx.letterSpacing = '18px';
    ctx.fillText('★ ★ ★', W / 2, H * 0.76);
  } else {
    // The other cover: a signed line over the center's make.
    ctx.lineWidth = 5;
    ctx.font = 'italic 400 96px "Brush Script MT", "Segoe Script", cursive';
    ctx.fillText(text, W / 2, H * 0.42);
    ctx.beginPath(); ctx.moveTo(W * 0.14, H * 0.6); ctx.lineTo(W * 0.86, H * 0.6); ctx.stroke();
    ctx.font = '700 34px "Helvetica Neue", Arial, sans-serif';
    ctx.letterSpacing = '5px';
    ctx.fillText('CUSHIONED CORK CENTER', W / 2, H * 0.74);
  }
  // Rubbed: the mud and the wear take the ink off in places.
  if (mud > 0) {
    ctx.globalCompositeOperation = 'destination-out';
    const rnd = random(991);
    for (let i = 0; i < 400 * mud; i++) {
      ctx.globalAlpha = 0.08 + rnd() * 0.25 * mud;
      ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 4 + rnd() * 26, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  return texture(GFX, c);
}

// ———————————————————————————————————————————————— the ball

/**
 * @param {object} GFX The engine's graphics API.
 * @param {object} [options]
 * @param {string} [options.palette] One of `BASEBALL_PALETTES`, the starting look (default 'official'); the options below override it.
 * @param {object} [options.colors] `{ leather, cover2, stitches, stitches2, ink }`, six-digit hex colors. `cover2` is the second cover
 *   (default the same leather), `stitches2` the second thread (for the 'split' and 'alternate' patterns).
 * @param {number} [options.stitches] How many double stitches (V's) round the seam, 40 to 160 (default 108).
 * @param {string} [options.pattern] How the threads are laid: `BASEBALL_STITCH_PATTERNS` (default 'solid').
 * @param {string} [options.style] The seam: `BASEBALL_SEAM_STYLES` (default 'raised').
 * @param {string|false} [options.label] The maker's name stamped on one cover (default 'Madness'); false for none.
 * @param {string|false} [options.signature] The name signed on the other cover (default 'R. Bat'); false for none.
 * @param {number} [options.mud] 0 to 1: the rubbing mud on the leather (default 0, white from the box).
 * @param {number} [options.wear] 0 to 1: scuffs and grass (default 0).
 * @param {number} [options.detail] Scales the meshes' density (default 1).
 */
export function createBaseball(GFX, options = {}) {
  if (!GFX?.Group || !GFX?.Mesh || !GFX?.MeshPhysicalMaterial) throw new TypeError('createBaseball requires the Madness Engine GFX module');
  const preset = options.palette ?? 'official';
  if (!Object.hasOwn(BASEBALL_PALETTES, preset)) throw new RangeError(`baseball: no palette called ${preset}; choose ${Object.keys(BASEBALL_PALETTES).join(', ')}`);
  const P = BASEBALL_PALETTES[preset];
  const given = options.colors ?? {};
  const colors = {
    leather: hex(given.leather ?? P.leather, 'leather'),
    cover2: hex(given.cover2 ?? P.cover2 ?? given.leather ?? P.leather, 'cover2'),
    stitches: hex(given.stitches ?? P.stitches, 'stitches'),
    stitches2: hex(given.stitches2 ?? P.stitches2 ?? given.stitches ?? P.stitches, 'stitches2'),
    ink: hex(given.ink ?? P.ink, 'ink'),
  };
  let count = options.stitches ?? BASEBALL_DIMENSIONS.stitches;
  let pattern = options.pattern ?? P.pattern;
  let style = options.style ?? P.style;
  let label = options.label ?? 'Madness';
  let signature = options.signature ?? 'R. Bat';
  let mud = options.mud ?? 0, wear = options.wear ?? 0;
  const detail = options.detail ?? 1;
  const checkCount = (n) => { if (!Number.isInteger(n) || n < 40 || n > 160) throw new RangeError('baseball: stitches must be a whole number from 40 to 160'); };
  const checkPattern = (p) => { if (!BASEBALL_STITCH_PATTERNS.includes(p)) throw new RangeError(`baseball: pattern is one of ${BASEBALL_STITCH_PATTERNS.join(', ')}`); };
  const checkStyle = (s) => { if (!BASEBALL_SEAM_STYLES.includes(s)) throw new RangeError(`baseball: style is one of ${BASEBALL_SEAM_STYLES.join(', ')}`); };
  const checkAmount = (v, name) => { if (!(v >= 0 && v <= 1)) throw new RangeError(`baseball: ${name} must be from 0 to 1`); };
  const checkText = (t, name) => { if (t !== false && typeof t !== 'string') throw new TypeError(`baseball: ${name} must be text, or false for none`); };
  checkCount(count); checkPattern(pattern); checkStyle(style); checkAmount(mud, 'mud'); checkAmount(wear, 'wear');
  checkText(label, 'label'); checkText(signature, 'signature');
  if (!Number.isFinite(detail) || detail <= 0) throw new RangeError('baseball: detail must be a positive number');

  const group = new GFX.Group();
  group.name = 'baseball';
  const pores = poreMap(GFX);
  const leatherMaterial = new GFX.MeshPhysicalMaterial({
    name: 'baseball leather', color: '#ffffff', vertexColors: true, roughness: 0.52, metalness: 0,
    clearcoat: 0.12, clearcoatRoughness: 0.45, sheen: 0.25, sheenColor: new GFX.Color('#ffffff'), sheenRoughness: 0.6,
    bumpMap: pores, bumpScale: 0.45,
  });
  const threadMaterials = [0, 1].map((i) => new GFX.MeshPhysicalMaterial({
    name: `baseball stitch thread ${i + 1}`, color: '#ffffff', vertexColors: true, roughness: 0.62, metalness: 0,
    sheen: 0.6, sheenColor: new GFX.Color('#ffffff'), sheenRoughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.5,
  }));
  const stampMaterial = (name) => new GFX.MeshPhysicalMaterial({
    name, color: '#ffffff', roughness: 0.48, metalness: 0, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const makerMaterial = stampMaterial('baseball stamp'), signedMaterial = stampMaterial('baseball signature');

  const mesh = (name, geometry, material) => {
    const m = new GFX.Mesh(geometry, material);
    m.name = name; m.castShadow = true; m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const bodyN = Math.max(24, Math.round(72 * detail));
  const body = mesh('leather covers', bodyGeometry(GFX, bodyN), leatherMaterial);
  let seam = null, stitches = [];

  // The two threads are one mesh each: the arms of each color, picked from the full set.
  const whichThread = (k, side) => (pattern === 'split' ? (side > 0 ? 0 : 1) : pattern === 'alternate' ? k % 2 : 0);
  function splitByThread(g) {
    const { thread } = g.userData, index = g.getIndex().array;
    return [0, 1].map((t) => {
      const keep = [];
      for (let i = 0; i < index.length; i += 3) if (thread[index[i]] === t) keep.push(index[i], index[i + 1], index[i + 2]);
      if (!keep.length) return null;
      const part = new GFX.BufferGeometry();
      for (const name of ['position', 'normal', 'color']) part.setAttribute(name, g.getAttribute(name));
      part.setIndex(keep);
      return part;
    });
  }
  function buildSeam() {
    if (seam) { group.remove(seam); seam.geometry.dispose(); }
    for (const s of stitches) { group.remove(s); s.geometry.dispose?.(); }
    const st = STYLE[style];
    seam = mesh('seam and stitch holes', bandGeometry(GFX, count, st, detail), leatherMaterial);
    const all = stitchGeometry(GFX, count, st, detail, whichThread);
    stitches = splitByThread(all).map((g, i) => (g ? mesh(`stitches, thread ${i + 1}`, g, threadMaterials[i]) : null)).filter(Boolean);
    colorLeather();
  }

  const look = {};
  function colorLeather() {
    Object.assign(look, {
      leatherLin: toLinear(GFX, colors.leather), cover2Lin: toLinear(GFX, colors.cover2), mudLin: toLinear(GFX, MUD),
      scuffLin: toLinear(GFX, SCUFF), grassLin: toLinear(GFX, GRASS), mud, wear,
    });
    const out = [0, 0, 0];
    for (const m of [body, seam]) {
      if (!m) continue;
      const p = m.geometry.getAttribute('position'), c = m.geometry.getAttribute('color'), D = m.geometry.userData.seamD;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z);
        leatherColor(GFX, look, x / l, y / l, z / l, D[i], out);
        c.setXYZ(i, out[0], out[1], out[2]);
      }
      c.needsUpdate = true;
    }
    threadMaterials[0].color.set(colors.stitches);
    threadMaterials[1].color.set(colors.stitches2);
    for (const t of threadMaterials) t.color.multiplyScalar(1 - 0.3 * mud - 0.12 * wear);
  }

  // The stamps: the maker's on cover A's biggest lobe, the signature on one of cover B's.
  const inA = LOBES.filter((l) => l.d > 0), inB = LOBES.filter((l) => l.d < 0);
  const lobeSize = Math.min(...LOBES.map((l) => Math.abs(l.d)));
  const stampW = Math.min(0.033, lobeSize * 1.15), stampH = stampW * 0.625;
  let maker = null, signed = null;
  if (typeof document !== 'undefined' && inA.length && inB.length) {
    maker = mesh('maker stamp', stampGeometry(GFX, inA[0], inA[1] ?? inB[0], stampW, stampH), makerMaterial);
    signed = mesh('signature', stampGeometry(GFX, inB[0], inB[1] ?? inA[0], stampW, stampH), signedMaterial);
    maker.castShadow = signed.castShadow = false;
    maker.renderOrder = signed.renderOrder = 2;
  }
  function paintStamps() {
    if (!maker) return;
    for (const [m, mat, text, kind] of [[maker, makerMaterial, label, 'maker'], [signed, signedMaterial, signature, 'signed']]) {
      mat.map?.dispose?.();
      mat.map = paintStamp(GFX, { text: text || '', ink: colors.ink, mud: Math.max(mud, wear * 0.7), kind });
      mat.opacity = 0.92 - 0.25 * mud;
      mat.needsUpdate = true;
      m.visible = Boolean(mat.map);
    }
  }

  buildSeam();
  paintStamps();

  const api = {
    group, body,
    get seam() { return seam; },
    get stitches() { return stitches; },
    get stamps() { return [maker, signed].filter(Boolean); },
    radius: R,
    holdAs: 'palm',
    dimensions: Object.freeze({ ...BASEBALL_DIMENSIONS, seamLength: BASEBALL_SEAM_LENGTH }),
    /** The spin axes, in the ball's own frame. */
    axes: AXES,
    /** A point on the seam (t from 0 to 1 round it, by length), on the ball's surface, in its own frame. */
    seamPoint(t) { const F = seamFrame(t); return F.P.map((v) => v * R); },
    /** How many times the seam crosses the plane square to `axis` (a unit vector in the ball's frame). */
    seamCrossings(axis) { return crossings(axis); },
    get colors() { return { ...colors }; },
    get stitchCount() { return count; },
    get pattern() { return pattern; },
    get style() { return style; },
    get mud() { return mud; },
    get wear() { return wear; },
    get label() { return label; },
    get signature() { return signature; },
    get info() {
      return {
        'Circumference': `${(BASEBALL_DIMENSIONS.circumference * 1000).toFixed(1)} mm (${(BASEBALL_DIMENSIONS.circumference * 39.3701).toFixed(3)} in)`,
        'Diameter': `${(R * 2000).toFixed(1)} mm`,
        'Weight': `${(BASEBALL_DIMENSIONS.mass * 1000).toFixed(0)} g (${(BASEBALL_DIMENSIONS.mass * 35.274).toFixed(2)} oz)`,
        'Seam': `${(BASEBALL_SEAM_LENGTH * 1000).toFixed(0)} mm, ${style}`,
        'Stitches': `${count} double (${pattern})`,
        'Leather': colors.leather === colors.cover2 ? colors.leather : `${colors.leather} / ${colors.cover2}`,
        'Thread': pattern === 'solid' ? colors.stitches : `${colors.stitches} / ${colors.stitches2}`,
        'Scale': '1 world unit = 1 meter',
      };
    },
    /** Any of `{ leather, cover2, stitches, stitches2, ink }`; `leather` alone recolors both covers unless `cover2` is given. */
    setColors(next = {}) {
      const two = colors.cover2 !== colors.leather;
      for (const key of ['leather', 'cover2', 'stitches', 'stitches2', 'ink']) if (next[key] !== undefined) colors[key] = hex(next[key], key);
      if (next.leather !== undefined && next.cover2 === undefined && !two) colors.cover2 = colors.leather;
      colorLeather();
      if (next.ink !== undefined) paintStamps();
      return api;
    },
    /** A palette from `BASEBALL_PALETTES`: its colors, pattern and seam all at once. */
    setPalette(name) {
      const p = BASEBALL_PALETTES[name];
      if (!p) throw new RangeError(`baseball: no palette called ${name}; choose ${Object.keys(BASEBALL_PALETTES).join(', ')}`);
      Object.assign(colors, { leather: p.leather, cover2: p.cover2 ?? p.leather, stitches: p.stitches, stitches2: p.stitches2 ?? p.stitches, ink: p.ink });
      if (p.pattern !== pattern || p.style !== style) api.setStitching({ pattern: p.pattern, style: p.style });
      else colorLeather();
      paintStamps();
      return api;
    },
    /** `{ count, pattern, style }`: the stitches round the seam, how the two threads are laid, and the seam's make. */
    setStitching({ count: n = count, pattern: p = pattern, style: s = style } = {}) {
      checkCount(n); checkPattern(p); checkStyle(s);
      const changed = n !== count || p !== pattern || s !== style;
      count = n; pattern = p; style = s;
      if (changed) buildSeam();
      return api;
    },
    /** How much rubbing mud is on it, 0 (white) to 1. */
    setMud(amount) { checkAmount(amount, 'mud'); mud = amount; colorLeather(); paintStamps(); return api; },
    /** Scuffs and grass, 0 (new) to 1 (a long afternoon). */
    setWear(amount) { checkAmount(amount, 'wear'); wear = amount; colorLeather(); paintStamps(); return api; },
    /** The maker's name stamped on the ball; false for none. */
    setLabel(text) { checkText(text, 'label'); label = text; paintStamps(); return api; },
    /** The name signed on the other cover; false for none. */
    setSignature(text) { checkText(text, 'signature'); signature = text; paintStamps(); return api; },
    dispose() {
      group.traverse((o) => o.geometry?.dispose?.());
      for (const m of [leatherMaterial, ...threadMaterials, makerMaterial, signedMaterial]) { if (m.map) m.map.dispose?.(); m.dispose?.(); }
    },
  };
  return api;
}
