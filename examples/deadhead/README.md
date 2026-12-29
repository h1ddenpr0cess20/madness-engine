# Deadhead

A midnight montage of [X Country California](https://claude.ai/artifact/78QAxmKzj35vCnZhL148EZ): the ink trucking game's rig, driver, town and traffic, one at a time on an empty page, cut to a band. It plays live from a seed, and never comes round again.

Everything is drawn as the game draws it: white paper, black line, solid black (`createInkMan`, `createSemi`). The page is one highway-sign color at a time, and whatever a hit throws off is road paint. On the back of the trailer is the X, which opens without end, a step for every beat.

```sh
npm install
npm run dev
```

- `src/roster.js`: the cast of 29, the colors, and whose turn it is. Everybody has one before anybody has two.
- `src/score.js`: the list of what is played. The sound, the steps, the cuts and the paint all read it.
- `src/scenes.js`: the director: shots, scenes, and their order.
- `src/people.js`, `src/traffic.js`, `src/rig.js`, `src/pen.js`: the cast, ported from the game.
- `src/film.js`, `src/page.js`, `src/energy.js`: the picture at any beat, from the seed and the beat alone.
- `src/sound.js`: the engine's band, the horns, and the clock.

`?still` leaves the clock alone and gives `window.film` for contact sheets; the other parameters are at the top of `src/main.js`. `#live` is stream mode.
