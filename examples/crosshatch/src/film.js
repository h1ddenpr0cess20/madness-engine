/** The film: the picture at any beat of any round, worked out from the beat alone. */
import * as GFX from 'madness-engine/gfx';
import { createRenderer } from 'madness-engine/stage';
import { createHim, inkOf } from './him.js';
import { hash, lens, projectionOf, viewOf } from './montage.js';
import { createPage } from './page.js';
import { createPencils } from './pencils.js';
import { createDirector } from './scenes.js';
import { SECOND } from './score.js';
import { createWeave } from './weave.js';

/** How much is made of what he does: `much` of the threads, the page knocked about, and how often it is all drawn again. */
export const AMOUNTS = { clean: { much: 0.7, jolt: 0, boil: 6 }, lines: { much: 1, jolt: 1, boil: 10 }, fried: { much: 1.35, jolt: 2.2, boil: 14, split: 1 } };

export async function createFilm(canvas) {
  const pencils = createPencils(canvas), renderer = await createRenderer('webgl', { label: 'crosshatch' }), camera = new GFX.Camera(), place = new GFX.Matrix4(), size = new GFX.Vector3(), him = createHim(), page = createPage(), { weave } = createWeave(), directors = new WeakMap();
  renderer.domElement.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  const directorOf = (score) => { if (!directors.has(score)) directors.set(score, createDirector(score)); return directors.get(score); };

  /** His smoke: a wavering line that pulls itself straight, and is then a thread like any other. */
  function smoke(g, [x, y], px, beat, drag) {
    const t = beat / SECOND, top = -20 * px; g.save(); g.strokeStyle = inkOf('white'); g.lineJoin = g.lineCap = 'round';
    for (const [n, w] of [[0, 2.6], [1, 1.8]]) { g.lineWidth = w * px * (1 + 0.5 * drag); g.beginPath(); for (let s = 0; y - s * 9 * px > top; s++) { const rise = s * 9, loose = Math.min(1, rise / 40) * Math.exp(-rise / (n ? 150 : 190)), at = x + px * (n ? 7 : 0) * Math.min(1, rise / 90) + px * loose * (15 * Math.sin(rise * 0.045 - t * 2.4 + n) + 9 * Math.sin(rise * 0.021 - t * 1.3 + n * 2)); g[s ? 'lineTo' : 'moveTo'](at, y - rise * px); } g.stroke(); }
    g.restore();
  }

  function draw(score, beat, { amount = 'lines' } = {}) {
    const { width: W, height: H } = canvas, a = AMOUNTS[amount], unit = Math.min(W, H) / 720, tall = W < H * 0.95, plan = directorOf(score).plan(beat, { tall }), t = beat / SECOND;
    const kick = score.feel('kick', beat, 0.07), snare = score.feel('snare', beat, 0.07), tear = score.feel('tear', beat, 0.28), last = score.feel('crash', beat, 0.12), knock = Math.floor(t * 30), quiet = plan.quiet ? 0 : 1;
    const jolted = (v) => ({ ...v, x: v.x + a.jolt * quiet * (0.008 * snare * (knock % 2 ? 1 : -1) + 0.02 * tear * (hash(knock) - 0.5)), y: v.y - a.jolt * quiet * (0.012 * kick + 0.02 * tear * (hash(knock + 9) - 0.5)), k: v.k * (1 + a.jolt * quiet * (0.025 * kick + 0.10 * tear)) });
    let marks = null;
    const sheet = page.print(plan, W, H, (g, view) => {
      const then = view.beat ?? beat, held = him.play(score, then), v = view.beat === undefined ? jolted(view) : { ...view }; if (v.aim) { const from = { eyes: [0, 1.524, 0.067], mouth: [0, 1.455, 0.087] }[v.aim], off = held[v.aim].map((q, i) => q - from[i]); v.at = v.at.map((q, i) => q + off[i]); v.look = v.look.map((q, i) => q + off[i]); }
      if (W !== renderer.domElement.width || H !== renderer.domElement.height) renderer.setSize(W, H, false);
      place.fromArray(viewOf(v)).invert().decompose(camera.position, camera.quaternion, size); camera.projectionMatrix.fromArray(projectionOf(v, W / H, 0.04, 40)); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); renderer.render(him.scene, camera);
      const to = lens(v, W, H), on = (p) => { const q = to(p); return q && [q[0] / unit, q[1] / unit]; }, mid = on(held.chest) ?? [W / unit / 2, H / unit / 2];
      if (v.clip) { g.save(); g.beginPath(); g.rect(v.clip[0] * W, v.clip[1] * H, v.clip[2] * W, v.clip[3] * H); g.clip(); }
      if (plan.smoke && held.ember) { const e = to(held.ember); if (e && e[0] > 0 && e[0] < W) smoke(g, e, unit, beat, held.drag); }
      g.drawImage(renderer.domElement, 0, 0);
      if (held.drag > 0.05 && held.ember) { const e = to(held.ember); if (e) { g.fillStyle = inkOf('orange'); g.beginPath(); g.arc(e[0], e[1], Math.max(1.5 * unit, e[2] * 0.0040 * (0.8 + 0.5 * held.drag)), 0, 7); g.fill(); } }
      if (v.clip) g.restore();
      if (view.beat === undefined) marks = { x: mid[0], y: mid[1], ...Object.fromEntries(['footL', 'footR', 'handL', 'handR'].map((n) => [n, on(held[n])])) };
    });
    const threads = weave(score, beat, { wide: W / unit, high: H / unit, marks, tide: plan.tide, much: quiet * a.much, bound: plan.bound ? him.play(score, beat).bound : 0 });
    pencils.draw(sheet, threads, { unit, boil: Math.floor(t * a.boil + 1e-6) % 4, woven: plan.woven, split: a.split ? 1.5 + 10 * Math.max(0.5 * kick, 0.6 * snare, tear, last) : 0 });
    return plan;
  }
  return { canvas, him, draw, page, reset: () => page.reset(), director: directorOf };
}
