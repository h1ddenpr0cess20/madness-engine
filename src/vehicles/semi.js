/**
 * A highway tractor and its trailer, at real size in meters, modeled in Blender (scripts/semi) and customized here: the Freightclauder
 * Cascadence, a conventional with a raised-roof sleeper, all of its engine under a hood that tilts, its cab and bunks inside doors that open,
 * and a 53-foot dry van, refrigerated trailer or flatbed behind it.
 *
 *     import { createSemi } from 'madness-engine/vehicles/semi';
 *
 *     const semi = await createSemi(GFX, { palette: 'terracotta', scheme: 'sweep', wheels: 'chrome', gear: { stacks: true }, trailer: { kind: 'reefer' } });
 *     scene.add(semi.group);
 *     semi.set({ colors: { body: '#0b5d5a' }, finish: 'metallic', trailer: { livery: 'bands' } });   // anything, at any time
 *     semi.open({ hood: 1, left: 0.8 });                                                             // the hood, the doors, the trailer's
 *     semi.lights({ low: true, turn: 'left' });
 *     stage.run((dt) => semi.update(dt, { throttle, brake, steer, handbrake }));
 *
 * It faces +z on y = 0, with the middle of the drive axles at its origin. The trailer is in `semi.group` too, and swings on the fifth wheel.
 */
import { LETTER_FACES, lettersOn, otherSide } from './boats/finish.js';
import {
  CANVAS, ENGINE_COLORS, PAINTED, SEMI_BRIGHTWORK, SEMI_FINISHES, SEMI_INTERIORS, SEMI_PALETTES, SEMI_SURFACES, TRAILER_SURFACES, hexOf, material, oneOf, surfaceOf, unpack,
} from './semi/finish.js';
import { DRIVE, attachHandling } from './semi/handling.js';
import { SEMI_SCHEMES, paintwork, screen } from './semi/paint.js';

export { ENGINE_COLORS, LETTER_FACES, SEMI_BRIGHTWORK, SEMI_FINISHES, SEMI_INTERIORS, SEMI_PALETTES, SEMI_SCHEMES, SEMI_SURFACES, TRAILER_SURFACES };

/** What each part of the tractor can be. */
export const SEMI_CHOICES = Object.freeze({
  grille: ['chrome', 'black', 'mesh', 'billet'], bumper: ['painted', 'chrome', 'black'], wheels: ['polished', 'chrome', 'black', 'steel', 'aero'], screens: ['digital', 'gauges'], bunk: ['up', 'down'],
});
/** What it can have or not: side fairings (steps and bare tanks without them), exhaust stacks behind the cab, a sun visor, a bull bar. */
export const SEMI_GEAR = Object.freeze(['fairings', 'stacks', 'visor', 'bullbar']);
/** The trailers, by `kind`: what each is, and what it weighs with nothing in it (kg). */
export const TRAILERS = Object.freeze({
  van: { label: '53 ft dry van', mass: 6800, load: () => import('./semi/trailer.js') },
  reefer: { label: '53 ft refrigerated trailer', mass: 7700, load: () => import('./semi/trailer.js') },
  flatbed: { label: '53 ft flatbed', mass: 6200, load: () => import('./semi/flatbed.js') },
  none: { label: 'no trailer', mass: 0, load: null },
});
/** What a flatbed can carry, and what that weighs (kg). */
export const TRAILER_LOADS = Object.freeze({ none: 0, lumber: 17500, coils: 20500 });
/** The engine's horsepower, least to most. */
export const SEMI_POWERS = Object.freeze([350, 400, 455, 505, 560, 605]);
const TRACTOR_MASS = 8900;

const DESIGN = {
  palette: 'terracotta', colors: {}, scheme: 'sweep', finish: 'metallic', brightwork: 'chrome', interior: 'slate',
  name: 'Long Context Lines', line: 'San Francisco, CA', number: '200', make: 'Freightclauder', plateText: 'CLAUD 18', face: 'racing',
  grille: 'chrome', bumper: 'painted', wheels: 'polished', screens: 'digital', bunk: 'up', gear: { fairings: true, stacks: false, visor: false, bullbar: false },
  engine: { hp: 505, color: 'cast', name: 'Claudesel 15' },
  trailer: { kind: 'van', name: 'Long Context', line: 'Lines', livery: 'sweep', plateText: '53 FT', skirts: true, tail: false, load: 'none', payload: 9000 },
};
const TEXTS = ['name', 'line', 'number', 'make', 'plateText'];

const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [p, q] = [light(a), light(b)]; return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };
/** Of `colors`, the one that reads best against all of `grounds` (an earlier one if it is about as good). */
const legible = (colors, grounds) => { const worst = (c) => Math.min(...grounds.map((g) => contrast(c, g))); return colors.reduce((best, c) => (worst(best) < 3 && worst(c) > worst(best) * 1.05 ? c : best)); };

/** How far the steering wheel turns for the road wheels' one, how far its pedals go down (radians), and its seats slide and rise (m). */
const WHEEL_TURNS = 9, PEDALS = Object.freeze({ throttle: 0.2, brake: -0.16 }), SEAT_GOES = Object.freeze({ slide: Object.freeze([-0.13, 0.12]), raise: Object.freeze([-0.06, 0.06]) });
/** How many times as wide as round what somebody holds a line round it is, when it is drawn in the style of who is in it. */
const INK = Object.freeze({ outside: 4, inside: 1, engine: 1.5 });
/** What is pressed in `s` (semi.state). (Backing, it is the throttle that moves it.) */
const pressed = (s) => (s?.reversing ? { throttle: Math.min(1, Math.abs(s.speed) > 0.05 ? 0.35 : 0), brake: s.brake } : { throttle: s?.throttle ?? 0, brake: s?.brake ?? 0 });

/**
 * Builds a truck: see above. `options` is its design (all of it can be changed with `set`), as `semi.design` gives it back, and what is only
 * settled here: `cabin: false` or `drivetrain: false` leaves out what is inside the cab, or under the hood, for a truck only ever seen going by; `apart: true`
 * keeps every part a mesh of its own (many more to draw), its name on it. Otherwise parts that go together are one mesh, with their names in `userData.parts`.
 */
export async function createSemi(GFX, { cabin = true, drivetrain = true, apart = false, ...options } = {}) {
  const group = new GFX.Group(), cab = new GFX.Group(), chassis = new GFX.Group(), rig = new GFX.Group();
  group.name = 'semi'; cab.name = 'cab'; chassis.name = 'chassis'; rig.name = 'trailer';
  group.add(chassis, cab, rig);
  const first = oneOf(options.trailer?.kind ?? DESIGN.trailer.kind, TRAILERS, 'trailer'), models = new Map();
  /** A trailer's model, loaded once for all that are in it. */
  const modelOf = async (kind) => { const load = TRAILERS[kind].load; if (!load) return null; const m = await load(); models.set(kind, m); return m; };
  const [BODY, FRAME, WHEELS, INSIDE, ENGINE] = await Promise.all([
    import('./semi/body.js'), import('./semi/chassis.js'), import('./semi/wheels.js'), cabin ? import('./semi/interior.js') : null, drivetrain ? import('./semi/engine.js') : null, modelOf(first),
  ]);
  const info = { ...BODY.INFO, ...FRAME.INFO, ...INSIDE?.INFO, ...ENGINE?.INFO }, { wheelbase, radius, track, tandem, hitch } = info;

  const materials = {}, meshes = [];
  const materialOf = (key) => (materials[key] ??= material(GFX, key));
  /** What turns is in a joint of its own, and is laid in it where it is on the truck: { moves, inner (which holds the parts) }. */
  const joint = (name, at, parent) => {
    const moves = new GFX.Group(), inner = new GFX.Group(), from = parent.userData.at ?? [0, 0, 0];
    moves.name = name;
    moves.position.set(...at.map((v, i) => v - from[i]));
    inner.position.set(...at.map((v) => -v));
    moves.userData.at = at;
    moves.add(inner);
    parent.add(moves);
    return { moves, inner };
  };
  const joints = {
    hood: joint('hood', info.hinges.hood, cab), 'door left': joint('door left', info.hinges['door left'], cab), 'door right': joint('door right', info.hinges['door right'], cab),
    ...Object.fromEntries(Object.entries(info.wipers).map(([k, w]) => [k, joint(k, w.at, cab)])),
    'knuckle left': joint('knuckle left', info.knuckles[0], chassis), 'knuckle right': joint('knuckle right', info.knuckles[1], chassis),
    ...Object.fromEntries(Object.entries(info.shafts).map(([k, w]) => [k, joint(k, w.at, chassis)])),
  };
  if (INSIDE) {
    joints['steering wheel'] = joint('steering wheel', info.wheel.at, cab);
    for (const n of ['throttle', 'brake']) joints[`${n} pedal`] = joint(`${n} pedal`, info.pedals[n].hinge, cab);
    for (const n of ['driver', 'passenger']) { const { seat, floor } = info[n]; joints[`${n} seat`] = joint(`${n} seat`, seat, cab); joints[`${n} bellows`] = joint(`${n} bellows`, [seat[0], floor + 0.055, seat[2]], cab); }
    for (const n of info.needles) joints[`${n.name} needle`] = joint(`${n.name} needle`, n.at, cab);
  }
  if (ENGINE) { joints.fan = joint('fan', info.fan, chassis); joints.crank = joint('crank', info.crank, chassis); }

  /** The meshes of a list of parts, each made when it is first wanted; parts alike in joint, choice and material are one. */
  function slotsOf(parts, into, places = joints, ink = INK.outside) {
    const lots = new Map();
    parts.forEach((part, i) => {
      // (The turn lamps work a side at a time.)
      for (const side of part.material === 'turn lamp' ? [1, -1] : [0]) {
        const key = apart ? i * 2 + (side > 0) : JSON.stringify([part.joint, part.when, part.material, side, part.on]);
        if (!lots.has(key)) lots.set(key, { parts: [], side, when: part.when, on: part.on, into: part.joint ? places[part.joint].inner : into, material: part.material + (side ? (side > 0 ? ' left' : ' right') : ''), meshes: null, ink });
        lots.get(key).parts.push(part);
      }
    });
    return [...lots.values()];
  }
  const chosen = () => ({ ...design, ...design.gear, upper: design.bunk, trailer: design.trailer.kind, skirts: design.trailer.skirts, tail: design.trailer.tail, load: design.trailer.load });
  const wanted = (when, now) => !when || Object.entries(when).every(([k, any]) => any.split('|').includes(String(now[k])));
  function fit(slots) {
    const now = chosen();
    for (const slot of slots) {
      const on = wanted(slot.when, now);
      if (on && !slot.meshes) {
        const surface = surfaceOf(slot.material), geometry = unpack(GFX, slot.parts, { side: slot.side, area: PAINTED[surface] ? CANVAS[PAINTED[surface]] : null });
        slot.meshes = [slot.into].flat().map((parent) => {
          const mesh = new GFX.Mesh(geometry, materialOf(slot.material));
          mesh.name = apart ? slot.parts[0].name : slot.material;
          mesh.userData.parts = slot.parts.map((p) => p.name);
          mesh.userData.ink = slot.ink;
          mesh.castShadow = !/^(glass|lens)$/.test(slot.material);
          mesh.receiveShadow = true;
          parent.add(mesh);
          return mesh;
        });
        meshes.push(...slot.meshes);
      }
      for (const mesh of slot.meshes ?? []) mesh.visible = on;
    }
  }

  // The wheels: about their own middles, the outside to +x; those on the right are turned round.
  const wheels = { steer: [], drive: [], trailer: [] };
  const wheel = (kind, side, y, z, parent) => {
    const at = new GFX.Group(), spin = new GFX.Group(), from = parent.userData?.at ?? [0, 0, 0];
    at.name = `${kind} wheel`;
    at.position.set(side * track[kind] - from[0], y - from[1], z - from[2]);
    if (side < 0) at.rotation.y = Math.PI;
    at.add(spin);
    parent.add(at);
    wheels[kind].push({ at, spin, side });
  };
  // ———————————————————————————————————————————— the seats
  const aboard = new Set();
  /** Who draws the truck in their own style (people/shonen/held.js): the first in it, if everybody in it is drawn in that one. */
  function artist() {
    const [first] = aboard, art = first?.art();
    return art && [...aboard].every((who) => who.art() === art) ? first : null;
  }
  /** A seat somebody can be put in (people/driver.js): its places are in the space of its `group`, which is on the cab's floor under it. */
  function seatOf(name) {
    const { seat, floor, back } = info[name], place = new GFX.Group(), from = [seat[0], floor, seat[2]], near = (p) => p.map((v, i) => v - from[i]);
    let taken = null, slide = 0, raise = 0;
    place.name = `${name}'s place`;
    place.position.set(...from);
    cab.add(place);
    const { wheel: w, pedals: p } = info;
    return Object.freeze({
      kind: 'truck seat', name, group: place, back,
      /** The top of its cushion, set as it is now. */
      get top() { return seat[1] - floor + raise; },
      get slide() { return slide; },
      /** Slid ahead and raised (m), each as far as it goes. */
      adjust(ahead = 0, up = 0) {
        slide = Math.min(SEAT_GOES.slide[1], Math.max(SEAT_GOES.slide[0], ahead)); raise = Math.min(SEAT_GOES.raise[1], Math.max(SEAT_GOES.raise[0], up));
        joints[`${name} seat`].moves.position.set(seat[0], seat[1] + raise, seat[2] + slide);
        joints[`${name} bellows`].moves.scale.y = 1 + raise / 0.21;
      },
      goes: SEAT_GOES,
      wheel: name === 'driver' ? Object.freeze({ at: near(w.at), way: w.way, r: w.radius, thick: 0.0165 }) : null,
      pedals: name === 'driver' ? Object.freeze(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, { at: near(v.at), lean: v.lean, hinge: v.hinge ? near(v.hinge) : null, turns: PEDALS[k] ?? 0 }]))) : null,
      /** What its driver is doing: the wheel's turn (radians, to the left), the pedals (0 to 1), and how fast it goes (m/s). */
      get now() { const s = state(); return { turn: (s?.steer ?? 0) * WHEEL_TURNS, ...pressed(s), speed: s?.speed ?? 0, steer: s?.steer ?? 0 }; },
      /** Where somebody getting out of it stands: on the road by its door. */
      out: near([Math.sign(seat[0]) * 2.0, 0, 4.4]),
      /** Taken by `who`: { art() (the style they are drawn in, or null), left() (called if somebody else takes it), redraw() (called when somebody else gets in) }. */
      take(who) {
        const was = taken;
        if (was) { taken = null; aboard.delete(was); was.left(); }
        taken = who;
        const others = [...aboard];
        aboard.add(who);
        for (const other of others) other.redraw();
      },
      leave(who) { if (taken === who) taken = null; aboard.delete(who); },
      truck: group,
      /** Whether the truck is `who`'s to draw. */
      drawnBy: (who) => artist() === who,
    });
  }
  const seats = INSIDE ? Object.freeze({ driver: seatOf('driver'), passenger: seatOf('passenger') }) : null;

  const design = structuredClone(DESIGN);
  const truck = [...slotsOf(BODY.PARTS, cab), ...slotsOf(FRAME.PARTS, chassis), ...(INSIDE ? slotsOf(INSIDE.PARTS, cab, joints, INK.inside) : []), ...(ENGINE ? slotsOf(ENGINE.PARTS, chassis, joints, INK.engine) : [])];
  for (const side of [1, -1]) { wheel('steer', side, radius, wheelbase, joints[side > 0 ? 'knuckle left' : 'knuckle right'].moves); for (const z of tandem) wheel('drive', side, radius, z, chassis); }
  const rolling = (kinds) => slotsOf(WHEELS.PARTS.filter((p) => p.on.some((k) => kinds.includes(k)))).map((slot) => ({ ...slot, into: kinds.filter((k) => slot.on.includes(k)).flatMap((k) => wheels[k].map((w) => w.spin)) }));
  truck.push(...rolling(['steer', 'drive']));

  let wiping = false, gone = false, made = null;
  const state = () => made?.state;

  // ———————————————————————————————————————————— the trailer
  let trailer = null, coupled = true, parked = null, ready = Promise.resolve();
  function strip() {
    if (!trailer) return;
    for (const key of Object.keys(letters)) if (letters[key].of === 'trailer') { letters[key].mesh?.geometry.dispose(); delete letters[key]; }
    rig.traverse((o) => o.geometry?.dispose());
    rig.clear();
    wheels.trailer.length = 0;
    trailer = null;
  }
  /** Puts the trailer of the design behind it: at once if its model is here, or else when it is (`semi.ready`). */
  function hang() {
    const { kind } = design.trailer;
    if (trailer?.kind === kind) return;
    if (kind === 'none') { strip(); return; }
    const model = models.get(kind);
    if (!model) { ready = modelOf(kind).then(() => { if (!gone && design.trailer.kind === kind) { hang(); fit(trailer.slots); dress(); semi.update(0); } }); return; }
    // (The two boxes are one model.)
    if (trailer && trailer.kind !== 'flatbed' && kind !== 'flatbed') { trailer.kind = kind; return; }
    strip();
    const { INFO, PARTS } = model, own = {};
    own.legs = joint('legs', INFO.legs.at, rig);
    if (INFO.gates) for (const [k, s] of [['gate left', 1], ['gate right', -1]]) own[k] = joint(k, [s * INFO.gates.at[0], INFO.gates.at[1], INFO.gates.at[2]], rig);
    for (const [, y, z] of INFO['trailer axles']) for (const side of [1, -1]) wheel('trailer', side, y, z, rig);
    trailer = { kind, info: INFO, joints: own, slots: [...slotsOf(PARTS, rig, own), ...rolling(['trailer'])] };
    trailer.reach = -INFO['trailer axles'].reduce((a, [, , z]) => a + z, 0) / INFO['trailer axles'].length;
  }

  // ———————————————————————————————————————————— lettering
  const letters = {};
  /** Lettering on `patches`, made again when what it says, its face or where it is has changed. */
  function write(key, text, patches, surface, into, { face = design.face, of = 'truck' } = {}) {
    const said = JSON.stringify([face, text, patches[0]?.[0]?.[0]]), was = letters[key];
    if (was?.said === said) return;
    if (was?.mesh) { was.mesh.parent?.remove(was.mesh); was.mesh.geometry.dispose(); }
    const g = text ? lettersOn(GFX, patches, text, { face }) : null;
    letters[key] = { said, of, mesh: null };
    if (!g) return;
    const m = materialOf(surface);
    m.side = GFX.DoubleSide;
    const mesh = new GFX.Mesh(g, m); mesh.userData.ink = 0;
    mesh.name = key;
    into.add(mesh);
    letters[key].mesh = mesh;
  }
  /** A patch along the side of a box trailer: from `front` back `long`, foot at `y`, `high` tall, read from the front on the left side. */
  // (Clear of the rivets.)
  const board = (x, y, high, front, long) => [y, y + high].map((h) => Array.from({ length: 13 }, (_, i) => [x + 0.005, h, front - (long * i) / 12]));

  for (const surface of ['truck lettering', 'trailer lettering', 'door lettering']) (materials[surface] = material(GFX, 'lettering')).name = `semi ${surface}`;
  materials.badge = material(GFX, 'badge');
  const screens = {};
  if (INSIDE) {
    for (const [name, choice] of [['cluster', 'digital'], ['info', 'gauges'], ['center', null]]) {
      const g = new GFX.BufferGeometry(), made = screen(GFX, name);
      g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(info[`${name} screen`].flat()), 3));
      g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      g.setIndex(new GFX.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
      g.computeVertexNormals();
      const m = new GFX.MeshBasicMaterial({ name: `semi ${name} screen`, color: new GFX.Color(made ? '#ffffff' : '#16222b'), side: GFX.DoubleSide });
      if (made) m.map = made.map;
      const mesh = new GFX.Mesh(g, m); mesh.userData.ink = 0;
      mesh.name = `${name} screen`;
      cab.add(mesh);
      screens[name] = { mesh, choice, draw: made?.draw ?? null, said: '' };
    }
  }

  // The two air lines and the electric one, coiled, from the post behind the cab to the nose of the trailer.
  const LINES = { blue: 1, green: 1, red: 1 }, TURNS = 15, PER = 10, RING = 5;
  const lines = Object.keys(LINES).map((key) => {
    const rows = TURNS * PER + 1, g = new GFX.BufferGeometry(), index = [];
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < RING; j++) { const a = i * RING + j, b = i * RING + ((j + 1) % RING); index.push(a, b, b + RING, a, b + RING, a + RING); }
    g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(rows * RING * 3), 3));
    g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(rows * RING * 3), 3));
    g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array(rows * RING * 2), 2));
    g.setIndex(new GFX.BufferAttribute(Uint16Array.from(index), 1));
    const mesh = new GFX.Mesh(g, materialOf(key));
    mesh.name = `${key} line`;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { key, mesh, rows };
  });
  let strung = null;
  function string() {
    const on = Boolean(trailer) && coupled, bend = state()?.bend ?? 0;
    for (const { mesh } of lines) mesh.visible = on;
    if (!on) { strung = null; return; }
    const key = `${trailer.kind} ${bend.toFixed(3)}`;
    if (strung === key) return;
    strung = key;
    const ends = trailer.info[trailer.kind === 'flatbed' ? 'bed lines' : 'trailer lines'], c = Math.cos(-bend), s = Math.sin(-bend);
    for (const { key: name, mesh, rows } of lines) {
      const a = info.lines[name], [ex, ey, ez] = ends[name], b = [ex * c + ez * s, ey, -ex * s + ez * c + hitch[2]];
      const P = mesh.geometry.attributes.position.array, N = mesh.geometry.attributes.normal.array, sag = 0.16;
      const mid = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], at = [];
      for (let i = 0; i < rows; i++) {
        const t = i / (rows - 1), m = mid(t), q = mid(Math.min(1, t + 0.01)), r = mid(Math.max(0, t - 0.01)), d = [q[0] - r[0], q[1] - r[1], q[2] - r[2]], l = Math.hypot(...d), w = d.map((v) => v / l);
        const u = [w[2], 0, -w[0]], ul = Math.hypot(u[0], u[2]) || 1, U = [u[0] / ul, 0, u[2] / ul], V = [w[1] * U[2], w[2] * U[0] - w[0] * U[2], -w[1] * U[0]], turn = t * TURNS * Math.PI * 2, R = 0.036 * Math.min(1, t * 9, (1 - t) * 9);
        at.push([0, 1, 2].map((k) => m[k] + R * (Math.cos(turn) * U[k] + Math.sin(turn) * V[k])));
      }
      for (let i = 0; i < rows; i++) {
        const p = at[Math.max(0, i - 1)], q = at[Math.min(rows - 1, i + 1)], d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d) || 1, w = d.map((v) => v / l), side = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        const U = [w[1] * side[2] - w[2] * side[1], w[2] * side[0] - w[0] * side[2], w[0] * side[1] - w[1] * side[0]], ul = Math.hypot(...U), e = U.map((v) => v / ul), f = [w[1] * e[2] - w[2] * e[1], w[2] * e[0] - w[0] * e[2], w[0] * e[1] - w[1] * e[0]];
        for (let j = 0; j < RING; j++) { const x = (j / RING) * Math.PI * 2, o = (i * RING + j) * 3; for (let k = 0; k < 3; k++) { N[o + k] = Math.cos(x) * e[k] + Math.sin(x) * f[k]; P[o + k] = at[i][k] + 0.0065 * N[o + k]; } }
      }
      mesh.geometry.attributes.position.needsUpdate = true;
      mesh.geometry.attributes.normal.needsUpdate = true;
    }
  }

  // ———————————————————————————————————————————— its colors
  const painted = {};
  function dress() {
    const own = { ...SEMI_PALETTES[design.palette], ...SEMI_INTERIORS[design.interior], ...design.colors }, bright = SEMI_BRIGHTWORK[design.brightwork], shop = ENGINE_COLORS[design.engine.color];
    own.skirt ??= own['trailer skin'] ?? TRAILER_SURFACES.skirt[0];
    const rims = { chrome: SEMI_BRIGHTWORK.chrome, black: ['#0c0d0f', 0.2, 0.1] }[design.wheels];
    const ground = own['trailer skin'] ?? TRAILER_SURFACES['trailer skin'][0], box = { ground, accent: contrast(own.body, ground) > 1.4 ? own.body : own.panel, panel: own.panel, stripe: own.stripe };
    for (const [what, scheme, colors] of [['body', design.scheme, own], ['trailer skin', design.trailer.livery, box]]) {
      const m = materialOf(what), said = JSON.stringify([scheme, colors.body, colors.ground, colors.accent, colors.panel, colors.stripe]);
      if (painted[what] === said) continue;
      painted[what] = said;
      m.map?.dispose();
      m.map = paintwork(GFX, PAINTED[what], scheme, colors);
      m.needsUpdate = true;
    }
    const [rough, metal, coat] = SEMI_FINISHES[design.finish];
    for (const [key, m] of Object.entries(materials)) {
      const surface = surfaceOf(key), is = SEMI_SURFACES[surface] ?? TRAILER_SURFACES[surface];
      if (!is) continue;
      const plated = /^(chrome|bar|tank)$/.test(surface) ? bright : surface === 'alloy' ? rims : shop[surface];
      const [color, roughness, metalness] = plated ?? is;
      m.color.set(m.map ? '#ffffff' : design.colors[surface] ?? (plated ? color : own[surface] ?? color));
      Object.assign(m, surface === 'body' ? { roughness: rough, metalness: metal, clearcoat: coat } : { roughness, metalness });
    }
    const plain = (scheme) => ['plain', 'sweep', 'bands', 'flames', 'two-tone'].includes(scheme);
    materials['truck lettering'].color.set(design.colors.lettering ?? legible([own.lettering, own.stripe, '#fbf7ee', '#1b1c1f'], plain(design.scheme) ? [own.body] : [own.body, own.panel]));
    const named = legible([own.body, own.panel, '#1b1c1f', '#fbf7ee'], [ground]);
    materials['trailer lettering'].color.set(design.colors['trailer lettering'] ?? named);
    materials['door lettering'].color.set(design.colors['trailer lettering'] ?? legible([own.body, own.panel, '#1b1c1f', '#fbf7ee'], [own['trailer door'] ?? TRAILER_SURFACES['trailer door'][0]]));

    // What is written on it.
    for (const [side, patch] of [['left', (p) => p], ['right', otherSide]]) {
      const door = joints[`door ${side}`].inner;
      write(`door name ${side}`, design.name, [patch(info['door name'])], 'truck lettering', door);
      write(`door line ${side}`, design.line, [patch(info['door line'])], 'truck lettering', door);
      write(`number ${side}`, design.number, [patch(info['sleeper name'])], 'truck lettering', cab);
    }
    write('badge', design.make, [info.badge], 'badge', joints.hood.inner);
    write('front plate', design.plateText, [info['front plate']], 'plate ink', cab);
    write('rear plate', design.plateText, [info['rear plate']], 'plate ink', chassis);
    write('mud flaps', design.make, [info['flap name'], otherSide(info['flap name']).map((row) => row.map(([x, y, z]) => [x, y, z]))], 'tape white', chassis);
    if (INSIDE) write('dash name', 'Cascadence', [info['dash name']], 'dash bright', cab, { face: 'brush' });
    if (ENGINE) write('engine name', design.engine.name, [info['engine name']], 'engine metal', chassis, { face: 'racing' });
    if (!trailer) return;
    const at = trailer.info, { name, line, plateText, kind } = design.trailer, is = { of: 'trailer' }, x = at['trailer name'].x, flat = kind === 'flatbed';
    // (Where the livery leaves the box bare.)
    const [front, long] = { fade: [-6.4, 8.4], flames: [-9.7, 5.2], sunburst: [0.2, 4.9] }[design.trailer.livery] ?? [0.1, 8.7];
    const sides = (p) => [p, otherSide(p)];
    write('trailer name', flat ? '' : name, sides(board(x, 2.60, 1.15, front, long)), 'trailer lettering', rig, is);
    write('trailer line', flat ? '' : line, sides(board(x, 2.08, 0.44, front, long)), 'trailer lettering', rig, is);
    write('skirt name', flat || !design.trailer.skirts ? '' : `${name} ${line}`.trim(), sides(at['skirt name']), 'trailer lettering', rig, is);
    write('trailer plate', plateText, [flat ? at['bed plate'] : at['trailer plate']], 'plate ink', rig, is);
    write('trailer mud flaps', name, [at['trailer flap name'], otherSide(at['trailer flap name'])], 'tape white', rig, is);
    if (!flat) at['gate name'].forEach((p, i) => write(`gate name ${i}`, i ? line : name, [p], 'door lettering', trailer.joints[i ? 'gate right' : 'gate left'].inner, is));
    write('unit name', kind === 'reefer' ? 'Thermo Claude' : '', at['unit name'] ? [at['unit name']] : [], 'blue', rig, is);
  }

  // ———————————————————————————————————————————— what moves
  const now = { hood: 0, left: 0, right: 0, gates: 0, wipers: 0 }, lamps = { park: false, low: false, high: false, fog: false, turn: null, cabin: false };
  const axis = new GFX.Vector3(), turnAbout = (j, way, angle) => j.moves.quaternion.setFromAxisAngle(axis.set(...way), angle);
  function hinge() {
    joints.hood.moves.rotation.x = 1.15 * now.hood;
    joints['door left'].moves.rotation.y = -1.15 * now.left;
    joints['door right'].moves.rotation.y = 1.15 * now.right;
    if (trailer?.joints['gate left']) { trailer.joints['gate left'].moves.rotation.y = -4.6 * now.gates; trailer.joints['gate right'].moves.rotation.y = 4.6 * now.gates; }
  }
  /** Opens (1) and shuts (0) its `hood`, the `left` and `right` doors and the trailer's `gates`, or anything between. */
  function open(what = {}) {
    for (const [k, v] of Object.entries(what)) { oneOf(k, ['hood', 'left', 'right', 'gates'], 'door'); now[k] = Math.min(1, Math.max(0, Number(v))); }
    hinge();
    return semi;
  }
  const beams = [];
  /** Its lamps: { park, low, high, fog, turn: 'left' | 'right' | 'hazard' | null, cabin }; true or false for the low beams and markers. `beams: true` has the headlamps light the road. */
  function lights(what = {}) {
    const given = typeof what === 'boolean' ? { park: what, low: what, high: false } : what;
    for (const k of Object.keys(given)) oneOf(k, [...Object.keys(lamps), 'beams'], 'lamp');
    if (given.turn) oneOf(given.turn, ['left', 'right', 'hazard'], 'turn');
    if (given.beams && !beams.length) for (const s of [1, -1]) {
      // (A lamp out ahead of each headlamp, where its beam falls.)
      const pool = new GFX.PointLight(new GFX.Color('#fff1d6'), 0, 34, 1.2);
      pool.position.set(s * 1.0, 1.5, 12.5);
      cab.add(pool);
      beams.push(pool);
    }
    for (const k of Object.keys(lamps)) if (k in given) lamps[k] = given[k];
    glow();
    return semi;
  }
  function glow() {
    const s = state(), blink = !lamps.turn || (s?.time ?? 0) % 0.75 < 0.4, on = lamps.park || lamps.low || lamps.high, turning = (side) => (lamps.turn === side || lamps.turn === 'hazard') && blink;
    const lit = (key, v) => { if (materials[key]) materials[key].emissiveIntensity = v; };
    lit('low beam', lamps.low ? 4 : 0); lit('high beam', lamps.high ? 5 : 0); lit('daylight', on ? 2.5 : 0); lit('fog lamp', lamps.fog ? 3 : 0); lit('marker lamp', on ? 2 : 0.05);
    lit('turn lamp left', turning('left') ? 3.5 : on ? 0.8 : 0.05); lit('turn lamp right', turning('right') ? 3.5 : on ? 0.8 : 0.05);
    lit('tail lamp', (s?.brake ?? 0) > 0.05 ? 3.5 : on ? 1.1 : 0.05); lit('reverse lamp', s?.reversing && s.speed < 0 ? 2.5 : 0); lit('cab lamp', lamps.cabin ? 3 : 0); lit('dash mark', on ? 0.8 : 0.1); lit('screen green', 0.8);
    for (const pool of beams) pool.intensity = lamps.high ? 14 : lamps.low ? 8 : 0;
  }
  function instruments(s) {
    const tach = joints['tach needle'], speed = joints['speed needle'], mph = Math.abs(s.speed) * 2.23694;
    if (tach) { turnAbout(tach, info.needles[0].way, -Math.min(1, s.rpm / 3000) * Math.PI * 1.5); turnAbout(speed, info.needles[1].way, -Math.min(1, mph / 90) * Math.PI * 1.5); }
    for (const sc of Object.values(screens)) {
      sc.mesh.visible = !sc.choice || sc.choice === design.screens;
      const said = sc.choice ? `${Math.round(mph)} ${Math.round(s.rpm / 25)} ${semi.gearName}` : design.name;
      if (sc.draw && sc.mesh.visible && sc.said !== said) { sc.said = said; sc.draw({ mph, rpm: s.rpm, gear: semi.gearName, title: `${design.name} - ${design.trailer.kind === 'none' ? 'bobtail' : TRAILERS[design.trailer.kind].label}` }); }
    }
  }
  /** Everything that turns, as `s` (semi.state) has it. */
  function pull(s, dt) {
    const tan = Math.tan(s.steer);
    for (const [name, side] of [['knuckle left', 1], ['knuckle right', -1]]) joints[name].moves.rotation.y = Math.atan((wheelbase * tan) / (wheelbase - side * info.knuckles[0][0] * tan));
    for (const w of [...wheels.steer, ...wheels.drive]) w.spin.rotation.x = w.side * s.rolled;
    for (const w of wheels.trailer) w.spin.rotation.x = w.side * s.trailerRolled;
    for (const [name, { way }] of Object.entries(info.shafts)) turnAbout(joints[name], way, -((s.rolled * DRIVE.axle) % (Math.PI * 2)));
    if (joints.crank) { const turned = dt * s.rpm * (Math.PI / 30); joints.crank.moves.rotation.z -= turned; joints.fan.moves.rotation.z -= turned * 0.9; }
    if (INSIDE) {
      turnAbout(joints['steering wheel'], info.wheel.way, s.steer * WHEEL_TURNS);
      const { throttle, brake } = pressed(s);
      joints['throttle pedal'].moves.rotation.x = throttle * PEDALS.throttle;
      joints['brake pedal'].moves.rotation.x = brake * PEDALS.brake;
    }
    // (Switched off, they finish the sweep they are on.)
    if (wiping || now.wipers) now.wipers += dt * 4.4;
    if (now.wipers >= Math.PI * 2) now.wipers = wiping ? now.wipers % (Math.PI * 2) : 0;
    for (const [name, { way }] of Object.entries(info.wipers)) turnAbout(joints[name], way, -0.72 * (1 - Math.cos(now.wipers)));
    cab.position.y = (Math.sin(s.time * 31) * 0.0006 * s.rpm) / 1000;
    cab.rotation.set(s.pitch, 0, s.roll);
    // The trailer, on the fifth wheel, or standing where it was left.
    if (trailer) {
      if (coupled) { rig.position.set(0, 0, hitch[2]); rig.rotation.set(0, -s.bend, s.lean); } else {
        const dx = parked.x - s.x, dz = parked.z - s.z, c = Math.cos(s.heading), n = Math.sin(s.heading);
        rig.position.set(dx * c - dz * n, 0, dx * n + dz * c);
        rig.rotation.set(0, parked.heading - s.heading, 0);
      }
      const { legs } = trailer.joints;
      legs.moves.position.y = legs.moves.userData.at[1] - (coupled ? 0 : trailer.info.legs.drop);
    }
    string();
    glow();
    instruments(s);
  }

  /** Changes any of its design; all of it is checked before any is put on. */
  function set(patch = {}) {
    for (const k of Object.keys(patch)) oneOf(k, DESIGN, 'choice');
    const next = { ...design, ...patch, colors: { ...design.colors }, gear: { ...design.gear, ...patch.gear }, engine: { ...design.engine, ...patch.engine }, trailer: { ...design.trailer, ...patch.trailer } };
    oneOf(next.palette, SEMI_PALETTES, 'palette'); oneOf(next.scheme, SEMI_SCHEMES, 'scheme'); oneOf(next.finish, SEMI_FINISHES, 'finish'); oneOf(next.brightwork, SEMI_BRIGHTWORK, 'brightwork'); oneOf(next.interior, SEMI_INTERIORS, 'interior'); oneOf(next.face, LETTER_FACES, 'face');
    for (const [k, list] of Object.entries(SEMI_CHOICES)) oneOf(next[k], list, k);
    for (const [k, v] of Object.entries(next.gear)) { oneOf(k, SEMI_GEAR, 'gear'); if (typeof v !== 'boolean') throw new TypeError(`semi: gear ${k} is on or off (true or false)`); }
    for (const k of Object.keys(next.engine)) oneOf(k, DESIGN.engine, 'part of an engine');
    oneOf(next.engine.color, ENGINE_COLORS, 'engine color');
    if (!(next.engine.hp >= 200 && next.engine.hp <= 1000)) throw new RangeError('semi: an engine has 200 to 1,000 horsepower');
    const t = next.trailer;
    for (const k of Object.keys(t)) oneOf(k, DESIGN.trailer, 'part of a trailer');
    oneOf(t.kind, TRAILERS, 'trailer'); oneOf(t.livery, SEMI_SCHEMES, 'livery'); oneOf(t.load, TRAILER_LOADS, 'load');
    for (const k of ['skirts', 'tail']) if (typeof t[k] !== 'boolean') throw new TypeError(`semi: a trailer's ${k} is on or off (true or false)`);
    if (!(t.payload >= 0 && t.payload <= 25000)) throw new RangeError('semi: a trailer carries 0 to 25,000 kg');
    for (const [of, k] of [...TEXTS.map((k) => [next, k]), [next.engine, 'name'], [t, 'name'], [t, 'line'], [t, 'plateText']]) if (typeof of[k] !== 'string') throw new TypeError(`semi: ${k} must be a string`);
    // (A palette is put on whole: the colors changed before it go with the last one.)
    if (patch.palette && !patch.colors) next.colors = {};
    for (const [k, v] of Object.entries(patch.colors ?? {})) { oneOf(k, [...new Set([...Object.keys(SEMI_SURFACES), ...Object.keys(TRAILER_SURFACES), 'panel', 'stripe', 'trailer lettering'])], 'surface'); if (v === null) delete next.colors[k]; else next.colors[k] = hexOf(v, k); }
    if (next.trailer.kind !== design.trailer.kind) { coupled = true; parked = null; }
    Object.assign(design, next);
    hang();
    fit(truck);
    if (trailer) fit(trailer.slots);
    dress();
    hinge();
    if (state()) semi.update(0);
    return semi;
  }

  const semi = {
    group, cab, trailer: rig, label: 'Freightclauder Cascadence', info, materials, joints: Object.fromEntries(Object.entries(joints).map(([k, j]) => [k, j.moves])), wheels, set, open, lights,
    get design() { return structuredClone(design); },
    /** Resolves when a trailer that had to be loaded is on. */
    get ready() { return ready; },
    /** Its two seats, for people to sit in: `man.sitAt(semi.seats.passenger)`; `man.sitAt(semi)` is the driver's. Null without a cabin. */
    get seats() { return seats; },
    /** The style it is drawn in, that of the people in it (`cel`, `ink`, `watercolor`…), or null for its own: nobody is, or they are not all drawn alike. */
    get art() { return artist()?.art() ?? null; },
    /** Who sits where, in `group`'s space: { seat (the top of its cushion), floor, eyes }; null without a cabin. */
    get driver() { return info.driver ?? null; },
    get passenger() { return info.passenger ?? null; },
    get openings() { return { hood: now.hood, left: now.left, right: now.right, gates: now.gates }; },
    get lamps() { return { ...lamps }; },
    /** The wipers, on or off. */
    wipers(on = true) { wiping = Boolean(on); return semi; },
    get coupled() { return Boolean(trailer) && coupled; },
    /** Lets the trailer down on its legs and leaves it where it stands. */
    uncouple() {
      if (!semi.coupled) return false;
      const s = semi.state;
      parked = { x: s.x + Math.sin(s.heading) * hitch[2], z: s.z + Math.cos(s.heading) * hitch[2], heading: s.heading - s.bend };
      coupled = false;
      semi.update(0);
      return true;
    },
    /** Takes the trailer it left, if the fifth wheel is under its kingpin (within `near` meters). Says whether it did. */
    couple(near = 0.6) {
      if (!trailer || coupled) return false;
      const s = semi.state, x = s.x + Math.sin(s.heading) * hitch[2], z = s.z + Math.cos(s.heading) * hitch[2], bend = s.heading - parked.heading, straight = Math.atan2(Math.sin(bend), Math.cos(bend));
      if (Math.hypot(x - parked.x, z - parked.z) > near || Math.abs(straight) > 1.1) return false;
      s.x += parked.x - x; s.z += parked.z - z;
      semi.align(straight);
      coupled = true; parked = null;
      semi.update(0);
      return true;
    },
    /** How long it is, all of it (m), and what it weighs (kg). */
    get length() { return info.front - (trailer && coupled ? hitch[2] + trailer.info['load bed'].back - 0.06 : info.back); },
    get mass() { return TRACTOR_MASS + (trailer && coupled ? TRAILERS[trailer.kind].mass + (trailer.kind === 'flatbed' ? TRAILER_LOADS[design.trailer.load] : design.trailer.payload) : 0); },
    topSpeed: DRIVE.governed,
    dispose() {
      gone = true;
      group.traverse((o) => o.geometry?.dispose());
      for (const slot of [...truck, ...(trailer?.slots ?? [])]) for (const m of slot.meshes ?? []) m.geometry.dispose();
      for (const { mesh } of Object.values(screens)) { mesh.material.map?.dispose(); mesh.material.dispose(); }
      for (const m of Object.values(materials)) { m.map?.dispose(); m.dispose(); }
      group.parent?.remove(group);
    },
  };
  made = semi;
  set(options);
  attachHandling(semi, { wheelbase, radius, hitch: hitch[2], pull, now: () => ({ hp: design.engine.hp, mass: semi.mass, reach: trailer && coupled ? trailer.reach : 0 }) });
  semi.place(0, 0, 0);
  return semi;
}
