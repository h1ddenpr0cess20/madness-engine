import { canvas as paintCanvas, random, texture } from '../textures/painters.js';
import { BAT_DIMENSIONS } from './bat.js';
import { HANDS, handlingInfo, handlingOf, reachOf } from './categories.js';

/**
 * A baseball bat of metal: a hollow shell drawn from one of the strong alloys, with a molded rubber grip, a collar where
 * the handle meets the barrel and a cap in its end. It is the wooden bat's length and balance (`BAT_DIMENSIONS`), stands
 * as that does, on its knob with the barrel up (+y), and is held the same.
 *
 *     const bat = createMetalBat(GFX, { alloy: 'titanium', label: 'Slammer' });
 *     man.hold(bat);
 *
 * One alloy, `reactor`, is not in any rule book: a dark shell with slots cut in the barrel, and something green inside.
 * `bat.setPower(p)` turns that up and down (0 to 1, and past it).
 */
export const BAT_ALLOYS = Object.freeze({
  titanium: Object.freeze({ name: 'Titanium 6Al-4V', density: 4430, color: '#b9b4ae', roughness: 0.34, print: '#1c5fa8', grip: '#1b2433', trim: '#4f9be0' }),
  maraging: Object.freeze({ name: 'Maraging steel 350', density: 8080, color: '#d3d8de', roughness: 0.16, print: '#c8452c', grip: '#17181c', trim: '#d97757' }),
  inconel: Object.freeze({ name: 'Inconel 718', density: 8190, color: '#c79a6e', roughness: 0.27, print: '#5a1f12', grip: '#2a1512', trim: '#ff9a3c' }),
  tungsten: Object.freeze({ name: 'Tungsten', density: 19250, color: '#5d626c', roughness: 0.3, print: '#e8c25a', grip: '#101114', trim: '#e8c25a' }),
  reactor: Object.freeze({ name: 'Reactor core', density: 19050, color: '#23282a', roughness: 0.38, print: '#8dff5a', grip: '#0c0f0c', trim: '#8dff5a', glow: '#5dff2e' }),
});

const D = BAT_DIMENSIONS, L = D.overallLength, BARREL = D.barrelDiameter / 2, HANDLE = D.handleDiameter / 2, KNOB = D.knobDiameter / 2;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How thick the shell is, in meters. */
const WALL = 0.0014;
const BODY_FROM = 0.028, END = L - 0.012;
const radiusAt = (y) => HANDLE + (BARREL - HANDLE) * smooth(0.27, 0.6, y);

function lathe(GFX, points, segments) {
  return new GFX.LatheGeometry(points.map(([r, y]) => new GFX.Vector2(r, y)), segments);
}

/** Fine lines round it, as drawn metal has. */
function brushed(GFX) {
  const [c, ctx] = paintCanvas(256, 1024), rnd = random(77);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 1024);
  for (let i = 0; i < 1500; i++) { const l = rnd() < 0.5 ? 0 : 255; ctx.fillStyle = `rgba(${l},${l},${l},${0.03 + rnd() * 0.1})`; ctx.fillRect(0, rnd() * 1024, 256, 0.5 + rnd() * 1.6); }
  return texture(GFX, c, { srgb: false, wrap: true });
}

/** What is printed up the barrel, on nothing. */
function print(GFX, look, label) {
  const [c, ctx] = paintCanvas(1024, 512);
  ctx.clearRect(0, 0, 1024, 512);
  ctx.fillStyle = look.print;
  for (const [x, w] of [[20, 14], [44, 6], [974, 6], [990, 14]]) ctx.fillRect(x, 0, w, 512);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 168px "Arial Black", Impact, sans-serif';
  ctx.fillText(label.toUpperCase(), 512, 226, 860);
  ctx.font = '700 46px Arial, sans-serif';
  ctx.fillText(look.name, 512, 352, 860);
  return texture(GFX, c, { wrap: true });
}

/**
 * @param {object} GFX The engine's graphics API.
 * @param {object} [options]
 * @param {string} [options.alloy] One of `BAT_ALLOYS` (default 'maraging').
 * @param {string|false} [options.label] The name printed up the barrel, over the alloy's; false for a bare bat (default 'Madness').
 * @param {number} [options.detail] Scales the meshes' density (default 1).
 */
export function createMetalBat(GFX, { alloy = 'maraging', label = 'Madness', detail = 1 } = {}) {
  if (!GFX?.Group || !GFX?.Mesh || !GFX?.MeshPhysicalMaterial) throw new TypeError('createMetalBat requires the Madness Engine GFX module');
  if (!Object.hasOwn(BAT_ALLOYS, alloy)) throw new RangeError(`metal bat: no alloy called ${alloy}; choose ${Object.keys(BAT_ALLOYS).join(', ')}`);
  if (label !== false && typeof label !== 'string') throw new TypeError('metal bat: label must be text, or false for none');
  if (!Number.isFinite(detail) || detail <= 0) throw new RangeError('metal bat: detail must be a positive number');
  const look = BAT_ALLOYS[alloy], segments = Math.max(24, Math.round(80 * detail)), group = new GFX.Group(), drawable = typeof document !== 'undefined';
  group.name = 'metal baseball bat';
  const metal = new GFX.MeshPhysicalMaterial({ name: `bat ${alloy}`, color: look.color, metalness: 1, roughness: look.roughness, clearcoat: 0.35, clearcoatRoughness: 0.12 });
  if (drawable) { metal.bumpMap = brushed(GFX); metal.bumpScale = 0.25; }
  const rubber = new GFX.MeshPhysicalMaterial({ name: 'bat grip', color: look.grip, roughness: 0.82, metalness: 0 });
  const trim = new GFX.MeshPhysicalMaterial({ name: 'bat trim', color: look.trim, roughness: 0.4, metalness: 0.3 });
  const glow = look.glow ? new GFX.MeshStandardMaterial({ name: 'bat core', color: '#0a1a06', emissive: new GFX.Color(look.glow), emissiveIntensity: 2, roughness: 0.4 }) : null;
  const add = (name, geometry, material) => { const m = new GFX.Mesh(geometry, material); m.name = name; m.castShadow = m.receiveShadow = true; group.add(m); return m; };

  const slots = glow ? [0.545, END - 0.045] : null, shell = [];
  for (let i = 0; i <= 90; i++) { const y = BODY_FROM + (END - BODY_FROM) * (i / 90); shell.push([radiusAt(y) - (slots && y > slots[0] && y < slots[1] ? 0.005 : 0), y]); }
  add('bat shell', lathe(GFX, shell, segments), metal);
  // The knob, and the grip: ridges of rubber, a wrap at each end.
  add('bat knob', lathe(GFX, [[0.0001, 0], [KNOB * 0.86, 0], [KNOB, 0.003], [KNOB, 0.009], [KNOB * 0.88, 0.014], [HANDLE + 0.003, 0.024], [HANDLE, 0.032]], segments), rubber);
  const grip = [];
  for (let i = 0; i <= 260; i++) { const y = 0.03 + 0.27 * (i / 260); grip.push([radiusAt(y) + 0.0011 + 0.0007 * Math.abs(Math.sin(y * 420)) - (i === 0 || i === 260 ? 0.0012 : 0), y]); }
  add('bat rubber grip', lathe(GFX, grip, 48), rubber);
  add('bat grip band', lathe(GFX, [[radiusAt(0.3), 0.297], [radiusAt(0.3) + 0.0024, 0.299], [radiusAt(0.31) + 0.0024, 0.309], [radiusAt(0.31), 0.311]], 48), trim);
  // The collar between the two parts of it, and the cap.
  add('bat collar', lathe(GFX, [[radiusAt(0.4), 0.396], [radiusAt(0.4) + 0.0018, 0.4], [radiusAt(0.418) + 0.0018, 0.418], [radiusAt(0.422), 0.422]], segments), trim);
  add('bat end cap', lathe(GFX, [[BARREL + 0.0004, END - 0.006], [BARREL + 0.0004, END + 0.002], [BARREL * 0.93, END + 0.0085], [BARREL * 0.74, END + 0.0118], [BARREL * 0.4, END + 0.0095], [0.0001, END + 0.0085]], segments), glow ?? rubber);

  if (glow) {
    // The core, seen between ribs that run up the barrel, and in rings about it.
    const [from, to] = slots, mid = (from + to) / 2, high = to - from;
    add('bat core', new GFX.CylinderGeometry(BARREL - 0.0036, radiusAt(from) - 0.0036, high, segments, 1, true), glow).position.y = mid;
    const ribs = 9;
    for (let i = 0; i < ribs; i++) { const a = i / ribs * Math.PI * 2, r = BARREL - 0.0022, m = add('bat rib', new GFX.BoxGeometry(0.0125, high + 0.004, 0.005), metal); m.position.set(Math.sin(a) * r, mid, Math.cos(a) * r); m.rotation.y = a; }
    for (const y of [from, from + high / 3, from + high * 2 / 3, to]) add('bat hoop', lathe(GFX, [[radiusAt(y) - 0.006, y - 0.007], [radiusAt(y) + 0.0008, y - 0.006], [radiusAt(y) + 0.0008, y + 0.006], [radiusAt(y) - 0.006, y + 0.007]], segments), metal);
    for (const y of [0.45, 0.47, 0.49]) { const m = add('bat ring', new GFX.TorusGeometry(radiusAt(y) + 0.0002, 0.0014, 8, segments), glow); m.rotation.x = Math.PI / 2; m.position.y = y; }
  } else if (drawable && label) {
    const from = 0.6, to = END - 0.02, sheet = new GFX.CylinderGeometry(BARREL + 0.0002, BARREL + 0.0002, to - from, segments, 1, true), uv = sheet.attributes.uv;
    // Printed twice round, reading up the bat.
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), 1 - ((uv.getX(i) * 2) % 1.0001));
    const ink = new GFX.MeshPhysicalMaterial({ name: 'bat print', color: '#ffffff', map: print(GFX, look, label), transparent: true, depthWrite: false, roughness: 0.42, metalness: 0.2 });
    const m = add('bat print', sheet, ink);
    m.position.y = (from + to) / 2;
    m.castShadow = false;
    m.renderOrder = 2;
  }

  const reach = reachOf({ overallLength: L, gripLength: D.gripLength }), handling = handlingOf({ hands: HANDS.TWO, reach });
  let area = 0;
  for (let i = 1; i < shell.length; i++) area += Math.PI * (shell[i][0] + shell[i - 1][0]) * (shell[i][1] - shell[i - 1][1]);
  const mass = area * WALL * look.density + 0.12;
  return {
    group, alloy, handling, mass,
    sweetSpot: L - 0.165, secondGrip: 0.09,
    gripBounds: Object.freeze({ bottom: 0.045, top: 0.2 }),
    handleBounds: Object.freeze({ bottom: 0.03, top: 0.3, length: 0.27 }),
    barrelBounds: Object.freeze({ bottom: 0.6, top: L }),
    dimensions: Object.freeze({ ...D, reach, mass, unit: 'm' }),
    /** How brightly the core burns, 0 to 1 and past it. (Only `reactor` has one.) */
    setPower(power) { if (glow) glow.emissiveIntensity = 0.6 + Math.max(0, power) * 2.6; },
    get info() { return { Length: `${L.toFixed(3)} m (${(L * 39.3701).toFixed(1)} in)`, ...handlingInfo(handling, reach), Metal: look.name, Weight: `${mass.toFixed(2)} kg`, Scale: '1 world unit = 1 meter' }; },
  };
}
