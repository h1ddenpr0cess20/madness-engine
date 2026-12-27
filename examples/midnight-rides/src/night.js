/**
 * Night rider. Black page. Everything there is to see is light on something black: a street lamp goes over him on every other beat and runs down his visor, his
 * tank and his pipes. The one color is red, which is his tail lamp; and once, for the drop, it is the whole page.
 */
import * as GFX from 'madness-engine/gfx';
import { facing, glow, ribbon, rush } from './glow.js';
import { axes, ease, flip, hash, lens, mix } from './montage.js';
import { paintRoom } from './press.js';
import { createRider } from './rider.js';
import { createScore } from './score.js';

const TAU = 2 * Math.PI, BPM = 92, SECOND = 60 / BPM, SPEED = 23, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PAPER = '#040508', RED = '#c20f1a', TAIL = [255, 26, 20], LAMP = [255, 236, 206];
const REEL = [['lamp', 2], ['blinds', 1], ['visor', 1], ['low', 1], ['ribbon', 2], ['cutup', 1], ['lean', 1], ['pack', 2], ['wheel', 1], ['mirror', 1], ['rear', 2], ['three', 1], ['hall', 1], ['away', 2]];
const LAP = REEL.reduce((n, [, b]) => n + b, 0), FROM = Object.fromEntries(REEL.map(([name], i) => [name, REEL.slice(0, i).reduce((n, [, b]) => n + b, 0)]));
const LANDS = 6, CUTS = [0, 1, 1.75, 2.5, 3, 3.5];

// ——— The score, in E minor. A guitar by itself under a lamp; fingers snapped; the band; violins; and for the drop, the fuzz box.
const CHORDS = { Em: [40, [55, 59, 64]], C: [36, [55, 60, 64]], Am: [33, [57, 60, 64]], B7: [35, [54, 57, 63]] }, WAY = 'Em Em Em Em Em Em C Am B7 Em C Am B7 Em Em C B7 Em Em'.split(' ');
/** The tune, by the bar it is in: [beat, note, beats long, how far off it starts]. */
const TUNE = {
  low: [[2, 59, 0.5], [2.5, 62, 0.5], [3, 63, 0.5], [3.5, 62, 0.5]],
  ribbon: [[0, 64, 1.5, -1], [1.5, 67, 0.5], [2, 66, 1], [3, 64, 0.5], [3.5, 62, 0.5]], ribbon2: [[0, 60, 2.4], [2.5, 59, 0.5], [3, 60, 0.5], [3.5, 62, 0.5]],
  cutup: [[0, 64, 1.5], [1.5, 69, 0.5, -1], [2, 67, 1], [3, 64, 1]], lean: [[0, 63, 1.9, -1], [2, 66, 0.9], [3, 59, 0.9]],
  pack: [[0, 71, 1.5, -2], [1.5, 74, 0.5], [2, 72, 1], [3, 71, 0.9]], pack2: [[0, 67, 2.4], [2.5, 69, 0.5], [3, 71, 0.9]],
  wheel: [[0, 72, 1.5, -1], [1.5, 76, 0.5], [2, 74, 1], [3, 72, 0.9]], mirror: [[0, 71, 1.4], [1.5, 69, 0.5], [2, 66, 0.9], [3, 63, 0.9]],
  hall: [[0, 66, 1.5, -1], [1.5, 69, 0.5], [2, 71, 1], [3, 63, 0.9]],
};
/** One line inside the chord, up a half step at a time and down again: every spy there ever was. */
const CREEP = [59, 60, 61, 60];
function pattern(bar) {
  const n = bar % LAP, lap = Math.floor(bar / LAP), [low, chord] = CHORDS[WAY[n]], next = CHORDS[WAY[(n + 1) % LAP]][0], events = [];
  // (Nobody plays quite on the line, or twice as hard as the last time.)
  const put = (beat, kind, k = 1, more) => events.push({ beat: beat + (beat % 0.5 > 0.01 ? 0.03 : 0), kind, k: k * (0.92 + 0.16 * hash(bar * 31 + beat * 7 + kind.length)), ...more });
  const [name, i] = (() => { let b = 0; for (const [key, bars] of REEL) { if (n < b + bars) return [key, n - b]; b += bars; } })(), tune = (key, k = 1, up = 0) => { for (const [b, p, long, from] of TUNE[key] ?? []) put(b, 'gtr', k, { n: p + up, long, from }); };
  const pick = (from, notes, k) => notes.forEach((p, j) => put(from + j * 0.5, 'arp', k * (j ? 0.8 : 1), { n: p, long: 4 - j * 0.3 }));
  if (name === 'lamp') { if (!i) { put(2, 'lamp'); put(2, 'big', 0.45); pick(2, [40, 47, 52, 55], 1); } else { pick(0, [59, 66, 64, 55], 0.9); put(2.5, 'arp', 0.7, { n: 59, long: 1.5 }); put(0, 'bass', 0.7, { n: 40, long: 3 }); put(3, 'rev', 0.5); } return events; }
  if (name === 'away') { if (!i) { pick(0, [40, 47, 52, 55, 59, 66, 64], 1); put(0, 'bass', 0.8, { n: 40, long: 3.5 }); put(0, 'strings', 0.6, { n: [64, 67, 71], long: 5 }); } else { put(0, 'arp', 0.8, { n: 40, long: 3 }); put(0.5, 'arp', 0.5, { n: 66, long: 3 }); put(3, 'click'); } return events; }
  if (name === 'blinds' || name === 'visor') {
    for (const [b, p] of [[0, 40], [1, 47], [2, 52], [3, name === 'visor' ? 39 : 50]]) put(b, 'bass', b ? 0.8 : 1, { n: p, long: 0.8 });
    for (const b of [1, 3]) put(b, 'snap'); for (const b of [0, 1, 2, 3]) { put(b, 'brush', b % 2 ? 1 : 0.6); put(b, 'vibe', 0.9, { n: [52, 55, CREEP[b]] }); }
    if (name === 'visor') { put(2, 'riser', 0.8, { long: 2 }); for (const b of [3, 3.5]) put(b, 'ghost', 1.5 + b - 3); } return events;
  }
  if (name === 'rear') {
    // Half the speed, and twice the size. (His wheel comes down on the third beat of the second bar, and so does everything.)
    const riff = i ? [[0, 40, 0.7], [0.75, 40, 0.6], [1.5, 43, 0.4], [2, 40, 2]] : [[0, 40, 0.7], [0.75, 40, 0.6], [1.5, 43, 0.45], [2, 45, 0.7], [2.75, 46, 0.45], [3.25, 45, 0.25], [3.5, 43, 0.5]];
    for (const [b, p, long] of riff) { put(b, 'fuzz', 1, { n: p, long }); put(b, 'bass', 1, { n: p, long }); }
    if (!i) { put(0, 'big'); put(0, 'rev'); put(0, 'strings', 0.9, { n: [64, 71, 76], long: 5.8 }); put(2.75, 'kick', 0.8); put(3.5, 'kick', 0.7); put(2, 'snare', 1); for (const b of [0, 1, 2, 3]) put(b, 'hat', 1, { open: true }); } else { put(LANDS - 4, 'big'); put(LANDS - 4, 'kick'); put(LANDS - 4, 'snare'); for (const b of [1, 1.25, 1.5, 1.75]) put(b, 'snare', 0.4 + (b - 1) * 0.6); }
    put(0, 'kick'); put(0.75, 'kick', 0.8); return events;
  }

  // ——— The groove.
  const grown = n >= FROM.pack && n < FROM.rear, turn = n === FROM.rear - 1;
  put(0, 'kick'); put(0.75, 'kick', 0.55); put(2.5, 'kick', 0.85); put(1, 'snare', 0.92); if (!turn) put(3, 'snare'); for (const b of [1.75, 2.25, 3.75]) put(b, 'ghost', 0.8);
  if (grown) for (const b of [0, 1, 1.5, 2, 3, 3.5]) put(b, 'ride', b % 1 ? 0.6 : 1); else for (let b = 0; b < 4; b += 0.5) put(b, 'hat', b % 1 ? 0.65 : 1, { open: b === 3.5 });
  const walk = [[0, low + (low < 36 ? 12 : 0), 0.7], [0.75, low + (low < 36 ? 12 : 0), 0.3], [1.5, low + (low < 36 ? 19 : 7), 0.45], [2, low + 12, 0.5], [2.5, low + (low < 36 ? 10 : 10), 0.45], [3, low + (low < 36 ? 19 : 7), 0.45], [3.5, next + (next < 36 ? 12 : 0) + (lap % 2 ? 1 : -1), 0.45]];
  for (const [b, p, long] of walk) put(b, 'bass', b ? 0.82 : 1, { n: p, long });
  put(0, 'vibe', 0.8, { n: chord }); put(2.5, 'vibe', 0.5, { n: chord });
  if (n === FROM.low) { put(0, 'big'); put(0, 'rev', 0.8); put(0, 'fuzz', 0.7, { n: 40, long: 1.6 }); }
  if (grown || name === 'hall') put(0, 'strings', name === 'mirror' ? 1.2 : 0.9, { n: chord.map((p) => p + 12), long: 3.9 });
  if (name === 'cutup' || name === 'three') for (const b of CUTS) put(b, 'fuzz', b ? 0.75 : 0.9, { n: low + (low < 36 ? 12 : 0), long: 0.22 });
  if (n === FROM.lean) put(0, 'rev', 0.7);
  if (turn) { put(0, 'riser', 1, { long: 4 }); for (const b of [2, 2.5, 3, 3.25, 3.5, 3.75]) put(b, 'snare', 0.35 + (b - 2) * 0.33); }
  tune(name + (i ? i + 1 : ''), grown ? 1 : 0.92, 0);
  return events;
}

// ——— The scenes. Meters; he faces +z, and is 1.8 high and 2.4 long.
const PART = {
  grip: (t) => ({ at: [-0.95, 1.22, 0.78], look: [-0.27, 1.05, 0.1], fov: mix(36, 32, t), roll: 0.2 }),
  hub: (t) => ({ at: [mix(1.0, 0.85, t), 0.3, 1.15], look: [0, 0.34, 0.8], fov: 48, roll: -0.15 }),
  pipes: (t) => ({ at: [-1.1, 0.16, mix(-1.7, -1.4, t)], look: [-0.12, 0.34, -0.5], fov: 50, roll: 0.24 }),
  engine: (t) => ({ at: [-1.15, 0.62, mix(0.45, 0.3, t)], look: [0, 0.48, 0.08], fov: 40, roll: -0.12 }),
  boot: (t) => ({ at: [1.0, 0.2, mix(0.75, 0.62, t)], look: [0.2, 0.35, 0.1], fov: 44, roll: 0.18 }),
  back: (t) => ({ at: [mix(0.75, 0.55, t), 1.75, -1.55], look: [0, 1.25, -0.1], fov: 48, roll: 0.1 }),
  visor: (t) => ({ head: [mix(0.36, 0.24, t), 0.02, 0.52], fov: 34, roll: -0.06 }),
};
const SCENES = {
  lamp: ({ b, t }) => ({ act: 'parked', level: b < 2 ? 0 : step(2, 8, b) * 0.75, lit: b >= 2, views: [{ at: [mix(2.5, 2.1, t), 0.62, 4.6], look: [0, 0.9, 0], fov: 32, x: -0.42, y: -0.08, k: mix(0.62, 0.74, t), wet: 1, tall: { x: -0.1, k: 0.5 } }] }),
  blinds: ({ t, side }) => ({ act: 'parked', blinds: true, views: [flip({ at: [0.95, 1.40, 1.35], look: [0, 1.30, -0.2], fov: 40, roll: 0.05, x: -0.26, y: -0.02, k: mix(1.15, 1.24, t), tall: { x: 0, k: 0.75 } }, side)] }),
  visor: ({ t }) => ({ views: [{ ...PART.visor(t), x: 0.3, y: -0.04, k: 1.2, tall: { x: 0.05, k: 0.8 } }] }),
  low: ({ t, side }) => ({ views: [flip({ at: [mix(1.15, 0.8, ease(t)), 0.14, mix(2.3, 1.95, t)], look: [0, 0.92, 0], fov: 64, roll: mix(-0.2, -0.08, t), x: 0.12, k: 1.32, tall: { x: 0, k: 0.8 } }, side)] }),
  ribbon: ({ t }) => ({ trail: 1, wide: 2.2, thick: 2.4, views: [{ at: [mix(9.5, 7.5, t), 6.2, mix(7, 9, t)], look: [0, 0.3, -4.5], fov: 36, x: mix(-0.1, 0.12, t), y: 0.06, k: 1.15, roll: -0.1, wet: 1, tall: { x: 0, y: 0, k: 0.75 } }] }),
  cutup({ b, side }) { const i = CUTS.filter((c) => c <= b + 1e-6).length - 1, from = CUTS[i], t = (b - from) / ((CUTS[i + 1] ?? 4) - from), name = ['grip', 'hub', 'back', 'pipes', 'visor', 'engine'][i]; return { cut: i, trail: i === 2 ? 0.8 : 0, views: [flip({ ...PART[name](t), x: [-0.3, 0.25, 0, -0.2, 0.34, 0][i], y: [0, -0.1, 0, 0.05, 0, 0][i], k: [1.1, 1, 0.8, 1.2, 1.15, 1.1][i], tall: { x: 0, k: 0.72 } }, i % 2 ? side : 1)] }; },
  // All the way over, at the lens.
  lean: ({ t }) => ({ over: mix(0.5, 0.62, ease(t)), trail: 1, views: [{ at: [mix(2.5, 2.1, t), 0.10, mix(1.9, 1.5, t)], look: [0.25, 0.66, 0], fov: 58, roll: 0.16, x: -0.05, k: 1.3, tall: { x: 0, k: 0.68 } }] }),
  // There are seven of him. Each is a moment behind the one in front.
  pack: ({ t }) => ({ trail: 0, views: [[3, 3.4], [-3, 3.4], [2, 2.3], [-2, 2.3], [1, 1.15], [-1, 1.15], [0, 0]].map(([x, z]) => ({ at: [mix(-1.6, 1.4, ease(t)), mix(0.45, 1.5, t), 5.2], look: [0, 0.95, 0], fov: 46, move: [x * 1.5, 0, -z * 1.5], late: Math.abs(x) * 0.5, y: -0.08, k: mix(1.05, 0.92, t), dim: Math.abs(x) * 0.12, wet: 1, tall: { k: 0.62 } })) }),
  wheel: ({ t, side }) => ({ trail: 0, views: [flip({ at: [1.35, 0.33, mix(-0.95, -0.72, t)], look: [0, 0.32, -0.82], fov: 40, roll: mix(-0.1, 0.1, t), x: -0.46, k: 1.5, tall: { x: 0, y: 0.35, k: 0.8 } }, side), flip({ at: [4.6, 1.2, 3.6], look: [0, 0.8, 0], fov: 30, x: 0.6, y: 0.3, k: 0.44, wet: 1, trail: 1, beam: 0, tall: { x: 0.2, y: -0.55, k: 0.4 } }, side)] }),
  // Two of him, out of one line down the page, and into it again.
  mirror: ({ t }) => ({ effect: 'mirror', over: mix(-0.35, 0.35, ease(t)), views: [{ at: [1.9, 0.3, 2.3], look: [0, 0.86, 0], fov: 52, roll: 0.06, x: mix(-0.62, -0.02, ease(t)), y: -0.04, k: 1.12, tall: { x: mix(-0.6, 0, t), k: 0.62 } }] }),
  // The drop. The front wheel comes up off a page gone red, and hits on the beat.
  rear({ b, t, side }) {
    const up = b < LANDS ? step(0, 1.6, b) * (1 - step(LANDS - 1.1, LANDS, b) ** 2) : 0, i = b < 3 ? 0 : b < LANDS ? 1 : 2;
    return { cut: i, paper: RED, red: true, up, over: 0, trail: 0, rays: true, views: [flip([
      { at: [4.2, 0.55, 0.4], look: [0, 1.12, -0.25], fov: 38, x: -0.04, y: -0.04, k: mix(1.18, 1.32, t), roll: 0.04, tall: { k: 0.52 } },
      { at: [1.0, 0.12, mix(2.7, 2.4, t)], look: [0, 1.25, -0.2], fov: 62, x: -0.1, k: 1.65, roll: -0.16, tall: { x: 0, k: 0.72 } },
      { at: [0.7, 0.2, 2.0], look: [0, 0.86, 0], fov: 66, x: 0.04, k: 1.45, roll: 0.1, tall: { x: 0, k: 0.8 } }][i], side)] };
  },
  three: ({ b, t }) => ({ views: [{ ...PART.grip(t), x: -0.68, y: 0, k: 1, strip: 0, tall: { x: 0, y: 0.66, k: 0.5 } }, { ...PART.visor(t), x: 0.03, y: 0, k: 0.86, strip: 1, tall: { x: 0, y: 0, k: 0.5 } }, { ...PART.engine(t), x: 0.62, y: 0, k: 1, strip: 2, tall: { x: 0, y: -0.66, k: 0.5 } }].filter((_, i) => b >= [0, 1, 2.5][i]) }),
  hall: ({ t, side }) => ({ effect: 'hall', side, views: [{ at: [-side * 1.9, mix(0.4, 0.8, t), 2.6], look: [0, 0.88, 0], fov: 44, x: -side * mix(0.36, 0.1, t), y: -0.1, k: 0.9, tall: { x: -side * 0.1, k: 0.55 } }] }),
  // Gone: he rides off the page, and the last of him is the lamp.
  away: ({ t, b }) => ({ trail: 1 - step(5, 7.4, b), level: 1 - step(1, 6, b), lit: b < 7, views: [{ at: [0.55, 0.95, -3.4], look: [0.25, 0.95, 0], fov: 40, move: [2.6 * ease(t) * t, 0, 75 * t ** 2.7], x: mix(-0.1, 0.12, t), y: mix(-0.06, 0.05, t), k: 1.1, tall: { x: 0, k: 0.7 } }] }),
};

async function create(press, options) {
  const he = await createRider(options), { scene } = he;
  // One lamp straight overhead and a weaker one on the far side of the turn; the ends of the room, which stay where they are as it turns, are a cold glow.
  scene.environment = paintRoom(press.renderer, ([x, y, z]) => {
    const lamp = (y > 0 ? 1 : 0.8) * step(0.15, 0.06, Math.abs(z)) * step(0.72, 0.56, Math.abs(x)), end = 0.34 * step(0.80, 0.97, Math.abs(x)), haze = 0.045;
    return [0.90 * lamp + 0.42 * end + haze * 0.6, 0.95 * lamp + 0.62 * end + haze * 0.8, lamp + 0.95 * end + haze * 1.3];
  });
  scene.environmentRotation = new GFX.Euler();
  const pass = new GFX.DirectionalLight('#e8f0ff', 1), left = new GFX.DirectionalLight('#a9c8ff', 1), right = new GFX.DirectionalLight('#ffffff', 1), slats = new GFX.Group(), none = new GFX.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  Object.assign(pass.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: 0.5, far: 12 }); pass.shadow.mapSize.set(2048, 2048); pass.shadow.bias = -0.0006; pass.shadow.normalBias = 0.012; pass.castShadow = true;
  pass.target.position.set(0, 0.9, 0); scene.add(pass, pass.target, left, left.target, right, right.target, slats);
  for (let i = 0; i < 26; i++) { const slat = new GFX.Mesh(new GFX.BoxGeometry(6, 0.085, 0.085), none); slat.castShadow = true; slat.frustumCulled = false; slat.position.y = (i - 13) * 0.15; slats.add(slat); }
  const under = document.createElement('canvas'), u = under.getContext('2d');

  return {
    subject: he,
    draw(g, view, W, H, { plan, beat, feel, amount, unit, seed }) {
      const late = beat - (view.late ?? 0), time = late * SECOND, parked = plan.act === 'parked', red = Boolean(plan.red), level = plan.level ?? 1, w = TAU / (8 * SECOND), wide = plan.wide ?? 1;
      const X = (t) => 2.6 * wide * Math.sin(w * t), lean = parked ? 0.08 : plan.over ?? 0.27 * -Math.sin(w * time), up = plan.up ?? 0, kick = feel(['kick', 'big'], 0.09) * amount.jolt, blip = feel(['rev', 'big'], 0.5);
      he.pose({ time, speed: parked ? 0 : SPEED, rolled: parked ? 0 : SPEED * time * 0.23, lean, way: parked ? 0 : (lean * 9.81) / SPEED, rear: up, look: parked ? 0.35 : 0.5 * Math.sin(late * 0.7) ** 3, nod: 0.05 + 0.05 * feel(['kick'], 0.16), foot: parked ? 1 : 0, throttle: 0.3 + 0.6 * blip, shake: 0.0012 * Math.sin(time * (parked ? 70 : 120)) * (1 + 3 * blip) - 0.006 * kick });
      const move = view.move ?? [0, 0, 0]; he.top.position.x += move[0]; he.top.position.y += move[1]; he.top.position.z += move[2]; scene.updateMatrixWorld();
      const v = { ...view }; if (v.head) { v.look = he.head(); v.at = v.look.map((q, i) => q + v.head[i]); }
      const [r, a, back] = axes(v), place = (light, x, y, z) => light.position.set(...r.map((q, i) => (i === 1 ? 0.9 : 0) + 5 * (x * q + y * a[i] + z * back[i])));
      // The street lamp: ahead of him before the beat, over him on it, and gone behind; the next is already coming.
      const n = beat / 2, turn = Math.PI * (Math.floor(n) + step(0, 1, n - Math.floor(n)) * 0.5 + (n - Math.floor(n)) * 0.5), angle = ((((turn + Math.PI / 2) % Math.PI) + Math.PI) % Math.PI) - Math.PI / 2, over = Math.cos(angle) ** 1.5, dim = level * (1 - (view.dim ?? 0));
      scene.environmentRotation.x = parked ? 0.6 : -turn; scene.environmentIntensity = (red ? 0.9 : 2.6) * dim;
      slats.visible = Boolean(plan.blinds);
      if (plan.blinds) {
        pass.position.set(2.6 * plan.side, 2.7, 3.6); pass.intensity = 15; pass.color.set('#fff0d8');
        slats.position.set(1.5 * plan.side, 1.62 + 0.10 * Math.sin(time * 0.8), 2.05); slats.rotation.set(0, Math.atan2(plan.side * 2.6, 3.6), 0.05 * plan.side); scene.environmentIntensity = 0.3;
      } else { pass.position.set(0.9, 0.9 + 5 * Math.cos(angle), -5 * Math.sin(angle)); pass.intensity = (red ? 0.5 : 2.4) * over * dim; pass.color.set('#e8f0ff'); }
      place(left, -0.9, 0.35, -0.75); place(right, 0.85, 0.5, -0.8); left.intensity = (plan.blinds ? 0.7 : red ? 1.2 : 2.6) * dim; right.intensity = (plan.blinds ? 0.4 : red ? 2.6 : 2.2) * dim;
      left.color.set(red ? '#ff4a3c' : '#a9c8ff');

      const to = lens(v, W, H), at = (p) => p.map((q, i) => q + move[i]), tail = he.on([0, 0.45, -1.24]), lamp = he.on([0, 0.81, 0.68]), lit = plan.lit !== false, much = plan.effect || red ? 0 : view.trail ?? plan.trail ?? 0;
      if (much && lit) ribbon(g, to, Array.from({ length: 90 }, (_, i) => { const s = (i / 89) ** 1.6 * 3.4, far = he.top.position.z; return { p: [tail[0] + X(time - s) - X(time) * (1 - 0), 0.45, tail[2] - Math.min(SPEED * s, far > 1 ? 1e9 : 80)], w: 0.045 * (plan.thick ?? 1), a: much * (1 - i / 89) ** 1.3 * (0.75 + 0.25 * hash(Math.floor((time - s) * 14))) }; }), TAIL, unit);
      if (!red && lit && view.beam !== 0) {
        // What the lamp throws ahead of him, thin in the night air.
        const front = to(lamp), ahead = [0, -0.04, 1], f = facing(v, lamp, ahead), end = f < 0.8 && to(lamp.map((q, i) => q + ahead[i] * 5.5)), side = front && end && [end[1] - front[1], front[0] - end[0]], l = side && Math.hypot(...side);
        if (side && l > 4) { const beam = g.createLinearGradient(front[0], front[1], end[0], end[1]), far = end[2] * 0.8, near = front[2] * 0.075; for (const [q, a] of [[0, 0.26], [0.3, 0.08], [1, 0]]) beam.addColorStop(q, `rgba(${LAMP},${a * dim})`); g.fillStyle = beam; g.beginPath(); for (const [p, m, wd] of [[front, 1, near], [end, 1, far], [end, -1, far], [front, -1, near]]) g.lineTo(p[0] + (side[0] / l) * m * wd, p[1] + (side[1] / l) * m * wd); g.fill(); }
      }
      if (red) rush(g, W, H, { color: '#050507', strength: feel(['big'], 0.35) * amount.marks, seed, x: v.x, y: v.y });

      if (view.strip !== undefined) {
        // A third of the page, cut on a slant.
        const i = view.strip, gap = 7 * unit, s = 0.10 * W; g.beginPath();
        if (W > H) { const x0 = i ? (W * i) / 3 + gap : -W, x1 = i < 2 ? (W * (i + 1)) / 3 - gap : 2 * W; g.moveTo(x0 + s / 2, 0); g.lineTo(x1 + s / 2, 0); g.lineTo(x1 - s / 2, H); g.lineTo(x0 - s / 2, H); } else { const y0 = (H * i) / 3 + gap * (i > 0), y1 = (H * (i + 1)) / 3 - gap * (i < 2); g.moveTo(0, y0 + s / 2 * (i > 0)); g.lineTo(W, y0 - s / 2 * (i > 0)); g.lineTo(W, y1 - s / 2 * (i < 2)); g.lineTo(0, y1 + s / 2 * (i < 2)); }
        g.closePath(); g.clip();
      }
      if (plan.blinds) {
        // The same light, on nothing: it lies across the page behind him.
        g.save(); g.translate(W * (0.5 - 0.16 * plan.side), H * 0.46); g.transform(1, -0.16 * plan.side, 0.10 * plan.side, 1, 0, 0);
        for (let i = -4; i <= 4; i++) { const y = (i + 0.35 * Math.sin(time * 0.8)) * H * 0.105, l = W * 0.36, fall = g.createLinearGradient(-l, 0, l, 0), a = 0.24 * (1 - Math.abs(i) / 6); for (const [q, m] of [[0, 0], [0.12, 0.85], [0.55, 1], [1, 0]]) fall.addColorStop(q, `rgba(${LAMP},${a * m})`); g.fillStyle = fall; g.filter = `blur(${2.5 * unit}px)`; g.fillRect(-l, y, 2 * l, H * 0.052); }
        g.restore();
      }

      const shown = press.print(scene, v, W, H);
      // The road is wet: what is under him is a fainter him, for a hand's breadth of it.
      const [low, hub] = [to(at([0, 0, 0])), to(at([0, 1, 0]))];
      if (v.at[1] > 0.3 && !v.head && !plan.effect && !up && low && hub && view.wet && amount.wet) {
        if (under.width !== W || under.height !== H) { under.width = W; under.height = H; }
        g.drawImage(shown, 0, 0);
        const was = he.top.scale.y, y = he.top.position.y; he.top.scale.y = -was; he.top.position.y = -y; scene.updateMatrixWorld();
        press.print(scene, v, W, H); he.top.scale.y = was; he.top.position.y = y; scene.updateMatrixWorld();
        u.setTransform(1, 0, 0, 1, 0, 0); u.globalCompositeOperation = 'source-over'; u.clearRect(0, 0, W, H); u.filter = `blur(${2.4 * unit}px)`; u.drawImage(shown, 0, 0); u.filter = 'none';
        const down = [low[0] - hub[0], low[1] - hub[1]], fade = u.createLinearGradient(low[0], low[1], low[0] + down[0] * 0.75, low[1] + down[1] * 0.75);
        fade.addColorStop(0, 'rgba(0,0,0,0.42)'); fade.addColorStop(1, 'rgba(0,0,0,0)'); u.globalCompositeOperation = 'destination-in'; u.fillStyle = fade; u.fillRect(0, 0, W, H);
        g.save(); g.globalCompositeOperation = 'lighter'; g.drawImage(under, 0, 0); g.restore();
      } else g.drawImage(shown, 0, 0);

      if (red || !lit || plan.dark) return;
      g.save(); g.globalCompositeOperation = 'lighter';
      const ahead = [0, -0.04 + 0.6 * up, 1], front = to(lamp), rear = to(tail);
      if (front && lit) {
        const f = facing(v, lamp, ahead), on = plan.act === 'parked' && plan.name === 'lamp' ? 1 + 1.6 * feel(['lamp'], 0.25) : 1, strong = step(0.05, 0.95, f);
        if (f > 0) { glow(g, front[0], front[1], front[2] * mix(0.35, 0.85, strong) * on, LAMP, (0.35 + 0.65 * strong) * on); glow(g, front[0], front[1], front[2] * 0.10, [150, 190, 255], strong * 0.55, 26); }
      }
      if (rear) { const f = facing(v, tail, [0, 0, -1]); if (f > -0.1) { glow(g, rear[0], rear[1], Math.max(rear[2] * 0.42, 9 * unit), TAIL, 0.35 + 0.65 * step(-0.1, 0.7, f)); glow(g, rear[0], rear[1], Math.max(rear[2] * 0.12, 3.5 * unit), [255, 150, 130], step(0, 0.7, f)); } }
      g.restore();
    },
  };
}

export const night = { name: 'Night rider', bpm: BPM, paper: PAPER, reel: REEL, scenes: SCENES, score: createScore({ bpm: BPM, pattern }), create, shadows: 1, sound: 'night',
  /** How its engine sounds at a beat: ticking over, then out on the road, and away. */
  engine(beat) { const n = Math.floor(beat / 4) % LAP, b = beat % 4; if (n < FROM.low) return { k: n === 0 && b < 2 ? 0 : n < FROM.blinds ? 0.22 : 0.11, rate: 0.82 }; if (n >= FROM.away) return { k: 0.20 * (1 - ((n - FROM.away) * 4 + b) / 7), rate: 1.5, cut: 260 }; const drop = n >= FROM.rear && n < FROM.rear + 2; return { k: drop ? 0.13 : 0.07, rate: drop ? 1.95 : 1.45 }; }, inner: { cutup: CUTS.slice(1), rear: [3, LANDS] } };
