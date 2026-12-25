# Showdown

A minute of the long war between Captain Claude and Ram Stealin' Sam, played by the engine: a city losing its memory, a
heist, a chase down the avenue, a gun made of stolen RAM, a fall, and a meeting of fists over the rooftops. A parody.

```bash
npm install
```

```bash
npm run dev
```

`?from=24.5` starts at the chase, and `?at=52.2` holds one moment.

- `src/script.js`: the shots, the lines, and what hits when.
- `src/film.js`: who and what is where, and the camera, worked out from the clock alone, so any frame can be drawn by itself.
- `src/set.js`: the city and the Memory Reserve. `src/effects.js`: trails, sparks, rings, beams.
- `src/passes.js`: the light alone, and the motion and distance, for the finishing.

## Making the film

[`scripts/showdown`](../../scripts/showdown/) renders it a frame at a time, finishes it in Blender's compositor (shock waves,
motion blur, depth of field, bloom, anamorphic streaks, sun beams, lens, grade, grain, lettering) and makes its music and
sound from nothing. It needs Playwright with Chromium, `pip install bpy==5.3.1 pillow numpy`, ffmpeg and a comic typeface
(the film uses [Bangers](https://fonts.google.com/specimen/Bangers)). `make.sh` runs all four steps:

```bash
scripts/showdown/make.sh work/showdown Bangers.ttf
```
