// Fits the shonen fist's thumb: the turn at its root (`thumbTurn`) and the curl of its three joints that fold
// it across the front of the curled index and middle fingers, clear of them, instead of sticking up out of
// the fist as one curl axis swings it. Prints the numbers for SHONEN_HANDS.fist in src/people/shonen/hands.js.
//   node scripts/shonen/thumbfit.mjs [seed]
import { FINGERS } from '../../src/people/shonen/data.js';
import { SHONEN_HANDS } from '../../src/people/shonen/hands.js';

// A seeded random (mulberry32), so a fit is the same each run.
let seed = Number(process.argv[2] ?? 1) >>> 0;
const random = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, s) => a.map((v) => v * s);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), unit = (a) => mul(a, 1 / (len(a) || 1));
const rot = (axis, ang) => { const [x, y, z] = unit(axis), c = Math.cos(ang), s = Math.sin(ang), C = 1 - c;
  return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]]; };
const mm = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const mv = (A, v) => A.map((r) => dot(r, v));
const rv = (v) => (len(v) < 1e-9 ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : rot(v, len(v)));
function finger(name, amounts) { const { joints, curl } = FINGERS[name]; const out = [joints[0]]; let R = [[1,0,0],[0,1,0],[0,0,1]];
  for (let j = 0; j < 3; j++) { R = mm(R, rot(curl, amounts[j])); out.push(add(out[j], mv(R, sub(joints[j + 1], joints[j])))); } return out; }
function thumb(turn, a) { const { joints, curl } = FINGERS.thumb; const out = [joints[0]]; let R = mm(rv(turn), rot(curl, a[0]));
  for (let j = 0; j < 3; j++) { if (j) R = mm(R, rot(curl, a[j])); out.push(add(out[j], mv(R, sub(joints[j + 1], joints[j])))); } return out; }
const segDist = (p1, q1, p2, q2) => { let best = Infinity; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const a = add(p1, mul(sub(q1, p1), i / 4)), b = add(p2, mul(sub(q2, p2), j / 4)); best = Math.min(best, len(sub(a, b))); } return best; };
const fist = SHONEN_HANDS.fist;
const F = Object.fromEntries(['index', 'middle', 'ring', 'pinky'].map((n) => [n, finger(n, fist.fingers)]));
const mid = (P) => mul(add(P[2], P[3]), 0.5);
// The fist's front (where the middle phalanges are), out from the palm.
const palmMid = mul(add(FINGERS.index.joints[0], FINGERS.pinky.joints[0]), 0.5);
const out = unit(sub(mul(add(mid(F.index), mid(F.middle)), 0.5), palmMid));
const RT = 0.0095, RF = 0.0085;
const Tip = add(mid(F.middle), mul(out, RT + RF - 0.002)), Ip = add(mid(F.index), mul(out, RT + RF - 0.002));
console.log('out', out.map((v) => v.toFixed(3)), 'Ip', Ip.map((v) => v.toFixed(3)), 'Tip', Tip.map((v) => v.toFixed(3)));
const cost = (p) => { const turn = p.slice(0, 3), a = p.slice(3, 6); const J = thumb(turn, a);
  let c = 40 * len(sub(J[3], Tip)) ** 2 + 30 * len(sub(J[2], Ip)) ** 2;
  // No part of the thumb in the curled fingers or the palm.
  for (const n of ['index', 'middle', 'ring']) for (let s = 1; s < 3; s++) for (let f = 1; f < 3; f++) { const d = segDist(J[s], J[s + 1], F[n][f], F[n][f + 1]); if (d < RT + RF) c += 3 * (RT + RF - d) ** 2 * 40; }
  for (const x of a) if (x < 0) c += x * x * 0.01; if (a[1] > 1.4) c += (a[1] - 1.4) ** 2 * 0.01; if (a[2] > 1.4) c += (a[2] - 1.4) ** 2 * 0.01;
  c += 1e-5 * dot(turn, turn); return c; };
// Nelder-Mead
function nm(f, x0, step = 0.3, iters = 1500) { let S = [x0, ...x0.map((_, i) => x0.map((v, j) => v + (i === j ? step : 0)))].map((x) => ({ x, f: f(x) }));
  for (let k = 0; k < iters; k++) { S.sort((a, b) => a.f - b.f); const n = x0.length, c = S.slice(0, n).reduce((acc, s) => acc.map((v, i) => v + s.x[i] / n), new Array(n).fill(0));
    const w = S[n], refl = c.map((v, i) => v + (v - w.x[i])), fr = f(refl);
    if (fr < S[0].f) { const e = c.map((v, i) => v + 2 * (v - w.x[i])), fe = f(e); S[n] = fe < fr ? { x: e, f: fe } : { x: refl, f: fr }; }
    else if (fr < S[n - 1].f) S[n] = { x: refl, f: fr };
    else { const ct = c.map((v, i) => v + 0.5 * (w.x[i] - v)), fc = f(ct); if (fc < w.f) S[n] = { x: ct, f: fc }; else S = S.map((s, i) => (i ? { x: s.x.map((v, j) => S[0].x[j] + 0.5 * (v - S[0].x[j])), f: 0 } : s)).map((s) => ({ x: s.x, f: f(s.x) })); } }
  S.sort((a, b) => a.f - b.f); return S[0]; }
let best = null;
for (let tries = 0; tries < 10; tries++) { const x0 = [random() - .5, random() - .5, random() - .5, random() * .8, random() * 1.2, random() * 1.2].map((v, i) => (i < 3 ? v * 2 : v));
  const r = nm(cost, x0); if (!best || r.f < best.f) best = r; }
const J = thumb(best.x.slice(0, 3), best.x.slice(3));
console.log('cost', best.f.toExponential(2), 'params', best.x.map((v) => +v.toFixed(4)));
console.log('tip err', len(sub(J[3], Tip)).toFixed(4), 'ip err', len(sub(J[2], Ip)).toFixed(4), 'turn deg', (len(best.x.slice(0, 3)) * 180 / Math.PI).toFixed(1));
for (const n of ['index', 'middle', 'ring']) console.log(n, [1, 2].map((s) => Math.min(...[1, 2].map((f) => segDist(J[s], J[s + 1], F[n][f], F[n][f + 1])))).map((d) => d.toFixed(4)).join(' '));
