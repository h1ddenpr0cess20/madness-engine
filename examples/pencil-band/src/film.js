/** The film: the picture at any moment of a song, worked out from the beat alone. */
import * as GFX from 'madness-engine/gfx';
import { createRenderer } from 'madness-engine/stage';
import { createBand, MARKS, RISER } from './band.js';
import { lights, lit, NIGHT, pools } from './lights.js';
import { createMontage, hash, lens, projectionOf, viewOf } from './montage.js';
import { createPage } from './page.js';
import { REEL, SCENES, watch } from './scenes.js';
import { burst, waves } from './waves.js';

export const AMOUNTS = { clean: { waves: 0, jolt: 0, boil: 6 }, lines: { waves: 1, jolt: 1, boil: 12 }, fried: { waves: 1.7, jolt: 2, boil: 15, split: 1 } };

export async function createFilm(canvas, { pixelRatio = 1, lineup, rested } = {}) {
  const renderer = await createRenderer('webgl', { label: 'pencil-band' }), camera = new GFX.Camera(), place = new GFX.Matrix4(), size = new GFX.Vector3(), band = await createBand({ pixelRatio, lineup, rested }), page = createPage(canvas, { paper: NIGHT, copies: 5 }), montage = createMontage({ reel: REEL, scenes: SCENES });
  const sheet = document.createElement('canvas'), s = sheet.getContext('2d'), edge = document.createElement('canvas'), r = edge.getContext('2d'), plates = ['#f00', '#0ff'].map((ink) => { const c = document.createElement('canvas'); return { ink, c, p: c.getContext('2d') }; }); let W0 = 0, H0 = 0;
  renderer.domElement.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  /** One view of the band, in its light, on a sheet of its own. */
  function press(v, W, H, about) {
    if (W !== W0 || H !== H0) { W0 = sheet.width = W; H0 = sheet.height = H; renderer.setSize(W, H, false); }
    place.fromArray(viewOf(v)).invert().decompose(camera.position, camera.quaternion, size); camera.projectionMatrix.fromArray(projectionOf(v, W / H, 0.05, 60)); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); renderer.render(band.scene, camera);
    s.globalCompositeOperation = 'copy'; s.globalAlpha = 1; s.drawImage(renderer.domElement, 0, 0); lit(s, W, H, about); s.globalCompositeOperation = 'destination-in'; s.drawImage(renderer.domElement, 0, 0); return sheet;
  }
  /** The lamps behind them, round their edges: their own shape in the color of the light, a little out from under it. */
  function backlit(g, W, H, px, { arr, beat }) {
    const [a, b] = arr.song.lights, k = 0.7 + 0.3 * arr.feel((e) => e.kind === 'snare' || e.kind === 'kick', beat, 0.15); if (edge.width !== W || edge.height !== H) { edge.width = W; edge.height = H; }
    [[a, -3.4], [b, 3.4]].forEach(([color, x]) => { r.globalCompositeOperation = 'copy'; r.drawImage(renderer.domElement, 0, 0); r.globalCompositeOperation = 'source-in'; r.fillStyle = color; r.fillRect(0, 0, W, H); g.globalAlpha = k; g.drawImage(edge, x * px, -3 * px); }); g.globalAlpha = 1;
  }
  function split(amount, seed) {
    const { width: W, height: H } = canvas, g = canvas.getContext('2d'), d = W * (0.0018 + 0.008 * amount), rise = d * (hash(seed + 7) - 0.5);
    for (const { ink, c, p } of plates) { if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } p.globalCompositeOperation = 'copy'; p.drawImage(canvas, 0, 0); p.globalCompositeOperation = 'multiply'; p.fillStyle = ink; p.fillRect(0, 0, W, H); }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; plates.forEach(({ c }, i) => { const x = i ? d : -d, y = i ? rise : -rise; g.drawImage(c, x - d, y - d, W + 2 * d, H + 2 * d); }); g.restore();
  }
  function draw(arr, beat, { amount = 'lines', camera: seen = 'auto' } = {}) {
    const a = AMOUNTS[amount], tall = canvas.width < canvas.height * 0.95, plan = seen === 'auto' ? montage.plan(beat, { tall }) : watch(seen, beat, tall), frame = Math.floor(beat * arr.second * a.boil + 1e-6), about = { arr, beat, frame, much: a.waves };
    const kick = arr.feel((e) => e.kind === 'kick', beat, 0.07), snare = arr.feel((e) => e.kind === 'snare', beat, 0.07), crash = arr.feel((e) => e.kind === 'crash', beat, 0.2), shake = Math.floor(beat * arr.second * 30);
    const jolted = (v) => ({ ...v, x: v.x + 0.007 * snare * a.jolt * (shake % 2 ? 1 : -1), y: v.y - 0.010 * kick * a.jolt, roll: (v.roll ?? 0) + 0.008 * crash * a.jolt * (hash(shake) - 0.5), k: v.k * (1 + 0.022 * kick * a.jolt + 0.05 * crash * a.jolt) });
    page.print(plan, (g, view, W, H) => {
      const v = jolted(view), px = Math.min(W, H) / 1080, project = lens(v, W, H); band.pose(arr, beat, v.show);
      pools(g, project, v.show.map((who) => [...MARKS[who].at, who === 'drums' ? 1.3 : 0.6, who === 'drums' ? RISER : 0]), { ...about, px }); const sheet = press(v, W, H, about); backlit(g, W, H, px, about); g.drawImage(sheet, 0, 0); if (a.waves) waves(g, project, band, { ...about, show: v.show, eye: v.at, px, size: Math.min(W, H) });
    }, { under: (g, W, H) => { const v = plan.views[0], eye = [W * (0.5 + v.x * 0.5), H * (0.48 - v.y * 0.5)]; lights(g, W, H, { ...about, eye }); if (a.waves) burst(g, W, H, { ...about, eye }); } });
    if (a.split) split(Math.min(1.4, Math.max(kick, snare, crash)), frame);
    return plan;
  }
  return { canvas, band, draw, reset: () => page.reset(), cuts: montage.cuts, beats: montage.beats };
}
