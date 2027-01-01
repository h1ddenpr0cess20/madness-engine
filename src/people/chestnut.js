/** Chestnut, a full-color equine in the drawn cast. Rebuild with scripts/drawn-people/chestnut.py. */
import * as data from './chestnut/data.js';
import { createDrawnFigure } from './drawn.js';
import { outline } from './drawn/line.js';
import { pen } from './drawn/pen.js';
import { curlFingers } from './shonen/hands.js';

export const CHESTNUT_LOOK = Object.freeze({
  ink: '#0b0806', paper: '#fff9ec', skin: '#e9a659', muzzle: '#ae815e', ear: '#d98a42',
  mane: '#693a1c', lock: '#794421', tail: '#814a26', shirt: '#5969a2', trousers: '#403c3e',
  shoe: '#905b34', sole: '#ffe4b8', frames: '#1b2a46', buttons: '#7484b4', tongue: '#e77d70', ivory: '#fff9eb',
});

const SOLID = ['face', 'neck', 'shirt', 'trousers', 'arm left', 'arm right'];
const FLAT = new Set(['mark', 'dark', 'tongue', 'ivory', 'ear', 'muzzle']);

function coloredPen(GFX, colors, views) {
  const nib = pen(GFX, colors, views);
  const color = new GFX.Color(colors.ink), fine = outline(GFX, { color, width: 0.00255, most: 1.2 });
  return {
    ...nib,
    set(options) {
      nib.set(options);
      if (options.color?.[0] === 'ink') color.set(options.color[1]);
      if (options.ink != null) fine.uniforms.uWidth.value = options.ink * 0.00255;
    },
    surface: (part) => nib.surface(['mark', 'dark'].includes(part.material) ? { ...part, material: 'mouth' } : part),
    line: (part) => FLAT.has(part.material) ? null : ['mane', 'lock', 'tail', 'buttons', 'shoe', 'frames', 'sole'].includes(part.material) ? fine : nib.line(part),
  };
}

// Short travel around the hinge is enough at the end of a long muzzle.
// Start in a grin, narrow it between syllables and keep the teeth on the upper lip.
function expressionAndFit(k, { open, stern, lift, speaking, blink }, { clip, t = 0 }) {
  // Give the rolled sleeves room on the backswing, keep the guard outside the
  // long jaw, and rest palms on the thicker fabric of the drawn pants.
  for (const [side, sign] of [['L', 1], ['R', -1]]) {
    if (clip === 'run') k.move('clavicle' + side, sign * 0.042, 0, 0);
    if (clip === 'attack' || clip === 'stance') k.move('clavicle' + side, sign * 0.024, 0, 0);
    if (clip === 'slouch') k.move('clavicle' + side, 0, 0.018 * Math.min(1, t * 2), 0);
  }
  const jaw = speaking ? 0.21 * open - 0.032 : 0.14 * open;
  k.turn('jaw', jaw);
  const nod = k.bone('head').rot[0] + k.bone('neck').rot[0];
  if (nod > 0.06) k.move('head', 0, Math.min(0.037, (nod - 0.06) * 0.09), 0);
  k.move('lipUpper', 0, 0.003 * open, 0);
  k.move('lipLower', 0, -0.002 * open, 0.002 * open);
  k.move('tongue', 0, 0.004 * open, speaking ? -0.008 * (1 - open) : 0);
  for (const [side, sign] of [['L', 1], ['R', -1]]) {
    const height = 1 - 0.966 * blink;
    for (const part of ['eye', 'lidUp', 'lidLow']) k.scale(part + side, 1, height, 1);
    k.move('lipCorner' + side, -sign * 0.003 * open, 0.004 * lift - 0.009 * stern - 0.009 * open, 0);
    k.turn('brow' + side, 0, 0, sign * (0.19 * stern - 0.115 * lift));
    k.move('brow' + side, 0, 0.01 * lift - 0.005 * stern, 0);
  }
}

// A pose for the drawing. Use as pose({ clip: 'idle', adjust: chestnutPortrait }).
const PORTRAIT = {
  hips: [0, 0.41, 0],
  spine: [0, -0.015, 0.015],
  chest: [0.008, -0.005, -0.038],
  neck: [0, -0.31, 0],
  head: [-0.02481, -0.52978, -0.04304],
  thighL: [-0.043, 0.26, 0.04],
  shinL: [0.08, 0, -0.087],
  footL: [-0.0267, 0.16574, 0.04969],
  thighR: [-0.12, -0.19, -0.136],
  shinR: [0.118, 0, 0.079],
  footR: [0.02986, 0.021, 0.04205],
  clavicleL: [-0.01339, -0.06524, -0.11005],
  armL: [0.02007, 0.20535, 0.26645],
  foreL: [0.5128, 0.27817, -0.15854],
  handL: [0.29682, -0.00027, 0.16548],
  clavicleR: [0.00625, -0.04813, -0.03366],
  armR: [-0.22785, 0.11304, -0.03469],
  foreR: [-1.18409, 0.93773, 1.40699],
  handR: [0.012, -0.025, -0.031],
};
export function chestnutPortrait(k) {
  k.reset();
  for (const [name, turn] of Object.entries(PORTRAIT)) k.turn(name, ...turn);
  k.move('hips', 0, -0.002, 0);
  k.move('clavicleL', 0, -0.017, -0.009);
  k.move('clavicleR', -0.009, -0.008, 0.008);
  k.move('handR', -0.003, -0.018, 0.003);
  k.move('footR', -0.011, -0.009, 0);
  k.move('footL', -0.019, 0, 0);
  curlFingers(k, data.FINGERS, { fingers: [0.32, 0.45, 0.24], thumb: [0.12, 0.3, 0.2],
    each: { index: [0.06, 0.14, 0.08], middle: [0.18, 0.27, 0.13] } }, 'R');
  curlFingers(k, data.FINGERS, 'relaxed', 'L');
}

export function createChestnut(GFX, { look = {}, outline = 1 } = {}) {
  return createDrawnFigure(GFX, { name: 'chestnut', data, palette: CHESTNUT_LOOK, look, outline,
    solid: SOLID, hat: ['mane', 'spectacles', 'ear L', 'ear R'], drawing: coloredPen, face: expressionAndFit });
}
