/** The two traced portraits share a set of cuts, profiles and street clothes. All measurements
 * for the hair are in the drawing's frame, mirrored for the longer cut. */
import { SHONEN_FACE } from './face.js';
import { STREET_STYLES } from './tracksuit.js';
import { normalsOf } from './solids.js';

const jaws = {
  own: {},
  tapered: { cheeks: 0.13, jaw: -0.32, chinWidth: -0.27, chinLength: 0.12 },
  angular: { cheeks: -0.24, jaw: 0.34, chinWidth: 0.28, chinLength: 0.14 },
  lean: { faceWidth: -0.36, cheeks: -0.22, jaw: -0.14, chinLength: 0.30 },
  softJaw: { cheeks: 0.24, jaw: 0.14, chinWidth: 0.12, chinLength: -0.32 },
};
const noses = {
  own: {},
  fine: { noseWidth: -0.36, noseSize: -0.18, noseTilt: 0.16 },
  highBridge: { noseSize: 0.22, noseLength: 0.20, noseBridge: 0.44, noseTilt: -0.14 },
  lowBridge: { noseSize: -0.22, noseLength: -0.24, noseBridge: -0.32 },
  blunt: { noseWidth: 0.36, noseTilt: 0.26, noseLength: -0.19 },
};

/** Keep the short bridge, wedge and nostril strokes. Use the shared bend with a smaller
 * range, particularly at the eyes, where the ink has to stay under the brow. */
export function angstFace(face) {
  const preset = { ...jaws[face.shape], ...noses[face.nose] };
  const sliders = SHONEN_FACE.map((key) => [key, (preset[key] ?? 0) + face[key] * (key.startsWith('eye') ? 0.32 : 0.45)]);
  return { shape: 'own', nose: 'own', ears: 'own', ...Object.fromEntries(sliders) };
}

// The thirteen locks traced across the forehead, in order from the far temple.
// Move each tip (across, up, in mm) independently. The roots stay in the whorl.
const cuts = {
  splitFringe: {
    tips: [[-5, 5], [-4, 9], [-4, 10], [-14, 6], [-22, 5], [-20, 10], [-16, 0], [32, 8], [27, 5], [6, 8], [4, -5], [6, -9], [5, -4]],
    nape: -8, flare: 4,
  },
  sideSwept: {
    tips: [[-9, -4], [-9, 0], [-12, 4], [-20, 6], [-27, 5], [-27, 6], [-28, 7], [-23, 2], [-24, -3], [-9, 6], [3, 9], [9, 14], [7, 11]],
    nape: 8, flare: 7,
  },
  choppy: {
    tips: [[-5, 18], [1, 25], [5, 9], [6, 18], [-3, 8], [7, 25], [3, 14], [9, 31], [5, 17], [-6, 8], [1, 21], [-3, 16], [5, 24]],
    nape: -32, flare: -5,
  },
  grownOut: {
    tips: [[4, -21], [2, -13], [1, -8], [10, -3], [4, -13], [8, -16], [3, -11], [1, -19], [-9, -23], [2, -12], [-2, -14], [-4, -18], [-2, -9]],
    nape: 34, flare: 3,
  },
  looseLayers: {
    tips: [[-6, -9], [1, 5], [0, -2], [-7, 11], [5, -5], [9, -11], [14, 3], [23, -2], [17, 10], [-2, 5], [-4, 3], [0, -10], [8, -6]],
    nape: 14, flare: 8, reverse: true,
  },
};

const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** Cut a fresh copy of the original sculpt, including the glints and the fine ridges of each
 * lock. Turn the tips round the forehead in depth as they sweep across it. */
export function styleLocks(data, name, { side, counts }, frame) {
  if (data.name === 'hair cap') return;
  const { tips, nape, flare, reverse } = cuts[name], { position: p, index } = data;
  let first = data.count;
  if (data.name === 'hair') {
    first -= counts.reduce((a, b) => a + b, 0);
    let start = first;
    counts.forEach((count, lock) => {
      const [dx, dy] = tips[lock];
      for (let v = 0; v < count; v++) {
        const i = (v + start) * 3, t = ease((v / count - 0.30) / 0.70);
        const x = p[i], step = side * dx * t * frame.k / 1000;
        p[i] += step;
        p[i + 1] += dy * t * frame.k / 1000;
        p[i + 2] += (x * x - p[i] * p[i]) / (0.22 * frame.k) + 0.003 * t;
      }
      start += count;
    });
  }
  for (let i = 0; i < first * 3; i += 3) {
    const down = (frame.eye[1] - p[i + 1]) / frame.k;
    const free = ease((down + 0.076) / 0.16), ends = ease((down + 0.018) / 0.13);
    p[i] *= 1 + flare / 100 * free;
    p[i + 1] -= nape * ends * frame.k / 1000;
    p[i + 2] -= flare * free * frame.k / 1000;
  }
  if (reverse) {
    for (let i = 0; i < p.length; i += 3) p[i] *= -1;
    for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  }
  data.normal = normalsOf(p, index);
}

const outfit = (gi, pants, midnight, belt, piping, boots, soles) => Object.freeze({ gi, pants, midnight, belt, piping, boots, soles, seams: null });
export const ANGST = Object.freeze({
  hair: Object.freeze(Object.keys(cuts)),
  face: Object.freeze({ shape: Object.freeze(Object.keys(jaws)), nose: Object.freeze(Object.keys(noses)), ears: Object.freeze(['own']) }),
  uniforms: STREET_STYLES,
  shoes: Object.freeze(['skate', 'highTops']),
  outfits: Object.freeze({
    own: outfit(null, null, null, null, null, null, null),
    charcoal: outfit('#393a40', '#272931', '#aaa59c', '#242428', '#696969', '#292829', '#b0aca2'),
    oxblood: outfit('#612e37', '#292931', '#292729', '#301e24', '#905c57', '#352625', '#b8ae99'),
    petrol: outfit('#294951', '#353a43', '#aaa99e', '#213336', '#698389', '#202328', '#bebab0'),
    fatigue: outfit('#515443', '#282a2a', '#212121', '#33382c', '#85806a', '#342e27', '#aaa28d'),
    ash: outfit('#aaa69b', '#384253', '#35363c', '#787873', '#565757', '#26272b', '#c8c2b4'),
  }),
  builds: Object.freeze({
    own: {}, slender: { shoulders: 0.96, chest: 0.96, waist: 0.94, arms: 0.94, legs: 0.97 },
    rangy: { height: 1.04, shoulders: 0.98, legLength: 1.03, arms: 0.96 },
    broad: { shoulders: 1.05, chest: 1.05, arms: 1.07, waist: 1.02 },
  }),
});

// Old saved designs can still be put on, without loading the fighter's meshes. His clothes are cut round
// another build, so none of them is worn here: a design that names one gets the nearest of their own.
const legacy = {
  eyes: { bright: 'steady', round: 'steady', doe: 'steady', bold: 'intent', fierce: 'guarded', sharp: 'guarded', calm: 'weary' },
  shape: { oval: 'softJaw', round: 'softJaw', square: 'angular', heart: 'tapered', diamond: 'tapered', long: 'lean', chiseled: 'angular' },
  nose: { button: 'lowBridge', dot: 'fine', snub: 'lowBridge', straight: 'highBridge', pointed: 'fine', broad: 'blunt', aquiline: 'highBridge' },
  uniform: { gi: 'street', tracksuit: 'bomber', angler: 'hoodie', tee: 'street', biker: 'bomber', skirt: 'street' },
  shoes: { own: 'skate' },
  hairstyle: { cropped: 'choppy', curtains: 'splitFringe', sidepart: 'sideSwept', windswept: 'sideSwept', long: 'grownOut', bob: 'choppy', mullet: 'looseLayers' },
};
export function migrateAngst(design, hairs, oldCuts) {
  const { look, face } = design;
  const replace = (patch, key, table) => {
    if (Object.hasOwn(table, patch[key])) patch[key] = table[patch[key]];
  };
  const next = { ...design };
  if (look) {
    next.look = { ...look };
    for (const key of ['eyes', 'uniform', 'shoes']) replace(next.look, key, legacy[key]);
    const hair = look.hairstyle;
    if (!Object.hasOwn(hairs, hair) && (oldCuts.includes(hair) || ['hero', 'heroine', 'xx'].includes(hair))) {
      next.look.hairstyle = legacy.hairstyle[hair] ?? 'own';
    }
  }
  if (face) {
    next.face = { ...face };
    replace(next.face, 'shape', legacy.shape);
    replace(next.face, 'nose', legacy.nose);
    if (face.ears === 'pointed') next.face.ears = 'own';
  }
  return next;
}

/** Ends below the jaw settle over the shoulders while the fringe turns with the head.
 * Use separate pose weights so resizing the neck still moves the hair as a whole. */
export function drapeHair(data, frame, bones) {
  const { position: P } = data, skinIndex = data.skinIndex.slice(), skinWeight = data.skinWeight.slice();
  const head = bones.get('head'), neck = bones.get('neck'), chest = bones.get('chest');
  for (let i = 0; i < data.count; i++) {
    const [x, y, z] = frame.into(data.position.subarray(i * 3, i * 3 + 3));
    if (y > -0.084) continue;
    const loose = ease((-y - 0.084) / 0.11), low = ease((-y - 0.125) / 0.097);
    skinIndex.set([head, neck, chest, 0], i * 4);
    skinWeight.set([1 - loose, loose * (1 - low), loose * low, 0], i * 4);
    const front = ease((z + 0.015) / 0.052);
    P[i * 3 + 2] += frame.k * low * (front * 0.047 - 0.008);
    P[i * 3] += Math.sign(x) * frame.k * low * front * 0.008;
  }
  return { ...data, skinIndex, skinWeight };
}
