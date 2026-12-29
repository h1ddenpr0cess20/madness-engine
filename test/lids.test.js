import assert from 'node:assert/strict';
import { test } from 'node:test';
import { surfaceOf, unzip } from '../src/people/hero.js';
import { meetLids, SHUT } from '../src/people/hero/lids.js';
import { poseFace } from '../src/people/human/face.js';
import { Skeleton, skinDual } from '../src/models/rig.js';

for (const figure of ['male', 'female']) {
  test(`the ${figure} hero's lids meet, and go no farther`, async () => {
    const data = await unzip(await import(`../src/people/hero/${figure}.js`)), skeleton = new Skeleton(data.rig);
    const [skin, lashes] = [/Skin/, /lashes/].map((n) => surfaceOf(data.groups.find((g) => n.test(g.name))).rest);
    // The front of each lid's edge in the middle of the left eye, before they are fitted.
    const eye = skeleton.pivots[skeleton.index.get('eyeL')], edge = (bone, side) => {
      const b = skeleton.index.get(bone); let best = -1, far = -Infinity;
      for (let v = 0; v < skin.position.length / 3; v++) {
        let w = 0; for (let i = 0; i < 4; i++) if (skin.skinIndex[4 * v + i] === b) w += skin.skinWeight[4 * v + i];
        const [x, y, z] = [0, 1, 2].map((i) => skin.position[3 * v + i] - eye[i]), up = -side * Math.atan2(y, z);
        if (w > 0.85 && Math.abs(x) < 0.003 && z > 0 && Math.hypot(y, z) > 0.0185 && up > far) { far = up; best = v; }
      }
      return best;
    };
    const top = edge('lidUpL', 1), bottom = edge('lidLowL', -1), P = new Float32Array(skin.position.length), N = new Float32Array(P.length);
    const sums = ({ skinWeight: w }) => Array.from({ length: w.length / 4 }, (_, v) => w[4 * v] + w[4 * v + 1] + w[4 * v + 2] + w[4 * v + 3]), were = [skin, lashes].map(sums);
    skeleton.lids = meetLids(skin, [lashes], skeleton);
    assert.ok(skeleton.lids > 0.4 && skeleton.lids <= 1);
    [skin, lashes].forEach((s, i) => sums(s).forEach((w, v) => assert.ok(Math.abs(w - were[i][v]) < 0.02, `${w} was ${were[i][v]}`)));
    const gap = (blink) => { skeleton.reset(); poseFace(skeleton, { blink, auto: false }, 0); skeleton.compute(); skinDual(skin, skeleton, P, N); return P[3 * top + 1] - P[3 * bottom + 1]; };
    assert.ok(gap(0) > 0.006, 'open');
    assert.ok(gap(0.36) > 0.0025, 'half shut, there is an eye to be seen');
    assert.ok(Math.abs(gap(1)) < 0.0022, `shut, they meet: ${(gap(1) * 1000).toFixed(2)} mm`);
    assert.equal(SHUT.length, 2);
  });
}
