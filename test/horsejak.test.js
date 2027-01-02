import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from '../src/gfx/index.js';
import { BOWS, CLIPS, DANCES, MOVES, STANCES, createHorsejak, horsejakPortrait } from '../src/people/index.js';
import { BONES } from '../src/people/horsejak/data.js';
import { BONES as INK } from '../src/people/ink/data.js';
import { DRAWINGS, createDrawing } from '../src/drawings.js';
import { createBowlingBall } from '../src/props/bowling-ball.js';
import { createBook } from '../src/props/book.js';
import { createClaudecaster } from '../src/instruments/index.js';
import { createKatana } from '../src/weapons/katana.js';

test('Horsejak keeps the ink skeleton, with pivots fitted to his own face', () => {
  const names = (a) => a.map(([name, parent]) => [name, parent]);
  assert.deepEqual(names(BONES), names(INK));
  for (const [i, [name, , at]] of INK.entries()) {
    if (!/^(eye|jaw|lip|tongue|brow|lid)/.test(name)) assert.deepEqual(BONES[i][2], at);
  }
  const actor = createHorsejak(GFX);
  for (const { data: d } of actor.parts) {
    assert.ok(d.count > 0 && d.count < 65536);
    assert.ok(d.index.every((i) => i < d.count), d.name);
    assert.ok(d.skinIndex.every((i) => i < BONES.length), d.name);
    for (let j = 0; j < d.count * 4; j += 4) {
      const w = d.skinWeight;
      assert.ok(Math.abs(w[j] + w[j + 1] + w[j + 2] + w[j + 3] - 1) < 0.0001, d.name);
    }
  }
});

test('Horsejak poses every movement family and can transition from a held pose', () => {
  const actor = createHorsejak(GFX);
  const poses = [
    ...CLIPS.map((clip) => ({ clip })),
    ...MOVES.map((attack) => ({ clip: 'attack', attack })),
    ...STANCES.map((stance) => ({ clip: 'stance', stance })),
    ...DANCES.map((dance) => ({ clip: 'dance', dance })),
    ...Object.keys(BOWS).map((bow) => ({ clip: 'bow', bow })),
  ];
  for (const pose of poses) {
    actor.pose({ ...pose, time: 0.31, t: 0.47 });
    assert.ok(actor.skeleton.matrices.every(Number.isFinite), JSON.stringify(pose));
  }
  actor.pose({ clip: 'idle', adjust: horsejakPortrait });
  for (const p of actor.parts) assert.ok(p.position.array.every(Number.isFinite), p.name);
  actor.freeze();
  actor.pose({ clip: 'run', from: 'frozen', time: 0.2, mix: 0.5 });
  const sword = createKatana(GFX);
  actor.hold(sword, { hand: 'R' });
  actor.pose({ clip: 'attack', attack: 'slash', t: 0.57 });
  assert.ok(actor.held('R'));
  actor.release('R');
  assert.ok(!actor.held('R'));
});

test('Blink, speech and expression move the lids, lips and tongue independently of the glasses', () => {
  const actor = createHorsejak(GFX), k = actor.skeleton;
  actor.pose({ clip: 'idle', time: 1.07 });
  for (const key of ['eyeL', 'lidUpR', 'lidLowL']) assert.ok(k.bone(key).scale[1] < 0.05);
  actor.pose({ clip: 'yell', time: 0.28 });
  assert.ok(k.bone('jaw').rot[0] > 0);
  assert.ok(k.bone('lipUpper').move[1] > 0);
  assert.ok(k.bone('tongue').move[1] > 0);
  assert.ok(k.bone('browR').move[1] < 0);
  const glasses = actor.parts.find((p) => p.name === 'spectacles');
  for (let i = 0; i < glasses.data.count; i++) assert.equal(glasses.data.skinIndex[i * 4], k.index.get('head'));
});

test('Horsejak gathers the hem and lifts the tail while kneeling, then returns to the portrait', () => {
  const actor = createHorsejak(GFX);
  const mesh = (name) => actor.parts.find((p) => p.name === name).position.array;
  const portrait = () => actor.pose({ clip: 'idle', adjust: horsejakPortrait });
  portrait();
  const before = ['shirt', 'shirt placket', 'tail', 'tail locks'].map((name) => [name, mesh(name).slice()]);
  actor.pose({ clip: 'stance', stance: 'seiza' });
  const bottom = (name) => Math.min(...mesh(name).filter((_, i) => i % 3 === 1));
  // The dock is lower than the toes but between them. Check the actual
  // vertex positions, including the swept tips beyond the shoe backs.
  const tail = mesh('tail');
  for (const side of ['left', 'right']) {
    const sole = mesh('sole ' + side);
    let gap2 = Infinity;
    for (let i = 0; i < tail.length; i += 3) {
      for (let j = 0; j < sole.length; j += 3) {
        const dx = sole[j] - tail[i], dy = sole[j + 1] - tail[i + 1], dz = sole[j + 2] - tail[i + 2];
        gap2 = Math.min(gap2, dx * dx + dy * dy + dz * dz);
      }
    }
    assert.ok(gap2 > 0.012 ** 2, side);
  }
  const hem = bottom('shirt') - actor.point('hips', actor.skeleton.pivots[actor.skeleton.index.get('hips')])[1];
  assert.ok(hem > 0);
  portrait();
  for (const [name, positions] of before) assert.deepEqual(mesh(name), positions, name);
});

test('the four fingers beyond each palm are separate connected surfaces with independent skinning', () => {
  const actor = createHorsejak(GFX);
  for (const side of ['left', 'right']) {
    const { data: { position, index, skinIndex, skinWeight } } = actor.parts.find((p) => p.name === 'arm ' + side);
    // Cut across the proximal phalanges in bind space, past the soft
    // webbing. Each component here has one finger's weights only.
    const links = new Map();
    for (let i = 0; i < index.length; i += 3) {
      const face = index.subarray(i, i + 3);
      if (face.some((v) => position[3 * v + 1] >= 0.779)) continue;
      for (const v of face) {
        if (!links.has(v)) links.set(v, new Set());
        for (const w of face) links.get(v).add(w);
      }
    }
    const digits = [];
    while (links.size) {
      const todo = [links.keys().next().value], bones = new Set();
      while (todo.length) {
        const v = todo.pop();
        if (!links.has(v)) continue;
        todo.push(...links.get(v));
        links.delete(v);
        for (let j = v * 4; j < v * 4 + 4; j++) {
          if (skinWeight[j]) bones.add(BONES[skinIndex[j]][0].slice(0, -2));
        }
      }
      assert.equal(bones.size, 1, side);
      digits.push(...bones);
    }
    assert.deepEqual(digits.sort(), ['index', 'middle', 'pinky', 'ring'], side);
  }
});

test('Horsejak leaves the original finishes on held, carried and worn objects', () => {
  const actor = createHorsejak(GFX);
  const sword = createKatana(GFX, { gripColor: '#dc223d' }), instrument = createClaudecaster(GFX);
  for (const item of [sword, createBowlingBall(GFX, { radius: 0.108, widthSegments: 32, heightSegments: 24 }),
    createBook(GFX, { size: 0.45, pageCount: 8 }), instrument]) {
    const object = item.group ?? item, original = new Map();
    object.traverse((m) => { if (m.isMesh) original.set(m, m.material); });
    const guitar = item === instrument;
    if (guitar) actor.putOn(item);
    else actor.hold(item, { hand: item === sword ? 'R' : 'L' });
    if (item === sword) sword.setGripColor('#2266cc');
    actor.pose({ clip: guitar ? 'play' : 'idle', time: 0.2 });
    let checked = 0, lines = 0;
    object.traverse((m) => {
      if (m.userData.inkLine) lines++;
      if (!original.has(m)) return;
      assert.deepEqual([m.material].flat().map((x) => x.id), [original.get(m)].flat().map((x) => x.id), m.name);
      checked++;
    });
    assert.ok(checked > 0 && lines > 0);
    if (guitar) {
      // During a change of chord, the two fingertips must stay a finger width apart.
      const k = actor.skeleton, joint = (n) => k.point(n, k.pivots[k.index.get(n)]);
      for (const time of [0, 1.9, 2.4, 3.875, 4.4, 6.4]) {
        actor.pose({ clip: 'play', time });
        const ring = joint('ring3L'), little = joint('pinky3L');
        assert.ok(Math.hypot(...ring.map((x, i) => x - little[i])) >= 0.015, String(time));
      }
      actor.remove(item);
      assert.equal(object.getObjectByName('tremolo arm').rotation.z, 0);
    } else actor.release();
    object.traverse((m) => assert.ok(!m.userData.inkLine));
  }
});

test('all live drawing filters cover Horsejak and his prop, then restore Studio without doubling the outlines', () => {
  const actor = createHorsejak(GFX), sword = createKatana(GFX);
  actor.hold(sword);
  const shirt = actor.parts.find((p) => p.name === 'shirt').mesh;
  const paint = shirt.material, drawing = createDrawing(GFX).draw(actor.group);
  assert.equal(paint.userData.drawnColor, true);
  for (const style of DRAWINGS) {
    drawing.setDrawing(style);
    drawing.render(0.25, () => {
      const changed = (m) => style === 'cel' ? m.toon : m.isShaderMaterial;
      assert.ok(changed(shirt.material), style);
      assert.ok(changed(sword.ito.material), style);
      actor.group.traverse((o) => assert.ok(o.children.filter((c) => c.userData.inkLine && c.visible).length <= 1));
    });
    assert.equal(shirt.material, paint);
    actor.pose({ clip: 'walk', time: 0.23 });
  }
  drawing.dispose();
  actor.release();
});

test('the asset viewer style controls and explicit clips use the same arm corrections', () => {
  // The keeper uses the previous frame to steer around obstacles. Both
  // actors must approach each pose from the same preceding movement.
  const actor = createHorsejak(GFX), viewer = createHorsejak(GFX);
  for (const [clip, move] of [['attack', 'high-block'], ['bow', 'salute'], ['dance', 'swim'], ['stance', 'batter']]) {
    const state = { clip, time: 1.96, t: 0.75 };
    actor.setStyle({}).pose({ ...state, [clip]: move });
    viewer.setStyle({ [clip]: move }).pose(state);
    assert.deepEqual(viewer.skeleton.matrices, actor.skeleton.matrices, move);
  }
});

test('the palm rests against the ball and clears the katana wrapping on either side', () => {
  const actor = createHorsejak(GFX);
  const ball = createBowlingBall(GFX, { radius: 0.108, widthSegments: 60, heightSegments: 48 }), sword = createKatana(GFX);
  for (const hand of ['L', 'R']) {
    const p = actor.parts.find((part) => part.name === (hand === 'L' ? 'arm left' : 'arm right'));
    for (const item of [ball, sword]) {
      actor.hold(item, { hand }).pose({ clip: 'idle', time: 0 });
      const inverse = (item.group ?? item).matrix.clone().invert(), point = new GFX.Vector3();
      let gap = Infinity;
      for (let i = 0; i < p.position.count; i++) {
        point.fromArray(p.position.array, 3 * i).applyMatrix4(inverse);
        if (item === ball) gap = Math.min(gap, point.length() - 0.108);
        else if (point.y >= sword.gripBounds.bottom && point.y <= sword.gripBounds.top) {
          gap = Math.min(gap, Math.hypot(point.x, point.z) - 0.0179);
        }
      }
      assert.ok(gap >= 0 && gap < 0.002, hand + ' ' + gap);
      actor.release();
    }
  }
});
