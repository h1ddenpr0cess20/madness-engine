/** The picture, worked out from the beat alone: `draw(beat)` draws that moment of the night, whatever was drawn before. */
import { hash, lens } from './montage.js';
import { INNER, plan as planOf, waiting } from './scenes.js';
import { BPM, clockAt, createScore, LENGTH, ON, SECOND } from './score.js';
import { PAPER } from './look.js';
import { renderSound } from './sound.js';
import { createStage } from './stage.js';
import { TV } from './room.js';

/** How much is done to it: { boil (new grain, a second), jolt, slip (its colors out of register, thousandths of the page) }. */
export const AMOUNTS = { clean: { boil: 0, jolt: 0, slip: 0 }, smoky: { boil: 12, jolt: 1, slip: 0 }, fried: { boil: 12, jolt: 1.6, slip: 2.4 } };
/** How hard the page is knocked by each thing. */
const KNOCK = { snap: 0.7, light: 0.3, door: 1, shut: 1, off: 1, click: 0.22, spark: 0.15 };
/** Which of a clock's seven bars each figure has. */
const FIGURES = [0b1110111, 0b0100100, 0b1011101, 0b1101101, 0b0101110, 0b1101011, 0b1111011, 0b0100101, 0b1111111, 0b1101111];

const sheet = () => { const c = document.createElement('canvas'); return { c, g: c.getContext('2d') }; };

/** `score` is the night; `seconds` how much of it `seek` and `sound` are of. */
export async function createFilm(canvas, { score = createScore(), seconds = LENGTH * SECOND, tape = null } = {}) {
  const stage = await createStage(), g = canvas.getContext('2d', { alpha: false }), front = sheet(), air = sheet(), spare = sheet();
  stage.canvas.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));

  /** The lights of `shown` (what `stage.view` gave) as the page has them. */
  function glows(shown, W, H) {
    const to = lens(shown.eye, W, H), out = [];
    for (const l of shown.light.glow) { const p = to(l.at); if (!p) continue; const q = l.way && to(l.at.map((v, i) => v + l.way[i] * 0.4)), d = q && [q[0] - p[0], p[1] - q[1]], n = d && Math.hypot(...d); out.push({ x: (p[0] / W) * 2 - 1, y: 1 - (p[1] / H) * 2, range: Math.min(2.4, (l.range * p[2]) / (H / 2)), color: l.color, way: n > 4 ? d.map((v) => v / n) : null, wide: 0.5 }); }
    return out;
  }
  /** The clock by his bed, wherever he is: lit red bars, `x`, `y` its right-hand top. */
  function clock(g, text, x, y, h) {
    const w = h * 0.52, t = h * 0.105, gap = h * 0.24; let left = x; g.fillStyle = '#e8402c';
    for (const ch of [...text].reverse()) {
      if (ch === ':') { left -= t * 1.2; for (const q of [0.32, 0.68]) g.fillRect(left, y + h * q - t / 2, t, t); left -= gap; continue; }
      left -= w; const on = FIGURES[Number(ch)], bars = [[t, 0, w - 2 * t, t], [0, t, t, h / 2 - 1.5 * t], [w - t, t, t, h / 2 - 1.5 * t], [t, h / 2 - t / 2, w - 2 * t, t], [0, h / 2 + t / 2, t, h / 2 - 1.5 * t], [w - t, h / 2 + t / 2, t, h / 2 - 1.5 * t], [t, h - t, w - 2 * t, t]], bits = [1, 2, 4, 8, 16, 32, 64];
      bars.forEach(([a, b, c, d], i) => { if (on & bits[i]) g.fillRect(left + a, y + b, c, d); }); left -= gap;
    }
  }

  /** `beat` null: he is waiting, `wall` seconds in. */
  function draw(beat, { amount = 'smoky', wall = 0 } = {}) {
    const a = AMOUNTS[amount], W = canvas.width, H = canvas.height, idle = beat === null, s = idle ? wall : beat * SECOND, plan = idle ? waiting(wall, H > W) : planOf(score, beat, { tall: H > W }), pixel = Math.min(W, H) / 1080, ink = { boil: Math.floor(s * a.boil + 1e-6) % 64, pixel };
    const dim = 1 - (plan.dark ?? 0), paper = PAPER.map((v) => v * (0.25 + 0.75 * dim)), lands = idle ? [] : score.near(beat, 3).filter((e) => e.beat <= beat + 1e-6);
    let knock = 0; for (const e of lands) if (KNOCK[e.kind]) knock = Math.max(knock, KNOCK[e.kind] * Math.exp(((e.beat - beat) * SECOND) / 0.085)); knock *= a.jolt;
    const shake = Math.floor(s * 24 + 1e-4), zoom = 1 + 0.030 * knock, behind = { paper, time: Math.floor(s * 12 + 1e-4) / 12, ...ink, thick: 1.0 };
    for (const p of [front, air, spare]) if (p.c.width !== W || p.c.height !== H) { p.c.width = W; p.c.height = H; }
    const f = front.g; f.setTransform(1, 0, 0, 1, 0, 0); f.globalCompositeOperation = 'source-over'; f.globalAlpha = 1; f.clearRect(0, 0, W, H);
    if (plan.special === 'droste') droste(f, plan, W, H, behind, ink);
    else {
      let first = null;
      if (plan.special === 'mirror') {
        // One half of it, and the same half again the other way about.
        const half = W >= H ? [W / 2, H] : [W, H / 2], shown = first = stage.view(plan.views[0], W, H, ink); void shown;
        for (const flip of [false, true]) { f.save(); f.beginPath(); if (W >= H) { if (flip) { f.translate(W, 0); f.scale(-1, 1); } f.rect(0, 0, half[0], H); } else { if (flip) { f.translate(W, 0); f.scale(-1, 1); } f.rect(0, 0, W / 2, H); } f.clip(); f.drawImage(stage.canvas, 0, 0); f.restore(); }
      } else for (const v of plan.views) { const shown = stage.view({ ...v, k: v.k * zoom }, W, H, ink); first ??= shown; if (plan.views.length > 1 && first !== shown) first.more = [...(first.more ?? []), shown]; f.drawImage(stage.canvas, 0, 0); }
      const spots = first ? [first, ...(first.more ?? [])].flatMap((q) => glows(q, W, H)) : [];
      stage.page(W, H, { ...behind, glow: plan.special === 'mirror' ? [] : spots }); f.globalCompositeOperation = 'destination-over'; f.drawImage(stage.canvas, 0, 0); f.globalCompositeOperation = 'source-over';
    }
    if (plan.clock) { const h = Math.max(15, Math.min(W, H) * 0.040), m = Math.min(W, H) * 0.075; clock(f, idle ? '3:07' : clockAt(beat), W - m, score.cut === 'reel' ? Math.max(m, H * 0.17) : m, h); }
    if (plan.fade > 0) { f.globalAlpha = Math.min(1, plan.fade); f.fillStyle = '#000'; f.fillRect(0, 0, W, H); f.globalAlpha = 1; }
    // The page is knocked, all of it.
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#020403'; g.fillRect(0, 0, W, H);
    const size = Math.min(W, H), jx = 0.009 * knock * (shake % 2 ? 1 : -1) * size, jy = 0.007 * knock * (hash(shake) - 0.3) * size, over = 1 + 0.02 * Math.min(1, knock);
    g.setTransform(over, 0, 0, over, W / 2 * (1 - over) + jx, H / 2 * (1 - over) + jy);
    if (a.slip) slipped(front.c, W, H, a.slip * (1 + 2.5 * knock) * size / 1000, s); else g.drawImage(front.c, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    return plan;
  }
  /** Like a tape played too often: the red one way, the rest the other, and a strip of it going up that does not follow. */
  function slipped(from, W, H, by, s) {
    const q = spare.g; g.globalCompositeOperation = 'lighter';
    for (const [dye, x] of [['#ff0000', -by], ['#00ffff', by]]) { q.globalCompositeOperation = 'copy'; q.drawImage(from, 0, 0); q.globalCompositeOperation = 'multiply'; q.fillStyle = dye; q.fillRect(0, 0, W, H); g.drawImage(spare.c, x, 0); }
    g.globalCompositeOperation = 'source-over'; const y = Math.floor(H * (1.1 - ((s * 0.11) % 1.3))), h = Math.floor(H * 0.022); if (y > 0 && y + h < H) for (let i = 0; i < 4; i++) g.drawImage(from, 0, y + (i * h) / 4, W, h / 4, by * (4 + 6 * hash(i + Math.floor(s * 12))), y + (i * h) / 4, W, h / 4);
  }
  /** Him, watching a television with him on it, watching. `plan.turns`: how many of them the page has gone into. */
  function droste(f, plan, W, H, behind, ink) {
    const v = plan.view, to = lens(v, W, H), z = TV.at[2] - 0.022, a = to([TV.at[0] + TV.w / 2, TV.at[1] + TV.h / 2, z]), b = to([TV.at[0] - TV.w / 2, TV.at[1] - TV.h / 2, z]);
    const box = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }, q = Math.min(box.w / W, box.h / H), mid = [box.x + box.w / 2, box.y + box.h / 2], turned = Math.floor(plan.turns), fix = [(mid[0] - (q * W) / 2) / (1 - q), (mid[1] - (q * H) / 2) / (1 - q)], turn = plan.turns % 1;
    for (let n = 0; n < 5; n++) {
      const s = q ** (n - turn), px = (x) => fix[0] + (x - fix[0]) * s, py = (y) => fix[1] + (y - fix[1]) * s; if (s * H < 6) break;
      // The same place on the page, that much nearer.
      const cx = px((W / 2) * (1 + v.x)), cy = py((H / 2) * (1 - v.y)), m = n + turned, channel = ON[(ON.indexOf(v.state.tv) + m) % ON.length], view = { ...v, state: { ...v.state, tv: channel, since: 9 }, k: v.k * s, x: (cx / W) * 2 - 1, y: 1 - (cy / H) * 2 };
      f.save();
      if (n) { const o = q ** (n - 1 - turn), at = (x, y) => [fix[0] + (x - fix[0]) * o, fix[1] + (y - fix[1]) * o], [l, t] = at(box.x, box.y); f.beginPath(); f.roundRect(l, t, box.w * o, box.h * o, box.w * o * 0.03); f.clip(); f.fillStyle = '#000'; f.fillRect(l, t, box.w * o, box.h * o); f.beginPath(); f.rect(px(0), py(0), W * s, H * s); f.clip(); }
      const shown = stage.view(view, W, H, ink); spare.g.globalCompositeOperation = 'copy'; spare.g.drawImage(stage.canvas, 0, 0);
      { const glow = glows({ ...shown, eye: { ...shown.eye, k: v.k, x: v.x, y: v.y } }, W, H); for (const l of glow) { l.color = l.color.map((q) => q * 1.9); l.range *= 1.3; } stage.page(W, H, { ...behind, paper: PAPER.map((q) => q * 1.5), glow }); air.g.globalCompositeOperation = 'copy'; air.g.drawImage(stage.canvas, 0, 0); }
      f.drawImage(air.c, px(0), py(0), W * s, H * s); f.drawImage(spare.c, 0, 0);
      if (n) { f.fillStyle = 'rgba(0,0,0,0.20)'; const row = Math.max(2, (box.h * q ** (n - 1 - turn)) / 110), top = Math.max(0, py(0)), end = Math.min(H, py(H)); for (let y = top - (top % (2 * row)); y < end; y += 2 * row) f.fillRect(0, y, W, row); }
    }
    // (Every clip was inside the one before it.)
    for (let i = 0; i < 6; i++) f.restore();
  }
  let made = null;
  const film = {
    canvas, stage, draw, get score() { return score; }, set score(v) { score = v; }, amount: 'smoky', duration: seconds, bpm: BPM,
    seek: (t) => draw(Math.min(seconds / SECOND - 1e-4, Math.max(0, t / SECOND)), { amount: film.amount }),
    get cuts() { score.sceneAt(seconds / SECOND); return score.scenes.filter((v) => v.from * SECOND < seconds).flatMap((v) => [0, ...(INNER[v.name] ?? []).filter((b) => v.from + b < v.to)].map((b) => (v.from + b) * SECOND)); },
    reset() {},
    async sound(rate = 48000) { const b = await (made ??= renderSound(score, rate, seconds, tape)); return [b.getChannelData(0), b.getChannelData(1)]; },
  };
  return film;
}
