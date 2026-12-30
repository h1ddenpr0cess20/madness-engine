/**
 * What of a model is printed: every triangle of the meshes that are shown, in the world's frame, as a flat list of corners
 * (x, y, z, x, y, z, x, y, z for each triangle). Posed models are taken as they stand, since their skin is moved on the CPU.
 *
 * Left out: what is hidden (itself or a parent), lines, points and sprites, and surfaces that are only light or air: those that
 * write no depth (hair's soft edges, decals, shadows), add their light (glows), or are mostly see-through. Glass is kept: a
 * bottle is still a bottle. `skip(mesh)` leaves out more; by default eyelashes, which are too fine to print, and the ink line
 * drawn round a model in a drawing (src/drawings.js), which is no part of it.
 */
export const SKIP = (mesh) => mesh.userData?.inkLine === true || /lash/i.test(mesh.name ?? '');

const shown = (o) => { for (let p = o; p; p = p.parent) if (p.visible === false) return false; return true; };

/** Whether a material is something solid to print. */
export function solidMaterial(m) {
  if (!m || m.visible === false || m.depthWrite === false) return false;
  if (m.blending === 2) return false; // additive: a glow
  if (m.transparent && (m.opacity ?? 1) < 0.3 && !(m.transmission > 0)) return false;
  return true;
}

/** Every printable triangle of `object`: { corners (Float32Array, 9 a triangle), meshes (names of what was taken), skipped (and why) }. */
export function gather(object, { skip = SKIP } = {}) {
  object.updateMatrixWorld?.(true);
  const out = [], meshes = [], skipped = [];
  object.traverse((o) => {
    if (!o.isMesh || o.isSprite) return;
    if (!shown(o)) return;
    if (skip(o)) { skipped.push({ name: o.name, why: 'left out' }); return; }
    const g = o.geometry, P = g?.attributes?.position;
    if (!P || !P.count) return;
    const materials = Array.isArray(o.material) ? o.material : null;
    const groups = materials && g.groups?.length ? g.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
    const I = g.index ? g.index.array : null, n = I ? I.length : P.count, A = P.array, stride = P.itemSize ?? 3;
    const e = o.matrixWorld.elements;
    // An instanced mesh is its geometry again at each copy: turned about y, scaled, moved, then the mesh's own transform.
    const copies = o.isInstancedMesh ? Array.from({ length: o.count }, (_, i) => {
      const p = o.instancePlace.array, l = o.instanceLook.array, k = i * 4;
      return [p[k], p[k + 1], p[k + 2], p[k + 3], l[k]];
    }) : [[0, 0, 0, 0, 1]];
    let taken = 0;
    for (const { start, count, materialIndex } of groups) {
      const material = materials ? materials[materialIndex] : o.material;
      if (!solidMaterial(material)) { skipped.push({ name: o.name, why: 'not solid' }); continue; }
      const end = Math.min(n, start + count);
      for (const [px, py, pz, yaw, s] of copies) {
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        for (let t = start; t + 2 < end; t += 3) {
          for (let j = 0; j < 3; j++) {
            const v = (I ? I[t + j] : t + j) * stride;
            let x = A[v], y = A[v + 1], z = A[v + 2];
            if (o.isInstancedMesh) { const tx = x * c + z * sn, tz = z * c - x * sn; x = tx * s + px; y = y * s + py; z = tz * s + pz; }
            out.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
          }
          taken++;
        }
      }
    }
    if (taken) meshes.push(o.name || o.type);
  });
  return { corners: Float32Array.from(out), meshes, skipped };
}
