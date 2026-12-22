import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createReferee, REFEREE_COLORS, REFEREE_FIGURES, REFEREE_GEAR, REFEREE_LOOKS, REFEREE_POSITIONS, REFEREE_SIGNALS, REFEREE_SPORTS } from 'madness-engine/people';

const meshesOf = (it) => { const meshes = []; it.group.traverse((o) => { if (o.isMesh) meshes.push(o); }); return meshes; };
const sound = (it, when) => { for (const { name, geometry } of meshesOf(it)) { assert.ok(geometry.attributes.position.count > 0, `${when}: ${name} is empty`); for (const k of ['position', 'normal']) assert.ok(geometry.attributes[k].array.every(Number.isFinite), `${when}: ${name} ${k}`); } };
/** Joint `name`, in the skeleton's own frame. */
const joint = ({ skeleton: { index, matrices: M, pivots } }, name) => { const o = index.get(name) * 12, p = pivots[index.get(name)]; return new GFX.Vector3(...[0, 4, 8].map((r) => M[o + r] * p[0] + M[o + r + 1] * p[1] + M[o + r + 2] * p[2] + M[o + r + 3])); };
const wristBend = (it, S) => { const [a, b, c] = ['fore', 'hand', 'middle1'].map((n) => joint(it, n + S)); return b.clone().sub(a).angleTo(c.sub(b)) * 180 / Math.PI; };

test('looks and positions name only gear and colors that exist, and what is unknown is refused', async () => {
  assert.deepEqual(REFEREE_SPORTS, ['football', 'hockey']);
  for (const sport of REFEREE_SPORTS) {
    for (const [look, colors] of Object.entries(REFEREE_LOOKS[sport])) assert.deepEqual(Object.keys(colors).sort(), Object.keys(REFEREE_COLORS[sport]).sort(), `${sport} ${look}`);
    for (const [position, { gear, colors = {} }] of Object.entries(REFEREE_POSITIONS[sport])) {
      for (const [k, v] of Object.entries(gear)) assert.ok(REFEREE_GEAR[sport][k].includes(v), `${position}: ${k} ${v}`);
      for (const k of Object.keys(colors)) assert.ok(k in REFEREE_COLORS[sport], `${position}: ${k}`);
    }
  }
  await assert.rejects(createReferee(GFX, { sport: 'chess' }), RangeError);
  await assert.rejects(createReferee(GFX, { look: 'Plaid' }), RangeError);
  await assert.rejects(createReferee(GFX, { sport: 'football', gear: { Armbands: 'On' } }), RangeError);
});

for (const sport of ['football', 'hockey']) for (const figure of REFEREE_FIGURES) {
  test(`the ${figure} ${sport} referee gives every signal with either arm, neither arm through the body nor a wrist broken`, async () => {
    const it = await createReferee(GFX, { sport, figure });
    assert.equal(it.sport, sport);
    for (const position of Object.keys(REFEREE_POSITIONS[sport])) { it.setPosition(position); sound(it, position); }
    it.reset();
    for (const [clip, { seconds, means }] of Object.entries(REFEREE_SIGNALS[sport])) {
      assert.ok(means && it.clips.includes(clip) && it.duration(clip) === seconds, clip);
      // (His hands are on himself in these.)
      const touching = ['offside', 'misconduct', 'tripping'].includes(clip);
      for (const side of ['right', 'left']) for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        it.pose({ clip, t, side });
        for (const S of ['L', 'R']) assert.ok(wristBend(it, S) < 62, `${clip} ${side} ${t}: wrist ${S} is bent ${wristBend(it, S).toFixed(0)}°`);
        if (!touching) assert.ok(it.armsIn() < 0.02, `${clip} ${side} ${t}: an arm is ${(it.armsIn() * 1000).toFixed(0)} mm in`);
      }
    }
    for (const clip of ['idle', 'walk', 'run']) for (const t of [0, 0.3, 0.6]) { it.pose({ clip, time: t }); assert.ok(it.armsIn() < 0.02, `${clip} ${t}`); }
    sound(it, 'after them all');
    // With his arms up or out, nothing at his waist goes with them.
    it.pose({ clip: 'idle', time: 0 });
    const waist = meshesOf(it).filter((m) => /^(belt|trousers|shirt)$/.test(m.name)), was = waist.map((m) => m.geometry.attributes.position.array.slice());
    it.pose({ clip: sport === 'football' ? 'unsportsmanlike' : 'penalty shot', t: 0.5 });
    waist.forEach((m, n) => { const p = m.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 3) if (was[n][i + 1] < 1.05) assert.ok(Math.hypot(p[i] - was[n][i], p[i + 1] - was[n][i + 1], p[i + 2] - was[n][i + 2]) < 0.06, `${m.name} goes with his hands`); });
    for (const [k, values] of Object.entries(REFEREE_GEAR[sport])) for (const v of values) { it.setGear({ [k]: v }); assert.equal(it.gear[k], v); }
    sound(it, 'the last of each');
    assert.throws(() => it.pose({ clip: 'whistle', side: 'up' }), RangeError);
    it.dispose();
  });
}

test('the signals are the right way up', async () => {
  const it = await createReferee(GFX), head = () => joint(it, 'head').y;
  it.pose({ clip: 'touchdown', t: 0.5 });
  for (const S of ['L', 'R']) assert.ok(joint(it, `hand${S}`).y > head() + 0.15);
  it.pose({ clip: 'dead ball', t: 0.5, side: 'left' });
  assert.ok(joint(it, 'handL').y > head() + 0.15 && joint(it, 'handR').y < head() - 0.3);
  it.pose({ clip: 'first down', t: 0.5 });
  assert.ok(joint(it, 'index3R').x < -0.6, 'he points out to his right');
  it.pose({ clip: 'unsportsmanlike', t: 0.5 });
  assert.ok(joint(it, 'handL').x > 0.6 && joint(it, 'handR').x < -0.6);
  it.pose({ clip: 'whistle', t: 0.5 });
  assert.ok(joint(it, 'middle1R').distanceTo(joint(it, 'eyeL')) < 0.16, 'at his lips');
  const design = JSON.parse(JSON.stringify(it.design)), again = await createReferee(GFX, design);
  assert.deepEqual(again.design, design);
  it.dispose(); again.dispose();
});
