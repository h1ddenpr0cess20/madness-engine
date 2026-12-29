/** Everybody in X Country California: the engine's ink man, in the hats and vests they wear in the game. */
import * as GFX from 'madness-engine/gfx';
import { createInkMan } from 'madness-engine/people/ink';
import { INKS, createKit } from './pen.js';
import { TAU } from './sums.js';

const { PI } = Math, HEAD = [-0.004, 1.68, 0.02], [X, , Z] = HEAD;
/** Glasses: round or square, clear or dark. */
function glasses(kit, { r = 0.027, dark = false, square = false } = {}) {
  kit.in([-0.017, 1.636, 0.148], -0.18, () => {
    for (const s of [-1, 1]) {
      const n = square ? 4 : 14, rim = Array.from({ length: n }, (_, i) => { const a = square ? PI / 4 + (i * PI) / 2 : (i / 14) * TAU, k = square ? 1.3 : 1; return [s * 0.04 + Math.cos(a) * r * k, Math.sin(a) * r, 0]; });
      if (dark) kit.shape(rim, { fill: 'ink', edge: false }); else kit.stroke([...rim, rim[0]], { w: 0.0032, shake: 0, taper: 1 });
      kit.stroke([[s * (0.04 + r), 0.004, 0], [s * 0.088, 0.008, -0.1]], { w: 0.003, shake: 0 });
    }
    kit.stroke([[-0.014, 0.004, 0], [0.014, 0.004, 0]], { w: 0.003, shake: 0 });
  });
}
/** The crown of a hat, or of a bald head. */
const dome = (kit, { fill = 'paper', r = 0.122, up = 0, flat = 0.98 } = {}) => kit.round(new GFX.SphereGeometry(r, 20, 10, 0, TAU, 0, PI / 2), [X, HEAD[1] + up, Z], { fill, scale: [0.88, flat, 1.08], w: 0.0026 });
const tie = (kit, w, low) => kit.shape([[-0.016, 1.395, 0.105], [0.016, 1.395, 0.105], [w, low + 0.04, 0.158], [0, low, 0.161], [-w, low + 0.04, 0.158]], { fill: 'ink' });
const tag = (kit, words, p, height) => kit.text(words, p, { height, paper: '#fff', border: true });

/** `hide` is what of the ink man's own is put away; `ink` and `paper` what of his clothes are dyed; `head` and `chest` what is drawn on, in his own space. */
const WARDROBE = {
  nicky: {},
  dev: { hide: ['hair', 'stripes'], ink: ['shirt'], head(k) {
    dome(k, { fill: 'ink', up: 0.016, flat: 1.12 }); k.round(new GFX.CylinderGeometry(0.127, 0.127, 0.045, 24, 1, true), [X, 1.7, Z], { scale: [0.89, 1, 1.08], w: 0.0028 });
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, at = (y) => [X + Math.sin(a) * 0.113, y, Z + Math.cos(a) * 0.137]; k.stroke([at(1.68), at(1.72)], { w: 0.0022, shake: 0 }); }
    glasses(k, { square: true });
  } },
  des: { hide: ['stripes'], head(k) { k.ball([-0.002, 1.812, -0.03], 0.052, { fill: 'ink' }).stroke([[-0.1, 1.845, -0.03], [0.1, 1.79, -0.03]], { w: 0.005, shake: 0, taper: 1 }); glasses(k, { r: 0.034 }); }, chest(k) { k.text('comic sans\nis fine', [0, 1.22, 0.152], { height: 0.085 }); } },
  counsel: { hide: ['stripes'], ink: ['shirt', 'sleeve left', 'sleeve right', 'jeans'], head(k) { glasses(k); }, chest(k) { k.shape([[-0.055, 1.415, 0.085], [0.055, 1.415, 0.085], [0, 1.14, 0.156]], { w: 0.003 }); tie(k, 0.022, 1.17); } },
  molar: { hide: ['hair', 'stripes'], head(k) {
    dome(k, { r: 0.113, up: -0.006 }); k.ring([X, 1.712, Z], 0.114, { w: 0.0045 }); k.in([-0.02, 1.735, 0.155], -0.15, () => k.plate([0, 0, 0], 0.042).plate([0, 0, 0.003], 0.009, { fill: 'ink' })); glasses(k);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.stroke([[X + s * 0.1, 1.69 - i * 0.012, -0.01 - i * 0.014], [X + s * 0.118, 1.68 - i * 0.014, -0.03 - i * 0.014]], { w: 0.004 });
  }, chest(k) { tag(k, 'Dr. M', [0.06, 1.28, 0.146], 0.05); } },
  founder: { size: 0.86, hide: ['stripes', 'face marks'], head(k) {
    dome(k, { up: 0.012, r: 0.127 }); k.shape([[-0.075, 1.71, -0.1], [0.07, 1.71, -0.1], [0.055, 1.695, -0.2], [-0.06, 1.695, -0.2]]); for (const x of [-0.05, 0.02]) k.stroke([[x - 0.016, 1.668, 0.145], [x + 0.016, 1.67, 0.143]], { w: 0.003 });
  }, chest(k) { k.text('NAP', [0, 1.24, 0.156], { height: 0.12 }); } },
  barista: { hide: ['stripes'], look: { shoe: '#ffffff' }, head(k) { for (const s of [-1, 1]) k.stroke([[-0.016, 1.572, 0.158], [-0.016 + s * 0.03, 1.57, 0.152], [-0.016 + s * 0.052, 1.588, 0.134]], { w: 0.006 }); }, chest(k) {
    k.shape([[-0.1, 1.34, 0.136], [0.1, 1.34, 0.136], [0.13, 1.08, 0.158], [0.13, 0.86, 0.15], [-0.13, 0.86, 0.15], [-0.13, 1.08, 0.158]], { fill: 'ink' }).text('TIPS\nWELCOME', [0, 1.2, 0.168], { height: 0.09, ink: '#fff' });
  } },
  owner: { hide: ['stripes', 'hair'], ink: ['shirt', 'sleeve left', 'sleeve right'], head(k) { k.can([X, 1.7, Z], 0.12, 0.17, { fill: 'ink', r2: 0.125 }).can([X, 1.69, Z], 0.2, 0.012, { fill: 'ink' }); } },
  lupe: { hide: ['stripes', 'hair'], head(k) { dome(k, { up: 0.012, r: 0.132 }); k.can([X, 1.69, Z + 0.01], 0.155, 0.012, { w: 0.0026 }).stroke([[X, 1.7, 0.155], [X, 1.8, 0.09], [X, 1.824, 0.02], [X, 1.8, -0.06]], { w: 0.006, shake: 0 }); }, chest(k) {
    for (const s of [-1, 1]) k.shape([[s * 0.05, 1.42, 0.1], [s * 0.09, 1.42, 0.09], [s * 0.1, 1.02, 0.15], [s * 0.05, 1.02, 0.158]], { fill: 'ink' }); k.shape([[-0.13, 1.14, 0.15], [0.13, 1.14, 0.15], [0.13, 1.08, 0.152], [-0.13, 1.08, 0.152]], { fill: 'ink' });
  } },
  reyes: { hide: ['stripes', 'hair'], ink: ['jeans'], head(k) { k.can([X, 1.705, Z], 0.2, 0.012, { w: 0.003 }).can([X, 1.71, Z], 0.112, 0.1, { r2: 0.082, w: 0.003 }).can([X, 1.712, Z], 0.114, 0.024, { fill: 'ink' }); glasses(k, { r: 0.03, dark: true }); }, chest(k) {
    k.shape(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU, r = i % 2 ? 0.017 : 0.038; return [0.075 + Math.sin(a) * r, 1.3 + Math.cos(a) * r, 0.15]; }), { fill: 'ink' }); tie(k, 0.02, 1.16);
  } },
  surya: { hide: ['stripes'], head(k) { k.shape([[-0.045, 1.588, 0.153], [-0.016, 1.6, 0.16], [0.013, 1.588, 0.156], [-0.016, 1.582, 0.162]], { fill: 'ink' }); }, chest(k) { k.stroke([[0, 1.4, 0.1], [0.003, 1.25, 0.158], [0, 1.02, 0.14]], { w: 0.004 }).box([0.07, 1.24, 0.15], [0.06, 0.07, 0.008], { w: 0.003 }).stroke([[0.055, 1.31, 0.158], [0.055, 1.34, 0.158]], { w: 0.004 }); } },
  harry: { hide: ['stripes', 'hair'], head(k) {
    k.round(new GFX.SphereGeometry(0.142, 22, 12, 0, TAU, 0, PI * 0.56), [X, 1.7, Z - 0.012], { fill: 'ink', scale: [0.93, 0.98, 1.1] });
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.rib([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => { const a = s * t * 1.5, y = 1.715 + i * 0.024 * (1 - t * 0.35) - t * 0.012, r = 0.144 * Math.sqrt(Math.max(0.05, 1 - ((y - 1.7) / 0.142) ** 2)); return [X + Math.sin(a) * r * 0.96, y, Z - 0.012 + Math.cos(a) * r * 1.13]; }), 0.0024);
    k.round(new GFX.SphereGeometry(0.085, 16, 10), [-0.012, 1.553, 0.075], { fill: 'ink', scale: [1, 0.78, 0.92] }).shape([[-0.04, 1.594, 0.157], [0.008, 1.594, 0.16], [0.004, 1.585, 0.164], [-0.036, 1.585, 0.161]], { edge: false });
  }, chest(k) { tag(k, 'GILL & SONS', [0.03, 1.28, 0.152], 0.045); } },
  dale: { size: 1.09, hide: ['stripes', 'hair'], look: { hair: '#ffffff' }, head(k) {
    dome(k, { up: 0.012, r: 0.13 }); k.shape([[-0.095, 1.705, 0.12], [0.075, 1.705, 0.12], [0.06, 1.69, 0.24], [-0.085, 1.69, 0.24]], { fill: 'ink' }).in([-0.012, 1.752, 0.146], -0.1, () => k.text('DALE', [0, 0, 0], { height: 0.05 }));
    for (const s of [-1, 1]) k.stroke([[-0.016, 1.592, 0.16], [-0.016 + s * 0.035, 1.588, 0.153], [-0.016 + s * 0.05, 1.555, 0.14]], { w: 0.009, shake: 0 });
  }, chest(k) { for (const s of [-1, 1]) k.shape([[s * 0.07, 1.41, 0.09], [s * 0.1, 1.41, 0.08], [s * 0.1, 0.98, 0.15], [s * 0.07, 0.98, 0.155]], { fill: 'ink' }); } },
};

/**
 * What they do, and when: a foot comes down on every beat they walk (two to a beat, running), and a shout is out by the one. `beat` is counted from
 * the start of a bar of four; `second` is how long a beat is as written. Each: { state (for the ink man's `pose`), pace (m gone in a beat) }.
 */
const LANDS = { walk: 0.5 - (0.61 * 0.4) / 0.88, run: 0.5 - (0.37 * 0.235) / 0.715 };
export const ACTS = {
  walk: { pace: 0.6, state: (beat) => ({ clip: 'walk', speed: 1, time: ((beat / 2 + LANDS.walk) * TAU) / 9 }) },
  run: { pace: 1.62, state: (beat) => ({ clip: 'run', speed: 1, time: ((beat + LANDS.run) * TAU) / 15 }) },
  yell: { pace: 0, state: (beat) => ({ clip: 'yell', time: (beat / 4) * 2.2 + 0.15 }) },
  talk: { pace: 0, state: (beat, second) => ({ clip: 'talk', time: beat * second }) },
  wave: { pace: 0, state: (beat) => ({ clip: 'wave', time: (beat * PI) / 8 }) },
  idle: { pace: 0, state: (beat, second) => ({ clip: 'idle', time: beat * second }) },
};

/** One of them: { group, man, size, pose(state) }. */
export function createPerson(id) {
  const d = WARDROBE[id], man = createInkMan(GFX), worn = [], size = d.size ?? 1;
  if (d.look) man.setLook(d.look);
  for (const p of man.parts) {
    const put = d.hide?.some((n) => p.name === n || (n === 'stripes' && p.name.startsWith('stripes'))) || (p.name === 'jeans marks' && d.ink?.includes('jeans'));
    if (put) { p.mesh.visible = false; if (p.line) p.line.mesh.visible = false; }
    if (d.ink?.includes(p.name)) p.mesh.material = INKS.ink;
  }
  for (const bone of ['head', 'chest']) if (d[bone]) { const kit = createKit({ seed: 5, line: 0.0042 }); d[bone](kit); const group = kit.build(`${id} ${bone}`); group.matrixAutoUpdate = false; man.group.add(group); worn.push([bone, group]); }
  man.group.scale.setScalar(size);
  const ends = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
  return {
    group: man.group, man, size,
    pose(state) {
      man.pose(state);
      for (const [bone, group] of worn) { const [o, x, y, z] = ends.map((p) => man.point(bone, p)); group.matrix.set(...[0, 1, 2].flatMap((i) => [x[i] - o[i], y[i] - o[i], z[i] - o[i], o[i]]), 0, 0, 0, 1); group.matrixWorldNeedsUpdate = true; }
    },
  };
}
