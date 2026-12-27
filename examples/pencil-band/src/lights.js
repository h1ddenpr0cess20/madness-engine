/** The lights: beams shaded in from the top of the page, that turn with the song and jump on its beats, and the pool each player stands in. */
import { hash } from './montage.js';
import { fill } from './pencils.js';

const TAU = 2 * Math.PI, HOW = { intro: { n: 3, k: 0.95, wide: 0.12 }, verse: { n: 3, k: 0.85, wide: 0.14 }, build: { n: 4, k: 1.05, wide: 0.10 }, chorus: { n: 7, k: 1.5, wide: 0.10 }, solo: { n: 5, k: 1.3, wide: 0.12 } };
export const NIGHT = '#12101c';

export function lights(g, W, H, { arr, beat, frame, eye, much = 1, bare = false }) {
  const w = arr.where(beat), { n, k, wide } = HOW[w.part], colors = arr.song.lights ?? ['#ff5a4e', '#ffd05a', '#5aa9ff'], far = Math.hypot(W, H) * 1.15, bar = Math.floor(beat / 4), size = Math.max(W, H);
  // The dark is shaded in too, if it is only dark.
  if (!bare) fill(g, (p) => p.rect(0, 0, W, H), '#2b2745', { turn: -0.62, scale: size / 900, alpha: 0.62, frame, seed: 2 });
  g.save(); g.globalCompositeOperation = 'screen';
  const hit = arr.feel((e) => e.kind === 'snare' || e.kind === 'crash', beat, 0.16) * much, thump = arr.feel((e) => e.kind === 'kick', beat, 0.12) * much;
  for (let i = 0; i < n; i++) {
    const at = n === 1 ? 0.5 : i / (n - 1), x = W * (-0.06 + 1.12 * at), y = -H * 0.10, m = i % 2 ? -1 : 1, color = colors[(i + (w.part === 'chorus' ? bar : Math.floor(bar / 2))) % colors.length];
    // They swing across one another, slowly in the verse; in the chorus they go somewhere new every bar.
    const swing = w.part === 'chorus' || w.part === 'solo' ? 0.42 * Math.sin((beat / 8) * TAU + i * 1.1) * m : 0.22 * Math.sin((beat / 32) * TAU + i * 2.1), aim = Math.PI / 2 + (0.5 - at) * 0.85 + swing, on = k * (0.62 + 0.30 * hash(bar * 3 + i) + 0.35 * (i % 2 ? hit : thump)) * (w.part === 'build' ? 0.5 + 0.5 * (w.bar / 4) : 1);
    const cone = (spread) => (p) => { const s = 0.012 * size; p.moveTo(x + Math.sin(aim) * s, y - Math.cos(aim) * s); p.lineTo(x + Math.cos(aim - spread) * far, y + Math.sin(aim - spread) * far); p.lineTo(x + Math.cos(aim + spread) * far, y + Math.sin(aim + spread) * far); p.lineTo(x - Math.sin(aim) * s, y + Math.cos(aim) * s); p.closePath(); };
    fill(g, cone(wide * 1.35), color, { turn: aim, x, y, scale: size / 1000, alpha: on * 0.42, frame: frame + i, seed: 4 });
    fill(g, cone(wide * 0.7), color, { turn: aim, x, y, scale: size / 1100, alpha: on * 0.62, heavy: 1.6, frame: frame + i * 3, seed: 5 });
  }
  // And one white one that finds whoever is being looked at.
  { const x = W * 0.5 + (W * 0.5 - eye[0]) * 0.5, y = -H * 0.12, aim = Math.atan2(eye[1] - y, eye[0] - x), n2 = 0.16; for (const [s, alpha, seed] of [[n2 * 1.25, 0.32, 8], [n2 * 0.8, 0.42, 9]]) fill(g, (p) => { p.moveTo(x, y); p.lineTo(x + Math.cos(aim - s) * far, y + Math.sin(aim - s) * far); p.lineTo(x + Math.cos(aim + s) * far, y + Math.sin(aim + s) * far); p.closePath(); }, '#cfc6f0', { turn: aim, x, y, scale: size / 1000, alpha, heavy: 1.3, frame: frame + seed, seed }); }
  g.restore();
}
/** The light on the floor round where each of `feet` stands. */
export function pools(g, project, feet, { arr, beat, frame, px, light }) {
  const colors = arr.song.lights ?? ['#ff5a4e', '#ffd05a', '#5aa9ff'];
  feet.forEach(([x, z, r, up], i) => {
    const ring = Array.from({ length: 40 }, (_, j) => project([x + Math.cos((j / 40) * TAU) * r, up, z + Math.sin((j / 40) * TAU) * r])); if (ring.some((p) => !p || Math.abs(p[0]) > 20000 || Math.abs(p[1]) > 20000)) return;
    // (What the drums are raised on: its side, in shadow.)
    if (up) { const under = Array.from({ length: 40 }, (_, j) => project([x + Math.cos((j / 40) * TAU) * r, 0, z + Math.sin((j / 40) * TAU) * r])); if (under.every((p) => p)) { const sides = (p) => { for (let j = 0; j < 40; j++) { const q = (j + 1) % 40, four = [ring[j], ring[q], under[q], under[j]], [e, f, , h] = four; if ((f[0] - e[0]) * (h[1] - e[1]) < (f[1] - e[1]) * (h[0] - e[0])) four.reverse(); four.forEach((c, n) => p[n ? 'lineTo' : 'moveTo'](...c)); p.closePath(); } }; g.fillStyle = light ? '#e9dfca' : '#1d1930'; g.beginPath(); sides(g); g.fill(); fill(g, sides, light ? '#4a4260' : '#6d62a0', { turn: 1.5, scale: 1.1 * px, alpha: 0.5, frame: frame + i, seed: 7 }); g.fillStyle = light ? '#fbf5e6' : '#221d36'; g.beginPath(); ring.forEach(([a, b], j) => g[j ? 'lineTo' : 'moveTo'](a, b)); g.fill(); } }
    g.save(); if (!light) g.globalCompositeOperation = 'screen'; fill(g, (p) => { ring.forEach(([a, b], j) => p[j ? 'lineTo' : 'moveTo'](a, b)); p.closePath(); }, light ? '#2a2438' : colors[(i + Math.floor(beat / 8)) % colors.length], { turn: 0.05, scale: 1.1 * px, alpha: 0.75, heavy: 1.4, frame: frame + i, seed: 6 }); g.restore();
  });
}
/** What the lights do to what stands in them: warm from above, dark at the feet, and the color of the beam on one side. */
export function lit(g, W, H, { arr, beat, light }) {
  const [a, b] = arr.song.lights ?? ['#ff5a4e', '#ffd05a'], down = g.createLinearGradient(0, 0, 0, H); down.addColorStop(0, '#fffaf0'); down.addColorStop(0.55, light ? '#fff8f0' : '#f1e6ee'); down.addColorStop(1, light ? '#ece2ea' : '#8a80b4');
  const across = g.createLinearGradient(0, 0, W, 0), much = (light ? 0.08 : 0.16) + 0.12 * arr.feel((e) => e.kind === 'snare' || e.kind === 'crash', beat, 0.2); across.addColorStop(0, a); across.addColorStop(0.42, '#ffffff'); across.addColorStop(0.58, '#ffffff'); across.addColorStop(1, b);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = down; g.fillRect(0, 0, W, H); g.globalAlpha = much * 2.2; g.fillStyle = across; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
}
