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
  assert.throws(() => player.customize({ mole: 'nose' }), RangeError);
});

test('a whole design comes back from JSON, on a player and on a hero', async () => {
  const patch = { features: { 'Ear point': 1, 'Neck size': 0.4, Age: 0.5, 'Head size': -0.5 }, scar: 'claw', mole: 'chin', piercings: { septum: 'clicker', lobeL: { type: 'tunnel', size: 1.4 } }, tattoos: { face: 'bars', forearmR: { text: 'Loud' }, bandL: 'tribal' }, colors: { Eyes: '#7a5a1c', Lips: null, Brows: '#8d5a34' } };
  for (const make of [() => createFootballPlayer(GFX, bare), () => createHero(GFX)]) {
    const [a, b] = [await make(), await make()];
    a.customize(patch);
    b.customize(JSON.parse(JSON.stringify(a.design)));
    assert.deepEqual(b.design, a.design);
    a.reset();
    assert.deepEqual(a.design, a.defaults);
  }
});

const worn = (who, kind) => all(who).filter((m) => m.name.startsWith(kind));
const box = (a, from = 0, to = a.length / 3) => { const c = [0, 0, 0]; for (let v = from; v < to; v++) for (let k = 0; k < 3; k++) c[k] += a[3 * v + k] / (to - from); return c; };

for (const figure of ['male', 'female']) {
  test(`everything a ${figure} can be pierced with sits on the skin it goes through, and goes with it`, async () => {
    const player = await createFootballPlayer(GFX, { figure, ...bare }), head = points(skin(player)), kinds = Object.entries(player.choices.piercings);
    player.pose({ clip: 'idle', time: 0, after: still });
    const far = (c) => { let d = 9; for (let i = 0; i < head.length; i += 3) d = Math.min(d, Math.hypot(head[i] - c[0], head[i + 1] - c[1], head[i + 2] - c[2])); return d; };
    const most = Math.max(...kinds.map(([, types]) => types.length));
    for (let i = 0; i < most; i++) for (const [site, types] of kinds) {
      if (!types[i]) continue;
      player.setPiercings({ ...Object.fromEntries(kinds.map(([k]) => [k, null])), [site]: types[i] });
      const [metal] = worn(player, 'piercings jewelry'), P = points(metal);
      assert.ok(P.length > 200 && P.every(Number.isFinite), `${site} ${types[i]}`);
      assert.ok(far(box(P)) < 0.016, `${site} ${types[i]} is ${far(box(P))} m off`);
      const side = site.endsWith('L') ? 1 : site.endsWith('R') ? -1 : 0;
      if (side) assert.ok(box(P)[0] * side > 0.008, site);
    }
    // A ring keeps its shape while the lip it is in goes down.
    player.setPiercings({ ...Object.fromEntries(kinds.map(([k]) => [k, null])), labret: 'captive' });
    const ring = points(worn(player, 'piercings jewelry')[0]), size = () => Math.hypot(ring[0] - ring[90], ring[1] - ring[91], ring[2] - ring[92]), before = [box(ring)[1], size()];
    player.pose({ clip: 'idle', time: 0, after: (s) => { still(s); s.bone('jaw').rot[0] = 0.3; } });
    assert.ok(box(ring)[1] < before[0] - 0.005 && Math.abs(size() - before[1]) < 1e-5);
  });

  test(`a ${figure}'s tattoos are on the very points of the skin`, async () => {
    const player = await createFootballPlayer(GFX, { figure, ...bare, tattoos: { sleeveL: 'patchwork', neckL: 'swallow', wristR: 'barbed', cheekR: 'tear' } });
    player.setFeatures({ Mass: 0.2, 'Arm size': 0.6 });
    player.pose({ clip: 'run', time: 0.3 });
    const spots = new Set(worn(player, 'tattoo').map((m) => m.name));
    assert.deepEqual([...spots].sort(), ['tattoo cheekR', 'tattoo neckL', 'tattoo sleeveL', 'tattoo wristR']);
    for (const m of worn(player, 'tattoo')) {
      const on = m.parent, own = new Set(), P = points(on), Q = points(m);
      for (let i = 0; i < P.length; i += 3) own.add(`${P[i]},${P[i + 1]},${P[i + 2]}`);
      for (let i = 0; i < Q.length; i += 3) assert.ok(own.has(`${Q[i]},${Q[i + 1]},${Q[i + 2]}`), m.name);
      assert.equal(m.material.depthWrite, false);
    }
  });
}

test('a helmet covers the ears, a sleeve what is on the arm, and all of it comes off', async () => {
  const player = await createFootballPlayer(GFX, { ...bare, piercings: { lobeL: true }, tattoos: { forearmL: 'skull' } });
  assert.ok(worn(player, 'piercings').length && worn(player, 'tattoo').length);
  player.setGear({ Helmet: player.choices.gear.Helmet?.find((v) => v !== 'None') ?? 'Matte', Sleeves: 'Both' });
  assert.equal(worn(player, 'piercings').length, 0);
  assert.equal(worn(player, 'tattoo').filter((m) => m.geometry.index.count > 60).length, 0);
  assert.equal(player.piercings.lobeL.type, 'captive', 'he still has it');
  player.setGear({ Helmet: 'None', Sleeves: 'Bare' });
  assert.ok(worn(player, 'piercings').length && worn(player, 'tattoo').length);
  player.reset();
  assert.equal(worn(player, 'tattoo').length, 0);
  for (const bad of [{ piercings: { elbow: 'hoop' } }, { piercings: { septum: 'plug' } }, { tattoos: { neckL: 'cat' } }, { tattoos: { face: 'rose' } }]) assert.throws(() => player.customize(bad), RangeError);
  assert.throws(() => player.setTattoos(['rose']), TypeError);
});

test('a hero in his suit has his neck and face, and in short sleeves his arms', async () => {
  const hero = await createHero(GFX, { includeWardrobe: true, tattoos: { forearmL: 'anchor', cheekL: 'star' }, piercings: { browL: true, helixL: 'hoop' } });
  assert.deepEqual([...new Set(worn(hero, 'tattoo').map((m) => m.name))], ['tattoo cheekL']);
  const metal = () => points(worn(hero, 'piercings jewelry')[0]).length, both = metal();
  hero.customize({ mask: hero.choices.mask.find((m) => !['none', 'cowl'].includes(m)) });
  assert.ok(metal() < both);
  hero.customize({ mask: 'none', ...hero.looks.Boardwalk });
  assert.ok(worn(hero, 'tattoo forearmL').length);
  // The wardrobe's earrings are not worn in a lobe that has something of his own in it.
  const theirs = () => { const out = []; hero.group.traverse((m) => { if (m.name.startsWith('Earrings') && m.visible) out.push(m); }); return out.length; };
  hero.customize({ Earrings: 'Hoops' });
  assert.ok(theirs());
  hero.setPiercings({ lobeR: 'plug' });
  assert.equal(theirs(), 0);
  hero.customize(hero.looks.Moto);
  assert.equal(worn(hero, 'tattoo forearmL').length, 0);
});

for (const figure of ['male', 'female']) test(`a ${figure}'s shut lips meet from corner to corner`, async () => {
  const player = await createFootballPlayer(GFX, { figure, ...bare }), sk = player.skeleton, lip = sk.pivots[sk.index.get('lipUpper')], corner = sk.pivots[sk.index.get('lipCornerL')][0];
  // The lips as every clip holds them, and the head straight.
  player.pose({ clip: 'idle', time: 0, after: (s) => { const shut = ['lipUpper', 'lipLower'].map((n) => s.bone(n).move[1]); still(s); ['lipUpper', 'lipLower'].forEach((n, i) => { s.bone(n).move[1] = shut[i]; }); } });
  const P = points(skin(player)), T = skin(player).geometry.index.array, near = [];
  for (let i = 0; i < T.length; i += 3) { const t = [T[i], T[i + 1], T[i + 2]].map((v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]]); if (Math.abs(t[0][0]) < 0.04 && Math.abs(t[0][1] - lip[1]) < 0.02) near.push(t); }
  for (let x = -corner; x <= corner; x += corner / 12) for (let y = lip[1] - 0.004; y < lip[1] + 0.004; y += 0.0002) {
    let front = -Infinity;
    for (const [a, b, c] of near) {
      const all = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]), u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / all, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / all;
      if (u >= 0 && v >= 0 && u + v <= 1) front = Math.max(front, u * a[2] + v * b[2] + (1 - u - v) * c[2]);
    }
    assert.ok(front > lip[2] - 0.03, `${(x * 1000).toFixed(1)}, ${((y - lip[1]) * 1000).toFixed(1)} mm: ${((front - lip[2]) * 1000).toFixed(0)} mm in`);
  }
});
