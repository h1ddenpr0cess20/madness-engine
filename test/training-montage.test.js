import assert from 'node:assert/strict';
import test from 'node:test';
import { musicOf, STYLES } from '../examples/training-montage/src/music.js';
import { byTaps, findBeat, fold } from '../examples/training-montage/src/track.js';

const RATE = 22050;
/** Half a minute of kick, snare and hats at `bpm`, the first kick at `offset` seconds. */
function song(bpm, offset) {
  const x = new Float32Array(RATE * 30), beat = 60 / bpm; let r = 1; const noise = () => ((r = (r * 48271) % 2147483647) / 2147483647) * 2 - 1;
  const hit = (at, long, of) => { for (let i = 0, from = Math.round((offset + at * beat) * RATE); i < long * RATE && from + i < x.length; i++) x[from + i] += of(i / RATE); };
  for (let b = 0; b < (30 - offset) / beat; b++) {
    if (b % 2) hit(b, 0.15, (t) => 0.5 * noise() * Math.exp(-t * 25)); else hit(b, 0.3, (t) => 0.8 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 12));
    for (const h of [0, 0.5]) hit(b + h, 0.03, (t) => 0.1 * noise() * Math.exp(-t * 90));
  }
  return x;
}
/** How far `a` is from the nearest of beats `beat` apart, one of them at `b`. */
const off = (a, b, beat) => Math.abs(((((a - b) % beat) + 1.5 * beat) % beat) - beat / 2);

test('a song is heard at its own speed, with its beat in its own place', () => {
  for (const [bpm, offset] of [[84, 0.31], [104.6, 0.12], [140, 0.4]]) { const found = findBeat(song(bpm, offset), RATE); assert.ok(Math.abs(found.bpm - bpm) < 0.1, `${found.bpm} is not ${bpm}`); assert.ok(off(found.offset, offset, 60 / bpm) < 0.03, `${found.offset} is not ${offset}`); }
});

test('tapping moves the beat, and changes the speed only when it is really another', () => {
  const taps = (bpm, from) => [0, 1, 2, 3, 4].map((i) => from + (i * 60) / bpm + [0.01, -0.01, 0, 0.012, -0.012][i]), near = byTaps({ bpm: 100 }, taps(101, 0.3));
  assert.equal(near.bpm, 100); assert.ok(off(near.offset, 0.3, 0.6) < 0.03);
  assert.ok(Math.abs(byTaps({ bpm: 100 }, taps(133, 0.3)).bpm - 133) < 3);
});

test('very fast and very slow songs are taken at half and twice the speed', () => { assert.equal(fold(170), 85); assert.equal(fold(60), 120); assert.equal(findBeat(new Float32Array(100), RATE).bpm, 120); });

test('only a name of music that is made here is taken from the address', () => {
  for (const name of ['trap', 'eighties', 'none']) assert.equal(musicOf(name), name);
  for (const name of [null, '', 'own', 'constructor', 'toString', '__proto__']) { assert.equal(musicOf(name), 'boombap'); assert.equal(STYLES.get(name), undefined); }
});
