import { fabricate } from '../models/fabricate.js';
import { HANDS, RANGE } from './categories.js';

/**
 * A service rifle, of no army in particular: receiver, stock, handguard, barrel, sights and a curved magazine, with the bolt behind its port.
 * In meters. It lies with its muzzle toward +z and its sights up (+y), the origin where the web of the firing hand goes.
 *
 *     const rifle = createRifle(GFX, { furniture: '#6b6a4f' });
 *     soldier.hold(rifle);                 // a soldier (people/soldier.js) carries it, shoulders it and fires it
 *     rifle.setBolt(1);                    // locked back: it is empty
 *     rifle.muzzle;                        // [x, y, z] of the end of the barrel, for whatever comes out of it
 */
export const RIFLE_DIMENSIONS = Object.freeze({ overallLength: 0.87, barrelDiameter: 0.017, stock: 0.265, unit: 'm' });
export const RIFLE_SPEC = Object.freeze({ name: 'rifle', hands: HANDS.TWO, range: RANGE.RANGED, ...RIFLE_DIMENSIONS });
/** Where it is held and what it rests on, in its own frame. */
export const RIFLE_POINTS = Object.freeze({ grip: Object.freeze([0, -0.045, -0.006]), forend: Object.freeze([0, 0.012, 0.27]), butt: Object.freeze([0, 0.004, -0.265]), sights: Object.freeze([0, 0.103, 0.02]), muzzle: Object.freeze([0, 0.036, 0.605]) });

const HEX = /^#[\da-f]{6}$/i;

export function createRifle(GFX, { furniture = '#2b2c2a', metal = '#25272a', magazine = true } = {}) {
  for (const [k, v] of Object.entries({ furniture, metal })) if (!HEX.test(v)) throw new TypeError(`rifle: ${k} must be a six-digit hex color`);
  const group = new GFX.Group(), materials = {
    furniture: new GFX.MeshStandardMaterial({ name: 'rifle furniture', color: furniture, roughness: 0.62 }), receiver: new GFX.MeshStandardMaterial({ name: 'rifle receiver', color: metal, roughness: 0.5, metalness: 0.55 }),
    steel: new GFX.MeshStandardMaterial({ name: 'rifle steel', color: '#5c5f63', roughness: 0.3, metalness: 0.95 }), rubber: new GFX.MeshStandardMaterial({ name: 'rifle rubber', color: '#161617', roughness: 0.9 }),
    glass: new GFX.MeshPhysicalMaterial({ name: 'rifle glass', color: '#2a1f3a', roughness: 0.08, clearcoat: 1 }),
  };
  group.name = 'rifle';
  const { put, slab, rod, box, gather, dispose } = fabricate(GFX, group, materials);

  // The receiver, lower and upper, and the magazine's well.
  slab('lower receiver', [[-0.052, 0.018], [-0.05, -0.004], [-0.026, -0.012], [0.03, -0.014], [0.05, -0.03], [0.054, -0.052], [0.122, -0.044], [0.124, 0.018]], 0.026, 'receiver');
  slab('upper receiver', [[-0.052, 0.018], [-0.052, 0.048], [-0.044, 0.056], [0.14, 0.056], [0.146, 0.05], [0.146, 0.022], [0.132, 0.018]], 0.03, 'receiver', { bevel: 0.004 });
  for (const m of [-1, 1]) for (const [z, y] of [[-0.036, 0.008], [0.108, 0.006], [0.022, 0.002], [0.03, 0.01]]) { const g = new GFX.CylinderGeometry(0.0032, 0.0032, 0.0022, 12); g.rotateZ(Math.PI / 2); g.translate(m * 0.0136, y, z); put('pin', g, 'steel'); }
  // The port on the right, the bolt in it, its handle behind.
  box('ejection port', [-0.0145, 0.038, 0.072], [0.0024, 0.015, 0.062], 'rubber');
  const bolt = new GFX.Group(); group.add(bolt); rod('bolt', 0.045, 0.099, 0.0072, 0.038, 'steel', { x: -0.0085, parent: bolt });
  slab('port cover', [[0.04, 0.0285], [0.104, 0.0285], [0.104, 0.0265], [0.04, 0.0265]], 0.035, 'receiver', { bevel: 0.0006 });
  slab('charging handle', [[-0.068, 0.047], [-0.05, 0.047], [-0.05, 0.055], [-0.064, 0.055]], 0.042, 'receiver', { bevel: 0.0015 });
  slab('forward assist', [[-0.018, 0.028], [0.006, 0.031], [0.006, 0.043], [-0.018, 0.046]], 0.038, 'receiver', { bevel: 0.003 });
  slab('selector', [[-0.01, 0.0035], [0.012, 0.0055], [0.012, 0.0105], [-0.01, 0.0115]], 0.031, 'steel', { bevel: 0.0008 });

  // The rail along the top of all of it.
  box('rail', [0, 0.0585, 0.17], [0.0152, 0.005, 0.44], 'receiver');
  for (let i = 0; i < 44; i++) box('rail tooth', [0, 0.0628, -0.045 + i * 0.01], [0.021, 0.0042, 0.0052], 'receiver');

  // The grip, the guard and the trigger.
  slab('pistol grip', [[-0.02, -0.006], [0.017, -0.008], [0.011, -0.03], [0.006, -0.04], [0.002, -0.052], [-0.004, -0.064], [-0.013, -0.098], [-0.046, -0.094], [-0.038, -0.066], [-0.03, -0.03]], 0.0255, 'furniture', { bevel: 0.0062 });
  slab('trigger guard', [[0.014, -0.012], [0.016, -0.034], [0.022, -0.04], [0.052, -0.04], [0.052, -0.0368], [0.0238, -0.0368], [0.0194, -0.0328], [0.0176, -0.012]], 0.0115, 'receiver', { bevel: 0.0008 });
  slab('trigger', [[0.03, -0.01], [0.038, -0.01], [0.0355, -0.02], [0.038, -0.03], [0.0345, -0.031], [0.0315, -0.021]], 0.0072, 'steel', { bevel: 0.0008 });

  // The magazine: it curves, and is ribbed.
  let mag = null;
  if (magazine) {
    mag = new GFX.Group(); mag.name = 'magazine'; group.add(mag);
    const curve = (t, z) => [z + 0.034 * t * t, -0.03 - 0.142 * t], front = [], behind = []; for (let i = 0; i <= 9; i++) { front.push(curve(i / 9, 0.117)); behind.push(curve(i / 9, 0.06)); }
    slab('magazine body', [...behind, ...front.reverse()], 0.021, 'furniture', { bevel: 0.002, parent: mag });
    for (let i = 3; i < 9; i++) { const [a, y] = curve(i / 9, 0.066), [b] = curve(i / 9, 0.111); slab('magazine rib', [[a, y], [b, y], [b, y + 0.004], [a, y + 0.004]], 0.0235, 'furniture', { bevel: 0.001, parent: mag }); }
    const [z0, y0] = curve(1, 0.056), [z1] = curve(1, 0.121); slab('magazine foot', [[z0, y0], [z1, y0], [z1, y0 - 0.007], [z0, y0 - 0.007]], 0.026, 'rubber', { bevel: 0.0018, parent: mag });
  }

  // The stock on its tube.
  rod('buffer tube', -0.215, -0.05, 0.0145, 0.036, 'receiver');
  slab('stock', [[-0.258, 0.056], [-0.262, 0.05], [-0.262, -0.068], [-0.256, -0.074], [-0.238, -0.072], [-0.2, -0.018], [-0.13, 0.008], [-0.1, 0.012], [-0.098, 0.05], [-0.104, 0.058]], 0.036, 'furniture', { bevel: 0.0055 });
  slab('butt pad', [[-0.268, 0.055], [-0.27, 0.046], [-0.27, -0.064], [-0.266, -0.073], [-0.258, -0.074], [-0.258, 0.056]], 0.038, 'rubber', { bevel: 0.003 });
  for (const y of [-0.05, -0.034, -0.018, -0.002, 0.014, 0.03, 0.044]) box('butt groove', [0, y, -0.2705], [0.031, 0.0035, 0.0018], 'receiver');

  // The handguard, eight-sided, slotted; the barrel through it, the gas block, the brake.
  { const g = new GFX.CylinderGeometry(0.0268, 0.0268, 0.24, 8); g.rotateY(Math.PI / 8); g.rotateX(Math.PI / 2); g.scale(0.94, 1, 1); g.translate(0, 0.036, 0.268); const flat = g.toNonIndexed(); flat.computeVertexNormals(); put('handguard', flat, 'furniture'); }
  for (const m of [-1, 1]) for (let i = 0; i < 6; i++) { box('handguard slot', [m * 0.0234, 0.036, 0.178 + i * 0.036], [0.0022, 0.0085, 0.025], 'rubber'); }
  for (let i = 0; i < 6; i++) box('handguard slot', [0, 0.0106, 0.178 + i * 0.036], [0.009, 0.0022, 0.025], 'rubber');
  rod('barrel nut', 0.142, 0.152, 0.0285, 0.036, 'receiver', { sides: 24 });
  rod('barrel', 0.38, 0.56, 0.0085, 0.036, 'steel');
  slab('gas block', [[0.392, 0.024], [0.424, 0.024], [0.424, 0.05], [0.416, 0.056], [0.392, 0.056]], 0.022, 'receiver', { bevel: 0.002 });
  rod('muzzle brake', 0.548, 0.605, 0.0115, 0.036, 'receiver');
  for (let i = 0; i < 3; i++) for (const m of [-1, 1]) box('brake slot', [m * 0.0104, 0.036, 0.563 + i * 0.014], [0.003, 0.009, 0.0062], 'rubber');
  rod('bore', 0.6, 0.6056, 0.0042, 0.036, 'rubber');

  // The sight: a tube with a lens in each end, on its mount; and one of iron folded in front.
  slab('sight mount', [[-0.004, 0.064], [0.052, 0.064], [0.046, 0.084], [0.002, 0.084]], 0.018, 'receiver', { bevel: 0.0014 });
  rod('sight tube', -0.012, 0.062, 0.0185, 0.103, 'receiver', { sides: 28 });
  for (const [a, b] of [[-0.016, -0.006], [0.054, 0.068]]) rod('sight ring', a, b, 0.0205, 0.103, 'rubber', { sides: 28 });
  for (const z of [-0.0165, 0.0675]) rod('sight lens', z, z + 0.001, 0.0162, 0.103, 'glass', { sides: 28 });
  { const g = new GFX.CylinderGeometry(0.0072, 0.0072, 0.012, 16); g.rotateZ(Math.PI / 2); g.translate(-0.023, 0.103, 0.026); put('sight knob', g, 'receiver'); }
  slab('front sight', [[0.36, 0.064], [0.384, 0.064], [0.381, 0.078], [0.363, 0.072]], 0.014, 'receiver', { bevel: 0.0012 });

  gather();
  return {
    group, spec: RIFLE_SPEC, points: RIFLE_POINTS, muzzle: [...RIFLE_POINTS.muzzle], gripBounds: Object.freeze({ bottom: 0, top: 0 }), handling: Object.freeze({ hands: HANDS.TWO, range: RANGE.RANGED }),
    get magazine() { return mag; },
    /** How far back the bolt is, 0 to 1. */
    setBolt(v) { bolt.position.z = -0.034 * Math.min(1, Math.max(0, v)); },
    setColors({ furniture: f, metal: m } = {}) { if (f) materials.furniture.color.set(f); if (m) materials.receiver.color.set(m); },
    dispose() { group.parent?.remove(group); dispose(); },
  };
}
