# Full Range

Workouts and stretches to follow along with, printed like a sports poster. One man, an empty page, and the muscles at work lit up on him. It is dealt and drawn live and it does not loop: when one session is over, another that has not been seen before begins.

```bash
npm install
```

```bash
npm run dev
```

It needs a browser with WebGL 2.

## Following along

Every move is shown before it starts, with its name, what it works and what to look out for. The number behind him counts repetitions or seconds. The sound is enough by itself: a low note as a repetition starts, a high one as it turns, three beeps before the work and a bell when it is over. **Coach** says it aloud.

- **19 programs** in three groups: for people who sit (a five-minute reset, moves to do in the chair, neck and shoulders, hands and wrists, undoing a day at the desk), strength, and stretching.
- **121 moves**, each with three cues, an easier way and the usual mistake.
- **Equipment**: tick what you have. Nothing is dealt that needs anything else.
- **Leave out** jumping, the floor, or what is hard on the knees or wrists.
- **Routine**: choose your own moves, in your own order.
- **2 to 45 minutes**, three levels, and a pace from slow to fast that changes the motion and the music together.

`#live` in the address is stream mode: no controls, and program after program. `?seed=7&program=undo&minutes=10` is always the same session.

It is not medical advice. If something hurts, stop.

## How it is made

| File | What it does |
| --- | --- |
| `src/moves.js`, `moves-kit.js`, `moves-desk.js`, `stances.js` | The moves, as keyed poses, with what each works and what to say |
| `src/programs.js`, `session.js` | The programs, and dealing a session from a seed so that no two are alike |
| `src/posture.js`, `flesh.js` | Puts him in a pose, hands on what they hold and feet on the floor, and keeps every part of him out of every other |
| `src/cast.js`, `body.js` | Him (`createTrainer`), what he holds (`props/gym`), and where his muscles are |
| `src/director.js`, `camera.js` | Which views are on the page, and where |
| `src/press.js`, `film.js` | The poster: flat inks, the lit muscles, the numbers and the words |
| `src/sound.js`, `steps.js`, `player.js` | The music, the sound of whatever comes down, and the clock it is all drawn to |
| `src/ui.js`, `main.js` | The controls, stream mode and the frame loop |

## Adding a move

Write it in one of the `moves` files and put it in a program. Then, from the root of the repository:

```bash
node scripts/full-range/clip.mjs mymove
```

That tries it at twelve moments and says where anything goes through anything else. The next one works out when his feet, hands and weights land, for the sound:

```bash
node scripts/full-range/steps.mjs
```

And with `npm run dev` going, this one prints the small pictures in the list of moves:

```bash
node scripts/full-range/pictures.mjs http://localhost:5173/
```

The build leaves out what is never seen on him, such as the paint of costumes he does not wear (`vite.config.js`). His face, his skin and every point of him are the engine's own.
