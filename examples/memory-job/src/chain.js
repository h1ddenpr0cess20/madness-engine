/**
 * A run of blows, one out of another: each begins from where the last one left the two of them, and lands on whatever he has been knocked into by then.
 * All of it from the beat, so that any moment of it can be drawn by itself.
 */
import { add, BLOWS, clamp, HIPS, mix, smooth, strike, sub } from './cast.js';
import { BECOMES, face, SHOULDER, spun, STOP, through } from './fight.js';
import { reach } from './limbs.js';
import { BEAT, hash } from './score.js';

const STANCES = { A: ['boxing', 'jkd', 'karate', 'muaythai'], S: ['boxing', 'krav', 'tiger', 'muaythai'] }, FACING = { A: 0, S: Math.PI };
const bare = ({ from, mix: m, after, tag, ...pose }) => pose; // eslint-disable-line no-unused-vars

export function createChain(cast) {
  /** `hits` (score.js) one after another, `aloft` in the air. */
  function chain(hits, { aloft = false, seed = 0 } = {}) {
    const other = (w) => (w === 'A' ? 'S' : 'A'), base = aloft ? 1 : HIPS, stance = Object.fromEntries(['A', 'S'].map((w) => [w, STANCES[w][Math.floor(hash(seed + (w === 'S') * 3.1) * STANCES[w].length)]])), run = [];
    let begin = { A: [0, base, 0], S: [0, base, 1] };
    const waiting = (w, beat) => ({ p: begin[w], turn: [FACING[w], 0, 0], pose: aloft ? { clip: 'attack', attack: 'jab', t: 0, aloft: true, stance: 'boxing', time: beat * BEAT, gust: 0.7 } : { clip: 'stance', stance: stance[w], time: beat * BEAT, gust: 0.35 } });

    /** How `w` is after hit `i` of the run, or on the way to it. */
    function state(w, i, beat) {
      if (i < 0) return waiting(w, beat);
      const q = run[i], { h } = q, u = (beat - h.beat) * BEAT, time = beat * BEAT, yaw = FACING[h.by], v = Math.max(0, u - STOP);
      if (w !== h.by) {
        if (h.air) { const t = clamp(0.4 + u / 0.72); if (t <= 0 || t >= 1) { const s = state(w, i - 1, beat); return s; } const s = state(w, i - 1, beat), on = Math.min(smooth(0, 0.25, t), 1 - smooth(0.75, 1, t)); return { ...s, turn: [FACING[w], 0, 0], pose: { clip: 'attack', attack: h.dodge, stance: 'boxing', t, time, gust: 0.6, aloft, from: bare(s.pose), mix: on } }; }
        if (u < 0) return state(w, i - 1, beat);
        const r = BECOMES[h.how](v, h.force), snap = smooth(-0.02, 0.05, u);
        return { p: add(q.hit, spun([0, r.up ?? 0, r.back ?? 0], yaw)), turn: [yaw + Math.PI + (r.yaw ?? 0), r.pitch ?? 0, r.roll ?? 0], pose: { time, gust: 0.8, ...r.pose, ...(snap < 1 || r.mix ? { from: q.was, mix: Math.max(0.35, snap) * (r.mix ?? 1) } : {}) } };
      }
      const wound = clamp(1 + u / q.wind);
      if (wound <= 0) return state(w, i - 1, beat);
      const early = wound < 0.95 || (i > 0 && u < 0) ? state(w, i - 1, beat) : null, step = smooth(0, 0.93, wound), t = through(q.contact, u, q.wind, 0.5, h.move === 'axe-kick' ? 0.375 : 0), blend = smooth(0, 0.45, wound);
      const pose = { ...strike(h.move, t, time, aloft), ...(early && blend < 1 ? { from: bare(early.pose), mix: blend } : {}) }, up = q.leap * smooth(-0.26, 0, u) * (1 - smooth(STOP, STOP + 0.36, u)), ground = early ? [early.p[0], base, early.p[2]] : null;
      return { p: add(ground ? mix(ground, q.at, step) : q.at, [0, up, 0]), turn: [yaw, 0, 0], pose, reaching: q.arm ? smooth(-Math.min(0.1, q.wind * 0.5), -0.01, u) * (1 - smooth(0.1, 0.3, u)) : 0, q, u };
    }
    const place = (w, s) => cast[w].set(s.p, s.turn, s.reaching === undefined ? s.pose : { ...s.pose, tag: `${s.q.h.move}${s.reaching.toFixed(3)}${s.u.toFixed(3)}`, after: (k) => {
      face(k, 1, 0.9 * smooth(-0.15, 0, s.u) * (1 - smooth(0.1, 0.4, s.u))); if (s.reaching < 0.01) return;
      const S1 = s.q.using.at(-1), sign = S1 === 'L' ? 1 : -1, hand = k.pivots[k.index.get(`hand${S1}`)]; k.compute();
      const now = k.point(`hand${S1}`, hand), aim = cast[w].inside(s.q.spot), elbow = k.point(`fore${S1}`, k.pivots[k.index.get(`fore${S1}`)]), way = sub(now, elbow), l = Math.hypot(...way), stop = add(aim, way.map((n) => n / l), -0.1), { move } = s.q.h;
      reach(k, 'arm', S1, mix(now, stop, s.reaching), move === 'hook' ? [sign, 0.3, 0] : move === 'uppercut' ? [sign * 0.3, -1, -0.3] : [sign * 0.8, -0.8, 0]);
    } });

    // Each in turn is put where it has to be to land.
    cast.quietly(() => hits.forEach((h, i) => {
      const m = cast.way(cast[h.by], h.move, aloft), W = h.by, V = other(W), yaw = FACING[W], was = state(V, i - 1, h.beat), arm = /fist|palm/.test(m.using), [contact] = BLOWS[h.move], gap = i ? (h.beat - hits[i - 1].beat) * BEAT : 1;
      const hit = [was.p[0], i && !aloft ? Math.max(base, was.p[1]) : was.p[1], was.p[2]]; place(V, { ...was, p: hit }); const spot = cast[V].where(h.on), touch = m.touch.slice();
      if (arm && !aloft) { const l = Math.hypot(...sub(touch, SHOULDER)), dy = spot[1] - base - SHOULDER[1]; touch[2] = SHOULDER[2] + Math.sqrt(Math.max(0.09, l * l * 0.96 - dy * dy - (touch[0] - SHOULDER[0]) ** 2)); touch[1] = spot[1] - base; }
      const at = add(spot, spun(touch, yaw), -1), leap = arm || aloft ? 0 : Math.max(0, spot[1] - base - touch[1]); if (!aloft) at[1] = base;
      if (!i) begin = { [V]: was.p, [W]: add(at, spun([0, 0, h.air ? -0.25 : -0.4], yaw)) };
      const off = sub(touch, m.touch), path = m.path.map((p, n, all) => add(at, spun(add(add(p, off, n / (all.length - 1)), [0, leap * (n / (all.length - 1)), 0]), yaw)));
      run.push({ h, hit, was: bare(was.pose), spot, at, leap, arm: arm && !aloft && !h.air, using: m.using, contact, path, wind: Math.min(h.move === 'axe-kick' ? 0.4 : 0.34, gap * 0.85) });
    }));
    return {
      run, begin,
      /** Puts the two of them where they are at `beat`. */
      set(beat) { for (const w of ['A', 'S']) place(w, state(w, run.length - 1, beat)); },
    };
  }
  return chain;
}
