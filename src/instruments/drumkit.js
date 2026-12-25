import { TEMPO } from '../people/human/motion.js';
import { METALS } from '../props/metalglobe.js';
import { tiled } from '../textures/painters.js';
import {
  badge, coatedMaps, CYMBAL_FINISHES, cymbalMaps, DRUM_COLORS, DRUM_FINISHES, FRONT_HEADS, frontHead, HEADS, SNARE_METALS, STICKS, wrap,
} from './drumkit/finish.js';
import { createGroove, GROOVE } from './drumkit/groove.js';
import { CYMBALS, cymbalShape, DRUMS, hatsApart, INCH, KIT_SIZES, layoutOf, ORIGIN, pedalsOf, STICK, THRONE } from './drumkit/layout.js';
import { buildDrums } from './drumkit/shells.js';
import { buildBeater, buildClutch, buildCymbal, buildFootboard, buildHeel, buildLink, buildSeat, buildStands, buildStick, LINK } from './drumkit/stands.js';
import { HEX, known } from './checks.js';
import { placed, smooth } from './shape.js';
import { tonewood } from './tonewood.js';

/**
 * The Claudewig: a five-piece drum kit (kick, snare, two toms on the kick and a floor tom) with hi-hats, a crash and a ride, its
 * pedals, stands and throne, at real size (`drumkit/layout.js` has every measurement). The characters sit down at it and play.
 *
 *     const kit = createDrumKit(GFX, { color: 'champagne sparkle', size: 'fusion' });
 *     scene.add(kit.group);
 *     kit.setFinish('burst').setShellWood('mahogany').setSnare('brass').setHeads('clear');
 *     man.sitAt(kit);                      // moved to its throne, a stick in each hand
 *     man.pose({ clip: 'play', time });    // and `man.getUp()` leaves it, back where he was
 *
 * One unit is one meter. It stands on y = 0 about its middle, its front to +z: whoever plays it faces that way too.
 */
export const DRUM_KIT_DIMENSIONS = Object.freeze({
  seatHeight: Object.freeze([THRONE.low / 1000, THRONE.high / 1000]),
  stickLength: STICK.length / 1000,
  cymbals: Object.freeze(Object.fromEntries(Object.entries(CYMBALS).map(([k, d]) => [k, (d * INCH) / 1000]))),
  unit: 'm',
});
/** The woods the shells are laid up from, and how heavy each is (kg per cubic meter). */
export const SHELL_WOODS = Object.freeze({ maple: 700, birch: 670, mahogany: 560, walnut: 610, bubinga: 890, 'flame maple': 680 });
export { createGroove, CYMBAL_FINISHES, DRUM_COLORS, DRUM_FINISHES, DRUMS, FRONT_HEADS, HEADS, KIT_SIZES, SNARE_METALS, STICKS };

/** Millimeters of the layout to meters in the kit's own frame. */
const local = (p) => p.map((v, i) => (v - ORIGIN[i]) / 1000);
/** What a burst has in its middle. */
const AMBER = '#ffbf62';
const REST = 0.55;

// The parts are cut once for each size, and each kit made from them.
const cut = {};
const once = (key, make) => (cut[key] ??= make());

/**
 * Options, each with a setter to change it later:
 * `size` one of KIT_SIZES; `color` a name from DRUM_COLORS (which brings its own finish) or a hex color; `finish` one of
 * DRUM_FINISHES; `shellWood`; `heads` one of HEADS and `frontHead` one of FRONT_HEADS; `snare` `matching` or one of SNARE_METALS;
 * `hardware` a metal; `cymbals` one of CYMBAL_FINISHES; `sticks` one of STICKS; `seat` the throne's height in meters.
 */
export function createDrumKit(GFX, options = {}) {
  const {
    size = 'rock', color = 'Claude terracotta sparkle', finish, shellWood = 'maple', heads = 'coated', frontHead: front = 'white logo', snare = 'steel',
    hardware = 'chrome', cymbals = 'traditional', sticks = 'hickory', seat = THRONE.height / 1000,
  } = options;
  const state = { size: null, color: null, finish: null, shellWood: null, heads: null, frontHead: null, snare: null, hardware: null, cymbals: null, sticks: null, seat: null };

  const group = new GFX.Group();
  group.name = 'Claudewig drum kit';
  const own = new Set(), made = new Set();
  const material = (name, props) => { const m = new GFX.MeshPhysicalMaterial({ name, metalness: 0, ...props }); own.add(m); return m; };
  const bronze = () => ({ metalness: 1, envMapIntensity: 1.5, bumpScale: 0.35 });
  const mats = {
    shell: material('shells', { vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.05 }),
    snareShell: material('snare shell', { vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.05 }),
    inner: material('inside the shells', { roughness: 0.6 }),
    snareInner: material('inside the snare', { roughness: 0.6 }),
    hoop: material('kick hoops', { roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.06 }),
    batter: material('batter heads', { bumpScale: 0.25 }),
    reso: material('resonant heads', { color: '#eef1f2', roughness: 0.16, transparent: true, opacity: 0.3, depthWrite: false }),
    front: material('front head', { roughness: 0.4, clearcoat: 0.25, clearcoatRoughness: 0.3 }),
    metal: material('hardware', { metalness: 1, envMapIntensity: 0.95 }),
    wires: material('snare wires', { color: '#c9ccd0', metalness: 1, roughness: 0.3, envMapIntensity: 1.5 }),
    badge: material('badges', { color: drawnless('#17120f'), metalness: 0.4, roughness: 0.35 }),
    dark: material('recesses and grips', { color: '#131315', roughness: 0.75 }),
    rubber: material('rubber feet', { color: '#1b1b1d', roughness: 0.82 }),
    felt: material('felts', { color: '#d9d4c6', roughness: 0.96 }),
    cushion: material('throne', { color: '#17171a', roughness: 0.56, clearcoat: 0.15, clearcoatRoughness: 0.5 }),
    piping: material('throne piping', { color: '#c9603f', roughness: 0.5 }),
    cymbal: material('cymbals', bronze()),
    stick: material('sticks', { roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.35 }),
    tip: material('stick tips', { roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.35 }),
  };
  function drawnless(c) { return typeof document === 'undefined' ? c : '#ffffff'; }

  function mesh(name, solid, mat, parent, { origin = [0, 0, 0], casts = true } = {}) {
    const m = new GFX.Mesh(solid.finish(GFX, origin), mat);
    m.name = name;
    m.castShadow = casts;
    m.receiveShadow = true;
    parent.add(m);
    made.add(m);
    return m;
  }
  const meshes = (name, solids, parent, options_) => Object.entries(solids).map(([k, s]) => mesh(`${name} ${k}`, s, mats[k], parent, { casts: !['badge', 'dark', 'reso'].includes(k), ...options_ }));
  /** A group whose own frame is at `at` (layout millimeters), its z along `up` and its x as near `x` as that allows. */
  function framed(name, at, up, x, parent = group) {
    const g = new GFX.Group(), F = placed([0, 0, 0], up, x), [a, b, c] = [F([1, 0, 0]), F([0, 1, 0]), F([0, 0, 1])];
    g.name = name;
    g.position.set(...local(at));
    g.quaternion.setFromRotationMatrix(new GFX.Matrix4().set(a[0], b[0], c[0], 0, a[1], b[1], c[1], 0, a[2], b[2], c[2], 0, 0, 0, 0, 1));
    parent.add(g);
    return g;
  }
  /** Turned inside a frame, so that the frame itself is left as it stands. */
  const inner = (g, name) => { const i = new GFX.Group(); i.name = name; g.add(i); return i; };

  let layout, pedals, parts = null, shells = [], taken = null;
  /** Throws away what depends on the size. */
  function strip() {
    if (!parts) return;
    parts.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); made.delete(o); } });
    group.remove(parts.root);
  }
  function build(name) {
    strip();
    layout = layoutOf(name); pedals = pedalsOf(layout);
    const port = Boolean(FRONT_HEADS[state.frontHead].port), root = new GFX.Group();
    root.name = 'kit';
    group.add(root);
    const { solids, heights, snareHeights } = once(`drums ${name} ${port}`, () => buildDrums(layout, port));
    const drums = new GFX.Group();
    drums.name = 'drums';
    root.add(drums);
    shells = [];
    for (const [k, solid] of Object.entries(solids)) {
      const m = mesh(`drums ${k}`, solid, mats[k], drums, { origin: ORIGIN, casts: !['badge', 'dark', 'reso'].includes(k) });
      if (k === 'shell') shells.push([m, heights]);
      if (k === 'snareShell') shells.push([m, snareHeights]);
    }
    const stands = new GFX.Group();
    stands.name = 'stands';
    root.add(stands);
    meshes('stands', once(`stands ${name}`, () => buildStands(layout, pedals)), stands, { origin: ORIGIN });

    parts = { root, cymbals: {}, boards: {} };
    for (const [k, c] of Object.entries(layout.cymbals)) {
      const g = framed(k, c.at, c.up, [1, 0, 0], root), swing = inner(g, `${k} swing`);
      mesh(k, once(`cymbal ${c.r}`, () => buildCymbal(c.r)), mats.cymbal, swing);
      parts.cymbals[k] = swing;
      if (k !== 'hihat') continue;
      const under = framed('bottom hihat', [c.at[0], c.at[1] - hatsApart(), c.at[2]], [0, -1, 0], [1, 0, 0], root);
      mesh('bottom hihat', once(`cymbal ${c.r}`, () => buildCymbal(c.r)), mats.cymbal, under);
      parts.clutch = inner(g, 'clutch');
      meshes('clutch', once(`clutch ${name}`, () => buildClutch(layout)), parts.clutch);
    }
    for (const k of ['kick', 'hihat']) {
      const p = pedals[k], side = [p.dir[2], 0, -p.dir[0]], up = [0, 1, 0];
      const g = framed(`${k} pedal`, p.heel, up, p.dir, root), board = inner(g, `${k} footboard`);
      meshes(`${k} footboard`, once(`board ${k} ${p.length}`, () => buildFootboard(p, k)), board);
      meshes(`${k} heel`, once(`heel ${k}`, () => buildHeel(p, p.heel[1])), g);
      parts.boards[k] = { p, board, side };
    }
    const beater = framed('beater', pedals.kick.axle, [0, 1, 0], [-1, 0, 0], root);
    parts.beater = inner(beater, 'beater swing');
    meshes('beater', once('beater', buildBeater), parts.beater);
    const link = once('link', buildLink);
    parts.links = Array.from({ length: 11 }, (_, i) => mesh(`chain link ${i}`, link, mats.metal, root, { casts: i % 2 === 0 }));
    state.size = name;
    placeSticks();
  }

  // The throne and the sticks are the same with every size.
  const throne = new GFX.Group();
  throne.name = 'throne';
  group.add(throne);
  meshes('throne', once('seat', buildSeat), throne);
  throne.rotation.x = -Math.PI / 2;
  const stickParts = once('stick', buildStick), pair = {};
  for (const S of ['L', 'R']) {
    const g = new GFX.Group();
    g.name = `stick ${S}`;
    mesh(`stick ${S} wood`, stickParts.wood, mats.stick, g);
    mesh(`stick ${S} tip`, stickParts.tip, mats.tip, g);
    pair[S] = g;
  }
  /** The sticks laid across the snare's hoop when nobody has them. */
  function placeSticks() {
    if (taken) return;
    const { at, up } = layout.drums.snare;
    for (const [S, m] of [['L', 1], ['R', -1]]) {
      const dir = [0.16 * m + 0.1, 0, 1], z = framed('', [at[0] + 34 * m, at[1] + 11.5 + STICK.r, at[2] + 196], [dir[0], -dir[2] * up[2] / up[1], dir[2]], [1, 0, 0]);
      group.remove(z);
      pair[S].position.copy(z.position);
      pair[S].quaternion.copy(z.quaternion);
      pair[S].matrixAutoUpdate = true;
      group.add(pair[S]);
    }
  }

  const dress = (mat, species, bump) => {
    const maps = tonewood(GFX, species);
    mat.map = maps.map; mat.bumpMap = maps.bump; mat.bumpScale = bump;
  };
  function paint() {
    const { finish: f, color: c, shellWood: wood } = state, covered = f === 'lacquer' || f === 'sparkle' || f === 'pearl';
    const dark = new GFX.Color(c), amber = new GFX.Color(AMBER);
    for (const [m, heights] of shells) {
      const rgb = new Float32Array(heights.length * 3).fill(1), metal = m.material === mats.snareShell && state.snare !== 'matching';
      if (f === 'burst' && !metal) heights.forEach((h, i) => { const t = 1 - smooth(0.03, 0.36, Math.min(h, 1 - h)); rgb.set([amber.r + (dark.r - amber.r) * t, amber.g + (dark.g - amber.g) * t, amber.b + (dark.b - amber.b) * t], i * 3); });
      m.geometry.setAttribute('color', new GFX.BufferAttribute(rgb, 3));
    }
    for (const mat of [mats.shell, mats.snareShell]) {
      const metal = mat === mats.snareShell ? SNARE_METALS[state.snare] : null;
      if (metal) {
        mat.color.set(metal.color);
        Object.assign(mat, { map: null, bumpMap: null, roughnessMap: null, metalness: 1, roughness: metal.roughness, clearcoat: 0, envMapIntensity: 1 });
      } else if (covered) {
        const { map, rough } = wrap(GFX, f);
        mat.color.set(c);
        Object.assign(mat, { map: tiled(GFX, map, 3, 3), roughnessMap: tiled(GFX, rough, 3, 3), bumpMap: null, metalness: f === 'sparkle' ? 0.72 : 0, roughness: f === 'sparkle' ? 0.62 : 0.34, clearcoat: 1, envMapIntensity: f === 'sparkle' ? 1.7 : 1 });
        if (f === 'sparkle') mat.color.multiplyScalar(1.35);
      } else {
        mat.color.set(f === 'stain' ? c : '#ffffff');
        dress(mat, wood, 0.1);
        Object.assign(mat, { roughnessMap: null, metalness: 0, roughness: 0.4, clearcoat: 1, envMapIntensity: 1 });
      }
      mat.needsUpdate = true;
    }
    // The kick's hoops are black under a wrap, and otherwise of the shells' own wood.
    mats.hoop.color.set(covered ? (f === 'lacquer' ? c : '#0d0d0f') : f === 'natural' ? '#ffffff' : c);
    if (covered) { mats.hoop.map = mats.hoop.bumpMap = null; } else dress(mats.hoop, wood, 0.1);
    mats.hoop.needsUpdate = true;
  }
  function paintInside() {
    for (const [mat, metal] of [[mats.inner, null], [mats.snareInner, SNARE_METALS[state.snare]]]) {
      if (metal) { mat.color.set(metal.color); Object.assign(mat, { map: null, bumpMap: null, metalness: 1, roughness: 0.4 }); } else { mat.color.set('#ffffff'); Object.assign(mat, { metalness: 0, roughness: 0.6 }); dress(mat, state.shellWood, 0.15); }
      mat.needsUpdate = true;
    }
  }

  // Where the pedals and hats are, 0 to 1: as last posed.
  const now = { kick: 0, open: REST };
  const boards = { kick: { slope: 0 }, hihat: { slope: 0 } };
  function setMoving({ kick, open, rock = {} }) {
    now.kick = kick; now.open = open;
    for (const [k, down] of [['kick', kick], ['hihat', 1 - open]]) {
      const { p, board } = parts.boards[k], slope = p.rest + (p.pressed - p.rest) * down;
      boards[k] = { slope };
      board.rotation.y = -slope;
    }
    // The hats are lifted by their rod as far as the toe of their pedal comes up.
    const h = pedals.hihat, lift = h.length * (Math.sin(boards.hihat.slope) - Math.sin(h.pressed));
    parts.clutch.position.z = lift / 1000;
    parts.cymbals.hihat.position.z = lift / 1000;
    for (const [k, g] of Object.entries(parts.cymbals)) g.rotation.x = rock[k] ?? 0;
    // The chain: up from the toe and round the cam, which turns as far as the chain draws it.
    const { length, heel, axle, cam, hit, pressed } = pedals.kick, toe = heel[1] + length * Math.sin(boards.kick.slope), low = heel[1] + length * Math.sin(pressed);
    parts.beater.rotation.x = hit - (toe - low) / cam;
    parts.links.forEach((link, i) => {
      const s = (i + 0.6) * LINK, straight = axle[1] - toe, a = Math.max(0, s - straight) / (cam + 2);
      const at = a ? [axle[0], axle[1] + (cam + 2) * Math.sin(a), axle[2] - (cam + 2) * Math.cos(a)] : [axle[0], toe + s, axle[2] - cam - 2];
      link.position.set(...local(at));
      link.rotation.x = -Math.PI / 2 + a;
    });
  }

  /** Where a stick lands on each: the point, the way out of it, and how a stick lies as it lands (its tip, or its shoulder on an edge). */
  function struck() {
    const out = {}, V = (p) => Object.freeze(local(p));
    for (const [k, d] of Object.entries(layout.drums)) {
      if (k === 'kick') continue;
      const toward = placed(d.at, d.up, [0 - d.at[0], 0, 120 - d.at[2]]);
      out[k] = { at: V(toward([d.r * (k === 'snare' ? 0.04 : 0.12), 0, 0.5])), up: d.up, r: d.r / 1000 };
    }
    for (const [k, c] of Object.entries(layout.cymbals)) {
      const { bell, cup, bow } = cymbalShape(c.r), q = c.r * { hihat: 0.8, crash: 0.9, ride: 0.58 }[k], t = (q - bell) / (c.r - bell);
      const toward = placed(c.at, c.up, [(k === 'ride' ? -160 : 60) - c.at[0], 0, 160 - c.at[2]]);
      out[k] = { at: V(toward([q, 0, -cup - bow * (0.42 * t + 0.58 * t ** 1.9) + 0.6])), up: c.up, r: c.r / 1000 };
    }
    return out;
  }
  let targets;
  /** What whoever plays it needs, in the kit's own frame, meters. */
  const station = {
    get seat() { return [...local([0, 0, 0]).slice(0, 1), state.seat, local([0, 0, 0])[2]]; },
    range: Object.freeze([THRONE.low / 1000, THRONE.high / 1000]), radius: THRONE.r / 1000,
    get struck() { return targets; },
    /** The footboard of `kick` or `hihat` as it is now: its hinge, the way along it, the way out of its top, and its length. */
    pedal(k) {
      const p = pedals[k], { slope } = boards[k], c = Math.cos(slope), s = Math.sin(slope);
      return { at: local([p.heel[0] - p.dir[0] * s * 6, p.heel[1] + c * 6, p.heel[2] - p.dir[2] * s * 6]), along: [p.dir[0] * c, s, p.dir[2] * c], up: [-p.dir[0] * s, c, -p.dir[2] * s], length: p.length / 1000 };
    },
    sticks: pair,
    stick: Object.freeze({ length: STICK.length / 1000, radius: STICK.r / 1000, hold: STICK.hold / 1000 }),
    /** Hands the sticks over to whoever sits down (`leave` is called if somebody else takes them), and lays them on the snare again. */
    take(leave) { const before = taken; taken = null; before?.(); taken = leave; },
    leave() { taken = null; placeSticks(); },
  };

  const api = {
    group, name: 'claudewig', kind: 'drum kit', dimensions: DRUM_KIT_DIMENSIONS, station,
    materials: Object.freeze({ ...mats }),
    /** The drums' sizes, inches across and deep: one of KIT_SIZES. */
    setSize(value) {
      build(known(KIT_SIZES, value, 'size'));
      targets = Object.freeze(struck());
      if (state.finish) paint();
      setMoving(now);
      return api;
    },
    /** A color by name (DRUM_COLORS), which brings the finish it is known in, or any hex color, which keeps the finish if it shows one. */
    setColor(value) {
      const named = Object.hasOwn(DRUM_COLORS, value) ? DRUM_COLORS[value] : null;
      if (!named && !HEX.test(value)) throw new TypeError(`color must be a six-digit hex color or one of ${Object.keys(DRUM_COLORS).join(', ')}`);
      state.color = named ? named.hex : value;
      if (named) state.finish = named.finish;
      else if (state.finish === 'natural' || !state.finish) state.finish = 'lacquer';
      paint();
      return api;
    },
    setFinish(value) { state.finish = known(DRUM_FINISHES, value, 'finish'); paint(); return api; },
    setShellWood(species) { state.shellWood = known(SHELL_WOODS, species, 'shell wood'); if (state.finish) paint(); paintInside(); return api; },
    setSnare(value) { state.snare = value === 'matching' ? value : known(SNARE_METALS, value, 'snare'); paint(); paintInside(); return api; },
    /** The metal of everything that is metal, by its name in METALS. */
    setHardware(metal) {
      const m = METALS[known(METALS, metal, 'metal')];
      state.hardware = metal;
      mats.metal.color.set(m.color);
      mats.metal.roughness = Math.max(0.07, m.roughness);
      return api;
    },
    setHeads(value) {
      const { color: c, roughness, opacity = 1 } = HEADS[known(HEADS, value, 'heads')], coat = value === 'coated' ? coatedMaps(GFX) : { map: null, bump: null };
      state.heads = value;
      mats.batter.color.set(c);
      Object.assign(mats.batter, { roughness, opacity, transparent: opacity < 1, depthWrite: opacity === 1, map: coat.map, bumpMap: coat.bump, needsUpdate: true });
      return api;
    },
    setFrontHead(value) {
      const was = state.frontHead, { face, port } = FRONT_HEADS[known(FRONT_HEADS, value, 'front head')], map = frontHead(GFX, value);
      state.frontHead = value;
      mats.front.color.set(map ? '#ffffff' : face);
      mats.front.map = map;
      mats.front.needsUpdate = true;
      if (state.size && was && Boolean(FRONT_HEADS[was].port) !== Boolean(port)) api.setSize(state.size);
      return api;
    },
    setCymbals(value) {
      const { color: c, roughness } = CYMBAL_FINISHES[known(CYMBAL_FINISHES, value, 'cymbal finish')], { map, bump } = cymbalMaps(GFX);
      state.cymbals = value;
      mats.cymbal.color.set(c);
      Object.assign(mats.cymbal, { roughness, map, bumpMap: bump, needsUpdate: true });
      return api;
    },
    setSticks(value) {
      const { color: c, tip, plain } = STICKS[known(STICKS, value, 'sticks')];
      state.sticks = value;
      for (const [mat, shade] of [[mats.stick, c], [mats.tip, tip ?? c]]) {
        mat.color.set(shade);
        if (plain || (tip && mat === mats.tip)) mat.map = mat.bumpMap = null; else dress(mat, 'hickory', 0.08);
        mat.needsUpdate = true;
      }
      return api;
    },
    /** How high the throne is set, in meters, as far as its post goes. Whoever sits down sets it to suit. */
    setSeat(height) {
      if (!Number.isFinite(height)) throw new TypeError('seat must be a height in meters');
      state.seat = Math.min(THRONE.high, Math.max(THRONE.low, height * 1000)) / 1000;
      throne.position.set(...local([0, state.seat * 1000, 0]));
      return api;
    },
    /**
     * The moving parts at a moment of `play`: the pedals, the beater, the hats and the swing of the cymbals. A drummer sitting at it
     * does this for it. `amount` (0 to 1) is how much of it: easing in and out of playing. `groove` is what is played (`createGroove`).
     */
    pose({ clip = 'play', time = 0, amount = 1, groove = GROOVE } = {}) {
      const k = clip === 'play' ? amount : 0, beat = time * TEMPO, { kickDown, hatOpen, rocking } = groove;
      setMoving(k ? {
        kick: kickDown(beat) * k, open: hatOpen(beat) * k + REST * (1 - k),
        rock: { crash: rocking('crash', beat, 0.16) * k, ride: rocking('ride', beat, 0.022) * k, hihat: rocking('hihat', beat, 0.014) * hatOpen(beat) * k },
      } : { kick: 0, open: REST });
      return api;
    },
    get info() {
      const inches = KIT_SIZES[state.size], shell = DRUMS.reduce((kg, k) => {
        const [d, h] = inches[k], ply = k === 'kick' ? 8 : 6.5, metal = k === 'snare' && state.snare !== 'matching';
        return kg + Math.PI * d * INCH * h * INCH * (metal ? 1 : ply) * 1e-9 * (metal ? 7850 : SHELL_WOODS[state.shellWood]);
      }, 0);
      return {
        name: 'Claudewig', kind: 'drum kit', ...DRUM_KIT_DIMENSIONS, ...state,
        /** Each drum's diameter and depth, inches. */
        drums: Object.fromEntries(DRUMS.map((k) => [k, [...inches[k]]])),
        /** The bare shells, in kilograms. */
        shellMass: Math.round(shell * 100) / 100,
      };
    },
    dispose() {
      taken?.();
      group.parent?.remove(group);
      for (const g of Object.values(pair)) g.parent?.remove(g);
      for (const m of made) m.geometry.dispose();
      for (const m of own) m.dispose();
    },
  };

  state.finish = finish === undefined ? null : known(DRUM_FINISHES, finish, 'finish');
  state.frontHead = known(FRONT_HEADS, front, 'front head');
  state.snare = snare === 'matching' ? snare : known(SNARE_METALS, snare, 'snare');
  state.shellWood = known(SHELL_WOODS, shellWood, 'shell wood');
  mats.badge.map = badge(GFX);
  api.setSeat(seat).setSize(size).setColor(color);
  if (finish !== undefined) api.setFinish(finish);
  api.setShellWood(shellWood).setSnare(snare).setHardware(hardware).setHeads(heads).setFrontHead(front).setCymbals(cymbals).setSticks(sticks).pose({ clip: 'idle' });
  return api;
}
