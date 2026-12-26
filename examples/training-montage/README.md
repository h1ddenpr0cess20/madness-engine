# Training Montage

Captain Claude trains from midnight to morning: a minute of film with one hero, one heavy bag and an empty page, printed like a
fight poster in cream, clay and black.

```bash
npm install
```

```bash
npm run dev
```

The strip in the corner pauses it, turns the sound on, and changes how much is done to the ink (`clean`, `lines`, `fried`).
`?at=20.04` holds one moment, and `?stream` plays with no strip. It needs WebGL 2.

- `src/score.js`: the scenes, the page's colors, and everything that lands. The poses, cuts, marks, jolts and sound are all read from here.
- `src/captain.js`: Captain Claude, the bag and the rope, and his drills. Each blow is placed so that it touches the bag on its beat.
- `src/limbs.js`: puts a hand or a foot of an engine skeleton where it is wanted (push-ups, the rope).
- `src/scenes.js`: the director: which views are on the page, and where.
- `src/press.js`: draws engine meshes as a screen print, in plates a hair out of register, with a key line.
- `src/marks.js`: bursts, sweeps, sweat, and the sun behind him. `src/sound.js`: the music and the blows, made from nothing.
- `src/film.js`: `seek(t)` draws any moment from the clock alone.

## Making the film

With the page being served, and Playwright with Chromium and ffmpeg installed:

```bash
node scripts/training-montage/film.mjs sheet http://localhost:5173/ sheet.png
```

```bash
node scripts/training-montage/film.mjs video http://localhost:5173/ montage.mp4
```
