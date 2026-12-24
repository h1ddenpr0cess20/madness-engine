/**
 * Anything at all drawn as the shonen figures are in pencil (people/shonen/pencil.js): a whole scene in colored pencil on paper,
 * washed, hatched where it turns from the light, and outlined in graphite that is drawn again a few times a second.
 *
 *     const sketch = createSketch(GFX, { haze: 1 / 260 });
 *     sketch.add(boat.group);                     // its own materials' colors and maps, by a pencil
 *     sketch.add(hills, { lines: false });
 *     sketch.update(time);                        // every frame
 *     sketch.set({ tint: [1, 0.8, 0.6] });        // evening
 */
import { PAPER, pencilMaterials } from './people/shonen/pencil.js';
import { createDresser } from './people/shonen/held.js';

export { PAPER };
export { PAGE_GLSL, PAGE_WGSL } from './people/shonen/page.js';
/** How many times a second it is drawn again. */
const BOIL = 6;

/** `ink` is how thick the lines are, of their own; `haze`, `hazeColor` and `tint` are as pencilMaterials' `set` takes them. `anchored` lays the
 * paper's grain and the hatching on the things themselves, not on the screen: for a view that goes about among them. */
export function createSketch(GFX, { ink = 1.4, pixelRatio = 1, boil = BOIL, anchored = false, ...air } = {}) {
  const look = pencilMaterials(GFX, {}, { anchored }).set({ pixelRatio, ...air }), groups = new Map();
  let frame = -1;
  const api = {
    look,
    /** Draws `object` and all in it so, till it is taken out. Whatever is changed in it later (a mesh, a material) shows after `refresh`. */
    add(object, { lines = true, ink: thick = ink } = {}) {
      const dresser = groups.get(object)?.dresser ?? createDresser(GFX);
      groups.set(object, { dresser, lines, thick });
      dresser.draw([{ object, lines }], look, thick);
      return api;
    },
    refresh(object = null) { for (const [o, { dresser, lines, thick }] of groups) if (!object || o === object) dresser.draw([{ object: o, lines }], look, thick); return api; },
    /** Puts `object` back in its own materials. */
    remove(object) { groups.get(object)?.dresser.draw([], look, 0); groups.delete(object); return api; },
    update(time) { const f = Math.floor(time * boil); if (f !== frame) { frame = f; look.set({ boil: f }); } },
    set(next) { look.set(next); return api; },
  };
  return api;
}
