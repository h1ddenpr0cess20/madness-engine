/**
 * Angst, and everything he does all night: which is sit. Each act is a function of the time alone, in seconds, to how he is held; he is drawn anew
 * twelve times a second, as on film, and stays where he is between.
 */
import * as GFX from 'madness-engine/gfx';
import { createShonen } from 'madness-engine/people/shonen.js';
import * as ANGST from 'madness-engine/people/shonen/angst_male.js';
import { curlFingers, SHONEN_HANDS } from 'madness-engine/people/shonen/hands.js';
import { createGrasp, solid } from './grasp.js';
import { reach } from './limbs.js';
import { hash, mix } from './montage.js';
import { BALL, BED, DESK, FRIDGE, keys, LIGHTER, REMOTE } from './room.js';

export const DRAWN = 12;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, t) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** Up over `up` seconds from `at`, there for `hold`, and back over `down`. */
export const swell = (t, at, up, hold, down) => smooth(at, at + up, t) * (1 - smooth(at + up + hold, at + up + hold + down, t));

// Hands, as SHONEN_HANDS has them.
const rest = { fingers: [0.30, 0.36, 0.22], thumb: [0.10, 0.12, 0.08] }, loose = { fingers: [0.16, 0.22, 0.14], thumb: [0.06, 0.08, 0.05] }, flat = { fingers: [0.03, 0.03, 0.02], thumb: [0, 0, 0] }, open = { fingers: [-0.05, -0.05, 0], thumb: [-0.05, 0, 0] }, fist = { fingers: [1.30, 1.40, 0.95], thumb: [0.60, 0.80, 0.60] };
const typing = (S, tap = null) => ({ fingers: [0.42, 0.55, 0.30], each: tap ? { [tap[0]]: [0.42 + 0.24 * tap[1], 0.55 + 0.05 * tap[1], 0.28] } : {}, thumb: [0.10, 0.14, 0.10] });

/**
 * How he is held: { hips (where), tilt, spine, chest, neck, head (turns), L, R (his hands: { at (the wrist), down (which way the fingers go), across (the way the back of the
 * left, the palm of the right faces), elbow }), foot (his feet: { L, R }: { at (the ankle), down, across, knee }), hands: { L, R } }. A hand or a foot with an `on` is on something
 * that high, whatever its `at` says: its own lowest point is, as it is turned (and as the hand is `shape`d).
 */
function hold(k, p) {
  k.reset();
  const at = k.pivots[k.index.get('hips')], b = (n) => k.bone(n); b('hips').move = p.hips.map((v, i) => v - at[i]);
  for (const [n, r] of [['hips', p.tilt], ['spine', p.spine], ['chest', p.chest], ['neck', p.neck], ['head', p.head], ['clavicleL', p.shoulders?.L], ['clavicleR', p.shoulders?.R]]) if (r) b(n).rot = [...r];
  for (const S of ['L', 'R']) { const q = stood(p.foot[S], `foot${S}`), a = stood(p[S], `hand${S}`); reach(k, 'leg', S, q.at, q.knee, { down: q.down ?? [0, -1, 0], across: q.across ?? [1, 0, 0] }); if (q.toes) b(`toes${S}`).rot = [q.toes, 0, 0]; if (a) reach(k, 'arm', S, a.at, a.elbow, { down: a.down, across: a.across }); }
  k.compute();
}

/** Fingertips and soles, as far from the wrist or the ankle as they are at rest: { footL, footR, handL, handR }, set when he is made. handX(shape) gives them as that shape has them. */
let tips = null;
const found = new Map();
/** `q` with its height worked out from what it is on. */
function stood(q, end) {
  if (q?.on === undefined) return q;
  const id = [end, ...(q.down ?? []), ...(q.across ?? []), q.toes, JSON.stringify(q.shape)].map((v) => (typeof v === 'number' ? v.toFixed(3) : v)).join();
  if (!found.has(id)) { const y = unit(q.down ?? [0, -1, 0]).map((v) => -v), x = q.across ?? [1, 0, 0], u = unit(add(x, y, -x.reduce((n, v, i) => n + v * y[i], 0))), up = [u[1], y[1], cross(u, y)[1]]; let low = 9; for (const p of tips[end](q)) low = Math.min(low, p[0] * up[0] + p[1] * up[1] + p[2] * up[2]); if (found.size > 4000) found.clear(); found.set(id, low); }
  return { ...q, at: [q.at[0], q.on - found.get(id), q.at[2]] };
}

const breath = (t) => Math.sin(t * 1.35);
/** The way to his lips and back: 0 is `a`, 1 is a drag on it. */
const FACE = { lips: [-0.012, -0.006, 0.106], down: [0.98, 0.20, -0.06], across: [-0.11, 0.25, -0.96], elbow: [-0.9, -1, 0.15] };
/** His fingers as they are then: bent back a little, out of his face. */
const SMOKE = { ...SHONEN_HANDS.smoke }, DRAG = { ...SMOKE, fingers: [-0.20, 0.04, 0.03], thumb: [0, 0, 0], each: { index: [-0.10, 0.10, 0.06], middle: [-0.08, 0.12, 0.08] } };
const smoking = (t) => ({ ...SMOKE, fingers: lerp(SMOKE.fingers, DRAG.fingers, t), thumb: lerp(SMOKE.thumb, DRAG.thumb, t), each: { index: lerp(SMOKE.each.index, DRAG.each.index, t), middle: lerp(SMOKE.each.middle, DRAG.each.middle, t) } });

export const ACTS = {
  /** On the couch, in front of whatever is on. `click`: how pressed the button is; `drag`: 0 to 1, the cigarette up at his lips; `sink`: how far gone he is. */
  tv: ({ s, click = 0, drag = 0, sink = 0, nod = 0 }, k) => {
    const y = 0.530 - 0.014 * sink, br = breath(s), lean = -0.60 - 0.06 * sink;
    const body = { hips: [0.02, y, 0.115], tilt: [lean, 0.05, 0.02], spine: [0.22 + 0.012 * br, 0, 0.02], chest: [0.26 + 0.014 * br, -0.02, 0.02], neck: [0.20 + 0.10 * nod, 0.02, 0.05], head: [0.02 + 0.16 * nod, -0.04, 0.13],
      foot: { L: { at: [0.30, 0.077, 0.70], on: 0, down: [0.05, -1, -0.05], across: [0.94, 0.05, -0.34], knee: [0.45, 1, 0.3] }, R: { at: [-0.19, 0.070, 0.88], on: 0, down: [0, -0.92, 0.38], across: [0.92, 0, 0.38], knee: [-0.3, 1, 0.1] } },
      L: { at: [0.262, 0.690, 0.315], down: [-0.78, 0.02, 0.62], across: [0.16, -0.97, 0.18], elbow: [1, -0.3, -0.7] }, shoulders: { L: [0, 0, 0.05], R: [0, 0, -0.08] } };
    const away = { at: [-0.63, 0.745, 0.20], down: [-0.42, -0.30, 0.86], across: [0.15, -1, -0.1], elbow: [-0.6, -0.5, -0.8] };
    hold(k, { ...body, R: away });
    if (drag > 0) { const to = toLips(k); hold(k, { ...body, R: { at: lerp(away.at, to.at, drag).map((v, i) => v + (i === 2 ? 0.10 * Math.sin(Math.PI * drag) : 0)), down: unit(lerp(away.down, to.down, drag)), across: unit(lerp(away.across, to.across, drag)), elbow: lerp(away.elbow, to.elbow, drag) } }); }
    return { set: 'couch', cig: 'R', hands: { L: { ...grips.remote.shape, thumb: grips.remote.shape.thumb.map((v) => v - 0.16 * (1 - click)) }, R: smoking(drag) }, carry: { remote: ['L', grips.remote.at, grips.remote.axes] }, gaze: [0.04 + 0.05 * Math.sin(s * 0.7), -0.10] };
  },
  /** On the floor with his back against the couch, one knee up, the cigarette hanging off it. */
  floor: ({ s, drag = 0, flick = 0, nod = 0 }, k) => {
    const br = breath(s);
    const body = { hips: [0, 0.191, 0.640], tilt: [-0.30, 0, 0], spine: [0.16 + 0.012 * br, 0, 0], chest: [0.24 + 0.014 * br, 0.03, 0], neck: [0.16 + 0.12 * nod, 0.10, 0.03], head: [0.06 + 0.18 * nod, 0.10, 0.08],
      foot: { L: { at: [0.36, 0.105, 1.18], on: 0, down: [0.42, -0.9, 0.05], across: [0.75, 0.45, -0.35], knee: [0.9, 1, 0] }, R: { at: [-0.13, 0.060, 1.02], on: 0, across: [0.97, 0, 0.2], knee: [-0.12, 1, 0.1] } },
      L: { at: [0.31, 0.030, 0.62], on: 0, shape: flat, down: [0.35, -0.12, 0.9], across: [0.05, 1, 0.1], elbow: [0.6, 0.2, -1] } };
    const away = { at: [-0.205, 0.545 + 0.010 * flick, 1.06], down: [0.05, -0.62 + 0.18 * flick, 0.80], across: [0.55, -0.70, -0.45], elbow: [-0.7, -0.6, -0.2] };
    hold(k, { ...body, R: away });
    if (drag > 0) { const to = toLips(k); hold(k, { ...body, R: { at: lerp(away.at, to.at, drag), down: unit(lerp(away.down, to.down, drag)), across: unit(lerp(away.across, to.across, drag)), elbow: lerp(away.elbow, to.elbow, drag) } }); }
    return { set: 'couch', cig: 'R', folded: true, hands: { L: flat, R: smoking(drag) }, gaze: [0, -0.05] };
  },
  /** At the computer. `tap`: { key, down (0 to 1) }, a key of room.js's and how pressed it is; `away`: his hand off the keys, holding his head up. */
  desk: ({ s, tap = null, slump = 0 }, k) => {
    const br = breath(s), where = tap && KEYS[tap.key], S = where && where.x < 0.045 ? 'R' : 'L', down = tap?.down ?? 0, y = DESK.top, wrist = (H) => { const m = H === 'L' ? 1 : -1, home = [0.060 + m * 0.085, y + 0.072, 0.335]; if (H !== S || !where) return home; const f = [where.x + 0.012 * m, y, where.z - 0.122]; return lerp(home, f, 0.9); };
    const face = [0.10 + 0.12 * slump, 0.02, 0.03 + 0.16 * slump];
    const body = { hips: [0.03, 0.606, -0.045], tilt: [0.02 + 0.05 * slump, 0.04, 0], spine: [0.24 + 0.010 * br + 0.10 * slump, 0, 0.02], chest: [0.30 + 0.012 * br, 0.02, 0.02 + 0.05 * slump], neck: [0.12, 0, 0.02 + 0.08 * slump], head: [face[0] - 0.44, face[1], face[2]],
      foot: { L: { at: [0.19, 0.105, 0.17], on: 0, down: [0, -0.86, -0.5], across: [0.95, 0, -0.2], knee: [0.25, 0.4, 1], toes: -0.45 }, R: { at: [-0.10, 0.060, 0.52], on: 0, across: [0.97, 0, 0.2], knee: [-0.1, 0.5, 1] } } };
    const shape = (H) => typing(H, H === S && where ? ['index', down] : null), hand = (H) => ({ at: wrist(H), on: DESK.keys + 0.0005 + (H === S && where ? 0.011 * (1 - down) : 0), shape: shape(H), down: [H === 'L' ? -0.16 : 0.16, -0.16, 1], across: [0, H === 'L' ? 1 : -1, H === 'L' ? 0.16 : -0.16], elbow: [H === 'L' ? 0.7 : -0.7, -1, -0.5] });
    hold(k, { ...body, L: hand('L'), R: hand('R') });
    // (His hand comes up round the side of his face.)
    if (slump > 0) { const j = k.point('head', add(k.pivots[k.index.get('head')], [-0.066, -0.030, 0.030])); hold(k, { ...body, L: hand('L'), R: { at: add(lerp(stood(hand('R'), 'handR').at, add(j, [-0.074, -0.084, 0.012]), slump), [-0.12, 0, 0.03], Math.sin(Math.PI * slump ** 1.6)), down: unit(lerp([0.16, -0.16, 1], [0.05, 0.98, -0.12], slump)), across: unit(lerp([0, -1, -0.16], [0.86, 0.05, 0.40], slump)), elbow: [-0.4, -1, 0.3] } }); }
    return { set: 'desk', cig: 'lips', hands: { L: shape('L'), R: slump > 0.5 ? { ...loose, fingers: [0.08, 0.16, 0.10] } : shape('R') }, gaze: [0.02 * Math.sin(s * 2.1), -0.05] };
  },
  /** On his back on the mattress, throwing a ball at nothing. `up`: seconds since it left his hand; `air`: how long it is gone. */
  ball: ({ s, up = 9, air = 1.25, wait = 0.4 }, k) => {
    const br = breath(s), H = 1.05, u = clamp(up / air), high = up >= 0 && up <= air ? 4 * H * u * (1 - u) : 0, throwing = up < 0 ? smooth(-wait, -wait * 0.35, up) * (1 - smooth(-wait * 0.35, 0, up)) : 0, after = up >= 0 && up < 0.24 ? 1 - up / 0.24 : 0, caught = up > air ? Math.exp(-(up - air) / 0.10) : 0;
    // (Lying: his own up is along the bed, his own forward is up at the ceiling.)
    const reachUp = 0.415 + 0.055 * after - 0.050 * throwing - 0.045 * caught, R = { at: [-0.185, 1.250, reachUp], down: [0.05, 0.62, 0.78], across: [0.06, -0.78, 0.62], elbow: [-1, -0.45, -0.5] };
    hold(k, { hips: [0, 0.925, 0.0], tilt: [0.02, 0, 0.03], spine: [0.02 + 0.012 * br, 0, -0.02], chest: [0.03 + 0.014 * br, 0, -0.02], neck: [0.16, 0, 0], head: [0.12, -0.03 + 0.03 * Math.sin(s * 0.6), 0.02],
      foot: { L: { at: [0.17, 0.300, -0.010], down: [0.1, -0.35, -0.93], across: [0.97, 0.05, 0.2], knee: [0.35, 0.1, 1] }, R: { at: [-0.22, 0.055, -0.015], down: [-0.18, -0.95, 0.18], across: [0.9, -0.1, -0.35], knee: [-0.35, 0, 1] } },
      L: { at: [0.135, 1.050 + 0.002 * br, 0.150 + 0.004 * br], down: [-0.96, -0.12, -0.20], across: [-0.18, 0.06, 0.98], elbow: [1, -0.25, -0.35] }, R });
    const palm = k.point('handR', add(k.pivots[k.index.get('handR')], grips.ball.at));
    return { set: 'bed', lying: true, cig: 'lips', hands: { L: { ...flat, fingers: [0.10, 0.14, 0.10] }, R: up > 0.02 && up < air - 0.06 ? open : grips.ball.shape }, free: { ball: { at: [mix(palm[0], palm[0] + 0.004, u), palm[1], palm[2] + high], turn: [s * 5, s * 3, 0] } }, gaze: [-0.10 * clamp(high / H), 0.10 * clamp(high / H)] };
  },
  /** In front of the open fridge. It has not changed since the last time. `open`: 0 to 1. */
  fridge: ({ s, open = 1, sigh = 0 }, k) => {
    const br = breath(s), sway = Math.sin(s * 0.8) * 0.006, a = -open * FRIDGE.swing, r = FRIDGE.w - 0.05, hx = -FRIDGE.w / 2 + Math.cos(a) * r + 0.095 * Math.sin(a), hz = FRIDGE.front + Math.sin(a) * r - 0.095 * Math.cos(a), way = [-Math.cos(a), 0, -Math.sin(a)], palm = [-Math.sin(a), 0, Math.cos(a)];
    // (He opens it on himself, and steps back out of its way.)
    const z = open < 0.5 ? mix(0.345, -0.06, smooth(0, 0.5, open)) : mix(-0.06, -0.075, smooth(0.5, 1, open));
    hold(k, { hips: [0.13 + sway, 0.915, z], tilt: [0.05, 0.06, 0.045], spine: [0.05 + 0.012 * br, 0, -0.05], chest: [0.16 + 0.016 * br + 0.05 * sigh, 0.02, -0.02], neck: [0.16, -0.06, 0.02], head: [0.10 + 0.10 * sigh, -0.10, 0.09],
      foot: { L: { at: [0.26, 0.057, z + 0.05], on: 0, across: [0.92, 0, -0.38], knee: [0.3, 0, 1] }, R: { at: [-0.01, 0.057, z - 0.02], on: 0, across: [0.97, 0, 0.24], knee: [-0.1, 0, 1] } },
      L: { at: [0.355, 0.855 + 0.004 * br, z + 0.050], down: [0.02, -0.98, 0.16], across: [0.96, 0.02, 0.2], elbow: [0.6, 0, -1] },
      R: { at: wristFor(k, 'R', [hx, 1.03, hz], way, palm, grips.bar.at), down: way, across: palm, elbow: [-0.8, -0.8, -0.3] }, shoulders: { L: [0, 0, 0.08], R: [0, 0, 0.03] } });
    return { set: 'fridge', cig: 'lips', open, hands: { L: rest, R: grips.bar.shape }, gaze: [0.05 * Math.sin(s * 0.9), -0.14] };
  },
  /** Only his head and hands: lighting it. `near`: the flame up at the end of it; `snap`: the lid, 0 open to 1 shut. */
  strike: ({ s, near = 1, snap = 0, thumb = 0 }, k) => {
    const br = breath(s); const body = { ...STAND, neck: [0.20 * near + 0.05, 0.02, 0.02], head: [0.14 * near + 0.010 * br, 0.06, 0.10] };
    hold(k, { ...body, L: null, R: null });
    const tip = ember(k, 'lips'), low = [-0.12, 1.02, 0.30], flame = add(tip, [0.004, -0.048, 0.004]), place = lerp(low, flame, near);
    hold(k, { ...body, R: { at: wristFor(k, 'R', place, [0.80, 0.10, 0.59], [0.55, 0.12, -0.82], add(grips.lighter.at, [0, 0.004, 0.055])), down: [0.80, 0.10, 0.59], across: [0.55, 0.12, -0.82], elbow: [-0.7, -1, 0] }, L: { at: lerp([0.19, 0.95, 0.24], add(tip, [0.105, -0.085, -0.040]), near), down: unit([-0.50, 0.62, 0.62]), across: [0.62, -0.15, 0.75], elbow: [0.7, -1, 0] } });
    return { set: null, cig: 'lips', hands: { L: { fingers: [0.34, 0.30, 0.18], thumb: [0.02, 0.05, 0.05] }, R: grips.lighter.shape }, carry: { lighter: ['R', grips.lighter.at, grips.lighter.axes] }, flame: place, thumb, snap, gaze: [-0.10, -0.24] };
  },
  /** Standing in nothing, blowing smoke. `puff`: his lips, 0 to 1. */
  stand: ({ s, puff = 0, back = 0, drag = 0 }, k) => {
    const br = breath(s), body = { ...STAND, chest: [0.05 + 0.016 * br - 0.05 * back, 0, 0], neck: [0.06 - 0.16 * back, 0, 0], head: [0.02 - 0.20 * back, 0, 0.05] }, away = { at: [-0.30, 1.02, 0.21], down: [0.12, 0.10, 1], across: [0.75, -0.6, -0.1], elbow: [-0.8, -1, -0.5] };
    hold(k, { ...body, L: HANG, R: away });
    if (drag > 0) { const to = toLips(k); hold(k, { ...body, L: HANG, R: { at: lerp(away.at, to.at, drag), down: unit(lerp(away.down, to.down, drag)), across: unit(lerp(away.across, to.across, drag)), elbow: lerp(away.elbow, to.elbow, drag) } }); }
    return { set: null, cig: 'R', hands: { L: rest, R: smoking(drag) }, speak: 0.62 * puff, gaze: [0, 0.02] };
  },
};
/** The wrist of hand `S` for what it holds (`at`, from the wrist at rest) to be at `to`, the hand turned so. */
function wristFor(k, S, to, down, across, at) { const y = unit(down).map((v) => -v), d = across.reduce((n, v, i) => n + v * y[i], 0), x = unit(add(across, y, -d)), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; return to.map((v, i) => v - x[i] * at[0] - y[i] * at[1] - z[i] * at[2]); }
/** What he holds, and how: worked out from the skin of his hands when he is made. */
let grips = null;
const HANG = { at: [0.27, 0.850, 0.03], down: [0.03, -0.98, 0.18], across: [0.97, 0.03, 0.18], elbow: [0.5, 0, -1] };
const STAND = { hips: [0, 0.925, -0.01], tilt: [0.03, 0, 0], spine: [0.03, 0, 0], chest: [0.08, 0, 0], neck: [0.06, 0, 0], head: [0.02, 0, 0.04], foot: { L: { at: [0.11, 0.057, 0.0], on: 0, across: [0.95, 0, -0.3], knee: [0.1, 0, 1] }, R: { at: [-0.11, 0.057, 0.0], on: 0, across: [0.95, 0, 0.3], knee: [-0.1, 0, 1] } } };
const KEYS = Object.fromEntries(keys().map((q) => [q.key, q]));

/** Where his right hand goes for a drag, wherever his head is now. */
function toLips(k) { const h = k.pivots[k.index.get('head')], o = k.point('head', h), way = (d) => { const p = k.point('head', add(h, d)); return p.map((v, i) => v - o[i]); }; const down = unit(way(FACE.down)), a = way(FACE.across), lean = a.reduce((n, v, i) => n + v * down[i], 0), across = unit(add(a, down, -lean)), third = [across[1] * -down[2] + across[2] * down[1], across[2] * -down[0] + across[0] * down[2], across[0] * -down[1] + across[1] * down[0]];
  // (The wrist is where that puts the filter between his lips: at rest the hand hangs, its palm along x.)
  const f = ends.filter, to = k.point('head', add(h, FACE.lips)); return { at: to.map((v, i) => v - (across[i] * f[0] - down[i] * f[1] + third[i] * f[2])), down, across, elbow: FACE.elbow }; }

/** Where the burning end is, on skeleton `k`. */
let ends = null;
function ember(k, where) { const e = ends[where]; return k.point(e.bone, e.at); }

export function createHim(look) {
  const him = createShonen(GFX, { figure: ANGST }), root = new GFX.Group(), spare = new him.skeleton.constructor(ANGST.BONES), bench = new him.skeleton.constructor(ANGST.BONES), over = new GFX.Group(); root.add(him.group, over);
  // (Built as he is, his neck and all: what it says of where his cigarette was has to be true of him.)
  spare.pivots = bench.pivots = him.skeleton.pivots;
  // (`spare` is posed, `bench` is measured on: a hand is measured in the middle of a pose.)
  const grasp = createGrasp(him, ANGST.FINGERS, bench), X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], no = (a) => a.map((v) => -v), lean = (a, b, t) => unit(a.map((v, i) => v * Math.cos(t) + b[i] * Math.sin(t)));
  // Where the ends of the cigarettes are, as modeled.
  ends = Object.fromEntries(['lips', 'L', 'R'].map((where) => { const p = him.parts.find((q) => q.name === 'cigarette ash' && (q.where ?? 'lips') === where), P = p.data.position; let n = 0; const at = [0, 0, 0], from = P.length * 0.75; for (let i = from - (from % 3); i < P.length; i += 3) { n++; for (let a = 0; a < 3; a++) at[a] += P[i + a]; } const w = p.data.skinWeight, j = p.data.skinIndex; let b = 0; for (let q = 1; q < 4; q++) if (w[q] > w[b]) b = q; return [where, { bone: him.skeleton.names[j[b]], at: at.map((v) => v / n) }]; }));
  { const P = him.parts.find((q) => q.name === 'cigarette filter' && q.where === 'R').data.position, at = [0, 0, 0]; for (let i = 0; i < 24 * 3; i++) at[i % 3] += P[i] / 24; bench.reset(); curlFingers(bench, ANGST.FINGERS, DRAG, 'R'); bench.compute(); ends.filter = add(bench.point(ends.R.bone, at), bench.pivots[bench.index.get('handR')], -1); }
  // His soles, and his hands however they are closed.
  tips = {}; for (const S of ['L', 'R']) {
    const from = bench.pivots[bench.index.get(`foot${S}`)], toe = add(bench.pivots[bench.index.get(`toes${S}`)], from, -1), sole = [];
    for (const p of him.parts) { if (!/^(boots|skate|shoe|sneaker|sole|foxing|toe cap|laces)/.test(p.name) || !p.mesh.visible) continue; const { position: P, skinIndex: J } = p.data; for (let v = 0; v < P.length / 3; v++) { const bone = bench.names[J[v * 4]]; if (bone === `foot${S}` || bone === `toes${S}`) sole.push([P[v * 3] - from[0], P[v * 3 + 1] - from[1], P[v * 3 + 2] - from[2], bone.startsWith('toes')]); } }
    tips[`foot${S}`] = ({ toes = 0 }) => { const c = Math.cos(toes), n = Math.sin(toes); return sole.map(([x, y, z, t]) => (t && toes ? [x, toe[1] + (y - toe[1]) * c - (z - toe[2]) * n, toe[2] + (y - toe[1]) * n + (z - toe[2]) * c] : [x, y, z])); };
    tips[`hand${S}`] = ({ shape = 'relaxed' }) => { bench.reset(); curlFingers(bench, ANGST.FINGERS, shape, S); bench.compute(); return grasp.skin(S); };
  }

  grips = {
    // (Slanted over the palm, its buttons up and away from it; its far end past his first finger.)
    remote: grasp('L', { far: solid.box(REMOTE.w, REMOTE.h, REMOTE.d, 0.008), axes: [lean(Y, Z, -0.70), no(X), lean(Z, no(Y), 0.70)].map((a, i, all) => (i === 0 ? cross(all[1], all[2]) : a)), at: [-0.030, -0.082, 0.034], away: no(X), open, shut: fist }),
    lighter: grasp('R', { far: solid.box(LIGHTER.w, 0.042, LIGHTER.d, 0.0024), axes: [no(Y), Z, no(X)], at: [0.030, -0.100, 0.042], away: X, open, shut: fist }),
    ball: grasp('R', { far: solid.ball(BALL), axes: [X, Y, Z], at: [0.045, -0.092, 0.004], away: X, open, shut: fist }),
    bar: grasp('R', { far: solid.bar(0.0095), axes: [X, Z, no(Y)], at: [0.024, -0.098, 0.004], away: X, open, shut: fist }),
  };

  // (Its foot, that is, not its middle.)
  grips.lighter.at = add(grips.lighter.at, Z, -0.021);

  // The lights' share of him: every surface over again, in its own color.
  const dyes = new Map(), FLOOR = { hair: 0.045, roots: 0.030, glint: 0.09, gi: 0.030, boots: 0.035 }, PLAIN = new Set(['ink', 'umber', 'ember']);
  const cover = () => { for (const p of him.parts) { if (p.lit || PLAIN.has(p.surface ?? p.data.material)) continue; const key = p.surface ?? p.data.material, c = p.mesh.material.uniforms?.uColor?.value, id = `${key} ${p.name.startsWith('cigarette')}`; if (!c) continue; if (!dyes.has(id)) dyes.set(id, look.over([c.r ?? c.x, c.g ?? c.y, c.b ?? c.z], { skin: ['skin', 'light', 'eye', 'eyeR'].includes(key), eye: key.startsWith('eye'), rolled: p.name.startsWith('cigarette'), floor: FLOOR[key] ?? (key.startsWith('eye') ? 0 : 0.02), gain: key.startsWith('eye') ? 0.52 : 1.15 })); p.lit = new GFX.Mesh(p.mesh.geometry, /^cigarette (ash|coal)$/.test(p.name) ? look.coal : dyes.get(id)); p.lit.frustumCulled = false; p.lit.renderOrder = 3; over.add(p.lit); } };
  cover();
  let cig = 'lips', now = null; const flat = new GFX.Matrix4().makeRotationX(-Math.PI / 2), world = new GFX.Matrix4();
  const at = (p) => { const v = new GFX.Vector3(...p).applyMatrix4(world); return [v.x, v.y, v.z]; };
  const act = (state, k) => ACTS[state.act]({ ...state, s: Math.floor(state.s * DRAWN + 1e-4) / DRAWN }, k);
  const lie = (held) => { if (held.lying) world.copy(flat).setPosition(0, BED.top + 0.115, 0.92); else world.identity(); };
  return {
    him, root, over,
    /** Holds him as `state` ({ act, s, ... }) says, and gives what else that says. */
    play(state) {
      let held = null;
      // (Asked first of a spare set of bones, so that the cigarette is where it should be before he is drawn.)
      held = act(state, spare); lie(held);
      if (held.cig !== cig) { cig = held.cig; him.customize({ gear: { cigarette: cig ?? false } }); cover(); }
      const s = Math.floor(state.s * DRAWN + 1e-4) / DRAWN, blink = Math.max(state.lids ?? 0.20, clamp(1 - Math.abs(((s + 1.3) % 4.1) - 2.05) / 0.10));
      him.pose({ clip: 'idle', t: 0, time: s, gaze: state.gaze ?? held.gaze, keys: { blink, speak: held.speak ?? state.speak ?? 0, focus: 0 }, posed: (k) => { act(state, k); return held.hands; } });
      him.group.matrixAutoUpdate = over.matrixAutoUpdate = false; him.group.matrix.copy(world); over.matrix.copy(world); him.group.matrixWorldNeedsUpdate = over.matrixWorldNeedsUpdate = true;
      // (Folded that far, his jeans have no seam to show at the top of the leg.)
      for (const p of him.parts) if (p.name === 'jean seams') p.mesh.visible = !held.folded;
      for (const p of him.parts) if (p.lit) p.lit.visible = p.mesh.visible;
      now = held;
      const k = him.skeleton, h = k.pivots[k.index.get('head')];
      return { ...held, ember: cig ? at(ember(k, cig)) : null, head: at(k.point('head', add(h, [0, 0.062, 0.0]))), eyes: at(k.point('head', add(h, [0, 0.063, 0.082]))), mouth: at(k.point('head', add(h, [0, -0.006, 0.105]))), face: (d) => { const o = at(k.point('head', h)), p = at(k.point('head', add(h, d))); return p.map((v, i) => v - o[i]); }, point: (bone, d = [0, 0, 0]) => at(k.point(bone, add(k.pivots[k.index.get(bone)], d))), matrix: world };
    },
    /** Where the end of it is burning, some other moment: his bones only, nothing drawn. */
    trace(state) { const held = act(state, spare), was = world.clone(); lie(held); if (held.cig === 'R') { curlFingers(spare, ANGST.FINGERS, held.hands.R, 'R'); spare.compute(); } const p = held.cig ? at(ember(spare, held.cig)) : null; world.copy(was); return p; },
    /** A thing in his hand: its matrix from the hand's, where it is on the hand at rest (from the wrist) and its three axes there. */
    inHand(S, [x, y, z], turn) { const k = him.skeleton, i = k.index.get(`hand${S}`), M = k.matrices.subarray(i * 12, i * 12 + 12), p = k.pivots[i], m = new GFX.Matrix4().set(...M, 0, 0, 0, 1), [a, b, c] = turn; return new GFX.Matrix4().copy(world).multiply(m).multiply(new GFX.Matrix4().set(a[0], b[0], c[0], p[0] + x, a[1], b[1], c[1], p[1] + y, a[2], b[2], c[2], p[2] + z, 0, 0, 0, 1)); },
    /** Where the outside of him is as he is held now (what he wears, his hands, his shoes): every third point. */
    skin() { const out = [], v = new GFX.Vector3(); for (const p of him.parts) { if (!p.mesh.visible || p.outline === false || /hair|glint|eye|lash|brow/.test(p.name)) continue; const P = p.position.array; for (let i = 0; i < P.length; i += 9) { v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(world); out.push([v.x, v.y, v.z]); } } return out; },
    get held() { return now; }, hash,
  };
}
