/**
 * Engraved, like a banknote: another look for the press (print.js). There are two inks and no more, on the paper of the note. Tone is only ever the
 * width of a line, and the lines bend round whatever they lie on.
 *
 *     const engraver = createEngraver();
 *     engraver.print(object, view, width, height, { every: true, page: 'vault' });  // its canvas, clear where nothing is
 *
 * It takes all that `print` of a press does, but for its inks: `page` (the name of one of NOTES, or a page like them) has those, and `second` is another
 * color for its second ink. What is strongly red is cut in that ink, what glows is in the bright one, and everything else is in the main one; a mesh whose `userData.kind` is one of ENGRAVED is
 * done as that instead, whatever its color.
 *
 * `rosette` and `plait` are the fine crossing lines of the engine lathe, for a 2D canvas, and `drawLathe` a page's worth of them to stand something on.
 */
import { createPress, FINISH, inkOf, KIND } from './print.js';

/** What a mesh can be cut as, besides the press's own KIND: in the second ink, or in the bright one, as a lamp is. */
export const ENGRAVED = { second: 9, lit: 10 };
/** The pages: { paper, body (the paper of what stands on it), main, second (the inks), lit (what glows), rim (the clear line round a figure), faint (the lathe's lines behind it) }. */
export const NOTES = {
  note: { paper: '#dde7cf', body: '#f3f6e6', main: '#0c3b2c', second: '#b3201f', lit: '#19b583', rim: '#dde7cf', faint: '#a9c4a6' },
  vault: { paper: '#0a2a20', body: '#e4edd6', main: '#0a2a20', second: '#c22a22', lit: '#4dffc4', rim: '#e4edd6', faint: '#1c5442' },
  alarm: { paper: '#b3201f', body: '#f6ecdc', main: '#0c2b21', second: '#7c1013', lit: '#4dffc4', rim: '#b3201f', faint: '#d1453b' },
  sepia: { paper: '#eadfc6', body: '#f8f1df', main: '#3d2415', second: '#a8401a', lit: '#d98a1f', rim: '#eadfc6', faint: '#cdb78f' },
  royal: { paper: '#131f4d', body: '#e8ebf5', main: '#131f4d', second: '#b0264f', lit: '#7fc8ff', rim: '#e8ebf5', faint: '#2c3d80' },
};
const tones = new Map(), toneOf = (hex) => { if (!tones.has(hex)) tones.set(hex, inkOf(hex)); return tones.get(hex); };

/** The finish itself, for `createPress({ finish })`. */
export const engraving = `${FINISH}
uniform vec3 body, main_, second, lit_, rim; uniform float line, boil, pitch;
/** Whether a color is one for the second ink: a strong red, or near it. */
bool hot(vec3 c) { return c.r - min(c.g, c.b) > 0.4 && c.r - c.g > 0.24; }
/** One set of lines at p, bent by the form: how much of it is ink, for a tone. */
float cut(vec2 p, vec2 dir, vec2 form_, float bend, float tone, float wide) {
  float at_ = (dot(p, dir) + bend * dot(form_, vec2(-dir.y, dir.x) * 0.55 + dir)) / wide, d = abs(fract(at_) - 0.5) * 2.0;
  return step(1.0 - clamp(tone, 0.0, 1.0), d);
}
void main() {
  most = textureSize(paint, 0) - 1; ink = vec4(0.0);
  vec2 at = gl_FragCoord.xy, wob = (vec2(noise(at / (30.0 * unit) + boil * 7.1), noise(at / (30.0 * unit) + 40.0 + boil * 3.7)) - 0.5) * 1.3 * unit, o = (at + wob) * 2.0;
  float w = line * unit * (0.75 + 0.6 * noise(at / (50.0 * unit) + boil)) * 2.0, reach = w * 2.4 + 2.0; bool any = kindOf(paintAt(o)) != 0;
  for (int i = 0; i < 12 && !any; i++) { float a = float(i) * 0.5235988; any = kindOf(paintAt(o + vec2(cos(a), sin(a)) * reach)) != 0; }
  if (!any) return;
  vec4 sum = vec4(0.0);
  for (int s = 0; s < 4; s++) {
    vec2 q0 = o + vec2(s & 1, s >> 1) - 0.5; vec4 pc = paintAt(q0), fc = formAt(q0); int kc = kindOf(pc); float mid = far(q0), key = 0.0, outer = 0.0; bool near = false; vec4 f = fc; float many = 1.0; vec3 color = pc.rgb;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982 + float(s) * 0.19635; vec2 way = vec2(cos(a), sin(a)); vec4 pq = paintAt(q0 + way * w); int kq = kindOf(pq);
      if (kc == 0) { if (kq != 0) { key += 1.0; near = near || kq == ${ENGRAVED.second} || (kq == ${KIND.any} && hot(pq.rgb)); } if (kindOf(paintAt(q0 + way * w * 2.4)) != 0) outer += 1.0; continue; }
      vec2 soft = q0 + way * unit * (i % 2 == 0 ? 5.0 : 2.6); if (kindOf(paintAt(soft)) == kc && abs(far(soft) - mid) < 0.05 * mid) { f += formAt(soft); if (kc == ${KIND.any}) color += paintAt(soft).rgb; many += 1.0; }
      if (kq == 0) continue;
      if ((far(q0 + way * w) - mid) / max(0.3, mid) > 0.03) key += 1.0;
      if (kc != kq) key += 0.5;
      if (distance(formAt(q0 + way * w).xy, fc.xy) > 0.34) key += 0.32;
    }
    f /= many; if (kc == ${KIND.any}) color /= many;
    if (kc == 0) { if (key > 0.5) sum += vec4(near ? second : main_, 1.0) * 0.25; else if (outer > 0.5) sum += vec4(rim, 1.0) * 0.25; continue; }
    bool other = kc == ${ENGRAVED.second} || (kc == ${KIND.any} && hot(color)); vec3 mine = other ? second : main_; float lum = dot(color, vec3(0.3, 0.59, 0.11)), light = f.z * 2.0 - 1.0;
    if (kc == ${ENGRAVED.lit}) { sum += vec4(mix(mix(main_, lit_, smoothstep(0.1, 0.75, lum)), main_, smoothstep(1.6, 2.2, key)), 1.0) * 0.25; continue; }
    // The tone: how dark it is, and how far from the light.
    float shade = 1.0 - smoothstep(-0.55, 0.75, light), tone = 1.0 - (0.16 + 0.84 * sqrt(lum)) * (1.0 - 0.62 * shade); tone = clamp(tone - 0.5 * fc.w * (0.4 + tone), 0.0, 1.0); tone = clamp((tone - 0.14) * 1.12, 0.0, 1.0);
    if (kc == ${KIND.skin}) tone = clamp(shade * 0.85 - 0.12, 0.0, 1.0); else if (kc == ${KIND.eye}) tone = lum < 0.42 ? 1.0 : 0.0; else if (kc == ${KIND.brow}) tone = 1.0;
    vec2 n = (f.xy - 0.5) * 2.0, p = q0 * 0.5; float wide = pitch * unit, bend = 5.0 * wide;
    float a = other ? -0.6 : 0.42; vec2 d1 = vec2(sin(a), cos(a)), d2 = vec2(sin(a - 1.15), cos(a - 1.15));
    // (Solid only in the very deepest: elsewhere a hair of paper is left between.)
    float on = max(cut(p, d1, n, bend, min(0.86, tone * 0.98), wide), cut(p, d2, n, bend * 0.7, min(0.8, (tone - 0.42) * 1.25), wide)); if (tone < 0.05) on = 0.0; if (tone > 0.93 || (other && lum < 0.035)) on = 1.0;
    vec3 c = mix(body, mine, max(on, smoothstep(0.9, 1.7, key)));
    sum += vec4(c, 1.0) * 0.25;
  }
  ink = sum;
}`;

/** A press that engraves. (`pitch` is how far apart the lines are.) */
export function createEngraver() {
  const press = createPress({ finish: engraving });
  return {
    canvas: press.canvas,
    print(scene, view, w, h, { page = 'note', second, pitch = 4.6, ...more } = {}) {
      const p = typeof page === 'string' ? NOTES[page] : page;
      return press.print(scene, view, w, h, { lamps: ENGRAVED.lit, ...more, told: { body: toneOf(p.body), main_: toneOf(p.main), second: toneOf(second ?? p.second), lit_: toneOf(p.lit), rim: toneOf(p.rim), pitch } });
    },
  };
}

const TAU = 2 * Math.PI, round = (x, y) => (a, r) => [x + Math.cos(a) * r, y + Math.sin(a) * r];
/** Closed lines about a middle: `n` waves round, `lines` of them a step apart, between `r0` and `r1`. `to(angle, radius)` gives a point of the page. */
export function rosette(g, to, r0, r1, { n = 12, lines = 6, turn = 0, wide = 1, sharp = 1 }) {
  const N = Math.max(72, n * 14), mid = (r0 + r1) / 2, amp = (r1 - r0) / 2; g.lineWidth = wide; g.beginPath();
  for (let l = 0; l < lines; l++) { const f = (l / lines) * TAU; let on = false; for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, w = Math.sin(a * n + f), p = to(a + turn, mid + amp * Math.sign(w) * Math.abs(w) ** sharp); if (!p) { on = false; continue; } if (on) g.lineTo(p[0], p[1]); else { g.moveTo(p[0], p[1]); on = true; } } }
  g.stroke();
}
/** Lines plaited along the way from `a` to `b` (points of the page), `wide` at `b` and nothing at `a`. */
export function plait(g, a, b, wide, { lines = 5, turns = 3, phase = 0, pen = 1 }) {
  const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); if (l < 4) return; const n = [-d[1] / l, d[0] / l], N = 48; g.lineWidth = pen; g.beginPath();
  for (let j = 0; j < lines; j++) for (let i = 0; i <= N; i++) { const u = i / N, w = wide * u ** 0.8 * (1 - 0.6 * u ** 8) * Math.sin(u * turns * TAU + (j / lines) * TAU + phase), p = [a[0] + d[0] * u + n[0] * w, a[1] + d[1] * u + n[1] * w]; if (i) g.lineTo(...p); else g.moveTo(...p); }
  g.stroke();
}

/** Rosettes one round another, to fill a page w by h behind something. `color` is a page's `faint`; `turn` (in radians) is how far they have gone round. */
export function drawLathe(g, w, h, color, { turn = 0, unit = Math.min(w, h) / 1080 } = {}) {
  const long = Math.hypot(w, h) / 2; g.strokeStyle = color; g.lineJoin = 'round';
  for (let i = 0; i < 4; i++) rosette(g, round(w / 2, h / 2), long * (0.1 + 0.24 * i), long * (0.32 + 0.24 * i), { n: 14 + 8 * i, lines: 10, turn: i % 2 ? -turn : turn, wide: 1.8 * unit });
}
