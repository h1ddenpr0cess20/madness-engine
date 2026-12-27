import assert from 'node:assert/strict';
import test from 'node:test';
import { ENGRAVED, NOTES, plait, rosette } from '../src/engrave.js';
import { inkOf, KIND } from '../src/print.js';

/** A canvas that only writes down where its lines go. */
const pen = () => { const at = []; return { at, beginPath() {}, stroke() {}, moveTo: (x, y) => at.push([x, y]), lineTo: (x, y) => at.push([x, y]) }; };

test('every page has the same inks, and each is a color the press can take', () => {
  for (const [name, page] of Object.entries(NOTES)) { assert.deepEqual(Object.keys(page), Object.keys(NOTES.note), name); for (const hex of Object.values(page)) assert.ok(inkOf(hex).every((v) => v >= 0 && v <= 1), `${name} ${hex}`); }
});

test('what is cut in the second ink or the bright one is not mistaken for a kind of the press, and fits where it is noted', () => {
  for (const kind of Object.values(ENGRAVED)) { assert.ok(!Object.values(KIND).includes(kind)); assert.ok(kind > 0 && kind < 16); }
});

test('a rosette stays between its two circles, and touches both', () => {
  const g = pen(); rosette(g, (a, r) => [Math.cos(a) * r, Math.sin(a) * r], 3, 5, { n: 9, lines: 4 }); const far = g.at.map((p) => Math.hypot(...p));
  assert.ok(Math.min(...far) >= 3 - 1e-9 && Math.min(...far) < 3.1); assert.ok(Math.max(...far) <= 5 + 1e-9 && Math.max(...far) > 4.9);
});

test('a plait goes from one end to the other, and no wider than it is told', () => {
  const g = pen(); plait(g, [0, 0], [100, 0], 8, { lines: 3 });
  assert.equal(Math.min(...g.at.map((p) => p[0])), 0); assert.ok(Math.abs(Math.max(...g.at.map((p) => p[0])) - 100) < 1e-9); assert.ok(g.at.every((p) => Math.abs(p[1]) <= 8));
});
