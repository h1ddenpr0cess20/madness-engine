import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as G from 'madness-engine/gfx';
import { createDuelist } from 'madness-engine/people/duelist';
import { createCrown, CROWNS, createThrone, createBrazier, createCourtArcade } from 'madness-engine/props/regalia';
import { createBroadsword, createShield } from 'madness-engine/weapons';

test('the court has complete triangles and independent finishes', async () => {
  const throne = await createThrone(G);
  const other = await createThrone(G);
  throne.setColors({ velvet: '#004400' });
  assert.notEqual(throne.materials.velvet.color.r, other.materials.velvet.color.r);
  assert.throws(() => createCrown(G, { style: 'typo' }));
  for (const item of [
    throne,
    other,
    await createBrazier(G),
    await createCourtArcade(G),
    ...(await Promise.all(CROWNS.map((style) => createCrown(G, { style })))),
  ]) {
    for (const { geometry: g } of item.group.children) {
      assert.ok(g.index.count > 0 && !(g.index.count % 3));
      assert.ok(g.index.array.every((i) => i < g.attributes.position.count));
      assert.ok(g.attributes.normal.array.every(Number.isFinite));
    }
    item.dispose();
  }
});

for (const figure of ['male', 'female'])
  test(figure + ' harness stays a single weighted surface across blends', async () => {
    const h = await createDuelist(G, { figure, hair: false });
    h.setFeatures({ Age: 0.4 });
    const suit = h.group.children[0].children.find((m) => m.name === 'body / Suit');
    const g = suit.geometry;
    assert.ok(suit.material.map.image.data.some((x) => x));
    assert.ok(suit.material.ormMap.image.data.some((x, i) => i % 4 === 2 && x === 212));
    assert.equal(g.groups.length, 5);
    assert.equal(
      g.groups.reduce((a, b) => a + b.count, 0),
      g.index.count,
    );
    assert.ok(g.index.array.every((i) => i < g.attributes.position.count));
    h.hold(createBroadsword(G));
    h.hold(createShield(G, { fit: { side: 'L' } }), { hand: 'L' });
    for (const clip of [
      'stance',
      'walk',
      'slash',
      'chop',
      'parry',
      'riposte',
      'front-kick',
      'slip',
      'hit',
      'ko',
    ]) {
      h.freeze();
      for (const t of [0, 0.15, 0.34, 0.48, 0.7, 1]) {
        h.livePose({ clip, t, from: 'frozen', mix: Math.min(1, t * 5) });
        assert.ok(g.attributes.position.array.every(Number.isFinite));
        assert.ok(h.skeleton.matrices.every(Number.isFinite));
      }
    }
    h.dispose();
  });

test('the flame sheet loops without sampling the next cell', async () => {
  const { createFlame } = await import('madness-engine/props/regalia');
  const a = createFlame(G),
    b = createFlame(G, 37);
  const map = a.group.material.map;
  assert.notEqual(map.offset.x, b.group.material.map.offset.x);
  a.step(63 / 46);
  assert.equal(map.offset.y, 7 / 8);
  a.step(64 / 46);
  assert.equal(map.offset.x + map.offset.y, 0);
  assert.equal(map.image.data.length, 896 * 896 * 4);
  a.dispose();
  b.dispose();
});

test('the High Court steps and four house finishes', async () => {
  const { createDais } = await import('madness-engine/props/high-court');
  const { HARNESSES, harnessMaps } = await import('../src/people/hero/harness.js');
  const steps = createDais(G, { velvet: '#361211' });
  assert.equal(steps.materials.velvet.color.getHexString(), '361211');
  assert.equal(steps.group.children.length, 20);
  steps.dispose();
  const fake = { attributes: { uv: { array: [0.05, 0.05, 0.95, 0.05, 0.5, 0.95] } }, index: { array: [0, 1, 2] } };
  const pattern = [-0.14, 1.29, 0.15, 0.14, 1.29, 0.15, 0, 1.553, 0.13];
  const values = new Set();
  for (const house of HARNESSES) {
    const maps = harnessMaps(
      G,
      'male',
      fake,
      pattern,
      { house, plate: '#555555', mail: '#131313', trim: '#f7d899', cloth: '#681013', leather: '#361912' },
      1024,
    );
    let total = 0;
    for (let i = 0; i < maps.map.image.data.length; i += 4) total += maps.map.image.data[i];
    values.add(total);
    Object.values(maps).forEach((t) => t.dispose());
  }
  assert.equal(values.size, 4);
});
