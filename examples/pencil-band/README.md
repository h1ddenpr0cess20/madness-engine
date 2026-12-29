# Pencil Band

A five-piece manga band in colored pencil, playing its own songs under stage lights. Every note you hear is one that somebody's fingers, foot, stick or
mouth makes, at the string, fret or drum it comes from.

```bash
npm install
```

```bash
npm run dev
```

## Playing

- **Space** or the round button starts and stops them. The five tracks are Royal Road (rock), Soft Lead (city pop), Eraser Burn (punk), Graphite Heart
  (a ballad) and 2B (funk).
- **Write a song**: a name, feel, key and tempo, the chords of the verse and the chorus, and the beat. The tune, the words' sounds and the solo are made up to
  fit; **New tune** makes up others. Your songs join the track list and are kept in the browser.
- **Dress the band**: clothes, hair, colors and guitars for each of them, or **Surprise me**.
- **Camera** follows the montage, the whole band, or one player. **Effects** is Clean, Lines or Fried; it starts on Clean if your system asks for less
  motion.

**Stream mode** (or opening the page at `#live`) shows only the picture, and goes on to the next track after two rounds of each. If the sound or the graphics
die, it starts again. **Escape** leaves it. In OBS, add the built page as a Browser source with `#live` on the end.

It needs a browser with WebGL 2.

## How it is made

- `src/songs.js` is the songs as they are written: chords, words, and tunes as `NOTE:beats`. `src/theory.js` finds the chords and notes on the strings.
- `src/arrange.js` turns a song into five parts and one list of events. The engine's `createPart`, `createTune` and `createGroove` move the hands and
  mouth from it, and everything else reads the same list.
- The engine's `audio/synth` works out the instruments sample by sample, with no recordings: strings, drum skins, bronze, a singer's throat, speaker boxes and rooms.
- The engine's `audio/band` plugs them in and mixes them: amps, two takes of the rhythm guitar, a kit in a room, and the singer a line at a time.
- `src/band.js` is the five of them. `src/lights.js`, `src/waves.js` and `src/pencils.js` are the beams, the sound drawn as waves, and the pencil strokes both are
  made of.
- `src/worlds.js` is the twelve places they play in: a stage, a sunset, the moon, a page of speed lines. Each song goes through its own.
- `src/scenes.js` is the montage. No song has a fixed run of shots: its director casts each part, each time round, from the scenes it has gone longest
  without. The same song always gets the same film. `src/film.js` draws the picture at any beat of any song.

`?still&track=2` leaves the clock alone and gives `window.film`, to seek to a moment or render a video frame by frame.
