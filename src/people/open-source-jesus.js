/**
 * Open Source Jesus: Paint Guy (paint.js) in an off-white robe and a red mantle, with long hair, sandals and a ring of gold. His head is
 * the painting's, its beard let grow; what he wears is laid round him by scripts/open-source-jesus/bake.mjs and painted in the same washes.
 *
 *     const jesus = createOpenSourceJesus(GFX);
 *     scene.add(jesus.group);
 *     jesus.setPixelRatio(renderer.getPixelRatio()).pose({ clip: 'walk', time });   // every frame
 *
 * How he moves and what he can use is drawn.js's, his paint drawn/watercolor.js's.
 */
import { createDrawnFigure } from './drawn.js';
import { watercolor } from './drawn/watercolor.js';
import * as own from './open-source-jesus/data.js';
import { PAINT_LOOK, face } from './paint.js';
import * as paint from './paint/data.js';

/** His colors (sRGB), each as deep as its wash dries: it is a tint of itself where the wash is thin (the robe is hardly more than the paper). */
export const OPEN_SOURCE_JESUS_LOOK = Object.freeze({
  skin: '#c08d63', beard: '#4a3226', hair: '#5d3c29', brush: '#3b2d27', mouth: '#1d1415',
  robe: '#8d8894', mantle: '#97312b', gold: '#b5852f', strap: '#6a4630', sole: '#54392a', ink: '#1a1617',
});

/** What of Paint Guy's he is made of, and what each is painted as if not as his was. His t-shirt and trousers are not under the robe. */
const KEPT = {
  face: null, 'face lining': null, 'pen marks': null, neck: null, 'arm left': null, 'arm right': null, 'eye L': null, 'eye R': null, mouth: null,
  'arm marks left': null, 'arm marks right': null, 'shoe left': 'foot', 'shoe right': 'foot', 'sole left': null, 'sole right': null,
};
const NAMES = { 'shoe left': 'foot left', 'shoe right': 'foot right' };
const data = {
  BONES: paint.BONES, FINGERS: paint.FINGERS, BOUNDS: own.BOUNDS,
  PARTS: [...paint.PARTS.filter((p) => p.name in KEPT).map((p) => ({ ...p, name: NAMES[p.name] ?? p.name, material: KEPT[p.name] ?? p.material, bounds: paint.BOUNDS })), ...own.PARTS],
};

/** What the arms are kept out of, and measured off (the face first: the head is measured off it). */
const SOLID = ['face', 'neck', 'robe', 'arm left', 'arm right'];

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/**
 * His skirts on a motorcycle: hitched up to the saddle between his legs, before and behind, and hanging close round each of them outside
 * that. Each point goes with the leg it is over, and the hitched ones with his hips.
 */
function astride(data, skeleton) {
  if (!/^(robe|trim|mantle)/.test(data.name)) return data;
  const { index, pivots } = skeleton, position = data.position.slice(), skinIndex = data.skinIndex.slice(), skinWeight = data.skinWeight.slice();
  const [hips, hip, knee, ankle] = ['hips', 'thighL', 'shinL', 'footL'].map((n) => pivots[index.get(n)]);
  for (let v = 0; v < data.count; v++) {
    const [x, y, z] = position.subarray(v * 3, v * 3 + 3), own = Array.from(skinIndex.subarray(v * 4, v * 4 + 4));
    // (Not his cuffs, which hang as low as his hips do.)
    if (y > 0.97 || own.some((b, k) => skinWeight[v * 4 + k] > 0 && /^(arm|fore)/.test(skeleton.names[b]))) continue;
    const m = x < 0 ? -1 : 1, on = smooth(0.97, 0.80, y), between = 1 - smooth(0.035, 0.085, Math.abs(x)), [a, b] = y > knee[1] ? [hip, knee] : [knee, ankle], t = Math.min(1, Math.max(0, (a[1] - y) / (a[1] - b[1])));
    const cx = (a[0] + (b[0] - a[0]) * t + 0.012) * m, cz = a[2] + (b[2] - a[2]) * t, dx = x - cx, dz = z - cz, far = Math.hypot(dx, dz) || 1, near = Math.min(far, 0.094 + 0.12 * Math.max(0, far - 0.094));
    const top = Math.max(y, hips[1] - 0.02 + 0.06 * (y - 0.12));
    position[v * 3] = x + (cx + (dx / far) * near - x) * on;
    position[v * 3 + 1] = y + (top - y) * between;
    position[v * 3 + 2] = z + (cz + (dz / far) * near - z) * on;
    const at = position[v * 3 + 1], leg = smooth(0.95, 0.74, at) * (1 - between), low = smooth(0.58, 0.40, at), S = m > 0 ? 'L' : 'R';
    skinIndex.set([index.get('hips'), index.get(`thigh${S}`), index.get(`shin${S}`), 0], v * 4);
    skinWeight.set([1 - leg, leg * (1 - low), leg * low, 0], v * 4);
  }
  return { ...data, position, skinIndex, skinWeight };
}

/** Open Source Jesus. `look` changes his colors (OPEN_SOURCE_JESUS_LOOK), `outline` scales the line round him (0 for none). See drawn.js for all he does. */
export function createOpenSourceJesus(GFX, { look = {}, outline = 1 } = {}) {
  return createDrawnFigure(GFX, { name: 'open source jesus', data, palette: OPEN_SOURCE_JESUS_LOOK, look, outline, solid: SOLID, hat: ['hair'], art: 'watercolor', drawing: (gfx, colors) => watercolor(gfx, colors, paint.PAINT, PAINT_LOOK), face, astride });
}
