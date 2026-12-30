import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createFigureSkater, FIGURE_PLAYS, FIGURE_SKATER_COLORS, FIGURE_SKATER_FIGURES, FIGURE_SKATER_GEAR, FIGURE_SKATER_LOOKS, FIGURE_SKATER_STYLES } from 'madness-engine/people';

const meshesOf = (it) => { const meshes = []; it.group.traverse((o) => { if (o.isMesh) meshes.push(o); }); return meshes; };
const sound = (it, when) => { for (const { name, geometry } of meshesOf(it)) { assert.ok(geometry.attributes.position.count > 0, `${when}: ${name} is empty`); for (const k of ['position', 'normal']) assert.ok(geometry.attributes[k].array.every(Number.isFinite), `${when}: ${name} ${k}`); } };
/** Joint `name`, in the skeleton's own frame. */
const joint = ({ skeleton: { index, matrices: M, pivots } }, name) => { const o = index.get(name) * 12, p = pivots[index.get(name)]; return new GFX.Vector3(...[0, 4, 8].map((r) => M[o + r] * p[0] + M[o + r + 1] * p[1] + M[o + r + 2] * p[2] + M[o + r + 3])); };
const lowest = (it, test = () => true) => { let low = Infinity; for (const m of meshesOf(it)) if (test(m.name)) { const p = m.geometry.attributes.position.array; for (let i = 1; i < p.length; i += 3) low = Math.min(low, p[i]); } return low; };
const ground = (it) => -it.group.children[0].position.y / it.group.children[0].scale.y;

test('looks, styles and plays name only what exists, and what is unknown is refused', async () => {
  assert.deepEqual([...FIGURE_SKATER_FIGURES].sort(), ['female', 'male']);
  for (const [look, colors] of Object.entries(FIGURE_SKATER_LOOKS)) assert.deepEqual(Object.keys(colors).sort(), Object.keys(FIGURE_SKATER_COLORS).sort(), look);
  for (const [style, { gear }] of Object.entries(FIGURE_SKATER_STYLES)) for (const [k, v] of Object.entries(gear)) assert.ok(FIGURE_SKATER_GEAR[k].includes(v), `${style}: ${k} ${v}`);
  for (const [clip, p] of Object.entries(FIGURE_PLAYS)) {
    assert.ok(p.seconds > 0 && p.kind, clip);
    if (p.keys) assert.ok(p.keys[0][0] === 0 && p.keys.at(-1)[0] === 1 && p.keys.every(([t], i) => !i || t > p.keys[i - 1][0]), `${clip}: its keys are in order`);
    if (p.kind === 'attack') { assert.ok(p.reach > 0 && p.strike && (p.contact > 0 || p.hits.length), clip); for (const h of p.hits ?? [p.contact]) assert.ok(h > 0 && h < 1, clip); }
  }
  await assert.rejects(createFigureSkater(GFX, { look: 'Beige' }), RangeError);
  await assert.rejects(createFigureSkater(GFX, { figure: 'bear' }), RangeError);
  await assert.rejects(createFigureSkater(GFX, { gear: { Skirt: 'Kilt' } }), RangeError);
});

for (const figure of FIGURE_SKATER_FIGURES) {
  test(`the ${figure} skater does all of it, off either leg, and is never in the ice`, async () => {
    const it = await createFigureSkater(GFX, { figure }), floor = ground(it);
    assert.equal(it.gear.Costume, figure === 'male' ? 'Shirt' : 'Dress');
    for (const [clip, { seconds }] of Object.entries(FIGURE_PLAYS)) {
      assert.ok(it.clips.includes(clip) && it.duration(clip) === seconds, clip);
      for (const side of ['right', 'left']) for (const t of [0, 0.27, 0.5, 0.76, 1]) {
        it.pose({ clip, t, side });
        assert.ok(it.skeleton.matrices.every(Number.isFinite), `${clip} ${side} ${t}`);
        for (const [L, points] of Object.entries(it.blades())) for (const p of points) assert.ok(p.y > -0.006, `${clip} ${side} ${t}: the ${L} blade is ${(-p.y * 1000).toFixed(0)} mm into the ice`);
        assert.ok(joint(it, 'head').y > floor + 0.03, `${clip} ${side} ${t}: a head in the ice`);
      }
    }
    sound(it, 'after them all');
    // On the ice, the steel is on it.
    for (const clip of ['ready', 'skate', 'camel', 'sitspin', 'cover']) { it.pose({ clip, t: 0.5 }); const low = lowest(it, (n) => n === 'skate steel') - floor; assert.ok(Math.abs(low) < 0.012, `${clip}: ${(low * 1000).toFixed(0)} mm off the ice`); }
    assert.throws(() => it.pose({ clip: 'camel', side: 'up' }), RangeError);
    it.dispose();
  });
}

test('every choice of costume is whole, on either figure', async () => {
  for (const figure of FIGURE_SKATER_FIGURES) {
    const it = await createFigureSkater(GFX, { figure });
    for (const Costume of FIGURE_SKATER_GEAR.Costume) for (const Neckline of FIGURE_SKATER_GEAR.Neckline) { it.setGear({ Costume, Neckline }); sound(it, `${Costume} ${Neckline}`); }
    for (const [k, values] of Object.entries(FIGURE_SKATER_GEAR)) for (const v of values) { it.setGear({ [k]: v }); assert.equal(it.gear[k], v); }
    for (const style of Object.keys(FIGURE_SKATER_STYLES)) it.setStyle(style);
    // (How anybody fights is set by the same name, as the asset viewer does.)
    it.setStyle({ stance: 'guard', attack: 'cross' });
    it.pose({ clip: 'attack', t: 0.5 });
    for (const look of Object.keys(FIGURE_SKATER_LOOKS)) { it.setLook(look); assert.equal(it.colors.Costume, FIGURE_SKATER_LOOKS[look].Costume); }
    it.dispose();
  }
});

test('a skirt is shut behind her, whatever she does', async () => {
  const it = await createFigureSkater(GFX, { figure: 'female', gear: { Costume: 'Dress' } }), wide = 145;
  for (const skirt of FIGURE_SKATER_GEAR.Skirt.filter((s) => s !== 'None')) {
    it.setGear({ Skirt: skirt });
    for (const [clip, t] of [['idle', 0], ['highkick', 0.44], ['sweep', 0.46]]) {
      it.pose({ clip, t });
      for (const { name, geometry } of meshesOf(it).filter((m) => /^skirt( lining)?$/.test(m.name))) {
        const P = geometry.attributes.position.array;
        for (let i = 0; i < P.length / 3; i += wide) assert.ok(Math.hypot(...[0, 1, 2].map((c) => P[3 * i + c] - P[3 * (i + wide - 1) + c])) < 1e-6, `${skirt} ${clip}: the ${name} is open`);
      }
    }
  }
});

test('a sweetheart is held up: by the tops of its sleeves, or by straps, over both shoulders', async () => {
  const it = await createFigureSkater(GFX, { figure: 'female', gear: { Costume: 'Dress', Neckline: 'Sweetheart' } });
  for (const sleeves of FIGURE_SKATER_GEAR.Sleeves) {
    it.setGear({ Sleeves: sleeves });
    it.pose({ clip: 'idle', t: 0 });
    const by = sleeves === 'None' || sleeves === 'Sheer' ? 'costume straps' : 'costume', held = meshesOf(it).find((m) => m.name === by);
    const P = held.geometry.attributes.position.array, top = joint(it, 'armL').y;
    for (const side of [1, -1]) { let high = -Infinity; for (let i = 0; i < P.length; i += 3) if (P[i] * side > 0.05) high = Math.max(high, P[i + 1]); assert.ok(high > top + 0.02, `${sleeves}: ${by} is ${high - top} over the shoulder's joint`); }
  }
});

test('the tricks are what they are called', async () => {
  const it = await createFigureSkater(GFX), y = (n) => joint(it, n).y;
  it.pose({ clip: 'ready', t: 0 });
  const stood = y('hips');
  it.pose({ clip: 'camel', t: 0.5 });
  assert.ok(Math.abs(y('footR') - y('hips')) < 0.25 && Math.abs(y('head') - y('hips')) < 0.4, 'flat as a table');
  it.pose({ clip: 'sitspin', t: 0.5 });
  assert.ok(y('hips') < stood - 0.3, 'low');
  it.pose({ clip: 'biellmann', t: 0.5 });
  assert.ok(y('footR') > y('head') - 0.05 && joint(it, 'handR').distanceTo(joint(it, 'footR')) < 0.3, 'her blade overhead, in her hands');
  it.pose({ clip: 'axel', t: 0.5 });
  assert.ok(Math.min(y('footL'), y('footR')) > 0.45, 'off the ice');
  it.pose({ clip: 'spiral', t: 0.5, side: 'left' });
  assert.ok(y('footL') > y('hips'), 'the leg that was asked for');
  it.dispose();
});

test('a blow finds who it is for, and one clip goes over into the next', async () => {
  const it = await createFigureSkater(GFX), foe = await createFigureSkater(GFX, { look: 'Snowdrop' });
  foe.group.rotation.y = Math.PI;
  for (const clip of ['pick', 'slap', 'highkick']) {
    const { contact, reach } = FIGURE_PLAYS[clip];
    foe.group.position.z = reach; foe.pose({ clip: 'ready', t: 0 });
    it.pose({ clip, t: contact, foe });
    const at = it.strike;
    assert.ok(at.z > reach - 0.42, `${clip} gets there: ${at.z.toFixed(2)} of ${reach}`);
  }
  it.pose({ clip: 'ready', t: 0 });
  assert.equal(it.strike, null);
  const was = joint(it, 'handR').clone();
  it.freeze();
  it.pose({ clip: 'win', t: 0, from: 'frozen', mix: 0 });
  assert.ok(joint(it, 'handR').distanceTo(was) < 0.01, 'at first, as she was');
  it.pose({ clip: 'win', t: 0, from: 'frozen', mix: 1 });
  const there = joint(it, 'handR').clone();
  it.pose({ clip: 'win', t: 0 });
  assert.ok(joint(it, 'handR').distanceTo(there) < 0.01, 'at last, as it is');
  it.pose({ clip: 'idle', time: 1 });
  assert.ok(it.skeleton.matrices.every(Number.isFinite));
  it.dispose(); foe.dispose();
});
