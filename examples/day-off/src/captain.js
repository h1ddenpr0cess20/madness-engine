/**
 * Captain Claude, and what he does about the house. Each chore is worked out from the beat alone, and drawn anew twelve times a second as on film: `play({ act, b, ... })` puts him and his
 * things where they are then. His hands go to the things, so that whatever he holds he is really holding.
 */
import * as GFX from 'madness-engine/gfx';
import { createHero } from 'madness-engine/people/hero';
import { KIND } from 'madness-engine/print';
import { reach, turnOf } from './limbs.js';
import { ease, hash, mix } from './montage.js';
import { BOARD, COUCH, createThings, GLOBE, WASHER } from './things.js';

export const SECOND = 0.75;
/** Where the iron is, `b` beats into ironing. */
export const ironed = (b) => [-0.10 + 0.22 * Math.sin(b * Math.PI / 2), BOARD.top + 0.014, BOARD.z + 0.03 * Math.sin(b * Math.PI)];
/** How far he gets in a step, meters. */
export const STRIDE = 0.60;
const TAU = 2 * Math.PI, clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t)), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const smooth = (a, b, t) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
/** Up over `up` beats from `at`, there for `hold`, and back over `down`. */
export const swell = (t, at, up, hold, down) => smooth(at, at + up, t) * (1 - smooth(at + up + hold, at + up + hold + down, t));

/** A hand with the middle of its palm at `to`, its fingers going `down` and its palm facing `palm`. */
const laid = (S, to, down, palm, elbow, { far = 0.085, off = 0.020, clear = null, thumb = true } = {}) => { const d = unit(down), p = unit(palm); return { at: add(add(to, d, -far), p, -off), down: d, across: S === 'L' ? p.map((v) => -v) : p, elbow, free: { to, axis: p }, clear, thumb }; };
/** A hand round a bar through `to` that goes `along` (the way his thumb is), its palm facing `palm`. */
const held = (S, to, along, palm, elbow, { far = 0.098, off = 0.040, keep = 1 } = {}) => { const a = unit(along), p = unit(palm), d = cross(a, p).map((v) => (S === 'L' ? v : -v)); return { ...laid(S, to, d, p, elbow, { far, off }), free: { to, axis: a, fist: true, keep } }; };
const stand = (wide = 0.13, z = 0, turn = 0.2) => ({ L: { at: [wide, 0.072, 0.02 + z], down: [0, -1, 0], across: [1, 0, -turn], knee: [0.15, 0, 1] }, R: { at: [-wide, 0.072, 0.02 - z], down: [0, -1, 0], across: [1, 0, turn], knee: [-0.15, 0, 1] } });
const HANG = { L: { at: [0.335, 0.965, 0.06], down: [-0.05, -1, 0.12], across: [1, 0, 0.15], elbow: [0.4, 0, -1] }, R: { at: [-0.335, 0.965, 0.06], down: [0.05, -1, 0.12], across: [1, 0, -0.15], elbow: [-0.4, 0, -1] } };
const HIP = { L: laid('L', [0.185, 1.08, 0.03], [-0.35, -0.42, 0.8], [-1, -0.1, 0], [1, 0.1, -0.55]), R: laid('R', [-0.185, 1.08, 0.03], [0.35, -0.42, 0.8], [1, -0.1, 0], [-1, 0.1, -0.55]) };

export async function createCaptain({ textureSize = 2048 } = {}) {
  const scene = new GFX.Scene(), hero = await createHero(GFX, { textureSize }), k = hero.skeleton, body = hero.group.children[0], v = new GFX.Vector3(), M = new GFX.Matrix4();
  scene.add(hero.group);
  hero.group.traverse((m) => {
    if (!m.isMesh) return; const { name } = m.material;
    m.userData.kind = m.name.endsWith(' edges') ? 0 : name.startsWith('Skin') ? KIND.skin : name.startsWith('Iris') ? KIND.eye : name.startsWith('Groom') ? KIND.hair : name.startsWith('Brows') ? KIND.brow : KIND.cloth;
    m.userData.bumps = name.startsWith('Suit') ? 1.6 : name.startsWith('Groom') ? 2.4 : 1; m.userData.level = name.startsWith('Suit') ? 3.2 : name.startsWith('Skin') ? 2 : name.startsWith('Groom') ? 0.5 : 1.5;
    if (name.startsWith('Radiance')) m.userData.tint = [0.95, 0.9, 0.8];
  });
  // (His things are where he is: both are in the space his bones are in.)
  const things = createThings(), { all } = things, house = new GFX.Group(); body.add(house); house.add(...Object.values(all));

  // How his fingers are when they are open and when they are shut, of the engine's own clips.
  const names = k.names.filter((n) => /^(thumb|index|middle|ring|pinky)\d/.test(n)), fingers = (state) => { hero.pose(state); return Object.fromEntries(names.map((n) => [n, [...k.bone(n).rot]])); }, open = fingers({ clip: 'idle', time: 0 }), shut = fingers({ clip: 'stance', stance: 'boxing', time: 0 });
  /** `curl` 0 is a hand at rest, 1 a fist, below 0 flat; `thumb` its own. */
  const curl = (S, by, thumb = by) => { for (const n of names) if (n.endsWith(S)) { const u = n.startsWith('thumb') ? thumb : by; k.bone(n).rot = open[n].map((q, i) => mix(q, shut[n][i], u)); } };
  const pivot = (n) => k.pivots[k.index.get(n)];

  /** His face: how far shut his lids are, his brows up (or down), his jaw, his eyes [aside, up], a corner of his mouth. */
  function face({ lids = 0.3, brow = 0, frown = 0, jaw = 0, gaze = [0, 0], smirk = 0 }) {
    for (const [S, m] of [['L', 1], ['R', -1]]) { k.turn(`lidUp${S}`, 0.52 * lids, 0, 0); k.turn(`lidLow${S}`, -0.10 * lids, 0, 0); k.move(`brow${S}`, -0.002 * frown * m, 0.006 * brow - 0.004 * frown, 0); k.turn(`brow${S}`, 0, 0, m * 0.14 * frown); k.turn(`eye${S}`, -gaze[1], gaze[0], 0); k.move(`lipCorner${S}`, 0.002 * smirk * m, 0.004 * smirk, 0); }
    k.turn('jaw', 0.30 * jaw, 0, 0);
  }
  /** How a wrist is bent, in degrees: `flex` toward the palm (and back, below 0), `aside` toward the thumb (and away), `twist` how far the hand is turned about the forearm. */
  const wrist = (S) => {
    const m = S === 'L' ? -1 : 1, hand = turnOf(k, `hand${S}`), fore = turnOf(k, `fore${S}`), of = (R, a) => R.map((r) => r[0] * a[0] + r[1] * a[1] + r[2] * a[2]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const palm = of(hand, [m, 0, 0]), down = of(hand, [0, -1, 0]), thumb = of(hand, [0, 0, 1]), f = unit(sub(k.point(`hand${S}`, pivot(`hand${S}`)), k.point(`fore${S}`, pivot(`fore${S}`)))), side = of(fore, [m, 0, 0]), front = cross(f, side), deg = 180 / Math.PI;
    return { flex: Math.atan2(-dot(f, palm), dot(f, down)) * deg, aside: Math.atan2(-dot(f, thumb), dot(f, down)) * deg, twist: Math.atan2(dot(palm, front), dot(palm, side)) * deg * m };
  };
  /**
   * Puts his hand to a thing the way that is easiest on his wrist. What he has hold of says only so much: a fist may go round a handle, and a flat hand turn on a table; and the elbow may swing.
   * Of all of those, the one that bends least, and is least far from what was asked for.
   */
  const easy = (S, a) => {
    const { to, axis } = a.free, arm = sub(a.at, to), round = (v, n, q) => { const c = Math.cos(q), s = Math.sin(q), d = (1 - c) * (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]), x = cross(n, v); return v.map((o, i) => o * c + x[i] * s + n[i] * d); };
    const from = k.point(`arm${S}`, pivot(`arm${S}`)), long = Math.hypot(...sub(pivot(`fore${S}`), pivot(`arm${S}`))) + Math.hypot(...sub(pivot(`hand${S}`), pivot(`fore${S}`)));
    // (A handle may lie aslant in a fist, a little.)
    const go = (q, r, t) => { let [w, d, x] = [arm, a.down, a.across].map((v) => round(v, axis, q)); if (t) [w, d] = [w, d].map((v) => round(v, x, t)); const at = add(to, w), way = sub(at, from); reach(k, 'arm', S, at, round(a.elbow, unit(way), r), { down: d, across: x }); return Math.hypot(...way); };
    const cost = (q, r, t) => { const d = go(q, r, t), w = wrist(S), e = k.point(`fore${S}`, pivot(`fore${S}`)); return (w.flex / 45) ** 2 + (w.aside / (w.aside > 0 ? 18 : 26)) ** 2 + (w.twist / 85) ** 4 + 0.10 * (a.free.keep ?? 1) * (q / 0.8) ** 2 + 0.16 * (r / 0.6) ** 2 + 0.5 * (t / 0.35) ** 2 + (Math.max(0, d - long * 0.985) * 60) ** 2 + (Math.max(0, 0.27 - Math.hypot(e[0], e[2] * 1.3)) * 25) ** 2; };
    let best = [1e9, 0, 0, 0]; const seek = (...at) => { const c = cost(...at); if (c < best[0]) best = [c, ...at]; }, slants = a.free.fist ? [-1, 0, 1] : [0];
    for (let i = -6; i <= 6; i++) for (let j = -2; j <= 2; j++) for (const h of slants) seek(i * 0.32, j * 0.45, h * 0.3);
    for (let n = 0.16; n > 0.01; n /= 2) { const [, q, r, t] = best; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const h of slants) if (i || j || h) seek(q + i * n, r + j * n * 1.4, t + h * n); }
    go(best[1], best[2], best[3]);
  };
  /** How far past a flat thing at `to`, which his palm is to, any of his fingers have gone. */
  const past = (S, { to, axis }, thumb = true) => Math.max(...[...(thumb ? ['thumb'] : []), 'index', 'middle', 'ring', 'pinky'].flatMap((f) => { const n = `${f}3${S}`, end = pivot(n), tip = add(end, sub(end, pivot(`${f}2${S}`)), 0.9); return [k.point(n, end), k.point(n, tip)].map((q) => sub(q, to).reduce((d, v, i) => d + v * axis[i], 0) + 0.009); }));
  /** Holds him so: { hips (where), tilt, spine, chest, neck, head (turns), feet, L, R (his hands), curl: { L, R }, face }. */
  const pose = (given, p) => hero.pose({ clip: 'idle', gust: 0, ...given, after: () => {
    for (const n of k.names) { if (n === 'Mantle') continue; const q = k.bone(n); q.rot.fill(0); q.move.fill(0); }
    const at = pivot('hips'); k.bone('hips').move = p.hips.map((q, i) => q - at[i]);
    for (const [n, r] of [['hips', p.tilt], ['spine', p.spine], ['chest', p.chest], ['neck', p.neck], ['head', p.head], ['clavicleL', p.shoulders?.L], ['clavicleR', p.shoulders?.R]]) if (r) k.bone(n).rot = [...r];
    for (const S of ['L', 'R']) { const f = p.feet[S]; reach(k, 'leg', S, f.at, f.knee, { down: f.down, across: f.across }); if (f.toes) k.bone(`toes${S}`).rot = [f.toes, 0, 0]; }
    k.compute();
    for (const S of ['L', 'R']) { const a = typeof p[S] === 'function' ? p[S]() : p[S]; if (a.free) easy(S, a); else reach(k, 'arm', S, a.at, a.elbow, { down: a.down, across: a.across }); const c = p.curl?.[S] ?? 0; curl(S, ...(Array.isArray(c) ? c : [c]));
      // (Nor do they go into it: the hand is kept off by as much as they would.)
      if (a.clear !== undefined && a.clear !== null) { k.compute(); const by = past(S, a.free, a.thumb) - a.clear; if (by > 0) { easy(S, { ...a, at: add(a.at, a.free.axis, -by) }); k.compute(); } } }
    face(p.face ?? {});
  } });
  const show = (...of) => { for (const [n, t] of Object.entries(all)) t.visible = of.includes(n); };
  /** Puts `thing` at `at`, its axes turned to x, y (and so z). */
  const put = (thing, at, x = [1, 0, 0], y = [0, 1, 0]) => { const b = unit(y), a = unit(add(x, b, -x.reduce((n, q, i) => n + q * b[i], 0))), c = cross(a, b); M.set(a[0], b[0], c[0], at[0], a[1], b[1], c[1], at[1], a[2], b[2], c[2], at[2], 0, 0, 0, 1); M.decompose(thing.position, thing.quaternion, v); };
  const br = (s, by = 1) => 0.012 * by * Math.sin(s * 1.5);
  /** A head that goes a little with the music, late. */
  const nod = (b) => 0.045 * Math.exp(-(((b - 0.12) % 1) + 1) % 1 / 0.35);
  const orbit = (b, r) => [Math.cos(b * TAU) * r, Math.sin(b * TAU) * r];

  const ACTS = {
    /** Only standing there, looking at the dishes. `look` 0 to 1: at them. */
    stare({ b, look = 1, sigh = 0 }) {
      show('sink'); const s = b * SECOND; things.sway(b, 0.35);
      house.position.set(0.95, 0, -0.30); house.rotation.y = -0.45;
      pose({ time: s }, { hips: [0, 1.035, 0], spine: [0.02 + br(s), 0, 0], chest: [0.05 + br(s) - 0.05 * sigh, 0.10 * look, 0], neck: [0.03 + 0.10 * sigh, 0.22 * look, 0], head: [-0.05 * look + 0.14 * sigh, 0.40 * look, 0.05 * look], shoulders: { L: [0, 0, 0.09 * sigh], R: [0, 0, -0.09 * sigh] }, feet: stand(), ...HIP, curl: { L: 0.15, R: 0.15 }, face: { lids: 0.45, gaze: [0.25 * look, 0.05] } });
    },
    /** A plate, a sponge, round and round: once round to the beat. `shine`: he holds it up to look at himself in. */
    dishes({ b, shine = 0, sway = 1, alone = false }) {
      show(alone ? '' : 'sink', 'dish', 'sponge'); const s = b * SECOND, c = lerp([-0.07, 1.23, 0.45], [0.02, 1.50, 0.46], shine), n = unit(lerp([0.05, 0.80, -0.60], [0.02, 0.10, -1], shine)), x = unit(cross(cross(n, [1, 0, 0]), n)), up = cross(n, x), [p, q] = orbit(b, 0.062), on = add(add(c, x, p), up, -q), rub = add(on, n, 0.037);
      things.sway(b, sway); put(all.dish, c, x, n);
      const away = [-0.27, 1.06, 0.42], sponge = lerp(rub, away, smooth(0, 0.5, shine)); put(all.sponge, sponge, x, unit(lerp(n, [0, 1, 0], shine)));
      const under = add(c, x, 0.105);
      pose({ time: s }, { hips: [0, 1.03, 0.02], tilt: [0.04, 0, 0], spine: [0.06 + br(s), 0, 0.012 * Math.sin(b * TAU)], chest: [0.12 + br(s) - 0.05 * shine, 0.03 * Math.cos(b * TAU), 0], neck: [0.14 - 0.10 * shine, 0, 0.02], head: [0.22 - 0.17 * shine + nod(b), 0.02, 0.04], feet: stand(),
        L: laid('L', add(under, n, 0.006), [-1, 0.05, 0.05].map((q, i) => q * 0.8 + up[i] * 0.45), n, [1, -0.7, -0.2], { off: 0.004, far: 0.080, clear: 0, thumb: false }), R: laid('R', add(add(sponge, unit(lerp(n, [0, 1, 0], shine)), 0.018), unit(cross(add(x.map((q) => q * 0.75), up, 0.65), n)), 0.012 * (1 - shine)), lerp(add(x.map((q) => q * 0.75), up, 0.65), [0.4, -0.25, 0.8], shine), lerp(n.map((q) => -q), [0.2, -1, 0], shine), [-1, -0.45, -0.3], { off: 0.012, clear: 0.034, thumb: false }),
        curl: { L: [-0.20, -0.2], R: [mix(-0.12, 0.16, shine), -0.1] }, face: { lids: 0.42, brow: 0.6 * shine, gaze: [0, -0.22 + 0.22 * shine], smirk: shine } });
    },
    /** Pushing the vacuum cleaner, out and back in two beats. `far`: how far he has walked; `gait`: how far through a step. */
    vacuum({ b, far = null, gone = 0 }) {
      show('vacuum', 'wire'); const s = b * SECOND, push = far === null ? 0.20 * Math.sin(b * TAU / 2) : 0.05 * Math.sin(b * TAU / 2), grip = [-0.29, 1.14 - 0.03 * push, 0.31 + 0.9 * push], hinge = 0.075, L = 1.12, dy = grip[1] - hinge, ahead = Math.sqrt(L * L - dy * dy), foot = [grip[0] + 0.02 * Math.sin(b * TAU / 4), 0, grip[2] + ahead], stick = unit(sub(grip, add(foot, [0, hinge, 0])));
      all.vacuum.position.set(...foot); all.vacuum.rotation.set(0, 0.10 * Math.sin(b * TAU / 4), 0); things.stick.rotation.set(-Math.acos(clamp(stick[1], -1, 1)), 0, 0);
      const plug = [foot[0] + stick[0] * 0.8, hinge + stick[1] * 0.8, foot[2] + stick[2] * 0.8 - 0.05];
      all.wire.lay(Array.from({ length: 60 }, (_, i) => { const u = i / 59, fall = Math.min(1, u * 5); return [plug[0] - 0.10 * fall + 0.26 * Math.sin(u * 9 + 1) * u, Math.max(0.008, plug[1] * (1 - fall) ** 1.6), plug[2] - 0.35 * fall - (u ** 1.1) * 5 + 0]; }));
      const R = held('R', grip, stick, [1, 0.05, 0], [-0.8, -0.6, -0.7]), hum = 0.0015 * Math.sin(b * 60);
      const upper = { hips: [0, 1.03 + hum, 0.02 + 0.25 * push], tilt: [0.03, 0.06 * push, 0], spine: [0.05 + 0.12 * push + br(s), 0, 0], chest: [0.10 + 0.05 * push, 0.22 * push - 0.04, 0], neck: [0.10, 0, 0], head: [0.13 + nod(b), 0.04 * Math.sin(b * TAU / 8), 0.05], L: HIP.L, R, curl: { L: 0.15, R: [0.80, 0.55] }, face: { lids: 0.5, gaze: [0, -0.2] } };
      if (far === null) { pose({ time: s }, { ...upper, feet: { ...stand(0.13, 0.14), } }); return; }
      // (Walking, a step to the beat: a foot stays where it is on the floor, and is brought round.)
      const leg = (m) => { const p = (((gone + (m > 0 ? 0 : 1)) / 2) % 1 + 1) % 1, on = p < 0.5, u = on ? p * 2 : (p - 0.5) * 2, z = STRIDE * (on ? 0.5 - u : ease(u) - 0.5), lift = on ? 0 : Math.sin(Math.PI * u), heel = on ? smooth(0.7, 1, u) : 1 - smooth(0, 0.45, u); return { at: [m * 0.10, 0.072 + 0.085 * lift + 0.05 * heel, 0.02 + z], down: unit([0, -1, 0.35 * smooth(0.6, 1, u) * (on ? 0 : 1) + (on ? 0.35 * (1 - smooth(0, 0.25, u)) : 0) - 0.55 * heel]), across: [1, 0, -0.1 * m], knee: [m * 0.12, 0, 1] }; };
      hero.group.position.z = far; pose({ time: s, gust: 0.22 }, { ...upper, hips: [0, 0.995 + 0.018 * Math.cos((gone - 0.5) * TAU), 0.02], tilt: [0.03, 0.05 * Math.sin(gone * TAU / 2), 0], feet: { L: leg(1), R: leg(-1) } });
    },
    /** The ends of the fingers of one hand have the couch over his head, and the other does under it. The cat has not noticed. */
    couch({ b, up = 1 }) {
      ACTS.vacuum({ b: 0 }); show('vacuum', 'wire', 'couch', 'dust'); const s = b * SECOND, push = 0.20 * Math.sin(b * TAU / 2), grip = [-0.30, 1.14, 0.31 + 0.9 * push], hinge = 0.075, dy = grip[1] - hinge, foot = [grip[0], 0, grip[2] + Math.sqrt(1.12 * 1.12 - dy * dy)], stick = unit(sub(grip, add(foot, [0, hinge, 0])));
      all.vacuum.position.set(...foot); all.vacuum.rotation.set(0, 0, 0); things.stick.rotation.set(-Math.acos(clamp(stick[1], -1, 1)), 0, 0);
      const hold = lerp([0.42, 0.55, 0.30], [0.30, 2.13 + 0.012 * Math.sin(b * TAU / 2), 0.04], up), tip = 0.05 * Math.sin(b * TAU / 4) * up;
      all.couch.position.set(hold[0] + 0.04, hold[1] - 0.075, hold[2] + 0.02); all.couch.rotation.set(0.04 * up, 0, tip); all.dust.visible = true;
      things.cat.group.position.set(0.40, COUCH.seat + 0.385, -COUCH.d / 2 + 0.11); things.cat.group.rotation.set(0, 1.25, 0); things.cat.pose({ clip: 'sleep', time: s, t: 0 });
      pose({ time: s }, { hips: [0.02, 1.03, 0.02 + 0.2 * push], tilt: [0.02, 0, -0.03], spine: [0.03 + 0.08 * push, 0, -0.04], chest: [0.05, 0.10 * push, -0.05], neck: [0.12, -0.05, 0.03], head: [0.20 + nod(b), -0.14, 0.05], shoulders: { L: [0, 0, 0.30 * up], R: [0, 0, 0] }, feet: stand(0.17, 0.10),
        L: { at: add(hold, [0, -0.215, 0]), down: [0, 1, 0], across: [0, 0, 1], elbow: [1, -0.3, 0.1], free: { to: hold, axis: [0, 1, 0] }, clear: 0 }, R: held('R', grip, stick, [1, 0.05, 0], [-0.8, -0.6, -0.7]), curl: { L: [0.05, -0.1], R: [0.80, 0.55] }, face: { lids: 0.5, gaze: [-0.12, -0.2] } });
    },
    /** In the air in front of the world, dusting it: two flicks to the beat. */
    dust({ b, turn = 0, alone = false }) {
      show('duster', alone ? '' : 'world'); const s = b * SECOND, flick = Math.sin(b * TAU), sweep = Math.sin(b * TAU / 8), at = [-0.10 + 0.24 * sweep, 1.42 + 0.10 * Math.sin(b * TAU / 4), 0.50], along = unit([0.30 * flick + 0.10, 0.62, 0.70]), drift = 0.02 * Math.sin(s * 1.1);
      all.world.position.set(0, 1.25, 0.63 + GLOBE.r); all.world.rotation.set(0.30, turn + 0.10 * b, 0.12);
      const grip = sub(at, along.map((q) => q * 0.17)); put(all.duster, grip, [1, 0, 0], along);
      const f = (m, t) => ({ at: [m * 0.11, 0.17 + (m > 0 ? 0 : 0.13) + 0.012 * Math.sin(s * 1.3 + t), -0.10 - (m > 0 ? 0 : 0.17)], down: [0, -0.80, -0.60], across: [1, 0, -m * 0.15], knee: [m * 0.2, 0, 1], toes: 0.3 });
      pose({ clip: 'fly', flight: 'hover', time: s }, { hips: [0, 1.035 + drift, 0], tilt: [0.10, 0, 0], spine: [0.03 + br(s), 0, 0.03 * sweep], chest: [0.02, 0.16 * sweep, 0], neck: [0, 0, 0], head: [0.02, 0.10 * sweep, 0.06], feet: { L: f(1, 0), R: f(-1, 1) }, L: HIP.L, R: held('R', grip, along, [0.95, 0, 0.3], [-1, -0.6, -0.2]), curl: { L: 0.15, R: [0.86, 0.65] }, face: { lids: 0.45, gaze: [-0.1 + 0.15 * sweep, 0.0] } });
    },
    /** His cape, on the board. (So he has none on.) */
    iron({ b }) {
      show('board', 'iron'); const s = b * SECOND, go = Math.sin(b * TAU / 4), on = ironed(b), lean = 0.10 * Math.cos(b * TAU / 4);
      put(all.iron, on, [1, 0, -0.1 - lean], [0, 1, 0]);
      pose({ time: s }, { hips: [0.02 * go, 1.03, 0.0], tilt: [0.05, 0, 0], spine: [0.10 + br(s), 0.04 * go, 0], chest: [0.16, 0.10 * go, 0], neck: [0.14, 0, 0], head: [0.24 + nod(b), 0.10 * go, 0.05], feet: stand(0.14, 0.05),
        L: laid('L', [0.43 + 0.01 * go, BOARD.top + 0.016, BOARD.z - 0.02], [-0.35, -0.05, 1], [0, -1, 0], [1, 0.1, -0.5], { off: 0.012 }), R: held('R', add(on, [-0.005, 0.112, 0]), [1, 0, -0.1 - lean], [0, -1, 0], [-1, 0.25, -0.5]), curl: { L: [-0.45, -0.5], R: [0.78, 0.6] }, face: { lids: 0.5, gaze: [0.1 * go, -0.25] } });
    },
    /** Sitting on the washing machine till it is done, which it is not. `spin`: how far round it has gone, in turns. */
    wash({ b, spin = 0, shake = 0, look = 0 }) {
      show('washer'); const s = b * SECOND, n = Math.floor(b * SECOND * 24), j = shake * 0.006, jx = j * (hash(n) - 0.5) * 2, jz = 0.02 * shake * (hash(n + 7) - 0.5); all.washer.position.set(jx, 0, 0); all.washer.rotation.set(0, 0, jz); things.inside.rotation.z = -spin * TAU;
      const y = WASHER.h + 0.105, lean = 0.62;
      const knee = [-0.265, y + 0.075, 0.41], chin = () => add(k.point('head', pivot('head')), [-0.018, -0.052, 0.058]);
      const leg = (m) => ({ at: [m * 0.300, 0.50 + (m > 0 ? 0.0 : 0.012), 0.43 + 0.02 * Math.sin(s * 1.7 + m)], down: [m * 0.05, -0.93, 0.32], across: [1, 0, -m * 0.35], knee: [m * 0.55, 0.45, 1], toes: 0.15 });
      pose({ time: s }, { hips: [jx, y, 0.03], tilt: [0.10, 0, jz], spine: [lean * 0.42 + br(s), 0.02, 0.02], chest: [lean * 0.48, -0.10, 0.03], neck: [0.02, 0, -0.02], head: [-0.42 + 0.02 * Math.sin(s * 0.8), 0.14 - 0.5 * look, 0.10], feet: { L: leg(1), R: leg(-1) },
        L: laid('L', [0.265, y + 0.115, 0.36], [-0.10, -0.25, 1], [0, -1, -0.1], [1, 0.3, -0.4], { off: 0.016 }), R: () => { const c = chin(); return laid('R', c, [0.10, 0.96, -0.12], [0.55, 0.25, -0.60], sub(knee, c), { far: 0.075, off: 0.026 }); }, curl: { L: [-0.1, 0], R: [0.55, 0.25] }, face: { lids: 0.66, gaze: [0.05 - 0.2 * look, -0.02], frown: 0.1 } });
    },
    /** Changing the bulb: a quarter turn to the beat. `lit` 0 to 1. */
    bulb({ b, lit = 0, done = 0 }) {
      show('bulb', 'lamp'); const s = b * SECOND, t = b % 1, turned = lit ? 0 : -0.55 + 1.1 * smooth(0, 0.42, t) - 1.1 * smooth(0.58, 0.95, t), at = [-0.10, 2.22, 0.20], bob = 0.010 * Math.sin(s * 1.2);
      all.bulb.position.set(...at); all.bulb.rotation.set(0, b, 0); all.lamp.position.set(at[0], at[1] + 0.036, at[2]); things.glass.userData.tint = lit > 0.5 ? [1, 0.99, 0.80] : [0.82, 0.84, 0.84];
      const down = [0.10, 1, 0.02], palm = [Math.sin(turned + 0.5), 0.05, Math.cos(turned + 0.5)], off = lerp(add(at, [0, -0.100, 0]), [-0.36, 1.30, 0.28], smooth(0, 1, done));
      const f = (m, t2) => ({ at: [m * 0.10, 0.20 + (m > 0 ? 0.0 : 0.17) + 0.012 * Math.sin(s * 1.3 + t2), -0.06 - (m > 0 ? 0 : 0.20)], down: [0, -0.80, -0.60], across: [1, 0, -m * 0.15], knee: [m * 0.2, 0, 1], toes: 0.3 });
      pose({ clip: 'fly', flight: 'hover', time: s }, { hips: [0.02, 1.035 + bob, 0], tilt: [-0.02, 0, 0.03], spine: [-0.05 + br(s), 0, 0.05], chest: [-0.08, 0, 0.06], neck: [-0.20 + 0.15 * done, -0.05, 0], head: [-0.38 + 0.30 * done, -0.10, 0.04], shoulders: { R: [0, 0, -0.32 * (1 - done)] }, feet: { L: f(1, 0), R: f(-1, 1) },
        L: HANG.L, R: laid('R', off, lerp(down, [0.1, -1, 0.3], done), lerp(palm, [1, 0, 0], done), [-1, -0.2, 0.25], { far: 0.115, off: 0.036 }), curl: { L: 0.1, R: [0.34, 0.28] }, face: { lids: mix(0.32, 0.6, lit * (1 - done)), gaze: [-0.05, 0.22 * (1 - done)] } });
    },
    /** The window, which is the page: he wipes it from the top down. `x`, `y`: where the blade is; `off` 0 to 1: done with it. */
    window({ b, x = 0, y = 1.6, rest = 0, look = 0 }) {
      show('squeegee'); const s = b * SECOND, [px, py] = [x, y]; const rise = 0.85 * Math.max(0, py - 1.70) - 0.8 * Math.max(0, 1.30 - py); x = 0.12 * px - 0.10; y = py - rise; hero.group.position.set((px - x) * (1 - rest), rise * (1 - rest), 0.08); const blade = lerp([x, y, 0.54], [-0.37, 0.93, 0.25], rest), high = smooth(1.35, 1.80, y), lie = unit(lerp(lerp([0, 0.35, 1], [0, 1, 0.45], high), [0, 0.10, 1], rest)); put(all.squeegee, blade, [1, 0, 0], lie);
      const along = unit(add(lie, cross([1, 0, 0], lie), 0.22)), grip = add(blade, along, -0.160);
      pose({ time: s }, { hips: [0.1 * x, 1.03, 0.05], spine: [0.02 + br(s), 0, 0], chest: [0.05, 0.25 * x, 0], neck: [0.02, 0.10 * x, 0], head: [-0.12 * (y - 1.5) + 0.03 + nod(b) * rest, 0.30 * x * (1 - rest), 0.03 + 0.07 * look], shoulders: { R: [0, 0, -0.25 * clamp(y - 1.4)] }, feet: stand(),
        L: HIP.L, R: held('R', grip, along, [0.9, 0.2, 0.0], [-1, -0.8, -0.1]), curl: { L: 0.15, R: [0.84, 0.6] }, face: { lids: 0.40, gaze: rest ? [0, 0] : [0.5 * x, 0.30 * (y - 1.55)], brow: look, smirk: 0.6 * look } });
    },
    /** One end of a sheet; whoever has the other end is as far away as he is. `near`: how close he has come. */
    fold({ b, near = 0, wall = 1.5 }) {
      show('sheet'); const s = b * SECOND, z = 0.50, y = mix(1.26, 1.36, near), half = mix(0.46, 0.40, near), step = wall - mix(1.62, 0.66, near); hero.group.position.set(0, 0, step);
      things.spread({ z, y, half }, { z: wall - step, y: mix(1.08, 1.02, near) + 0.2, half: half * 1.02 }, mix(0.13, 0.52, near), 0.012 * Math.sin(b * TAU / 2));
      const walk = near > 0 && near < 1 ? Math.sin(near * TAU * 1.5) : 0, H = (S, m) => held(S, [m * half, y, z + 0.005], [m * 0.35, 0.8, -0.35], [-m * 0.4, 0, 1], [m, -0.8, -0.2]);
      pose({ time: s, gust: 0.1 }, { hips: [0, 1.03, 0], tilt: [0.02, 0, 0], spine: [0.02 + br(s), 0, 0], chest: [0.06, 0, 0], neck: [0.06, 0, 0], head: [0.10 + nod(b), 0, 0.04], feet: stand(0.12, 0.17 * walk), L: H('L', 1), R: H('R', -1), curl: { L: [0.72, 0.6], R: [0.72, 0.6] }, face: { lids: 0.42 } });
    },
    /** The trash. `t`: beats since he let it go, without looking. */
    trash({ b, t = -4 }) {
      show('bag'); const s = b * SECOND, wind = swell(t, -1.1, 0.75, 0, 0.35), up = smooth(-0.36, 0.14, t), after = smooth(1.2, 2.6, t);
      const rest = [-0.36, 0.89, 0.05], back = [-0.38, 0.92, -0.20], high = [-0.42, 1.92, 0.24], hand = t < 0.10 ? lerp(lerp(rest, back, wind), high, up) : lerp(high, [-0.36, 0.90, 0.10], after), d = lerp([0, -1, 0.05], [-0.1, 0.9, 0.35], up * (1 - after)), swing = 0.05 * Math.sin(b * TAU / 4) * (t < -1 ? 1 : 0);
      if (t < 0) { const y = unit(lerp([swing, 1, 0], [0.25, -0.3, -0.92], up)); put(all.bag, sub(add(hand, d.map((q) => q * 0.05)), y.map((q) => q * 0.31)), [1, 0, 0], y); } else { const g = t * SECOND, p = add(high, [-0.45 * g, 0, 0]), far = 11 * g + 26 * g * g; all.bag.position.set(p[0] - 0.05 * far, p[1] + 0.2 + far * 0.96, p[2] - 0.10 * far); all.bag.rotation.set(g * 5, 0, g * 3); }
      const fist = up * (1 - after);
      pose({ time: s, gust: 0.55 * swell(t, -0.1, 0.25, 0.4, 2.4) }, { hips: [0, 1.03, 0], tilt: [0, 0.06 * wind - 0.08 * fist, 0], spine: [0.02 + br(s), 0.08 * wind - 0.12 * fist, 0], chest: [0.05 - 0.05 * fist, 0.14 * wind - 0.16 * fist, 0.04 * fist], neck: [0.03, 0, 0], head: [0.04 + nod(b), 0.22 - 0.05 * wind, 0.05], shoulders: { R: [0, 0, -0.26 * fist] }, feet: stand(0.14, 0.03),
        L: HIP.L, R: held('R', hand, unit(lerp([0.1, 0.05, 1], [0.2, 0.3, -0.9], up * (1 - after))), lerp([1, 0, 0], [0.7, 0.5, 0.4], up * (1 - after)), [-1, 0, -0.6], { far: 0.09 }), curl: { L: 0.15, R: t < 0 ? [0.92, 0.7] : [mix(-0.2, 0.15, after), 0] }, face: { lids: 0.48, gaze: [0.10, 0] } });
    },
    /** That is that. On the couch, the cat beside him. `up`: his head comes round, `at` something. */
    rest({ b, heard = 0, sip = 0 }) {
      show('couch', 'mug'); const s = b * SECOND; all.couch.position.set(0, 0, 0); all.couch.rotation.set(0, 0, 0); things.cat.group.position.set(0.44, COUCH.seat + 0.01, 0.13); things.cat.group.rotation.set(0, -1.15, 0); things.cat.pose({ clip: 'sleep', time: s, t: 0 });
      const hips = [-0.36, COUCH.seat + 0.165, 0.12], mug = lerp([-0.62, COUCH.seat + 0.36, 0.40], [-0.40, 1.17, 0.26], sip); put(all.mug, sub(mug, [0, 0.05, 0]), [-0.7, 0, 0.7], [0, 1, 0]);
      pose({ time: s }, { hips, tilt: [-0.34, 0, 0], spine: [0.08 + br(s), 0, 0.02], chest: [0.10 + br(s), 0.03, 0.02], neck: [0.14, 0.12 * heard, 0], head: [0.14 - 0.10 * heard, -0.06 + 0.62 * heard, 0.10 - 0.05 * heard], feet: { L: { at: [-0.16, 0.072, 0.68], down: [0, -1, 0], across: [1, 0, -0.35], knee: [0.35, 1, 0.4] }, R: { at: [-0.56, 0.080, 0.78], down: [0, -0.96, 0.24], across: [1, 0, 0.3], knee: [-0.25, 1, 0.3] } },
        L: laid('L', [0.24, 0.83, -0.13], [1, -0.05, 0.25], [0, -1, 0.1], [0.3, -0.4, -1], { off: 0.03 }), R: held('R', mug, [0, 1, 0], lerp([0.7, 0, 0.55], [1, 0, -0.25], sip), lerp([-1, -0.5, -0.4], [-1, -0.35, 0.15], sip), { off: 0.052, keep: 1 + 5 * sip }), curl: { L: [0.05, 0], R: [0.62, 0.45] }, face: { lids: mix(0.72, 0.18, heard), gaze: [0.35 * heard, 0], brow: 0.5 * heard } });
    },
  };

  const BARE = new Set(['iron', 'wash']); let caped = true;
  const settle = () => scene.updateMatrixWorld(true);
  /** A point of his bones' own space, in the world. */
  const out = (p) => { v.set(...p).applyMatrix4(body.matrixWorld); return [v.x, v.y, v.z]; };
  return {
    scene, hero, things,
    play(state) {
      const on = !BARE.has(state.act); if (on !== caped) { caped = on; hero.setCape(on); }
      hero.group.position.set(0, 0, 0); hero.group.rotation.set(0, 0, 0); house.position.set(0, 0, 0); house.rotation.set(0, 0, 0);
      ACTS[state.act]({ ...state, b: Math.floor(state.b * SECOND * 12 + 1e-4) / 12 / SECOND }); settle();
    },
    /** Where a bone is, or a thing. */
    wrist, where: (bone, d = [0, 0, 0]) => out(k.point(bone, add(pivot(bone), d))), at: (thing) => { v.set(0, 0, 0).applyMatrix4(all[thing].matrixWorld); return [v.x, v.y, v.z]; },
  };
}
