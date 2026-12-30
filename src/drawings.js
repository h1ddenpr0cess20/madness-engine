/**
 * Any model drawn as the shonen figures can be (people/shonen.js): a hero, a car, a boat, a prop, a butterfly. The
 * drawings are the figures' own, and what each of their surfaces is given is what the figure gives what he holds
 * (shonen/held.js): its color, its map, its vertex colors and what is clear or cut out of it are kept, and every part
 * thick enough to take one has an ink line round it, heavier on something big.
 *
 *     const look = createDrawing(GFX, { drawing: 'manga' });
 *     look.draw(car.group);                 // or [car.group, driver.group]
 *     look.render(time, () => stage.render());   // each frame: drawn for the frame, the lines boiling and following what moved
 *     look.setDrawing(null);                // its own materials again (or 'cel', 'pencil', 'pencil-mono', 'noir')
 *
 * A drawing puts its materials on a model's meshes only while the frame is drawn (`render`), and the model's own back
 * after it: so whatever changes a model by its meshes' materials between frames (a hero's skin tone, a car's paint)
 * changes its own, and the drawing follows. (`update` puts the drawing on and leaves it, and `lift` takes it off.)
 *
 * Nothing is changed until it is drawn: a model's own look is its own unless a drawing is asked for. What is drawn by a
 * shader of its own (a sky, a figure that is drawn already) and what is instanced (leaves, a chain's links) keep their own.
 */
import { celMaterials, createDresser } from './people/shonen/held.js';
import { mangaMaterials } from './people/shonen/manga.js';
import { noirMaterials } from './people/shonen/noir.js';
import { pencilMaterials } from './people/shonen/pencil.js';

/** How a model can be drawn: the shonen figures' drawings (shonen.js's SHONEN_DRAWINGS). */
export const DRAWINGS = Object.freeze(['cel', 'pencil', 'pencil-mono', 'manga', 'noir']);

// How many times a second a drawing is drawn again (as the figures are), and how much heavier its line is than the cel's ink.
const BOIL = 6;
const HEAVIER = Object.freeze({ cel: 1, pencil: 1.4, 'pencil-mono': 1.4, manga: 1.4, noir: 0.72 });
// The figure's ink (shonen.js's palette), and how tall he is: a model's line is as much heavier as it is bigger, up to `MOST` times.
const INK = [0.008, 0.005, 0.014], FIGURE = 1.8, MOST = 12;

/** How many times as big as a figure the meshes of `objects` are, across (1 for anything smaller). */
export function sizeOf(GFX, objects) {
  const box = new GFX.Box3();
  for (const object of objects) { object.updateMatrixWorld(true); box.expandByObject(object); }
  if (box.isEmpty()) return 1;
  const s = box.getSize(new GFX.Vector3());
  return Math.min(MOST, Math.max(1, Math.max(s.x, s.y, s.z) / FIGURE));
}

/**
 * Draws models in one of DRAWINGS. `drawing` (null for their own look), `ink` how heavy the lines are (0 for none; a mesh's
 * `userData.ink` is how many times its own are), `size` how many times a figure's they are made (by how big the models are,
 * unless given), `pixelRatio` the device pixels to a CSS pixel the canvas is drawn at.
 */
export function createDrawing(GFX, { drawing = null, ink = 1, size = null, pixelRatio = 1 } = {}) {
  const dresser = createDresser(GFX);
  const line = new GFX.MeshBasicMaterial({ name: 'drawing ink', color: new GFX.Color(...INK), side: GFX.BackSide });
  const hands = {};
  let mode = null, hand = null, objects = [], scale = 1, boil = 0, ratio = pixelRatio, thick = ink;
  const handOf = (m) => (m === 'cel' ? (hands.cel ??= celMaterials(GFX, line))
    : m === 'manga' ? (hands.manga ??= mangaMaterials(GFX, {}))
      : m === 'noir' ? (hands.noir ??= noirMaterials(GFX, {}))
        : (hands.pencil ??= pencilMaterials(GFX, {})));
  /** Gives every mesh of the models the drawing's materials and lines (or its own again, drawn as nothing). */
  function dress() {
    const lines = thick > 0;
    dresser.draw(mode ? objects.map((object) => ({ object, lines })) : [], hand ?? handOf('cel'), thick * HEAVIER[mode ?? 'cel'] * scale);
  }
  function tune() {
    if (!hand?.set) return;
    hand.set({ boil, pixelRatio: ratio, ...(mode === 'pencil' || mode === 'pencil-mono' ? { mono: mode === 'pencil-mono' } : {}) });
  }
  const api = {
    /** The drawing they are in: one of DRAWINGS, or null for their own. */
    get drawing() { return mode; },
    get ink() { return thick; },
    /** What is drawn so: an object (with all under it) or a list of them. What was drawn and is not among them is its own again. */
    draw(what) {
      objects = what ? [what].flat().filter(Boolean) : [];
      scale = size ?? sizeOf(GFX, objects);
      dress();
      return api;
    },
    /** Draws them `next` (one of DRAWINGS, or null for their own look). */
    setDrawing(next, { pixelRatio: r = ratio } = {}) {
      if (next !== null && !DRAWINGS.includes(next)) throw new Error(`drawings: no drawing '${next}' (${DRAWINGS.join(', ')})`);
      mode = next;
      ratio = r;
      hand = mode ? handOf(mode) : null;
      tune();
      dress();
      return api;
    },
    /** How heavy the lines are (0 for none). */
    setInk(v) { thick = Math.max(0, v); dress(); return api; },
    /** Puts the drawing on, as it is now: the lines drawn again a few times a second, and laid round what moved or was rebuilt. */
    update(time = 0) {
      if (!mode) return api;
      const b = Math.floor(time * BOIL);
      if (b !== boil) { boil = b; tune(); }
      dress();
      return api;
    },
    /** Gives the models their own materials back, and takes the lines off, till the drawing is put on again. */
    lift() { dresser.lift(); return api; },
    /** Each frame: draws `frame` (what renders it) with the drawing on, at `time` (seconds), and the models their own again after; what `frame` gives back. */
    render(time, frame) {
      api.update(time);
      try { return frame(); } finally { dresser.lift(); }
    },
    /** Their own materials again, and the drawing's let go. */
    dispose() {
      objects = [];
      mode = null;
      dress();
      for (const h of Object.values(hands)) for (const m of h.materials ?? []) m.dispose?.();
      line.dispose?.();
    },
  };
  if (drawing) api.setDrawing(drawing);
  return api;
}
