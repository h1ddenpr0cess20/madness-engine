# Human World

A test world for the human (`madness-engine/people/human`).

- The town is Gravemoor, from the rpg-test-world game (`src/world/`, with its colliders in `src/collide.js`), shot at night in the engine's horror mood.
- You are the human, with the banana broadsword.
- The crowd is the same man in random colors of skin, eyes, shirt, jeans, shoes, soles and briefs. Each carries one of the engine's other weapons, with the swing that suits it: daggers thrust, greatswords chop with both hands, morningstars smite, and swords slash.
- They wander until they see you, then run at you shouting and swing when in reach.
- Three hits put one down, and he gets up again a few seconds later somewhere else. Twelve put you down.

```sh
npm install
npm run dev
```

Controls:

- WASD or the arrow keys to walk, or hold the mouse to walk toward it. Shift runs.
- Space, J or F to swing. Y to yell.
- Q and E turn the view, the wheel zooms, and C resets the view.

URL options:

- `?you=ink` plays the ink man (`madness-engine/people/ink`) instead of the human, `?you=paint` Paint Guy
  (`madness-engine/people/paint`), `?you=jesus` Open Source Jesus (`madness-engine/people/open-source-jesus`), `?you=accountant` the Accountant (`madness-engine/people/accountant`), `?you=senator` Senator Banhammer (`madness-engine/people/senator`) and `?you=burnout` Senator Burnout (`madness-engine/people/burnout`), on the same controls and moves.
- `?mobs=20` sets how many there are (default 14).
- `?detail=1` builds the crowd at full detail, as you are. By default the crowd is 0.7: the baked body without smoothing, which costs half as much to pose and looks the same at the town's scale.

Posing is the expensive part, because the skin is moved on the CPU. Only the people in the picture are posed: the three nearest every frame, then as many more as fit in about 6 ms, those that have waited longest (and are nearest) first, so the frame rate holds however many there are. Everyone is moved and turned every frame, and a change of clip (idle, walk, run, a swing, a hit) is crossfaded rather than snapped to.
