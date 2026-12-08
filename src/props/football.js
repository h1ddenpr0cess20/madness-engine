/**
 * An American football at real size: four panels of pebble-grained leather sewn inside out, so each seam is a groove
 * between two puffed panels; along one seam a slit laced shut, eight cross laces over a long lace that runs under them
 * along the slit, through punched holes; the inflation valve; the maker's stamp; and, for the college look, a white
 * stripe round each end. The leather, the laces, the stripes, the ink, the number of laces, the stripes' layout, the
 * mud and the wear all change at any time; the panels can be two-toned (`leather2` on every other panel).
 *
 *     const ball = createFootball(GFX);                                     // the pro ball: brown, white laces
 *     scene.add(ball.group);
 *     ball.setColors({ leather: '#7a3f1d', laces: '#f4f1e8', stripes: '#ffffff' });
 *     ball.setStyle({ stripes: 'laces', laces: 8 });                        // college stripes on the two panels by the laces
 *     ball.setPalette('night');                                             // or a finished look from FOOTBALL_PALETTES
 *     ball.setMud(0.4).setWear(0.3);
 *
 * Dimensions are in meters: 11⅛ in long, 21⅛ in round the middle, 14½ ounces. It is centered on its
 * origin with its long axis (the spiral's spin axis) along z and the laces on top (+y).
 */
import { ballNoise } from './bowling-ball.js';
import { canvas as paintCanvas, random, texture } from '../textures/painters.js';

const IN = 0.0254;
export const FOOTBALL_DIMENSIONS = Object.freeze({
  length: 11.125 * IN,
  longCircumference: 28.25 * IN,
  shortCircumference: 21.125 * IN,
  mass: 0.411,
  laces: 8,
  unit: 'm',
});

/** Where the stripes are painted: none (the pro ball), on the two panels either side of the laces (college), or all round. */
export const FOOTBALL_STRIPES = Object.freeze(['none', 'laces', 'around']);

/** Finished looks. */
export const FOOTBALL_PALETTES = Object.freeze({
  pro: Object.freeze({ leather: '#6e3a1c', laces: '#f4f1e8', stripes: '#f4f1e8', ink: '#d9b44a', stripeLayout: 'none' }),
  college: Object.freeze({ leather: '#74401f', laces: '#f4f1e8', stripes: '#f7f5ef', ink: '#f2efe6', stripeLayout: 'laces' }),
  vintage: Object.freeze({ leather: '#9a6a3e', laces: '#e9dfc8', stripes: '#e9dfc8', ink: '#2c1a0e', stripeLayout: 'none' }),
  night: Object.freeze({ leather: '#2a2420', laces: '#f4f1e8', stripes: '#f4f1e8', ink: '#d9b44a', stripeLayout: 'around' }),
  youth: Object.freeze({ leather: '#8a4523', laces: '#ffffff', stripes: '#ffffff', ink: '#ffffff', stripeLayout: 'around' }),
  neon: Object.freeze({ leather: '#e9ff3b', laces: '#141414', stripes: '#141414', ink: '#141414', stripeLayout: 'laces' }),
  white: Object.freeze({ leather: '#eeeae0', laces: '#1d2f6b', stripes: '#b3202a', ink: '#1d2f6b', stripeLayout: 'laces' }),
  chrome: Object.freeze({ leather: '#3d4350', laces: '#39d0ff', stripes: '#39d0ff', ink: '#39d0ff', stripeLayout: 'around' }),
  team: Object.freeze({ leather: '#1d2f6b', leather2: '#e2b21c', laces: '#ffffff', stripes: '#ffffff', ink: '#ffffff', stripeLayout: 'none' }),
});

const MM = 0.001;
const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = (value, label) => { if (typeof value !== 'string' || !HEX.test(value)) throw new TypeError(`football: ${label} must be a six-digit hex color`); return value; };

// ———————————————————————————————————————————————— the shape

const HALF = FOOTBALL_DIMENSIONS.length / 2;
const RMAX = FOOTBALL_DIMENSIONS.shortCircumference / (2 * Math.PI);
/**
 * The profile: r = Rmax (1 − (z/L)²)^0.72 — rounder than a lemon through the middle, sharper than an ellipse at the
 * ends, closing to a point with only a hair of rounding. Fitted to the length and the short circumference; round the
 * seams the long way it comes to a little under 27¾ in (the regulation 28 is taken over the panels' crowns and laces).
 */
const P_EXP = 2, Q_EXP = 0.72;
const radiusAt = (z) => RMAX * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(z) / HALF), P_EXP)), Q_EXP);
const slopeAt = (z) => { const e = 1e-5; return (radiusAt(clamp(z + e, -HALF, HALF)) - radiusAt(clamp(z - e, -HALF, HALF))) / (2 * e); };

/** The long circumference of the profile as built, in meters. */
export const FOOTBALL_PROFILE_LENGTH = (() => {
  let p = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) {
    const z0 = -HALF + (2 * HALF * i) / n, z1 = -HALF + (2 * HALF * (i + 1)) / n;
    p += Math.hypot(z1 - z0, radiusAt(z1) - radiusAt(z0));
  }
  return 2 * p;
})();

/** The point on the leather at length `z`, angle `phi` round (0 at +x, π/2 at the laces on +y), `h` out along the normal. */
function surface(z, phi, h = 0) {
  const r = radiusAt(z), s = slopeAt(z), c = Math.cos(phi), sn = Math.sin(phi);
  const l = Math.hypot(1, s);
  const nr = 1 / l, nz = -s / l;
  return [c * (r + h * nr), sn * (r + h * nr), z + h * nz];
}

// ———————————————————————————————————————————————— the leather

const LACE_PHI = Math.PI / 2;
/** The seams, between the four panels, at these angles: one is the laced one. */
const SEAMS = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
const SEAM = { width: 1.25 * MM, depth: 1.1 * MM, puff: 0.75 * MM };
const SLIT = { width: 2.4 * MM, depth: 3.2 * MM };
const LACE = { spacing: 12.2 * MM, half: 15 * MM, width: 6.4 * MM, thick: 1.25 * MM, hole: 2.3 * MM };
const STRIPE = { from: 3 * IN, width: 1 * IN };
const VALVE = { z: -0.035, phi: Math.PI / 2 + 0.55, r: 3.2 * MM };

/** The z of each cross lace, centered along the ball. */
const laceZs = (count) => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * LACE.spacing);
/** The laced slit runs a lace's width past the first and last lace. */
const slitHalf = (count) => ((count - 1) / 2) * LACE.spacing + 9 * MM;

/** Angle from `phi` to the nearest seam, and which. */
function nearestSeam(phi) {
  let best = Infinity, which = 0;
  for (let i = 0; i < SEAMS.length; i++) {
    let d = phi - SEAMS[i];
    d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) < Math.abs(best)) { best = d; which = i; }
  }
  return { d: best, which };
}

/** How far the leather stands off the ideal shape at (z, phi): the panel's puff, the seam's groove, the slit, the lace holes, the valve. */
function relief(z, phi, count) {
  const r = Math.max(radiusAt(z), 1e-4);
  const { d, which } = nearestSeam(phi);
  const across = d * r;
  // Taper everything to nothing at the tips, where the panels gather.
  const tip = smooth(HALF, HALF - 0.012, Math.abs(z));
  // The panel puffs between its seams.
  const t = (((phi % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)) / (Math.PI / 2);
  let h = SEAM.puff * Math.sin(Math.PI * t) ** 0.6 * (r / RMAX) * tip;
  h -= SEAM.depth * Math.exp(-((across / SEAM.width) ** 2)) * tip;
  if (which === 1) {
    const end = slitHalf(count);
    const along = smooth(end, end - 4 * MM, Math.abs(z));
    h -= along * SLIT.depth * Math.exp(-((across / SLIT.width) ** 4));
    // The holes the laces go through, either side of the slit.
    for (const zl of laceZs(count)) {
      const dz = z - zl;
      if (Math.abs(dz) > 6 * MM) continue;
      for (const side of [-1, 1]) {
        const dx = across - side * LACE.half;
        h -= 1.4 * MM * Math.exp(-(((dz * dz + dx * dx) / (LACE.hole * LACE.hole)) ** 1.5));
      }
    }
  }
  // The valve: a little rubber disk sunk in its panel.
  const dv = Math.hypot(z - VALVE.z, Math.atan2(Math.sin(phi - VALVE.phi), Math.cos(phi - VALVE.phi)) * r);
  h -= 0.45 * MM * smooth(VALVE.r + 0.6 * MM, VALVE.r - 0.2 * MM, dv);
  return h;
}

/** A pebble-grain bump: round pebbles packed close, tileable. Null without a canvas. */
const pebbleCache = new WeakMap();
function pebbleMap(GFX) {
  if (typeof document === 'undefined') return null;
  if (pebbleCache.has(GFX)) return pebbleCache.get(GFX);
  const S = 512, [c, ctx] = paintCanvas(S), rnd = random(4471);
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(0, 0, S, S);
  const N = 22, cell = S / N;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5 + (rnd() - 0.5) * 0.7) * cell, y = (j + 0.5 + (rnd() - 0.5) * 0.7) * cell;
      const r = cell * (0.42 + rnd() * 0.16);
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(x + ox - r * 0.2, y + oy - r * 0.2, r * 0.1, x + ox, y + oy, r);
        g.addColorStop(0, '#f2f2f2'); g.addColorStop(0.55, '#b5b5b5'); g.addColorStop(1, 'rgba(60,60,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  const t = texture(GFX, c, { srgb: false, wrap: true });
  pebbleCache.set(GFX, t);
  return t;
}
/** Meters a repeat of the pebble map: 22 pebbles to 28 mm, the pebbles a little over a millimeter across. */
const PEBBLE_TILE = 0.028;

const toLinear = (GFX, h) => { const c = new GFX.Color(h); return [c.r, c.g, c.b]; };
const MUD = '#4f3b26', SCUFF = '#c7a27c', GRASS = '#4e6b2a';

/** Whether (z, phi) is under a painted stripe, 0 to 1 (a hair of softness at its edges). */
function stripeAt(z, phi, layout) {
  if (layout === 'none') return 0;
  const fromTip = HALF - Math.abs(z);
  const band = smooth(STRIPE.from - 0.25 * MM, STRIPE.from + 0.25 * MM, fromTip) * (1 - smooth(STRIPE.from + STRIPE.width - 0.25 * MM, STRIPE.from + STRIPE.width + 0.25 * MM, fromTip));
  if (layout === 'around') return band;
  // Only the two panels either side of the laces (between the seams at 0 and π).
  return phi > 0 && phi < Math.PI ? band : 0;
}

// ———————————————————————————————————————————————— the meshes

/** The leather: a grid round and along, close by the seams and the tips; its uvs run the pebbles at their own size. */
function leatherGeometry(GFX, count, detail) {
  const perPanel = Math.max(32, Math.round(128 * detail));
  const along = Math.max(80, Math.round(260 * detail));
  const cols = perPanel * 4;
  // Around: in each panel, closer together toward its seams.
  const phis = [];
  for (let p = 0; p < 4; p++) for (let i = 0; i < perPanel; i++) {
    const t = i / perPanel, w = t - (0.55 * Math.sin(2 * Math.PI * t)) / (2 * Math.PI);
    phis.push(p * Math.PI / 2 + w * Math.PI / 2);
  }
  phis.push(Math.PI * 2);
  // Along: closer together toward the tips, with rows on the stripes' edges so they are crisp.
  const zs = [];
  for (let j = 0; j <= along; j++) { const t = -1 + (2 * j) / along; zs.push(HALF * (0.72 * t + 0.28 * Math.sin((t * Math.PI) / 2))); }
  for (const e of [STRIPE.from, STRIPE.from + STRIPE.width]) for (const s of [-1, 1]) for (const o of [-0.3 * MM, 0.3 * MM]) zs.push(s * (HALF - e - o));
  zs.sort((a, b) => a - b);
  const rows = zs.length, n = cols + 1;
  const pos = new Float32Array(rows * n * 3), uv = new Float32Array(rows * n * 2), coords = new Float32Array(rows * n * 2);
  for (let j = 0; j < rows; j++) {
    const z = zs[j], r = radiusAt(z);
    for (let i = 0; i < n; i++) {
      const phi = phis[i], o = j * n + i;
      const p = surface(z, phi, r > 1e-6 ? relief(z, phi, count) : 0);
      pos[o * 3] = p[0]; pos[o * 3 + 1] = p[1]; pos[o * 3 + 2] = p[2];
      // Each panel its own uvs: across it by the arc at this length, along it by z.
      const local = phi - Math.floor(Math.min(phi, Math.PI * 2 - 1e-9) / (Math.PI / 2)) * (Math.PI / 2);
      uv[o * 2] = (local * Math.max(r, 0.004)) / PEBBLE_TILE;
      uv[o * 2 + 1] = z / PEBBLE_TILE;
      coords[o * 2] = z; coords[o * 2 + 1] = phi;
    }
  }
  const index = [];
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    index.push(a, b, d, a, d, c);
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(pos, 3));
  g.setAttribute('uv', new GFX.BufferAttribute(uv, 2));
  g.setAttribute('color', new GFX.BufferAttribute(new Float32Array(pos.length), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const nrm = g.getAttribute('normal');
  // Outward: check the middle of the ball and turn the winding if need be.
  const mid = Math.floor(rows / 2) * n;
  if (nrm.getX(mid) * pos[mid * 3] + nrm.getY(mid) * pos[mid * 3 + 1] < 0) {
    for (let t = 0; t < index.length; t += 3) { const x = index[t + 1]; index[t + 1] = index[t + 2]; index[t + 2] = x; }
    g.setIndex(index);
    g.computeVertexNormals();
  }
  // The wrap column (phi 0 and 2π) is one line: its two copies share a normal. The tips point along the axis.
  for (let j = 0; j < rows; j++) {
    const a = j * n, b = j * n + cols;
    const x = nrm.getX(a) + nrm.getX(b), y = nrm.getY(a) + nrm.getY(b), z = nrm.getZ(a) + nrm.getZ(b), l = Math.hypot(x, y, z) || 1;
    nrm.setXYZ(a, x / l, y / l, z / l); nrm.setXYZ(b, x / l, y / l, z / l);
  }
  for (const [j, s] of [[0, -1], [rows - 1, 1]]) for (let i = 0; i < n; i++) nrm.setXYZ(j * n + i, 0, 0, s);
  nrm.needsUpdate = true;
  g.userData = { coords };
  return g;
}

/**
 * A strip of lace along `path` (points on the ball, with the way out at each): a flat band, its edges rounded, thicker
 * in the middle than at its edges. The ends are tucked into the leather.
 */
function strip(path, width, thick, around, out) {
  const { pos, nrm, col, index } = out;
  const base = pos.length / 3;
  const m = path.length;
  for (let a = 0; a < m; a++) {
    const { p, up, shade } = path[a];
    const q0 = path[Math.max(0, a - 1)].p, q1 = path[Math.min(m - 1, a + 1)].p;
    let tx = q1[0] - q0[0], ty = q1[1] - q0[1], tz = q1[2] - q0[2];
    let l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l;
    let [ux, uy, uz] = up;
    const dd = ux * tx + uy * ty + uz * tz;
    ux -= dd * tx; uy -= dd * ty; uz -= dd * tz;
    l = Math.hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
    const sx = ty * uz - tz * uy, sy = tz * ux - tx * uz, sz = tx * uy - ty * ux;
    for (let b = 0; b <= around; b++) {
      const th = (b / around) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      // A superellipse: a flat band with rounded edges.
      const e = 0.35, cx = Math.sign(c) * Math.abs(c) ** e, cy = Math.sign(s) * Math.abs(s) ** e;
      const w = (width / 2) * cx, h = (thick / 2) * cy;
      pos.push(p[0] + sx * w + ux * h, p[1] + sy * w + uy * h, p[2] + sz * w + uz * h);
      let nx = sx * c / width + ux * s / thick, ny = sy * c / width + uy * s / thick, nz = sz * c / width + uz * s / thick;
      l = Math.hypot(nx, ny, nz) || 1;
      nrm.push(nx / l, ny / l, nz / l);
      // The top catches the light; the edges and the tucked ends are in shadow.
      const lit = shade * (0.78 + 0.22 * Math.max(0, s));
      col.push(lit, lit, lit);
    }
  }
  for (let a = 0; a < m - 1; a++) for (let b = 0; b < around; b++) {
    const i0 = base + a * (around + 1) + b, i1 = i0 + 1, i2 = i0 + around + 1, i3 = i2 + 1;
    index.push(i0, i2, i1, i1, i2, i3);
  }
}

/** The laces: the long one under, along the slit, and `count` cross laces over it from hole to hole. */
function laceGeometry(GFX, count, detail) {
  const out = { pos: [], nrm: [], col: [], index: [] };
  const around = Math.max(8, Math.round(14 * detail));
  const steps = Math.max(10, Math.round(26 * detail));
  const zl = laceZs(count), end = slitHalf(count) - 2 * MM;
  const outward = (z, phi) => { const a = surface(z, phi, 0), b = surface(z, phi, 1); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; };
  // The long lace: in the slit, just proud of the leather, diving into the slit at each end.
  const spine = [];
  for (let i = 0; i <= steps * 3; i++) {
    const z = -end + (2 * end * i) / (steps * 3);
    const dive = smooth(end, end - 5 * MM, Math.abs(z));
    spine.push({ p: surface(z, LACE_PHI, relief(z, LACE_PHI, count) * 0 + LACE.thick * 0.2 * dive - (1 - dive) * 2.5 * MM), up: outward(z, LACE_PHI), shade: 0.55 + 0.4 * dive });
  }
  strip(spine, LACE.width * 0.82, LACE.thick * 0.9, around, out);
  // The cross laces: up out of one hole, over the long lace, down into the other.
  for (const z of zl) {
    const path = [];
    const r = radiusAt(z);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, across = (u * 2 - 1) * LACE.half;
      const phi = LACE_PHI + across / r;
      const lift = smooth(0, 0.14, u) * (1 - smooth(0.86, 1, u));
      const over = Math.exp(-((across / (5.5 * MM)) ** 2));
      const h = (LACE.thick * 0.55 + over * LACE.thick * 0.85) * lift - (1 - lift) * 2.2 * MM;
      // Laid over the puff of the panels, not into the groove.
      const ground = Math.max(relief(z, phi, count), -0.2 * MM);
      path.push({ p: surface(z, phi, ground * lift + h), up: outward(z, phi), shade: 0.6 + 0.4 * lift });
    }
    strip(path, LACE.width, LACE.thick, around, out);
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(out.pos), 3));
  g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(out.nrm), 3));
  g.setAttribute('color', new GFX.BufferAttribute(new Float32Array(out.col), 3));
  g.setIndex(out.index);
  return g;
}

/** A patch of the leather at (z, phi), `w` along the ball by `h` round it, for a stamp. */
function stampGeometry(GFX, z0, phi0, w, h, count) {
  const nx = 28, ny = 14, pos = [], uv = [], nrm = [], index = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const z = z0 + (i / nx - 0.5) * w, phi = phi0 - ((j / ny - 0.5) * h) / radiusAt(z);
    const p = surface(z, phi, relief(z, phi, count) + 0.05 * MM), q = surface(z, phi, relief(z, phi, count) + 1);
    pos.push(...p);
    const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    nrm.push((q[0] - p[0]) / l, (q[1] - p[1]) / l, (q[2] - p[2]) / l);
    uv.push(i / nx, j / ny);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    index.push(a, b, d, a, d, c);
  }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  // Facing out.
  const p = g.getAttribute('position'), o = index;
  const ax = p.getX(o[1]) - p.getX(o[0]), ay = p.getY(o[1]) - p.getY(o[0]), az = p.getZ(o[1]) - p.getZ(o[0]);
  const bx = p.getX(o[2]) - p.getX(o[0]), by = p.getY(o[2]) - p.getY(o[0]), bz = p.getZ(o[2]) - p.getZ(o[0]);
  if ((ay * bz - az * by) * nrm[0] + (az * bx - ax * bz) * nrm[1] + (ax * by - ay * bx) * nrm[2] < 0) {
    for (let t = 0; t < o.length; t += 3) { const x = o[t + 1]; o[t + 1] = o[t + 2]; o[t + 2] = x; }
    g.setIndex(o);
  }
  return g;
}

/** The maker's stamp, or the other side's line: painted in the ink. Null without a canvas. */
function paintStamp(GFX, { text, sub, ink, rub }) {
  if (typeof document === 'undefined' || !text) return null;
  const W = 1024, H = 384, [c, ctx] = paintCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = ink; ctx.strokeStyle = ink;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.ellipse(W / 2, H / 2, W * 0.46, H * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
  const size = Math.min(150, (W * 0.78) / Math.max(4, text.length) * 1.65);
  ctx.font = `italic 900 ${size}px Georgia, "Times New Roman", serif`;
  ctx.fillText(text.toUpperCase(), W / 2, H * 0.44);
  ctx.font = '700 38px "Helvetica Neue", Arial, sans-serif';
  ctx.letterSpacing = '10px';
  ctx.fillText(sub, W / 2, H * 0.74);
  if (rub > 0) {
    ctx.globalCompositeOperation = 'destination-out';
    const rnd = random(313);
    for (let i = 0; i < 500 * rub; i++) {
      ctx.globalAlpha = 0.1 + rnd() * 0.3 * rub;
      ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 3 + rnd() * 22, 0, Math.PI * 2); ctx.fill();
    }
  }
  return texture(GFX, c);
}

// ———————————————————————————————————————————————— the ball

/**
 * @param {object} GFX The engine's graphics API.
 * @param {object} [options]
 * @param {string} [options.palette] One of `FOOTBALL_PALETTES` (default 'pro'); the options below override it.
 * @param {object} [options.colors] `{ leather, leather2, laces, stripes, ink }`, six-digit hex colors; `leather2` is every
 *   other panel (default the same leather).
 * @param {string} [options.stripes] `FOOTBALL_STRIPES`: none, laces (the two panels by the laces) or around.
 * @param {number} [options.laces] How many cross laces, 6 to 12 (default 8).
 * @param {string|false} [options.label] The maker's name stamped on a side panel (default 'Madness'); false for none.
 * @param {number} [options.mud] 0 to 1 (default 0).
 * @param {number} [options.wear] 0 to 1: scuffs, the pebbles rubbed shiny, grass (default 0).
 * @param {number} [options.detail] Scales the meshes' density (default 1).
 */
export function createFootball(GFX, options = {}) {
  if (!GFX?.Group || !GFX?.Mesh || !GFX?.MeshPhysicalMaterial) throw new TypeError('createFootball requires the Madness Engine GFX module');
  const preset = options.palette ?? 'pro';
  if (!Object.hasOwn(FOOTBALL_PALETTES, preset)) throw new RangeError(`football: no palette called ${preset}; choose ${Object.keys(FOOTBALL_PALETTES).join(', ')}`);
  const P = FOOTBALL_PALETTES[preset];
  const given = options.colors ?? {};
  const colors = {
    leather: hex(given.leather ?? P.leather, 'leather'),
    leather2: hex(given.leather2 ?? P.leather2 ?? given.leather ?? P.leather, 'leather2'),
    laces: hex(given.laces ?? P.laces, 'laces'),
    stripes: hex(given.stripes ?? P.stripes, 'stripes'), ink: hex(given.ink ?? P.ink, 'ink'),
  };
  let layout = options.stripes ?? P.stripeLayout;
  let count = options.laces ?? FOOTBALL_DIMENSIONS.laces;
  let label = options.label ?? 'Madness';
  let mud = options.mud ?? 0, wear = options.wear ?? 0;
  const detail = options.detail ?? 1;
  const checkLayout = (v) => { if (!FOOTBALL_STRIPES.includes(v)) throw new RangeError(`football: stripes is one of ${FOOTBALL_STRIPES.join(', ')}`); };
  const checkCount = (n) => { if (!Number.isInteger(n) || n < 6 || n > 12) throw new RangeError('football: laces must be a whole number from 6 to 12'); };
  const checkAmount = (v, name) => { if (!(v >= 0 && v <= 1)) throw new RangeError(`football: ${name} must be from 0 to 1`); };
  const checkText = (t) => { if (t !== false && typeof t !== 'string') throw new TypeError('football: label must be text, or false for none'); };
  checkLayout(layout); checkCount(count); checkAmount(mud, 'mud'); checkAmount(wear, 'wear'); checkText(label);
  if (!Number.isFinite(detail) || detail <= 0) throw new RangeError('football: detail must be a positive number');

  const group = new GFX.Group();
  group.name = 'football';
  const leatherMaterial = new GFX.MeshPhysicalMaterial({
    name: 'football pebbled leather', color: '#ffffff', vertexColors: true, roughness: 0.55, metalness: 0,
    clearcoat: 0.2, clearcoatRoughness: 0.4, sheen: 0.3, sheenColor: new GFX.Color('#ffd9b8'), sheenRoughness: 0.55,
    bumpMap: pebbleMap(GFX), bumpScale: 0.6,
  });
  const laceMaterial = new GFX.MeshPhysicalMaterial({
    name: 'football laces', color: colors.laces, vertexColors: true, roughness: 0.45, metalness: 0,
    clearcoat: 0.25, clearcoatRoughness: 0.35, sheen: 0.2, sheenColor: new GFX.Color('#ffffff'),
  });
  const stampMaterial = (name) => new GFX.MeshPhysicalMaterial({
    name, color: '#ffffff', roughness: 0.4, metalness: 0.25, clearcoat: 0.4, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const makerMaterial = stampMaterial('football stamp'), backMaterial = stampMaterial('football stamp, other side');
  const mesh = (name, geometry, material) => {
    const m = new GFX.Mesh(geometry, material);
    m.name = name; m.castShadow = true; m.receiveShadow = true;
    group.add(m);
    return m;
  };

  let leather = null, laces = null;
  const look = {};
  function colorLeather() {
    Object.assign(look, {
      leather: toLinear(GFX, colors.leather), leather2: toLinear(GFX, colors.leather2), stripe: toLinear(GFX, colors.stripes), mud: toLinear(GFX, MUD),
      scuff: toLinear(GFX, SCUFF), grass: toLinear(GFX, GRASS),
    });
    const g = leather.geometry, c = g.getAttribute('color'), { coords } = g.userData, p = g.getAttribute('position');
    const end = slitHalf(count);
    for (let i = 0; i < c.count; i++) {
      const z = coords[i * 2], phi = coords[i * 2 + 1];
      const x = p.getX(i) / RMAX, y = p.getY(i) / RMAX, zz = p.getZ(i) / RMAX;
      // Panels 0 and 2 (either side of the seam at +x / −x) are the leather; 1 and 3 the second leather.
      const panel = Math.floor((((phi % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2)) % 4;
      let [r, gg, b] = panel % 2 ? look.leather2 : look.leather;
      const mottle = 0.93 + 0.14 * ballNoise(x * 6 + 1, y * 6 + 4, zz * 6);
      r *= mottle; gg *= mottle; b *= mottle;
      const s = stripeAt(z, phi, layout);
      r += (look.stripe[0] - r) * s; gg += (look.stripe[1] - gg) * s; b += (look.stripe[2] - b) * s;
      if (mud > 0) {
        const k = mud * (0.45 + 0.55 * ballNoise(x * 2.4 + 7, y * 2.4, zz * 2.4 + 3)) * 0.8;
        r += (look.mud[0] - r) * k; gg += (look.mud[1] - gg) * k; b += (look.mud[2] - b) * k;
      }
      if (wear > 0) {
        const n = ballNoise(x * 5.1 + 3, y * 5.1 + 8, zz * 5.1 + 2);
        const sc = smooth(0.74 - wear * 0.15, 0.84 - wear * 0.15, n) * wear * 0.55;
        r += (look.scuff[0] - r) * sc; gg += (look.scuff[1] - gg) * sc; b += (look.scuff[2] - b) * sc;
        const gs = smooth(0.8, 0.9, ballNoise(x * 1.7 + 13, y * 1.7 + 6, zz * 1.7 + 9)) * wear * 0.5;
        r += (look.grass[0] - r) * gs; gg += (look.grass[1] - gg) * gs; b += (look.grass[2] - b) * gs;
      }
      // The seams' grooves, the slit's dark inside, the holes and the valve.
      const rad = Math.max(radiusAt(z), 1e-4), { d, which } = nearestSeam(phi), across = d * rad;
      let shade = 1 - 0.45 * Math.exp(-((across / (1.6 * MM)) ** 2));
      if (which === 1 && Math.abs(z) < end) shade *= 1 - 0.85 * Math.exp(-((across / (2.6 * MM)) ** 4)) * smooth(end, end - 3 * MM, Math.abs(z));
      if (which === 1) for (const zl of laceZs(count)) for (const side of [-1, 1]) {
        const q = Math.hypot(z - zl, across - side * LACE.half);
        shade *= 1 - 0.7 * Math.exp(-((q / LACE.hole) ** 4));
      }
      const dv = Math.hypot(z - VALVE.z, Math.atan2(Math.sin(phi - VALVE.phi), Math.cos(phi - VALVE.phi)) * rad);
      if (dv < VALVE.r + 0.6 * MM) { const k = smooth(VALVE.r + 0.6 * MM, VALVE.r, dv); r += (0.02 - r) * k; gg += (0.02 - gg) * k; b += (0.02 - b) * k; }
      if (dv < 1.1 * MM) shade *= 0.4;
      c.setXYZ(i, r * shade, gg * shade, b * shade);
    }
    c.needsUpdate = true;
    laceMaterial.color.set(colors.laces).multiplyScalar(1 - 0.35 * mud - 0.1 * wear);
    // Worn leather goes a little shiny on the pebbles' tops.
    leatherMaterial.roughness = 0.55 - 0.12 * wear;
  }
  function build() {
    for (const m of [leather, laces]) if (m) { group.remove(m); m.geometry.dispose(); }
    leather = mesh('pebbled leather panels', leatherGeometry(GFX, count, detail), leatherMaterial);
    laces = mesh('laces', laceGeometry(GFX, count, detail), laceMaterial);
    colorLeather();
  }
  build();

  // The stamps: the maker's on the panel to the left of the laces, the size on the panel opposite it.
  let maker = null, back = null;
  if (typeof document !== 'undefined') {
    maker = mesh('maker stamp', stampGeometry(GFX, 0.004, Math.PI * 0.75, 0.072, 0.027, count), makerMaterial);
    back = mesh('size stamp', stampGeometry(GFX, -0.004, -Math.PI * 0.25, 0.064, 0.024, count), backMaterial);
    maker.castShadow = back.castShadow = false;
    maker.renderOrder = back.renderOrder = 2;
  }
  function paintStamps() {
    if (!maker) return;
    const rub = Math.max(mud, wear * 0.8);
    for (const [m, mat, text, sub] of [[maker, makerMaterial, label, 'OFFICIAL SIZE'], [back, backMaterial, label ? 'Pro Grip' : false, 'GENUINE LEATHER']]) {
      mat.map?.dispose?.();
      mat.map = paintStamp(GFX, { text: text || '', sub, ink: colors.ink, rub });
      mat.needsUpdate = true;
      m.visible = Boolean(mat.map);
    }
  }
  paintStamps();

  const api = {
    group,
    get leather() { return leather; },
    get laces() { return laces; },
    get stamps() { return [maker, back].filter(Boolean); },
    holdAs: 'palm',
    dimensions: Object.freeze({ ...FOOTBALL_DIMENSIONS, maxRadius: RMAX, profileLength: FOOTBALL_PROFILE_LENGTH }),
    /** The spiral's spin axis, in the ball's own frame. */
    axis: Object.freeze([0, 0, 1]),
    /** The radius of the ball at `z` along its axis. */
    radiusAt,
    get colors() { return { ...colors }; },
    get stripes() { return layout; },
    get laceCount() { return count; },
    get mud() { return mud; },
    get wear() { return wear; },
    get label() { return label; },
    get info() {
      return {
        'Length': `${(FOOTBALL_DIMENSIONS.length * 1000).toFixed(0)} mm (${(FOOTBALL_DIMENSIONS.length / IN).toFixed(3)} in)`,
        'Long circumference': `${(FOOTBALL_PROFILE_LENGTH / IN).toFixed(2)} in`,
        'Short circumference': `${(FOOTBALL_DIMENSIONS.shortCircumference / IN).toFixed(3)} in`,
        'Weight': `${(FOOTBALL_DIMENSIONS.mass * 1000).toFixed(0)} g (${(FOOTBALL_DIMENSIONS.mass * 35.274).toFixed(1)} oz)`,
        'Laces': `${count} cross laces over one long lace`,
        'Stripes': layout,
        'Leather': colors.leather === colors.leather2 ? colors.leather : `${colors.leather} / ${colors.leather2}`,
        'Scale': '1 world unit = 1 meter',
      };
    },
    /** Any of `{ leather, leather2, laces, stripes, ink }`; `leather` alone recolors every panel unless they are two-toned. */
    setColors(next = {}) {
      const two = colors.leather2 !== colors.leather;
      for (const key of ['leather', 'leather2', 'laces', 'stripes', 'ink']) if (next[key] !== undefined) colors[key] = hex(next[key], key);
      if (next.leather !== undefined && next.leather2 === undefined && !two) colors.leather2 = colors.leather;
      colorLeather();
      if (next.ink !== undefined) paintStamps();
      return api;
    },
    /** `{ stripes, laces }`: where the stripes are painted, and how many cross laces. */
    setStyle({ stripes = layout, laces: n = count } = {}) {
      checkLayout(stripes); checkCount(n);
      layout = stripes;
      if (n !== count) { count = n; build(); } else colorLeather();
      return api;
    },
    setPalette(name) {
      const p = FOOTBALL_PALETTES[name];
      if (!p) throw new RangeError(`football: no palette called ${name}; choose ${Object.keys(FOOTBALL_PALETTES).join(', ')}`);
      Object.assign(colors, { leather: p.leather, leather2: p.leather2 ?? p.leather, laces: p.laces, stripes: p.stripes, ink: p.ink });
      layout = p.stripeLayout;
      colorLeather();
      paintStamps();
      return api;
    },
    setMud(amount) { checkAmount(amount, 'mud'); mud = amount; colorLeather(); paintStamps(); return api; },
    setWear(amount) { checkAmount(amount, 'wear'); wear = amount; colorLeather(); paintStamps(); return api; },
    setLabel(text) { checkText(text); label = text; paintStamps(); return api; },
    dispose() {
      group.traverse((o) => o.geometry?.dispose?.());
      for (const m of [leatherMaterial, laceMaterial, makerMaterial, backMaterial]) { if (m.map && m !== leatherMaterial) m.map.dispose?.(); m.dispose?.(); }
    },
  };
  return api;
}
