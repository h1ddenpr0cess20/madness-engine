/**
 * An angler at work: how a shonen figure (shonen.js) stands or sits with a fishing rod in one hand and the other on its reel, its
 * fore grip or nothing, wherever the rod is pointed.
 *
 *     const angling = createAngling(jake, createRod(GFX, { type: 'casting', hand: 'left' }));
 *     angling.pose({ time, pitch: 0.7, yaw: 0.2, work: 'reel' });   // every frame: he follows the rod round
 *
 * The rod goes in the hand its reel is not cranked with (`rod.design.hand` is the one that cranks).
 */
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);

/** What the hand that is not holding the rod can do. */
export const ANGLING_WORK = Object.freeze(['reel', 'fore', 'butt', 'off']);

/** Where a hand's `at` on a wheel is: `turn` radians round it from its top, the wheel's middle, tilt back and radius as a boat's `helm.wheel` has them. */
function rimOf({ at, tilt = 0, r = 0.17, radius = r }, turn) {
  const up = [0, Math.cos(tilt), Math.sin(tilt)], out = [Math.sin(turn), up[1] * Math.cos(turn), up[2] * Math.cos(turn)];
  return { at: add(at, out, radius), along: [-Math.cos(turn), Math.sin(turn) * up[1], Math.sin(turn) * up[2]], out };
}

/**
 * The turns that bring a seated figure's feet to the floor when its seat is `seat` over it (meters; `k` its height over a
 * grown man's): from a seat as high as its knees, none; from a lower one, its knees up and its legs out before it.
 */
export function lowSeat(seat, k = 1) {
  const h = seat / k, up = clamp((0.475 - h) * 1.5, 0, 0.38), out = Math.PI / 2 - Math.asin(clamp((h + 0.42 * Math.sin(up) - 0.08) / 0.40, 0.15, 1)), low = clamp((0.475 - h) * 20);
  return Object.fromEntries(['L', 'R'].flatMap((S) => [[`thigh${S}`, [-up * low, 0, 0]], [`shin${S}`, [(up - out) * low, 0, 0]], [`foot${S}`, [out * 0.8 * low, 0, 0]]]));
}

export function createAngling(hero, rod) {
  const side = rod.design.hand === 'left' ? 'R' : 'L', other = side === 'R' ? 'L' : 'R', m = side === 'R' ? -1 : 1;
  hero.hold(rod, { hand: side });
  const size = () => hero.skeleton.pivots[hero.skeleton.index.get('hips')][1] / 0.925;
  return {
    rod, side,
    /**
     * Poses him and the rod: `pitch` how high it points (radians, past upright behind him) and `yaw` which way (to his left),
     * `roll` it turned about itself; `work`, one of ANGLING_WORK; `reach` his arms put out (0 to 1); `lean` back against a fish
     * (-1 forward to 1); `bend` his knees; `seat` how high he sits (meters over his feet), or null standing; `look` [yaw, pitch]
     * his head's, by itself; and anything else a pose takes (`clip`, `expression`).
     */
    pose({ pitch = 0.6, yaw = 0, roll = 0, work = 'reel', reach = 0.2, lean = 0, bend = 0, seat = null, look = null, time = 0, turns = {}, shift = null, ...state } = {}) {
      if (!ANGLING_WORK.includes(work)) throw new RangeError(`angling: no work '${work}' (${ANGLING_WORK.join(', ')})`);
      const k = size(), round = clamp(yaw, -1.5, 1.5), back = ease(1.15, 2.2, pitch), sway = Math.sin(time * 1.1) * 0.008;
      const stand = seat === null, sit = stand ? 0 : 1, b = clamp(bend + 0.10);
      const extra = {
        hips: [lean * -0.05, round * 0.25 * (1 - sit), 0], spine: [-0.10 * lean + 0.05 * b - 0.06 * back, round * 0.22, 0], chest: [-0.14 * lean + 0.04 - 0.08 * back + sway, round * 0.26 + m * 0.10, 0],
        neck: [0.05 * lean, look ? look[0] * 0.3 : round * 0.10, 0], head: [(look ? -look[1] : 0.05) + 0.12 * lean + 0.10 * back, look ? look[0] * 0.6 : round * 0.15, 0],
      };
      if (!stand) Object.assign(extra, lowSeat(seat, k));
      if (stand) for (const [S, s] of [['L', 1], ['R', -1]]) { const fore = s === m ? -1 : 1; extra[`thigh${S}`] = [-0.42 * b - 0.10 * fore + 0.10 * lean, 0, s * 0.10]; extra[`shin${S}`] = [0.84 * b, 0, 0]; extra[`foot${S}`] = [-0.42 * b + 0.10 * fore - 0.05 * lean, 0, s * -0.10]; }
      for (const [n, r] of Object.entries(turns)) extra[n] = (extra[n] ?? [0, 0, 0]).map((v, i) => v + (r[i] ?? 0));
      const down = stand ? -(1 - Math.cos(0.42 * b)) * 0.8 * k - 0.006 : 0;
      const grips = (point, inside) => {
        const arm = hero.skeleton.pivots[hero.skeleton.index.get(`arm${side}`)], shoulder = point('chest', arm);
        const dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], flat = [Math.sin(yaw), 0, Math.cos(yaw)], left = [flat[2], 0, -flat[0]];
        const up0 = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)], up = add(up0.map((v) => v * Math.cos(roll)), left, Math.sin(roll)), x = cross(dir, up);
        // Where his hand is: before his ribs with the rod up in front of him, up by his ear with it back behind him.
        const f = mix(0.235 + 0.16 * reach, 0.21, back) * k, h = mix(-0.255 + 0.10 * reach, 0.015, back) * k, inward = mix(0.085, -0.02, back) * k;
        const g = rod.grips, y = g.rod, first = add(add([shoulder[0], shoulder[1] + h, shoulder[2]], flat, f), left, -m * inward), knob = work === 'reel' ? rod.knob().at : null;
        // How far the handle and the hands on it are inside him, `out` meters further off and `over` to the side.
        const span = Math.hypot(...hero.skeleton.pivots[hero.skeleton.index.get('armR')].map((v, i) => v - hero.skeleton.pivots[hero.skeleton.index.get('handR')][i])) + 0.05;
        const put = (out, over) => add(add(first, flat, out), left, m * over);
        const deep = (p) => { let d = inside(p, 0.050); for (let i = 0; i <= 5; i++) d = Math.max(d, inside(add(p, dir, -y * (i / 5)), 0.022)); if (work === 'butt' || work === 'fore') d = Math.max(d, inside(add(p, dir, (work === 'butt' ? g.rear : g.fore) - y), 0.085)); if (knob) d = Math.max(d, inside([0, 1, 2].map((i) => p[i] + x[i] * knob[0] + dir[i] * (knob[1] - y) + up[i] * knob[2]), 0.062)); return d; };
        // It is held off just as far as clears him; and where his arm is not that long, over to the side as well.
        const least = (from, most, f_) => { if (deep(f_(from)) <= 0) return from; let lo = from, hi = most; for (let v = from + 0.02; v < most; v += 0.02) if (deep(f_(v)) <= 0) { hi = v; break; } else lo = v; for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (deep(f_(mid)) > 0) lo = mid; else hi = mid; } return hi; };
        let far = 0.36; while (far > 0 && Math.hypot(...add(put(far, 0), shoulder, -1)) > span) far -= 0.01;
        const off = inside ? least(0, Math.max(0, far), (v) => put(v, 0)) : 0, over = inside && deep(put(off, 0)) > 0 ? least(0, 0.22, (v) => put(off, v)) : 0;
        const at = put(off, over), base = add(at, dir, -y);
        const place = [x[0], dir[0], up[0], base[0], x[1], dir[1], up[1], base[1], x[2], dir[2], up[2], base[2]];
        const on = (p) => [0, 1, 2].map((i) => place[i * 4] * p[0] + place[i * 4 + 1] * p[1] + place[i * 4 + 2] * p[2] + place[i * 4 + 3]);
        const inner = x.map((v) => v * m), below = up.map((v) => -v);
        const casting = rod.design.type === 'casting' || rod.design.type === 'spincast';
        const out = { [side]: { at, along: dir, out: unit(add(below, inner, -0.75)), slant: 0.45, place, ease: true } };
        if (work === 'reel') {
          const { at: q, along } = rod.knob(), s = along[0], axis = x.map((v) => v * s);
          // (The knob pinched in the fist, its back to him, whichever way round the crank is.)
          out[other] = { at: on(add(q, [s * 0.008, 0, 0])), along: other === 'L' ? add([0, 0, 0], up, casting ? 1 : 1) : up, out: unit(add(axis.map((v) => -v), dir, 0.9)), radius: g.knobRadius, slant: 0.3, ease: 'loose' };
        } else if (work !== 'off') {
          const p = work === 'fore' ? g.fore + 0.02 : g.rear;
          out[other] = { at: on([0, p, 0]), along: dir, out: unit(add(below, inner, work === 'fore' ? 0.75 : 0.9)), radius: work === 'fore' ? 0.013 : g.rearRadius, slant: 0.35, ease: true };
        }
        return out;
      };
      const clip = stand ? 'idle' : 'sit', fall = seat === null ? 0 : seat - 0.475 * k;
      hero.pose({ clip, t: 1, time, ...state, turns: extra, shift: [shift?.[0] ?? 0, (shift?.[1] ?? 0) + down + fall, shift?.[2] ?? 0], grips });
    },
    dispose() { hero.release(side); },
  };
}

/**
 * Sits a figure at a boat's helm (or stands it there): hands on the wheel, turned `steer` (-1 to 1, to port), or one on a tiller
 * at `tiller` and one on a throttle at `throttle` [x, y, z], all from the floor under the figure's feet; `seat` how high it sits.
 */
export function atHelm(hero, { wheel = null, throttle = null, tiller = null, seat = 0.45, steer = 0, turns = {}, time = 0, lean = 0, ...state } = {}) {
  const k = hero.skeleton.pivots[hero.skeleton.index.get('hips')][1] / 0.925, grips = {}, stand = seat === null, turn = -steer * 0.9;
  // (At a tiller he sits half turned to it, his arm out beside him and not back through his ribs, still looking ahead.)
  const round = tiller ? 0.2 : 0;
  // (One hand to the throttle, whichever side it is on; the other stays on the wheel.)
  const push = throttle ? (throttle[0] > 0 ? 'L' : 'R') : null;
  if (wheel) for (const [S, m] of [['L', 1], ['R', -1]]) if (S !== push) { const p = rimOf(wheel, m * 1.15 + turn); grips[S] = { at: p.at, along: p.along.map((v) => v * m), out: add(p.out, [0, 0, 1], 1.1), radius: 0.013, ease: true }; }
  if (push) grips[push] = { at: throttle, along: [push === 'R' ? 1 : -1, 0.2, 0], out: [0, -0.35, 1], radius: 0.016, ease: true };
  if (tiller) grips.R = { at: tiller, along: [0.35, 0.1, 1], out: [-1, -0.6, 0], radius: 0.017, ease: true };
  // (His free hand on his knee, its palm on the cloth and not in it: a seated thigh's top is 0.13 over the seat, more on a low one.)
  if (tiller) grips.L = { at: [0.1 * k, seat + 0.179 * k + Math.max(0, 0.475 * k - seat) * 0.52, 0.31 * k], along: [-1, 0, -0.2], out: [0.1, -0.12, 1], radius: 0.07, ease: true };
  // (Controls further off than his arms are long: he leans to them from the hips, his head still up.)
  const far = Math.max(0, ...Object.entries(grips).map(([S, g]) => {
    const p = hero.skeleton.pivots[hero.skeleton.index.get(`arm${S}`)], y = stand ? p[1] : p[1] - 0.925 * k + seat + 0.05 * k;
    return Math.hypot(g.at[0] - p[0], g.at[1] - y, g.at[2] + 0.08 * k) - 0.53 * k;
  })), reach = Math.min(0.42, far / (0.42 * k));
  hero.pose({ clip: stand ? 'idle' : 'sit', t: 1, time, ...state, shift: [0, stand ? 0 : seat - 0.475 * k, 0], grips, turns: { ...(stand ? {} : lowSeat(seat, k)), spine: [reach * 0.6 - 0.06 * lean, steer * 0.05 - round, 0], chest: [reach * 0.4 - 0.05 * lean, steer * 0.06 - round * 1.2, steer * -0.03], head: [-reach * 0.8, steer * 0.22 + round * 1.7, 0], ...turns } });
}
