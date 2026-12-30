import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createFootballPlayer, FOOTBALL_COLORS, FOOTBALL_FIGURES, FOOTBALL_GEAR, FOOTBALL_HOLDS, FOOTBALL_PLAYS, FOOTBALL_POSITIONS, FOOTBALL_TEAMS } from 'madness-engine/people';
import { createFootball } from '../src/props/football.js';

const meshesOf = (player) => {
  const meshes = [];
  player.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
  return meshes;
};
const named = (player, name) => meshesOf(player).filter((m) => m.visible && m.name === name);

function sound(player, when) {
  for (const { name, geometry } of meshesOf(player)) {
    const { position, normal } = geometry.attributes;
    assert.ok(position.count > 0, `${when}: ${name} is empty`);
    assert.equal(normal.count, position.count, `${when}: ${name}`);
    assert.ok(position.array.every(Number.isFinite), `${when}: ${name} has a point nowhere`);
    assert.ok(normal.array.every(Number.isFinite), `${when}: ${name} has a normal nowhere`);
    assert.ok(geometry.index.array.every((i) => i < position.count), `${when}: ${name} has a face of points it has not`);
  }
}

test('teams and positions name only gear and colors that exist, and what is unknown is refused', async () => {
  assert.deepEqual(FOOTBALL_FIGURES, ['male', 'female']);
  for (const [team, colors] of Object.entries(FOOTBALL_TEAMS)) assert.deepEqual(Object.keys(colors).sort(), Object.keys(FOOTBALL_COLORS).sort(), team);
  for (const [position, { gear }] of Object.entries(FOOTBALL_POSITIONS)) for (const [k, v] of Object.entries(gear)) assert.ok(FOOTBALL_GEAR[k].includes(v), `${position}: ${k} ${v}`);
  await assert.rejects(createFootballPlayer(GFX, { figure: 'robot' }), RangeError);
  await assert.rejects(createFootballPlayer(GFX, { team: 'Nobody' }), RangeError);
});

for (const figure of FOOTBALL_FIGURES) {
  test(`the ${figure} player is dressed, moves, and takes every position's build and gear`, async () => {
    const player = await createFootballPlayer(GFX, { figure, nameplate: 'Rivera' });
    assert.equal(player.design.nameplate, 'RIVERA');
    for (const piece of ['belt', 'pants', 'collar']) assert.ok(named(player, piece).length, piece);
    const belt = named(player, 'belt')[0].geometry.attributes.position.array, still = belt.slice();
    for (const clip of ['run', 'jump', 'knockdown', 'roundhouse']) {
      player.pose({ clip, time: player.duration(clip) * 0.47 });
      sound(player, clip);
    }
    assert.ok(belt.some((v, i) => Math.abs(v - still[i]) > 0.05), 'the gear goes with him');
    for (const position of Object.keys(FOOTBALL_POSITIONS)) {
      player.setPosition(position);
      sound(player, position);
      assert.equal(player.number, FOOTBALL_POSITIONS[position].number);
    }
    player.dispose();
  });
}

test('changes rebuild only what they touch, are refused whole, and survive saving', async () => {
  const player = await createFootballPlayer(GFX);
  const all = () => new Set(meshesOf(player));
  let before = all(), belt = named(player, 'belt')[0];

  player.setColors({ Belt: '#ABCDEF' });
  assert.equal(player.colors.Belt, '#abcdef');
  assert.equal(named(player, 'belt')[0].material.color.getHexString(), 'abcdef');
  assert.deepEqual(all(), before, 'dyed as they are');

  player.setGear({ Gloves: 'None' });
  assert.notDeepEqual(all(), before);
  assert.equal(named(player, 'belt')[0], belt, 'the belt has nothing to do with the gloves');

  for (const [k, values] of Object.entries(FOOTBALL_GEAR)) {
    if (['Jersey', 'Jersey stripes', 'Pads'].includes(k)) continue;
    player.setGear({ [k]: values.at(-1) });
  }
  sound(player, 'the last of each');
  player.setGear({ Jersey: 'None', Pads: 'Skill' });
  sound(player, 'bare pads');

  const design = player.design;
  before = all();
  for (const patch of [
    { gear: { Helmet: 'Straw' } }, { gear: { Gloves: 'Full', Hat: 'Gloss' } }, { colors: { Belt: 'red' } }, { colors: { Cape: '#000000' } },
    { number: 100 }, { number: 1.5 }, { nameplate: 'FAR TOO LONG A NAME' }, { features: { Muscle: 9 } }, { figure: 'female' },
    { number: 5, gear: { Helmet: 'Matte' }, eyes: 'plaid' }, { cape: true },
  ]) assert.throws(() => player.customize(patch), RangeError, JSON.stringify(patch));
  assert.throws(() => player.setGear(null), TypeError);
  assert.throws(() => player.setTeam('toString'), RangeError);
  assert.throws(() => player.setPosition('Goalkeeper'), RangeError);
  assert.deepEqual(player.design, design);
  assert.deepEqual(all(), before);

  const again = await createFootballPlayer(GFX, JSON.parse(JSON.stringify(design)));
  assert.deepEqual(again.design, design);
  assert.deepEqual(meshesOf(again).map((m) => [m.name, m.geometry.attributes.position.count]).sort(), meshesOf(player).map((m) => [m.name, m.geometry.attributes.position.count]).sort());
  again.dispose();

  player.reset();
  assert.deepEqual(player.design, player.defaults);
  player.dispose();
});

/** How far joint `name` is from the leather, in the world (less than nothing: inside it). */
function offBall(player, ball, name) {
  const { index, matrices: M, pivots } = player.skeleton, o = index.get(name) * 12, p = pivots[index.get(name)];
  const at = new GFX.Vector3(...[0, 4, 8].map((r) => M[o + r] * p[0] + M[o + r + 1] * p[1] + M[o + r + 2] * p[2] + M[o + r + 3]));
  player.group.updateMatrixWorld(true);
  ball.group.updateWorldMatrix(true, false);
  ball.group.worldToLocal(player.group.children[0].localToWorld(at));
  return Math.hypot(at.x, at.y) - ball.radiusAt(at.z);
}
/** How far the hand on side `S` is bent from the line of its forearm, in degrees. */
function wristBend({ skeleton: { index, matrices: M, pivots } }, S) {
  const along = (bone, a, b) => {
    const o = index.get(bone + S) * 12, [p, q] = [a, b].map((n) => pivots[index.get(n + S)]), v = q.map((x, i) => x - p[i]);
    return new GFX.Vector3(...[0, 4, 8].map((r) => M[o + r] * v[0] + M[o + r + 1] * v[1] + M[o + r + 2] * v[2])).normalize();
  };
  return Math.acos(Math.min(1, along('fore', 'fore', 'hand').dot(along('hand', 'hand', 'middle1')))) * 180 / Math.PI;
}
const placeOf = (ball) => { ball.group.updateWorldMatrix(true, false); return new GFX.Vector3().setFromMatrixPosition(ball.group.matrixWorld); };

for (const figure of FOOTBALL_FIGURES) {
  test(`${figure}: every way of holding a football has the fingers on it, whatever the build and the clip`, async () => {
    const player = await createFootballPlayer(GFX, { figure }), ball = createFootball(GFX);
    const gripped = (S, when) => {
      for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
        const d = offBall(player, ball, `${f}3${S}`);
        assert.ok(d > -0.004 && d < 0.04, `${when}: ${f} of ${S} is ${d.toFixed(3)} m off the ball`);
      }
    };
    for (const position of ['Receiver', 'Lineman']) {
      player.setPosition(position);
      for (const how of FOOTBALL_HOLDS) for (const hand of ['R', 'L']) {
        player.hold(ball, { how, hand });
        assert.equal(player.held(hand), ball);
        assert.equal(player.held(hand === 'R' ? 'L' : 'R'), how === 'ready' ? ball : null);
        for (const clip of ['idle', 'run', 'win']) {
          player.pose({ clip, time: 0.4 });
          for (const S of how === 'ready' ? ['L', 'R'] : [hand]) {
            gripped(S, `${position} ${how} ${hand} ${clip}`);
            assert.ok(wristBend(player, S) < 48, `${position} ${how} ${hand} ${clip}: wrist ${S} is bent ${wristBend(player, S).toFixed(0)}°`);
          }
        }
      }
      for (const clip of ['throw', 'catch']) for (let t = 0; t <= 1; t += 0.05) {
        player.pose({ clip, t });
        for (const S of ['L', 'R']) assert.ok(wristBend(player, S) < 60, `${position} ${clip} ${t.toFixed(2)}: wrist ${S} is bent ${wristBend(player, S).toFixed(0)}°`);
      }
    }
    player.dispose();
    ball.dispose();
  });
}

test('he throws a football and catches one', async () => {
  const player = await createFootballPlayer(GFX), ball = createFootball(GFX), { throw: pass, catch: caught } = FOOTBALL_PLAYS;
  for (const clip of ['throw', 'catch']) {
    assert.ok(player.clips.includes(clip));
    assert.equal(player.duration(clip), FOOTBALL_PLAYS[clip].seconds);
    // (Without a ball too.)
    player.pose({ clip, t: 0.4 });
  }
  const at = (clip, t) => { player.pose({ clip, t }); return placeOf(ball); };
  for (const hand of ['R', 'L']) {
    player.hold(ball, { hand });
    const eps = 0.002, speed = (clip, t) => at(clip, t + eps).sub(at(clip, t)).divideScalar(eps * FOOTBALL_PLAYS[clip].seconds);
    // It leaves the hand from where the hand had it, at the speed that is told.
    assert.ok(at('throw', pass.release - 1e-6).distanceTo(at('throw', pass.release)) < 0.002);
    assert.ok(speed('throw', pass.release).distanceTo(new GFX.Vector3(...pass.velocity)) < 0.1);
    assert.ok(at('throw', 0.9).z > 6);
    at('throw', pass.release - 0.01);
    assert.ok(offBall(player, ball, `middle3${hand}`) < 0.04);
    // And comes to both hands, to end tucked away.
    assert.ok(at('catch', 0).z > 6);
    assert.ok(at('catch', caught.catch - 1e-6).distanceTo(at('catch', caught.catch)) < 0.002);
    assert.ok(speed('catch', caught.catch - eps).distanceTo(new GFX.Vector3(...caught.velocity)) < 0.1);
    for (const S of ['L', 'R']) assert.ok(offBall(player, ball, `middle3${S}`) < 0.045, `${S} is not there to catch it`);
    const end = at('catch', 1);
    player.pose({ clip: 'idle' });
    assert.ok(end.distanceTo(placeOf(ball)) < 0.05);
  }
  // From one thing to the next, it does not jump.
  player.hold(ball, { how: 'ready' });
  player.pose({ clip: 'idle', time: 0 });
  const was = placeOf(ball);
  player.freeze();
  player.pose({ clip: 'throw', t: 0.35, from: 'frozen', mix: 0 });
  assert.ok(placeOf(ball).distanceTo(was) < 1e-6);
  player.dispose();
  ball.dispose();
});

test('he lets go of a football where he had it, and takes other things instead of it', async () => {
  const player = await createFootballPlayer(GFX), scene = new GFX.Group(), ball = createFootball(GFX), other = { group: new GFX.Group() };
  scene.add(player.group);
  player.group.position.set(3, 0.5, -2);
  player.group.rotation.y = 1;
  assert.throws(() => player.hold(ball, { how: 'juggle' }), RangeError);
  assert.equal(player.ball, null);
  player.hold(ball).pose({ clip: 'idle' });
  assert.equal(player.ball, ball);
  const was = placeOf(ball);
  assert.equal(player.release('R'), ball);
  assert.ok(!player.held('R') && !player.ball && !ball.group.parent && ball.group.matrixAutoUpdate);
  assert.ok(ball.group.position.distanceTo(was) < 1e-6);
  assert.ok(Math.abs(ball.group.scale.x - 1) < 1e-6);

  player.hold(ball, { how: 'ready' });
  player.hold(other, { hand: 'L', how: 'palm' });
  assert.ok(!player.ball && player.held('L'));
  player.hold(ball, { hand: 'L' });
  assert.equal(player.held('L'), ball);
  assert.ok(!other.group.parent);
  // The other hand is free for something else.
  player.hold(other, { hand: 'R', how: 'palm' });
  assert.ok(player.held('R') && player.ball === ball);

  player.dispose();
  assert.ok(!scene.children.includes(player.group) && !ball.group.parent);
  ball.dispose();
});

for (const figure of FOOTBALL_FIGURES) {
  test(`${figure}: neither arm goes through what he wears, whatever the build and the clip`, async () => {
    const player = await createFootballPlayer(GFX, { figure }), ball = createFootball(GFX);
    for (const position of ['Receiver', 'Lineman']) {
      player.setPosition(position);
      for (const carried of [false, true]) {
        if (carried) player.hold(ball); else player.release('R');
        for (const clip of ['idle', 'walk', 'run', 'win']) for (let i = 0; i < 10; i++) {
          player.pose({ clip, time: player.duration(clip) * i / 10 });
          // (The arm the ball is tucked under is against his ribs.)
          assert.ok(player.armsIn() < (carried ? 0.045 : 0.012), `${position} ${clip} ${i / 10}: an arm is ${(player.armsIn() * 1000).toFixed(0)} mm in`);
        }
      }
    }
    player.dispose();
    ball.dispose();
  });
}

test('his arms stay out of what he wears, whatever he does, holds and weighs', async () => {
  const ball = createFootball(GFX), clips = ['run', 'swing', 'throw', 'catch', 'sweep-kick', 'side-kick', 'backfist', 'bunt', 'sit', 'chop'];
  for (const [figure, position] of [['male', 'Lineman'], ['female', 'Receiver']]) {
    const player = await createFootballPlayer(GFX, { figure });
    player.setPosition(position);
    for (const how of [null, ...FOOTBALL_HOLDS]) {
      if (how) player.hold(ball, { how });
      for (const clip of clips) for (const t of [0.1, 0.2, 0.4, 0.6, 0.8, 1]) {
        player.pose({ clip, t });
        assert.ok(player.armsIn() < 0.015, `${figure} ${position}, ${how ?? 'no ball'}, ${clip} ${t}: an arm is ${(player.armsIn() * 1000).toFixed(0)} mm in`);
      }
    }
    // On his way from one thing to another too.
    player.release();
    player.pose({ clip: 'throw', t: 0.35 }).freeze();
    for (const mix of [0.25, 0.5, 0.75]) {
      player.pose({ clip: 'catch', t: 0.9, from: 'frozen', mix });
      assert.ok(player.armsIn() < 0.015, `${figure}, throw to catch ${mix}: an arm is ${(player.armsIn() * 1000).toFixed(0)} mm in`);
    }
    player.dispose();
  }
  ball.dispose();
});

test('the sleeves of the jersey go round the arms', async () => {
  for (const figure of FOOTBALL_FIGURES) {
    const player = await createFootballPlayer(GFX, { figure }), { index, pivots } = player.skeleton;
    for (const position of Object.keys(FOOTBALL_POSITIONS)) {
      player.setPosition(position);
      const [A, E] = ['armL', 'foreL'].map((n) => pivots[index.get(n)]), way = E.map((v, i) => v - A[i]), long = Math.hypot(...way), AROUND = 16;
      /** How far from the bone, by the way round it, what is named is where the sleeve ends: `pick` of all there is. */
      const about = (test, pick) => {
        const far = Array(AROUND).fill(null);
        for (const { name, userData: { surface } } of meshesOf(player)) if (test.test(name)) for (let i = 0; i < surface.position.length; i += 3) {
          const d = [0, 1, 2].map((a) => surface.position[i + a] - A[a]), down = d.reduce((s, v, a) => s + v * way[a], 0) / long, r = d.map((v, a) => v - down * way[a] / long);
          if (surface.position[i] < 0 || down < 0.115 || down > 0.15) continue;
          const at = Math.floor((Math.atan2(r[2], r[0]) / Math.PI + 1) / 2 * AROUND) % AROUND, l = Math.hypot(...r);
          far[at] = far[at] === null ? l : pick(far[at], l);
        }
        return far;
      };
      const sleeve = about(/^(cuffs|sleeve stripe)/, Math.min), arm = about(/^undershirt$/, Math.max);
      assert.ok(sleeve.filter(Boolean).length === AROUND, 'there is a sleeve all round');
      sleeve.forEach((r, i) => assert.ok(!arm[i] || arm[i] < r + 0.002, `${figure} ${position}: the arm is ${((arm[i] - r) * 1000).toFixed(0)} mm out through the sleeve`));
    }
    player.dispose();
  }
});
