import { Matrix4, Frustum, Vector3 } from './math.js';

/**
 * A light's shadow drawn several times over, sharp near the camera and coarser farther off, so that a whole landscape has shadows and a shoelace has one too. Each
 * drawing covers a slice of what the camera sees; they lie side by side in one map.
 *
 *     key.shadow.cascades = 4;       // up to four
 *     key.shadow.distance = 120;     // how far off there are shadows at all
 *     key.shadow.softness = 0.02;    // how wide the light is: a shadow goes soft the farther it falls
 */
export const MAX_CASCADES = 4;

/** Where the slices end, from `near` to `far`: between even steps and even proportions (`even` 0 to 1). */
export function splitsOf(near, far, count, even = 0.25) {
  return Array.from({ length: count }, (_, i) => { const k = (i + 1) / count; return even * (near + (far - near) * k) + (1 - even) * near * (far / near) ** k; });
}

const _eye = new Vector3(), _z = new Vector3(), _x = new Vector3(), _y = new Vector3(), _p = new Vector3(), UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0);

/**
 * The slices of what `camera` sees, as the light sees them. `toward` is the direction to the light. Each: { split (the view distance it ends at), view, projection,
 * matrix (from the camera's own space to the map), frustum, texel (the world size of a texel), depth (the world distance the map's 0 to 1 is), tile [x, y, w, h] }.
 */
export function fitCascades(camera, toward, { cascades = 1, distance = 80, casters = 100, size = 1024 } = {}) {
  const count = Math.max(1, Math.min(MAX_CASCADES, Math.round(cascades))), side = count > 1 ? 2 : 1, inverse = new Matrix4().copy(camera.projectionMatrix).invert();
  // The four corners of the picture, near and far, in the camera's space: every slice is cut from the lines between them.
  const corner = (x, y, z) => new Vector3(x, y, z).applyMatrix4(inverse), rays = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => [corner(x, y, -1), corner(x, y, 1)]);
  const at = (d) => rays.map(([a, b]) => new Vector3().copy(a).lerp(b, (d + a.z) / (a.z - b.z)));
  const near = Math.max(1e-3, camera.near), far = Math.max(near * 1.01, Math.min(distance, camera.far)), splits = splitsOf(Math.max(near, far / 400), far, count);
  _z.copy(toward).normalize(); _x.crossVectors(Math.abs(_z.y) > 0.999 ? SIDE : UP, _z).normalize(); _y.crossVectors(_z, _x);
  return splits.map((split, i) => {
    // A ball round the slice is as big whichever way the camera turns, so the shadow's edges do not swim; and it moves by whole texels.
    const points = [...at(i ? splits[i - 1] : near), ...at(split)], middle = points.reduce((s, p) => s.add(p), new Vector3()).multiplyScalar(1 / 8);
    const radius = Math.ceil(Math.max(...points.map((p) => p.distanceTo(middle))) * 16) / 16, texel = (2 * radius) / (size - 4), reach = radius * (size / (size - 4)), depth = casters + 2 * radius;
    _p.copy(middle).applyMatrix4(camera.matrixWorld);
    const sx = Math.round(_p.dot(_x) / texel) * texel, sy = Math.round(_p.dot(_y) / texel) * texel, sz = _p.dot(_z);
    _eye.set(0, 0, 0).addScaledVector(_x, sx).addScaledVector(_y, sy).addScaledVector(_z, sz + radius + casters);
    const view = new Matrix4().set(_x.x, _x.y, _x.z, -_x.dot(_eye), _y.x, _y.y, _y.z, -_y.dot(_eye), _z.x, _z.y, _z.z, -_z.dot(_eye), 0, 0, 0, 1);
    const projection = new Matrix4().set(1 / reach, 0, 0, 0, 0, 1 / reach, 0, 0, 0, 0, -2 / depth, -1, 0, 0, 0, 1);
    const ox = i % 2, oy = i >> 1, k = 0.5 / side, seen = new Matrix4().multiplyMatrices(projection, view);
    const matrix = new Matrix4().set(k, 0, 0, k + ox / side, 0, k, 0, k + oy / side, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(seen).multiply(camera.matrixWorld);
    return { split, view, projection, matrix, frustum: new Frustum().setFromProjectionMatrix(seen), texel: (2 * reach) / size, depth, tile: [ox * size, oy * size, size, size] };
  });
}
