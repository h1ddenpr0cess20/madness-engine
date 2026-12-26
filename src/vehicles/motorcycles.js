/**
 * Two motorcycles, at real size in meters, modeled in Blender (scripts/motorcycles) and customized here: the Claudely-Davidson Heritage
 * Softclaude, a big V-twin cruiser in the classic style, and The Long Context, a raked and rigid chopper from Claude County Choppers.
 *
 *     import { createMotorcycle } from 'madness-engine/vehicles/motorcycles';
 *
 *     const bike = await createMotorcycle(GFX, 'cruiser', { palette: 'oxblood', scheme: 'flames', engine: { heads: 'knuckle' }, bars: 'apes' });
 *     scene.add(bike.group);
 *     bike.set({ colors: { body: '#0b5d5a' }, finish: 'flake', wheels: 'starburst' });   // anything, at any time
 *     man.ride(bike);                                                                    // any of the characters; `man.getOff()`
 *     stage.run((dt) => { bike.update(dt, { throttle, brake, steer }); man.pose({ clip: 'idle', time }); });
 *
 * It faces +z and stands on y = 0, about halfway between its wheels. What leans is `bike.machine`, in `bike.group`.
 */
import { createChain } from './motorcycles/chain.js';
import { attachHandling } from './motorcycles/handling.js';
import { clockFace, needleAt, paintwork } from './motorcycles/paint.js';
import {
  ENGINE_FINISHES, METALWORK, MOTORCYCLE_FINISHES, MOTORCYCLE_PALETTES, MOTORCYCLE_SCHEMES, MOTORCYCLE_SURFACES, hexOf, letteringOf, material, oneOf, unpack,
} from './motorcycles/finish.js';
import { LETTER_FACES, lettersOn, otherSide } from './boats/finish.js';

export { ENGINE_FINISHES, LETTER_FACES, METALWORK, MOTORCYCLE_FINISHES, MOTORCYCLE_PALETTES, MOTORCYCLE_SCHEMES, MOTORCYCLE_SURFACES };

/** What each part can be, with what it is called where the two differ. */
const SHARED = {
  heads: ['pan', 'knuckle', 'shovel', 'twin'], air: ['round', 'teardrop', 'stack'], primary: ['closed', 'open'], wheels: ['spoke', 'starburst', 'mag', 'solid'],
  tires: ['black', 'whitewall', 'wide whitewall'], seat: ['solo', 'two-up', 'king and queen'],
};
/** The motorcycles, by name: what each is called, what it is, the parts it can have, its extras, and what it is as it comes. */
export const MOTORCYCLES = Object.freeze({
  cruiser: Object.freeze({
    label: 'Heritage Softclaude', maker: 'Claudely-Davidson', about: 'classic V-twin cruiser',
    choices: Object.freeze({ ...SHARED, bars: ['beach', 'buckhorn', 'apes', 'drag'], exhaust: ['fishtail', 'slash', 'drag'] }),
    gear: Object.freeze(['windshield', 'saddlebags', 'backrest', 'lightbar', 'guard', 'mirrors', 'plate']),
    design: Object.freeze({
      palette: 'terracotta', scheme: 'two-tone', finish: 'gloss', name: 'Claudely-Davidson', face: 'brush', plateText: 'CLAUD 1', metal: 'chrome', pipes: 'chrome',
      engine: { heads: 'pan', air: 'round', primary: 'closed', finish: 'polished', cubes: 96 }, wheels: 'spoke', tires: 'wide whitewall', bars: 'beach', exhaust: 'fishtail', seat: 'two-up',
      gear: { windshield: true, saddlebags: true, backrest: true, lightbar: true, guard: true, mirrors: true, plate: true },
    }),
    load: () => import('./motorcycles/cruiser.js'),
  }),
  chopper: Object.freeze({
    label: 'The Long Context', maker: 'Claude County Choppers', about: 'raked, rigid chopper',
    choices: Object.freeze({ ...SHARED, bars: ['apes', 'zed', 'beach', 'drag'], exhaust: ['drag', 'shotgun', 'turnout'], tank: ['stretched', 'peanut', 'coffin'] }),
    gear: Object.freeze(['sissybar', 'frontfender', 'mirrors', 'plate']),
    design: Object.freeze({
      palette: 'midnight oil', scheme: 'flames', finish: 'flake', name: 'Long Context', face: 'racing', plateText: '200K', metal: 'chrome', pipes: 'chrome',
      engine: { heads: 'knuckle', air: 'teardrop', primary: 'open', finish: 'polished', cubes: 114 }, wheels: 'starburst', tires: 'black', bars: 'apes', exhaust: 'drag', seat: 'solo', tank: 'stretched',
      gear: { sissybar: true, frontfender: false, mirrors: false, plate: true },
    }),
    load: () => import('./motorcycles/chopper.js'),
  }),
});
/** The engine's sizes, in cubic inches. */
export const ENGINE_SIZES = Object.freeze([74, 80, 88, 96, 103, 114, 124, 131]);
const ENGINE_KEYS = ['heads', 'air', 'primary'];
const PARTS_OF = ['wheels', 'bars', 'exhaust', 'seat', 'tank'];

/** Builds a motorcycle: see above. `options` is its design (all of it can be changed with `set`), as `bike.design` gives it back. */
export async function createMotorcycle(GFX, kind = 'cruiser', options = {}) {
  const make = MOTORCYCLES[oneOf(kind, MOTORCYCLES, 'motorcycle')];
  const [{ PARTS, INFO: info }, { PARTS: ENGINE }] = await Promise.all([make.load(), import('./motorcycles/engine.js')]);
  const group = new GFX.Group(), machine = new GFX.Group();
  group.name = `${make.maker} ${make.label}`;
  machine.name = 'machine';
  group.add(machine);

  const materials = {};
  /** What turns or slides is in a joint of its own, and is laid in it as it is on the machine: { outer, moves, inner (which holds the parts) }. */
  const joints = {};
  const joint = (name, at, parent = machine) => {
    const moves = new GFX.Group(), inner = new GFX.Group();
    moves.name = name;
    const from = parent.userData.at ?? [0, 0, 0];
    moves.position.set(...at.map((v, i) => v - from[i]));
    moves.add(inner);
    moves.userData.at = at;
    inner.position.set(...at.map((v) => -v));
    inner.userData.of = moves;
    parent.add(moves);
    return (joints[name] = { moves, inner, home: moves.position.clone() });
  };
  const up = [0, Math.cos(info.steer.rake), -Math.sin(info.steer.rake)];
  const steer = joint('steer', info.steer.at), slider = joint('slider', info.front.at, steer.moves), front = joint('front wheel', info.front.at, slider.moves);
  const arm = info.swingarm ? joint('swingarm', info.swingarm.at) : null, rear = joint('rear wheel', info.rear.at, arm?.moves ?? machine);
  const prop = joint('stand', info.stand.at), needle = joint('needle', info.needle.at, info.needle.on === 'steer' ? steer.moves : machine);
  if (info.chain) joint('sprocket', [0, ...info.chain.front]);
  const engine = new GFX.Group();
  engine.name = 'engine';
  engine.position.set(...info.engine);
  machine.add(engine);

  const design = { ...structuredClone(make.design), colors: {} };
  /** What is chosen of each thing a part can depend on. */
  const chosen = () => ({ ...design.engine, ...Object.fromEntries(PARTS_OF.map((k) => [k, design[k]])), ...design.gear });
  const wanted = (when, now) => !when || Object.entries(when).every(([k, any]) => any.split('|').includes(String(now[k])));
  // Each part is made when it is first wanted.
  const meshes = [];
  const slots = [
    ...ENGINE.map((part) => ({ part, into: [engine] })),
    ...PARTS.filter((part) => part.joint !== 'chain').map((part) => ({ part, into: part.joint === 'wheels' ? [front, rear] : [part.joint ? joints[part.joint].inner : machine] })),
  ].map((slot) => ({ ...slot, meshes: null }));
  function fit() {
    const now = chosen();
    for (const slot of slots) {
      const on = wanted(slot.part.when, now);
      if (on && !slot.meshes) {
        const geometry = unpack(GFX, slot.part), key = slot.part.material;
        materials[key] ??= material(GFX, key);
        slot.meshes = slot.into.map((into) => {
          const mesh = new GFX.Mesh(geometry, materials[key]);
          mesh.name = slot.part.name;
          mesh.castShadow = key !== 'glass' && key !== 'lens';
          mesh.receiveShadow = true;
          // (A wheel for both axles is modeled about its own middle, which is where its joint turns.)
          (into.moves ?? into).add(mesh);
          return mesh;
        });
        meshes.push(...slot.meshes);
      }
      for (const mesh of slot.meshes ?? []) mesh.visible = on;
    }
  }

  const links = PARTS.filter((part) => part.joint === 'chain');
  if (links.length) materials.chain = material(GFX, 'chain');
  const chain = links.length ? createChain(GFX, info.chain, Object.fromEntries(links.map((part) => [part.name.split(' ')[1], unpack(GFX, part)])), materials.chain) : null;
  if (chain) machine.add(...chain.meshes);

  const letters = {};
  /** Lettering on `patches`, made again when what it says, its face or where it is has changed. */
  function write(key, text, patches, surface, face, id = '') {
    const said = `${face} ${text} ${id}`, was = letters[key];
    if (was?.said === said) return;
    if (was?.mesh) { was.mesh.parent.remove(was.mesh); was.mesh.geometry.dispose(); }
    const g = text ? lettersOn(GFX, patches, text, { face }) : null;
    letters[key] = { said, mesh: null };
    if (!g) return;
    const mesh = new GFX.Mesh(g, materials[surface]);
    mesh.name = key;
    machine.add(mesh);
    letters[key].mesh = mesh;
  }

  for (const key of ['lettering', 'plate ink']) (materials[key] = material(GFX, key)).side = GFX.DoubleSide;
  let painted = '';
  /** Colors, metals, paint and lettering, as `design` has them now. */
  function dress() {
    const own = { ...MOTORCYCLE_PALETTES[design.palette], ...design.colors }, given = (key) => own[key] ?? MOTORCYCLE_SURFACES[key][0];
    const lettering = design.colors.lettering ?? letteringOf(design.scheme, own);
    const [rough, metal, coat] = MOTORCYCLE_FINISHES[design.finish];
    for (const [key, m] of Object.entries(materials)) {
      const surface = key.replace(/^(body|whitewall) .*/, '$1'), is = MOTORCYCLE_SURFACES[surface];
      if (!is) continue;
      const metalwork = { chrome: design.metal, rims: design.metal, pipes: design.pipes }[surface], casting = ENGINE_FINISHES[design.engine.finish][surface];
      const [color, roughness, metalness] = metalwork ? METALWORK[metalwork] : casting ?? is;
      m.color.set(surface === 'lettering' ? lettering : design.colors[surface] ?? (metalwork || casting ? color : given(surface)));
      Object.assign(m, surface === 'body' ? { roughness: rough, metalness: metal, clearcoat: coat } : { roughness, metalness });
      if (surface === 'whitewall') {
        const white = design.tires === 'wide whitewall' || (design.tires === 'whitewall' && key.endsWith('outer'));
        if (!white) m.color.set(given('tire'));
        m.roughness = MOTORCYCLE_SURFACES[white ? 'whitewall' : 'tire'][1];
      }
    }
    const colors = Object.fromEntries(['body', 'panel', 'stripe'].map((k) => [k, given(k)])), size = { ...info.paint, tank: info.paint.tank[design.tank] ?? info.paint.tank };
    const now = JSON.stringify([colors, design.scheme, design.finish, design.tank]);
    if (now !== painted) {
      painted = now;
      for (const panel of ['tank', 'front', 'rear']) {
        const m = materials[`body ${panel}`] ??= material(GFX, `body ${panel}`), map = paintwork(GFX, { panel, size: size[panel], scheme: design.scheme, finish: design.finish, colors });
        m.map?.dispose();
        m.map = map;
        m.needsUpdate = true;
      }
    }
    // (What is drawn has its colors in it.)
    for (const panel of ['tank', 'front', 'rear']) if (materials[`body ${panel}`].map) materials[`body ${panel}`].color.set('#ffffff');
    if (materials.dial && materials.dial.map === null) { materials.dial.map = clockFace(GFX, make.maker.split(/[- ]/)[0]); if (materials.dial.map) { materials.dial.color.set('#ffffff'); materials.dial.needsUpdate = true; } }
    const patch = Array.isArray(info.name) ? info.name : info.name[design.tank];
    write('tank name', design.name, [patch, otherSide(patch)], 'lettering', design.face, design.tank);
    write('plate number', design.gear.plate ? design.plateText : '', [info.plate], 'plate ink', 'racing');
  }

  /** Changes any of its design; all of it is checked before any is put on. */
  function set(patch = {}) {
    const next = { ...design, ...patch, colors: { ...design.colors }, gear: { ...design.gear, ...patch.gear }, engine: { ...design.engine, ...patch.engine } };
    for (const k of Object.keys(patch)) oneOf(k, [...Object.keys(make.design), 'colors'], 'choice');
    oneOf(next.palette, MOTORCYCLE_PALETTES, 'palette'); oneOf(next.scheme, MOTORCYCLE_SCHEMES, 'scheme'); oneOf(next.finish, MOTORCYCLE_FINISHES, 'finish'); oneOf(next.face, LETTER_FACES, 'face');
    oneOf(next.metal, METALWORK, 'metal'); oneOf(next.pipes, METALWORK, 'metal for the pipes');
    for (const [k, list] of Object.entries(make.choices)) oneOf(ENGINE_KEYS.includes(k) ? next.engine[k] : next[k], list, k);
    for (const k of Object.keys(next.engine)) oneOf(k, Object.keys(make.design.engine), 'part of an engine');
    oneOf(next.engine.finish, ENGINE_FINISHES, 'engine finish');
    if (!(next.engine.cubes >= 30 && next.engine.cubes <= 200)) throw new RangeError('motorcycle: an engine has 30 to 200 cubic inches');
    for (const [k, v] of Object.entries(next.gear)) { oneOf(k, make.gear, 'gear'); if (typeof v !== 'boolean') throw new TypeError(`motorcycle: gear ${k} is on or off (true or false)`); }
    for (const k of ['name', 'plateText']) if (typeof next[k] !== 'string') throw new TypeError(`motorcycle: ${k} must be a string`);
    // (A palette is put on whole: the colors changed before it go with the last one.)
    if (patch.palette && !patch.colors) next.colors = {};
    for (const [k, v] of Object.entries(patch.colors ?? {})) { oneOf(k, MOTORCYCLE_SURFACES, 'surface'); if (v === null) delete next.colors[k]; else next.colors[k] = hexOf(v, k); }
    Object.assign(design, next);
    fit();
    dress();
    return bike;
  }

  const turnUp = new GFX.Vector3(...up), q = new GFX.Quaternion(), V = new GFX.Vector3(), W = new GFX.Vector3(), way = new GFX.Vector3(...info.needle.way), unitOf = (a, b) => V.set(...a.map((v, i) => v - (b?.[i] ?? 0))).normalize().clone();
  const folded = new GFX.Quaternion().setFromUnitVectors(unitOf(info.stand.foot, info.stand.at), unitOf(info.stand.up)), down = new GFX.Quaternion();
  const now = { steer: 0, front: 0, rear: 0, stand: 1, brake: 0, throttle: 0 };
  /** Moves what moves: the bars turned `steer` radians to the left, the fork and the rear arm down (0 to 1), the stand (1 is down), the wheels and the clock. */
  function work({ steer: turned = now.steer, front: dive = now.front, rear: squat = now.rear, stand = now.stand, wheels = null, mph = null, brake = now.brake, throttle = now.throttle } = {}) {
    Object.assign(now, { steer: turned, front: dive, rear: squat, stand, brake, throttle });
    steer.moves.quaternion.setFromAxisAngle(turnUp, turned);
    slider.moves.position.copy(slider.home).addScaledVector(turnUp, dive * info.fork);
    if (arm) arm.moves.rotation.x = Math.asin((squat * info.swingarm.travel) / (info.swingarm.at[2] - info.rear.at[2]));
    prop.moves.quaternion.copy(folded).slerp(down, stand);
    if (wheels) {
      front.moves.rotation.x = wheels.front;
      rear.moves.rotation.x = wheels.rear;
      if (chain) joints.sprocket.moves.rotation.x = chain.run(wheels.rear);
    }
    if (mph !== null) needle.moves.quaternion.setFromAxisAngle(way, -needleAt(mph));
    if (materials['red lamp']) materials['red lamp'].emissiveIntensity = 0.25 + 1.6 * brake;
    return bike;
  }

  /** Its lamps, on or off. */
  function lights(on) {
    materials.bulb.emissiveIntensity = on ? 4 : 0;
    materials.reflector.emissive.set('#ffe9b8');
    materials.reflector.emissiveIntensity = on ? 0.8 : 0;
    return bike;
  }

  const lay = new GFX.Matrix4(), outlines = new Map();
  /**
   * How far out the parts that `takes` picks reach along axis `out` (times `way`), as a table over the other two, `u` and `v`: a function of
   * them, -Infinity where there is nothing. Worked out when it is first asked for with the parts there are now.
   */
  function outline(key, takes, out, way, u, v) {
    const said = `${key} ${JSON.stringify(chosen())}`;
    if (outlines.has(said)) return outlines.get(said);
    const STEP = 0.008, [u0, u1] = [-0.44, 1.2], [v0, v1] = [-1.4, 0.7], w = Math.round((u1 - u0) / STEP), h = Math.round((v1 - v0) / STEP), far = new Float32Array(w * h).fill(-Infinity);
    for (const { part, into, meshes: made } of slots) {
      if (!made?.[0].visible || part.joint || !takes(part.name)) continue;
      const P = made[0].geometry.attributes.position.array, I = made[0].geometry.index.array, from = into[0] === engine ? info.engine : [0, 0, 0];
      const get = (i, a) => P[i * 3 + a] + from[a];
      for (let k = 0; k < I.length; k += 3) {
        const [a, b, c] = [I[k], I[k + 1], I[k + 2]], [au, bu, cu] = [get(a, u), get(b, u), get(c, u)], [av, bv, cv] = [get(a, v), get(b, v), get(c, v)], d = (bv - cv) * (au - cu) + (cu - bu) * (av - cv);
        if (Math.abs(d) < 1e-12) continue;
        for (let i = Math.max(0, Math.ceil((Math.min(au, bu, cu) - u0) / STEP)), to = Math.min(w - 1, Math.floor((Math.max(au, bu, cu) - u0) / STEP)); i <= to; i++) {
          for (let j = Math.max(0, Math.ceil((Math.min(av, bv, cv) - v0) / STEP)), end = Math.min(h - 1, Math.floor((Math.max(av, bv, cv) - v0) / STEP)); j <= end; j++) {
            const U = u0 + i * STEP, V_ = v0 + j * STEP, p = ((bv - cv) * (U - cu) + (cu - bu) * (V_ - cv)) / d, r = ((cv - av) * (U - cu) + (au - cu) * (V_ - cv)) / d;
            if (p < -1e-6 || r < -1e-6 || p + r > 1 + 1e-6) continue;
            const x = way * (p * get(a, out) + r * get(b, out) + (1 - p - r) * get(c, out));
            if (x > far[j * w + i]) far[j * w + i] = x;
          }
        }
      }
    }
    const look = (U, V_) => { const i = Math.round((U - u0) / STEP), j = Math.round((V_ - v0) / STEP); return i < 0 || j < 0 || i >= w || j >= h ? -Infinity : far[j * w + i]; };
    Object.assign(look, { far, w, h, u0, v0, STEP });
    if (outlines.size > 12) outlines.clear();
    outlines.set(said, look);
    return look;
  }
  /**
   * How high cloth lies over what there is of it behind `front`, as a function of (x, z): a hand's breadth clear of its edges and down from there
   * no steeper than cloth goes, with no drop anywhere for it to catch on and slip off.
   */
  function draped(front) {
    const { far, w, h, u0, v0, STEP } = outline('over', (name) => !/^(boards|pegs|pedals|guard)/.test(name), 1, 1, 0, 2), said = `draped ${front} ${JSON.stringify(chosen())}`;
    if (outlines.has(said)) return outlines.get(said);
    const EDGE = 0.03, STEEP = 1.3, PAD = 44, W = w + PAD, H = h + PAD, T = new Float32Array(W * H).fill(-9), n = Math.ceil(EDGE / STEP);
    for (let j = 0; j < h && v0 + j * STEP <= front; j++) for (let i = 0; i < w; i++) {
      const y = far[j * w + i];
      if (y > -1) for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) if (a * a + b * b <= n * n) { const k = (j + b + PAD / 2) * W + i + a + PAD / 2; if (T[k] < y) T[k] = y; }
    }
    const near = STEEP * STEP, slant = near * Math.SQRT2;
    for (let j = 1; j < H; j++) { for (let i = 1; i < W - 1; i++) { const k = j * W + i; T[k] = Math.max(T[k], T[k - 1] - near, T[k - W] - near, T[k - W - 1] - slant, T[k - W + 1] - slant); } }
    for (let j = H - 2; j >= 0; j--) { for (let i = W - 2; i > 0; i--) { const k = j * W + i; T[k] = Math.max(T[k], T[k + 1] - near, T[k + W] - near, T[k + W + 1] - slant, T[k + W - 1] - slant); } }
    const look = (x, z) => {
      const i = (x - u0) / STEP + PAD / 2, j = (z - v0) / STEP + PAD / 2, p = Math.min(W - 2.001, Math.max(1, i)), q = Math.min(H - 2.001, Math.max(1, j)), a = Math.floor(p), b = Math.floor(q), f = p - a, g = q - b, k = b * W + a;
      return (T[k] * (1 - f) + T[k + 1] * f) * (1 - g) + (T[k + W] * (1 - f) + T[k + W + 1] * f) * g - STEEP * STEP * Math.hypot(i - p, j - q);
    };
    outlines.set(said, look);
    return look;
  }
  /** What is not between a rider's legs. */
  const APART = /^(boards|pegs|pedals|guard|stand|pillion|saddlebags|struts|rear fender|tail lamp|plate|backrest|sissy bar|mufflers)/;

  let seated = null;
  const bike = {
    group, machine, kind, label: make.label, maker: make.maker, info, materials, joints: Object.fromEntries(Object.entries(joints).map(([k, j]) => [k, j.moves])), set, work, lights,
    get design() { return { ...design, colors: { ...design.colors }, gear: { ...design.gear }, engine: { ...design.engine } }; },
    /** Tells it whether it is drawn in the style of whoever is on it (people/shonen/held.js gives it that figure's materials). */
    drawn(on) { chain?.drawn(on); },
    /** Who is on it, or null. */
    get rider() { return seated?.who ?? null; },
    /** What it has for whoever rides it, in `machine`'s space: people/rider.js sits on this. */
    saddle: {
/** The lowest of its seat; and a key that changes when whoever is on it has to sit another way. */
      get seat() { return info.seat[design.seat]; },
      get fit() { return JSON.stringify(chosen()); },
      /** How far ahead of that somebody can sit (m). */
      ahead: 0.02,
      /** How far back the hips are tipped (radians), which way the knees go round the tank (out, ahead), and where a foot comes down (out, ahead). */
      recline: kind === 'cruiser' ? 0.10 : 0.26, knee: kind === 'cruiser' ? [0.55, 0.45] : [0.42, 0.3], stance: kind === 'cruiser' ? [0.39, -0.08] : [0.35, -0.27],
      /** How high its seat is, how cloth lies over all of it behind `front`, and its tank, as functions of (x, z), and how far out it is on side `S`, of (y, z); -Infinity where there is nothing. */
      top: () => outline('top', (name) => name.startsWith('seat '), 1, 1, 0, 2),
      over: () => draped(info.seat[design.seat][2] - 0.10),
      tank: () => outline('tank', (name) => name.startsWith('tank'), 1, 1, 0, 2),
      side: (S) => outline(`side ${S}`, (name) => !APART.test(name), 0, S === 'L' ? 1 : -1, 1, 2),
      /** How long a foot there is room for (m). */
      room: kind === 'cruiser' ? 0.285 : 0.31,
      /** Where foot `S` rests: { heel, along (heel to toe), up (out of the sole) }. */
      foot(S) { const m = S === 'L' ? 1 : -1, { heel, along, up: out } = info.feet, side = ([x, y, z]) => [m * x, y, z]; return { heel: side(heel), along: side(along), up: side(out) }; },
      /** The level ground under (x, z), as the machine leans now: { at, up }. */
      ground(x, z) {
        machine.updateMatrix();
        V.set(x, 0, z).applyMatrix4(lay.copy(machine.matrix).invert());
        const e = machine.matrix.elements;
        return { at: [V.x, V.y, V.z], up: [e[1], e[5], e[9]] };
      },
      get steer() { return now.steer; },
      get throttle() { return now.throttle; },
      /** The grip for hand `S` ('L' or 'R'), where the bars have it: { at, along (out to its end), r }. */
      grip(S) {
        const { grip, along, r } = info.grips[design.bars], m = S === 'L' ? 1 : -1, pivot = info.steer.at;
        q.setFromAxisAngle(turnUp, now.steer);
        V.set(m * grip[0] - pivot[0], grip[1] - pivot[1], grip[2] - pivot[2]).applyQuaternion(q);
        W.set(m * along[0], along[1], along[2]).applyQuaternion(q);
        return { at: [V.x + pivot[0], V.y + pivot[1], V.z + pivot[2]], along: [W.x, W.y, W.z], r };
      },
      /** How much of its weight is on a foot on the ground (the left), 0 to 1; how far it leans, how fast it goes and how fast it turns. */
      get weight() { return bike.state?.foot ?? 0; },
      get lean() { return bike.state?.lean ?? 0; },
      get speed() { return bike.state?.speed ?? 0; },
      get turn() { return bike.state?.turn ?? 0; },
      /** Takes the seat for `who`; `leave` is called if somebody else takes it. */
      take(who, leave) {
        const last = seated;
        seated = null;
        last?.leave();
        seated = { who, leave };
        if (bike.state && Math.abs(bike.state.speed) < 0.05) bike.settle();
      },
      leave() { seated = null; if (bike.state && Math.abs(bike.state.speed) < 0.05) bike.settle(); },
    },
    /** Stands it where it is as it is when it is still: on its stand, or on its rider's foot. */
    settle() { const { x, z, heading } = bike.state, y = group.position.y, { x: a } = group.rotation; bike.place(x, z, heading); group.position.y = y; group.rotation.x = a; return bike; },
    dispose() {
      seated?.leave();
      group.traverse((o) => o.geometry?.dispose());
      for (const m of Object.values(materials)) { m.map?.dispose(); m.dispose(); }
      group.parent?.remove(group);
    },
  };
  set(options);
  attachHandling(bike, info, () => design.engine.cubes);
  bike.place(0, 0, 0);
  return bike;
}

/** Whether `thing` is a motorcycle to get on. */
export const isMotorcycle = (thing) => Boolean(thing && typeof thing === 'object' && thing.saddle && thing.machine && MOTORCYCLES[thing.kind]);
