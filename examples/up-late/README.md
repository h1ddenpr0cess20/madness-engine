# Up Late

It is 3:07 in the morning in 2005, and Angst is still up. He smokes, goes through the channels, types a message and deletes it, looks in
the fridge again, and throws a ball at the ceiling. There is no room around him, only smoke, and the only color is from what is lit: the
television, the monitor, the fridge, the end of his cigarette. It is played and cut live, to a slow, worn drum loop, and it has no end.

```bash
npm install
```

```bash
npm run dev
```

## Playing

- **Space** or the play button starts and stops it. **Another night** (or the right arrow) gives up on this one for another, in another order.
- **Tape** is what is playing: *Couch Dent*, *Away Message*, *Leftovers* or *Channel 47*. *Whatever is on* leaves it to the night, and *Just the room* is no music, only him.
- **Picture** is Clean, Smoky, or Fried (a tape that has been recorded over too often).

**Stream mode** (or opening the page at `#live`) shows only him, and goes from night to night for as long as it is left on. If the sound or
the graphics die, the page starts itself again. **Escape** leaves it. In OBS, add the built page as a Browser source with `#live` on the end.

It needs a browser with WebGL 2.

## How it is made

| File | What it does |
| --- | --- |
| `src/score.js` | The one list of scenes and of everything that happens in them, from a seed |
| `src/scenes.js` | The director: which views are on the page, and where |
| `src/him.js`, `limbs.js` | What he does, as poses of his own (`pose({ posed })`) with his feet and hands planted |
| `src/grasp.js` | Closes his fingers on a thing until his skin meets it |
| `src/room.js`, `build.js` | The couch, the television, the desk, the bed and the fridge; the seats give under him |
| `src/screens.js` | What is on television, and on his computer |
| `src/smoke.js` | Smoke, breath and rings, worked out from the time alone |
| `src/look.js` | How it is all drawn: the light of each thing over the engine's noir |
| `src/stage.js`, `film.js` | Draws one view; puts views, haze and tape wear together |
| `src/tapes.js`, `sound.js`, `player.js` | The music, the room's own noises, and the clock it is all drawn to |

## Making a film

`film.seek(t)` draws any moment from the clock alone. With the page being served, and Playwright with Chromium and ffmpeg installed:

```bash
node scripts/training-montage/film.mjs sheet http://localhost:5173/ sheet.png
```

```bash
node scripts/training-montage/film.mjs video http://localhost:5173/ up-late.mp4 --fps 24
```

There is a shorter cut for a phone held upright, 39 seconds, with what matters kept clear of the buttons and captions that apps put over a reel. Its last picture runs into its first:

```bash
node scripts/training-montage/film.mjs video "http://localhost:5173/?cut=reel" reel.mp4 --size 1080x1920 --fps 24
```

The first of them is the night directed by hand. For another, add `?seed=7&for=60` to the address. `&tape=2` and `&picture=fried` change what it is to and how it looks.
