/** The picture, worked out from the beat alone: `draw(beat)` draws that moment of the night, whatever was drawn before. */
import * as GFX from 'madness-engine/gfx';
import { createCrosshatch, finely } from 'madness-engine/crosshatch';
import { createCaptain, ironed } from './captain.js';
import { createMarks } from './marks.js';
import { axes, lens } from './montage.js';
import { INNER, PAGES, plan as planOf, waiting } from './scenes.js';
import { createScore, LENGTH, SECOND } from './score.js';
import { renderSound } from './sound.js';

/** How much is done to it: { boil (new drawings a second), marks, jolt, weave (how much of its own the paper adds) }. */
export const AMOUNTS = { clean: { boil: 0, marks: 0, jolt: 0, weave: 0 }, drawn: { boil: 8, marks: 1, jolt: 1, weave: 0 }, fried: { boil: 12, marks: 1, jolt: 2, weave: 1 } };
const FPS = 24;

/** `score` is the night; `seconds` how much of it `seek` and `sound` are of. */
export async function createFilm(canvas, { textureSize, score = createScore(), seconds = LENGTH * SECOND, tape = null, most = 2 } = {}) {
  const captain = await createCaptain({ textureSize }), pencils = createCrosshatch(), marks = createMarks(), g = canvas.getContext('2d', { alpha: false }), nobody = new GFX.Scene();
  pencils.canvas.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  let posed = null;

  /** `beat` null: he is waiting, `wall` seconds in. */
  function draw(beat, { amount = 'drawn', wall = 0 } = {}) {
    // (Drawn 24 times a second, as film is, and he 12.)
    const A = AMOUNTS[amount], W = canvas.width, H = canvas.height, idle = beat === null; beat = Math.floor((idle ? wall / SECOND : beat) * SECOND * FPS + 1e-3) / FPS / SECOND;
    const t = beat * SECOND, plan = idle ? waiting(t, W / H) : planOf(score, beat, W / H), fine = Math.min(most, finely(W, H)), w = Math.round(W * fine), h = Math.round(H * fine), boil = A.boil ? Math.floor(t * A.boil + 1e-6) % 5 : 0;
    const since = (kind) => { const e = idle ? null : plan.at.lands.findLast((q) => q.kind === kind && q.beat <= beat + 1e-6); return e ? (beat - e.beat) * SECOND : 1e9; };
    const [paper] = PAGES[plan.page], lit = plan.lit ? Math.exp(-(plan.since * SECOND) / 0.9) : 0, breath = A.weave * 0.09 * Math.exp(-(beat % 4) * 0.8), sheet = (name = plan.page) => ({ paper: PAGES[name][0], threads: Math.min(1, PAGES[name][1] + (name === plan.page ? breath : 0) + (plan.lit ? A.marks * (0.30 + 0.70 * lit) : 0)) }), page = sheet();
    const size = Math.min(W, H), thud = A.jolt * 0.010 * Math.exp(-Math.min(since('toss'), since('clang'), since('lit')) / 0.08);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = paper; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high';
    if (plan.side < 0) g.setTransform(-1, 0, 0, 1, W, 0);
    g.translate(0, thud * size);

    const print = (scene, v, more) => pencils.print(scene, v, w, h, { page, boil, reach: 2.4, middle: v.look, ...more }), BLANK = { at: [0, 0, 5], look: [0, 0, 0], fov: 30 };
    const [first] = plan.views, stage = (v) => {
      const pose = JSON.stringify(v.state); if (pose !== posed) { captain.play(v.state); posed = pose; }
      if (v.on) { const o = captain.where(v.on); v = { ...v, at: v.at.map((q, i) => q + o[i]), look: v.look.map((q, i) => q + o[i]) }; }
      const [right, up, back] = axes(v), [a, c, d] = v.light ?? [-0.62, 0.55, 0.5]; return { ...v, key: plan.lit ? [captain.at('bulb')[0], 1.1, 0.7] : right.map((r, i) => a * r + c * up[i] + d * back[i] + (i === 1 ? 0.25 : 0)) };
    };
    // One view of him, and the paper with it; or the paper first, and then each view laid on it.
    const alone = plan.views.length === 1 && !plan.wipe && !plan.mirror; let v = stage(first);
    const world = v.state.act === 'dust' && !v.state.alone, far = { reach: world ? 4.4 : v.state.act === 'couch' ? 3 : 2.4, middle: world ? [0, 1.2, 1.6] : v.look, key: v.key };
    if (alone) g.drawImage(print(captain.scene, v, far), 0, 0, W, H);
    else if (plan.wipe) {
      const clean = sheet('cream'), to = lens(v, W, H), edge = to(captain.at('vacuum'))[0] - 0.02 * W;
      g.drawImage(print(nobody, BLANK), 0, 0, W, H); if (A.marks) marks.lint(g, W, H, boil);
      g.save(); g.beginPath(); marks.edge(g, edge, H, boil); g.clip(); g.drawImage(print(nobody, BLANK, { page: clean }), 0, 0, W, H); g.restore();
      g.drawImage(print(captain.scene, v, { ...far, page: clean, bare: true }), 0, 0, W, H); if (A.marks) marks.pull(g, to([captain.at('vacuum')[0], 0.06, captain.at('vacuum')[2] + 0.14]), t, size);
    } else {
      g.drawImage(print(nobody, BLANK), 0, 0, W, H);
      if (plan.mirror) { const him = print(captain.scene, v, { ...far, bare: true }); for (const m of [1, -1]) { g.save(); g.beginPath(); g.rect(m > 0 ? 0 : W / 2, -H, W / 2, H * 3); g.clip(); if (m < 0) { g.translate(W, 0); g.scale(-1, 1); } g.drawImage(him, 0, 0, W, H); g.restore(); } } else for (const q of plan.views) {
        v = stage(q); g.save(); if (q.clip) { g.beginPath(); g.arc((W / 2) * (1 + q.x), (H / 2) * (1 - q.y), (q.clip * H) / 2, 0, 7); g.clip(); }
        g.drawImage(print(captain.scene, v, { key: v.key, bare: true }), 0, 0, W, H); g.restore();
      }
    }

    // What is drawn over him: soap, dust coming down, a glint.
    if (plan.suds) { const { suds } = plan, to = lens(v, W, H), done = Math.max(0, suds.i), blade = to([0, suds.y, 0.64])[1]; marks.soap(g, W, H, boil, suds.i < 0 ? 0 : done, suds.i < 0 ? 0 : suds.at >= 1 ? H : Math.max(0, blade), suds.n); }
    if (plan.steam && A.marks) {
      const to = lens(v, W, H), first = plan.at.from; marks.steam(g, plan.at.lands.filter((e) => e.kind === 'hiss' && e.beat <= beat + 1e-6).map((e) => { const age = (Math.floor((beat - e.beat) * SECOND * 12 + 0.01) + 1) / 12, p = ironed(e.beat - first); return { at: to([p[0] + Math.sign(p[0]) * (0.05 + 0.055 * age), p[1] + 0.03, p[2] + 0.06]), age, seed: 1 + (e.beat % 97) * 1.7 }; }), boil);
    }
    if (plan.dusting && A.marks) { const to = lens(v, W, H), at = to(captain.at('duster')); marks.fall(g, at, t, size, v.state.b); }
    if (plan.ting) { const s = since('ting'), { thing, d, size: big, page: put } = plan.ting; if (s < 0.9) { const p = put ? [(W / 2) * (1 + put[0]), (H / 2) * (1 - put[1])] : lens(v, W, H)(captain.at(thing).map((q, i) => q + d[i])); marks.glint(g, p[0], p[1], big * size * Math.exp(-s / 0.35) * Math.min(1, s / 0.05 + 0.4), boil); } }
    if (plan.fade) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = plan.fade; g.fillStyle = '#17151d'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    return { ...plan, paper };
  }
  let made = null;
  const film = {
    canvas, captain, draw, get score() { return score; }, set score(s) { score = s; }, amount: 'drawn', duration: seconds, reset() {},
    seek: (t) => film.draw(Math.min(seconds / SECOND - 1e-4, Math.max(0, t / SECOND)), { amount: film.amount }),
    get cuts() { score.sceneAt(seconds / SECOND); return score.scenes.filter((s) => s.from * SECOND < seconds - 1e-6).flatMap((s) => [0, ...(INNER[s.name] ?? [])].filter((b) => s.from + b < s.to).map((b) => (s.from + b) * SECOND)); },
    async sound(rate = 48000) { const b = await (made ??= renderSound(score, rate, seconds, tape)); return [b.getChannelData(0), b.getChannelData(1)]; },
  };
  return film;
}
