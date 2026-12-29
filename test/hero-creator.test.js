import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { createFootballPlayer, createHero } from 'madness-engine/people';
import { MARK_LIMITS, MARKS } from '../src/people/hero/marks.js';
import { SHAPES, SIZES } from '../src/people/hero/shape.js';

const still = (skeleton) => { for (const b of skeleton.pose) { b.rot.fill(0); b.move.fill(0); } };
const all = (who) => { const list = []; who.group.traverse((m) => { if (m.isMesh) list.push(m); }); return list; };
const skin = (who) => all(who).find((m) => /^body\s+\/\s+Skin/.test(m.name));
const layer = (who) => all(who).find((m) => m.name === 'marks' && m.visible);
const points = (mesh) => mesh.geometry.attributes.position.array;
const moved = (a, b) => { let far = 0, count = 0; for (let i = 0; i < a.length; i += 3) { const d = Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]); far = Math.max(far, d); if (d > 1e-5) count++; } return { far, count }; };
const bare = { gear: { Helmet: 'None', 'Eye black': 'None' } };

for (const figure of ['male', 'female']) {
  test(`each of the ${figure} sliders moves what it is named for, and goes back`, async () => {
    const player = await createFootballPlayer(GFX, { figure, ...bare });
    player.pose({ clip: 'idle', time: 0, after: still });
    const seen = () => new Map(all(player).filter((m) => m.visible).map((m) => [m, points(m).slice()])), before = seen();
    for (const key of [...Object.keys(SHAPES), ...Object.keys(SIZES)]) {
      const [least, most, usual] = player.limits[key];
      for (const value of [least, most]) {
        if (value === usual) continue;
        player.setFeatures({ [key]: value });
        player.pose({ clip: 'idle', time: 0, after: still });
        let far = 0;
        for (const [mesh, was] of before) { const now = points(mesh); assert.ok(now.every(Number.isFinite) && mesh.geometry.attributes.normal.array.every(Number.isFinite), `${key}: ${mesh.name}`); far = Math.max(far, moved(now, was).far); }
        assert.ok(far > 0.0008 && far < 0.09, `${key} at ${value} moves ${far} m`);
      }
      player.setFeatures({ [key]: usual });
    }
    player.pose({ clip: 'idle', time: 0, after: still });
    for (const [mesh, was] of before) assert.ok(moved(points(mesh), was).far < 1e-6, `${mesh.name} is as it was`);
  });

  test(`what the ${figure} wears goes with a changed body`, async () => {
    const player = await createFootballPlayer(GFX, { figure, ...bare });
    const jersey = () => points(all(player).find((m) => m.name === 'jersey'));
    player.pose({ clip: 'idle', time: 0, after: still });
    const flat = jersey().slice();
    player.setFeatures({ Belly: 1 });
    player.pose({ clip: 'idle', time: 0, after: still });
    assert.ok(moved(jersey(), flat).far > 0.03);
  });
}

test('marks lie on the skin itself, and only when there are any', async () => {
  const player = await createFootballPlayer(GFX, bare);
  assert.equal(layer(player), undefined);
  player.customize({ features: { Freckles: 0.6 } });
  const on = layer(player), face = skin(player);
  assert.equal(on.geometry.attributes.position, face.geometry.attributes.position, 'the very points of the skin');
  const kept = (picture = on.material.map.image.data) => { let n = 0; for (let i = 3; i < picture.length; i += 4) if (picture[i] > 20) n++; return n; }, freckles = kept();
  assert.ok(freckles > 500);
  player.customize({ features: { Freckles: 0, Age: 0 } });
  assert.equal(layer(player), undefined);
  for (const [key, options] of Object.entries(MARKS)) for (const v of options.slice(1)) {
    player.customize({ [key]: v });
    assert.ok(kept() > 40, `${key} ${v}`);
    player.customize({ [key]: 'none' });
  }
  for (const key of Object.keys(MARK_LIMITS)) { player.setFeatures({ [key]: 1 }); assert.ok(kept() > 500, key); player.setFeatures({ [key]: 0 }); }
  assert.equal(layer(player), undefined);
});

test('lipstick is its own color, on any skin', async () => {
  const hero = await createHero(GFX, { figure: 'female', colors: { Lips: '#d0607a', Skin: '#432519' } }), { data } = layer(hero).material.map.image;
  let strongest = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > data[strongest + 3]) strongest = i;
  assert.ok(data[strongest + 3] > 200);
  [0xd0, 0x60, 0x7a].forEach((c, i) => assert.ok(Math.abs(data[strongest + i] - c) <= 2));
});

test('brows take a color and leave the lashes theirs; a color can be his own again', async () => {
  const player = await createFootballPlayer(GFX, bare), brows = all(player).find((m) => /Brows/.test(m.name));
  assert.equal(brows.geometry.attributes.color, undefined);
  player.setColors({ Brows: '#e7c892', Lips: '#a02040', Beard: '#b76534' });
  const shades = new Set(); const { array } = brows.geometry.attributes.color; for (let i = 0; i < array.length; i += 3) shades.add(array[i].toFixed(3));
  assert.equal(shades.size, 2);
  player.setColors({ Lips: null, Beard: null });
  assert.equal(player.colors.Lips, null);
  assert.throws(() => player.setColors({ Brows: null }), RangeError);
  assert.throws(() => player.setColors({ Jersey: null }), RangeError);
  assert.throws(() => player.customize({ tattoo: 'anchor' }), RangeError);
});

test('a whole design comes back from JSON, on a player and on a hero', async () => {
  const patch = { features: { 'Ear point': 1, 'Neck size': 0.4, Age: 0.5, 'Head size': -0.5 }, scar: 'claw', mole: 'chin', tattoo: 'star', colors: { Eyes: '#7a5a1c', Lips: null, Brows: '#8d5a34' } };
  for (const make of [() => createFootballPlayer(GFX, bare), () => createHero(GFX)]) {
    const [a, b] = [await make(), await make()];
    a.customize(patch);
    b.customize(JSON.parse(JSON.stringify(a.design)));
    assert.deepEqual(b.design, a.design);
    a.reset();
    assert.deepEqual(a.design, a.defaults);
  }
});
