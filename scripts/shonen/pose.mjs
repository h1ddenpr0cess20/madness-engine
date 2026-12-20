// Poses the shonen figure's skeleton with the engine's own clips (motion.js), for the Blender stages to render him
// in: prints every bone's matrix (3×4, row-major, rest → posed) as JSON.
//
//   node scripts/shonen/pose.mjs <bones.json> <clip> [t] [time] [--stance karate] [--attack jab] [--hands fist]
//
// The hands are curled about each finger's own curl axis (figure.json), as the engine's shonen module curls them.
import { readFileSync } from 'node:fs';
import { Skeleton } from '../../src/models/rig.js';
import { moveHuman } from '../../src/people/human/motion.js';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const [bonesPath, clip = 'idle', t = '0', time = '0'] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const { bones, fingers } = JSON.parse(readFileSync(bonesPath, 'utf8'));
const k = new Skeleton(bones);
const stance = opt('stance', 'karate');
const attack = opt('attack', undefined);
k.reset();
moveHuman(k, { clip, t: Number(t), time: Number(time), stance }, { stance, attack });

// Euler (x, y, z) of a turn by `angle` about the unit `axis`, in the rig's order (R = Rz·Ry·Rx).
function euler(axis, angle) {
  const [x, y, z] = axis, c = Math.cos(angle), s = Math.sin(angle), C = 1 - c;
  const r20 = z * x * C - y * s, r21 = z * y * C + x * s, r22 = c + z * z * C;
  const r10 = y * x * C + z * s, r00 = c + x * x * C;
  return [Math.atan2(r21, r22), Math.asin(-Math.max(-1, Math.min(1, r20))), Math.atan2(r10, r00)];
}
const HANDS = {
  relaxed: { fingers: [0.18, 0.28, 0.22], thumb: [0.10, 0.12, 0.10] },
  fist: { fingers: [1.45, 1.65, 1.15], thumb: [0.55, 0.65, 0.55] },
  open: { fingers: [0.02, 0.04, 0.03], thumb: [0.0, 0.04, 0.02] },
};
const hand = HANDS[opt('hands', clip === 'stance' || clip === 'attack' ? 'fist' : 'relaxed')];
for (const S of ['L', 'R']) {
  const m = S === 'L' ? 1 : -1;
  for (const name of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
    const curl = fingers[name].curl;
    // The right hand's axis mirrored (a turn's axis is a pseudo-vector: mirrored in x, its y and z turn about).
    const axis = m > 0 ? curl : [curl[0], -curl[1], -curl[2]];
    const amounts = name === 'thumb' ? hand.thumb : hand.fingers;
    for (let j = 0; j < 3; j++) {
      const e = euler(axis, amounts[j]);
      k.turn(`${name}${j + 1}${S}`, e[0], e[1], e[2]);
    }
  }
}
k.compute();
process.stdout.write(JSON.stringify({ names: k.names, matrices: Array.from(k.matrices) }));
