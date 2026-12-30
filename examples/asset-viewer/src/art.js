import { createCrosshatch, finely, PENCILS } from '../../../src/crosshatch.js';
import { createEngraver, drawLathe, NOTES } from '../../../src/engrave.js';
import { createPress, inkOf, INKS, PAGES } from '../../../src/print.js';
import { DRAWINGS } from '../../../src/drawings.js';

/**
 * The art styles the viewer can show a model in: the stage's own light; the shonen figures' drawings, live on the stage
 * (src/drawings.js); one of the press's; or pencils.
 */
export const ART = {
  studio: 'Studio (3D)',
  cel: 'Anime cel (inked)', pencil: 'Anime pencil sketch', 'pencil-mono': 'Anime pencil, black and white', manga: 'Manga', noir: 'Anime noir, low light',
  print: 'Screen print', boil: 'Screen print, hand-drawn', engraved: 'Banknote engraving', engravedBoil: 'Banknote engraving, hand-drawn',
  crosshatch: 'Colored pencil, crosshatched', crosshatchBoil: 'Colored pencil, crosshatched, hand-drawn',
};
/** Whether a style is one of the drawings, drawn live on the stage and not printed. */
export const isDrawing = (art) => DRAWINGS.includes(art);
/** Which family a style is of: those in one have the same pages. (Each drawing is a family of its own.) */
export const familyOf = (art) => (isDrawing(art) ? art : art.startsWith('engraved') ? 'engraved' : art.startsWith('crosshatch') ? 'crosshatch' : 'print');
const PAGE_NAMES = {
  print: { night: 'Midnight', blue: 'Blue', violet: 'Violet', berry: 'Berry', teal: 'Teal', gold: 'Gold' },
  engraved: { note: 'Banknote', vault: 'Vault', alarm: 'Red alert', sepia: 'Sepia', royal: 'Royal blue' },
  crosshatch: { gray: 'Gray paper', woven: 'Gray paper, woven', cream: 'Cream paper', kraft: 'Kraft paper', slate: 'Slate paper' },
  manga: { black: 'Black page', white: 'White page' },
};
/** The pages a style can be on, { name: what it is called } (none for a drawing that brings its own, or is on the backdrop). */
export const pagesOf = (art) => PAGE_NAMES[familyOf(art)] ?? {};
/** The color its other ink (or its bright pencil) has there, to start with (none for a drawing). */
export const inkFor = (art, page) => ({ print: INKS.clay, engraved: NOTES[page]?.second, crosshatch: PENCILS.orange })[familyOf(art)];

/**
 * A sheet laid over `host`, that a model is printed on in place of the stage. `print(object, { ... })` draws it, and `canvas` is what it
 * drew, page and all.
 */
export function createArt(host) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'print', hidden: true }), g = canvas.getContext('2d');
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  let press = null, engraver = null, pencils = null;
  return {
    canvas,
    show(on) { canvas.hidden = !on; },
    /** `sun` is the stage's way to the light: here it goes round with the camera, so that the model is always shaded and never all dark. `time` in seconds is for the hand's wobble. `style` is one of ART. */
    print(object, { camera, target, center, radius, sun, style = 'print', page = Object.keys(pagesOf(style))[0], ink = inkFor(style, page), time = 0, scale = Math.min(1.5, globalThis.devicePixelRatio || 1) }) {
      const w = Math.max(2, Math.round((host.clientWidth || 1) * scale)), h = Math.max(2, Math.round((host.clientHeight || 1) * scale)), family = familyOf(style), engraved = family === 'engraved', boil = /boil/i.test(style) ? 1 + (Math.floor(time * 12) % 64) : 0;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      object.updateWorldMatrix(true, true);
      const at = camera.position.toArray(), look = target.toArray(), round = Math.atan2(at[0] - look[0], at[2] - look[2]), c = Math.cos(round), s = Math.sin(round);
      const lens = { at, look, fov: camera.fov }, lit = {
        every: true, middle: center.toArray(), reach: radius * 1.05, key: [sun.x * c + sun.z * s, sun.y, sun.z * c - sun.x * s], boil,
      };
      // (The pencils bring their own paper.)
      if (family === 'crosshatch') { const k = finely(w, h); g.imageSmoothingQuality = 'high'; g.drawImage((pencils ??= createCrosshatch()).print(object, lens, Math.round(w * k), Math.round(h * k), { ...lit, page, bright: ink, boil: boil ? Math.floor(time * 8) % 4 : 0 }), 0, 0, w, h); return canvas; }
      g.fillStyle = (engraved ? NOTES : PAGES)[page].paper; g.fillRect(0, 0, w, h);
      if (engraved) { drawLathe(g, w, h, NOTES[page].faint); g.drawImage((engraver ??= createEngraver()).print(object, lens, w, h, { ...lit, page, second: ink }), 0, 0); } else {
        g.drawImage((press ??= createPress()).print(object, lens, w, h, { ...lit, inks: { cream: inkOf(INKS.cream), clay: inkOf(ink), black: inkOf(INKS.black), shadow: inkOf(PAGES[page].shadow) }, line: 1.6, slip: boil ? [3, 2] : [1.4, 1] }), 0, 0);
      }
      return canvas;
    },
  };
}
