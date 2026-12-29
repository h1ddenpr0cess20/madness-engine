/**
 * What there is to train with at home, at real size (meters): a barbell, a pair of dumbbells, a kettlebell, a pair of push-up bars, an ab wheel, a hand gripper and a
 * yoga mat. Each is { group, ... } with its middle, where it is held, at the origin.
 *
 *     const bar = createBarbell(GFX, { plates: [0.45, 0.28] });
 *     scene.add(bar.group);                       // it lies along x
 *
 * `part` on a mesh's userData is 'iron', 'steel', 'grip', 'accent' or 'mat', for whoever draws them in a way of their own.
 */
const COLORS = { iron: '#24262b', steel: '#c3c8ce', grip: '#17181b', accent: '#c8362b', mat: '#4f6fa8' };
const LOOK = { iron: { roughness: 0.55, metalness: 0.35 }, steel: { roughness: 0.28, metalness: 1 }, grip: { roughness: 0.9 }, accent: { roughness: 0.6 }, mat: { roughness: 0.95 } };

/** A maker of parts in `colors`: (geometry, part, [x, y, z], [turned about x, y, z]). */
function shop(GFX, colors = {}) {
  const group = new GFX.Group(), materials = {};
  const add = (geometry, part, at = [0, 0, 0], turned = [0, 0, 0], to = group) => {
    materials[part] ??= new GFX.MeshStandardMaterial({ name: `gym ${part}`, color: colors[part] ?? COLORS[part], ...LOOK[part] });
    const mesh = new GFX.Mesh(geometry, materials[part]); mesh.position.set(...at); mesh.rotation.set(...turned); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.part = part; to.add(mesh); return mesh;
  };
  const dispose = () => { group.traverse((m) => m.geometry?.dispose()); for (const m of Object.values(materials)) m.dispose(); group.parent?.remove(group); };
  return { group, add, dispose };
}
const lathe = (GFX, points, round = 40) => new GFX.LatheGeometry(points.map(([r, y]) => new GFX.Vector2(r, y)), round);
/** A bent bar through `points`, `r` thick. */
function bent(GFX, points, r, round = 10) {
  const n = points.length, position = [], normal = [], uv = [], index = [], sub = (a, b) => a.map((v, i) => v - b[i]), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let u = null;
  points.forEach((p, i) => {
    const t = unit(sub(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)])); u = unit(cross(cross(t, u ?? (Math.abs(t[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0])), t)); const w = cross(t, u);
    for (let j = 0; j <= round; j++) { const a = (j / round) * Math.PI * 2, d = u.map((v, c) => v * Math.cos(a) + w[c] * Math.sin(a)); position.push(...p.map((v, c) => v + d[c] * r)); normal.push(...d); uv.push(j / round, i / n); }
  });
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < round; j++) { const a = i * (round + 1) + j, b = a + round + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(position), 3)); g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(normal), 3)); g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(new GFX.BufferAttribute(new Uint16Array(index), 1));
  return g;
}
const arc = (n, at) => Array.from({ length: n + 1 }, (_, i) => at(i / n));

/** Along x. `plates`: how wide each plate on either end is, the innermost first; `length` 2.2 is a full bar. */
export function createBarbell(GFX, { length = 1.9, plates = [0.45, 0.3], colors } = {}) {
  const { group, add, dispose } = shop(GFX, colors), side = [0, 0, Math.PI / 2], inside = length / 2 - 0.36;
  add(new GFX.CylinderGeometry(0.014, 0.014, inside * 2, 18), 'steel', [0, 0, 0], side);
  for (const m of [-1, 1]) {
    add(new GFX.CylinderGeometry(0.025, 0.025, 0.36, 22), 'steel', [m * (inside + 0.18), 0, 0], side); add(new GFX.CylinderGeometry(0.036, 0.036, 0.018, 22), 'steel', [m * inside, 0, 0], side);
    let x = inside + 0.012;
    plates.forEach((d, i) => { const w = 0.03 + 0.045 * d, r = d / 2; add(lathe(GFX, [[0.026, w], [0.07, w], [0.078, w * 0.72], [r * 0.76, w * 0.72], [r * 0.82, w], [r - 0.004, w], [r, w - 0.004], [r, 0.004], [r - 0.004, 0], [r * 0.82, 0], [r * 0.76, w * 0.28], [0.078, w * 0.28], [0.07, 0], [0.026, 0]], 56), i % 2 ? 'accent' : 'iron', [m * x + (m < 0 ? 0 : w), 0, 0], [0, 0, m > 0 ? Math.PI / 2 : Math.PI / 2]).position.x = m > 0 ? x + w : -x; x += w + 0.002; });
    add(new GFX.CylinderGeometry(0.037, 0.037, 0.024, 22), 'accent', [m * (x + 0.012), 0, 0], side);
  }
  return { group, dispose, radius: 0.014, reach: Math.max(...plates) / 2 };
}
/** Its handle along x through the origin: a hexagon of rubber-coated iron at each end. */
export function createDumbbell(GFX, { size = 1, colors } = {}) {
  const { group, add, dispose } = shop(GFX, colors), side = [0, 0, Math.PI / 2], grip = 0.066 * Math.min(1.1, size), r = 0.058 * size, w = 0.076 * size;
  add(new GFX.CylinderGeometry(0.0145, 0.0145, grip * 2 + 0.01, 18), 'steel', [0, 0, 0], side); add(new GFX.CylinderGeometry(0.0165, 0.0165, grip * 1.1, 18), 'steel', [0, 0, 0], side);
  for (const m of [-1, 1]) {
    // (Six flat sides, so that it does not roll away; one of them down.)
    const hex = (from, to, a, b) => { const g = new GFX.CylinderGeometry(m > 0 ? a : b, m > 0 ? b : a, to - from, 6, 1); g.rotateY(Math.PI / 6); return add(g, 'iron', [m * (from + to) / 2, 0, 0], side); };
    hex(grip, grip + 0.01, r, r * 0.84); hex(grip + 0.01, grip + w - 0.01, r, r); hex(grip + w - 0.01, grip + w, r * 0.84, r);
    add(new GFX.CylinderGeometry(r * 0.5, r * 0.5, 0.002, 28), 'accent', [m * (grip + w + 0.0008), 0, 0], side);
  }
  return { group, dispose, radius: 0.0145, girth: r, reach: grip + w, grip };
}
/** Its handle along x through the origin, its bell hanging down from it. */
export function createKettlebell(GFX, { size = 1, colors } = {}) {
  const { group, add, dispose } = shop(GFX, colors), r = 0.092 * size, down = -(r + 0.078 * size);
  const ball = arc(26, (t) => { const a = -Math.PI / 2 + t * Math.PI; return [Math.max(0.0005, Math.cos(a) * r), Math.max(-r * 0.86, Math.sin(a) * r)]; });
  add(lathe(GFX, ball, 48), 'iron', [0, down, 0]); add(new GFX.CylinderGeometry(r * 0.55, r * 0.55, 0.004, 40), 'accent', [0, down, r * 0.985 - 0.012], [Math.PI / 2, 0, 0]);
  const w = 0.066 * size, foot = down + r * 0.72, c = 0.028 * size;
  add(bent(GFX, [[-w * 0.86, foot, 0], [-w * 1.06, foot + 0.03 * size, 0], ...arc(6, (t) => { const a = Math.PI - (t * Math.PI) / 2; return [-w + c + Math.cos(a) * c, -c + Math.sin(a) * c, 0]; }), ...arc(6, (t) => { const a = Math.PI / 2 - (t * Math.PI) / 2; return [w - c + Math.cos(a) * c, -c + Math.sin(a) * c, 0]; }), [w * 1.06, foot + 0.03 * size, 0], [w * 0.86, foot, 0]], 0.0155 * size, 14), 'iron');
  return { group, dispose, radius: 0.0155 * size, down: down - r * 0.86, bell: down, girth: r };
}
/** One of a pair, its grip along z `height` off the floor it stands on. The origin is the middle of the grip. */
export function createPushupBar(GFX, { height = 0.115, colors } = {}) {
  const { group, add, dispose } = shop(GFX, colors), long = 0.1;
  add(new GFX.CylinderGeometry(0.0165, 0.0165, long * 1.5, 18), 'grip', [0, 0, 0], [Math.PI / 2, 0, 0]);
  add(bent(GFX, [[0, -height + 0.012, -long * 1.12], [0, -0.03, -long], ...arc(5, (t) => { const a = Math.PI - (t * Math.PI) / 2; return [0, -0.025 + Math.sin(a) * 0.025, -long + 0.025 + Math.cos(a) * 0.025]; }), ...arc(5, (t) => { const a = Math.PI / 2 - (t * Math.PI) / 2; return [0, -0.025 + Math.sin(a) * 0.025, long - 0.025 + Math.cos(a) * 0.025]; }), [0, -0.03, long], [0, -height + 0.012, long * 1.12]], 0.011, 12), 'steel');
  for (const m of [-1, 1]) add(new GFX.CylinderGeometry(0.013, 0.015, 0.17, 14), 'accent', [0, -height + 0.0135, m * long * 1.12], [0, 0, Math.PI / 2]);
  return { group, dispose, radius: 0.0165, height };
}
/** Its axle along x, a grip either side of the wheel. */
export function createAbWheel(GFX, { colors } = {}) {
  const { group, add, dispose } = shop(GFX, colors), r = 0.095, turned = [0, 0, Math.PI / 2], wheel = new GFX.Group(); group.add(wheel);
  for (const x of [-0.022, 0.022]) { add(lathe(GFX, [[0.02, -0.014], [r * 0.7, -0.012], [r - 0.01, -0.018], [r, -0.008], [r, 0.008], [r - 0.01, 0.018], [r * 0.7, 0.012], [0.02, 0.014]], 48), 'grip', [x, 0, 0], turned, wheel); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(new GFX.CylinderGeometry(0.013, 0.013, 0.082, 14), 'accent', [0, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5], turned, wheel); }
  for (const m of [-1, 1]) { add(new GFX.CylinderGeometry(0.0165, 0.0165, 0.12, 18), 'grip', [m * 0.112, 0, 0], turned); add(new GFX.CylinderGeometry(0.02, 0.02, 0.012, 18), 'accent', [m * 0.178, 0, 0], turned); }
  add(new GFX.CylinderGeometry(0.008, 0.008, 0.2, 12), 'steel', [0, 0, 0], turned);
  return { group, dispose, radius: r, hands: 0.112, /** Rolls it to `z` ahead of where it began. */ roll(z) { wheel.rotation.x = z / r; } };
}
/** Sprung: `squeeze(0..1)` shuts it. Its coil is up, and its two handles run down either side of the origin, across x. */
export function createGripper(GFX, { colors } = {}) {
  const { group, add, dispose } = shop(GFX, colors), coil = [];
  for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 4; coil.push([Math.cos(a) * 0.011, Math.sin(a) * 0.011, (i / 60 - 0.5) * 0.013]); }
  add(bent(GFX, coil, 0.0026, 8), 'steel', [0, 0.055, 0]);
  const arms = [-1, 1].map((m) => { const g = new GFX.Group(); g.position.set(0, 0.055, 0); group.add(g); add(new GFX.CylinderGeometry(0.0026, 0.0026, 0.04, 10), 'steel', [m * 0.008, -0.02, 0], [0, 0, 0], g); add(lathe(GFX, [[0.001, 0.045], [0.0085, 0.043], [0.0098, 0.02], [0.0088, -0.02], [0.0105, -0.046], [0.0085, -0.052], [0.001, -0.053]], 22), 'accent', [m * 0.008, -0.082, 0], [0, 0, 0], g); return [m, g]; });
  const squeeze = (t) => { for (const [m, g] of arms) g.rotation.z = m * (0.3 - 0.25 * t); }; squeeze(0);
  return { group, dispose, squeeze };
}
/** Flat on the floor, along z, its top at the origin. */
export function createYogaMat(GFX, { length = 1.85, width = 0.72, thick = 0.006, colors } = {}) {
  const { group, add, dispose } = shop(GFX, colors);
  add(new GFX.BoxGeometry(width, thick, length), 'mat', [0, -thick / 2, 0]); for (const m of [-1, 1]) add(new GFX.BoxGeometry(width, 0.0012, 0.02), 'accent', [0, 0.0002, m * (length / 2 - 0.05)]);
  return { group, dispose, length, width };
}
