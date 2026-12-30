import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { createFootballPlayer, createHero, createSpaceman } from 'madness-engine/people';
import { HERO_CUTS } from '../src/people/hero/cuts.js';

const still = (skeleton) => { for (const b of skeleton.pose) { b.rot.fill(0); b.move.fill(0); } };
const meshes = (hero) => hero.group.children[0].children.filter((m) => m.name.startsWith('hair / ') && m.visible);
const grown = (hero) => meshes(hero).filter((m) => m.userData.surface.over);
const points = (mesh) => mesh.geometry.attributes.position.array;
const eye = (hero) => hero.skeleton.pivots[hero.skeleton.names.indexOf('eyeL')][1];

for (const figure of ['male', 'female']) {
  test(`every cut grows on the ${figure} head, one at a time`, async () => {
    const player = await createFootballPlayer(GFX, { figure, gear: { Helmet: 'None' } });
    const { choices: { hairStyle: cuts } } = player;
    assert.equal(new Set(cuts).size, cuts.length);
    assert.ok(cuts.includes('crop') && HERO_CUTS.every((cut) => cuts.includes(cut)));
    player.pose({ clip: 'idle', time: 0, after: still });
    for (const cut of HERO_CUTS) {
      player.customize({ hairStyle: cut });
      const on = meshes(player);
      assert.deepEqual(on, grown(player), `${cut}: nothing else on the head`);
      assert.ok(on.length > 0 && on.every((m) => m.name.startsWith(`hair / ${cut}`)), cut);
      for (const mesh of on) {
        const P = points(mesh), { normal, uv } = mesh.geometry.attributes, index = mesh.geometry.index.array;
        for (const list of [P, normal.array, uv.array, mesh.geometry.attributes.color.array]) assert.ok(list.every(Number.isFinite), `${mesh.name}: a number in every place`);
        assert.ok(P.length / 3 < 90000, `${mesh.name}: ${P.length / 3} points`);
        assert.ok(uv.array.every((v) => v >= -0.001 && v <= 1.001), `${mesh.name}: within its picture`);
        assert.ok(index.every((i) => i < P.length / 3), mesh.name);
        // Nobody's hair is on his face.
        for (let i = 0; i < P.length; i += 3) assert.ok(!(Math.abs(P[i]) < 0.03 && P[i + 1] < eye(player) + 0.03 && P[i + 2] > 0.12), `${cut}: hair over the eyes at ${P.slice(i, i + 3)}`);
      }
    }
    player.customize({ hairStyle: 'crop' });
    assert.equal(grown(player).length, 0);
    assert.equal(meshes(player).length, 1);
    player.dispose();
  });
}

test('it takes its color, the face sliders and the pose', async () => {
  const hero = await createHero(GFX, { hairStyle: 'curls', colors: { Hair: '#804020' } });
  hero.pose({ clip: 'idle', time: 0, after: still });
  const [scalp, curls] = grown(hero);
  for (const { material } of [scalp, curls]) assert.equal(material.color.getHexString(), '804020');
  const before = points(curls).slice();
  hero.customize({ features: { 'Face shape': hero.limits['Face shape'][1] } });
  assert.notDeepEqual(before, points(curls), 'the shape of the head moves it');
  hero.reset();
  hero.customize({ hairStyle: 'curls' });
  hero.pose({ clip: 'idle', time: 0, after(s) { still(s); s.bone('head').rot[0] = 0.4; } });
  assert.notDeepEqual(before, points(curls), 'it goes with the head');
  hero.dispose();
});

test('a cowl, a helmet and a shaved head hide it', async () => {
  const hero = await createHero(GFX, { hairStyle: 'afro' });
  assert.equal(grown(hero).length, 2);
  hero.customize({ mask: 'cowl' });
  assert.equal(meshes(hero).length, 0);
  hero.customize({ mask: 'none', parts: { hair: false } });
  assert.equal(meshes(hero).length, 0);
  hero.dispose();
  const player = await createFootballPlayer(GFX, { hairStyle: 'braids' });
  assert.equal(meshes(player).length, 0);
  player.setGear({ Helmet: 'None' });
  assert.equal(grown(player).length, 2);
  player.dispose();
});

test('a closed helmet tucks away what does not fit in it', async () => {
  const man = await createSpaceman(GFX, { hairStyle: 'afro' });
  assert.deepEqual(grown(man).map((m) => m.name), ['hair / afro / scalp']);
  man.customize({ hairStyle: 'receding' });
  assert.equal(grown(man).length, 2);
  man.dispose();
});

test('long hair lies over what is worn', async () => {
  const player = await createFootballPlayer(GFX, { hairStyle: 'long', gear: { Helmet: 'None', Pads: 'None' } });
  player.pose({ clip: 'idle', time: 0, after: still });
  /** How far behind him his hair is where it lies on his back, on the whole. */
  const behind = () => {
    const P = points(grown(player)[1]);
    let sum = 0, count = 0;
    for (let i = 0; i < P.length; i += 3) if (P[i + 1] < eye(player) - 0.24) { sum += P[i + 2]; count++; }
    assert.ok(count > 500, 'it reaches down his back');
    return sum / count;
  };
  const bare = behind();
  player.setGear({ Pads: 'Lineman' });
  assert.ok(behind() < bare - 0.005, `over his pads at ${behind()}, without them at ${bare}`);
  player.dispose();
});
