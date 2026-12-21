import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { createZenithHero, ZENITH_HEROES, MOVES, STANCES, DANCES, BOWS, CLIPS } from 'madness-engine/people';

import { createKatana } from '../src/weapons/katana.js';

const weapon = (hands = 'one-handed') => ({
  group: new GFX.Group(), handling: { hands }, gripBounds: { bottom: -0.21, top: 0.05 },
});

for (const name of ZENITH_HEROES) {
  test(name + ' keeps the pelvis stable, loops smoothly and blends from the displayed frame', async () => {
    const hero = await createZenithHero(GFX, { name });
    const k = hero.skeleton;
    const belt = hero.group.children[0].children.filter((m) => m.name.startsWith('belt /'));
    assert.ok(belt.length);
    hero.livePose({ after: (skeleton) => skeleton.reset() });
    const rest = belt.map((m) => m.geometry.attributes.position.array.slice());
    for (const clip of ['sit', 'sweep-kick', 'roundhouse', 'side-kick']) {
      hero.livePose({ clip, t: 0.46 });
      belt.forEach((mesh, j) => {
        const p = mesh.geometry.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          const expected = k.point('hips', rest[j].subarray(i, i + 3));
          assert.ok(expected.every((v, axis) => Math.abs(v - p[i + axis]) < 1e-5), clip + ' belt');
        }
      });
    }
    // The two sides of an automatic replay should meet. The same take
    // at explicit t=1 still holds the final pose for games.
    for (const clip of ['jump', 'leap', 'sit', 'win', 'knockdown', 'noto', 'read', 'talk']) {
      const end = hero.duration(clip);
      hero.pose({ clip, time: end - 1e-6 });
      const previous = k.matrices.slice();
      hero.pose({ clip, time: end + 1e-6 });
      assert.ok(previous.every((v, i) => Math.abs(v - k.matrices[i]) < 0.001), clip);
    }
    hero.pose({ clip: 'knockdown', t: 1 });
    assert.ok(k.bone('hips').move[1] < -0.65);
    for (const clip of ['whirl', 'front-kick', 'men']) {
      if (clip === 'men') hero.hold(createKatana(GFX));
      hero.livePose({ clip, t: clip === 'whirl' ? 0.98 : 0.43 });
      const previous = k.matrices.slice();
      hero.freeze().livePose({ from: 'frozen', mix: 0, clip: 'idle' });
      assert.deepEqual(k.matrices, previous);
      hero.livePose({ from: 'frozen', mix: 0.5, clip: 'idle' });
      if (clip === 'whirl') assert.ok(k.matrices[0] > 0.98, 'do not unwind a spin');
      const midway = k.matrices.slice();
      hero.freeze().livePose({ from: 'frozen', mix: 0, clip: 'run', time: 0.2 });
      assert.deepEqual(k.matrices, midway);
    }
    hero.dispose();
  });

  test(name + ' performs the human repertoire and grips items independently and with both hands', async () => {
    const hero = await createZenithHero(GFX, { name });
    const k = hero.skeleton;
    // The viewer activates live motion even when the hero is empty-handed.
    const visible = () => {
      const meshes = [];
      hero.group.traverseVisible((o) => { if (o.isMesh) meshes.push(o.name); });
      return meshes;
    };
    const original = visible();
    hero.setStyle({ attack: 'slash' });
    assert.deepEqual(visible(), original, 'motion guide must not add its own meshes');
    const wrist = (side) => {
      const key = 'hand' + side;
      return new GFX.Vector3(...k.point(key, k.pivots[k.index.get(key)]));
    };
    const near = (item, hand, y = 0) => {
      const grip = new GFX.Vector3(0, y, 0).applyMatrix4(item.group.matrix);
      const distance = grip.distanceTo(wrist(hand));
      assert.ok(distance < 0.14, hand + ' wrist to grip ' + distance);
    };
    for (const clip of [...CLIPS, ...MOVES]) assert.ok(hero.clips.includes(clip), clip);
    for (const [clip, field, options] of [
      ['attack', 'attack', hero.actions.attacks], ['stance', 'stance', STANCES],
      ['dance', 'dance', DANCES], ['bow', 'bow', Object.keys(BOWS)],
    ]) {
      const signatures = new Set();
      for (const value of options) {
        hero.livePose({ clip, [field]: value, t: 0.46, time: 0.7 });
        const pose = k.pose.flatMap((b) => [...b.rot, ...b.move]);
        assert.ok(pose.every(Number.isFinite));
        signatures.add(pose.join(','));
      }
      assert.ok(signatures.size > options.length * 0.85, clip + ' ' + signatures.size);
    }
    const left = weapon(), right = weapon(), great = weapon('two-handed');
    hero.hold(left, { hand: 'L' }).pose({ clip: 'thrust', t: 0.3 });
    near(left, 'L');
    hero.hold(right).pose({ clip: 'attack', attack: 'slash', t: 0.6 });
    near(left, 'L');
    near(right, 'R');
    assert.equal(hero.held('L'), left);
    hero.hold(great);
    assert.equal(hero.held('L'), null);
    assert.equal(left.group.parent, null);
    assert.equal(right.group.parent, null);
    hero.pose({ clip: 'stance', stance: 'kendo', t: 0.3 });
    near(great, 'R');
    near(great, 'L', -0.1);
    hero.freeze().pose({ from: 'frozen', mix: 0.6, clip: 'chop', t: 0.44 });
    near(great, 'R');
    assert.equal(hero.release(), great);
    assert.equal(great.group.parent, null);
    const katana = createKatana(GFX);
    const { top, bottom } = katana.gripBounds;
    const at = Math.max((bottom + top) / 2, top - 0.05);
    hero.hold(katana);
    for (const t of [0.25, 0.4, 0.6, 0.7]) {
      hero.pose({ clip: 'attack', attack: 'men', t });
      near(katana, 'R', at);
      near(katana, 'L', at - katana.secondGrip);
    }
    assert.equal(hero.release(), katana);
    assert.deepEqual(visible(), original, 'only the hero remains after release');
    hero.hands('fist', { hand: 'L' }).setStyle({ stance: 'boxing', lead: 'R' }).pose({ clip: 'stance' });
    hero.dispose();
  });
}
