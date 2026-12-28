/** The picture, worked out from the beat alone: `draw(beat)` draws that moment of the tilt, whatever was drawn before. */
import { write } from './letters.js';
import { focus, smoke, sparks, speed, spiral, star } from './marks.js';
import { hash, lens } from './montage.js';
import { INNER, plan as planOf, waiting } from './scenes.js';
import { createScore, LENGTH, SECOND } from './score.js';
import { renderSound } from './sound.js';
import { createStage } from './stage.js';
import { MEET } from './tilt.js';

/** How much is done to it: { boil (new drawings a second), marks (how much ink goes on), jolt, flash }. */
export const AMOUNTS = { clean: { boil: 0, marks: 0, jolt: 0, flash: false }, inked: { boil: 10, marks: 1, jolt: 1, flash: true }, fried: { boil: 10, marks: 1.7, jolt: 2.4, flash: true } };
const FPS = 30, INK = { white: '#000000', black: '#f2f2f2' }, PAGE = { white: '#f2f2f2', black: '#000000' };

/** `score` is the tilts; `seconds` how much of them `seek` and `sound` are of. */
export async function createFilm(canvas, { score = createScore(), seconds = LENGTH * SECOND } = {}) {
  const stage = await createStage(), g = canvas.getContext('2d', { alpha: false }), spare = document.createElement('canvas'), s2 = spare.getContext('2d', { alpha: false });
  const cover = (P, W, H) => { g.beginPath(); for (const [x, y] of P) g.lineTo(x * W, y * H); g.closePath(); };
  /** The page either side of the line a–b (pixels): [white's half, black's half], the white half with `on` in it. */
  const halves = (a, b, on) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, d = [dx / l, dy / l], F = 1e4, side = Math.sign((on[0] - a[0]) * -d[1] + (on[1] - a[1]) * d[0]) || 1; return [side, -side].map((s) => [[-F, 0], [F, 0], [F, s * F], [-F, s * F]].map(([u, v]) => [a[0] + d[0] * u - d[1] * v, a[1] + d[1] * u + d[0] * v])); };
  const path = (P) => { g.beginPath(); for (const p of P) g.lineTo(p[0], p[1]); g.closePath(); };

  /** `beat` null: he is waiting, `wall` seconds in. */
  function draw(beat, { amount = 'inked', wall = 0 } = {}) {
    const A = AMOUNTS[amount], W = canvas.width, H = canvas.height, size = Math.min(W, H), idle = beat === null; beat = Math.floor((idle ? wall / SECOND : beat) * SECOND * FPS + 1e-3) / FPS / SECOND;
    const t = beat * SECOND, plan = idle ? waiting(t, W / H) : planOf(score, beat, W / H), boil = A.boil ? Math.floor(t * A.boil + 1e-6) % 997 : 0, pixel = Math.max(0.6, size / 860);
    const since = (re) => { const e = idle ? null : plan.at.lands.findLast((q) => re.test(q.kind) && q.beat <= beat + 1e-6); return e ? (beat - e.beat) * SECOND : 1e9; };
    const hit = A.jolt * (plan.jump ?? 0.5) * (Math.exp(-since(/^(hit|launch|rev|slice|smash)$/) / 0.07) + 2.2 * Math.exp(-since(/^clash$/) / 0.13) + 0.5 * Math.exp(-since(/^(taiko|heart)$/) / 0.06)), thump = A.jolt * (plan.idle || idle ? Math.exp(-((beat % 1) * SECOND) / 0.05) + 0.6 * Math.exp(-(((beat + 0.56) % 1) * SECOND) / 0.05) : 0);
    const jx = (hash(boil * 1.7) - 0.5) * 0.016 * hit, jy = (hash(boil * 2.9 + 4) - 0.5) * 0.020 * hit + 0.0016 * thump;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.lineJoin = 'miter';

    /** Which way the page is divided between them, if it is. */
    const divide = (v) => {
      const to = lens(v, W, H);
      if (Array.isArray(plan.split)) return halves(plan.split[0].map((q, i) => q * (i ? H : W)), plan.split[1].map((q, i) => q * (i ? H : W)), plan.blackAt.map((q, i) => q * (i ? H : W)));
      const B = to([1.05, 1, plan.panels[0].cast.black.z]), O = to([-1.05, 1, plan.panels[0].cast.white.z]);
      if (plan.split === 'road') { const near = to([0, 0, Math.max(-40, v.at[1] > 5 ? -20 : v.at[2] + 1)]), far = to([0, 0, v.at[1] > 5 ? 20 : v.at[2] + 400]), r = to([1.05, 0, v.at[1] > 5 ? 0 : v.at[2] + 6]); return halves(near, far, r); }
      // (Never far from upright: he is on one side of it, and he is on the other.)
      const m = to(MEET), dx = B && O ? O[0] - B[0] || 1 : 1, dy = B && O ? Math.max(-0.45, Math.min(0.45, (O[1] - B[1]) / Math.abs(dx))) * Math.abs(dx) : 0, away = Math.atan2(dy, dx) + Math.PI / 2 + 0.22; return halves(m, [m[0] + Math.cos(away), m[1] + Math.sin(away)], [m[0] - dx, m[1] - dy]);
    };
    let sides = null;
    for (const [i, panel] of plan.panels.entries()) {
      const v = { ...panel.v, x: (panel.v.x ?? 0) + jx * 2, y: (panel.v.y ?? 0) + jy * 2, k: (panel.v.k ?? 1) * (1 + 0.030 * hit) }, to = lens(v, W, H);
      if (plan.split && !sides) sides = divide(v);
      g.save(); if (panel.clip) { cover(panel.clip, W, H); g.clip(); }
      /** Does `fn` in the ink that shows: once, or once on each half of the page. */
      const inks = (fn) => { if (!sides) { fn(INK[panel.paper], PAGE[panel.paper]); return; } for (const [j, P] of sides.entries()) { g.save(); path(P); g.clip(); fn(j ? INK.black : INK.white, j ? PAGE.black : PAGE.white); g.restore(); } };
      if (i === 0 || !plan.split) inks((ink, paper) => { g.fillStyle = paper; g.fillRect(0, 0, W, H); });
      if (A.marks) {
        const { speed: S, focus: F } = panel;
        if (S?.focusAt) { const p = to(S.focusAt); if (p) inks((ink) => focus(g, W, H, p[0], p[1], { inner: 0.62, amount: S.amount * A.marks, ink, boil })); } else if (S) { let { angle } = S; if (S.road) { const a = to([0, 0, 0]), b = to([0, 0, 1]); angle = Math.atan2(b[1] - a[1], b[0] - a[0]); } inks((ink) => speed(g, W, H, { angle: -angle * (S.road ? -1 : 1), run: S.run, amount: S.amount * A.marks, clear: S.clear, ink, seed: i * 17 })); }
        if (F) { const p = to(F.at); if (p) inks((ink) => focus(g, W, H, p[0], p[1], { inner: F.inner, amount: (F.amount ?? 1) * A.marks, ink, boil })); }
      }
      const { fall } = panel, thing = fall && (fall.what === 'cigarette' ? /^cigarette/ : fall.what === 'windshield' ? /^windshield/ : /^sissy bar/);
      g.drawImage(stage.view(v, panel.cast, W, H, { pixel, hide: thing }), 0, 0);
      if (fall) drop(fall, thing, v, to, panel, pixel, W, H, size);
      if (panel.wheel) {
        const { who, turn } = panel.wheel, f = stage.riders[who], [x, y, z] = who === 'black' ? [-0.10, 0.318, 0.818] : [0.10, 0.35, 1.04], R = who === 'black' ? 0.232 : 0.285;
        spiral(g, (a, b) => to(f.on([x * 0.4, y + b * R, z + a * R])), turn, { ink: INK.white, paper: PAGE.white, arms: who === 'black' ? 3 : 2, wind: who === 'black' ? 1.1 : -1.35 });
        g.drawImage(stage.view(v, panel.cast, W, H, { pixel, only: /^(sliders|fork|front fender)/ }), 0, 0);
      }
      if (panel.smoke && A.marks) {
        const { from, t: s, n } = panel.smoke, puffs = []; for (let q = 0; q < n; q++) { const age = s - q * 0.022; if (age < 0) continue; const p = to([from[0] + (hash(q * 3.1) - 0.5) * (0.5 + age * 1.6), 0.06 + hash(q * 1.9) * (0.16 + age * 0.9), from[2] + 3.4 * (q * 0.022) ** 2 - age * (0.5 + 1.3 * hash(q))]); if (p) puffs.push([p[0], p[1], p[2] * 0.27 * Math.min(1, age * 7) * (0.5 + 0.7 * hash(q * 7.7)) * Math.max(0, 1.1 - age * 0.8)]); }
        inks((ink, paper) => smoke(g, puffs, { ink, fill: paper, line: size * 0.0035 }));
      }
      if (panel.star && A.marks) { const p = to(panel.star.at); star(g, p[0], p[1], panel.star.size * size * (sides ? 1 : 1), { boil }); }
      if (panel.sparks && A.marks) { const p = to(panel.sparks.at); inks((ink) => sparks(g, p[0], p[1], size, panel.sparks.age, { ink, seed: panel.sparks.slow ? Math.floor((t * 0.9) / 0.55) : 1, n: 60 })); }
      g.restore();
    }
    // Where two panels meet: a line of each ink.
    if (plan.rule) { const [a, b] = plan.rule.map((p) => [p[0] * W, p[1] * H]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], e = size * 0.006; for (const [m, c] of [[-1, '#000000'], [1, '#f2f2f2']]) { g.strokeStyle = c; g.lineWidth = e; g.beginPath(); g.moveTo(a[0] + n[0] * m * e * 0.5 - (b[0] - a[0]), a[1] + n[1] * m * e * 0.5 - (b[1] - a[1])); g.lineTo(b[0] + n[0] * m * e * 0.5 + (b[0] - a[0]), b[1] + n[1] * m * e * 0.5 + (b[1] - a[1])); g.stroke(); } }
    for (const w of plan.words ?? []) {
      const say = (ink, rim) => write(g, w.text, w.at[0] * W, w.at[1] * H, w.size * size, { angle: w.angle, down: w.down, step: w.step, grow: w.grow, lean: w.lean, wide: w.wide, show: w.show, ink, rim, boil: A.boil ? Math.floor(t * 8) % 5 : 0 });
      if (w.halves && sides) for (const [j, P] of sides.entries()) { g.save(); path(P); g.clip(); say(j ? INK.black : INK.white, j ? PAGE.black : PAGE.white); g.restore(); } else { const ink = w.paperInk ? INK[plan.panels[0].paper] : w.ink; say(ink, w.rim ?? (ink === '#000' || ink === INK.white ? PAGE.white : PAGE.black)); }
    }
    // The page itself, cut.
    if (plan.slice) {
      if (spare.width !== W || spare.height !== H) { spare.width = W; spare.height = H; } s2.drawImage(canvas, 0, 0); const [a, b] = plan.slice.line.map((p) => [p[0] * W, p[1] * H]), [top, low] = halves(a, b, [W / 2, -1e3]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], by = plan.slice.by * size;
      g.fillStyle = '#000000'; g.fillRect(0, 0, W, H); for (const [P, m] of [[top, 1], [low, -1]]) { const x = d[0] * by * m + d[1] * by * 0.16 * m, y = d[1] * by * m - d[0] * by * 0.16 * m; g.save(); path(P.map(([u, w]) => [u + x, w + y])); g.clip(); g.fillStyle = m > 0 ? PAGE.white : PAGE.black; g.fillRect(0, 0, W, H); const z = 1 + (3 * by) / size; g.drawImage(spare, x - (W * (z - 1)) / 2, y - (H * (z - 1)) / 2, W * z, H * z); g.restore(); }
      g.strokeStyle = '#f2f2f2'; g.lineWidth = size * 0.004; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    }
    // The blow, in negative: once, for a tenth of a second.
    if (A.flash && plan.hit !== undefined && plan.hit > 0.03 && plan.hit < 0.13) { g.globalCompositeOperation = 'difference'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
    return plan;
  }

  /** Something of his, cut through: the part that stays, and the part that slides off it and falls. */
  function drop(fall, thing, v, to, panel, pixel, W, H, size) {
    const r = stage.riders[fall.who], cig = fall.what === 'cigarette', mid = to(r.middle(thing)); let line;
    if (cig) { const a = to(r.middle(/^cigarette filter$/)), b = to(r.middle(/^cigarette (coal|ash)$/)), c = [a[0] + (b[0] - a[0]) * fall.cut, a[1] + (b[1] - a[1]) * fall.cut], n = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2 - 0.35; line = [c, [c[0] + Math.cos(n), c[1] + Math.sin(n)], b]; } else { const s = fall.what === 'windshield' ? -0.42 : 0.30, y = mid[1] + size * (fall.what === 'windshield' ? 0.0 : -0.05); line = [[mid[0], y], [mid[0] + Math.cos(s), y + Math.sin(s)], [mid[0], y - 1e3]]; }
    const [off, stays] = halves(...line), it = stage.view(v, panel.cast, W, H, { pixel, only: thing }), s = Math.max(0, fall.t), ink = INK[panel.paper], d = [line[1][0] - line[0][0], line[1][1] - line[0][1]];
    if (!cig && !fall.line) { g.drawImage(it, 0, 0); return; }
    g.save(); path(stays); g.clip(); g.drawImage(it, 0, 0); g.restore();
    const slip = cig ? 0 : Math.min(s, 0.45), free = Math.max(0, s - (cig ? 0 : 0.45)), down = (d[1] > 0 ? 1 : -1) * size * (0.9 * slip * slip), x = d[0] * down + (cig ? size * 0.04 * free : d[0] * Math.sign(down || 1) * size * 0.5 * free), y = d[1] * down + size * (cig ? 1.6 : 2.4) * free * free, turn = (cig ? 2.6 : 1.1 * Math.sign(d[0] * (d[1] > 0 ? 1 : -1))) * free, c = cig ? line[0] : mid;
    g.save(); g.translate(c[0] + x, c[1] + y); g.rotate(turn); g.translate(-c[0], -c[1]); path(off); g.clip(); g.drawImage(it, 0, 0); g.restore();
    // (The cut itself, for as long as a blade takes.)
    if (!cig && s < 0.05) { const l = size * 1.4; g.strokeStyle = ink; g.lineWidth = size * 0.004; g.beginPath(); g.moveTo(line[0][0] - d[0] * l, line[0][1] - d[1] * l); g.lineTo(line[0][0] + d[0] * l, line[0][1] + d[1] * l); g.stroke(); }
  }

  let made = null;
  const film = {
    canvas, stage, draw, get score() { return score; }, set score(s) { score = s; }, amount: 'inked', duration: seconds, reset() {},
    seek: (t) => film.draw(Math.min(seconds / SECOND - 1e-4, Math.max(0, t / SECOND)), { amount: film.amount }),
    get cuts() { score.sceneAt(seconds / SECOND); return score.scenes.filter((s) => s.from * SECOND < seconds - 1e-6).flatMap((s) => [0, ...(INNER[s.name] ?? [])].filter((b) => s.from + b < s.to).map((b) => (s.from + b) * SECOND)); },
    async sound(rate = 48000) { const b = await (made ??= renderSound(score, rate, seconds)); return [b.getChannelData(0), b.getChannelData(1)]; },
  };
  return film;
}
