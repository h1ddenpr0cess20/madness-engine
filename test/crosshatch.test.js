import './helpers/engine-by-name.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { finely, leads, PAPERS, PENCILS } from '../src/crosshatch.js';
import { inkOf } from '../src/print.js';

test('every pencil and paper is a color the press can take, and a shader can leave a pencil out', () => {
  for (const hex of [...Object.values(PENCILS), ...Object.values(PAPERS).map((p) => p.paper)]) assert.ok(inkOf(hex).every((v) => v >= 0 && v <= 1), hex);
  assert.equal(leads().split('\n').length, 6); assert.ok(!/ORANGE/.test(leads(['orange'])));
});

test('a small page is drawn bigger than it is shown, and a big one as it is', () => {
  assert.equal(finely(640, 400), 2); assert.equal(finely(1920, 1080), 1440 / 1080); assert.equal(finely(3840, 2160), 1); assert.equal(finely(0, 0), 2);
});
