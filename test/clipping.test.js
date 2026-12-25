import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CHARACTERS } from '../src/characters/index.js';
import { bones, joints, worn } from '../src/characters/humanoid.js';
import { Skeleton } from '../src/models/rig.js';
import { Sculpt } from '../src/models/sdf.js';

/** A person posed as they are drawn: the clip, then what settles their arms and their cloth. */
const pose = (name, clip, t, time = t) => {
  const def = CHARACTERS[name], k = new Skeleton(def.bones), state = { clip, t, time, seed: 0, speed: 1 };
  def.animate(k, state);
  k.compute();
  def.settle?.(k, state, null);
  k.compute();
  return { def, k, J: joints(def.b ?? 1), to: (p) => (def.warp ? def.warp.to(p) : p) };
};

const people = Object.keys(CHARACTERS).filter((n) => CHARACTERS[n].bones?.some(([b]) => b === 'frontL'));

test('nobody throwing their arms up sends one over behind the back, or across the face', () => {
  assert.ok(people.length > 100);
  for (const name of people) for (const clip of ['jump', 'cast', 'win']) for (const t of [0.3, 0.45, 0.6]) {
    const def = CHARACTERS[name], k = new Skeleton(def.bones);
    def.animate(k, { clip, t, time: t, seed: 0, speed: 1 });
    k.compute();
    const J = joints(def.b ?? 1), to = (p) => (def.warp ? def.warp.to(p) : p), chin = k.point('head', to([0, 0.58, 0]))[1];
    for (const [S, m] of [['L', 1], ['R', -1]]) {
      const [x, y, z] = k.bone(`arm${S}`).rot;
      // Those who swing them right round do so on purpose, and out to the side.
      if (['mosher', 'toughguy'].includes(name)) continue;
      assert.ok(x > -Math.PI - 0.15, `${name}'s arm ${S} in ${clip}: ${x}`);
      // Up, a turn about z toward their own side goes in over the head (unless it is turned out about y).
      if (x < -1.9 && k.point(`arm${S}`, to(J[`elbow${S}`]))[1] > chin) assert.ok(z * m < 0.12 || y * m > 0.3, `${name}'s arm ${S} in ${clip} goes in: ${z}`);
    }
  }
});

test('the hands go up either side of the head in a jump', () => {
  for (const name of ['officeguy', 'beauty', 'fatman', 'boy', 'oldman']) {
    const { k, J, to } = pose(name, 'jump', 0.55);
    const head = k.point('head', to([0, 0.668, 0]))[0], ear = k.point('head', to([0.1, 0.668, 0]))[0] - head;
    for (const [S, m] of [['L', 1], ['R', -1]]) {
      assert.ok((k.point(`hand${S}`, to(J[`hand${S}`]))[0] - head) * m > ear, `${name}'s hand ${S} is outside the head`);
    }
  }
});

test('the front of a skirt goes with whichever leg lifts it', () => {
  for (const clip of ['walk', 'run', 'sit', 'jump']) for (let i = 0; i <= 20; i++) {
    const { k } = pose('mourner', clip, clip === 'sit' ? 1 : i / 20);
    for (const S of ['L', 'R']) {
      const thigh = k.bone(`thigh${S}`).rot[0], front = k.bone(`front${S}`).rot[0], back = k.bone(`back${S}`).rot[0];
      assert.ok(front <= Math.min(0, thigh) + 0.05, `${clip}: the ${S} knee stays under the cloth (${thigh}, ${front})`);
      assert.ok(back >= Math.max(0, Math.min(thigh, 1.5)) - 0.05, `${clip}: the ${S} calf stays under the cloth (${thigh}, ${back})`);
    }
  }
});

test('hanging cloth is shared smoothly between the bones that carry it', () => {
  const weigh = worn(1), names = new Set(bones(1).map(([n]) => n));
  let was = null;
  for (let a = 0; a <= 360; a++) {
    const r = (a / 180) * Math.PI, w = new Map();
    for (const [b, v] of weigh([Math.sin(r) * 0.12, 0.2, Math.cos(r) * 0.1])) {
      assert.ok(names.has(b), b);
      w.set(b, (w.get(b) ?? 0) + v);
    }
    assert.ok(Math.abs([...w.values()].reduce((x, y) => x + y, 0) - 1) < 1e-6);
    if (was) for (const b of new Set([...w.keys(), ...was.keys()])) assert.ok(Math.abs((w.get(b) ?? 0) - (was.get(b) ?? 0)) < 0.1, `${b} at ${a} degrees`);
    was = w;
  }
});

test('a shape may weigh each point of itself', () => {
  const s = new Sculpt();
  s.sphere([0, 0, 0], 0.1, { color: '#ffffff', bone: 'a', weigh: (p) => [['a', p[1] > 0 ? 1 : 0], ['b', p[1] > 0 ? 0 : 1]] });
  s.prepare([-0.2, -0.2, -0.2], [0.2, 0.2, 0.2], 0.05);
  const at = (p) => { const share = new Map(s.surface(p, [0, 1, 0], ['a', 'b']).bones); return [share.get(0) ?? 0, share.get(1) ?? 0]; };
  assert.ok(at([0, 0.1, 0])[0] > 0.99 && at([0, -0.1, 0])[1] > 0.99);
});

test('a box carried in both hands stays in them through everything', () => {
  for (const name of ['tapetrader', 'zinekid', 'limodriver', 'motherholding']) for (const clip of ['idle', 'walk', 'attack', 'hit', 'sit', 'ko', 'jump']) {
    const { k, J, to } = pose(name, clip, clip === 'sit' || clip === 'ko' ? 1 : 0.3);
    const [L, R] = ['L', 'R'].map((S) => k.point(`hand${S}`, to(J[`hand${S}`])));
    const mid = k.point('chest', to([0, 0.4, 0.15]));
    for (const h of [L, R]) assert.ok(Math.hypot(...h.map((v, i) => v - mid[i])) < 0.24 * (CHARACTERS[name].scale ?? 1), `${name} lets go in ${clip}`);
  }
});

test('paint kept to some parts leaves the others their own color', () => {
  const s = new Sculpt();
  s.part('head', () => s.sphere([0, 0, 0], 0.1, { color: '#ffffff', bone: 'a' }));
  s.part('mask', () => s.sphere([0, 0, 0], 0.11, { color: '#ffffff', bone: 'a' }));
  s.paint(() => -1, '#000000', 0.01, ['head']);
  const red = (part) => {
    const x = s.split().get(part);
    x.prepare([-0.2, -0.2, -0.2], [0.2, 0.2, 0.2], 0.05);
    return x.surface([0, 0.1, 0], [0, 1, 0], ['a']).color[0];
  };
  assert.ok(red('head') < 0.05 && red('mask') > 0.9);
});
