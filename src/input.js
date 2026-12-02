/**
 * The controls. Rolling is reduced to one stick: which way on the screen to
 * push, as `x` (right) and `y` (up), each -1 to 1.
 *
 * - Keys: arrows or WASD. Two at once for the diagonals the boards run along.
 * - Mouse or touch: hold anywhere, and the ball is pushed toward the
 *   pointer — harder the further it is from the ball.
 * - Gamepad: left stick or d-pad (`dpad: false` keeps the d-pad for the game's own buttons).
 *
 * The view (`view()`) is turned, tilted and zoomed by:
 *
 * - Q and E, to turn; + and −, to zoom; C, back to the start.
 * - The right (or middle) mouse button dragged: across to turn, up and down
 *   to tilt. The wheel zooms.
 * - Two fingers: pinch to zoom, twist to turn, drag up or down to tilt.
 * - Gamepad: right stick to turn and tilt, the bumpers to zoom (`padZoom` moves zooming to
 *   other buttons, or none), the right stick pressed to put it back.
 *
 * The pad follows the engine's controller rules (gamepad.js): buttons named by where they are on
 * the pad, round dead zones, triggers read by how far in they are, and whichever pad was touched
 * last is the one played with.
 *
 * Boost is for the games that have a held button as well (rev, accelerate):
 * Space or Shift, the pad's buttons in `boost.pad` and the on-screen button
 * (the element called `boost.element`, or `setBoost()` for a button the game
 * draws itself). Asked for with `boost()`; `rev()` and `setRev()` are the
 * same thing under the name the Rock 'n' Roller games call it by. Games
 * without `boost` have none of this, and Space is only the start button.
 *
 * Buttons come out as one-shot presses: `start` (Enter, Space, A or a tap),
 * `back` (the pad's east button: B, ○), `pause` (P, Escape, Start), `mute` (M),
 * `home` (C, or the right stick pressed). A game with more buttons than that
 * gives its own `presses` (key code to the press, or a list of them) and
 * `padPresses` (which pad buttons are which), and `press(name)` adds one from
 * somewhere else, such as an on-screen button.
 *
 * Buttons held rather than pressed (a guard, a sprint) are the game's
 * `holds` (key code to the name) and `padHolds` (which pad buttons), asked
 * for with `held(name)`.
 */
import { activePad, PAD, PAD_RULES, padLabel, readPad, rumble as shake } from './gamepad.js';

const KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyQ: 'turnLeft', KeyE: 'turnRight',
  Equal: 'zoomIn', NumpadAdd: 'zoomIn',
  Minus: 'zoomOut', NumpadSubtract: 'zoomOut',
};
/** The keys that hold boost, where a game has it. */
const BOOST_KEYS = { Space: 'boost', ShiftLeft: 'boost', ShiftRight: 'boost' };
export const PRESSES = {
  Enter: 'start', Space: 'start',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute', KeyC: 'home',
};

/**
 * Which gamepad buttons are held, by press name. `b(i)` is whether button
 * `i` is down, and `sx`, `sy` the left stick. A press is made when its
 * button goes down.
 */
export const padPresses = (b) => ({ start: b(PAD.south), back: b(PAD.east), pause: b(PAD.start), home: b(PAD.rs) });

/** How far from the ball, in CSS pixels, the pointer has to be for a full push. */
const REACH = 110;

/** Turning by key or stick, in radians a second; zooming, as a factor a second. */
const TURN_RATE = 1.9;
const ZOOM_RATE = 2.2;

/** Dragging the view: radians per CSS pixel. */
const DRAG_TURN = 0.0085;
const DRAG_TILT = 0.006;

/**
 * `anchor()` is where the ball is on the screen, `{ x, y }` in CSS pixels, or
 * null. `boost`, if the game has a held boost button, is `{ pad, element }`:
 * the gamepad buttons that hold it (by index) and, if the page has one, the
 * id of its on-screen button. `presses` and `padPresses` are the game's own
 * buttons, where it has more than `PRESSES` and `padPresses` above.
 */
export function createInput(surface, {
  anchor, boost = null, presses: keyPresses = PRESSES, padPresses: padMap = padPresses,
  holds: keyHolds = {}, padHolds = null, dpad = true, padZoom = { in: PAD_RULES.zoomIn, out: PAD_RULES.zoomOut },
}) {
  const keys = boost ? { ...KEYS, ...BOOST_KEYS } : KEYS;
  const held = new Set();
  /** The game's own held buttons, by name: those held on the keyboard, and on the pad. */
  const keyHeld = new Set();
  let padHeld = {};
  /** The pad as last read (gamepad.js: readPad), and the one to read: by its index, or null for the one touched last. */
  let padNow = readPad(null);
  let padIndex = null;
  const presses = [];
  /** The finger or button rolling the ball, if any. */
  let pointer = null;
  /** Every pointer down on the view, for drags and two-finger gestures. */
  const touches = new Map();
  /** View changes gathered since last asked. */
  let turn = 0, tilt = 0, zoom = 1;

  addEventListener('keydown', (e) => {
    // A focused button takes its own Enter and Space.
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    if (keys[e.code]) {
      held.add(keys[e.code]);
      e.preventDefault();
    }
    if (keyHolds[e.code]) { keyHeld.add(keyHolds[e.code]); e.preventDefault(); }
    if (keyPresses[e.code] && !e.repeat) {
      presses.push(...[keyPresses[e.code]].flat());
      if (e.code === 'Space') e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => {
    if (keys[e.code]) held.delete(keys[e.code]);
    if (keyHolds[e.code]) keyHeld.delete(keyHolds[e.code]);
  });
  addEventListener('blur', () => { held.clear(); keyHeld.clear(); pointer = null; touches.clear(); });

  /** Two fingers: how far apart, at what angle, and where between them. */
  const pair = () => {
    const [a, b] = [...touches.values()];
    return { span: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x), y: (a.y + b.y) / 2 };
  };
  let gesture = null;

  surface.addEventListener('pointerdown', (e) => {
    surface.setPointerCapture?.(e.pointerId);
    e.preventDefault();
    const look = e.pointerType === 'mouse' && (e.button === 1 || e.button === 2);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, look });
    if (touches.size === 2 && e.pointerType === 'touch') {
      // A second finger: the view is being handled, not the ball.
      pointer = null;
      gesture = pair();
      return;
    }
    if (!look && touches.size === 1) {
      pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
      presses.push('tap');
    }
  });
  surface.addEventListener('pointermove', (e) => {
    const t = touches.get(e.pointerId);
    if (!t) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    t.x = e.clientX; t.y = e.clientY;
    if (t.look) {
      turn -= dx * DRAG_TURN;
      tilt += dy * DRAG_TILT;
    } else if (gesture && touches.size === 2) {
      const now = pair();
      if (now.span > 1 && gesture.span > 1) zoom *= gesture.span / now.span;
      let twist = now.angle - gesture.angle;
      if (twist > Math.PI) twist -= Math.PI * 2;
      if (twist < -Math.PI) twist += Math.PI * 2;
      // The board follows the fingers round.
      turn += twist;
      tilt += (now.y - gesture.y) * DRAG_TILT;
      gesture = now;
    }
    if (pointer && pointer.id === e.pointerId) { pointer.x = e.clientX; pointer.y = e.clientY; }
  });
  const release = (e) => {
    touches.delete(e.pointerId);
    if (touches.size < 2) gesture = null;
    if (pointer && pointer.id === e.pointerId) pointer = null;
  };
  surface.addEventListener('pointerup', release);
  surface.addEventListener('pointercancel', release);
  surface.addEventListener('contextmenu', (e) => e.preventDefault());
  surface.addEventListener('wheel', (e) => {
    e.preventDefault();
    const lines = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    zoom *= Math.exp(e.deltaY * lines * 0.0015);
  }, { passive: false });

  let padWas = {};
  let padLook = { turn: 0, tilt: 0, zoom: 0 };
  // The touch screen's boost button, held.
  let touchBoost = false;
  let padBoost = false;
  const isBoost = () => held.has('boost') || touchBoost || padBoost;
  const setBoost = (on) => { touchBoost = on; };
  const button = boost?.element && typeof document !== 'undefined' ? document.getElementById(boost.element) : null;
  if (button) {
    button.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); touchBoost = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(ev, () => { touchBoost = false; });
  }

  return {
    /** The push this frame. */
    stick() {
      let x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      let y = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);

      if (pointer) {
        const at = anchor();
        if (at) {
          const dx = pointer.x - at.x, dy = at.y - pointer.y;
          const d = Math.hypot(dx, dy);
          if (d > 6) {
            const k = Math.min(1, d / REACH) / d;
            x += dx * k; y += dy * k;
          }
        }
      }

      const pads = navigator.getGamepads?.() ?? [];
      const pad = padIndex === null ? activePad(pads) : [...pads].find((p) => p && p.connected && p.index === padIndex) ?? null;
      padNow = readPad(pad);
      if (pad) {
        const [sx = 0, sy = 0] = pad.axes;
        x += padNow.left[0]; y += padNow.left[1];
        const b = (i) => padNow.held(i);
        if (dpad) {
          if (b(PAD.up)) y += 1;
          if (b(PAD.down)) y -= 1;
          if (b(PAD.left)) x -= 1;
          if (b(PAD.right)) x += 1;
        }
        const any = (list) => (list ?? []).some((i) => b(i));
        padLook = { turn: -padNow.right[0], tilt: -padNow.right[1], zoom: (any(padZoom?.out) ? -1 : 0) + (any(padZoom?.in) ? 1 : 0) };
        if (boost?.pad) padBoost = boost.pad.some((i) => b(i));
        const now = padMap(b, sx, sy, padNow);
        for (const name of Object.keys(now)) if (now[name] && !padWas[name]) presses.push(name);
        padWas = now;
        padHeld = padHolds ? padHolds(b, padNow) : {};
      } else padHeld = {};

      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      return { x, y };
    },

    /**
     * How the view is to change, since last asked over `dt` seconds: turned
     * by `turn` and tilted by `tilt` (radians), and zoomed by the factor `zoom`.
     */
    view(dt) {
      const keyTurn = (held.has('turnRight') ? 1 : 0) - (held.has('turnLeft') ? 1 : 0);
      const keyZoom = (held.has('zoomOut') ? 1 : 0) - (held.has('zoomIn') ? 1 : 0);
      const out = {
        turn: turn + (keyTurn + padLook.turn) * TURN_RATE * dt,
        tilt: tilt + padLook.tilt * TURN_RATE * 0.6 * dt,
        zoom: zoom * Math.pow(ZOOM_RATE, (keyZoom - padLook.zoom) * dt),
      };
      turn = 0; tilt = 0; zoom = 1;
      return out;
    },

    /** Whether boost is held: the key, the pad, or the on-screen button. */
    boost: isBoost,
    rev: isBoost,

    /** An on-screen boost button the game draws itself, held or let go. */
    setBoost,
    setRev: setBoost,

    /** The one-shot presses since last asked. */
    take() {
      return presses.splice(0);
    },

    /** A press from somewhere else (the on-screen buttons). */
    press(name) {
      presses.push(name);
    },

    get pointing() { return pointer !== null; },

    /** Whether the game's held button `name` is held: on the keys (`holds`) or the pad (`padHolds`, as of the last `stick()`). */
    held(name) {
      return keyHeld.has(name) || !!padHeld[name];
    },

    /**
     * The pad being played with, as of the last `stick()` (gamepad.js: readPad), or null: its `family`
     * ('xbox', 'playstation', 'nintendo', 'generic'), its sticks and buttons, and `label(button)`, what
     * that button (a place, as `PAD` names them) is called on it, for the prompts on screen.
     */
    get pad() {
      if (!padNow.pad) return null;
      return { ...padNow, label: (name) => padLabel(name, padNow.family) };
    },

    /**
     * Reads only the pad at `index` (the browser's `Gamepad.index`): for a game with a player to each
     * controller. `null` goes back to whichever pad was touched last.
     */
    usePad(index) {
      padIndex = index ?? null;
      padWas = {};
    },

    /** Shakes the pad being played with, where it can (gamepad.js: rumble). */
    rumble(options) {
      return shake(padNow.pad, options);
    },
  };
}
