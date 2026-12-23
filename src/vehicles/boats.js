/**
 * The boats people fish from, at real size in meters, modeled in Blender (scripts/boats) and customized here: a metal-flake
 * bass boat, a jon boat, an aluminum deep-vee, a center console, a pontoon, a fishing kayak, a canoe and a drift boat, with
 * the outboards, propellers, trolling motors and shallow-water anchors that go on them.
 *
 *     import { createBoat } from 'madness-engine/vehicles/boats';
 *
 *     const boat = await createBoat(GFX, 'bass', { palette: 'sunrise', scheme: 'blade', name: 'Reel Talk', motor: { hp: 250, blades: 4 } });
 *     scene.add(boat.group);
 *     boat.set({ colors: { hull: '#0b5d5a' }, finish: 'flake' });              // anything, at any time
 *     stage.run((dt) => boat.update(dt, { throttle, steer, level: sea.heightAt }));
 *
 * It faces +z with the waterline at y = 0. `boat.helm` and `boat.spots` say where its driver sits and where people stand
 * to fish, in `boat.group`'s own space.
 */
import { attachHandling } from './boats/handling.js';
import { BOAT_FINISHES, BOAT_PALETTES, BOAT_SCHEMES, BOAT_SURFACES, MOTOR_SURFACES, LETTER_FACES, finishMap, hexOf, lettersOn, otherSide, unpack } from './boats/finish.js';

export { LETTER_FACES, BOAT_FINISHES, BOAT_PALETTES, BOAT_SCHEMES, BOAT_SURFACES };

/** The boats, by name: what each is called, what it is, and its model. */
export const BOATS = Object.freeze({
  bass: { label: 'Skitter ZX', about: '21 ft bass boat', palette: 'whistle', finish: 'flake', scheme: 'sweep', load: () => import('./boats/bass.js') },
  deepv: { label: 'Walleye Hunter', about: '18 ft aluminum deep-vee', palette: 'cherry', finish: 'gloss', scheme: 'sweep', load: () => import('./boats/deepv.js') },
  center: { label: 'Salty Weights', about: '24 ft center console', palette: 'seafoam', finish: 'gloss', scheme: 'band', load: () => import('./boats/center.js') },
  pontoon: { label: 'Party Barge', about: '22 ft pontoon', palette: 'terracotta', finish: 'gloss', scheme: 'band', load: () => import('./boats/pontoon.js') },
  jon: { label: 'Jon Boat', about: '14 ft aluminum jon boat', palette: 'duckblind', finish: 'camo', scheme: 'plain', load: () => import('./boats/jon.js') },
  drift: { label: 'River Drifter', about: '16 ft wooden drift boat', palette: 'cedar', finish: 'gloss', scheme: 'band', load: () => import('./boats/drift.js') },
  kayak: { label: 'Sit-on-Top', about: '12 ft fishing kayak', palette: 'sunrise', finish: 'matte', scheme: 'band', load: () => import('./boats/kayak.js') },
  canoe: { label: 'Cedar Canoe', about: '16 ft canoe', palette: 'largemouth', finish: 'gloss', scheme: 'band', load: () => import('./boats/canoe.js') },
});
/** The makes of motor: the color each comes in, its flash and its name. */
export const MOTOR_MAKES = Object.freeze({
  Mercurial: { cowl: '#1b1d22', accent: '#c9302a', accent2: '#e6e6e2', leg: '#1f2126' },
  Yamahaha: { cowl: '#4b525c', accent: '#1f4fa8', accent2: '#dfe5ea', leg: '#555c66' },
  Evincrude: { cowl: '#f1efe8', accent: '#1f5fb0', accent2: '#d8332c', leg: '#e4e2da' },
  Hondont: { cowl: '#9aa3a9', accent: '#c4252c', accent2: '#f2f2ee', leg: '#8e979d' },
  Suzuclaude: { cowl: '#23252b', accent: '#d97757', accent2: '#f3e3cf', leg: '#2a2c33' },
});
/** The horsepower an outboard comes in. */
export const MOTOR_POWERS = Object.freeze([9.9, 15, 25, 40, 60, 90, 115, 150, 200, 250, 300, 350]);
export const PROP_BLADES = Object.freeze([3, 4, 5]);
/** What a propeller is made of. */
export const PROP_METALS = Object.freeze({ stainless: ['#d3d9de', 0.12, 1], aluminum: ['#2b2e33', 0.5, 0.3], bronze: ['#c08a45', 0.25, 1], gold: ['#e8bd4a', 0.15, 1] });
/** The extras a boat may have that can be left off, and their parts. */
export const BOAT_GEAR = Object.freeze({
  bowSeat: ['bow seat'], sternSeat: ['stern seat', 'middle seat'], screens: ['windscreens', 'windshield'], electronics: ['electronics', 'display'], rodHolders: ['rod holders'], shade: ['bimini', 't-top'], rails: ['rails'], cooler: ['cooler', 'table'], crate: ['crate'],
  trolling: ['trolling'], poles: ['poles'],
});

const oneOf = (value, list, what) => { if (!list.includes(value)) throw new RangeError(`boat: no ${what} '${value}' (${list.join(', ')})`); return value; };
const sizeFor = (hp) => (hp >= 175 ? 'BIG' : hp >= 40 ? 'MID' : 'SMALL');

/** Builds a boat: see above. `options` is its design (all of it can be changed with `set`), as `boat.design` gives it back. */
export async function createBoat(GFX, kind = 'bass', options = {}) {
  const make = BOATS[oneOf(kind, Object.keys(BOATS), 'boat')];
  const [{ PARTS, INFO: info }, MOTORS] = await Promise.all([make.load(), import('./boats/motors.js')]);
  const group = new GFX.Group();
  group.name = `${kind} boat`;

  const materials = {}, motorMaterials = {};
  const material = (table, into, key) => into[key] ??= (() => {
    const [color, roughness, metalness] = table[key] ?? table.metal;
    const m = new GFX.MeshStandardMaterial({ name: `boat ${key}`, color: new GFX.Color(color), roughness, metalness });
    if (key === 'glass') Object.assign(m, { transparent: true, opacity: 0.34, depthWrite: false, side: GFX.DoubleSide });
    if (/lamp$/.test(key)) { m.emissive.set(color); m.emissiveIntensity = 0.7; }
    return m;
  })();
  /** Adds the parts of a model to `parent`: meshes by part name. */
  function build(list, parent, table, into) {
    const meshes = [];
    for (const p of list) {
      const mesh = new GFX.Mesh(unpack(GFX, p), material(table, into, p.material));
      mesh.name = p.name;
      mesh.castShadow = p.material !== 'glass';
      mesh.receiveShadow = true;
      parent.add(mesh);
      meshes.push(mesh);
    }
    return meshes;
  }
  const hull = new GFX.Group();
  hull.name = 'hull';
  group.add(hull);
  // What moves is given a joint of its own.
  const joints = {};
  const joint = (name, at, turn = 0, parent = group) => {
    const j = new GFX.Group();
    j.name = name;
    j.position.set(...at);
    j.rotation.x = turn;
    const spin = new GFX.Group();
    j.add(spin);
    parent.add(j);
    joints[name] = spin;
    return spin;
  };
  const { helm } = info;
  if (helm.wheel) joint('wheel', helm.wheel.at, helm.wheel.tilt);
  if (helm.throttle) joint('throttle', helm.throttle);
  const meshes = PARTS.flatMap((p) => build([p], joints[p.name] ?? hull, BOAT_SURFACES, materials));

  // The screens of its fish finders, for a game to draw on: `boat.screens[i].material.map`.
  const screens = (info.screens ?? []).map((corners, i) => {
    const g = new GFX.BufferGeometry();
    g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(corners.flat()), 3));
    g.setAttribute('uv', new GFX.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex(new GFX.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
    g.computeVertexNormals();
    const m = new GFX.MeshBasicMaterial({ name: 'boat display', color: new GFX.Color('#16384a'), side: GFX.DoubleSide });
    const mesh = new GFX.Mesh(g, m);
    mesh.name = 'display';
    mesh.userData.index = i;
    hull.add(mesh);
    meshes.push(mesh);
    return mesh;
  });

  const design = { palette: make.palette, colors: {}, scheme: make.scheme, finish: make.finish, name: '', face: 'brush', gear: {}, motor: { make: 'Mercurial', hp: info.defaultHp, count: 1, blades: 3, prop: 'stainless', cowl: null, accent: null, accent2: null, name: null } };
  let motors = [], propellers = [], extras = [], lettering = null, builtMotor = '', builtFinish = '', builtName = null;
  const motorGroup = new GFX.Group();
  motorGroup.name = 'motors';
  group.add(motorGroup);

  function hang() {
    const { hp, count, blades, name: text, make: mk } = design.motor, id = [sizeFor(hp), count, blades, text ?? mk, hp].join();
    if (id === builtMotor) return;
    builtMotor = id;
    motorGroup.traverse((o) => o.geometry?.dispose());
    motorGroup.clear();
    motors = []; propellers = [];
    if (!info.maxHp) return;
    const model = MOTORS[sizeFor(hp)], prop = MOTORS[`PROP${blades}`];
    for (let i = 0; i < count; i++) {
      const at = [(i - (count - 1) / 2) * info.motorSpread, info.transom[1], info.transom[2] - 0.012];
      if (info.jack) {
        // A jack plate, setting it back.
        const plate = new GFX.Mesh(new GFX.BoxGeometry(0.30, 0.36, 0.14), material(MOTOR_SURFACES, motorMaterials, 'metal'));
        plate.position.set(at[0], at[1] - 0.16, at[2] - 0.07);
        plate.castShadow = true;
        plate.name = 'jack plate';
        motorGroup.add(plate);
        at[2] -= 0.14;
      }
      const mount = new GFX.Group(), tilt = new GFX.Group(), swing = new GFX.Group();
      mount.position.set(...at);
      mount.add(tilt); tilt.add(swing);
      motorGroup.add(mount);
      build(model.parts.filter((p) => p.name === 'clamp'), mount, MOTOR_SURFACES, motorMaterials);
      build(model.parts.filter((p) => p.name !== 'clamp'), swing, MOTOR_SURFACES, motorMaterials);
      const label = lettersOn(GFX, [model.info.letter, otherSide(model.info.letter)], text ?? `${mk} ${hp}`, { slant: 0.12 });
      if (label) { const m = new GFX.Mesh(label, material(MOTOR_SURFACES, motorMaterials, 'lettering')); m.name = 'motor name'; m.material.side = GFX.DoubleSide; swing.add(m); }
      const spin = new GFX.Group();
      spin.position.set(...model.info.prop);
      spin.scale.setScalar(model.info.size);
      build(prop.parts, spin, MOTOR_SURFACES, motorMaterials);
      swing.add(spin);
      motors.push({ mount, tilt, swing, spin });
      propellers.push(spin);
    }
  }

  /** The trolling motor and the anchors, where the boat takes them; its paddle or oars. */
  function rigOut() {
    if (info.trolling) {
      const g = new GFX.Group(), head = new GFX.Group(), { at, turn } = info.trolling, { parts, info: t } = MOTORS.TROLLING;
      g.position.set(...at); g.rotation.y = turn;
      head.position.set(t.shaft[0], 0, t.shaft[2]);
      const inner = new GFX.Group();
      inner.position.set(-t.shaft[0], 0, -t.shaft[2]);
      head.add(inner);
      g.add(head);
      build(parts.filter((p) => !/^(head|pod|shaft)$/.test(p.name)), g, MOTOR_SURFACES, motorMaterials);
      build(parts.filter((p) => /^(head|pod|shaft)$/.test(p.name)), inner, MOTOR_SURFACES, motorMaterials);
      const spin = new GFX.Group();
      spin.position.set(...t.prop);
      spin.scale.setScalar(0.62);
      build(MOTORS.PROP3.parts, spin, { ...MOTOR_SURFACES, prop: MOTOR_SURFACES.black }, {});
      inner.add(spin);
      g.name = 'trolling';
      group.add(g);
      extras.push(g);
      joints.trolling = head; joints.trollingProp = spin;
    }
    for (const at of info.poles ?? []) {
      const g = new GFX.Group();
      g.position.set(...at);
      g.name = 'poles';
      build(MOTORS.POLE.parts, g, MOTOR_SURFACES, motorMaterials);
      group.add(g);
      extras.push(g);
    }
    if (info.paddle) {
      const list = info.paddle === 'oars' ? [1, -1] : [0];
      joints.paddles = list.map((s) => {
        const g = new GFX.Group();
        g.rotation.order = 'YXZ';
        g.name = 'paddle';
        build((s ? MOTORS.OAR : MOTORS.PADDLE).parts, g, MOTOR_SURFACES, motorMaterials);
        if (s) { const [x, y, z] = info.oarlocks[0]; g.position.set(s * x, y, z); g.rotation.set(0, s > 0 ? Math.PI : 0, 0.0); } else g.position.set(0, helm.seat[1] + 0.32, helm.seat[2] + 0.42);
        group.add(g);
        return g;
      });
    }
  }
  rigOut();

  /** Colors, finish, pieces and name, as `design` has them now. */
  function dress() {
    const colors = { ...BOAT_PALETTES[design.palette], ...design.colors };
    for (const key of Object.keys(materials)) {
      const [color, rough, metal] = BOAT_SURFACES[key];
      materials[key].color.set(colors[key] ?? color);
      if (['hull', 'cap', 'accent', 'accent2'].includes(key)) {
        const plain = { gloss: [rough, metal], flake: [0.14, 0.5], matte: [0.7, 0], metal: [0.34, 0.75], camo: [0.75, 0] }[design.finish];
        [materials[key].roughness, materials[key].metalness] = plain;
      }
    }
    if (builtFinish !== design.finish) {
      builtFinish = design.finish;
      const old = materials.hull.map, map = finishMap(GFX, design.finish);
      for (const key of ['hull', ...(design.finish === 'flake' || kind === 'jon' ? ['cap', 'accent'] : [])]) if (materials[key]) { materials[key].map = map; materials[key].needsUpdate = true; }
      for (const key of ['cap', 'accent']) if (materials[key]?.map === old && old && design.finish !== 'flake') { materials[key].map = null; materials[key].needsUpdate = true; }
      old?.dispose();
    }
    const has = (part) => Object.entries(BOAT_GEAR).every(([k, names]) => design.gear[k] !== false || !names.includes(part));
    for (const m of meshes) m.visible = has(m.name) && (!/^paint /.test(m.name) || m.name === `paint ${design.scheme}`);
    for (const g of extras) g.visible = has(g.name);
    const written = `${design.face} ${design.name}`;
    if (builtName !== written) {
      builtName = written;
      if (lettering) { hull.remove(lettering); lettering.geometry.dispose(); lettering = null; }
      const g = lettersOn(GFX, [info.letter, otherSide(info.letter)], design.name, { face: design.face });
      if (g) {
        const m = material(BOAT_SURFACES, materials, 'lettering');
        m.color.set(colors.lettering); m.side = GFX.DoubleSide;
        lettering = new GFX.Mesh(g, m);
        lettering.name = 'boat name';
        hull.add(lettering);
      }
    }
    const d = design.motor, mk = MOTOR_MAKES[d.make], [prop, rough, metal] = PROP_METALS[d.prop];
    const tint = { cowl: d.cowl ?? mk.cowl, accent: d.accent ?? mk.accent, accent2: d.accent2 ?? mk.accent2, leg: mk.leg, prop, lettering: d.accent2 ?? mk.accent2 };
    for (const [key, color] of Object.entries(tint)) motorMaterials[key]?.color.set(color);
    if (motorMaterials.prop) Object.assign(motorMaterials.prop, { roughness: rough, metalness: metal });
  }

  /** Changes any of its design; all of it is checked before any is put on. */
  function set(patch = {}) {
    const next = { ...design, ...patch, colors: { ...design.colors }, gear: { ...design.gear, ...patch.gear }, motor: { ...design.motor, ...patch.motor } };
    oneOf(next.palette, Object.keys(BOAT_PALETTES), 'palette'); oneOf(next.scheme, BOAT_SCHEMES, 'scheme'); oneOf(next.finish, BOAT_FINISHES, 'finish'); oneOf(next.face, LETTER_FACES, 'face');
    // (A palette is put on whole: the colors changed before it go with the last one.)
    if (patch.palette && !patch.colors) next.colors = {};
    for (const [k, v] of Object.entries(patch.colors ?? {})) { oneOf(k, Object.keys(BOAT_SURFACES), 'surface'); if (v === null) delete next.colors[k]; else next.colors[k] = hexOf(v, k); }
    for (const k of Object.keys(next.gear)) oneOf(k, Object.keys(BOAT_GEAR), 'gear');
    const m = next.motor;
    for (const k of ['cowl', 'accent', 'accent2']) if (m[k] != null) m[k] = hexOf(m[k], `motor ${k}`);
    if (info.maxHp) {
      if (!(m.hp > 0)) throw new RangeError('boat: hp is more than nothing');
      m.hp = Math.min(m.hp, info.maxHp);
      m.count = Math.min(info.motors, Math.max(1, Math.round(m.count)));
    }
    Object.assign(design, next);
    hang();
    dress();
    return boat;
  }

  let turned = 0;
  const boat = {
    group, kind, label: make.label, info, materials, motorMaterials, joints, screens, set,
    helm: info.helm, spots: info.spots, seats: info.seats, stow: info.stow,
    get motors() { return motors; },
    /** Where the grip of a hand-steered motor's tiller is, in the boat's space ([x, y, z]), or null. */
    get tiller() { const m = info.helm.tiller && motors[0]; if (!m) return null; const p = m.mount.position, a = m.swing.rotation.y; return [p.x + Math.sin(a) * 0.41 + Math.cos(a) * 0.01, p.y + 0.133, p.z + Math.cos(a) * 0.41]; },
    get design() { return { ...design, colors: { ...design.colors }, gear: { ...design.gear }, motor: { ...design.motor } }; },
    /** The extras this boat has that can be left off (`set({ gear: { shade: false } })`). */
    get gear() { return Object.keys(BOAT_GEAR).filter((k) => BOAT_GEAR[k].some((n) => meshes.some((m) => m.name === n) || extras.some((g) => g.name === n))); },
    /** Turns its wheel, motors and propellers to `steer` and `throttle`. */
    steerTo(steer, throttle, dt = 0) {
      turned += dt * (6 + Math.abs(throttle) * 50) * Math.sign(throttle || 0.0001) * (Math.abs(throttle) > 0.02 ? 1 : 0);
      if (joints.wheel) joints.wheel.rotation.z = steer * 2.2;
      if (joints.throttle) joints.throttle.rotation.x = throttle * 0.75;
      for (const m of motors) { m.swing.rotation.y = -steer * (info.helm.tiller ? 0.34 : 0.5); m.spin.rotation.z = turned; }
    },
    /** Points the trolling motor (radians, 0 ahead) and turns its propeller by `push`. */
    troll(heading, push, dt) { if (!joints.trolling) return; joints.trolling.rotation.y = heading; joints.trollingProp.rotation.z += push * dt * 30; },
    /** Tilts the outboards up out of the water, 0 to 1. */
    tilt(v) { for (const m of motors) m.tilt.rotation.x = v * 1.05; },
    dispose() {
      group.traverse((o) => o.geometry?.dispose());
      for (const m of [...Object.values(materials), ...Object.values(motorMaterials)]) { m.map?.dispose(); m.dispose(); }
      group.parent?.remove(group);
    },
  };
  set(options);
  attachHandling(boat, info, () => design.motor);
  return boat;
}
