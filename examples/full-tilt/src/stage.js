/** The stage: the two of them on nothing, and one view at a time of whichever is wanted. What is drawn has no page behind it. */
import * as GFX from 'madness-engine/gfx';
import { Renderer } from '../../../src/gfx/renderer.js';
import { WebGLBackend } from '../../../src/gfx/webgl.js';
import { axes } from './montage.js';
import { createRider } from './riders.js';

export async function createStage() {
  const canvas = document.createElement('canvas'), renderer = new Renderer(new WebGLBackend(canvas, { antialias: true }), canvas), scene = new GFX.Scene(), camera = new GFX.PerspectiveCamera(40, 1, 0.03, 120);
  renderer.setPixelRatio(1); canvas.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  const [black, white] = await Promise.all(['black', 'white'].map(createRider)), riders = { black, white }; scene.add(black.all, white.all); camera.matrixAutoUpdate = false;
  let ratio = 0; const posed = {}, named = (o, re) => { for (let q = o; q && q !== scene; q = q.parent) if (re.test(q.name)) return true; return false; };
  /** Everything but what `only` names (or just what `hide` names) put out of sight; gives what brings it back. */
  function part({ only, hide }) { const gone = []; if (only || hide) scene.traverse((o) => { if (o.geometry && o.visible && (hide ? named(o, hide) : !named(o, only))) { o.visible = false; gone.push(o); } }); return () => { for (const o of gone) o.visible = true; }; }
  return {
    canvas, riders, scene,
    /** Draws view `v` (montage.js) of the riders in `cast` ({ black: state, white: state }), `pixel` the size of a dot, W by H; `only` or `hide` some of what they have, by name. */
    view(v, cast, W, H, { pixel = 1, only, hide } = {}) {
      if (ratio !== pixel) { ratio = pixel; for (const r of [black, white]) r.him.setDrawing('manga', { pixelRatio: pixel }); posed.black = posed.white = null; }
      this.set(cast);
      if (canvas.width !== W || canvas.height !== H) renderer.setSize(W, H, false);
      const [right, up, back] = axes(v), k = v.k ?? 1; camera.fov = v.fov; camera.aspect = W / H; camera.updateProjectionMatrix(); const e = camera.projectionMatrix.elements; e[0] *= k; e[5] *= k; e[8] = -(v.x ?? 0); e[9] = -(v.y ?? 0); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.matrix.set(right[0], up[0], back[0], v.at[0], right[1], up[1], back[1], v.at[1], right[2], up[2], back[2], v.at[2], 0, 0, 0, 1); camera.matrixWorldNeedsUpdate = true; camera.updateMatrixWorld(true);
      const whole = part({ only, hide }); renderer.render(scene, camera); whole(); return canvas;
    },
    /** Puts them where `cast` has them; whoever is not in it is not there. */
    set(cast) { for (const n of ['black', 'white']) { const q = cast[n]; riders[n].all.visible = Boolean(q); if (!q) continue; const { x, z, heading, rolled, ...held } = q, key = JSON.stringify(held); if (key !== posed[n]) { riders[n].move({}); riders[n].pose(held); posed[n] = key; } riders[n].move({ x, z, heading, rolled }); } },
  };
}
