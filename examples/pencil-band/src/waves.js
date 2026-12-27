/**
 * The sound, drawn: strings shaking between the finger and the bridge, rings going out from a pickup, a voice coming in arcs from a mouth, bronze trembling, lines
 * thrown off a skin, and a burst from the edges of the page. All of it is placed on the band in three dimensions, and comes from the same events as the sound.
 */
import { hash } from './montage.js';
import { spindle, stroke } from './pencils.js';

const TAU = 2 * Math.PI, INKS = { voice: ['#ff8fb8', '#ffe3ee'], lead: ['#ffd84a', '#fff3c0'], rhythm: ['#5fe0d0', '#d6fff8'], bass: ['#ff9b52', '#ffe0c4'], drums: ['#fff6e0', '#ffcf5a'] };
/** The same on a pale page: strong ones, and a dark one. */
const DARK = { voice: ['#d61f69', '#1b1726'], lead: ['#c22b16', '#1b1726'], rhythm: ['#0c6f78', '#1b1726'], bass: ['#7a2bb0', '#1b1726'], drums: ['#1b1726', '#c22b16'] };
const sub = (a, b) => a.map((v, i) => v - b[i]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Behind everybody: lines run in to `eye` from the edges of the page, on a crash. */
export function burst(g, W, H, { arr, beat, frame, eye, light, much = 1 }) {
  const colors = arr.song.lights ?? ['#ff5a4e', '#ffd05a', '#5aa9ff'], long = 0.5 / arr.second;
  for (const e of arr.between(Math.max(0, beat - long), beat + 1e-6)) {
    if (e.kind !== 'crash') continue; const u = (beat - e.beat) / long, far = Math.hypot(W, H), seed = Math.floor(e.beat * 7) + frame * 13, n = 58;
    g.save(); g.globalAlpha = 0.85 * (1 - u) * Math.min(1, much);
    for (let i = 0; i < n; i++) { const a = ((i + hash(seed + i)) / n) * TAU, near = far * (0.24 + 0.16 * hash(seed + i * 3) + 0.45 * u), w = (1 - u) * far * 0.0045 * (0.3 + hash(seed + i * 7)) * much, c = Math.cos(a), s = Math.sin(a); g.fillStyle = i % 4 ? (light ? '#1b1726' : '#fff3dc') : colors[i % colors.length]; g.beginPath(); g.moveTo(eye[0] + c * near, eye[1] + s * near); g.lineTo(eye[0] + c * far - s * w, eye[1] + s * far + c * w); g.lineTo(eye[0] + c * far + s * w, eye[1] + s * far - c * w); g.fill(); }
    g.restore();
  }
}

/** A wave along a line `n` points long: `t` along it, so many times to and fro. */
const wavy = (t, times, frame) => Math.sin(t * times * TAU + frame * 2.1) * Math.sin(Math.PI * t) ** 0.4;

export function waves(g, project, band, { arr, beat, show, frame, eye, px, size, light, much = 1 }) {
  const inks = light ? DARK : INKS;
  const S = arr.second, recent = arr.between(Math.max(0, beat - 2.4 / S), beat + 1e-6).filter((e) => show.includes(e.who)), age = (e) => (beat - e.beat) * S;
  const weigh = (a, b, meters) => { const p = project(a), q = project(b); return p && q ? Math.min(2.6, Math.max(0.5, (dist(p, q) / meters / (420 * px)))) : 0; };
  for (const who of ['lead', 'rhythm', 'bass']) {
    if (!show.includes(who)) continue; const { sling } = band.things[who], mine = recent.filter((e) => e.who === who), [ink, pale] = inks[who], P = (p) => project(band.on(who, p)), last = mine.at(-1); if (!last) continue;
    const near = weigh(band.on(who, sling.string(0, 0)), band.on(who, sling.string(0, 0.3)), 0.3); if (!near) continue;
    // Each string that sounds, shaking from where it is held to where it ends.
    const t = age(last), ring = last.mute ? 0.09 : Math.min(1.1, last.long * S + 0.05);
    if (t < ring) for (const { string, fret } of last.strings) {
      const a = sling.string(string, 0.004), b = fret ? sling.fretted(string, fret) : sling.string(string, Math.hypot(...sub(sling.fretted(string, 1), sling.string(string, 0))) * 1.05), left = (1 - t / ring) * last.k, wide = (who === 'bass' ? 0.013 : 0.0095) * left * much * (last.driven ? 1.25 : 1), loops = 1 + (string % 3);
      for (const m of [1, -1]) stroke(g, Array.from({ length: 26 }, (_, i) => { const u = i / 25, s = Math.sin(u * Math.PI) ** 0.6 * Math.sin(u * Math.PI * loops * 2 + frame * 2.4) * wide * m; return P([a[0] + (b[0] - a[0]) * u + s, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u + 0.003]); }), spindle(near * 2.1 * (0.5 + left)), m > 0 ? pale : ink, px, frame, 0.9);
    }
    // And going out from the pickups, ring after ring.
    for (const e of mine) {
      const q = age(e), life = e.mute ? 0.16 : 0.30 + 0.32 * e.k; if (q > life || e.k < 0.34) continue; const u = q / life, mid = sling.string(sling.strings / 2 - 0.5 | 0, 0.09), rings = e.kind === 'chord' && !e.mute ? 3 : 1;
      for (let k = 0; k < rings; k++) for (let j = 0; j < 4; j++) { const seed = e.beat * 31 + k * 9 + j, a0 = (j + 0.7 * hash(seed)) * TAU / 4, r = 0.24 + 0.36 * u + k * 0.06, len = 0.6 + 0.6 * hash(seed + 4); stroke(g, Array.from({ length: 56 }, (_, i) => { const a = a0 + (i / 55) * len, shake = 0.015 * (1 - u) * wavy(i / 55, 5 + (last.strings[0].note % 5), frame); return P([mid[0] + Math.cos(a) * (r + shake), mid[1] + Math.sin(a) * (r + shake), mid[2] + 0.02 + 0.10 * u]); }), spindle(near * 6.5 * (1 - u) * e.k * much), (k + j) % 2 ? ink : pale, px, frame + k); }
    }
  }
  if (show.includes('voice')) {
    const at = band.mouth('voice'), head = band.bone('voice', 'head'), way = (() => { const d = [at[0] - head[0], 0, at[2] - head[2]], l = Math.hypot(...d) || 1; return d.map((v) => v / l); })(), across = [way[2], 0, -way[0]], near = weigh(at, [at[0], at[1] + 0.3, at[2]], 0.3), [ink, pale] = inks.voice, to = eye.map((v, i) => v - at[i]), facing = to.reduce((s, v, i) => s + v * way[i], 0) / Math.hypot(...to);
    if (near) for (const e of recent.filter((q) => q.who === 'voice')) {
      // An arc every eighth of a second for as long as it is held, each going out and opening.
      const long = e.long * S, q = age(e); for (let k = 0; k * 0.13 < long && k < 14; k++) {
        const born = k * 0.13, u = (q - born) / 0.62; if (u < 0 || u > 1) continue; const r = 0.10 + 0.52 * u, half = 0.40 + 0.30 * e.k, pitch = 5 + (e.note - 60) * 0.55;
        // Sung at us, it is rings round the head, not lines down a face.
        if (facing > 0.72) { for (let j = 0; j < 3; j++) { const a0 = (j + 0.8 * hash(e.beat * 9 + k * 5 + j)) * TAU / 3; stroke(g, Array.from({ length: 60 }, (_, i) => { const a = a0 + (i / 59) * 1.3, s = 0.27 + 0.42 * u + 0.016 * (1 - u) * wavy(i / 59, pitch, frame); return project([head[0] + across[0] * Math.cos(a) * s, head[1] + 0.09 + Math.sin(a) * s, head[2] + across[2] * Math.cos(a) * s]); }), spindle(near * 5.5 * (1 - u) ** 0.8 * e.k * much), (k + j) % 2 ? pale : ink, px, frame + k); } continue; }
        stroke(g, Array.from({ length: 48 }, (_, i) => { const a = (i / 47 * 2 - 1) * half, s = r + 0.018 * (1 - u) * wavy(i / 47, pitch * 0.6, frame); return project([0, 1, 2].map((c) => at[c] + way[c] * s * Math.cos(a) * 0.9 + across[c] * s * 0.35 * Math.cos(a) + (c === 1 ? Math.sin(a) * s : 0))); }), spindle(near * 7 * (1 - u) ** 0.8 * e.k * much), k % 2 ? pale : ink, px, frame + k);
      }
    }
  }
  if (!show.includes('drums')) return;
  const [chalk, brass] = inks.drums, on = (o, a, k, lift = 0) => project(band.on('drums', o.at.map((v, i) => v + (o.u[i] * Math.cos(a) + o.w[i] * Math.sin(a)) * o.r * k + o.up[i] * lift)));
  for (const e of recent.filter((q) => q.who === 'drums')) {
    const q = age(e), o = band.rounds[e.kind], mid = project(band.on('drums', o.at)), rim = on(o, 0, 1), rim2 = on(o, TAU / 4, 1); if (!mid || !rim || !rim2) continue; const across = Math.max(dist(mid, rim), dist(mid, rim2)); if (across > size * 1.6) continue;
    const heavy = Math.min(2.6, Math.max(0.6, across / (85 * px))) * (0.5 + 0.6 * e.k) * much, seed = Math.floor(e.beat * 50) + frame * 17;
    if (o.bronze) {
      const life = e.kind === 'crash' ? 1.4 : e.open ? 0.5 : e.kind === 'ride' ? 0.32 : 0.14; if (q > life) continue; const left = 1 - q / life, rings = e.kind === 'crash' ? 4 : e.open || e.kind === 'ride' ? 2 : 1;
      for (let k = 0; k < rings; k++) for (let j = 0; j < 4; j++) { if (hash(seed + k * 11 + j) > 0.4 + left * 0.6) continue; const a0 = ((j + hash(seed + j * 5 + k)) * TAU) / 4, len = 0.4 + 0.7 * hash(seed + j * 3 + k * 7), out = 1.09 + k * 0.14 + (1 - left) * 0.24; stroke(g, Array.from({ length: 40 }, (_, i) => { const a = a0 + (i / 39) * len; return on(o, a, out + 0.030 * left * wavy(i / 39, 5, frame), 0.02 * left * Math.sin(q * 90 + k * 2)); }), spindle(heavy * 3 * left + 0.6), k % 2 ? chalk : brass, px, frame); }
    } else if (e.kind === 'kick') {
      const life = 0.14 + 0.24 * e.k; if (q > life) continue; const u = q / life;
      for (let k = 0; k < 3; k++) for (let j = 0; j < 5; j++) { const a0 = ((j + 0.6 * hash(seed + j + k * 9)) / 5) * TAU, out = 1.06 + k * 0.17 + u * 0.42; stroke(g, Array.from({ length: 40 }, (_, i) => on(o, a0 + (i / 39) * 0.95, out + 0.022 * wavy(i / 39, 4, frame), 0.05 + u * 0.14)), spindle(heavy * 3.8 * (1 - u) + 0.4), k % 2 ? brass : chalk, px, frame); }
    } else {
      const life = 0.09 + 0.13 * e.k; if (q > life || e.k < 0.25) continue; const u = q / life, n = 9 + Math.round(9 * e.k);
      for (let i = 0; i < n; i++) { const a = ((i + 0.7 * hash(seed + i)) / n) * TAU, from = 1.1 + 0.5 * u, to = from + (0.18 + 0.55 * e.k * hash(seed + i * 3)) * (1 - u * 0.6); stroke(g, [0, 0.5, 1].map((v) => on(o, a, from + (to - from) * v, 0.03 + v * 0.1 * e.k)), (v) => heavy * 3.4 * (1 - v) * (1 - u * 0.5) + 0.3, i % 3 ? chalk : brass, px, frame); }
    }
  }
}
