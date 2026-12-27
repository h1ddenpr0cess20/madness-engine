/** The film: the picture at any moment of a song, worked out from the beat alone. */
import * as GFX from 'madness-engine/gfx';
import { createRenderer } from 'madness-engine/stage';
import { createBand, marksAt, RISER } from './band.js';
import { crowd, lettering } from './extras.js';
import { lit, NIGHT, pools } from './lights.js';
import { hash, lens, projectionOf, viewOf } from './montage.js';
import { createPage } from './page.js';
import { direct, watch } from './scenes.js';
import { burst, waves } from './waves.js';
import { world, WORLDS } from './worlds.js';

export const AMOUNTS = { clean: { waves: 0, jolt: 0, boil: 6 }, lines: { waves: 1, jolt: 1, boil: 12 }, fried: { waves: 1.7, jolt: 2, boil: 15, split: 1 } };

export async function createFilm(canvas, { pixelRatio = 1, lineup, rested } = {}) {
  const renderer = await createRenderer('webgl', { label: 'pencil-band' }), camera = new GFX.Camera(), place = new GFX.Matrix4(), size = new GFX.Vector3(), band = await createBand({ pixelRatio, lineup, rested }), page = createPage(canvas, { paper: NIGHT, copies: 5 }), films = new WeakMap(), director = (arr) => { if (!films.has(arr)) films.set(arr, direct(arr)); return films.get(arr); };
  const sheet = document.createElement('canvas'), s = sheet.getContext('2d'), edge = document.createElement('canvas'), r = edge.getContext('2d'), plates = ['#f00', '#0ff'].map((ink) => { const c = document.createElement('canvas'); return { ink, c, p: c.getContext('2d') }; }); let W0 = 0, H0 = 0;
  renderer.domElement.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  /** One view of the band, in its light, on a sheet of its own. */
  function press(v, W, H, about) {
    if (W !== W0 || H !== H0) { W0 = sheet.width = W; H0 = sheet.height = H; renderer.setSize(W, H, false); }
    place.fromArray(viewOf(v)).invert().decompose(camera.position, camera.quaternion, size); camera.projectionMatrix.fromArray(projectionOf(v, W / H, 0.05, 60)); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); renderer.render(band.scene, camera);
    s.globalCompositeOperation = 'copy'; s.globalAlpha = 1; s.drawImage(renderer.domElement, 0, 0); lit(s, W, H, about); s.globalCompositeOperation = 'destination-in'; s.drawImage(renderer.domElement, 0, 0); return sheet;
  }
  /** The lamps behind them, round their edges: their own shape in the color of the light, a little out from under it. */
  function backlit(g, W, H, px, { arr, beat, light }) {
    const [a, b] = arr.song.lights, k = 0.7 + 0.3 * arr.feel((e) => e.kind === 'snare' || e.kind === 'kick', beat, 0.15), in_ = (color, places, alpha) => { shape(color, W, H); g.globalAlpha = alpha; for (const [x, y] of places) g.drawImage(edge, x * px, y * px); };
    // On a pale page they are cut out and stuck on it: a white edge, and a shadow of one color.
    if (light) { in_('#241c3a', [[11, 11]], 0.85); in_('#fffdf6', [[-5, 0], [5, 0], [0, -5], [0, 5], [-3.5, -3.5], [3.5, 3.5]], 1); } else { in_(a, [[-3.4, -3]], k); in_(b, [[3.4, -3]], k); } g.globalAlpha = 1;
  }
  /** What was last drawn, in one color, on `edge`. */
  function shape(color, W, H) { if (edge.width !== W || edge.height !== H) { edge.width = W; edge.height = H; } r.globalCompositeOperation = 'copy'; r.drawImage(renderer.domElement, 0, 0); r.globalCompositeOperation = 'source-in'; r.fillStyle = color; r.fillRect(0, 0, W, H); return edge; }
  /** The pencil under the colors: what was last drawn, gray and pale. */
  function gray(W, H) { const c = shape('#fbf6e8', W, H); r.globalCompositeOperation = 'luminosity'; r.globalAlpha = 0.45; r.drawImage(sheet, 0, 0); r.globalAlpha = 1; r.globalCompositeOperation = 'destination-in'; r.drawImage(renderer.domElement, 0, 0); return c; }
  function split(amount, seed) {
    const { width: W, height: H } = canvas, g = canvas.getContext('2d'), d = W * (0.0018 + 0.008 * amount), rise = d * (hash(seed + 7) - 0.5);
    for (const { ink, c, p } of plates) { if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } p.globalCompositeOperation = 'copy'; p.drawImage(canvas, 0, 0); p.globalCompositeOperation = 'multiply'; p.fillStyle = ink; p.fillRect(0, 0, W, H); }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; plates.forEach(({ c }, i) => { const x = i ? d : -d, y = i ? rise : -rise; g.drawImage(c, x - d, y - d, W + 2 * d, H + 2 * d); }); g.restore();
  }
  function draw(arr, beat, { amount = 'lines', camera: seen = 'auto' } = {}) {
    const a = AMOUNTS[amount], tall = canvas.width < canvas.height * 0.95, plan = seen === 'auto' ? director(arr).plan(beat, { tall }) : watch(seen, arr, beat, tall), frame = Math.floor(beat * arr.second * a.boil + 1e-6), light = Boolean(WORLDS[plan.world].light), about = { arr, beat, frame, light, much: a.waves }, marks = marksAt(arr, beat);
    const kick = arr.feel((e) => e.kind === 'kick', beat, 0.07), snare = arr.feel((e) => e.kind === 'snare', beat, 0.07), crash = arr.feel((e) => e.kind === 'crash', beat, 0.2), shake = Math.floor(beat * arr.second * 30);
    const jolted = (v) => ({ ...v, x: v.x + 0.007 * snare * a.jolt * (shake % 2 ? 1 : -1), y: v.y - 0.010 * kick * a.jolt, roll: (v.roll ?? 0) + 0.008 * crash * a.jolt * (hash(shake) - 0.5), k: v.k * (1 + 0.022 * kick * a.jolt + 0.05 * crash * a.jolt) });
    const eyeOf = (v, W, H) => [W * (0.5 + v.x * 0.5), H * (0.48 - v.y * 0.5)];
    page.print(plan, (g, view, W, H) => {
      const v = jolted(view), px = Math.min(W, H) / 1080; band.pose(arr, beat, v.show);
      // A face is followed, wherever its head goes.
      if (v.aim) { const head = band.bone(v.who, 'head'), off = [head[0] - v.look[0], head[1] + 0.055 - v.look[1], head[2] - v.look[2]]; v.at = v.at.map((q, i) => q + off[i]); v.look = v.look.map((q, i) => q + off[i]); }
      const project = lens(v, W, H), own = view.world ?? plan.world, how = { ...about, light: Boolean(WORLDS[own].light) }, edges = view.clip && ((p) => { view.clip.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](x * W, y * H)); p.closePath(); });
      if (edges) { g.save(); g.beginPath(); edges(g); g.clip(); world(g, W, H, own, { ...how, eye: eyeOf(view, W, H) }); }
      if (!view.ghost) pools(g, project, v.show.map((who) => [...marks[who].at, who === 'drums' ? 1.3 : 0.6 - marks[who].up * 0.6, who === 'drums' ? RISER : 0]), { ...how, px });
      const picture = press(v, W, H, how);
      if (view.ghost) { g.globalAlpha = 0.75; g.drawImage(shape(how.light ? '#fff6e4' : arr.song.lights[1], W, H), 0, 0); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.9; g.drawImage(picture, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } else if (view.ink) g.drawImage(shape(view.ink, W, H), 0, 0); else if (view.pour !== undefined && view.pour < 1) {
        g.drawImage(gray(W, H), 0, 0); g.save(); g.beginPath(); g.moveTo(-9, -9); for (let i = 0; i <= 24; i++) g.lineTo(W * (view.pour * 1.2 - 0.1) + W * 0.05 * (hash(i + (frame >> 1)) - 0.5) + W * 0.05 * Math.sin(i), (i / 24) * H); g.lineTo(-9, H + 9); g.clip(); g.drawImage(picture, 0, 0); g.restore();
      } else { backlit(g, W, H, px, how); g.drawImage(picture, 0, 0); }
      if (a.waves && !view.ghost) waves(g, project, band, { ...how, show: v.show, eye: v.at, px, size: Math.min(W, H) });
      if (edges) { g.restore(); if (plan.gutter || plan.name === 'eyes') { g.save(); g.strokeStyle = plan.gutter === '#0d0b14' ? '#f8f4ea' : '#15111f'; g.lineWidth = 5 * px; g.lineJoin = 'round'; g.beginPath(); edges(g); g.stroke(); g.restore(); } }
    }, { under: (g, W, H) => { if (plan.gutter) { g.fillStyle = plan.gutter; g.fillRect(0, 0, W, H); return; } const eye = eyeOf(plan.views[0], W, H); world(g, W, H, plan.world, { ...about, eye }); if (a.waves) burst(g, W, H, { ...about, eye }); } });
    { const g = canvas.getContext('2d'), { width: W, height: H } = canvas; if (plan.words) lettering(g, W, H, { ...about, from: beat - plan.b, long: plan.bars * 4, side: plan.side, tall }); if (plan.crowd) crowd(g, W, H, about); }
    if (a.split) split(Math.min(1.4, Math.max(kick, snare, crash)), frame);
    return plan;
  }
  return { canvas, band, draw, reset: () => page.reset(), director };
}
