import { Sculpt, build } from './sdf.js';
import { Made } from './made.js';
import { Skeleton, skin } from './rig.js';
import { blendTurn, pacer } from '../motion.js';

/**
 * A model is a definition — its bones, its materials, how it is sculpted
 * and how it moves — baked once into a mesh (`bake`) and stood up in the
 * world as many times as wanted (`createModel`), each with its own pose.
 *
 * A definition:
 *   name       what it is called
 *   bones      [name, parent, pivot], parents first (see rig.js)
 *   materials  { name: { roughness, metalness, sheen, sheenColor, sheenRoughness,
 *                clearcoat, clearcoatRoughness, emissive, emissiveIntensity,
 *                transmission, thickness, ior, attenuationColor,
 *                attenuationDistance, opacity, side } } — vertex colors
 *              give the color
 *   cell       the grid step it is meshed at, in tiles
 *   cells      { part: step } for parts that need a finer grid (eyes, teeth)
 *   refine     how many more vertices the mesher may spend on fine detail, as a fraction of the grid's (0.3; 0 for none)
 *   scale      how big it is stood up in the world (1 as sculpted)
 *   budget     how many vertices its board mesh may have (the tests hold it to this; 9000 if not given)
 *   sculpt(s)  adds its shapes to the Sculpt s (sdf.js)
 *   shape(m)   in place of `sculpt`: makes it with the Made m (made.js), its surfaces having texture coordinates. A material may then
 *              have `paint(GFX)`, which gives what else to set on it (map, bumpMap, bumpScale...) where there is a document to paint in
 *   animate(skeleton, state)  poses it; state is { clip, t, time, seed, speed }, and
 *              `drift` to add to `time * speed` for a gait that stays in step as its speed changes (see `pacer`, motion.js)
 *   blend      how much of a clip (0..1 of its `t`) it takes to come out of the one before; 0 for at once. If not given,
 *              a fraction of a second by `state.time`, as long as that is running on
 *   settle(skeleton, state, baked)   after the clip and any blend into it, puts it right: its feet on the floor,
 *              a person's arms out of their head; `baked` is the bake, with what `measure` made
 *   measure(sculpt)   what `settle` needs to know of the sculpt, worked out as it is baked (kept as `baked.measure`)
 */

/**
 * Bakes, by definition and detail. By the definition itself, not its name: versions of a thing share a name
 * (`rat` and `rat.dungeon-roller` were both 'rat'), and keyed by name the second was drawn with the first's mesh on its
 * own skeleton — half of it missing, a leg off.
 */
const cache = new WeakMap();
const bakesOf = (def) => { let m = cache.get(def); if (!m) cache.set(def, (m = new Map())); return m; };

/** How big the biggest shape in a sculpt is, across. */
function largest(sculpt) {
  let size = 0;
  for (const { op, box } of sculpt.shapes) if (op === 'add') size = Math.max(size, box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]);
  return size;
}

/**
 * The definition as a mesh: one set of vertices, triangles grouped by
 * material. `detail` divides the grid steps: 1 is as the definition asks,
 * 0.5 a quarter of the triangles (for far away).
 */
export function bake(def, { detail = 1 } = {}) {
  if (bakesOf(def).has(detail)) return bakesOf(def).get(detail);
  if (def.shape) {
    const made = new Made(Object.keys(def.materials), detail);
    def.shape(made);
    const data = made.finish();
    bakesOf(def).set(detail, data);
    return data;
  }
  const cell = (def.cell ?? 0.012) / detail;
  const sculpt = new Sculpt();
  def.sculpt(sculpt);
  // Each part is shaded by the whole: a hat darkens the hair under it, a collar the neck, an arm the side.
  const [wlo, whi] = sculpt.bounds(0.06);
  sculpt.prepare(wlo, whi, 0.07);
  const bones = def.bones.map(([name]) => name);
  const matNames = Object.keys(def.materials);
  const buckets = matNames.map(() => []);
  const chunks = [];
  let base = 0;
  for (const [name, part] of sculpt.split()) {
    // Far off (detail under 1) the fine parts needn't be much finer than the rest: they're a few pixels. But the
    // smallest (a pupil, an iris) still need a few grid steps across, or they are lost.
    const fine = def.cells?.[name] ? Math.max(def.cells[name] / detail, detail < 1 ? Math.min(cell * 0.35, largest(part) / 8) : 0) : cell;
    const m = build(part, { cell: fine, bones, ambient: def.ambient ?? 0.3, shade: def.shade, refine: def.refine, shadow: sculpt });
    chunks.push(m);
    // Each triangle takes the material most of its corners have.
    for (let t = 0; t < m.index.length; t += 3) {
      const a = m.mats[m.index[t]], b = m.mats[m.index[t + 1]], c = m.mats[m.index[t + 2]];
      const mat = b === c ? b : a;
      let mi = matNames.indexOf(mat);
      if (mi < 0) mi = 0;
      buckets[mi].push(m.index[t] + base, m.index[t + 1] + base, m.index[t + 2] + base);
    }
    base += m.count;
  }
  const join = (field, size, Type) => {
    const out = new Type(base * size);
    let o = 0;
    for (const c of chunks) { out.set(c[field], o); o += c.count * size; }
    return out;
  };
  const index = new Uint32Array(buckets.reduce((s, b) => s + b.length, 0));
  const groups = [];
  let start = 0;
  buckets.forEach((b, materialIndex) => {
    if (!b.length) return;
    index.set(b, start);
    groups.push({ start, count: b.length, materialIndex });
    start += b.length;
  });
  const baked = {
    position: join('position', 3, Float32Array),
    normal: join('normal', 3, Float32Array),
    color: join('color', 3, Float32Array),
    skinIndex: join('skinIndex', 4, Uint8Array),
    skinWeight: join('skinWeight', 4, Float32Array),
    index: base > 65535 ? index : Uint16Array.from(index),
    groups,
    count: base,
  };
  if (def.measure) baked.measure = def.measure(sculpt);
  bakesOf(def).set(detail, baked);
  return baked;
}

const materialCache = new WeakMap();

export function materialsOf(GFX, def) {
  let byDef = materialCache.get(GFX);
  if (!byDef) materialCache.set(GFX, (byDef = new WeakMap()));
  if (!byDef.has(def)) {
    byDef.set(def, Object.entries(def.materials).map(([name, m]) => {
      const { emissive, sheenColor, attenuationColor, side, paint, ...rest } = m;
      const material = new GFX.MeshPhysicalMaterial({ name: `${def.name}-${name}`, vertexColors: true, roughness: 0.6, ...rest, ...(paint && typeof document !== 'undefined' ? paint(GFX) : null) });
      if (emissive) material.emissive.set(emissive);
      if (sheenColor) material.sheenColor.set(sheenColor);
      if (attenuationColor) material.attenuationColor.set(attenuationColor);
      if (side === 'double') material.side = GFX.DoubleSide;
      if (rest.opacity !== undefined && rest.opacity < 1) material.transparent = true;
      return material;
    }));
  }
  return byDef.get(def);
}

/** Whether `def` is baked at `detail` already (here, or adopted from a worker). */
export const hasBake = (def, detail = 1) => bakesOf(def).has(detail);

/** A mesh baked elsewhere (a worker: see library.js), to be used as if baked here. */
export function adopt(def, detail, data) {
  bakesOf(def).set(detail, data);
}

/** How long one clip takes to give way to the next, seconds, where the definition does not say (`blend: 0` for at once). */
const BLEND = 0.12;

/**
 * One of `def`, to put in a scene: `mesh` (in a `group` to move about), and
 * `pose(state)` to set it moving. `detail` as for `bake`.
 */
export function createModel(GFX, def, { detail = 1 } = {}) {
  const data = bake(def, { detail });
  const geometry = new GFX.BufferGeometry();
  const position = new GFX.BufferAttribute(data.position.slice(), 3);
  const normal = new GFX.BufferAttribute(data.normal.slice(), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', sharedAttribute(GFX, data, 'color'));
  if (data.uv) geometry.setAttribute('uv', sharedAttribute(GFX, data, 'uv'));
  geometry.setIndex(sharedAttribute(GFX, data, 'index'));
  for (const g of data.groups) geometry.addGroup(g.start, g.count, g.materialIndex);
  geometry.computeBoundingSphere();
  // Room for the poses to reach out of the rest pose's sphere.
  geometry.boundingSphere.radius *= 1.5;
  const mesh = new GFX.Mesh(geometry, materialsOf(GFX, def));
  mesh.name = def.name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const group = new GFX.Group();
  mesh.scale.setScalar(def.scale ?? 1);
  group.add(mesh);
  const skeleton = new Skeleton(def.bones);
  // Going from one clip to the next, from where it was: over `def.blend` seconds of the new clip, or if the definition says
  // nothing of it over `BLEND` seconds of the clock (`time`), when that is running on from the last pose.
  const pace = pacer();
  let clip = null, from = null, last = NaN, since = 0;
  const snapshot = () => skeleton.pose.map((p) => ({ rot: [...p.rot], move: [...p.move], scale: [...p.scale] }));
  return {
    def,
    group,
    mesh,
    skeleton,
    materials: mesh.material,
    /** Poses it for `state` ({ clip, t, time, seed, … }) and moves the skin to match. */
    pose(given) {
      const state = pace(given);
      const byClock = def.blend === undefined, passed = state.time - last;
      if (state.clip !== clip) {
        from = clip === null || def.blend === 0 || (byClock && !(passed > 0 && passed < 0.25)) ? null : snapshot();
        clip = state.clip;
        since = last;
      } else if (byClock && !(passed >= 0 && passed < 0.25)) from = null;
      last = state.time;
      skeleton.reset();
      def.animate?.(skeleton, state);
      if (from) {
        const x = Math.min(1, Math.max(0, byClock ? (state.time - since) / BLEND : (state.t ?? 1) / def.blend));
        const k = x * x * (3 - 2 * x);
        if (k >= 1) from = null;
        else {
          skeleton.pose.forEach((p, b) => {
            const f = from[b];
            blendTurn(f.rot, p.rot, k, p.rot);
            for (let i = 0; i < 3; i++) {
              p.move[i] = f.move[i] + (p.move[i] - f.move[i]) * k;
              p.scale[i] = f.scale[i] + (p.scale[i] - f.scale[i]) * k;
            }
          });
        }
      }
      def.settle?.(skeleton, state, data);
      skeleton.compute();
      skin(data, skeleton.matrices, position.array, normal.array);
      position.needsUpdate = true;
      normal.needsUpdate = true;
    },
  };
}

const statics = new WeakMap();

/**
 * One of `def` that never moves (a prop): a mesh in its rest pose, sharing
 * its geometry and materials with every other one of it. `detail` as for
 * `bake`.
 */
export function createStatic(GFX, def, { detail = 1 } = {}) {
  const data = bake(def, { detail });
  let byGFX = statics.get(data);
  if (!byGFX) statics.set(data, (byGFX = new Map()));
  if (!byGFX.has(GFX)) {
    const geometry = new GFX.BufferGeometry();
    geometry.setAttribute('position', new GFX.BufferAttribute(data.position, 3));
    geometry.setAttribute('normal', new GFX.BufferAttribute(data.normal, 3));
    geometry.setAttribute('color', sharedAttribute(GFX, data, 'color'));
  if (data.uv) geometry.setAttribute('uv', sharedAttribute(GFX, data, 'uv'));
    geometry.setIndex(sharedAttribute(GFX, data, 'index'));
    for (const g of data.groups) geometry.addGroup(g.start, g.count, g.materialIndex);
    geometry.computeBoundingSphere();
    byGFX.set(GFX, geometry);
  }
  const mesh = new GFX.Mesh(byGFX.get(GFX), materialsOf(GFX, def));
  mesh.name = def.name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.scale.setScalar(def.scale ?? 1);
  return mesh;
}

const shared = new WeakMap();

/** The attributes every copy of a model has the same of, made once. */
function sharedAttribute(GFX, data, field) {
  let byGFX = shared.get(data);
  if (!byGFX) shared.set(data, (byGFX = new Map()));
  if (!byGFX.has(field)) byGFX.set(field, new GFX.BufferAttribute(data[field], field === 'index' ? 1 : field === 'uv' ? 2 : 3));
  return byGFX.get(field);
}
