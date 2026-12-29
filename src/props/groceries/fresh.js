/** What is not in a packet, or is in one you can see into: the fruit and vegetables, the eggs and the meat (props/groceries.js). */
import { unit } from '../../models/made.js';
import { fbm, noise, rgb } from '../../models/sdf.js';
import { barcode, brand, fill, seal, sheetOf, shade, skinOf, type } from '../print.js';

const ONE = [['root', null, [0, 0, 0]]], T = Math.PI * 2, C = rgb;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const S = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
/** A number from 0 to 1 that goes with `i` and `k`. */
const some = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
const def = (name, materials, shape, budget = 30000) => ({ name, budget, bones: ONE, materials, shape });
const STALK = { roughness: 0.82 }, LEAF = { roughness: 0.5, sheen: 0.3, sheenColor: '#d6f0a8', sheenRoughness: 0.6 };
/** Dots all over a ball, `n` across it, no two rows in line: how near `d` is to the middle of one, 0 to 1. */
const pores = (d, n) => { const a = noise(d[0] * n, d[1] * n, d[2] * n), b = noise(d[0] * n * 1.9 + 7, d[1] * n * 1.9, d[2] * n * 1.9); return smooth(0.55, 0.9, a * 0.65 + b * 0.35); };
/** A leaf, `long` and `wide`, lying along +z from the origin, folded along its middle and curling at its end. */
const leaf = (m, long, wide, { fold = 0.25, curl = 0.3, teeth = 0, color = C('#3f7a2c'), nu = 6, nv = 9 } = {}) => m.sheet(nu, nv, (u, v) => { const s = (u - 0.5) * 2, w = wide * 0.5 * Math.sin(Math.PI * Math.min(1, v * 0.93 + 0.05) ** 0.8) * (1 + teeth * Math.sin(v * 60)); return [s * w, Math.abs(s) * w * fold - curl * long * v * v + 0.0004, -(-long) * v]; }, { both: true, color: (p, n, u, v) => { const k = 0.8 + 0.5 * smooth(0.12, 0, Math.abs(u - 0.5)) + 0.18 * Math.max(0, Math.sin(v * 38 - Math.abs(u - 0.5) * 14)); return color.map((c) => c * k); } });

// ——————————————————————————————————————————————— fruit

export const apples = def('apples', {
  skin: { roughness: 0.3, clearcoat: 0.65, clearcoatRoughness: 0.18, paint: skinOf((d) => {
    const a = Math.atan2(d[0], d[2]), y = d[1], c = Math.cos(a), s = Math.sin(a), blush = smooth(0.34, 0.66, fbm(c * 1.3 + 4, y * 0.9, s * 1.3, 3) + 0.14 * d[0]), streak = fbm(c * 15, y * 1.1 + 2, s * 15, 3) * 0.62 + noise(c * 46, y * 1.6, s * 46) * 0.38;
    let k = mix3(S('#e9b04a'), S('#b81c1c'), Math.min(1, blush * 0.72 + smooth(0.34, 0.68, streak) * 0.62)); k = mix3(k, S('#7c1016'), smooth(0.6, 0.86, streak) * blush * 0.5);
    const dot = smooth(0.8, 0.88, noise(d[0] * 26 + 3, y * 26, d[2] * 26)), dip = smooth(0.8, 0.985, y); k = mix3(k, S('#f4dc9c'), dot * 0.6); k = mix3(k, S('#a8a04a'), dip * 0.75); k = mix3(k, S('#5a4020'), smooth(0.972, 1, y) * 0.8 + smooth(-0.95, -0.99, y) * 0.7);
    return [...k, 0.5 + 0.1 * dot + 0.05 * (streak - 0.5)];
  }, { bump: 0.35 }) }, stalk: STALK, leaf: LEAF,
}, (m) => {
  const r = 0.052;
  for (const [i, [x, y, z]] of [[-0.053, 0, -0.03], [0.053, 0, -0.031], [0, 0, 0.06], [0.001, 0.076, 0.002]].entries()) m.place({ move: [x, y + r * 0.9, z], rot: [0.16 * (some(i, 1) - 0.5) + (i === 3 ? 0.12 : 0), some(i, 2) * T, 0.22 * (some(i, 3) - 0.5)], size: 0.96 + 0.06 * some(i, 4) }, () => {
    m.of('skin').ball((d) => { const a = Math.atan2(d[0], d[2]), top = Math.exp(-((1 - d[1]) / 0.055)), foot = Math.exp(-((1 + d[1]) / 0.03)), k = r * (1 + 0.045 * Math.max(0, d[1]) ** 0.6 * (1 - top) - 0.42 * top - 0.18 * foot + 0.022 * Math.cos(a * 5) * smooth(-0.2, -0.95, d[1]) + 0.012 * Math.sin(a * 2 + i)); return [k, k * 0.94, k]; }, { round: 56 });
    m.of('stalk').tube([[0, r * 0.52, 0], [0.001, r * 0.86, 0.001], [0.004, r * 1.24, 0.002]], [0.0014, 0.0013, 0.0021], { round: 8, color: C('#5a3c1e') });
    if (i === 3 || i === 1) m.of('leaf').place({ move: [0.002, r * 1.02, 0.001], rot: [-0.25, 0.9 + i, 0] }, () => leaf(m, 0.052, 0.026, { teeth: 0.03 }));
  });
});

const peel = (of) => skinOf(of, { w: 1024, h: 512, bump: 1.1 });
export const oranges = def('oranges', { skin: { roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.35, paint: peel((d) => { const p = pores(d, 44), far = fbm(d[0] * 2.4 + 3, d[1] * 2.4, d[2] * 2.4, 3), navel = smooth(0.965, 0.995, d[1]), k = mix3(mix3(S('#ef7a08'), S('#ffab2a'), far), S('#c85a06'), p * 0.42); return [...mix3(k, S('#8a5a1c'), navel * 0.75), 0.6 - 0.34 * p]; }) }, stalk: STALK }, (m) => {
  const r = 0.0555;
  for (const [i, [x, y, z, a, b]] of [[-0.057, 0, -0.03, 0.5, 0.2], [0.057, 0, -0.032, -0.7, 1.1], [0, 0.001, 0.065, 1.35, 0.3]].entries()) m.place({ move: [x, y + r * 0.96, z], rot: [a, b, 0.2 * i] }, () => { m.of('skin').ball((d) => { const top = Math.exp(-((1 - d[1]) / 0.012)), k = r * (1 + 0.007 * (fbm(d[0] * 3 + i, d[1] * 3, d[2] * 3, 2) - 0.5) - 0.07 * top); return [k, k * 0.965, k]; }, { round: 60 }); m.of('stalk').place({ move: [0, r * 0.895, 0] }, () => m.ball([0.0045, 0.0022, 0.0045], { round: 12, color: C('#7a7038') })); });
});

export const bananas = def('bananas', { skin: { roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.45 }, stalk: STALK }, (m) => {
  for (let i = 0; i < 5; i++) {
    // Each finger springs from the crown and bends round to lie by the last, no two alike.
    const s = i - 2, long = 1 - 0.05 * Math.abs(s) + 0.05 * some(i, 1), up = 0.0235 + 0.004 * Math.abs(s), path = Array.from({ length: 8 }, (_, k) => { const t = k / 7, a = -0.62 + 1.42 * t * long; return [-0.012 + 0.165 * Math.sin(a), up + 0.165 * (1 - Math.cos(a)) * (1 + 0.1 * some(i, 2)), s * 0.0375 * smooth(-0.1, 0.42, t) + 0.006 * (some(i, 3) - 0.5) * t]; });
    path[0] = [-0.128, 0.075, s * 0.007];
    m.of('skin').tube(path, (t, a) => { const flat = Math.cos(a * 5 + 0.6), body = lerp(0.0085, 0.0245, smooth(0.02, 0.3, t)) * (1 - 0.7 * smooth(0.84, 0.975, t)); return body * (1 - 0.035 * flat + 0.02 * Math.max(0, -flat) ** 6); }, { round: 40, long: 44, color: (p, n, u, v) => {
      const ridge = Math.max(0, -Math.cos(u * T * 5 + 0.6)) ** 8, far = fbm(p[0] * 22 + i, p[1] * 40, p[2] * 40, 2), fleck = noise(p[0] * 260 + i * 9, p[1] * 260, p[2] * 260);
      let k = mix3(C('#f4c21c'), C('#ffd84a'), far); k = mix3(k, C('#a6ac38'), smooth(0.2, 0.05, v) * 0.6 + smooth(0.9, 0.95, v) * 0.35); k = mix3(k, C('#c98f1c'), ridge * 0.3); k = mix3(k, C('#5e3a14'), smooth(0.86, 0.93, fleck) * 0.6);
      return mix3(k, C('#2a1c10'), smooth(0.965, 0.98, v));
    } });
  }
  m.of('stalk').tube([[-0.112, 0.068, 0], [-0.134, 0.081, 0], [-0.16, 0.096, 0.001]], (t, a) => 0.0185 * (1 - 0.3 * t) * (1 + 0.09 * Math.cos(a * 5)), { round: 24, long: 12, color: (p, n, u, v) => mix3(C('#a8a43c'), C('#4a3216'), smooth(0.6, 0.97, v) + 0.2 * noise(p[0] * 200, p[1] * 200, p[2] * 200)) });
});

export const tomatoes = def('tomatoes', { skin: { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06, paint: skinOf((d) => { const top = smooth(0.55, 1, d[1]), k = mix3(mix3(S('#c81810'), S('#e23a1a'), fbm(d[0] * 3, d[1] * 3, d[2] * 3, 3)), S('#e8702a'), top * 0.6), dot = smooth(0.8, 0.9, noise(d[0] * 34, d[1] * 34, d[2] * 34)); return [...mix3(k, S('#f2a07a'), dot * 0.22), 0.5]; }, { w: 384, h: 192, bump: 0 }) }, leaf: LEAF, stalk: { roughness: 0.7, sheen: 0.4, sheenColor: '#e0f0c0' } }, (m) => {
  const green = C('#4a7a2c'), spots = [[-0.056, -0.034], [0.056, -0.038], [-0.044, 0.057], [0.058, 0.05]];
  spots.forEach(([x, z], i) => {
    const r = 0.0455 + 0.003 * some(i, 5); m.place({ move: [x, r * 0.84, z], rot: [(z > 0 ? -0.14 : 0.14), some(i, 6) * T, x > 0 ? 0.12 : -0.12] }, () => {
      m.of('skin').ball((d) => { const a = Math.atan2(d[0], d[2]), top = Math.exp(-((1 - d[1]) / 0.07)), k = r * (1 + 0.022 * Math.cos(a * 5 + i) * (0.35 + 0.65 * smooth(0, 1, d[1])) - 0.17 * top); return [k, k * 0.85, k]; }, { round: 60 });
      m.of('leaf'); for (let k = 0; k < 5; k++) m.place({ move: [0, r * 0.715, 0], rot: [-0.12 - 0.35 * some(i, k + 9), k / 5 * T + some(i, k) * 0.4, 0] }, () => leaf(m, 0.026 + 0.008 * some(i, k + 3), 0.0085, { curl: 0.12, fold: 0.5, color: green, nu: 4, nv: 7 }));
    });
    m.of('stalk').tube([[x * 0.99, r * 1.5, z * 0.99], [x * 0.8, r * 1.86, z * 0.72], [x * 0.55, 0.099, z * 0.16]], [0.0026, 0.0023, 0.0029], { round: 8, color: green });
  });
  m.of('stalk').tube([[-0.104, 0.086, 0.004], [-0.04, 0.1, 0.0], [0.03, 0.101, 0.003], [0.082, 0.091, -0.004], [0.112, 0.094, 0.004]], [0.0044, 0.0036, 0.0037, 0.0034, 0.0046], { round: 10, color: (p) => mix3(green, C('#7a8a44'), noise(p[0] * 90, p[1] * 90, p[2] * 90)) });
});

export const grapes = def('grapes', { fruit: { roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.3, sheen: 0.5, sheenColor: '#f2ffd0', sheenRoughness: 0.5 }, stalk: STALK }, (m) => {
  // A bunch lying as it hangs: thick at the shoulders, thin at the tail, and every grape against the ones round it.
  const r = 0.0145, twig = C('#7a6a34'); let n = 0;
  for (const [y, R, count] of [[0.016, 0.006, 3], [0.036, 0.021, 6], [0.058, 0.033, 9], [0.08, 0.043, 12], [0.101, 0.041, 11], [0.121, 0.027, 7], [0.133, 0.009, 2]]) for (let i = 0; i < count; i++, n++) {
    const a = i / count * T + y * 41, q = R + 0.004 * (some(n, 1) - 0.5), p = [Math.sin(a) * q, y + 0.007 * (some(n, 2) - 0.5), Math.cos(a) * q], tint = some(n, 3);
    m.of('fruit').place({ move: p, rot: [some(n, 4) - 0.5, some(n, 5) * 6, some(n, 6) - 0.5], size: 0.93 + 0.17 * some(n, 7) }, () => m.ball([r, r * 1.13, r], { round: 18, color: (_, d) => { const k = mix3(mix3(C('#86b03a'), C('#c2d468'), tint), C('#e4ecc4'), 0.28 * noise(d[0] * 3 + n, d[1] * 3, d[2] * 3)); return mix3(k, C('#5a3c14'), smooth(-0.95, -0.99, d[1])); } }));
    if (i % 2 === 0) m.of('stalk').tube([[p[0] * 0.2, p[1] + 0.01, p[2] * 0.2], [p[0] * 0.85, p[1] + 0.012, p[2] * 0.85]], 0.0011, { round: 5, long: 4, color: twig });
  }
  m.of('stalk').tube([[0, 0.02, 0], [0.001, 0.08, 0.001], [0, 0.136, 0], [0.005, 0.158, 0.002], [0.018, 0.173, 0.003]], [0.0014, 0.0024, 0.0028, 0.0027, 0.0036], { round: 9, color: twig }).tube([[0.003, 0.151, 0.001], [-0.008, 0.16, 0.004], [-0.02, 0.158, 0.007], [-0.024, 0.15, 0.004]], [0.0014, 0.001, 0.0008, 0.0005], { round: 6, color: twig });
}, 40000);

// ——————————————————————————————————————————————— vegetables

export const lettuce = def('lettuce', { leaf: { ...LEAF, roughness: 0.4, clearcoat: 0.2, clearcoatRoughness: 0.45 } }, (m) => {
  // A head of butter lettuce: leaves wrapped over one another round the heart, those outside looser and turning back at the edge.
  m.of('leaf'); const N = 20;
  m.place({ move: [0, 0.066, 0] }, () => m.ball((d) => { const a = Math.atan2(d[0], d[2]), y = d[1], fold = Math.abs(Math.sin(a * 1.5 + y * 2.6)) ** 0.5 * 0.1 + Math.abs(Math.sin(a * 2.5 - y * 4 + 1)) ** 0.5 * 0.06; return 0.047 * (0.9 + fold + 0.05 * (fbm(d[0] * 4, y * 4, d[2] * 4, 3) - 0.5)); }, { round: 80, high: 60, color: (p) => { const f = fbm(p[0] * 60, p[1] * 60, p[2] * 60, 3); return mix3(C('#dbeca0'), C('#b2d466'), f); } }));
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), a = i * 2.39996, R = lerp(0.034, 0.069, t ** 0.8), over = lerp(3.0, 1.95, t ** 1.1), half = lerp(1.5, 1.25, t);
    m.place({ move: [0, 0.0005 + R * 0.86 + (1 - t) * 0.012, 0], rot: [0, a, 0] }, () => m.sheet(m.n(34), m.n(26), (u, v) => {
      const s = (u - 0.5) * 2, way = 0.12 + (over - 0.12) * v, wide = half * (0.2 + 0.8 * smooth(0, 0.5, v)) * Math.sqrt(Math.max(0.002, 1 - Math.max(0, (v - 0.6) / 0.42) ** 2.4)), edge = Math.max(smooth(0.72, 1, v), smooth(0.68, 1, Math.abs(s)) * smooth(0.2, 0.6, v)), back = edge ** 2 * (0.001 + 0.024 * t * t), frill = edge * (0.4 + 0.6 * t) * (0.0034 * Math.sin(s * 9 + i * 2 + v * 5) + 0.0009 * Math.sin(s * 15 + i * 5 - v * 6));
      const blister = 0.0026 * (noise(s * 5 + i * 3, v * 8, i) - 0.5) * smooth(0.1, 0.35, v), rib = 0.0026 * smooth(0.14, 0, Math.abs(s)) * (1 - v), q = R * (1 + 0.1 * t * smooth(0.4, 1, v)) + back + frill + blister + rib, ph = s * wide / Math.max(0.55, Math.sin(Math.min(way, 1.9))), k = Math.sin(way);
      return [Math.sin(ph) * k * q, -Math.cos(way) * q * 0.86, Math.cos(ph) * k * q];
    }, { both: true, color: (p, n, u, v) => {
      const s = Math.abs(u - 0.5) * 2, rib = smooth(0.12 * (1.1 - v), 0.015, s) * (1 - v * 0.7), vein = Math.max(0, Math.sin((v * 7 - s * 4.5) * 3.2)) ** 9 * 0.4 * smooth(0.04, 0.25, s), patch = fbm(p[0] * 45 + i, p[1] * 45, p[2] * 45, 2), k = mix3(mix3(C('#f2f6cc'), C('#c4de78'), smooth(0.02, 0.4, v)), mix3(C('#a4cf56'), C('#74b23a'), patch), smooth(0.25, 0.95, v) * (0.3 + 0.7 * t));
      return mix3(k, C('#e8f0be'), Math.min(1, rib + vein)).map((c) => c * (0.82 + 0.2 * smooth(0.3, 1, v)));
    } }));
  }
}, 90000);

export const potatoes = def('potatoes', { skin: { roughness: 0.88, paint: skinOf((d) => { const net = fbm(d[0] * 9, d[1] * 9, d[2] * 9, 4), rough = noise(d[0] * 40, d[1] * 40, d[2] * 40), k = mix3(S('#7a5434'), S('#b98e5e'), smooth(0.25, 0.75, net * 0.7 + rough * 0.3)); return [...mix3(k, S('#d8b888'), smooth(0.62, 0.8, fbm(d[0] * 16 + 9, d[1] * 16, d[2] * 16, 3)) * 0.35), 0.35 + 0.4 * rough * net + 0.15 * net]; }, { w: 768, h: 384, bump: 1.6 }) } }, (m) => {
  m.of('skin');
  for (const [i, [x, y, z, a, long]] of [[-0.056, 0, -0.022, 0.45, 0.074], [0.058, 0, -0.018, -0.55, 0.068], [0.002, 0, 0.066, 0.08, 0.072]].entries()) m.place({ move: [x, y + 0.0445, z], rot: [0.05 * i, a, 0.04] }, () => m.ball((d) => { const eye = [0, 1, 2, 3, 4, 5, 6].reduce((s, k) => { const e = unit([some(i, k) * 2 - 1, some(i, k + 7) * 1.6 - 0.6, some(i, k + 14) * 2 - 1]), c = 1 - (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]); return s + Math.exp(-((c / 0.012) ** 1.2)); }, 0), k = 1 + 0.13 * (fbm(d[0] * 1.5 + i * 7, d[1] * 1.5, d[2] * 1.5, 2) - 0.5) * 2 - 0.05 * eye; return [long * k, 0.041 * k, 0.048 * k]; }, { round: 56, color: (p, d) => { void d; return [1, 1, 1]; } }));
});

export const onions = def('onions', { skin: { roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.3, paint: skinOf((d) => { const a = Math.atan2(d[0], d[2]), c = Math.cos(a), s = Math.sin(a), line = noise(c * 21, d[1] * 0.7, s * 21) * 0.6 + noise(c * 60, d[1] * 1.2, s * 60) * 0.4, patch = fbm(c * 1.7 + 5, d[1] * 2, s * 1.7, 3), k = mix3(mix3(S('#e3a03c'), S('#a85e1a'), smooth(0.25, 0.8, line)), S('#f0c878'), smooth(0.58, 0.72, patch) * 0.5); return [...mix3(k, S('#7a4a1c'), smooth(0.86, 0.99, Math.abs(d[1])) * 0.6), 0.4 + 0.3 * line]; }, { w: 768, h: 384, bump: 0.7 }) }, root: { roughness: 0.95 } }, (m) => {
  for (const [i, [x, z, r]] of [[-0.053, -0.022, 0.049], [0.055, -0.018, 0.046], [0.0, 0.059, 0.05]].entries()) m.place({ move: [x, r * 0.86, z], rot: [0.1 * (some(i, 2) - 0.5), some(i, 1) * T, i === 1 ? -0.22 : 0.13] }, () => {
    m.of('skin').ball((d) => { const a = Math.atan2(d[0], d[2]), top = Math.max(0, d[1]), k = r * (1 + 0.008 * Math.cos(a * 9 + i) - 0.05 * smooth(-0.8, -1, d[1])), neck = smooth(0.86, 1, top); return [k * (1 - 0.1 * neck), k * (0.87 + 0.36 * neck ** 1.6), k * (1 - 0.1 * neck)]; }, { round: 60, high: 44 });
    m.of('root'); for (let k = 0; k < 4; k++) m.place({ move: [0, r * 1.02, 0], rot: [0, k * 1.6 + i, 0] }, () => m.sheet(5, m.n(9), (u, v) => { const q = 0.0085 * (1 - v * 0.75); return [Math.sin((u - 0.5) * 1.9) * q + 0.002 * Math.sin(v * 7 + k), v * 0.026, Math.cos((u - 0.5) * 1.9) * q * (1 - 0.5 * v) + 0.0022 * Math.sin(v * 5 + k * 2) * v]; }, { both: true, color: (p, n, u, v) => mix3(C('#c08a40'), C('#6a4420'), v * 0.8 + 0.2 * noise(u * 9, v * 4, k)) }));
    for (let k = 0; k < 16; k++) { const a = k * 2.4, q = 0.0055 * some(k, i + 3); m.tube([[Math.sin(a) * q * 0.6, -r * 0.84, Math.cos(a) * q * 0.6], [Math.sin(a) * q * 1.6, -r * 0.875, Math.cos(a) * q * 1.6], [Math.sin(a + 0.5) * (q + 0.006), -r * 0.862, Math.cos(a + 0.5) * (q + 0.006)]], 0.0005, { round: 4, long: 3, color: C('#cdb88a') }); }
  });
});

export const peppers = def('peppers', { skin: { roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.07 }, stalk: { roughness: 0.55, clearcoat: 0.2 } }, (m) => {
  for (const [i, [x, z, a, b, rot]] of [[-0.06, -0.018, '#a80c14', '#d8241c', [0.05, 0.4, 0.05]], [0.06, -0.022, '#e09a08', '#f7c61e', [0.02, 1.9, -0.06]], [0.0, 0.066, '#1f5c1e', '#3f8a2c', [-0.05, 3.1, 0.03]]].entries()) m.place({ move: [x, 0.0485, z], rot }, () => {
    m.of('skin').ball((d) => { const w = Math.atan2(d[0], d[2]), lobes = 1 - 0.13 * (0.5 - 0.5 * Math.cos(w * 4 + i)) ** 3.2 * (1 - 0.25 * d[1]) - 0.035 * Math.sin(w * 2 + i), top = Math.exp(-((1 - d[1]) / 0.1)), foot = Math.exp(-((1 + d[1]) / 0.09)), q = 1 / (Math.abs(d[1]) ** 3.4 + Math.hypot(d[0], d[2]) ** 3.4) ** (1 / 3.4), taper = 1 - 0.1 * smooth(0.2, -1, d[1]); return [0.0385 * q * lobes * taper, 0.0475 * q * (1 - 0.34 * top - 0.16 * foot + 0.05 * Math.cos(w * 4 + i) * (1 - top) * smooth(0.3, 0.8, Math.abs(d[1]))), 0.0385 * q * lobes * taper]; }, { round: 72, high: 48, color: (p) => mix3(mix3(C(a), C(b), smooth(-0.04, 0.04, p[1]) * 0.7 + 0.3 * fbm(p[0] * 40 + i * 5, p[1] * 20, p[2] * 40, 2)), C('#4a7a20'), i === 1 ? smooth(0.032, 0.05, p[1]) * 0.35 : 0) });
    const green = C('#3f6e1e'); m.of('stalk').place({ move: [0, 0.0315, 0] }, () => m.turned([[0.0145, 0.0002], [0.0125, 0.0022], [0.0075, 0.0036], [0.0052, 0.007]], { round: 40, ripple: (w, y) => 1 + 0.16 * Math.cos(w * 5) * smooth(0.004, 0, y), color: green })).tube([[0, 0.034, 0], [0.001, 0.049, 0.001], [0.006, 0.061, 0.002]], (t, w) => (0.0054 - 0.0012 * Math.sin(t * Math.PI) + 0.0012 * smooth(0.8, 1, t)) * (1 + 0.09 * Math.cos(w * 5)), { round: 20, color: (p, n, u, v) => mix3(green, C('#a8b070'), smooth(0.93, 0.98, v)) });
  });
});

export const carrots = def('carrots', { root: { roughness: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.45, paint: sheetOf(110, 260, (g, w, h) => {
  // The lines round it, where rootlets were, thickest near the crown.
  fill(g, '#f0801f'); for (let i = 0; i < 260; i++) { g.fillStyle = i % 2 ? 'rgba(255,170,70,0.16)' : 'rgba(206,84,8,0.14)'; g.fillRect(some(i, 1) * w, some(i, 2) * h, 1.2, 14 + 40 * some(i, 3)); }
  for (let i = 0; i < 230; i++) { const y = h * some(i, 4) ** 0.85, x = some(i, 5) * w, l = 4 + 16 * some(i, 6); g.strokeStyle = `rgba(150,58,6,${0.18 + 0.4 * some(i, 7)})`; g.lineWidth = 0.35 + 0.5 * some(i, 8); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + 0.9, x + l, y); g.stroke(); }
}, { bump: 0.4, relief(g, w, h) { for (let i = 0; i < 230; i++) { g.fillStyle = 'rgba(30,30,30,0.6)'; g.fillRect(some(i, 5) * w, h * some(i, 4) ** 0.85, 4 + 16 * some(i, 6), 0.9); } } }) }, leaf: { ...LEAF, roughness: 0.62 } }, (m) => {
  const green = C('#4a8a26');
  for (let i = 0; i < 5; i++) {
    const s = i - 2, up = i % 2 ? 0.05 : 0.0205, z = i % 2 ? s * 0.023 : s * 0.027, from = [-0.115, up, z * 0.72], to = [0.142 - 0.014 * some(i, 1), up * 0.62 + 0.002, z * 1.25];
    const path = Array.from({ length: 6 }, (_, k) => { const t = k / 5; return [lerp(from[0], to[0], t), lerp(from[1], to[1], t) + 0.003 * Math.sin(t * 5 + i), lerp(from[2], to[2], t) + 0.0035 * Math.sin(t * 4 + i * 2)]; });
    m.of('root').tube(path, (t, a) => 0.0205 * (0.6 + 0.4 * smooth(0, 0.06, t)) * (1 - 0.6 * t ** 1.2) * (1 - 0.72 * smooth(0.86, 1, t)) * (1 + 0.03 * noise(t * 14, i * 9, 1) + 0.02 * Math.cos(a * 3 + i + t * 4)), { round: 24, long: 48, color: (p, n, u, v) => mix3([1, 1, 1], [0.35, 0.62, 0.3], smooth(0.045, 0.012, v) * 0.85) });
    m.tube([to, [to[0] + 0.012, to[1] - 0.001, to[2] + 0.002], [to[0] + 0.026, to[1] + 0.001, to[2] - 0.002]], [0.0021, 0.0009, 0.0003], { round: 6, color: [0.9, 0.72, 0.6] });
    m.of('leaf');
    for (let k = 0; k < 6; k++) {
      const a = (some(i, k) - 0.5) * 0.9, lift = 0.1 + 0.55 * some(i, k + 6), long = 0.075 + 0.05 * some(i, k + 12), stem = Array.from({ length: 5 }, (_, q) => { const t = q / 4; return [from[0] - long * t, from[1] + long * lift * t * (1.25 - 0.95 * t), from[2] + 0.004 * (some(i, k + 3) - 0.5) + long * a * t]; });
      m.tube(stem, [0.0021, 0.0014, 0.0008], { round: 6, long: 8, color: mix3(green, C('#a8c060'), 0.4) });
      for (let q = 1; q <= 9; q++) for (const w of [-1, 1]) { const t = 0.32 + 0.68 * q / 9, x = t * 4, j = Math.min(3, Math.floor(x)), p = [0, 1, 2].map((c) => lerp(stem[j][c], stem[j + 1][c], x - j)), size = 0.021 * (1.15 - 0.6 * t); m.place({ move: p, rot: [-0.3 + 0.6 * some(q, k + i), -Math.PI / 2 + w * (0.75 + 0.3 * some(k, q)), w * 0.4] }, () => leaf(m, size, size * 0.55, { curl: 0.3, teeth: 0.45, color: mix3(green, C('#2f6a1a'), some(q, k)), nu: 2, nv: 6 })); }
    }
  }
}, 60000);

// ——————————————————————————————————————————————— eggs, and what is on a tray

export const eggs = def('eggs', { pulp: { roughness: 0.97, paint: sheetOf(170, 110, (g, w, h) => { fill(g, '#ffffff'); for (let i = 0; i < 700; i++) { g.strokeStyle = i % 3 ? 'rgba(70,60,46,0.16)' : 'rgba(255,255,255,0.6)'; g.lineWidth = 0.25; const x = some(i, 1) * w, y = some(i, 2) * h, a = some(i, 3) * T; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3); g.stroke(); } }, { grain: 60, bump: 1.2 }) }, egg: { roughness: 0.46, clearcoat: 0.12, clearcoatRoughness: 0.5, paint: skinOf((d) => { const n = noise(d[0] * 38, d[1] * 38, d[2] * 38), far = fbm(d[0] * 3, d[1] * 3, d[2] * 3, 3), k = mix3(S('#c88a58'), S('#dda878'), far); return [...mix3(k, S('#8a5230'), smooth(0.8, 0.9, n) * 0.6), 0.5 + 0.12 * (n - 0.5)]; }, { w: 512, h: 256, bump: 0.35 }) }, paper: { roughness: 0.6, paint: sheetOf(150, 62, (g, w, h) => { fill(g, '#f7f1df'); shade(g, [[0, '#c8621c'], [1, '#8a3a0c']], 0, 0, 0, h, [0, 0, w, 15]); fill(g, '#c8621c', 0, h - 9, w, 9); brand(g, 'Henhouse', w / 2, 37, 19, { color: '#8a3a0c', width: 118 }); type(g, 'SIX LARGE BROWN EGGS', w / 2, 48, 7.6, { color: '#3a1c0a', width: 116 }); type(g, 'FREE RANGE · GRADE A', w / 2, 11, 7.4, { color: '#fff6e0', spacing: 0.6 }); }) } }, (m) => {
  const xs = [-0.053, 0, 0.053], zs = [-0.0265, 0.0265], W = 0.083, D = 0.0555, tone = (p) => { const k = 0.86 + 0.24 * noise(p[0] * 260, p[1] * 260, p[2] * 260) + 0.08 * noise(p[0] * 60, p[1] * 60, p[2] * 60); return C('#b7aa94').map((c) => c * k); };
  // The tray: a cup for each, posts between them, and a lip round it.
  m.of('pulp').sheet(m.n(72), m.n(52), (u, v) => { const x = (u - 0.5) * 2 * W, z = -(v - 0.5) * 2 * D, cup = Math.min(...xs.flatMap((a) => zs.map((b) => Math.hypot(x - a, z - b)))), edge = Math.max(Math.abs(x) / W, Math.abs(z) / D), y = lerp(0.012, 0.042, smooth(0.008, 0.03, cup)) + 0.007 * smooth(0.029, 0.037, cup) * (edge < 0.8 ? 1 : 0); return [x, lerp(y, 0.0405, smooth(0.9, 0.97, edge)), z]; }, { color: tone });
  m.sheet(m.n(150), m.n(10), (u, v) => { const a = (u * 2 - 1) * Math.PI, c = Math.sin(a), s = Math.cos(a), k = 1 / (Math.abs(c) ** 9 + Math.abs(s) ** 9) ** (1 / 9), q = lerp(0.9, 1, v) + 0.02 * smooth(0.82, 1, v), flute = 1 - 0.035 * (1 - v) * (0.5 + 0.5 * Math.cos(a * 20)); return [c * k * W * q * flute, v * 0.0405, s * k * D * q * flute]; }, { color: tone });
  // Its lid, laid back, with a round of the same over every egg.
  m.place({ move: [0, 0.0405, -D - 0.001], rot: [-1.92, 0, 0] }, () => { for (const [out, both] of [[0, false], [0.0014, false]]) m.sheet(m.n(60), m.n(44), (u, v) => { const x = (u - 0.5) * 2 * W * (out ? -1 : 1), z = 2 * D * v, near = Math.min(...xs.flatMap((a) => zs.map((b) => Math.hypot(x - a, z - D - b)))), e = Math.max(Math.abs(x) / W, Math.abs(v - 0.5) * 2), y = (0.03 + 0.0045 * smooth(0.028, 0.006, near)) * smooth(1, 0.9, e); return [x, y + out, z]; }, { both, color: tone }); m.of('paper').place({ move: [0, 0.0385, D], rot: [Math.PI / 2 * -1, 0, 0] }, () => m.panel([-0.066, -0.027, 0], [0.066, -0.027, 0], [0.066, 0.027, 0], [-0.066, 0.027, 0]).panel([0.066, -0.027, -0.0003], [-0.066, -0.027, -0.0003], [-0.066, 0.027, -0.0003], [0.066, 0.027, -0.0003])); });
  m.of('egg'); for (const [i, x] of xs.entries()) for (const [k, z] of zs.entries()) m.place({ move: [x, 0.0445, z], rot: [0.12 * (some(i, k) - 0.5), some(i, k + 2) * T, 0.14 * (some(i, k + 4) - 0.5)] }, () => m.ball((d) => { const q = 0.0232 * (1 - 0.115 * d[1]); return [q, d[1] > 0 ? 0.0322 : 0.0262, q]; }, { round: 34 }));
}, 40000);

const FILM = { roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, opacity: 0.1, depthWrite: false }, FOAM = { roughness: 0.9 };
const ticket = (word, sub, color, price) => ({ roughness: 0.6, paint: sheetOf(84, 54, (g, w) => { fill(g, '#fffdf6'); fill(g, color, 0, 0, w, 13); type(g, 'THE CORNER STORE', w / 2, 9.4, 7, { color: '#fff', width: 74 }); type(g, word, 5, 22, 7.4, { align: 'left', weight: 900, width: 48 }); type(g, sub, 5, 28.6, 4.4, { align: 'left', weight: 400, width: 46 }); barcode(g, 4, 31, 40, 20, price.length + word.length); type(g, 'TOTAL', w - 6, 22, 4.4, { align: 'right' }); type(g, price, w - 5, 38, 14, { align: 'right', weight: 900, width: 32 }); type(g, 'SELL BY JAN 02', w - 5, 47, 4, { align: 'right', weight: 400 }); }) });
const sticker = (word, color, turn = -0.14) => ({ roughness: 0.4, clearcoat: 0.5, paint: sheetOf(60, 60, (g) => { fill(g, color); seal(g, 30, 30, 29.5, word, { color, points: 0, turn }); }, { grain: 0 }) });
/** A foam tray `w` by `d`, what is on it, film pulled tight over the lot, and what the counter stuck on. */
function trayed(name, [w, d, high], paper, badge, materials, inside, budget = 40000) {
  return def(name, { foam: FOAM, ...materials, film: FILM, ticket: paper, badge }, (m) => {
    const round = (a, k) => { const c = Math.sin(a), s = Math.cos(a), q = 1 / (Math.abs(c) ** 7 + Math.abs(s) ** 7) ** (1 / 7); return [c * q * w * k, s * q * d * k]; }, white = (p) => { const k = 0.93 + 0.07 * noise(p[0] * 300, p[1] * 300, p[2] * 300); return [0.9 * k, 0.88 * k, 0.83 * k]; };
    m.of('foam'); for (const back of [false, true]) m.sheet(m.n(96), m.n(16), (u, v) => { const a = (u * 2 - 1) * Math.PI * (back ? -1 : 1), t = v, k = t < 0.3 ? t / 0.3 * 0.8 : t < 0.8 ? 0.8 + 0.17 * (t - 0.3) / 0.5 : 0.97 + 0.03 * (t - 0.8) / 0.2, y = t < 0.3 ? 0 : t < 0.8 ? 0.0235 * smooth(0.28, 0.82, t) : 0.0235 - 0.0015 * ((t - 0.8) / 0.2) ** 2, [x, z] = round(a, Math.max(0.001, k)); return [x, y + (back ? 0.0032 : 0), z]; }, { color: white });
    inside(m);
    const top = 0.0245 + high; m.of('film').sheet(m.n(96), m.n(36), (u, v) => { const a = (u * 2 - 1) * Math.PI, k = v < 0.24 ? 1.008 : 1.008 * (1 - ((v - 0.24) / 0.76)), y = v < 0.24 ? 0.004 + 0.0205 * v / 0.24 : 0.0245 + high * Math.sin(Math.min(1, (1 - k / 1.008) * 1.9) * Math.PI / 2), [x, z] = round(a, Math.max(0.001, k)), crease = v > 0.24 ? 0.0011 * Math.sin(a * 23 + 3 * Math.sin(a * 5)) * smooth(0.25, 1, k) ** 2 : 0; return [x, y + crease, z]; });
    // (Stuck to the film, where it is flattest.)
    m.of('ticket').place({ move: [w * 0.46, top + 0.0012, d * 0.42], rot: [-Math.PI / 2 + 0.16, 0, 0.05] }, () => m.sheet(6, 4, (u, v) => [(u - 0.5) * 0.074, (v - 0.5) * 0.0475, -0.0025 * ((u - 0.5) * 2) ** 2], { both: false }));
    m.of('badge').place({ move: [-w * 0.6, top + 0.0002, d * 0.44], rot: [-Math.PI / 2 + 0.2, 0, 0.1] }, () => m.sheet(m.n(36), 2, (u, v) => { const a = (u * 2 - 1) * Math.PI, q = 0.0215 * (1 - v); return [Math.sin(a) * q, Math.cos(a) * q * -1, 0]; }, { uv: (u, v) => { const a = (u * 2 - 1) * Math.PI, q = 0.49 * (1 - v); return [0.5 + Math.sin(a) * q, 0.5 - Math.cos(a) * q]; } }));
  }, budget);
}
const WET = { roughness: 0.24, clearcoat: 0.9, clearcoatRoughness: 0.14 };
export const chicken = trayed('chicken', [0.115, 0.085, 0.028], ticket('BONELESS BREAST', 'CHICKEN · SKINLESS', '#d8901c', '$8.42'), sticker([['AIR', 13], ['CHILLED', 11]], '#1f6a9a'), { meat: { ...WET, paint: skinOf((d) => { const fiber = noise(d[0] * 5 + 4, d[1] * 24, d[2] * 30), far = fbm(d[0] * 2.2, d[1] * 2.2, d[2] * 2.2, 3); let k = mix3(S('#eeb09c'), S('#f8d2be'), fiber * 0.55 + far * 0.45); k = mix3(k, S('#fbecd6'), smooth(0.6, 0.76, fbm(d[0] * 4 + 8, d[1] * 9, d[2] * 5, 3)) * 0.75); k = mix3(k, S('#d8806e'), smooth(0.64, 0.8, fbm(d[0] * 3 + 2, d[1] * 3, d[2] * 6, 3)) * 0.4); return [...k, 0.35 + 0.35 * fiber]; }, { w: 768, h: 384, bump: 0.7 }) } }, (m) => {
  m.of('meat'); for (const [i, [x, z, a, size]] of [[-0.036, -0.012, 0.42, 1], [0.043, 0.014, -2.75, 0.94]].entries()) m.place({ move: [x, 0.0245, z], rot: [0.02, a, 0.03 * (i ? -1 : 1)], size }, () => m.ball((d) => { const t = d[0], w = 0.62 + 0.38 * smooth(1, -0.25, t), k = 1 + 0.07 * (fbm(d[0] * 2 + i * 5, d[1] * 2, d[2] * 2, 3) - 0.5) * 2 - 0.09 * Math.exp(-(((d[2] - 0.32 + 0.2 * t) / 0.1) ** 2)) * smooth(0, 0.4, d[1]); return [0.069 * k, 0.0235 * k * (0.62 + 0.38 * w), 0.043 * w * k]; }, { round: 64 }));
});
export const beef = trayed('beef', [0.115, 0.085, 0.036], ticket('GROUND BEEF 80/20', 'FRESH · NEVER FROZEN', '#a81c1c', '$7.18'), sticker([['80%', 17], ['LEAN', 13]], '#b8201c'), { meat: { ...WET, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.35 }, bed: { ...WET, roughness: 0.5 } }, (m) => {
  const mound = (x, z) => 0.0165 + 0.0265 * Math.sqrt(Math.max(0, 1 - (Math.abs(x / 0.1) ** 2.6 + Math.abs(z / 0.071) ** 2.6)));
  m.of('bed').sheet(m.n(48), m.n(14), (u, v) => { const a = (u * 2 - 1) * Math.PI, q = 1 - v * 0.999, x = Math.sin(a) * 0.099 * q, z = Math.cos(a) * 0.07 * q; return [x, Math.max(0.005, mound(x, z) - 0.0035), z]; }, { color: C('#6e120e') });
  // Minced: short soft strings of it as they fell from the plate, curled and pressed together.
  m.of('meat'); for (let i = 0; i < 330; i++) {
    const a = i * 2.39996, q = Math.sqrt((i + 0.5) / 330) * 0.985, x = Math.sin(a) * 0.096 * q, z = Math.cos(a) * 0.068 * q, way = some(i, 1) * T, curl = (some(i, 3) - 0.5) * 4.4, long = 0.0052 + 0.0042 * some(i, 2), fat = some(i, 4) > 0.84, tone = fat ? mix3(C('#f6dccb'), C('#eeb6a2'), some(i, 5)) : mix3(C('#b52a24'), C('#dd5548'), some(i, 5)), pts = [[x - Math.sin(way) * long * 1.5, z - Math.cos(way) * long * 1.5]];
    for (let k = 0; k < 3; k++) { const w = way + curl * (k - 1) * 0.34, l = pts.at(-1); pts.push([l[0] + Math.sin(w) * long, l[1] + Math.cos(w) * long]); }
    m.tube(pts.map(([X, Z], k) => [X, Math.max(0.007, mound(X, Z) + 0.0022 * some(i, 7) + 0.001 * Math.sin(k * 2 + i)), Z]), 0.0041 + 0.0009 * some(i, 6), { round: 8, long: 6, color: (p) => { const k = 0.84 + 0.3 * noise(p[0] * 380, p[1] * 380, p[2] * 380); return tone.map((c) => c * k); } });
  }
}, 70000);
export const turkey = trayed('turkey', [0.1, 0.07, 0.037], ticket('OVEN ROASTED', 'TURKEY BREAST · SLICED', '#2f7a34', '$5.96'), sticker([['DELI', 14], ['SLICED', 12]], '#2f7a34'), { meat: { ...WET, clearcoat: 0.5, roughness: 0.4 } }, (m) => {
  // Sliced thin and laid out in two rows, each slice half over the last, its edge browned by the oven.
  m.of('meat'); for (let i = 0; i < 16; i++) {
    const row = i % 2, k = Math.floor(i / 2), x = -0.054 + k * 0.0148 + row * 0.004, z = (row ? 0.026 : -0.026) + 0.004 * (some(i, 1) - 0.5), A = 0.036 + 0.003 * some(i, 2), B = 0.032 + 0.003 * some(i, 3);
    m.place({ move: [x, 0.0175 + 0.0008 * k + row * 0.003, z], rot: [0.04 * (some(i, 4) - 0.5), 0.5 * (some(i, 5) - 0.5), -0.36 - 0.05 * some(i, 6)] }, () => { for (const [lift, back] of [[0.0011, false], [0, true]]) m.sheet(m.n(44), m.n(9), (u, v) => {
      const a = (u * 2 - 1) * Math.PI * (back ? -1 : 1), q = 1 - v, out = 1 + 0.045 * Math.sin(a * 3 + i) + 0.025 * Math.sin(a * 7 + i * 2), X = Math.sin(a) * A * q * out, Z = Math.cos(a) * B * q * out;
      return [X, lift * Math.min(1, v * 14) + q ** 4 * (0.0022 * Math.sin(a * 5 + i * 1.7) + 0.0012 * Math.sin(a * 11 + i)) + 0.002 * Math.sin(X * 90 + i) + 0.0014 * Math.sin(Z * 150 + X * 60 + i * 2) - 0.004 * (X / A) ** 2, Z];
    }, { color: (p, n, u, v) => mix3(mix3(C('#f0cdb4'), C('#dfa88a'), fbm(p[0] * 70 + i, p[1] * 70, p[2] * 70, 3)), C('#9c5222'), smooth(0.1, 0.015, v) * 0.85) }); });
  }
});
export const bacon = def('bacon', { meat: { roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.08, paint: sheetOf(200, 100, (g, w, h) => {
  // Rashers, each lying over the next: lean and fat along the length of them.
  for (let i = 0; i < 6; i++) { const y = i * h / 6, b = h / 6; fill(g, '#f3d0bd', 0, y, w, b + 0.3); for (const [a, k, c] of [[0.1, 0.13, '#b8302c'], [0.34, 0.2, '#a82420'], [0.66, 0.11, '#c44038'], [0.84, 0.08, '#b0302a']]) { g.fillStyle = c; g.beginPath(); for (let x = 0; x <= w; x += 2) g.lineTo(x, y + b * (a + 0.09 * (noise(x * 0.035, i * 7, a * 9) - 0.5))); for (let x = w; x >= 0; x -= 2) g.lineTo(x, y + b * (a + k * (0.55 + 0.9 * noise(x * 0.05, i * 5 + 3, a * 7)))); g.fill(); } for (let k = 0; k < 90; k++) { g.fillStyle = k % 2 ? 'rgba(255,236,224,0.4)' : 'rgba(110,16,16,0.25)'; g.fillRect(some(k, i) * w, y + some(k, i + 6) * b, 6 + 10 * some(k, 3), 0.35); } shade(g, [[0, 'rgba(60,8,8,0.55)'], [0.16, 'rgba(60,8,8,0)'], [1, 'rgba(255,255,255,0.1)']], 0, y, 0, y + b, [0, y, w, b]); }
}, { relief(g, w, h) { for (let i = 0; i < 6; i++) shade(g, [[0, '#505050'], [0.2, '#8a8a8a'], [1, '#a4a4a4']], 0, i * h / 6, 0, (i + 1) * h / 6, [0, i * h / 6, w, h / 6]); }, bump: 1.4 }) }, sleeve: { roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.2, paint: sheetOf(196, 48, (g, w, h) => { shade(g, [[0, '#c4201c'], [1, '#7a0c0c']], 0, 0, 0, h); g.strokeStyle = '#f2d08a'; g.lineWidth = 1.2; g.strokeRect(4, 4, w - 8, h - 8); brand(g, 'Smokehouse', w * 0.36, 25, 19, { color: '#fff', width: 112, edges: [['#4a0606', 1.6]] }); type(g, 'THICK CUT BACON', w * 0.36, 37, 8, { font: 'Georgia, serif', color: '#f2d08a', width: 104 }); seal(g, w * 0.82, h / 2, 21, [['HICKORY', 7], ['SMOKED', 7]], { color: '#f2d08a', ink: '#5a0a0a', points: 20 }); }) }, film: FILM }, (m) => m.place({ size: [1, 1.25, 1] }, () => {
  m.of('meat').sheet(m.n(60), m.n(48), (u, v) => { const x = (u - 0.5) * 0.18, z = -(v - 0.5) * 0.082, step = (v * 6) % 1; return [x + 0.0025 * Math.sin(Math.floor(v * 6 - 1e-6) * 2.1), 0.012 + 0.006 * (1 - step) * 0.6 + 0.0016 * Math.sin(x * 60 + Math.floor(v * 6 - 1e-6)), z]; }).place({ move: [0, 0.0068, 0] }, () => m.box(0.178, 0.0126, 0.08, 0.004, { color: C('#e8b8a4') }));
  m.of('sleeve').place({ move: [0, 0.0168, 0.0165] }, () => { m.panel([-0.095, 0.0036, 0.0315], [0.095, 0.0036, 0.0315], [0.095, 0.0046, 0.004], [-0.095, 0.0046, 0.004], { nu: 8, nv: 4 }); m.panel([-0.095, -0.0165, 0.032], [0.095, -0.0165, 0.032], [0.095, 0.0036, 0.0315], [-0.095, 0.0036, 0.0315], { rect: [0, 0.02, 1, 0.045] }); });
  m.of('film').place({ move: [0, 0.0125, 0] }, () => m.box(0.195, 0.0225, 0.0925, 0.008, { fine: 24, swell: (p, n) => { const q = 0.0016 * (noise(p[0] * 60, p[1] * 60, p[2] * 90) - 0.5) + (n[1] > 0.5 ? 0.0012 : 0); return p.map((v, i) => v + n[i] * q); } }));
  m.place({ move: [0, 0.0012, 0] }, () => m.box(0.214, 0.0012, 0.104, 0.0005, {}));
}));
