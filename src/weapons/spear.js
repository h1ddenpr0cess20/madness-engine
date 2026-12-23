import { WOOD_SPECIES } from '../textures/wood.js';
import { woodBoardMaterial } from '../props/wood-board.js';
import { HANDS, handlingInfo, handlingOf } from './categories.js';
import { metalMaterial } from './common.js';
import { createPile, random } from './sheets.js';

/**
 * A spear, from the first one anybody makes to one a smith would sign. It stands on its butt at the origin, point up (+y), in meters.
 *
 *     const spear = createSpear(GFX, { head: 'scrap' });
 *     man.hold(spear);                                       // both hands on the shaft
 *     man.hold(createSpear(GFX, { hands: 'one-handed' }));   // in one, for beside a shield
 *
 * The heads (`SPEAR_HEADS`):
 *   hardened  no head at all: the shaft whittled to a point and charred in a fire till it is hard
 *   scrap     a shard of sheet steel in a split in the end of the shaft, lashed with cord
 *   leaf      forged: a leaf blade with a rib down it, on a socket pinned to the shaft
 *   winged    the same, longer, with two lugs under it to stop what it goes into from coming up the shaft
 */
export const SPEAR_HEADS = Object.freeze(['hardened', 'scrap', 'leaf', 'winged']);
export const SPEAR_DIMENSIONS = Object.freeze({ shaftLength: 1.78, shaftDiameter: 0.032, gripLength: 0.62, unit: 'm' });
const HEADS = Object.freeze({ hardened: 0.16, scrap: 0.24, leaf: 0.29, winged: 0.38 });

export function createSpear(GFX, { head = 'leaf', hands = HANDS.TWO, species = 'ash', metal = 'steel', gripColor = '#5b3d28', cordColor = '#b9a27a', seed = 1 } = {}) {
  if (!SPEAR_HEADS.includes(head)) throw new RangeError(`spear: no head ${head}; choose ${SPEAR_HEADS.join(', ')}`);
  if (!Object.hasOwn(WOOD_SPECIES, species)) throw new RangeError(`spear: unknown wood ${species}`);
  const rough = head === 'hardened' || head === 'scrap', L = SPEAR_DIMENSIONS.shaftLength, R = SPEAR_DIMENSIONS.shaftDiameter / 2, long = HEADS[head], total = L + long;
  const pile = createPile(), rnd = random(seed), phase = rnd() * 6;
  // Cut from a sapling, the early ones have its bends and knots still in them; they are straight at the hands.
  const bend = rough ? 0.007 : 0, off = (y) => [bend * Math.sin(y * 3.1 + phase), bend * Math.cos(y * 2.3 + phase * 2)];
  const knots = rough ? Array.from({ length: 6 }, () => [0.1 + rnd() * (L - 0.2), rnd() * 6.28]) : [];
  const tip = head === 'hardened' ? long : 0, rows = rough ? 90 : 24;
  const grain = (p, n, i) => [p[1], (i % 17) / 16 * 0.12];
  pile.sheet('shaft', rows, 16, (u, v) => {
    const y = u * (L + tip), a = -v * Math.PI * 2, [ox, oz] = off(y), point = Math.min(1, Math.max(0, (L + tip - y) / (long * 1.5)));
    let r = R * (1 - 0.1 * u) * (head === 'hardened' ? Math.max(0.04, point ** 0.8) : 1);
    // Whittled in flats toward the point.
    if (head === 'hardened' && point < 1) r *= 1 + 0.05 * Math.cos(a * 6);
    for (const [at, way] of knots) r += 0.0035 * Math.exp(-(((y - at) / 0.012) ** 2)) * Math.max(0, Math.cos(a - way)) ** 3;
    return [ox + Math.cos(a) * r, y, oz + Math.sin(a) * r];
  }, { uv: grain, tint: ([, y]) => { const char = head === 'hardened' ? Math.min(1, Math.max(0, (y - L + 0.1) / 0.16)) : 0, k = 1 - 0.9 * char, b = rough ? 0.86 : 0.8; return [b * k, b * k * 0.96, b * k * 0.9]; } });
  pile.sheet('shaft', 1, 16, (u, v) => { const [x, z] = off(0), r = u * R, a = -v * Math.PI * 2; return [x + Math.cos(a) * r, 0, z + Math.sin(a) * r]; }, { uv: grain });

  /** A blade: `at(t)` gives how wide the half of it is and how thick, up it. */
  const blade = (from, to, at, { n = 24, twist = 0, flat = false } = {}) => {
    for (const m of [1, -1]) {
      pile.sheet('head', n, 4, (u, v) => {
        const y = from + (to - from) * u, [w, t] = at(u), e = v * 2 - 1, z = m * t * (1 - Math.abs(e)), a = twist * u, x = e * w * -m;
        return [x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)];
      }, { flat, uv: (p) => [p[0] * 8, p[1] * 8] });
    }
  };
  if (head === 'scrap') {
    const jag = [[0, 0.3], [0.12, 0.62], [0.2, 1], [0.27, 0.8], [0.45, 0.72], [0.52, 0.82], [0.75, 0.42], [1, 0.01]].map(([t, w]) => [t, w * (0.95 + 0.1 * rnd())]);
    const wide = (u) => { const i = Math.max(1, jag.findIndex(([t]) => t >= u)), [a, p] = jag[i - 1], [b, q] = jag[i]; return p + (q - p) * (u - a) / (b - a); };
    blade(L - 0.1, total, (u) => [0.034 * wide(u) + 0.0004, 0.0036 * Math.min(1, (1 - u) * 4 + 0.1)], { n: 32, twist: 0.12, flat: true });
    for (let k = 0; k < 9; k++) { const y = L - 0.115 + k * 0.0125, [x, z] = off(y); pile.bar('cord', Array.from({ length: 15 }, (_, i) => { const a = i / 14 * Math.PI * 2; return [x + Math.cos(a) * (R + 0.002), y + 0.004 * Math.sin(a * 2 + k) + 0.008 * i / 14, z + Math.sin(a) * (R + 0.002)]; }), 0.0046 + 0.001 * rnd(), { sides: 6 }); }
    pile.bar('cord', [[0.01, L - 0.11, R + 0.004], [0.022, L - 0.16, R + 0.012], [0.017, L - 0.22, R + 0.007]], 0.0028, { sides: 5 });
  } else if (!rough) {
    const winged = head === 'winged', neck = L + 0.075;
    pile.sheet('fittings', 10, 20, (u, v) => { const a = -v * Math.PI * 2, r = R * (1.28 - 0.42 * u) + 0.0025 * Math.exp(-((u / 0.08) ** 2)); return [Math.cos(a) * r, L - 0.1 + u * (neck - L + 0.115), Math.sin(a) * r]; });
    blade(neck - 0.005, total, (u) => [(winged ? 0.031 : 0.034) * Math.max(0.02, Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * u) ** 0.72)) * (1 + 0.1 * (1 - u)), 0.0105 * (1 - 0.8 * u) + 0.0006], { n: 40 });
    for (const m of [1, -1]) {
      pile.dome('fittings', [0, L - 0.06, m * R * 1.18], [0, 0, m], 0.006);
      if (winged) pile.bar('fittings', [[m * R * 0.8, L + 0.01, 0], [m * 0.045, L + 0.018, 0], [m * 0.066, L + 0.036, 0]], (t) => 0.0068 * (1 - 0.62 * t), { sides: 8 });
    }
    // A cap of the same metal on the butt.
    pile.sheet('fittings', 6, 18, (u, v) => { const a = -v * Math.PI * 2, r = R * (0.45 + 0.75 * Math.min(1, u * 2.2)); return [Math.cos(a) * r, -0.012 + u * 0.08, Math.sin(a) * r]; });
  }

  // Where the hands go: in the middle for two, a little behind it for one.
  const two = hands === HANDS.TWO, mid = two ? 0.86 : 0.9, gripBounds = Object.freeze({ bottom: mid - 0.075, top: mid + 0.075 });
  const turns = two ? 34 : 13, from = two ? 0.3 : mid - 0.09, pitch = 0.0145;
  pile.bar('grip', Array.from({ length: turns * 12 + 1 }, (_, i) => { const a = i / 12 * Math.PI * 2, y = from + i / 12 * pitch, [x, z] = off(y); return [x + Math.cos(a) * (R + 0.0002), y, z + Math.sin(a) * (R + 0.0002)]; }), 0.0052, { sides: 5 });

  const shaft = woodBoardMaterial(GFX, species, rough ? 'raw' : 'sanded'), materials = {
    shaft, head: metalMaterial(GFX, 'spear head', rough ? 'iron' : metal), fittings: metalMaterial(GFX, 'spear fittings', metal),
    grip: new GFX.MeshStandardMaterial({ name: 'spear grip', color: gripColor, roughness: 0.82 }), cord: new GFX.MeshStandardMaterial({ name: 'cord', color: cordColor, roughness: 0.95 }),
  };
  const group = new GFX.Group();
  group.name = 'spear';
  for (const mesh of pile.meshes(GFX, materials)) group.add(mesh);
  const reach = total - gripBounds.top, handling = handlingOf({ hands, reach });
  return {
    name: 'spear', group, handling, gripBounds, handleBounds: gripBounds, secondGrip: 0.36, materials, bladeTip: [0, total, 0],
    dimensions: Object.freeze({ overallLength: total, headLength: long, ...SPEAR_DIMENSIONS }),
    setMetal(next) { for (const key of rough ? [] : ['head', 'fittings']) { const m = metalMaterial(GFX, '', next); materials[key].color.copy(m.color); materials[key].roughness = m.roughness; } return this; },
    get info() { return { 'Overall length': `${total.toFixed(2)} m`, 'Head': head, 'Shaft': species, ...handlingInfo(handling, reach) }; },
  };
}
