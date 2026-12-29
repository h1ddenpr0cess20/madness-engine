import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createFootballPlayer, createHero, FIGURES, HERO_FIGURES } from 'madness-engine/people';
import { Skeleton } from '../src/models/rig.js';
import { bones } from '../src/people/human/skeleton.js';
import { moveHuman } from '../src/people/human/motion.js';
import { surfaceOf, unzip } from '../src/people/hero.js';
import { hairDetail } from '../src/people/hero/hair.js';
import { dye } from '../src/people/hero/maps.js';

test('hair cards retain strand contrast and transparency without tinting the dye', () => {
  const pixels = new Uint8ClampedArray([
    255, 255, 255, 0,  12, 6, 3, 128,  48, 24, 12, 255,  84, 42, 21, 128,
  ]);
  hairDetail(pixels);
  assert.deepEqual([...pixels.filter((_, i) => i % 4 === 3)], [0, 128, 255, 128]);
  for (let i = 0; i < pixels.length; i += 4) {
    assert.equal(pixels[i], pixels[i + 1]);
    assert.equal(pixels[i], pixels[i + 2]);
  }
  assert.ok(pixels[4] < pixels[8] && pixels[8] < pixels[12]);
  assert.ok(pixels[8] >= 200);
});

test('the people entry point offers both heroes and rejects an unknown one', async () => {
  assert.deepEqual(HERO_FIGURES, ['male', 'female']);
  await assert.rejects(createHero(GFX, { figure: 'missing' }), RangeError);
});

for (const figure of HERO_FIGURES) {
  test(figure + ' moves through all 32 actions and follows a live human skeleton', async () => {
    const hero = await createHero(GFX, { figure });
    const source = new Skeleton(bones(hero.sex));
    assert.deepEqual(hero.skeleton.names, [...source.names, 'Mantle']);
    assert.equal(hero.figure, figure);
    assert.equal(hero.design.figure, figure);
    assert.equal(hero.bakedClips.length, 32);
    assert.ok(hero.clips.length > hero.bakedClips.length);
    const meshes = [];
    hero.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const suit = meshes.find((m) => m.material.name.startsWith('Suit'));
    const positions = suit.geometry.attributes.position.array;
    const idle = positions.slice();
    for (const mesh of meshes) {
      const count = mesh.geometry.attributes.position.count;
      assert.ok(mesh.geometry.index.array.every((i) => i < count));
      assert.equal(mesh.geometry.attributes.normal.count, count);
      assert.equal(mesh.geometry.attributes.uv.count, count);
    }
    for (const clip of hero.clips) {
      assert.ok(hero.duration(clip) > 0);
      hero.pose({ clip, time: hero.duration(clip) * 0.47 });
      assert.ok(hero.skeleton.matrices.every(Number.isFinite), clip);
    }
    hero.pose({ clip: 'attack', attack: 'roundhouse', t: 0.5 });
    assert.ok(positions.some((x, i) => Math.abs(x - idle[i]) > 0.25));
    const kick = positions.slice();
    hero.pose({ clip: 'roundhouse', time: hero.duration('roundhouse') * 0.5 });
    assert.deepEqual(positions, kick);
    hero.pose({ clip: 'idle', from: { clip: 'roundhouse', t: 0.5 }, mix: 0 });
    assert.deepEqual(positions, kick);
    hero.pose({ clip: 'idle', from: { clip: 'roundhouse', t: 0.5 }, mix: 1 });
    assert.deepEqual(positions, idle);
    assert.throws(() => hero.pose({ clip: 'unknown' }), RangeError);

    moveHuman(source, { clip: 'run', time: 0.21 });
    source.turn('index2R', 0, 0.28, 0).move('root', 0.2, 0, 0);
    source.compute();
    hero.follow(source);
    assert.deepEqual(hero.skeleton.bone('index2R').rot, source.bone('index2R').rot);
    assert.ok(Math.abs(hero.skeleton.bone('root').move[0] - source.bone('root').move[0] * hero.height / FIGURES[hero.sex].height) < 1e-6);
    for (const mesh of meshes) {
      const { position, normal } = mesh.geometry.attributes;
      assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite), mesh.name);
    }
    hero.dispose();
  });
}

test('customization updates the suit in place and accessories keep up with a paused pose', async () => {
  const hero = await createHero(GFX, { cape: false, colors: { Suit: '#112233' } });
  const scene = new GFX.Scene();
  scene.add(hero.group);
  const meshes = hero.group.children[0].children;
  const cape = meshes.filter((m) => m.name.startsWith('cape'));
  assert.ok(cape.length && cape.every((m) => !m.visible));
  hero.pose({ clip: 'jab', t: 0.35 });
  hero.setCape(true);
  assert.ok(cape.every((m) => m.visible));
  const points = cape[0].geometry.attributes.position.array;
  const paused = points.slice();
  hero.pose({ clip: 'jab', t: 0.35 });
  assert.deepEqual(points, paused);
  hero.setPart('crest', false);
  assert.equal(hero.parts.crest, false);
  assert.ok(meshes.filter((m) => m.name.startsWith('crest')).every((m) => !m.visible));
  const map = meshes.find((m) => m.material.name.startsWith('Suit')).material.map;
  const version = map.version;
  assert.throws(() => hero.setColors({ Suit: '#222222', Alloy: 'bad' }), RangeError);
  assert.equal(hero.colors.Suit, '#112233');
  hero.setColors({ Suit: '#bb44ff', Core: '#0000ff' });
  assert.ok(map.version > version);
  assert.ok(meshes.find((m) => m.material.name.startsWith('Radiance')).material.emissive.b > 0.99);
  let disposed = 0;
  map.addEventListener('dispose', () => disposed++);
  hero.dispose();
  assert.equal(disposed, 1);
  assert.equal(scene.children.length, 0);
});

test('every vertex lists its bones strongest first, as the skinning reads them', async () => {
  for (const figure of HERO_FIGURES) {
    const { groups } = await unzip(await import(`../src/people/hero/${figure}.js`));
    for (const group of groups) {
      const weights = Buffer.from(group.weights, 'base64');
      for (let i = 0; i < weights.length; i++) {
        if (i % 4) assert.ok(weights[i] <= weights[i - 1], `${figure} ${group.name}: vertex ${i >> 2}`);
      }
    }
  }
});

test('the heroes go by their names and wear their own colors; whoever borrows the body keeps its hair', async () => {
  const [captain, lovelace, player] = await Promise.all([
    createHero(GFX), createHero(GFX, { figure: 'female' }), createFootballPlayer(GFX),
  ]);
  assert.equal(captain.group.name, 'Captain Claude');
  assert.equal(captain.colors.Panels, '#d97757');
  assert.equal(captain.colors.Hair, '#f1efec');
  assert.equal(lovelace.group.name, 'Lovelace');
  assert.notEqual(lovelace.colors.Suit, captain.colors.Suit);
  assert.notEqual(player.colors.Hair, captain.colors.Hair);
  for (const one of [captain, lovelace, player]) one.dispose();
});

for (const figure of HERO_FIGURES) {
  test(figure + ' refits the body, face, costumes and grooms, then restores a saved design', async () => {
    const hero = await createHero(GFX, { figure });
    const [body] = hero.group.children;
    const meshes = body.children;
    const mesh = (label) => meshes.find((m) => m.material.name.startsWith(label));
    const visibleHair = () => meshes.filter((m) => m.visible && m.name.startsWith('hair'));
    const suit = mesh('Suit'), face = mesh('Skin'), belt = meshes.find((m) => m.name.startsWith('belt'));
    const positions = (m) => m.geometry.attributes.position.array;
    const changed = (m, before) => positions(m).some((x, i) => Math.abs(x - before[i]) > 0.0001);
    const skin = positions(face).slice(), fabric = positions(suit).slice(), waist = positions(belt).slice();
    // The old packing grid collapsed roughly one in four brow/lash triangles.
    // Count coincident corners on the displayed surface, including the fine tips.
    const strands = mesh('Brows');
    const xyz = positions(strands), idx = strands.geometry.index.array;
    function coincident(a, b) {
      return xyz[3 * a] === xyz[3 * b] && xyz[3 * a + 1] === xyz[3 * b + 1] && xyz[3 * a + 2] === xyz[3 * b + 2];
    }
    let collapsed = 0;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      if (coincident(a, b) || coincident(b, c) || coincident(c, a)) collapsed++;
    }
    assert.ok(collapsed < idx.length / 3 * 0.01, figure + ' strand precision');
    // The iris maps are projected centred on each eye.
    const eyes = mesh('Iris'), uv = eyes.geometry.attributes.uv.array;
    const pupils = new Set();
    for (let i = 0; i < uv.length; i += 2) {
      if (Math.hypot(uv[i] - 0.5, uv[i + 1] - 0.5) < 0.035) pupils.add(Math.sign(positions(eyes)[i / 2 * 3]));
    }
    assert.deepEqual(pupils, new Set([-1, 1]));
    const map = suit.material.map;
    const { version } = map;
    assert.equal(Object.keys(hero.features).length, 44);
    assert.equal(hero.choices.hairStyle.length, 13);
    assert.equal(hero.choices.pattern.length, 4);
    assert.equal(hero.choices.eyes.length, 3);
    assert.equal(visibleHair().length, 1);
    for (const hairStyle of hero.choices.hairStyle) {
      hero.customize({ hairStyle });
      // (One mesh, or a scalp and what grows on it.)
      assert.ok(visibleHair().length >= 1);
      assert.equal(new Set(visibleHair().map((m) => m.name.replace(/ \/ scalp$/, ''))).size, 1);
      assert.equal(hero.design.hairStyle, hairStyle);
    }
    hero.customize({
      callsign: 'Aurora',
      features: { Muscle: 0.16, Height: 1.88, Waist: 0.35, Smile: 0.3, Jaw: 0.32, Wind: 0.1 },
      parts: { cuffs: false, bracers: false }, hairStyle: 'bob', eyes: 'brown', pattern: 'nova',
    });
    assert.equal(hero.height, 1.88);
    assert.equal(hero.group.name, 'Aurora');
    assert.ok(changed(face, skin) && changed(suit, fabric) && changed(belt, waist));
    assert.ok(map.version > version);
    const saved = JSON.parse(JSON.stringify(hero.design));
    assert.throws(() => hero.customize({ colors: { Suit: '#abcdfe' }, features: { Jaw: 10 } }), RangeError);
    assert.throws(() => hero.customize({ hairStyle: 'missing' }), RangeError);
    assert.deepEqual(hero.design, saved);
    hero.pose({ clip: 'side-kick', t: 0.4 });
    const kick = positions(suit).slice();
    hero.reset();
    assert.deepEqual(hero.design, hero.defaults);
    assert.ok(changed(suit, kick));
    hero.customize(saved);
    assert.deepEqual(positions(suit), kick);
    hero.reset();
    hero.pose();
    assert.deepEqual(positions(suit), fabric);
    assert.deepEqual(positions(face), skin);
    assert.deepEqual(positions(belt), waist);
    hero.dispose();
  });
}

test('an atlas is dyed by its mask, worn by its tone, and turned the way a DataTexture lies', () => {
  const palette = [[200, 0, 0], [0, 100, 0], [0, 0, 50], [40, 40, 40]];
  // Two texels to a row: the first two colors above, the third and what is left over below. A tone of 204 is the color itself.
  const mask = Uint8Array.of(255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 0, 0, 0, 255);
  const tone = Uint8Array.of(204, 204, 204, 255, 102, 102, 102, 255, 204, 204, 204, 255, 255, 255, 255, 255);
  assert.deepEqual([...dye(mask, tone, palette, new Uint8Array(16), 2)], [0, 0, 50, 255, 50, 50, 50, 255, 200, 0, 0, 255, 0, 50, 0, 255]);
  // Across an edge the two meet in proportion; with two colors, the last is what the first is not.
  const [r] = dye(Uint8Array.of(51, 0, 0, 255), Uint8Array.of(204, 204, 204, 255), [[100, 0, 0], [200, 0, 0]], new Uint8Array(4), 1);
  assert.equal(r, 180);
});

for (const figure of HERO_FIGURES) {
  test(figure + ' is baked: every piece of the costume has its own place on an atlas with a normal and an occlusion, roughness and metalness map', async () => {
    const data = await unzip(await import(`../src/people/hero/${figure}.js`));
    assert.deepEqual(Object.keys(data.atlases), ['suit', 'boots', 'gear', 'cape']);
    assert.deepEqual(Object.keys(data.atlases.suit.patterns), ['classic', 'racer', 'nova', 'eclipse']);
    for (const { patterns } of Object.values(data.atlases)) {
      for (const maps of Object.values(patterns)) for (const kind of ['normal', 'orm', 'mask', 'tone']) assert.ok(maps[kind].length > 1000, kind);
    }
    for (const key of ['skin-normal', 'skin-orm', 'eyes-orm']) assert.ok(data.textures[key].length > 500, key);
    assert.deepEqual(new Set(data.groups.map((g) => g.slot)), new Set(['body', 'hair', 'collar', 'belt', 'bracers', 'cuffs', 'crest', 'cape']));
    for (const group of data.groups.filter((g) => g.atlas)) {
      const { uv, index, rest } = surfaceOf(group);
      let flat = 0;
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [index[i], index[i + 1], index[i + 2]].map((v) => 2 * v);
        if (Math.abs((uv[b] - uv[a]) * (uv[c + 1] - uv[a + 1]) - (uv[c] - uv[a]) * (uv[b + 1] - uv[a + 1])) < 1e-10) flat++;
      }
      assert.ok(flat < index.length / 3 * 0.01, `${group.name}: ${flat} faces with no place on the atlas`);
      for (let i = 0; i < rest.normal.length; i += 3) assert.ok(Math.hypot(rest.normal[i], rest.normal[i + 1], rest.normal[i + 2]) > 0.9, group.name);
    }
  });
}

test('only the hair that is worn is shown, its soft edges too, each mesh by its own say', async () => {
  for (const hero of [await createHero(GFX, { figure: 'female' }), await createFootballPlayer(GFX)]) {
    const shown = () => { const names = []; hero.group.traverse((o) => { if (o.isMesh && o.visible && o.name.startsWith('hair')) names.push(o.name); }); return names; };
    for (const hairStyle of ['bob', 'ponytail', 'crop']) {
      hero.customize({ hairStyle });
      const names = shown(), cuts = new Set(names.map((n) => n.replace(' edges', '')));
      assert.ok(cuts.size <= 1 && names.length === 2 * cuts.size, `${hairStyle}: ${names}`);
    }
  }
});
