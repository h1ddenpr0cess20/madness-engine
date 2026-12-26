import { createPress, inkOf, INKS, PAGES } from '../../../src/print.js';

/** The art styles the viewer can show a model in: the stage's own light, or one of the press's. */
export const ART = { studio: 'Studio (3D)', print: 'Screen print', boil: 'Screen print, hand-drawn' };
export const PAGE_NAMES = { night: 'Midnight', blue: 'Blue', violet: 'Violet', berry: 'Berry', teal: 'Teal', gold: 'Gold' };

/**
 * A sheet laid over `host`, that a model is printed on in place of the stage. `print(object, { ... })` draws it, and `canvas` is what it
 * drew, page and all.
 */
export function createArt(host) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'print', hidden: true }), g = canvas.getContext('2d');
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  let press = null;
  return {
    canvas,
    show(on) { canvas.hidden = !on; },
    /** `sun` is the stage's way to the light: here it goes round with the camera, so that the model is always shaded and never all dark. `time` in seconds is for the hand's wobble. */
    print(object, { camera, target, center, radius, sun, page = 'night', ink = INKS.clay, boil = false, time = 0, scale = Math.min(1.5, globalThis.devicePixelRatio || 1) }) {
      press ??= createPress();
      const w = Math.max(2, Math.round((host.clientWidth || 1) * scale)), h = Math.max(2, Math.round((host.clientHeight || 1) * scale)), { paper, shadow } = PAGES[page];
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      object.updateWorldMatrix(true, true);
      const at = camera.position.toArray(), look = target.toArray(), round = Math.atan2(at[0] - look[0], at[2] - look[2]), c = Math.cos(round), s = Math.sin(round);
      g.fillStyle = paper; g.fillRect(0, 0, w, h);
      g.drawImage(press.print(object, { at, look, fov: camera.fov }, w, h, {
        every: true, middle: center.toArray(), reach: radius * 1.05, key: [sun.x * c + sun.z * s, sun.y, sun.z * c - sun.x * s],
        inks: { cream: inkOf(INKS.cream), clay: inkOf(ink), black: inkOf(INKS.black), shadow: inkOf(shadow) }, line: 1.6, boil: boil ? 1 + (Math.floor(time * 12) % 64) : 0, slip: boil ? [3, 2] : [1.4, 1],
      }), 0, 0);
      return canvas;
    },
  };
}
