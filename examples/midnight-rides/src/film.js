/** A film: the picture at any moment of its score, worked out from the beat alone. */
import { createMontage, hash } from './montage.js';
import { createPage } from './page.js';
import { createPress } from './press.js';
import { renderSound } from './sound.js';

/** How much is done to the picture: { marks, jolt, boil (new drawings a second), wet, split (how far red comes away from the rest) }. */
export const AMOUNTS = { clean: { marks: 0, jolt: 0, boil: 0, wet: 1 }, lines: { marks: 1, jolt: 1, boil: 12, wet: 1 }, fried: { marks: 1.4, jolt: 1.9, boil: 15, wet: 1, split: 1 } };

/** A tape played too often: red slides off the other colors, more on every hit, and on the biggest the picture tears. */
function createFry(canvas) {
  const g = canvas.getContext('2d'), plates = ['#f00', '#0ff'].map((ink) => { const c = document.createElement('canvas'); return { ink, c, p: c.getContext('2d') }; });
  return (hit, big, seed) => {
    const { width: W, height: H } = canvas, d = W * (0.0022 + 0.009 * hit) * (0.8 + 0.4 * hash(seed)), rise = d * 0.5 * (hash(seed + 7) - 0.5);
    for (const { ink, c, p } of plates) {
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      p.globalCompositeOperation = 'copy'; p.drawImage(canvas, 0, 0);
      if (big > 0.1) { p.globalCompositeOperation = 'source-over'; for (let i = 0; i < 7; i++) { const y = Math.floor(hash(seed * 3.1 + i) * H), h = Math.ceil(H * (0.01 + 0.07 * hash(seed * 1.7 + i + 40))), x = Math.round(W * 0.12 * big * (hash(seed + i * 9) - 0.5)); p.drawImage(canvas, 0, y, W, h, x, y, W, h); } }
      p.globalCompositeOperation = 'multiply'; p.fillStyle = ink; p.fillRect(0, 0, W, H);
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    // (Drawn a hair larger, so that no edge of the page is left bare.)
    plates.forEach(({ c }, i) => { const x = i ? d : -d, y = i ? rise : -rise; g.drawImage(c, x - d, y - d, W + 2 * d, H + 2 * d); }); g.restore();
  };
}

export async function createFilm(canvas, make, options = {}) {
  const { score } = make, { second } = score, montage = createMontage(make), press = await createPress({ shadows: make.shadows, near: make.near, far: make.far }), shot = await make.create(press, options), page = createPage(canvas, { paper: make.paper, copies: 7 }), fry = createFry(canvas);
  press.canvas.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  function draw(beat, { amount = 'lines' } = {}) {
    const a = AMOUNTS[amount], plan = montage.plan(beat, { tall: canvas.width < canvas.height }), seed = Math.floor(beat * second * a.boil + 1e-6), feel = (kinds, tau) => score.feel(kinds, beat, tau), shake = Math.floor(beat * second * 30);
    // A knock moves the picture on the page, and turns it a little.
    const down = feel(['kick', 'big'], 0.07) * a.jolt, across = feel(['snare', 'big'], 0.07) * a.jolt, near = 1 + 0.035 * feel(['kick'], 0.09) * a.jolt + 0.07 * feel(['big'], 0.2) * a.jolt;
    const view = (v) => ({ ...v, x: v.x + 0.008 * across * (shake % 2 ? 1 : -1), y: v.y - 0.010 * down, roll: (v.roll ?? 0) + 0.008 * across * (hash(shake) - 0.5), k: v.k * near });
    page.print(plan, (g, v, W, H) => shot.draw(g, view(v), W, H, { plan, beat, feel, amount: a, unit: Math.min(W, H) / 1080, seed }), { under: shot.under && ((g, W, H) => shot.under(g, W, H, { plan, beat, feel, amount: a, seed })) });
    if (a.split) fry(Math.min(1.5, feel(['kick', 'snare', 'big', 'ho'], 0.14)), Math.min(1, feel(['big'], 0.22)), seed);
    return { ...plan, paper: plan.paper ?? make.paper };
  }
  let made = null;
  return {
    canvas, make, score, subject: shot.subject, draw, amount: 'lines', duration: montage.beats * second,
    get cuts() { let i = -1; return montage.cuts.flatMap((c) => { const inner = make.inner[make.reel[++i][0]] ?? []; return [c, ...inner.map((b) => c + b)]; }).map((b) => b * second); },
    reset() { page.reset(); },
    seek(t) { return draw(Math.max(0, t / second), { amount: this.amount }); },
    async sound(rate = 48000) { const b = await (made ??= renderSound(make, this.duration, rate)); return [b.getChannelData(0), b.getChannelData(1)]; },
  };
}
