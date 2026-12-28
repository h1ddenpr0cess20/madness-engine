# Day Off

Captain Claude can lift a couch with one hand. He does, to vacuum under it. This is his evening off: a tower of dishes, a page that needs
vacuuming, a wash that is very nearly done, a cape to iron, a planet to dust. He is drawn in the engine's six colored pencils
(`madness-engine/crosshatch`) on plain paper with nothing else on it, to a slow, dusty loop, and it has no end. There are always dishes.

```bash
npm install
```

```bash
npm run dev
```

## Playing

- **Space** or the play button starts and stops it. **Another evening** (or the right arrow) gives up on this one for another, in another order.
- **Tape** is what is playing: *Warm Rinse*, *Gentle Cycle* or *Line Dry*. *Whatever is on* leaves it to the evening, and *Just the house* is no music, only him.
- **Picture** is Clean, Drawn, or Fried (the paper gets ideas of its own).

**Stream mode** (or opening the page at `#live`) shows only him, and goes from evening to evening for as long as it is left on. If the sound
or the graphics die, the page starts itself again. **Escape** leaves it. In OBS, add the built page as a Browser source with `#live` on the end.

It needs a browser with WebGL 2.

## How it is made

| File | What it does |
| --- | --- |
| `src/score.js` | The one list of scenes and of everything heard in them, from a seed |
| `src/scenes.js` | The director: which views are on the page, where, and on what color of paper |
| `src/captain.js`, `limbs.js` | What he does, as poses of his own, with his feet and hands planted on what they touch |
| `src/things.js`, `build.js` | The sink and its tower, the vacuum cleaner, the couch and the cat, the washing machine, the iron, the planet |
| `src/marks.js` | What is drawn over him by the same hand: soap, steam, dust, a glint |
| `src/film.js` | Draws any moment from the beat alone |
| `src/tapes.js`, `sound.js`, `player.js` | The music, the noises of the house, and the clock it is all drawn to |

## Making a film

`film.seek(t)` draws any moment from the clock alone. With the page being served, and Playwright with Chromium and ffmpeg installed:

```bash
node scripts/training-montage/film.mjs sheet http://localhost:5173/ sheet.png
```

```bash
node scripts/training-montage/film.mjs video http://localhost:5173/ day-off.mp4 --fps 24
```

That is the evening directed by hand, 87 seconds of it. For another, add `?seed=7&for=60` to the address. `&tape=2` and `&picture=fried` change
what it is to and how it is drawn. There is a shorter cut for a phone held upright, 39 seconds, with what matters kept clear of the buttons and
captions that apps put over a reel:

```bash
node scripts/training-montage/film.mjs video "http://localhost:5173/?cut=reel" reel.mp4 --size 1080x1920 --fps 24
```
