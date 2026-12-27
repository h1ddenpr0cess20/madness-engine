# Crosshatch

Angst, six colored pencils and a sheet of gray paper. Every stroke goes up and down or side to side, and he makes the weave himself: a stomp drives orange up
the page, a swing drags teal or violet in from its side, and a string that is plucked lets one thread down from the top. They tie him up, he tears loose, and
for a few seconds the whole page is cloth, with him in the gaps.

```bash
npm install
```

```bash
npm run dev
```

## Playing

- **Space** or the square button starts and stops it. **Another page** is another tune, another beat and another run of shots.
- **Wears** is his street clothes. **Picture** is Clean, Threads or Fried; it starts on Clean if your system asks for less motion.

**Stream mode** (or opening the page at `#live`) shows only the picture and changes his clothes every round. If the sound or the graphics die, it starts
again. **Escape** leaves it. In OBS, add the built page as a Browser source with `#live` on the end.

It needs a browser with WebGL 2. The same pencils can draw any model: see `madness-engine/crosshatch`, or **Art style** in the asset viewer's View tab.

## How it is made

- `src/score.js` is the one list of events, forty seconds to a round. `src/sound.js` plays it, with no recordings; `src/moves.js` moves him by it, soles down
  and arms out on the beat; `src/weave.js` works out from it where each thread begins and ends.
- `src/scenes.js` is the shots, and the director who casts them. The same page always gets the same film.
- `src/him.js` draws him as notes and not colors: which way each place faces, and what it is. `src/pencils.js` draws those notes and the threads in one pass, in
  the engine's own strokes. `src/page.js` lays out the copies; `src/film.js` draws the picture at any beat.
- `?still` leaves the clock alone and puts the film in `globalThis.film`, for `scripts/training-montage/film.mjs`. `?at=35` holds a moment.
