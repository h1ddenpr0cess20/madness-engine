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

/**
 * Every printable triangle of `object`: { corners (Float32Array, 9 a triangle), cutouts, meshes (names of what was taken),
 * skipped (and why) }.
 *
 * Some surfaces are cut out by their texture: a leaf, a fern, a fringe of hair is a flat card with a picture of it, and
 * only where the picture is solid (its alpha past the material's `alphaTest`) is anything there. `cutouts` says so, for
 * solidify to print only those parts: { cut (Int32Array, a triangle: which of `masks` cuts it, or -1), uvs (Float32Array,
 * 6 a triangle), masks ([{ width, height, solid (Uint8Array, 1 a texel), flip, wrap: [u, v], transform: [6] }]) }.
 */
export function gather(object, { skip = SKIP } = {}) {
  object.updateMatrixWorld?.(true);
  const out = [], meshes = [], skipped = [], cut = [], uvs = [], masks = [], maskOf = new Map();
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
      const end = Math.min(n, start + count), UV = g.attributes.uv;
      let mask = UV ? cutoutOf(material) : null;
      if (mask) { if (!maskOf.has(mask)) { maskOf.set(mask, masks.length); masks.push(mask); } mask = maskOf.get(mask); } else mask = -1;
      for (const [px, py, pz, yaw, s] of copies) {
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        for (let t = start; t + 2 < end; t += 3) {
          for (let j = 0; j < 3; j++) {
            const v = (I ? I[t + j] : t + j) * stride;
            let x = A[v], y = A[v + 1], z = A[v + 2];
            if (o.isInstancedMesh) { const tx = x * c + z * sn, tz = z * c - x * sn; x = tx * s + px; y = y * s + py; z = tz * s + pz; }
            out.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
            if (mask >= 0) { const w = I ? I[t + j] : t + j; uvs.push(UV.getX(w), UV.getY(w)); } else uvs.push(0, 0);
          }
          cut.push(mask);
          taken++;
        }
      }
    }
    if (taken) meshes.push(o.name || o.type);
  });
  const cutouts = masks.length ? { cut: Int32Array.from(cut), uvs: Float32Array.from(uvs), masks } : null;
  return { corners: Float32Array.from(out), cutouts, meshes, skipped };
}

const masksMade = new WeakMap();
/**
 * Where a material's texture is solid, if it is cut out by one: its `map`'s alpha (and its `alphaMap`'s green, as three.js
 * reads it) past `alphaTest`, or past a half where it is only see-through. Null if it is not cut out, or its pixels cannot be
 * read (a picture on a page with no canvas to read it in).
 */
export function cutoutOf(material) {
  const map = material.map ?? null, alpha = material.alphaMap ?? null, texture = map ?? alpha;
  const cutoff = material.alphaTest > 0 ? material.alphaTest : material.transparent ? 0.5 : 0;
  if (!texture || !(cutoff > 0)) return null;
  let byCutoff = masksMade.get(texture);
  if (!byCutoff) masksMade.set(texture, (byCutoff = new Map()));
  const key = `${cutoff} ${alpha?.uuid ?? alpha?.id ?? ''}`;
  if (byCutoff.has(key)) return byCutoff.get(key);
  const a = pixelsOf(texture), b = map && alpha ? pixelsOf(alpha) : null;
  let mask = null;
  if (a) {
    const { width, height, data } = a, solid = new Uint8Array(width * height), level = cutoff * 255;
    const same = b && b.width === width && b.height === height;
    for (let i = 0; i < width * height; i++) {
      const value = map ? data[4 * i + 3] * (same ? b.data[4 * i + 1] / 255 : 1) : data[4 * i + 1];
      solid[i] = value >= level ? 1 : 0;
    }
    texture.updateMatrix?.();
    const m = texture.matrix?.elements ?? [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const REPEAT = 1000;
    mask = { width, height, solid, flip: texture.flipY !== false, wrap: [texture.wrapS === REPEAT, texture.wrapT === REPEAT], transform: [m[0], m[3], m[6], m[1], m[4], m[7]] };
  }
  byCutoff.set(key, mask);
  return mask;
}

/** A texture's RGBA8 pixels, rows as stored, or null where they cannot be read. */
function pixelsOf(texture) {
  const image = texture.image;
  if (!image) return null;
  if (image.data && image.width && image.height) return image.data.length === image.width * image.height * 4 ? image : null;
  const width = image.width, height = image.height;
  if (!(width > 0 && height > 0)) return null;
  try {
    const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(width, height) : typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width, height }) : null;
    const g = canvas?.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(image, 0, 0);
    return { width, height, data: g.getImageData(0, 0, width, height).data };
  } catch {
    return null;
  }
}
