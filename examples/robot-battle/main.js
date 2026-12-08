/**
 * Madness Arena: Claude against OpenAI, two minutes, scripted.
 *
 * Everything on screen is the engine's: the robot (people/robot), its martial clips (people/human/martial),
 * the Madness Sword and Dagger and the baseball bat (weapons), the dungeon's flagstones, bricks and torches,
 * Slimey's lava pit, the arena mood's light, and the effects module's sparks and confetti.
 *
 * The fight is a pure function of time: `renderFrame(t)` poses everything for second `t` of the film, so any
 * frame can be drawn on its own and the video can be rendered in parallel.
 */
import * as GFX from '../../src/gfx/index.js';
import { createStage } from '../../src/stage.js';
import { createRobot } from '../../src/people/robot.js';
import * as W from '../../src/weapons/index.js';
import arenaMood from '../../src/moods/arena.js';
import { createEffects, CONFETTI } from '../../src/effects.js';
import { buildArena, PLATFORM } from './arena.js';
import { FPS, DURATION, TRACKS, EXCHANGES, CAPTIONS, SHOTS, MOVE_K, EXTRA_EVENTS, WEAPON_DROP_T } from './script.js';

const host = document.getElementById('game');
const stage = await createStage(host, { pixelRatio: 1, fixtures: 6, shadowSize: 2048, backdrop: '#060508' });
try { stage.setMood(arenaMood); } catch (e) { console.warn('mood', e.message); }
stage.hemi.intensity = 1.0;
stage.key.intensity = 1.5;
stage.key.color.set('#fff0e0');
if (stage.lantern) stage.lantern.visible = false;

const arena = buildArena();
stage.scene.add(arena.group);
const fx = createEffects(GFX, stage.scene);

// ———————————————————————————————————————————— fighters

const C = createRobot(GFX, { color: '#f08a5d', trim: '#f6efe3', frame: 'copper', accent: '#ffd9b8' });
C.hold(W.createMadnessSword(GFX), { hand: 'R' });
C.hold(W.createMadnessDagger(GFX), { hand: 'L' });
C.setStyle({ stance: 'fencing', attack: 'slash' });

const O = createRobot(GFX, { build: 'heavy', color: '#fbfbfa', trim: '#0c0c0e', frame: 'steel', accent: '#10a37f' });
const bat = W.createBaseballBat(GFX);
O.hold(bat, { hand: 'R' });
O.setStyle({ stance: 'batter', attack: 'swing' });
let batHeld = true;

for (const r of [C, O]) {
  stage.scene.add(r.group);
  r.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
}

// ———————————————————————————————————————————— curves

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** A smooth curve through [time, value] keys (monotone between them: no overshoot). */
function curve(keys) {
  const n = keys.length;
  const m = keys.map(([t, v], i) => {
    if (i === 0 || i === n - 1) return 0;
    const a = v - keys[i - 1][1], b = keys[i + 1][1] - v;
    if (a * b <= 0) return 0;
    return (keys[i + 1][1] - keys[i - 1][1]) / (keys[i + 1][0] - keys[i - 1][0]);
  });
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (keys[i + 1][0] < t) i++;
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1];
    const h = t1 - t0, s = (t - t0) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * h * m[i + 1];
  };
}
const dT = curve(TRACKS.d), phiT = curve(TRACKS.phi), cxT = curve(TRACKS.cx), czT = curve(TRACKS.cz), biasT = curve(TRACKS.bias);
const sideT = curve(TRACKS.side); // how far each is pushed sideways off the axis (lunges, sidesteps)

function places(t) {
  const d = dT(t), phi = phiT(t), bias = biasT(t), side = sideT(t);
  const ux = Math.cos(phi), uz = Math.sin(phi), nx = -uz, nz = ux;
  const c = { x: cxT(t), z: czT(t) };
  return {
    C: { x: c.x - ux * d * (0.5 + bias) + nx * side, z: c.z - uz * d * (0.5 + bias) + nz * side },
    O: { x: c.x + ux * d * (0.5 - bias) - nx * side, z: c.z + uz * d * (0.5 - bias) - nz * side },
  };
}

// Where each fighter has walked to by time t (for the stride), tabled once.
const STEP = 1 / 48;
const walked = { C: [0], O: [0] };
{
  let prev = places(0);
  for (let i = 1; i <= DURATION / STEP; i++) {
    const p = places(i * STEP);
    for (const k of ['C', 'O']) walked[k].push(walked[k][i - 1] + Math.hypot(p[k].x - prev[k].x, p[k].z - prev[k].z));
    prev = p;
  }
}
const walkedAt = (k, t) => {
  const f = clamp(t / STEP, 0, walked[k].length - 1.001), i = Math.floor(f);
  return lerp(walked[k][i], walked[k][i + 1], f - i);
};
const STRIDE = { walk: (2.0 * 2 * Math.PI) / 9, run: (3.3 * 2 * Math.PI) / 15 };

// ———————————————————————————————————————————— acts and events

/** Every move of the fight: what each fighter does and when, and what lands. */
const acts = { C: [], O: [] };
const events = [];
const strikeAt = (move) => MOVE_K[move] ?? 0.4;
const other = (k) => (k === 'C' ? 'O' : 'C');
const stanceOf = (k, t) => (k === 'C' ? 'fencing' : (t < WEAPON_DROP_T ? 'batter' : 'muaythai'));

for (const e of EXCHANGES) {
  const { t, by, move, dur, out, dmg = 0 } = e;
  const tc = t + dur * (e.k ?? strikeAt(move));
  acts[by].push({ t0: t, t1: t + dur, kind: 'attack', move });
  const def = other(by);
  const parryMove = def === 'C' ? 'parry' : (tc < WEAPON_DROP_T ? 'parry' : 'high-block');
  if (out === 'clash') {
    acts[def].push({ t0: tc - 0.3, t1: tc + 0.5, kind: 'attack', move: e.block ?? parryMove });
    events.push({ t: tc, kind: 'clash', by, big: e.big ?? 0 });
  } else if (out === 'hit') {
    acts[def].push({ t0: tc, t1: tc + (e.react ?? 0.6), kind: 'hit' });
    events.push({ t: tc, kind: 'hit', by, to: def, dmg, big: e.big ?? 0 });
  } else if (out === 'ko') {
    acts[def].push({ t0: tc, t1: tc + (e.react ?? 1.6), kind: 'ko', hold: e.hold ?? 0 });
    events.push({ t: tc, kind: 'hit', by, to: def, dmg, big: e.big ?? 1 });
  } else if (out === 'miss') {
    events.push({ t: tc, kind: 'whoosh', by });
  }
}
for (const a of EXTRA_EVENTS) {
  if (a.act) acts[a.who].push({ t0: a.t, t1: a.t1, ...a.act });
  if (a.event) events.push({ t: a.t + (a.at ?? 0), ...a.event });
}
for (const k of ['C', 'O']) acts[k].sort((a, b) => a.t0 - b.t0);
events.sort((a, b) => a.t - b.t);
window.EVENTS = events;

// Health: each landed blow takes its damage off over a third of a second.
const hpOf = (who, t) => {
  let hp = 100;
  for (const e of events) if (e.dmg && e.to === who) hp -= e.dmg * ease((t - e.t) / 0.35);
  return Math.max(0, hp);
};

// ———————————————————————————————————————————— posing

const FADE = 0.16;

function specAt(k, t, pl) {
  const stance = stanceOf(k, t);
  const act = acts[k].findLast?.((a) => t >= a.t0 && t < a.t1) ?? [...acts[k]].reverse().find((a) => t >= a.t0 && t < a.t1);
  if (act) {
    const u = (t - act.t0) / (act.t1 - act.t0);
    switch (act.kind) {
      case 'attack': return { sig: `a-${act.move}-${act.t0}`, clip: 'attack', attack: act.move, stance, t: u, time: t };
      case 'hit': return { sig: `h-${act.t0}`, clip: 'hit', t: u, time: t };
      case 'ko': return { sig: `k-${act.t0}`, clip: 'ko', t: u, time: t };
      case 'rise': return { sig: `r-${act.t0}`, clip: 'ko', t: 1 - u, time: t };
      case 'win': return { sig: `w-${act.t0}`, clip: 'win', t: u, time: t };
      case 'bow': return { sig: `b-${act.t0}`, clip: 'bow', bow: act.bow ?? 'rei', t: u, time: t };
      case 'yell': return { sig: `y-${act.t0}`, clip: 'yell', t: t - act.t0, time: t };
      case 'stance': return { sig: `s-${act.stance}`, clip: 'stance', stance: act.stance, time: t };
    }
  }
  // Held down after a knock-out, until something else is done with him.
  const last = [...acts[k]].reverse().find((a) => a.t1 <= t && (a.kind === 'ko' || a.kind === 'rise'));
  if (last && last.kind === 'ko' && !acts[k].some((a) => a.kind === 'rise' && a.t0 >= last.t1 && a.t0 <= t)) {
    return { sig: `k-${last.t0}`, clip: 'ko', t: 1, time: t };
  }
  const q0 = places(Math.max(0, t - 0.05))[k], q1 = places(t + 0.05)[k];
  const speed = Math.hypot(q1.x - q0.x, q1.z - q0.z) / 0.1;
  if (speed > 0.3) {
    const s = walkedAt(k, t);
    if (speed > 2.4) return { sig: 'run', clip: 'run', time: ((s / STRIDE.run + 0.63) * 2 * Math.PI) / 15, speed: 1 };
    return { sig: 'walk', clip: 'walk', time: ((s / STRIDE.walk) * 2 * Math.PI) / 9, speed: 1 };
  }
  return { sig: `s-${stance}`, clip: 'stance', stance, time: t };
}

function poseOf(k, t) {
  const now = specAt(k, t);
  // Crossfade over the first FADE seconds after the last change of what he is doing.
  const edges = [];
  for (const a of acts[k]) { edges.push(a.t0, a.t1); }
  const b = edges.filter((e) => e <= t && t - e < FADE).sort((x, y) => y - x)[0];
  if (b !== undefined) {
    const before = specAt(k, b - 1e-3);
    if (before.sig !== now.sig) return { ...now, from: before, mix: ease((t - b) / FADE) };
  }
  return now;
}

// ———————————————————————————————————————————— effects

const sparkGeo = new GFX.BoxGeometry(0.012, 0.012, 0.11);
const sparkMat = {
  white: new GFX.MeshBasicMaterial({ color: new GFX.Color('#fff4c8'), toneMapped: false }),
  claude: new GFX.MeshBasicMaterial({ color: new GFX.Color('#ff9a5a'), toneMapped: false }),
  openai: new GFX.MeshBasicMaterial({ color: new GFX.Color('#5ff0c0'), toneMapped: false }),
};
const confettiGeo = new GFX.BoxGeometry(0.16, 0.012, 0.1);
const confettiMats = CONFETTI.map((c) => new GFX.MeshBasicMaterial({ color: new GFX.Color(c), toneMapped: false, side: GFX.DoubleSide }));

let shakeEvents = [];
function fire(e, pl) {
  const a = pl.C, b = pl.O;
  const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  let at, mats = [sparkMat.white];
  if (e.kind === 'clash') {
    at = [mid.x, 1.25, mid.z];
    mats = [sparkMat.white, sparkMat.claude, sparkMat.openai];
  } else if (e.kind === 'hit') {
    const p = pl[e.to];
    at = [p.x, 1.25, p.z];
    mats = [sparkMat.white, e.to === 'C' ? sparkMat.openai : sparkMat.claude];
  } else if (e.kind === 'burst') {
    const p = pl[e.who];
    at = [p.x, 1.2, p.z];
    mats = [sparkMat[e.color ?? 'white']];
  } else if (e.kind === 'confetti') {
    const p = pl.C;
    fx.burst({
      at: [p.x, 1.9, p.z], count: 160, speed: 5.5, up: 7, life: 3.2, lifeSpread: 1.6, spin: 9, floaty: 0.35, drag: 0.5, bounce: 0.1,
      mesh: (i) => new GFX.Mesh(confettiGeo, confettiMats[i % confettiMats.length]),
    });
    return;
  } else return;
  const big = (e.big ?? 0) + (e.kind === 'hit' ? 1 : 0);
  fx.burst({
    at, count: 26 + big * 22, speed: 3.2 + big * 1.6, up: 2.5 + big, life: 0.45 + big * 0.12, lifeSpread: 0.4, scale: [0.6, 1.6],
    spin: 0, bounce: 0.45, floaty: 0.8,
    mesh: (i) => new GFX.Mesh(sparkGeo, mats[i % mats.length]),
  });
  if (e.kind === 'hit' && big > 1 || e.big > 1) fx.ring(at[0], 0.03, at[2], { color: e.to === 'C' ? '#5ff0c0' : '#ff9a5a', reach: 3 + big, life: 0.6 });
  if (e.kind === 'clash' || e.kind === 'hit') shakeEvents.push({ t: e.t, amp: 0.04 + 0.05 * big });
}

let lastEventT = -1;
let lastFxT = 0;
function advanceFx(t, step = 1 / FPS) {
  // Run the effects up to t in fixed steps, firing what falls due.
  while (lastFxT < t - 1e-6) {
    const next = Math.min(t, lastFxT + step);
    for (const e of events) if (e.t > lastEventT && e.t <= next + 1e-6) fire(e, places(e.t));
    lastEventT = Math.max(lastEventT, next);
    fx.update(next - lastFxT);
    lastFxT = next;
  }
}

// ———————————————————————————————————————————— the bat, knocked loose

const batFlight = (() => {
  const T = WEAPON_DROP_T;
  return (t, pl) => {
    const s = t - T;
    const o = pl.O, c = pl.C;
    const dx = o.x - c.x, dz = o.z - c.z, l = Math.hypot(dx, dz) || 1;
    const vx = (dx / l) * 2.6 + (-dz / l) * 1.2, vz = (dz / l) * 2.6 + (dx / l) * 1.2, vy = 5.2, g = 18;
    const x0 = o.x, y0 = 1.4, z0 = o.z;
    const land = (vy + Math.sqrt(vy * vy + 2 * g * y0)) / g;
    if (s < land) return { x: x0 + vx * s, y: y0 + vy * s - 0.5 * g * s * s, z: z0 + vz * s, spin: s * 14 };
    const r = s - land;
    const slide = 1 - Math.exp(-r * 4);
    return { x: x0 + vx * (land + slide * 0.25), y: 0.045, z: z0 + vz * (land + slide * 0.25), spin: land * 14 + r * 3 * Math.exp(-r * 2.5) };
  };
})();

// ———————————————————————————————————————————— camera

function shotAt(t) {
  let s = SHOTS[0];
  for (const x of SHOTS) if (t >= x[1]) s = x;
  return s;
}

const SHAKE = { amp: 0 };
function placeCamera(t, pl) {
  const s = shotAt(t);
  const [type, t0] = s;
  const next = SHOTS.find((x) => x[1] > t0);
  const t1 = next ? next[1] : DURATION;
  const u = ease((t - t0) / Math.max(0.01, t1 - t0));
  const lin = clamp((t - t0) / Math.max(0.01, t1 - t0), 0, 1);
  const mid = { x: (pl.C.x + pl.O.x) / 2, z: (pl.C.z + pl.O.z) / 2 };
  const theta = Math.atan2(pl.O.z - pl.C.z, pl.O.x - pl.C.x);
  let pos, look;
  if (type === 'axis') {
    // [type, t0, az0, az1, el0, el1, d0, d1, lookY, who?]
    const [, , az0, az1, el0, el1, d0, d1, ly, who] = s;
    const az = theta + lerp(az0, az1, lin) * Math.PI / 180, el = lerp(el0, el1, lin) * Math.PI / 180, d = lerp(d0, d1, u);
    const f = who ? pl[who] : mid;
    pos = [f.x + Math.cos(az) * Math.cos(el) * d, ly + Math.sin(el) * d, f.z + Math.sin(az) * Math.cos(el) * d];
    look = [f.x, ly, f.z];
  } else if (type === 'orbit') {
    // [type, t0, cx, cz, az0, az1, r0, r1, h0, h1, lookY]
    const [, , cx, cz, az0, az1, r0, r1, h0, h1, ly] = s;
    const az = lerp(az0, az1, lin) * Math.PI / 180, r = lerp(r0, r1, lin);
    pos = [cx + Math.cos(az) * r, lerp(h0, h1, lin), cz + Math.sin(az) * r];
    look = [cx, ly, cz];
  } else if (type === 'rel') {
    // [type, t0, who, [ox, oy, oz] local to who (x his left, z forward), [lx, ly, lz], drift]
    const [, , who, off, lk, drift = [0, 0, 0]] = s;
    const p = pl[who], q = pl[other(who)];
    const yaw = Math.atan2(q.x - p.x, q.z - p.z);
    const loc = (v) => {
      const x = v[0] + drift[0] * lin, y = v[1] + drift[1] * lin, z = v[2] + drift[2] * lin;
      return [p.x + Math.cos(yaw) * x + Math.sin(yaw) * z, y, p.z - Math.sin(yaw) * x + Math.cos(yaw) * z];
    };
    pos = loc(off);
    look = loc(lk);
    if (s.walk) { /* nothing */ }
  } else if (type === 'follow') {
    // [type, t0, who, [ox, oy, oz] in world axes from him, lookY]
    const [, , who, off, ly] = s;
    const p = pl[who];
    pos = [p.x + off[0], off[1], p.z + off[2]];
    look = [p.x, ly, p.z];
  }
  // Keep the camera inside the ring.
  const r = Math.hypot(pos[0], pos[2]);
  if (r > 10.6) { pos[0] *= 10.6 / r; pos[2] *= 10.6 / r; }
  // Shake from the blows, decaying.
  let amp = 0;
  for (const e of shakeEvents) { const age = t - e.t; if (age >= 0 && age < 0.5) amp += e.amp * (1 - age / 0.5) ** 2; }
  const n = (a) => Math.sin(t * a) * Math.cos(t * a * 1.7);
  pos[0] += amp * n(61) + 0.012 * Math.sin(t * 1.3); pos[1] += amp * n(53) + 0.01 * Math.sin(t * 0.9); pos[2] += amp * n(47);
  stage.camera.position.set(...pos);
  stage.camera.lookAt(...look);
  stage.camera.updateMatrixWorld();
  return mid;
}

// ———————————————————————————————————————————— the film

const $ = (id) => document.getElementById(id);
const hudTitle = $('title'), hudSub = $('sub'), hudCap = $('caption'), fade = $('fade');
const fillC = $('fillC'), fillO = $('fillO');

function hud(t) {
  fillC.style.transform = `scaleX(${hpOf('C', t) / 100})`;
  fillO.style.transform = `scaleX(${hpOf('O', t) / 100})`;
  const show = (el, text, t0, t1, rise = 0.4) => {
    el.textContent = text;
    el.style.opacity = clamp(Math.min((t - t0) / rise, (t1 - t) / rise), 0, 1);
  };
  for (const c of CAPTIONS) {
    if (t >= c.t0 && t < c.t1) {
      const el = c.type === 'title' ? hudTitle : c.type === 'sub' ? hudSub : hudCap;
      if (c.color) el.style.color = c.color; else el.style.color = '#fff';
      if (c.size) el.style.fontSize = `${c.size}px`;
      show(el, c.text, c.t0, c.t1, c.rise);
    }
  }
  for (const [el, type] of [[hudTitle, 'title'], [hudSub, 'sub'], [hudCap, 'cap']]) {
    if (!CAPTIONS.some((c) => (c.type ?? 'cap') === type && t >= c.t0 && t < c.t1)) el.style.opacity = 0;
  }
  const f = Math.max(clamp(1 - t / 1.2, 0, 1), clamp((t - (DURATION - 1.4)) / 1.4, 0, 1));
  fade.style.opacity = f;
}

// ———————————————————————————————————————————— lights

const torchSpots = arena.flames;
function lights(t, mid) {
  const fl = stage.fixtureLights;
  // The four torches nearest the fight.
  const order = torchSpots.map((p, i) => ({ p, i, d: Math.hypot(p[0] - mid.x, p[2] - mid.z) })).sort((a, b) => a.d - b.d).slice(0, 4);
  order.forEach(({ p, i }, k) => {
    fl[k].position.set(p[0], p[1] + 0.2, p[2]);
    fl[k].color.set('#ff9a50');
    fl[k].distance = 20;
    fl[k].intensity = 9 * arena.flicker(t, i * 1.91);
  });
  fl[4].position.set(mid.x - 6, 4.5, mid.z + 1);
  fl[4].color.set('#ff8a50');
  fl[4].distance = 18;
  fl[4].intensity = 6;
  fl[5].position.set(mid.x + 6, 4.5, mid.z - 1);
  fl[5].color.set('#20e0a8');
  fl[5].distance = 18;
  fl[5].intensity = 6;
  stage.target.set(mid.x, 1, mid.z);
  stage.look();
}

// ———————————————————————————————————————————— one frame

function setBatState(t, pl) {
  const should = t < WEAPON_DROP_T;
  if (should && !batHeld) { O.hold(bat, { hand: 'R' }); batHeld = true; }
  if (!should && batHeld) {
    O.release('R');
    batHeld = false;
    stage.scene.add(bat.group);
  }
  if (!should) {
    const b = batFlight(t, pl);
    bat.group.position.set(b.x, b.y, b.z);
    bat.group.rotation.set(0, 0, 0);
    const lying = ease(clamp((t - WEAPON_DROP_T - 0.6) / 0.3, 0, 1));
    bat.group.rotation.set(0, 1.0, lerp(b.spin, Math.PI / 2 + Math.round((b.spin - Math.PI / 2) / (2 * Math.PI)) * 2 * Math.PI, lying));
    bat.group.visible = true;
  }
}

window.renderFrame = (t, { draw = true, render = true } = {}) => {
  const pl = places(t);
  advanceFx(t);
  setBatState(t, pl);
  const tp = performance.now();
  for (const [k, r] of [['C', C], ['O', O]]) {
    const q = pl[k], other = pl[k === 'C' ? 'O' : 'C'];
    r.group.position.set(q.x, 0, q.z);
    r.group.rotation.y = Math.atan2(other.x - q.x, other.z - q.z);
    r.group.visible = t >= 2.6;
    if (draw && r.group.visible) r.pose(poseOf(k, t));
  }
  window.__pose = performance.now() - tp;
  if (!draw || !render) return;
  arena.update(t);
  const mid = placeCamera(t, pl);
  lights(t, mid);
  placeCamera(t, pl);
  hud(t);
  const tr = performance.now();
  stage.render();
  window.__render = performance.now() - tr;
};

/** Brings the effects up to date as of `t` without drawing, so a render can start part-way through. */
window.warmUp = (t) => {
  lastEventT = Math.max(-1, t - 2.5 - 1e-3);
  lastFxT = Math.max(0, t - 2.5);
  shakeEvents = [];
  while (lastFxT < t - 1e-6) {
    const next = Math.min(t, lastFxT + 1 / FPS);
    for (const e of events) if (e.t > lastEventT && e.t <= next + 1e-6) fire(e, places(e.t));
    lastEventT = next;
    fx.update(next - lastFxT);
    lastFxT = next;
  }
  // Pose once a little before, so the arms' reach starts from near where it should be.
  for (let s = Math.max(0, t - 0.4); s < t; s += 1 / FPS) window.renderFrame(s, { draw: true, render: false });
};

window.FPS = FPS; window.DURATION = DURATION;
window.stage = stage; window.arena = arena;
window.__ok = 'ready';
