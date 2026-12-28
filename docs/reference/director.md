# Filming a scene

`madness-engine/director` decides where the camera goes while people talk in a scene played live. It holds no camera and
draws nothing: it gives positions, and the game moves its own camera there.

```js
import { createDirector, shotAt } from 'madness-engine/director';

const director = createDirector({ clear: (eye, to, kind, subjects) => blockedBy(eye, to) });

director.open();
const kind = director.pick({ index, count, words, on: speaker, to: listener });
const shot = director.cover(kind, { on: speaker, to: listener, all: everybody });

// every frame, `t` seconds after the cut
const { eye, to, fov, focus } = shotAt(shot, t);
stage.renderer.lens = { focus };
```

Somebody is `{ x, z, yaw, eyes, floor }`: where they stand, the way they face (from +z toward +x), and how high their eyes
and feet are. The distances suit people about 1.8 tall.

| Shot | What it shows |
|---|---|
| `tight`, `close`, `single` | One person, nearer or farther. |
| `over` | One person over the shoulder of whoever they talk to. |
| `two` | The two of them from the side. |
| `group`, `wide` | Everybody. |
| `low` | One person from near the floor, for somebody to be afraid of. |
| `crane` | Down from above, onto everybody. |
| `orbit` | Round one person at a steady distance. |

- `open(side)` begins a scene. From its first shot on, the camera stays in one half of it, so two people talking face each
  other from cut to cut. It crosses over only where every angle on that side is blocked.
- `pick(line)` names the shot a line would usually get. Name one yourself wherever the scene wants something else.
- `cover(kind, { on, to, all })` tries several angles and takes the clearest. `clear` says how much of each is blocked, 0
  to 1; `shot.blocked` is what was left over. Where every angle for an `over`, `single` or `low` is mostly blocked, it
  goes in closer instead, and `shot.kind` says to what.
- `shotAt(shot, t)` gives the camera and the distance to focus on.
