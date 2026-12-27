# The Memory Job

Captain Claude vs. Ram Stealin' Sam: a one-minute fight over a stick of memory, cut out of four sheets of paper — clay for the Captain,
mint for Sam, black and bone for everything else. The picture is drawn live by the engine and the soundtrack is made from nothing in the
page: there is no video and no sound file.

```bash
npm install
```

```bash
npm run dev
```

The controls are the strip at the bottom. **Space**, or a click on the picture, plays and pauses; the **arrows** go a bar back or on, **Home** and **End** to either end;
**M** is the sound, **F** the full screen. Every scrap of paper on the strip is a scene. Where reduced motion is asked for, the page no longer shakes.

It needs a browser with WebGL 2. The heroes are about 30 MB, and the band takes some seconds to tune up.

## The rules it is made by

- **Nothing twice.** Eighteen scenes, no two of them staged alike, and nineteen blows, no two the same (the test holds it to that). The tune is written through, scene by scene, from no loops.
- **Four colors, laid flat.** No outlines, dots or shading. Where black lies on black, a sliver of the page is left between.
- **The page belongs to whoever landed the last blow**, and turns his color.
- **One list.** The picture, the cuts, the band and the blows all read `src/score.js`, in beats, at 150 a minute. A blow is placed so that it touches on its beat.
- **Any moment is a function of its beat**, so the film can be scrubbed, photographed and rendered.

## How it is made

| File | What it does |
| --- | --- |
| `src/score.js` | The scenes, everything that lands, and the cuts |
| `src/cast.js`, `limbs.js` | The two of them and 230 sticks of memory; where one must stand for the other's blow to reach him |
| `src/fight.js` | A blow, from the wind-up to what becomes of whoever it lands on |
| `src/scenes.js` | The director: each scene, its page and its cameras |
| `src/cut.js`, `marks.js` | The cut paper: a finish for `madness-engine/print`, and what is torn out of the page when something lands |
| `src/film.js` | Draws a beat |
| `src/band.js` | The instruments: plucked strings, a drawbar organ, brass, vibes, a kit, a room and a spring |
| `src/tune.js` | The tune, and the sound of everything that lands |
| `src/recorder.js`, `main.js` | Records the band in a thread of its own; the controls and the clock |

## As a video

```bash
node ../../scripts/training-montage/film.mjs video http://localhost:5173/ memory-job.mp4
```

That needs Playwright with Chromium, and ffmpeg. `sheet` in place of `video` makes a page of stills.
