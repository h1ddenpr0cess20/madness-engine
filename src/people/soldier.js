import { ATHLETE_FIGURES, createAthlete } from './athlete.js';
import { add, cross, lerp, sub, unit } from './athlete/body.js';
import { clamp, smooth } from './athlete/cloth.js';
import { about, between, createLimbs, frame, square, times, turn } from './athlete/limbs.js';
import { createBoth } from './athlete/both.js';
import { createRoom } from './athlete/room.js';
import { PARTS, SOLDIER_COLORS, SOLDIER_GEAR } from './soldier/gear.js';

export const SOLDIER_FIGURES = ATHLETE_FIGURES;
export { SOLDIER_COLORS, SOLDIER_GEAR };

const KIT = { Undershirt: '#4b4a3c', Belt: '#3a3527', Grip: '#23221e', Soles: '#26231d' };
/** Whose army: finished colors, none of them anybody's in particular. */
export const SOLDIER_ARMIES = Object.freeze(Object.fromEntries(Object.entries({
  Green: { Base: '#6f7050', Patch: '#46512f', Dark: '#2e2b20', Vest: '#54573d', Webbing: '#454830', Pouches: '#5b5d42', Helmet: '#4a4e38', Gloves: '#57533c', Boots: '#6b5638', Pads: '#33352b' },
  Gray: { Base: '#83888c', Patch: '#5d656d', Dark: '#34393f', Vest: '#474d54', Webbing: '#373c42', Pouches: '#50565d', Helmet: '#454b52', Gloves: '#3b3f44', Boots: '#2a2928', Pads: '#23262a' },
  Desert: { Base: '#b59d74', Patch: '#8e7450', Dark: '#5b4a35', Vest: '#8b7853', Webbing: '#76653f', Pouches: '#94805a', Helmet: '#86734f', Gloves: '#7d6a48', Boots: '#8a6c44', Pads: '#5a4c36' },
  Snow: { Base: '#e2e5e6', Patch: '#b9c0c4', Dark: '#6d757a', Vest: '#c3c8ca', Webbing: '#9aa1a5', Pouches: '#cdd1d2', Helmet: '#c9cdcf', Gloves: '#6a7075', Boots: '#4a4744', Pads: '#7b8286' },
}).map(([k, v]) => [k, Object.freeze({ ...KIT, ...v })])));
/** Who is who in a squad. */
export const SOLDIER_ROLES = Object.freeze({
  Rifleman: { gear: { Pouches: 'Rifle', Radio: 'None', Helmet: 'Cover' } },
  Sergeant: { gear: { Pouches: 'Rifle', Radio: 'On', Helmet: 'Cover' } },
  Medic: { gear: { Pouches: 'Medic', Radio: 'None', Helmet: 'Cover' } },
});

/** How far his arm's surface is from its bones, in sleeves: at the elbow, the wrist and the knuckles. */
const THICK = [0.056, 0.042, 0.035];

/** What he does with a rifle: how long, and what his legs are at meanwhile. */
const DRILL = Object.freeze({
  ready: { seconds: 4, under: 'idle' }, aim: { seconds: 4, under: 'idle' }, fire: { seconds: 0.36, under: 'idle' }, kneel: { seconds: 4, under: 'idle' }, 'kneel fire': { seconds: 0.36, under: 'idle' },
  march: { seconds: null, under: 'walk' }, charge: { seconds: null, under: 'run' }, advance: { seconds: null, under: 'walk' }, empty: { seconds: 3.2, under: 'idle' }, attention: { seconds: 4, under: 'idle' },
});
export const SOLDIER_DRILL = Object.freeze(Object.keys(DRILL));

/** Between two ways of holding it: { at, dir, up }, `t` of the way. */
const blend = (a, b, t) => ({ at: lerp(a.at, b.at, t), dir: unit(lerp(a.dir, b.dir, t)), up: unit(lerp(a.up, b.up, t)) });

/**
 * A soldier: a hero's body (createHero) in fatigues, a plate carrier and a helmet, as the football player is in his pads. Given a rifle (`hold`,
 * weapons/rifle.js) he carries it in both hands through whatever he does, and has a drill of his own (SOLDIER_DRILL): ready, aim, fire, kneel, march,
 * charge, advance, empty, attention.
 * @param {object} options `figure`; `army`, one of SOLDIER_ARMIES; and any part of the design.
 */
export async function createSoldier(GFX, options = {}) {
  const { army = 'Green', ...wanted } = options;
  if (!Object.hasOwn(SOLDIER_ARMIES, army)) throw new RangeError(`soldier: no army ${army}; choose ${Object.keys(SOLDIER_ARMIES).join(', ')}`);
  const { player, outfit, start } = await createAthlete(GFX, { name: 'soldier', who: 'soldier', gear: SOLDIER_GEAR, parts: PARTS, teams: SOLDIER_ARMIES, positions: SOLDIER_ROLES, build: { Muscle: 0.08, Mass: 0.04 } }, { ...wanted, team: army });
  const hero = { ...player }, k = player.skeleton, limbs = createLimbs(k), { id, pivot, hands, worldTurn, through, reach, curl, stand } = limbs, s = pivot('armL')[1] / 1.524, root = player.group.children[0], place = new GFX.Matrix4();
  const room = createRoom(limbs, k, THICK); limbs.keepOut(room); const both = createBoth(k, room), grips = () => Boolean(hero.held('R')?.handling && !hero.held('L'));
  let rifle = null, last = {};

  /** `how` it is held, moved off his chest until it, and the hands on it, are clear of what he wears. */
  function off({ at, dir, up }) {
    const Z = unit(dir), Y = square(up, Z), F = [cross(Y, Z), Y, Z], ahead = worldTurn(id('chest'))[2], { grip, forend, butt } = rifle.points;
    // (Thicker at the hands, which are round it.)
    const points = [[grip, 0.062], [forend, 0.062], [lerp(grip, forend, 0.5), 0.03], [butt, 0.03], [[0, -0.16, 0.12], 0.02]];
    for (let n = 0; n < 12 && room.ready; n++) { const deep = Math.max(...points.map(([p, r]) => room.into(add(at, turn(F, p.map((v) => v * s))), r * s)?.deep ?? 0)); if (deep < 0.001) break; at = add(at, ahead, deep * 1.05); }
    return { at, dir, up };
  }

  /** How far off the handguard, and off the pistol grip, a point in the rifle's frame is. */
  const guard = ([x, y, z]) => Math.hypot(Math.hypot(x, y - 0.036) - 0.0265 > 0 ? Math.hypot(x, y - 0.036) - 0.0265 : 0, Math.max(0, 0.148 - z, z - 0.388)), grip = ([x, y, z]) => { const t = clamp((-0.01 - y) / 0.086, 0, 1), q = Math.hypot(x / 0.0128, (z + 0.002 + 0.028 * t) / 0.02, Math.max(0, -0.1 - y) / 0.0128); return (q - 1) * 0.0128 * (1 + 0.4 * Math.min(1, Math.abs(z + 0.002 + 0.028 * t) / 0.02)); };
  /** Closes hand `m` on the rifle at `at`, turned by `F`: every finger until it touches; the one on the trigger lies along the side of it until it is wanted. */
  function round(m, F, at, outside, letting = 0) {
    k.compute(); const h = id(m > 0 ? 'handL' : 'handR'), key = `${doing} ${m}`, known = closed.get(rifle)?.[key], lies = [[0, 0, 0], [0.1, 0, 0], [0, 0.1, 0], [0, 0, 0.1]].map((p) => { const d = sub(through(h, add(pivot(m > 0 ? 'handL' : 'handR'), p)), at); return F.map((axis) => axis[0] * d[0] + axis[1] * d[1] + axis[2] * d[2]); });
    // (A hand that lies on it as it first did keeps the fingers it had, and one that lies otherwise goes over to others by degrees: found again each time,
    // they would jump from one good hold to another. One that is letting go goes back by degrees to what it was doing.)
    const far = known && !letting ? Math.max(...lies.map((p, i) => Math.hypot(...p.map((v, e) => v - known.lies[i][e])))) / s : 0, fresh = known ? clamp((far - 0.008) / 0.05, 0, 1) : 1, found = fresh ? curl(m, (p) => { const d = sub(through(h, p), at); return outside(F.map((axis) => (axis[0] * d[0] + axis[1] * d[1] + axis[2] * d[2]) / s)) * s; }, { most: 1.5, spread: 0.3, close: true }) : known.fit;
    // (Kept once his hand has lain the same way twice: the first time, his arm may still be on its way.)
    if (!known && !letting) { const was = came[key]; came[key] = lies; if (was && lies.every((p, i) => p.every((v, e) => Math.abs(v - was[i][e]) < 0.004 * s))) closed.set(rifle, { ...closed.get(rifle), [key]: { lies, fit: found } }); }
    for (const [name, b] of Object.entries(found)) { const r = k.pose[id(name)].rot, a = known ? known.fit[name] : b, e = b.map((v, i) => { const on = a[i] + (v - a[i]) * fresh; return on + (r[i] - on) * letting ** 2; }); r.splice(0, 3, ...(m < 0 && name.startsWith('index') ? e.map((v) => v * (trigger ? 0.7 : 0.22)) : e)); }
  }
  let trigger = false, doing = ''; const closed = new WeakMap(), came = {};
  /** Holds it so, but as far off him as leaves his arms clear of what he wears. */
  function carry(how) { how = off(how); for (let n = 0; n < 5; n++) { grasp(how); const deep = Math.max(room.depth(1), room.depth(-1)); if (deep < 0.002) break; how = { ...how, at: add(add(how.at, worldTurn(id('chest'))[2], deep), [0, 1, 0], deep * 0.7) }; } }

  /** Lays the rifle where `how` says, { at (its origin), dir (the way it points), up }, and puts his hands on it. */
  function grasp({ at, dir, up }, off = 0) {
    const Z = unit(dir), Y = square(up, Z), X = cross(Y, Z), F = [X, Y, Z], P = rifle.points, out = (p) => add(at, turn(F, p.map((v) => v * s)));
    place.set(X[0] * s, Y[0] * s, Z[0] * s, at[0], X[1] * s, Y[1] * s, Z[1] * s, at[1], X[2] * s, Y[2] * s, Z[2] * s, at[2], 0, 0, 0, 1);
    rifle.group.matrix.copy(place); rifle.group.matrixAutoUpdate = false; rifle.group.matrixWorldNeedsUpdate = true;
    const mid = (m) => sub(hands[m].at, pivot(m > 0 ? 'handL' : 'handR'));
    // The right: round the grip from its own side, the fingers forward.
    const run = unit(turn(F, [0.12, -0.34, 1])), palm = square(X, run);
    reach(-1, (R) => add(add(out(P.grip), palm, -0.0155 * s), turn(R, mid(-1)), -1), () => between(hands[-1].frame, frame(run, palm)), turn(worldTurn(id('chest')), [-0.7, -0.75, -0.25]));
    round(-1, F, at, grip);
    // The left: under the handguard, across it, unless he has let go of it.
    if (off < 1) {
      const lay = unit(turn(F, [-0.72, 0.12, 0.62])), face = square(Y, lay);
      const go = () => { reach(1, (R) => add(add(out(P.forend), face, -0.0035 * s), turn(R, mid(1)), -1), () => between(hands[1].frame, frame(lay, face)), turn(worldTurn(id('chest')), [0.85, -1, 0.15])); round(1, F, at, guard, off); };
      if (off) limbs.eased(['clavicleL', 'armL', 'foreL', 'handL'], 1 - off, go); else go();
    }
    k.compute();
  }
  /** Ways of holding it, off his chest: [across to his left, up from the shoulders, ahead]. */
  const chest = (p) => through(id('chest'), [p[0] * s, pivot('armL')[1] + p[1] * s, pivot('chest')[2] + p[2] * s]), way = (v) => turn(worldTurn(id('chest')), v);
  const PORT = () => ({ at: chest([-0.1, -0.235, 0.265]), dir: way([0.8, 0.58, 0.2]), up: way([-0.5, 0.75, 0.35]) });
  const LOW = () => ({ at: chest([-0.1, -0.12, 0.3]), dir: way([0.52, -0.6, 0.62]), up: way([0.25, 0.75, 0.6]) });
  /** At his shoulder, on what is straight ahead of him and `pitch` up from it; kicked back by `kick`. */
  const AIM = (pitch = 0, kick = 0) => { const Z = unit([0, Math.sin(pitch + kick * 0.035), Math.cos(pitch)]), Y = square([0, 1, 0], Z), X = cross(Y, Z), pocket = chest([-0.108, 0.04, 0.155]), P = rifle.points.butt; return { at: add(add(pocket, turn([X, Y, Z], P.map((v) => v * s)), -1), Z, -0.022 * kick * s), dir: Z, up: Y }; };
  /** His cheek to the stock: the head brought over and down until his eye is behind the sight. */
  function sight() {
    const h = id('head'), spent = [0, 0], within = (v, i, most) => { const was = spent[i]; spent[i] = clamp(was + v, -most, most); return spent[i] - was; }, eye = () => through(h, pivot('eyeR')), F = [0, 4, 8].map((r) => rifle.group.matrix.elements.slice(r, r + 3)), o = [12, 13, 14].map((i) => rifle.group.matrix.elements[i]), to = add(o, turn(F, [0, rifle.points.sights[1], -0.075]));
    for (let n = 0; n < 6; n++) { const look = worldTurn(h)[2]; k.turn('neck', 0, clamp(-look[0], -0.4, 0.4) * 0.8); k.compute(); const e = eye(), d = sub(to, e); const down = within(-d[1] * 2, 0, 0.4), over = within(-d[0] * 2.4, 1, 0.26); k.turn('neck', down, 0, over * 0.6); k.turn('head', -down * 0.7, 0, over * 0.4); k.compute(); }
  }
  const bladed = (deep, much = 1) => stand({ sink: -0.035 * s * much - deep * s, yaw: -0.62 * much, twist: 0.12 * much, lean: (0.09 - 0.05 * deep) * much, steps: { 1: [0.02 * s, 0, 0.2 * s * much], '-1': [0.07 * s, deep ? 0.055 * s : 0, (-0.2 - 0.95 * deep) * s * much, deep ? 1.15 : 0.12 * much] } });

  function drill(clip, t, state) {
    trigger = /aim|fire|kneel|empty|advance/.test(clip);
    const breath = Math.sin(t * Math.PI * 2);
    if (clip === 'ready') { stand({ sink: -0.02 * s, yaw: -0.18, lean: 0.05, steps: { 1: [0.05 * s, 0, 0.07 * s], '-1': [0.05 * s, 0, -0.06 * s] } }); k.turn('head', 0.02, 0.22 * Math.sin(t * Math.PI * 2)); k.compute(); carry(LOW()); return; }
    if (clip === 'attention' || clip === 'march') { carry(PORT()); return; }
    if (clip === 'charge') { const w = LOW(), p = PORT(); carry(blend(p, w, 0.42 + 0.1 * breath)); return; }
    if (clip === 'advance') { stand0(); grasp(AIM(state.pitch ?? 0)); sight(); regrip(state.pitch ?? 0, 0); return; }
    if (clip === 'empty') {
      // He pulls the trigger; nothing. It comes down off his shoulder, over on its side, and he looks into it.
      const down = smooth(0.2, 0.42, t); bladed(0, 1 - 0.6 * down); const look = { at: chest([-0.105, -0.13, 0.3]), dir: way([0.5, 0.32, 0.8]), up: way([0.75, 0.62, 0.1]) };
      if (down < 0.5) { grasp(AIM()); sight(); } k.turn('neck', 0.2 * down).turn('head', 0.26 * down, -0.16 * down); k.compute(); grasp(blend(AIM(), off(look), down)); return;
    }
    const low = clip.startsWith('kneel'), kick = clip.endsWith('fire') ? Math.exp(-t * 5) * smooth(0, 0.06, t) : 0;
    bladed(low ? 0.4 : 0); if (kick) { k.turn('chest', -0.03 * kick, -0.03 * kick); k.compute(); }
    grasp(AIM(state.pitch ?? 0, kick)); sight(); regrip(state.pitch ?? 0, kick);
  }
  const stand0 = () => { k.turn('chest', 0.06, -0.3).turn('head', 0, 0.22); k.compute(); };
  const regrip = (pitch, kick) => grasp(AIM(pitch, kick));

  const mine = (clip) => (typeof clip === 'string' && Object.hasOwn(DRILL, clip.toLowerCase()) ? clip.toLowerCase() : null);
  function called(state = {}) {
    const clip = mine(state.clip); doing = clip ?? state.clip ?? ''; if (!rifle && clip) throw new Error(`soldier: ${clip} takes a rifle; hold(createRifle(GFX)) first`);
    if (!rifle) return { ...state, after(skeleton, laid) { state.after?.(skeleton, laid); k.compute(); both.clear([1, -1], laid, grips()); } };
    const { seconds, under } = DRILL[clip] ?? {}, long = seconds ?? hero.duration(under ?? state.clip ?? 'idle'), turns = (state.time ?? 0) * (state.speed ?? 1) / (long || 1), t = state.t != null ? clamp(state.t, 0, 1) : turns - Math.floor(turns);
    return { ...state, ...(clip ? { clip: under, t: seconds ? undefined : state.t, time: seconds ? (state.time ?? t * seconds) * 0.5 : state.time } : {}), after(skeleton, laid) {
      state.after?.(skeleton, laid); k.compute();
      if (clip) { drill(clip, t, state); return; }
      // (Whatever else he does, it stays in his hands; falling, only in the one.)
      if (state.clip === 'ko') { const at = through(id('handR'), hands[-1].at), R = worldTurn(id('handR')); grasp({ at: add(at, turn(R, [0, 0.03, 0])), dir: turn(times(R, about([1, 0, 0], 1.2)), [0, 0.2, 1]), up: turn(R, [0.4, 0, 1]) }, 1); room.clear([1]); } else carry(PORT());
    } };
  }
  Object.assign(player, {
    clips: [...player.clips, ...SOLDIER_DRILL],
    duration: (clip) => { const d = DRILL[mine(clip)]; return d ? d.seconds ?? hero.duration(d.under) : hero.duration(clip); },
    pose(state = {}) { hero.pose(called(state)); last = state; return player; },
    livePose(state = {}) { hero.livePose(called(state)); last = state; return player; },
    /** A rifle (weapons/rifle.js) he takes in both hands; anything else, as a hero does. */
    hold(thing, how) { if (!thing?.points?.forend) { player.release('R'); hero.hold(thing, how); return player; } if (rifle && rifle !== thing) player.release('R'); hero.release('R'); hero.release('L'); rifle = thing; root.add(rifle.group); player.pose(last); return player; },
    release(side) { if (!rifle) return hero.release(side); const was = rifle; rifle = null; was.group.parent?.remove(was.group); was.group.matrixAutoUpdate = true; player.pose(mine(last.clip) ? {} : last); return was; },
    held(side) { return rifle ?? hero.held(side); },
    /** How far either arm is into what he wears as he stands now, in meters. */
    armsIn: () => Math.max(room.depth(1), room.depth(-1)),
    /** Moves his arms out of what he wears, `sides` of them (1 his left, -1 his right): for whoever turns his bones after a pose. */
    clearArms(sides) { k.compute(); if (rifle) room.clear(sides); else both.clear(sides ?? [1, -1], 0, grips()); k.compute(); return player; },
    /** Puts him in an army's colors. */
    setArmy: (key) => player.setTeam(key),
    /** Gives him what somebody of that `role` carries. */
    setRole: (key) => player.setPosition(key),
  });
  Object.defineProperty(player, 'rifle', { get: () => rifle, enumerable: true });
  return start(() => { room.fit(...outfit.worn()); player.pose(last); });
}
