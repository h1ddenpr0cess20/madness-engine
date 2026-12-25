/**
 * The film, worked out from the clock alone: `seek(t)` puts everybody, everything and the camera where they are `t`
 * seconds in, whatever was drawn before, so it can be scrubbed, and rendered a frame at a time by several at once.
 */
import { createRam } from 'madness-engine/props/ram';

import { createEffects } from './effects.js';
import { HITS, SHOTS } from './script.js';
import { AVENUE, ROOF } from './set.js';

const ORANGE = '#ff7a2c', GREEN = '#22f0a0';
const clamp = (v) => Math.min(1, Math.max(0, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => (typeof a === 'number' ? a + (b - a) * t : a.map((v, i) => v + (b[i] - v) * t));
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v);
const out = (t, p = 3) => 1 - (1 - clamp(t)) ** p, into = (t, p = 3) => clamp(t) ** p;
/** Through `keys` ([t, value]) without a corner. */
function curve(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[n - 1][0]) return keys[n - 1][1];
  const i = keys.findIndex((k, j) => t < keys[j + 1][0]), [t1, b] = keys[i], [t2, c] = keys[i + 1], [t0, a] = keys[Math.max(0, i - 1)], [t3, d] = keys[Math.min(n - 1, i + 2)];
  const u = (t - t1) / (t2 - t1), s = t2 - t1, one = (p, q, r, w) => {
    const m1 = t2 > t0 ? (r - p) / (t2 - t0) * s : 0, m2 = t3 > t1 ? (w - q) / (t3 - t1) * s : 0;
    return (2 * u ** 3 - 3 * u * u + 1) * q + (u ** 3 - 2 * u * u + u) * m1 + (3 * u * u - 2 * u ** 3) * r + (u ** 3 - u * u) * m2;
  };
  return typeof b === 'number' ? one(a, b, c, d) : b.map((_, k) => one(a[k], b[k], c[k], d[k]));
}
/** The seconds that have gone by in the scene when `t` have in the seat: `slow` of normal speed between `a` and `b`. */
const slowed = (t, a, b, slow) => (t < a ? t : t < b ? a + (t - a) * slow : a + (b - a) * slow + (t - b));

export function createFilm(GFX, stage, { city, cap, sam }) {
  const { scene, camera, key, fill, hemi } = stage, HIPS = 1.02;
  scene.fog = new GFX.FogExp2('#3a4668', 0.0017);
  const fx = createEffects(GFX, scene, camera);

  // ——— The two of them, each hung by the hips so they can be turned any way in the air.
  function actor(hero) {
    const yaw = new GFX.Group(), pitch = new GFX.Group(), roll = new GFX.Group(), v = new GFX.Vector3();
    scene.add(yaw); yaw.add(pitch); pitch.add(roll); roll.add(hero.group);
    hero.group.position.y = -HIPS;
    const { skeleton } = hero, body = hero.group.children[0], pivot = (bone) => skeleton.pivots[skeleton.index.get(bone)];
    const spots = {
      fistR: ['handR', add(pivot('handR'), sub(pivot('handR'), pivot('foreR')), 0.36)], fistL: ['handL', add(pivot('handL'), sub(pivot('handL'), pivot('foreL')), 0.36)],
      face: ['head', add(pivot('head'), [0, 0.07, 0.1])], chest: ['chest', add(pivot('chest'), [0, 0.12, 0.16])], footR: ['footR', pivot('footR')], palmL: ['handL', add(pivot('handL'), sub(pivot('handL'), pivot('foreL')), 0.42)],
    };
    const it = {
      hero, at: [0, 0, 0],
      /** Puts him at `p` (his hips), turned `y` to his left, tipped nose-up by `x`, rolled by `z`, posed. */
      set(p, [y, x = 0, z = 0], state) {
        it.at = p; yaw.visible = true;
        yaw.position.set(...p); yaw.rotation.y = y; pitch.rotation.x = -x; roll.rotation.z = z;
        hero.pose(state);
        yaw.updateMatrixWorld(true);
        return it;
      },
      hide() { yaw.visible = false; },
      /** Where part of him is, in the scene. */
      where(name) { const [bone, p] = spots[name]; v.set(...skeleton.point(bone, p)).applyMatrix4(body.matrixWorld); return [v.x, v.y, v.z]; },
    };
    return it;
  }
  const A = actor(cap), S = actor(sam);
  /** A flight, `time` being the clock its cape goes by. */
  const flight = (name, time, more) => ({ clip: 'fly', flight: name, time, ...more });
  const toward = (d) => [Math.atan2(d[0], d[2]), Math.asin(clamp(Math.abs(d[1]) / (len(d) || 1)) * Math.sign(d[1]))];
  /** Along a path, head first and leaning into its turns. */
  function along(who, path, t, name, time = t, more) {
    const d = sub(path(t + 0.04), path(t - 0.04)), e = sub(path(t + 0.16), path(t + 0.08)), [y, x] = toward(d), [y2] = toward(e);
    const turn = Math.atan2(Math.sin(y2 - y), Math.cos(y2 - y));
    // (Straight up or down has no left or right to it.)
    return who.set(path(t), [y, x, Math.abs(x) > 1.3 ? 0 : Math.max(-1.1, Math.min(1.1, -turn * 5))], flight(name, time, more));
  }

  /** Where the one struck must be for `spot` of his to be on the striker's `with`: from the striker's hips, if he faces +z. */
  function meet(who, state, using, other, reaction, spot, turn = Math.PI) {
    who.set([0, 0, 0], [0], state); other.set([0, 0, 0], [turn], reaction);
    const touch = who.where(using);
    return Object.assign(sub(touch, other.where(spot)), { touch });
  }
  const FLINCH = flight('tumble', 0, { t: 0.02 }), strike = (attack, t, time) => ({ clip: 'attack', attack, t, aloft: true, stance: 'boxing', time, gust: 0.35 });
  const REACH = {
    uppercut: meet(A, strike('uppercut', 0.4, 0), 'fistR', S, FLINCH, 'face'), cross: meet(A, strike('cross', 0.38, 0), 'fistR', S, FLINCH, 'face'),
    hook: meet(A, strike('hook', 0.4, 0), 'fistL', S, FLINCH, 'face'), kick: meet(S, strike('front-kick', 0.44, 0), 'footR', A, FLINCH, 'chest'),
    clash: meet(A, flight('charge', 0), 'fistR', S, flight('charge', 0), 'fistR'),
  };
  const spun = (p, y) => [p[0] * Math.cos(y) + p[2] * Math.sin(y), p[1], -p[0] * Math.sin(y) + p[2] * Math.cos(y)];

  // ——— The memory: a hundred and sixty sticks, and a few fine ones for close to.
  const plain = createRam(GFX, { fine: false }), fine = createRam(GFX), sticks = [], CLOSE = 24, STICK = 0.86;
  for (let i = 0; i < city.slots + CLOSE; i++) { const s = (i < CLOSE ? fine : plain).stick(); s.visible = false; scene.add(s); sticks.push(s); }
  let used = 0, close = 0;
  /** Lays down one more stick. */
  function stick(p, turn, size = STICK, near = false) {
    const s = near && close < CLOSE ? sticks[close++] : sticks[CLOSE + used++];
    if (!s) return;
    s.visible = true; s.position.set(...p); s.rotation.set(...turn); s.scale.setScalar(size);
  }
  const wild = (i, k = 0) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const rack = (from) => { for (let i = from; i < city.slots; i++) stick(add(city.slot(i), [0.13, 0.43, 0]), [0, 0, Math.PI / 2]); };
  /** The `i`th stick of those that circle whoever has them. */
  const orbit = (i, n, mid, t, wide = 2.6, spin = 1.5) => {
    const band = i % 3, a = i / n * 6.2832 * 3 + t * spin * (band === 1 ? -0.8 : 1) + band, r = wide * (0.85 + 0.3 * band) + 0.2 * Math.sin(t * 2 + i);
    const tilt = [0.25, -0.5, 1.0][band];
    return add(mid, [r * Math.cos(a), r * Math.sin(a) * Math.sin(tilt) + 0.25 * Math.sin(t * 1.7 + i * 2), r * Math.sin(a) * Math.cos(tilt)]);
  };

  // ——— The camera, and the light that goes with it.
  const focus = new GFX.Vector3(), away = new GFX.Vector3();
  let now = 0;
  function shoot(eye, at, fov = 40, { roll = 0, shake = 0, span = 9, sun = [-0.75, 0.55, 0.65], warm = 2.8, rim = 0.8 } = {}) {
    let jolt = shake;
    for (const h of HITS) { const s = now - h.at; if (s >= 0 && s < 0.9) jolt += h.force * Math.exp(-5 * s); }
    const d = len(sub(at, eye)), w = 0.012 * jolt * d, n = (f, q) => Math.sin(now * f + q) * 0.6 + Math.sin(now * f * 2.3 + q * 3) * 0.4;
    camera.aspect = 16 / 9; camera.fov = fov;
    camera.position.set(eye[0] + 0.3 * w * n(61, 2), eye[1] + 0.3 * w * n(67, 5), eye[2]);
    focus.set(at[0] + w * n(71, 1), at[1] + w * n(79, 4), at[2] + w * n(73, 7));
    camera.updateProjectionMatrix();
    camera.lookAt(focus); camera.rotateZ(roll + 0.01 * jolt * n(53, 3));
    camera.updateMatrixWorld();
    // (None of them right up against the lens.)
    for (const s of sticks) if (s.visible && s.position.distanceTo(camera.position) < s.scale.x * 1.7) s.visible = false;
    stage.focus = focus;
    away.set(...sun).normalize();
    key.position.copy(focus).addScaledVector(away, 60 + span); key.target.position.copy(focus); key.target.updateMatrixWorld();
    key.intensity = warm;
    Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 160 + 2 * span });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = Math.max(0.004, 2 * span / 2048 * 1.6);
    // The other light is always from behind them, to cut them out of the dusk.
    fill.intensity = rim; fill.target.position.copy(focus); fill.target.updateMatrixWorld();
    fill.position.copy(focus).add(away.set(at[0] - eye[0], 0, at[2] - eye[2]).normalize().multiplyScalar(20)); fill.position.y += 14;
  }
  const lit = (k) => city.light(Array.from({ length: 6 }, () => k));
  /** The city as it is while it has no memory: a window here and there. */
  const DARK = 0.1;

  /** Both arms lifted out from the sides, as if it all hung from them. */
  function wide(k, a) {
    for (const [side, m] of [['L', 1], ['R', -1]]) {
      const arm = k.bone(`arm${side}`).rot, fore = k.bone(`fore${side}`).rot;
      arm[0] = lerp(arm[0], -0.55, a); arm[2] = lerp(arm[2], m * 0.95, a); fore[0] = lerp(fore[0], -0.35, a);
    }
    k.bone('chest').rot[0] -= 0.12 * a; k.bone('head').rot[0] -= 0.1 * a;
  }

  // ——— The paths.
  const run = (T) => curve([[-1, [AVENUE - 3, 96, -190]], [0, [AVENUE - 5, 84, -168]], [1.3, [AVENUE + 5, 62, -112]], [2.5, [AVENUE + 1, 20, -58]], [3.5, [AVENUE - 3, 4.6, -8]], [4.6, [AVENUE + 3, 5.4, 44]], [5.6, [AVENUE + 5, 26, 90]], [6.6, [AVENUE - 6, 58, 128]], [7.6, [AVENUE, 88, 160]], [8.6, [AVENUE + 2, 108, 196]]], T);
  const BRAWL = [AVENUE, 96, 150], SPOT = [AVENUE, 1.7, 150], MEET = [AVENUE, 232, 150];
  const spire = city.lots.filter((l) => l.high > 150 && l.z < -120 && Math.abs(l.x) < 260).sort((a, b) => b.high - a.high)[0];

  const DRAW = {
    blackout(s) {
      city.light([0, 1, 2, 3, 4, 5].map((r) => { const at = 3.5 - r * 0.42, f = smooth(at, at + 0.16, s), flick = s > at - 0.35 && s < at ? 0.45 + 0.55 * (Math.sin(s * 90 + r * 5) > 0) : 1; return lerp(1.25 * flick, DARK, f); }));
      rack(0);
      const path = (t) => curve([[2.2, [-190, 330, -260]], [3.4, [-60, 262, -150]], [4.4, [0, ROOF + 9, -30]], [5.2, [0, ROOF + 4, -6]]], t);
      if (s > 2.2) { along(S, path, s, 'cruise'); fx.trail(path, s, 0.75, GREEN, { wide: 3.2, k: 1.5 }); fx.glow(path(s), 9, GREEN, 0.7); }
      const u = s / 5;
      shoot(curve([[0, [27, 248, 216]], [5, [24, 216, 104]]], s), lerp([-4, 196, -40], [0, 184, -14], smooth(0, 1, u)), lerp(46, 40, u), { span: 60, warm: 2.1 });
    },
    heist(s) {
      lit(DARK);
      city.sign(s < 2.4 ? 1 : s < 3.3 ? 0.12 + 0.88 * (Math.sin(s * 47) + Math.sin(s * 31) > 0) : 0.06);
      const mid = [0, ROOF + 3.7 + 0.35 * s / 4, -4.4], n = 128;
      S.set(mid, [Math.PI - smooth(1.9, 3.3, s) * 2.75, 0.05], flight('hover', s + 3, { after: (k) => wide(k, smooth(0.45, 1.3, s)) }));
      rack(n);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / 4) % 5, at = 0.55 + (4 - row) * 0.34 + (i % 4) * 0.06 + wild(i) * 0.25, u = smooth(at, at + 1.15, s), from = add(city.slot(i), [0.13, 0.43, 0]), to = orbit(i, n, mid, s, 2.5, 1.7);
        const p = add(lerp(from, to, u), [0, Math.sin(u * Math.PI) * 1.4, Math.sin(u * Math.PI) * 1.6]);
        stick(p, [u * (3 + 5 * wild(i, 1)) + s * u, u * 4 * wild(i, 2), Math.PI / 2 + u * 3], STICK * lerp(1, 0.62, u), i % 7 === 0);
        if (u > 0.02 && u < 0.98) { const q = add(lerp(from, to, Math.max(0, u - 0.1)), [0, Math.sin(Math.max(0, u - 0.1) * Math.PI) * 1.4, Math.sin(Math.max(0, u - 0.1) * Math.PI) * 1.6]); fx.streak(q, p, 0.22, GREEN, 0.7); }
      }
      if (s > 0.5) for (const [w, j] of [['fistL', 1], ['fistR', 2]]) { const h = S.where(w); fx.glow(h, 1.1, GREEN, 0.9); for (let k = 0; k < 2; k++) fx.arc(h, city.slot(Math.floor(wild(Math.floor(s * 12) + k * 9, j) * 160)), s, GREEN, { seed: j + k * 5, wide: 0.05, k: 0.9 * smooth(0.5, 0.9, s) * (1 - smooth(2.6, 3.4, s)) }); }
      const a = lerp(0.5, -0.42, smooth(0, 4, s)), r = lerp(11.5, 6.4, smooth(0, 4, s));
      shoot([r * Math.sin(a), ROOF + lerp(1.0, 2.4, s / 4), -4.4 + r * Math.cos(a)], [0, ROOF + 3.9, -5], 44, { span: 13, sun: [-0.6, 0.5, 0.8] });
    },
    mine(s) {
      lit(DARK);
      const mid = [0, ROOF + 6, -4];
      S.set(mid, [0.18 + 0.1 * s, 0.02], flight('hover', s + 7));
      for (let i = 0; i < 84; i++) { const p = orbit(i, 84, mid, s + 4, 2.4, 1.2); stick(p, [s * 1.4 + i, i * 2.1, s + i * 0.7], 0.5, i % 4 === 0); }
      const f = S.where('face');
      shoot([f[0] + 0.62 - 0.12 * s, f[1] - 0.16, f[2] + 1.72 - 0.2 * s], add(f, [0.1, -0.1, -0.1]), 34, { span: 3, sun: [-0.8, 0.45, 0.75], roll: -0.05, rim: 1.8 });
      fx.glow(add(mid, [0, 0, -3]), 6, GREEN, 0.14);
    },
    landing(s) {
      lit(DARK);
      const at = [0, ROOF + HIPS, 7], down = (t) => add(at, [7, 58, -24].map((v) => v * (0.8 - t) / 0.8)), h = s - 0.8;
      S.set([0, ROOF + 5.4, -7], [0, 0], flight('hover', s + 9));
      for (let i = 0; i < 100; i++) stick(orbit(i, 100, [0, ROOF + 5.4, -7], s + 6, 2.6, 1.3), [s + i, i * 2.1, s + i * 0.7], 0.55);
      if (h < 0) { along(A, down, s, 'dive', s); fx.trail(down, s, 0.5, ORANGE, { wide: 1.8, k: 1.7 }); } else {
        A.set(at, [Math.PI - 0.5], flight('land', s, { t: h < 0.85 ? 0.36 + 0.3 * h / 0.85 : lerp(0.66, 0.95, smooth(0.85, 1.7, h)), gust: 0.9 * Math.exp(-1.6 * h) + 0.12 }));
        const ground = [0, ROOF + 0.15, 7];
        fx.ring(ground, [0, 1, 0], 13 * out(h / 0.7), 1.6 + 2 * h, ORANGE, 1.5 * (1 - clamp(h / 0.7)));
        fx.ring(ground, [0, 1, 0], 17 * out(h / 1.1), 0.5, '#ffffff', 0.9 * (1 - clamp(h / 1.1)), 0.05);
        fx.sparks(ground, h, { count: 220, speed: 15, life: 1.3, toward: [0, 7, 0], color: '#ffa850' });
        fx.dust(ground, h, { size: 9, life: 2.4, count: 80, k: 0.038 });
        if (h < 0.16) fx.glow(add(ground, [0, 0.7, 0]), 15, '#ffd2a0', 1.1 * (1 - h / 0.16));
        for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.3 * wild(i), l = 1.5 + 2.8 * wild(i, 3); fx.streak([0.4 * Math.cos(a), ROOF + 0.03, 7 + 0.4 * Math.sin(a)], [l * Math.cos(a), ROOF + 0.03, 7 + l * Math.sin(a)], 0.16, ORANGE, 1.6 * Math.exp(-1.5 * h)); }
      }
      shoot([-3.6 + 0.35 * s, ROOF + 0.55, 11.4 - 0.25 * s], h < 0 ? lerp([0.2, ROOF + 1.7, 4], down(s), 0.24) : [0.2, ROOF + 1.7, 4], 52, { span: 12, roll: 0.05, sun: [-0.7, 0.6, 0.75] });
    },
    cap(s) {
      lit(DARK);
      A.set([0, ROOF + HIPS, 7], [Math.PI + 0.35 - 0.05 * s], { clip: 'stance', stance: 'boxing', time: s, gust: 0.5, from: { clip: 'idle', time: s + 1 }, mix: smooth(1.5, 2.3, s) });
      S.hide();
      const f = A.where('face');
      shoot([f[0] - 0.75 + 0.12 * s, f[1] - 0.3, f[2] - 1.75 + 0.18 * s], add(f, [0, -0.13, 0.05]), 36, { span: 3, sun: [0.75, 0.42, -0.7], roll: 0.04, rim: 2 });
      fx.dust([0, ROOF, 9], 0.8 + s * 0.4, { size: 8, life: 2.6, count: 40, k: 0.021 });
    },
    volley(s) {
      lit(DARK);
      const from = [0, ROOF + 5.4, -7], cap = [0, ROOF + HIPS, 8], n = 96;
      S.set(from, [0, -0.12], { ...flight('brake', s + 11), from: flight('hover', s + 11), mix: smooth(0.1, 0.55, s) });
      const jump = smooth(1.5, 2.5, s);
      A.set(add(cap, [0, 3.6 * jump, -3.5 * jump]), [Math.PI, 0.1 * jump], jump > 0 ? flight('charge', s, { from: { clip: 'stance', stance: 'boxing', time: s }, mix: jump }) : { clip: 'stance', stance: 'boxing', time: s, gust: 0.4 });
      for (let i = 0; i < n; i++) {
        const go = 0.75 + (i / n) * 1.8 + 0.1 * wild(i), u = (s - go) / 0.5, p0 = orbit(i, n, from, Math.min(s, go) + 6, 2.6, 1.9), to = add(cap, [(wild(i, 4) - 0.5) * 5, (wild(i, 5) - 0.2) * 4, 3]);
        if (u > 1.5) continue;
        if (u <= 0) { stick(p0, [s * 2 + i, i * 2.1, s + i * 0.7], 0.55, i % 5 === 0); continue; }
        const q = lerp(p0, to, u), back = lerp(p0, to, Math.max(0, u - 0.3));
        stick(q, [0, Math.PI / 2, s * 14 + i], 0.62, i % 5 === 0); fx.streak(back, q, 0.3, GREEN, 1.1);
      }
      for (const w of ['fistL', 'fistR']) fx.glow(S.where(w), 1.3, GREEN, 0.8 + 0.4 * Math.sin(s * 40));
      shoot([2.5 - 0.5 * s, ROOF + 7.2 - 0.3 * s, -11.4], [-0.5, ROOF + 2.6 + 1.2 * jump, 5], 42, { span: 14, roll: -0.06, sun: [0.7, 0.6, 0.55] });
    },
    charge(s) {
      lit(DARK);
      const path = (t) => curve([[-0.6, [0, ROOF + 1.2, 16]], [0, [0, ROOF + 4, 14]], [0.8, [1.6, ROOF + 5.4, 8.5]], [1.5, [-1.4, ROOF + 5, 4]], [2.2, [0.8, ROOF + 5.8, 0.5]], [3, [0, ROOF + 5.6, -3.4]]], t);
      along(A, path, s, 'charge', s + 2); S.hide();
      fx.trail(path, s, 0.45, ORANGE, { wide: 0.8, k: 1.2, threads: 0 });
      const smashed = [0.75, 1.3, 1.85, 2.4];
      for (let i = 0; i < 70; i++) {
        const go = i * 0.05 - 0.5, u = (s - go) / 0.75, x = (wild(i, 1) - 0.5) * 9, y = (wild(i, 2) - 0.45) * 7;
        if (u < 0 || u > 1 || Math.hypot(x, y) < 1.4) continue;
        const z = -9 + 34 * u, p = [x, ROOF + 5.4 + y, z];
        stick(p, [0, Math.PI / 2, s * 13 + i * 2], 0.7, i % 3 === 0); fx.streak([x, p[1], z - 4], p, 0.26, GREEN, 1);
      }
      smashed.forEach((at, i) => {
        const h = s - at, hit = add(path(at), [0, 0.2, -1.6]);
        if (h < 0 && h > -0.4) { const p = lerp(hit, [hit[0] * 0.3, hit[1], -12], -h / 0.4); stick(p, [0, Math.PI / 2, s * 9], 0.85, true); fx.streak(add(p, [0, 0, -4]), p, 0.3, GREEN, 1.2); }
        fx.sparks(hit, h, { count: 90, speed: 13, life: 0.8, seed: 20 + i, color: GREEN, toward: [0, 1, 6] });
        fx.sparks(hit, h, { count: 40, speed: 9, life: 0.7, seed: 40 + i, color: '#ffc861', toward: [0, 1, 8] });
        if (h > 0 && h < 0.22) { fx.glow(hit, 2.2 * (1 + 2 * h), '#d8ffe8', 0.8 * (1 - h / 0.22)); fx.ring(hit, [0, 0, 1], 3.6 * out(h / 0.22), 0.4, GREEN, 1 - h / 0.22); }
        // What is left of it.
        if (h > 0 && h < 1) for (let k = 0; k < 6; k++) stick(add(hit, [(wild(k, i) - 0.5) * 12 * h, (wild(k, i + 9) - 0.3) * 9 * h - 5 * h * h, 9 * h * (0.4 + wild(k, i + 5))]), [h * 20 * wild(k), h * 17, k], 0.2);
      });
      const p = path(s), ahead = path(s + 0.1);
      shoot([p[0] * 0.4 + 2.2 - 0.5 * s, p[1] - 0.7 + 0.2 * s, p[2] - 4.1 + 0.2 * s], [ahead[0] * 0.8, p[1] + 0.25, p[2] - 0.8], 50, { span: 8, shake: 0.35, roll: 0.07 * Math.sin(s * 1.6), sun: [0.6, 0.5, -0.75] });
    },
    punch(s) {
      lit(DARK);
      // The blow lands at 0.55, and the clock all but stops on it.
      const T = slowed(s, 0.5, 1.45, 0.17), at = 0.52, h = T - at, y = Math.PI, me = add([0, ROOF + 5.4, -3], [0, 0, 5 * into((at - T) / at, 1)]), foe = add([0, ROOF + 5.4, -3], spun(REACH.uppercut, y));
      const t = T < 0.3 ? 0.18 * T / 0.3 : T < at ? lerp(0.18, 0.38, (T - 0.3) / (at - 0.3)) : lerp(0.38, 0.6, clamp(h / 0.5));
      // And he is off after him before the sparks are out.
      const after = Math.max(0, s - 1.55), rise = (q) => add(me, [5 * q * q, 20 * q * q, -7 * q * q]);
      A.set(rise(after), [y - 0.5 * smooth(0, 0.3, after), 0.12 * smooth(0.3, at, T) - 0.2 * smooth(0, 0.3, after)], after > 0 ? flight('launch', T, { t: 0.86, gust: 0.8, from: strike('uppercut', t, T), mix: smooth(0, 0.28, after) }) : strike('uppercut', t, T));
      if (after > 0.05) fx.trail((q) => rise(Math.max(0, q)), after, Math.min(after, 0.4), ORANGE, { wide: 1, k: clamp(after * 4) });
      const gone = Math.max(0, h), fly = (q) => add(foe, [9 * q, 34 * q - 6 * q * q, -11 * q]);
      S.set(fly(gone), [0, 0.5 * gone, 0], h < 0 ? flight('hover', T, { from: undefined }) : flight('tumble', T, { t: 0.02 + 0.5 * gone, from: flight('hover', T), mix: clamp(h / 0.03) }));
      for (let i = 0; i < 60; i++) { const p = orbit(i, 60, foe, Math.min(T, at) + 8, 2.7, 1.5), v = sub(p, foe), burst = 1 + 5 * gone; stick(add(add(foe, v, burst), [0, -5 * gone * gone, 0]), [T * 2 + i + gone * 6, i * 2.1, T + i * 0.7], 0.55, i % 3 === 0); }
      const hit = add(me, spun(add(REACH.uppercut, [0, 0, 0]), y)), face = h < 0.02 ? A.where('fistR') : [hit[0], A.where('fistR')[1], hit[2]];
      if (h >= 0) {
        const c = A.where('fistR');
        fx.sparks(face, h, { count: 260, speed: 17, life: 0.7, color: ORANGE, seed: 3, toward: [2, 7, -3] });
        fx.ring(c, [0.3, 1, -0.3], 11 * out(h / 0.5), 0.9, '#ffe2c0', 1.1 * (1 - clamp(h / 0.5)), 0.04);
        fx.ring(c, [1, 0.2, 0.4], 8 * out(h / 0.4), 0.35, ORANGE, 1.3 * (1 - clamp(h / 0.4)), 0.07);
        if (h < 0.12) fx.glow(c, 3 + 16 * h, '#fff0d8', 1.1 * (1 - h / 0.12));
        fx.trail((q) => fly(Math.max(0, q)), gone, Math.min(gone, 0.4) + 0.001, GREEN, { wide: 0.9, k: clamp(gone * 5) });
      }
      const a = lerp(1.15, 0.75, s / 2.5), look = add(me, [0.1, 0.5 + 6.5 * smooth(1.45, 2.5, s), -0.6 - 2 * smooth(1.45, 2.5, s)]);
      shoot(add([0, ROOF + 5.4, -3.4], [5.2 * Math.sin(a), -0.9, 5.2 * Math.cos(a)]), look, lerp(40, 54, smooth(1.3, 2.3, s)), { span: 8, roll: 0.08, sun: [0.75, 0.5, 0.55] });
    },
    chase(s) { chase(s, 'front'); }, street(s) { chase(s + 2.5, 'street'); }, tail(s) { chase(s + 5, 'tail'); },
    brawl(s) {
      lit(DARK);
      // Three blows, each a second apart: his hook, the kick back, then the uppercut and a cross to end it.
      const T = s, blows = [{ at: 1, by: 'A', move: 'hook', hit: 0.4 }, { at: 2.05, by: 'S', move: 'front-kick', reach: 'kick', hit: 0.44 }, { at: 3.4, by: 'A', move: 'cross', hit: 0.38 }];
      const y = 0.5 * T, center = add(BRAWL, [Math.sin(T * 0.9) * 1.5, 1.2 * T, 0]);
      const i = T < 1.5 ? 0 : T < 2.75 ? 1 : 2, b = blows[i], h = T - b.at, [me, him] = b.by === 'A' ? [A, S] : [S, A];
      const phase = h < 0 ? b.hit * clamp(1 + h / 0.42) : lerp(b.hit, 1, clamp(h / 0.75)), face = b.by === 'A' ? y : y + Math.PI;
      const reach = spun(REACH[b.reach ?? b.move], face), gap = h < 0 ? 1 + 1.1 * clamp(-h / 0.5) : 1 + 2.4 * out(h / 0.6, 2) * (1 - smooth(0.3, 0.55, h) * (i < 2 ? 0.55 : 0)) + (i === 2 ? 6 * into(h / 1.4, 1.3) * (h > 0) : 0);
      const mine = add(center, reach, -0.5), his = add(add(center, reach, -0.5), [reach[0] * gap, reach[1], reach[2] * gap]);
      const back = h < 0 ? strike(b.by === 'A' ? 'high-block' : 'cross', 0.12, T) : flight('tumble', T, { t: 0.02 + 0.25 * clamp(h) });
      me.set(mine, [face, 0], strike(b.move, phase, T));
      him.set(his, [face + Math.PI, 0], h < 0 ? { ...back, from: flight('hover', T), mix: 0.7 } : { ...back, from: strike('high-block', 0.12, T), mix: clamp(h / 0.05) });
      if (h >= 0) {
        const c = add(mine, spun(REACH[b.reach ?? b.move].touch, face)), color = b.by === 'A' ? ORANGE : GREEN;
        fx.sparks(c, h, { count: 170, speed: 15, life: 0.75, color, seed: 60 + i, toward: spun([0, 2, 6], face) });
        fx.ring(c, spun([0, 0.1, 1], face), (5 + 3 * (i === 2)) * out(h / 0.35), 0.5, color, 1.4 * (1 - clamp(h / 0.35)), 0.06);
        if (h < 0.12) fx.glow(c, 2.6 + 9 * h, '#fff4e4', 1 * (1 - h / 0.12));
      }
      const fists = b.move === 'hook' ? 'fistL' : b.move === 'cross' ? 'fistR' : 'footR';
      if (h > -0.3 && h < 0.1) fx.glow(me.where(fists), 1.2, b.by === 'A' ? ORANGE : GREEN, 0.8);
      const a = y + 1.35 + 0.28 * Math.sin(T), r = lerp(4.9, 3.7, smooth(0, 3, T)) + 3.5 * smooth(3.45, 4.4, T);
      shoot(add(center, [r * Math.sin(a), -0.5 + 0.35 * T, r * Math.cos(a)]), add(lerp(center, his, i === 2 && h > 0 ? 0.4 * smooth(0, 0.5, h) : 0), [0, 0.35, 0]), 44, { span: 7, roll: 0.09 * Math.sin(T * 1.3), shake: 0.12, sun: [Math.sin(a - 0.7), 0.55, Math.cos(a - 0.7)] });
    },
    cannon(s) { cannon(s, 'over'); }, aim(s) { cannon(s + 0.9, 'aim'); }, blast(s) { cannon(s + 2.5, 'blast'); },
    fall(s) {
      lit(DARK);
      const path = (t) => curve([[-1.5, add(BRAWL, [0, 38, -4])], [0, add(BRAWL, [0, 3, -4])], [4, add(SPOT, [0, 7, -1])], [4.4, SPOT]], t), p = path(s);
      A.set(p, [0.4 + 0.75 * s, -0.4 - 0.5 * s, 0.35 * Math.sin(s * 1.3)], flight('tumble', s, { t: 0.55 + 0.3 * s / 4, gust: 1 }));
      S.hide();
      for (let j = 0; j < 5; j++) fx.band(Array.from({ length: 18 }, (_, i) => add(path(s - i * 0.035), [0.35 * Math.cos(j * 1.3 + i * 0.4), 0, 0.35 * Math.sin(j * 1.3 + i * 0.4)])), (u) => 0.06 + 0.2 * u, j < 2 ? GREEN : '#8fa4c8', (u) => 0.3 * (1 - u));
      for (let i = 0; i < 26; i++) { const q = add(p, [(wild(i) - 0.5) * 9, 2 + 13 * wild(i, 2) - 2 * s * wild(i, 5), (wild(i, 3) - 0.5) * 9]); stick(q, [s * 5 + i, s * 3 * wild(i), i], 0.34, i % 2 === 0); }
      for (let i = 0; i < 46; i++) { const a = wild(i, 7) * 6.28, r = 3 + 8 * wild(i, 8), yy = ((wild(i, 9) * 40 + s * 46) % 40) - 14; fx.streak(add(p, [r * Math.cos(a), yy, r * Math.sin(a)]), add(p, [r * Math.cos(a), yy + 3.4, r * Math.sin(a)]), 0.05, '#9fb4e0', 0.4); }
      const k = smooth(0, 4, s);
      shoot(add(p, [1.2 * Math.cos(s * 0.5), 4.3 - 0.7 * k, 2.1 * Math.sin(s * 0.5) + 1.2]), add(p, [0, -0.8, 0]), 58, { span: 7, roll: 0.3 * s, shake: 0.3, sun: [-0.6, 0.75, 0.4], rim: 1.4 });
    },
    brake(s) {
      lit(DARK);
      const h = s - 0.22, p = h < 0 ? add(SPOT, [0, 26 * -h / 0.22, 0]) : add(SPOT, [0, 0.35 * smooth(0, 1.6, h), 0]);
      A.set(p, [Math.PI - 0.55, 0], h < 0 ? flight('tumble', s, { t: 0.9 }) : flight('brake', s, { from: flight('tumble', s, { t: 0.9 }), mix: out(h / 0.18), gust: 1.1 - 0.5 * clamp(h) }));
      const g = [SPOT[0], 0.15, SPOT[2]];
      if (h < 0) fx.streak(add(p, [0, 16, 0]), p, 1.4, ORANGE, 1);
      else {
        fx.ring(g, [0, 1, 0], 24 * out(h / 0.9), 2.4, '#a8b4d0', 0.7 * (1 - clamp(h / 0.9))); fx.ring(g, [0, 1, 0], 18 * out(h / 0.6), 0.6, ORANGE, 1.4 * (1 - clamp(h / 0.6)), 0.05);
        fx.dust(g, h, { size: 15, life: 2.6, count: 110, k: 0.022 }); fx.sparks(g, h, { count: 160, speed: 17, life: 1.1, toward: [0, 5, 0], color: ORANGE });
        for (const w of ['fistL', 'fistR']) fx.glow(A.where(w), 0.7 + 0.4 * h, ORANGE, 0.6 * smooth(0.4, 1.4, h));
        fx.glow(add(p, [0, -0.5, 0]), 6, ORANGE, 0.2 * smooth(0.5, 1.6, h));
      }
      shoot([SPOT[0] - 4.3 + 0.3 * s, 0.5, SPOT[2] - 5.4 + 0.3 * s], [SPOT[0], h < 0 ? 3.6 : lerp(3, 2.1, smooth(0, 0.4, h)), SPOT[2]], 48, { span: 10, roll: -0.05, sun: [-0.7, 0.55, -0.7], warm: 2 });
    },
    climb(s) {
      lit(DARK);
      const h = s - 0.12, path = (t) => add(SPOT, [1.2 * Math.sin(t * 5), 120 * Math.max(0, t - 0.12) ** 1.35, 0]), p = path(s);
      if (h < 0) A.set(add(p, [0, -0.3, 0]), [Math.PI, 0], flight('launch', s, { t: 0.42 })); else A.set(p, [Math.PI + 0.3, 0.05], flight('launch', s, { t: 0.86, gust: 0.7 }));
      const g = [SPOT[0], 0.2, SPOT[2]];
      fx.trail((t) => path(Math.max(0.12, t)), s, 0.55, ORANGE, { wide: 1.5, k: 1.6 * clamp(h * 8) });
      fx.ring(g, [0, 1, 0], 26 * out(h / 0.9), 1.4, ORANGE, 1.4 * (1 - clamp(h / 0.9)), 0.04); fx.dust(g, h, { size: 17, life: 2, count: 100, k: 0.026 }); fx.sparks(g, h, { count: 200, speed: 20, life: 1.1, toward: [0, 12, 0], color: ORANGE, seed: 8 });
      const chase2 = Math.max(0, p[1] - 9);
      shoot(add(SPOT, [-2, 1 + chase2 * 0.98, -4.8]), add(p, [0, 1.2, 0]), 56, { span: 9, shake: 0.4, roll: 0.05 + 0.15 * s, sun: [-0.7, 0.55, -0.7] });
    },
    dive(s) {
      lit(DARK);
      const path = (t) => add(MEET, [2 * Math.sin(t * 2), 150 - 62 * t - 12 * t * t, 0]), p = path(s);
      along(S, (t) => add(path(t), [0, 0, -0.35 * t]), s, 'charge', s + 3);
      fx.trail(path, s, 0.6, GREEN, { wide: 1.4, k: 1.4 });
      for (let i = 0; i < 90; i++) { const a = i * 0.55 + s * 5, r = 1.8 + i * 0.045 + 0.3 * wild(i); stick(add(p, [r * Math.cos(a), 1.5 + i * 0.16, r * Math.sin(a)]), [s * 4 + i, a, 1.2], 0.6, i < 22); }
      for (let i = 0; i < 50; i++) { const a = wild(i, 7) * 6.28, r = 2.5 + 8 * wild(i, 8), yy = ((wild(i, 9) * 40 + s * 70) % 40) - 14; fx.streak(add(p, [r * Math.cos(a), yy, r * Math.sin(a)]), add(p, [r * Math.cos(a), yy + 4.5, r * Math.sin(a)]), 0.05, '#a8ffe0', 0.45); }
      shoot(add(p, [2.1 - 0.4 * s, -4.4 + 0.5 * s, 2.6]), add(p, [0, 0.7, 0]), 54, { span: 9, shake: 0.4, roll: 0.35 - 0.2 * s, sun: [0.5, 0.3, 0.8], warm: 2.6 });
    },
    closing(s) {
      lit(DARK);
      const up = (t) => add(MEET, [0, -66 * (1 - t / 1.05), 0]), down = (t) => add(MEET, [0, 66 * (1 - t / 1.05), 0]);
      A.set(up(s), [Math.PI / 2, 0], flight('launch', s, { t: 0.9, gust: 1 })); along(S, (t) => add(down(t), [0.001 * t, 0, 0]), s, 'charge', s);
      fx.trail(up, s, 0.9, ORANGE, { wide: 3.4, k: 1.7 }); fx.trail(down, s, 0.9, GREEN, { wide: 3.4, k: 1.7 });
      fx.glow(up(s), 9, ORANGE, 0.9); fx.glow(down(s), 9, GREEN, 0.9);
      for (let i = 0; i < 80; i++) stick(add(down(s), [2.2 * Math.cos(i * 0.6 + s * 6), 1 + i * 0.35, 2.2 * Math.sin(i * 0.6 + s * 6)]), [s * 4 + i, i, 1.2], 0.9);
      shoot(add(MEET, [-86 + 9 * s, 2, 62 - 5 * s]), add(MEET, [0, 0, 0]), lerp(52, 44, s), { span: 60, shake: 0.2, roll: 0.03 });
    },
    clash(s) {
      // Laid over on their sides, so they come together across the screen.
      const at = 0.7, T = slowed(s, 0.62, 2.1, 0.09), h = T - 0.627, real = s - at, tilt = 0.45, reach = spun(REACH.clash, Math.PI / 2), room = h < 0 ? 22 * -h : -0.02;
      lit(DARK);
      const me = add(add(MEET, reach, -0.5), [-room, -room * tilt, 0]), foe = add(add(MEET, reach, 0.5), [room, room * tilt, 0]);
      A.set(me, [Math.PI / 2, 0], flight('charge', T + 1)); S.set(foe, [-Math.PI / 2, 0], flight('charge', T + 2));
      fx.trail((t) => add(me, [-26 * (T - t) - 0.9, -26 * tilt * (T - t), 0]), T, 0.35, ORANGE, { wide: 0.9, k: 1.3 }); fx.trail((t) => add(foe, [26 * (T - t) + 0.9, 26 * tilt * (T - t), 0]), T, 0.35, GREEN, { wide: 0.9, k: 1.3 });
      for (let i = 0; i < 70; i++) { const a = i * 0.7 + T * 5, r = 1.7 + 0.05 * i, blown = 1 + 1.6 * out(Math.max(0, real) / 1.8, 2); stick(add(foe, [(1 + i * 0.11) * blown, r * Math.cos(a) * blown, r * Math.sin(a) * blown]), [T * 4 + i + real, a, 1.2], 0.62, i % 3 === 0); }
      if (real >= 0) {
        const c = lerp(A.where('fistR'), S.where('fistR'), 0.5), grow = out(real / 1.8, 2.4), k = 1 - clamp(real / 1.8);
        fx.glow(c, 1.3 + 2 * grow, '#ffffff', 1.1 * k + 0.35); fx.glow(add(c, [-0.8, 0, 0]), 6 * (0.4 + grow), ORANGE, 0.4 * k); fx.glow(add(c, [0.8, 0, 0]), 6 * (0.4 + grow), GREEN, 0.4 * k);
        for (let j = 0; j < 4; j++) { const q = grow * (1 - j * 0.17); fx.ring(c, [1, 0.3 * (j - 1.5), 0.25 * (j - 1)], 9.5 * q, 0.25 + 0.5 * k, j % 2 ? GREEN : ORANGE, 1.3 * k, 0.05); }
        for (const [color, d, seed] of [[ORANGE, 9, 5], [GREEN, -9, 6]]) fx.sparks(c, 0.02 + real * 0.32, { count: 200, speed: 19, life: 0.75, color, seed, toward: [d * -0.8, 0, 0], fall: 1, wide: 0.06 });
        for (let j = 0; j < 9; j++) { const a = j * 0.7 + Math.floor(s * 12), r = 2 + 3.5 * wild(j, Math.floor(s * 12)); fx.arc(c, add(c, [r * Math.cos(a), r * Math.sin(a), r * 0.6 * Math.sin(a * 2)]), s, j % 2 ? GREEN : ORANGE, { seed: j, wide: 0.05, k: 0.9 * k + 0.2 }); }
      }
      const a = lerp(-0.3, 0.3, smooth(0.3, 2.5, s));
      shoot(add(MEET, [6.4 * Math.sin(a), -0.7 + 0.4 * s, 6.4 * Math.cos(a)]), add(MEET, [0, 0.1, 0]), lerp(50, 42, smooth(0.5, 2.5, s)), { span: 8, roll: 0.12 - 0.06 * s, shake: real < 0 ? 0.25 : 0, sun: [-0.3, 0.6, 0.8] });
    },
    relight(s) {
      const c = MEET, wave = 330 * out(s / 2.2, 2);
      // (The middle of the lights is the tower, a block or two from the blow.)
      city.light([0, 1, 2, 3, 4, 5].map((r) => { const at = Math.max(0.12, 1.75 * ((r * 92) / 420)), on = smooth(at, at + 0.12, s), flick = s > at && s < at + 0.3 ? 0.6 + 0.6 * (Math.sin(s * 80 + r) > 0) : 1; return lerp(DARK, 2.1 * flick, on); }));
      if (s < 0.5) { fx.glow(c, 80 * (1 - s / 0.5) + 20, '#fff6e6', 1.5 * (1 - s / 0.5)); }
      fx.glow(c, 36, '#ffe0b8', 0.7 * Math.exp(-1.7 * s));
      fx.ring([c[0], 200, c[2]], [0, 1, 0], wave, 26, '#bfe8ff', 0.75 * (1 - clamp(s / 2.3))); fx.ring([c[0], 204, c[2]], [0, 1, 0], wave * 0.9, 5, ORANGE, 1.1 * (1 - clamp(s / 2.1)), 0.01); fx.ring(c, [0.4, 1, 0.2], wave * 0.75, 4, GREEN, 1.1 * (1 - clamp(s / 1.9)), 0.01);
      fx.sparks(c, s * 0.5, { count: 420, speed: 95, life: 1.25, seed: 12, color: '#ffd9a0', wide: 0.8, fall: 22 });
      const run2 = (t) => add(c, [-70 * t, 26 * t - 6 * t * t, -120 * t]);
      if (s > 0.25) { fx.trail((t) => run2(Math.max(0, t)), s, Math.min(0.9, s), GREEN, { wide: 2.6, k: 1.1 }); }
      A.hide(); S.hide();
      city.sign(s > 0.3 ? 1.3 : 0.06);
      const eye = [-190, 370, 290], dir = sub([10, 186, 40], eye), l = len(dir);
      // It comes down everywhere, some of it right past us.
      for (let i = 0; i < 150; i++) { const d = 5 + 60 * wild(i, 1) ** 1.6, p = add(eye, dir, d / l), x = (wild(i, 2) - 0.5) * d * 1.8, y = (wild(i, 3) * 2 - 0.4) * d * 0.9 + 4 - 12 * s; stick(add(p, [x * 0.9, y, -x * 0.42]), [s * 3 * wild(i, 4) + i, s * 2 + i, i], 1.1, i < 18); }
      shoot(add(eye, [-6 * s, -4 * s, -8 * s]), [10, 186, 40], 50, { span: 90, warm: 2.3 });
    },
    catch(s) {
      lit(1.6);
      const p = [AVENUE - 1, 122 - 0.3 * s, 96], h = s - 0.62;
      const reach = { clip: 'fly', flight: 'hover', time: s + 4, after: (k) => { const a = smooth(0.05, 0.6, s) * (1 - 0.35 * smooth(0.8, 1.7, s)); const arm = k.bone('armL').rot, fore = k.bone('foreL').rot; arm[0] = lerp(arm[0], -1.05, a); arm[2] = lerp(arm[2], 0.28, a); fore[0] = lerp(fore[0], -1.25, a); const head = k.bone('head').rot; head[0] += 0.12 * a; head[1] += 0.2 * a; } };
      A.set(p, [0.25, 0], reach); S.hide();
      const hand = add(A.where('palmL'), [0, 0.06, 0.05]);
      stick(h < 0 ? add(hand, [0.4 * -h, 14 * -h, 0.2 * -h]) : hand, h < 0 ? [s * 7, s * 5, 0.4] : [0.15, 0.35, 0.12], 0.3, true);
      if (h > 0) fx.glow(add(hand, [0, 0.05, 0]), 0.45, GREEN, 0.25 + 0.6 * Math.exp(-6 * h));
      for (let i = 0; i < 110; i++) { const x = (wild(i, 1) - 0.5) * 30, z = -2 - 34 * wild(i, 2), y = ((wild(i, 3) * 26 - 9 * s + 60) % 26) - 13; if (i < 100 || Math.abs(x) > 3) stick(add(p, [x, y, i < 100 ? z : 1.5]), [s * 3 * wild(i, 4) + i, s * 2 + i, i], 0.42, i > 100); }
      const f = A.where('chest');
      shoot(add(f, [0.75 - 0.1 * s, 0.28, 2.75 - 0.3 * s]), add(f, [0.12, 0.16, 0]), 36, { span: 4, sun: [0.75, 0.4, 0.7], rim: 1.7 });
    },
    spire(s) {
      lit(1.6);
      const top = [spire.x + spire.k * 11, spire.high + 1.1 + HIPS, spire.z + spire.k * 13.8];
      A.hide();
      S.set(top, [0.75, 0], { clip: 'idle', time: s + 2, gust: 0.8, after: (k) => { const arm = k.bone('armR').rot, fore = k.bone('foreR').rot; arm[0] = -0.75; arm[2] = -0.12; fore[0] = -1.75; k.bone('head').rot[0] += 0.16 - 0.2 * smooth(0.9, 1.4, s); } });
      const hand = add(S.where('fistR'), [0.02, 0.09, 0.03]);
      stick(hand, [0.2, 0.7, 0.25], 0.3, true); fx.glow(hand, 0.8, GREEN, 0.35 + 0.14 * Math.sin(s * 5));
      const f = S.where('chest'), u = smooth(0, 2, s);
      shoot(add(f, [2.0 - 0.25 * u, -0.45, 3.0 - 0.35 * u]), add(f, [-0.2, 0.02, 0]), 34, { span: 4, roll: -0.03, sun: [-0.85, 0.35, 0.6], rim: 2.2 });
    },
  };

  function cannon(s, view) {
    lit(DARK);
    const foe = add(BRAWL, [0, 15, 14]), me = add(BRAWL, [0, 8, 0]), y = Math.PI, fire = 2.7, h = s - fire, muzzle = add(foe, spun([0, 0.45, 1.6], y));
    const aim = sub(me, muzzle), n = 72, build = smooth(0.4, 1.8, s), charge = smooth(1.2, fire, s), dir = aim.map((v) => v / len(aim));
    S.set(add(foe, [0, 0.12 * Math.sin(s * 30) * (h > 0) , 0.7 * clamp(h * 6) * (h > 0)]), [y, -0.35 - 0.1 * build], strike('burst', lerp(0, 0.34, smooth(0.6, 1.4, s)), s + 5));
    // A gun three rings long, made of what he stole.
    const side = spun([1, 0, 0], y), up = [dir[1] * side[2] - dir[2] * side[1], dir[2] * side[0] - dir[0] * side[2], dir[0] * side[1] - dir[1] * side[0]];
    for (let i = 0; i < n; i++) {
      const band = i % 3, a = Math.floor(i / 3) / (n / 3) * 6.2832 + s * (band === 1 ? -1 : 1) * (1.2 + 7 * charge), R = [2.1, 1.7, 1.3][band], c = add(muzzle, dir, 0.4 + band * 1.15);
      const p = c.map((v, k) => v + R * (side[k] * Math.cos(a) + up[k] * Math.sin(a)));
      stick(lerp(orbit(i, n, foe, s + 9, 3, 1.4), p, build), lerp([s * 2 + i, i, s], [0, 0, a * Math.sign(-side[0] || 1)], build), 0.55, i % 3 === 0);
      if (charge > 0.3 && i % 6 === 0) fx.arc(p, add(muzzle, dir, 2.6), s, GREEN, { seed: i, wide: 0.04, k: charge });
    }
    const mouth = add(muzzle, dir, 2.7);
    fx.glow(mouth, 0.6 + 2.6 * charge * (h < 0 ? 1 : 1.5) + 0.25 * Math.sin(s * 70), GREEN, 1.2 * charge); fx.glow(mouth, 0.3 + 1.1 * charge, '#ffffff', 1.3 * charge);
    const hurt = h > 0.1;
    A.set(add(me, [0, -3 * into(Math.max(0, h - 0.1) / 1.6, 2), -5 * into(Math.max(0, h - 0.1) / 1.6, 2)]), [0, 0.25 - 0.3 * hurt], hurt ? flight('tumble', s, { t: 0.02 + 0.25 * (h - 0.1), from: flight('hover', s), mix: clamp((h - 0.1) / 0.06) }) : strike('high-block', 0.4 * smooth(1.6, 2.4, s), s));
    if (h > 0) {
      const chest = A.where('chest'), tip = lerp(mouth, chest, clamp(h / 0.1)), k = 1 - smooth(1.45, 1.8, h), beat = 1 + 0.14 * Math.sin(s * 83) + 0.08 * Math.sin(s * 131);
      const N = 16, line = Array.from({ length: N + 1 }, (_, i) => lerp(mouth, tip, i / N));
      fx.band(line, () => 3.4 * beat, GREEN, () => 0.6 * k); fx.band(line, () => 1.5 * beat, GREEN, () => 1.2 * k); fx.band(line, () => 0.62 * beat, '#ffffff', () => 1.8 * k);
      for (let j = 0; j < 4; j++) fx.band(line.map((p, i) => { const a = j * 1.57 + i * 0.9 - s * 26, w = 0.75 * Math.sin(i / N * Math.PI); return p.map((v, c) => v + w * (side[c] * Math.cos(a) + up[c] * Math.sin(a))); }), () => 0.12, '#c8ffe6', () => 1.3 * k);
      if (h > 0.1) { fx.glow(chest, 5 * beat, GREEN, k); fx.glow(chest, 2.2 * beat, '#ffffff', 1.2 * k); for (let j = 0; j < 6; j++) { const age = ((h - 0.1) + j * 0.1) % 0.6; fx.sparks(chest, age, { count: 34, speed: 15, life: 0.6, seed: 90 + j, color: GREEN, toward: dir.map((v) => v * 9), k: 1.6 * k }); } }
    }
    const [eye, look, fov] = { over: [[1.9 - 0.3 * s, -0.7, -3.9], [0.4, 5.6, 7], 46], aim: [[2.7 - 0.8 * s, 13.6, 6.2], [0.1, 15.2, 13], 50 - 3 * s], blast: [[11.2, 2.2 + 0.5 * h, 0.5], [0, 4.6, 4.4], 70] }[view];
    shoot(add(view === 'aim' ? BRAWL : me, eye), view === 'aim' ? add(BRAWL, look) : add(me, look), fov, { span: 12, shake: h > 0 && h < 1.6 ? 0.45 : 0, roll: -0.05, sun: [-0.7, 0.5, -0.6], warm: 2 });
  }

  function chase(T, view) {
    lit(DARK);
    const late = 0.17, his = run, mine = (t) => add(run(t - late), [1.6 * Math.sin(t * 2.1), 1.1 * Math.sin(t * 1.7) + 0.5, 0]);
    along(S, his, T, 'cruise', T + 2); along(A, mine, T, 'charge', T);
    fx.trail(his, T, 0.55, GREEN, { wide: 1.1 }); fx.trail(mine, T, 0.45, ORANGE, { wide: 1.1 });
    for (let i = 0; i < 60; i++) { const p = his(T - 0.04 - i * 0.0055); stick(add(p, [1.5 * Math.cos(i * 0.9 + T * 6), 1.3 * Math.sin(i * 0.9 + T * 6), 0]), [T * 5 + i, i, 1.2], 0.5, i % 3 === 0); }
    // Some of it he throws back.
    for (let i = 0; i < 9; i++) {
      const go = 0.6 + i * 0.78, h = T - go, from = his(go), to = add(mine(go + 0.34), [(wild(i, 6) - 0.5) * 3.4, 1.2 + wild(i, 7) * 1.6, 0]);
      if (h > 0 && h < 0.6) { const p = lerp(from, to, h / 0.34), q = lerp(from, to, h / 0.34 - 0.25); stick(p, [T * 12, 0, T * 9], 0.75, true); fx.streak(q, p, 0.3, GREEN, 1.1); }
      const side = i % 2 ? 1 : -1, wall = [AVENUE + side * 13.8, to[1] + 2, to[2] - 8];
      fx.sparks(wall, h - 0.5, { count: 60, speed: 11, life: 0.8, color: '#ffb060', seed: 30 + i, toward: [-side * 6, 2, 0] });
    }
    const a = his(T), b = mine(T), mid = lerp(a, b, 0.5);
    if (view === 'front') {
      const e = run(T + 0.085);
      shoot(add(e, [2.9 - 1.5 * T, 0.9 + 0.35 * T, 1.2]), lerp(mid, a, 0.62), 40, { span: 11, shake: 0.35, roll: 0.16 * Math.sin(T * 1.8), sun: [0.5, 0.6, 0.75] });
    } else if (view === 'street') {
      // Off one side of the street: they come at us, go by, and are gone.
      const eye = [AVENUE - 9.4, 2.1, 8], look = lerp(mid, a, 0.4);
      shoot(eye, T > 4.55 ? lerp(look, run(4.75), 0.3) : look, lerp(13, 62, smooth(3.0, 3.75, T)) - 44 * smooth(3.95, 5, T), { span: 14, shake: 1.6 * Math.exp(-(((T - 3.75) / 0.28) ** 2)), roll: 0.05, sun: [-0.6, 0.55, -0.6] });
      const wake = T - 3.72;
      fx.dust([AVENUE, 0.3, 4], wake, { size: 11, life: 1.6, count: 70, k: 0.034 });
    } else {
      const e = mine(T - 0.075);
      shoot(add(e, [-1.3 + 0.5 * (T - 5), 1.2, -0.9]), lerp(run(T + 0.22), b, 0.18), 58, { span: 10, shake: 0.4, roll: 0.22 * Math.sin(T * 2 + 1), sun: [-0.6, 0.6, -0.7] });
    }
  }

  const shotAt = (t) => SHOTS.find((s) => t >= s.from - 1e-6 && t < s.to - 1e-6) ?? SHOTS.at(-1);
  return {
    shotAt,
    /** Puts everything where it is `t` seconds in; returns the shot. */
    seek(t) {
      now = t;
      const shot = shotAt(t);
      for (const s of sticks) s.visible = false;
      used = close = 0;
      hemi.intensity = 0.9;
      city.sign(t < 9 ? 1 : t < 53.5 ? 0.06 : 1.3);
      A.hide(); S.hide();
      fx.begin();
      DRAW[shot.name](t - shot.from);
      fx.end();
      return shot;
    },
  };
}
