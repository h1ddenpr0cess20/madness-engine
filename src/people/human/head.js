import { buildTeeth } from './teeth.js';
import { baseMesh } from './basemesh.js';
import { frameAt, Part, smooth } from './kit.js';
import { EYE, FACE } from './skeleton.js';

/**
 * What the head needs beyond the skin: the eyeballs (seen through the lids'
 * opening), the teeth and gums (built tooth by tooth, in teeth.js), the
 * tongue, lashes fitted to the lids, and
 * the mouth's corners given bones of their own, so the mouth can smile.
 */

const G = (t) => Math.exp(-t * t);

/**
 * Gives the mouth bones of its own: some of a face vertex's head and jaw
 * share goes to the corner it is near (so a smile pulls it), and to the lip
 * it is on (the upper lip on the head, the lower on the jaw), so the lips can
 * lift off the teeth, curl and round.
 */
export function withLipCorners(w, p) {
  const m = p[0] >= 0 ? 1 : -1, S = m > 0 ? 'L' : 'R';
  const c = FACE.lipCorner, M = FACE.mouth;
  const out = { ...w };
  const take = (from, to, k) => {
    if (k < 1e-3) return;
    let moved = 0;
    for (const b of from) if (out[b]) { const x = out[b] * k; out[b] -= x; moved += x; }
    if (moved > 0) out[to] = (out[to] ?? 0) + moved;
  };
  // The lips: in from the corners, up or down from the slit, on the front of the face.
  const front = smooth(M[2] - 0.028, M[2] - 0.012, p[2]);
  const across = G(p[0] / 0.019) * smooth(c[0] + 0.004, c[0] - 0.004, Math.abs(p[0]));
  take(['head'], 'lipUpper', 0.9 * across * front * G((p[1] - M[1] - 0.0055) / 0.0075) * smooth(M[1] - 0.001, M[1] + 0.001, p[1]));
  take(['jaw'], 'lipLower', 0.9 * across * front * G((p[1] - M[1] + 0.0065) / 0.008) * smooth(M[1] + 0.001, M[1] - 0.001, p[1]));
  const d = Math.hypot(p[0] - c[0] * m, (p[1] - c[1]) * 1.3, (p[2] - c[2]) * 1.5);
  take(['head', 'jaw', 'lipUpper', 'lipLower'], `lipCorner${S}`, 0.85 * G(d / 0.013) * smooth(0.06, 0.1, p[2]));
  return out;
}

/** The eyes: spheres looking down +z, the cornea's bulge over the iris, mapped so the iris is a disc in the middle of the texture. */
export function buildEyes(detail = 1) {
  const part = new Part('eyes', 'eye');
  const R = EYE.radius * 1.01, rows = Math.round(24 * Math.max(0.6, detail)), cols = Math.round(32 * Math.max(0.6, detail));
  for (const m of [1, -1]) {
    const c = [EYE.center[0] * m, EYE.center[1], EYE.center[2]];
    const yaw = -m * 0.018;
    const fwd = [Math.sin(yaw), 0, Math.cos(yaw)], right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = [0, 1, 0];
    part.grid(rows, cols, (i, j) => {
      const a = (i / rows) * Math.PI, b = (j / cols) * Math.PI * 2;
      // A steeper cap over the iris catches a light above the brow.
      const r = R + 0.0012 * smooth(0.48, 0, a);
      const p = frameAt(c, right, up, fwd, Math.sin(a) * Math.cos(b) * r, Math.sin(a) * Math.sin(b) * r, Math.cos(a) * r);
      // The texture's middle spread over the front, so the iris has texels to spare: radius √(a/π)/2.
      const k = 0.5 * Math.sqrt(a / Math.PI);
      return { p, uv: [0.5 + k * Math.cos(b), 0.5 + k * Math.sin(b)], w: { [m > 0 ? 'eyeL' : 'eyeR']: 1 }, tint: 1 - 0.3 * smooth(0.9, 1.6, a), zone: { zone: 'head', y: p[1], d: 0 } };
    });
  }
  return part;
}

/** One of the baked mesh's small surfaces (tongue) as a part, in `material`. */
function helperPart(name, material, tint = () => 1, shift = (p) => p) {
  const m = baseMesh();
  const s = m.surfaces[name];
  const part = new Part(name, material);
  const map = new Map();
  const at = (v) => {
    if (!map.has(v)) {
      const p = shift([m.position[v * 3], m.position[v * 3 + 1], m.position[v * 3 + 2]]);
      const w = {};
      for (let k = 0; k < 4; k++) { const x = m.weight[v * 4 + k]; if (x > 0) w[m.bones[m.bone[v * 4 + k]]] = (w[m.bones[m.bone[v * 4 + k]]] ?? 0) + x; }
      map.set(v, part.vertex(p, [0, 0], w, tint(p), null, { zone: 'head', y: p[1], d: 0 }));
    }
    return map.get(v);
  };
  for (let f = 0; f < s.v.length; f += 4) {
    const q = [at(s.v[f]), at(s.v[f + 1]), at(s.v[f + 2]), at(s.v[f + 3])];
    part.idx.push(q[0], q[1], q[2]);
    if (q[3] !== q[2]) part.idx.push(q[0], q[2], q[3]);
  }
  return part;
}

/** Individual tapered lashes. The two curves follow the baked lid margins
 * in millimeters, from the tear duct toward the temple. Attach to the lid,
 * never to the globe, so gaze and blinking are independent. */
export function buildLashes(detail = 1) {
  const part = new Part('lashes', 'lash');
  const upper = [[20, -2, 142], [24, 0, 144], [28, 1, 145], [32, 1.5, 145], [36, 1.3, 143], [40, 0.5, 141], [43, -1.5, 137]];
  const lower = [[20, -5, 142], [24, -5.8, 144], [28, -6, 144], [32, -6, 144], [36, -5.7, 143], [40, -4.7, 140], [43, -3, 137]];
  for (const m of [-1, 1]) for (const up of [true, false]) {
    const curve = up ? upper : lower;
    const count = Math.round((up ? 88 : 42) * (detail < 0.8 ? 0.6 : 1));
    const w = { [`lid${up ? 'Up' : 'Low'}${m > 0 ? 'L' : 'R'}`]: 1 };
    for (let k = 0; k < count; k++) {
      const u = (k + 0.5 + 0.28 * Math.sin(21 * k)) / count;
      const f = u * (curve.length - 1), a = Math.floor(f);
      const [x, y, z] = curve[a].map((v, j) => v + (curve[a + 1][j] - v) * (f - a));
      const length = (up ? 5.8 : 2.7) * (0.6 + 0.4 * Math.sin(2.6 * u)) * (1 + 0.18 * Math.sin(7 * k));
      const fan = u - 0.32 + 0.14 * Math.sin(13 * k);
      part.grid(3, 1, (i, j) => {
        const t = i / 3, d = length * t;
        const width = (up ? 0.42 : 0.29) * (1 - 0.95 * t) * (j - 0.5);
        const p = [m * (x + d * fan + width) / 1000, 1.66 + (y + d * (up ? 0.48 * t : -0.72)) / 1000, (z + d * (1 - 0.24 * t)) / 1000];
        return { p, w, zone: { zone: 'head', y: p[1], d: 0 } };
      });
    }
  }
  return part;
}

/** The teeth and gums of each jaw (built tooth by tooth), and the tongue. */
export function buildMouth(detail = 1) {
  const mouth = FACE.mouth;
  // Darker toward the back of the mouth.
  const back = (p) => 0.55 + 0.45 * smooth(mouth[2] - 0.05, mouth[2] - 0.01, p[2]);
  // The tongue's tip eased back a little, to lie behind the lower front teeth.
  const tip = (p) => [p[0], p[1], p[2] - 0.0035 * smooth(mouth[2] - 0.045, mouth[2] - 0.026, p[2])];
  return [...buildTeeth(detail), helperPart('tongue', 'tongue', back, tip)];
}
