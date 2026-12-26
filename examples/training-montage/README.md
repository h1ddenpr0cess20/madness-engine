# Training Montage

Captain Claude trains from midnight to sunrise, printed like a fight poster in cream, clay and black. It is played and cut live, and it
has no end: when the sun is up another night is made up, with other drills, other combos, other views and another key.

```bash
npm install
```

```bash
npm run dev
```

## Playing

- **Space** or the round button starts and stops him. The arrows go through the workouts; a new one comes in at the next bar.
- **Write a combo** opens the grid: two bars, in half beats, one blow to a step. Press or drag to write, and press the same again to rub out. He throws it on the beat, and the camera cuts on it. With nothing on the grid he makes up his own.
- **Save** keeps a workout, with its tempo, in your browser.
- **Camera** holds one angle in place of the montage. **Ink** is Clean (nothing drawn over him), Lines, or Fried (out of register).
- **Music** is Boom bap, Trap, Techno, Eighties, Drums only, or none, so that only the blows are heard. **Your own song** (or a sound file dropped on the page) finds the song's beat, and he trains to it. The file stays in the page, and is asked for again after a reload. If he is off the beat, press **Tap the beat** in time with it, four times or more. It suits songs that keep one tempo.

**Stream mode** (or opening the page at `#live`) shows only him, and goes from workout to workout for as long as it is left on. If the sound
or the graphics die, the page starts itself again. **Escape** leaves it. In OBS, add the built page as a Browser source with `#live` on the end.

It needs a browser with WebGL 2.

## How it is made

| File | What it does |
| --- | --- |
| `src/workouts.js` | The blows, the combos he makes up, the workouts |
| `src/score.js` | The one list of scenes and of everything that lands, night after night, from a seed |
| `src/captain.js`, `limbs.js` | Captain Claude, the bag, the rope and his drills; each blow is placed so that it touches the bag on its beat |
| `src/scenes.js` | The director: which views are on the page, and where |
| `madness-engine/print` | Draws him as a screen print, in plates a hair out of register, with a key line |
| `src/marks.js` | Bursts, sweeps, sweat, and the sun behind him |
| `src/music.js` | The styles of music |
| `src/sound.js`, `player.js` | The kit they are played on, the blows, and the clock it is all drawn to |
| `src/track.js` | Where the beat is in a song of your own |
| `src/ui.js`, `main.js` | The controls, stream mode and the frame loop |

## Making a film

`film.seek(t)` draws any moment from the clock alone. With the page being served, and Playwright with Chromium and ffmpeg installed:

```bash
node scripts/training-montage/film.mjs sheet http://localhost:5173/ sheet.png
```

```bash
node scripts/training-montage/film.mjs video http://localhost:5173/ montage.mp4 --size 1080x1920
```

That is a night directed by hand. `?music=trap` changes what it is to. For another night, add `?seed=7&for=60` to the address, and `&workout=2` for one of the other workouts.
