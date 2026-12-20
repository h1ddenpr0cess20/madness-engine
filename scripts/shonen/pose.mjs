// Poses the shonen figure's skeleton with the engine's own clips (motion.js), for the Blender stages to render him
// in: prints every bone's matrix (3×4, row-major, rest → posed) as JSON.
//
//   node scripts/shonen/pose.mjs <bones.json> <clip> [t] [time] [--stance karate] [--attack jab] [--hands fist]
//
// The hands are curled about each finger's own curl axis (bones.json), as the engine's shonen module curls them
// (src/people/shonen/hands.js).
import { readFileSync } from 'node:fs';
import { Skeleton } from '../../src/models/rig.js';
import { moveHuman } from '../../src/people/human/motion.js';
import { curlFingers } from '../../src/people/shonen/hands.js';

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

curlFingers(k, fingers, opt('hands', clip === 'stance' || clip === 'attack' ? 'fist' : 'relaxed'));
k.compute();
process.stdout.write(JSON.stringify({ names: k.names, matrices: Array.from(k.matrices) }));
