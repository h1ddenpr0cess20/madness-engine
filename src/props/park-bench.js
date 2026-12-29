/**
 * A park bench, facing +z: five walnut slats on two iron battens for the seat;
 * three slats on iron uprights for the back, leaning back at a real angle; a
 * cast-iron A-frame at each end with a stretcher.
 *
 *     const { group } = createParkBench(GFX, { rise: 0.85 });   // `rise`: how high the back is, 0.8 to 0.95 m
 */
import { woodTexture } from '../textures/wood.js';

/** The library's photograph-backed walnut, raw: one repeat of its map is a meter, so the grain runs on through the bench. */
function benchWood(GFX) {
  const { map, bump } = woodTexture(GFX, 'walnut', 'raw');
  return new GFX.MeshStandardMaterial({ name: 'bench walnut', color: '#ffffff', map, bumpMap: bump, bumpScale: 1.2, roughness: 0.78 });
}

/** A box put at `at` and turned by `rot`, its texture running along its length in the world (one repeat a meter). */
function slat(GFX, group, size, material, at, rot = [0, 0, 0]) {
  const geometry = new GFX.BoxGeometry(...size);
  const p = geometry.attributes.position, n = geometry.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + at[0], y = p.getY(i) + at[1], z = p.getZ(i) + at[2];
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    uv.set(ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y], 2 * i);
  }
  geometry.setAttribute('uv', new GFX.BufferAttribute(uv, 2));
  const mesh = new GFX.Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.rotation.set(...rot);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

/** A round iron rod from `a` to `b`, radius `r`. */
function rod(GFX, group, a, b, r, material) {
  const from = new GFX.Vector3(...a), to = new GFX.Vector3(...b), along = to.clone().sub(from);
  const mesh = new GFX.Mesh(new GFX.CylinderGeometry(r, r, along.length(), 10), material);
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new GFX.Vector3(0, 1, 0), along.normalize());
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

export function createParkBench(GFX, { rise = 0.8 } = {}) {
  const group = new GFX.Group();
  group.name = 'park bench';
  const wood = benchWood(GFX);
  const iron = new GFX.MeshStandardMaterial({ color: new GFX.Color('#1a1e1a'), metalness: 0.6, roughness: 0.4 });
  const seatY = 0.46, seatZ = -0.2, lean = 0.22, backTop = Math.min(0.95, Math.max(0.8, rise));

  // The seat: five slats across, spaced, on two battens beneath.
  for (let i = 0; i < 5; i++) slat(GFX, group, [1.0, 0.04, 0.07], wood, [0, seatY, -0.18 + i * 0.09]);
  for (const z of [-0.12, 0.12]) slat(GFX, group, [0.96, 0.03, 0.035], iron, [0, seatY - 0.035, z]);

  // The back: three slats spread evenly up it, each leaning back on the same line as the uprights.
  const backZ = (y) => seatZ - (y - seatY) * Math.tan(lean);
  const lo = seatY + 0.14, hi = backTop - 0.05;
  for (let i = 0; i < 3; i++) {
    const y = lo + ((hi - lo) * i) / 2;
    slat(GFX, group, [1.0, 0.07, 0.03], wood, [0, y, backZ(y)], [-lean, 0, 0]);
  }

  // Each end: an A-frame of cast iron, the back upright continuing it, and a stretcher low down.
  for (const x of [-0.44, 0.44]) {
    rod(GFX, group, [x, 0, 0.2], [x, seatY, 0.1], 0.022, iron);
    rod(GFX, group, [x, 0, -0.2], [x, seatY, seatZ + 0.04], 0.022, iron);
    rod(GFX, group, [x, seatY, seatZ], [x, backTop, backZ(backTop)], 0.02, iron);
    rod(GFX, group, [x, 0.14, -0.2], [x, 0.14, 0.2], 0.014, iron);
  }
  return { group };
}

export const assetViewer = Object.freeze({
  id: 'park-bench',
  name: 'Park bench (walnut slats, iron ends)',
  category: 'Props',
  group: 'street',
  options: {},
  build: ({ GFX, ...options }) => createParkBench(GFX, options),
});
