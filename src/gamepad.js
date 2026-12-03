/**
 * The engine's controller rules: what every game does with a gamepad unless it says otherwise, so a
 * pad picked up in one game works the same way in the next.
 *
 * Buttons are named by where they are on the pad (the browser's "standard" mapping), not by what is
 * printed on them, so one name is the same button on an Xbox, a PlayStation or a Switch pad:
 *
 *     south (A / ✕ / B)      east (B / ○ / A)      west (X / □ / Y)      north (Y / △ / X)
 *     lb, rb (bumpers)       lt, rt (triggers)     back (View / Share / −) start (Menu / Options / +)
 *     ls, rs (sticks pressed) up, down, left, right (the d-pad)              home (the guide button)
 *
 * The default rules (`createInput` follows them; a game changes any of them):
 *
 * | Control | Does |
 * |---|---|
 * | Left stick, d-pad | Move (the stick) |
 * | Right stick | Turn and tilt the view |
 * | `rs` (right stick pressed) | Put the view back (`home`) |
 * | `lb` / `rb` | Zoom out / in |
 * | `south` | Start, confirm (`start`) |
 * | `east` | Back out (`back`) |
 * | `start` | Pause (`pause`) |
 *
 * Sticks have a round dead zone, scaled so the push starts from nothing at its edge and reaches
 * full a little before the rim (worn sticks rarely reach it); triggers are read as how far in they
 * are, and count as pressed past `TRIGGER`. The pad played with is whichever connected one was
 * touched last, so a second controller left on the desk never steals the game.
 */

/** The standard mapping's buttons, by place. */
export const PAD = Object.freeze({
  south: 0, east: 1, west: 2, north: 3,
  lb: 4, rb: 5, lt: 6, rt: 7,
  back: 8, start: 9, ls: 10, rs: 11,
  up: 12, down: 13, left: 14, right: 15,
  home: 16,
});

/** The sticks' dead zone, as a fraction of the throw: nothing inside `inner`, full from `outer`. */
export const DEAD_ZONE = Object.freeze({ inner: 0.16, outer: 0.94 });

/** How far a trigger has to go in to count as pressed. */
export const TRIGGER = 0.35;

/** The default rules, by press: which buttons make it (see the table above). */
export const PAD_RULES = Object.freeze({
  start: [PAD.south],
  back: [PAD.east],
  pause: [PAD.start],
  home: [PAD.rs],
  zoomIn: [PAD.rb],
  zoomOut: [PAD.lb],
});

/** What the buttons are called on each family of pad, for the prompts on screen. */
export const PAD_LABELS = Object.freeze({
  xbox: { south: 'A', east: 'B', west: 'X', north: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'View', start: 'Menu', ls: 'LS', rs: 'RS', up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', home: 'Guide' },
  playstation: { south: '✕', east: '○', west: '□', north: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Share', start: 'Options', ls: 'L3', rs: 'R3', up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', home: 'PS' },
  // A pad of a family not known: the Xbox's names, which most pads on a computer copy.
  get generic() { return this.xbox; },
  nintendo: { south: 'B', east: 'A', west: 'Y', north: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', back: '−', start: '+', ls: 'LS', rs: 'RS', up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right', home: 'Home' },
});

/** Which family of pad the browser's `id` for it says it is: 'xbox', 'playstation', 'nintendo' or 'generic'. */
export function padFamily(id = '') {
  const s = String(id).toLowerCase();
  // By name, or by the makers' USB vendor ids: Sony 054c, Nintendo 057e, Microsoft 045e.
  if (/playstation|dualshock|dualsense|054c/.test(s)) return 'playstation';
  if (/nintendo|switch|joy-con|pro controller|057e/.test(s)) return 'nintendo';
  if (/xbox|xinput|045e/.test(s)) return 'xbox';
  return 'generic';
}

/** What button `name` is called on a pad of family `family` (or on the pad whose `id` that is). */
export function padLabel(name, family = 'generic') {
  const labels = PAD_LABELS[family] ?? PAD_LABELS[padFamily(family)] ?? PAD_LABELS.generic;
  return labels[name] ?? name;
}

/**
 * A stick at (`x`, `y`) with the round dead zone taken out: nothing inside `inner`, rising from
 * nothing at its edge to full at `outer`, the direction kept. Returns [x, y].
 */
export function deadZone(x = 0, y = 0, { inner = DEAD_ZONE.inner, outer = DEAD_ZONE.outer } = {}) {
  const l = Math.hypot(x, y);
  if (l <= inner) return [0, 0];
  const k = Math.min(1, (l - inner) / (outer - inner)) / l;
  return [x * k, y * k];
}

/** How far in button `b` is, 0..1 (a trigger's travel; any other button is 0 or 1). */
const amount = (b) => (b ? (typeof b.value === 'number' && b.value > 0 ? b.value : b.pressed ? 1 : 0) : 0);

/** When each pad was last touched, by its index. */
const touched = new Map();
/** What each pad looked like last time it was read, to tell when it is touched. */
const seen = new Map();

/** A short fingerprint of what pad `p` is doing (sticks past the dead zone, buttons in). */
function signature(p) {
  const parts = [];
  for (let i = 0; i < p.buttons.length; i++) if (amount(p.buttons[i]) > 0.2) parts.push(i);
  for (let i = 0; i < p.axes.length; i++) if (Math.abs(p.axes[i]) > 0.5) parts.push(`a${i}${Math.sign(p.axes[i])}`);
  return parts.join(',');
}

/**
 * The pad being played with: of the connected pads, the one touched last (the first connected one
 * until any is). `pads` is what `navigator.getGamepads()` gives, read once a frame.
 */
export function activePad(pads = globalThis.navigator?.getGamepads?.() ?? []) {
  let best = null, when = -1;
  const now = Date.now();
  for (const p of pads) {
    if (!p || !p.connected) continue;
    const sig = signature(p);
    if (seen.get(p.index) !== sig) { seen.set(p.index, sig); if (sig) touched.set(p.index, now); }
    const t = touched.get(p.index) ?? 0;
    if (!best || t > when) { best = p; when = t; }
  }
  return best;
}

/**
 * Pad `pad` read through the rules: `held(name)` whether button `name` (a key of `PAD`) is in (a
 * trigger past `TRIGGER`), `value(name)` how far, `left` and `right` the sticks with their dead zone
 * taken out ([x, y], y up), and `family`, which kind of pad it is. A missing pad reads as nothing held.
 */
export function readPad(pad) {
  const button = (name) => pad?.buttons?.[typeof name === 'number' ? name : PAD[name]];
  const [lx = 0, ly = 0, rx = 0, ry = 0] = pad?.axes ?? [];
  const value = (name) => amount(button(name));
  return {
    pad,
    family: padFamily(pad?.id),
    value,
    held: (name) => {
      const i = typeof name === 'number' ? name : PAD[name];
      const v = value(i);
      return i === PAD.lt || i === PAD.rt ? v > TRIGGER : v > 0.5 || !!button(i)?.pressed;
    },
    left: deadZone(lx, -ly),
    right: deadZone(rx, -ry),
  };
}

/**
 * Shakes pad `pad`, where it can: `strong` (the heavy motor) and `weak` (the light one), 0..1, for
 * `duration` milliseconds. Does nothing on a pad (or a browser) without rumble.
 */
export function rumble(pad, { strong = 0.6, weak = 0.4, duration = 160 } = {}) {
  const actuator = pad?.vibrationActuator;
  if (!actuator?.playEffect) return false;
  actuator.playEffect('dual-rumble', { startDelay: 0, duration, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch?.(() => {});
  return true;
}
