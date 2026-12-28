# Full Tilt

Angst has a motorcycle, a greatsword, and one enemy. They wait at either end of nothing. They look at each other. Then they go. He is
drawn as the engine draws him (`drawing: 'manga'`): black, white and screentone, on a page with nothing else on it, or on a black one if he is
the other man. It is played and drawn live, and it has no end. Something always gets cut off, and they always turn round.

```bash
npm install
```

```bash
npm run dev
```

## Playing

- **Space** or the play button starts and stops it. **Another tilt** (or the right arrow) gives up on this one for another, cut another way.
- **Picture** is Clean, Inked, or Fried.

**Stream mode** (or opening the page at `#live`) shows only the two of them, and goes from tilt to tilt for as long as it is left on. If the
sound or the graphics die, the page starts itself again. **Escape** leaves it. In OBS, add the built page as a Browser source with `#live` on the end.

It needs a browser with WebGL 2.

## How it is made

| File | What it does |
| --- | --- |
| `src/score.js` | The one list of scenes and of everything heard in them, from a seed |
| `src/scenes.js` | The director: which views are on the page, where, and on what color of paper |
| `src/tilt.js` | Where the two of them are, so many seconds from the moment the blades meet |
| `src/holds.js` | The sword: what it measures, and every way it is held |
| `src/riders.js` | One man, one machine and one sword, posed; and what the wind does to his hair and a ribbon |
| `src/marks.js`, `letters.js` | What the pen adds: speed lines, sparks, smoke, the spiral in a wheel, and the noises, written |
| `src/film.js`, `stage.js` | Draws any moment from the beat alone, and cuts the page in two |
| `src/sound.js`, `player.js` | The drums, the guitars, two V-twins and a crow, and the clock it is all drawn to |

## Making a film

`film.seek(t)` draws any moment from the clock alone. With the page being served, and Playwright with Chromium and ffmpeg installed:

```bash
node scripts/training-montage/film.mjs sheet http://localhost:5173/ sheet.png
```

```bash
node scripts/training-montage/film.mjs video http://localhost:5173/ full-tilt.mp4 --fps 30
```

That is the tilt directed by hand, 56 seconds of it. For another, add `?seed=7&for=60` to the address, and `&picture=fried` for how it is drawn.
There is a shorter cut for a phone held upright, 37 seconds:

```bash
node scripts/training-montage/film.mjs video "http://localhost:5173/?cut=reel" reel.mp4 --size 1080x1920 --fps 30
```
