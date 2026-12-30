import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as GFX from 'madness-engine/gfx';
import { BIRDS, BIRD_KINDS, BUTTERFLY_KINDS, createBird, createButterfly } from 'madness-engine/wildlife';

const meshesOf = (it) => { const all = []; it.group.traverse((o) => { if (o.isMesh) all.push(o); }); return all; };
/** The box round every point of it as it is posed. */
function boxOf(it, only = () => true) {
  const box = new GFX.Box3(), p = new GFX.Vector3();
  it.group.updateMatrixWorld(true);
  for (const m of meshesOf(it).filter(only)) for (let a = m.geometry.attributes.position.array, i = 0; i < a.length; i += 3) box.expandByPoint(p.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(m.matrixWorld));
  return box;
}
function sound(it, most) {
  let triangles = 0;
  for (const { name, geometry: { attributes, index } } of meshesOf(it)) {
    triangles += index.count / 3;
    const n = attributes.position.array.length / 3;
    assert.ok(attributes.position.array.every(Number.isFinite), `${name}: its points`);
    const normals = attributes.normal.array;
    for (let i = 0; i < normals.length; i += 3) {
      const lengthSq = normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2;
      assert.ok(Math.abs(lengthSq - 1) < 0.02, `${name}: invalid surface normal at vertex ${i / 3}`);
    }
    assert.ok(index.array.every((i) => i < n), `${name}: its index`);
    assert.ok(attributes.color.array.every((c) => c >= 0 && c <= 1), `${name}: its colors`);
  }
  assert.equal(triangles, it.info.triangles); assert.ok(triangles < most, `${triangles} triangles`);
}

// How far from wingtip to wingtip and how long from bill to tail, in centimeters, by the field guides (roughly, males).
const SPAN = { cardinal: [25, 31], 'blue jay': [34, 43], robin: [31, 41], kingfisher: [22, 26], hummingbird: [8, 11.5], macaw: [95, 125], 'barn owl': [80, 95], 'bald eagle': [180, 230] };
const LONG = { cardinal: [21, 24], 'blue jay': [25, 30], robin: [23, 28], kingfisher: [15, 18], macaw: [81, 96], 'barn owl': [33, 41], 'bald eagle': [71, 102] };
for (const kind of BIRD_KINDS) test(`the ${kind} is as big as it is in life, stands on its perch and beats both wings alike`, async () => {
  const perched = await createBird(GFX, { kind }), flying = await createBird(GFX, { kind, pose: 'flying' });
  sound(perched, 160000); sound(flying, 160000);
  const size = boxOf(flying).getSize(new GFX.Vector3()), [least, most] = SPAN[kind];
  assert.ok(size.x * 100 > least && size.x * 100 < most, `${(size.x * 100).toFixed(1)} cm across`);
  if (LONG[kind]) assert.ok(size.z * 100 > LONG[kind][0] && size.z * 100 < LONG[kind][1], `${(size.z * 100).toFixed(1)} cm long`);
  // The feet go round the perch: some of the bird is over y = 0, and its claws and tail under it.
  const box = boxOf(perched); assert.ok(box.min.y < 0 && box.max.y > 0.5 * (box.max.y - box.min.y) * 0.7, `${box.min.y} to ${box.max.y}`);
  const feathers = meshesOf(perched).find((m) => m.name === 'body feathers').geometry;
  const indices = feathers.index.array, positions = feathers.attributes.position.array;
  const x = (j) => Math.abs(positions[3 * indices[j]]);
  for (let i = 0; i < indices.length; i += 3) {
    assert.ok(x(i) + x(i + 1) + x(i + 2) > 1e-8, 'folded feathers collapsed onto the mirror plane');
  }
  for (const t of [0.13, 0.31, 0.47]) {
    flying.update(t / BIRDS[kind].beat);
    const b = boxOf(flying); assert.ok(Math.abs(b.min.x + b.max.x) < 0.02 * size.x, `lopsided by ${b.min.x + b.max.x}`);
    for (const bone of ['arm', 'forearm', 'hand']) assert.ok(Math.abs(flying.bones[`${bone} left`].rotation.z + flying.bones[`${bone} right`].rotation.z) < 1e-9);
  }
  // Check the roots and inner feathers too. Even symmetric wingtips can hide
  // the two wings crossing on the return stroke, particularly in a hover.
  for (let i = 0; i < 32; i++) {
    flying.update(1 / (32 * flying.info.beat));
    const left = boxOf(flying, (m) => /^(arm|forearm|hand) left /.test(m.name));
    assert.ok(left.min.x > 0 && Number.isFinite(left.min.x), `wing crosses the body at sample ${i}`);
  }
  flying.update(0.1, { flap: 0 }); assert.equal(Math.abs(flying.bones['arm left'].rotation.z), 0);
  perched.look(0.5, 0.1); for (let i = 0; i < 60; i++) perched.update(1 / 60);
  assert.ok(Math.abs(perched.bones.head.rotation.y - 0.5) < 0.01);
  perched.look().update(0);
  assert.ok(Math.abs(perched.bones.head.rotation.y - 0.5) < 1e-8, 'no jump on release');
  perched.update(0.25);
  assert.ok(Math.abs(perched.bones.head.rotation.y) < 0.45);
  const { body } = perched.bones, { stand, bones } = perched.info;
  const pivot = bones.find(([name]) => name === 'body')[2];
  const grip = new GFX.Vector3(...stand.at).sub(new GFX.Vector3(...pivot));
  const claws = meshesOf(perched).find((m) => m.name === 'body bill').geometry.attributes.position;
  const p = new GFX.Vector3();
  let blinked = false, reopened = false;
  for (let i = 0; i < 240; i++) {
    perched.update(1 / 60);
    body.updateMatrix();
    assert.ok(grip.clone().applyMatrix4(body.matrix).length() < 1e-7, 'breathing moved the grip');
    for (let j = 0; j < claws.count; j++) {
      p.fromArray(claws.array, 3 * j).applyMatrix4(body.matrix);
      assert.ok(Math.hypot(p.y + stand.round, p.z) >= stand.round, 'claw inside the branch');
    }
    const lid = perched.bones['lid left'].quaternion.w;
    assert.equal(lid, perched.bones['lid right'].quaternion.w);
    if (lid < 0.5) blinked = true;
    if (blinked && lid === 1) reopened = true;
  }
  assert.ok(reopened, 'both eyes blink and reopen');
  perched.dispose(); flying.dispose();
});

const WINGS = { monarch: [8.5, 12.5], peacock: [5, 6.3], 'blue morpho': [11, 15], 'scarce swallowtail': [6, 9], 'red admiral': [5, 7.2], apollo: [5, 7], 'glassy bluebottle': [5.5, 9], 'emerald cattleheart': [7, 9.5] };
function checkWings(b) {
  const left = boxOf(b, (m) => m.name.endsWith('left wings'));
  const right = boxOf(b, (m) => m.name.endsWith('right wings'));
  assert.ok(left.min.x > 0 && right.max.x < 0, 'wings crossed the centerline');
  assert.ok(Math.abs(left.max.x + right.min.x) < 0.00001, 'uneven wings');
  // In qZ * qY, z / w is the tangent of half the elevation.
  const elevation = ({ quaternion: q }) => 2 * Math.atan2(q.z, q.w);
  const separation = elevation(b.bones['fore left']) - elevation(b.bones['hind left']);
  assert.ok(separation > 0 && separation < 0.06, 'forewing must stay just above the hindwing');
}
for (const kind of BUTTERFLY_KINDS) test(`the ${kind} is as big as its specimen, stands on its feet, and folds and beats its wings`, async () => {
  const b = await createButterfly(GFX, { kind }); sound(b, 160000);
  const open = boxOf(b), [least, most] = WINGS[kind], span = (open.max.x - open.min.x) * 100;
  assert.ok(span > least && span < most, `${span.toFixed(1)} cm across`);
  assert.ok(Math.abs(open.min.y) < 0.0006, `${open.min.y} off the ground`);
  b.setPose('closed');
  const shut = boxOf(b, (m) => m.name.endsWith('wings')), wide = (shut.max.x - shut.min.x) * 100;
  assert.ok(wide < 0.2 * span && shut.max.y > 3 * open.max.y, `its wings are over its back: ${wide.toFixed(1)} of ${span.toFixed(1)} cm across, ${shut.max.y} high`);
  for (let i = 0; i <= 10; i++) checkWings(b.setWings(i / 10).update(0));
  b.setPose('flying');
  for (let i = 0; i < 24; i++) checkWings(b.update(1 / (24 * b.info.beat)));
  b.update(0.03).setPose('open');
  const landed = boxOf(b);
  assert.ok(landed.min.distanceTo(open.min) < 1e-7 && landed.max.distanceTo(open.max) < 1e-7, 'landing restores the resting pose');
  b.dispose();
});
test('a second of a kind shares the first one\'s geometry, and moves on its own', async () => {
  const [a, b] = await Promise.all([createButterfly(GFX), createButterfly(GFX)]);
  assert.equal(meshesOf(a)[0].geometry, meshesOf(b)[0].geometry); a.setPose('closed');
  assert.notEqual(a.bones['fore left'].rotation.z, b.bones['fore left'].rotation.z);
});
test('what there is none of is refused', async () => {
  await assert.rejects(createBird(GFX, { kind: 'dodo' }), /dodo/); await assert.rejects(createBird(GFX, { pose: 'asleep' }), /asleep/);
  await assert.rejects(createButterfly(GFX, { kind: 'moth' }), /moth/); await assert.rejects(createButterfly(GFX, { pose: 'asleep' }), /asleep/);
});
