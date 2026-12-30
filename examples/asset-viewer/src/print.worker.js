/**
 * The viewer's 3D print maker, off the page's thread: making a person into one solid takes some seconds. { id, corners,
 * options, format ('3mf' or 'stl'), name } comes in (corners as printable's `gather` gives them, handed over); the file's bytes
 * and the report go back, or { id, error }.
 */
import { finish, solidify, to3MF, toSTL } from '../../../src/printable/index.js';

self.onmessage = async ({ data: { id, corners, options, format, name, meshes, skipped } }) => {
  try {
    const solid = finish(solidify(corners, options), { meshes, skipped });
    const bytes = format === 'stl' ? toSTL(solid, { name }) : await to3MF(solid, { name });
    self.postMessage({ id, bytes, report: solid.report }, [bytes.buffer]);
  } catch (err) {
    self.postMessage({ id, error: err?.message ?? String(err) });
  }
};
