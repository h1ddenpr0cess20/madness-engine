import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import { programSources } from '../src/gfx/shaders/glsl.js';
import { moduleSource } from '../src/gfx/shaders/wgsl.js';
import { createClaudecaster, createClaudegear, createDrumKit, createMicrophone } from '../src/instruments/index.js';
import { createHuman } from '../src/people/human.js';
import { SHONEN_BUILDS, SHONEN_DRAWINGS, SHONEN_HAIRSTYLES, createShonen } from '../src/people/shonen.js';
import * as HEROINE from '../src/people/shonen/heroine.js';

const meshesOf = (group) => { const out = []; group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };
const GIVEN = {
  guitar: [createClaudecaster, (h, x) => h.putOn(x), (h, x) => h.remove(x)],
  bass: [createClaudegear, (h, x) => h.putOn(x), (h, x) => h.remove(x)],
  kit: [createDrumKit, (h, x) => h.sitAt(x), (h) => h.getUp()],
  'loose mic': [createMicrophone, (h, x) => h.singAt(x), (h) => h.leaveMic()],
  'stood mic': [(gfx) => createMicrophone(gfx, { stand: 'boom' }), (h, x) => h.singAt(x), (h) => h.leaveMic()],
};

for (const [name, [make, give, take]] of Object.entries(GIVEN)) {
  test(`${name}: drawn as he is in every drawing, what is printed or clear on it still so, and its own again when he is done`, () => {
    const hero = createShonen(GFX), thing = make(GFX), own = new Map(meshesOf(thing.group).map((m) => [m, m.material]));
    give(hero, thing);
    for (const drawing of SHONEN_DRAWINGS) {
      hero.setDrawing(drawing);
      for (const [mesh, was] of own) {
        const m = mesh.material;
        if (!mesh.parent) continue;
        assert.ok(drawing === 'cel' ? m.toon : m.isShaderMaterial, `${drawing}: ${mesh.name}`);
        assert.equal(m.transparent, was.transparent, `${drawing}: ${mesh.name} as clear as it was`);
        assert.equal(m.side, was.side);
        if (drawing === 'cel') continue;
        assert.equal(m.uniforms.uOpacity.value, was.opacity);
        const key = { kind: 'custom', output: 'srgb', material: m.id, vertexColors: m.vertexColors };
        assert.match(moduleSource(key, m), /@fragment fn fs/);
        assert.equal(/in vec3 color/.test(programSources(key, m)[0]), true);
      }
      assert.ok(meshesOf(thing.group).some((m) => / ink$/.test(m.name) && m.visible), `${drawing}: a line round it`);
    }
    take(hero, thing);
    // (A microphone is built again as it is put down.)
    for (const m of meshesOf(thing.group)) {
      assert.ok(!/ ink$/.test(m.name), 'no line left on it');
      assert.ok(m.material.isMeshPhysicalMaterial, `${m.name}: its own material`);
      if (own.has(m)) assert.equal(m.material, own.get(m));
    }
  });
}

test('a map, once an instrument has one, is drawn with: the decal cut out of its card, the wood its own color', () => {
  const hero = createShonen(GFX, { drawing: 'pencil' }), guitar = createClaudecaster(GFX), { board } = guitar.materials;
  hero.putOn(guitar);
  const drawn = () => meshesOf(guitar.group).find((m) => m.name === mesh.name).material;
  const mesh = meshesOf(guitar.group).find((m) => /for fingerboard/.test(m.material.name));
  assert.equal(drawn().uniforms.uData, undefined);
  board.map = new GFX.DataTexture(new Uint8Array(4), 1, 1);
  for (const drawing of ['pencil', 'manga']) {
    hero.setDrawing(drawing);
    assert.equal(drawn().uniforms.uData.value, board.map);
    assert.match(drawn().glsl.fragment, /texture\(uData/);
    assert.match(drawn().wgsl, /textureSample\(dataTex/);
  }
});

test('the kit rebuilt and refinished under him is drawn so too', () => {
  const hero = createShonen(GFX), kit = createDrumKit(GFX);
  hero.sitAt(kit);
  kit.setSize('fusion').setColor('blue oyster');
  hero.pose({ clip: 'play', time: 1 });
  for (const m of meshesOf(kit.group)) assert.ok(m.material.toon || / ink$/.test(m.name), m.name);
});

/** How far the palm that has the microphone is from its handle, mm. */
function apart(person, mic) {
  const k = person.skeleton, at = (n) => k.pivots[k.index.get(n)], palm = k.point('handR', at('hand' + 'R').map((v, i) => (v + at('middle1R')[i]) / 2));
  mic.group.updateMatrixWorld(true);
  const e = mic.group.matrix.elements, s = Math.hypot(e[4], e[5], e[6]), d = palm.map((v, i) => v - e[12 + i]), y = [4, 5, 6].map((i) => e[i] / s), t = d.reduce((n, v, i) => n + v * y[i], 0);
  return Math.hypot(...d.map((v, i) => v - y[i] * t)) * 1000;
}
test('a microphone stays in the hand of a figure reshaped with it there', () => {
  for (const figure of [undefined, HEROINE]) {
    const hero = createShonen(GFX, figure ? { figure } : {}), mic = createMicrophone(GFX);
    hero.singAt(mic).pose({ clip: 'sing', time: 1 });
    const before = apart(hero, mic);
    for (const [name, build] of Object.entries(SHONEN_BUILDS)) {
      hero.resetDesign().setShape(build).pose({ clip: 'sing', time: 1 });
      assert.ok(Math.abs(apart(hero, mic) - before) < 20, `${name}: ${apart(hero, mic)} mm from it, ${before} as he was`);
    }
  }
});

test('every haircut grows on every figure: on the head, whole, alone, and what hangs goes with the back', () => {
  for (const figure of [undefined, HEROINE]) {
    const hero = createShonen(GFX, figure ? { figure } : {});
    assert.deepEqual(hero.hairstyles, ['own', ...SHONEN_HAIRSTYLES]);
    const looks = new Set();
    for (const hairstyle of SHONEN_HAIRSTYLES) {
      hero.setLook({ hairstyle }).pose({ clip: 'run', t: 0.3, time: 0.3 });
      const shown = hero.parts.filter((p) => p.hair && p.mesh.visible);
      assert.ok(shown.length && shown.every((p) => p.hair === hairstyle), `${hairstyle}: no other hair with it`);
      assert.ok(shown.some((p) => p.name === 'hair cap'));
      for (const { name, data } of shown) {
        assert.ok(data.position.every(Number.isFinite) && data.normal.every(Number.isFinite), `${hairstyle} ${name}: whole`);
        assert.ok(data.count < 65536 && data.index.every((i) => i < data.count));
        for (let v = 0; v < data.count; v++) assert.ok(Math.abs(data.skinWeight[v * 4] + data.skinWeight[v * 4 + 1] + data.skinWeight[v * 4 + 2] + data.skinWeight[v * 4 + 3] - 1) < 0.02);
      }
      looks.add(shown.reduce((n, p) => n + p.data.count, 0));
      if (hairstyle === 'long') {
        const chest = hero.skeleton.index.get('chest'), { data } = shown.find((p) => p.name === 'hair');
        assert.ok(data.skinWeight.some((w, i) => w > 0.9 && data.skinIndex[i] === chest));
      }
    }
    assert.equal(looks.size, SHONEN_HAIRSTYLES.length, 'each its own');
  }
});

test('a human resized with a microphone in the hand still holds it', () => {
  const man = createHuman(GFX), mic = createMicrophone(GFX);
  man.singAt(mic);
  man.pose({ clip: 'sing', time: 1 });
  const before = apart(man, mic);
  const { weight } = man;
  man.customize({ build: 'heavy', height: 1 });
  assert.ok(man.weight > weight * 1.2, 'he is another size');
  man.pose({ clip: 'sing', time: 1 });
  assert.ok(Math.abs(apart(man, mic) - before) < 15, `${apart(man, mic)} mm from it, ${before} as he was`);
});
