/**
 * A film director for scenes the engine plays live: given who is speaking and who to, it says where the camera goes. It
 * knows the shots (a close-up, over a shoulder, two of them, everybody, from the floor, from a crane), keeps to one side
 * of the line between two people so they go on facing each other from cut to cut, and looks for an angle nothing is in
 * the way of. It draws nothing and moves nothing: a game hands what it gives back to its camera.
 *
 *     const director = createDirector({ clear: (eye, to) => (wallBetween(eye, to) ? 1 : 0) });
 *     director.open();                                             // a new scene
 *     const kind = director.pick({ index, count, words, on, to });  // or name one of SHOTS
 *     const shot = director.cover(kind, { on: speaker, to: listener, all: [speaker, listener] });
 *     // every frame, `t` seconds into it:
 *     const { eye, to, fov, focus } = shotAt(shot, t);
 *
 * Somebody is { x, z, yaw, eyes, floor }: where they stand, which way they face (from +z toward +x), how high their eyes
 * are above the world's 0 (1.65), and where their feet are (0). Distances are for people about 1.8 tall.
 */

const HALF = Math.PI / 2;
const lerp = (a, b, k) => a + (b - a) * k;
const eyesOf = (o) => o.eyes ?? 1.65;
const floorOf = (o) => o.floor ?? 0;

/** The shots, by name: how long a lens each is taken with, and how fast it moves. */
export const SHOTS = Object.freeze({
  tight: { fov: 23, seconds: 9 }, close: { fov: 27, seconds: 10 }, single: { fov: 32, seconds: 10 }, over: { fov: 27, seconds: 10 }, two: { fov: 36, seconds: 11 },
  group: { fov: 42, seconds: 12 }, wide: { fov: 48, seconds: 9 }, low: { fov: 40, seconds: 7 }, crane: { fov: 46, seconds: 7 }, orbit: { fov: 38, seconds: 8 },
});

/** What is taken instead, where every angle on somebody has something in the way: nearer, in front of it. */
const NEARER = { over: 'single', single: 'close', close: 'tight', low: 'single' };

/** The middle of some people, and how far the farthest of them is from it. */
export function gathering(all) {
  const x = all.reduce((s, o) => s + o.x, 0) / all.length, z = all.reduce((s, o) => s + o.z, 0) / all.length;
  return { x, z, r: Math.max(0.6, ...all.map((o) => Math.hypot(o.x - x, o.z - z))), eyes: all.reduce((s, o) => s + eyesOf(o), 0) / all.length, floor: Math.min(...all.map(floorOf)) };
}

/**
 * @param options
 *   - `clear`: (eye, to, kind, subjects) => how much is in the way of a shot: 0 for nothing, 1 for all of it. A shot is
 *     asked about from several angles and the clearest is taken
 *   - `random`: for the small differences between one shot and the next (Math.random)
 */
export function createDirector({ clear = () => 0, random = Math.random } = {}) {
  let side = 1, last = null, half = null;

  /** Which hand of somebody facing `face` the camera is to be on, so that it stays in the half of the scene it began in. */
  const hand = (face) => { half ??= face + side * HALF; const k = Math.cos(face + HALF - half); return Math.abs(k) < 0.15 ? side : Math.sign(k); };

  /** From `on`, `a` round from the way it faces, `d` off. */
  const round = (on, yaw, a, d, y) => [on.x + Math.sin(yaw + a) * d, y, on.z + Math.cos(yaw + a) * d];

  /** Every way `kind` might be taken, the one it would like best first: [shot, how much less it is liked]. */
  function ways(kind, { on, to = null, all = [on] }) {
    const face = to ? Math.atan2(to.x - on.x, to.z - on.z) : on.yaw ?? 0, side = hand(face), eyes = eyesOf(on), list = [];
    const add = (eye, at, more, dislike) => list.push([{ kind, eye, to: at, ...SHOTS[kind], ...more }, dislike]);
    switch (kind) {
      case 'tight': case 'close': case 'single': {
        const d = { tight: 1.05, close: 1.45, single: 2.35 }[kind], drop = { tight: 0.02, close: 0.07, single: 0.24 }[kind], aside = { tight: 0.05, close: 0.1, single: 0.2 }[kind];
        for (const [a, dislike] of [[0.42, 0], [0.62, 0.04], [0.24, 0.06], [0.85, 0.14], [0, 0.18]]) for (const s of [side, -side]) {
          const eye = round(on, face, s * a, d, eyes - drop * 0.4), in_ = round(on, face, s * a, d * 0.9, eyes - drop * 0.4), n = face + s * a;
          // They look across the picture, with the empty part of it before them.
          const at = [on.x - Math.cos(n) * aside * s, eyes - drop, on.z + Math.sin(n) * aside * s];
          add(eye, at, { eye2: in_, on: [on.x, eyes, on.z] }, dislike + (s === side ? 0 : 0.3));
        }
        break;
      }
      case 'over': {
        if (!to) return ways('single', { on, all });
        const gap = Math.hypot(to.x - on.x, to.z - on.z), y = Math.max(eyesOf(to), eyes) + 0.06;
        for (const [a, back, dislike] of [[0.5, 0.95, 0], [0.38, 1.25, 0.05], [0.72, 0.85, 0.08], [0.6, 1.5, 0.12]]) for (const s of [side, -side]) {
          const d = gap + back, eye = round(on, face, s * a * Math.min(1, 1.6 / d), d, y), near = round(on, face, s * a * Math.min(1, 1.6 / d), d * 0.96, y);
          add(eye, [on.x, eyes - 0.17, on.z], { eye2: near, on: [on.x, eyes, on.z] }, dislike + (s === side ? 0 : 0.3));
        }
        break;
      }
      case 'two': {
        const pair = gathering(to ? [on, to] : [on]), across = to ? face + side * HALF : face;
        for (const [a, dislike] of [[0.3, 0], [-0.3, 0.02], [0, 0.03], [0.7, 0.1], [-0.7, 0.1]]) for (const back of [0, Math.PI]) {
          const d = 1.7 + pair.r * 1.75, y = pair.eyes - 0.1, eye = round(pair, across + back, a, d, y), slid = round(pair, across + back, a + 0.1, d, y);
          add(eye, [pair.x, pair.eyes - 0.28, pair.z], { eye2: slid }, dislike + (back ? 0.3 : 0));
        }
        break;
      }
      case 'group': case 'wide': {
        const g = gathering(all), up = kind === 'wide' ? 1.5 : 0.1, d = kind === 'wide' ? 4.6 + g.r * 1.9 : 2.2 + g.r * 1.7;
        for (let i = 0; i < 8; i++) {
          const a = side * (0.6 + i * Math.PI / 4), eye = round(g, face, a, d, g.eyes + up), eased = round(g, face, a + side * 0.14, d * 0.9, g.eyes + up * 0.6);
          add(eye, [g.x, g.eyes - 0.45, g.z], { eye2: eased }, i * 0.02);
        }
        break;
      }
      case 'low': {
        for (const [a, d, dislike] of [[0.35, 2.7, 0], [0.7, 2.6, 0.05], [0.1, 3.1, 0.08], [1.1, 2.7, 0.15]]) for (const s of [side, -side]) {
          const eye = round(on, face, s * a, d, floorOf(on) + 0.42), in_ = round(on, face, s * a, d * 0.8, floorOf(on) + 0.55);
          add(eye, [on.x, eyes - 0.22, on.z], { eye2: in_, on: [on.x, eyes, on.z] }, dislike + (s === side ? 0 : 0.05));
        }
        break;
      }
      case 'crane': {
        const g = gathering(all);
        for (let i = 0; i < 8; i++) {
          const a = side * (0.4 + i * Math.PI / 4), eye = round(g, face, a, 7.5 + g.r * 1.6, g.floor + 5.6), down = round(g, face, a + side * 0.25, 4 + g.r * 1.5, g.eyes + 0.35);
          add(eye, [g.x, g.eyes + 0.6, g.z], { eye2: down, to2: [g.x, g.eyes - 0.35, g.z] }, i * 0.02);
        }
        break;
      }
      case 'orbit': {
        for (let i = 0; i < 6; i++) {
          const a = side * (0.5 + i * Math.PI / 3), eye = round(on, face, a, 2.9, eyes - 0.55);
          add(eye, [on.x, eyes - 0.45, on.z], { arc: [on.x, on.z, side * 0.9], on: [on.x, eyes, on.z] }, i * 0.02);
        }
        break;
      }
      default: throw new Error(`director: no shot ${kind}`);
    }
    return list;
  }

  const director = {
    /** Which hand of whoever the scene began with the camera is on: 1 or -1. */
    get side() { return side; }, get last() { return last; },
    /** A new scene: the camera may stand on either side of it (`on`), and has shown nothing yet. */
    open(on = random() < 0.5 ? 1 : -1) { side = on < 0 ? -1 : 1; last = null; half = null; return director; },

    /**
     * Which shot a line wants, as a scene is usually cut: everybody, to begin with; over a shoulder as they talk; nearer
     * for what is short or matters, and the longer the same one goes on; now and then the two of them. `index` of
     * `count` lines, its `words`, `on` who says it and `to` whom.
     */
    pick({ index = 0, count = 1, words = '', on = null, to = null } = {}) {
      const again = last?.on === on, quiet = words.replace(/[^\p{L}]/gu, '').length < 12;
      if (index === 0 && count > 1) return 'group';
      if (quiet) return 'tight';
      if (again) return last.kind === 'close' || last.kind === 'tight' ? 'single' : 'close';
      if (index === count - 1) return 'close';
      if (!to) return index % 2 ? 'single' : 'close';
      if (index % 5 === 3) return 'two';
      return last?.kind === 'over' && index % 3 === 2 ? 'close' : 'over';
    },

    /** Where the camera goes for `kind`, of `on` (talking to `to`, among `all`): a shot, for `shotAt`. `blocked` says how much was still in the way. */
    cover(kind, subjects) {
      let best = null;
      for (let k = kind; k && !(best?.blocked < 0.5); k = NEARER[k]) {
        let least = best ? best.blocked : Infinity;
        for (const [shot, dislike] of ways(k, subjects)) {
          const at = shot.on ?? shot.to, first = clear(shot.eye, at, k, subjects), blocked = shot.eye2 ? Math.max(first, clear(shot.eye2, at, k, subjects)) : first, cost = blocked + dislike + random() * 0.01;
          if (cost < least) { least = cost; best = { ...shot, blocked }; }
        }
      }
      last = { kind: best.kind, on: subjects.on };
      return best;
    },
  };
  return director;
}

/** Where a shot is `t` seconds into it: { eye, to, fov, focus }, `focus` how far off whoever it is of. It eases in and out over its `seconds`, and holds. */
export function shotAt(shot, t) {
  const u = Math.min(1, Math.max(0, t / (shot.seconds ?? 6))), k = u * u * (3 - 2 * u), mix = (a, b) => (b ? a.map((v, i) => lerp(v, b[i], k)) : [...a]);
  let eye = mix(shot.eye, shot.eye2);
  const to = mix(shot.to, shot.to2);
  if (shot.arc) { const [x, z, turn] = shot.arc, c = Math.cos(turn * k), s = Math.sin(turn * k), dx = shot.eye[0] - x, dz = shot.eye[2] - z; eye = [x + dx * c + dz * s, eye[1], z - dx * s + dz * c]; }
  const at = shot.on ?? to;
  return { eye, to, fov: lerp(shot.fov ?? 40, shot.fov2 ?? shot.fov ?? 40, k), focus: Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]) };
}
