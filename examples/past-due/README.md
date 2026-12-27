# Past Due

Ram Stealin' Sam owes $41 billion, and he is not going to pay. The creditors have come for it: hundreds of them in red suits, each with a coin for a head
and a letter in his hand. He has a wall of memory sticks, razor wire, a gun with six barrels of RAM, and his fists. Every blow costs him extra.

It is a siege with no end, played live and drawn as a banknote is engraved: green ink for what is his, red for what he owes. They come in waves, and when
one has been thrown back another is made up, with other blows, other views, another key and more of them. You fight it with him.

```bash
npm install
```

```bash
npm run dev
```

- **Fight**: the buttons under the picture, or the keys on them. **G** the gun, **J** **C** **H** **U** fists, **R** **S** boots, **B** the bat, and **D** drops him on the lot of them, which ends the wave. What you
  press lands on the next half beat and is cut to as it lands; pressed quickly, blows queue up into a combo. Leave him be and he fights on his own.
- **The picture**: a click or a tap starts it. After that he shoots to the side you pressed. **Space** starts and stops it.
- **Defenses**: eight ways of holding the place, each with its own tempo. **Write his orders** opens a grid of two bars in half beats: press or drag to put a blow on a step, and press it again to rub it out. He goes
  round your two bars from the next bar on. Save keeps it in this browser.
- **Music** is a caper, a standoff, surf, acid, drums only, none, or a song of your own, whose beat is found for you (tap along if it is not). It never leaves the page.
- **Tempo**, **Volume**, **Camera** (the montage, or one angle held through the fights) and **Picture**: Clean, Lines, or Fried. It is Clean if your system asks for less motion.
- **Stream mode** (or `#live` in the address) is him and them and nothing else, for as long as it is left on. It goes from one defense to another and picks itself up if the sound or the graphics die. Escape leaves it.

It needs a browser with WebGL 2.

## How it is made

| File | What it does |
| --- | --- |
| `src/score.js` | The one list of scenes and everything that lands, made up from a seed as it goes, with what he is told to do put in; and what he owes at any moment |
| `src/defenses.js` | What he can do, the eight defenses, and how orders are written down |
| `src/scenes.js` | The director: who does what in each scene, which views are on the page, and where |
| `src/cast.js`, `limbs.js` | Sam's drills, his compound, the gun, and everybody else put where a scene wants them |
| `src/creditors.js` | The engine's human in a suit, with a coin for a head, baked into a few poses |
| `src/marks.js` | The lathe-work that comes off whatever is struck, the stamp, the number, and the note itself |
| `src/look.js` | Which ink each thing is cut in. The engraving is the engine's own: `madness-engine/engrave` |
| `src/film.js` | Puts a moment together from the score and the beat alone |
| `src/music.js`, `sound.js` | The styles, a bar at a time, and a noise for everything that lands, made from nothing |
| `src/track.js` | Finds the beat of your own song |
| `src/player.js` | Plays it a moment ahead, takes your blows, and keeps the clock everything is drawn to |
| `src/ui.js`, `main.js` | The controls, the grid and stream mode |

## Making a video of it

`film.seek(t)` draws any moment from the clock alone. With the page being served, and Playwright with Chromium and ffmpeg installed:

```bash
node scripts/training-montage/film.mjs sheet "http://localhost:5173/?for=60" sheet.png
```

```bash
node scripts/training-montage/film.mjs video "http://localhost:5173/?cut=reel" reel.mp4 --size 1080x1920 --fps 30
```

`?cut=reel` is a short one for a phone held upright. Without it, `?seed=7` picks another siege, `?for=30` how many seconds of it, `?defense=2` which defense, `?music=surf` the music, `?camera=low` the camera and
`?picture=fried` how much is done to it.
