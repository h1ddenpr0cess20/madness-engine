import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { createHero, createRamStealinSam, FLIGHTS, RAM_STEALIN_SAM } from 'madness-engine/people';
import { createRam } from 'madness-engine/props/ram';

const parts = (hero, name) => hero.group.children[0].children.filter((m) => m.name.startsWith(name) && m.visible);
const finite = (mesh) => mesh.geometry.attributes.position.array.every(Number.isFinite);
/** Edges that only one face has, by where they are, so seams between charts do not count. */
function loose(mesh) {
  const P = mesh.geometry.attributes.position.array, index = mesh.geometry.index.array, count = new Map();
  const at = (i) => [0, 1, 2].map((a) => Math.round(P[3 * i + a] * 1e4)).join();
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e++) { const key = [at(index[t + e]), at(index[t + (e + 1) % 3])].sort().join('/'); count.set(key, (count.get(key) ?? 0) + 1); }
  return [...count.values()].filter((n) => n === 1).length;
}

test('a mask goes on, follows the face and the pose, and comes off', async () => {
  const hero = await createHero(GFX);
  assert.equal(hero.design.mask, 'none');
  assert.equal(parts(hero, 'mask').length, 0);
  for (const mask of ['domino', 'wing', 'cowl']) {
    hero.customize({ mask, lens: 'lit' });
    const names = parts(hero, 'mask').map((m) => m.name);
    for (const name of ['mask', 'mask edge', 'mask lenses']) assert.ok(names.includes(name), `${mask}: ${name}`);
    assert.equal(names.includes('mask earpiece housing'), mask === 'cowl');
    assert.equal(parts(hero, 'body / Brows').length, 0, 'no brows on or under it');
    assert.equal(parts(hero, 'hair').length > 0, mask !== 'cowl');
    for (const m of parts(hero, 'mask')) assert.ok(finite(m), `${mask}: ${m.name}`);
    // A dome each, open only round its rim.
    assert.equal(loose(parts(hero, 'mask lenses')[0]), 2 * 96);
  }
  const [mask] = parts(hero, 'mask'), before = mask.geometry.attributes.position.array.slice();
  hero.pose({ clip: 'fly', flight: 'charge', time: 1 });
  assert.notDeepEqual(before, mask.geometry.attributes.position.array);
  hero.customize({ mask: 'none' });
  assert.equal(parts(hero, 'mask').length, 0);
  assert.ok(parts(hero, 'body / Brows').length);
  assert.throws(() => hero.customize({ mask: 'bucket' }));
  hero.dispose();
});

test('every flight poses the hero, and the held ones lay him out ahead', async () => {
  const hero = await createHero(GFX), body = () => hero.group.children[0].children.find((m) => m.name.startsWith('body / Suit'));
  assert.deepEqual(hero.actions.flights, FLIGHTS);
  for (const flight of FLIGHTS) for (const t of [0, 0.5, 1]) { hero.pose({ clip: 'fly', flight, t, time: t * 3 }); assert.ok(finite(body()), flight); }
  const head = (flight) => { hero.pose({ clip: 'fly', flight, time: 0 }); const { skeleton } = hero; return skeleton.point('head', skeleton.pivots[skeleton.index.get('head')]); };
  const upright = head('hover'), flat = head('cruise');
  assert.ok(flat[2] - upright[2] > 0.3 * upright[1] && flat[1] < 0.85 * upright[1], 'head first');
  hero.dispose();
});

test('Ram Stealin\' Sam is himself, and still a hero', async () => {
  const sam = await createRamStealinSam(GFX, { colors: { Lens: '#ff0000' } });
  assert.equal(sam.design.callsign, RAM_STEALIN_SAM.callsign);
  assert.deepEqual([sam.design.mask, sam.design.lens, sam.design.emblem], ['cowl', 'lit', 'knot']);
  assert.equal(sam.colors.Lens, '#ff0000');
  assert.equal(sam.colors.Suit, RAM_STEALIN_SAM.colors.Suit);
  assert.equal(parts(sam, 'emblem').length, 2);
  assert.equal(parts(sam, 'crest').length, 0);
  sam.customize(JSON.parse(JSON.stringify(sam.design)));
  sam.dispose();
});

test('sticks of memory share what they are made of', () => {
  const ram = createRam(GFX), [a, b] = [ram.stick(), ram.stick()];
  assert.equal(a.children[0].geometry, b.children[0].geometry);
  const box = new GFX.Box3().setFromObject(a);
  assert.ok(Math.abs(box.max.x - box.min.x - 1) < 0.01 && box.min.y >= 0);
  const plain = createRam(GFX, { fine: false }).stick(), size = (s) => s.children.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
  assert.ok(size(plain) < size(a) / 5);
  ram.setGlow(2, '#ff0000');
  assert.equal(a.children[2].material.emissiveIntensity, 2);
  ram.dispose();
});

test('a cape hangs as cloth: outside him, on the floor and not through it, and moved by the wind', async () => {
  const hero = await createHero(GFX), body = hero.group.children[0];
  const cape = body.children.find((m) => m.name.endsWith('Mantle')), P = cape.geometry.attributes.position.array;
  const others = body.children.filter((m) => m.visible && /^(body|belt)/.test(m.name));
  const ray = new GFX.Raycaster(), v = new GFX.Vector3();
  hero.group.updateMatrixWorld(true);
  const lowest = () => { let low = Infinity; for (let i = 1; i < P.length; i += 3) low = Math.min(low, P[i]); return low + body.position.y; };
  for (const [name, state] of Object.entries({ kneeling: { clip: 'fly', flight: 'land', t: 0.5 }, sitting: { clip: 'sit', t: 0.6 }, standing: { clip: 'idle', time: 0 }, bowing: { clip: 'bow', bow: 'rei', t: 0.5 } })) {
    hero.livePose(state);
    assert.ok(finite(cape), name);
    assert.ok(lowest() > -0.002, `${name}: through the floor by ${-lowest()}`);
    // Seen from behind and above, all down the middle of his back, there is cape before there is him.
    const { skeleton } = hero, at = (bone) => v.set(...skeleton.point(bone, skeleton.pivots[skeleton.index.get(bone)])).clone().applyMatrix4(body.matrixWorld), away = new GFX.Vector3(0, 0.8, -1).normalize();
    for (const bone of ['chest', 'spine', 'hips']) for (const x of [-0.07, -0.035, 0, 0.035, 0.07]) {
      const from = at(bone).addScaledVector(away, 2); from.x += x;
      ray.set(from, away.clone().negate());
      const him = ray.intersectObjects(others, false)[0]?.distance ?? Infinity, cloth = ray.intersectObject(cape, false)[0]?.distance ?? Infinity;
      assert.ok(cloth < him, `${name}: ${bone} at ${x}, him ${him}, cape ${cloth}`);
    }
  }
  const shape = (state) => { hero.livePose(state); return P.slice(); };
  const still = shape({ clip: 'stance', stance: 'boxing', time: 1 }), blown = shape({ clip: 'stance', stance: 'boxing', time: 1, gust: 0.8 });
  let most = 0;
  for (let i = 0; i < P.length; i++) most = Math.max(most, Math.abs(still[i] - blown[i]));
  assert.ok(most > 0.1, 'the wind moves it');
  assert.deepEqual(shape({ clip: 'stance', stance: 'boxing', time: 1 }), still, 'the same moment, the same cape');
  hero.dispose();
});

test('the straps of a cape stay fast to the clasps that hold them', async () => {
  for (const figure of ['male', 'female']) {
    const hero = await createHero(GFX, { figure }), meshes = hero.group.children[0].children;
    const of = (end) => meshes.find((m) => m.name.startsWith('cape') && m.name.endsWith(end)).geometry.attributes.position.array;
    const strap = of('Mantle'), clasp = of('Armor');
    hero.livePose({ after: (k) => k.reset() });
    const far = (a, b) => Math.hypot(strap[a] - clasp[b], strap[a + 1] - clasp[b + 1], strap[a + 2] - clasp[b + 2]);
    // The point of the strap that is nearest each of a clasp's, at rest.
    const pairs = [];
    for (let b = 0; b < clasp.length; b += 60) {
      let a = 0;
      for (let i = 0; i < strap.length; i += 3) if (far(i, b) < far(a, b)) a = i;
      pairs.push([a, b, far(a, b)]);
    }
    for (const state of [{ clip: 'idle', time: 1 }, { clip: 'win', t: 0.5 }, { clip: 'stance', stance: 'boxing', time: 1, gust: 0.8 }, { clip: 'fly', flight: 'charge', time: 1 }, { clip: 'fly', flight: 'land', t: 0.5 }, { clip: 'attack', attack: 'uppercut', t: 0.5, time: 1 }]) {
      hero.livePose(state);
      for (const [a, b, d] of pairs) assert.ok(Math.abs(far(a, b) - d) < 0.012, `${figure}, ${JSON.stringify(state)}: ${far(a, b)}, ${d} at rest`);
    }
    hero.dispose();
  }
});
