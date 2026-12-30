/**
 * What the birds and butterflies have in common: a model packed by scripts/wildlife/export.py, unpacked onto a tree of bones. Every
 * part hangs on one bone, so a bone is an Object3D and moving it is all there is to moving the creature: nothing is skinned.
 */
import { bytes, picture } from '../people/hero/maps.js';

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const wide = (text, Type) => new Type(bytes(text).buffer);

function geometryOf(GFX, part, pivot) {
  const position = Float32Array.from(wide(part.position, Uint16Array), (q, i) => part.low[i % 3] + part.step[i % 3] * q - pivot[i % 3]);
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(position, 3));
  g.setAttribute('normal', new GFX.BufferAttribute(Float32Array.from(wide(part.normal, Int8Array), (q) => q / 127), 3));
  g.setAttribute('color', new GFX.BufferAttribute(Float32Array.from(bytes(part.color), (q) => LINEAR[q]), 3));
  if (part.uv) g.setAttribute('uv', new GFX.BufferAttribute(Float32Array.from(wide(part.uv, Uint16Array), (q) => q / 65535), 2));
  g.setIndex(new GFX.BufferAttribute(part.wide ? wide(part.index, Uint32Array) : wide(part.index, Uint16Array), 1));
  g.computeBoundingSphere();
  return g;
}

const kept = new WeakMap();

/** `make()`'s result for `key`, made once for each GFX and used by all the copies of a creature. */
export function once(GFX, key, make) {
  if (!kept.has(GFX)) kept.set(GFX, new Map());
  const all = kept.get(GFX);
  if (!all.has(key)) {
    all.set(key, make());
    all.get(key).catch(() => all.delete(key));
  }
  return all.get(key);
}

/** The two pictures of a species: what color its feathers or wings are, and their relief. */
export const picturesOf = (GFX, key, load) => once(GFX, `${key} pictures`, async () => {
  const { COLOR, NORMAL } = await load();
  const [map, normalMap] = await Promise.all([picture(GFX, COLOR, { color: true }), picture(GFX, NORMAL)]);
  return { map, normalMap };
});

/** The parts of a model, as geometry about their bones' pivots. */
export const partsOf = (GFX, key, load) => once(GFX, `${key} parts`, async () => {
  const { INFO, PARTS } = await load(), at = new Map(INFO.bones.map(([name, , p]) => [name, p]));
  return { info: INFO, parts: PARTS.map((p) => ({ material: p.material, bone: p.bone, geometry: geometryOf(GFX, p, at.get(p.bone)) })) };
});

/** Puts a model's parts on its bones: `{ group, bones }`, each bone an Object3D by name. */
export function assemble(GFX, name, { info, parts }, materials) {
  const group = new GFX.Group(), bones = {}, pivot = {};
  group.name = name;
  for (const [bone, parent, at] of info.bones) {
    const o = new GFX.Object3D(), from = parent ? pivot[parent] : [0, 0, 0];
    o.name = bone;
    o.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
    (parent ? bones[parent] : group).add(o);
    bones[bone] = o; pivot[bone] = at;
  }
  for (const part of parts) {
    const mesh = new GFX.Mesh(part.geometry, materials[part.material]);
    mesh.name = `${part.bone} ${part.material}`;
    mesh.castShadow = mesh.receiveShadow = true;
    bones[part.bone].add(mesh);
  }
  return { group, bones };
}

export function oneOf(value, all, what) {
  if (!all.includes(value)) throw new RangeError(`${what}: no such thing as ${value} (there are ${all.join(', ')})`);
}
