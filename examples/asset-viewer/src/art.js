import { createCrosshatch, finely, PENCILS } from '../../../src/crosshatch.js';
import { createPress, inkOf, INKS, PAGES } from '../../../src/print.js';

/** The art styles the viewer can show a model in: the stage's own light, one of the press's, or pencils. */
export const ART = { studio: 'Studio (3D)', print: 'Screen print', boil: 'Screen print, hand-drawn', crosshatch: 'Colored pencil, crosshatched', crosshatchBoil: 'Colored pencil, crosshatched, hand-drawn' };
export const isCrosshatch = (art) => art.startsWith('crosshatch');
const PAPER_NAMES = { gray: 'Gray paper', woven: 'Gray paper, woven', cream: 'Cream paper', kraft: 'Kraft paper', slate: 'Slate paper' };
const PAGE_NAMES = { night: 'Midnight', blue: 'Blue', violet: 'Violet', berry: 'Berry', teal: 'Teal', gold: 'Gold' };
/** The pages a style can be on, { name: what it is called }. */
export const pagesOf = (art) => (isCrosshatch(art) ? PAPER_NAMES : PAGE_NAMES);
/** The color its bright ink or pencil has, to start with. */
export const inkFor = (art) => (isCrosshatch(art) ? PENCILS.orange : INKS.clay);

/**
 * A sheet laid over `host`, that a model is printed on in place of the stage. `print(object, { ... })` draws it, and `canvas` is what it
 * drew, page and all.
 */
export function createArt(host) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'print', hidden: true }), g = canvas.getContext('2d');
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  let press = null, pencils = null;
  return {
    canvas,
    show(on) { canvas.hidden = !on; },
    /** `sun` is the stage's way to the light: here it goes round with the camera, so that the model is always shaded and never all dark. `time` in seconds is for the hand's wobble. `style` is one of ART. */
    print(object, { camera, target, center, radius, sun, style = 'print', page = Object.keys(pagesOf(style))[0], ink = inkFor(style), time = 0, scale = Math.min(1.5, globalThis.devicePixelRatio || 1) }) {
      const w = Math.max(2, Math.round((host.clientWidth || 1) * scale)), h = Math.max(2, Math.round((host.clientHeight || 1) * scale)), hatched = isCrosshatch(style), boils = /boil/i.test(style);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      object.updateWorldMatrix(true, true);
      const at = camera.position.toArray(), look = target.toArray(), round = Math.atan2(at[0] - look[0], at[2] - look[2]), c = Math.cos(round), s = Math.sin(round);
      const lens = { at, look, fov: camera.fov }, lit = { every: true, middle: center.toArray(), reach: radius * 1.05, key: [sun.x * c + sun.z * s, sun.y, sun.z * c - sun.x * s] };
      // (The pencils bring their own paper.)
      if (hatched) { const k = finely(w, h); g.imageSmoothingQuality = 'high'; g.drawImage((pencils ??= createCrosshatch()).print(object, lens, Math.round(w * k), Math.round(h * k), { ...lit, page, bright: ink, boil: boils ? Math.floor(time * 8) % 4 : 0 }), 0, 0, w, h); return canvas; }
      g.fillStyle = PAGES[page].paper; g.fillRect(0, 0, w, h);
      g.drawImage((press ??= createPress()).print(object, lens, w, h, {
        ...lit, inks: { cream: inkOf(INKS.cream), clay: inkOf(ink), black: inkOf(INKS.black), shadow: inkOf(PAGES[page].shadow) }, line: 1.6, boil: boils ? 1 + (Math.floor(time * 12) % 64) : 0, slip: boils ? [3, 2] : [1.4, 1],
      }), 0, 0);
      return canvas;
    },
  };
}
