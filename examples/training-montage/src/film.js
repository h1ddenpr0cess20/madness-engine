/** The film, worked out from the clock alone: `seek(t)` draws the moment `t`, whatever was drawn before . */
import { createCaptain } from './captain.js';
import { drawBehind, drawMarks } from './marks.js';
import { axes, hash, lens } from './montage.js';
import { createPress } from './press.js';
import { plan as planOf, INNER } from './scenes.js';
import { BPM, EVENTS, feel, LENGTH, PAGES, SCENES, spinAt } from './score.js';
import { renderSound } from './sound.js';

const SECOND = 60 / BPM, rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const INK = { cream: '#f7edda', clay: '#e2683c', black: '#0e0b16' };
/** How much is done to it: { marks, slip (how far out of register), jolt, boil (new drawings a second) }. */
export const AMOUNTS = { clean: { marks: 0, slip: 0.6, jolt: 0, boil: 0 }, lines: { marks: 1, slip: 1, jolt: 1, boil: 12 }, fried: { marks: 1, slip: 7, jolt: 2.2, boil: 15 } };

export async function createFilm(canvas, { textureSize } = {}) {
  const captain = await createCaptain({ textureSize }), press = createPress(), g = canvas.getContext('2d', { alpha: false });
  const spot = (blows, i) => captain.contact(blows, blows[i]);
  let amount = 'lines', posed = null;
  function seek(t) {
    const beat = Math.min(LENGTH - 1e-4, Math.max(0, t / SECOND)), a = AMOUNTS[amount], W = canvas.width, H = canvas.height, plan = planOf(beat, { aspect: W / H, spot }), paper = PAGES[plan.page], colors = { ...INK, ray: '#fbd06c', sun: '#f8b62d', rise: '#fde0a0' };
    const inks = { cream: rgb(INK.cream), clay: rgb(INK.clay), black: rgb(INK.black), shadow: rgb(paper.shadow) }, seed = Math.floor(t * a.boil + 1e-6), shake = Math.floor(t * 30), unit = Math.min(W, H) / 1080, spin = spinAt(beat);
    const blow = feel(['blow', 'finish', 'thud'], beat, 0.07) * a.jolt, step = feel(['push', 'rope'], beat, 0.07) * a.jolt, zoom = 0.045 * feel(['blow', 'finish'], beat, 0.1) * a.jolt;
    const lands = EVENTS.filter((e) => Math.abs(e.beat - beat) < 2 && (e.scene === plan.scene || e.kind === 'finish'));
    // The whole page is knocked, and him with it.
    const jolt = { x: 0.011 * blow * (shake % 2 ? 1 : -1), y: 0.011 * step + 0.006 * blow, turn: 0.006 * blow * (hash(shake) - 0.5) }, size = Math.min(W, H);
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = paper.paper; g.fillRect(0, 0, W, H);
    g.translate(W / 2 + jolt.x * size, H / 2 + jolt.y * size); g.rotate(jolt.turn); g.translate(-W / 2, -H / 2);
    drawBehind(g, W, H, plan, beat, colors);
    for (const view of plan.views) {
      const v = { ...view, k: view.k * (1 + zoom) }, state = { spin, ...view.state }, [right, up, back] = axes(v), pose = JSON.stringify(state);
      if (pose !== posed) { captain.play(state); posed = pose; }
      // The light goes with the camera, high on one side, so that he is always modeled and never flat.
      const key = right.map((r, i) => -0.62 * r + 0.55 * up[i] + 0.5 * back[i] + (i === 1 ? 0.25 : 0)), slip = a.slip * (1 + 2.5 * blow);
      const flash = a.jolt > 0 && lands.some((e) => e.kind === 'finish' && beat >= e.beat && (beat - e.beat) * SECOND < 0.05), flat = view.flat === undefined ? null : rgb([INK.black, '#8c4cc9', INK.cream, '#8c4cc9'][view.flat]);
      g.drawImage(press.print(captain.scene, v, W, H, { inks, key, flat, boil: seed % 64, slip: [1.4 * slip, 1.0 * slip], line: Math.max(0.9, 1.7 * Math.min(1, view.k + 0.25)), flash }), 0, 0);
      if (!view.still && !flat) drawMarks(g, { to: lens(v, W, H), beat, seed, lands, state, captain, colors, amount: a.marks, unit });
    }
  }
  let made = null;
  return {
    canvas, captain, seek, duration: LENGTH * SECOND,
    cuts: SCENES.flatMap((s) => [0, ...(INNER[s.name] ?? [])].map((b) => (s.from + b) * SECOND)),
    set amount(name) { amount = name; }, get amount() { return amount; },
    /** The sound of all of it, an AudioBuffer, made once. */
    music: (rate = 48000) => (made ??= renderSound(rate)),
    async sound(rate) { const b = await this.music(rate); return [b.getChannelData(0), b.getChannelData(1)]; },
  };
}
