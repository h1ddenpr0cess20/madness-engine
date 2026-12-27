/**
 * What he does, worked out from the list: every stomp has his sole down on its beat and every swing has his arm out on its own, so the way there
 * begins before it. `strike` and `sole` say where, for whoever wants to check.
 */
import { SECOND } from './score.js';
import { reach } from './limbs.js';
import { hash, mix } from './montage.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, t) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); }, lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
/** Where the right hand is when a swing lands, and where the ankles are when he stands: the left side is the same the other way about. */
export const STRIKE = [-0.565, 1.27, 0.20], ANKLE = Object.freeze([-0.19, 0.076, 0.02]);
const other = ([x, y, z]) => [-x, y, z], side = (S, p) => (S === 'R' ? p : other(p));
// Hands: where the wrist is, which way the fingers go, which way the back of it (his left) faces, and where the elbow points. All of the right one.
const HANG = { at: [-0.27, 0.84, 0.06], down: [-0.03, -0.98, 0.18], across: [0.97, -0.03, 0.18], elbow: [-0.5, 0, -1] };
const GUARD = { at: [-0.25, 1.09, 0.27], down: [0.35, 0.55, 0.75], across: [0.75, -0.6, 0.1], elbow: [-0.8, -1, -0.2] };
const WIND = { at: [0.13, 1.25, 0.31], down: [0.85, 0.15, 0.5], across: [0.45, -0.1, -0.88], elbow: [-0.8, -0.4, 0.6] };
const OUT = { at: STRIKE, down: [-0.88, 0.05, 0.42], across: [0.40, -0.1, 0.9], elbow: [-0.2, -1, -0.5] };
const PAST = { at: [-0.50, 1.02, -0.20], down: [-0.6, -0.7, -0.35], across: [0.6, -0.5, 0.6], elbow: [-0.3, -0.4, -1] };
const WIDE = { at: [-0.585, 1.36, 0.05], down: [-0.95, 0.12, 0.1], across: [0.1, -0.2, 0.97], elbow: [-0.2, -1, -0.4] };
const CROSS = { at: [0.10, 1.20, 0.25], down: [0.75, 0.62, 0.05], across: [0.25, -0.1, -0.96], elbow: [-1, -0.6, 0.2] };
const FLUNG = { at: [-0.55, 1.62, -0.06], down: [-0.75, 0.65, -0.1], across: [0.5, 0.5, 0.7], elbow: [-0.4, -1, -0.5] };
const blend = (a, b, t) => (t <= 0 ? a : t >= 1 ? b : { at: lerp(a.at, b.at, t), down: lerp(a.down, b.down, t), across: lerp(a.across, b.across, t), elbow: lerp(a.elbow, b.elbow, t) });
const fist = 'fist', rest = { fingers: [0.42, 0.48, 0.30], thumb: [0.14, 0.18, 0.12] }, claw = { fingers: [0.10, 0.62, 0.50], thumb: [0.05, 0.25, 0.2] }, splay = { fingers: [-0.22, -0.20, -0.10], spread: { index: 0.14, ring: -0.10, pinky: -0.22 }, thumb: [-0.10, -0.06, -0.04] };

/** How high a foot is `d` seconds from its stomp: up, held, and straight down, faster and faster. */
const lift = (d) => (d >= 0 || d < -0.40 ? 0 : d < -0.13 ? smooth(-0.40, -0.13, d) : 1 - ((d + 0.13) / 0.13) ** 2.4);
/** An arm `d` seconds from its swing. */
function swing(home, d) {
  if (d < -0.34 || d > 0.62) return home;
  if (d < -0.12) return blend(home, WIND, smooth(-0.34, -0.12, d));
  if (d < 0) { const u = ((d + 0.12) / 0.12) ** 1.7, p = blend(WIND, OUT, u); return { ...p, at: p.at.map((v, i) => v + (i === 2 ? 0.16 * Math.sin(Math.PI * u) : 0)) }; }
  return d < 0.14 ? blend(OUT, PAST, smooth(0, 0.14, d)) : blend(PAST, home, smooth(0.16, 0.62, d));
}

/** How he is held at `beat` of `score`. */
export function moveAt(score, beat) {
  const t = beat / SECOND, w = score.where(beat), near = score.between(beat - 1.6, beat + 1.4), sec = (e) => t - e.beat / SECOND, breath = Math.sin(t * 1.5);
  const into = w.at;
  // Which of him it is: how roused, how bound, how torn.
  const up = into >= 48 ? 1 : smooth(14.5, 16, into) * (1 - smooth(38, 40, into)), bound = smooth(39, 41, into) * (1 - smooth(46.2, 46.9, into)), gather = smooth(46.2, 47.0, into) * (1 - smooth(47.72, 48, into)), flung = into >= 47.72 && into < 52 ? smooth(47.72, 48, into) * (1 - smooth(48.9, 49.8, into)) : 0, gone = into >= 60 ? 1 : 0, roused = up * (1 - gone);
  const pull = score.feel('pull', beat, 0.16), kick = score.feel('kick', beat, 0.13), drag = near.concat(score.between(beat - 4, beat - 1.6)).filter((e) => e.kind === 'drag').reduce((v, e) => Math.max(v, smooth(e.beat, e.beat + 0.7, beat) * (1 - smooth(e.beat + e.long - 0.6, e.beat + e.long, beat))), 0);
  const p = { L: null, R: null, foot: {} }, rage = w.part === 'torn' || w.part === 'rage' ? 1 : 0.6; let twist = 0, dip = 0.055 * kick * roused, sway = 0;
  for (const S of ['L', 'R']) {
    const m = S === 'R' ? 1 : -1; let up_ = 0; for (const e of near) if (e.kind === 'kick' && e.foot === S) up_ = Math.max(up_, lift(sec(e)) * (0.7 + 0.3 * e.force));
    // (The other leg takes his weight.)
    sway += m * 0.07 * up_; const at = side(S, ANKLE), wide = 0.62 + 0.38 * roused;
    p.foot[S] = { at: [at[0] * wide + m * -0.01 * up_, at[1] + 0.27 * up_, at[2] + 0.17 * up_], across: S === 'R' ? [0.95, 0, 0.3] : [0.95, 0, -0.3], down: [0, -1, 0.10 * up_], knee: [-m * 0.28, 0, 1], up: up_ };
    let arm = blend(HANG, GUARD, roused); for (const e of near) if (e.kind === 'snare' && e.hand === S && e.force > 0.6) { const d = sec(e); arm = swing(arm, d); if (d > -0.34 && d < 0.62) twist += m * (d < 0 ? mix(0.42, -0.5, smooth(-0.14, 0, d)) * smooth(-0.34, -0.14, d) : -0.5 * (1 - smooth(0.1, 0.6, d))); }
    if (roused) { const bob = 0.03 * kick; arm = { ...arm, at: [arm.at[0], arm.at[1] - bob, arm.at[2]] }; }
    // Held out by the wrists, and shaken; then hauled in; then flung.
    const shake = (n) => 0.016 * pull * (hash(Math.floor(t * 30) + n) - 0.5) * 2, held = { ...WIDE, at: WIDE.at.map((v, i) => v + shake(i + (S === 'R' ? 0 : 5)) + (i === 0 ? -0.012 * pull : i === 1 ? m * 0.05 * Math.sin(t * 2.1) : 0)) };
    arm = blend(blend(blend(arm, held, bound), CROSS, gather), FLUNG, flung);
    p[S] = S === 'R' ? arm : { at: other(arm.at), down: other(arm.down), across: [arm.across[0], -arm.across[1], -arm.across[2]], elbow: other(arm.elbow) };
  }
  const nod = score.feel('kick', beat - 0.06, 0.16) * roused + 0.35 * score.feel('hat', beat, 0.15) * (w.part === 'alone' ? 1 : 0), slump = (1 - roused) * (1 - bound), hunch = 0.16 * roused * rage + 0.3 * gather - 0.30 * flung;
  Object.assign(p, {
    hips: [sway * 0.8, 0.925 - 0.035 * roused - dip - 0.05 * bound - 0.07 * gather + 0.012 * flung, -0.02 - 0.03 * hunch], tilt: [0.05 * roused + 0.02, 0.35 * twist, -0.3 * sway],
    spine: [0.13 * slump + 0.7 * hunch + 0.010 * breath, 0.3 * twist, 0.04 * bound * Math.sin(t * 2.1)], chest: [0.20 * slump + 0.8 * hunch + 0.014 * breath - 0.10 * bound, 0.45 * twist, 0.4 * sway],
    neck: [0.14 * slump + 0.22 * nod + 0.10 * hunch + 0.12 * bound, -0.35 * twist, 0], head: [0.12 * slump + 0.44 * nod - 0.10 * roused * (1 - nod) + 0.22 * bound - 0.30 * flung + 0.25 * gather, -0.45 * twist + 0.05 * Math.sin(t * 0.7), 0.05 - 0.16 * bound * Math.sin(t * 2.1)],
  });
  const shape = (S) => (flung > 0.2 ? splay : gather > 0.3 || bound > 0.3 ? fist : roused > 0.5 ? (near.some((e) => e.kind === 'snare' && e.hand === S && Math.abs(sec(e)) < 0.22) ? claw : fist) : rest);
  return {
    ...p, hands: { L: shape('L'), R: shape('R') }, drag, twist, bound, flung, gather, roused,
    // (He has it in his lips until he screams, and lights another when it is over.)
    smoking: into < 47.8 || into >= 60, speak: Math.max(flung, w.part === 'torn' && into < 52 ? 0.4 : 0), blink: Math.max(0.12 * slump, 0.75 * gather, clamp(1 - Math.abs(((t + 1.3) % 3.7) - 1.85) / 0.08) * (1 - flung)), focus: Math.max(roused, bound),
  };
}

/** Puts skeleton `k` in it. */
export function hold(k, p) {
  k.reset(); const at = k.pivots[k.index.get('hips')]; k.bone('hips').move = p.hips.map((v, i) => v - at[i]);
  for (const [n, r] of [['hips', p.tilt], ['spine', p.spine], ['chest', p.chest], ['neck', p.neck], ['head', p.head]]) k.bone(n).rot = [...r];
  for (const S of ['L', 'R']) { const f = p.foot[S], a = p[S]; reach(k, 'leg', S, f.at, f.knee, { down: f.down, across: f.across }); reach(k, 'arm', S, a.at, a.elbow, { down: a.down, across: a.across }); }
  k.compute();
}
