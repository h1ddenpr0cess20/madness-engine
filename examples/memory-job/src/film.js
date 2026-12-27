/** The picture, worked out from the score and the beat alone: the same moment of the same fight is always the same drawing, whatever was drawn before it. */
import { axes, createPress } from 'madness-engine/print';
import { createCast, hash, TAU } from './cast.js';
import { CUT, PAPER, told } from './cut.js';
import { createScenes, HELD } from './scenes.js';
import { BEAT } from './score.js';

/** Where a point of the scene is on the page: [x, y, how many pixels a meter is there], or null behind the lens. */
export function lens(view, W, H) {
  const [r, u, b] = axes(view), f = ((view.k ?? 1) * H) / 2 / Math.tan((view.fov * TAU) / 720), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  return (p) => { const d = p.map((v, i) => v - view.at[i]), z = -dot(b, d); return z < 0.05 ? null : [(W / 2) * (1 + (view.x ?? 0)) + (f * dot(r, d)) / z, (H / 2) * (1 - (view.y ?? 0)) - (f * dot(u, d)) / z, f / z]; };
}
/** How much paper flies. */
const AMOUNTS = { clean: 0, torn: 1, wild: 2 };

export async function createFilm(canvas, { textureSize } = {}) {
  const cast = await createCast({ textureSize }), press = createPress({ finish: CUT }), scenes = createScenes(cast), g = canvas.getContext('2d', { alpha: false }), sheets = new Map(), kept = new Map();
  press.canvas.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  /** Prints one view, W by H, on the press. */
  function print(view, W, H) {
    const [right, up, back] = axes(view), k = view.key ?? [-0.6, 0.6, 0.4], key = right.map((r, i) => k[0] * r + k[1] * up[i] + k[2] * back[i]), narrow = Math.min(1, W / H / 1.3);
    return press.print(cast.scene, { ...view, k: (view.k ?? 1) * (view.whole ? 1 : narrow) }, W, H, { inks: {}, key, middle: view.middle ?? [0, 1, 0], reach: view.reach ?? 2.2, told: told(view) });
  }
  const pose = (view) => { cast.clear(); view.pose(); cast.scene.updateMatrixWorld(true); };
  function copy(c, view, W, H) { c.width = W; c.height = H; pose(view); c.getContext('2d').drawImage(print({ whole: true, ...view }, W, H), 0, 0); return c; }
  const sheet = (name) => { let c = sheets.get(name); if (!c) sheets.set(name, (c = document.createElement('canvas'))); return c; };
  /** One that never moves: printed once, and kept until many others have been. */
  function keep(name, w, h, view) { const id = `${name} ${w} ${h}`; let c = kept.get(id); if (c) kept.delete(id); else { c = kept.size > 26 ? kept.values().next().value : document.createElement('canvas'); if (kept.size > 26) kept.delete(kept.keys().next().value); copy(c, view, w, h); } kept.set(id, c); return c; }

  /** `score` at `beat`; `idle`, the two of them before it starts. */
  function draw(score, beat, { camera = 'auto', amount = 'torn', idle = false } = {}) {
    const W = canvas.width, H = canvas.height, scene = idle ? null : score.sceneAt(beat), stills = new Set(), size = Math.min(W, H), narrow = Math.min(1, W / H / 1.3), much = AMOUNTS[amount] ?? 1;
    const env = { W, H, amount: much, held: HELD[camera] ?? null, keep, still: keep,
      // One drawing to a name and a moment, however many times it is put down.
      sprite(name, w, h, view) { const c = sheet(name); if (!stills.has(name)) { stills.add(name); copy(c, view, w, h); } return c; },
    };
    const plan = idle ? scenes.stare({ W, H }) : scenes.plan(scene, beat, env), jolt = idle || !much ? 0 : score.feel(beat, 0.075) * (much > 1 ? 1.5 : 1), n = Math.floor(beat * BEAT * 30), flip = !idle && scene.trick && scene.name !== 'home' && scene.side < 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = PAPER[plan.page]; g.fillRect(0, 0, W, H);
    if (flip) { g.translate(W, 0); g.scale(-1, 1); }
    // The whole page is knocked, not only what is on it.
    g.translate(W / 2 + 0.013 * size * jolt * (n % 2 ? 1 : -1), H / 2 + 0.011 * size * jolt * (hash(n) - 0.3)); g.rotate(0.008 * jolt * (hash(n + 5) - 0.5)); g.scale(1 + 0.03 * jolt, 1 + 0.03 * jolt); g.translate(-W / 2, -H / 2);
    plan.under?.(g, W, H);
    for (const view of plan.views) {
      pose(view); const to = lens({ ...view, k: (view.k ?? 1) * (view.whole ? 1 : narrow) }, W, H); g.save();
      if (view.clip) { const p = view.clip(W, H); g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip(); g.fillStyle = PAPER[view.paper]; g.fillRect(-W, -H, 3 * W, 3 * H); }
      view.under?.(g, to, W, H); g.drawImage(print(view, W, H), 0, 0); view.over?.(g, to, W, H); g.restore();
    }
    return { scene, page: PAPER[plan.page] };
  }
  return { canvas, cast, scenes, draw };
}
