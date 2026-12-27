# The Memory Job

Captain Claude vs. Ram Stealin' Sam over a stick of memory, cut out of four sheets of paper: clay for the Captain, mint for Sam, black and
bone for everything else. The fight is made up, drawn and scored live, and it has no end: when somebody has won, another round begins, with
other blows, other angles, other tricks and another tune, and it may be the other one who wins it.

```bash
npm install
```

```bash
npm run dev
```

## Playing

- **Space**, the button, or a click on the picture starts and stops them. The arrows go through the fights; a new one comes in at the next bar.
- **Write a fight** opens the grid: two bars, in half beats, one blow to a step. Choose whose blows you are writing, then press or drag; press the same again to rub out. They throw it on the beat, and the camera cuts on it. With nothing on the grid they make it up.
- **Save** keeps a fight, with its tempo, in your browser.
- **Camera** holds one angle in the scenes between the tricks. **Paper** is how much of it flies: Clean, Torn or Wild.
- **Music** is Surf, Spy jazz, Western, Funk, Garage stomp, Breaks, Drums only, or none, so that only the blows are heard. **Your own song** (or a sound file dropped on the page) finds the song's beat, and they fight to it. The file stays in the page. If they are off the beat, press **Tap the beat** in time with it, four times or more.

**Stream mode** (or opening the page at `#live`) shows only the two of them, and goes from fight to fight for as long as it is left on. If the
sound or the graphics die, the page starts itself again. **Escape** leaves it.

It needs a browser with WebGL 2. Where reduced motion is asked for, the page does not shake and nothing flies.

## The rules it is made by

- **Never the same twice.** Blows, angles, marks, scenes and tricks are dealt from shuffled bags, and a trick comes back with the two of them changed over, or turned about. The tests go through hours of it.
- **Four colors, laid flat.** No outlines, dots or shading. Where black lies on black, a sliver of the page is left between.
- **The page belongs to whoever landed the last blow**, and turns their color.
- **One list.** The picture, the cuts, the band and the blows all read the score, in beats. A blow is placed so that it touches on its beat.
- **Any moment is a function of the seed and the beat**, so it can be photographed and rendered.

## How it is made

| File | What it does |
| --- | --- |
| `src/fights.js` | The blows, the fights to choose from, and how one is written down |
| `src/score.js` | The one list of scenes and of everything that lands, round after round, from a seed |
| `src/cast.js`, `limbs.js` | The two of them, and 230 sticks of memory |
| `src/chain.js`, `fight.js` | A run of blows, each from where the last one left them; what becomes of whoever is hit |
| `src/scenes.js` | The director: the scenes that are made up, and the angles |
| `src/tricks.js` | The scenes built by hand |
| `src/cut.js`, `marks.js` | The cut paper: a finish for `madness-engine/print`, and what is torn out of the page when something lands |
| `src/film.js` | Draws a beat |
| `src/band.js`, `recorder.js` | The instruments, made from nothing, each note once, in a thread of their own |
| `src/tune.js` | The composer: a bar at a time, to whatever is on the page |
| `src/perform.js`, `sound.js`, `player.js` | The desk it is played on, and the clock it is all drawn to |
| `src/track.js` | Where the beat is in a song of your own |
| `src/ui.js`, `main.js` | The controls, stream mode and the frame loop |

## Pictures of it

`?still` leaves the clock alone, `?seed=7` is another fight, `?fight=2` another of the list, `?music=spy` other music, `?from=232` the beat to begin at, `?for=30` for how many seconds, and
`film.seek(t)` draws any moment. From the engine's folder, with the page being served, and Playwright with Chromium and ffmpeg installed:

```bash
node scripts/training-montage/film.mjs sheet "http://localhost:5173/?still&seed=7" sheet.png
```

```bash
node scripts/training-montage/film.mjs video "http://localhost:5173/?still&fight=8&seed=121&from=232&for=32.88" reel.mp4 --size 1080x1920 --jobs 4
```
