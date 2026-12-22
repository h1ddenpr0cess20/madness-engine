import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createHockeyPlayer, HOCKEY_COLORS, HOCKEY_GEAR, HOCKEY_HOLDS, HOCKEY_PLAYS, HOCKEY_POSITIONS, HOCKEY_TEAMS } from 'madness-engine/people';
import { createHockeyStick, createPuck } from '../src/props/hockey.js';

const meshesOf = (player) => { const meshes = []; player.group.traverse((o) => { if (o.isMesh) meshes.push(o); }); return meshes; };
const named = (player, name) => meshesOf(player).filter((m) => m.visible && m.name === name);
function sound(player, when) {
  for (const { name, geometry } of meshesOf(player)) {
    const { position, normal } = geometry.attributes;
    assert.ok(position.count > 0, `${when}: ${name} is empty`);
    assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), `${when}: ${name} has a point nowhere`);
    assert.ok(geometry.index.array.every((i) => i < position.count), `${when}: ${name} has a face of points it has not`);
  }
}
/** Joint `name` in the world. */
function joint(player, name) {
  const { index, matrices: M, pivots } = player.skeleton, o = index.get(name) * 12, p = pivots[index.get(name)];
  player.group.updateMatrixWorld(true);
  return player.group.children[0].localToWorld(new GFX.Vector3(...[0, 4, 8].map((r) => M[o + r] * p[0] + M[o + r + 1] * p[1] + M[o + r + 2] * p[2] + M[o + r + 3])));
}
const wristBend = (player, S) => {
  const [elbow, wrist, knuckle] = ['fore', 'hand', 'middle1'].map((n) => joint(player, n + S));
  return wrist.clone().sub(elbow).angleTo(knuckle.sub(wrist)) * 180 / Math.PI;
};
const placeOf = (thing) => { thing.group.updateWorldMatrix(true, false); return new GFX.Vector3().setFromMatrixPosition(thing.group.matrixWorld); };
/** How far joint `name` is from the middle of the shaft. */
const offShaft = (player, stick, name) => { const at = joint(player, name); stick.group.updateWorldMatrix(true, false); stick.group.worldToLocal(at); return Math.hypot(at.x, at.z); };

test('teams, positions, plays: only gear, colors and times that exist, and what is unknown is refused', async () => {
  for (const [team, colors] of Object.entries(HOCKEY_TEAMS)) assert.deepEqual(Object.keys(colors).sort(), Object.keys(HOCKEY_COLORS).sort(), team);
  for (const [position, { gear }] of Object.entries(HOCKEY_POSITIONS)) for (const [k, v] of Object.entries(gear)) assert.ok(HOCKEY_GEAR[k].includes(v), `${position}: ${k} ${v}`);
  for (const [name, play] of Object.entries(HOCKEY_PLAYS)) {
    for (const k of ['release', 'receive', 'contact']) if (k in play) assert.ok(play[k] > 0 && play[k] < 1, `${name} ${k}`);
    if (play.contact != null) assert.ok(play.hits && play.reach > 0, name);
  }
  await assert.rejects(createHockeyPlayer(GFX, { figure: 'robot' }), RangeError);
  await assert.rejects(createHockeyPlayer(GFX, { figure: 'female' }), RangeError);
  await assert.rejects(createHockeyPlayer(GFX, { team: 'Nobody' }), RangeError);
});

test('the player is dressed for every position, on both skates, in every play', async () => {
  const player = await createHockeyPlayer(GFX, { nameplate: 'Lind' });
  for (const position of Object.keys(HOCKEY_POSITIONS)) { player.setPosition(position); sound(player, position); }
  for (const clip of Object.keys(HOCKEY_PLAYS)) {
    assert.ok(player.clips.includes(clip));
    assert.equal(player.duration(clip), HOCKEY_PLAYS[clip].seconds);
    for (const t of [0, 0.45, 1]) { player.pose({ clip, t }); assert.ok(meshesOf(player).every((m) => m.geometry.attributes.position.array.every(Number.isFinite)), `${clip} ${t}`); }
  }
  // Standing, the steel is on the ice: neither over it nor in it.
  player.pose({ clip: 'ready', t: 0 });
  player.group.updateMatrixWorld(true);
  let low = Infinity;
  for (const mesh of meshesOf(player)) {
    const p = mesh.geometry.attributes.position, at = new GFX.Vector3();
    for (let i = 0; i < p.count; i++) low = Math.min(low, mesh.localToWorld(at.fromBufferAttribute(p, i)).y);
  }
  assert.ok(Math.abs(low) < 0.02, `the steel is ${low.toFixed(3)} m off the ice`);
  player.dispose();
});

for (const shoots of ['right', 'left']) {
  test(`${shoots}: both hands are round the shaft, no wrist is broken, and no arm goes through him`, async () => {
    const player = await createHockeyPlayer(GFX), stick = createHockeyStick(GFX, { shoots, length: player.stickLength });
    player.hold(stick);
    for (const [clip, play] of Object.entries(HOCKEY_PLAYS)) {
      if (!['skating', 'puck', 'check'].includes(play.kind)) continue;
      // (One hand reaches with the stick, or comes off it, in these.)
      const hands = ['pokecheck', 'hipcheck'].includes(clip) ? [shoots === 'right' ? 'L' : 'R'] : ['L', 'R'];
      for (let t = 0; t <= 1; t += 0.1) {
        player.pose({ clip, t });
        // (An elbow presses the loose sleeve to his ribs; no more than that.)
        assert.ok(player.armsIn() < 0.035, `${clip} ${t.toFixed(1)}: an arm is ${(player.armsIn() * 1000).toFixed(0)} mm in`);
        for (const S of hands) {
          for (const finger of ['middle2', 'ring2']) { const off = offShaft(player, stick, finger + S); assert.ok(off < 0.07, `${clip} ${t.toFixed(1)}: ${finger}${S} is ${off.toFixed(3)} m off the shaft`); }
          assert.ok(wristBend(player, S) < 60, `${clip} ${t.toFixed(1)}: wrist ${S} is bent ${wristBend(player, S).toFixed(0)}°`);
        }
      }
    }
    player.dispose();
    stick.dispose();
  });
}

test('the puck is on the blade, and leaves it at the speed that is told', async () => {
  const player = await createHockeyPlayer(GFX), stick = createHockeyStick(GFX, { length: player.stickLength }), puck = createPuck(GFX);
  assert.throws(() => player.control(stick), TypeError);
  player.hold(stick).control(puck);
  assert.equal(player.puck, puck);
  const at = (clip, t) => { player.pose({ clip, t }); return placeOf(puck); };
  assert.ok(at('ready', 0).y < 0.04 && at('ready', 0).y > 0, 'flat on the ice');
  for (const clip of ['pass', 'wrister', 'slapshot']) {
    const { release, seconds, velocity } = HOCKEY_PLAYS[clip], eps = 0.002;
    assert.ok(at(clip, release - 1e-6).distanceTo(at(clip, release)) < 0.01, `${clip}: it jumps`);
    const speed = at(clip, release + eps).sub(at(clip, release)).divideScalar(eps * seconds);
    assert.ok(speed.distanceTo(new GFX.Vector3(...velocity)) < 0.6, `${clip}: ${speed.toArray()}`);
  }
  player.pose({ clip: 'ready', t: 0 });
  const was = placeOf(puck);
  assert.equal(player.losePuck(), puck);
  assert.ok(puck.group.position.distanceTo(was) < 1e-6 && !player.puck);
  player.dispose();
});

test('his punches and his checks land on the other, wherever he stands', async () => {
  const player = await createHockeyPlayer(GFX), foe = await createHockeyPlayer(GFX, { team: 'Polars' });
  player.dropGloves(); foe.dropGloves();
  assert.equal(player.gear.Gloves, 'None');
  player.group.position.set(4, 0, -2);
  player.group.rotation.y = 0.8;
  const ahead = new GFX.Vector3(Math.sin(0.8), 0, Math.cos(0.8));
  foe.group.rotation.y = 0.8 + Math.PI;
  for (const [clip, play] of Object.entries(HOCKEY_PLAYS)) {
    if (play.kind !== 'fight' || play.contact == null) continue;
    for (const side of ['left', 'right']) {
      foe.group.position.copy(player.group.position).addScaledVector(ahead, play.reach);
      foe.group.updateMatrixWorld(true);
      foe.pose({ clip: 'squareoff', t: 0 });
      player.pose({ clip, t: play.contact, side, foe });
      const target = joint(foe, play.aim === 'jersey' ? 'chest' : 'head'), off = player.strike.distanceTo(target);
      assert.ok(off < (play.aim === 'jersey' ? 0.36 : 0.24), `${clip} ${side} lands ${off.toFixed(2)} m from the ${play.aim}`);
      // And from outside: it does not come out behind.
      assert.ok(player.strike.clone().sub(target).dot(ahead) < 0.02, `${clip} ${side} goes through`);
    }
  }
  assert.throws(() => player.pose({ clip: 'jab', foe: {} }), TypeError);
  assert.throws(() => player.pose({ clip: 'jab', foe: player }), TypeError);
  assert.throws(() => player.pose({ clip: 'jab', side: 'up' }), RangeError);
  player.pose({ clip: 'idle' });
  assert.equal(player.strike, null);
  player.pullGloves();
  assert.notEqual(player.gear.Gloves, 'None');
  player.dispose(); foe.dispose();
});

test('changes rebuild only what they touch, are refused whole, and survive saving', async () => {
  const player = await createHockeyPlayer(GFX), all = () => new Set(meshesOf(player));
  let before = all();
  player.setColors({ Pants: '#ABCDEF' });
  assert.equal(player.colors.Pants, '#abcdef');
  assert.deepEqual(all(), before, 'dyed as they are');
  const skates = meshesOf(player).filter((m) => /skate/.test(m.name));
  assert.ok(skates.length);
  player.setGear({ Gloves: 'None' });
  assert.notDeepEqual(all(), before);
  for (const mesh of skates) assert.ok(all().has(mesh), 'the skates have nothing to do with the gloves');
  for (const [k, values] of Object.entries(HOCKEY_GEAR)) if (!['Jersey', 'Pads'].includes(k)) player.setGear({ [k]: values.at(-1) });
  sound(player, 'the last of each');
  player.setGear({ Jersey: 'None', Pads: 'Heavy' });
  sound(player, 'bare pads');
  const design = player.design;
  before = all();
  for (const patch of [{ gear: { Helmet: 'Straw' } }, { gear: { Cap: 'On' } }, { colors: { Cape: '#000000' } }, { number: 100 }, { nameplate: 'FAR TOO LONG A NAME' }, { features: { Muscle: 9 } }, { number: 5, eyes: 'plaid' }]) assert.throws(() => player.customize(patch), RangeError, JSON.stringify(patch));
  assert.throws(() => player.setPosition('Goalkeeper'), RangeError);
  assert.deepEqual(player.design, design);
  assert.deepEqual(all(), before);
  const again = await createHockeyPlayer(GFX, JSON.parse(JSON.stringify(design)));
  assert.deepEqual(again.design, design);
  again.dispose();
  player.reset();
  assert.deepEqual(player.design, player.defaults);
  assert.ok(named(player, 'pants').length || meshesOf(player).some((m) => /pants/.test(m.name)));
  player.dispose();
});

test('he takes a stick, lets go of it where it was, and takes other things instead', async () => {
  const player = await createHockeyPlayer(GFX), stick = createHockeyStick(GFX), other = { group: new GFX.Group() };
  player.group.position.set(3, 0.5, -2);
  assert.throws(() => player.hold(stick, { how: 'juggle' }), RangeError);
  assert.equal(player.stick, null);
  for (const how of HOCKEY_HOLDS) {
    player.hold(stick, { how }).pose({ clip: 'idle' });
    assert.equal(player.stick, stick);
    assert.equal(player.held('R'), stick);
    assert.equal(player.held('L'), how === 'ready' ? stick : null);
  }
  const was = placeOf(stick);
  assert.equal(player.release('R'), stick);
  assert.ok(!player.stick && !stick.group.parent && stick.group.position.distanceTo(was) < 1e-6);
  player.hold(stick);
  player.hold(other, { hand: 'L', how: 'palm' });
  assert.ok(!player.stick && player.held('L'));
  player.hold(stick);
  assert.equal(player.dropGloves(), stick);
  player.dispose();
});

test('his arms move without a jump and stay out of him, in every play', async () => {
  const player = await createHockeyPlayer(GFX), k = player.skeleton;
  const at = (name) => { const p = k.point(name, k.pivots[k.index.get(name)]); return new GFX.Vector3(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]); };
  player.hold(createHockeyStick(GFX, { length: player.stickLength }));
  for (const [clip, { kind, seconds }] of Object.entries(HOCKEY_PLAYS)) {
    if (kind === 'fight' && player.stick) player.dropGloves();
    const frames = Math.round(seconds * 30);
    let was = null;
    const most = { elbow: 0, hand: 0 };
    for (let i = 0; i <= frames; i++) {
      player.pose({ clip, t: i / frames });
      assert.ok(player.armsIn() < 0.04, `${clip} ${(i / frames).toFixed(2)}: an arm is ${(player.armsIn() * 1000).toFixed(0)} mm in`);
      const now = ['foreL', 'foreR', 'handL', 'handR'].map(at);
      if (was) now.forEach((p, n) => { const which = n < 2 ? 'elbow' : 'hand'; most[which] = Math.max(most[which], p.distanceTo(was[n])); });
      was = now;
    }
    // (An elbow goes about as fast as the hand it is behind; one that flips over to the other side goes far faster.)
    assert.ok(most.elbow < most.hand * 1.2 + 0.03, `${clip}: an elbow goes ${(most.elbow * 1000).toFixed(0)} mm in a frame, the hands ${(most.hand * 1000).toFixed(0)}`);
  }
  player.dispose();
});

test('a game has the last word on where his bones are', async () => {
  const player = await createHockeyPlayer(GFX), jersey = meshesOf(player).find((m) => m.name === 'jersey'), P = () => jersey.geometry.attributes.position.array.slice();
  for (const state of [{ clip: 'squareoff', time: 0.4 }, { clip: 'jab', t: 0.4 }]) {
    player.pose(state);
    const was = P();
    player.pose({ ...state, settle(k) { for (let i = 11; i < k.matrices.length; i += 12) k.matrices[i] += 0.25; } });
    const now = P();
    for (let i = 2; i < was.length; i += 3) assert.ok(Math.abs(now[i] - was[i] - 0.25) < 1e-4, `${state.clip}: not where he was put`);
    player.pose(state);
    assert.deepEqual(P(), was, `${state.clip}: and not for good`);
  }
  player.dispose();
});
