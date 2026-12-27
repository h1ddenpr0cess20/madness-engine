# Midnight Rides

Two short films about a machine and whoever is on it, drawn, cut and scored by the engine.

- **Night rider** — a rider in a black leather jacket and helmet, on a black motorcycle, on a black page. A street lamp passes over on every other
  beat. The only color is the red of the tail lamp, until the drop.
- **Winter hauler** — somebody with a long white beard has a trailer full of presents and a white-out to get it through.

```bash
npm install
```

```bash
npm run dev
```

## Playing

- **Space** or the round button starts and stops it. Each film is about 50 seconds, and then goes round again.
- **Effects** is Clean (no jolts or bursts), Lines, or Fried (the colors slide apart on every hit, and the picture tears on the big ones). It starts
  on Clean if your system asks for less motion.
- `?film=hauler` opens the winter one.

**Stream mode** (or opening the page at `#live`) shows only the film, for as long as it is left on. If the sound or the graphics die, the page
starts itself again. **Escape** leaves it. In OBS, add the built page as a Browser source with `#live` on the end.

It needs a browser with WebGL 2.

## How it is made

| File | What it does |
| --- | --- |
| `src/night.js`, `winter.js` | One film each: its score, its scenes, its light, and how its engine sounds |
| `src/rider.js`, `hauler.js` | Who is in it, made from the hero, the motorcycle and the semi, and posed from the time alone |
| `src/worn.js` | The helmet, the hat and the beard |
| `src/score.js` | The one list of events that the picture and the sound both read |
| `src/montage.js`, `page.js` | Which views are on the page, and where; repeats, mirrors and wheels |
| `src/glow.js` | What is drawn by hand: lamps, the red ribbon, snow, bursts |
| `src/press.js`, `film.js` | Draws a view with the engine, and a whole picture at any beat |
| `src/band.js` | The night rider's band: plucked strings, an amp with a spring in it, vibes, violins, a fuzz box and a kit |
| `src/sound.js` | The hauler's band, the engines, the laugh, and the clock it is all drawn to |

Everything is a function of time: `film.seek(t)` in the console of `?still` draws any moment, and `?at=12` opens the page at one.
