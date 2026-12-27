/** Closes a hand on a thing: the thing is laid on his palm, and then every finger is curled until its own skin meets it. */
import { curlFingers } from 'madness-engine/people/shonen/hands.js';

const NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'], sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mixed = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** How far outside a thing a point is, in the thing's own space: a box with round edges, a ball, a bar along y. */
export const solid = {
  box: (w, h, d, r) => (p) => { const q = [w / 2, h / 2, d / 2].map((v, i) => Math.abs(p[i]) - v + r); return Math.hypot(...q.map((v) => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - r; },
  ball: (r) => (p) => Math.hypot(...p) - r, bar: (r) => (p) => Math.hypot(p[0], p[2]) - r,
};

export function createGrasp(him, fingers, k) {
  const { data } = him.parts.find((p) => p.name === 'hands'), { position: P, skinIndex: J, skinWeight: W } = data, skins = { L: {}, R: {} };
  for (let v = 0; v < P.length / 3; v++) {
    let b = 0; for (let q = 1; q < 4; q++) if (W[v * 4 + q] > W[v * 4 + b]) b = q;
    const name = k.names[J[v * 4 + b]], S = name.at(-1), part = NAMES.find((n) => name.startsWith(n)) ?? (name.startsWith('hand') ? 'palm' : null); if (part) (skins[S][part] ??= []).push(v);
  }
  /** Every point of `part` of hand `S` as `k` has it now. */
  const each = (S, part, visit) => { const M = k.matrices; for (const v of skins[S][part]) { let x = 0, y = 0, z = 0; for (let q = 0; q < 4; q++) { const w = W[v * 4 + q]; if (w <= 0) continue; const o = J[v * 4 + q] * 12, a = P[v * 3], b = P[v * 3 + 1], c = P[v * 3 + 2]; x += w * (M[o] * a + M[o + 1] * b + M[o + 2] * c + M[o + 3]); y += w * (M[o + 4] * a + M[o + 5] * b + M[o + 6] * c + M[o + 7]); z += w * (M[o + 8] * a + M[o + 9] * b + M[o + 10] * c + M[o + 11]); } visit([x, y, z]); } };
  /**
   * `S`: which hand; `far`: the thing's way outside (one of `solid`); `axes`: its x, y and z, and `at`, its middle, as the hand hangs at rest (from the wrist): it is moved out of the palm along `away`
   * till it is clear. `open` and `shut`: the shapes each finger goes between. Gives { at, axes, shape }.
   */
  const grasp = function (S, { far, axes, at, away, open, shut, skip = [], room = 0.0006 }) {
    const wrist = k.pivots[k.index.get(`hand${S}`)], outside = (p, c) => { const d = sub(sub(p, wrist), c); return far(axes.map((a) => dot(d, a))); }, shape = { fingers: open.fingers, thumb: [...open.thumb], each: {}, spread: open.spread };
    const set = () => { k.reset(); curlFingers(k, fingers, shape, S); k.compute(); }, least = (part, c) => { let n = Infinity; each(S, part, (p) => { n = Math.min(n, outside(p, c)); }); return n; };
    set(); let c = [...at]; for (let i = 0; i < 60; i++) { const n = least('palm', c); if (n >= room) break; c = c.map((v, q) => v + away[q] * Math.max(0.0004, room - n)); }
    for (const name of NAMES) {
      const thumb = name === 'thumb', a = thumb ? open.thumb : open.each?.[name] ?? open.fingers, b = thumb ? shut.thumb : shut.each?.[name] ?? shut.fingers, put = (v) => { if (thumb) shape.thumb = v; else shape.each[name] = v; set(); return least(name, c); };
      if (skip.includes(name)) { put(a); continue; }
      let t = 0; while (t < 1 && put(mixed(a, b, Math.min(1, t + 0.02))) > room) t += 0.02; const last = mixed(a, b, Math.min(1, t));
      // (Its knuckle stops there; the joints past it go on round.)
      let u = 0; while (u < 1 && put([last[0], ...mixed(last.slice(1), b.slice(1).map((v) => v + 0.35), Math.min(1, u + 0.03))]) > room) u += 0.03; put([last[0], ...mixed(last.slice(1), b.slice(1).map((v) => v + 0.35), Math.min(1, u))]);
    }
    k.reset(); return { at: c, axes, shape };
  };
  /** Every point of hand `S` as `k` has it, from the wrist. */
  grasp.skin = (S) => { const wrist = k.pivots[k.index.get(`hand${S}`)], out = []; for (const part of Object.keys(skins[S])) each(S, part, (p) => out.push(sub(p, wrist))); return out; };
  return grasp;
}
