/**
 * Nobody goes through himself, what he holds, or the floor: `node scripts/full-range/clip.mjs [ids] [0/4, a share of them]` tries every move at many moments and says where.
 * How thick each part of him is comes from the model itself, standing at rest; a point of one part is looked up in another as it would be there.
 */
import { createCast } from '../../examples/full-range/src/cast.js';
import { LIST, MOVES } from '../../examples/full-range/src/moves.js';

/** Pairs that are joined, or meant to touch. */
const JOINED = new Set(['head neck', 'neck chest', 'chest spine', 'spine hips', 'chest hips', ...['L', 'R'].flatMap((S) => [`chest arm${S}`, `spine arm${S}`, `neck arm${S}`, `arm${S} fore${S}`, `fore${S} hand${S}`, `arm${S} hand${S}`, `hips thigh${S}`, `spine thigh${S}`, `thigh${S} shin${S}`, `shin${S} foot${S}`, `thigh${S} foot${S}`]), 'thighL thighR', 'handL handR'].flatMap((p) => { const [a, b] = p.split(' '); return [`${a} ${b}`, `${b} ${a}`]; }));

export async function createClip() {
  const cast = await createCast();
  const flesh = cast.flesh(), points = flesh.parts.flatMap((part) => flesh.points(part, /^(hand|foot)/.test(part) ? 160 : 220).map((p) => ({ ...p, part }))), solid = flesh.parts.filter((n) => !/^hand/.test(n)), deep = (name, q) => flesh.deep(name, q)?.d ?? 0;
  const P = cast.props, round = (at, axis, long, r) => ({ at, axis, long, r }), X = 0, Y = 1, Z = 2;
  /** What he uses, as cylinders and boxes in its own frame. */
  const solids = {
    barbell: [round([0, 0, 0], X, 0.95, 0.014), ...[-1, 1].flatMap((m) => [round([m * 0.63, 0, 0], X, 0.03, 0.225), round([m * 0.68, 0, 0], X, 0.022, 0.15)])],
    bellL: [-1, 1].map((m) => round([m * (P.bellL.grip + P.bellL.reach) / 2, 0, 0], X, (P.bellL.reach - P.bellL.grip) / 2, P.bellL.girth * 0.93)), kettlebell: [{ ball: [0, P.kettlebell.bell, 0], r: P.kettlebell.girth }],
    barL: [round([0, 0, 0], Z, 0.09, 0.016)], wheel: [round([0, 0, 0], X, 0.04, 0.095)],
    chair: [{ box: [0, 0.435, 0], half: [0.23, 0.025, 0.22] }, { box: [0, 0.77, -0.245], half: [0.21, 0.13, 0.015] }, ...[-1, 1].map((x) => round([x * 0.2, 0.21, 0.2], Y, 0.21, 0.011))],
  }; solids.bellR = solids.bellL; solids.barR = solids.barL;
  const inside = (s, p) => { if (s.ball) return s.r - Math.hypot(p[0] - s.ball[0], p[1] - s.ball[1], p[2] - s.ball[2]); if (s.box) return Math.min(...[0, 1, 2].map((i) => s.half[i] - Math.abs(p[i] - s.box[i]))); const d = [0, 1, 2].map((i) => p[i] - s.at[i]), u = [0, 1, 2].filter((i) => i !== s.axis); return Math.min(s.long - Math.abs(d[s.axis]), s.r - Math.hypot(d[u[0]], d[u[1]])); };
  /** The worst of each kind at that moment: { 'handL in thighL': meters, ... }. */
  function at(move, t, other = false) {
    cast.play({ move, t, other }); const worst = {}, note = (what, d) => { if (d > (worst[what] ?? 0)) worst[what] = d; }, root = cast.man.group.children[0], W = root.matrixWorld.elements, scale = root.scale.y;
    const used = Object.entries(P).filter(([n, p]) => p.group.visible && solids[n]).map(([n, p]) => ({ n, M: p.group.matrixWorld.elements }));
    for (const p of points) {
      const q = [p.s.posed[3 * p.i], p.s.posed[3 * p.i + 1], p.s.posed[3 * p.i + 2]], w = [q[0] * W[0] + W[12], q[1] * W[5] + W[13], q[2] * W[10] + W[14]];
      note(`${p.part} under the floor`, -w[1]);
      for (const { n, M } of used) { const d = w.map((v, i) => v - M[12 + i]), l = [0, 4, 8].map((c) => M[c] * d[0] + M[c + 1] * d[1] + M[c + 2] * d[2]); for (const s of solids[n]) { const v = inside(s, l); if (v > 0) note(`${p.part} in ${n}`, v); } }
      for (const name of solid) if (name !== p.part && !JOINED.has(`${p.part} ${name}`)) { const v = deep(name, q); if (v > 0) note(`${p.part} in ${name}`, v * scale); }
    }
    return worst;
  }
  /** How low each foot, hand and weight is at that moment, and where the hands are, meters. */
  function low(move, t, other = false) {
    cast.play({ move, t, other }); const root = cast.man.group.children[0], W = root.matrixWorld.elements, out = { hands: {} };
    for (const p of points) if (/^(hand|foot)/.test(p.part)) { const w = [0, 1, 2].map((k) => p.s.posed[3 * p.i + k] * W[k * 5] + W[12 + k]); out[p.part] = Math.min(out[p.part] ?? 9, w[1]); if (/^hand/.test(p.part)) out.hands[p.part] ??= w; }
    for (const [n, p] of Object.entries(P)) if (p.group.visible && /^(barbell|bell[LR]|kettlebell)$/.test(n)) for (const s of solids[n]) { const M = p.group.matrixWorld.elements, c = s.ball ?? s.at, y = M[1] * c[0] + M[5] * c[1] + M[9] * c[2] + M[13], up = s.ball ? 0 : M[4 * s.axis + 1]; out[n] = Math.min(out[n] ?? 9, y - s.r * Math.sqrt(Math.max(0, 1 - up * up)) - (s.long ?? 0) * Math.abs(up)); }
    return out;
  }
  return { cast, at, low };
}
/** What may be, meters: soft against soft gives a little; a hand closes on what it holds; he sinks a little into a mat and a seat. */
export const least = (what) => (/under the floor/.test(what) ? 0.025 : /in chair/.test(what) ? 0.03 : /hand\w in (bar[LR]|barbell|bell|wheel|kettle)/.test(what) ? 0.022 : /thigh\w in (spine|chest)|(spine|chest) in thigh/.test(what) ? 0.035 : 0.02);
export function tried(clip, move, steps = 12) {
  const bad = {}; for (const t of move.stretch ? [0, 0.5, 1] : move.still ? [0] : Array.from({ length: steps }, (_, i) => i / steps)) for (const [what, d] of Object.entries(clip.at(move, t))) if (d > least(what) && d > (bad[what]?.d ?? 0)) bad[what] = { d, t };
  return bad;
}
if (process.argv[1]?.endsWith('clip.mjs')) {
  const clip = await createClip(), share = process.argv.find((a) => /^\d\/\d$/.test(a))?.split('/').map(Number), ids = process.argv.slice(2).filter((a) => !a.includes('/')); let n = 0;
  for (const m of (ids.length ? ids.map((id) => MOVES[id]) : LIST).filter((_, i) => !share || i % share[1] === share[0])) { const bad = Object.entries(tried(clip, m)).sort((a, b) => b[1].d - a[1].d); if (bad.length) { n++; console.log(m.id.padEnd(13), bad.slice(0, 7).map(([w, { d, t }]) => `${w} ${(d * 100).toFixed(1)}@${t.toFixed(2)}`).join('; ')); } }
  console.log(n ? `${n} moves to put right` : 'Nothing goes through anything.');
}
