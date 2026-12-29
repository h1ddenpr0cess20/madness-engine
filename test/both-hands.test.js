import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createFootballPlayer, createHockeyPlayer } from 'madness-engine/people';
import { createLimbs } from '../src/people/athlete/limbs.js';
import { createBaseballBat, createGreatsword } from 'madness-engine/weapons';

const POSES = [{ clip: 'stance', stance: 'kendo' }, { clip: 'stance', stance: 'hasso' }, ...['slash', 'men', 'thrust', 'rising'].flatMap((attack) => [0.25, 0.45, 0.6, 0.8].map((t) => ({ clip: 'attack', attack, stance: 'kendo', t }))), ...[0.25, 0.45, 0.6].map((t) => ({ clip: 'attack', attack: 'swing', stance: 'batter', t }))];

for (const [who, make, options] of [['a lineman', createFootballPlayer, { position: 'Lineman' }], ['a receiver', createFootballPlayer, { figure: 'female' }], ['a hockey player', createHockeyPlayer, {}]]) {
  test(`${who} keeps both hands on a two-handed weapon, clear of the pads`, async () => {
    const it = await make(GFX, { figure: options.figure ?? 'male' }), limbs = createLimbs(it.skeleton);
    if (options.position) it.setPosition(options.position);
    const apart = () => { const [a, b] = ['handL', 'handR'].map((n, i) => limbs.through(limbs.id(n), limbs.hands[i ? -1 : 1].at)); return Math.hypot(...a.map((v, i) => v - b[i])); };
    for (const weapon of [createGreatsword(GFX), createBaseballBat(GFX)]) {
      it.hold(weapon);
      for (const pose of POSES) {
        const say = `${pose.attack ?? pose.stance} ${pose.t ?? ''}`; let was = 0;
        it.pose({ ...pose, time: (pose.t ?? 0) * 1.2, after() { it.skeleton.compute(); was = apart(); } });
        assert.ok(was < 0.17, `${say}: they are on it to begin with (${was.toFixed(3)})`);
        assert.ok(Math.abs(apart() - was) < 0.045, `${say}: the hands are ${apart().toFixed(3)} m apart, and were ${was.toFixed(3)}`);
        assert.ok(it.armsIn() < 0.02, `${say}: an arm is ${(it.armsIn() * 1000).toFixed(0)} mm in`);
        it.clearArms();
        assert.ok(Math.abs(apart() - was) < 0.045, `${say}: cleared again`);
      }
    }
    it.dispose();
  });
}
