import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createHockeyPlayer, HOCKEY_GEAR, HOCKEY_PLAYS, HOCKEY_POSITIONS } from 'madness-engine/people';
import { createGoalieStick, createHockeyStick, createPuck, GOALIE_STICK_DIMENSIONS } from '../src/props/index.js';

const meshesOf = (player) => { const meshes = []; player.group.traverse((o) => { if (o.isMesh) meshes.push(o); }); return meshes; };
const has = (player, name) => meshesOf(player).some((m) => m.name === name);
function sound(player, when) {
  for (const { name, geometry } of meshesOf(player)) {
    const { position, normal } = geometry.attributes;
    assert.ok(position.count > 0 && position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), `${when}: ${name}`);
  }
}
const goalieOf = (catches = 'Left') => createHockeyPlayer(GFX, { ...HOCKEY_POSITIONS.Goalie, gear: { ...HOCKEY_POSITIONS.Goalie.gear, Catches: catches } });
/** Joint `name` in the skeleton's frame. */
const joint = ({ skeleton: k }, name) => { const p = k.point(name, k.pivots[k.index.get(name)]); return new GFX.Vector3(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]); };
const bend = (player, S) => { const [elbow, wrist, knuckle] = ['fore', 'hand', 'middle1'].map((n) => joint(player, n + S)); return wrist.clone().sub(elbow).angleTo(knuckle.sub(wrist)) * 180 / Math.PI; };
/** The lowest point of him and of what he holds, in the world. */
function lowest(player) {
  player.group.updateMatrixWorld(true);
  let low = Infinity;
  const at = new GFX.Vector3();
  for (const mesh of meshesOf(player)) { const p = mesh.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) low = Math.min(low, mesh.localToWorld(at.fromBufferAttribute(p, i)).y); }
  return low;
}
const placeOf = (thing) => { thing.group.updateWorldMatrix(true, false); return new GFX.Vector3().setFromMatrixPosition(thing.group.matrixWorld); };
const goals = Object.entries(HOCKEY_PLAYS).filter(([, { kind }]) => kind === 'goal');

test('a goalie is dressed as one, and as a skater again after', async () => {
  const player = await goalieOf();
  for (const name of ['mask', 'mask cage', 'leg pads', 'left catcher', 'right blocker']) assert.ok(has(player, name), name);
  assert.ok(!has(player, 'chinstrap'));
  for (const key of ['Mask cage', 'Mask paint', 'Throat guard', 'Leg pads', 'Decals', 'Pads', 'Catches']) for (const v of HOCKEY_GEAR[key]) { player.setGear({ [key]: v }); sound(player, `${key} ${v}`); }
  assert.ok(has(player, 'right catcher') && has(player, 'left blocker'));
  player.setGear({ Gloves: 'None', Helmet: 'None' });
  assert.ok(!has(player, 'right catcher') && !has(player, 'left blocker') && !has(player, 'mask'));
  player.setPosition('Center').setGear({ Helmet: 'Gloss' });
  assert.ok(!has(player, 'leg pads') && has(player, 'chinstrap'));
  player.dispose();
});

for (const catches of ['Left', 'Right']) {
  test(`catches ${catches.toLowerCase()}: the stick is in his other hand, he is out of the ice and out of himself, and nothing jumps`, async () => {
    const player = await goalieOf(catches), stick = createGoalieStick(GFX, { shoots: catches.toLowerCase() }), S = catches === 'Left' ? 'R' : 'L', G = S === 'R' ? 'L' : 'R';
    player.hold(stick);
    assert.equal(player.held(S), stick);
    assert.equal(player.held(G), null);
    for (const [clip, { seconds }] of [...goals, ['skate', HOCKEY_PLAYS.skate]]) {
      const frames = Math.round(seconds * 30);
      let was = null;
      const most = { elbow: 0, hand: 0 };
      for (let i = 0; i <= frames; i++) {
        const when = `${clip} ${(i / frames).toFixed(2)}`;
        player.pose({ clip, t: i / frames });
        assert.ok(player.armsIn() < 0.02, `${when}: an arm is ${(player.armsIn() * 1000).toFixed(0)} mm in`);
        for (const s of ['L', 'R']) assert.ok(bend(player, s) < 60, `${when}: wrist ${s} is bent ${bend(player, s).toFixed(0)}°`);
        const hand = joint(player, `middle2${S}`), body = player.group.children[0];
        stick.group.updateWorldMatrix(true, false);
        const on = stick.group.worldToLocal(body.localToWorld(hand));
        assert.ok(Math.hypot(on.x, on.z) < 0.08 && on.y < stick.length - GOALIE_STICK_DIMENSIONS.paddleLength + 0.05, `${when}: his hand is off the shaft`);
        if (i % 5 === 0) assert.ok(lowest(player) > -0.03, `${when}: ${(lowest(player) * 1000).toFixed(0)} mm into the ice`);
        // (With a hand held still, an elbow goes with the shoulder.)
        const now = ['foreL', 'foreR', 'handL', 'handR', 'armL', 'armR'].map((n) => joint(player, n));
        if (was) now.forEach((p, n) => { const which = n < 2 ? 'elbow' : 'hand'; most[which] = Math.max(most[which], p.distanceTo(was[n])); });
        was = now;
      }
      assert.ok(most.elbow < most.hand * 1.2 + 0.03, `${clip}: an elbow goes ${(most.elbow * 1000).toFixed(0)} mm in a frame, the rest ${(most.hand * 1000).toFixed(0)}`);
    }
    player.dispose();
  });
}

test('a shot is met where it is stopped, and kept or sent back', async () => {
  const player = await goalieOf(), puck = createPuck(GFX);
  player.hold(createGoalieStick(GFX)).control(puck);
  const at = (clip, t, side) => { player.pose({ clip, t, side }); return placeOf(puck); };
  for (const [clip, { stops, receive, velocity, rebound, keeps, seconds }] of goals) {
    if (!stops) continue;
    for (const side of ['left', 'right']) {
      const met = at(clip, receive, side), eps = 0.002;
      assert.ok(player.strike.distanceTo(met) < 0.12, `${clip} ${side}: met ${player.strike.distanceTo(met).toFixed(3)} m off`);
      assert.ok(at(clip, receive - 1e-6, side).distanceTo(met) < 0.03, `${clip}: it jumps`);
      const comes = met.clone().sub(at(clip, receive - eps, side)).divideScalar(eps * seconds);
      assert.ok(Math.abs(comes.z - velocity[2]) < 1.5, `${clip}: comes at ${comes.z.toFixed(1)}`);
      const after = at(clip, Math.min(1, receive + 0.2), side);
      if (keeps) assert.ok(player.strike.distanceTo(after) < 0.01, `${clip}: not kept`);
      else assert.ok(after.z > met.z + 0.4, `${clip}: not sent back`);
      if (stops === 'pad') assert.equal(Math.sign(met.x), side === 'left' ? 1 : -1);
      if (rebound && stops === 'pad') assert.equal(Math.sign(after.x - met.x), Math.sign(met.x), 'off to the corner');
    }
  }
  const { covers } = HOCKEY_PLAYS.smother, under = at('smother', covers), glove = joint(player, 'middle1L');
  assert.ok(Math.hypot(under.x - glove.x, under.z - glove.z) < 0.15 && under.y < 0.03, 'under his glove');
  player.dispose();
});

test('he can take any stick in goal, a skater can play there, and he fights with his hands bare', async () => {
  const player = await goalieOf(), foe = await createHockeyPlayer(GFX, { gear: { Gloves: 'None' } });
  player.hold(createHockeyStick(GFX)).pose({ clip: 'crease', t: 0 });
  assert.ok(player.held('R') && !player.held('L'));
  assert.ok(player.dropGloves());
  assert.deepEqual([player.gear.Gloves, player.gear.Helmet, player.gear['Leg pads']], ['None', 'None', 'Chevron'], 'his mask is off, his pads are not');
  foe.group.rotation.y = Math.PI;
  foe.group.position.z = HOCKEY_PLAYS.overhand.reach;
  foe.pose({ clip: 'squareoff', t: 0 });
  player.pose({ clip: 'overhand', t: HOCKEY_PLAYS.overhand.contact, foe });
  assert.ok(player.strike.z > 0.5);
  for (const [clip] of goals) for (const t of [0, 0.3, 0.45, 0.7]) { player.pose({ clip, t }); assert.ok(player.armsIn() < 0.02, `${clip} ${t}, with no stick: an arm is ${(player.armsIn() * 1000).toFixed(0)} mm in`); }
  for (const clip of ['clinch', 'flurry', 'takedown', 'turtle']) for (const t of [0, 0.46, 0.8]) { player.pose({ clip, t, foe }); assert.ok(lowest(player) > -0.03, `${clip} ${t}: ${lowest(player).toFixed(3)} in the ice`); }
  player.pullGloves();
  assert.ok(player.gear.Gloves !== 'None' && player.gear.Helmet !== 'None');
  for (const clip of ['idle', 'walk', 'fall', 'down', 'getup']) { player.pose({ clip, t: 0.5, time: 0.4 }); sound(player, clip); }
  player.setPosition('Wing').hold(createGoalieStick(GFX)).pose({ clip: 'butterfly', t: 0 });
  assert.ok(player.held('R') && !player.held('L'));
  player.freeze();
  player.pose({ clip: 'crease', time: 0, from: 'frozen', mix: 0.5 });
  sound(player, 'half way up');
  player.dispose(); foe.dispose();
});
