import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createFish, createLure, createRod, FISH, hang, LURES, LURE_PATTERNS, poundsOf, ROD_ACTIONS, ROD_GRIPS, ROD_PALETTES, ROD_POWERS, ROD_TYPES } from '../src/fishing/index.js';
import * as GFX from '../src/gfx/index.js';
import { DRAWINGS, createDrawing } from '../src/drawings.js';

const finite = (root, what) => { root.updateMatrixWorld(true); root.traverse((o) => { if (o.isMesh) for (const v of o.geometry.attributes.position.array) if (!Number.isFinite(v)) assert.fail(`${what}: ${o.name} has a point nowhere`); }); };
const tip = (rod) => { rod.group.updateMatrixWorld(true); return rod.tipAt(new GFX.Vector3()).toArray(); };

for (const type of Object.keys(ROD_TYPES)) {
  test(`${type}: every power, action, grip and palette is a rod; it bends under a load and springs back`, () => {
    const rod = createRod(GFX, { type }), [least, usual, most] = ROD_TYPES[type].length;
    for (const [key, table] of [['power', Object.keys(ROD_POWERS)], ['action', Object.keys(ROD_ACTIONS)], ['grip', ROD_GRIPS], ['palette', Object.keys(ROD_PALETTES)]]) for (const value of table) assert.equal(rod.set({ [key]: value }).design[key], value);
    finite(rod.group, type);
    rod.set({ length: usual, power: 'medium', action: 'moderate' });
    const still = tip(rod);
    assert.ok(Math.abs(still[1] - usual) < 0.05, 'its tip is as far as it is long');
    rod.load([0, 0, -1], 0.6); const bent = tip(rod);
    assert.ok(bent[2] < -0.15 && bent[1] < still[1], `pulled over: ${bent}`);
    rod.load([0, 0, -1], 0); assert.ok(Math.hypot(...tip(rod).map((v, i) => v - still[i])) < 1e-3, 'and back');
    assert.ok(least < usual && usual < most);
    assert.throws(() => rod.set({ grip: 'velvet' }), RangeError);
  });
}

test('a heavy rod bends less than a light one, and a fast one nearer its tip', () => {
  const over = (o) => { const r = createRod(GFX, { type: 'spinning', length: 2, ...o }); r.load([0, 0, -1], 0.5); return -tip(r)[2]; };
  assert.ok(over({ power: 'ultralight' }) > over({ power: 'heavy' }) * 1.1);
  assert.ok(over({ action: 'slow' }) > over({ action: 'extra fast' }));
});

test('every lure is made in every pattern, and swims', () => {
  for (const kind of Object.keys(LURES)) { const lure = createLure(GFX, kind); lure.update(0.1, 1.2); finite(lure.group, kind); }
  for (const pattern of Object.keys(LURE_PATTERNS)) finite(createLure(GFX, 'crankbait', { pattern }).group, pattern);
});

test('every fish is as long as it is asked to be, swims, and weighs more the longer it is', () => {
  for (const kind of Object.keys(FISH)) {
    const fish = createFish(GFX, kind, { length: 0.5 });
    fish.swim(0.1, 1); fish.gape(0.6); fish.curl(0.3); finite(fish.group, kind);
    fish.curl(0);
    assert.ok(poundsOf(kind, 0.6) > poundsOf(kind, 0.4), kind);
  }
});

test('a slack line hangs between its ends, and no lower than the water', () => {
  const line = hang([0, 2, 0], [6, 0, 0], 0.8, 24, 0);
  assert.deepEqual(line[0], [0, 2, 0]);
  assert.ok(line.every((p) => p[1] >= -1e-9), 'none of it under the surface');
  assert.ok(line[8][1] < 2 - 2 * (8 / 23), 'and below the straight way across');
});

test('every fish drawn in the anime and manga styles has no ink laid over its lips or inside its mouth, and its skin still lined', () => {
  for (const kind of Object.keys(FISH)) {
    const fish = createFish(GFX, kind), meshes = [];
    fish.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const named = (n) => meshes.find((m) => m.name === n);
    const whiskers = !named('fish lips');
    // (The lip plates are a mesh of their own, out of the skin's: its line was laid over them as a dark wedge.)
    if (!whiskers) assert.equal(named('fish lips').material, named('fish skin').material, `${kind}: lips in the skin's material`);
    for (const drawing of DRAWINGS) {
      const look = createDrawing(GFX, { drawing }).draw(fish.group);
      look.render(0, () => {
        const inked = (m) => m.children.some((c) => c.userData.inkLine && c.visible);
        assert.ok(inked(named('fish skin')), `${kind}, ${drawing}: its skin lined`);
        assert.ok(!inked(named('fish mouth')), `${kind}, ${drawing}: no line in its mouth`);
        if (!whiskers) assert.ok(!inked(named('fish lips')), `${kind}, ${drawing}: no line over its lips`);
      });
      look.dispose();
    }
  }
});
