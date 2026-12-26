import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { BEARDS } from '../src/people/human/hair.js';
import { createFootballPlayer, createHero } from 'madness-engine/people';

const beards = (hero) => hero.group.children[0].children.filter((m) => m.name === 'beard' && m.visible);
const points = (mesh) => mesh.geometry.attributes.position.array;

test('every beard grows on the hero, and is shaved off', async () => {
  const hero = await createHero(GFX, { hair: false });
  assert.deepEqual(hero.choices.beard, ['none', ...Object.keys(BEARDS)]);
  assert.equal(beards(hero).length, 0);
  hero.pose({ clip: 'idle', time: 0 });
  for (const beard of Object.keys(BEARDS)) {
    hero.customize({ beard });
    const [mesh, ...more] = beards(hero);
    assert.equal(more.length, 0, beard);
    const rest = mesh.geometry.attributes.position;
    assert.ok(rest.count > 300 && rest.array.every(Number.isFinite), beard);
    assert.equal(mesh.children[0].geometry, mesh.geometry, 'its soft edges are the same cards');
  }
  assert.equal(hero.design.beard, Object.keys(BEARDS).at(-1));
  hero.customize({ beard: 'none' });
  assert.equal(beards(hero).length, 0);
  assert.throws(() => hero.customize({ beard: 'hedge' }), RangeError);
  hero.dispose();
});

test('no beard grows on his ears', async () => {
  const hero = await createHero(GFX, { hair: false });
  hero.pose({ clip: 'idle', time: 0, after(s) { for (const b of s.pose) { b.rot.fill(0); b.move.fill(0); } } });
  for (const beard of Object.keys(BEARDS)) {
    hero.customize({ beard });
    const P = points(beards(hero)[0]);
    // His ears, lobe to top, and the notch in front of them (m, standing at rest).
    for (let i = 0; i < P.length; i += 3) assert.ok(!(P[i + 1] > 1.745 && P[i + 2] < 0.072), `${beard}: a strand at ${P.slice(i, i + 3)}`);
  }
  hero.dispose();
});

test('a beard hugs his jaw, takes his hair color, and follows the face and the jaw', async () => {
  const hero = await createHero(GFX, { beard: 'full', colors: { Hair: '#804020' } });
  const still = (skeleton) => { for (const b of skeleton.pose) { b.rot.fill(0); b.move.fill(0); } };
  hero.pose({ clip: 'idle', time: 0, after: still });
  const [mesh] = beards(hero), before = points(mesh).slice();
  assert.equal(mesh.material.color.getHexString(), '804020');
  const { posed } = hero.group.children[0].children.find((m) => /^body\s+\/\s+Skin/.test(m.name)).userData.surface;
  let far = 0;
  for (let i = 0; i < before.length; i += 60) {
    let near = Infinity;
    for (let j = 0; j < posed.length; j += 3) near = Math.min(near, Math.hypot(before[i] - posed[j], before[i + 1] - posed[j + 1], before[i + 2] - posed[j + 2]));
    far = Math.max(far, near);
  }
  assert.ok(far < 0.03, `it stands ${far} m off his face`);
  hero.customize({ features: { Chin: hero.limits.Chin[1] } });
  const longer = points(mesh).slice();
  assert.notDeepEqual(before, longer, 'the chin slider moves it');
  hero.pose({ clip: 'idle', time: 0, after(s) { still(s); s.bone('jaw').rot[0] = 0.3; } });
  assert.notDeepEqual(longer, points(mesh), 'his jaw moves it');
  hero.dispose();
});

test('the players grow one too, and the woman has no such choice', async () => {
  const player = await createFootballPlayer(GFX, { beard: 'goatee' });
  assert.equal(player.design.beard, 'goatee');
  assert.equal(beards(player).length, 1);
  player.dispose();
  const her = await createHero(GFX, { figure: 'female' });
  assert.equal(her.choices.beard, undefined);
  assert.throws(() => her.customize({ beard: 'full' }));
  her.dispose();
});
