import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';

// The example asks for `madness-engine` as an installed package. Here it is this one, whether or not the example has been installed.
const ENGINE = `export const resolve = (name, about, next) => next(name, /^madness-engine(\\/|$)/.test(name) ? { ...about, parentURL: ${JSON.stringify(import.meta.url)} } : about);`;
register(`data:text/javascript,${encodeURIComponent(ENGINE)}`);
const { arrange, BARS, FORM, makeLine, readLine, ROUND } = await import('../examples/pencil-band/src/arrange.js');
const { chordsIn, songFrom } = await import('../examples/pencil-band/src/panels.js');
const { FEELS, SONGS } = await import('../examples/pencil-band/src/songs.js');
const { BASS, GUITAR } = await import('../examples/pencil-band/src/theory.js');

const OWN = Object.keys(FEELS).flatMap((feel, i) => ['major', 'minor'].map((mode, j) => songFrom({ name: `${feel} ${mode}`, bpm: 90 + 15 * i, key: ['C', 'F#', 'A', 'D#', 'B'][(i + 2 * j) % 5], mode, feel, seed: 11 + i * 7 + j, verse: [0, 1, 4, 5], chorus: [3, 5, 6, 2], beat: i % 2 ? ['h...h...h...h...', '....s..s....s...', 'k.k.....k.k.....'] : null })));

test('a written song fills its bars, every one of them', () => {
  const bars = { ...Object.fromEntries(FORM), hook: 4 };
  for (const song of SONGS) for (const part of ['hook', 'verse', 'build', 'chorus']) for (const [i, bar] of song[part].split('|').map((b) => b.trim()).filter(Boolean).entries()) assert.equal(readLine(bar).beats % 4, 0, `${song.name}, ${part}, bar ${i + 1}`);
  for (const song of SONGS) for (const part of ['hook', 'verse', 'build', 'chorus']) assert.equal(readLine(song[part]).beats, bars[part] * 4, `${song.name}, ${part}`);
});

test('what is heard is what the hands play, on every song there is and any that is made', () => {
  for (const song of [...SONGS, ...OWN]) {
    const arr = arrange(song), heard = (who) => arr.events.filter((e) => e.who === who); assert.equal(arr.chords.length, BARS);
    for (const [who, tuning] of [['lead', GUITAR], ['rhythm', GUITAR], ['bass', BASS]]) {
      const notes = arr.parts[who].notes, sounds = heard(who); assert.equal(sounds.length, notes.length, `${song.name}, ${who}`);
      sounds.forEach((e, i) => {
        assert.equal(e.beat, notes[i].beat); const held = notes[i].frets.flatMap((f, s) => (f === null ? [] : [`${s}:${f}:${tuning[s] + f}`])).sort();
        assert.deepEqual(e.strings.map((s) => `${s.string}:${s.fret}:${s.note}`).sort(), held, `${song.name}, ${who}, beat ${e.beat}`);
      });
    }
    assert.deepEqual(heard('drums').map((e) => [e.beat, e.kind]), arr.groove.hits.map((h) => [h.beat, h.on]));
    assert.deepEqual(heard('voice').map((e) => [e.beat, e.long, e.sound]), arr.tune.notes.map((n) => [n.beat, n.long, n.sound]));
    for (const e of heard('voice')) assert.ok(e.note >= 55 && e.note <= 84, `${song.name}: ${e.note} is no note to sing`);
  }
});

test('a song goes round, and says where it is', () => {
  const arr = arrange(SONGS[0]), once = arr.between(0, ROUND); assert.equal(once.length, arr.events.length); assert.equal(arr.between(ROUND, 2 * ROUND).length, once.length);
  assert.equal(arr.between(ROUND - 2, ROUND + 2).length, arr.between(ROUND - 2, ROUND).length + arr.between(0, 2).length);
  assert.deepEqual([arr.where(0).part, arr.where(16).part, arr.where(64).part, arr.where(ROUND + 1).lap], ['intro', 'verse', 'chorus', 1]);
});

test('a tune nobody wrote is the same each time, another from another seed, and keeps to its key', () => {
  const how = { root: 9, mode: 'minor', seed: 4 }, chords = ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'], a = makeLine(chords, how), minor = [0, 2, 3, 5, 7, 8, 10].map((s) => (9 + s) % 12);
  assert.deepEqual(a, makeLine(chords, how)); assert.notDeepEqual(a, makeLine(chords, { ...how, seed: 5 })); for (const n of a) assert.ok(minor.includes(n.note % 12)); assert.equal(chordsIn('A', 'minor', 'rock')[0], 'Am');
});
