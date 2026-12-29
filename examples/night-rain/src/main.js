/**
 * Night Rain: one wet square after dark, to look at light in. Every part of the picture that makes a night look like one can be put out by itself in the
 * panel, to see what it does: the lit mist and the shadows in it, the water on the ground, what is reflected in it, the rain, the shutter's blur, the lens and
 * the grade. Drag to look round. (`?bare` leaves the panel out, `?at=4.5` holds one moment still, `?renderer=webgl` or `webgpu` picks the renderer.)
 */
import * as GFX from 'madness-engine/gfx';
import { createStage } from 'madness-engine/stage.js';
import { createRain, createSpray } from 'madness-engine/rain.js';
import { asphaltTexture } from 'madness-engine/textures/road.js';
import { paversTexture } from 'madness-engine/textures/ground.js';
import { tiled } from 'madness-engine/textures/painters.js';
import { paintSky } from 'madness-engine/textures/skies/overcast.js';

const asked = new URLSearchParams(location.search), held = asked.has('at') ? Number(asked.get('at')) : null;
document.body.classList.toggle('bare', asked.has('bare'));

const sky = paintSky(2048, { random: (() => { let n = 7; return () => (n = (n * 16807) % 2147483647) / 2147483647; })() });
const PICTURE = {
  tone: 'agx', exposure: 1.25, auto: 0.35, bloom: 0.07, spread: 7, contrast: 1.12, saturation: 1.12, vignette: 0.28, grain: 0.18,
  motion: 0.5, fringe: 0.15, sharpen: 0.35, shadows: '#7f97b8', highlights: '#ffe9cf', occlusion: { radius: 0.7, strength: 1.2 }, reflections: { distance: 40, strength: 1, thickness: 0.7 },
};
const stage = await createStage(document.querySelector('#game'), {
  sky, room: sky, label: 'night-rain', picture: { ...PICTURE }, pixelRatio: 1.5, lens: { distance: 10, fov: 42 },
  lights: { hemisphere: { sky: '#8494b4', ground: '#3a3230', intensity: 0.16 }, key: { color: '#9fb4dc', intensity: 0.14 }, fill: null },
});
const { scene, camera, renderer } = stage;
scene.environmentIntensity = 0.7;
const MIST = { lit: 0.9, falloff: 0.22, base: 0, reach: 45, forward: 0.6, patchy: 0.55, size: 5 };
scene.fog = Object.assign(new GFX.FogExp2('#12161f', 0.03), MIST);

// ------------------------------------------------------------ the ground, and what stands on it

const pave = (maps, w, d, tile) => ({ map: tiled(GFX, maps.map, w / tile, d / tile), bump: tiled(GFX, maps.bump, w / tile, d / tile) });
const add = (geometry, material, [x, y, z], { cast = true, turn = null, to = scene } = {}) => { const m = new GFX.Mesh(geometry, material); m.position.set(x, y, z); if (turn) m.rotation.set(...turn); m.castShadow = cast; m.receiveShadow = true; to.add(m); return m; };
const plate = (w, d) => { const g = new GFX.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); return g; };

const road = pave(asphaltTexture(GFX, { size: 1024, age: 0.6, cracks: 0.25 }), 200, 200, 2.6), stones = pave(paversTexture(GFX, { size: 1024 }), 60, 5, 1.6);
const ground = new GFX.MeshStandardMaterial({ name: 'road', map: road.map, bumpMap: road.bump, bumpScale: 1.4, roughness: 0.92, wetness: 0.85, puddles: 0.52, puddleSize: 2.6, rain: 0.7, reflects: true });
const walk = new GFX.MeshStandardMaterial({ name: 'pavers', map: stones.map, bumpMap: stones.bump, bumpScale: 1.6, roughness: 0.85, wetness: 0.8, puddles: 0.3, puddleSize: 1.7, rain: 0.7, reflects: true });
add(plate(200, 200), ground, [0, 0, 0], { cast: false });
add(new GFX.BoxGeometry(60, 0.14, 5), walk, [0, 0.07, -7.4]);

const concrete = new GFX.MeshStandardMaterial({ name: 'concrete', color: '#8d8983', roughness: 0.8, wetness: 0.35 });
for (let i = -4; i <= 4; i++) {
  add(new GFX.CylinderGeometry(0.3, 0.34, 4.6, 40), concrete, [i * 2.7, 2.44, -8.4]);
  add(new GFX.BoxGeometry(0.95, 0.2, 0.95), concrete, [i * 2.7, 0.24, -8.4]);
  add(new GFX.BoxGeometry(0.95, 0.2, 0.95), concrete, [i * 2.7, 4.8, -8.4]);
}
add(new GFX.BoxGeometry(25, 0.6, 1.5), concrete, [0, 5.2, -8.4]);
add(new GFX.BoxGeometry(40, 9, 0.4), new GFX.MeshStandardMaterial({ name: 'wall', color: '#4b4a4d', roughness: 0.75, wetness: 0.4 }), [0, 4.5, -13]);

// What light falls on: from a mirror to chalk, lacquer and brushed metal.
const BALLS = [['#f4f4f4', 0.04, 1, 0], ['#d9a441', 0.28, 1, 0], ['#8a1420', 0.45, 0, 1], ['#d8d2c4', 0.95, 0, 0], ['#12141a', 0.18, 0, 1]];
BALLS.forEach(([color, roughness, metalness, clearcoat], i) => add(new GFX.SphereGeometry(0.55, 64, 40), new GFX.MeshPhysicalMaterial({ name: `ball ${i}`, color, roughness, metalness, clearcoat, clearcoatRoughness: 0.05, reflects: roughness < 0.3 }), [(i - 2) * 1.75 - 0.6, 0.55, -2.4 + (i % 2) * 1.1]));

// ------------------------------------------------------------ the lamps

const lit = (color, much) => new GFX.MeshBasicMaterial({ name: 'lit', color: new GFX.Color(color).multiplyScalar(much) });
const steel = new GFX.MeshStandardMaterial({ name: 'steel', color: '#23262b', roughness: 0.45, metalness: 0.7 });
const spots = [];
const spot = (color, power, [x, y, z], [tx, ty, tz], angle, { distance = 26, penumbra = 0.5 } = {}) => {
  const l = new GFX.SpotLight(color, power, distance, angle, penumbra, 2);
  l.position.set(x, y, z); l.target.position.set(tx, ty, tz); l.castShadow = true; scene.add(l, l.target); spots.push(l); return l;
};
for (const [x, z] of [[-6.6, 1.6], [6.4, -4.6]]) {
  add(new GFX.CylinderGeometry(0.05, 0.08, 5.4, 20), steel, [x, 2.7, z]);
  add(new GFX.CylinderGeometry(0.05, 0.05, 1.3, 16), steel, [x + (x < 0 ? 0.6 : -0.6), 5.4, z], { turn: [0, 0, Math.PI / 2] });
  add(new GFX.CylinderGeometry(0.16, 0.24, 0.16, 32), steel, [x + (x < 0 ? 1.2 : -1.2), 5.4, z]);
  const hx = x + (x < 0 ? 1.2 : -1.2);
  add(new GFX.SphereGeometry(0.15, 32, 16), lit('#ffb766', 26), [hx, 5.3, z], { cast: false });
  spot('#ffb060', 150, [hx, 5.2, z], [hx, 0, z], 1.05, { penumbra: 0.6, distance: 20 });
}
// One behind the columns, that swings: its light comes between them in shafts.
const beacon = spot('#a9c8ff', 260, [1.35, 3.6, -12.4], [0, 0.4, 0], 0.78, { penumbra: 0.4, distance: 34 });

const tube = (color, w, at, much = 9) => {
  const m = add(new GFX.CylinderGeometry(0.045, 0.045, w, 20), lit(color, much), at, { cast: false, turn: [0, 0, Math.PI / 2] });
  const l = new GFX.PointLight(color, 7, 9, 2); l.position.set(at[0], at[1], at[2] + 0.4); scene.add(l);
  return m;
};
tube('#ff2d6f', 3.4, [-8.2, 3.5, -12.6]); tube('#23d5ff', 2.6, [8, 2.7, -12.6]); tube('#ff2d6f', 1.4, [-8.2, 3.1, -12.6]);

// Small lamps along the foot of the columns: the whole row of them, in one pass.
for (let i = -4; i < 4; i++) { const at = [(i + 0.5) * 2.7, 0.2, -6.1]; add(new GFX.CylinderGeometry(0.06, 0.06, 0.12, 20), lit('#ffd9a0', 7), at, { cast: false }); const l = new GFX.PointLight('#ffca8a', 0.9, 4, 2); l.position.set(at[0], 0.36, at[2]); scene.add(l); }

// A pendulum: quick enough to blur.
const swing = new GFX.Group(); swing.position.set(2.4, 5.6, 0.4); scene.add(swing);
add(new GFX.CylinderGeometry(0.02, 0.02, 4.2, 10), steel, [0, -2.1, 0], { to: swing });
add(new GFX.SphereGeometry(0.34, 48, 32), new GFX.MeshPhysicalMaterial({ name: 'bob', color: '#c5221f', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 }), [0, -4.3, 0], { to: swing });

const seeded = (() => { let n = 99; return () => (n = (n * 16807) % 2147483647) / 2147483647; })();
const rain = createRain(GFX, scene, { ground: 0, wind: [0.9, 0, 0.35], under: (x, y, z) => y < 5 && Math.abs(z + 8.4) < 0.75 && Math.abs(x) < 12.5, random: seeded });
const steam = createSpray(GFX, scene, { gravity: -0.5, drag: 0.7, random: seeded });

// ------------------------------------------------------------ the panel

const PARTS = {
  'Lit mist': (on) => { scene.fog.lit = on ? MIST.lit : 0; },
  'Lamp shadows': (on) => { for (const l of spots) l.castShadow = on; },
  'Wet ground': (on) => { for (const [m, wetness, puddles] of [[ground, 0.85, 0.52], [walk, 0.8, 0.3]]) Object.assign(m, { wetness: on ? wetness : 0, puddles: on ? puddles : 0 }); },
  Reflections: (on) => { renderer.picture.reflections = on ? PICTURE.reflections : null; },
  Rain: (on) => { rain.amount = on ? 1 : 0; for (const m of [ground, walk]) m.rain = on ? 0.7 : 0; },
  'Motion blur': (on) => { renderer.picture.motion = on ? PICTURE.motion : 0; },
  'Lens and grade': (on) => { for (const k of ['fringe', 'sharpen', 'shadows', 'highlights', 'vignette', 'grain', 'bloom']) renderer.picture[k] = on ? PICTURE[k] : (typeof PICTURE[k] === 'number' ? 0 : null); },
};
const off = new Set((asked.get('off') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)), panel = document.querySelector('#panel');
for (const [name, set] of Object.entries(PARTS)) {
  const label = document.createElement('label'), box = document.createElement('input');
  box.type = 'checkbox'; box.checked = !off.has(name.toLowerCase()); box.addEventListener('change', () => set(box.checked));
  label.append(box, name); panel.append(label); set(box.checked);
}

// ------------------------------------------------------------ the camera, and time

const look = { turn: Number(asked.get('turn') ?? 0.1), up: Number(asked.get('up') ?? 0.13), far: Number(asked.get('far') ?? 9.5) };
const host = renderer.domElement.parentElement;
host.addEventListener('pointermove', (e) => { if (e.buttons) { look.turn -= e.movementX * 0.004; look.up = Math.min(1.2, Math.max(0.03, look.up + e.movementY * 0.003)); } });
host.addEventListener('wheel', (e) => { look.far = Math.min(18, Math.max(3, look.far * (1 + e.deltaY * 0.001))); e.preventDefault(); }, { passive: false });

let t = 0;
function step(dt) {
  t += dt;
  renderer.clock = t;
  beacon.target.position.x = 1.35 + Math.sin(t * 0.35) * 3;
  swing.rotation.z = Math.sin(t * 1.5) * 0.75;
  if (seeded() < dt * 12) steam.emit({ at: [-3.6, 0.03, 1.1], velocity: [0.3, 0.8, 0.1], count: 1, size: 0.26, life: 3.4, spread: 0.3, thick: 0.16 });
  const drift = Math.sin(t * 0.11) * 0.12, a = look.turn + drift;
  stage.target.set(0, 1, -4);
  stage.look();
  camera.position.set(Math.sin(a) * Math.cos(look.up) * look.far, 0.75 + Math.sin(look.up) * look.far, 1.2 + Math.cos(a) * Math.cos(look.up) * look.far * 0.8);
  camera.lookAt(0, 1.6, -5);
  scene.updateMatrixWorld(); camera.updateMatrixWorld();
  rain.update(dt, camera); steam.update(dt, camera);
}
if (held === null) {
  let last = null;
  renderer.setAnimationLoop((now) => { step(last === null ? 0 : Math.min(0.1, (now - last) / 1000)); last = now; stage.render(); });
} else {
  // One moment, the same every time: for looking at closely, and for comparing.
  for (let i = 0; i < 90; i++) step(1 / 60);
  t = held - 2 / 60;
  for (let i = 0; i < 3; i++) { step(1 / 60); stage.render(); }
  document.body.dataset.ready = 'true';
}
