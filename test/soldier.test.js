import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from 'madness-engine/gfx';
import { createSoldier, SOLDIER_ARMIES, SOLDIER_COLORS, SOLDIER_DRILL, SOLDIER_FIGURES, SOLDIER_GEAR, SOLDIER_ROLES } from 'madness-engine/people';
import { createRifle, HANDS, RANGE, RIFLE_POINTS } from 'madness-engine/weapons';

const meshesOf = (it) => { const meshes = []; it.group.traverse((o) => { if (o.isMesh) meshes.push(o); }); return meshes; };
const sound = (it, when) => { for (const { name, geometry } of meshesOf(it)) { assert.ok(geometry.attributes.position.count > 0, `${when}: ${name} is empty`); assert.ok(geometry.attributes.position.array.every(Number.isFinite), `${when}: ${name}`); } };
/** Joint `name`, in the skeleton's own frame. */
const joint = ({ skeleton: { index, matrices: M, pivots } }, name) => { const o = index.get(name) * 12, p = pivots[index.get(name)]; return new GFX.Vector3(...[0, 4, 8].map((r) => M[o + r] * p[0] + M[o + r + 1] * p[1] + M[o + r + 2] * p[2] + M[o + r + 3])); };
/** How far joint `name` is from the line down the middle of the handguard. */
const offGuard = (it, name) => { const p = joint(it, name).applyMatrix4(it.rifle.group.matrix.clone().invert()); return Math.hypot(p.x, p.y - 0.036); };

test('armies and roles name only gear and colors that exist, and what is unknown is refused', async () => {
  for (const [army, colors] of Object.entries(SOLDIER_ARMIES)) assert.deepEqual(Object.keys(colors).filter((k) => !(k in SOLDIER_COLORS)), [], army);
  for (const [role, { gear }] of Object.entries(SOLDIER_ROLES)) for (const [k, v] of Object.entries(gear)) assert.ok(SOLDIER_GEAR[k].includes(v), `${role}: ${k} ${v}`);
  await assert.rejects(createSoldier(GFX, { army: 'Plaid' }), RangeError);
  const it = await createSoldier(GFX);
  assert.throws(() => it.pose({ clip: 'aim' }), /takes a rifle/);
  it.dispose();
});

for (const figure of SOLDIER_FIGURES) {
  test(`the ${figure} soldier does the whole drill with both hands on the rifle and neither arm through the body`, async () => {
    const it = await createSoldier(GFX, { figure }), rifle = createRifle(GFX);
    it.hold(rifle);
    assert.equal(it.rifle, rifle);
    for (const clip of [...SOLDIER_DRILL, 'idle', 'walk', 'run']) for (const t of [0, 0.35, 0.7]) {
      it.pose({ clip, t, time: t * it.duration(clip) });
      assert.ok(it.armsIn() < 0.02, `${clip} ${t}: an arm is ${(it.armsIn() * 1000).toFixed(0)} mm in`);
      // Closed: the ends of his fingers are at the handguard, not out in the air round it.
      for (const finger of ['index3L', 'middle3L', 'ring3L']) assert.ok(offGuard(it, finger) < 0.056, `${clip} ${t}: ${finger} is ${(offGuard(it, finger) * 1000).toFixed(0)} mm off`);
    }
    for (const army of Object.keys(SOLDIER_ARMIES)) it.setArmy(army);
    for (const role of Object.keys(SOLDIER_ROLES)) { it.setRole(role); sound(it, role); }
    it.pose({ clip: 'kneel', t: 0 });
    const low = joint(it, 'head').y;
    it.pose({ clip: 'aim', t: 0 });
    assert.ok(joint(it, 'head').y > low + 0.15, 'he goes down to kneel');
    assert.equal(it.release(), rifle);
    assert.equal(it.rifle, null);
    it.pose({ clip: 'walk', time: 0.3 });
    it.dispose();
  });
}

test('a rifle is held in two hands, strikes at a distance, and is few things to draw', () => {
  const rifle = createRifle(GFX, { furniture: '#6b6a4f' });
  assert.deepEqual([rifle.handling.hands, rifle.handling.range], [HANDS.TWO, RANGE.RANGED]);
  assert.ok(meshesOf(rifle).length < 14, `${meshesOf(rifle).length}`);
  assert.ok(RIFLE_POINTS.butt[2] < RIFLE_POINTS.grip[2] && RIFLE_POINTS.grip[2] < RIFLE_POINTS.forend[2] && RIFLE_POINTS.forend[2] < RIFLE_POINTS.muzzle[2]);
  rifle.setBolt(1); rifle.setColors({ furniture: '#222222' });
  assert.throws(() => createRifle(GFX, { metal: 'gray' }), TypeError);
  rifle.dispose();
});
