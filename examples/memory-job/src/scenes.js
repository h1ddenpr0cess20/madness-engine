/**
 * The director: what is on the page at a beat. A scene gives { page, under, views }: `page` is the paper, and each view a camera { at, look, fov, roll } with
 * a place on the page { x, y, k }, how to put everybody where they are for it (`pose`), and what is cut out under and over them. The tricks are in tricks.js;
 * the scenes here are made up as they come, each shot of its own blows, its own angle and its own side.
 */
import { add, clamp, hash, HIPS, mix, smooth, strike, TAU } from './cast.js';
import { createChain } from './chain.js';
import { PAPER } from './cut.js';
import { spun } from './fight.js';
import { chips, mark, out, poly, sweep, wipe } from './marks.js';
import { BEAT } from './score.js';
import { createTricks } from './tricks.js';

const OF = { A: 'clay', S: 'mint' }, OTHER = { clay: 'mint', mint: 'clay' }, KEYS = [[-0.6, 0.6, 0.4], [0.7, 0.55, 0.3], [-0.85, 0.35, 0.3], [0.55, 0.7, 0.45], [-0.4, 0.8, 0.3]];
const since = (beat, at) => (beat - at) * BEAT;

/** The angles. `p` is where it lands and `m` which side of them: from there if whoever strikes faces +z. `y` counts from the ground if `floor`. */
const CAMS = {
  low: (m) => ({ at: [1.35 * m, -1.0, 0.7], look: [0, -0.1, -0.15], fov: 62, roll: 0.2 * m, x: 0.08 * m }), worm: (m) => ({ at: [0.45 * m, -1.7, 0.75], look: [0, 0.05, -0.05], fov: 62, roll: -0.3 * m, y: -0.1 }),
  top: (m) => ({ at: [0.02, 2.9, -0.15], look: [0, 0, -0.2], fov: 44, roll: 0.7 * m }), slant: (m) => ({ at: [-1.4 * m, 1.4, -1.1], look: [0, 0, 0], fov: 46, roll: -0.12 * m, x: -0.1 * m }),
  over: (m) => ({ at: [0.55 * m, 0.4, -1.5], look: [0, -0.1, 0], fov: 52, roll: 0.08 * m, x: -0.06 * m }), behind: (m) => ({ at: [0.75 * m, 0.4, 1.45], look: [0, -0.1, -0.3], fov: 52, roll: 0.07 * m, x: -0.12 * m }),
  tight: (m) => ({ at: [1.35 * m, 0.0, 0.08], look: [0, -0.06, -0.02], fov: 38, roll: 0.12 * m }), profile: (m) => ({ at: [-1.15 * m, 0.14, -0.7], look: [0, -0.05, 0], fov: 46, roll: 0.1 * m, x: 0.06 * m }),
  ankle: (m) => ({ floor: true, at: [1.9 * m, 0.1, -0.45], look: [0, 0.85, -0.2], fov: 62, roll: -0.1 * m, x: 0.05 * m }), dutch: (m) => ({ floor: true, at: [3.2 * m, 0.9, 0.35], look: [0, 1.05, -0.15], fov: 42, roll: 0.34 * m }),
  giant: (m) => ({ at: [0.95 * m, -1.1, -1.25], look: [0, 0.0, 0], fov: 74, roll: 0.14 * m, x: 0.1 * m }), under: (m) => ({ at: [0.25 * m, -2.7, 0.2], look: [0, 0, -0.15], fov: 48, roll: 0.9 * m }),
  flat: (m) => ({ floor: true, at: [7.5 * m, 1.1, -0.2], look: [0, 1.0, -0.2], fov: 20, x: -0.1 * m }), long: (m) => ({ floor: true, at: [9 * m, 1.2, -0.2], look: [0, 1.05, -0.2], fov: 24, x: 0.42 * m, y: -0.34, k: 0.55 }),
  high: (m) => ({ floor: true, at: [2.9 * m, 3.6, -1.9], look: [0, 0.95, -0.15], fov: 36, roll: 0.1 * m }), front: (m) => ({ floor: true, at: [2.9 * m, 1.3, 2.7], look: [0, 1.05, -0.1], fov: 34, roll: -0.05 * m }),
};
/** The camera a person may ask for, and what stands in for it. */
export const HELD = { side: 'flat', low: 'low', top: 'top', close: 'tight', over: 'over' };
const NEAR = new Set(['low', 'worm', 'top', 'slant', 'over', 'behind', 'tight', 'profile', 'giant', 'under']);

export function createScenes(cast) {
  const { A, S } = cast, tricks = [createTricks(cast), createTricks(cast, { swap: true })], chain = createChain(cast), chains = new Map();
  /** The two of them through a shot: worked out once. */
  function runOf(q, id = q.id, hits = q.hits) { let c = chains.get(id); if (!c || c.hits !== hits) { c = { hits, ...chain(hits, { aloft: q.aloft, seed: q.seed }) }; chains.set(id, c); if (chains.size > 24) chains.delete(chains.keys().next().value); } return c; }

  /** The page as it was before `beat`, and who is taking it. */
  const taken = (hits, beat, page) => hits.findLast((h) => h.page && beat >= h.beat + 0.12 / BEAT)?.page ?? page;
  function pageOf(s, beat) { const all = s.lands.filter((h) => h.page); return taken(all, beat, all[0]?.was ?? s.page); }

  /** One shot, as a view: `cam` instead of its own angle. */
  function shot(q, beat, { cam = q.cam, held = null, wipes = true, amount = 1, extra = {} } = {}) {
    const run = runOf(q), name = held ?? cam, m = q.side, r = (i) => hash(q.seed + i * 1.7) - 0.5, last = run.run.at(-1), key = KEYS[Math.floor(hash(q.seed + 4) * KEYS.length)], c = CAMS[name](m), t = clamp((beat - q.from) / Math.max(0.5, q.to - q.from));
    // It looks at what is to land next, and slides over to it from the last.
    const n = Math.max(0, run.run.findIndex((e) => e.h.beat + 0.3 > beat)), spots = run.run.map((e) => e.spot), i = run.run.some((e) => e.h.beat + 0.3 > beat) ? n : spots.length - 1, w = i > 0 ? smooth(run.run[i - 1].h.beat + 0.05, run.run[i].h.beat, beat) : 1, by = last?.h.by ?? 'A', yaw = by === 'A' ? 0 : Math.PI;
    let p = last ? (i > 0 ? mix(spots[i - 1], spots[i], w) : spots[i]) : [0, HIPS + 0.45, 0.5]; const s0 = last ? since(beat, run.run[i > 0 && w < 0.5 ? i - 1 : i].h.beat) : -1;
    if (c.floor) p = [p[0], q.aloft ? p[1] - 1.45 : 0, p[2]]; else p = [p[0], mix(p[1], HIPS + 0.25, 0.3), p[2]];
    // No two are quite alike: nearer or farther, a little round, a little over.
    const far = 1 + 0.26 * r(1) - 0.05 * t, turn = 0.5 * r(2) + 0.07 * m * t, off = spun(c.at.map((v, j) => (c.floor && j === 1 ? v : v * far)), yaw + turn), punch = amount && s0 >= 0 ? 0.035 * Math.exp(-s0 / 0.1) : 0;
    const at = add(p, off), look = add(p, spun(c.look, yaw));
    return { at: mix(at, look, punch), look, fov: c.fov, roll: (c.roll ?? 0) * (0.7 + hash(q.seed + 8) * 0.6) + 0.1 * r(3), x: (c.x ?? 0) + 0.12 * r(5), y: (c.y ?? 0) + 0.06 * r(6), k: c.k ?? 1, key, middle: [p[0], q.aloft ? 1 : 1.0, p[2]], reach: 2.4, ...extra,
      pose: () => run.set(beat),
      under(g, to, W, H) {
        const e = run.run.findLast((o) => o.h.beat <= beat); if (!e || e.h.air) return; const s = since(beat, e.h.beat), a = to(e.spot) ?? [W / 2, H / 2, H / 2], from = to(e.path[2]), way = from ? Math.atan2(a[1] - from[1], a[0] - from[0]) : 0.4;
        if (wipes) wipe(g, W, H, a, s < 0.12 ? s / 0.12 : 0, PAPER[e.h.page], e.h.beat);
        if (!amount) return; const paper = wipes ? e.h.page : null, inks = ['bone', 'black', OF[e.h.by]].filter((o) => o !== paper), R = Math.min(H * 0.42, Math.max(H * 0.07, a[2] * 0.42)) * (0.55 + 0.45 * e.h.force);
        mark(g, W, H, e.h.mark, a, s, { R, seed: q.seed + e.h.beat, way, one: PAPER[inks[0]], two: PAPER[inks[1]] }); if (amount > 1) mark(g, W, H, e.h.mark === 'wedges' ? 'ring' : 'wedges', a, s * 0.8, { R: R * 1.1, seed: q.seed + e.h.beat + 5, one: PAPER[inks[1]], two: PAPER[inks[0]] });
      },
      over(g, to, W, H) {
        if (!amount) return;
        for (const e of run.run) { const u = since(beat, e.h.beat), a = to(e.spot); if (!a || u < -0.1 || u > 0.6) continue;
          if (u < 0.035) { const many = Math.max(3, Math.round(e.path.length * clamp((u + 0.12) / 0.12))); sweep(g, e.path.slice(0, many).map(to), Math.min(H * 0.06, 0.07 * a[2]), PAPER.bone); }
          if (!e.h.air) chips(g, a, u, { R: Math.min(H * 0.16, Math.max(H * 0.03, 0.2 * a[2])), n: amount > 1 ? 22 : 5 + Math.round(6 * e.h.force), seed: q.seed + e.h.beat * 7, colors: [PAPER.bone, PAPER.black, PAPER[OTHER[OF[e.h.by]]]] }); }
      } };
  }
  const shotAt = (s, beat) => s.shots.findLast((q) => q.from <= beat + 1e-6) ?? s.shots[0];
  /** All its blows as one take. */
  const whole = (s) => { const q = s.shots[0]; return { ...q, id: `${s.id}/all`, hits: s.takes ??= s.shots.flatMap((o) => o.hits).map((h, i, all) => (all[i + 1] && h.how !== 'jolt' ? { ...h, how: h.how === 'spin' || h.how === 'rise' ? 'twirl' : 'stagger' } : h)), from: s.from, to: s.to }; };

  const SCENES = {
    bout: (s, beat, env) => ({ page: pageOf(s, beat), views: [shot(shotAt(s, beat), beat, env)] }),
    cutup: (s, beat, env) => ({ page: pageOf(s, beat), views: [shot(shotAt(s, beat), beat, env)] }),
    // Far off, one take, a lot of empty paper.
    wide: (s, beat, env) => ({ page: pageOf(s, beat), views: [shot(whole(s), beat, { ...env, cam: s.cam === 'long' ? 'long' : 'flat', extra: { x: s.side * mix(-0.42, 0.34, (beat - s.from) / (s.to - s.from)), ...(s.cam === 'long' ? {} : { x: s.side * mix(0.16, -0.16, (beat - s.from) / (s.to - s.from)) }) } })] }),
    // The same moment twice: enormous, and tiny.
    giant(s, beat, env) { const q = whole(s), t = (beat - s.from) / (s.to - s.from), tall = env.H > env.W, bar = Math.floor((beat - s.from) / 4); return { page: pageOf(s, beat), views: [shot({ ...q, seed: q.seed + bar * 3, side: bar % 2 ? s.side : -s.side }, beat, { ...env, cam: ['tight', 'low', 'profile', 'worm', 'slant', 'giant'][(s.seed + 5 * bar) % 6], extra: tall ? { y: 0.3 } : { x: s.side * -0.3 } }), shot(q, beat, { ...env, cam: 'long', wipes: false, amount: 0, extra: tall ? { x: s.side * mix(0.3, -0.2, t), y: -0.7, k: 0.4 } : { x: s.side * mix(0.72, 0.62, t), y: -0.55, k: 0.42 } })] }; },
    // Lights out: only their edges, and what is hit.
    dark(s, beat, env) {
      const q = shotAt(s, beat), v = shot(q, beat, { ...env, wipes: false }), h = q.hits.findLast((o) => o.beat <= beat && !o.air), f = h && h.how !== 'jolt' && since(beat, h.beat) < 0.09, e = s.seed % 2 ? 1 : -1;
      return { page: f ? OF[h.by] : 'black', views: [{ ...v, bite: f ? 0 : 0.08, swap: f ? { clay: 'black', mint: 'black', bone: 'black' } : {}, key: [e * 0.95, 0.4, 0.05] }] };
    },
    // Slips of paper, one to a blow.
    panels(s, beat, env) {
      const n = s.shots.length, tall = env.H > env.W, lean = mix(-0.16, 0.16, s.slant), views = [], over = [];
      s.shots.forEach((q, i) => {
        const h = q.hits[0], from = h ? h.beat - (i ? 0.45 : 1) : s.from, e = out(since(beat, from) / 0.13); if (e <= 0) return;
        const done = h && beat >= h.beat && !h.air, paper = done ? OF[h.by] : i % 2 ? 'bone' : 'black', dir = (i + s.seed) % 2 ? 1 : -1, c = (2 * (i + 0.5)) / n - 1;
        const clip = (W, H) => { const L = tall ? H : W, B = tall ? W : H, a = (L * i) / n, b = (L * (i + 1)) / n, d = lean * B * 0.5, slide = dir * (1 - e) * B * 1.1, g = L * 0.006, edge = (x, sign) => (x < 1 || x > L - 1 ? x + (x < 1 ? -B : B) : x + sign * g), P = [[edge(a, 1) - d, -20 + slide], [edge(b, -1) - d, -20 + slide], [edge(b, -1) + d, B + 20 + slide], [edge(a, 1) + d, B + 20 + slide]]; return tall ? P.map(([x, y]) => [y, x]) : P; };
        const view = (at) => shot(q, at, { ...env, wipes: false, extra: { ...(tall ? { x: 0, y: -c } : { x: c, y: 0 }), k: n > 2 ? 0.72 : 0.85, clip, paper } }), rest = h ? h.beat + 0.55 / BEAT : 0;
        // (One that is over stays as it was left, and is not drawn again.)
        if (h && beat > rest) over.push([clip(env.W, env.H), paper, env.keep(`panel ${s.id} ${i}`, env.W, env.H, { ...view(rest), whole: false })]); else views.push(view(beat));
      });
      return { page: s.page === 'black' ? 'bone' : 'black', views, under(g, W, H) { for (const [P, paper, pic] of over) { g.save(); g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip(); g.fillStyle = PAPER[paper]; g.fillRect(-W, -H, 3 * W, 3 * H); g.drawImage(pic, 0, 0); g.restore(); } } };
    },
    // One blow, taken apart: an instant to a half beat, and each stays where it was put.
    strobe(s, beat, { W, H, keep, amount }) {
      const q = s.shots[0], h = q.hits[0], tall = H > W, U = [-0.24, -0.12, -0.05, 0.02, 0.12, 0.26, 0.42], n = U.length, page = s.page === 'bone' ? 'black' : 'bone';
      return { page, views: [], under(g) {
        if (!h) return; const w = Math.round((tall ? W : W / n) * 1.7), z = Math.round(tall ? (H / n) * 1.5 : H * 0.62);
        for (let i = 0; i < n; i++) {
          const from = s.from + 0.5 + i * 0.5, e = out(since(beat, from) / 0.08); if (e <= 0) continue;
          const pic = keep(`strobe ${s.id} ${i}`, w, z, { ...shot(q, h.beat + U[i] / BEAT, { cam: 'flat', extra: { x: 0, y: 0, k: tall ? 0.95 : 0.8, roll: 0 } }), under: null, over: null }), c = (i + 0.5) / n, cx = tall ? W * 0.5 : W * c, cy = tall ? H * c : H * (0.5 + 0.09 * Math.sin(i * 1.3 + s.seed));
          if (i === 3 && amount) mark(g, W, H, h.mark, [cx, cy - z * 0.12, H], since(beat, from), { R: z * 0.4, seed: s.seed, one: PAPER[OF[h.by]], two: PAPER[page === 'bone' ? 'black' : 'bone'] });
          const d = i === 3 ? 1.16 : 1; g.drawImage(pic, cx - (w * d) / 2, cy - (z * d) / 2 + (1 - e) * z * 0.3, w * d, z * d);
        }
      } };
    },
    // Down through one frame inside another, and still at it.
    fall(s, beat, env) {
      const q = shotAt(s, beat), l = beat - s.from, paper = pageOf(s, beat), ink = paper === 'black' ? OF[s.lands[0]?.by ?? 'A'] : paper, m = s.side;
      return { page: 'black', under(g, W, H) {
        const z = l * 0.5 + (0.12 * Math.sin(l * TAU)) / Math.PI; g.save(); g.translate(W / 2, H / 2);
        for (let i = 13; i >= -2; i--) {
          const n = i - (z % 2) + 2, k = 1.42 ** (n - 6.4), sides = s.sides, tilt = m * (s.twist * (n + z) * 2 + 0.05 * l); g.save(); g.rotate(tilt); g.fillStyle = PAPER[((i % 2) + 2) % 2 ? 'black' : ink];
          if (sides === 4) { const w = W * k, h = H * k; g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(-w * 0.02, -h / 2); g.lineTo(-w * 0.02, -h * 0.44); g.lineTo(w * 0.03, -h * 0.44); g.lineTo(w * 0.03, -h / 2); g.lineTo(w / 2, -h / 2); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2, h / 2); g.fill(); } else { const R = Math.hypot(W, H) * 0.72 * k; poly(g, Array.from({ length: sides }, (_, j) => { const a = ((j + 0.25) / sides) * TAU; return [Math.cos(a) * R, Math.sin(a) * R]; }), g.fillStyle); }
          g.restore();
        }
        g.restore();
      }, views: [(() => { const v = shot(q, beat, { ...env, wipes: false }); return { ...v, k: NEAR.has(env.held ?? q.cam) ? 0.8 : 1.05, roll: v.roll + m * (0.4 * Math.sin(l * 0.5 + s.seed) + 0.06 * l) }; })()] };
    },
    // One of them is a wheel of blades, and the other is in the middle of it.
    pinwheel(s, beat, { W, H, sprite }) {
      const l = beat - s.from, t = l < 2 ? mix(0.2, 0.5, (l / 2) ** 1.4) : mix(0.5, 0.72, (l - 2) / 2), turn = s.side * (0.35 * l + 0.21 * l * l), D = Math.min(H, W * 1.15), size = Math.round(D), who = cast[s.by], other = s.by === 'A' ? S : A, ink = OTHER[s.page], n = s.blades;
      return { page: s.page, under(g) {
        g.save(); g.translate(W / 2, H / 2); g.rotate(-turn * 0.7); const teeth = 14 + (s.seed % 12), r = D * (0.47 + 0.02 * Math.exp(-(l % 1) * 5)); poly(g, Array.from({ length: 2 * teeth }, (_, i) => { const a = ((i + (i % 2 ? 0.75 : 0)) / (2 * teeth)) * TAU, d = r * (i % 2 ? 0.84 : 1.14); return [Math.cos(a) * d, Math.sin(a) * d]; }), PAPER.black); poly(g, Array.from({ length: 40 }, (_, i) => [Math.cos((i / 40) * TAU) * r * 0.36, Math.sin((i / 40) * TAU) * r * 0.36]), PAPER[ink]); g.restore();
        const one = sprite('blade', size, size, { at: [0.6, 0.9, 3.3], look: [0, 1.0, 0], fov: 40, x: -0.02, key: [-0.6, 0.6, 0.45], pose() { other.hide(); who.set([0, HIPS, 0], [-0.5], { ...strike(s.move, t, beat * BEAT), gust: 0.9 }); } }), k = n > 5 ? 0.62 : 0.72;
        for (let i = 0; i < n; i++) { g.save(); g.translate(W / 2, H / 2); g.rotate(turn + (i / n) * TAU); g.scale(k, k); g.drawImage(one, -size / 2, -size * 1.08); g.restore(); }
      }, views: [{ at: [0.9, 1.7, 3.4], look: [0, 0.75, 0], fov: 40, k: 0.32 * (D / H), whole: true, key: [-0.6, 0.6, 0.4], pose() { who.hide(); other.set([0, HIPS, 0], [turn * 0.6], { clip: 'attack', attack: s.seed % 2 ? 'esquiva' : 'weave', stance: 'boxing', t: clamp(0.12 + l * 0.17), time: beat * BEAT, gust: 0.8 }); } }] };
    },
  };
  return {
    runOf, whole,
    /** What is on the page at `beat`, in scene `s`. */
    plan(s, beat, env) {
      if (!s.trick) return SCENES[s.name](s, beat, env);
      const p = tricks[s.swap ? 1 : 0][s.name](beat - s.from + s.base, { ...env, seed: s.seed }), turned = (c) => (s.swap && OTHER[c]) || c;
      return { ...p, page: turned(p.page), views: p.views.map((v) => (v.paper ? { ...v, paper: turned(v.paper) } : v)) };
    },
    /** Before any of it: the two of them, eye to eye. */
    stare: (env) => tricks[0].eyes(19.6, env),
  };
}
