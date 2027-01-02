/**
 * The asset viewer: every person, prop, vehicle, hero, weapon, texture, sky
 * and room in the repo, to orbit from every angle and flag when one
 * needs fixing. Flags are kept in the browser and, under `npm run dev`, in
 * `flags.json` beside this app, so they can be read back and worked through.
 *
 *     npm install && npm run dev
 *
 * `?renderer=webgl` pins WebGL 2.
 */
import * as GFX from '../../../src/gfx/index.js';
import { OrbitControls } from '../../../src/gfx/controls.js';
import { createStage } from '../../../src/stage.js';
import { texture } from '../../../src/textures/painters.js';
import { paintRoom } from '../../../src/textures/rooms/softbox.js';
import { GLASS_PLANET_NAMES } from '../../../src/props/glass-planets.js';
import { ART, createArt, familyOf, inkFor, isDrawing, pagesOf } from './art.js';
import { boundsOf, drawingSky, loadCatalog, METAL_CHOICES } from './catalog.js';
import { createDrawing } from '../../../src/drawings.js';
import { randomBowlingBallPalette } from './bowling-ball-palettes.js';
import { GifEncoder } from './gif.js';
import { gather } from '../../../src/printable/gather.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};

// ———————————————————————————————————————————————— flags

const REASONS = ['Geometry', 'Color / material', 'Animation', 'Scale / pose', 'Clipping', 'Too heavy', 'Missing', 'Other'];
const STORE = 'asset-viewer.flags';
let flags = {};
try { flags = JSON.parse(localStorage.getItem(STORE) ?? '{}'); } catch { /* private window: carry on without */ }
let serverOk = false;

async function loadServerFlags() {
  try {
    const r = await fetch('/__flags');
    if (!r.ok) return;
    const remote = await r.json();
    serverOk = true;
    // The file is the record; anything only this browser has is added to it.
    flags = { ...flags, ...remote };
  } catch { /* a built copy has no store */ }
}

let saving = null;
function saveFlags() {
  try { localStorage.setItem(STORE, JSON.stringify(flags)); } catch { /* ignore */ }
  if (!serverOk) return;
  clearTimeout(saving);
  saving = setTimeout(() => fetch('/__flags', { method: 'POST', body: JSON.stringify(flags) }).catch(() => { serverOk = false; }), 250);
}

// ———————————————————————————————————————————————— the stage

const host = $('host');
const stage = await createStage(host, { room: paintRoom(), shadowSize: 2048, fixtures: 4, label: 'asset-viewer', lights: { key: { from: new GFX.Vector3(-0.4, 1, 0.8).normalize() } } });
const { scene, camera, renderer, key, hemi, fill } = stage;
const keyDistance = 40;
const rest = {
  normalBias: key.shadow.normalBias, key: key.intensity, keyColor: `#${key.color.getHexString()}`, keyFrom: stage.keyFrom.clone(),
  hemi: hemi.intensity, sky: `#${hemi.color.getHexString()}`, ground: `#${hemi.groundColor.getHexString()}`,
  fill: fill ? fill.intensity : 0, fillOffset: fill ? new GFX.Vector3(6, 3, -5) : null,
};

const controls = new OrbitControls(camera, renderer.domElement);
// The near plane follows the camera to what it orbits, so a close look never cuts into a model.
stage.focus = controls.target;
controls.enableDamping = true;
controls.autoRotateSpeed = 3;

const solid = (color) => {
  const c = document.createElement('canvas');
  c.width = c.height = 4;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 4, 4);
  return c;
};

/** A floor with a line to the tile, so size is plain to see. */
const gridTexture = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#2b3040';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#4a5270';
  g.lineWidth = 3;
  g.strokeRect(0, 0, 128, 128);
  g.strokeStyle = '#3a4158';
  g.lineWidth = 1;
  g.strokeRect(64, 0, 0, 128);
  g.strokeRect(0, 64, 128, 0);
  return texture(GFX, c, { wrap: true });
})();
gridTexture.repeat.set(24, 24);
const floor = new GFX.Mesh(new GFX.PlaneGeometry(24, 24), new GFX.MeshStandardMaterial({ map: gridTexture, roughness: 0.9 }));
floor.visible = false; // the grid is off until Grid (G) turns it on (the button is lit while it shows)
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const plate = new GFX.Mesh(new GFX.BoxGeometry(1, 0.02, 1), new GFX.MeshBasicMaterial({ color: '#7aa7ff', transparent: true, opacity: 0.25 }));
plate.visible = false;
scene.add(plate);

// ———————————————————————————————————————————————— the viewer's state

const view = { item: null, colors: {}, draft: {}, colorsFor: null, weaponMetals: {}, built: null, radius: 1, center: new GFX.Vector3(), clip: 'idle', speed: 1, paused: false, clock: 0, clipStart: 0, token: 0, drawing: null };
const options = { level: 1, variant: 0, construction: 0, detail: 1 };

const VIEWS = [
  ['Front', 0, 0.15], ['¾ Left', 0.7, 0.35], ['Left', 1.57, 0.1], ['Back', 3.14, 0.15],
  ['Right', -1.57, 0.1], ['¾ Right', -0.7, 0.35], ['Top', 0, 1.5], ['Bottom', 0, -1.2],
];

/** Put the camera `azimuth` round (0 = in front, since the models face +z) and `elevation` up, far enough to hold the whole thing. */
function frame(azimuth, elevation, { fit = true, center = view.center, radius = view.radius } = {}) {
  const aspect = camera.aspect || 1;
  const half = (camera.fov * Math.PI) / 360;
  const reach = Math.atan(Math.tan(half) * Math.min(1, aspect));
  const distance = fit ? (radius / Math.sin(reach)) * 1.05 : camera.position.distanceTo(controls.target);
  const d = new GFX.Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
  controls.target.copy(center);
  camera.position.copy(center).addScaledVector(d, distance);
  camera.up.set(0, 1, 0);
  camera.lookAt(center);
  controls.update();
}

/** Frame a model or a clip whose silhouette changes substantially, such as folded wings. */
function frameItem(b) {
  const built = view.built, clip = built.clipViews?.[view.clip];
  view.center.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
  view.radius = Math.max(built.closest ?? 0.2, Math.hypot(...b.size) / 2);
  view.bounds = b;
  floor.position.y = clip?.floorY ?? built.floorY ?? 0;
  // Fit the shadow map to small objects: the studio's usual bias can be larger than a wing.
  const span = built.closest ? 1.55 * view.radius : 4;
  key.shadow.normalBias = built.closest ? 3 * span / key.shadow.mapSize.x : rest.normalBias;
  Object.assign(key.shadow.camera, { left: -span, right: span, top: span, bottom: -span,
    near: built.closest ? keyDistance - 2 * span : 1, far: built.closest ? keyDistance + 2 * span : 120 });
  key.shadow.camera.updateProjectionMatrix();
  frame(clip?.azimuth ?? built.frame?.azimuth ?? 0.7, clip?.elevation ?? built.elevation ?? 0.3);
}

function sizeCamera() {
  const w = host.clientWidth || 1, h = host.clientHeight || 1;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function clearStage() {
  for (const l of stage.fixtureLights) l.intensity = 0;
  view.drawing?.dispose();
  view.drawing = null;
  if (view.built) {
    scene.remove(view.built.object);
    view.built.dispose?.();
    view.built = null;
  }
  renderItemUi(null);
  plate.visible = false;
  markGroup.clear();
}

async function show(item) {
  const token = ++view.token;
  const changingItem = view.item?.id !== item.id;
  view.item = item;
  if (changingItem && item.palette?.kind === 'weapon') {
    const saved = view.weaponMetals[item.id] ?? {};
    options.bladeMetal = saved.bladeMetal ?? item.palette.bladeMetal ?? 'steel';
    options.hiltMetal = saved.hiltMetal ?? item.palette.hiltMetal ?? 'steel';
  } else if (changingItem && item.palette?.kind === 'morningstar') {
    const saved = view.weaponMetals[item.id] ?? {};
    options.metal = saved.metal ?? item.palette.metal ?? 'steel';
  }
  // Another item starts in its own colors.
  if (view.colorsFor !== item.id) { view.colors = {}; view.draft = {}; view.colorsFor = item.id; }
  $('busy').style.display = 'grid';
  $('err').textContent = '';
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  if (token !== view.token) return;
  clearStage();
  resetDress();
  $('title').replaceChildren(el('b', {}, item.name), el('br'), el('span', {}, `${item.category} · ${item.source}`), ...(item.credit ? [el('br'), el('span', {}, item.credit)] : []));
  history.replaceState(null, '', `#${encodeURIComponent(item.id)}`);
  // The options are shared from one item to the next (a chair's kind "windsor" is not a table's): any value this item
  // does not offer goes back to its default before it is built, not only when its menu is drawn.
  for (const [name, values] of Object.entries(item.options ?? {})) {
    if (!values.includes(options[name])) options[name] = values.default ?? values[0];
  }
  try {
    // (`setSky` lets an item hang its own sky round the stage while it shows, or the viewer's backdrop again with null.)
    const setSky = (canvas) => { if (token === view.token) stage.setSky(canvas ?? solid($('bg').value)); };
    const built = await item.build({ ...options, colors: view.colors, lights: stage.fixtureLights, stage, setSky });
    if (token !== view.token) { built.dispose?.(); return; }
    view.built = built;
    scene.add(built.object);
    renderItemUi(built.ui ?? [], built.motionUi);
    // What an item can switch on and off (the glass globe's mist).
    $('togglegroup').style.display = built.mist ? '' : 'none';
    if (built.mist) $('mistbox').checked = built.mist.get();
    if (built.dark) {
      // A light wants a dark room to show in; the Lighting panel can bring it back.
      key.intensity = rest.key * 0.06;
      hemi.intensity = rest.hemi * 0.15;
      if (fill) fill.intensity = 0;
      syncLights();
    }
    // An avatar is shown in its own world: its sky behind it and what it reflects round it, not the studio's.
    if (built.sky) stage.setSky(built.sky);
    if (built.environment) scene.environment = built.environment;
    if (item.kind === 'sky') { stage.setSky(built.canvas); stage.setRoom(built.canvas); }
    if (item.kind === 'room') stage.setRoom(built.canvas);
    // Drawn as the art style has it, if that is one of the drawings.
    await drawArt();
    if (token !== view.token) return;
    view.clock = 0;
    view.clipStart = 0;
    animGroup(built);
    if (built.clipViews) poseNow();
    const b = built.frame ? { min: built.frame.center.map((c) => c - built.frame.radius), max: built.frame.center.map((c) => c + built.frame.radius), size: [2, 2, 2].map((v) => v * built.frame.radius) } : boundsOf(built.object);
    floor.visible = !built.noFloor && $('gridbtn').classList.contains('on');
    if (built.footprint) {
      plate.scale.set(built.footprint[0], 1, built.footprint[1]);
      plate.position.set(0, 0.01, 0);
      plate.visible = true;
    }
    stats(item, built, b);
    colorGroup(item);
    frameItem(b);
    if (built.beat && !built.clipViews) poseNow();
  } catch (err) {
    console.error(err);
    view.built = null;
    setMotionAvailable(false);
    $('err').textContent = `Could not build it:\n${err.message}`;
    $('stats').replaceChildren();
  } finally {
    if (token === view.token) $('busy').style.display = 'none';
  }
  renderFlag();
  drawMarks();
  markSelected();
}


/** Whether `built` (of `item`) can be drawn in the shonen figures' drawings: a model with materials of its own to draw. */
function drawable(item, built) {
  if (item.kind !== 'object') return false;
  let any = false;
  built.object.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && [o.material].flat().some((m) => m?.isMeshStandardMaterial || m?.userData?.drawnColor)) any = true; });
  return any;
}

/**
 * Draws what is shown in the art style's drawing (src/drawings.js), the page hung round the stage, when the style is one
 * of the drawings; its own look and backdrop again when it is not. A shonen figure draws itself (`built.draw`).
 */
async function drawArt() {
  const built = view.built, style = $('art').value, mode = isDrawing(style) ? style : null, page = $('page').value;
  if (!built) return;
  if (built.draw) { built.draw(mode, page); return; }
  if (mode && !view.drawing && drawable(view.item, built)) view.drawing = createDrawing(GFX).draw(built.object);
  if (!view.drawing) return;
  view.drawing.setDrawing(mode, { pixelRatio: renderer.getPixelRatio?.() ?? 1 }).lift();
  const sky = mode ? await drawingSky(mode, page) : null;
  if (built !== view.built) return;
  stage.setSky(sky ?? built.sky ?? solid($('bg').value));
}

// ———————————————————————————————————————————————— what an item offers

let uiTimer = null;

const inspectorTabs = [...document.querySelectorAll('.inspector-tabs [role="tab"]')];

function showInspector(tab, { focus = false } = {}) {
  if (tab.hidden) return;
  for (const item of inspectorTabs) {
    const active = item === tab;
    item.setAttribute('aria-selected', String(active));
    item.tabIndex = active ? 0 : -1;
    $(item.getAttribute('aria-controls')).hidden = !active;
  }
  const scroll = $('inspectorscroll');
  scroll.scrollTop = 0;
  if (focus) tab.focus();
}

for (const tab of inspectorTabs) {
  tab.onclick = () => showInspector(tab);
  tab.onkeydown = (event) => {
    const available = inspectorTabs.filter((item) => !item.hidden);
    const index = available.indexOf(tab);
    const next = ({
      ArrowLeft: available[(index - 1 + available.length) % available.length],
      ArrowRight: available[(index + 1) % available.length],
      Home: available[0],
      End: available.at(-1),
    })[event.key];
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    showInspector(next, { focus: true });
  };
}

function setLibraryOpen(open) {
  $('library').classList.toggle('expanded', open);
  $('librarytoggle').setAttribute('aria-expanded', String(open));
}
$('librarytoggle').onclick = () => setLibraryOpen($('librarytoggle').getAttribute('aria-expanded') !== 'true');

/**
 * An item can hand over `ui`, a list of controls for itself: { type: 'buttons', items: [{ label, onClick }] },
 * { type: 'range', label, min, max, step, get, set }, { type: 'select', label, options, get, set },
 * { type: 'color' | 'text', label, get, set }, { type: 'check', label, get, set }, { type: 'textarea', label, apply, onApply }
 * { type: 'heading', label } and { type: 'section', label, items, open, when }, which folds away (and is there only while `when()`
 * holds, if it has one). A select's `clip` is the clip that shows what it chooses. An item's `motionUi` is the same, for the Motion
 * tab: what it holds and how it moves. Those with a `get` follow the item while it moves on its own; `disabled` grays a
 * control out (its `title` saying why).
 */
function renderItemUi(specs, motionSpecs = []) {
  clearInterval(uiTimer);
  const rows = $('itemuirows');
  rows.replaceChildren();
  $('motionuirows').replaceChildren();
  $('itemui').hidden = specs === null;
  if (!specs) return;
  $('modelsettings').open = !specs.length;
  const syncs = [];
  let fieldCount = 0;
  function renderControls(specs, rows) {
    for (const sp of specs) {
      if (sp.type === 'editor') {
        sp.mount(rows, { el, focus(close, height) {
          if (close && view.clip !== 'idle') {
            $('clip').value = 'idle';
            $('clip').dispatchEvent(new Event('change'));
            poseNow();
          }
          const center = new GFX.Vector3(0, height * (close ? 0.936 : 0.51), 0);
          frame(close ? 0.08 : 0.38, 0.05, { center, radius: height * (close ? 0.125 : 0.62) });
        } });
      } else if (sp.type === 'section') {
        if (!sp.items.length) continue;
        const body = el('div', { className: 'disclosure-body control-list' });
        renderControls(sp.items, body);
        const box = el('details', { className: 'disclosure', open: sp.open ?? false }, el('summary', {}, sp.label), body);
        rows.append(box);
        if (sp.when) syncs.push(() => { box.hidden = !sp.when(); });
      } else if (sp.type === 'heading') {
        rows.append(el('h3', { className: 'heading' }, sp.label));
      } else if (sp.type === 'readout') {
        const out = el('output', {});
        rows.append(el('div', { className: 'field' }, el('label', {}, sp.label), out));
        syncs.push(() => { const v = sp.get(); if (v !== out.value) out.value = v; });
      } else if (sp.type === 'buttons') {
        rows.append(el('div', { className: 'line' }, ...sp.items.map((b) => el('button', { title: b.title ?? '', onclick: () => b.onClick() }, b.label))));
      } else if (sp.type === 'textarea') {
        const area = el('textarea', { placeholder: sp.placeholder ?? '' });
        area.id = `item-field-${++fieldCount}`;
        const status = el('div', { style: 'color:var(--dim)' });
        area.value = sp.value ?? '';
        rows.append(el('div', { className: 'group' }, el('label', { htmlFor: area.id }, sp.label), area, el('div', { className: 'line' }, el('button', { onclick: () => { status.textContent = sp.onApply(area.value) ?? ''; } }, sp.apply ?? 'Apply')), status));
      } else {
        let input;
        const readout = el('span', { style: 'min-width:34px;text-align:right;color:var(--dim)' });
        if (sp.type === 'range') {
          input = el('input', { type: 'range', min: sp.min, max: sp.max, step: sp.step });
          input.oninput = () => { sp.set(Number(input.value)); readout.textContent = Number(input.value).toFixed(2); };
          syncs.push(() => { if (document.activeElement !== input || !sp.get) { if (sp.get) { input.value = sp.get(); readout.textContent = Number(input.value).toFixed(2); } } });
        } else if (sp.type === 'select') {
          input = el('select', {}, ...sp.options.map((o) => (Array.isArray(o) ? el('option', { value: o[0] }, o[1]) : el('option', { value: o }, o))));
          input.onchange = () => {
            sp.set(input.value);
            if (sp.clip) selectPreviewClip(sp.clip);
          };
          syncs.push(() => { if (document.activeElement !== input && sp.get) input.value = sp.get(); });
        } else if (sp.type === 'color') {
          input = el('input', { type: 'color', style: 'padding:0;width:34px;height:22px' });
          input.onchange = () => sp.set(input.value);
          syncs.push(() => { if (document.activeElement !== input && sp.get) input.value = sp.get(); });
        } else if (sp.type === 'text') {
          input = el('input', { type: 'text' });
          input.onchange = () => sp.set(input.value);
          syncs.push(() => { if (document.activeElement !== input && sp.get) input.value = sp.get(); });
        } else if (sp.type === 'check') {
          input = el('input', { type: 'checkbox' });
          input.onchange = () => sp.set(input.checked);
          syncs.push(() => { if (sp.get) input.checked = !!sp.get(); });
        }
        if (!input) continue;
        input.id = `item-field-${++fieldCount}`;
        if (sp.disabled) Object.assign(input, { disabled: true, title: sp.title ?? '' });
        const control = sp.type === 'range' ? el('div', { className: 'slider-control' }, input, readout) : input;
        rows.append(el('div', { className: 'field', title: sp.title ?? '', style: sp.disabled ? 'opacity:0.5' : '' }, el('label', { htmlFor: input.id }, sp.label), control));
      }
    }
  }
  renderControls(specs, rows);
  renderControls(motionSpecs, $('motionuirows'));
  const sync = () => {
    for (const f of syncs) f();
    for (const cell of $('stats').querySelectorAll('[data-stat]')) {
      const value = String(view.built?.info?.[cell.dataset.stat] ?? "");
      if (cell.textContent !== value) cell.textContent = value;
    }
  };
  sync();
  uiTimer = setInterval(sync, 200);
}

/**
 * The shown model as it first came: its option menus back to their defaults, its colors and saved metals
 * forgotten, and it built afresh, so whatever its own controls changed (a person's shape, outfit, weapon, face)
 * is as it was made too. The camera, light and animation are left as they are.
 */
function resetItem() {
  const item = view.item;
  if (!item) return;
  for (const [name, values] of Object.entries(item.options ?? {})) options[name] = values.default ?? values[0];
  delete view.weaponMetals[item.id];
  if (item.palette?.kind === 'weapon') {
    options.bladeMetal = item.palette.bladeMetal ?? 'steel';
    options.hiltMetal = item.palette.hiltMetal ?? 'steel';
  } else if (item.palette?.kind === 'morningstar') options.metal = item.palette.metal ?? 'steel';
  view.colors = {}; view.draft = {};
  show(item);
}
$('itemreset').onclick = resetItem;

/** The stage back to its plain light, sky and room, before an item dresses it. */
function resetDress() {
  hemi.color.set(rest.sky);
  hemi.groundColor.set(rest.ground);
  key.color.set(rest.keyColor);
  key.intensity = rest.key;
  hemi.intensity = rest.hemi;
  stage.keyFrom.copy(rest.keyFrom);
  if (fill) { fill.visible = true; fill.intensity = rest.fill; }
  stage.setSky(solid($('bg').value));
  stage.setRoom(paintRoom());
  if (stage.lantern) stage.lantern.visible = false;
  stage.film.set(null);
  syncLights();
}

/** The lighting controls, set to what the stage is lit by now. */
function syncLights() {
  $('keyi').value = key.intensity;
  $('keyc').value = `#${key.color.getHexString()}`;
  $('ambi').value = hemi.intensity;
  $('filli').value = fill?.visible ? fill.intensity : 0;
  const d = stage.keyFrom;
  $('keyaz').value = Math.round((Math.atan2(d.x, d.z) * 180) / Math.PI);
  $('keyel').value = Math.round((Math.asin(d.y / d.length()) * 180) / Math.PI);
  $('shadows').checked = key.castShadow;
}

/** The stage lit as the controls say. */
function applyLights() {
  key.intensity = Number($('keyi').value);
  key.color.set($('keyc').value);
  hemi.intensity = Number($('ambi').value);
  if (fill) { fill.visible = true; fill.intensity = Number($('filli').value); }
  const az = (Number($('keyaz').value) * Math.PI) / 180, el_ = (Number($('keyel').value) * Math.PI) / 180;
  stage.keyFrom.set(Math.sin(az) * Math.cos(el_), Math.sin(el_), Math.cos(az) * Math.cos(el_));
  key.castShadow = $('shadows').checked;
}

function stats(item, built, b) {
  const rows = { ...built.info };
  delete rows.warn;
  rows.Size = `${b.size.map((v) => v.toFixed(built.closest ? 3 : 2)).join(' × ')} tiles`;
  const dl = $('stats');
  dl.replaceChildren();
  for (const [k, v] of Object.entries(rows)) dl.append(el('dt', {}, k), el('dd', { className: String(v).includes('OVER') ? 'warn' : '' }, String(v)));
  // Live creator values, including outfit and standing height.
  for (const [i, key] of Object.keys(rows).entries()) {
    if (!Object.getOwnPropertyDescriptor(built.info ?? {}, key)?.get) continue;
    const cell = dl.children[2 * i + 1];
    cell.dataset.stat = key;
  }
  if (built.info.warn) dl.append(el('dt', { className: 'warn' }, '⚠'), el('dd', { className: 'warn' }, built.info.warn));
}

function setMotionAvailable(available) {
  const tab = $('tab-motion');
  tab.hidden = !available;
  $('animgroup').hidden = !available;
  if (!available && tab.getAttribute('aria-selected') === 'true') showInspector($('tab-model'));
}

const clipLabel = (clip) => clip ? clip[0].toUpperCase() + clip.slice(1).replaceAll('-', ' ') : '';

function selectPreviewClip(value) {
  if (!view.built?.clips?.includes(value)) return;
  $('clip').value = view.clip = value;
  view.clipStart = view.clock;
  $('capsecs').value = loopSeconds(value).toFixed(1);
  poseNow();
  if (view.built.clipViews) {
    const b = boundsOf(view.built.object);
    frameItem(b);
    stats(view.item, view.built, b);
  }
}

function animGroup(built) {
  setMotionAvailable(Boolean(built.pose));
  const clip = $('clip');
  clip.hidden = !built.clips?.length;
  if (built.clips) {
    clip.replaceChildren(...built.clips.map((c) => el('option', { value: c }, clipLabel(c))));
    clip.value = view.clip = built.clips.includes(view.clip) ? view.clip : built.clips[0];
    $('capsecs').value = loopSeconds(view.clip).toFixed(1);
  }
  // Extra per-item options (a building's level, variant, how far built).
  $('detailrow').hidden = !built.pose && !view.item.build.length;
  $('itemoptions').replaceChildren();
  for (const [name, values] of Object.entries(view.item.options ?? {})) {
    const select = el('select', { id: `model-option-${name}` }, ...values.map((v) => el('option', { value: v }, String(v))));
    // Named choices (a metal) are kept as names; numbers (a building's level) as numbers.
    const numeric = values.every((v) => typeof v === 'number');
    if (!values.includes(options[name])) options[name] = values.default ?? values[0];
    select.value = options[name];
    select.onchange = () => { options[name] = numeric ? Number(select.value) : select.value; show(view.item); };
    const label = ({ bladeMetal: 'Blade metal', hiltMetal: 'Hilt metal', guard: 'Tsuba', hamon: 'Temper line' })[name] ?? clipLabel(name.replace(/([A-Z])/g, ' $1'));
    $('itemoptions').append(el('div', { className: 'field' }, el('label', { htmlFor: select.id }, label), select));
  }
}

// ———————————————————————————————————————————————— colors

/** What an item's colors are to be: what has been chosen (not yet applied: `view.draft`), or what they come in. */
function colorRows(item) {
  const pal = item.palette, c = view.draft;
  if (pal.kind === 'granite-weapon') return [['Leather grip', pal.grip, c.gripColor, (v) => { c.gripColor = v; }, () => { delete c.gripColor; }]];
  if (pal.kind === 'weapon') {
    if (pal.metalGrip) return [];
    const rows = [
      ['Leather grip', pal.grip, c.gripColor, (v) => { c.gripColor = v; }, () => { delete c.gripColor; }],
    ];
    if (pal.thread) rows.push([
      'Grip thread', pal.thread, c.threadColor,
      (v) => { c.threadColor = v; }, () => { delete c.threadColor; },
    ]);
    return rows;
  }
  if (pal.kind === 'staff') {
    return [
      ['Leather wrap', pal.grip, c.gripColor, (v) => { c.gripColor = v; }, () => { delete c.gripColor; }],
      ['Wrap thread', pal.thread, c.threadColor, (v) => { c.threadColor = v; }, () => { delete c.threadColor; }],
    ];
  }
  if (pal.kind === 'bat') {
    return [
      ['Stain (bare wood if unset)', pal.stain, c.stain, (v) => { c.stain = v; }, () => { delete c.stain; }],
      ['Grip tape', pal.grip, c.gripColor, (v) => { c.gripColor = v; }, () => { delete c.gripColor; }],
      ['Finishing tape', pal.thread, c.threadColor, (v) => { c.threadColor = v; }, () => { delete c.threadColor; }],
    ];
  }
  if (pal.kind === 'baseball') {
    return [
      ['Leather', pal.leather, c.leather, (v) => { c.leather = v; }, () => { delete c.leather; }],
      ['Second cover (same leather if unset)', pal.cover2, c.cover2, (v) => { c.cover2 = v; }, () => { delete c.cover2; }],
      ['Stitches', pal.stitches, c.stitches, (v) => { c.stitches = v; }, () => { delete c.stitches; }],
      ['Second thread (split / alternate)', pal.stitches2, c.stitches2, (v) => { c.stitches2 = v; }, () => { delete c.stitches2; }],
      ['Stamp ink', pal.ink, c.ink, (v) => { c.ink = v; }, () => { delete c.ink; }],
    ];
  }
  if (pal.kind === 'football') {
    return [
      ['Leather', pal.leather, c.leather, (v) => { c.leather = v; }, () => { delete c.leather; }],
      ['Second leather (every other panel)', pal.leather2, c.leather2, (v) => { c.leather2 = v; }, () => { delete c.leather2; }],
      ['Laces', pal.laces, c.laces, (v) => { c.laces = v; }, () => { delete c.laces; }],
      ['Stripes', pal.stripes, c.stripes, (v) => { c.stripes = v; }, () => { delete c.stripes; }],
      ['Stamp ink', pal.ink, c.ink, (v) => { c.ink = v; }, () => { delete c.ink; }],
    ];
  }
  if (pal.kind === 'katana') {
    return [
      ['Ito (grip cord)', pal.grip, c.gripColor, (v) => { c.gripColor = v; }, () => { delete c.gripColor; }],
      ['Ray skin', pal.thread, c.threadColor, (v) => { c.threadColor = v; }, () => { delete c.threadColor; }],
    ];
  }
  if (pal.kind === 'morningstar') {
    return [
      ['Leather grip', pal.grip, c.gripColor, (v) => { c.gripColor = v; }, () => { delete c.gripColor; }],
    ];
  }
  if (pal.kind === 'bowling-ball') {
    return [
      ['Base resin', pal.base, c.base, (v) => { c.base = v; }, () => { delete c.base; }],
      ['Swirl', pal.swirl, c.swirl, (v) => { c.swirl = v; }, () => { delete c.swirl; }],
      ['Accent veins', pal.accent, c.accent, (v) => { c.accent = v; }, () => { delete c.accent; }],
      ['Finger holes', pal.holes, c.holes, (v) => { c.holes = v; }, () => { delete c.holes; }],
    ];
  }
  if (pal.kind === 'bouncy-ball') {
    return [
      ['Rubber', pal.base, c.base, (v) => { c.base = v; }, () => { delete c.base; }],
      ['Second color', pal.swirl, c.swirl, (v) => { c.swirl = v; }, () => { delete c.swirl; }],
      ['Third color', pal.accent, c.accent, (v) => { c.accent = v; }, () => { delete c.accent; }],
    ];
  }
  if (pal.kind === 'bowling-pin') {
    return [
      ['Base resin', pal.base, c.base, (v) => { c.base = v; }, () => { delete c.base; }],
      ['Marbling', pal.swirl, c.swirl, (v) => { c.swirl = v; }, () => { delete c.swirl; }],
      ['Pearlescent highlight', pal.accent, c.accent, (v) => { c.accent = v; }, () => { delete c.accent; }],
      ['Neck enamel', pal.stripe, c.stripe, (v) => { c.stripe = v; }, () => { delete c.stripe; }],
    ];
  }
  // Dice.
  const rows = [
    ['Resin', pal.color, c.color, (v) => { c.color = v; }, () => { delete c.color; }],
    ['Numbers / dots', pal.markingColor, c.markingColor, (v) => { c.markingColor = v; }, () => { delete c.markingColor; }],
  ];
  if (pal.highlightColor) {
    rows.push(['D20 highlight', pal.highlightColor, c.highlightColor,
      (v) => { c.highlightColor = v; }, () => { delete c.highlightColor; }]);
  }
  return rows;
}

/** A coordinated, high-contrast resin palette for the standalone bowling pin. */
function randomBowlingPinPalette(random = Math.random) {
  const hue = random() * 360;
  const hex = (h, saturation, lightness) => {
    const s = saturation / 100, l = lightness / 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const channel = (n) => {
      const value = l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
      return Math.round(255 * value).toString(16).padStart(2, '0');
    };
    return `#${channel(0)}${channel(8)}${channel(4)}`;
  };
  return {
    base: hex(hue, 48, 36),
    swirl: hex((hue + 24 + random() * 34) % 360, 54, 58),
    accent: hex((hue + 8 + random() * 58) % 360, 28, 86),
    stripe: hex((hue + 150 + random() * 60) % 360, 78, 43),
  };
}

/** Whether what is chosen in the pickers is not what is on show. */
const colorDirty = () => JSON.stringify(view.draft) !== JSON.stringify(view.colors);

/** The color pickers for the item on show, if it has any. Choosing changes nothing on show until Apply. */
function colorGroup(item) {
  const group = $('colorgroup');
  group.style.display = item.palette ? '' : 'none';
  const weaponRows = $('weaponmetalrows');
  weaponRows.style.display = 'none';
  weaponRows.replaceChildren();
  if (!item.palette) return;
  const isDice = item.palette.kind === 'dice';
  const isBowlingBall = item.palette.kind === 'bowling-ball';
  const isBowlingPin = item.palette.kind === 'bowling-pin';
  const isBouncyBall = item.palette.kind === 'bouncy-ball';
  const isWeapon = item.palette.kind === 'weapon';
  const isGraniteWeapon = item.palette.kind === 'granite-weapon';
  const isMorningstar = item.palette.kind === 'morningstar';
  const isStaff = item.palette.kind === 'staff';
  const isBat = item.palette.kind === 'bat';
  const isBaseball = item.palette.kind === 'baseball';
  const isFootball = item.palette.kind === 'football';
  $('colordiverse').style.display = isBowlingBall || isBowlingPin || isBouncyBall ? '' : 'none';
  if (isWeapon || isMorningstar) {
    const metalOptions = isMorningstar ? [['metal', 'Head / haft metal']] : [['bladeMetal', 'Blade metal'], ['hiltMetal', 'Hilt metal']];
    for (const [key, label] of metalOptions) {
      options[key] ??= item.palette[key] ?? 'steel';
      const select = el('select', { className: 'weapon-metal-select' },
        ...METAL_CHOICES.map((metal) => el('option', { value: metal }, metal)));
      select.value = options[key];
      select.onchange = () => {
        options[key] = select.value;
        view.weaponMetals[item.id] = { ...view.weaponMetals[item.id], [key]: select.value };
        show(view.item);
      };
      const row = el('div', { className: 'line' }, el('label', {}, label), select);
      row.style.justifyContent = 'space-between';
      row.style.width = '100%';
      weaponRows.append(row);
    }
    weaponRows.style.display = 'grid';
  }
  $('colordiverse').textContent = isBowlingPin ? 'Random pin color' : isBowlingBall || isBouncyBall ? 'Randomize colors' : 'Randomize';
  $('colordiverse').title = isBowlingPin
    ? 'Generate a coordinated random resin and enamel palette for this pin'
    : isBouncyBall ? 'Pick random colors for this ball' : 'Pick a coordinated random bowling-ball palette';
  $('bowlingdesignrow').style.display = isBowlingBall || isBowlingPin || isBouncyBall ? '' : 'none';
  if (isBowlingBall || isBowlingPin || isBouncyBall) {
    const choices = isBowlingPin
      ? [['classic', 'Classic resin'], ['pearl', 'Pearlescent resin'], ['swirl', 'Ribbon swirl']]
      : isBouncyBall
        ? [['solid', 'Solid rubber'], ['swirl', 'Swirl'], ['marble', 'Rubber marble'], ['tiedye', 'Tie-dye spiral'], ['stripe', 'Band'], ['confetti', 'Superball flecks'], ['beach', 'Beach ball']]
        : [['marble', 'Classic marble'], ['spiral', 'Spiral ribbons'], ['flame', 'Flame ribbons'], ['split', 'Two-tone split'], ['blotch', 'Blotchy marble'], ['solid', 'Solid']];
    $('bowlingdesign').replaceChildren(...choices.map(([value, label]) => el('option', { value }, label)));
    $('bowlingdesign').value = view.draft.design ?? view.colors.design ?? item.palette.design ?? (isBowlingPin ? 'classic' : isBouncyBall ? 'swirl' : 'marble');
    $('bowlingdesignrow').querySelector('span').textContent = isBowlingPin ? 'Resin finish' : 'Surface pattern';
  }
  if (isGraniteWeapon) {
    const select = el('select', { className: 'weapon-metal-select' }, ...item.palette.graniteChoices.map((name) => el('option', { value: name }, name[0].toUpperCase() + name.slice(1))));
    select.value = view.draft.graniteColor ?? view.colors.graniteColor ?? item.palette.granite;
    select.onchange = () => { view.draft.graniteColor = select.value; colorGroup(item); };
    const row = el('div', { className: 'line' }, el('label', {}, 'All stone parts'), select);
    row.style.justifyContent = 'space-between'; row.style.width = '100%';
    $('weaponmetalrows').append(row); $('weaponmetalrows').style.display = 'grid';
  }
  $('colorhint').textContent = isFootball
    ? 'Choose the leather, a second leather for every other panel (two-tone), the laces, the stripes and the stamp ink, then press Apply. The look, where the stripes go, how many laces and the dirt are in the options above.'
    : isBaseball
    ? 'Choose the leather of each cover, the two threads (the second shows with the split and alternate patterns) and the stamp ink, then press Apply. The look, the stitch count, the pattern, the seam and the dirt are in the options above.'
    : isBat
    ? 'Choose a stain for the wood (its grain shows through), the grip tape and its finishing wraps, then press Apply. Wood, finish and wear are in the options above.'
    : isStaff
    ? (item.palette.metal
      ? 'Choose the color of the leather wrap on the grip and of its crossed thread, then press Apply. The metal and topper are in the options above.'
      : 'Choose the color of the leather wrap on the grip and of its crossed thread, then press Apply. Wood, finish and topper are in the options above.')
    : isGraniteWeapon
    ? 'The blade, guard and fused handle are granite; choose its granite colorway and the leather wrap color.'
    : isWeapon
    ? (item.palette.thread
      ? 'Choose blade and hilt metals, then customize the leather and contrasting grip thread independently.'
      : 'Choose blade and hilt metals, then set the leather grip color here. Metal finishes update immediately; Apply commits the grip color.')
    : isMorningstar
      ? 'Choose the morningstar head and haft metal, then set the leather grip color. Metal finishes update immediately; Apply commits the grip color.'
    : isDice
    ? 'Change the resin, number / pip ink, and D20 accent of this standalone RPG prop. The character d20 remains a separate gameplay asset.'
    : isBouncyBall
      ? 'A rubber bouncy ball: choose a pattern and its three colors. Apply updates the ball. In a game, pair it with the physics\' RUBBER bounce.'
    : isBowlingBall
      ? 'Choose a surface design and change the base resin, swirl, accent veins, and recessed finger-hole color. Apply updates the ball.'
      : isBowlingPin
        ? 'Choose a resin finish and tune the base, marbling, pearlescent highlight, and red neck enamel. Apply updates the pin.'
        : 'Choose the colors, then press Apply.';
  $('colorrows').replaceChildren(...colorRows(item).map(([label, was, now, set, clear]) => {
    const input = el('input', { type: 'color', value: now ?? was });
    const undo = el('button', { title: 'Back to how they come', textContent: '×' });
    const row = el('div', { className: `swatchrow${now ? ' changed' : ''}` }, el('label', { title: label }, label), input, undo);
    input.onchange = () => { set(input.value); colorGroup(item); };
    undo.onclick = () => { clear(); colorGroup(item); };
    return row;
  }));
  const dirty = colorDirty();
  $('colorapply').disabled = !dirty;
  $('colorapply').classList.toggle('on', dirty);
  $('colorapply').textContent = dirty ? 'Apply changes' : 'Applied';
}

$('colorapply').onclick = () => { view.colors = structuredClone(view.draft); show(view.item); };
$('colordiverse').onclick = () => {
  if (view.item.palette?.kind === 'bowling-pin') {
    const design = view.draft.design ?? view.colors.design ?? view.item.palette.design ?? 'classic';
    view.draft = { ...view.draft, ...randomBowlingPinPalette(), design };
  } else if (view.item.palette?.kind === 'bouncy-ball') {
    const design = view.draft.design ?? view.colors.design ?? view.item.palette.design ?? 'swirl';
    const hue = Math.random() * 360, col = (h, s, l) => '#' + new GFX.Color().setHSL(((h % 360) + 360) % 360 / 360, s, l).getHexString();
    view.draft = { base: col(hue, 0.85, 0.52), swirl: col(hue + 60 + Math.random() * 60, 0.9, 0.58), accent: col(hue + 180 + Math.random() * 40, 0.8, 0.5), design };
  } else if (view.item.palette?.kind === 'bowling-ball') {
    const current = { ...view.item.palette, ...view.colors, ...view.draft };
    const design = current.design ?? 'marble';
    view.draft = { ...randomBowlingBallPalette(Math.random, current), design };
  }
  colorGroup(view.item);
};
$('colorreset').onclick = () => { view.draft = {}; colorGroup(view.item); };
$('bowlingdesign').onchange = () => {
  if (!['bowling-ball', 'bowling-pin', 'bouncy-ball'].includes(view.item?.palette?.kind)) return;
  view.draft.design = $('bowlingdesign').value;
  colorGroup(view.item);
};
$('colorcopy').onclick = async () => {
  let code;
  if (view.item.palette?.kind === 'dice') {
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { createDieProp } from 'madness-engine/props/dice';\n\n"
      + "const die = createDieProp(GFX, '" + view.item.dieType + "', "
      + JSON.stringify(view.colors, null, 2) + ");";
  } else if (view.item.palette?.kind === 'bouncy-ball') {
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { createBouncyBall } from 'madness-engine/props/bouncy-ball';\n"
      + "import { createBall, RUBBER } from 'madness-engine/physics';\n\n"
      + "const bouncyBall = createBouncyBall(GFX, { colors: "
      + JSON.stringify(view.colors, null, 2) + ", design: '" + (view.colors.design ?? 'swirl') + "' });\n"
      + "const body = createBall({ r: bouncyBall.radius, ...RUBBER });";
  } else if (view.item.palette?.kind === 'bowling-ball') {
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { createBowlingBall } from 'madness-engine/props/bowling-ball';\n\n"
      + "const bowlingBall = createBowlingBall(GFX, { colors: "
      + JSON.stringify(view.colors, null, 2) + ", design: '" + (view.colors.design ?? 'marble') + "' });";
  } else if (view.item.palette?.kind === 'morningstar') {
    const factory = view.item.factory;
    const variable = view.item.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { " + factory + " } from 'madness-engine/" + view.item.source + "';\n\n"
      + "const " + variable + " = " + factory + "(GFX, { metal: '"
      + (options.metal ?? 'steel') + "', gripColor: '"
      + (view.colors.gripColor ?? '#633b2c') + "' });";
  } else if (view.item.palette?.kind === 'staff') {
    const topper = options.topper ?? 'orb';
    const planet = GLASS_PLANET_NAMES.includes(topper);
    const wood = view.item.palette.metal
      ? "metal: '" + (options.metal ?? 'steel') + "'"
      : "species: '" + (options.species ?? 'walnut') + "', finish: '" + (options.finish ?? 'lacquered') + "'";
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + (planet ? "import { loadGlassPlanetMaps } from 'madness-engine/props/glass-planets';\n" : '')
      + "import { createStaff } from 'madness-engine/weapons';\n\n"
      + (planet ? "const planetMaps = { " + topper + ": await loadGlassPlanetMaps('" + topper + "') };\n" : '')
      + "const staff = createStaff(GFX, { " + wood + ", topper: '" + topper + "'" + (planet ? ', planetMaps' : '')
      + ", gripColor: '" + (view.colors.gripColor ?? view.item.palette.grip) + "', threadColor: '"
      + (view.colors.threadColor ?? view.item.palette.thread) + "' });";
  } else if (view.item.palette?.kind === 'football') {
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { createFootball } from 'madness-engine/props/football';\n\n"
      + "const ball = createFootball(GFX, { palette: '" + (options.look ?? 'pro') + "', laces: " + (options.laces ?? '8')
      + (options.stripes && options.stripes !== 'palette' ? ", stripes: '" + options.stripes + "'" : '')
      + ", colors: " + JSON.stringify(view.colors) + " });";
  } else if (view.item.palette?.kind === 'baseball') {
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { createBaseball } from 'madness-engine/props/baseball';\n\n"
      + "const ball = createBaseball(GFX, { palette: '" + (options.look ?? 'official') + "', stitches: " + (options.stitches ?? '108')
      + (options.pattern && options.pattern !== 'palette' ? ", pattern: '" + options.pattern + "'" : '')
      + (options.seam && options.seam !== 'palette' ? ", style: '" + options.seam + "'" : '')
      + ", colors: " + JSON.stringify(view.colors) + " });";
  } else if (view.item.palette?.kind === 'bat') {
    const wear = { new: 0, 'broken in': 0.45, worn: 1 }[options.wear] ?? 0;
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { createBaseballBat } from 'madness-engine/weapons';\n\n"
      + "const bat = createBaseballBat(GFX, { species: '" + (options.species ?? 'ash') + "', finish: '" + (options.finish ?? 'lacquered') + "'"
      + (view.colors.stain ? ", stain: '" + view.colors.stain + "'" : '')
      + ", gripColor: '" + (view.colors.gripColor ?? view.item.palette.grip) + "'"
      + (view.colors.threadColor ? ", threadColor: '" + view.colors.threadColor + "'" : '')
      + (wear ? ', wear: ' + wear : '') + ' });\n'
      + "man.hold(bat); // two-handed, by the tape: man.setStyle({ stance: 'batter', armed: 'R' })";
  } else if (view.item.palette?.kind === 'katana') {
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { createKatana } from 'madness-engine/weapons';\n\n"
      + "const katana = createKatana(GFX, { bladeMetal: '" + (options.bladeMetal ?? 'steel') + "', hiltMetal: '" + (options.hiltMetal ?? 'brass')
      + "', guardMetal: '" + (options.guard ?? 'blackened iron') + "', hamon: " + ((options.hamon ?? 'notare') === 'none' ? 'false' : "'" + (options.hamon ?? 'notare') + "'")
      + ", gripColor: '" + (view.colors.gripColor ?? view.item.palette.grip) + "'"
      + (view.colors.threadColor ? ", threadColor: '" + view.colors.threadColor + "'" : '') + ' });\n'
      + "man.hold(katana); // two-handed: man.setStyle({ stance: 'kendo', armed: 'R' }), then man.setStyle({ attack: 'men' })";
  } else if (view.item.palette?.kind === 'granite-weapon') {
    const factory = view.item.factory;
    const variable = view.item.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { " + factory + " } from 'madness-engine/" + view.item.source + "';\n\n"
      + "const " + variable + " = " + factory + "(GFX, { graniteColor: '"
      + (view.colors.graniteColor ?? view.item.palette.granite ?? 'gray')
      + "', gripColor: '" + (view.colors.gripColor ?? view.item.palette.grip ?? '#101010') + "' });";
  } else if (view.item.palette?.kind === 'weapon') {
    const factory = view.item.factory;
    const variable = view.item.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { " + factory + " } from 'madness-engine/" + view.item.source + "';\n\n"
      + "const " + variable + " = " + factory + "(GFX, { bladeMetal: '"
      + (options.bladeMetal ?? 'steel') + "', hiltMetal: '" + (options.hiltMetal ?? 'steel')
      + (view.item.palette.metalGrip ? "'" : "', gripColor: '" + (view.colors.gripColor ?? view.item.palette.grip ?? '#633b2c') + "'")
      + (view.item.palette.thread
        ? ", threadColor: '" + (view.colors.threadColor ?? view.item.palette.thread) + "'"
        : '') + " });";
  } else if (view.item.palette?.kind === 'bowling-pin') {
    code = "import * as GFX from 'madness-engine/gfx';\n"
      + "import { createBowlingPin } from 'madness-engine/props/bowling-pin';\n\n"
      + "const bowlingPin = createBowlingPin(GFX, { colors: "
      + JSON.stringify(view.colors, null, 2) + ", design: '" + (view.colors.design ?? 'classic') + "' });";
  }
  try { await navigator.clipboard.writeText(code); flash($('colorcopy'), 'Copied'); } catch { flash($('colorcopy'), 'Copy failed'); }
};

// ———————————————————————————————————————————————— marked areas

const markGroup = new GFX.Group();
const raycaster = new GFX.Raycaster();
let marking = false;
const MARK = '#ff3b30';

/** The red balls over what is wrong, drawn on top so they show from every side. */
function drawMarks() {
  markGroup.clear();
  const flag = flags[view.item?.id];
  if (!flag?.marks || !view.built) return;
  flag.marks.forEach((m, i) => {
    const ball = new GFX.Mesh(new GFX.SphereGeometry(m.radius, 24, 16), new GFX.MeshBasicMaterial({ color: MARK, transparent: true, opacity: 0.42, depthTest: false, depthWrite: false }));
    ball.position.fromArray(m.position);
    ball.renderOrder = 10 + i;
    markGroup.add(ball);
  });
  view.built.object.add(markGroup);
}

/** Where a mark is, in words: how high up it is, and which side. Models face +z, and their left is +x. */
function describe(position) {
  const b = view.bounds;
  if (!b) return '';
  const frac = (v, a) => (b.size[a] ? (v - b.min[a]) / b.size[a] : 0.5);
  const h = Math.round(frac(position[1], 1) * 100);
  const x = frac(position[0], 0), z = frac(position[2], 2);
  const side = x > 0.62 ? 'left side' : x < 0.38 ? 'right side' : 'middle';
  const depth = z > 0.62 ? 'front' : z < 0.38 ? 'back' : 'center';
  return `${h}% up, ${side}, ${depth}`;
}

function renderMarks() {
  const flag = flags[view.item?.id];
  const box = $('marks');
  box.replaceChildren();
  (flag?.marks ?? []).forEach((m, i) => {
    const input = el('input', { value: m.label ?? '', placeholder: 'what is wrong here?' });
    input.oninput = () => { m.label = input.value; saveFlags(); };
    const remove = el('button', { title: 'Remove', onclick: () => { flag.marks.splice(i, 1); saveFlags(); drawMarks(); renderMarks(); } }, '✕');
    box.append(el('div', { className: 'line' }, el('b', { style: `color:${MARK}` }, String(i + 1)), input, remove));
  });
  $('markhint').textContent = marking ? 'Click the model to mark a spot. Marks stay where they were put.' : 'Turn on Mark areas (M), then click the model.';
}

function setMarking(on) {
  marking = on;
  $('markbtn').classList.toggle('on', on);
  $('markbtn').setAttribute('aria-pressed', String(on));
  if (on) showInspector($('tab-review'));
  renderer.domElement.style.cursor = on ? 'crosshair' : '';
  // A moving model would slide out from under its marks.
  if (on && view.built?.pose && !view.paused) $('pause').click();
  renderMarks();
}

/** A click (not a drag) on the model drops a mark at the point it hit. */
function addMark(event) {
  if (!marking || !view.built || !view.item) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const at = new GFX.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  camera.updateMatrixWorld();
  raycaster.setFromCamera(at, camera);
  const hit = raycaster.intersectObject(view.built.object, true).find((h) => h.object.visible && h.object.parent !== markGroup);
  if (!hit) return;
  if (!flags[view.item.id]) toggleFlag();
  const flag = flags[view.item.id];
  const radius = Math.round(Number($('marksize').value) * Math.max(0.3, view.radius) * 1000) / 1000;
  const position = view.built.object.worldToLocal(hit.point.clone()).toArray().map((v) => Math.round(v * 1000) / 1000);
  (flag.marks ??= []).push({ position, radius, where: describe(position), label: '', pose: view.built.pose ? { clip: view.clip, t: Math.round((view.clock - view.clipStart) * 100) / 100 } : undefined });
  flag.context = contextOf();
  saveFlags();
  drawMarks();
  renderMarks();
  applyFilter();
}

/** A click on an item that answers to one (a book: open it, turn its page) is handed the point it hit. */
function touchItem(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  const at = new GFX.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  camera.updateMatrixWorld();
  raycaster.setFromCamera(at, camera);
  const hit = raycaster.intersectObject(view.built.object, true).find((h) => h.object.visible);
  if (hit) view.built.click(hit);
}

let downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (downAt && e.button === 0 && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 4) {
    if (marking) addMark(e);
    else if (view.built?.click) touchItem(e);
  }
  downAt = null;
});

// ———————————————————————————————————————————————— the loop

/** How long the clips that repeat on their own take to come round, in seconds: what a GIF of one of them is, to loop cleanly. */
const LOOPS = { walk: 0.698 * 2, run: 0.419 * 4 };
const loopSeconds = (clip) => view.built?.loops?.[clip] ?? LOOPS[clip] ?? 1.6;

/** Poses the thing for the clock as it stands. */
function poseNow() {
  if (!view.built?.pose) return;
  const t = view.clock - view.clipStart;
  // The one-shot clips loop, so there is always something to see. (The rest go on: he walks, or sits down and stays there.)
  // A thing that says how long its clips take (a bouncy ball's bounce) loops each on its own length.
  const own = view.built.loops?.[view.clip];
  // (What a figure rides goes on under it: motorcycles.js.)
  view.built.object.userData.ride?.(view.clock);
  view.built.pose({ clip: view.clip, t: own ? t % own : ['idle', 'walk', 'run', 'slouch'].includes(view.clip) ? t : t % 1.6, time: view.clock, seed: 1, speed: 1, paused: view.paused });
}

const art = createArt(host);
/** Whether the model is being printed. (A sky or a room is the stage's own light, so it is always shown in that.) */
const printing = () => $('art').value !== 'studio' && !isDrawing($('art').value) && view.built !== null && view.item?.kind === 'object';
/** Draws it as the art style has it, and gives the canvas it is on. */
function render() {
  art.show(printing());
  if (!printing()) { stage.render(); return renderer.domElement; }
  camera.updateMatrixWorld();
  return art.print(view.built.object, { camera, target: controls.target, center: view.center, radius: view.radius, sun: stage.keyFrom, page: $('page').value, ink: $('ink').value, style: $('art').value, time: performance.now() / 1000 });
}

/** Moves the camera and lights as they follow what is looked at, and draws. */
function drawScene() {
  sizeCamera();
  controls.update();
  key.position.copy(controls.target).addScaledVector(stage.keyFrom, keyDistance);
  key.target.position.copy(controls.target);
  key.target.updateMatrixWorld();
  if (fill) {
    fill.position.copy(controls.target).add(rest.fillOffset);
    fill.target.position.copy(controls.target);
    fill.target.updateMatrixWorld();
  }
  // (A model in a drawing is drawn in it for the frame alone, its lines boiling and laid round it as it is posed, and has its
  // own materials again after: what the creator or a color changes between frames is its own.)
  framed();
}
/** Draws it, as render does, in the art style's drawing when it is in one. */
function framed() {
  return view.drawing?.drawing ? view.drawing.render(performance.now() / 1000, render) : render();
}

// Keep fast wings from strobing or freezing when the preview or GIF samples
// the same point on successive beats. The engine still runs in real time.
function previewStep(dt, speed = view.speed) {
  const beat = view.clip === 'flying' && view.built.beat;
  return (beat ? Math.min(dt, 0.2 / beat) : dt) * speed;
}

let last = null, capturing = false;
renderer.setAnimationLoop((now) => {
  const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
  last = now;
  // (A capture sets the clock and the camera itself, a frame at a time.)
  if (capturing) return;
  if (view.built?.pose && !view.paused) {
    view.clock += previewStep(dt);
    poseNow();
  }
  drawScene();
});

// ———————————————————————————————————————————————— the list

const catalog = await (async () => {
  $('busy').style.display = 'grid';
  const items = await loadCatalog((p) => { $('busy').textContent = `Reading the library… ${Math.round(p * 100)}%`; });
  $('busy').textContent = 'Baking…';
  return items;
})();
await loadServerFlags();

// Every category, and under it each of its shelves (when it has more than one), to pick from.
const categories = [...new Set(catalog.map((i) => i.category))];
const shelfOf = (i) => (i.group === i.category.toLowerCase() ? '' : i.group);
$('category').replaceChildren(
  el('option', { value: 'All' }, `All (${catalog.length})`),
  ...categories.flatMap((c) => {
    const items = catalog.filter((i) => i.category === c);
    const shelves = [...new Set(items.map(shelfOf))].filter(Boolean);
    return [
      el('option', { value: c }, `${c} (${items.length})`),
      ...(shelves.length > 1 ? shelves.map((g) => el('option', { value: `${c}\u203a${g}` }, `\u00a0\u00a0\u203a ${g} (${items.filter((i) => shelfOf(i) === g).length})`)) : []),
    ];
  }),
);

let filtered = [];
function applyFilter() {
  const q = $('search').value.trim().toLowerCase();
  const cat = $('category').value;
  const only = $('onlyflagged').checked;
  const [catName, shelfName] = cat.split('\u203a');
  filtered = catalog.filter((i) => (cat === 'All' || (i.category === catName && (shelfName === undefined || shelfOf(i) === shelfName))) && (!only || flags[i.id]) && (!q || `${i.name} ${i.source} ${i.group}`.toLowerCase().includes(q)));
  const list = $('list');
  list.replaceChildren();
  let group = null;
  for (const item of filtered) {
    const g = shelfOf(item) ? `${item.category} › ${item.group}` : item.category;
    if (g !== group) { group = g; list.append(el('h4', {}, g)); }
    const row = el('div', { className: 'row', title: item.source }, el('span', {}, item.name), el('span', { className: 'flagmark' }, flags[item.id] ? '⚑' : ''));
    row.dataset.id = item.id;
    row.onclick = () => { setLibraryOpen(false); show(item); };
    list.append(row);
  }
  $('count').textContent = `${filtered.length} shown · ${Object.keys(flags).length} flagged`;
  markSelected();
}

function markSelected() {
  document.querySelectorAll('#list .row').forEach((r) => r.classList.toggle('sel', r.dataset.id === view.item?.id));
  document.querySelector('#list .row.sel')?.scrollIntoView({ block: 'nearest' });
}

function step(by) {
  if (!filtered.length) return;
  const i = filtered.indexOf(view.item);
  show(filtered[(i + by + filtered.length) % filtered.length] ?? filtered[0]);
}

// ———————————————————————————————————————————————— flagging

function renderFlag() {
  const flag = flags[view.item?.id];
  $('flagbtn').classList.toggle('on', Boolean(flag));
  $('flagbtn').textContent = flag ? '⚑ Flagged — click to clear (F)' : '⚑ Flag for fixing (F)';
  $('flagform').style.display = flag ? '' : 'none';
  $('note').value = flag?.note ?? '';
  renderMarks();
  $('pin').textContent = flag?.angle ? `Pin this angle (now ${flag.angle.azimuth}°, ${flag.angle.elevation}°)` : 'Pin this angle';
  $('reasons').replaceChildren(...REASONS.map((r) => {
    const b = el('button', { className: flag?.reasons.includes(r) ? 'on' : '' }, r);
    b.onclick = () => {
      const f = flags[view.item.id];
      f.reasons = f.reasons.includes(r) ? f.reasons.filter((x) => x !== r) : [...f.reasons, r];
      saveFlags();
      renderFlag();
    };
    return b;
  }));
  const n = Object.keys(flags).length;
  $('flagsummary').textContent = n ? `${n} flagged${serverOk ? ' · saved to flags.json' : ' · saved in this browser'}` : serverOk ? 'None yet. Saved to flags.json.' : 'None yet. Saved in this browser.';
}

/** What the viewer was set to, so whoever fixes it can see what you saw. */
function contextOf() {
  const c = { detail: options.detail };
  if (view.built?.clips) c.clip = view.clip;
  if (view.item?.options) Object.assign(c, { level: options.level, variant: options.variant, construction: options.construction });
  return c;
}

/** Where the camera is round the thing: degrees round from the front (+z), and up. */
function angleOf() {
  const d = camera.position.clone().sub(controls.target);
  const round = (v) => Math.round(v * 10) / 10;
  return { azimuth: round((Math.atan2(d.x, d.z) * 180) / Math.PI), elevation: round((Math.atan2(d.y, Math.hypot(d.x, d.z)) * 180) / Math.PI) };
}

/** The flags as a file to hand to Claude: what to do, then each asset, where its code is and what is wrong. */
function exportFor() {
  const file = (source) => {
    const [path, name] = source.split('#');
    return { file: `src/${path}`, ...(name ? { export: name } : {}) };
  };
  return {
    for: 'Claude',
    repo: 'h1ddenpr0cess20/madness-engine',
    exportedAt: new Date().toISOString(),
    instructions: 'These assets were flagged in the asset viewer (examples/asset-viewer) as needing fixes. For each: open its source file, read the note, and fix what it describes. `angle` is where the camera was when it was flagged (degrees round from the front, which is +z, and up); `context` is what the viewer was set to. `marks` are spots on the model the person circled: `position` is in the model’s own space (tiles, y up, the front toward +z, its left toward +x), `radius` how big an area, `where` the same in words, `label` what is wrong there, and `pose` the clip and time it was posed at. Models are sculpted with the kit in src/models; keep each asset in its own file and keep to its vertex budget. Re-open it in the viewer afterwards to check.',
    count: Object.keys(flags).length,
    flagged: Object.entries(flags).map(([id, f]) => ({ id, name: f.name, category: f.category, ...file(f.source), reasons: f.reasons, note: f.note, context: f.context, angle: f.angle, ...(f.marks?.length ? { marks: f.marks } : {}) })),
  };
}

function toggleFlag() {
  const item = view.item;
  if (!item) return;
  if (flags[item.id]) delete flags[item.id];
  else flags[item.id] = { name: item.name, category: item.category, source: item.source, reasons: [], note: '', at: new Date().toISOString(), context: contextOf(), angle: angleOf() };
  saveFlags();
  renderFlag();
  drawMarks();
  applyFilter();
  if (flags[item.id] && !marking) {
    showInspector($('tab-review'));
    $('note').focus();
  }
}

// ———————————————————————————————————————————————— all angles

/** Shoots the thing from eight sides, and lays the pictures out. */
function contactSheet() {
  const sheet = $('sheet');
  if (!view.built) return;
  const was = { pos: camera.position.clone(), target: controls.target.clone() };
  const spin = controls.autoRotate;
  controls.autoRotate = false;
  const grid = el('div', { className: 'grid' });
  for (const [name, az, el_] of VIEWS) {
    frame(az, el_);
    controls.update();
    const src = framed();
    // Read the picture in the same task it was drawn in.
    const tile = el('canvas');
    tile.width = tile.height = 512;
    const g = tile.getContext('2d');
    const side = Math.min(src.width, src.height);
    g.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, 512, 512);
    const fig = el('figure', {}, tile, el('figcaption', {}, name));
    fig.onclick = () => { closeSheet(); frame(az, el_); };
    grid.append(fig);
  }
  camera.position.copy(was.pos);
  controls.target.copy(was.target);
  controls.autoRotate = spin;
  controls.update();
  sheet.replaceChildren(el('div', { className: 'line', style: 'margin-bottom:10px' }, el('b', {}, `${view.item.name} — all angles`), el('button', { onclick: closeSheet }, 'Close (Esc)')), grid);
  sheet.style.display = 'block';
}
const closeSheet = () => { $('sheet').style.display = 'none'; };

// ———————————————————————————————————————————————— capture

const fileStem = () => `${(view.item?.id ?? 'asset').replace(/[^\w.-]+/g, '-')}${view.built?.pose ? `-${view.clip}` : ''}`;
const save = (blob, name) => {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};

/** The picture on screen, as a canvas `width` wide (the canvas's own size if not said), read in the task it was drawn in. */
function grab(width = 0) {
  const src = framed();
  const w = width || src.width, h = Math.max(2, Math.round((w * src.height) / src.width));
  const c = el('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, w, h);
  return c;
}

/** Saves the view as it is as a PNG, at the size it is shown. */
async function screenshot() {
  if (!view.built || capturing) return null;
  const blob = await new Promise((r) => grab().toBlob(r, 'image/png'));
  save(blob, `${fileStem()}.png`);
  $('capstatus').textContent = 'Saved';
  setTimeout(() => { if ($('capstatus').textContent === 'Saved') $('capstatus').textContent = ''; }, 1500);
  return blob;
}

/**
 * Records an animated GIF, a frame at a time so that however slowly it is drawn it plays in step: of the animation
 * (the camera still, the clock run on over `seconds`) or of a full turn round it (the clock running on too, unless
 * paused). The camera, clock and controls are put back as they were.
 */
async function recordGif({ mode = $('capmode').value, width = Number($('capsize').value), fps = Number($('capfps').value), seconds = Number($('capsecs').value) } = {}) {
  if (!view.built || capturing) return null;
  const frames = Math.max(2, Math.min(300, Math.round(fps * seconds)));
  const was = { clock: view.clock, pos: camera.position.clone(), target: controls.target.clone(), spin: controls.autoRotate, damping: controls.enableDamping, enabled: controls.enabled };
  capturing = true;
  controls.autoRotate = false;
  controls.enableDamping = false;
  controls.enabled = false;
  $('gifbtn').disabled = $('shotbtn').disabled = true;
  try {
    const offset = was.pos.clone().sub(was.target);
    const step = previewStep(seconds / frames, mode === 'animation' ? view.speed : 1);
    let gif = null;
    for (let i = 0; i < frames; i++) {
      const u = i / frames;
      if (!view.paused || mode === 'animation') view.clock = was.clock + i * step;
      if (mode === 'turntable') {
        const a = u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        camera.position.set(was.target.x + offset.x * c + offset.z * s, was.pos.y, was.target.z - offset.x * s + offset.z * c);
      }
      poseNow();
      drawScene();
      const c = grab(width), px = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
      gif ??= new GifEncoder(c.width, c.height);
      gif.addFrame(px.data, 1000 / fps);
      $('capstatus').textContent = `Recording ${i + 1}/${frames}`;
      // Let the page breathe, so the status shows and the tab stays awake.
      await new Promise((r) => setTimeout(r, 0));
    }
    $('capstatus').textContent = 'Encoding…';
    await new Promise((r) => setTimeout(r, 20));
    const bytes = gif.finish();
    const blob = new Blob([bytes], { type: 'image/gif' });
    const name = `${fileStem()}${mode === 'turntable' ? '-turn' : ''}.gif`;
    const old = $('capsave').href;
    if (old?.startsWith('blob:')) URL.revokeObjectURL(old);
    const url = URL.createObjectURL(blob);
    $('capimg').src = url;
    $('capsave').href = url;
    $('capsave').download = name;
    $('capinfo').textContent = `${gif.width}×${gif.height}, ${frames} frames, ${(bytes.length / 1024).toFixed(0)} KB`;
    $('capresult').style.display = 'grid';
    save(blob, name);
    $('capstatus').textContent = 'Saved';
    return blob;
  } catch (err) {
    $('capstatus').textContent = `Failed: ${err.message}`;
    console.error(err);
    return null;
  } finally {
    view.clock = was.clock;
    camera.position.copy(was.pos);
    controls.target.copy(was.target);
    controls.autoRotate = was.spin;
    controls.enableDamping = was.damping;
    controls.enabled = was.enabled;
    capturing = false;
    $('gifbtn').disabled = $('shotbtn').disabled = false;
    poseNow();
  }
}

// ———————————————————————————————————————————————— 3D print

let solidifier = null, solidifying = false;
/**
 * Saves the model as it is shown (its pose, its options) as one closed solid to 3D print, `format` '3mf' or 'stl', made in a
 * worker so the page goes on. See docs/3d-printing.md.
 */
async function savePrintable(format = '3mf') {
  if (!view.built || solidifying) return null;
  const status = $('printstatus'), buttons = [$('print3mf'), $('printstl')];
  solidifying = true;
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = 'Making it into one solid…';
  try {
    poseNow();
    const { corners, cutouts, meshes, skipped } = gather(view.built.object);
    solidifier ??= new Worker(new URL('./print.worker.js', import.meta.url), { type: 'module' });
    const size = Math.min(250, Math.max(10, Number($('printsize').value) || 100)), name = fileStem();
    const id = Math.random();
    const answer = await new Promise((resolve) => {
      const heard = ({ data }) => { if (data.id === id) { solidifier.removeEventListener('message', heard); resolve(data); } };
      solidifier.addEventListener('message', heard);
      // (The leaves' cutout masks are copied, not handed over: they are kept for the next time.)
      const moved = [corners.buffer, ...(cutouts ? [cutouts.cut.buffer, cutouts.uvs.buffer] : [])];
      solidifier.postMessage({ id, corners, options: { size, base: $('printbase').value, detail: $('printdetail').value, smoothing: $('printsmooth').value, cutouts }, format, name, meshes, skipped }, moved);
    });
    if (answer.error) throw new Error(answer.error);
    const blob = new Blob([answer.bytes], { type: format === 'stl' ? 'model/stl' : 'model/3mf' });
    save(blob, `${name}.${format}`);
    const r = answer.report, [w, d, h] = r.size;
    status.textContent = `Saved ${name}.${format}: ${w.toFixed(0)} × ${d.toFixed(0)} × ${h.toFixed(0)} mm, ${r.triangles.toLocaleString()} triangles. ${r.notes.join(' ')}`;
    return blob;
  } catch (err) {
    console.error(err);
    status.textContent = `Could not make it printable: ${err.message}`;
    return null;
  } finally {
    solidifying = false;
    buttons.forEach((b) => { b.disabled = false; });
  }
}

// ———————————————————————————————————————————————— wiring

$('views').replaceChildren(...VIEWS.map(([name, az, elev], i) => el('button', { title: `${i + 1}`, onclick: () => frame(az, elev) }, name)));
$('search').oninput = applyFilter;
$('category').onchange = applyFilter;
$('onlyflagged').onchange = applyFilter;
$('flagbtn').onclick = toggleFlag;
$('markbtn').onclick = () => setMarking(!marking);
$('pin').onclick = () => { const f = flags[view.item?.id]; if (f) { f.angle = angleOf(); f.context = contextOf(); saveFlags(); renderFlag(); } };
$('note').oninput = () => { const f = flags[view.item?.id]; if (f) { f.note = $('note').value; saveFlags(); } };
$('mistbox').onchange = () => view.built?.mist?.set($('mistbox').checked);
$('turn').onclick = () => { controls.autoRotate = !controls.autoRotate; $('turn').classList.toggle('on', controls.autoRotate); };
$('sheetbtn').onclick = contactSheet;
$('shotbtn').onclick = screenshot;
$('gifbtn').onclick = () => recordGif();
$('print3mf').onclick = () => savePrintable('3mf');
$('printstl').onclick = () => savePrintable('stl');
$('gridbtn').onclick = () => { floor.visible = !floor.visible; $('gridbtn').classList.toggle('on', floor.visible); };
$('pause').onclick = () => {
  if (!view.built?.pose) return;
  view.paused = !view.paused;
  $('pause').classList.toggle('on', view.paused);
  $('pause').textContent = view.paused ? 'Play' : 'Pause';
};
$('speed').oninput = () => {
  view.speed = Number($('speed').value);
  $('speedvalue').value = `${view.speed}×`;
};
$('clip').onchange = () => selectPreviewClip($('clip').value);
$('detail').onchange = () => { options.detail = Number($('detail').value); show(view.item); };
for (const id of ['keyi', 'keyc', 'ambi', 'filli', 'keyaz', 'keyel', 'shadows']) $(id).oninput = applyLights;
$('lightreset').onclick = resetDress;
$('art').replaceChildren(...Object.entries(ART).map(([value, name]) => el('option', { value }, name)));
/** The pages and the ink of the style it is in now. (They are left as they are from one screen print, engraving or pencil drawing to another.) */
let pagesFor = null;
function layPages() {
  const art = $('art').value, family = familyOf(art); if (art === 'studio' || family === pagesFor) return;
  pagesFor = family; $('page').replaceChildren(...Object.entries(pagesOf(art)).map(([value, name]) => el('option', { value }, name))); $('ink').value = inkFor(art, $('page').value) ?? $('ink').value;
}
$('page').onchange = () => { if (pagesFor === 'engraved') $('ink').value = inkFor($('art').value, $('page').value); drawArt(); };
$('art').onchange = () => {
  layPages();
  const art = $('art').value;
  // (A drawing has a page only if it is manga's, and no second ink; cel is on the viewer's own backdrop.)
  $('pagerow').hidden = art === 'studio' || !Object.keys(pagesOf(art)).length;
  $('inkrow').hidden = art === 'studio' || isDrawing(art);
  $('bg').disabled = art !== 'studio' && art !== 'cel';
  drawArt();
};
$('bg').onchange = () => { if (view.item?.kind === 'object') stage.setSky(solid($('bg').value)); };

const flash = (button, text) => { const was = button.dataset.was ?? button.textContent; button.dataset.was = was; button.textContent = text; setTimeout(() => { button.textContent = was; }, 1500); };
$('copyflags').onclick = async () => {
  try { await navigator.clipboard.writeText(JSON.stringify(exportFor(), null, 2)); flash($('copyflags'), 'Copied'); } catch { flash($('copyflags'), 'Copy failed'); }
};
$('dlflags').onclick = () => {
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(exportFor(), null, 2)], { type: 'application/json' })), download: 'asset-flags-for-claude.json' });
  a.click();
  URL.revokeObjectURL(a.href);
};

addEventListener('keydown', (e) => {
  if (e.target.matches?.('input, textarea, select') && e.key !== 'Escape') return;
  if (e.key === ' ' && e.target.matches?.('button, summary, a')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (view.built?.key?.(e.key)) { e.preventDefault(); return; }
  const k = e.key.toLowerCase();
  if (k === 'escape') { closeSheet(); document.activeElement?.blur?.(); }
  else if (k === 'j' || k === 'arrowdown') { e.preventDefault(); step(1); }
  else if (k === 'k' || k === 'arrowup') { e.preventDefault(); step(-1); }
  else if (k === 'f') { e.preventDefault(); toggleFlag(); }
  else if (k === 't') $('turn').click();
  else if (k === 'm') setMarking(!marking);
  else if (k === 'r') resetItem();
  else if (k === 'c') contactSheet();
  else if (k === 'p') screenshot();
  else if (k === 'v') { showInspector($('tab-view')); recordGif(); }
  else if (k === 'g') $('gridbtn').click();
  else if (k === ' ') { e.preventDefault(); $('pause').click(); }
  else if (k === '/') { e.preventDefault(); setLibraryOpen(true); $('search').focus(); }
  else if (/^[1-8]$/.test(k)) frame(VIEWS[k - 1][1], VIEWS[k - 1][2]);
});

window.assetViewer = { catalog, show, options, renderer, scene, camera, controls, view, screenshot, recordGif, savePrintable, pose: poseNow, draw: drawScene };
applyFilter();
const start = catalog.find((i) => i.id === decodeURIComponent(location.hash.slice(1))) ?? filtered[0];
if (start) show(start);
