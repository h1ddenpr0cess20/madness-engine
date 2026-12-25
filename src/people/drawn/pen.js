/**
 * How a pen drawing is drawn (the Accountant, Senator Banhammer, Senator Burnout): flat, as it is given, whatever the light: paper white, a few solid blacks,
 * and one even line round every form. What he has is drawn so too: white, or black where it is dark, with a line round each part.
 */
import { penMaterials } from '../ink/held.js';
import { outline, sheet, stroke } from './line.js';

/** How thick his line is (meters), and round his hands and his glasses' wire, whose own forms are hardly thicker. */
const LINE = 0.0036, FINE = 0.0026;
/** What is drawn with the pen, and what is laid down flat with no line round it. */
const STROKES = new Set(['ink', 'hair', 'tuft', 'lace']), FLAT = new Set(['mouth', 'teeth', 'lens', 'bill', 'scalp', 'card', 'scarf']);
/** Which color each is drawn in, when it is not its own. */
const COLOR = { mouth: 'ink', tuft: 'ink', teeth: 'paper', lace: 'paper', lens: 'paper', bill: 'cap', scalp: 'paper', locks: 'hair', card: 'hair' };

/** How many times its own width each grows to at most, far off: hair, all lines close together, would run into one. */
const MOST = { hair: 1, tuft: 1.1 };

/** `views`, what some of him is only drawn from ({ name: { toward, shown } }: line.js), in his own space with his head at rest. */
export function pen(GFX, colors, views = {}) {
  const tints = {}, mats = {}, from = new GFX.Vector3();
  const seen = Object.fromEntries(Object.entries(views).map(([k, { toward, shown }]) => [k, { rest: toward, toward: new GFX.Vector3(...toward), shown: new GFX.Vector2(...shown), from }]));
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
    surface: ({ material: key, view }) => (mats[`${key} ${view ?? ''}`] ??= view ? sheet(GFX, { color: tint(COLOR[key] ?? key), view: seen[view] }) : flat(key, tint(COLOR[key] ?? key), GFX.DoubleSide)),
    line: ({ name, material: key, view }) => (view || FLAT.has(key) ? null : name.startsWith('arm') ? fine : line),
    stroke: ({ material: key, view }) => (STROKES.has(key) ? (strokes[`${key} ${view ?? ''}`] ??= stroke(GFX, { color: tint(COLOR[key] ?? key), most: MOST[key] ?? 2.2, view: view ? seen[view] : null })) : null),
    held: { sketch: held.sketch, heldLine: () => round },
    set({ color = null, ink = null, pixelRatio, head = null }) {
      if (head) {
        const { matrix: M, at: [x, y, z] } = head;
        from.set(M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]);
        for (const { rest: [a, b, c], toward } of Object.values(seen)) toward.set(M[0] * a + M[1] * b + M[2] * c, M[4] * a + M[5] * b + M[6] * c, M[8] * a + M[9] * b + M[10] * c);
      }
      if (color) tint(color[0]).set(color[1]);
      held.set({ pixelRatio, ...(color && (color[0] === 'paper' || color[0] === 'ink') ? { [color[0]]: color[1] } : {}) });
      if (ink !== null) for (const [m, width] of lines) m.uniforms.uWidth.value = width * ink;
    },
  };
}
