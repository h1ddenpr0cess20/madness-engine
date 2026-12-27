# Past Due

Ram Stealin' Sam owes $41 billion, and he is not going to pay. The creditors have come for it: hundreds of them in red suits, each with a coin for a head
and a letter in his hand. He has a wall of memory sticks, razor wire, a gun with six barrels of RAM, and his fists. Every blow costs him extra.

It is a one-minute film with an end, drawn live in the browser as a banknote is engraved: green ink for what is his, red for what he owes.

```bash
npm install
```

```bash
npm run dev
```

- **Space**, the button or a click on the picture plays and pauses it. It plays once. At the end the button plays it again.
- **Picture** is Clean (no marks, and the page is never shaken), Lines, or Fried (more of both). It is Clean if your system asks for less motion.

It needs a browser with WebGL 2.

## How it is made

| File | What it does |
| --- | --- |
| `src/score.js` | The one list of scenes, cuts and everything that lands, and what he owes at any moment |
| `src/scenes.js` | The director: who does what in each scene, which views are on the page, and where |
| `src/cast.js`, `limbs.js` | Sam's drills, his compound, the gun, and everybody else put where a scene wants them |
| `src/creditors.js` | The engine's human in a suit, with a coin for a head, baked into a few poses |
| `src/marks.js` | The lathe-work that comes off whatever is struck, the stamp, the number, and the note itself |
| `src/look.js` | Which ink each thing is cut in. The engraving is the engine's own: `madness-engine/engrave` |
| `src/film.js` | Puts a moment together from the beat alone |
| `src/sound.js` | The music and the blows, made from nothing |

## Making a film

`film.seek(t)` draws any moment from the clock alone. With the page being served, and Playwright with Chromium and ffmpeg installed:

```bash
node scripts/training-montage/film.mjs sheet http://localhost:5173/ sheet.png
```

```bash
node scripts/training-montage/film.mjs video http://localhost:5173/ past-due.mp4 --fps 30
```

`--size 1080x1920` makes it for a phone held upright.
