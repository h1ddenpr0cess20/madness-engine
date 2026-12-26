import { createInkMan } from 'madness-engine/people/ink';
import { createKit, pens } from './ink.js';

/**
 * The people. There is one man, drawn with one pen, and everybody in tech is him in a different hat: `COSTUMES` is what each puts on
 * over him, drawn in the pose he is modeled in and carried by the bone it is on. An actor is one of them in the world: where he is,
 * the way he faces, what he is doing, and the scribble under his feet.
 */

const { PI } = Math;

/** Meters a stride (a step of each foot) takes him, walking and running, and where the run's stride is when the walk's begins. */
const STRIDE = { walk: (2.0 * 2 * PI) / 9, run: (3.3 * 2 * PI) / 15 }, RUN_PHASE = 0.63;
/** Seconds one clip takes to become the next. */
const FADE = 0.2;
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const angleTo = (from, to) => { const d = (to - from) % (PI * 2); return d > PI ? d - PI * 2 : d < -PI ? d + PI * 2 : d; };

/** Two rims and a bridge, on his nose. */
function glasses(k, { r = 0.027, dark = false, square = false } = {}) {
  // (His head is drawn turned a little: his eyes are at x 0.022 and -0.055.)
  k.in([-0.017, 1.636, 0.148], -0.18, () => {
    for (const s of [-1, 1]) {
      const at = Array.from({ length: square ? 4 : 14 }, (_, i) => { const a = square ? PI / 4 + (i * PI) / 2 : (i / 14) * PI * 2, w = square ? 1.3 : 1; return [s * 0.04 + Math.cos(a) * r * w, Math.sin(a) * r, 0]; });
      if (dark) k.shape(at, { fill: 'ink', edge: false }); else k.stroke([...at, at[0]], { w: 0.0032, shake: 0, taper: 1 });
      k.stroke([[s * (0.04 + r), 0.004, 0], [s * 0.088, 0.008, -0.1]], { w: 0.003, shake: 0 });
    }
    k.stroke([[-0.014, 0.004, 0], [0.014, 0.004, 0]], { w: 0.003, shake: 0 });
  });
}
const HEAD = [-0.004, 1.68, 0.02];
/** A close cap over his skull. */
const cap = (k, { fill = 'paper', r = 0.122, up = 0, flat = 0.98 } = {}) => k.round(new k.GFX.SphereGeometry(r, 20, 10, 0, PI * 2, 0, PI * 0.5), [HEAD[0], HEAD[1] + up, HEAD[2]], { fill, scale: [0.88, flat, 1.08], w: 0.0026 });

const COSTUMES = {
  nicky: {},
  // A beanie, indoors, in California.
  dev: {
    hide: ['hair', 'stripes'], shirt: 'ink',
    head(k) {
      cap(k, { fill: 'ink', up: 0.016, flat: 1.12 });
      const band = 0.045, at = (a, y) => [HEAD[0] + Math.sin(a) * 0.113, y, HEAD[2] + Math.cos(a) * 0.137];
      k.round(new k.GFX.CylinderGeometry(0.127, 0.127, band, 24, 1, true), [HEAD[0], 1.7, HEAD[2]], { scale: [0.89, 1, 1.08], w: 0.0028 });
      for (let i = 0; i < 26; i++) { const a = (i / 26) * PI * 2; k.stroke([at(a, 1.68), at(a, 1.72)], { w: 0.0022, shake: 0 }); }
      glasses(k, { square: true });
    },
  },
  // A bun with a pencil through it.
  des: {
    hide: ['stripes'],
    head(k) { k.ball([-0.002, 1.812, -0.03], 0.052, { fill: 'ink' }); k.stroke([[-0.1, 1.845, -0.03], [0.1, 1.79, -0.03]], { w: 0.005, shake: 0, taper: 1 }); glasses(k, { r: 0.034 }); },
    chest(k) { k.text('comic sans\nis fine', [0.0, 1.22, 0.152], { height: 0.085 }); },
  },
  // The suit, with short sleeves.
  counsel: {
    hide: ['stripes'], shirt: 'ink', sleeves: 'ink', jeans: 'ink',
    head(k) { glasses(k); },
    chest(k) {
      k.shape([[-0.055, 1.415, 0.085], [0.055, 1.415, 0.085], [0, 1.14, 0.156]], { w: 0.003 });
      k.shape([[-0.016, 1.395, 0.105], [0.016, 1.395, 0.105], [0.022, 1.21, 0.158], [0, 1.17, 0.161], [-0.022, 1.21, 0.158]], { fill: 'ink' });
    },
  },
  // Bald, with the mirror.
  molar: {
    hide: ['hair', 'stripes'],
    head(k) { cap(k, { r: 0.113, up: -0.006 }); k.ring([HEAD[0], 1.712, HEAD[2]], 0.114, { w: 0.0045 }); k.in([-0.02, 1.735, 0.155], -0.15, () => { k.ring3([0, 0, 0], 0.042); k.ring3([0, 0, 0.003], 0.009, { fill: 'ink' }); }); glasses(k); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.stroke([[HEAD[0] + s * 0.1, 1.69 - i * 0.012, -0.01 - i * 0.014], [HEAD[0] + s * 0.118, 1.68 - i * 0.014, -0.03 - i * 0.014]], { w: 0.004 }); },
    chest(k) { k.text('Dr. M', [0.06, 1.28, 0.146], { height: 0.05, paper: '#fff', border: true }); },
  },
  // Nineteen.
  founder: {
    size: 0.86, hide: ['stripes', 'face marks'],
    head(k) { cap(k, { up: 0.012, r: 0.127 }); k.shape([[-0.075, 1.71, -0.1], [0.07, 1.71, -0.1], [0.055, 1.695, -0.2], [-0.06, 1.695, -0.2]]); for (const x of [-0.05, 0.02]) k.stroke([[x - 0.016, 1.668, 0.145], [x + 0.016, 1.67, 0.143]], { w: 0.003 }); },
    chest(k) { k.text('NAP', [0, 1.24, 0.156], { height: 0.12 }); },
  },
  barista: {
    hide: ['stripes'], look: { shoe: '#ffffff' },
    head(k) { for (const s of [-1, 1]) k.stroke([[-0.016, 1.572, 0.158], [-0.016 + s * 0.03, 1.57, 0.152], [-0.016 + s * 0.052, 1.588, 0.134]], { w: 0.006 }); },
    chest(k) { k.shape([[-0.1, 1.34, 0.136], [0.1, 1.34, 0.136], [0.13, 1.08, 0.158], [0.13, 0.86, 0.15], [-0.13, 0.86, 0.15], [-0.13, 1.08, 0.158]], { fill: 'ink' }); k.text('TIPS\nWELCOME', [0, 1.2, 0.168], { height: 0.09, ink: '#fff' }); },
  },
  // The Owner. A top hat, from before he bought hats.
  owner: { hide: ['stripes', 'hair'], shirt: 'ink', sleeves: 'ink', head(k) { k.can([HEAD[0], 1.7, HEAD[2]], 0.12, 0.17, { fill: 'ink', r2: 0.125 }); k.can([HEAD[0], 1.69, HEAD[2]], 0.2, 0.012, { fill: 'ink' }); } },
  // A hard hat and a vest you can see from space.
  lupe: {
    hide: ['stripes', 'hair'],
    head(k) { cap(k, { up: 0.012, r: 0.132 }); k.can([HEAD[0], 1.69, HEAD[2] + 0.01], 0.155, 0.012, { w: 0.0026 }); k.stroke([[HEAD[0], 1.7, 0.155], [HEAD[0], 1.8, 0.09], [HEAD[0], 1.824, 0.02], [HEAD[0], 1.8, -0.06]], { w: 0.006, shake: 0 }); },
    chest(k) { for (const s of [-1, 1]) k.shape([[s * 0.05, 1.42, 0.1], [s * 0.09, 1.42, 0.09], [s * 0.1, 1.02, 0.15], [s * 0.05, 1.02, 0.158]], { fill: 'ink' }); k.shape([[-0.13, 1.14, 0.15], [0.13, 1.14, 0.15], [0.13, 1.08, 0.152], [-0.13, 1.08, 0.152]], { fill: 'ink' }); },
  },
  // The hat with the flat brim, and a star.
  reyes: {
    hide: ['stripes', 'hair'], shirt: 'paper', jeans: 'ink',
    head(k) { k.can([HEAD[0], 1.705, HEAD[2]], 0.2, 0.012, { w: 0.003 }); k.can([HEAD[0], 1.71, HEAD[2]], 0.112, 0.1, { r2: 0.082, w: 0.003 }); k.can([HEAD[0], 1.712, HEAD[2]], 0.114, 0.024, { fill: 'ink' }); glasses(k, { r: 0.03, dark: true }); },
    chest(k) { const star = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * PI * 2, r = i % 2 ? 0.017 : 0.038; return [0.075 + Math.sin(a) * r, 1.3 + Math.cos(a) * r, 0.15]; }); k.shape(star, { fill: 'ink' }); k.shape([[-0.016, 1.395, 0.105], [0.016, 1.395, 0.105], [0.02, 1.2, 0.158], [0, 1.16, 0.161], [-0.02, 1.2, 0.158]], { fill: 'ink' }); },
  },
  // A tidy mustache, a tidy shirt, a folder with everything in it.
  surya: {
    hide: ['stripes'],
    head(k) { k.shape([[-0.045, 1.588, 0.153], [-0.016, 1.6, 0.16], [0.013, 1.588, 0.156], [-0.016, 1.582, 0.162]], { fill: 'ink' }); },
    chest(k) { k.stroke([[0, 1.4, 0.1], [0.003, 1.25, 0.158], [0, 1.02, 0.14]], { w: 0.004 }); k.box([0.07, 1.24, 0.15], [0.06, 0.07, 0.008], { w: 0.003 }); k.stroke([[0.055, 1.31, 0.158], [0.055, 1.34, 0.158]], { w: 0.004 }); },
  },
  // A turban, wound over the brow, and a full beard.
  harry: {
    hide: ['stripes', 'hair'],
    head(k) {
      k.round(new k.GFX.SphereGeometry(0.142, 22, 12, 0, PI * 2, 0, PI * 0.56), [HEAD[0], 1.7, HEAD[2] - 0.012], { fill: 'ink', scale: [0.93, 0.98, 1.1] });
      // The folds, scratched out of the black: they cross at the middle of the brow.
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const at = (t) => { const a = s * t * 1.5, y = 1.715 + i * 0.024 * (1 - t * 0.35) - t * 0.012, r = 0.144 * Math.sqrt(Math.max(0.05, 1 - ((y - 1.7) / 0.142) ** 2)); return [HEAD[0] + Math.sin(a) * r * 0.96, y, HEAD[2] - 0.012 + Math.cos(a) * r * 1.13]; }; k.rib([0, 0.2, 0.4, 0.6, 0.8, 1].map(at), 0.0024); }
      k.round(new k.GFX.SphereGeometry(0.085, 16, 10), [-0.012, 1.553, 0.075], { fill: 'ink', scale: [1.0, 0.78, 0.92] });
      k.shape([[-0.04, 1.594, 0.157], [0.008, 1.594, 0.16], [0.004, 1.585, 0.164], [-0.036, 1.585, 0.161]], { edge: false });
    },
    chest(k) { k.text('GILL & SONS', [0.03, 1.28, 0.152], { height: 0.045, paper: '#fff', border: true }); },
  },
  // A foam cap, sideburns, suspenders, and more of him.
  dale: {
    size: 1.09, hide: ['stripes', 'hair'], look: { hair: '#ffffff' },
    head(k) { cap(k, { up: 0.012, r: 0.13 }); k.shape([[-0.095, 1.705, 0.12], [0.075, 1.705, 0.12], [0.06, 1.69, 0.24], [-0.085, 1.69, 0.24]], { fill: 'ink' }); k.in([-0.012, 1.752, 0.146], -0.1, () => k.text('DALE', [0, 0, 0], { height: 0.05 })); for (const s of [-1, 1]) k.stroke([[-0.016, 1.592, 0.16], [-0.016 + s * 0.035, 1.588, 0.153], [-0.016 + s * 0.05, 1.555, 0.14]], { w: 0.009, shake: 0 }); },
    chest(k) { for (const s of [-1, 1]) k.shape([[s * 0.07, 1.41, 0.09], [s * 0.1, 1.41, 0.08], [s * 0.1, 0.98, 0.15], [s * 0.07, 0.98, 0.155]], { fill: 'ink' }); },
  },
};
const OF_SHIRT = { shirt: ['shirt'], sleeves: ['sleeve left', 'sleeve right'], jeans: ['jeans'] };

/** Draws what somebody wears on `bone`, to follow it. */
function worn(GFX, man, bone, draw) {
  const kit = createKit(GFX, { seed: 5, line: 0.0042 });
  draw(kit);
  const group = kit.build(`${bone} costume`), at = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
  group.matrixAutoUpdate = false;
  man.group.add(group);
  return { group, follow() {
    const [o, x, y, z] = at.map((p) => man.point(bone, p));
    group.matrix.set(x[0] - o[0], y[0] - o[0], z[0] - o[0], o[0], x[1] - o[1], y[1] - o[1], z[1] - o[1], o[1], x[2] - o[2], y[2] - o[2], z[2] - o[2], o[2], 0, 0, 0, 1);
    group.matrixWorldNeedsUpdate = true;
  } };
}

/** The scribble under somebody. */
function shadow(GFX) {
  const k = createKit(GFX, { seed: 9 });
  for (let i = 0; i < 9; i++) { const z = -0.17 + i * 0.043, w = 0.33 * Math.sqrt(Math.max(0, 1 - (z / 0.2) ** 2)); k.stroke([[-w + 0.04 * k.rand(), 0.004, z + 0.02], [w - 0.04 * k.rand(), 0.004, z - 0.02]], { w: 0.0045 }); }
  return k.build('shadow');
}

export function createActor(GFX, who, { costume = who } = {}) {
  const man = createInkMan(GFX), group = new GFX.Group(), wear = COSTUMES[costume] ?? {}, scale = wear.size ?? 1, shade = shadow(GFX), follows = [];
  if (wear.look) man.setLook(wear.look);
  for (const p of man.parts) {
    if (wear.hide?.some((h) => p.name === h || (h === 'stripes' && p.name.startsWith('stripes')))) { p.mesh.visible = false; if (p.line) p.line.mesh.visible = false; }
    for (const [of, names] of Object.entries(OF_SHIRT)) if (wear[of] && names.includes(p.name)) p.mesh.material = pens(GFX)[wear[of]];
    if (wear.jeans && p.name === 'jeans marks') p.mesh.visible = false;
  }
  for (const bone of ['head', 'chest']) if (wear[bone]) follows.push(worn(GFX, man, bone, wear[bone]));
  man.group.scale.setScalar(scale);
  group.name = who;
  group.add(man.group, shade);

  let clip = { clip: 'idle' }, fade = FADE, clock = Math.random() * 10, gait = 0, pace = 0, owed = 0, running = false;
  const actor = {
    who, man, group, scale, shade, x: 0, y: 0, z: 0, yaw: 0, want: 0, speed: 0, talking: false, fixed: false,
    /** Puts them at `x`, `z`, facing `yaw`, at once. */
    place(x, z, yaw = 0, y = 0) { Object.assign(actor, { x, y, z, yaw, want: yaw, speed: 0 }); pace = 0; actor.stand(); return actor; },
    face(x, z) { actor.want = Math.atan2(x - actor.x, z - actor.z); return actor; },
    /** Does `next` (a clip's state; `length` seconds if it is one with an end), then goes back to standing about, unless it is to `stay`. */
    act(next, { length = null, stay = false } = {}) { actor.doing = next ? { state: typeof next === 'string' ? { clip: next } : next, length, stay, since: 0 } : null; return actor; },
    doing: null,
    /** Where the top of their head is, in the world. */
    top(into) { const p = man.point('head', [0, 1.88, 0.02]); return into.set(p[0], p[1], p[2]).multiplyScalar(scale).applyAxisAngle(UP, actor.yaw).add(group.position); },
    stand() { group.position.set(actor.x, actor.y, actor.z); group.rotation.y = actor.yaw; },
    /** Moves everything on by `dt`; poses them if `pose`, and owes them the time if not. */
    update(dt, pose = true) {
      if (!actor.fixed) actor.yaw += angleTo(actor.yaw, actor.want) * (1 - Math.exp(-dt * 11));
      actor.stand();
      owed += dt;
      const d = actor.doing;
      if (d) { d.since += dt; if (d.length && d.since > d.length && !d.stay) actor.doing = null; }
      if (!pose) return;
      const step = owed;
      owed = 0;
      clock += step;
      pace += (actor.speed - pace) * (1 - Math.exp(-step * 12));
      let next;
      if (actor.doing) { const { state, length, since } = actor.doing; next = { time: clock, ...state, ...(length ? { t: Math.min(1, since / length) } : {}) }; if (actor.talking) next.speaking = true; }
      else if (pace > 0.2) {
        running = running ? pace > 2.3 : pace > 2.7;
        gait += (step * pace) / ((running ? STRIDE.run : STRIDE.walk) * scale);
        next = running ? { clip: 'run', time: ((gait + RUN_PHASE) * 2 * PI) / 15, speed: 1 } : { clip: 'walk', time: (gait * 2 * PI) / 9, speed: 1 };
      } else next = { clip: actor.talking ? 'talk' : 'idle', time: clock };
      if (next.clip !== clip.clip) { man.freeze(); fade = 0; }
      clip = next;
      fade = Math.min(FADE, fade + step);
      man.pose(fade < FADE ? { ...next, from: 'frozen', mix: smooth(fade / FADE) } : next);
      for (const f of follows) f.follow();
    },
  };
  const UP = new GFX.Vector3(0, 1, 0);
  actor.update(0);
  return actor;
}
export const WARDROBE = Object.freeze(Object.keys(COSTUMES));
