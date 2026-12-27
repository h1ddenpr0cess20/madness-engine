import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';

// The example asks for `madness-engine` as an installed package. Here it is this one, whether or not the example has been installed.
register('./helpers/engine-by-name.js', import.meta.url);
const { arrange, BARS, FORM, makeLine, readLine, ROUND } = await import('../examples/pencil-band/src/arrange.js');
const { direct } = await import('../examples/pencil-band/src/scenes.js');
const { worldAt } = await import('../examples/pencil-band/src/worlds.js');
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

test('no song is shown as another is, or as it was the time before', () => {
  const films = SONGS.map((song) => { const arr = arrange(song), reel = direct(arr).to(3 * BARS); return { song, arr, reel, laps: [0, 1, 2].map((l) => reel.filter((r) => r.from >= l * BARS && r.from < (l + 1) * BARS).map((r) => r.name)) }; });
  for (const { song, arr, reel, laps } of films) {
    assert.ok(new Set(laps[0]).size >= laps[0].length - 1, `${song.name} shows a scene twice in a round: ${laps[0].join(' ')}`); assert.ok(new Set(laps.flat()).size >= 34, song.name);
    assert.ok(laps[0].filter((n, i) => n === laps[1][i]).length <= 3, `${song.name} goes round the same`); reel.forEach((r, i) => assert.ok(i < 5 || !reel.slice(i - 5, i).some((q) => q.name === r.name), `${song.name}: ${r.name} again too soon`));
    const worlds = (l) => Array.from({ length: BARS }, (_, b) => worldAt(arr, (l * BARS + b) * 4)); assert.ok(new Set([...worlds(0), ...worlds(1)]).size >= 7, song.name); assert.notDeepEqual(worlds(0), worlds(1));
  }
  for (const a of films) for (const b of films) if (a !== b) assert.ok(a.laps[0].filter((n, i) => n === b.laps[0][i]).length <= 5, `${a.song.name} and ${b.song.name}`);
});

test('every scene can be shown at every beat, on a wide page or a tall one, the same each time', () => {
  for (const song of [SONGS[0], OWN[3]]) { const arr = arrange(song), film = direct(arr), again = direct(arr); again.plan(3 * ROUND); for (let beat = 0; beat < 3 * ROUND; beat += 0.5) for (const tall of [false, true]) { const plan = film.plan(beat, { tall }); assert.ok(plan.views.length, plan.name); for (const v of plan.views) assert.ok([...v.at, ...v.look, v.x, v.y, v.k, v.fov].every(Number.isFinite), `${plan.name} at ${beat}`); assert.deepEqual(plan, again.plan(beat, { tall })); } }
});
