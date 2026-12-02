# Input

The input module translates keyboard, pointer, touch, and gamepad activity into movement, view changes, held boost state, and one-shot game actions.

```js
import { createInput } from 'madness-engine/input';

const input = createInput(surface, {
  anchor: () => ({ x: playerScreenX, y: playerScreenY }),
});
```

`surface` is the element that receives pointer and touch input. The `anchor` callback returns the ball's screen position in CSS pixels, using the same viewport coordinate space as pointer events. The pointer push is calculated from the distance and direction between the pointer and this anchor.

## Reading input

Call the methods from the game's update loop:

| Method | Returns |
|---|---|
| `stick()` | `{ x, y }` movement input, clamped to a unit-length vector. |
| `view(dt)` | `{ turn, tilt, zoom }` changes accumulated since the previous call. Angles are in radians; zoom is a multiplicative factor. |
| `take()` | Array of one-shot action names received since the previous call. |
| `boost()` | Whether the configured boost input is currently held. |
| `rev()` | Alias for `boost()`, retained for the rolling games. |
| `press(name)` | Adds a one-shot action from a game-specific button or other source. |
| `setBoost(held)` | Sets an on-screen boost button's held state. |
| `setRev(held)` | Alias for `setBoost(held)`. |
| `pointing` | Whether the pointer is currently controlling movement. |
| `held(name)` | Whether one of the game's held buttons (`holds`, `padHolds`) is down. |
| `pad` | The controller being played with, as of the last `stick()`, or `null`: `{ family, left, right, held(button), value(button), label(button) }`. |
| `usePad(index)` | Reads only the controller with that `Gamepad.index` (one player to each controller); `null` returns to the one touched last. |
| `rumble(options)` | Shakes that controller where the browser allows: `{ strong, weak, duration }`. |

The module does not move the camera or player automatically. Apply the returned values to the game's movement and view systems.

## Default controls

- Arrow keys or WASD control movement.
- Hold the left mouse button or touch the surface to push toward the pointer.
- The right or middle mouse button can drag to turn and tilt the view.
- The mouse wheel zooms.
- Two-finger touch gestures zoom, rotate, and tilt.
- A gamepad's left stick or D-pad controls movement. Its right stick controls the view, and the bumpers zoom. See [Controller rules](#controller-rules).

The view can also be changed with Q/E, plus/minus, and C to reset. Default one-shot actions include start, back, pause, mute, and home. Space starts by default; it acts as boost only when a game configures boost.

## Game-specific actions and boost

`createInput` accepts these optional settings:

- `presses`: maps keyboard `KeyboardEvent.code` values to action names. A value may be a string or an array of strings.
- `padPresses`: a function that maps gamepad button state to named actions. It receives `b(index)`, `sx`, `sy` (the raw left stick), and the pad as read through the controller rules. `b` counts a trigger as pressed past `TRIGGER`.
- `holds` and `padHolds`: buttons that are held rather than pressed, such as a guard or a sprint. `holds` maps key codes to names; `padHolds(b, pad)` returns `{ name: boolean }`. Read them with `held(name)`.
- `dpad`: `false` stops the D-pad from moving the stick, so the game can use it for its own buttons.
- `padZoom`: `{ in, out }`, lists of button indexes that zoom the view (the bumpers by default). Pass `{}` for none.
- `boost`: `{ pad, element }`, where `pad` is an array of gamepad button indexes and `element` is the ID of an on-screen held button.

For an on-screen button built by the game, call `setBoost(true)` on pointer-down and `setBoost(false)` on pointer-up, pointer-cancel, and pointer-leave.

The input module attaches event listeners to the surface and the window. Treat it as part of the game view's lifetime; create it when the view starts and do not keep creating replacements during normal frame updates.

## Controller rules

`madness-engine/gamepad` holds the rules every game follows with a controller unless it says otherwise, so a controller works the same way from one game to the next. `createInput` reads the pad through them.

Buttons are named by their place on the pad, from the browser's standard mapping, so one name is the same button on any controller:

| Name | Index | Xbox | PlayStation | Nintendo |
|---|---:|---|---|---|
| `south` | 0 | A | ✕ | B |
| `east` | 1 | B | ○ | A |
| `west` | 2 | X | □ | Y |
| `north` | 3 | Y | △ | X |
| `lb`, `rb` | 4, 5 | LB, RB | L1, R1 | L, R |
| `lt`, `rt` | 6, 7 | LT, RT | L2, R2 | ZL, ZR |
| `back`, `start` | 8, 9 | View, Menu | Share, Options | −, + |
| `ls`, `rs` | 10, 11 | stick pressed | L3, R3 | stick pressed |
| `up`, `down`, `left`, `right` | 12–15 | D-pad | D-pad | D-pad |

The default rules:

| Control | Action |
|---|---|
| Left stick, D-pad | Move |
| Right stick | Turn and tilt the view |
| Right stick pressed | Reset the view (`home`) |
| `lb` / `rb` | Zoom out / in |
| `south` | Start or confirm (`start`) |
| `east` | Back out (`back`) |
| `start` | Pause (`pause`) |

- Sticks have a round dead zone (`DEAD_ZONE`, 16% of the throw), scaled so the push rises from nothing at its edge and reaches full just before the rim.
- Triggers are read by how far in they are (`value`) and count as pressed past `TRIGGER` (35%).
- With more than one controller connected, the one touched last is the one played with (`activePad`).
- `padFamily(id)` tells an Xbox, PlayStation or Nintendo pad from the browser's id for it; `padLabel(name, family)` and `PAD_LABELS` give what each button is called on it, for prompts on screen.
- `rumble(pad, { strong, weak, duration })` uses the pad's dual-rumble motors where the browser offers them.

```js
import { PAD } from 'madness-engine/gamepad';
import { createInput } from 'madness-engine/input';

const input = createInput(surface, {
  anchor,
  presses: { KeyJ: 'light', KeyK: 'heavy' },
  padPresses: (b) => ({ light: b(PAD.west), heavy: b(PAD.north), pause: b(PAD.start) }),
  holds: { ShiftLeft: 'guard' },
  padHolds: (b) => ({ guard: b(PAD.rb) || b(PAD.rt) }),
  dpad: false,
  padZoom: { in: [PAD.up], out: [PAD.down] },
});

const move = input.stick();          // read the pad once a frame first
if (input.held('guard')) { /* ... */ }
hint.textContent = `${input.pad?.label('west') ?? 'J'} to strike`;
```
