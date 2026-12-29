/**
 * Puts the engine's athlete in a posture, and carries him from one to the next.
 *
 * A posture is plain data, in meters and degrees. The floor is y = 0; he faces +z and his left is +x:
 *
 *     { hips: [x, y, z],                    // where his pelvis is
 *       tilt: [pitch, yaw, roll, spin],     // how it is turned: pitch 90 is face down, -90 on his back; spin is about his own length
 *       spine: [bend, twist, side],         // his back, over the pelvis: + bends forward, turns to his left, leans to his right
 *       head: [nod, turn, tip, poke],       // poke + slides the chin forward, - tucks it in
 *       shrug: [up, forward],               // both shoulders
 *       footL: { ball: [x, y, z] or ankle: [x, y, z], pitch, yaw, knee },   // where the ball of the foot stands; pitch + lifts the heel
 *       handL: { at: [x, y, z], on, run, face, elbow, grip } }              // the palm; the way the fingers run and the palm faces
 *
 * `legs` and `arms` say it for the left and, mirrored, for the right. A hand's `on` is a bone it goes with: `at`, `run` and `face` are then as
 * they would be on him standing at rest. Hands and feet are put exactly where they are asked for, whatever the rest of him does, so what is
 * planted stays planted.
 */
import { about, between, createLimbs, euler, frame, square, times, turn } from 'madness-engine/people/athlete/limbs';

const DEG = Math.PI / 180, SIDES = [['L', 1], ['R', -1]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];

/** Standing at ease. */
export const EASE = { hips: [0, 1.066, 0.006], tilt: [0, 0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0], legs: { ball: [0.135, 0, 0.175], pitch: 0, yaw: 8 }, arms: { at: [0.32, 0.9, 0.07], run: [-0.05, -1, 0.15], face: [-1, 0, 0], elbow: [0.5, 0, -1], grip: 0.3 } };

const flipped = (v) => [-v[0], v[1], v[2]];
const flipFoot = ({ ball, ankle, yaw = 0, knee, ...more }) => ({ ...more, yaw: -yaw, ...(ball && { ball: flipped(ball) }), ...(ankle && { ankle: flipped(ankle) }), ...(knee && { knee: flipped(knee) }) });
export const flipHand = ({ at, run, face, elbow, on, ...more }) => ({ ...more, at: flipped(at), run: flipped(run), face: flipped(face), ...(elbow && { elbow: flipped(elbow) }), ...(on && { on: on.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')) }) });
/** A whole posture from what is said of it, over `from`. */
export function posture(said, from = EASE) {
  const { legs = from.legs, arms = from.arms, footL, footR, handL, handR, ...body } = said, own = from.footL ?? legs, held = from.handL ?? arms;
  const L = said.legs ? { ...EASE.legs, ...legs } : own, R = said.legs ? flipFoot({ ...EASE.legs, ...legs }) : from.footR ?? flipFoot(legs), l = said.arms ? { ...plain(EASE.arms), ...arms } : held, r = said.arms ? flipHand({ ...plain(EASE.arms), ...arms }) : from.handR ?? flipHand(arms);
  const all = { hips: from.hips, tilt: from.tilt, spine: from.spine, head: from.head, shrug: from.shrug, ...body };
  return { hips: all.hips, tilt: [0, 1, 2, 3].map((i) => all.tilt[i] ?? 0), spine: [0, 1, 2].map((i) => all.spine[i] ?? 0), head: [0, 1, 2, 3].map((i) => all.head[i] ?? 0), shrug: all.shrug ?? [0, 0], footL: { ...L, ...swap(L, footL) }, footR: { ...R, ...swap(R, footR) }, handL: { ...(handL ? plain(l) : l), ...handL }, handR: { ...(handR ? plain(r) : r), ...handR } };
}
/** (What a new place for a hand does away with: what it was on, and where its elbow was.) */
function plain({ on: _, elbow: __, ...hand }) { return hand; }
const swap = (was, foot) => (foot?.ankle && was.ball ? { ball: undefined, ...foot } : foot?.ball && was.ankle ? { ankle: undefined, ...foot } : foot);
/** The same the other way round, left for right. */
export const mirrored = ({ hips, tilt: [p, y, r, s], spine: [b, t, d], head: [n, u, i, o], shrug, footL, footR, handL, handR }) => ({ hips: flipped(hips), tilt: [p, -y, -r, -s], spine: [b, -t, -d], head: [n, -u, -i, o], shrug, footL: flipFoot(footR), footR: flipFoot(footL), handL: flipHand(handR), handR: flipHand(handL) });

/** `u` of the way between two postures, but for what is said of it. */
export const midway = (a, b, said, u = 0.5) => { const half = (p, q) => (Array.isArray(p) && Array.isArray(q) ? p.map((v, i) => v + (q[i] - v) * u) : typeof p === 'number' && typeof q === 'number' ? p + (q - p) * u : p && q && typeof p === 'object' && typeof q === 'object' ? Object.fromEntries(Object.keys(p).map((k) => [k, half(p[k], q[k])])) : p ?? q); return { ...half(a, b), ...said }; };

/** Weights of the four keys about `t` (0 to 1, going round) that carry a value through them, slowing only where it turns back. */
export function between4(keys, t, round = true) {
  const n = keys.length; if (n === 1) return { at: [0, 0, 0, 0], u: 0, h: [1, 1, 1] };
  let i = n - 1; while (i > 0 && keys[i][0] > t) i--;
  if (!round) i = Math.min(i, n - 2);
  const at = (j) => (round ? keys[((j % n) + n) % n][0] + Math.floor(j / n) : keys[clamp(j, 0, n - 1)][0]), who = (j) => (round ? ((j % n) + n) % n : clamp(j, 0, n - 1));
  const h = [at(i) - at(i - 1), at(i + 1) - at(i), at(i + 2) - at(i + 1)];
  return { at: [who(i - 1), i, who(i + 1), who(i + 2)], u: clamp((t - at(i)) / (h[1] || 1)), h };
}
/** The value at `u` between `b` and `c`, the ones before and after being `a` and `d`. */
export function flow(a, b, c, d, u, h) {
  if (!h) return b + (c - b) * u;
  const s0 = h[0] ? (b - a) / h[0] : 0, s1 = h[1] ? (c - b) / h[1] : 0, s2 = h[2] ? (d - c) / h[2] : 0, tie = (p, q, hp, hq) => { if (p * q <= 0) return 0; const w1 = 2 * hq + hp, w2 = hq + 2 * hp; return (w1 + w2) / (w1 / p + w2 / q); };
  const m0 = tie(s0, s1, h[0], h[1]) * h[1], m1 = tie(s1, s2, h[1], h[2]) * h[1], u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * b + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * c + (u3 - u2) * m1;
}

/** A turning as four numbers, and back, so that a hand goes from one way round to another by the shortest way and at an even pace. */
const quat = (m) => {
  const [[a, b, c], [d, e, f], [g, h, i]] = m, t = a + e + i; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(f - h) / s, (g - c) / s, (b - d) / s, s / 4]; } else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [s / 4, (b + d) / s, (c + g) / s, (f - h) / s]; } else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(b + d) / s, s / 4, (f + h) / s, (g - c) / s]; } else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(c + g) / s, (f + h) / s, s / 4, (b - d) / s]; }
  return q;
};
const unquat = ([x, y, z, w]) => [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]];
const near4 = (list) => list.reduce((out, q) => [...out, out.length && out.at(-1).reduce((s, v, i) => s + v * q[i], 0) < 0 ? q.map((v) => -v) : q], []);
/** How long a limb of `most` is drawn when what it reaches for is `far` off: it slows as it straightens, and never quite locks. */
const soft = (far, most) => { const from = most * 0.972, give = most * 0.028; return far < from ? far : from + give * (1 - Math.exp(-(far - from) / give)); };

const BODY = ['hips', 'spine', 'chest', 'neck', 'head'], LEGS = ['thigh', 'shin', 'foot'].flatMap((n) => [`${n}L`, `${n}R`]); const all_ = [...BODY, ...LEGS];
/** `flesh` gives createFlesh's: with it a way is looked for to keep every hand and forearm out of the rest of him and the floor, whatever a posture asks for. `player` is createTrainer's. `take(keys, t)` puts him `t` (0 to 1) of the way round `keys`, [[t, posture], ...]. */
export function createPoser(player, flesh = null) {
  const k = player.skeleton, limbs = createLimbs(k), { id, pivot, hands, through, worldTurn, setTurn, fist } = limbs, floor = -player.group.children[0].position.y / player.group.children[0].scale.y, rise = (p) => [p[0], p[1] + floor, p[2]];
  const heel = sub(pivot('footL'), [pivot('toesL')[0], floor, pivot('toesL')[2]]); // From the ground under the ball of the foot to the ankle.
  const PALM = Object.fromEntries([1, -1].map((m) => { const S = m > 0 ? 'L' : 'R', w = pivot(`hand${S}`), c = pivot(`middle1${S}`); return [m, sub(add(add(w, sub(c, w), 0.6), hands[m].palm, 0.03), w)]; }));
  const missed = []; let keep = null, burden = null;
  let TOUCH = null, LYING = null; const ready = (flesh) => { if (TOUCH) return; TOUCH = Object.fromEntries(['L', 'R'].map((S) => [S, { hand: flesh.points(`hand${S}`, 70), fore: flesh.points(`fore${S}`, 26), arm: flesh.points(`arm${S}`, 18), all: [...BODY, ...LEGS], more: [`arm${S === 'L' ? 'R' : 'L'}`, `fore${S === 'L' ? 'R' : 'L'}`], few: ['hips', 'head', ...LEGS] }]));
  LYING = { body: ['hips', 'spine', 'chest'].flatMap((n) => flesh.points(n, 40)), ...Object.fromEntries(['thighL', 'thighR', 'shinL', 'shinR'].map((n) => [n, flesh.points(n, 36)])) }; };
  /** The way out for whatever of `points` is in `parts` of him (or the floor), as far as the deepest of them; null if none is. */
  function clear(points, parts, slack, ground) {
    const lo = [0, 0, 0], hi = [0, 0, 0]; let any = false;
    for (const q of points) { const push = (v, d) => { any = true; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], v[i] * d); hi[i] = Math.max(hi[i], v[i] * d); } }; if (ground && q[1] < floor) push(Y, floor - q[1]); for (const part of parts) { const g = flesh().deep(part, q); if (g && g.d > slack) push(g.out, g.d - slack); } }
    return any ? lo.map((v, i) => v + hi[i]) : null;
  }

  /** Bends a limb of two bones so that the end of it is at `to`, its middle toward `pole`; `end` is how the third is turned, and `m` that it is that arm. */
  function limb(names, to, pole, end, rest, m = 0) {
    const [a, b, c] = names.map(id), [A, B, C] = [a, b, c].map((i) => k.pivots[i]), from = through(k.parents[a], A), l1 = len(sub(B, A)), l2 = len(sub(C, B)), way = sub(to, from), far = len(way), d = Math.max(Math.abs(l1 - l2) + 0.02, soft(far, l1 + l2)), u = unit(way);
    if (keep) missed.push([names[2], far - d]);
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), side = square(pole, u), joint = add(add(from, u, x), side, h), tip = add(from, u, d), low = unit(sub(tip, joint));
    // (The front of each bone, which is not the way the joint points once it is well bent.)
    const front = add(side.map((v) => v * x), u, -h), under = add(side.map((v) => v * (d - x)), u, h);
    setTurn(a, between(frame(sub(B, A), rest), frame(sub(joint, from), front)));
    let R = between(frame(sub(C, B), rest), frame(low, under));
    if (m) {
      // The forearm takes most of the hand's turning over, as its two bones do.
      const D = times(end, [0, 1, 2].map((i) => R.map((axis) => axis[i]))), run = turn(D, low), hinge = cross(low, run), bend = Math.atan2(len(hinge), dot(low, run)), un = times(about(bend > 1e-6 ? unit(hinge) : low, -bend), D), mark = square(under, low), over = Math.atan2(dot(cross(mark, turn(un, mark)), low), dot(mark, turn(un, mark)));
      if (keep) missed.push([`${names[2]} bent`, bend / DEG], [`${names[2]} over`, over / DEG]);
      R = times(about(low, clamp(over, -2, 2) * 0.62), R);
    }
    setTurn(b, R); setTurn(c, end);
  }

  /**
   * `fit` is what there is to put right in it: [up: him, his left leg, his right; then for each hand how far it is moved and how its elbow is swung].
   * With `solve` that is only where the search for it starts, and what is found is returned.
   */
  function put(at, u, h, of, fit = null, solve = !fit) {
    const mix = (read) => { const v = at.map(read); return v[0].map((_, i) => flow(v[0][i], v[1][i], v[2][i], v[3][i], u, h)); };
    const [up_, on_] = mix((p) => of(p).shrug).map((v) => v * DEG), [hx, , hz] = mix((p) => of(p).hips), T = mix((p) => of(p).tilt).map((v) => v * DEG), S = mix((p) => of(p).spine).map((v) => v * DEG), N = mix((p) => of(p).head).map((v) => v * DEG);
    for (const n of k.names) if (!/lip|eye|lid|brow|jaw|tongue|Mantle/.test(n)) { const p = k.bone(n); p.rot.fill(0); p.move.fill(0); }
    const H = times(times(times(about(Y, T[1]), about(X, T[0])), about(Z, T[2])), about(Y, T[3])), ahead = H[2], feet = {}, up = { body: fit?.[0] ?? 0, L: fit?.[1] ?? 0, R: fit?.[2] ?? 0 }, search = solve ? flesh?.() : null; if (search) ready(search);
    let hy = mix((p) => of(p).hips)[1];
    function lay() {
      for (const n of ['hips', 'spine', 'chest', 'neck', 'head']) k.bone(n).rot.fill(0);
      k.bone('hips').move.splice(0, 3, ...sub(rise([hx, hy + up.body, hz]), pivot('hips'))); k.compute(); setTurn(id('hips'), H);
      for (const [n, w] of [['spine', 0.55], ['chest', 0.45]]) k.bone(n).rot.splice(0, 3, ...euler(times(times(about(Y, S[1] * w), about(X, S[0] * w)), about(Z, S[2] * w))));
      for (const [n, w, o] of [['neck', 0.45, 1], ['head', 0.55, -1]]) k.bone(n).rot.splice(0, 3, ...euler(times(times(about(Y, N[1] * w), about(X, N[0] * w + N[3] * o)), about(Z, N[2] * w))));
      k.compute();
      for (const [side, m] of SIDES) {
        const foot = (p) => of(p)[`foot${side}`], [pitch, yaw] = mix((p) => [foot(p).pitch ?? 0, foot(p).yaw ?? 0]).map((v) => v * DEG), R = times(about(Y, yaw), about(X, pitch));
        const ankle = add(mix((p) => { const f = foot(p); if (f.ankle) return f.ankle; const q = times(about(Y, (f.yaw ?? 0) * DEG), about(X, (f.pitch ?? 0) * DEG)); return add(add(f.ball, Y, 0.036 * smooth(35, 76, f.pitch ?? 0)), turn(q, [m * heel[0], heel[1], heel[2]])); }), Y, up[side]);
        // (Out over the foot, and up if he is sitting or lying: wherever a knee goes unless it is told otherwise.)
        const ease = add(add(ahead, R[2], 0.5), Y, 0.5), knee = mix((p) => foot(p).knee ?? ease); for (const n of ['thigh', 'shin', 'foot', 'toes']) k.bone(n + side).rot.fill(0); k.compute();
        feet[side] = rise(ankle); limb([`thigh${side}`, `shin${side}`, `foot${side}`], feet[side], knee, R, Z);
        k.bone(`toes${side}`).rot[0] = -clamp(pitch, 0, 78 * DEG) * (1 - smooth(82 * DEG, 100 * DEG, pitch)) * (1 - smooth(0.03, 0.1, ankle[1] - turn(R, [m * heel[0], heel[1], heel[2]])[1]));
        k.compute();
      }
    }
    const told = keep; keep = null; lay();
    // He sinks by as much as a leg he stands on is kept from straightening, so that the foot stays down.
    const sink = SIDES.reduce((most, [side]) => { const [a, b, c] = ['thigh', 'shin', 'foot'].map((n) => id(n + side)), P = k.pivots, at = through(k.parents[a], P[a]), to = feet[side], far = len(sub(to, at)), down = (at[1] - to[1]) / far; return down < 0.5 ? most : Math.max(most, (far - soft(far, len(sub(P[b], P[a])) + len(sub(P[c], P[b])))) / down * smooth(0.5, 0.8, down) * smooth(0.22, 0.13, to[1] - floor)); }, 0);
    if (sink > 3e-4) { hy -= sink; lay(); }
    // Where he would lie in the floor he is lifted clear of it: his body, or the leg that is.
    if (search) for (let n = 0; n < 10; n++) {
      const under = (list, by = floor) => list.reduce((d, p) => { const o = 12 * p.bone, M = k.matrices; return Math.max(d, by - (M[o + 4] * p.rest[0] + M[o + 5] * p.rest[1] + M[o + 6] * p.rest[2] + M[o + 7])); }, 0), legs = SIDES.map(([side]) => [side, under(LYING[`thigh${side}`]), under(LYING[`shin${side}`])]);
      const body = Math.max(under(LYING.body), ...legs.map(([, thigh]) => thigh * 0.8)); if (Math.max(body, ...legs.flat().filter((q) => typeof q === 'number')) < 0.004) break; up.body += body; for (const [side, thigh, shin] of legs) up[side] += Math.max(shin, thigh * 0.6); lay();
    }
    keep = told; if (keep) lay();
    const chest = worldTurn(id('chest')), arms = SIDES.map(([side, m]) => {
      const hand = (p) => of(p)[`hand${side}`], placed = (p) => { const { at, on, run, face } = hand(p); if (!on) return [...rise(at), ...run, ...face]; const b = id(on), B = worldTurn(b); return [...through(b, rise(at)), ...turn(B, run), ...turn(B, face)]; }, four = at.map(placed), Q = near4(four.map((q) => quat(between(hands[m].frame, frame(q.slice(3, 6), q.slice(6, 9))))));
      const along = (list) => list[0].map((_, i) => flow(list[0][i], list[1][i], list[2][i], list[3][i], u, h)), v = along(four), end = unquat(unit(along(Q)));
      const o = m > 0 ? 3 : 9, off = fit ? fit.slice(o, o + 3) : [0, 0, 0], wrist = sub(v.slice(0, 3), turn(end, PALM[m])), pole = unit(mix((p) => hand(p).elbow ?? turn(chest, [m * 0.6, -0.7, -0.8])));
      return { side, m, end, from: { wrist, pole }, wrist: add(wrist, off), pole: fit ? unit(add(pole, fit.slice(o + 3, o + 6))) : pole, grip: clamp(mix((p) => [hand(p).grip ?? 0.12])[0], -0.3, 1) };
    });
    function reach({ side, m, end, wrist, pole, grip }) {
      // The shoulder goes up with an arm that is raised, and forward with one that reaches.
      const names = [`arm${side}`, `fore${side}`, `hand${side}`], blade = k.bone(`clavicle${side}`).rot; blade.fill(0); for (const n of names) k.bone(n).rot.fill(0); k.compute();
      const way = unit(sub(wrist, through(id('chest'), pivot(names[0])))), [, up, on] = chest.map((axis) => dot(axis, way)); blade[2] = m * (0.42 * smooth(-0.1, 1, up) + up_); blade[1] = -m * (0.26 * on + on_); k.compute();
      limb(names, wrist, pole, end, [0, 0, -1], m); fist(m, grip); k.compute();
    }
    const check = keep; keep = null; for (const a of arms) reach(a);
    // Whatever came to be inside him is taken out again, by the hand or, for the elbow, by swinging it.
    if (search) for (let n = 0; n < (fit ? 16 : 7); n++) {
      const swing = fit ? 2.5 : 7;
      const load = burden?.(), moves = arms.map(({ side }) => {
        const { hand, fore, arm, all, few, more } = TOUCH[side], others = load?.both ? all : [...all, ...more], at = (list) => list.map((p) => through(p.bone, p.rest)), carried = load?.[side] ?? [], c = clear(carried, [...others, `arm${side}`], 0.002, true), h = clear(at(hand), others, 0.002, true);
        return { hand: c && h ? c.map((v, i) => (Math.abs(v) > Math.abs(h[i]) ? v : h[i])) : c ?? h, fore: clear(at(fore), others, 0.008, true), arm: clear(at(arm), few, 0.012, true) };
      }), both = load?.both && [0, 1, 2].map((i) => { const v = moves.map((q) => q.hand?.[i] ?? 0), w = clear(load.both, all_, 0.002, false)?.[i] ?? 0; return [...v, w].reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0); });
      let any = false; moves.forEach((q, i) => {
        const a = arms[i], push = both ?? q.hand; if (push && len(push) > 1e-3) { a.wrist = add(a.wrist, push); any = true; }
        if (q.fore) { a.pole = unit(add(a.pole, q.fore, swing)); a.wrist = both ? a.wrist : add(a.wrist, q.fore, 0.45); any = true; } if (q.arm) { a.pole = unit(add(a.pole, q.arm, swing)); any = true; }
      });
      if (!any) break; for (const a of arms) reach(a);
    }
    keep = check; if (keep) for (const a of arms) reach(a);
    return search ? [up.body, up.L, up.R, ...arms.flatMap((a) => [...sub(a.wrist, a.from.wrist), ...sub(a.pole, a.from.pole)])] : null;
  }
  return {
    floor,
    /** What he carries, for as long as it is set: () => { L, R: points of what is in each hand, or `both` of what is in the two }. */
    set burden(f) { burden = f; },
    /** Hand `S` at rest: the middle of its palm, the way its fingers run, the way it faces. */
    palm: (S) => { const m = S === 'L' ? 1 : -1; return { at: add(pivot(`hand${S}`), PALM[m]), run: hands[m].run, face: hands[m].palm }; },
    take(keys, t, fit, solve) { const { at, u, h } = between4(keys, t); return put(at, u, h, (i) => keys[i][1], fit, solve); },
    /** `t` of the way along a few postures, from the first to the last. */
    path(list, t, fit, solve) { const n = list.length - 1, { at, u, h } = between4(list.map((p, i) => [i / n, p]), Math.min(t, 1), false); return put(at, u, h, (i) => list[i], fit, solve); },
    /** `t` of the way in a straight line from one posture to another, or a little past it. */
    lean(a, b, t, fit, solve) { return put([0, 0, 1, 1], t, null, (i) => (i ? b : a), fit, solve); },
    /** How far short of what it was to reach each hand and foot fell the last time, and how its wrists were bent, for the tests. */
    check(run) { keep = true; missed.length = 0; run(); keep = null; return missed.slice(); },
  };
}
