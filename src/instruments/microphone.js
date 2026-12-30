import { METALS } from '../props/metalglobe.js';
import { hex, HEX, known } from './checks.js';
import { MICROPHONE_COLORS, nameplate, WEAVE, weave } from './microphone/finish.js';
import { BALL_DROP, BALL_RADIUS, GRIP_AT, handleRadius, LENGTH, STANDS, swivel, TILT, WIRELESS } from './microphone/layout.js';
import { buildCable, buildClip, buildMicrophone, buildStand, buildWindscreen } from './microphone/parts.js';
import { Solid, steps } from './shape.js';

/**
 * The Claudiophone: a stage vocal microphone after the Shure SM58, in the hand or on a stand (`microphone/layout.js` has every
 * measurement). Whoever sings takes a loose one in the hand, and steps up to one on a stand, which is set to the height of their mouth.
 *
 *     const mic = createMicrophone(GFX);                      // wireless, for the hand
 *     const stood = createMicrophone(GFX, { stand: 'boom' }); // on a stand, its cable down to the floor
 *     scene.add(stood.group);
 *     man.singAt(stood);
 *     man.pose({ clip: 'sing', time });                       // and `man.leaveMic()` steps away
 *
 * One unit is one meter. On a stand it stands on y = 0, the middle of its ball over the origin, whoever sings behind it (at −z)
 * and facing the way it does (+z); loose, it stands on its tail at the origin.
 */
export const MICROPHONE_DIMENSIONS = Object.freeze({
  length: LENGTH / 1000, wirelessLength: (LENGTH + WIRELESS + 9) / 1000, ballDiameter: (2 * BALL_RADIUS) / 1000,
  standHeight: Object.freeze(Object.fromEntries(Object.entries(STANDS).map(([k, s]) => [k, Object.freeze([s.low / 1000, s.high / 1000])]))), unit: 'm',
});
export const MICROPHONE_STANDS = Object.freeze(['none', ...Object.keys(STANDS)]);
export { MICROPHONE_COLORS };

const cut = {};
const once = (key, make) => (cut[key] ??= make());

/**
 * Options, each with a setter to change it later:
 * `stand` one of MICROPHONE_STANDS; `height` how high the ball is on it, in meters; `color` the handle's, a name from
 * MICROPHONE_COLORS or a hex color; `metal` its ball and collar's, one of METALS; `standMetal` the stand's tubes', a metal or black;
 * `windscreen` the color of a foam ball over it, or null; `wireless` whether it is (as it is unless on a stand).
 */
export function createMicrophone(GFX, options = {}) {
  const { stand = 'none', height = 1.5, color = 'charcoal', metal = 'steel', standMetal = 'black', windscreen = null, wireless = null } = options;
  const state = { stand: null, height, color: null, metal: null, standMetal: null, windscreen: null, wireless };
  const group = new GFX.Group(), microphone = new GFX.Group(), under = new GFX.Group(), own = new Set();
  group.name = 'Claudiophone'; microphone.name = 'microphone'; under.name = 'stand';
  group.add(microphone, under);
  const material = (name, props) => { const m = new GFX.MeshPhysicalMaterial({ name, metalness: 0, ...props }); own.add(m); return m; };
  const woven = weave(GFX), bright = { metalness: 1, envMapIntensity: 1.1 };
  const mats = {
    body: material('handle', { roughness: 0.38, metalness: 0.35, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    metal: material('collar', bright), mesh: material('grille', { ...bright, map: woven.map, bumpMap: woven.bump, bumpScale: 0.5, alphaTest: woven.map ? 0.5 : 0, side: GFX.DoubleSide }),
    foam: material('foam', { color: '#1d1d1f', roughness: 1 }), windscreen: material('windscreen', { roughness: 1 }),
    dark: material('fittings', { color: '#131315', roughness: 0.55 }), lamp: material('lamp', { color: '#0b2a14', emissive: '#4dff8a', emissiveIntensity: 1.4, roughness: 0.4 }),
    ink: material('name', { transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    tube: material('tubes', bright), rubber: material('rubber', { color: '#0c0c0d', roughness: 0.9 }), cable: material('cable', { color: '#101012', roughness: 0.62 }),
  };
  function mesh(name, solid, mat, parent, casts = true) {
    const m = new GFX.Mesh(solid.finish(GFX), mat);
    m.name = name; m.castShadow = casts; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const empty = (g) => { for (const m of [...g.children]) { m.geometry.dispose(); g.remove(m); } };
  const isWireless = () => state.wireless ?? state.stand === 'none';
  const lengthOf = () => LENGTH + (isWireless() ? WIRELESS : 0);

  function build() {
    const w = isWireless(), key = w ? 'wireless' : 'wired', parts = once(key, () => buildMicrophone(w)), on = state.stand !== 'none';
    empty(microphone);
    for (const [part, solid] of Object.entries(parts)) if (!solid.empty) mesh(part, solid, mats[part], microphone, part !== 'foam' && part !== 'lamp');
    if (state.windscreen) mesh('windscreen', once(`${key} foam`, () => buildWindscreen(w)), mats.windscreen, microphone);
    if (mats.ink.map) mesh('name', once(`${key} name`, () => {
      const y0 = w ? 146 : 82, y1 = y0 + 9, half = 1.55, rows = [y0, (y0 + y1) / 2, y1].map((y) => steps(-half, half, 28).map((a) => { const r = handleRadius(y, w) + 0.05; return [r * Math.sin(a), y, r * Math.cos(a)]; }));
      return new Solid().grid(rows, { core: [0, y0, 0], uv: (p, i, j) => [j / 28, i / 2] });
    }), mats.ink, microphone, false);
    if (on) { const clip = once(`${key} clip`, () => buildClip(w)); mesh('clip', clip.dark, mats.dark, microphone); mesh('clip bolt', clip.metal, mats.tube, microphone); }
    // (Loose, it stands on its tail; on a stand it leans up to the mouth, the ball over the origin.)
    microphone.rotation.set(on ? TILT - Math.PI / 2 : 0, 0, 0);
    const tip = (lengthOf() - BALL_DROP) / 1000;
    if (on) microphone.position.set(0, state.height - Math.sin(TILT) * tip, Math.cos(TILT) * tip); else microphone.position.set(0, w ? 0.009 : 0.0041, 0);
    empty(under);
    if (!on) return;
    const { metal: tubes, dark, rubber } = buildStand(state.stand, state.height * 1000, lengthOf());
    mesh('tubes', tubes, mats.tube, under); mesh('stand fittings', dark, mats.dark, under); mesh('feet', rubber, mats.rubber, under);
    if (!w) { const { cable, plug } = buildCable(state.stand, state.height * 1000, lengthOf()); mesh('cable', cable, mats.cable, under); mesh('plug', plug, mats.dark, under); }
  }
  const finish = (mat, name) => {
    if (name === 'black') { mat.color.set('#1c1c1f'); mat.roughness = 0.42; return; }
    mat.color.set(METALS[name].color); mat.roughness = Math.max(0.12, METALS[name].roughness);
  };
  const metalOf = (name) => (name === 'black' ? name : known({ black: 1, ...METALS }, name, 'metal'));

  let taken = null;
  /** What whoever sings needs: whether it is on a stand, and in the microphone's own frame (its tail at 0, up its y), meters. */
  const station = {
    microphone,
    get stands() { return state.stand !== 'none'; },
    get range() { return state.stand === 'none' ? null : MICROPHONE_DIMENSIONS.standHeight[state.stand]; },
    /** The middle of the ball, up from the tail; where a hand takes it, and how thick it is there. */
    get ball() { return (lengthOf() - BALL_DROP) / 1000; },
    get grip() { return GRIP_AT[isWireless() ? 'wireless' : 'wired'] / 1000; },
    get radius() { return handleRadius(GRIP_AT[isWireless() ? 'wireless' : 'wired'], isWireless()) / 1000; },
    /** Where a hand takes the stand, in the group's frame, or null: a round-based one's tube, under the clip. */
    get hold() {
      if (state.stand !== 'straight') return null;
      const [dy, dz] = swivel(lengthOf());
      return { at: [0, state.height + (dy - 175) / 1000, dz / 1000], dir: [0, 1, 0], radius: 0.0079 };
    },
    /** How far off the mouth the middle of the ball is to be. */
    get clear() { return (state.windscreen ? 0.036 : BALL_RADIUS / 1000) + 0.015; },
    /** Hands it over to whoever sings (`leave` is called if somebody else takes it), and back. */
    take(leave) { const before = taken; taken = null; before?.(); taken = leave; },
    leave() { taken = null; build(); },
  };

  const api = {
    group, name: 'claudiophone', kind: 'microphone', dimensions: MICROPHONE_DIMENSIONS, station,
    materials: Object.freeze({ ...mats }),
    /** `none`, `straight` or `boom`. */
    setStand(value) {
      known(MICROPHONE_STANDS, value, 'stand');
      if (value === state.stand) return api;
      const before = taken;
      taken = null;
      before?.();
      state.stand = value;
      return value === 'none' ? (build(), api) : api.setHeight(state.height);
    },
    /** How high the middle of the ball is, in meters, as far as the stand goes. */
    setHeight(value) {
      if (!Number.isFinite(value)) throw new TypeError('height must be a number of meters');
      const { range } = station;
      state.height = range ? Math.max(range[0], Math.min(range[1], value)) : value;
      build();
      return api;
    },
    setColor(value) {
      const named = Object.hasOwn(MICROPHONE_COLORS, value) ? MICROPHONE_COLORS[value] : null;
      if (!named && !HEX.test(value)) throw new TypeError(`color must be a six-digit hex color or one of ${Object.keys(MICROPHONE_COLORS).join(', ')}`);
      state.color = named ?? value;
      mats.body.color.set(state.color);
      const { r, g, b } = mats.body.color;
      mats.ink.map = nameplate(GFX, 0.3 * r + 0.6 * g + 0.1 * b > 0.3 ? '#17171a' : '#d9d9d6');
      mats.ink.needsUpdate = true;
      return api;
    },
    /** The metal of the ball, its band and the collar. */
    setMetal(name) { state.metal = metalOf(name); finish(mats.metal, name); finish(mats.mesh, name); return api; },
    setStandMetal(name) { state.standMetal = metalOf(name); finish(mats.tube, name); return api; },
    /** A foam ball over it: its color, or null for none. */
    setWindscreen(value) {
      const had = Boolean(state.windscreen);
      state.windscreen = value === null ? null : hex(value, 'windscreen');
      if (value) mats.windscreen.color.set(value);
      if (had !== Boolean(value)) build();
      return api;
    },
    /** With no cable and a longer handle; null for wireless in the hand and wired on a stand. */
    setWireless(value) { state.wireless = value === null ? null : Boolean(value); build(); return api; },
    get info() {
      return { name: 'Claudiophone', kind: 'microphone', ...MICROPHONE_DIMENSIONS, ...state, wireless: isWireless(), length: lengthOf() / 1000 };
    },
    dispose() {
      taken?.();
      group.parent?.remove(group);
      empty(microphone); empty(under);
      for (const m of own) m.dispose();
    },
  };
  for (const map of [woven.map, woven.bump]) if (map) map.repeat.set(1 / WEAVE, 1 / WEAVE);
  api.setColor(color).setMetal(metal).setStandMetal(standMetal);
  if (windscreen !== null) { state.windscreen = hex(windscreen, 'windscreen'); mats.windscreen.color.set(windscreen); }
  if (wireless !== null) state.wireless = Boolean(wireless);
  return api.setStand(stand);
}
