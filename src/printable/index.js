/**
 * Models made into things to 3D print: any model of the engine's (a person in the pose they are in, a prop, a vehicle) as one
 * closed solid in millimeters, standing on the plate, saved as 3MF or STL for Bambu Studio or any other slicer.
 *
 *     import * as GFX from 'madness-engine/gfx';
 *     import { makePrintable, to3MF } from 'madness-engine/printable';
 *
 *     const hero = await createHero(GFX);
 *     hero.pose({ clip: 'stance', t: 0.3, time: 0.3 });
 *     const solid = makePrintable(hero.group, { size: 120 });   // 120 mm tall (its longest side), on a stand
 *     solid.report;                                             // its size, pieces, whether it is closed…
 *     const bytes = await to3MF(solid, { name: 'hero' });       // a .3mf file's bytes
 *
 * It works from what is drawn, so it takes anything the engine draws with meshes, Madness Classics' models too.
 * See docs/3d-printing.md.
 */
import { gather, SKIP, solidMaterial, cutoutOf } from './gather.js';
import { solidify, PLATE, DETAIL, PLINTHS } from './solid.js';
import { checkSolid } from './check.js';

export { gather, SKIP, solidMaterial, cutoutOf, solidify, PLATE, DETAIL, PLINTHS, checkSolid };
export { surface } from './surface.js';
export { simplify } from './simplify.js';
export { smooth, SMOOTHING } from './smooth.js';
export { to3MF, toSTL, modelXML, zip, crc32 } from './files.js';

/**
 * `object` (a GFX object: a group, a mesh, a scene) as a solid to print: { vertices, triangles, step, base, scale, wall, report }.
 * Takes `skip(mesh)` (what else to leave out) and every option of `solidify`: size, height or scale, step, wall, base, stand, flat, at,
 * detail, smoothing, tolerance.
 * `report` is checkSolid's, and what it left out and anything to know before printing (`notes`).
 */
export function makePrintable(object, options = {}) {
  const { corners, cutouts, meshes, skipped } = gather(object, options);
  return finish(solidify(corners, { cutouts, ...options }), { meshes, skipped });
}

/** The report on a solid: checkSolid's, with plain notes on what to do about what it found. */
export function finish(solid, { meshes = [], skipped = [] } = {}) {
  const check = checkSolid(solid), notes = [];
  const [w, d, h] = check.size;
  if (w > PLATE.width || d > PLATE.depth || h > PLATE.height) notes.push(`At ${w.toFixed(0)} × ${d.toFixed(0)} × ${h.toFixed(0)} mm it is bigger than the plate (256 mm each way): make it smaller.`);
  if (check.floating) notes.push(`${check.floating} of its ${check.pieces} pieces float above the plate: turn on supports in the slicer.`);
  else if (check.pieces > 1) notes.push(`It is ${check.pieces} pieces, each standing on the plate.`);
  if (!check.watertight || !check.outward) notes.push('Its surface is not closed: the slicer may have to repair it.');
  if (solid.struts) notes.push(`${solid.struts} pieces that floated free (leaves off their twigs) are joined on by thin struts.`);
  if (solid.base === 'stand') notes.push('It stands on a round stand, so that it does not fall over as it prints.');
  if (solid.base === 'plinth') notes.push(check.pieces === 1 ? 'It all stands on one plinth, so that it prints as one piece.' : 'It stands on a plinth; what touches neither the plinth nor anything on it is a piece of its own.');
  return { ...solid, report: { ...check, step: solid.step, wall: solid.wall, base: solid.base, smoothing: solid.smoothing, meshes, skipped, notes } };
}
