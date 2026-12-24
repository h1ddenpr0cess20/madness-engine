// Bake live engine motion and wrist-relative grips at 30 fps for Blender.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import * as GFX from 'madness-engine/gfx';
import { createHuman, STANCES, BOWS, DANCES, MOVES, BLADE_MOVES } from 'madness-engine/people';
import { boneAt } from '../../../src/people/human/carry.js';
import { DANCE_DATA } from '../../../src/people/human/dance.js';

const destination = process.argv[2] ?? '.';
const rounded = (x) => +x.toFixed(6);
// Preserve the frame counts and contact times of the original Blender actions.
const standard = {
  Idle: 90, Walk: 21, Run: 13, Jump: 30, Leap: 31, Guard: 60, Cast: 42, Hit: 23,
  Knockdown: 40, Win: 54, Wave: 64, Sit: 42, Bow: 44, Talk: 76, Yell: 66, Dance: 90,
  Jab: 17, Cross: 19, Hook: 21, Uppercut: 22, 'Front Kick': 27, Roundhouse: 32,
  'Side Kick': 31, 'High Block': 21, 'Low Block': 21, Slip: 18, Weave: 25,
  Superman: 34, Knee: 21, Elbow: 22, Shove: 29, 'Chain Punch': 40,
};
for (const sex of ['male', 'female']) {
  const guide = createHuman(GFX, { sex, detail: 0.3, motionOnly: true, hair: null, beard: null, brows: null, outfit: [] });
  const k = guide.skeleton;
  const reference = { group: new GFX.Group(), handling: { hands: 'one-handed' } };
  const samples = { bones: k.names, pivots: k.pivots, rest: {}, clips: {}, standard: {} };
  function localGrip(hand) {
    const src = new GFX.Matrix4().set(...boneAt(k, 'hand' + hand), 0, 0, 0, 1);
    return src.invert().multiply(guide.held(hand).group.matrix).elements.map(rounded);
  }
  for (const side of ['L', 'R']) {
    guide.hold(reference, { hand: side, how: 'grip', grip: 0 });
    guide.pose({ clip: 'idle', time: 0 });
    samples.rest[side] = Array.from(localGrip(side));
    guide.release(side);
  }
  function take(name, state, steps, gear = 0) {
    const frames = [], support = [];
    for (const hand of ['L', 'R']) guide.release(hand);
    if (gear) {
      reference.handling.hands = gear === 2 ? 'two-handed' : 'one-handed';
      guide.hold(reference, { hand: gear === 4 ? 'L' : 'R', how: 'grip', grip: 0 });
      if (gear === 3) guide.hold({ group: new GFX.Group(), handling: { hands: 'one-handed' } }, { hand: 'L', how: 'grip', grip: 0 });
    }
    const grips = {};
    for (let i = 0; i <= steps; i++) {
      guide.pose(typeof state === 'function' ? state(i) : { ...state, t: i / steps, time: i / 30 });
      const frame = k.pose.map((bone) => [...bone.rot, ...bone.move, ...bone.scale].map(rounded));
      if (!frame.flat().every(Number.isFinite)) throw new Error(name);
      frames.push(frame);
      support.push(rounded(guide.supportGrip));
      for (const side of ['L', 'R']) if (guide.held(side)) (grips[side] ??= []).push(Array.from(localGrip(side)));
    }
    samples.clips[name] = { frames, grips, gear, support };
  }
  for (const [name, count] of Object.entries(standard)) {
    const key = name.toLowerCase().replaceAll(' ', '-');
    const attack = MOVES.includes(key) || key === 'shove' ? key : undefined;
    const clip = attack ? 'attack' : ({ guard: 'stance', knockdown: 'ko' }[key] ?? key);
    const period = { walk: 2 * Math.PI / 9, run: 2 * Math.PI / 15, dance: DANCE_DATA.bounce.period };
    const seconds = period[clip] ?? count / 30;
    take(name, (i) => ({ clip, attack, t: i / count, time: i / count * seconds, stance: 'boxing' }), count);
    const frames = samples.clips[name].frames;
    if (period[clip] || clip === 'idle' || clip === 'stance') frames[count] = frames[0];
    samples.standard[name] = frames;
    delete samples.clips[name];
  }
  for (const swing of ['slash', 'thrust', 'smite', 'chop', 'punch', 'shove', ...MOVES]) {
    const bat = ['swing','bunt'].includes(swing);
    // Waki, gedan and iai keep the other hand clear of the sword.
    const two = bat || ['chop','men'].includes(swing);
    const armed = two || BLADE_MOVES.includes(swing) || ['slash','smite','thrust'].includes(swing);
    take((armed ? 'Weapon' : 'Strike') + ' / ' + swing, { clip: 'attack', attack: swing }, 34, two ? 2 : armed ? 1 : 0);
  }
  for (const stance of STANCES) {
    const gear = ['kendo','hasso','jodan','batter'].includes(stance) ? 2 : ['fencing','iai','gedan','waki'].includes(stance) ? 1 : 0;
    take('Stance / ' + stance, { clip: 'stance', stance }, 39, gear);
  }
  for (const dance of DANCES) {
    const period = DANCE_DATA[dance].period;
    const steps = Math.round(period * 30);
    take('Dance / ' + dance, (i) => ({ clip: 'dance', dance, time: i / steps * period }), steps);
  }
  for (const bow of Object.keys(BOWS)) take('Bow / ' + bow, { clip: 'bow', bow }, 40);
  for (const attack of ['slash','thrust','smite']) take('Paired / ' + attack, { clip: 'attack', attack }, 34, 3);
  for (const attack of ['slash','thrust','smite','chop','lunge','riposte','parry']) {
    take('Left / ' + attack, { clip: 'attack', attack }, 34, 4);
  }
  for (const clip of ['walk','run','idle','jump']) take('Armed / ' + clip, { clip }, 44, 1);
  for (const clip of ['read','flip']) take('Gesture / ' + clip, { clip }, 40);
  // The stance controls when the support hand takes the sword. The entry pose
  // returns at the end so the timeline can play continuously.
  const paired = sex === 'female';
  const sequence = paired ? ['idle', 'slash', 'thrust', 'smite', 'idle', 'thrust', 'slash', 'idle']
    : ['kendo', 'men', 'hasso', 'rising', 'sweep', 'jodan', 'men', 'kendo'];
  const cues = [];
  const schedule = [];
  for (const name of sequence) {
    const state = name === 'idle' ? { clip: name } : STANCES.includes(name)
      ? { clip: 'stance', stance: name } : { clip: 'attack', attack: name };
    const steps = state.clip === 'attack' ? 35 : 19;
    cues.push([name, schedule.length + 1]);
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const blend = Math.min(1, i / 6);
      schedule.push({ ...state, t, time: t * steps / 30, mix: blend * blend * (3 - 2 * blend) });
    }
  }
  take('reel', (i) => {
    const state = schedule[i];
    if (i === 0) return { ...state, mix: 1 };
    if (!state.mix) guide.freeze();
    return { ...state, from: 'frozen' };
  }, schedule.length - 1, paired ? 3 : 1);
  samples.reel = { ...samples.clips.reel, cues };
  delete samples.clips.reel;
  writeFileSync(join(destination, sex + '-actions.json.gz'),gzipSync(JSON.stringify(samples)));
  console.log(sex,Object.keys(samples.clips).length);
}
