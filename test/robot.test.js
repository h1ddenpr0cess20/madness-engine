import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { createRobot, RESIN_COLORS, SHELLS } from '../src/people/index.js';
import { METALS } from '../src/props/metalglobe.js';
import { WOOD_SPECIES } from '../src/textures/wood.js';

test('the robot is built of components on the man\'s rig, his own body hidden, and moves to his clips', () => {
  const bot = createRobot(GFX, { detail: 0.5 });
  assert.equal(bot.human.body.visible, false);
  const mesh = bot.garment('robot');
  assert.ok(mesh, 'the robot garment is worn');
  assert.ok(mesh.geometry.attributes.position.count > 5000);
  for (const clip of ['idle', 'walk', 'attack']) bot.pose({ clip, t: 0.3, time: 0.3 });
});

test('outside resin, inside metal: the shell and trim are resin, the frame is metal', () => {
  const bot = createRobot(GFX, { detail: 0.5, color: 'blue', trim: 'white' });
  const m = bot.materials;
  assert.equal(m.plate.metalness, 0);
  assert.equal(m.plate.clearcoat, 0.9);
  assert.equal(m.plate.color.getHexString(), RESIN_COLORS.blue.slice(1));
  assert.equal(m.trim.color.getHexString(), RESIN_COLORS.white.slice(1));
  assert.equal(m.metal.metalness, 1);
});

test('the shell can be resin in any color, any of the engine\'s metals, or wood', () => {
  const bot = createRobot(GFX, { detail: 0.5 });
  assert.deepEqual([...SHELLS], ['resin', 'metal', 'wood']);
  bot.setShell('resin', { color: '#2040c0' });
  assert.equal(bot.materials.plate.color.getHexString(), '2040c0');
  for (const name of Object.keys(METALS)) {
    bot.setShell('metal', { metal: name });
    assert.equal(bot.materials.plate.metalness, 1, name);
    assert.equal(bot.finish.metal, name);
  }
  for (const species of Object.keys(WOOD_SPECIES)) {
    bot.setShell('wood', { wood: species });
    assert.equal(bot.materials.plate.metalness, 0, species);
    assert.equal(bot.finish.shell, 'wood');
  }
  bot.setFrame('gold');
  assert.equal(bot.materials.metal.color.getHexString(), METALS.gold.color.slice(1));
  assert.throws(() => bot.setShell('glass'), /shell/);
  assert.throws(() => bot.setShell('metal', { metal: 'unobtainium' }), /metal/);
  assert.throws(() => bot.setShell('wood', { wood: 'plastic' }), /wood/);
});

test('the robot dual wields, as the man does: a blade in each hand, held ready in both', async () => {
  const { createBroadsword, createDagger } = await import('../src/weapons/index.js');
  const bot = createRobot(GFX, { detail: 0.5 });
  bot.hold(createBroadsword(GFX), { hand: 'R' });
  bot.hold(createDagger(GFX), { hand: 'L' });
  assert.ok(bot.held('R') && bot.held('L'), 'both hands are full');
  for (const clip of ['idle', 'walk', 'attack']) bot.pose({ clip, t: 0.4, time: 0.4 });
  bot.release('L');
  assert.equal(bot.held('L'), null);
  assert.ok(bot.held('R'));
});

test('the heavy build is stouter than the standard one, on the same skeleton, and keeps its finish', () => {
  const widest = (bot) => {
    const p = bot.garment('robot').geometry.attributes.position;
    let lo = Infinity, hi = -Infinity, zlo = Infinity, zhi = -Infinity;
    for (let i = 0; i < p.count; i++) { lo = Math.min(lo, p.getX(i)); hi = Math.max(hi, p.getX(i)); zlo = Math.min(zlo, p.getZ(i)); zhi = Math.max(zhi, p.getZ(i)); }
    return { w: hi - lo, d: zhi - zlo, n: p.count };
  };
  const slim = createRobot(GFX, { detail: 0.5, color: 'blue' });
  const heavy = createRobot(GFX, { detail: 0.5, build: 'heavy', color: 'blue' });
  const a = widest(slim), b = widest(heavy);
  assert.ok(b.w > a.w + 0.02, `broader: ${b.w} against ${a.w}`);
  assert.ok(b.d > a.d, 'deeper');
  assert.ok(b.n > a.n, 'more parts (the plating)');
  assert.equal(heavy.finish.build, 'heavy');
  // Changing build live keeps the finish and the clips work.
  slim.setShell('metal', { metal: 'gold' }).setBuild('heavy');
  assert.equal(slim.finish.build, 'heavy');
  assert.equal(slim.materials.plate.metalness, 1);
  assert.ok(widest(slim).w > a.w + 0.02);
  slim.setBuild('standard');
  assert.ok(Math.abs(widest(slim).w - a.w) < 1e-6);
  slim.pose({ clip: 'walk', t: 0.3, time: 0.3 });
  assert.throws(() => slim.setBuild('tiny'), /build/);
});

test('by default the robot is white resin with black trim', () => {
  const bot = createRobot(GFX, { detail: 0.5 });
  assert.equal(bot.finish.shell, 'resin');
  assert.equal(bot.finish.color, 'white');
  assert.equal(bot.finish.trim, 'black');
  assert.equal(bot.materials.plate.color.getHexString(), RESIN_COLORS.white.slice(1));
  assert.equal(bot.materials.trim.color.getHexString(), RESIN_COLORS.black.slice(1));
});

// ——— gear, and the hands

import { bake, createModel } from '../src/models/model.js';
import waiter from '../src/characters/robot.js';
import tinbot from '../src/characters/tinbot.js';
import { robotParts } from '../src/people/robot-build.js';
import { ROBOT_GEAR } from '../src/people/robot-gear.js';
import { FINGER_NAMES, fingerJoints, JOINTS } from '../src/people/human/skeleton.js';

/** The rest-pose points bound to each bone, by material: { material: { bone: [[x, y, z], ...] } }. */
function byBone(parts) {
  const out = {};
  for (const p of parts) {
    const m = (out[p.material] ??= {});
    for (let i = 0; i < p.count; i++) {
      const bone = Object.keys(p.weights[i])[0];
      (m[bone] ??= []).push([p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]]);
    }
  }
  return out;
}
const pointsOn = (b, bone) => Object.values(b).flatMap((m) => m[bone] ?? []);

test('football gear: a helmet on the head, pads on the chest with the number lit in them, cleats under the feet', () => {
  assert.deepEqual([...ROBOT_GEAR], ['football', 'referee']);
  for (const build of ['standard', 'heavy']) {
    const bare = byBone(robotParts(build)), geared = byBone(robotParts(build, { gear: 'football', number: 12 }));
    assert.ok(pointsOn(geared, 'head').length > pointsOn(bare, 'head').length * 2, `${build}: a helmet`);
    // The helmet is wider than the head it goes over.
    const span = (pts) => Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
    assert.ok(span(geared.plate.head) > span(bare.plate.head) + 0.04, `${build}: the helmet's shell round the head`);
    assert.ok(geared.metal.head?.length > 0, `${build}: a facemask`);
    assert.ok(geared.glass.head?.length > 0, `${build}: a visor`);
    // The number in the glow, front and back; the bare robot has only its status light there.
    const lit = geared.glow.chest;
    assert.ok(lit.some((p) => p[2] > 0.05) && lit.some((p) => p[2] < -0.1), `${build}: the number front and back`);
    assert.ok(lit.length > bare.glow.chest.length * 10);
    // Cleats: studs under the soles.
    assert.ok(geared.metal.footL.some((p) => p[1] < 0) && geared.metal.footR.some((p) => p[1] < 0), `${build}: cleats`);
  }
  // Each number its own.
  const glowOf = (n) => byBone(robotParts('standard', { gear: 'football', number: n })).glow.chest.length;
  assert.notEqual(glowOf(11), glowOf(88));
  assert.notEqual(glowOf(1), glowOf(10));
});

test('the robot puts gear on and takes it off, keeping its finish; the number is 0 to 99', () => {
  const bot = createRobot(GFX, { detail: 0.5, color: 'red' });
  const count = () => bot.garment('robot').geometry.attributes.position.count;
  const bare = count();
  bot.setGear('football', { number: 54 });
  assert.equal(bot.finish.gear, 'football');
  assert.equal(bot.finish.number, 54);
  assert.ok(count() > bare);
  bot.setNumber(7);
  assert.equal(bot.finish.number, 7);
  bot.setBuild('heavy');
  assert.equal(bot.finish.gear, 'football', 'a new build keeps its gear');
  bot.setBuild('standard').setGear(null);
  assert.equal(count(), bare);
  assert.equal(bot.materials.plate.color.getHexString(), RESIN_COLORS.red.slice(1));
  bot.pose({ clip: 'run', t: 0.3, time: 0.3 });
  assert.throws(() => bot.setGear('scuba'), /gear/);
  assert.throws(() => bot.setNumber(100), /number/);
  assert.throws(() => bot.setNumber(-1), /number/);
  assert.throws(() => bot.setNumber(4.5), /number/);
  assert.throws(() => createRobot(GFX, { gear: 'scuba' }), /gear/);
  const fb = createRobot(GFX, { detail: 0.5, gear: 'football', number: 99 });
  assert.equal(fb.finish.number, 99);
});

test('referee gear: a striped shirt over the chest, black pants, a cap, a whistle, and the flag', () => {
  const bare = byBone(robotParts('standard')), ref = byBone(robotParts('standard', { gear: 'referee' }));
  // The shirt: the shell and the trim both all the way round the chest, outside it.
  const round = (pts) => new Set(pts.map((p) => Math.round((Math.atan2(p[2], p[0]) / Math.PI) * 4)));
  assert.ok(round(ref.trim.chest).size >= 8 && round(ref.plate.chest).size >= 8, 'stripes all the way round');
  // The pants: the thighs and the pelvis of the trim, none of the shell.
  assert.ok(ref.trim.thighL.length > 100 && !ref.plate.thighL, 'black pants');
  assert.ok(ref.trim.hips.length > bare.trim.hips.length && !ref.plate.hips?.some((p) => p[1] > 0.95), 'a black pelvis');
  // No status light on the chest under the shirt; the glow is the flag at the hip.
  assert.ok(!ref.glow.chest, 'no status light');
  assert.ok(ref.glow.hips.length > 0, 'the flag');
  // The cap over the head, and the whistle on the chest of the frame's metal, hanging clear of the shirt.
  assert.ok(ref.plate.head.length > bare.plate.head.length);
  const front = Math.max(...ref.plate.chest.map((p) => p[2]));
  assert.ok(Math.max(...ref.metal.chest.map((p) => p[2])) > front + 0.02, 'the whistle hangs out in front of the shirt');
});

test('every finger is whole: the palm reaches the knuckles, and the parts of a finger meet at each joint', () => {
  // (At rest each joint's pivot is inside what is built on both bones it joins, so the finger is in one piece; and each
  // joint has a ball round its pivot on the bone that turns there, so it stays in one piece however it bends.)
  const inside = (pts, q, pad = 0.002) => [0, 1, 2].every((i) => q[i] >= Math.min(...pts.map((p) => p[i])) - pad && q[i] <= Math.max(...pts.map((p) => p[i])) + pad);
  for (const [build, gear] of [['standard', null], ['heavy', null], ['standard', 'football']]) {
    const b = byBone(robotParts(build, { gear }));
    for (const [S, m] of [['L', 1], ['R', -1]]) for (const name of FINGER_NAMES) {
      const j = fingerJoints(name, m), chain = [`hand${S}`, `${name}1${S}`, `${name}2${S}`, `${name}3${S}`];
      for (let k = 0; k < 3; k++) {
        assert.ok(inside(pointsOn(b, chain[k]), j[k]), `${build}: ${chain[k]} does not reach the joint with ${chain[k + 1]}`);
        assert.ok(inside(pointsOn(b, chain[k + 1]), j[k]), `${build}: ${chain[k + 1]} does not reach the joint with ${chain[k]}`);
        // The ball: points of the turning bone's metal all round the pivot.
        const ball = (b.metal[chain[k + 1]] ?? []).filter((p) => Math.hypot(p[0] - j[k][0], p[1] - j[k][1], p[2] - j[k][2]) < 0.015);
        assert.ok(ball.some((p) => p[1] > j[k][1] + 0.005) && ball.some((p) => p[1] < j[k][1] - 0.005), `${build}: no ball at the ${name}'s joint ${k}`);
      }
    }
  }
});

test('every finger is set in the hand: a bone of it runs from inside the palm to the knuckle, and the plate is on the back', () => {
  for (const build of ['standard', 'heavy']) for (const m of [1, -1]) {
    const S = m > 0 ? 'L' : 'R', wrist = JOINTS.wrist, own = (material) => {
      const part = robotParts(build).find((p) => p.material === material), out = [];
      part.weights.forEach((w, v) => { if (w[`hand${S}`]) out.push(part.pos.slice(v * 3, v * 3 + 3)); });
      return out;
    };
    const palm = own('rubber'), plate = own('plate');
    for (const name of FINGER_NAMES) {
      const [x, y, z] = fingerJoints(name, m)[0];
      // All round the knuckle, not only on the side the palm is.
      const near = palm.filter((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 0.017);
      for (const [axis, at] of [[0, x], [2, z]]) assert.ok(near.some((p) => p[axis] < at - 0.004) && near.some((p) => p[axis] > at + 0.004), `${build} ${name}${S}: the hand is all round its knuckle`);
    }
    // At rest the palms face the thighs: the back of a hand is its outer side.
    const middle = plate.reduce((n, p) => n + p[0] * m, 0) / plate.length, across = palm.reduce((n, p) => n + p[0] * m, 0) / palm.length;
    assert.ok(middle > across + 0.01, `${build} ${S}: the plate is on the back of the hand`);
    assert.ok(Math.abs(plate.reduce((n, p) => n + p[2], 0) / plate.length - wrist[2] - 0.01) < 0.004, 'and in the middle of it');
  }
});

/** The robot of `build` posed: its skeleton, once `state` is on it. */
const posed = (bot, state) => { bot.pose({ time: state.t, ...state }); return bot.skeleton; };
const spot = (sk, bone, p) => sk.point(bone, p);
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('a shoulder stays on the body however high it is shrugged: its strut starts deep in the chest', () => {
  for (const build of ['standard', 'heavy']) {
    const b = byBone(robotParts(build)), bot = createRobot(GFX, { build, detail: 0.5 });
    for (const [S, m] of [['L', 1], ['R', -1]]) {
      const strut = b.rubber[`clavicle${S}`], inner = strut.reduce((a, p) => (p[0] * m < a[0] * m ? p : a));
      assert.ok(inner[0] * m < 0.07, `${build} ${S}: starts well inside the chest`);
      assert.ok(strut.some((p) => apart(p, [JOINTS.shoulder[0] * m, JOINTS.shoulder[1], JOINTS.shoulder[2]]) < 0.045), 'and reaches the shoulder');
      for (const clip of ['win', 'wave', 'leap', 'run', 'dance']) for (const t of [0.1, 0.3, 0.5, 0.7]) {
        const sk = posed(bot, { clip, t });
        assert.ok(apart(spot(sk, `clavicle${S}`, inner), spot(sk, 'chest', inner)) < 0.045, `${build} ${clip} ${t}: the strut has come out of the chest`);
      }
    }
  }
});

test('nothing that is under the shell comes through it: the waist under the chest, the pistons under a referee', () => {
  for (const build of ['standard', 'heavy']) {
    const b = byBone(robotParts(build)), low = b.plate.chest.filter((p) => p[1] < 1.17);
    const front = Math.max(...low.filter((p) => Math.abs(p[0]) < 0.03).map((p) => p[2])), waist = [...b.rubber.spine, ...b.metal.spine].filter((p) => p[1] > 1.13);
    assert.ok(waist.length && waist.every((p) => p[2] < front), `${build}: the waist is out in front of the chest`);
  }
  const ref = byBone(robotParts('standard', { gear: 'referee' }));
  for (const bone of ['armL', 'armR', 'thighL', 'thighR']) assert.ok(!ref.metal[bone]?.some((p) => Math.abs(p[2]) > 0.07), `${bone}: a piston through the cloth`);
});

test('the chest panel lies round the chest, facing out', () => {
  for (const build of ['standard', 'heavy']) {
    const part = robotParts(build).find((p) => p.material === 'rubber'), at = (v) => part.pos.slice(v * 3, v * 3 + 3), b = byBone(robotParts(build));
    const mine = (v) => part.weights[v].chest;
    let out = 0, all = 0;
    for (let i = 0; i < part.idx.length; i += 3) {
      const t = part.idx.slice(i, i + 3);
      if (!t.every(mine)) continue;
      const [A, B, C] = t.map(at), u = B.map((v, k) => v - A[k]), w = C.map((v, k) => v - A[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const mid = [0, 1, 2].map((k) => (A[k] + B[k] + C[k]) / 3 - [0, 1.4, -0.02][k]);
      all++;
      if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] > 0) out++;
    }
    assert.ok(all > 60 && out === all, `${build}: ${out} of ${all} of its faces look out`);
    // Its ends go back with the curve, where a flat panel's stood out.
    const mid = Math.max(...b.rubber.chest.map((p) => p[2])), edge = Math.max(...b.rubber.chest.map((p) => p[0])), end = Math.max(...b.rubber.chest.filter((p) => p[0] > edge - 0.004).map((p) => p[2]));
    assert.ok(end < mid - 0.008, `${build}: it does not follow the chest round`);
  }
});

test('the toes bend with his: what is ahead of the ball of the foot is on them, and the soles are on the floor', () => {
  for (const build of ['standard', 'heavy']) {
    const b = byBone(robotParts(build));
    for (const S of ['L', 'R']) {
      const toes = pointsOn(b, `toes${S}`), foot = pointsOn(b, `foot${S}`), far = (pts) => Math.max(...pts.map((p) => p[2])), low = (pts) => Math.min(...pts.map((p) => p[1]));
      assert.ok(far(toes) > far(foot) + 0.03, `${build}: toes ahead of the foot`);
      assert.ok(Math.abs(low(toes) - low(foot)) < 0.002 && low(foot) > 0 && low(foot) < 0.01, `${build}: flat on the floor`);
    }
  }
});

test('the robot waiter keeps the tray level in every clip he can, and his jaws are whole', () => {
  const m = createModel(GFX, waiter), k = m.skeleton, o = k.index.get('handL') * 12;
  for (const clip of ['idle', 'walk', 'run', 'sit', 'win', 'attack', 'dance', 'hit']) for (const t of [0, 0.3, 0.6, 1]) {
    m.pose({ clip, t, time: t * 2, seed: 1, speed: 1 });
    // (What is up for the tray is +z as sculpted.)
    const z = [2, 6, 10].map((i) => k.matrices[o + i]), up = z[1] / Math.hypot(...z);
    assert.ok(up > 0.995, `${clip} ${t}: the tray is tipped (${up})`);
  }
  // Knocked down, he loses it over the fall: no step from one sixtieth of the clip to the next, nor on going into it.
  const cup = [k.pivots[k.index.get('handL')][0], k.pivots[k.index.get('handL')][1] - 0.03, k.pivots[k.index.get('handL')][2] + 0.03];
  let was = null;
  for (let i = -1; i <= 60; i++) {
    m.pose(i < 0 ? { clip: 'idle', t: 0, time: 0, seed: 1, speed: 1 } : { clip: 'ko', t: i / 60, time: 0, seed: 1, speed: 1 });
    const now = k.point('handL', cup);
    if (was) assert.ok(apart(now, was) < 0.06, `ko ${i}/60: the tray jumps ${apart(now, was)}`);
    was = now;
  }
  // Every scrap of the mesh is a fair size: a jaw too thin for its grid came out as specks in the air.
  for (const def of [waiter, tinbot]) {
    const { position: P, index } = bake(def), root = Array.from({ length: P.length / 3 }, (_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    for (let i = 0; i < index.length; i += 3) { root[find(index[i])] = find(index[i + 1]); root[find(index[i + 1])] = find(index[i + 2]); }
    const size = new Map();
    root.forEach((_, i) => { const r = find(i); size.set(r, (size.get(r) ?? 0) + 1); });
    const specks = [...size.values()].filter((n) => n < 24).length;
    assert.equal(specks, 0, `${def.name}: ${specks} loose specks`);
  }
});
