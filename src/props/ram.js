/**
 * A stick of memory: a dark board with its chips under a finned, chamfered heat spreader, gold contacts along the foot
 * with the key's notch among them, and a light along the top. One unit long, its contacts down, facing ±z.
 *
 *     const ram = createRam(GFX, { glow: '#4dffc4' });
 *     const stick = ram.stick();   // every stick shares one geometry
 *     stick.scale.setScalar(0.133); // its real length, in meters
 *     scene.add(stick);
 *
 * `fine: false` leaves out the fins and the separate contacts, for sticks by the hundred.
 */
const TALL = 0.31;

/** Solid pieces gathered into one geometry, a color to each. */
function gather(GFX) {
  const pos = [], nor = [], col = [];
  const face = (points, color) => {
    const [a, b, c] = points, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
    for (let k = 2; k < points.length; k++) for (const p of [points[0], points[k - 1], points[k]]) { pos.push(...p); nor.push(...n.map((v) => v / l)); col.push(color.r, color.g, color.b); }
  };
  /** An outline ([x, y], counterclockwise) from `z0` to `z1`, its front edge taken in by `bevel`. */
  const plate = (outline, z0, z1, hex, bevel = 0) => {
    const color = new GFX.Color(hex), s = Math.sign(z1 - z0), mid = [0, 1].map((a) => outline.reduce((t, p) => t + p[a], 0) / outline.length);
    const near = outline.map((p) => p.map((v, a) => v - Math.sign(v - mid[a]) * bevel)), zb = z1 - s * bevel, n = outline.length;
    const wind = (points) => (s > 0 ? points : points.slice().reverse());
    face(wind(near.map(([x, y]) => [x, y, z1])), color);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [a, b] = [outline[i], outline[j]], [c, d] = [near[i], near[j]];
      face(wind([[...a, z0], [...b, z0], [...b, zb], [...a, zb]]), color);
      if (bevel) face(wind([[...a, zb], [...b, zb], [...d, z1], [...c, z1]]), color);
    }
  };
  const box = (x0, y0, x1, y1, z0, z1, hex, bevel) => plate([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, hex, bevel);
  return {
    plate, box,
    done() {
      const g = new GFX.BufferGeometry();
      for (const [name, data] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(name, new GFX.BufferAttribute(new Float32Array(data), 3));
      g.computeBoundingSphere();
      return g;
    },
  };
}

export function createRam(GFX, { glow = '#4dffc4', shell = '#1b1d21', plate = '#e9ebe8', fine = true } = {}) {
  const board = gather(GFX), gold = gather(GFX), light = gather(GFX);
  for (const s of [1, -1]) {
    // The board, in two parts either side of the notch.
    for (const [a, b] of [[-0.5, 0.045], [0.06, 0.5]]) board.box(a, 0, b, 0.09, 0, s * 0.005, '#0d2b20');
    board.box(-0.5, 0.08, 0.5, 0.26, 0, s * 0.005, '#0d2b20');
    // The spreader: a chamfered plate, a pale one let into it, and fins.
    const wing = [[-0.485, 0.075], [0.485, 0.075], [0.485, 0.235], [0.44, 0.272], [0.12, 0.272], [0.09, 0.25], [-0.09, 0.25], [-0.12, 0.272], [-0.44, 0.272], [-0.485, 0.235]];
    board.plate(wing, s * 0.005, s * 0.024, shell, 0.004);
    board.plate([[-0.46, 0.1], [-0.2, 0.1], [-0.13, 0.225], [-0.43, 0.225], [-0.46, 0.2]], s * 0.02, s * 0.0275, plate, 0.002);
    board.plate([[0.2, 0.1], [0.46, 0.1], [0.46, 0.2], [0.43, 0.225], [0.13, 0.225]], s * 0.02, s * 0.0275, plate, 0.002);
    for (let i = -3; fine && i <= 3; i++) board.plate([[i * 0.036 - 0.011, 0.1], [i * 0.036 + 0.011, 0.1], [i * 0.036 + 0.011, 0.225], [i * 0.036 - 0.011, 0.225]], s * 0.02, s * 0.031, '#2b2e34', 0.003);
    if (!fine) for (const [a, b] of [[-0.482, 0.045], [0.06, 0.494]]) gold.box(a, 0.004, b, 0.062, s * 0.0045, s * 0.0062, '#e0ac50');
    for (let i = 0; fine && i < 72; i++) {
      const x = -0.482 + i * 0.0136;
      if (x > 0.036 && x < 0.062) continue;
      gold.box(x, 0.004, x + 0.0092, 0.062, s * 0.0045, s * 0.0062, '#ffc861');
    }
    light.plate([[-0.43, 0.268], [0.43, 0.268], [0.4, TALL], [-0.4, TALL]], 0, s * 0.013, '#ffffff', 0.004);
    light.box(-0.175, 0.112, -0.163, 0.214, s * 0.02, s * 0.0262, '#ffffff');
    light.box(0.163, 0.112, 0.175, 0.214, s * 0.02, s * 0.0262, '#ffffff');
  }
  const geometries = [board, gold, light].map((g) => g.done());
  const materials = [
    new GFX.MeshPhysicalMaterial({ name: 'ram board', vertexColors: true, side: GFX.DoubleSide, roughness: 0.36, metalness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    new GFX.MeshStandardMaterial({ name: 'ram contacts', vertexColors: true, side: GFX.DoubleSide, roughness: 0.22, metalness: 1 }),
    new GFX.MeshStandardMaterial({ name: 'ram light', color: new GFX.Color(glow), emissive: new GFX.Color(glow), emissiveIntensity: 1.6, side: GFX.DoubleSide, roughness: 0.4 }),
  ];
  const ram = {
    /** Another stick. */
    stick() {
      const group = new GFX.Group();
      group.name = 'ram';
      geometries.forEach((g, i) => { const mesh = new GFX.Mesh(g, materials[i]); mesh.name = materials[i].name; mesh.castShadow = mesh.receiveShadow = i < 2; group.add(mesh); });
      return group;
    },
    /** How brightly every stick is lit, and its color. */
    setGlow(level, color) { materials[2].emissiveIntensity = level; if (color) { materials[2].color.set(color); materials[2].emissive.set(color); } return ram; },
    dispose() { for (const it of [...geometries, ...materials]) it.dispose(); },
  };
  return ram;
}
