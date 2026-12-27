/** The stage: him, his rooms and the air, and one view of them at a time. */
import * as GFX from 'madness-engine/gfx';
import { Renderer } from '../../../src/gfx/renderer.js';
import { WebGLBackend } from '../../../src/gfx/webgl.js';
import { give } from './build.js';
import { createHim, DRAWN } from './him.js';
import { createLook, linear, PAPER } from './look.js';
import { axes, hash, mix } from './montage.js';
import { createRoom, DESK, FRIDGE, TV } from './room.js';
import { CHANNELS, drawPC, drawTV } from './screens.js';
import { createSmoke } from './smoke.js';

const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dim = (c, k) => c.map((v) => v * k);
/** How he sits on what he sits on. */
export const SITS = { couch: [{ act: 'tv' }, { act: 'tv', sink: 1, nod: 1 }], desk: [{ act: 'desk' }, { act: 'desk', slump: 1 }], bed: [{ act: 'ball' }] };
/** One stage: him, his things, the air. `view(v, W, H)` draws one view of one state, with nothing behind it; `page(...)` what is behind. */
export async function createStage() {
  const canvas = document.createElement('canvas'), renderer = new Renderer(new WebGLBackend(canvas, { antialias: true }), canvas), look = createLook(), him = createHim(look), room = createRoom(look), smoke = createSmoke(look);
  renderer.setPixelRatio(1);
  const scene = new GFX.Scene(), back = new GFX.Scene(), camera = new GFX.PerspectiveCamera(40, 1, 0.03, 40), quad = new GFX.Mesh(new GFX.PlaneGeometry(2, 2), look.haze);
  quad.frustumCulled = false; back.add(quad); scene.add(room.all, him.root, smoke.group);
  // (Every seat has the shape of him in it.)
  for (const [set, states] of Object.entries(SITS)) for (const q of states) { him.play({ s: 1, ...q }); const on = him.skin(); for (const part of room.sets[set].children) if (part.soft?.length) give(part, on); }
  let posed = '', shown = '', held = null, ratio = 0; const traces = new Map(), M = new GFX.Matrix4();

  /** What lights him in state `q`, held as `h`: { lamp, lights, glow (what of it shows on the page: { at, color, range, way }) }. */
  function lit(q, h) {
    const s = Math.floor(q.s * DRAWN + 1e-4), wave = 0.86 + 0.14 * hash(s * 1.7 + 3), lights = [], glow = [];
    if (h.ember) lights.push({ at: h.ember, range: 0.045 + 0.06 * (q.burn ?? 0), color: dim(linear('#ff7a2c'), 0.35 + 1.5 * (q.burn ?? 0)) });
    if (h.set === 'couch' && q.tv !== undefined && q.tv !== null) { const off = q.off ?? -1, gone = off < 0 ? 1 : Math.exp(-off / 0.10), color = dim(linear(CHANNELS[q.tv].light), wave * gone); const at = add(TV.at, [0, 0, -0.10]); lights.push({ at, range: 1.75, color: dim(color, 2.0) }); glow.push({ at, color: dim(color, 0.42), range: 0.62, way: [0, 0, -1] }); }
    if (h.set === 'desk') { const color = linear('#a9c4d8'), at = add(DESK.screen, [0, 0, -0.06]); lights.push({ at, range: 0.62, color: dim(color, 1.15 * (0.96 + 0.04 * hash(s))) }); glow.push({ at, color: dim(color, 0.20), range: 0.50, way: [0, 0, -1] }); }
    if (h.set === 'fridge' && h.open > 0.02) { const k = Math.min(1, h.open * 1.4), color = linear('#cfe6dc'), at = [0.02, 1.12, FRIDGE.front + 0.16]; lights.push({ at, range: 0.75, color: dim(color, 1.15 * k) }); glow.push({ at: [0.02, 1.05, FRIDGE.front - 0.02], color: dim(color, 0.24 * k), range: 0.55, way: [0, 0, -1] }); }
    if (q.flame) { const color = linear('#ffa040'); lights.push({ at: add(h.flame, [0, 0.022, 0.012]), range: 0.115, color: dim(color, 2.3 * q.flame * wave) }); glow.push({ at: h.flame, color: dim(color, 0.20 * q.flame * wave), range: 0.26 }); }
    return { lamp: q.lamp ?? 1, lights, glow };
  }
  const stage = {
    canvas, him, room, look, renderer, scene, camera,
    /** Puts the stage in state `q` (a scene's, at its time), and gives how he is held. */
    set(q) {
      const s = Math.floor(q.s * DRAWN + 1e-4) / DRAWN, all = JSON.stringify([s, q]); if (all === shown) return held; shown = all;
      // (What is on, and what is lit, he does not move for.)
      const { tv, since, off, pc, lamp, flame, burn, out, loops, smoke, unlit, litAt, alone, id, bare, ...how } = q, key = JSON.stringify([how, s]); void [tv, since, off, pc, lamp, flame, burn, out, loops, smoke, unlit, litAt, alone, id, bare];
      if (key !== posed) { posed = key; held = him.play(q); }
      for (const [n, g] of Object.entries(room.sets)) g.visible = n === held.set && !q.alone; for (const o of Object.values(room.hand)) o.visible = false;
      if (held.set === 'couch') room.television.visible = !q.bare; if (held.set === 'couch') drawTV(room.tv, { name: q.tv ?? 'snow', t: s, since: q.since, off: q.off ?? (q.tv ? null : 9) });
      if (held.set === 'desk') drawPC(room.pc, { t: s, ...q.pc });
      if (held.set === 'fridge') room.door.rotation.y = held.open * FRIDGE.swing;
      for (const [n, [S, at, turn]] of Object.entries(held.carry ?? {})) { room.hand[n].visible = true; room.hand[n].matrix.copy(him.inHand(S, at, turn)); room.hand[n].matrixWorldNeedsUpdate = true; }
      for (const [n, { at, turn }] of Object.entries(held.free ?? {})) { room.hand[n].visible = true; room.hand[n].matrix.copy(M.makeRotationFromEuler(new GFX.Euler(...turn)).setPosition(...at)).premultiply(held.matrix); room.hand[n].matrixWorldNeedsUpdate = true; }
      if (held.flame) room.lid.rotation.z = mix(2.0, 0, held.snap);
      return held;
    },
    /** How it is lit: what the page behind is told too. */
    lit,
    view(v, W, H, { boil = 0, pixel = 1, thick = 1 } = {}) {
      const q = v.state, h = stage.set(q), light = lit(q, h), s = Math.floor(q.s * DRAWN + 1e-4) / DRAWN;
      const eye = { ...v, at: v.on ? add(v.at, onto(v, h)) : v.at, look: v.on ? add(v.look, onto(v, h)) : v.look }, [right, up, back_] = axes(eye), key = right.map((r, i) => -0.80 * r + 0.18 * up[i] + 0.57 * back_[i]);
      look.set({ boil, pixel, burn: h.ember && !q.unlit ? q.burn ?? 0 : -0.3, lamp: light.lamp, lights: light.lights, key, head: h.head, time: s, thick }); look.line.uniforms.uTall.value = H; look.line.uniforms.uWide.value = 1.25 * pixel * Math.min(1.5, Math.max(0.7, v.k ?? 1));
      if (ratio !== pixel) { ratio = pixel; him.him.setDrawing('noir', { pixelRatio: pixel }); posed = shown = ''; stage.set(q); }
      const seen = (f) => { const at = `${q.id ?? q.act}/${f}`; if (!traces.has(at)) { if (traces.size > 4000) traces.clear(); traces.set(at, him.trace(q.then ? { ...q, ...q.then(f / DRAWN), s: f / DRAWN } : { ...q, s: f / DRAWN })); } return traces.get(at); };
      const past = (b) => { const f = Math.floor(b * DRAWN + 1e-4), u = b * DRAWN - f, p = seen(f); if (u < 0.01 || !p) return p; const r = seen(f + 1); return r ? p.map((n, i) => mix(n, r[i], u)) : p; };
      smoke.lay({ s, eye: { at: eye.at, right, up }, from: h.ember && !q.unlit ? (b) => (b < (q.litAt ?? -99) ? null : past(b)) : null, out: (q.out ?? []).map((o, i) => ({ force: 1, seed: i + 1, at: h.mouth, way: h.face([0, -0.18, 1]).map((n) => n), ...o })), loops: (q.loops ?? []).map((o, i) => ({ speed: 0.9, size: 0.020, grow: 0.16, seed: i + 1.3, at: h.mouth, way: h.face([0, 0.02, 1]), ...o })), strong: q.smoke ?? 1, draft: q.draft ?? (h.cig !== 'lips' ? undefined : h.set === 'desk' ? /* (Off to his side and out over the keys: he leans over it.) */ add(h.face([-0.16, 0, 0]), [0, 0, 0.09]) : h.face([-0.15, 0, 0.08])), coal: h.ember && !q.unlit && s >= (q.litAt ?? -99) ? h.ember : null, burn: q.burn ?? 0, head: h.head, curl: h.set === 'desk' ? 0.75 : 1, flame: q.flame ? { at: h.flame, size: q.flame } : null });
      if (canvas.width !== W || canvas.height !== H) renderer.setSize(W, H, false);
      camera.fov = eye.fov; camera.aspect = W / H; camera.updateProjectionMatrix(); const e = camera.projectionMatrix.elements, k = v.k ?? 1; e[0] *= k; e[5] *= k; e[8] = -(v.x ?? 0); e[9] = -(v.y ?? 0); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      camera.matrixAutoUpdate = false; camera.matrix.set(right[0], up[0], back_[0], eye.at[0], right[1], up[1], back_[1], eye.at[1], right[2], up[2], back_[2], eye.at[2], 0, 0, 0, 1); camera.matrixWorldNeedsUpdate = true; camera.updateMatrixWorld(true);
      renderer.render(scene, camera);
      return { held: h, light, eye: { ...v, at: eye.at, look: eye.look } };
    },
    /** The air behind it all, lit by what is in `glow` ({ x, y (the page's, -1 to 1), range (half pages), color, way [x, y], cone }). */
    page(W, H, { glow = [], paper = PAPER, time = 0, boil = 0, pixel = 1, thick = 1, drift = [0, 0] }) {
      look.set({ boil, pixel, time, thick }); const u = look.haze.uniforms; u.uAspect.value = W / H; u.uPaper.value.set(...paper); u.uDrift.value.set(...drift);
      for (const i of [0, 1]) { const g = glow[i]; u[`uSpot${i}`].value.set(g?.x ?? 0, g?.y ?? 0, g?.range ?? 1, 0); u[`uDye${i}`].value.set(...(g?.color ?? [0, 0, 0])); } u.uWay.value.set(...(glow[0]?.way ?? [1, 0]), glow[0]?.wide ?? 0.6, glow[0]?.way ? 1 : 0);
      if (canvas.width !== W || canvas.height !== H) renderer.setSize(W, H, false);
      renderer.render(back, camera);
    },

  };
  const onto = (v, h) => (v.on === 'head' ? h.head : v.on === 'ember' ? h.ember : v.on === 'mouth' ? h.mouth : h.point(v.on));
  return stage;
}
