/**
 * The director: what is on the page at a beat. A scene gives { page, under, views, over }: `page` is the paper, and each view a camera { at, look, fov, roll }
 * with a place on the page { x, y, k }, how to put everybody where they are for it (`pose`), and what is cut out under and over them. No scene is staged like another.
 */
import * as GFX from 'madness-engine/gfx';
import { add, clamp, hash, HIPS, mix, smooth, sub, TAU } from './cast.js';
import { PAPER } from './cut.js';
import { createFight, face, spun } from './fight.js';
import { reach } from './limbs.js';
import { chips, mark, out, poly, sweep, wipe } from './marks.js';
import { BEAT, CUTS, hitOf } from './score.js';

const OF = { A: 'clay', S: 'mint' }, HANG = { clip: 'attack', attack: 'jab', t: 0, aloft: true, stance: 'boxing', gust: 0.7 };
/** How long ago `at` was, in seconds: less than nothing if it is still to come. */
const since = (beat, at) => (beat - at) * BEAT;

export function createScenes(cast) {
  const { A, S, stick } = cast, fight = createFight(cast);

  /** A hand put somewhere in the scene, `w` of the way, the elbow out `toward`. */
  const hand = (who, k, side, p, w = 1, toward = null, end = null) => { k.compute(); const m = side === 'L' ? 1 : -1, name = `hand${side}`, now = k.point(name, k.pivots[k.index.get(name)]); reach(k, 'arm', side, mix(now, who.inside(p), w), toward ?? [m * 0.8, -0.8, 0], end); };

  /** One blow, seen by `cam(spot)`; the page goes to whoever threw it. */
  function duel(h, beat, cam, opts = {}) {
    const p = fight.placed(h, opts); let got = null;
    return { middle: add(p.hips, spun([0, -0.05, 0.4], opts.yaw ?? 0)), ...cam(p.spot, p), pose: () => { got = fight.blow(h, beat, opts); },
      under(g, to, W, H) {
        const s = since(beat, h.beat), q = to(p.spot); if (s < 0 || h.air) return; const c = q ?? [W / 2, H / 2, H / 2];
        wipe(g, W, H, c, s / 0.12, PAPER[OF[h.by]], h.beat);
        const from = to(p.path[2]), way = from && q ? Math.atan2(q[1] - from[1], q[0] - from[0]) : 0.4;
        mark(g, W, H, h.mark, c, s, { R: Math.min(H * 0.42, Math.max(H * 0.13, c[2] * 0.42)) * (0.6 + 0.4 * h.force), seed: h.beat, way });
      },
      over(g, to, W, H) {
        const s = since(beat, h.beat), q = to(p.spot); if (!q) return;
        // The way it came, only just before it lands.
        if (got.u > -0.1 && got.u < 0.035 && !opts.bare) { const n = Math.max(3, Math.round(p.path.length * clamp((got.u + 0.12) / 0.12))); sweep(g, p.path.slice(0, n).map((w) => to(w)), Math.min(H * 0.06, 0.07 * q[2]), PAPER.bone); }
        if (!h.air) chips(g, q, s, { R: Math.min(H * 0.16, Math.max(H * 0.05, 0.2 * q[2])), seed: h.beat * 7, colors: [PAPER.bone, PAPER.black, PAPER[OF[h.by === 'A' ? 'S' : 'A']]] });
      } };
  }

  // ——— The nine angles of the flurry: none is used again.
  const near = (h) => hitOf(h);
  const FLURRY = [
    ['hook', (p) => ({ at: add(p, [1.25, -1.05, 1.0]), look: add(p, [0, -0.12, -0.12]), fov: 62, roll: 0.2, x: 0.1 })],
    ['knee', (p) => ({ at: add(p, [-1.35, 1.45, -1.2]), look: add(p, [0, 0.1, 0]), fov: 44, roll: -0.12, x: -0.12 })],
    ['elbow', (p) => ({ at: add(p, [-0.8, 0.12, -0.5]), look: add(p, [0, -0.06, 0.02]), fov: 48, roll: 0.1, x: 0.06, key: [0.7, 0.4, 0.3] })],
    ['tiger-claw', (p) => ({ at: add(p, [0.62, 0.42, 1.5]), look: add(p, [0, -0.12, -0.35]), fov: 52, roll: 0.06, x: -0.15 })],
    ['uppercut', (p) => ({ at: add(p, [0.4, -1.75, 0.75]), look: add(p, [0, 0.05, 0]), fov: 62, roll: -0.3, y: -0.1 })],
    ['roundhouse', (p) => ({ at: add(p, [0.02, 2.9, -0.1]), look: add(p, [0, 0, -0.1]), fov: 44, roll: 0.7 })],
    ['palm', (p) => ({ at: add(p, [0.05, 0.05, 0.2]), look: add(p, [0, -0.02, -1]), fov: 88, roll: 0.05, first: true })],
    ['sweep-kick', (p) => ({ at: [p[0] + 1.75, 0.1, p[2] - 0.5], look: [p[0], 0.62, p[2] - 0.15], fov: 56, roll: -0.08, x: 0.05 })],
    ['axe-kick', (p) => ({ at: [p[0] - 9, 1.1, p[2] - 0.3], look: [p[0], 1.1, p[2] - 0.3], fov: 24, x: 0.36, y: -0.3, k: 0.62 })],
    ['headbutt', (p) => ({ at: add(p, [1.15, -0.05, 0.05]), look: add(p, [0, -0.07, 0.02]), fov: 34, roll: 0.12 })],
  ];

  // ——— What Sam takes: things nobody has seen Captain Claude do. Each is a still, printed once.
  const face3 = (y = 1.7) => ({ at: [0.3, y, 1.0], look: [0, 1.68, 0], fov: 32 }), whole = (y = 0.95, d = 3.4, x = 0.8) => ({ at: [x, y, d], look: [0, 0.95, 0], fov: 38 });
  const MEMORIES = [
    [{ clip: 'dance', dance: 'disco', time: 1.2 }, whole(0.7), 'mint'], [{ clip: 'dance', dance: 'robot', time: 0.7 }, { at: [1.1, 0.7, 2.4], look: [0, 1.15, 0], fov: 38 }, 'bone'], [{ clip: 'dance', dance: 'baby-freeze', time: 1 }, { at: [0.5, 0.9, 3.0], look: [0, 0.55, 0], fov: 36 }, 'clay'], [{ clip: 'wave', t: 0.5 }, { at: [-0.5, 1.6, 2.2], look: [-0.1, 1.5, 0], fov: 36 }, 'mint'],
    [{ clip: 'dance', dance: 'cossack', time: 0.6 }, whole(0.5, 3.0), 'clay'], [{ clip: 'idle', time: 0 }, { at: [1.15, 1.72, 0.1], look: [0, 1.74, 0.02], fov: 24 }, 'bone'], [{ clip: 'dance', dance: 'vogue', time: 1.4 }, { at: [0.6, 1.5, 2.0], look: [0, 1.4, 0], fov: 38 }, 'mint'], [{ clip: 'yell', t: 0.5 }, face3(1.5), 'clay'],
  ], TAKEN = [2, 7, 0, 5.5, 3, 6, 1, 5].map((i) => Math.floor(i)).filter((v, i, all) => all.indexOf(v) === i);
  for (let i = 0; i < 8; i++) if (!TAKEN.includes(i)) TAKEN.splice(4, 0, i);

  const SAMS = [
    [{ clip: 'stance', stance: 'beckon' }, { at: [0.3, 1.2, 2.5], look: [0, 1.25, 0], fov: 40 }], [{ clip: 'yell' }, { at: [-0.25, 1.35, 1.15], look: [0, 1.62, 0], fov: 40 }],
    [{ clip: 'stance', stance: 'tiger' }, { at: [1.2, 0.5, 2.8], look: [0, 0.95, 0], fov: 42 }], [{ clip: 'win' }, { at: [-0.6, 0.35, 2.6], look: [0, 1.25, 0], fov: 50 }],
  ];

  const SCENES = {
    // Tiny, alone, on nothing. Then a glove.
    slot(beat) {
      const l = beat, s = since(beat, 7), gone = out(Math.max(0, s - 0.12) / 0.3, 2) * (s > 0.12);
      if (beat < CUTS.slot[0]) return { page: 'black', views: [{ at: [0, 0, 3.2], look: [0, 0, 0], fov: 24, x: -0.42 + 0.02 * l, y: 0.12, k: 0.8, key: [-0.4, 0.8, 0.6], pose: () => stick([0, 0, 0], [0.12, 0.5 + 0.2 * l, 0.1], 0.4, true) }] };
      const come = clamp((beat - 5.2) / 1.8) ** 2.2, x = mix(1.25, 0, come) + 0.9 * gone;
      return { page: s < 0 ? 'black' : 'mint', views: [{ at: [-0.18, -0.16, 1.15], look: [0.1, 0.03, 0], fov: 44, roll: 0.06, key: [-0.7, 0.55, 0.4], middle: [0.4, 0, 0], pose() {
        const at = [x, 0, 0]; S.set([x + 0.72, -0.56, -0.12], [-Math.PI / 2 - 0.1], { clip: 'stance', stance: 'boxing', time: l * BEAT, gust: 0.4, tag: x.toFixed(4), after: (k) => { hand(S, k, 'R', add(at, [0.1, 0.01, 0]), 1, [-0.6, -0.8, 0]); k.turn('head', 0.05, 0.25, 0); } });
        stick(s < 0 ? [0, 0, 0] : at, s < 0 ? [0.1, 0.15, 0.06 + 0.02 * Math.sin(l * 2)] : [0.1, 0.15, 0.06 + 0.25 * gone], 0.4, true);
      } }] };
    },
    // Off he goes, on his toes. And who is this?
    sneak(beat) {
      const l = beat - 8, walk = Math.min(l, 6), stop = smooth(5.8, 6.1, l), enter = out(since(beat, 12) / 0.3, 4), views = [];
      if (enter > 0) views.push({ at: [-0.62, 1.52, 0.92], look: [0.02, 1.72, 0.02], fov: 30, x: mix(1.9, 0.48, enter), k: 1.1, key: [-0.8, 0.35, 0.3], pose() { S.hide(); A.set([0, HIPS, 0], [0], { clip: 'idle', time: 0, tag: `look${stop.toFixed(2)}`, after: (k) => { face(k, 0.8); k.turn('head', 0.16, -0.3, 0); } }); } });
      views.push({ at: [-6, 1.05, 0], look: [0, 1.05, 0], fov: 24, x: mix(-1.05, -0.3, walk / 6), y: -0.32, k: 0.66, key: [0.5, 0.7, 0.4], pose() {
        A.hide(); const up = Math.sin(walk * Math.PI) ** 2;
        S.set([0, HIPS, 0], [0], { clip: 'walk', t: (walk / 2) % 1, time: beat * BEAT, gust: 0.25, tag: `${walk.toFixed(3)}${stop.toFixed(3)}`, after: (k) => {
          const c = 1 - stop; k.turn('spine', 0.34 * c, 0, 0); k.turn('neck', -0.2 * c, 0, 0); k.turn('head', mix(0.1 * Math.sin(walk * Math.PI), -0.55, stop), 0, 0); k.move('hips', 0, -0.05 * c + 0.04 * up * c, 0);
          for (const [q, z] of [['L', 0.03], ['R', -0.03]]) hand(S, k, q, add(S.at, [q === 'L' ? 0.09 : -0.09, 0.24, 0.4 + z]));
        } });
        stick(add(S.at, [0, 0.27, 0.46]), [0, Math.PI / 2, 0.35], 0.42);
      } });
      return { page: 'mint', views };
    },
    // Two slits in the dark.
    eyes(beat) {
      const slit = (who, at, y, dir, paper, cam) => { const e = out(since(beat, at) / 0.16, 4); return e <= 0 ? null : { ...cam, y, clip: (W, H) => { const c = H * (0.5 - y / 2), h = H * 0.17, x = dir * (1 - e) * W * 1.1; return [[x - 20, c - h * 1.05], [x + W + 20, c - h * 0.6], [x + W + 20, c + h * 1.05], [x - 20, c + h * 0.6]]; }, paper, pose() { const f = who === A ? S : A; f.hide(); who.set([0, HIPS, 0], [0], { clip: 'idle', time: 0, tag: 'eyes', after: (k) => { face(k, 1.3); k.turn('head', 0.08, 0, 0); } }); } }; };
      const d = (beat - 16) * 0.012;
      return { page: 'black', views: [slit(A, 16, 0.46, -1, 'clay', { at: [0.05 + d, 1.8, 0.95], look: [0.0, 1.785, 0], fov: 21, key: [-0.8, 0.5, 0.35] }), slit(S, 18, -0.42, 1, 'mint', { at: [-0.06 - d, 1.79, 0.95], look: [0.0, 1.79, 0], fov: 21, key: [0.8, 0.5, 0.35] })].filter(Boolean) };
    },
    // Out of the sky, from underneath; then the ground.
    drop(beat) {
      const s = since(beat, 24);
      if (s < 0) { const u = (beat - 20) / 4, y = 1.75 + 58 * (1 - u) ** 2.3; return { page: 'mint', views: [{ at: [0.35, 0, 0.55], look: [0.1, 8, 0], fov: 58, roll: 0.9 - 0.7 * u, x: mix(0.35, 0, u), y: mix(0.3, 0, u), middle: [0, y, 0], key: [-0.6, 0.6, 0.4], pose: () => A.set([0, y, 0], [0.4 + 1.2 * u, -Math.PI / 2 + 0.25], { clip: 'fly', flight: 'dive', time: beat * BEAT }) }] }; }
      const t = s < 0.7 ? 0.36 + 0.2 * (s / 0.7) : mix(0.56, 1, smooth(0.7, 1.5, s)), d = 0.12 * s;
      return { page: 'mint', views: [{ at: [1.15 - d, 0.16, 2.35], look: [0.05, 0.72 + 0.25 * smooth(0.7, 1.5, s), 0], fov: 60, roll: -0.12 + 0.05 * s, x: -0.12, key: [-0.8, 0.5, 0.25], pose: () => A.set([0, HIPS, 0], [0.15], { clip: 'fly', flight: 'land', t, time: beat * BEAT, gust: 0.25 + 0.75 * Math.exp(-s / 0.5), tag: 'land', after: (k) => { face(k, 1); k.turn('head', -0.3 * (1 - smooth(0.9, 1.5, s)), 0, 0); } }),
        under(g, to, W, H) { const q = to([0, 0, 0.2]); wipe(g, W, H, q, s / 0.13, PAPER.clay, 3); for (let i = 0; i < 9; i++) { const a = Math.PI * (0.04 + 0.92 * ((i + 0.6 * hash(i)) / 9)), w = (0.1 + 0.1 * hash(i + 4)) * Math.exp(-s / 0.35), l = W * 1.3, c = Math.cos(a), e = -Math.sin(a) * 0.9, r = H * 0.12 * out(s / 0.1); if (w > 0.004) poly(g, [[q[0] + c * r, q[1] + e * r], [q[0] + Math.cos(a - w) * l, q[1] - Math.sin(a - w) * l], [q[0] + Math.cos(a + w) * l, q[1] - Math.sin(a + w) * l]], i % 2 ? PAPER.bone : PAPER.black); } } }] };
    },
    // One take, flat on, the whole of them both: he misses, misses, and does not get a third.
    first(beat) {
      const cross = hitOf('cross'), kick = hitOf('side-kick'), jab = hitOf('jab'), back = hitOf('backfist'), g3 = sub(fight.placed(cross).other, fight.placed(cross).hips)[2], g4 = sub(fight.placed(kick).other, fight.placed(kick).hips)[2], AT = 0.32, at4 = AT + g3 + 0.75 * cross.force - g4;
      const cam = { at: [-7.5, 1.15, 1.0], look: [0, 1.0, 1.0], fov: 21.5, x: mix(0.05, -0.05, (beat - 28) / 8), key: [-0.55, 0.65, 0.5], middle: [0, 1, 1.0], reach: 3 };
      const time = beat * BEAT;
      if (beat < 32) {
        const [h, move, one] = beat < 30 ? [jab, 'slip', 28] : [back, 'weave', 30], u = since(beat, h.beat), gap = -(sub(fight.placed(h).other, fight.placed(h).hips)[2]) + (h === jab ? 0 : 0.1), zS = mix(mix(1.75, -gap, smooth(28, 28.7, beat)), AT + g3, smooth(31.2, 32, beat) * 0.9);
        return { page: 'clay', views: [{ ...cam, pose() {
          const t = clamp(h === jab ? 0.32 + u / 0.75 : 0.42 + u / 0.8);
          fight.blow(h, beat, { at: [0, 0, zS], yaw: Math.PI, wind: 0.34, back: h === jab ? 0.25 : 0.1, over: 0.4 });
          A.set([0, HIPS, 0], [0], { clip: 'attack', attack: move, stance: 'boxing', t, time, gust: 0.3 });
        }, over(g, to, W, H) { const p = fight.placed(h, { at: [0, 0, zS], yaw: Math.PI }); if (u > -0.1 && u < 0.05) sweep(g, p.path.map((q) => to(q)), H * 0.022, PAPER.mint); void W; void one; } }] };
      }
      const second = beat >= 34.2;
      const view = second ? duel(kick, beat, () => ({}), { at: [0, 0, at4], back: at4 - AT, from: 0.42, wind: 0.32, before: (u) => ({ clip: 'hit', t: Math.min(0.75, 0.08 + (since(beat, 33) - 0.075) / 0.95), time, gust: 0.4, offset: [0, 0, 0.02 * Math.min(0, u)] }) }) : duel(cross, beat, () => ({}), { at: [0, 0, AT], back: AT, wind: 0.36 });
      return { page: 'clay', views: [{ ...view, ...cam }] };
    },
    // He throws one. We go with it.
    ride(beat) {
      const time = beat * BEAT;
      if (beat < CUTS.ride[0]) { const l = beat - 36, t = l < 1.3 ? 0.24 * smooth(0, 1.2, l) : mix(0.24, 0.42, clamp((l - 1.3) / 0.7) ** 2); return { page: 'mint', views: [{ at: [-0.75, 0.55, 2.2], look: [-0.05, 1.25, 0], fov: 58, roll: 0.16, x: 0.2, key: [0.7, 0.55, 0.3], pose() { S.set([0, HIPS, 0], [-0.1], { clip: 'attack', attack: 'hammerfist', stance: 'boxing', t, time, gust: 0.6, tag: 'throw', after: (k) => face(k, 1) }); stick(add(S.where('palmR'), [0, 0.02, 0.02]), S.grip('R'), 0.44, true); } }] }; }
      const u = (beat - 38) / 6, d = 20 * (1 - u) ** 2.1 + 0.95, q1 = beat < 41 ? since(beat, 40) : since(beat, 42), lean = 0.6 * Math.exp(-((since(beat, 40) / 0.22) ** 2)), hop = Math.max(0, 1 - (since(beat, 42) / 0.32) ** 2), grab = smooth(42.7, 43.9, beat);
      const at = [0.3 * Math.sin(beat * 1.7) * (1 - u) - lean * 0.6, HIPS + 0.55 * hop, -d];
      return { page: 'mint', under(g, W, H) { const cx = W * 0.5, cy = H * 0.5, f = Math.floor(time * 12); for (let i = 0; i < 15; i++) { const a = ((i + hash(i + f * 3)) / 15) * TAU, w = 0.012 + 0.05 * hash(i * 3 + f) * (0.4 + u), r = H * (0.14 + 0.3 * hash(i + f)) + H * 0.1 * u; poly(g, [[cx + Math.cos(a) * r, cy + Math.sin(a) * r], [cx + Math.cos(a - w) * W, cy + Math.sin(a - w) * W], [cx + Math.cos(a + w) * W, cy + Math.sin(a + w) * W]], i % 4 ? PAPER.black : PAPER.bone); } },
        views: [{ at: [0, 1.3, 0], look: [0, 1.28, -4], fov: 56, roll: 0.1 * Math.sin(beat * 1.1), middle: at, key: [-0.6, 0.6, 0.45], pose() {
          A.set(at, [0, 0.0, lean], { clip: 'run', t: (((beat * 0.75) % 1) + 1) % 1, time, gust: 0.9, tag: `${grab.toFixed(3)}`, after: (k) => { face(k, 1, 0.3); if (grab > 0) { k.compute(); hand(A, k, 'R', [-0.04, 1.32, -d + 0.62], grab, [-0.7, -0.7, 0.1], { down: [0.1, 1, 0.25], across: [1, 0, 0] }); } } });
          // Two more go on ahead of ours.
          for (const h of [40, 42]) { const v = since(beat, h) + 0.62; if (v > 0 && v < 0.85) { const z = -mix(0.6, d + 0.3, v / 0.62); stick([h === 40 ? 0.28 : -0.12, h === 40 ? 1.45 : 0.75, z], [0.3, 0, beat * 9 + h], 0.4); } }
          void q1; const near1 = 1 - 0.2 * grab; stick([-0.17 * near1, 1.16, -0.62], [0.5, 0.2, -beat * TAU * 0.5], 0.36, true);
        } }] };
    },
    // Stopped dead, a hand's breadth from his nose.
    catch(beat) {
      const s = since(beat, 44), b = since(beat, 47), hum = 0.12 * Math.exp(-s / 0.22) * Math.sin(s * 95), push = (beat - 44) / 3.5, at = [0, 1.585, 0.3];
      return { page: 'black', views: [{ at: [mix(0.34, 0.2, push), 1.6, 1.12], look: [0.03, 1.66, 0.06], fov: mix(38, 31, push), roll: -0.07, x: 0.12, key: [-0.85, 0.45, 0.2], pose() {
        A.set([0, HIPS, 0], [0.0], { clip: 'stance', stance: 'boxing', time: 0, gust: 0.1, tag: `${hum.toFixed(4)}${b.toFixed(3)}`, after: (k) => { for (const n of ['spine', 'chest', 'neck', 'head', 'hips']) k.bone(n).rot.fill(0); face(k, 0.9 + 0.4 * smooth(45.5, 46, beat)); k.turn('lipUp', 0, 0, 0); hand(A, k, 'R', add(at, [-0.2, -0.05, -0.03]), 1, [-1, -0.6, 0]); hand(A, k, 'L', [0.35, 1.0, 0.1], 1); } });
        if (b < 0) stick(at, [0.15, 0.2, hum], 0.34, true); else for (const m of [1, -1]) stick(add(at, [m * (0.1 + 1.9 * b), 0.5 * b - 3.2 * b * b, 0.1 * b]), [0.15 + 3 * b, 0.2, m * (0.5 + 7 * b)], 0.24, true);
      }, over(g, to, W, H) { const q = to(at); chips(g, q, b, { R: H * 0.12, seed: 5, n: 16, colors: [PAPER.mint, PAPER.bone, PAPER.clay] }); if (b >= 0 && b < 0.1) mark(g, W, H, 'star', q, b, { R: H * 0.16, seed: 2, two: PAPER.mint }); } }] };
    },
    // Ten blows, ten places to stand.
    flurry(beat) {
      const i = CUTS.flurry.filter((c) => beat >= c - 1e-6).length, [move, cam] = FLURRY[i], h = near(move), page = i ? OF[near(FLURRY[i - 1][0]).by] : 'mint', s = since(beat, h.beat);
      const view = duel(h, beat, (p, all) => { const c = cam(p, all); return { ...c, at: mix(c.at, c.look, 0.035 * Math.exp(-Math.max(0, s) / 0.1) * (s >= 0) + 0.012 * (beat - h.beat)) }; }, { wind: move === 'axe-kick' ? 0.36 : move === 'palm' ? 0.2 : 0.24, early: move === 'palm' ? 0.2 : 0.1, over: 0.55, back: 0.35, bare: move === 'palm' });
      if (view.first) { const { pose } = view; view.pose = () => { pose(); if (s < 0.05) S.hide(); }; if (s >= 0.02) return { page: 'clay', views: [{ ...view, at: add(fight.placed(h).spot, [-1.9, 0.3, 1.1]), look: add(fight.placed(h).spot, [0, -0.3, 0.1]), fov: 46, roll: -0.1, x: 0.15 }] }; }
      return { page, views: [view] };
    },
    // His hand on that white head; and out it all comes.
    stolen(beat, { W, H, still }) {
      const s = since(beat, 64), time = beat * BEAT;
      if (beat < CUTS.stolen[0]) {
        const on = smooth(-0.2, 0, s), head = [0, 1.76, 0.13], shake = s > 0 ? 0.012 * Math.sin(s * 70) : 0;
        return { page: s < 0 ? 'clay' : 'mint', views: [{ at: [-1.5, 1.5, 0.62], look: [0, 1.6, 0.5], fov: 44, roll: 0.08, middle: [0, 1.2, 0.4], key: [-0.5, 0.7, 0.35], pose() {
          A.set([shake, HIPS, 0], [0, 0.12 * on], { clip: 'hit', t: 0.08, from: cast.GUARD, mix: 0.2 + 0.8 * on, time, gust: 0.7, tag: `${on.toFixed(3)}`, after: (k) => face(k, -0.6, on) });
          S.set([0, HIPS, mix(1.1, 0.5, on)], [Math.PI], { clip: 'stance', stance: 'wrestling', time, gust: 0.6, tag: `${on.toFixed(3)}`, after: (k) => { k.turn('spine', -0.35, 0, 0); k.turn('head', 0.0, 0, 0); face(k, 1, 0.5 * on); hand(S, k, 'R', add(A.where('brow'), [0.02, -0.02, 0.09]), on, [-0.7, -0.6, 0], { down: [0, 1, 0.1], across: [1, 0, 0] }); } });
        }, over(g, to) { if (s < 0) return; const a = to(add(head, [0, 0.06, -0.05])); for (let i = 0; i < 14; i++) { const v = (s * 1.6 + i / 14) % 1, x = a[0] + v * W * 0.62, y = a[1] - H * 0.42 * Math.sin(v * 2.4) * (0.5 + 0.7 * hash(i)) + H * 0.1 * v, r = H * 0.05 * (0.6 + hash(i + 3)) * Math.sin(Math.PI * v) * Math.min(1, s * 6); g.save(); g.translate(x, y); g.rotate(-0.6 + v * 2.2 + i); g.fillStyle = [PAPER.bone, PAPER.clay, PAPER.black][i % 3]; g.fillRect(-1.9 * r, -0.6 * r, 3.8 * r, 1.2 * r); g.restore(); } } }] };
      }
      // Eight of them, as they come up; then one after another they are pulled, like sticks from a board.
      return { page: 'black', views: [], under(g) {
        const w = W / 4, h = H / 2, gap = H * 0.012;
        MEMORIES.forEach(([state, cam, paper], i) => {
          const c = i % 4, r = i >> 2, up = out(since(beat, 65.5 + [0, 5, 2, 7, 4, 1, 6, 3][i] * 0.25) / 0.09, 2); if (up <= 0) return;
          const go = since(beat, 68 + TAKEN.indexOf(i) * 0.5), x = c * w, y = r * h, off = go > 0 ? (r ? 1 : -1) * h * 1.15 * clamp(go / 0.15) ** 2 : 0, tug = go > 0 ? 0 : (r ? 1 : -1) * h * 0.035 * smooth(-0.12, 0, go);
          g.save(); g.beginPath(); g.rect(x + gap / 2, y + gap / 2, w - gap, h - gap); g.clip();
          if (go > 0) { g.fillStyle = PAPER.mint; g.globalAlpha = 1; const f = 1 - clamp((go - 0.08) / 0.2); g.fillRect(x, y + (h * (1 - f)) / 2, w, h * f); }
          if (Math.abs(off) < h * 1.1) { g.translate(0, off + tug); g.fillStyle = PAPER[paper]; g.fillRect(x, y, w, h * up); g.drawImage(still(i, Math.round(w), Math.round(h), { ...cam, key: [i % 2 ? 0.7 : -0.7, 0.55, 0.4], pose() { S.hide(); A.set([0, HIPS, 0], [0], state); } }), x, y); }
          g.restore();
        });
      } };
    },
    // With all that memory there is room for more than one of him: two, four, eight, sixteen, thirty-two.
    army(beat, { W, H, sprite }) {
      const l = beat - 72, n = Math.min(5, Math.floor(l)), [cols, rows] = [[1, 1], [2, 1], [2, 2], [4, 2], [4, 4], [8, 4]][n], w = W / cols, h = H / rows, bump = Math.floor(l * 2);
      return { page: 'black', views: [], under(g) {
        const big = beat >= 79.9 ? sprite('cap', W, H, { at: [-0.5, 0.35, 1.75], look: [-0.1, 1.5, 0], fov: 66, roll: 0.14, x: 0.06, key: [-0.75, 0.5, 0.3], middle: [0, 1, 0.3], pose() { S.hide(); A.set([0, HIPS, 0], [-0.12], { clip: 'win', t: mix(0.12, 0.5, smooth(80.5, 83, beat)), time: beat * BEAT, gust: 0.9, tag: 'arise', after: (k) => face(k, 1, smooth(82, 83, beat)) }); } }) : null;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const x = c * w, y = r * h, i = r * cols + c, v = (c * 3 + r * 2 + n) % 4, gone = since(beat, 80 + [2, 0, 3, 1, 1, 3, 0, 2, 3, 1, 2, 0, 0, 2, 1, 3][(c % 4) + (r % 4) * 4]), odd = (c + r + n) % 2, fresh = i === 0 ? 1 : out(((l % 1) * BEAT) / 0.1, 2) , turn = gone > 0 ? clamp(gone / 0.12) : 0, sx = turn < 0.5 ? 1 - turn * 2 : turn * 2 - 1;
          g.save(); g.beginPath(); g.rect(x, y, w + 0.5, h + 0.5); g.clip(); g.fillStyle = turn > 0 ? PAPER.clay : PAPER[odd ? 'black' : 'mint']; g.fillRect(x, y, w + 1, h + 1);
          g.translate(x + w / 2, y + h / 2); g.scale(turn > 0 ? sx : 1, l < 6 ? fresh : 1); g.translate(-x - w / 2, -y - h / 2);
          if (turn > 0.5) { g.fillStyle = PAPER.clay; g.fillRect(x, y, w + 1, h + 1); g.drawImage(big, 0, 0); } else {
            const [state, cam] = SAMS[v], b = bump + v; g.fillStyle = PAPER[odd ? 'black' : 'mint']; g.fillRect(x, y, w + 1, h + 1);
            g.drawImage(sprite(`sam${v}`, Math.round(w), Math.round(h), { ...cam, k: [1.1, 0.72, 1.2, 0.95, 1.35, 1.05][n], key: [v % 2 ? 0.7 : -0.7, 0.55, 0.35], pose() { A.hide(); S.set([0, HIPS, 0], [0], v % 2 ? { ...state, t: 0.35 + 0.3 * ((b % 3) / 2), time: 0 } : { ...state, time: b * 0.41 }); } }), x, y);
          }
          g.restore();
        }
      } };
    },
    // The biggest stick there is, and two bare arms.
    sword(beat) {
      const time = beat * BEAT, s = since(beat, 88), e = since(beat, 91), up = mix(0.75, 2.15, smooth(83.8, 86.4, beat)) + 0.3 * smooth(86.4, 87.3, beat), φ = s < 0 ? mix(up, 0.17, clamp((beat - 87.45) / 0.55) ** 2.6) : 0.17 - 0.07 * smooth(0.1, 1.1, s) + 0.012 * Math.sin(s * 80) * Math.exp(-s / 0.5) + 0.006 * Math.sin(s * 55) * smooth(0.3, 1.2, s), dir = [0, Math.sin(φ), Math.cos(φ)], sh = [0, 1.42, 0.06], H1 = add(sh, dir, 0.6), sink = 0.13 * smooth(0, 0.08, s) + 0.1 * smooth(0.1, 1.1, s), rise = smooth(0, 0.12, e);
      const wield = () => {
        S.set([0, HIPS, 0], [0, -0.1 * smooth(-0.1, 0, s)], { clip: 'stance', stance: 'horse', time, gust: 0.8, tag: φ.toFixed(4) + rise.toFixed(3), after: (k) => { k.turn('spine', mix(-0.2, 0.16, smooth(-0.15, 0, s)), 0, 0); face(k, 1, 0.7); for (const q of ['L', 'R']) hand(S, k, q, add(H1, [q === 'L' ? 0.045 : -0.045, 0, 0], 1 + rise * 6), 1, [q === 'L' ? 1 : -1, -0.3, 0.2]); } });
        if (e < 0) { const m = new GFX.Matrix4().makeBasis(new GFX.Vector3(...dir), new GFX.Vector3(0, dir[2], -dir[1]), new GFX.Vector3(-1, 0, 0)); stick(add(H1, dir, 1.12), m, 2.5, true); }
      };
      if (beat < CUTS.sword[0]) { A.hide(); return { page: 'mint', views: [{ at: [1.75, 0.02, 1.2 + 0.1 * (beat - 84)], look: [0, 2.05, 0.1], fov: 80, roll: -0.12, x: 0.05, k: 1.15, key: [-0.7, 0.6, 0.35], middle: [0, 1.4, 0], reach: 3, pose: wield }] }; }
      return { page: e >= 0 ? 'mint' : 'mint', views: [{ at: [-4.6, 0.9, 1.15], look: [0, 1.25, 1.15], fov: 38, roll: -0.05, middle: [0, 1.2, 1], reach: 3.2, key: [-0.5, 0.7, 0.5], pose() {
        wield(); const arms = add([0, 1.86 - sink * 0.75, 1.95], [0, 0.3, 0.05], rise);
        A.set([0, HIPS - sink * (1 - rise), 2.22], [Math.PI], { clip: 'stance', stance: 'horse', time, gust: 0.6, tag: arms.map((q) => q.toFixed(4)).join() + sink.toFixed(4), after: (k) => { face(k, 1, smooth(0.3, 1.2, s)); k.turn('spine', -0.05, 0, 0); k.turn('head', -0.12, 0, 0); for (const S1 of ['L', 'R']) { const on = [A.at[0], 0.1, A.at[2]]; void on; hand(A, k, S1, add(arms, [S1 === 'L' ? mix(0.1, -0.5, rise) : mix(-0.1, 0.5, rise), 0, 0.03]), smooth(-0.35, -0.05, s), [S1 === 'L' ? 1 : -1, -0.2, 0.3]); } } });
        if (e >= 0) for (let i = 0; i < 26; i++) { const o = add(H1, dir, 0.2 + 1.9 * (i / 26)), v = [(hash(i) - 0.5) * 5, 1.5 + 4 * hash(i + 30), (hash(i + 60) - 0.4) * 5]; stick(o.map((q, j) => q + v[j] * e - (j === 1 ? 4.9 * e * e : 0)), [i + e * 8 * hash(i), i * 2 + e * 5, i * 3], 0.52); }
      }, under(g, to, W, H) {
        const q = to([0, 1.86, 1.95]); if (s >= 0) { const l = Math.exp(-s / 0.5); for (let i = 0; i < 9; i++) { const a = -0.35 + ((i + 0.4 * hash(i)) / 9) * TAU, w = 0.11 * l * (0.5 + hash(i + 2)); if (w > 0.005) poly(g, [q, [q[0] + Math.cos(a - w) * W * 1.2, q[1] + Math.sin(a - w) * W * 1.2], [q[0] + Math.cos(a + w) * W * 1.2, q[1] + Math.sin(a + w) * W * 1.2]], i % 2 ? PAPER.black : PAPER.bone); } }
        wipe(g, W, H, q, e / 0.13, PAPER.clay, 8);
      } }] };
    },
    // Down through the slots, one inside another, and still at it.
    fall(beat) {
      const time = beat * BEAT, h = hitOf(beat < 97.5 ? 'shuto' : beat < 100.5 ? 'hammerfist' : 'teep'), l = beat - 92, shot = CUTS.fall.filter((c) => beat >= c - 1e-6).length, a = [0.95, 1.2, 1.55][shot] + l * 0.05, up = [-0.6, 0.75, -0.5][shot] + 0.06 * l, away = [3.5, 2.5, 4.1][shot], paper = beat < 99 ? 'mint' : 'clay';
      // (Sam stays on his own side, whoever strikes.)
      const stand = { aloft: true, ...(h.by === 'S' ? { yaw: Math.PI, at: [0, 0, 0.8] } : {}) };
      const view = duel(h, beat, () => ({}), { ...stand, wind: 0.3, over: 0.6, before: () => ({ ...HANG, time }) }), at = [Math.sin(a) * away, 1.05 + up * 1.5, 0.4 + Math.cos(a) * away];
      return { page: 'black', under(g, W, H) {
        const z = l * 0.5 + 0.12 * Math.sin(l * Math.PI * 2) / Math.PI, turn = 0.055; g.save(); g.translate(W / 2, H / 2);
        for (let i = 13; i >= -2; i--) { const n = i - (z % 2) + 2, k = 1.42 ** (n - 6.4), r = turn * (n + z) * 2 + 0.05 * l; g.save(); g.rotate(r); g.fillStyle = PAPER[((i % 2) + 2) % 2 ? 'black' : paper]; const w = W * k, q = H * k; g.beginPath(); g.moveTo(-w / 2, -q / 2); g.lineTo(-w * 0.02, -q / 2); g.lineTo(-w * 0.02, -q * 0.44); g.lineTo(w * 0.03, -q * 0.44); g.lineTo(w * 0.03, -q / 2); g.lineTo(w / 2, -q / 2); g.lineTo(w / 2, q / 2); g.lineTo(-w / 2, q / 2); g.fill(); g.restore(); }
        g.restore();
      }, views: [{ ...view, at, look: [0, 1.0, 0.4], fov: 42, roll: 0.5 * Math.sin(l * 0.5) + 0.35 * l * 0.25, key: [-0.6, 0.6, 0.5], under(g, to, W, H) { const q = to(fight.placed(h, stand).spot), s = since(beat, h.beat); if (q) mark(g, W, H, h.mark, q, s, { R: H * 0.2, seed: h.beat, two: PAPER.black }); } }] };
    },
    // A kick with six blades, and somebody small in the middle of it.
    saw(beat, { W, H, sprite }) {
      const l = beat - 104, t = l < 2 ? mix(0.2, 0.5, (l / 2) ** 1.4) : mix(0.5, 0.72, (l - 2) / 2), turn = 0.35 * l + 0.5 * l * l * 0.42, size = Math.round(H * 1.0);
      return { page: 'mint', under(g) {
        g.save(); g.translate(W / 2, H / 2); g.rotate(-turn * 0.7); const n = 22, r = H * (0.47 + 0.02 * Math.exp(-(l % 1) * 5)); poly(g, Array.from({ length: 2 * n }, (_, i) => { const a = ((i + (i % 2 ? 0.75 : 0)) / (2 * n)) * TAU, q = r * (i % 2 ? 0.84 : 1.14); return [Math.cos(a) * q, Math.sin(a) * q]; }), PAPER.black); poly(g, Array.from({ length: 40 }, (_, i) => [Math.cos((i / 40) * TAU) * r * 0.36, Math.sin((i / 40) * TAU) * r * 0.36]), PAPER.clay); g.restore();
        const one = sprite('blade', size, size, { at: [0.6, 0.9, 3.3], look: [0, 1.0, 0], fov: 40, x: -0.02, key: [-0.6, 0.6, 0.45], pose() { A.hide(); S.set([0, HIPS, 0], [-0.5], { clip: 'attack', attack: 'meia-lua', stance: 'boxing', t, time: beat * BEAT, gust: 0.9 }); } });
        for (let i = 0; i < 6; i++) { g.save(); g.translate(W / 2, H / 2); g.rotate(turn + (i / 6) * TAU); g.scale(0.66, 0.66); g.drawImage(one, -size / 2, -size * 1.1); g.restore(); }
      }, views: [{ at: [0.9, 1.7, 3.4], look: [0, 0.75, 0], fov: 40, k: 0.32, key: [-0.6, 0.6, 0.4], pose() { S.hide(); A.set([0, HIPS, 0], [turn * 0.6], { clip: 'attack', attack: 'esquiva', stance: 'boxing', t: clamp(0.12 + l * 0.17), time: beat * BEAT, gust: 0.8 }); } }] };
    },
    // Slow. The dark, and one fist.
    wind(beat) {
      const time = beat * BEAT, h = hitOf('superman'), i = CUTS.wind.filter((c) => beat >= c - 1e-6).length, l = beat - 108, p = fight.placed(h);
      if (i === 0) return { page: 'bone', views: [{ at: [-0.3, 1.4, 1.22], look: [-0.02, 1.52, 0], fov: 76, roll: mix(0.12, 0.02, l / 2), key: [-0.7, 0.55, 0.25], pose() { S.hide(); A.set([0, HIPS, mix(-0.4, 0.15, l / 2)], [0.05], { clip: 'attack', attack: 'superman', stance: 'boxing', t: mix(0.2, 0.335, l / 2), time: 40 + (time - 40) * 0.35, gust: 0.9, tag: `slow${l.toFixed(3)}`, after: (k) => { face(k, 1, 0.5 * (l / 2)); hand(A, k, 'R', [-0.3, 1.4, mix(0.55, 1.12, l / 2)], smooth(0, 0.8, l), [-1, -0.5, 0]); } }); } }] };
      if (i === 1) return { page: 'black', views: [{ at: [0.15, 1.62, 1.05], look: [0, 1.68, 0], fov: 34, x: -0.35, k: 1.15, key: [-0.9, 0.35, -0.05], pose() { A.hide(); S.set([0, HIPS, 0], [mix(1.5, 0.15, smooth(0, 1.8, l - 2))], { clip: 'idle', time: 0, tag: `turn${beat.toFixed(3)}`, after: (k) => { face(k, -0.8, 0.8 * smooth(1, 2, l - 2)); k.turn('head', 0, -0.25, 0); } }); } }] };
      const from = mix(-3.4, -1.5, (l - 4) / 2), wide = { at: [-10, 1.3, 0.6], look: [0, 1.3, 0.6], fov: 26, y: -0.05, k: 0.95 };
      if (i === 2) return { page: 'black', views: [{ ...wide, key: [-0.6, 0.6, 0.4], pose() { A.hide(); S.set([0, HIPS, 1.6], [Math.PI], { clip: 'stance', stance: 'boxing', time, gust: 0.4 }); } }, { ...wide, key: [-0.5, 0.7, 0.4], pose() { S.hide(); A.set([0, HIPS + 0.55 * Math.sin(((l - 4) / 2) * 2 + 0.7), from], [0], { clip: 'attack', attack: 'superman', stance: 'boxing', t: 0.3, time: time * 0.4, gust: 1 }); } }] };
      return { page: 'black', views: [{ middle: p.spot, at: add(p.spot, [-0.42, 0.16, -0.95]), look: add(p.spot, [0.03, -0.02, 0]), fov: mix(50, 38, (l - 6) / 2), roll: -0.08, key: [-0.85, 0.4, 0.15], pose: () => fight.blow(h, beat, { slow: 0.2, wind: 0.3, back: 0.6 }) }] };
    },
    // It lands.
    hit(beat) {
      const h = hitOf('superman'), s = since(beat, 116), e = since(beat, 118), p = fight.placed(h), time = beat * BEAT;
      if (e < 0) return { page: s < 0.07 ? 'bone' : 'clay', views: [{ middle: p.spot, at: add(p.spot, [1.0 + 0.06 * s, -0.24, -0.2]), look: add(p.spot, [0, 0.0, 0.0]), fov: 50, roll: 0.24 - 0.06 * s, key: [-0.55, 0.65, 0.45], swap: s < 0.07 ? { clay: 'black', mint: 'black' } : {}, pose: () => fight.blow(h, beat, { slow: 0.35, wind: 0.3, back: 0.6, how: 'slowly', hold: true, over: 6 }),
        under(g, to, W, H) { const q = to(p.spot); if (s > 0.07) for (let i = 0; i < 17; i++) { const a = ((i + 0.6 * hash(i)) / 17) * TAU, w = (0.03 + 0.07 * hash(i + 8)) * Math.exp(-(s - 0.07) / 0.45), r = H * 0.2 * out(s / 0.3) * (1 + hash(i)); poly(g, [[q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r], [q[0] + Math.cos(a - w) * W * 1.3, q[1] + Math.sin(a - w) * W * 1.3], [q[0] + Math.cos(a + w) * W * 1.3, q[1] + Math.sin(a + w) * W * 1.3]], i % 3 ? PAPER.black : PAPER.bone); } } }] };
      const z = 1.2 + 26 * e ** 1.25, far = [0.25 * e, 1.4 + 2.6 * e, z], ping = since(beat, 122.5);
      return { page: 'clay', views: [{ at: [0.75, 1.75, -1.7 - 0.2 * e], look: [0.15, 1.75 + 0.1 * e, 4], fov: 52, roll: -0.05, x: 0, middle: [0, 1.2, 0], reach: 2.4, key: [-0.6, 0.6, 0.4], pose() {
        const t = mix(0.4, 0.95, smooth(0, 0.8, e)); A.set([-0.15, HIPS + 0.25 * (1 - smooth(0, 0.5, e)), 0], [0], { clip: 'attack', attack: 'superman', stance: 'boxing', t, time, gust: 0.9 - 0.4 * smooth(0, 2, e) });
        if (ping < 0) S.set(far, [Math.PI, 5.5 * e, 2 * e], { clip: 'fly', flight: 'tumble', t: 0.3 + 0.3 * e, time }); else S.hide();
      }, under(g, to, W, H) { const q = to([0.25 * 1.8, 1.4 + 2.6 * 1.8, 1.2 + 26 * 1.8 ** 1.25]); if (e < 0.35) for (let i = 0; i < 12; i++) { const a = ((i + hash(i + 3)) / 12) * TAU, w = 0.05 * (1 - e / 0.35), r = H * 0.1; poly(g, [[q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r], [q[0] + Math.cos(a - w) * W, q[1] + Math.sin(a - w) * W], [q[0] + Math.cos(a + w) * W, q[1] + Math.sin(a + w) * W]], PAPER.black); }
        if (ping >= 0 && ping < 0.4) { const r = H * 0.055 * Math.sin((ping / 0.4) * Math.PI), k = 0.14; poly(g, Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU + 0.3, v = i % 2 ? r * k : r; return [q[0] + Math.cos(a) * v, q[1] + Math.sin(a) * v]; }), PAPER.bone); } } }] };
    },
    // Everything Sam ever took, coming down.
    rain(beat) {
      const time = beat * BEAT, l = beat - 124, t = l * BEAT;
      if (beat >= CUTS.rain[0]) {
        const s = since(beat, 131), y = s < 0 ? 2.22 - s * 3.4 : 2.22, held = [-0.46, 2.22, 0.5];
        return { page: 'clay', views: [{ at: [-0.62, 2.75, 1.02], look: [-0.12, 1.92, 0.1], fov: 60, roll: 0.16, x: 0.05, key: [-0.7, 0.4, 0.5], middle: [0, 1.6, 0], pose() {
          S.hide(); A.set([0, HIPS, 0], [0], { clip: 'stance', stance: s < -0.03 ? 'wrestling' : 'boxing', time: 0, gust: 0.3, tag: `pluck${s < -0.03}`, after: (k) => { for (const n of ['spine', 'chest', 'neck', 'head', 'hips']) k.bone(n).rot.fill(0); k.turn('head', -0.45, -0.15, 0); k.turn('neck', -0.2, 0, 0); face(k, -0.2); hand(A, k, 'R', add(held, [0, -0.09, 0]), 1, [-1, -0.4, 0], { down: [0, 1, 0], across: [1, 0, 0] }); hand(A, k, 'L', [0.4, 0.95, 0.1], 1); } });
          stick([held[0], y, held[2]], s < 0 ? [s * 7, 0.4, 1.2 + s * 5] : [0, 0.4, 1.2], 0.42, true);
        } }] };
      }
      return { page: 'clay', views: [{ at: [0.4, 5.6, 0.9], look: [0, 1.2, 0], fov: 44, roll: 0.4 + 0.16 * l, y: -0.05, middle: [0, 1, 0], key: [-0.6, 0.35, 0.7], pose() {
        S.hide(); A.set([0, HIPS, 0], [0.4], { clip: 'win', t: 0.35 + 0.05 * Math.sin(l), time, gust: 0.5, tag: `up${l.toFixed(2)}`, after: (k) => { for (const n of ['neck', 'head']) k.bone(n).rot.fill(0); k.turn('spine', -0.15, 0, 0); k.turn('head', -0.6, 0, 0); k.turn('neck', -0.35, 0, 0); face(k, -0.5, 0.4); for (const q of ['L', 'R']) hand(A, k, q, [(q === 'L' ? 1 : -1) * 0.72, 1.62 + 0.04 * Math.sin(l + (q === 'L')), 0.3 + (q === 'L' ? -0.45 : 0)], 1, [0, -1, 0]); } });
        for (let i = 0; i < 210; i++) { const a = i * 2.399963, r = 0.8 + 3.2 * hash(i + 3), y = 9 - (6 + 1.5 * hash(i)) * (t - 2.5 * hash(i * 7) + 0.6); if (y > 7 || y < -14 || Math.abs(y - 5.6) < 0.5) continue; stick([Math.cos(a) * r, y, Math.sin(a) * r], [i + t * 3 * (hash(i) - 0.3), i * 2 + t * 2.5, i * 3 + t * 4 * (hash(i + 5) - 0.5)], 0.6); }
      } }] };
    },
    // Back where it was. The light comes on.
    home(beat) {
      const s = since(beat, 136), time = beat * BEAT, away = smooth(0.35, 1.6, s), slot = [0.42, 0.2], rise = smooth(133, 135.7, beat), settle = beat < 135.7 ? 1 : 1 - out((beat - 135.7) / 0.3, 2), lit = s >= 0;
      return { page: 'black', under(g, W, H) { const x = W * (0.5 + slot[0] / 2), y = H * (0.5 - slot[1] / 2), w = H * 0.36, h = H * 0.028; wipe(g, W, H, [x, y + h], s / 0.16, PAPER.clay, 21); g.fillStyle = lit ? PAPER.black : PAPER.bone; g.fillRect(x - w / 2, y + H * 0.045, w, h); },
        views: [{ at: [0, 0, 3.2], look: [0, 0, 0], fov: 24, x: slot[0], y: slot[1], k: 0.76, key: [-0.4, 0.8, 0.6], pose() { A.hide(); S.hide(); if (rise > 0) stick([mix(-1.05, 0, rise), mix(-0.55, 0.0, rise) + 0.12 * settle * rise, 0], [0.0, mix(0.9, 0, rise), mix(0.6, 0, rise)], 0.4, true); } },
          { at: [1.6, 1.0, 5.6], look: [0, 1.0, 0], fov: 26, x: mix(-0.46, -0.82, away * clamp(s / 1.6)), y: -0.22, k: 0.8, key: [lit ? 0.9 : 0.6, 0.5, 0.3], pose() {
            A.set([0, HIPS, 0], [mix(0.75, -1.6, smooth(0.3, 0.7, s))], s > 0.45 ? { clip: 'walk', t: (((beat - 136) / 2) % 1), time, gust: 0.4 } : { clip: 'idle', time: 0, gust: 0.25, tag: `give${rise.toFixed(3)}`, after: (k) => { const w = smooth(132, 133, beat) * (1 - smooth(135, 136, beat)); k.turn('head', -0.2 * rise, 0, 0); if (w > 0) hand(A, k, 'L', add(A.at, spun([0.35, 0.78, 0.4], 0.75)), w, [1, -0.4, 0]); } });
          } }] };
    },
    // Not quite dark.
    coda(beat) {
      const s = since(beat, 142), blink = Math.min(clamp(s / 0.1), 1 - Math.exp(-(((beat - 143.5) / 0.14) ** 2)), 1 - clamp((beat - 145.6) / 0.35));
      return { page: 'black', views: blink <= 0.02 ? [] : [{ at: [0, 1.7, 1.0], look: [0, 1.74, 0], fov: 30, y: 0.05, k: 0.95 + 0.04 * s, bite: 4, key: [0, 0.2, -1], clip: (W, H) => { const h = H * 0.12 * blink, c = H * 0.475; return [[0, c - h], [W, c - h], [W, c + h], [0, c + h]]; }, paper: 'black', pose() { A.hide(); S.set([0, HIPS, 0], [0], { clip: 'idle', time: 0, tag: 'coda', after: (k) => face(k, 1) }); } }] };
    },
  };
  return SCENES;
}
