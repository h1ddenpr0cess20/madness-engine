# Rock Show

Rock, in granite, alone in the dark under the light show of the Rock'n'roller games, to the games' own songs. There is no floor, no set
and only ever one of him: nothing is seen but what a lamp falls on, and the haze its light hangs in.

```bash
npm install
```

```bash
npm run dev
```

## Playing

- **Space** or the round button starts and stops the band. The arrows go through the thirty venues of the three games, each with its own song, tempo and gels.
- **Lights** is Clean (steady lamps, thin haze, no strobe), Show, or Fried. A browser that asks for less motion gets Clean.
- **Granite** keeps him in one stone; otherwise he is cut from what the venue has.

A song is 52 bars. No scene comes twice in it, no angle is used twice, and when it is over the show moves on to the next venue.

**Stream mode** (or opening the page at `#live`) shows only him, for as long as it is left on, and starts itself again if the sound or the
graphics die. **Escape** leaves it. In OBS, add the built page as a Browser source with `#live` on the end. It needs a browser with WebGL 2.

## How it is made

| File | What it does |
| --- | --- |
| `src/venues.js` | The venues, from `madness-engine/moods`, and which band plays each |
| `src/listen.js` | Has the band play to an audio context that only takes notes, so that the picture has the song's own drums |
| `src/score.js` | How Rock moves to it: a notch to a beat, and down on the crashes |
| `src/rig.js` | The lamps: colors, chases, moving heads and strobe from `madness-engine/scenery/lightshow.rocknroller`, hung round the camera |
| `src/lamp.js` | Draws the stone (`madness-engine/heroes/rock-granite`) and the light in the haze, with his shadow in it |
| `src/scenes.js` | The director: a scene for every part of the song |
| `src/film.js` | A moment of it, from the beat alone; the film made by hand is here too |
| `src/sound.js`, `main.js` | The band, live or to a file; the controls, stream mode and the frame loop |

## Making a film

`film.seek(t)` draws any moment from the clock alone. With the page being served, and Playwright with Chromium and ffmpeg installed:

```bash
node scripts/training-montage/film.mjs sheet http://localhost:5173/ sheet.png
```

```bash
node scripts/training-montage/film.mjs video http://localhost:5173/ rock-show.mp4
```

That is the film made by hand: the Stadium's song, under the lights of a venue to a scene. For a venue's own song from the top, add
`?venue=tokyo&for=60` to the address.
