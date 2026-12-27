/**
 * Winter hauler. White page. It is all snow out there: the truck comes out of it and goes back into it, and the snow itself is only to be seen where it crosses the truck.
 * Colored bulbs run round it, one in four lit in turn on the beat. When he laughs the page goes red.
 */
import * as GFX from 'madness-engine/gfx';
import { facing, glow, powder, rush, snow } from './glow.js';
import { ease, flip, lens, mix } from './montage.js';
import { paintRoom } from './press.js';
import { BULBS, createHauler } from './hauler.js';
import { createScore } from './score.js';

const BPM = 116, SECOND = 60 / BPM, SPEED = 24, step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PAPER = '#e6edf2', RED = '#b5101b', NIGHT = '#0d1b33', LAMP = [255, 214, 140];
const REEL = [['whiteout', 3], ['beard', 1], ['grille', 1], ['flank', 2], ['cutup', 1], ['wave', 1], ['bulbs', 2], ['ho', 1], ['flake', 2], ['ahead', 1], ['bend', 1], ['low', 1], ['hall', 1], ['lift', 2], ['moon', 2], ['gone', 2]];
const LAP = REEL.reduce((n, [, b]) => n + b, 0), FROM = Object.fromEntries(REEL.map(([name], i) => [name, REEL.slice(0, i).reduce((n, [, b]) => n + b, 0)])), CUTS = [0, 1, 2, 2.5, 3];

// ——— The score: a train beat in G, with bells on it.
const CHORDS = [[43, [55, 59, 62]], [43, [55, 59, 62]], [48, [55, 60, 64]], [43, [55, 59, 62]], [40, [55, 59, 64]], [48, [55, 60, 64]], [50, [57, 62, 66]], [43, [55, 59, 62]]];
const TWANG = [[[0, 55], [0.5, 59], [1, 62], [1.5, 59], [2, 64], [3, 62]], [[0, 62], [1, 59], [1.5, 57], [2, 55]], [[0, 60], [0.5, 64], [1, 67], [2, 64], [2.5, 62], [3, 60]], [[0, 59], [0.5, 62], [1, 59], [2, 55]], [[0, 52], [0.5, 55], [1, 59], [1.5, 64], [2, 62], [3, 59]], [[0, 60], [1, 64], [1.5, 62], [2, 60], [3, 55]], [[0, 57], [0.5, 62], [1, 66], [1.5, 69], [2, 66], [3, 62]], [[0, 67], [1, 62], [2, 55]]];
function pattern(bar) {
  const n = bar % LAP, [low, chord] = CHORDS[n % 8], events = [], put = (beat, kind, k = 1, more) => events.push({ beat, kind, k, ...more });
  for (let b = 0; b < 4; b += 0.5) put(b, 'bells', b % 1 ? 0.5 : 0.9);
  if (n < 2) { put(0, 'pad', 0.8, { n: chord }); if (n === 1) put(3, 'horn', 0.5); return events; }
  if (n === LAP - 1) { put(0, 'pad', 0.8, { n: CHORDS[0][1] }); put(0, 'bass', 0.8, { n: 43 }); return events.filter((e) => e.kind !== 'bells' || e.beat < 1); }
  put(0, 'bass', 1, { n: low }); put(2, 'bass', 0.85, { n: low - (low > 45 ? 5 : -7) }); put(0, 'kick'); put(2, 'kick', 0.85);
  if (n >= FROM.beard && n < FROM.moon) { for (let i = 0; i < 16; i++) put(i / 4, 'brush', i % 8 === 4 ? 1 : i % 4 === 0 ? 0.45 : 0.28); for (const b of [1, 3]) { put(b, 'snare', 0.8); put(b, 'strum', 0.8, { n: chord }); } }
  if (n >= FROM.moon) { put(0, 'pad', 1, { n: chord }); for (const [b, p] of TWANG[n % 8]) put(b, 'chime', 0.8, { n: p + 24 }); return events; }
  if (n === FROM.ho) { for (const b of [0, 1, 2]) { put(b, 'ho', 0.85 + b * 0.075); put(b, 'big', 0.7); } return events; }
  if (n === FROM.grille || n === FROM.lift) { put(0, 'big'); put(0, 'horn'); }
  if (n === FROM.lift - 1) for (const b of [3, 3.25, 3.5, 3.75]) put(b, 'snare', 0.4 + (b - 3) * 0.6);
  for (const [b, p] of TWANG[n % 8]) put(b, 'twang', 0.9, { n: p });
  return events;
}

// ——— The scenes. Meters; the truck faces +z, its nose 7 m ahead of the origin, the end of the trailer 15 m behind. He sits at (0.53, 2.5, 4.2).
const WHOLE = [0, 1.9, -4];
const PART = {
  him: (t) => ({ head: [mix(-0.42, -0.30, t), 0.02, 0.60], aim: [0, -0.03, 0], fov: 42, roll: -0.05, inside: true }),
  profile: (t) => ({ head: [mix(-0.95, -0.85, t), 0.10, 0.28], aim: [0, -0.03, 0.04], fov: 40, roll: 0.06, inside: true }),
  wheel: (t) => ({ at: [2.9, 0.42, mix(7.4, 7.0, t)], look: [1.1, 0.62, 5.6], fov: 48, roll: -0.12 }),
  stack: (t) => ({ at: [3.4, 1.2, mix(3.6, 3.2, t)], look: [1.1, 3.6, 1.9], fov: 54, roll: 0.16 }),
  hood: (t) => ({ at: [mix(-1.6, -1.3, t), 2.7, 8.9], look: [0.1, 2.1, 5.2], fov: 46, roll: 0.08 }),
  tail: (t) => ({ at: [mix(-2.2, -1.9, t), 0.8, -19.6], look: [0, 1.9, -15], fov: 52, roll: -0.08 }),
};
const SCENES = {
  // Two lamps, and then what they are on.
  whiteout: ({ t, b }) => ({ fog: mix(0.10, 0.012, ease(t)), views: [{ at: [mix(3.2, 4.4, t), 1.4, mix(46, 21, ease(t))], look: [0, 1.7, 4], fov: 26, x: mix(-0.34, -0.12, t), y: -0.06, k: 1, tall: { x: 0, k: 0.8 } }], lampless: b < 1 }),
  beard: ({ t }) => ({ sway: 1, views: [{ ...PART.him(t), x: 0.26, y: -0.05, k: 1.15, tall: { x: 0, k: 0.85 } }] }),
  grille: ({ t, side }) => ({ views: [flip({ at: [mix(2.6, 2.0, ease(t)), 0.35, mix(11.0, 10.0, t)], look: [0, 1.95, 5.5], fov: 62, roll: mix(-0.16, -0.06, t), x: 0.06, k: 1.22, tall: { x: 0, k: 0.72 } }, side)] }),
  // Twenty-two meters of it go by.
  flank: ({ t }) => ({ fog: 0.006, views: [{ at: [11.5, 1.7, mix(8.5, -13.5, t)], look: [0, 2.0, mix(8.5, -13.5, t)], fov: 40, y: -0.04, tall: { k: 0.8 } }] }),
  cutup({ b, side }) { const i = CUTS.filter((c) => c <= b + 1e-6).length - 1, t = (b - CUTS[i]) / ((CUTS[i + 1] ?? 4) - CUTS[i]), name = ['wheel', 'profile', 'stack', 'tail', 'hood'][i]; return { cut: i, sway: 1, views: [flip({ ...PART[name](t), x: [-0.1, 0.24, 0.1, 0, 0][i], k: [1.1, 1.15, 1.1, 1, 1.15][i], tall: { x: 0, k: 0.75 } }, ['profile'].includes(name) ? 1 : side)] }; },
  // Through his own windshield, a hand up as you go by.
  wave: ({ t, b }) => ({ wave: step(0, 1, b) * (1 - step(3.4, 4, b)), sway: 0.6, views: [{ head: [mix(-0.5, 0.3, t), 0.10, 4.6], aim: [0, -0.10, 0], fov: 21, x: 0.1, y: -0.06, k: 1.1, tall: { x: 0, k: 0.8 } }] }),
  bulbs: ({ t }) => ({ paper: NIGHT, dark: 1, views: [{ at: [mix(3.4, 3.0, t), mix(1.1, 1.6, t), mix(-17.5, -9, ease(t))], look: [1.2, 2.5, mix(-6, 4, ease(t))], fov: 60, roll: mix(0.14, -0.06, t), x: 0, k: 1.1, tall: { k: 0.75 } }] }),
  // Ho. Ho. Ho.
  ho({ b }) { const i = Math.min(2, Math.floor(b)), u = b - i, back = b < 3 ? Math.exp(-u / 0.35) : 0; return { cut: i, paper: RED, red: true, rays: true, nod: -0.20 * back, laugh: b < 3 ? 0.05 + back : 0.05, sway: 2 * back, views: [{ head: [[-0.50, 0.02, 0.88], [-0.10, -0.12, 0.72], [-0.34, -0.05, 0.44]][i], aim: [0, -0.02, 0], alone: true, fov: [42, 42, 44][i], roll: [0.10, -0.12, 0.08][i], x: [-0.42, 0.4, 0][i], y: [0.05, -0.05, -0.02][i], k: [0.8, 1.05, 1.35][i], tall: { x: 0, k: [0.5, 0.65, 0.85][i] } }] }; },
  // Six trucks nose to nose, from straight above: a snowflake.
  flake: ({ t, side }) => ({ effect: 'wheel', turn: side * t * 0.9, paper: NIGHT, dark: 0.75, fog: 0.0015, views: [{ at: [0.01, mix(62, 52, ease(t)), -4], look: [0, 0, -4], fov: 30, roll: Math.PI, x: 0, y: 0.52, k: 0.86, tall: { y: 0.30, k: 0.46 } }] }),
  // What he sees: white, coming at him.
  ahead: ({ t }) => ({ paper: NIGHT, dark: 0.7, sway: 0.5, views: [{ at: [mix(0.0, -0.05, t), 2.66, 3.75], look: [0.10, 2.42, 6.5], fov: 72, roll: mix(-0.03, 0.03, t), k: 1.05, inside: true, blizzard: true, tall: { k: 0.8 } }] }),
  bend: ({ t, side }) => ({ bend: side * mix(0.75, -0.2, ease(t)), steer: side * mix(-0.3, 0.2, ease(t)), fog: 0.004, views: [{ at: [mix(8, 5, t), 24, mix(4, -4, t)], look: WHOLE, fov: 40, roll: side * mix(0.7, 1.2, t), x: 0, k: 0.9, tall: { k: 0.62 } }] }),
  low: ({ t, side }) => ({ views: [flip({ at: [2.35, 0.22, mix(8.6, 7.8, t)], look: [0.9, 1.6, 3.8], fov: 70, roll: 0.2, x: -0.08, k: 1.25, tall: { x: 0, k: 0.8 } }, side)] }),
  hall: ({ t, side }) => ({ effect: 'hall', side, fog: 0.004, views: [{ at: [-side * 8, mix(1.2, 2.4, t), 15], look: [0, 1.9, 2], fov: 40, x: -side * mix(0.34, 0.12, t), y: -0.12, k: 0.95, tall: { x: -side * 0.1, k: 0.55 } }] }),
  // There was never a road, so nothing keeps him on it.
  lift: ({ t, b, side }) => ({ nose: 0.30 * ease(t), up: 5.5 * ease(t) ** 1.4, bank: side * 0.16 * step(2, 8, b), fog: 0.005, lifting: step(0, 3, b), views: [flip({ at: [mix(10, 12, t), mix(0.6, 1.0, t), mix(15, 17, t)], look: [0, mix(1.9, 6.4, ease(t)), 1], fov: mix(50, 58, t), roll: mix(0.04, 0.12, t), x: mix(-0.05, 0.05, t), k: 1.1, tall: { x: 0, k: 0.6 } }, side)] }),
  moon: ({ t }) => ({ paper: NIGHT, dark: 1, moon: t, nose: 0.12, fog: 0, views: [{ at: [52, -6, 8], look: [0, 2, -4], fov: 30, x: mix(0.72, -0.6, t), y: mix(-0.16, 0.30, t), roll: 0.02, k: 0.50, tall: { x: mix(0.7, -0.6, t), k: 0.32 } }] }),
  gone: ({ t }) => ({ fog: mix(0.012, 0.13, ease(t)), views: [{ at: [-3.4, 1.6, -31], look: [0, 1.9, -8], fov: 26, x: mix(0.40, 0.46, t), y: mix(-0.16, -0.05, t), k: mix(0.62, 0.30, ease(t)), tall: { x: 0.1, k: mix(0.5, 0.25, t) } }] }),
};

/** Where the bulbs are: { p, out (the way each faces), on (what it is on) }, every `gap` meters. */
function string() {
  const all = [], run = (a, b, out, on, gap = 0.42) => { const l = Math.hypot(...a.map((v, i) => b[i] - v)), n = Math.round(l / gap); for (let i = 0; i <= n; i++) { const t = i / n; all.push({ p: a.map((v, k) => mix(v, b[k], t) - (k === 1 ? 0.05 * Math.abs(Math.sin(t * n * 0.9)) : 0)), out, on }); } };
  for (const m of [1, -1]) { run([m * 1.33, 4.02, 0.82], [m * 1.33, 4.02, -15.1], [m, 0.2, 0], 'trailer'); run([m * 1.33, 1.08, 0.82], [m * 1.33, 1.08, -15.1], [m, -0.1, 0], 'trailer'); run([m * 1.24, 1.3, -15.36], [m * 1.24, 3.95, -15.36], [0, 0, -1], 'trailer'); }
  run([-1.2, 4.0, -15.36], [1.2, 4.0, -15.36], [0, 0, -1], 'trailer');
  return all;
}

async function create(press, options) {
  const he = await createHauler(options), { scene } = he;
  const room = paintRoom(press.renderer, ([x, y, z]) => { const sky = 0.16 + 0.75 * step(0.1, 0.8, y) + 0.12 * step(0.7, 1, Math.abs(x)), l = y < -0.03 ? 0.62 : sky - 0.1 * step(0.2, 0, Math.abs(y)); return [l * 0.90, l * 0.96, l * (z > 2 ? 0 : 1)]; });
  scene.environment = room; scene.fog = new GFX.FogExp2(PAPER, 0.01);
  const key = new GFX.DirectionalLight('#fff0dc', 2), rim = new GFX.DirectionalLight('#dbe9ff', 1), dash = new GFX.PointLight('#ffc98a', 0, 2.6, 1.6);
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 50 }); key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.02; key.shadow.bias = -0.0008; key.castShadow = true;
  key.target.position.set(0, 2, 0); scene.add(key, key.target, rim, rim.target); he.semi.group.add(dash); dash.position.set(0.1, 2.35, 4.95);
  const spots = string(), ball = new GFX.SphereGeometry(0.045, 10, 8), rgb = BULBS.map((c) => new GFX.Color(c)), soft = BULBS.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  const strings = BULBS.map((c, k) => { const mine = spots.filter((_, i) => i % 4 === k), mesh = new GFX.InstancedMesh(ball, new GFX.MeshBasicMaterial({ color: c }), mine.length); mine.forEach(({ p }) => mesh.add(...p)); mesh.update(); mesh.frustumCulled = false; he.semi.trailer.add(mesh); return mesh; });
  const page = new GFX.Color(), hidden = [he.semi.group];

  return {
    subject: he,
    under(g, W, H, { plan, feel, amount, seed }) {
      if (plan.moon !== undefined) {
        // The page he came from, round, and a long way off.
        const r = Math.min(W, H) * 0.36, x = W * 0.54, y = H * 0.47; glow(g, x, y, r * 2.3, [190, 214, 240], 0.55); g.fillStyle = PAPER; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
      if (plan.red) rush(g, W, H, { color: PAPER, strength: feel(['big'], 0.3) * amount.marks, seed, x: plan.views[0].x, y: plan.views[0].y });
    },
    draw(g, view, W, H, { plan, beat, feel, amount, unit }) {
      const time = beat * SECOND, dark = plan.dark ?? 0, up = plan.up ?? 0, kick = feel(['kick', 'big'], 0.08) * amount.jolt, lit = Math.floor(beat * 2 + 1e-6) % 4, pulse = Math.exp(-((beat * 2) % 1) * 1.6), flying = plan.moon !== undefined || up > 0;
      he.pose({ time, speed: SPEED, rolled: SPEED * time * 0.21, steer: plan.steer ?? 0.012 * Math.sin(time * 1.7), bend: plan.bend ?? 0.02 * Math.sin(time * 0.8), nose: plan.nose ?? 0, bank: plan.bank ?? 0, up, look: -0.10 + 0.16 * Math.sin(time * 0.9), nod: (plan.nod ?? 0) + 0.05 * feel(['snare'], 0.14), wave: plan.wave ?? 0, laugh: plan.laugh ?? 0, sway: (plan.sway ?? 0.5) * (0.22 * Math.sin(beat * Math.PI) + 0.16 * Math.sin(beat * Math.PI * 0.5 + 1)), shake: -0.012 * kick + 0.002 * Math.sin(time * 90), roll: 0.004 * Math.sin(time * 2.1) });
      const v = { ...view }; if (v.head) { const h = he.head(); v.look = h.map((q, i) => q + (v.aim?.[i] ?? 0)); v.at = h.map((q, i) => q + v.head[i]); }
      const to = lens(v, W, H);
      // Behind it, if it is white on something darker.
      const wind = flying ? [2, -2.4, -20] : [2.2, -2.6, -26];
      if (plan.paper && (!v.inside || plan.red)) snow(g, to, v, time, { velocity: wind, unit, count: 260, reach: plan.effect ? 46 : 22, size: plan.effect ? 0.10 : 0.035, alpha: 0.8 });
      if (v.blizzard) snow(g, to, v, time, { velocity: [0.6, -1.6, -34], unit, count: 420, reach: 26, size: 0.05 });

      page.set(plan.paper ?? PAPER); scene.fog.color.copy(page); scene.fog.density = v.inside ? 0 : plan.fog ?? 0.006; scene.environmentIntensity = mix(0.74, 0.24, dark);
      key.position.set(-7, 14, 13); if (v.alone) key.position.set(-6, 9, 16); key.intensity = mix(v.inside ? 1.5 : 2.6, 0.35, dark); key.color.set(dark ? '#9fc0ff' : '#fff0dc'); rim.position.set(9, 7, -12); rim.intensity = mix(1.1, 1.3, dark); dash.intensity = v.inside || plan.name === 'wave' ? 1.5 : 0.6;
      for (const h of hidden) h.visible = !v.alone;
      strings.forEach((s, k) => s.material.color.copy(rgb[k]).multiplyScalar(k === lit ? 1 : dark ? 0.45 : 0.7));
      const shown = press.print(scene, v, W, H); g.drawImage(shown, 0, 0); for (const h of hidden) h.visible = true;
      if (v.alone) return;

      if (!v.inside) {
        for (let i = 0; i < spots.length; i++) {
          const k = i % 4, { p, out } = spots[i], q = he.behind(p), f = facing(v, q, out); if (f <= 0.02) continue; const a = to(q); if (!a || a[3] < 0.5) continue;
          const on = k === lit ? 0.55 + 0.45 * pulse : dark ? 0.30 : 0.16, thin = Math.exp(-(plan.fog ?? 0.01) * a[3]); if (dark) g.globalCompositeOperation = 'lighter';
          glow(g, a[0], a[1], Math.max(a[2] * (k === lit ? 0.42 : 0.22) * (dark ? 1.25 : 1), 2.5 * unit), soft[k], on * thin * Math.min(1, f * 4)); g.globalCompositeOperation = 'source-over';
        }
        // His lamps, yellow in the snow.
        if (!plan.lampless) for (const m of [1, -1]) { const p = he.on([m * 1.0, 1.12, 6.72]), f = facing(v, p, [0, 0, 1]), a = to(p); if (f > 0.1 && a) { const s = step(0.1, 0.95, f), haze = 1 + 30 * Math.max(0, (plan.fog ?? 0.01) - 0.012); if (dark) g.globalCompositeOperation = 'lighter'; glow(g, a[0], a[1], a[2] * mix(0.5, 1.15, s) * Math.min(haze, 2.4), LAMP, 0.35 + 0.6 * s); glow(g, a[0], a[1], a[2] * 0.30 * Math.min(haze, 2), [255, 250, 236], 0.9 * s); g.globalCompositeOperation = 'source-over'; } }
        for (const m of [1, -1]) { const p = he.behind([m * 0.95, 1.0, -15.4]), f = facing(v, p, [0, 0, -1]), a = to(p); if (f > 0.1 && a) glow(g, a[0], a[1], Math.max(a[2] * 0.5, 5 * unit), [255, 30, 30], 0.75 * f); }
        // Its wheels go in powder; off the ground they shake off the last of it.
        const much = plan.moon !== undefined || plan.effect === 'wheel' ? 0 : 1 - (plan.lifting ?? 0) * 0.75, near = [1, -1].map((m) => m * v.at[0] > 1.25 || v.at[2] < -16);
        if (much > 0 && dark < 0.5 && !v.head) for (const [n, spot] of [[0, he.on([1.05, 0, 5.4])], [1, he.on([-1.05, 0, 5.4])], [2, he.on([1.05, 0, 0.2])], [3, he.on([-1.05, 0, 0.2])], [4, he.behind([1.05, 0, -12.6])], [5, he.behind([-1.05, 0, -12.6])]]) if (near[n % 2] && Math.hypot(...spot.map((q, i) => q - v.at[i])) > 2.4) powder(g, to, spot, time, { seed: n, much: much * 0.8, size: 0.5 });
        snow(g, to, v, time, { velocity: wind, unit, count: plan.effect ? 200 : 420, reach: plan.effect ? 46 : 18, size: plan.effect ? 0.10 : 0.026, alpha: dark ? 0.7 : 0.95 });
      }
    },
  };
}

export const winter = { name: 'Winter hauler', bpm: BPM, paper: PAPER, reel: REEL, scenes: SCENES, score: createScore({ bpm: BPM, pattern }), create, shadows: 1, far: 130, sound: 'winter',
  engine(beat) { const n = Math.floor(beat / 4) % LAP, q = n * 4 + (beat % 4); if (n === FROM.ho) return { k: 0, rate: 1 }; if (n >= FROM.gone) return { k: 0.16 * (1 - (q - FROM.gone * 4) / 8), rate: 1, cut: 240 }; return { k: n < 3 ? 0.03 + 0.13 * (q / 12) : n >= FROM.moon ? 0.05 : 0.13, rate: n === FROM.lift || n === FROM.lift + 1 ? 1.25 : 1 }; }, inner: { cutup: CUTS.slice(1), ho: [1, 2] } };
