import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { programSources } from '../src/gfx/shaders/glsl.js';
import { moduleSource } from '../src/gfx/shaders/wgsl.js';
import { DRAWINGS, createDrawing, sizeOf } from '../src/drawings.js';
import { SHONEN_DRAWINGS } from '../src/people/shonen.js';
import { createHero } from '../src/people/hero.js';
import { createCar } from '../src/vehicles/index.js';
import { createKatana } from '../src/weapons/index.js';
import { createBowlingBall } from '../src/props/index.js';
import { gather } from '../src/printable/gather.js';

// (The color a pencil drawing washes a surface in.)
const flat = (m) => (m.metalness > 0.6 && !m.map && !m.vertexColors ? m.color.clone().multiplyScalar(0.55) : m.color).getHexString();
const meshesOf = (group) => { const out = []; group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };
// (The lines drawn round it: a model may have meshes of its own named so, as a car's lettering.)
const inks = (group, own = new Map()) => meshesOf(group).filter((m) => / ink$/.test(m.name) && !own.has(m));
const MODELS = {
  hero: async () => (await createHero(GFX)).group,
  car: async () => (await createCar(GFX, { kind: 'sedan', paint: 'red' })).group,
  katana: async () => createKatana(GFX).group,
  'bowling ball': async () => { const ball = createBowlingBall(GFX); return ball.group ?? ball; },
};

test('the drawings any model can be drawn in are the shonen figures\' own', () => {
  assert.deepEqual([...DRAWINGS], ['cel', 'pencil', 'pencil-mono', 'manga', 'noir']);
  assert.equal(SHONEN_DRAWINGS, DRAWINGS);
  assert.throws(() => createDrawing(GFX).setDrawing('watercolor'), /no drawing 'watercolor'/);
});

for (const [name, make] of Object.entries(MODELS)) {
  test(`${name}: its own look until it is drawn, drawn in every drawing with a line round it, and its own again after`, async () => {
    const group = await make(), own = new Map(meshesOf(group).map((m) => [m, m.material]));
    const look = createDrawing(GFX).draw(group);
    for (const [mesh, was] of own) assert.equal(mesh.material, was, `${mesh.name} untouched until a drawing is chosen`);
    assert.equal(inks(group, own).length, 0);
    const seen = new Set();
    for (const drawing of DRAWINGS) {
      look.setDrawing(drawing);
      for (const [mesh, was] of own) {
        const m = mesh.material;
        if (Array.isArray(was) || was.isShaderMaterial || !was.isMeshStandardMaterial) continue;
        assert.ok(drawing === 'cel' ? m.toon : m.isShaderMaterial, `${drawing}: ${mesh.name}`);
        assert.equal(m.transparent, was.transparent, `${drawing}: ${mesh.name} as clear as it was`);
        assert.equal(m.side, was.side, `${drawing}: ${mesh.name} drawn on the sides it was`);
        if (drawing === 'cel' || seen.has(m)) continue;
        seen.add(m);
        const key = { kind: 'custom', output: 'srgb', material: m.id, vertexColors: m.vertexColors };
        assert.match(moduleSource(key, m), /@fragment fn fs/, `${drawing}: ${m.name} in WGSL`);
        assert.ok(programSources(key, m)[1].length > 0, `${drawing}: ${m.name} in GLSL`);
      }
      assert.ok(inks(group, own).some((m) => m.visible), `${drawing}: a line round it`);
      look.update(1.25);
    }
    look.setDrawing(null);
    for (const [mesh, was] of own) assert.equal(mesh.material, was, `${mesh.name}: its own material again`);
    assert.equal(inks(group, own).length, 0, 'no line left on it');
    look.setDrawing('manga').dispose();
    for (const [mesh, was] of own) assert.equal(mesh.material, was, `${mesh.name}: its own after dispose`);
  });
}

test('a bigger model is drawn with a heavier line, up to a limit; one no bigger than a figure as a figure\'s', async () => {
  const car = (await createCar(GFX, { kind: 'sedan' })).group, katana = createKatana(GFX).group;
  const s = sizeOf(GFX, [car]);
  assert.ok(s > 2 && s < 4, `a sedan is ${s} figures across`);
  assert.equal(sizeOf(GFX, [katana]), 1);
  const huge = new GFX.Mesh(new GFX.BoxGeometry(100, 1, 1), new GFX.MeshStandardMaterial());
  assert.equal(sizeOf(GFX, [huge]), 12);
  assert.equal(sizeOf(GFX, []), 1);
});

test('the lines follow a figure as he is posed', async () => {
  const hero = await createHero(GFX), look = createDrawing(GFX, { drawing: 'manga' }).draw(hero.group);
  const body = inks(hero.group).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0];
  const before = body.geometry.attributes.position.array.slice();
  hero.pose({ clip: 'walk', t: 0.3, time: 0.3 });
  look.update(0.3);
  const after = body.geometry.attributes.position.array;
  let moved = 0;
  for (let i = 0; i < after.length; i++) moved = Math.max(moved, Math.abs(after[i] - before[i]));
  assert.ok(moved > 0.01, `the line moved ${moved} m with him`);
});

test('the ink can be made lighter, or taken off', async () => {
  const katana = createKatana(GFX).group, look = createDrawing(GFX, { drawing: 'pencil' }).draw(katana);
  assert.ok(inks(katana).some((m) => m.visible));
  look.setInk(0);
  assert.ok(inks(katana).every((m) => !m.visible));
  assert.equal(look.ink, 0);
});

test('what is instanced, or drawn by a shader of its own, keeps its own look', () => {
  const group = new GFX.Group();
  const own = new GFX.ShaderMaterial({ name: 'own', glsl: { vertex: 'void main() {}', fragment: 'void main() {}' } });
  const shaded = new GFX.Mesh(new GFX.BoxGeometry(1, 1, 1), own);
  const leaves = new GFX.InstancedMesh(new GFX.BoxGeometry(1, 1, 1), new GFX.MeshStandardMaterial(), 4);
  group.add(shaded, leaves);
  const was = leaves.material;
  createDrawing(GFX, { drawing: 'manga' }).draw(group);
  assert.equal(shaded.material, own);
  assert.equal(leaves.material, was);
});

test('a model in a drawing prints as it is, without its ink line', () => {
  const katana = createKatana(GFX).group, plain = gather(katana);
  createDrawing(GFX, { drawing: 'manga' }).draw(katana);
  assert.ok(inks(katana).length > 0);
  const drawn = gather(katana);
  assert.equal(drawn.corners.length, plain.corners.length);
  assert.deepEqual(drawn.meshes, plain.meshes);
});

test('the hero recolored between frames in a drawing keeps the new skin tone, drawn and in his own materials after', async () => {
  const hero = await createHero(GFX, { includeWardrobe: true });
  const head = meshesOf(hero.group).find((m) => /head and nape$/.test(m.name)), own = head.material, was = hero.colors.Skin;
  const shown = [];
  for (const drawing of DRAWINGS) {
    const look = createDrawing(GFX, { drawing }).draw(hero.group);
    look.render(0.1, () => shown.push(head.material));
    assert.equal(head.material, own, `${drawing}: his own material between frames`);
    assert.equal(inks(hero.group).length, 0, `${drawing}: no line on him between frames`);
    // (The creator's skin tone, as the asset viewer sets it.)
    hero.customize({ colors: { Skin: '#5c3524' } });
    assert.equal(own.color.getHexString(), '5c3524', `${drawing}: the skin tone is his`);
    look.render(0.2, () => {
      assert.notEqual(head.material, own, `${drawing}: drawn while the frame is`);
      assert.ok(inks(hero.group).some((m) => m.visible), `${drawing}: his line on for the frame`);
      if (drawing === 'cel') assert.equal(head.material.color.getHexString(), '5c3524', 'drawn in the new tone');
      if (drawing === 'pencil') assert.equal(head.material.uniforms.uColor.value.getHexString(), flat(own), 'sketched in the new tone');
    });
    hero.customize({ colors: { Skin: was } });
    look.dispose();
  }
  assert.equal(shown.length, DRAWINGS.length);
});
