/**
 * How a pen drawing is drawn (the Accountant, Senator Banhammer, Senator Burnout): flat, as it is given, whatever the light: paper white, a few solid blacks,
 * and one even line round every form. What he has is drawn so too: white, or black where it is dark, with a line round each part.
 */
import { penMaterials } from '../ink/held.js';
import { outline, stroke } from './line.js';

/** How thick his line is (meters), and round his hands and his glasses' wire, whose own forms are hardly thicker. */
const LINE = 0.0036, FINE = 0.0026;
/** What is drawn with the pen, and what is laid down flat with no line round it. */
const STROKES = new Set(['ink', 'hair', 'lace']), FLAT = new Set(['mouth', 'teeth', 'lens', 'bill', 'scalp', 'card', 'scarf']);
/** Which color each is drawn in, when it is not its own. */
const COLOR = { mouth: 'ink', teeth: 'paper', lace: 'paper', lens: 'paper', bill: 'cap', scalp: 'paper', locks: 'hair', card: 'hair' };

export function pen(GFX, colors) {
  const tints = {}, mats = {};
  const tint = (key) => (tints[key] ??= new GFX.Color(colors[key]));
  const flat = (title, color, side) => {
    const m = new GFX.MeshBasicMaterial({ side });
    m.color = color;
    // (A drawing is not lit, nor its white toned down.)
    m.toneMapped = false;
    m.name = `pen ${title}`;
    return m;
  };
  const line = outline(GFX, { color: tint('ink'), width: LINE, worn: true }), fine = outline(GFX, { color: tint('ink'), width: FINE, worn: true }), round = outline(GFX, { color: tint('ink'), width: FINE });
  // (What he has is drawn as the ink man's is, only never hatched: his own drawing has none.)
  const held = penMaterials(GFX, { paper: colors.paper, ink: colors.ink, hatched: false });
  const lines = [[line, LINE], [fine, FINE], [round, FINE]], strokes = {};

  return {
    rest: false,
    // (From inside too: where cloth folds over in an armpit it is seen from there, and is still paper.)
    surface: ({ material: key }) => (mats[key] ??= flat(key, tint(COLOR[key] ?? key), GFX.DoubleSide)),
    line: ({ name, material: key }) => (FLAT.has(key) ? null : name.startsWith('arm') ? fine : line),
    stroke: ({ material: key }) => (STROKES.has(key) ? (strokes[key] ??= stroke(GFX, { color: tint(COLOR[key] ?? key), most: key === 'hair' ? 1 : 2.2 })) : null),
    held: { sketch: held.sketch, heldLine: () => round },
    set({ color = null, ink = null, pixelRatio }) {
      if (color) tint(color[0]).set(color[1]);
      held.set({ pixelRatio, ...(color && (color[0] === 'paper' || color[0] === 'ink') ? { [color[0]]: color[1] } : {}) });
      if (ink !== null) for (const [m, width] of lines) m.uniforms.uWidth.value = width * ink;
    },
  };
}
