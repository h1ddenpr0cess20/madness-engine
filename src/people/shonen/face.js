/**
 * A shonen figure's face reshaped (shonen.js's `setFace`): the outline of it, the nose, the eyes' size and set, the
 * brows, the mouth and the ears. All of it is one smooth bend of the space the head is in, so the skin and everything
 * lying on it or in it (the eyes, lashes, creases, mouth, scars) goes together, and still blinks and speaks. The noses
 * have lines of their own too, laid on the skin, as a drawn nose is mostly the few lines it is drawn with.
 *
 * The figures' heads are one head at their own sizes, so places on it are given in the fighter's meters: x from the
 * middle, y from the height of the eyes, z forward.
 */

/** What can be set of a face besides its styles, each from -1 to 1, 0 the figure's own. */
export const SHONEN_FACE = Object.freeze([
  'faceWidth', 'cheeks', 'jaw', 'chinWidth', 'chinLength',
  'noseWidth', 'noseLength', 'noseSize', 'noseBridge', 'noseTilt',
  'eyeSize', 'eyeSpacing', 'eyeTilt', 'browHeight', 'mouthWidth',
]);

/** The shapes a face can be (`setFace({ shape })`), as the sliders each is made of. */
const SHAPES = {
  own: {},
  oval: { cheeks: -0.3, jaw: -0.15, chinWidth: 0.35, chinLength: 0.3 },
  round: { faceWidth: 0.35, cheeks: 0.55, jaw: 0.6, chinWidth: 0.8, chinLength: -0.75 },
  square: { cheeks: 0.15, jaw: 1, chinWidth: 1.3, chinLength: 0.2 },
  heart: { faceWidth: 0.2, cheeks: 0.6, jaw: -0.7, chinWidth: -0.7, chinLength: 0.1 },
  long: { faceWidth: -0.7, cheeks: -0.4, jaw: 0.25, chinWidth: 0.5, chinLength: 1.2 },
  diamond: { cheeks: 0.7, jaw: -0.45, chinWidth: 0.7, chinLength: 0.6 },
  chiseled: { faceWidth: -0.1, cheeks: -0.5, jaw: 0.75, chinWidth: 0.9, chinLength: 0.8 },
};

/**
 * The noses (`setFace({ nose })`): the sliders each is made of, the lines it is drawn with (LINES), and whether it
 * keeps the figure's own shadow and glint (`marks`).
 */
const NOSES = {
  own: { marks: true },
  button: { form: { noseSize: -0.35, noseWidth: 0.5, noseLength: -0.6, noseTilt: 0.7 }, lines: ['smile'] },
  dot: { form: { noseSize: -0.9, noseLength: -0.2 }, lines: ['dot'] },
  snub: { form: { noseSize: 0.1, noseWidth: 0.4, noseLength: -0.4, noseTilt: 1.1 }, lines: ['nostrils'], marks: true },
  straight: { form: { noseSize: 0.3, noseWidth: -0.1, noseLength: 0.45, noseBridge: 0.8 }, lines: ['bridge', 'under'] },
  pointed: { form: { noseSize: 1.2, noseWidth: -0.6, noseLength: 0.2, noseBridge: 0.3 }, lines: ['wedge'] },
  broad: { form: { noseSize: 0.35, noseWidth: 1.4, noseLength: 0.15 }, lines: ['nostrils', 'wings'], marks: true },
  aquiline: { form: { noseSize: 0.7, noseWidth: 0.1, noseLength: 0.8, noseBridge: 1.4, noseTilt: -0.9 }, lines: ['bridge', 'nostrils'] },
};

export const SHONEN_FACES = Object.freeze(Object.keys(SHAPES));
export const SHONEN_NOSES = Object.freeze(Object.keys(NOSES));
/** The ears: the figure's own, or drawn up to a point. */
export const SHONEN_EARS = Object.freeze(['own', 'pointed']);

/** Whether nose `style` keeps the shadow and the glint modeled on the nose. */
export const keepsMarks = (style) => !!NOSES[style].marks;

// The lines, on the figure's own nose (its tip 41 mm under the eyes, its base 50), before it is reshaped: millimeters,
// each stroke's points and how thick it is at its middle (tapered to its ends).
const LINES = {
  dot: [[[[-1.4, -44], [0.4, -44.8], [2.2, -44.2]], 1.3]],
  smile: [[[[-4.4, -47], [-1.6, -49.2], [1.8, -49.2], [4.6, -47]], 1.0]],
  under: [[[[-2.6, -49.4], [1, -50.4], [6, -48.6]], 1.1]],
  bridge: [[[[8.2, -5], [5.6, -14], [4.6, -25], [5.2, -36], [8.6, -44]], 0.9]],
  wedge: [[[[2.2, -30], [4.4, -38], [7.4, -46], [3, -48.6], [-1.4, -48.4]], 1.1]],
  nostrils: [-1, 1].map((m) => [[[m * 2.8, -49.2], [m * 5, -49.3], [m * 7.6, -47.4]], 1.25]),
  wings: [-1, 1].map((m) => [[[m * 9.6, -48], [m * 11.6, -44.6], [m * 10.6, -40.4]], 0.9]),
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));
/** 0 at `a`, 1 at `b` (either way round), eased. */
const ease = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** 1 at 0, 0 from 1 on, smooth at both. */
const bump = (d) => { const s = Math.max(0, 1 - d * d); return s * s; };

/** Every slider of `face` ({ shape, nose, ears, and the sliders }), its styles' added in. */
export function slidersOf(face) {
  const shape = SHAPES[face.shape], nose = NOSES[face.nose].form ?? {};
  return Object.fromEntries(SHONEN_FACE.map((k) => [k, Math.min(1.6, Math.max(-1.6, face[k] + (shape[k] ?? 0) + (nose[k] ?? 0)))]));
}

/** How big the eyes are (their own, 1) for sliders `s`. */
export const eyeScale = (s) => 1 + s.eyeSize * 0.2;

/** Where the head is on a figure whose left eye turns about `eye`: its places to the fighter's meters, and back. */
export function headFrame(eye) {
  const k = eye[0] / 0.0335;
  return {
    k, eye,
    into: (p) => [p[0] / k, (p[1] - eye[1]) / k, (p[2] - eye[2]) / k + 0.0654],
    out: (p) => [p[0] * k, p[1] * k + eye[1], (p[2] - 0.0654) * k + eye[2]],
  };
}

/** The bend itself: a point of the head as modeled to where `face` puts it. Null if it moves nothing. */
export function bendOf(face, frame) {
  const s = slidersOf(face), pointed = face.ears === 'pointed';
  if (!pointed && SHONEN_FACE.every((k) => s[k] === 0)) return null;
  const size = eyeScale(s) - 1, turn = s.eyeTilt * 0.2;
  return (q) => {
    const p = frame.into(q);
    let [x, y, z] = p;
    const m = x < 0 ? -1 : 1, a = Math.abs(x);
    // The eyes: each made bigger, turned and moved about its middle, and what is round it carried along less and less
    // (nothing on the middle line, where the two meet).
    if (size || turn || s.eyeSpacing || s.browHeight) {
      const front = ease(0.02, 0.045, z) * ease(0, 0.012, a);
      const ex = a - 0.0375, d = Math.hypot(ex / 0.030, y / 0.021);
      const w = front * (1 - ease(1, 2.1, d));
      const c = Math.cos(turn * w), t = Math.sin(turn * w), k = 1 + size * w;
      x = m * (0.0375 + (ex * c - y * t) * k + s.eyeSpacing * 0.0045 * w);
      y = (ex * t + y * c) * k + s.browHeight * 0.006 * front * bump((p[1] - 0.026) / 0.02) * (1 - ease(0.05, 0.075, a));
      if (a === 0) x = 0;
    }
    // The outline: across, by how high on the face it is (the back of the head and the neck left alone).
    const fore = ease(-0.045, 0.02, p[2]), low = p[1];
    x *= 1 + s.faceWidth * 0.07 * (1 - ease(0.0, 0.05, low)) * ease(-0.05, 0.0, p[2])
      + fore * (s.cheeks * 0.09 * bump((low + 0.045) / 0.045) + s.jaw * 0.14 * bump((low + 0.084) / 0.06) * ease(0.005, 0.045, a)
        + s.chinWidth * 0.32 * bump((low + 0.112) / 0.036) * ease(0, 0.01, a) * (1 - ease(0.03, 0.055, a)));
    y -= s.chinLength * 0.013 * ease(-0.078, -0.108, low) * ease(0.0, 0.05, p[2]);
    // The mouth.
    x += p[0] * s.mouthWidth * 0.3 * bump((low + 0.077) / 0.02) * (1 - ease(0.022, 0.05, a)) * ease(0.02, 0.05, p[2]);
    // The nose: out, across, down, its bridge and the turn of its tip.
    if (p[2] > 0.06 && a < 0.03) {
      const up = low > -0.041 ? bump((low + 0.041) / 0.041) : bump((low + 0.041) / 0.013);
      const ridge = Math.exp(-((a / 0.0085) ** 2)), down = low > -0.045 ? 1 - ease(-0.045, 0, low) : 1 - ease(-0.049, -0.068, low);
      const by = 1 - ease(0.012, 0.028, a);
      z += (s.noseSize * 0.0085 * up + s.noseBridge * 0.0042 * bump((low + 0.019) / 0.022)) * ridge;
      x += p[0] * s.noseWidth * 0.42 * bump(a / 0.026) * bump((low + 0.043) / 0.02);
      y += (-s.noseLength * 0.0065 * down + s.noseTilt * 0.0032 * up * ridge) * by;
    }
    // An ear's top drawn up, out and back to a point.
    if (pointed) {
      const top = ease(-0.034, 0.004, low) * ease(0.088, 0.1, a) * bump((p[2] + 0.012) / 0.045);
      y += 0.034 * top * top; x += m * 0.012 * top; z -= 0.014 * top * top;
    }
    return frame.out([x, y, z]);
  };
}

/** `bend`, let go of by degrees where the skin is less the head's (`share`): down the neck. */
export const bendBy = (bend, p, share) => {
  const q = bend(p);
  return share >= 1 ? q : p.map((v, i) => v + (q[i] - v) * share);
};

/**
 * The lines of nose `style` as a part's rest data, laid on the skin (`body`, as modeled) of a head in `frame`, all on
 * bone `head`; null if it has none.
 */
export function noseLines(style, body, frame, head) {
  const strokes = (NOSES[style].lines ?? []).flatMap((n) => LINES[n]);
  if (!strokes.length) return null;
  const { position: P, normal: N, index: T } = body, near = [];
  const at = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
  for (let i = 0; i < T.length; i += 3) {
    const q = frame.into(at(T[i]));
    if (q[2] > 0.07 && Math.abs(q[0]) < 0.03 && q[1] > -0.07 && q[1] < 0.02) near.push(i);
  }
  // The skin before (x, y): the foremost triangle there, a hair's breadth out from it.
  const lay = (x, y) => {
    const [X, Y] = frame.out([x, y, 0]);
    let best = null;
    for (const i of near) {
      const [a, b, c] = [T[i], T[i + 1], T[i + 2]], [A, B, C] = [at(a), at(b), at(c)];
      const D = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
      if (Math.abs(D) < 1e-14) continue;
      const u = ((B[1] - C[1]) * (X - C[0]) + (C[0] - B[0]) * (Y - C[1])) / D, v = ((C[1] - A[1]) * (X - C[0]) + (A[0] - C[0]) * (Y - C[1])) / D, w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const z = u * A[2] + v * B[2] + w * C[2];
      if (best && z <= best.z) continue;
      best = { z, n: [0, 1, 2].map((j) => u * N[a * 3 + j] + v * N[b * 3 + j] + w * N[c * 3 + j]) };
    }
    const n = best?.n ?? [0, 0, 1], z = best?.z ?? 0, l = Math.hypot(...n) || 1;
    return { p: [X, Y, z].map((v, j) => v + (n[j] / l) * 0.0005), n: n.map((v) => v / l) };
  };
  const position = [], normal = [], index = [], ACROSS = 3;
  for (const [points, thick] of strokes) {
    // Through the points (a Catmull-Rom curve), a ribbon a few quads across, so it lies on the skin.
    const steps = (points.length - 1) * 8, get = (i) => points[Math.min(points.length - 1, Math.max(0, i))];
    const curve = (t) => {
      const i = Math.min(points.length - 2, Math.floor(t)), f = t - i, [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
      return [0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f ** 3));
    };
    const first = position.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * (points.length - 1), c = curve(t), e = curve(Math.min(points.length - 1, t + 0.01)), b = curve(Math.max(0, t - 0.01));
      const l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, side = [-(e[1] - b[1]) / l, (e[0] - b[0]) / l];
      const half = (thick / 2) * (0.12 + 0.88 * Math.sin((Math.PI * i) / steps) ** 0.7);
      for (let j = 0; j <= ACROSS; j++) {
        const o = half * ((2 * j) / ACROSS - 1), q = lay((c[0] + side[0] * o) / 1000, (c[1] + side[1] * o) / 1000);
        position.push(...q.p); normal.push(...q.n);
        if (i === steps || j === ACROSS) continue;
        const v = first + i * (ACROSS + 1) + j, w = v + ACROSS + 1;
        index.push(v, w, v + 1, v + 1, w, w + 1);
      }
    }
  }
  const count = position.length / 3, skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4);
  for (let v = 0; v < count; v++) { skinIndex[v * 4] = head; skinWeight[v * 4] = 1; }
  return {
    name: `nose lines ${style}`, material: 'umber', count, position: Float32Array.from(position), normal: Float32Array.from(normal),
    index: Uint16Array.from(index), skinIndex, skinWeight, uv: null, shape: undefined, delta: null, eyes: null,
  };
}
