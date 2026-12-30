/**
 * The scene builder: as many of the asset viewer's people and props as you like, on one floor, put together. People sit on chairs,
 * benches and anything else with a seat, ride motorcycles, drive trucks or ride along, play the drums, a guitar or a bass, sing into a
 * microphone, hold whatever can be held in either hand, and stand on what has a top; props come to rest on what is under them (a
 * book on a table). The whole of it is saved to 3D print as one solid on one plinth (src/printable), so that it prints as one piece.
 *
 * What a person can do with each thing is madness-engine/diorama's; sitting on furniture is people/seat.js. Scenes are kept in the
 * browser as they change, and saved and opened as JSON.
 */
import * as GFX from '../../../src/gfx/index.js';
import { OrbitControls } from '../../../src/gfx/controls.js';
import { createStage } from '../../../src/stage.js';
import { texture } from '../../../src/textures/painters.js';
import { paintRoom } from '../../../src/textures/rooms/softbox.js';
import { gather } from '../../../src/printable/gather.js';
import { boxOf, ownCorners } from '../../../src/people/seat.js';
import { handFit, isPerson, JOINTS, letGo, nearestJoint, putTo, restingOn, seatFit, standOn, turnedBy, usesOf } from '../../../src/diorama.js';
import { HAND_POSES } from '../../../src/people/human.js';
import { loadCatalog } from './catalog.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'style' && typeof v === 'string') n.setAttribute('style', v); else n[k] = v; }
  n.append(...kids);
  return n;
};
const STORE = 'scene-builder.scene';
/** What is left out of the list of things to add: what is not a thing to stand on a floor. */
const NOT_THINGS = new Set(['Textures', 'Skies', 'Rooms', 'Water', 'Effects']);
const DEG = Math.PI / 180;

// ———————————————————————————————————————————————— the stage

const host = $('host');
const stage = await createStage(host, { room: paintRoom(), shadowSize: 2048, fixtures: 4, label: 'scene-builder', lights: { key: { from: new GFX.Vector3(-0.4, 1, 0.8).normalize() } } });
const { scene, camera, renderer, key, fill } = stage;
const controls = new OrbitControls(camera, renderer.domElement);
stage.focus = controls.target;
controls.enableDamping = true;
const floorTexture = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#2b3040'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#4a5270'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128);
  g.strokeStyle = '#3a4158'; g.lineWidth = 1; g.strokeRect(64, 0, 0, 128); g.strokeRect(0, 64, 128, 0);
  return texture(GFX, c, { wrap: true });
})();
floorTexture.repeat.set(40, 40);
const floor = new GFX.Mesh(new GFX.PlaneGeometry(40, 40), new GFX.MeshStandardMaterial({ map: floorTexture, roughness: 0.9 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
/** Everything in the scene, and nothing else: what is printed. */
const world = new GFX.Group();
world.name = 'scene';
scene.add(world);
/** The ring round what is chosen. */
const ring = new GFX.Mesh(new GFX.TorusGeometry(1, 0.025, 6, 64), new GFX.MeshBasicMaterial({ color: '#7aa7ff' }));
ring.rotation.x = Math.PI / 2;
ring.visible = false;
scene.add(ring);
globalThis.assetViewer = { renderer };

// ———————————————————————————————————————————————— what is in it

/**
 * Each thing in the scene: the catalog's `item`, what it `built`, the `wrapper` it stands in (where it is put), and, for a person,
 * what they are doing (`uses`: with their body, and in each hand). Where it is put is `place`: { x, z, lift, turn, tip, roll, size, rest }.
 */
const entries = [];
let keys = 0, selected = null, playing = false, clock = 0, saving = null;
const entryOf = (k) => entries.find((e) => e.key === k) ?? null;
const nameOf = (e) => (entries.filter((o) => o.item.id === e.item.id).length > 1 ? `${e.item.name} ${entries.filter((o) => o.item.id === e.item.id).indexOf(e) + 1}` : e.item.name);
const options = { level: 1, variant: 0, construction: 0, detail: 1 };
const defaults = () => ({ x: 0, z: 0, lift: 0, turn: 0, tip: 0, roll: 0, size: 0, rest: true });
/** A pose set by hand, copied: { joint: [x, y, z] degrees }, only the joints turned. */
const turnsOf = (turns) => Object.fromEntries(Object.entries(turns ?? {}).filter(([name, v]) => JOINTS.some(([j]) => j === name) && Array.isArray(v) && v.some((d) => d)).map(([name, v]) => [name, [0, 1, 2].map((i) => Number(v[i]) || 0)]));
/** The hand shapes chosen for an empty hand, copied: { R, L }, only those that are not as they come. */
const shapesOf = (shapes) => Object.fromEntries(['R', 'L'].filter((h) => shapes?.[h] && shapes[h] !== 'relaxed' && HAND_POSES[shapes[h]]).map((h) => [h, shapes[h]]));
/** Which joint the posing controls turn. */
let joint = 'head';

/** What the scene is, to save: what each thing is and where, and what each person does and how they are posed. */
const specOf = () => ({
  version: 1, detail: options.detail,
  things: entries.map((e) => ({ key: e.key, id: e.item.id, opts: { ...e.opts }, place: { ...e.place }, clip: e.clip, t: e.t, uses: e.person ? Object.fromEntries(Object.entries(e.uses).map(([k, u]) => [k, u && { ...u }])) : undefined, turns: e.person ? turnsOf(e.turns) : undefined, shapes: e.person ? shapesOf(e.shapes) : undefined })),
});
const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(specOf())); } catch { /* (A full or closed store keeps nothing.) */ } };

/** The thing a person does something with: a weapon, a bike, a chair (what it is made of, not only what is drawn). */
function thingOf(built) {
  const person = built.object.userData?.person;
  if (person) return person;
  for (const k of ['thing', 'bike', 'semi']) if (built[k]) return built[k];
  const made = built.made;
  // (The book on its shelf comes wrapped with its controls: the book itself is what is held.)
  if (typeof made?.book?.turnTo === 'function') return made.book;
  return made && (made.group?.isObject3D || made.isObject3D) ? made : built.object;
}

/** An item's own options (a chair's kind, a building's level), as they are given or else as they first come. */
const optsOf = (item, given = {}) => Object.fromEntries(Object.entries(item.options ?? {}).map(([name, values]) => [name, values.includes(given[name]) ? given[name] : values.default ?? values[0]]));

async function add(item, place = null, extra = {}) {
  $('busy').style.display = 'grid';
  $('err').textContent = '';
  try {
    const opts = optsOf(item, extra.opts);
    const built = await item.build({ ...options, ...opts, colors: {}, lights: stage.fixtureLights, stage, setSky: () => {} });
    const wrapper = new GFX.Group(), key = extra.key ?? ++keys;
    keys = Math.max(keys, key);
    wrapper.name = item.name;
    wrapper.userData.entry = key;
    wrapper.add(built.object);
    world.add(wrapper);
    const thing = thingOf(built), person = isPerson(thing) ? thing : null, object = built.object;
    if (built.environment && !scene.environment) scene.environment = built.environment;
    const e = {
      key, item, opts, built, wrapper, thing, person, object,
      home: { position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.clone() },
      place: { ...defaults(), ...(place ?? spot()) }, clip: extra.clip ?? (person ? 'idle' : null), t: extra.t ?? 0.3,
      uses: { body: null, R: null, L: null }, on: null, corners: null, box: null,
      // How they are posed by hand, on top of all that: joints turned, and the shape of an empty hand.
      turns: turnsOf(extra.turns), shapes: shapesOf(extra.shapes),
      // (Where the person stands in it: a seat or a bike moves them, and they are put back here when they get up.)
      stands: person ? { position: person.group.position.clone(), quaternion: person.group.quaternion.clone() } : null,
    };
    if (person && !built.clips?.includes(e.clip)) e.clip = built.clips?.[0] ?? 'idle';
    if (person) shapeHands(e);
    entries.push(e);
    poseAll();
    place3(e);
    if (!extra.quiet) { select(e); keep(); }
    renderList();
    return e;
  } catch (err) {
    console.error(err);
    $('err').textContent = `Could not add ${item.name}:\n${err.message}`;
    return null;
  } finally {
    $('busy').style.display = 'none';
  }
}

/** Somewhere near the middle of the view not yet taken. */
function spot() {
  const at = controls.target, taken = (x, z) => entries.some((e) => Math.hypot(e.place.x - x, e.place.z - z) < 0.8);
  for (let r = 0; r < 12; r++) for (let k = 0; k < Math.max(1, r * 6); k++) {
    const a = (k / Math.max(1, r * 6)) * Math.PI * 2, x = Math.round((at.x + Math.cos(a) * r * 0.9) * 20) / 20, z = Math.round((at.z + Math.sin(a) * r * 0.9) * 20) / 20;
    if (!taken(x, z)) return { x, z };
  }
  return { x: at.x, z: at.z };
}

/** Whether `e`'s thing is in somebody's hand (so not where its place says). */
const heldBy = (e) => entries.find((p) => p.person && ['R', 'L'].some((h) => p.uses[h]?.key === e.key)) ?? null;
/** Whether `e` is put where it is by what a person does (on a seat, a bike), not by its place. */
const seated = (e) => Boolean(e.person && e.uses.body && e.uses.body.how !== 'stand');
/** What rests on `e`, and on that, and so on. */
function restingOnIt(e, seen = new Set()) {
  for (const o of entries) if (o.on === e.key && !seen.has(o)) { seen.add(o); restingOnIt(o, seen); }
  return seen;
}
/** `e`'s triangles in the world's frame, kept until it changes. */
const cornersOf = (e) => (e.corners ??= gather(e.wrapper).corners);
/** `e`'s box in its wrapper's own frame, kept until it changes. */
const boxIn = (e) => (e.box ??= boxOf(ownCorners(GFX, e.wrapper)));
const changed = (e) => { e.corners = null; for (const o of restingOnIt(e)) o.corners = null; };

/** Puts `e`'s wrapper where its place says: on what is under it if it rests, raised by its lift, turned and sized. */
function place3(e) {
  const p = e.place, w = e.wrapper;
  w.rotation.set(p.tip * DEG, p.turn * DEG, p.roll * DEG, 'YXZ');
  w.scale.setScalar(2 ** p.size);
  w.position.set(p.x, p.lift, p.z);
  w.updateWorldMatrix(true, true);
  e.on = null;
  if (p.rest && !seated(e) && !heldBy(e)) {
    // Its footprint where it is now, and the floor or the top of what is under it.
    const { lo, hi } = boxIn(e), m = w.matrixWorld, wlo = [Infinity, Infinity, Infinity], whi = [-Infinity, -Infinity, -Infinity], v = new GFX.Vector3();
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]).applyMatrix4(m);
      [v.x, v.y, v.z].forEach((c, k) => { wlo[k] = Math.min(wlo[k], c); whi[k] = Math.max(whi[k], c); });
    }
    const above = restingOnIt(e), under = entries.filter((o) => o !== e && !o.person && !above.has(o) && !heldBy(o));
    const { height, on } = restingOn(null, under.map(cornersOf), { box: { lo: wlo, hi: whi } });
    // (Its bottom on that, wherever its own origin is.)
    w.position.y = height + p.lift - (wlo[1] - p.lift);
    e.on = on >= 0 ? under[on].key : null;
    w.updateWorldMatrix(true, true);
  }
  changed(e);
  if (e === selected) showRing();
}

/** Moves `e` by (dx, dz), and what rests on it with it. */
function move(e, dx, dz) {
  const along = [e, ...restingOnIt(e)];
  for (const o of along) { o.place.x = Math.round((o.place.x + dx) * 1000) / 1000; o.place.z = Math.round((o.place.z + dz) * 1000) / 1000; }
  for (const o of along) place3(o);
}

/** What moves a person off where they stand: they are put back when they get off it. */
const MOVES = new Set(['sit', 'drive', 'passenger', 'drums', 'ride']);
/** Person `p`, got up off a seat or a bike: they stand where that put them, and their place is there. */
function stoodUp(p) {
  const g = p.person.group, at = new GFX.Vector3(), q = new GFX.Quaternion(), s = new GFX.Vector3();
  g.updateWorldMatrix(true, false);
  g.matrixWorld.decompose(at, q, s);
  const yaw = new GFX.Euler().setFromQuaternion(q, 'YXZ').y;
  g.position.copy(p.stands.position);
  g.quaternion.copy(p.stands.quaternion);
  Object.assign(p.place, { x: Math.round(at.x * 1000) / 1000, z: Math.round(at.z * 1000) / 1000, turn: Math.round(yaw / DEG), tip: 0, roll: 0 });
  if (p.clip === 'sit') p.clip = 'idle';
}

/** What each person is doing, done again: after anything they use is moved, made again, or taken away. */
function check() {
  for (const p of entries) {
    if (!p.person) continue;
    const { person, uses } = p, body = uses.body;
    if (body && !entryOf(body.key)) uses.body = null;
    else if (body && ['sit', 'drive', 'passenger', 'drums'].includes(body.how) && !person.kit) { uses.body = null; stoodUp(p); }
    else if (body?.how === 'ride' && !person.riding) { uses.body = null; stoodUp(p); }
    // (A hand that has let go, as one does when the other takes something it needs both for, gives it back.)
    for (const h of ['R', 'L']) {
      const u = uses[h], t = u && entryOf(u.key);
      if (!u || (t && person.held(u.open ? 'R' : h) === t.thing)) continue;
      uses[h] = null;
      if (t && !heldBy(t)) giveBack(t);
    }
  }
}

/** Takes the thing `e` back from whoever holds it, to stand where its place says. */
function giveBack(e) {
  const o = e.object;
  o.matrixAutoUpdate = true;
  o.position.copy(e.home.position); o.quaternion.copy(e.home.quaternion); o.scale.copy(e.home.scale);
  if (o.parent !== e.wrapper) e.wrapper.add(o);
  e.box = null;
  place3(e);
}

/** Has person `p` do `use` ({ key, how, hand, seat }, or null for nothing) with their body, or `hand`. */
function setUse(p, slot, use) {
  const was = p.uses[slot];
  if (was) {
    const t = entryOf(was.key);
    if (t) { try { letGo(GFX, p.person, t.thing, was); } catch (err) { console.warn(err); } if (was.how === 'hold') giveBack(t); }
    p.uses[slot] = null;
    if (MOVES.has(was.how)) stoodUp(p);
  }
  check();
  if (!use) { place3(p); poseAll(); return; }
  const t = entryOf(use.key);
  if (!t) return;
  // A thing in one hand is let go of by any other that has it.
  if (use.how === 'hold') {
    const other = heldBy(t);
    if (other) for (const h of ['R', 'L']) if (other.uses[h]?.key === t.key) setUse(other, h, null);
    // An open book takes both hands.
    if (use.open) for (const h of ['R', 'L']) if (h !== slot && p.uses[h]) setUse(p, h, null);
    // (Held at the size such things are held, a book or a coin as the viewer holds them, and as much bigger or smaller as it is shown.)
    const { lo, hi } = boxIn(t), fit = handFit(t.thing, hi.map((v, i) => v - lo[i]));
    t.object.scale.copy(t.home.scale).multiplyScalar(fit * 2 ** t.place.size);
  }
  try {
    if (use.how === 'stand') {
      const at = standOn(t.thing, { corners: cornersOf(t) });
      if (at) Object.assign(p.place, { x: Math.round(at[0] * 1000) / 1000, z: Math.round(at[2] * 1000) / 1000, rest: true });
    } else putTo(GFX, p.person, t.thing, use);
    p.uses[slot] = use;
    if (slot === 'body' && use.how !== 'stand' && p.clip === 'idle' && p.built.clips?.includes('sit') && use.how !== 'play' && use.how !== 'sing' && use.how !== 'ride') p.clip = 'sit';
    // Sat with a book open, they read it.
    const reading = ['R', 'L'].some((h) => p.uses[h]?.open), sat = p.uses.body && ['sit', 'passenger'].includes(p.uses.body.how);
    if (reading && sat && p.clip === 'sit' && p.built.clips?.includes('read')) p.clip = 'read';
    if (!reading && p.clip === 'read' && sat) p.clip = 'sit';
  } catch (err) {
    console.error(err);
    $('err').textContent = `${nameOf(p)} could not do that: ${err.message}`;
    if (use.how === 'hold') giveBack(t);
  }
  check();
  // Whoever was put off a seat by this stands again where they were.
  for (const o of entries) if (o.person && o !== p) place3(o);
  place3(p);
  poseAll();
  keep();
}

/** Takes `e` out of the scene, and out of the hands and seats of whoever used it. */
function remove(e) {
  for (const p of entries) if (p.person) for (const slot of ['body', 'R', 'L']) if (p.uses[slot]?.key === e.key || (p === e && p.uses[slot])) setUse(p, slot, null);
  const above = [...restingOnIt(e)];
  entries.splice(entries.indexOf(e), 1);
  try { e.built.dispose?.(); } catch (err) { console.warn(err); }
  e.wrapper.removeFromParent();
  e.object.removeFromParent();
  for (const o of above) place3(o);
  if (selected === e) select(null);
  renderList();
  keep();
}

/** Makes `e` again with its options as they are now: where it is, what it is used for and what it does stay as they were. */
async function rebuild(e) {
  const used = entries.flatMap((p) => (p.person && p !== e ? ['body', 'R', 'L'].filter((slot) => p.uses[slot]?.key === e.key).map((slot) => [p, slot, { ...p.uses[slot] }]) : []));
  const own = e.person ? Object.entries(e.uses).filter(([, u]) => u).map(([slot, u]) => [slot, { ...u }]) : [];
  const { item, key, opts, place, clip, t, turns, shapes } = e, at = entries.indexOf(e);
  remove(e);
  const next = await add(item, place, { key, clip, t, opts, turns, shapes, quiet: true });
  if (!next) return;
  // (In its turn among the rest.)
  entries.splice(entries.indexOf(next), 1);
  entries.splice(at, 0, next);
  for (const [p, slot, u] of used) setUse(p, slot, u);
  for (const [slot, u] of own) setUse(next, slot, u);
  place3(next);
  select(next);
  renderList();
  keep();
}

/** Poses `e`, if it moves, at the moment chosen (or the clock's, playing). */
function poseOne(e) {
  const { built } = e;
  if (!built.pose) return;
  try {
    if (e.person) {
      const loop = built.loops?.[e.clip] ?? 1.6, t = playing ? clock % loop : e.t * loop;
      built.pose({ clip: e.clip, t, time: playing ? clock : t, seed: 1, speed: 1, paused: !playing, adjust: turnedBy(e.turns) });
      e.box = null;
    } else built.pose({ clip: built.clips?.[0], t: 0, time: playing ? clock : 0, paused: !playing });
  } catch (err) { console.warn(`${nameOf(e)}: ${err.message}`); }
  e.corners = null;
}
/** Gives person `e`'s empty hands the shapes chosen for them (where the figure has hand shapes: a hand that holds something takes its shape). */
function shapeHands(e) {
  if (typeof e.person?.hands !== 'function') return;
  for (const h of ['R', 'L']) { try { e.person.hands(e.shapes[h] ?? 'relaxed', { hand: h }); } catch (err) { console.warn(err); } }
}
/** Turns person `e`'s `name` joint to `degrees` ([x, y, z]), on top of their pose, and poses them so. */
function turnJoint(e, name, degrees) {
  if (!e?.person) return;
  const v = degrees.map((d) => Math.max(-180, Math.min(180, Math.round(Number(d) || 0))));
  if (v.some((d) => d)) e.turns[name] = v; else delete e.turns[name];
  poseOne(e);
  e.box = null;
  changed(e);
}
/** Poses everybody and everything that moves: what is ridden or sat in first, then who is on it. */
function poseAll() {
  for (const e of entries) if (!e.person) poseOne(e);
  for (const e of entries) if (e.person) poseOne(e);
}

// ———————————————————————————————————————————————— choosing and moving

function showRing() {
  if (!selected) { ring.visible = false; return; }
  const { lo, hi } = boxOf(cornersOf(selected));
  if (!Number.isFinite(lo[0])) { ring.visible = false; return; }
  ring.position.set((lo[0] + hi[0]) / 2, Math.max(0.005, lo[1] + 0.005), (lo[2] + hi[2]) / 2);
  const r = Math.max(0.15, Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) / 2 + 0.05);
  ring.scale.set(r, r, r);
  ring.visible = true;
}

function select(e) {
  selected = e;
  showRing();
  renderSelected();
  for (const row of $('scenelist').children) row.classList.toggle('sel', Number(row.dataset.key) === e?.key);
}

const raycaster = new GFX.Raycaster(), pointer = new GFX.Vector2(), plane = new GFX.Plane(new GFX.Vector3(0, 1, 0), 0), hitPoint = new GFX.Vector3();
function rayAt(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  camera.updateMatrixWorld();
  raycaster.setFromCamera(pointer, camera);
}
/** What in the scene is under the pointer. */
function pick(event) {
  rayAt(event);
  for (const hit of raycaster.intersectObject(world, true)) {
    for (let o = hit.object; o; o = o.parent) {
      if (!o.visible) break;
      if (o.userData?.entry) { const e = entryOf(o.userData.entry); if (e) return { e, point: hit.point.clone() }; }
    }
  }
  return null;
}
let drag = null;
renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  const got = pick(event);
  drag = { x: event.clientX, y: event.clientY, moved: false, got };
  if (!got) return;
  // (What sits or is held is moved by moving what it is on, or who has it.)
  const e = heldBy(got.e) ?? got.e;
  if (seated(e)) { const seat = entryOf(e.uses.body.key); if (seat) drag.got = { e: seat, point: got.point }; } else drag.got = { e, point: got.point };
  select(drag.got.e);
  controls.enabled = false;
  plane.constant = -drag.got.point.y;
  drag.last = drag.got.point.clone();
  renderer.domElement.setPointerCapture?.(event.pointerId);
});
renderer.domElement.addEventListener('pointermove', (event) => {
  if (!drag?.got) return;
  if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 3) drag.moved = true;
  if (!drag.moved) return;
  const e = drag.got.e;
  if (event.shiftKey) {
    e.place.turn = Math.round(((((e.place.turn + (event.movementX ?? 0) * 0.6) + 180) % 360 + 360) % 360) - 180);
    place3(e);
  } else {
    rayAt(event);
    if (!raycaster.ray.intersectPlane(plane, hitPoint)) return;
    move(e, hitPoint.x - drag.last.x, hitPoint.z - drag.last.z);
    drag.last.copy(hitPoint);
  }
  // (Who sits on it or rides it goes with it.)
  for (const o of entries) if (o.person && o.uses.body && o.uses.body.how !== 'stand' && (o.uses.body.key === e.key || restingOnIt(e).has(entryOf(o.uses.body.key)))) poseOne(o);
  renderSelected(true);
});
const endDrag = () => {
  if (!drag) return;
  if (drag.got && drag.moved) { poseAll(); showRing(); keep(); }
  else if (!drag.got && !drag.moved) select(null);
  controls.enabled = true;
  drag = null;
};
renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', endDrag);

// ———————————————————————————————————————————————— the panels

function renderList() {
  const rows = entries.map((e) => {
    const doing = e.person ? [e.uses.body, e.uses.R, e.uses.L].filter(Boolean).map((u) => `${u.label.toLowerCase()} · ${nameOf(entryOf(u.key))}`).join(', ') : heldBy(e) ? `held by ${nameOf(heldBy(e))}` : '';
    const row = el('div', { className: `row${e === selected ? ' sel' : ''}`, onclick: () => select(e) },
      el('span', {}, nameOf(e), ...(doing ? [el('br'), el('small', {}, doing)] : [])),
      el('button', { title: 'Remove it', onclick: (ev) => { ev.stopPropagation(); remove(e); } }, '✕'));
    row.dataset.key = e.key;
    return row;
  });
  $('scenelist').replaceChildren(...rows);
  $('emptynote').hidden = entries.length > 0;
}

/** The choices of what person `p` can do with everything else in the scene, for one slot. */
function choicesFor(p, slot) {
  const out = [['', slot === 'body' ? 'Stand on the floor' : 'Nothing']];
  for (const t of entries) {
    if (t === p || t.person) continue;
    let uses;
    try { uses = usesOf(GFX, t.thing, { person: p.person, corners: cornersOf(t) }); } catch (err) { console.warn(err); continue; }
    for (const u of uses) {
      if ((slot === 'body') === (u.how === 'hold')) continue;
      if (slot !== 'body' && u.hand !== slot) continue;
      const short = u.how !== 'hold' ? u.label : u.open ? 'Read it, open in both hands' : u.open === false ? 'Hold it shut' : 'Hold';
      out.push([valueOf({ key: t.key, how: u.how, hand: u.hand, seat: u.seat, open: u.open, label: u.how !== 'hold' ? u.label : u.open ? 'Reads' : 'Holds' }), `${short}: ${nameOf(t)}`]);
    }
  }
  return out;
}
const valueOf = (u) => (u ? JSON.stringify({ key: u.key, how: u.how, hand: u.hand, seat: u.seat, open: u.open, label: u.label }) : '');

function renderSelected(onlyPlace = false) {
  const e = selected;
  $('selgroup').hidden = !e;
  if (!e) return;
  const p = e.place, rows = [['px', 'x'], ['pz', 'z'], ['lift', 'lift']];
  for (const [id, k] of rows) if (document.activeElement !== $(id)) $(id).value = p[k];
  for (const [id, k, out] of [['turnby', 'turn', 'turnout'], ['tip', 'tip', 'tipout'], ['roll', 'roll', 'rollout']]) { $(id).value = p[k]; $(out).value = `${p[k]}°`; }
  $('scale').value = p.size; $('scaleout').value = `${(2 ** p.size).toFixed(2)}×`;
  $('rest').checked = p.rest;
  if (onlyPlace) return;
  $('selname').textContent = nameOf(e);
  const held = heldBy(e);
  // A person: what they do, and how they are posed.
  $('userow').hidden = !e.person;
  $('cliprow').hidden = !e.person;
  $('timerow').hidden = !e.person;
  const hands = $('handrows') ?? el('div', { id: 'handrows', className: 'control-list' });
  if (!hands.parentNode) $('userow').after(hands);
  hands.replaceChildren();
  $('usenote').hidden = true;
  $('fitrow').hidden = true;
  if (e.person) {
    const fillIn = (select, choices, now) => { select.replaceChildren(...choices.map(([v, label]) => el('option', { value: v }, label))); select.value = choices.some(([v]) => v === now) ? now : ''; };
    fillIn($('use'), choicesFor(e, 'body'), valueOf(e.uses.body));
    for (const [h, label] of [['R', 'Right hand'], ['L', 'Left hand']]) {
      const s = el('select', { id: `hand${h}` }), both = h === 'L' && e.uses.R?.open;
      // (An open book is in both hands: the left has nothing else.)
      fillIn(s, both ? [['', `Both hands hold ${nameOf(entryOf(e.uses.R.key))}`]] : choicesFor(e, h), both ? '' : valueOf(e.uses[h]));
      s.disabled = Boolean(both);
      s.onchange = () => setUse(e, h, s.value ? JSON.parse(s.value) : null) || afterUse();
      hands.append(el('div', { className: 'field' }, el('label', { htmlFor: s.id }, label), s));
    }
    $('clip').replaceChildren(...(e.built.clips ?? []).map((c) => el('option', { value: c }, c[0].toUpperCase() + c.slice(1).replaceAll('-', ' '))));
    $('clip').value = e.clip;
    $('cliptime').value = e.t; $('cliptimeout').value = e.t.toFixed(2);
    const body = e.uses.body;
    if (body?.how === 'sit') {
      const t = entryOf(body.key), fits = t ? seatFit(GFX, e.person, t.thing, body) : 1;
      if (fits < 0.8 || fits > 1.25) {
        $('usenote').hidden = false;
        $('usenote').textContent = `The seat is ${fits > 1 ? 'low' : 'high'} for ${nameOf(e)}: ${nameOf(t)} would have to be ${fits.toFixed(1)}× as big.`;
        $('fitrow').hidden = false;
        $('fitbtn').onclick = () => { t.place.size = Math.round((t.place.size + Math.log2(fits)) * 100) / 100; place3(t); setUse(e, 'body', body); afterUse(); };
      }
    }
  }
  renderPose(e);
  if (!e.person && held) {
    $('usenote').hidden = false;
    $('usenote').textContent = `In ${nameOf(held)}'s hand: its size is kept, and where it is is the hand's.`;
  }
  renderOwn(e);
}
const afterUse = () => { renderSelected(); renderList(); showRing(); };

/** The controls that pose person `e` by hand: the joint, how far it is turned each way, and the shape of each empty hand. */
function renderPose(e) {
  $('posebox').hidden = !e?.person;
  if (!e?.person) return;
  const has = (name) => e.person.skeleton.index.has(name), turned = (name) => Boolean(e.turns[name]);
  if (!has(joint)) joint = 'head';
  $('joint').replaceChildren(...JOINTS.filter(([name]) => has(name)).map(([name, label]) => el('option', { value: name }, turned(name) ? `${label} (turned)` : label)));
  $('joint').value = joint;
  const v = e.turns[joint] ?? [0, 0, 0];
  ['x', 'y', 'z'].forEach((a, i) => { $(`turn${a}`).value = v[i]; $(`turn${a}out`).value = `${v[i]}°`; });
  $('resetjoint').disabled = !turned(joint);
  $('resetpose').disabled = !Object.keys(e.turns).length && !Object.keys(e.shapes).length;
  const shaped = typeof e.person.hands === 'function', names = Object.keys(HAND_POSES);
  for (const h of ['R', 'L']) {
    $(`shape${h}row`).hidden = !shaped;
    if (!shaped) continue;
    const busy = Boolean(e.uses[h] || (h === 'L' && e.uses.R?.open));
    $(`shape${h}`).replaceChildren(...(busy ? [el('option', { value: '' }, 'As it holds what is in it')] : names.map((n) => el('option', { value: n }, n[0].toUpperCase() + n.slice(1)))));
    $(`shape${h}`).value = busy ? '' : e.shapes[h] ?? 'relaxed';
    $(`shape${h}`).disabled = busy;
  }
}
$('joint').onchange = () => { joint = $('joint').value; renderPose(selected); };
for (const [i, a] of ['x', 'y', 'z'].entries()) {
  $(`turn${a}`).oninput = () => {
    if (!selected?.person) return;
    const v = [...(selected.turns[joint] ?? [0, 0, 0])];
    v[i] = Number($(`turn${a}`).value);
    $(`turn${a}out`).value = `${v[i]}°`;
    turnJoint(selected, joint, v);
  };
  $(`turn${a}`).onchange = () => { if (!selected?.person) return; place3(selected); renderPose(selected); keep(); };
}
for (const h of ['R', 'L']) {
  $(`shape${h}`).onchange = () => {
    if (!selected?.person || !$(`shape${h}`).value) return;
    selected.shapes = shapesOf({ ...selected.shapes, [h]: $(`shape${h}`).value });
    shapeHands(selected);
    poseOne(selected);
    changed(selected);
    renderPose(selected);
    keep();
  };
}
$('resetjoint').onclick = () => { if (!selected?.person) return; turnJoint(selected, joint, [0, 0, 0]); place3(selected); renderPose(selected); keep(); };
$('resetpose').onclick = () => {
  if (!selected?.person) return;
  selected.turns = {};
  selected.shapes = {};
  shapeHands(selected);
  poseOne(selected);
  changed(selected);
  place3(selected);
  renderPose(selected);
  keep();
};
// A double-click on a person picks the joint nearest it, to pose.
renderer.domElement.addEventListener('dblclick', (event) => {
  const got = pick(event);
  if (!got?.e.person) return;
  if (selected !== got.e) select(got.e);
  joint = nearestJoint(GFX, got.e.person, got.point) ?? joint;
  $('posebox').open = true;
  renderPose(got.e);
});


/** The thing's own controls, as the viewer has them: the simple ones, and a character's editor. */
function renderOwn(e) {
  const rows = $('ownrows'), specs = e.built.ui ?? [], named = Object.entries(e.item.options ?? {});
  rows.replaceChildren();
  $('ownsettings').hidden = !specs.length && !named.length;
  let n = 0;
  // Its options: a change makes it again.
  for (const [name, values] of named) {
    const select = el('select', { id: `own-option-${name}` }, ...values.map((v) => el('option', { value: v }, String(v)))), numeric = values.every((v) => typeof v === 'number');
    select.value = e.opts[name];
    select.onchange = () => { e.opts[name] = numeric ? Number(select.value) : select.value; rebuild(e); };
    const label = name.replace(/([A-Z])/g, ' $1').toLowerCase();
    rows.append(el('div', { className: 'field' }, el('label', { htmlFor: select.id }, label[0].toUpperCase() + label.slice(1)), select));
  }
  const after = () => { e.box = null; changed(e); poseAll(); place3(e); };
  const draw = (list, into) => {
    for (const sp of list) {
      if (sp.type === 'editor') { sp.mount(into, { el, focus() {} }); continue; }
      if (sp.type === 'heading') { into.append(el('h3', { className: 'heading' }, sp.label)); continue; }
      if (sp.type === 'section') { if (!sp.when || sp.when()) draw(sp.items ?? [], into); continue; }
      let input;
      if (sp.type === 'select') { input = el('select', {}, ...sp.options.map((o) => (Array.isArray(o) ? el('option', { value: o[0] }, o[1]) : el('option', { value: o }, o)))); input.onchange = async () => { await sp.set(input.value); after(); }; }
      else if (sp.type === 'range') { input = el('input', { type: 'range', min: sp.min, max: sp.max, step: sp.step }); input.onchange = async () => { await sp.set(Number(input.value)); after(); }; }
      else if (sp.type === 'color') { input = el('input', { type: 'color', style: 'padding:0;width:34px;height:22px' }); input.onchange = async () => { await sp.set(input.value); after(); }; }
      else if (sp.type === 'text') { input = el('input', { type: 'text' }); input.onchange = async () => { await sp.set(input.value); after(); }; }
      else if (sp.type === 'check') { input = el('input', { type: 'checkbox' }); input.onchange = async () => { await sp.set(input.checked); after(); }; }
      if (!input) continue;
      input.id = `own-${++n}`;
      try { const v = sp.get?.(); if (sp.type === 'check') input.checked = Boolean(v); else if (v !== undefined) input.value = v; } catch { /* (Some controls only know once used.) */ }
      into.append(el('div', { className: 'field', title: sp.title ?? '' }, el('label', { htmlFor: input.id }, sp.label), input));
    }
  };
  draw(specs, rows);
}

const placeInput = (id, k, scale = 1) => {
  $(id).oninput = () => {
    if (!selected) return;
    const v = Number($(id).value) * scale;
    if (!Number.isFinite(v)) return;
    if (k === 'x' || k === 'z') { const d = v - selected.place[k]; move(selected, k === 'x' ? d : 0, k === 'z' ? d : 0); } else { selected.place[k] = v; place3(selected); for (const o of restingOnIt(selected)) place3(o); }
    for (const o of entries) if (o.person) o.corners = null;
    renderSelected(true);
  };
  $(id).onchange = () => { poseAll(); showRing(); keep(); };
};
placeInput('px', 'x'); placeInput('pz', 'z'); placeInput('lift', 'lift'); placeInput('turnby', 'turn'); placeInput('tip', 'tip'); placeInput('roll', 'roll'); placeInput('scale', 'size');
$('rest').onchange = () => { if (!selected) return; selected.place.rest = $('rest').checked; place3(selected); keep(); };
$('use').onchange = () => { if (!selected?.person) return; setUse(selected, 'body', $('use').value ? JSON.parse($('use').value) : null); afterUse(); };
$('clip').onchange = () => { if (!selected?.person) return; selected.clip = $('clip').value; poseAll(); place3(selected); keep(); };
$('cliptime').oninput = () => { if (!selected?.person) return; selected.t = Number($('cliptime').value); $('cliptimeout').value = selected.t.toFixed(2); poseAll(); };
$('cliptime').onchange = () => { if (selected) { place3(selected); keep(); } };
$('delbtn').onclick = () => selected && remove(selected);
$('dupbtn').onclick = async () => {
  if (!selected) return;
  const from = selected, e = await add(from.item, { ...from.place, x: from.place.x + 0.6 }, { clip: from.clip, t: from.t, opts: from.opts, turns: from.turns, shapes: from.shapes });
  if (e) { place3(e); select(e); }
};

// ———————————————————————————————————————————————— saving and opening

async function openScene(spec) {
  for (const e of [...entries]) remove(e);
  if (spec.detail && spec.detail !== options.detail) { options.detail = spec.detail; $('sculptdetail').value = String(spec.detail); }
  const keyFor = new Map();
  for (const t of spec.things ?? []) {
    const item = catalog.find((i) => i.id === t.id);
    if (!item) { console.warn(`${t.id} is no longer in the catalog`); continue; }
    const e = await add(item, t.place, { clip: t.clip, t: t.t, opts: t.opts, turns: t.turns, shapes: t.shapes, quiet: true });
    if (e) keyFor.set(t.key, e);
  }
  // (Things rest on one another in the order they are, and what people do once everything is there.)
  for (const e of entries) place3(e);
  for (const t of spec.things ?? []) {
    const p = keyFor.get(t.key);
    if (!p?.person || !t.uses) continue;
    for (const slot of ['body', 'R', 'L']) { const u = t.uses[slot], to = u && keyFor.get(u.key); if (to) setUse(p, slot, { ...u, key: to.key }); }
  }
  for (const e of entries) place3(e);
  poseAll();
  renderList();
  select(entries[0] ?? null);
  frameAll();
  keep();
}

$('savescene').onclick = () => {
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(specOf(), null, 2)], { type: 'application/json' })), download: 'scene.json' });
  a.click();
  URL.revokeObjectURL(a.href);
};
$('loadscene').onclick = () => $('scenefile').click();
$('scenefile').onchange = async () => {
  const file = $('scenefile').files?.[0];
  if (!file) return;
  try { await openScene(JSON.parse(await file.text())); } catch (err) { $('err').textContent = `Could not open it: ${err.message}`; }
  $('scenefile').value = '';
};
$('clearscene').onclick = () => { for (const e of [...entries]) remove(e); keep(); };
$('sculptdetail').onchange = async () => { const spec = specOf(); options.detail = Number($('sculptdetail').value); await openScene({ ...spec, detail: options.detail }); };

// ———————————————————————————————————————————————— 3D print

let solidifier = null;
/** Saves the whole scene as it stands as one solid to print, on one plinth: `format` '3mf' or 'stl'. See docs/3d-printing.md. */
async function savePrintable(format = '3mf') {
  if (saving || !entries.length) return null;
  const status = $('printstatus'), buttons = [$('print3mf'), $('printstl')];
  saving = format;
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = `Making ${entries.length === 1 ? 'it' : `all ${entries.length} things`} into one solid…`;
  try {
    poseAll();
    const { corners, meshes, skipped } = gather(world);
    solidifier ??= new Worker(new URL('./print.worker.js', import.meta.url), { type: 'module' });
    const size = Math.min(250, Math.max(10, Number($('printsize').value) || 150)), id = Math.random(), name = 'scene';
    const base = $('printbase').value, plinth = { shape: $('plinthshape').value };
    const answer = await new Promise((resolve) => {
      const heard = ({ data }) => { if (data.id === id) { solidifier.removeEventListener('message', heard); resolve(data); } };
      solidifier.addEventListener('message', heard);
      solidifier.postMessage({ id, corners, options: { size, base, plinth, detail: $('printdetail').value, smoothing: $('printsmooth').value }, format, name, meshes, skipped }, [corners.buffer]);
    });
    if (answer.error) throw new Error(answer.error);
    const blob = new Blob([answer.bytes], { type: format === 'stl' ? 'model/stl' : 'model/3mf' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `${name}.${format}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    const r = answer.report, [w, d, h] = r.size;
    status.textContent = `Saved ${name}.${format}: ${w.toFixed(0)} × ${d.toFixed(0)} × ${h.toFixed(0)} mm, ${r.triangles.toLocaleString()} triangles, ${r.pieces === 1 ? 'one piece' : `${r.pieces} pieces`}. ${r.notes.join(' ')}`;
    return blob;
  } catch (err) {
    console.error(err);
    status.textContent = `Could not make it printable: ${err.message}`;
    return null;
  } finally {
    saving = null;
    buttons.forEach((b) => { b.disabled = false; });
  }
}
$('print3mf').onclick = () => savePrintable('3mf');
$('printstl').onclick = () => savePrintable('stl');
$('printbase').onchange = () => { $('plinthrow').hidden = $('printbase').value !== 'plinth'; };

// ———————————————————————————————————————————————— the view

function frameAll() {
  const boxes = entries.map((e) => boxOf(cornersOf(e))).filter((b) => Number.isFinite(b.lo[0]));
  const lo = [-1, 0, -1], hi = [1, 1.8, 1];
  for (const b of boxes) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], b.lo[k]); hi[k] = Math.max(hi[k], b.hi[k]); }
  const center = new GFX.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  const reach = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect || 1)), distance = (radius / Math.sin(reach)) * 1.1;
  controls.target.copy(center);
  camera.position.copy(center).add(new GFX.Vector3(Math.sin(0.6), 0.45, Math.cos(0.6)).normalize().multiplyScalar(distance));
  camera.lookAt(center);
  controls.update();
}
const VIEWS = [['Front', 0, 0.15], ['¾', 0.7, 0.4], ['Side', 1.57, 0.1], ['Back', 3.14, 0.15], ['Top', 0, 1.5]];
$('views').replaceChildren(...VIEWS.map(([name, az, elev]) => el('button', { onclick: () => {
  const d = camera.position.distanceTo(controls.target);
  camera.position.copy(controls.target).add(new GFX.Vector3(Math.sin(az) * Math.cos(elev), Math.sin(elev), Math.cos(az) * Math.cos(elev)).multiplyScalar(d));
  camera.lookAt(controls.target);
  controls.update();
} }, name)));
$('framebtn').onclick = frameAll;
$('gridbtn').onclick = () => { floor.visible = !floor.visible; $('gridbtn').classList.toggle('on', floor.visible); };
$('playbtn').onclick = () => {
  playing = !playing;
  $('playbtn').classList.toggle('on', playing);
  $('playbtn').textContent = playing ? 'Hold still' : 'Play';
  if (!playing) { poseAll(); for (const e of entries) place3(e); }
};

let last = null;
renderer.setAnimationLoop((now) => {
  const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
  last = now;
  if (playing) { clock += dt; poseAll(); }
  const w = host.clientWidth || 1, h = host.clientHeight || 1;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  controls.update();
  key.position.copy(controls.target).addScaledVector(stage.keyFrom, 40);
  key.target.position.copy(controls.target);
  key.target.updateMatrixWorld();
  if (fill) { fill.position.copy(controls.target).add(new GFX.Vector3(6, 3, -5)); fill.target.position.copy(controls.target); fill.target.updateMatrixWorld(); }
  stage.render();
});

addEventListener('keydown', (event) => {
  if (event.target.matches?.('input, textarea, select') || event.metaKey || event.ctrlKey || event.altKey) return;
  const k = event.key.toLowerCase();
  if (k === '/') { event.preventDefault(); $('search').focus(); return; }
  if (k === 'escape') { select(null); return; }
  if (!selected) return;
  if (k === 'delete' || k === 'backspace') { event.preventDefault(); remove(selected); }
  else if (k === 'q' || k === 'e') { selected.place.turn = Math.round((((selected.place.turn + (k === 'q' ? 15 : -15)) + 180) % 360 + 360) % 360 - 180); place3(selected); poseAll(); renderSelected(true); keep(); }
  else if (k.startsWith('arrow')) {
    event.preventDefault();
    const by = event.shiftKey ? 0.25 : 0.05;
    move(selected, k === 'arrowleft' ? -by : k === 'arrowright' ? by : 0, k === 'arrowup' ? -by : k === 'arrowdown' ? by : 0);
    poseAll(); renderSelected(true); keep();
  }
});

// ———————————————————————————————————————————————— the list of things to add

$('busy').style.display = 'grid';
$('busy').textContent = 'Loading the catalog…';
const catalog = (await loadCatalog()).filter((i) => i.kind === 'object' && !NOT_THINGS.has(i.category));
$('busy').textContent = 'Adding…';
$('busy').style.display = 'none';
const categories = [...new Set(catalog.map((i) => i.category))];
$('category').replaceChildren(el('option', { value: '' }, 'Everything'), ...categories.map((c) => el('option', { value: c }, c)));
function applyFilter() {
  const q = $('search').value.trim().toLowerCase(), c = $('category').value;
  const shown = catalog.filter((i) => (!c || i.category === c) && (!q || `${i.name} ${i.group} ${i.category}`.toLowerCase().includes(q)));
  const rows = [];
  let heading = null;
  for (const i of shown) {
    const h = `${i.category}${i.group && i.group !== i.category.toLowerCase() ? ` · ${i.group}` : ''}`;
    if (h !== heading) { rows.push(el('h4', {}, h)); heading = h; }
    rows.push(el('div', { className: 'row', title: `Add ${i.name}`, onclick: () => add(i) }, el('span', {}, i.name), el('span', { className: 'add' }, '+')));
  }
  $('list').replaceChildren(...rows);
  $('count').textContent = `${shown.length} of ${catalog.length}`;
}
$('search').oninput = applyFilter;
$('category').onchange = applyFilter;
$('librarytoggle').onclick = () => { const open_ = !$('library').classList.contains('expanded'); $('library').classList.toggle('expanded', open_); $('librarytoggle').setAttribute('aria-expanded', String(open_)); };
applyFilter();

window.sceneBuilder = { GFX, catalog, entries, add, remove, setUse, turnJoint, select, place3, move, poseAll, open: openScene, specOf, savePrintable, frameAll, usesOf: (e) => choicesFor(e, 'body'), choices: choicesFor, renderer, scene, camera, controls, world };

// The scene as it was left.
try {
  const kept = JSON.parse(localStorage.getItem(STORE) ?? 'null');
  if (kept?.things?.length && !new URLSearchParams(location.search).has('empty')) await openScene(kept);
  else frameAll();
} catch (err) {
  console.warn(`The kept scene could not be opened: ${err.message}`);
  frameAll();
}
