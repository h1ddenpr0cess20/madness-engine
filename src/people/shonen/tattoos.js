/**
 * Tattoos for any shonen figure (shonen.js's `setTattoos`): where one can go and what it can be of. Each is drawn in lines and flat fills and
 * cut to the triangles of the skin it is on, so it lies in the skin and bends with it. Clothes cover it, as they would.
 */
import { TYPEFACES } from '../../models/typefaces.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => a.map((v, i) => v - b[i]);

// ———————————————————————————————————————————————— drawing: in a square from -1 to 1, y up; INK over COLOR

const INK = 'tattoo', COLOR = 'tattooColor';
/** The triangles of closed outline `pts`, by clipping its ears. */
function fillOf(pts) {
  const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), left = pts.map((_, i) => i), tris = [];
  if (area < 0) left.reverse();
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = left.length * left.length;
  while (left.length > 3 && guard-- > 0) {
    let cut = false;
    for (let i = 0; i < left.length; i++) {
      const [a, b, c] = [left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]], [A, B, C] = [pts[a], pts[b], pts[c]];
      if (turn(A, B, C) <= 1e-12) continue;
      if (left.some((v) => v !== a && v !== b && v !== c && turn(A, B, pts[v]) > 1e-12 && turn(B, C, pts[v]) > 1e-12 && turn(C, A, pts[v]) > 1e-12)) continue;
      tris.push([A, B, C]); left.splice(i, 1); cut = true;
      break;
    }
    if (!cut) left.splice(0, 1);
  }
  if (left.length === 3) tris.push(left.map((v) => pts[v]));
  return tris;
}
/** A curve through `list` (closed, if `loop`), `n` points to a span. */
function curve(list, loop = false, n = 6) {
  const N = list.length, at = (i) => (loop ? list[(i + N) % N] : list[clamp(i, 0, N - 1)]), out = [];
  for (let i = 0; i < (loop ? N : N - 1); i++) for (let q = 0; q < n; q++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], t = q / n;
    out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
  }
  if (!loop) out.push(list[N - 1]);
  return out;
}
/** A line along `path`, `w` to either side of it (a number, or by how far along), rounded off at its ends. */
function line(path, w = 0.035, loop = false) {
  const N = path.length, wide = typeof w === 'number' ? () => w : w, tris = [], L = [], R = [];
  for (let i = 0; i < N; i++) {
    const a = path[loop ? (i + N - 1) % N : Math.max(0, i - 1)], b = path[loop ? (i + 1) % N : Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, h = wide(N > 1 ? i / (N - 1) : 0);
    const n = [(-(b[1] - a[1]) / l) * h, ((b[0] - a[0]) / l) * h];
    L.push([path[i][0] + n[0], path[i][1] + n[1]]); R.push([path[i][0] - n[0], path[i][1] - n[1]]);
  }
  for (let i = 0; i < (loop ? N : N - 1); i++) { const j = (i + 1) % N; tris.push([L[i], R[i], R[j]], [L[i], R[j], L[j]]); }
  if (!loop) for (const i of [0, N - 1]) if (wide(i ? 1 : 0) > 0.012) tris.push(...disc(path[i], wide(i ? 1 : 0), 10));
  return tris;
}
const arc = ([x, y], r, a = 0, b = TAU, n = 24, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const g = mix(a, b, i / n); return [x + Math.cos(g) * r, y + Math.sin(g) * ry]; });
const disc = (c, r, n = 18, ry = r) => { const e = arc(c, r, 0, TAU, n, ry); return Array.from({ length: n }, (_, i) => [c, e[i], e[i + 1]]); };
const flip = (pts) => pts.map(([x, y]) => [-x, y]);
const moved = (tris, [x, y], k = 1, turn = 0) => { const c = Math.cos(turn) * k, s = Math.sin(turn) * k; return tris.map((t) => t.map(([a, b]) => [x + a * c - b * s, y + a * s + b * c])); };
const taper = (w) => (t) => w * Math.sin(Math.PI * clamp(t, 0.02, 0.98)) ** 0.6;
const thin = (w) => (t) => w * (1 - t) ** 0.8;
const closed = (pts, w = 0.035) => line(pts, w, true);
const star = (r, inner, n = 5, turn = 0) => Array.from({ length: n * 2 }, (_, i) => { const g = Math.PI / 2 + turn + (i * Math.PI) / n, q = i % 2 ? inner : r; return [Math.cos(g) * q, Math.sin(g) * q]; });

/** What each is of: `{ ink, color }`, triangles in the square. */
const DRAWN = {
  heart() {
    const edge = Array.from({ length: 48 }, (_, i) => { const t = (i / 48) * TAU; return [0.056 * 16 * Math.sin(t) ** 3, 0.056 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + 0.08]; });
    return { color: fillOf(edge), ink: [...closed(edge, 0.05), ...line(arc([-0.42, 0.40], 0.24, 1.7, 3.1, 8), taper(0.035))] };
  },
  dagger() {
    const blade = [[-0.13, 0.36], [-0.12, -0.55], [0, -0.98], [0.12, -0.55], [0.13, 0.36]];
    return {
      color: [...disc([0, 0.93], 0.075, 14), ...disc([0, 0.44], 0.07, 12)],
      ink: [...closed(blade, 0.026), ...fillOf([[0, 0.36], [0, -0.95], [0.12, -0.55], [0.13, 0.36]]), ...line(curve([[-0.44, 0.52], [-0.30, 0.43], [0, 0.41], [0.30, 0.43], [0.44, 0.52]]), 0.052), ...disc([-0.45, 0.54], 0.075, 12), ...disc([0.45, 0.54], 0.075, 12),
        ...[0.52, 0.60, 0.68, 0.76].flatMap((y) => line([[-0.075, y], [0.075, y + 0.04]], 0.026)), ...line([[-0.09, 0.47], [-0.075, 0.84]], 0.022), ...line([[0.09, 0.47], [0.075, 0.84]], 0.022), ...closed(arc([0, 0.93], 0.088, 0, TAU, 16).slice(0, 16), 0.024)],
    };
  },
  rose() {
    const petals = [90, 162, 234, 306, 18].map((d) => { const g = (d * Math.PI) / 180, at = (r, o) => [Math.cos(g + o) * r, Math.sin(g + o) * r + 0.18]; return curve([at(0.26, -0.75), at(0.56, -0.62), at(0.70, -0.22), at(0.62, 0.04), at(0.71, 0.26), at(0.55, 0.64), at(0.26, 0.75)], false, 5); });
    const leaf = (x, y, turn) => { const e = curve([[0, 0], [0.16, 0.13], [0.36, 0.12], [0.56, 0]], false, 6).concat(curve([[0.56, 0], [0.36, -0.12], [0.16, -0.13], [0, 0]], false, 6).slice(1, -1)); return [...moved(fillOf(e), [x, y], 1, turn)]; };
    const swirl = Array.from({ length: 34 }, (_, i) => { const t = i / 33, g = 0.4 + t * 9.6, r = 0.05 + 0.29 * t; return [Math.cos(g) * r, Math.sin(g) * r * 0.92 + 0.18]; });
    return {
      color: [...petals.flatMap(fillOf), ...disc([0, 0.18], 0.34)],
      ink: [...petals.flatMap((p) => line(p, 0.034)), ...line(swirl, (t) => 0.020 + 0.016 * t), ...line(curve([[0.02, -0.42], [0.06, -0.66], [-0.03, -0.98]]), 0.036), ...leaf(0.05, -0.60, -0.55), ...leaf(0.03, -0.66, Math.PI + 0.55),
        ...petals.flatMap((p) => line([p[Math.floor(p.length / 2)].map((v, q) => mix(v, q ? 0.18 : 0, 0.10)), p[Math.floor(p.length / 2)].map((v, q) => mix(v, q ? 0.18 : 0, 0.34))], thin(0.026)))],
    };
  },
  skull() {
    const half = [[0, 0.92], [0.40, 0.86], [0.68, 0.60], [0.74, 0.22], [0.62, -0.06], [0.60, -0.24], [0.40, -0.34], [0.36, -0.60], [0.30, -0.82], [0, -0.88]], edge = curve([...half, ...flip(half).reverse().slice(1, -1)], true, 5);
    const eye = curve([[0.12, 0.14], [0.30, 0.24], [0.50, 0.12], [0.46, -0.10], [0.26, -0.14], [0.13, -0.02]], true, 5), nose = [[0, -0.14], [0.10, -0.34], [0.03, -0.31], [-0.03, -0.31], [-0.10, -0.34]];
    return {
      color: [], ink: [...closed(edge, 0.042), ...fillOf(eye), ...fillOf(flip(eye)), ...fillOf(nose), ...line([[-0.34, -0.60], [0.34, -0.60]], 0.022), ...[-0.24, -0.12, 0, 0.12, 0.24].flatMap((x) => line([[x, -0.47], [x * 0.94, -0.76]], taper(0.028))),
        ...line(curve([[0.60, 0.30], [0.55, 0.52], [0.40, 0.68]]), taper(0.026)), ...line(curve([[-0.10, 0.88], [-0.04, 0.70], [-0.14, 0.60], [-0.06, 0.44]]), thin(0.024)), ...line(curve([[0.56, -0.12], [0.46, -0.22], [0.40, -0.34]]), taper(0.022)), ...line(curve([[-0.56, -0.12], [-0.46, -0.22], [-0.40, -0.34]]), taper(0.022))],
    };
  },
  snake() {
    const body = curve([[0.10, -0.98], [0.44, -0.80], [0.30, -0.52], [-0.22, -0.40], [-0.44, -0.14], [-0.14, 0.10], [0.28, 0.22], [0.38, 0.48], [0.10, 0.64], [-0.16, 0.66]], false, 9), wide = (t) => 0.022 + 0.105 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.02)) ** 0.7;
    const side = (sign) => body.map((p, i) => { const a = body[Math.max(0, i - 1)], b = body[Math.min(body.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, h = wide(i / (body.length - 1)) * sign; return [p[0] - ((b[1] - a[1]) / l) * h, p[1] + ((b[0] - a[0]) / l) * h]; });
    const head = curve([[-0.14, 0.76], [-0.34, 0.80], [-0.60, 0.70], [-0.62, 0.62], [-0.36, 0.54], [-0.14, 0.56]], true, 5);
    const bands = []; for (let i = 5; i < body.length - 3; i += 4) { const [l, r] = [side(1), side(-1)]; bands.push(...fillOf([l[i], body[i - 1], r[i], r[i + 1], body[i + 2], l[i + 1]])); }
    return { color: line(curve([[-0.60, 0.66], [-0.76, 0.66], [-0.92, 0.74]]), 0.018).concat(line([[-0.76, 0.66], [-0.92, 0.58]], 0.018), disc([-0.40, 0.70], 0.034, 10)), ink: [...line(side(1), 0.026), ...line(side(-1), 0.026), ...bands, ...closed(head, 0.028), ...line([[-0.62, 0.65], [-0.40, 0.62]], 0.014)] };
  },
  swallow() {
    // (Its near wing up, the far one back, a forked tail.)
    const body = curve([[-0.86, 0.30], [-0.66, 0.40], [-0.46, 0.34], [-0.20, 0.14], [0.10, -0.08], [0.36, -0.34], [0.30, -0.44], [0.02, -0.34], [-0.30, -0.14], [-0.56, 0.08], [-0.70, 0.22]], true, 5);
    const up = curve([[-0.42, 0.28], [-0.34, 0.58], [-0.08, 0.84], [0.34, 0.98]], false, 6).concat(curve([[0.34, 0.98], [0.20, 0.72], [0.14, 0.50], [0.06, 0.28], [-0.10, 0.06]], false, 6));
    const down = curve([[-0.58, 0.10], [-0.74, -0.18], [-0.76, -0.52], [-0.60, -0.90]], false, 6).concat(curve([[-0.60, -0.90], [-0.46, -0.62], [-0.34, -0.38], [-0.18, -0.20]], false, 6));
    const tail = [[0.26, -0.28], [0.60, -0.50], [0.98, -0.60], [0.66, -0.62], [0.44, -0.54], [0.62, -0.76], [0.80, -0.98], [0.50, -0.80], [0.22, -0.42]];
    const feather = (a, b) => line([a, b], thin(0.030));
    return { color: [...fillOf(curve([[-0.66, 0.20], [-0.52, 0.18], [-0.34, 0.00], [-0.10, -0.20], [-0.20, -0.18], [-0.50, 0.04]], true, 4))], ink: [...fillOf(body).filter(([a, b, c]) => (a[1] + b[1] + c[1]) / 3 > -9), ...fillOf(up), ...fillOf(down), ...fillOf(tail), ...feather([-0.84, 0.31], [-1.0, 0.27])], hollow: [...feather([0.24, 0.84], [-0.16, 0.42]), ...feather([0.10, 0.62], [-0.18, 0.30]), ...feather([-0.60, -0.68], [-0.52, -0.16]), ...feather([-0.46, -0.48], [-0.42, -0.12]), ...disc([-0.68, 0.32], 0.028, 8)] };
  },
  spider() {
    const legs = [[[0.10, 0.14], [0.42, 0.52], [0.52, 0.96]], [[0.12, 0.08], [0.56, 0.26], [0.86, 0.56]], [[0.12, 0.00], [0.58, -0.06], [0.88, -0.38]], [[0.10, -0.06], [0.42, -0.34], [0.54, -0.92]]].map((l) => curve(l, false, 5));
    return { color: fillOf([[-0.10, -0.24], [0.10, -0.24], [0.02, -0.36], [0.10, -0.50], [-0.10, -0.50], [-0.02, -0.36]]), ink: [...disc([0, 0.06], 0.17, 18, 0.16), ...disc([0, 0.22], 0.09, 12), ...disc([0, -0.36], 0.25, 22, 0.32), ...legs.flatMap((l) => [...line(l, (t) => 0.040 - 0.026 * t), ...line(flip(l), (t) => 0.040 - 0.026 * t)])] };
  },
  web() {
    const spokes = Array.from({ length: 10 }, (_, i) => (i / 10) * TAU + 0.12), at = (g, r) => [Math.cos(g) * r, Math.sin(g) * r];
    return { color: [], ink: [...spokes.flatMap((g) => line([[0, 0], at(g, 0.99)], 0.016)), ...[0.20, 0.38, 0.57, 0.77, 0.96].flatMap((r) => spokes.flatMap((g, i) => { const h = spokes[(i + 1) % 10] + (i === 9 ? TAU : 0); return line(curve([at(g, r), at((g + h) / 2, r * 0.82), at(h, r)], false, 5), 0.013); }))] };
  },
  star() {
    const s = star(0.98, 0.39);
    return { color: s.map((p, i) => [[0, 0], p, s[(i + 1) % 10]]).filter((_, i) => i % 2), ink: [...s.map((p, i) => [[0, 0], p, s[(i + 1) % 10]]).filter((_, i) => !(i % 2)), ...closed(s, 0.026)] };
  },
  bolt() {
    const b = [[0.18, 0.98], [-0.46, 0.02], [-0.06, 0.06], [-0.26, -0.98], [0.46, 0.18], [0.06, 0.14]];
    return { color: fillOf(b), ink: closed(b, 0.050) };
  },
  flame() {
    const f = curve([[0, -0.94], [-0.42, -0.78], [-0.56, -0.38], [-0.40, 0.04], [-0.34, 0.36], [-0.16, 0.12], [-0.06, 0.52], [0.06, 0.96], [0.22, 0.46], [0.30, 0.18], [0.44, 0.34], [0.56, -0.12], [0.52, -0.56], [0.32, -0.84]], true, 5), i = curve([[0, -0.84], [-0.24, -0.66], [-0.20, -0.34], [-0.04, -0.08], [0.06, -0.30], [0.22, -0.40], [0.20, -0.70]], true, 5);
    return { color: fillOf(f), ink: [...closed(f, 0.044), ...closed(i, 0.032)] };
  },
  moon() {
    const c = [...arc([0, 0], 0.88, 0.9, TAU - 0.9, 34), ...arc([0.34, 0], 0.72, TAU - 1.28, 1.28, 28)];
    const small = (x, y, k) => moved(fillOf(star(1, 0.30, 4)), [x, y], k);
    return { color: small(0.48, 0.02, 0.24), ink: [...fillOf(c), ...small(0.20, 0.44, 0.14), ...small(0.26, -0.42, 0.11)] };
  },
  moth() {
    const top = curve([[0.05, 0.22], [0.34, 0.62], [0.72, 0.72], [0.98, 0.60], [0.86, 0.26], [0.60, 0.02], [0.10, -0.02]], true, 5), low = curve([[0.08, 0.00], [0.52, -0.06], [0.66, -0.34], [0.50, -0.66], [0.34, -0.86], [0.26, -0.52], [0.07, -0.26]], true, 5);
    const one = (f) => ({ color: [...fillOf(f(top)), ...fillOf(f(low))], ink: [...closed(f(top), 0.034), ...closed(f(low), 0.034), ...disc(f([[0.60, 0.42]])[0], 0.115, 16), ...disc(f([[0.40, -0.36]])[0], 0.075, 14), ...[[0.92, 0.56], [0.80, 0.24], [0.44, 0.60]].flatMap((p) => line(f([[0.10, 0.08], p]), thin(0.026))), ...line(f(curve([[0.03, 0.34], [0.14, 0.62], [0.32, 0.86]])), 0.017), ...[0.2, 0.45, 0.7, 0.95].flatMap((t) => line(f([[mix(0.06, 0.30, t), mix(0.42, 0.84, t)], [mix(0.06, 0.30, t) + 0.10, mix(0.42, 0.84, t) - 0.01]]), 0.010))] });
    const [a, b] = [one((p) => p), one(flip)];
    return { color: [...a.color, ...b.color], hollow: [...disc([0.60, 0.42], 0.05, 10), ...disc([-0.60, 0.42], 0.05, 10)], ink: [...a.ink, ...b.ink, ...disc([0, 0.26], 0.085, 12), ...disc([0, -0.12], 0.082, 16, 0.38)] };
  },
  anchor() {
    const arms = curve([[-0.70, -0.34], [-0.56, -0.68], [0, -0.92], [0.56, -0.68], [0.70, -0.34]], false, 7);
    return { color: line(curve([[0.18, 0.62], [-0.22, 0.36], [0.24, 0.08], [-0.24, -0.20], [0.24, -0.48], [-0.06, -0.72]], false, 7), 0.030), ink: [...closed(arc([0, 0.80], 0.13, 0, TAU, 20).slice(0, 20), 0.045), ...line([[0, 0.66], [0, -0.90]], 0.062), ...line([[-0.36, 0.44], [0.36, 0.44]], 0.052), ...disc([-0.38, 0.44], 0.075, 12), ...disc([0.38, 0.44], 0.075, 12), ...line(arms, (t) => 0.045 + 0.030 * Math.sin(Math.PI * t)), ...fillOf([[-0.94, -0.42], [-0.70, -0.08], [-0.48, -0.42]]), ...fillOf([[0.48, -0.42], [0.70, -0.08], [0.94, -0.42]])] };
  },
  cross: () => ({ color: [], ink: [...fillOf([[-0.10, 0.94], [0.10, 0.94], [0.10, 0.44], [0.50, 0.44], [0.50, 0.24], [0.10, 0.24], [0.10, -0.94], [-0.10, -0.94], [-0.10, 0.24], [-0.50, 0.24], [-0.50, 0.44], [-0.10, 0.44]])] }),
  eye() {
    const lids = curve([[-0.96, 0], [-0.50, 0.36], [0, 0.48], [0.50, 0.36], [0.96, 0]], false, 7), low = curve([[0.96, 0], [0.50, -0.34], [0, -0.44], [-0.50, -0.34], [-0.96, 0]], false, 7);
    return { color: disc([0, 0.02], 0.30, 24), ink: [...line(lids, taper(0.060)), ...line(low, taper(0.045)), ...closed(arc([0, 0.02], 0.31, 0, TAU, 26).slice(0, 26), 0.030), ...disc([0, 0.02], 0.14, 16), ...[-0.62, -0.32, 0, 0.32, 0.62].flatMap((x) => line([[x, 0.56 - 0.42 * x * x], [x * 1.22, 0.86 - 0.42 * x * x]], thin(0.036))), ...line([[-0.10, -0.52], [-0.10, -0.80]], thin(0.030)), ...line([[0.16, -0.50], [0.16, -0.94]], thin(0.030))] };
  },
  tear: () => ({ color: [], ink: fillOf([[0, 0.96], ...arc([0, -0.36], 0.46, 0.35, Math.PI * 2 - Math.PI - 0.35 - TAU, 22)]) }),
};

/** Around a limb: `{ ink, color }` for one `wide` along it (its own unit) and `period` round it. */
const WRAPPED = {
  bands: (P) => ({ color: [], ink: [...slab(P, 0.62, 0.98), ...slab(P, -0.40, 0.40), ...slab(P, -0.98, -0.62)] }),
  barbed(P) {
    const n = Math.max(2, Math.round(P / 1.9)), w = P / n, ink = [];
    for (let i = 0; i < n * 2; i++) {
      const x = -P / 2 + (i * w) / 2;
      for (const s of [1, -1]) ink.push(...line(Array.from({ length: 9 }, (_, q) => { const t = q / 8; return [x + (t * w) / 2, s * 0.17 * Math.sin(Math.PI * t) * (i % 2 ? 1 : -1)]; }), 0.055));
      if (i % 2) for (const s of [1, -1]) ink.push(...line([[x - 0.16, -0.22 * s], [x + 0.20, 0.66 * s]], (t) => 0.060 * (1 - 0.85 * t)), ...line([[x - 0.09, -0.06], [x - 0.09, 0.06]], 0.13));
    }
    return { color: [], ink };
  },
  tribal(P) {
    // (Swept blades, each out of the back of the one before, up and down by turns.)
    const n = Math.max(2, Math.round(P / 1.35)), w = P / n;
    const blade = curve([[0, -0.12], [0.34, 0.06], [0.76, 0.40], [1.22, 0.98], [1.02, 0.40], [0.68, -0.02], [0.28, -0.26]], true, 5), under = blade.map(([x, y]) => [x + 0.5, -y]);
    const spur = curve([[0.10, 0.12], [0.34, 0.34], [0.60, 0.86], [0.56, 0.44], [0.36, 0.16]], true, 5), below = spur.map(([x, y]) => [x + 0.5, -y]);
    return { color: [], ink: Array.from({ length: n + 2 }, (_, i) => [blade, under, spur, below].flatMap((b) => fillOf(b)).map((t) => t.map(([x, y]) => [-P / 2 + (i - 2 + x) * w, y]))).flat().filter((t) => (t[0][0] + t[1][0] + t[2][0]) / 3 >= -P / 2 && (t[0][0] + t[1][0] + t[2][0]) / 3 < P / 2) };
  },
  thorns(P) {
    const n = Math.max(2, Math.round(P / 1.7)), w = P / n, ink = [], color = [], at = (t, s) => [-P / 2 + t * P, s * 0.36 * Math.sin(t * n * TAU)];
    for (const s of [1, -1]) {
      ink.push(...line(Array.from({ length: n * 14 + 1 }, (_, i) => at(i / (n * 14), s)), 0.065));
      for (let i = 0; i < n * 4; i++) { const [x, y] = at((i + 0.5) / (n * 4), s), u = (i % 2 ? 1 : -1); ink.push([[x - 0.09, y], [x + 0.09, y], [x + 0.10, y + 0.26 * u]]); }
    }
    for (let i = 0; i < n * 2; i++) { const c = [-P / 2 + (i * w) / 2, 0]; color.push(...disc(c, 0.22, 14)); ink.push(...line(Array.from({ length: 16 }, (_, q) => [c[0] + Math.cos(q * 0.62) * (0.03 + 0.012 * q), Math.sin(q * 0.62) * (0.03 + 0.012 * q)]), 0.026), ...closed(arc(c, 0.23, 0, TAU, 16).slice(0, 16), 0.032)); }
    return { color, ink };
  },
};
/** A solid band all round, from `lo` to `hi`. */
function slab(P, lo, hi) { return Array.from({ length: 24 }, (_, i) => { const [a, b] = [i, i + 1].map((q) => -P / 2 + (q / 24) * P); return [[[a, lo], [b, lo], [b, hi]], [[a, lo], [b, hi], [a, hi]]]; }).flat(); }

/** Lettering, `text` across the square (its height kept to `tall`). */
function lettered(text, tall = 0.62, face = 'brush') {
  const glyphs = [...text].map((ch) => TYPEFACES[face][ch]).filter(Boolean), wide = glyphs.reduce((s, g) => s + g[0], 0) || 1, k = Math.min(tall / 700, 2.0 / wide), ink = [];
  let x = (-wide * k) / 2;
  for (const [on, pts, tris] of glyphs) { for (let i = 0; i < tris.length; i += 3) ink.push([0, 1, 2].map((q) => { const v = tris[i + q] * 2; return [x + pts[v] * k, (pts[v + 1] - 350) * k]; })); x += on * k; }
  return { color: [], ink };
}

// ———————————————————————————————————————————————— where they go

const SPOTS = Object.freeze(Object.keys(DRAWN)), WRAPS = Object.freeze(Object.keys(WRAPPED)), SLEEVES = Object.freeze(['patchwork', 'blackwork', 'roses']);
const both = (name, kinds) => [[`${name}L`, kinds], [`${name}R`, kinds]];
/**
 * The places a tattoo can go (`L` his left, `R` his right), each with what it can be of there; `text` is lettering, what it says given with it.
 * A `sleeve` is the whole arm, `band` and `wrist` go right round it.
 */
export const SHONEN_TATTOOS = Object.freeze(Object.fromEntries([
  ...both('sleeve', SLEEVES), ...both('upper', [...SPOTS, 'text']), ...both('forearm', [...SPOTS, 'text']), ...both('inner', [...SPOTS, 'text']), ...both('band', WRAPS), ...both('wrist', WRAPS),
  ...both('hand', [...SPOTS, 'text']), ...both('knuckles', ['text', 'cross', 'star', 'heart', 'bolt']), ...both('neck', [...SPOTS, 'text']), ['throat', [...SPOTS, 'text']], ['nape', [...SPOTS, 'text']], ...both('cheek', ['tear', 'cross', 'star', 'heart', 'bolt', 'moon', 'spider', 'dagger', 'text']), ...both('temple', ['cross', 'star', 'bolt', 'moon', 'heart', 'tear', 'text']),
].map(([k, v]) => [k, Object.freeze(v)])));

const SAYS = Object.freeze({ knuckles: { L: 'LOUD', R: 'PLAY' } });
/** Tattoo `v` as it is kept, `{ of, size, turn, text }`, or null for none; throws for one place `spot` cannot have. */
export function tattooOf(spot, v) {
  const kinds = Object.hasOwn(SHONEN_TATTOOS, spot) ? SHONEN_TATTOOS[spot] : null;
  if (!kinds) throw new Error(`shonen: no tattoo on '${spot}' (${Object.keys(SHONEN_TATTOOS).join(', ')})`);
  if (v == null || v === false) return null;
  const { of, size = 1, turn = 0, text } = typeof v === 'object' ? { of: v.text !== undefined && v.of === undefined ? 'text' : kinds[0], ...v } : { of: v === true ? kinds[0] : v };
  if (!kinds.includes(of)) throw new Error(`shonen: no tattoo of '${of}' on his ${spot} (${kinds.join(', ')})`);
  if (!Number.isFinite(size) || !Number.isFinite(turn)) throw new Error('shonen: the size and the turn of a tattoo are numbers');
  if (text !== undefined && typeof text !== 'string') throw new Error('shonen: what a tattoo says is text');
  return { of, size: clamp(size, 0.4, 2), turn, ...(of === 'text' ? { text: (text ?? SAYS[spot.slice(0, -1)]?.[spot.slice(-1)] ?? 'Madness').slice(0, 24) } : {}) };
}

/** Each drawing once it is made. */
const DRAWINGS = new Map();

/** Triangle `t` cut to triangle `s` (both flat, `s` counterclockwise): the corners of what is left. */
function cutTo(t, s) {
  let poly = t;
  for (let e = 0; e < 3 && poly.length; e++) {
    const a = s[e], b = s[(e + 1) % 3], side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), next = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], u = side(p), v = side(q);
      if (u >= 0) next.push(p);
      if ((u > 0 && v < 0) || (u < 0 && v > 0)) { const k = u / (u - v); next.push([mix(p[0], q[0], k), mix(p[1], q[1], k)]); }
    }
    poly = next;
  }
  return poly;
}

/**
 * The parts of tattoo `spec` at `spot`. `skins`: the skin it can go on, as it was modeled, by name (`body`, `hands`, and in clothes that show
 * them `bare arms` and `nape`); `at(bone)` where a joint is; `bone(name)` its index; `frame` the head's (face.js's headFrame).
 *
 * On a body that is not one of these (hero/tattoos.js), `given` lays it instead: `lay(drawing, skin, flat, period, on)`, as below; `arms`, all the skin
 * an arm may show; and `necks`, how far under the eyes it is on the `neck`, `throat` and `nape`, and how `wide` there, of what it would be; `temple`, where on the head that is.
 */
export function tattoo(spot, spec, skins, at, bone, frame, given = null) {
  const S = /[LR]$/.test(spot) && spot !== 'nape' ? spot.slice(-1) : '', s = S === 'R' ? -1 : 1, where = S ? spot.slice(0, -1) : spot, k = at('hips')[1] / 0.925, size = spec.size;
  const made = new Map([INK, COLOR].map((n) => [n, { position: [], normal: [], index: [], skinIndex: [], skinWeight: [] }]));
  /** Lays a drawing on `skin` (the triangles `on` lets through): `flat(p, n)` is where a point of it is in the drawing (null if the drawing is not there), `period` how far round it comes back to itself. */
  const cut = (drawing, skin, flat, period = 0, on = () => true) => {
    const { position: P, normal: N, index: T, skinIndex: I, skinWeight: W } = skin, box = [Infinity, Infinity, -Infinity, -Infinity], sheets = [[COLOR, drawing.color, 0.00035], [INK, drawing.ink, 0.00065], ...(drawing.hollow ? [[COLOR, drawing.hollow, 0.00095]] : [])]
      .filter(([, tris]) => tris.length).map(([name, tris, lift]) => [name, lift * k, tris.map((t) => ({ t, x0: Math.min(t[0][0], t[1][0], t[2][0]), x1: Math.max(t[0][0], t[1][0], t[2][0]), y0: Math.min(t[0][1], t[1][1], t[2][1]), y1: Math.max(t[0][1], t[1][1], t[2][1]) }))]);
    for (const [, , tris] of sheets) for (const b of tris) { box[0] = Math.min(box[0], b.x0); box[1] = Math.min(box[1], b.y0); box[2] = Math.max(box[2], b.x1); box[3] = Math.max(box[3], b.y1); }
    const seen = new Map(), place = (v) => { if (!seen.has(v)) seen.set(v, on(v) ? flat([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]]) : null); return seen.get(v); };
    for (let i = 0; i < T.length; i += 3) {
      const [a, b, c] = [T[i], T[i + 1], T[i + 2]], A = place(a);
      if (!A) continue;
      let B = place(b), C = place(c);
      if (!B || !C) continue;
      if (period) [B, C] = [B, C].map((q) => [q[0] - Math.round((q[0] - A[0]) / period) * period, q[1]]);
      for (const shift of period ? [-period, 0, period] : [0]) {
        const tri = [A, B, C].map(([x, y]) => [x + shift, y]), D = (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[1][1] - tri[0][1]) * (tri[2][0] - tri[0][0]);
        if (Math.abs(D) < 1e-12) continue;
        const X0 = Math.min(tri[0][0], tri[1][0], tri[2][0]), X1 = Math.max(tri[0][0], tri[1][0], tri[2][0]), Y0 = Math.min(tri[0][1], tri[1][1], tri[2][1]), Y1 = Math.max(tri[0][1], tri[1][1], tri[2][1]);
        if (X1 < box[0] || X0 > box[2] || Y1 < box[1] || Y0 > box[3]) continue;
        const round = D > 0 ? tri : [tri[0], tri[2], tri[1]];
        for (const [name, lift, list] of sheets) for (const e of list) {
          if (e.x1 < X0 || e.x0 > X1 || e.y1 < Y0 || e.y0 > Y1) continue;
          const poly = cutTo(e.t, round);
          if (poly.length < 3) continue;
          const out = made.get(name), first = out.position.length / 3;
          let area = 0;
          for (let q = 0; q < poly.length; q++) { const u = poly[q], v = poly[(q + 1) % poly.length]; area += u[0] * v[1] - v[0] * u[1]; }
          if (Math.abs(area) < 1e-9) continue;
          for (const [x, y] of poly) {
            const v = ((x - tri[0][0]) * (tri[2][1] - tri[0][1]) - (y - tri[0][1]) * (tri[2][0] - tri[0][0])) / D, w = ((tri[1][0] - tri[0][0]) * (y - tri[0][1]) - (tri[1][1] - tri[0][1]) * (x - tri[0][0])) / D, by = [1 - v - w, v, w];
            const n = unit([0, 1, 2].map((q) => by[0] * N[a * 3 + q] + by[1] * N[b * 3 + q] + by[2] * N[c * 3 + q]));
            for (let q = 0; q < 3; q++) out.position.push(by[0] * P[a * 3 + q] + by[1] * P[b * 3 + q] + by[2] * P[c * 3 + q] + n[q] * lift);
            out.normal.push(...n);
            // (Carried as the skin there is: by the four bones that carry it most.)
            const carried = new Map();
            [a, b, c].forEach((q, h) => { for (let j = 0; j < 4; j++) if (W[q * 4 + j] > 0) carried.set(I[q * 4 + j], (carried.get(I[q * 4 + j]) ?? 0) + W[q * 4 + j] * by[h]); });
            const most = [...carried].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = most.reduce((t, [, h]) => t + h, 0) || 1;
            for (let j = 0; j < 4; j++) { out.skinIndex.push(most[j]?.[0] ?? 0); out.skinWeight.push((most[j]?.[1] ?? 0) / sum); }
          }
          // (Faced as the skin is, whichever way round it was drawn.)
          const p = [0, 1, 2].map((q) => out.position.slice((first + q) * 3, (first + q) * 3 + 3)), up = dot(cross(minus(p[1], p[0]), minus(p[2], p[0])), out.normal.slice(first * 3, first * 3 + 3)) > 0;
          for (let q = 1; q < poly.length - 1; q++) out.index.push(first, first + (up ? q : q + 1), first + (up ? q + 1 : q));
        }
      }
    }
  };
  const lay = given?.lay ?? cut;
  const drawing = (of, text) => { const key = of === 'text' ? `text ${text}` : of; if (!DRAWINGS.has(key)) DRAWINGS.set(key, of === 'text' ? lettered(text) : DRAWN[of]()); return DRAWINGS.get(key); };
  /** Turns a place in meters into one in a drawing `half` big, turned `turn` degrees. */
  const inDrawing = (half, turn) => { const c = Math.cos((-turn * Math.PI) / 180) / half, e = Math.sin((-turn * Math.PI) / 180) / half; return ([x, y]) => [x * c - y * e, x * e + y * c]; };

  if (['sleeve', 'upper', 'forearm', 'inner', 'band', 'wrist'].includes(where)) {
    // Round the arm, by the line from his shoulder to his wrist.
    const a = at(`arm${S}`), b = at(`fore${S}`), c = at(`hand${S}`), l1 = Math.hypot(...minus(b, a)), l2 = Math.hypot(...minus(c, b)), L = l1 + l2;
    const along = (p) => { const u = unit(minus(b, a)), w = unit(minus(c, b)), t = dot(minus(p, a), u); if (t <= l1) return [t, a.map((v, i) => v + u[i] * t), u]; const q = Math.max(0, dot(minus(p, b), w)); return [l1 + q, b.map((v, i) => v + w[i] * q), w]; };
    const own = new Set(['arm', 'fore', 'hand'].map((n) => bone(n + S))), bare = skins['bare arms'];
    // (His forearm is of his hands' skin, and under a T-shirt's sleeve of its own over that: on both, so it shows on whichever is outermost.)
    const sources = (given ? given.arms.map((skin) => [skin]) : bare ? [[bare], [skins.hands]] : [[skins.body], [skins.hands]]).filter(([d]) => d);
    const mine = (skin) => (v) => { let w = 0; for (let j = 0; j < 4; j++) if (own.has(skin.skinIndex[v * 4 + j])) w += skin.skinWeight[v * 4 + j]; return w > 0.4; };
    const allowed = sources.map(([skin]) => [skin, mine(skin)]);
    /** How far his skin is from the middle of the arm, `t` down it. */
    const thick = (t) => { let sum = 0, n = 0; for (const [skin, on] of allowed) for (let v = 0; v < skin.count; v++) { const p = [skin.position[v * 3], skin.position[v * 3 + 1], skin.position[v * 3 + 2]], [d, o] = Math.abs(p[1] - mix(a[1], c[1], t / L)) < 0.03 ? along(p) : [Infinity]; if (Math.abs(d - t) < 0.014 * k && on(v)) { sum += Math.hypot(...minus(p, o)); n++; } } return n ? sum / n : 0.035 * k; };
    /** The skin unrolled round `t` down the arm, as it is seen from `from`. */
    const unrolled = (t, from) => { const R = thick(t); return { R, flat: (p) => { const [d, o, axis] = along(p), out = unit(minus(from, axis.map((v) => v * dot(from, axis)))), right = cross(axis.map((v) => -v), out), r = minus(p, o); return [Math.atan2(dot(r, right), dot(r, out)) * R, t - d]; } }; };
    const put = (made_, t, from, half, turn) => { const { R, flat } = unrolled(t, from), to = inDrawing(half, turn), reach = half * 1.5; for (const [skin, on] of allowed) lay(made_, skin, (p) => { const q = flat(p); return Math.abs(q[1]) > reach + 0.03 * k ? null : Math.abs(q[0]) > Math.PI * R * 0.86 ? null : to(q); }, 0, on); };
    const wrap = (kind, t, half) => { const { R, flat } = unrolled(t, [s, 0, 0]), P = (TAU * R) / half; const d = WRAPPED[kind](P); for (const [skin, on] of allowed) lay(d, skin, (p) => { const q = flat(p); return Math.abs(q[1]) > half + 0.03 * k ? null : [q[0] / half, q[1] / half]; }, P, on); };
    const outer = [0.85 * s, 0, 0.55], inner = [-0.62 * s, 0, 0.80], front = [0.15 * s, 0, 1], behind = [0.30 * s, 0, -1];
    if (where === 'band') wrap(spec.of, l1 * 0.84, 0.0150 * k * size);
    else if (where === 'wrist') wrap(spec.of, l1 + l2 * 0.72, 0.0120 * k * size);
    else if (where === 'sleeve') {
      const list = spec.of === 'patchwork' ? [
        ['rose', 0.68, outer, 34, -12], ['spider', 0.70, inner, 24, 10], ['star', 0.69, behind, 24, 0], ['bolt', 0.90, front, 19, 12], ['web', 1.0, outer, 34, 0], ['moon', 1.03, inner, 21, 0], ['skull', 1.37, outer, 27, 0], ['swallow', 1.20, front, 18, -12], ['dagger', 1.38, inner, 33, 6], ['eye', 1.36, behind, 24, 0],
        ['heart', 1.52, front, 14, 0], ['anchor', 1.67, outer, 18, 0], ['moth', 1.66, behind, 20, 0], ['star', 1.13, behind, 17, 20], ['cross', 1.64, inner, 12, 0],
      ] : spec.of === 'roses' ? [['rose', 0.66, outer, 36, 0], ['rose', 0.68, inner, 32, 160], ['rose', 0.96, front, 32, 200], ['rose', 0.98, behind, 32, 20], ['rose', 1.26, outer, 32, -20], ['rose', 1.28, inner, 30, 170], ['rose', 1.52, front, 26, 30], ['rose', 1.54, behind, 26, 190]] : [];
      for (const [of, t, from, half, turn] of list) put(drawing(of), t < 1 ? l1 * t : l1 + l2 * (t - 1), from, (half / 1000) * k * mix(1, size, 0.5), turn);
      if (spec.of === 'roses') wrap('thorns', l1 + l2 * 0.73, 0.012 * k);
      if (spec.of === 'blackwork') { wrap('bands', l1 * 0.66, 0.017 * k); wrap('tribal', l1 * 0.86, 0.020 * k); wrap('bands', l1 + l2 * 0.10, 0.012 * k); wrap('tribal', l1 + l2 * 0.27, 0.025 * k); wrap('barbed', l1 + l2 * 0.47, 0.015 * k); wrap('bands', l1 + l2 * 0.67, 0.019 * k); }
    } else {
      const [t, from, half] = { upper: [l1 * 0.82, outer, 0.026], forearm: [l1 + l2 * 0.42, outer, 0.032], inner: [l1 + l2 * 0.44, inner, 0.032] }[where];
      // (Lettering runs down the arm.)
      put(drawing(spec.of, spec.text), t, from, half * k * size * (spec.of === 'text' ? 1.7 : 1), spec.turn + (spec.of === 'text' ? -90 * s : 0));
    }
  } else if (where === 'hand' || where === 'knuckles') {
    const wrist = at(`hand${S}`), names = ['index', 'middle', 'ring', 'pinky'], roots = names.map((n) => at(`${n}1${S}`)), next = names.map((n) => at(`${n}2${S}`)), skin = skins.hands;
    const middle = [0, 1, 2].map((i) => (roots[1][i] + roots[2][i]) / 2), down = unit(minus(middle, wrist));
    let back = unit(cross(down, minus(roots[0], roots[3])));
    if (back[0] * s < 0) back = back.map((v) => -v);
    /** A flat drawing before the back of the hand at `c`, its top toward the wrist. */
    const stamp = (d, c, up, half, turn, deep, allow = null) => { const right = cross(up, back), to = inDrawing(half, turn); lay(d, skin, (p, n) => { const q = minus(p, c), out = dot(q, back); return dot(n, back) < 0.10 || out < -deep || out > deep * 1.6 || Math.hypot(...q) > half * 2.4 + 0.02 * k ? null : to([dot(q, right), dot(q, up)]); }, 0, allow ?? undefined); };
    if (where === 'hand') stamp(drawing(spec.of, spec.text), wrist.map((v, i) => mix(v, middle[i], 0.60)), down.map((v) => -v), 0.0205 * k * size, spec.turn, 0.035 * k);
    else {
      const letters = [...(spec.of === 'text' ? spec.text.padEnd(4) : '    ')].slice(0, 4);
      // (Read by whoever his fist is before: from his first finger on his left hand, and to it on his right.)
      names.forEach((n, i) => {
        const ch = letters[S === 'L' ? i : 3 - i], up = unit(minus(roots[i], next[i])), mineOnly = new Set([1, 2].map((q) => bone(`${n}${q}${S}`)));
        if (spec.of === 'text' && ch === ' ') return;
        stamp(spec.of === 'text' ? lettered(ch, 1.8, 'marker') : drawing(spec.of), roots[i].map((v, q) => mix(v, next[i][q], 0.52)), up, 0.0068 * k * size, spec.turn, 0.018 * k, (v) => { let w = 0; for (let j = 0; j < 4; j++) if (mineOnly.has(skin.skinIndex[v * 4 + j])) w += skin.skinWeight[v * 4 + j]; return w > 0.35; });
      });
    }
  } else if (['neck', 'throat', 'nape'].includes(where)) {
    const y = frame.eye[1] - (given?.necks ?? { neck: 0.098, throat: 0.140, nape: 0.084 })[where] * frame.k, skin = skins.nape ?? skins.body, from = { neck: [0.90 * s, 0, 0.44], throat: [0, 0, 1], nape: [0, 0, -1] }[where];
    // (Its middle, and how thick it is, where it is a neck all round: under the jaw.)
    const round = given ? y : frame.eye[1] - 0.080 * frame.k;
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (let v = 0; v < skin.count; v++) if (Math.abs(skin.position[v * 3 + 1] - round) < 0.012 * k && Math.abs(skin.position[v * 3]) < 0.08 * k) [0, 2].forEach((q, i) => { lo[i] = Math.min(lo[i], skin.position[v * 3 + q]); hi[i] = Math.max(hi[i], skin.position[v * 3 + q]); });
    const mid = [0, y, (lo[1] + hi[1]) / 2], R = (hi[0] - lo[0] + hi[1] - lo[1]) / 4, out = unit(from), right = cross([0, 1, 0], out), half = { neck: 0.0220, throat: 0.0165, nape: 0.0150 }[where] * (given?.necks.wide[where] ?? 1) * k * size * (spec.of === 'text' ? 1.5 : 1), to = inDrawing(half, spec.turn);
    lay(drawing(spec.of, spec.text), skin, (p, n) => {
      const q = minus(p, mid);
      q[1] = 0;
      if (Math.abs(p[1] - y) > half * 1.5 + 0.02 * k || Math.abs(p[0]) > 0.10 * k) return null;
      // (Before and behind it is laid straight on; at the side, round it.)
      if (where !== 'neck') return dot(n, out) < 0.12 || dot(q, out) < 0 ? null : to([dot(q, right), p[1] - y]);
      const g = Math.atan2(dot(q, right), dot(q, out));
      return dot(n, unit(q)) < 0.05 || Math.abs(g) > 2.4 ? null : to([g * R, p[1] - y]);
    });
  } else {
    // On his face: laid straight on, from before where it is.
    const c = frame.out({ cheek: [0.0360 * s, spec.of === 'tear' ? -0.0300 : -0.0440, 0.05], temple: given?.temple ? [given.temple[0] * s, given.temple[1], given.temple[2]] : [0.0700 * s, 0.0020, 0.02] }[where]), out = unit(where === 'cheek' ? [0.55 * s, 0, 0.84] : [0.88 * s, 0, 0.48]), right = cross([0, 1, 0], out), half = (spec.of === 'tear' ? 0.0062 : 0.0110) * frame.k * size, to = inDrawing(half, spec.turn), head = bone('head');
    lay(drawing(spec.of, spec.text), skins.body, (p, n) => { const q = minus(p, c); return dot(n, out) < 0.35 || Math.hypot(...q) > 0.06 * k ? null : to([dot(q, right), q[1]]); }, 0, (v) => { for (let j = 0; j < 4; j++) if (skins.body.skinIndex[v * 4 + j] === head && skins.body.skinWeight[v * 4 + j] > 0.5) return true; return false; });
  }
  return [...made].filter(([, d]) => d.index.length).map(([material, d]) => ({
    name: `tattoo ${spot}${material === COLOR ? ' color' : ''}`, material, count: d.position.length / 3, position: Float32Array.from(d.position), normal: Float32Array.from(d.normal), index: d.position.length / 3 > 65535 ? Uint32Array.from(d.index) : Uint16Array.from(d.index),
    skinIndex: Uint16Array.from(d.skinIndex), skinWeight: Float32Array.from(d.skinWeight), uv: null, shape: undefined, delta: null, eyes: null,
  }));
}
