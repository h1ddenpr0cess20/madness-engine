import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as GFX from '../src/gfx/index.js';
import {
  BODY_WOODS, BURSTS, CLAUDECASTER_DIMENSIONS, COLORS, createClaudecaster, FINISHES, FRETBOARDS, NECK_WOODS, PICKGUARDS, PICKUP_LAYOUTS, PICKUPS,
} from '../src/instruments/index.js';
import { FRETS, INCH, SCALE, fretAt } from '../src/instruments/claudecaster/layout.js';
import { METALS } from '../src/props/metalglobe.js';

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} should be ${b} ± ${by}`);
const boxOf = (o) => { o.updateMatrixWorld(true); return new GFX.Box3().setFromObject(o); };
const partsOf = (guitar) => { const out = []; guitar.group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };

test('a Claudecaster has a Stratocaster’s measurements, in meters, standing on its strap button', () => {
  const guitar = createClaudecaster(GFX), d = guitar.dimensions, box = boxOf(guitar.group);
  assert.equal(d, CLAUDECASTER_DIMENSIONS);
  assert.equal(d.unit, 'm');
  near(d.scaleLength, 0.6477, 1e-4, 'a 25½ inch scale');
  near(d.nutWidth, 0.0419, 6e-4, 'a 1.65 inch nut');
  near(d.fretboardRadius, 0.18415, 1e-6, 'a 7¼ inch radius');
  near(d.bodyThickness, 0.0445, 6e-4, 'a 1¾ inch body');
  near(d.bodyWidth, 0.32, 0.006, 'body width');
  near(d.bodyLength, 0.46, 0.006, 'body length');
  near(box.min.y, 0, 1e-3, 'the end button on the ground');
  near(box.max.y - box.min.y, 0.99, 0.02, 'overall length, button and all');
});

test('its frets divide the scale in equal temperament', () => {
  const nut = fretAt(0);
  near(nut, SCALE, 1e-6, 'the nut is a scale from the bridge');
  near(fretAt(12), SCALE / 2, 1e-6, 'the octave is half way');
  for (let n = 1; n <= FRETS; n++) near(fretAt(n) / fretAt(n - 1), 2 ** (-1 / 12), 1e-9, `fret ${n}`);
  assert.equal(INCH, 25.4);
});

test('every part is sound geometry: finite, indexed in range, with unit normals', () => {
  for (const pickups of Object.keys(PICKUP_LAYOUTS)) {
    for (const mesh of partsOf(createClaudecaster(GFX, { pickups }))) {
      const { position, normal } = mesh.geometry.attributes, index = mesh.geometry.index.array;
      assert.ok(index.length > 0 && index.length % 3 === 0, mesh.name);
      assert.ok(position.array.every(Number.isFinite), `${mesh.name} positions`);
      let top = 0;
      for (const i of index) if (i > top) top = i;
      assert.ok(top < position.count, `${mesh.name} index`);
      for (let k = 0; k < index.length; k += 7) { const i = index[k]; near(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)), 1, 0.02, `${mesh.name} normal ${i}`); }
    }
  }
});

test('any color, by name or by hex, and each finish', () => {
  const guitar = createClaudecaster(GFX, { color: 'sonic blue' });
  assert.equal(guitar.info.color, COLORS['sonic blue'].hex);
  assert.equal(guitar.info.finish, 'solid');
  assert.equal(guitar.setColor('candy apple red').info.finish, 'metallic', 'a named color brings its finish');
  assert.equal(guitar.setColor('#123456').info.color, '#123456');
  for (const finish of FINISHES) {
    assert.equal(guitar.setFinish(finish).info.finish, finish);
    assert.deepEqual(guitar.info.burst, BURSTS[finish] ? [...BURSTS[finish]] : null);
  }
  assert.deepEqual(guitar.setFinish('two-tone burst', ['#ffffff', '#224466']).info.burst, ['#ffffff', '#224466']);
  assert.throws(() => guitar.setColor('beige-ish'), /color must be/);
  assert.throws(() => guitar.setFinish('solid', ['#ffffff']), /no burst colors/);
  assert.throws(() => createClaudecaster(GFX, { burst: ['#ffffff', '#000000'] }), /burst finish/);
});

test('its woods change what it is made of and what it weighs', () => {
  const guitar = createClaudecaster(GFX);
  for (const wood of Object.keys(BODY_WOODS)) {
    const { mass, bodyWood } = guitar.setBodyWood(wood).info;
    assert.equal(bodyWood, wood);
    assert.ok(mass > 2.8 && mass < 4.6, `${wood}: ${mass} kg`);
  }
  assert.ok(guitar.setBodyWood('maple').info.mass > guitar.setBodyWood('swamp ash').info.mass + 0.5, 'maple is much the heavier');
  for (const wood of Object.keys(NECK_WOODS)) assert.equal(guitar.setNeckWood(wood).info.neckWood, wood);
  for (const wood of Object.keys(FRETBOARDS)) assert.equal(guitar.setFretboard(wood).info.fretboard, wood);
  assert.throws(() => guitar.setBodyWood('balsa'), /no body wood called balsa/);
});

test('pickups by layout or slot by slot, each its own parts, and the selector says which are on', () => {
  const guitar = createClaudecaster(GFX, { pickups: 'HSS' }), named = () => partsOf(guitar).filter((m) => / pickup /.test(m.name)).length;
  assert.deepEqual(guitar.info.pickups, { neck: 'single coil', middle: 'single coil', bridge: 'humbucker' });
  for (const kind of Object.keys(PICKUPS)) assert.equal(guitar.setPickups({ bridge: kind }).info.pickups.bridge, kind);
  guitar.setPickups('SSS');
  const three = named();
  guitar.setPickups('HH');
  assert.ok(named() > 0 && !partsOf(guitar).some((m) => m.name.startsWith('middle pickup')), 'no middle pickup on an HH');
  guitar.setPickups('SSS');
  assert.equal(named(), three, 'and nothing left behind by a change');
  assert.deepEqual(guitar.setControls({ selector: 2 }).info.controls.on, ['bridge', 'middle']);
  assert.throws(() => guitar.setPickups({ bridge: 'theremin' }), /no pickup called/);
  assert.throws(() => guitar.setControls({ selector: 6 }), RangeError);
});

test('the rest of it: plates, metal, arm, knobs, strap', () => {
  const guitar = createClaudecaster(GFX);
  for (const guard of Object.keys(PICKGUARDS)) assert.equal(guitar.setPickguard(guard).info.pickguard, guard);
  for (const metal of Object.keys(METALS)) assert.equal(guitar.setHardware(metal).info.hardware, metal);
  assert.equal(guitar.setArm(false).info.arm, false);
  assert.equal(guitar.setStrap('#aa3311').info.strap, '#aa3311');
  assert.throws(() => guitar.setStrap('red'), TypeError);
  assert.deepEqual(guitar.info.strings.map((s) => s.note), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
});
