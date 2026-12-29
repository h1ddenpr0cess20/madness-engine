import { fabricate } from '../models/fabricate.js';

/**
 * A main battle tank, no army's in particular: hull, skirts, seven road wheels a side in real track, a turret that turns and a gun that goes up
 * and down. Real size, in meters, standing on y = 0 and facing +z.
 *
 *     const tank = createTank(GFX, { color: '#5d6148' });
 *     tank.aim(0.4, 0.05);      // the turret to his left, the gun up a little
 *     tank.roll(1.2);           // on by so many meters: its wheels and its tracks (it is for you to move it)
 *     tank.kick(1);             // the gun run back, 1, to its place again, 0
 *     tank.muzzle();            // where the end of the gun is and which way it points, in the world
 */
export const TANK_DIMENSIONS = Object.freeze({ length: 7.4, width: 3.6, height: 2.45, gun: 5.1, unit: 'm' });
const HEX = /^#[\da-f]{6}$/i, WHEELS = 7, LINK = 0.158, OUT = 1;

export function createTank(GFX, { color = '#5d6148', dirt = '#4a3f30' } = {}) {
  for (const [k, v] of Object.entries({ color, dirt })) if (!HEX.test(v)) throw new TypeError(`tank: ${k} must be a six-digit hex color`);
  const group = new GFX.Group(), hull = new GFX.Group(), turret = new GFX.Group(), gun = new GFX.Group(), tube = new GFX.Group(), wheels = [];
  group.name = 'tank'; group.add(hull, turret); turret.position.set(0, 1.52, 0.15); turret.add(gun); gun.position.set(0, 0.36, 1.25); gun.add(tube);
  const M = (name, o) => new GFX.MeshStandardMaterial({ name: `tank ${name}`, ...o }), F = fabricate(GFX, hull, {
    armor: M('armor', { color, roughness: 0.78, metalness: 0.15 }), skirt: M('skirt', { color: new GFX.Color(color).lerp(new GFX.Color(dirt), 0.4), roughness: 0.88 }), steel: M('steel', { color: '#5a5652', roughness: 0.5, metalness: 0.8 }),
    track: M('track', { color: new GFX.Color('#2f2c29').lerp(new GFX.Color(dirt), 0.35), roughness: 0.85, metalness: 0.35 }), dark: M('dark', { color: '#1a1b1a', roughness: 0.8 }), glass: new GFX.MeshPhysicalMaterial({ name: 'tank glass', color: '#1c2a30', roughness: 0.1, clearcoat: 1 }), canvas: M('canvas', { color: '#6d6448', roughness: 0.97 }),
  });
  const { put, slab, rod, wheel, box } = F;

  // The hull between the tracks, its glacis; the deck over them.
  slab('hull', [[3.25, 0.98], [3.05, 0.62], [2.5, 0.42], [-3.2, 0.42], [-3.45, 0.75], [-3.45, 1.2], [3.0, 1.2]], 2.3, 'armor', { bevel: 0.03 });
  slab('deck', [[3.42, 1.06], [3.34, 1.0], [-3.5, 1.0], [-3.55, 1.1], [-3.5, 1.5], [-0.8, 1.52], [1.5, 1.52]], 3.42, 'armor', { bevel: 0.035 });
  for (const m of [-1, 1]) {
    for (let i = 0; i < 6; i++) { const z = 3.02 - i * 1.07; slab('skirt', [[z, 1.2], [z, i ? 0.66 : 0.82], [z - 0.12, 0.6], [z - 1.02, 0.6], [z - 1.04, 0.64], [z - 1.04, 1.2]], 0.055, 'skirt', { x: m * 1.78, bevel: 0.012 }); for (const y of [0.74, 1.1]) for (const o of [0.14, 0.9]) wheel('bolt', [m * 1.812, y, z - o], 0.022, 0.02, 'steel', { sides: 8 }); }
    slab('mudguard', [[3.42, 1.14], [3.66, 1.0], [3.72, 0.78], [3.69, 0.77], [3.62, 0.96], [3.4, 1.08]], 0.62, 'skirt', { x: m * 1.42, bevel: 0.008 });
    // Lamps behind their guards, hooks and shackles.
    rod('lamp', 3.1, 3.24, 0.085, 1.2, 'dark', { x: m * 1.22 }); rod('lamp glass', 3.235, 3.245, 0.074, 1.2, 'glass', { x: m * 1.22 });
    for (const o of [-0.12, 0.12]) box('lamp guard', [m * 1.22 + o, 1.23, 3.16], [0.018, 0.2, 0.24], 'steel');
    for (const z of [3.14, -3.44]) { const g = new GFX.TorusGeometry(0.075, 0.02, 8, 18); g.rotateY(Math.PI / 2); g.translate(m * 0.78, 0.74, z + Math.sign(z) * 0.05); put('shackle', g, 'steel'); }
    box('tool box', [m * 1.45, 1.62, -1.9], [0.42, 0.2, 1.2], 'armor'); box('tool lid', [m * 1.45, 1.73, -1.9], [0.44, 0.02, 1.22], 'armor');
    rod('exhaust', -3.62, -3.4, 0.09, 1.28, 'steel', { x: m * 0.85 });
    // The running gear: wheels in pairs with rubber on them, the toothed one behind.
    for (let i = 0; i < WHEELS; i++) {
      const w = new GFX.Group(); w.position.set(m * 1.42, 0.4, 2.35 - i * 0.77); hull.add(w); wheels.push([w, 0.33]);
      for (const o of [-0.16, 0.16]) { wheel('tire', [o, 0, 0], 0.33, 0.13, 'dark', { parent: w }); wheel('disc', [o + Math.sign(o) * 0.008, 0, 0], 0.255, 0.13, 'skirt', { parent: w }); }
      wheel('hub', [m * 0.235, 0, 0], 0.088, 0.05, 'armor', { parent: w, sides: 16 }); for (let b = 0; b < 8; b++) wheel('hub bolt', [m * 0.236, 0.155 * Math.cos(b * Math.PI / 4), 0.155 * Math.sin(b * Math.PI / 4)], 0.017, 0.02, 'steel', { parent: w, sides: 6 });
    }
    for (const [z, y, r] of [[3.08, 0.66, 0.27], [-3.12, 0.66, 0.29]]) { const w = new GFX.Group(); w.position.set(m * 1.42, y, z); hull.add(w); wheels.push([w, r]); for (const o of [-0.17, 0.17]) { wheel('sprocket', [o, 0, 0], r - 0.02, 0.06, 'skirt', { parent: w }); if (z < 0) for (let b = 0; b < 11; b++) box('tooth', [o, (r + 0.012) * Math.cos(b * Math.PI / 5.5), (r + 0.012) * Math.sin(b * Math.PI / 5.5)], [0.05, 0.06, 0.055], 'steel', { parent: w, turn: [b * Math.PI / 5.5, 0, 0] }); } wheel('axle', [0, 0, 0], 0.1, 0.44, 'skirt', { parent: w, sides: 14 }); }
  }
  // What the driver looks out of, the grilles over the engine.
  slab('driver hatch', [[2.1, 1.5], [1.35, 1.52], [1.35, 1.575], [2.0, 1.565]], 0.72, 'armor', { bevel: 0.012 }); for (const x of [-0.22, 0, 0.22]) box('periscope', [x, 1.55, 2.16], [0.15, 0.07, 0.06], 'glass');
  for (let i = 0; i < 9; i++) for (const m of [-1, 1]) box('grille', [m * 0.62, 1.535, -1.75 - i * 0.17], [0.92, 0.03, 0.07], 'dark');

  // The track, a chain of shoes round its wheels.
  const path = (() => {
    const P = [], arc = (z, y, r, a, b, n) => { for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n; P.push([z + r * Math.cos(t), y + r * Math.sin(t)]); } };
    arc(3.08, 0.66, 0.31, Math.PI / 2, -0.95, 12); arc(2.35, 0.4, 0.37, -1.05, -Math.PI / 2, 4); arc(-2.27, 0.4, 0.37, -Math.PI / 2, -2.05, 4); arc(-3.12, 0.66, 0.33, -2.2, -3 * Math.PI / 2, 12);
    // (Along the top it sags between what carries it.)
    for (let i = 1; i < 24; i++) { const t = i / 24; P.push([-3.12 + 6.2 * t, 0.985 - 0.018 * t - 0.035 * Math.abs(Math.sin(t * Math.PI * 3))]); }
    const at = [0]; for (let i = 1; i <= P.length; i++) at.push(at[i - 1] + Math.hypot(P[i % P.length][0] - P[i - 1][0], P[i % P.length][1] - P[i - 1][1]));
    return { long: at.at(-1), on(d) { d = ((d % at.at(-1)) + at.at(-1)) % at.at(-1); let i = 0; while (at[i + 1] < d) i++; const u = (d - at[i]) / (at[i + 1] - at[i]), a = P[i], b = P[(i + 1) % P.length]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, Math.atan2(b[1] - a[1], b[0] - a[0])]; } };
  })();
  const links = Math.round(path.long / LINK), step = path.long / links, tracks = [];
  // One shoe: its plate, the bar it bites with and the horn that runs between the wheels, [across, out from the wheels, along].
  const SHOE = [[new GFX.BoxGeometry(0.6, 0.045, step * 0.86), 0], [new GFX.BoxGeometry(0.56, 0.035, 0.04), 0.036], [new GFX.BoxGeometry(0.05, 0.09, 0.06), -0.06]].map(([g, out]) => { const p = g.attributes.position.array.slice(), n = g.attributes.normal.array.slice(), index = [...g.index.array]; for (let i = 1; i < p.length; i += 3) p[i] += out; g.dispose(); return { p, n, index }; });
  for (const m of [-1, 1]) {
    const g = new GFX.BufferGeometry(), index = []; let at = 0;
    for (let i = 0; i < links; i++) for (const part of SHOE) { for (const v of part.index) index.push(v + at); at += part.p.length / 3; }
    g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(at * 3), 3)); g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(at * 3), 3)); g.setIndex(index);
    { const m2 = put('track', g, 'track'); m2.frustumCulled = false; m2.userData.moves = true; } tracks.push([g, m * 1.42]);
  }
  let gone = 0;
  function lay() {
    for (const [g, x] of tracks) {
      const P = g.attributes.position.array, N = g.attributes.normal.array; let o = 0;
      for (let i = 0; i < links; i++) {
        // (The path goes round by the front and down, so what is out from the wheels is on its left.)
        const [z, y, a] = path.on(i * step + gone), c = Math.cos(a), d = Math.sin(a);
        for (const { p, n } of SHOE) for (let v = 0; v < p.length; v += 3, o += 3) { P[o] = x + p[v]; P[o + 1] = y + p[v + 1] * OUT * c + p[v + 2] * d; P[o + 2] = z - p[v + 1] * OUT * d + p[v + 2] * c; N[o] = n[v]; N[o + 1] = n[v + 1] * OUT * c + n[v + 2] * d; N[o + 2] = -n[v + 1] * OUT * d + n[v + 2] * c; }
      }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    }
  }

  // The turret: wedge cheeks, a bustle with a rack of what they own on it.
  const on = { parent: turret };
  slab('turret', [[1.35, 0.16], [1.72, 0.34], [1.3, 0.72], [-1.55, 0.78], [-1.7, 0.6], [-1.62, 0.2], [-0.9, 0.06], [1.0, 0.06]], 1.5, 'armor', { bevel: 0.03, ...on });
  for (const m of [-1, 1]) {
    slab('cheek', [[1.25, 0.14], [1.98, 0.36], [1.2, 0.72], [-0.3, 0.76], [-0.3, 0.1]], 0.72, 'armor', { x: m * 0.86, bevel: 0.04, ...on }); slab('side', [[-0.25, 0.1], [-0.25, 0.75], [-1.5, 0.74], [-1.62, 0.6], [-1.55, 0.22]], 0.5, 'armor', { x: m * 0.95, bevel: 0.04, ...on });
    for (let i = 0; i < 4; i++) { const g = new GFX.CylinderGeometry(0.045, 0.045, 0.24, 14); g.rotateX(0.7); g.rotateY(m * (0.5 + i * 0.12)); g.translate(m * 1.27, 0.55, 0.45 - i * 0.12); put('smoke tube', g, 'dark', turret); }
    for (const y of [0.22, 0.44, 0.66]) box('rack', [m * 1.12, y, -2.0], [0.03, 0.03, 0.78], 'steel', on); box('rack end', [m * 1.12, 0.44, -2.38], [0.035, 0.5, 0.035], 'steel', on);
    const g = new GFX.CylinderGeometry(0.008, 0.014, 1.9, 6); g.translate(m * 0.7, 1.68, -1.35); put('aerial', g, 'dark', turret);
  }
  for (const y of [0.22, 0.44, 0.66]) box('rack', [0, y, -2.38], [2.26, 0.03, 0.03], 'steel', on); box('rack floor', [0, 0.2, -2.0], [2.2, 0.02, 0.74], 'steel', on);
  for (const [x, r, w] of [[-0.7, 0.17, 0.7], [0.12, 0.2, 0.8], [0.82, 0.15, 0.5]]) wheel('bedroll', [x, 0.22 + r, -1.98], r, w, 'canvas', on); box('ammo box', [-0.25, 0.66, -2.0], [0.4, 0.2, 0.26], 'armor', on);
  for (const [x, z, r] of [[-0.48, -0.3, 0.38], [0.5, -0.25, 0.33]]) { const g = new GFX.CylinderGeometry(r, r + 0.05, 0.16, 28); g.translate(x, 0.82, z); put('cupola', g, 'armor', turret); const h = new GFX.CylinderGeometry(r - 0.07, r - 0.07, 0.05, 24); h.translate(x, 0.92, z); put('hatch', h, 'armor', turret); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; box('periscope', [x + Math.sin(a) * (r + 0.01), 0.86, z + Math.cos(a) * (r + 0.01)], [0.13, 0.07, 0.05], 'glass', { turn: [0, a, 0], ...on }); } }
  box('sight', [0.55, 0.86, 0.62], [0.34, 0.24, 0.4], 'armor', on); box('sight glass', [0.55, 0.88, 0.825], [0.24, 0.12, 0.01], 'glass', on);
  { const mg = { parent: turret, x: -0.48 }; rod('machine gun', -0.05, 0.95, 0.02, 1.16, 'dark', mg); slab('machine gun', [[-0.35, 1.1], [0.12, 1.1], [0.12, 1.22], [-0.35, 1.22]], 0.1, 'dark', { bevel: 0.01, ...mg }); box('mount', [-0.48, 1.0, -0.1], [0.06, 0.24, 0.1], 'steel', on); box('ammo box', [-0.32, 1.15, -0.1], [0.16, 0.18, 0.28], 'armor', on); }

  // The gun: its mantlet, the tube in its sleeves, the bore evacuator, the bell at the end.
  slab('mantlet', [[-0.2, -0.24], [0.42, -0.2], [0.55, 0], [0.42, 0.22], [-0.2, 0.28]], 0.66, 'armor', { bevel: 0.05, parent: gun });
  const L = TANK_DIMENSIONS.gun, on2 = { parent: tube, sides: 26 };
  rod('barrel', 0.3, L, 0.083, 0, 'armor', { ...on2, r1: 0.074 }); for (const [a, b] of [[0.5, 1.4], [1.44, 2.1], [3.0, 3.8], [3.84, 4.75]]) rod('sleeve', a, b, 0.1, 0, 'armor', { ...on2, r1: 0.096 }); rod('evacuator', 2.14, 2.96, 0.145, 0, 'armor', on2); rod('collar', L - 0.16, L, 0.094, 0, 'steel', on2); rod('bore', L - 0.02, L + 0.002, 0.06, 0, 'dark', on2);
  box('coaxial', [0.24, 0.05, 0.52], [0.05, 0.05, 0.12], 'dark', { parent: gun });

  F.gather();
  lay();
  return {
    group, turret, gun, dimensions: TANK_DIMENSIONS,
    /** The turret `turned` to its left, and the gun up by `raised`, in radians. */
    aim(turned = 0, raised = 0) { turret.rotation.y = turned; gun.rotation.x = -Math.min(0.35, Math.max(-0.16, raised)); },
    /** On by `meters` (back, if less than nothing). */
    roll(meters) { gone += meters; for (const [w, r] of wheels) w.rotation.x += meters / r; lay(); },
    kick(v) { tube.position.z = -0.42 * Math.min(1, Math.max(0, v)); },
    muzzle() { tube.updateWorldMatrix(true, false); const at = new GFX.Vector3(0, 0, L).applyMatrix4(tube.matrixWorld), to = new GFX.Vector3(0, 0, L + 1).applyMatrix4(tube.matrixWorld).sub(at); return { at: at.toArray(), dir: to.toArray() }; },
    setColor(c) { hull.traverse((o) => { if (o.material?.name === 'tank armor') o.material.color.set(c); }); },
    dispose() { group.parent?.remove(group); F.dispose(); },
  };
}
