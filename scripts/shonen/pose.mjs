// Poses the shonen figure with the engine itself, for the Blender stages to render him in: prints every bone's
// matrix (3×4, row-major, rest → posed) as JSON.
//
//   node scripts/shonen/pose.mjs <bones.json> <clip> [t] [time] [--stance karate] [--attack jab] [--bow zarei]
//                                [--hands fist] [--figure heroine|<figure>.js] [--raw]
//
// He is posed as the game poses him (createShonen: the clip, his hands curled, his arms kept out of his body and
// laid where they rest, kneeling), so what is rendered is what the game shows. His bones must be the engine's
// (an exported figure: src/people/shonen/data.js, or heroine.js with --figure heroine, or the .js
// file export.py wrote for another figure). With --raw, or for bones
// the engine does not have (the rigged sculpt before export), the clip alone is played on bones.json's skeleton
// (motion.js), the hands curled about each finger's own curl axis (hands.js), and nothing more.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Skeleton } from '../../src/models/rig.js';
import { moveHuman } from '../../src/people/human/motion.js';
import { curlFingers } from '../../src/people/shonen/hands.js';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const flags = new Set(['raw']);
const [bonesPath, clip = 'idle', t = '0', time = '0'] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !flags.has(args[i - 1].slice(2))));
const { bones, fingers } = JSON.parse(readFileSync(bonesPath, 'utf8'));
const stance = opt('stance', 'karate'), attack = opt('attack', undefined), bow = opt('bow', undefined), hands = opt('hands', undefined);
const state = { clip, t: Number(t), time: Number(time) };

async function engine() {
  const GFX = await import('../../src/gfx/index.js');
  const { createShonen } = await import('../../src/people/shonen.js');
  const who = opt('figure', null);
  const figure = !who ? null : who === 'heroine' ? await import('../../src/people/shonen/heroine.js')
    : await import(pathToFileURL(resolve(who)).href);
  const hero = createShonen(GFX, figure ? { figure } : {});
  const names = hero.skeleton.names;
  if (names.length !== bones.length || bones.some(([name], i) => name !== names[i])) return null;
  hero.setStyle({ stance, ...(attack ? { attack } : {}), ...(bow ? { bow } : {}), ...(hands ? { hands } : {}) });
  hero.pose(state);
  return hero.skeleton;
}

let k = args.includes('--raw') ? null : await engine();
if (!k) {
  k = new Skeleton(bones);
  k.reset();
  moveHuman(k, { ...state, stance }, { stance, attack, bow });
  curlFingers(k, fingers, hands ?? (clip === 'stance' || clip === 'attack' ? 'fist' : 'relaxed'));
  k.compute();
}
process.stdout.write(JSON.stringify({ names: k.names, matrices: Array.from(k.matrices) }));
