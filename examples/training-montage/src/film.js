/** The picture, worked out from the beat alone: `draw(beat)` draws that moment of the score, whatever was drawn before. */
import { createCaptain } from './captain.js';
import { drawBehind, drawMarks } from './marks.js';
import { axes, hash, lens } from './montage.js';
import { createPress, inkOf as rgb, INKS as INK, PAGES } from 'madness-engine/print';
import { cutsOf, INNER, plan as planOf, waiting } from './scenes.js';
import { BPM, createScore, LENGTH } from './score.js';
import { renderSound } from './sound.js';

const SECOND = 60 / BPM;
/** How much is done to it: { marks, slip (how far out of register), jolt, boil (new drawings a second) }. */
export const AMOUNTS = { clean: { marks: 0, slip: 0.6, jolt: 0, boil: 0 }, lines: { marks: 1, slip: 1, jolt: 1, boil: 12 }, fried: { marks: 1, slip: 4, jolt: 1.7, boil: 15 } };

/** `score` is what he does; `seconds` how much of it `seek` and `sound` are of, `music` what he trains to (music.js). */
export async function createFilm(canvas, { textureSize, score = createScore(), seconds = LENGTH * SECOND, music } = {}) {
  const captain = await createCaptain({ textureSize }), press = createPress(), g = canvas.getContext('2d', { alpha: false });
  const spot = (blows, i) => captain.contact(blows, blows[i]);
  let posed = null;
  press.canvas.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  /** `beat` null: he is waiting, `wall` seconds in. */
  function draw(beat, { amount = 'lines', angle = 'auto', wall = 0 } = {}) {
    const a = AMOUNTS[amount], W = canvas.width, H = canvas.height, idle = beat === null; if (idle) beat = wall / SECOND;
    const t = beat * SECOND, plan = idle ? waiting(beat, W / H) : planOf(score, beat, { aspect: W / H, spot, angle }), paper = PAGES[plan.page], colors = { ...INK, ray: '#fbd06c', sun: '#f8b62d', rise: '#fde0a0' };
    const inks = { cream: rgb(INK.cream), clay: rgb(INK.clay), black: rgb(INK.black), shadow: rgb(paper.shadow) }, seed = Math.floor(t * a.boil + 1e-6), shake = Math.floor(t * 30), unit = Math.min(W, H) / 1080, spin = idle ? 0 : score.spinAt(beat), feel = (...of) => (idle ? 0 : score.feel(...of));
    const blow = feel(['blow', 'finish', 'thud'], beat, 0.07) * a.jolt, step = feel(['push', 'rope', 'squat'], beat, 0.07) * a.jolt, zoom = 0.045 * feel(['blow', 'finish'], beat, 0.1) * a.jolt;
    const lands = idle ? [] : score.near(beat, 2).filter((e) => e.scene === plan.at || e.kind === 'finish');
    // The whole page is knocked, and him with it.
    const jolt = { x: 0.011 * blow * (shake % 2 ? 1 : -1), y: 0.011 * step + 0.006 * blow, turn: 0.006 * blow * (hash(shake) - 0.5) }, size = Math.min(W, H);
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = paper.paper; g.fillRect(0, 0, W, H);
    g.translate(W / 2 + jolt.x * size, H / 2 + jolt.y * size); g.rotate(jolt.turn); g.translate(-W / 2, -H / 2);
    drawBehind(g, W, H, plan, beat, colors);
    for (const view of plan.views) {
      const v = { ...view, k: view.k * (1 + zoom) }, state = { spin, ...view.state }, { blows, ...rest } = state, pose = JSON.stringify([rest, blows?.map((b) => [b.beat, b.move])]);
      if (pose !== posed) { captain.play(state); posed = pose; }
      if (v.face) { const h = captain.where('head'), by = [h[0], h[1] - 1.56, h[2] - 0.06].map((q) => q * 0.85); v.at = v.at.map((q, i) => q + by[i]); v.look = v.look.map((q, i) => q + by[i]); }
      const [right, up, back] = axes(v);
      // The light goes with the camera, high on one side, so that he is always modeled and never flat.
      const key = right.map((r, i) => -0.62 * r + 0.55 * up[i] + 0.5 * back[i] + (i === 1 ? 0.25 : 0)), slip = a.slip * (1 + 2.5 * blow);
      const flash = a.jolt > 0 && lands.some((e) => e.kind === 'finish' && beat >= e.beat && (beat - e.beat) * SECOND < 0.05), flat = view.flat === undefined ? null : rgb([INK.black, '#8c4cc9', INK.cream, '#8c4cc9'][view.flat]);
      g.drawImage(press.print(captain.scene, v, W, H, { inks, key, flat, boil: seed % 64, slip: [1.4 * slip, 1.0 * slip], line: Math.max(0.9, 1.7 * Math.min(1, view.k + 0.25)), flash }), 0, 0);
      if (!view.still && !flat) drawMarks(g, { to: lens(v, W, H), beat, seed, lands, state, captain, colors, amount: a.marks, unit });
    }
    return { ...plan, paper: paper.paper };
  }
  let made = null;
  const film = {
    canvas, captain, draw, get score() { return score; }, set score(s) { score = s; }, amount: 'lines', duration: seconds,
    seek: (t) => film.draw(Math.min(seconds / SECOND - 1e-4, Math.max(0, t / SECOND)), { amount: film.amount }),
    get cuts() { score.sceneAt(seconds / SECOND); return score.scenes.filter((s) => s.from * SECOND < seconds).flatMap((s) => [0, ...(s.name === 'cutup' ? cutsOf(s) : { three: [1, 2], stamps: [1, 2, 3] }[s.name] ?? INNER[s.name] ?? [])].map((b) => (s.from + b) * SECOND)); },
    async sound(rate = 48000) { const b = await (made ??= renderSound(score, rate, seconds, music)); return [b.getChannelData(0), b.getChannelData(1)]; },
  };
  return film;
}
