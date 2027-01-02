/** Chestnut, a full-color equine in the drawn cast. Rebuild with scripts/drawn-people/chestnut.py. */
import * as data from './chestnut/data.js';
import { createDrawnFigure } from './drawn.js';
import { outline } from './drawn/line.js';
import { pen } from './drawn/pen.js';
import { legOf, LEG, reachLimb } from './sling/reach.js';
import { mat } from './sling/hand.js';
import { applyMatrix, boneMatrix, invert } from './shonen/grip.js';
import { curlFingers, SHONEN_HANDS } from './shonen/hands.js';

export const CHESTNUT_LOOK = Object.freeze({
  ink: '#0b0806', paper: '#fff9ec', skin: '#e9a659', muzzle: '#ae815e', ear: '#d98a42',
  mane: '#693a1c', lock: '#794421', tail: '#814a26', shirt: '#5969a2', trousers: '#403c3e',
  shoe: '#905b34', sole: '#ffe4b8', frames: '#1b2a46', buttons: '#7484b4', tongue: '#e77d70', ivory: '#fff9eb',
});

const SOLID = ['face', 'neck', 'shirt', 'trousers', 'arm left', 'arm right'];
const FLAT = new Set(['mark', 'dark', 'tongue', 'ivory', 'ear', 'muzzle']);

// The painted palm is thicker than the ink figure's. Keep the thumb
// below the guard, the cuff in front of the guitar and the tremolo
// arm swung away from the picking fingers. Distances are in meters.
const GEAR_FIT = {
  gripPadding: 0.008, guardSpace: 0.061, bowlOffset: 0.0036,
  instrument: {
    elbowForward: 0.62, tremoloAngle: -0.85, pickingThumb: [0.5, -0.1, 0.4],
    // Keep the ring and little fingers in separate arcs over adjacent strings.
    fretting: {
      limits: { thumb: [[-0.3, 0.39], [-0.45, 0.48], [-0.2, 0.85]], other: [[-0.035, 0.035], [-0.35, 1.45], [0.05, 1.75]] },
      thumb: [0.7, -0.24, -0.18], palm: 0.008, slideLift: 0.002, pad: 0.0095, back: 0.0145,
      sideClearance: 0.020, topClearance: 0.009, backClearance: 0.0115,
    },
  },
};

function coloredPen(GFX, colors, views) {
  const nib = pen(GFX, colors, views);
  const color = new GFX.Color(colors.ink), fine = outline(GFX, { color, width: 0.00255, most: 1.2 });
  const hands = outline(GFX, { color, width: 0.00155, most: 2.35 });
  return {
    ...nib,
    // Keep the object's own paint, maps and finishes. Only borrow the pen's outline.
    held: { ...nib.held, sketch: (material) => material },
    set(options) {
      nib.set(options);
      if (options.color?.[0] === 'ink') color.set(options.color[1]);
      if (options.ink != null) {
        fine.uniforms.uWidth.value = options.ink * 0.00255;
        hands.uniforms.uWidth.value = options.ink * 0.00155;
      }
    },
    surface(part) {
      const m = nib.surface(['mark', 'dark'].includes(part.material) ? { ...part, material: 'mouth' } : part);
      // A flat color in Studio, a paintable surface in the viewer's live drawings.
      m.userData.drawnColor = true;
      // Hold a halftone on the dark fabrics against Manga's black paper.
      if (['trousers', 'lock', 'tail'].includes(part.material)) m.userData.tones = [0.027, 0.35];
      return m;
    },
    line: (part) => part.name.startsWith('arm ') ? hands : FLAT.has(part.material) ? null : ['mane', 'lock', 'tail', 'buttons', 'shoe', 'frames', 'sole'].includes(part.material) ? fine : nib.line(part),
  };
}

// Leave clearance for the pads inside a closed hand. A thin grip can
// otherwise curl a fingertip right through the center of the palm.
function fitHand(shape) {
  if (shape === 'fist') return { ...SHONEN_HANDS.fist, fingers: [1.23, 1.32, 0.9], thumb: [0, 1.17, 0.88], thumbTurn: [-0.48, -0.28, 0.01] };
  if (!shape?.each) return shape;
  const each = {};
  for (const [name, bend] of Object.entries(shape.each)) {
    const scale = Math.min(1, 1.24 / Math.max(0.01, bend[0]));
    each[name] = bend.map((v) => v * scale);
  }
  return { ...shape, each };
}

// How far the thighs turn away from the pelvis and the lower legs fold
// beneath them. Dot products of the two posed axes make this independent
// of the direction the character faces or how far the root has rolled.
export function drape(k) {
  const m = k.matrices;
  function angle(parent, child, axis) {
    const a = 12 * k.index.get(parent) + axis, b = 12 * k.index.get(child) + axis;
    return 1 - (m[a] * m[b] + m[a + 4] * m[b + 4] + m[a + 8] * m[b + 8]);
  }
  const ramp = (x) => Math.min(1, Math.max(0, x));
  let gather = 0, trail = 0;
  for (const s of ['L', 'R']) {
    const flex = angle('hips', 'thigh' + s, 1), twist = angle('hips', 'thigh' + s, 0);
    const fold = angle('thigh' + s, 'shin' + s, 1);
    gather = Math.max(gather, ramp((flex + 0.28 * twist - 0.032) * 2.06));
    trail = Math.max(trail, ramp((fold - 0.74) * 1.8));
  }
  // The back of the hem also rises when the tail sweeps up behind him.
  return { gather: Math.max(gather, 0.69 * trail), trail };
}

// These are the same two corrective shapes as in the Blender file.
// Retain the original data to avoid accumulating offsets between frames.
function clothing(p, { gather, trail }) {
  const tail = p.name === 'tail' || p.name === 'tail locks';
  if (!tail && !p.name.startsWith('shirt')) return p.data;
  const influence = tail ? trail : gather;
  if (!influence) return p.data;
  const v = p.data.position;
  if (!p.gathered) {
    p.gathered = { ...p.data, position: v.slice() };
    const delta = p.delta = new Float32Array(v.length);
    for (let i = 0; i < v.length; i += 3) {
      if (tail) {
        const up = v[i + 1] - 0.857, back = -v[i + 2] - 0.09;
        delta[i + 1] = (Math.cos(1.18) - 1) * up + Math.sin(1.18) * back;
        delta[i + 2] = Math.sin(1.18) * up - (Math.cos(1.18) - 1) * back;
      } else {
        const lift = Math.max(0, 1.074 - v[i + 1]);
        delta[i + 1] = lift * 0.759;
        delta[i] = -v[i] * 0.074 * Math.min(1, lift * 4.5);
      }
    }
  }
  const out = p.gathered.position;
  for (let i = 0; i < v.length; i++) out[i] = v[i] + influence * p.delta[i];
  return p.gathered;
}

// Short travel around the hinge is enough at the end of a long muzzle.
// Start in a grin, narrow it between syllables and keep the teeth on the upper lip.
function expressionAndFit(k, { open, stern, lift, speaking, blink }, { clip, t = 0, dance, attack, bow, stance, time = 0, seed = 0, speed = 1, drift = 0 }) {
  const clock = (time + seed) * Math.max(0, speed) + drift;
  const sweep = (period, center, width) => {
    const d = Math.abs(clock / period - center - Math.round(clock / period - center));
    const u = Math.min(1, d / width);
    return 1 - u * u * (3 - 2 * u);
  };
  // During the helicopter, point the bent support knee outside the torso
  // and leave room for the other leg to sweep past.
  if (clip === 'dance' && dance === 'coffee-grinder') {
    k.compute();
    reachLimb(k, legOf(k, 'L'), mat(k, 'footL'), { kind: LEG, pole: [1, -0.35, -0.3] });
    // Lead the sweeping knee out as the leg passes under the shirt.
    const by = sweep(1.4, 0.25, 0.135);
    reachLimb(k, legOf(k, 'R'), mat(k, 'footR'), { kind: LEG, pole: [-0.3 * by, 0.25 - 0.6 * by, -1] });
  }
  // Give the rolled sleeves room on the backswing, keep the guard outside the
  // long jaw, and rest palms on the thicker fabric of the drawn pants.
  for (const [side, sign] of [['L', 1], ['R', -1]]) {
    // Leave clearance at the end of the high kicks with a smooth limit
    // on flexion. The leg keeps moving through the peak of the kick.
    if (clip === 'attack' || (clip === 'dance' && dance === 'can-can')) {
      const leg = k.bone('thigh' + side).rot;
      if (leg[0] < -1.64) leg[0] = -1.64 - 0.14 * Math.tanh((-1.64 - leg[0]) / 0.14);
    }
    if (clip === 'attack' && attack === 'meia-lua') k.move('thigh' + side, 0, -0.013, 0);
    if (clip === 'dance' && dance === 'baby-freeze') k.move('thigh' + side, 0, -0.033, -0.013);
    if (clip === 'dance' && dance === 'six-step') {
      k.move('thigh' + side, 0, -0.035, 0.006);
      k.turn('armL', 0.41 * sweep(2.4, 0.24, 0.065));
      k.move('clavicle' + side, sign * 0.025, 0, 0.01);
    }
    if (clip === 'attack' && attack === 'nukitsuke') k.move('clavicle' + side, 0, 0.019, 0);
    if (clip === 'dance' && dance === 'coffee-grinder') k.move('thigh' + side, 0, -0.065, 0.04);
    if (clip === 'dance' && dance === 'flare') {
      k.move('clavicle' + side, sign * 0.032, 0, 0);
      k.move('arm' + side, sign * 0.014, 0, 0.093);
      // Turn the free arm outward as the sweeping leg passes it.
      k.turn('arm' + side, 0.92 * sweep(1.1, 0.5 - sign * 0.106, 0.147), -sign * 0.43 * sweep(1.1, 0.5 - sign * 0.108, 0.098));
    }
    if (clip === 'dance' && dance === 'cabbage-patch') {
      k.turn('arm' + side, 0, sign * 0.414, 0);
      k.turn('fore' + side, 0, sign * 0.35, 0);
    }
    if (clip === 'dance' && dance === 'cossack') {
      k.turn('arm' + side, sign * 0.32, 0, 0);
      k.move('clavicle' + side, 0, -0.027, 0.101);
    }
    if (clip === 'dance' && dance === 'vogue' && side === 'L') {
      k.turn('foreL', 0.55, 0, 0).move('clavicleL', 0, 0, 0.069 * sweep(4, 0.396, 0.36));
      k.turn('armL', 0, 0, -0.4 * sweep(4, 0.71, 0.201));
    }
    if (clip === 'dance' && dance === 'disco' && side === 'R') k.move('clavicleR', -0.042, 0, 0.026);
    if (clip === 'dance' && dance === 'swim') {
      if (side === 'L') k.move('clavicleL', 0.067, 0, 0.071);
      else k.move('clavicleR', -0.049, 0, 0.037).turn('armR', 0.16);
    }
    if (clip === 'attack' && attack === 'swing' && side === 'R') k.turn('foreR', 0, 0.16, 0);
    if (clip === 'attack' && attack === 'hammerfist' && side === 'R') k.turn('armR', 0.37);
    if (clip === 'attack' && attack === 'slash' && side === 'R') k.move('clavicleR', -0.035, 0, 0.025);
    if (clip === 'dance' && dance === 'backspin' && side === 'L') k.move('clavicleL', 0, 0.012, 0.016);
    if (clip === 'run') k.move('clavicle' + side, sign * 0.046, 0, 0);
    if (clip === 'attack' || clip === 'stance') k.move('clavicle' + side, sign * 0.024, 0, 0);
    if (clip === 'leap') k.move('clavicle' + side, sign * 0.046, 0, 0);
    if (clip === 'dance' && ['flare', 'windmill', 'six-step', 'coffee-grinder', 'backspin'].includes(dance)) k.move('clavicle' + side, sign * 0.065, 0, 0);
    if (clip === 'dance' && (dance === 'flare' || dance === 'windmill')) k.move('clavicle' + side, sign * 0.012, 0, 0.034);
    if (clip === 'bow' && bow === 'zarei') k.move('clavicle' + side, sign * 0.023, 0, 0.012);
    if (clip === 'attack' && attack === 'swing') k.move('clavicle' + side, sign * 0.025, 0, 0);
    if (clip === 'attack' && ['punch', 'elbow', 'cross'].includes(attack)) k.move('clavicle' + side, 0, 0, 0.021);
    if (clip === 'slouch') k.move('clavicle' + side, 0, 0.018 * Math.min(1, t * 2), 0);
  }
  if (clip === 'attack' && ['smite', 'rising'].includes(attack)) k.move('clavicleR', -0.012, 0, 0);
  if (clip === 'attack' && attack === 'high-block') k.turn('foreL', 0, 0.08, 0);
  if (clip === 'attack' && attack === 'punch') k.turn('foreR', 0.095);
  if (clip === 'bow' && bow === 'salute') k.turn('foreR', 0.1);
  k.compute();
  if (clip === 'dance' && dance === 'six-step') {
    // Keep the broad shoes apart on the two crossing arcs. Measure the
    // centers of heel, ball and toe in the same frame as the hip offsets.
    const hips = invert(boneMatrix(k, k.index.get('hips')));
    const shoe = (side, sign) => [-0.038, 0.022, 0.082, 0.13].map((z) =>
      applyMatrix(hips, k.point('foot' + side, [sign * 0.096, 0.048, z])));
    const left = shoe('L', 1), right = shoe('R', -1);
    let nearest = 0.19, shift;
    for (const a of left) for (const b of right) {
      const d = a.map((v, i) => v - b[i]), distance = Math.hypot(...d);
      if (distance < nearest) {
        nearest = distance;
        shift = d.map((x) => x * (0.19 - distance) / (2 * Math.max(0.001, distance)));
      }
    }
    if (shift) k.move('thighL', ...shift).move('thighR', ...shift.map((x) => -x));
  }
  // Measure the rolled cuffs in chest space, where the shirt is an ellipse.
  // Keep their inner edges outside the fabric as the elbows swing by.
  const chest = invert(boneMatrix(k, k.index.get('chest')));
  for (const [side, sign] of [['L', 1], ['R', -1]]) {
    let gap = 0;
    for (const y of [1.036, 1.093]) {
      const [x, , z] = applyMatrix(chest, k.point('fore' + side, [sign * 0.229, y, -0.015]));
      gap = Math.max(gap, 0.271 - Math.hypot(x, 1.28 * (z + 0.013)));
    }
    if (gap > 0) k.move('clavicle' + side, sign * Math.min(gap, 0.064), 0, 0);
  }
  if ((clip === 'attack' && ['side-kick', 'swing', 'slip', 'bunt', 'headbutt'].includes(attack)) ||
    (clip === 'stance' && stance === 'batter')) k.move('head', 0, 0.029, 0);
  const jaw = speaking ? 0.21 * open - 0.032 : 0.14 * open;
  k.turn('jaw', jaw);
  const nod = k.bone('head').rot[0] + k.bone('neck').rot[0];
  if (nod > 0.06) k.move('head', 0, Math.min(0.067, (nod - 0.06) * 0.104), 0);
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
  k.move('clavicleR', -0.021, -0.008, 0.008);
  k.move('handR', -0.003, -0.018, 0.003);
  k.move('footR', -0.011, -0.009, 0);
  k.move('footL', -0.019, 0, 0);
  curlFingers(k, data.FINGERS, { fingers: [0.32, 0.45, 0.24], thumb: [0.12, 0.3, 0.2],
    each: { index: [0.06, 0.14, 0.08], middle: [0.18, 0.27, 0.13] } }, 'R');
  curlFingers(k, data.FINGERS, 'relaxed', 'L');
}

export function createChestnut(GFX, { look = {}, outline = 1 } = {}) {
  return createDrawnFigure(GFX, { name: 'chestnut', data, palette: CHESTNUT_LOOK, look, outline,
    solid: SOLID, hat: ['mane', 'spectacles', 'ear L', 'ear R'], drawing: coloredPen, face: expressionAndFit, fitHand, gearFit: GEAR_FIT, drape, clothing });
}
