/**
 * A fishing rod and its reel, at real size, customizable to the thread: spinning, casting, spincast and fly, of any length,
 * power and action, its blank, grips, wraps, reel and line in any color. It bends as a rod does: under a load at its tip,
 * the curve starting where its action has it, the guides and the line riding on it.
 *
 *     import { createRod } from 'madness-engine/fishing/rod';
 *
 *     const rod = createRod(GFX, { type: 'casting', palette: 'whistle', power: 'heavy', name: 'Setsuko' });
 *     rod.set({ grip: 'cork', colors: { reel: '#d23a30' } });     // anything, at any time
 *     rod.load([0, -1, 0.2], 0.6);                                // which way the line pulls (its own space), how hard
 *     rod.crank(dt * 9);                                          // winds the reel, in radians of its handle
 *     rod.tipAt(v);                                               // where the line leaves it, in the world
 *
 * It lies along +y, its butt at the origin and its tip up; the reel hangs toward −z (a spinning reel's or a fly reel's side is
 * held down, a casting reel's up). `gripBounds` is where a hand closes on it, as the engine's weapons and instruments have it.
 */
import { Solid, placed, clamp, lerp } from '../instruments/shape.js';
import { lettersOn, hexOf } from '../vehicles/boats/finish.js';
import { REELS } from './reels.js';
import { createStrand } from './strand.js';

/** The kinds of rod: { label, reel, length: [shortest, usual, longest] in meters, rear, seat and fore: its handle's parts (mm), guides, ring: its first guide's and its last's (mm) }. */
export const ROD_TYPES = Object.freeze({
  casting: { label: 'Casting', reel: 'baitcast', length: [1.8, 2.13, 2.5], rear: 235, seat: 100, fore: 34, guides: 9, ring: [6.4, 2.8], stand: 15, trigger: true },
  spinning: { label: 'Spinning', reel: 'spinning', length: [1.6, 2.05, 2.6], rear: 215, seat: 112, fore: 62, guides: 7, ring: [15, 3], stand: 30 },
  spincast: { label: 'Push-Button', reel: 'spincast', length: [1.4, 1.7, 2.0], rear: 160, seat: 96, fore: 30, guides: 6, ring: [6.4, 3], stand: 15, trigger: true },
  fly: { label: 'Fly', reel: 'fly', length: [2.1, 2.74, 3.0], rear: 30, seat: 92, fore: 176, guides: 10, ring: [5.6, 2.4], stand: 10 },
});
/** How strong it is: { blank: its thickness, stiff: how much load bends it }. */
export const ROD_POWERS = Object.freeze({ ultralight: { blank: 0.72, stiff: 0.55 }, light: { blank: 0.82, stiff: 0.75 }, medium: { blank: 1, stiff: 1 }, 'medium heavy': { blank: 1.12, stiff: 1.3 }, heavy: { blank: 1.24, stiff: 1.7 } });
/** Where it bends: how the bend gathers toward the tip. */
export const ROD_ACTIONS = Object.freeze({ slow: 0.9, moderate: 1.8, fast: 3.4, 'extra fast': 5.5 });
/** What its handle is: whole or split, cork or foam. */
export const ROD_GRIPS = Object.freeze(['cork', 'split cork', 'foam', 'split foam']);
/** What can be colored: [color, roughness, metalness]. */
export const ROD_SURFACES = Object.freeze({
  blank: ['#23262e', 0.18, 0.2], wrap: ['#d23a30', 0.25, 0], trim: ['#f4c93a', 0.25, 0.2], cork: ['#d8ad74', 0.85, 0], foam: ['#25272c', 0.95, 0], seat: ['#1b1d22', 0.45, 0.1], metal: ['#c4cad0', 0.25, 0.9], ring: ['#23262b', 0.2, 0.3],
  reel: ['#1d2f66', 0.25, 0.4], 'reel accent': ['#d23a30', 0.25, 0.4], knob: ['#1c1e23', 0.8, 0], line: ['#d8e6a0', 0.4, 0], lettering: ['#f3efe2', 0.3, 0],
});
const set8 = (blank, wrap, trim, reel, accent, line = '#d8e6a0', extra = {}) => Object.freeze({ blank, wrap, trim, reel, 'reel accent': accent, line, ...extra });
/** Whole sets of colors, for `palette`. */
export const ROD_PALETTES = Object.freeze({
  whistle: set8('#1b2650', '#d23a30', '#f4c93a', '#1d2f66', '#d23a30'),
  graphite: set8('#23262e', '#59616c', '#c9ced6', '#2a2d34', '#8b949e', '#cfd8dc'),
  largemouth: set8('#28402a', '#c7d36a', '#f1edd9', '#2f5a34', '#c7d36a', '#9ccf5a'),
  sunrise: set8('#7a2f1c', '#f7c544', '#fff3d6', '#e2592b', '#f7c544', '#f4a259'),
  terracotta: set8('#3d2b26', '#d97757', '#f3e3cf', '#d97757', '#f3e3cf', '#f3e3cf'),
  bubblegum: set8('#f3f0ec', '#f06fa8', '#6fc7e0', '#f06fa8', '#6fc7e0', '#f7a8cb', { seat: '#6fc7e0', foam: '#f3a6c8', lettering: '#c03a78' }),
  heirloom: set8('#6b3d1e', '#7d2f22', '#e8c98c', '#b08a4a', '#7d2f22', '#e9dfc0', { seat: '#7c4a24', knob: '#3a2417' }),
});

const oneOf = (value, list, what) => { if (!list.includes(value)) throw new RangeError(`rod: no ${what} '${value}' (${list.join(', ')})`); return value; };
const HASH = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Cork: its pits and the joins between its rings, light and dark about white. */
function corkMap(GFX) {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const pit = HASH(Math.floor(x / 3), Math.floor(y / 2)), v = y % 32 === 0 ? 190 : pit > 0.93 ? 140 : pit > 0.85 ? 205 : 238 + 17 * HASH(x, y);
    data.set([v, v * 0.985, v * 0.96, 255], (y * n + x) * 4);
  }
  const map = new GFX.DataTexture(data, n, n);
  map.colorSpace = GFX.SRGBColorSpace;
  map.wrapS = map.wrapT = GFX.RepeatWrapping;
  map.repeat.set(1 / 26, 1 / 26);
  map.generateMipmaps = true;
  map.minFilter = GFX.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Builds a rod: see above. `options` is its design, as `rod.design` gives it back. */
export function createRod(GFX, options = {}) {
  const group = new GFX.Group();
  group.name = 'fishing rod';
  const materials = Object.fromEntries(Object.entries(ROD_SURFACES).map(([key, [color, roughness, metalness]]) => [key, new GFX.MeshStandardMaterial({ name: `rod ${key}`, color: new GFX.Color(color), roughness, metalness })]));
  materials.cork.map = corkMap(GFX);
  materials.lettering.side = GFX.DoubleSide;
  const design = { type: 'casting', reel: null, length: null, power: 'medium', action: 'fast', grip: 'split cork', palette: 'whistle', colors: {}, name: '', hand: 'left' };

  let built = '', spec = null, L = 0, handle = 0, blank = null, guides = [], joints = {}, comesOff = [0, 0, 0], strand = null, made = null, reelGroup = null;
  const pull = [0, -1, 0];
  let loaded = 0, wound = 0;
  // The blank's middle line, as it is bent now: where it is and which way it runs, at every station.
  const N = 40, spine = Array.from({ length: N + 1 }, () => [0, 0, 0]), ways = Array.from({ length: N + 1 }, () => [0, 1, 0]);
  const station = (i) => handle + (L - handle) * (i / N);
  /** How thick the blank is at `s` along it (mm, radius). */
  const thick = (s) => lerp(6.3, 1.05, clamp((s - handle) / (L - handle)) ** 0.8) * ROD_POWERS[design.power].blank;

  function mesh(material, solid, parent = group) {
    const m = new GFX.Mesh(solid.finish(GFX), materials[material]);
    m.name = `rod ${material}`;
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const solid = (build) => { const s = new Solid(); build(s); return s; };
  const along = placed([0, 0, 0], [0, 1, 0], [1, 0, 0]);
  // (Round the grips the texture goes by how far round and how far along, in millimeters.)
  const wrapped = (p) => [Math.atan2(p[2], p[0]) * 13, p[1]];

  function build() {
    const type = ROD_TYPES[design.type], id = [design.type, design.reel, design.length, design.power, design.grip, design.hand, design.name].join();
    if (id === built) return;
    built = id;
    group.traverse((o) => o.geometry?.dispose());
    group.clear();
    guides = []; joints = {};
    spec = type;
    L = design.length * 1000;
    const { rear, seat, fore } = type, up = design.type === 'casting' || design.type === 'spincast' ? 1 : -1;
    handle = rear + seat + fore;
    const kind = /cork/.test(design.grip) ? 'cork' : 'foam', split = /split/.test(design.grip) && rear > 120;

    // The handle: a butt, the rear grip (whole, or split with the blank between), the seat, the fore grip.
    const grip = (a, b, ra, rb, swell = 0) => solid((s) => s.lathe([[[Math.min(ra, 8), a], [ra - 1.5, a], [ra, a + 2]], Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [lerp(ra, rb, t) + swell * Math.sin(Math.PI * t), lerp(a + 2, b - 2, t)]; }), [[rb, b - 2], [rb - 1.5, b], [Math.min(rb, 6), b]]], { to: along, around: 24, uv: wrapped }));
    mesh('foam', solid((s) => s.lathe([[[0.01, 0], [10, 0], [13.6, 2.5], [14.6, 7], [14.2, 14]]], { to: along, around: 24 })));
    if (split) {
      mesh(kind, grip(14, 74, 14, 10.5, 0.8));
      mesh(kind, grip(rear - 78, rear, 10.5, 12.6, 1));
      mesh('blank', solid((s) => s.lathe([[[7.2, 72], [7.2, rear - 76]]], { to: along, around: 18 })));
      mesh('wrap', solid((s) => { for (const y of [77, rear - 84]) s.lathe([[[7.2, y], [8, y + 0.8], [8, y + 6], [7.2, y + 7]]], { to: along, around: 18 }); }));
    } else if (rear > 60) mesh(kind, grip(14, rear, 13.4, 12.4, 0.6));
    else mesh('metal', solid((s) => s.lathe([[[14.2, 12], [13, 16], [12, rear]]], { to: along, around: 24 })));
    const y0 = rear, y1 = rear + seat;
    mesh('seat', solid((s) => {
      s.lathe([[[12.2, y0], [12.6, y0 + 3], [11.2, y0 + seat * 0.3], [11, y0 + seat * 0.7], [12, y1 - 6], [12, y1]]], { to: along, around: 26 });
      // A trigger under the seat, for a finger.
      if (type.trigger) s.bar([[0, y0 + 30, up * -9], [0, y0 + 32, up * -18], [0, y0 + 37, up * -25], [0, y0 + 44, up * -28]], (t) => 4.4 - 1.6 * t, { around: 12 });
    }));
    mesh('metal', solid((s) => {
      s.lathe([[[12.6, y0 - 1], [13.4, y0 + 1], [13.4, y0 + 12], [12.4, y0 + 14]]], { to: along, around: 26 });
      s.lathe([[[12.4, y1 - 16], [13.8, y1 - 14], [13.8, y1 - 3], [12.4, y1 - 1]]], { to: along, around: 48, ripple: (a, h) => (h > y1 - 14.5 && h < y1 - 2.5 ? 1 + 0.02 * Math.cos(a * 16) : 1) });
    }));
    mesh(kind, grip(y1, handle, 12.4, design.type === 'fly' ? 10.5 : 9.2, design.type === 'fly' ? 2.4 : 0.6));
    mesh('trim', solid((s) => s.lathe([[[7, handle - 0.5], [9.4, handle], [8, handle + 5], [6.6, handle + 9]]], { to: along, around: 22 })));

    // The blank past the handle, a skin that is laid again as it bends.
    const around = 10, g = new GFX.BufferGeometry(), count = (N + 1) * around + 1, index = [];
    g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(count * 2), 2));
    for (let i = 0; i < N; i++) for (let j = 0; j < around; j++) { const a = i * around + j, b = i * around + ((j + 1) % around); index.push(a, b + around, b, a, a + around, b + around); }
    for (let j = 0; j < around; j++) index.push(N * around + j, count - 1, N * around + ((j + 1) % around));
    g.setIndex(new GFX.BufferAttribute(Uint16Array.from(index), 1));
    blank = new GFX.Mesh(g, materials.blank);
    blank.name = 'rod blank';
    blank.castShadow = true;
    blank.frustumCulled = false;
    group.add(blank);

    // The guides, closer and smaller toward the tip, each on its feet, bound on with thread.
    const n = type.guides, first = handle + (L - handle) * (design.type === 'spinning' ? 0.24 : 0.2);
    for (let i = 0; i <= n; i++) {
      const t = i / n, s = lerp(first, L, 1 - (1 - t) ** 1.45), end = i === n, r = lerp(type.ring[0], type.ring[1], Math.min(1, t * 1.5) ** 0.6), h = (end ? r + 1.6 : lerp(type.stand, 6.5, Math.min(1, t * 1.6) ** 0.7)) * up, b = thick(s);
      const joint = new GFX.Group();
      joint.name = end ? 'rod tip' : 'rod guide';
      const ringAt = placed([0, 0, h], [0, 1, 0]);
      mesh('ring', solid((k) => k.lathe([[[r, -1.1], [r + 0.5, -1.4], [r + 1.3, -1], [r + 1.3, 1], [r + 0.5, 1.4], [r, 1.1]], [[r, 1.1], [r - 0.2, 0], [r, -1.1]]], { to: ringAt, around: Math.max(16, Math.round(r * 2)) })), joint);
      mesh('metal', solid((k) => {
        k.lathe([[[r + 1.2, -0.8], [r + 2.1, -0.8], [r + 2.1, 0.8], [r + 1.2, 0.8]]], { to: ringAt, around: Math.max(16, Math.round(r * 2)) });
        const low = h - up * (r + 1.4);
        if (end) k.lathe([[[b * 0.8, -12], [b + 0.9, -11.5], [b + 0.9, 0], [0.01, 1.2]]], { to: along, around: 12 });
        else for (const q of [1, -1]) {
          for (const side of [1, -1]) k.bar([[side * r * 0.7, 0, h - up * r * 0.72], [side * r * 0.35, q * 5, lerp(low, up * b, 0.6)], [0, q * (9 + r * 0.5), up * (b + 0.7)]], 0.85, { around: 6 });
          k.bar([[0, q * (8 + r * 0.5), up * (b + 0.6)], [0, q * (19 + r * 0.5), up * (b + 0.3)]], (v) => 1.2 - 0.6 * v, { around: 8 });
        }
      }), joint);
      if (!end) {
        const a = 8 + r * 0.5, z = 21 + r * 0.5;
        mesh('wrap', solid((k) => { for (const q of [1, -1]) k.lathe([[[b * 0.95, q * a], [b + 1.3, q * (a + 0.7)], [b + 1.1, q * (z - 1)], [b * 0.95, q * z]]], { to: along, around: 14 }); }), joint);
        mesh('trim', solid((k) => { for (const q of [1, -1]) k.lathe([[[b * 0.9, q * z], [b + 0.9, q * (z + 0.4)], [b + 0.9, q * (z + 2.4)], [b * 0.9, q * (z + 3)]]], { to: along, around: 14 }); }), joint);
      }
      group.add(joint);
      guides.push({ joint, s, h, r });
    }
    // Its name, along the blank ahead of the grip.
    if (design.name) {
      const long = Math.min((L - handle) * 0.16, 16 * design.name.length), from = handle + 26;
      const patch = Array.from({ length: 9 }, (_, j) => Array.from({ length: 13 }, (__, i) => { const y = from + long * (i / 12), a = lerp(-1.15, 1.15, j / 8), r = thick(y) + 0.15; return [(r * Math.cos(a)) / 1000, y / 1000, (up * r * Math.sin(a)) / 1000]; }));
      const g2 = lettersOn(GFX, [patch], design.name, { face: 'brush' });
      if (g2) { const m = new GFX.Mesh(g2, materials.lettering); m.name = 'rod name'; group.add(m); }
    }

    // The reel, in its seat.
    reelGroup = new GFX.Group();
    reelGroup.name = 'reel';
    reelGroup.position.y = (y0 + seat * 0.52) / 1000;
    // (Made to hang; a casting reel is turned over to ride on top. Its handle to the hand that cranks it: a mirror would turn it inside out.)
    if (up > 0) reelGroup.rotation.y = Math.PI;
    group.add(reelGroup);
    const parts = [];
    made = REELS[design.reel]((joint, material, part) => parts.push([joint, material, part]));
    const flip = (design.hand === 'left' ? -1 : 1) * (up > 0 ? -1 : 1);
    for (const [name, { at, axis, ratio = 1, ride = 0 }] of Object.entries(made.joints)) {
      const j = new GFX.Group();
      j.name = `reel ${name}`;
      j.position.set((at[0] * flip) / 1000, at[1] / 1000, at[2] / 1000);
      reelGroup.add(j);
      joints[name] = { group: j, axis, ratio, ride, y: at[1] / 1000 };
    }
    for (const [joint, material, part] of parts) {
      if (flip < 0) { for (let i = 0; i < part.pos.length; i += 3) { part.pos[i] *= -1; part.nor[i] *= -1; } for (let i = 0; i < part.idx.length; i += 3) [part.idx[i + 1], part.idx[i + 2]] = [part.idx[i + 2], part.idx[i + 1]]; }
      mesh(material, part, joints[joint]?.group ?? reelGroup);
    }
    const [x, y, z] = made.line;
    comesOff = [(x * flip * (up > 0 ? -1 : 1)) / 1000, y / 1000 + reelGroup.position.y, (up > 0 ? -z : z) / 1000];
    strand = createStrand(GFX, materials.line, { points: guides.length + 1, radius: 0.0004 });
    strand.mesh.name = 'rod line';
    group.add(strand.mesh);
    bend();
    crank(0);
  }

  /** Lays the blank along its curve: straight to the end of the handle, then turning toward the pull, most where its action has it. */
  function bend() {
    const gather = ROD_ACTIONS[design.action], k = (loaded * 3.1) / ROD_POWERS[design.power].stiff ** 0.6, step = (L - handle) / N / 1000;
    const p = [0, handle / 1000, 0], w = [0, 1, 0];
    for (let i = 0; i <= N; i++) {
      for (let a = 0; a < 3; a++) { spine[i][a] = p[a]; ways[i][a] = w[a]; }
      // (Even at its slowest the butt gives least; near the tip nothing is left beyond to pull on it.)
      const t = (i + 0.5) / N, flex = ((gather + 1) * t ** gather * 0.75 + 0.25) * Math.min(1, (1 - t) * 9), d = w[0] * pull[0] + w[1] * pull[1] + w[2] * pull[2];
      for (let a = 0; a < 3; a++) w[a] += (pull[a] - w[a] * d) * (k * flex) / N;
      const l = Math.hypot(...w);
      for (let a = 0; a < 3; a++) { w[a] /= l; p[a] += w[a] * step; }
    }
    const P = blank.geometry.attributes.position.array, Q = blank.geometry.attributes.normal.array, around = 10;
    for (let i = 0; i <= N; i++) {
      const [ux, uy, uz, vx, vy, vz] = square(ways[i]), r = thick(station(i)) / 1000;
      for (let j = 0; j < around; j++) {
        const a = (j / around) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), o = (i * around + j) * 3, x = ux * c + vx * s, y = uy * c + vy * s, z = uz * c + vz * s;
        P[o] = spine[i][0] + x * r; P[o + 1] = spine[i][1] + y * r; P[o + 2] = spine[i][2] + z * r;
        Q[o] = x; Q[o + 1] = y; Q[o + 2] = z;
      }
    }
    const e = (N + 1) * around * 3;
    for (let a = 0; a < 3; a++) { P[e + a] = spine[N][a]; Q[e + a] = ways[N][a]; }
    blank.geometry.attributes.position.needsUpdate = true;
    blank.geometry.attributes.normal.needsUpdate = true;
    const list = [comesOff];
    for (const { joint, s, h } of guides) {
      const f = clamp((s - handle) / (L - handle)) * N, i = Math.min(N - 1, Math.floor(f)), t = f - i, way = ways[i].map((v, a) => lerp(v, ways[i + 1][a], t));
      const l = Math.hypot(...way), [ux, uy, uz, vx, vy, vz] = square(way.map((v) => v / l)), at = spine[i].map((v, a) => lerp(v, spine[i + 1][a], t));
      joint.position.set(...at);
      // Its own x, y and z: across, along the blank, and out to its ring.
      turn.makeBasis(new GFX.Vector3(ux, uy, uz), new GFX.Vector3(way[0] / l, way[1] / l, way[2] / l), new GFX.Vector3(vx, vy, vz));
      joint.quaternion.setFromRotationMatrix(turn);
      list.push([at[0] + (vx * h) / 1000, at[1] + (vy * h) / 1000, at[2] + (vz * h) / 1000]);
    }
    strand.lay(list);
    tip.set(...list[list.length - 1]);
  }
  const turn = new GFX.Matrix4(), tip = new GFX.Vector3();
  /** Across and out from way `w`: the rod's own x and z, carried round with it. */
  function square(w) {
    // (The least turn that takes +y to w, laid on x and z.)
    const [x, y, z] = w, k = 1 / (1 + Math.max(-0.999, y));
    return [1 - x * x * k, -x, -x * z * k, -x * z * k, -z, 1 - z * z * k];
  }

  function crank(angle) {
    wound += angle;
    const way = design.hand === 'left' ? -1 : 1;
    for (const { group: g, axis, ratio, ride, y } of Object.values(joints)) {
      if (ratio) g.rotation[axis] = wound * ratio * (axis === 'x' ? -way : 1);
      if (ride) g.position.y = y + (Math.sin(wound * 0.9) * ride) / 1000;
    }
  }

  function dress() {
    const colors = { ...ROD_PALETTES[design.palette], ...design.colors };
    for (const key of Object.keys(ROD_SURFACES)) materials[key].color.set(colors[key] ?? ROD_SURFACES[key][0]);
  }

  /** Changes any of its design; all of it is checked before any is put on. */
  function set(patch = {}) {
    const next = { ...design, ...patch, colors: { ...design.colors } };
    const type = ROD_TYPES[oneOf(next.type, Object.keys(ROD_TYPES), 'type')];
    if (patch.type && patch.type !== design.type) { next.reel = patch.reel ?? null; next.length = patch.length ?? null; }
    next.reel = oneOf(next.reel ?? type.reel, Object.keys(REELS), 'reel');
    next.length = next.length ?? type.length[1];
    if (!(next.length > 0)) throw new RangeError('rod: its length is in meters');
    next.length = clamp(next.length, type.length[0], type.length[2]);
    oneOf(next.power, Object.keys(ROD_POWERS), 'power'); oneOf(next.action, Object.keys(ROD_ACTIONS), 'action'); oneOf(next.grip, ROD_GRIPS, 'grip'); oneOf(next.palette, Object.keys(ROD_PALETTES), 'palette'); oneOf(next.hand, ['left', 'right'], 'hand');
    if (patch.palette && !patch.colors) next.colors = {};
    for (const [k, v] of Object.entries(patch.colors ?? {})) { oneOf(k, Object.keys(ROD_SURFACES), 'surface'); if (v === null) delete next.colors[k]; else next.colors[k] = hexOf(v, k); }
    next.name = String(next.name ?? '').slice(0, 24);
    Object.assign(design, next);
    build();
    dress();
    bend();
    return rod;
  }

  const rod = {
    group, materials, set, crank, joints: () => joints,
    get design() { return { ...design, colors: { ...design.colors } }; },
    /** Where a hand closes on it (meters up it): ahead of the reel's stem or behind it, as its kind is held. */
    get gripBounds() { const { rear, seat } = spec; return { bottom: (rear + seat * 0.1) / 1000, top: (rear + seat * 0.9) / 1000 }; },
    /** Where each hand goes, in its own space: `rod` the one that holds it, `rear` the butt's, `fore` the fore grip's; and how thick the butt and the reel's knob are to a hand. */
    get grips() {
      // (Behind a baitcaster, his thumb over it; astride a spinning reel's foot; on the cork before a fly reel.)
      const { rear, seat, fore } = spec, hold = { casting: rear - 22, spincast: rear - 22, spinning: rear + seat * 0.5, fly: rear + seat + fore * 0.45 }[design.type];
      return { rod: hold / 1000, rear: Math.min(rear * 0.35, 90) / 1000, fore: (design.type === 'fly' ? rear + seat + fore + 60 : rear + seat + Math.max(fore * 0.5, 34)) / 1000, rearRadius: 0.0146, knobRadius: design.type === 'spinning' ? 0.017 : 0.014 };
    },
    get length() { return L / 1000; },
    /** Pulls its tip toward `way` (a vector in its own space), 0 to 1 and more: how hard. */
    load(way, amount) {
      const l = Math.hypot(...way) || 1;
      for (let a = 0; a < 3; a++) pull[a] = way[a] / l;
      loaded = clamp(amount, 0, 1.6);
      bend();
    },
    get bent() { return loaded; },
    /** Where the line leaves its tip, in the world, put in `out`. */
    tipAt(out = new GFX.Vector3()) { group.updateMatrixWorld(true); return out.copy(tip).applyMatrix4(group.matrixWorld); },
    /** The middle of the reel handle's knob as it is turned now, in the world. */
    knobAt(out = new GFX.Vector3()) {
      const { group: h } = joints.handle;
      h.updateWorldMatrix(true, false);
      return out.set((flipped() * 42) / 1000, 0, made.knob[1] / 1000).applyMatrix4(h.matrixWorld);
    },
    /** The same, in its own space: { at, along } (the knob turns about `along`), and which way out of the reel it is, 1 to its +x or -1. */
    knob() {
      const { group: h } = joints.handle, side = flipped() * (reelGroup.rotation.y ? -1 : 1), v = new GFX.Vector3((flipped() * 42) / 1000, 0, made.knob[1] / 1000), o = h;
      for (let p = o; p && p !== group; p = p.parent) { p.updateMatrix(); v.applyMatrix4(p.matrix); }
      return { at: [v.x, v.y, v.z], along: [side, 0, 0], side };
    },
    dispose() { group.traverse((o) => o.geometry?.dispose()); for (const m of Object.values(materials)) { m.map?.dispose(); m.dispose(); } group.parent?.remove(group); },
  };
  const flipped = () => (design.hand === 'left' ? -1 : 1) * (reelGroup.rotation.y ? -1 : 1);
  set(options);
  return rod;
}
