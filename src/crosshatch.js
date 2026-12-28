/**
 * Colored pencil, crosshatched: draws engine models with six pencils on a sheet of paper, in strokes that only go up and down or side to side. It is a
 * finish for the press (print.js), so it takes whatever that takes: people, props, vehicles, a whole scene.
 *
 *     const pencils = createCrosshatch();
 *     pencils.print(object, view, width, height, { every: true, page: 'woven' });   // its canvas, paper and all
 *
 * A color is laid on as whichever of the six it is nearest, two or three of them over each other for what lies between; light is left as paper, or
 * gone over in white, and shadow is violet and navy, crossed. On a page with `threads` the paper has a weave of its own behind the model: olive let
 * down from the top left, teal in from the right, orange up from below, and navy where they all meet.
 *
 * STROKES is how a pencil goes over paper, for a shader of anybody's own.
 */
import { createPress, FINISH, inkOf, KIND } from './print.js';

export { inkOf };

export const PENCILS = Object.freeze({ navy: '#1b2a60', violet: '#462666', olive: '#9c9913', white: '#f1ede3', teal: '#1b858f', orange: '#c2571a' });
/** { paper, threads (0 to 1: how full of its own weave it is) }. */
export const PAPERS = Object.freeze({ gray: { paper: '#9c9b96', threads: 0 }, woven: { paper: '#9c9b96', threads: 1 }, cream: { paper: '#e4dac4', threads: 0 }, kraft: { paper: '#b2946c', threads: 0 }, slate: { paper: '#6d7681', threads: 0 } });

const vec = (hex) => `vec3(${inkOf(hex).map((v) => v.toFixed(4)).join(', ')})`;
/** The pencils as GLSL constants, by their names in capitals; `but` leaves out any that the shader has some other way. */
export const leads = (but = []) => Object.entries(PENCILS).filter(([name]) => !but.includes(name)).map(([name, hex]) => `const vec3 ${name.toUpperCase()} = ${vec(hex)};`).join('\n');

/** Needs `hash(vec2)` and `noise(vec2)` before it. Places are in units, a 720th of the page's short side. */
export const STROKES = `
float tooth; // How far down the paper is here: set by paperAt.
vec3 paperAt(vec3 paper, vec2 p) {
  tooth = 0.08 + 0.74 * (0.66 * noise(p * 0.80) + 0.34 * noise(p * 0.36 + 40.0)) + 0.06 * hash(floor(p * 2.0) + 0.5);
  return paper * (0.945 + 0.075 * noise(p * 0.9) + 0.03 * noise(p / 60.0));
}
// What a lead leaves: it takes the high points of the paper first, and fills the rest as it is pressed.
float lay(float press) { return smoothstep(tooth - 0.20, tooth + 0.20, press * 1.10); }
void rub(inout vec3 c, vec3 lead, float press, float strong) { c = mix(c, lead, clamp(lay(press) * strong, 0.0, 1.0)); }
// A stroke through here: p is (across, along). Gives how hard it is pressed at this point of it (0: between strokes), its middle, across, and a number of its own.
float stroke(vec2 p, float wide, float seed, out float mid, out float own) {
  float bow = (noise(vec2(p.y / 90.0, seed)) - 0.5) * 2.2, x = p.x + bow, row = floor(x / wide); own = hash(vec2(row, seed));
  float u = fract(x / wide) - 0.5 + (own - 0.5) * 0.3; mid = (row + 0.5) * wide - bow;
  return smoothstep(0.60, 0.16, abs(u)) * (0.62 + 0.38 * noise(vec2(p.y / 16.0, row * 3.1 + seed)));
}
`;

const FRAGMENT = `${FINISH}
uniform vec3 paper, bright; uniform float threads, line, boil, bare; vec2 page; float scale;
${leads(['orange'])}
${STROKES}
struct Wants { float white, olive, orange, teal, violet, navy; };
vec2 sheet(vec2 p) { return vec2(p.x, page.y - p.y) * scale * 2.0; }
/** How much of each pencil a place asks for. */
Wants wants(vec2 p) {
  Wants w = Wants(0., 0., 0., 0., 0., 0.); vec2 q = sheet(p); vec4 c = paintAt(q); int k = kindOf(c); if (k == 0) return w;
  vec4 f = formAt(q); vec2 n = f.xy * 2.0 - 1.0; float lit = f.z * 2.0 - 1.0, hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), chroma = hi - lo, lum = dot(c.rgb, vec3(0.3, 0.59, 0.11));
  float shade = smoothstep(0.50, -0.05, lit), deep = smoothstep(0.10, -0.50, lit), light = smoothstep(0.55, 0.95, lit), right = smoothstep(0.55, 0.95, n.x), below = smoothstep(0.40, 0.95, -n.y);
  float hue = chroma < 0.001 ? 0.0 : hi == c.r ? mod((c.g - c.b) / chroma, 6.0) : hi == c.g ? (c.b - c.r) / chroma + 2.0 : (c.r - c.g) / chroma + 4.0, pure = smoothstep(0.05, 0.30, chroma) * clamp(0.35 + 1.1 * chroma / max(hi, 0.05), 0.0, 1.0);
  // Round the wheel, each pencil strongest at its own hue (0 red, 1 yellow, 2 green, 3 cyan, 4 blue, 5 magenta).
  #define NEAR(at, wide) max(0.0, 1.0 - abs(mod(hue - (at) + 3.0, 6.0) - 3.0) / (wide))
  float orange = min(1.0, 1.5 * NEAR(0.25, 1.15) + 0.5 * NEAR(5.3, 0.8)), olive = min(1.0, 1.5 * NEAR(1.25, 1.0)), teal = min(1.0, 1.4 * NEAR(2.9, 1.25)), blue = min(1.0, 1.4 * NEAR(4.0, 0.8)), violet = min(1.0, 1.4 * NEAR(5.0, 0.95) + 0.35 * NEAR(5.8, 0.5));
  float press = pure * (1.0 - 0.35 * light) * mix(0.75, 1.0, chroma), dark = smoothstep(0.55, 0.06, lum), pale = smoothstep(0.52, 0.92, lum);
  w.orange = press * orange * mix(1.0, 0.55, pale); w.olive = press * olive * mix(1.0, 0.8, pale); w.teal = press * teal * mix(1.0, 0.7, pale); w.violet = press * violet * mix(1.0, 0.6, pale);
  w.navy = max(press * blue * mix(1.0, 0.5, pale), dark * (1.0 - 0.55 * pure * smoothstep(0.03, 0.16, lum)) * (1.0 - 0.45 * light)); w.white = pale * (1.0 - pure * 0.5) * 0.85;
  if (k == ${KIND.brow}) { w = Wants(0., 0., 0., 0., 0., 1.0); return w; } if (k == ${KIND.eye}) return w;
  // The light, on whatever it is: white where it falls, violet and navy where it does not, and a little of what stands about.
  w.white += light * (0.30 + 0.55 * pale) - 0.55 * shade; w.olive += 0.30 * light * (1.0 - pale); w.violet += 0.55 * shade; w.navy += 0.30 * shade * (0.5 + 0.5 * dark) + 0.45 * deep;
  w.teal += 0.60 * right * (1.0 - orange * pure * 0.4); w.orange += 0.45 * below + 0.22 * shade * pale; return w;
}
/** The page's own weave. */
const float PITCH = 3.0;
float thread(float at, float reach, float along, float id, float share, float seed) { // held at \`at\`, \`reach\` long either way, worn away toward the end
  if (hash(vec2(id, seed)) > share) return 0.0; float gone = (along - at) / reach; if (gone < 0.0 || gone > 1.0) return 0.0;
  return hash(vec2(floor(along / 5.0 + hash(vec2(id, seed)) * 9.0), id * 1.7 + seed)) < 0.12 + 2.2 * (1.0 - gone) ? 0.75 + 0.25 * noise(vec2(along / 30.0, id + seed)) : 0.0;
}
void weave(inout vec3 c, vec2 p) {
  vec2 cell = floor(p / PITCH), f = smoothstep(0.75, 0.25, abs(fract(p / PITCH) - 0.5)); bool first = hash(cell + 3.0) < 0.5; float W = page.x, H = page.y;
  for (int n = 0; n < 2; n++) if ((n == 0) == first) {
    float i = cell.x, x = p.x / W, a = hash(vec2(i, 2.0)), b = hash(vec2(i, 4.0)), m = (x - 0.56) / 0.27, left = 1.0 - smoothstep(0.02, 0.62, x);
    rub(c, bright, f.x * thread(0.0, H * (0.10 + 0.30 * smoothstep(0.0, 0.5, x) * (0.3 + 0.9 * b) + (a > 0.8 ? 0.16 : 0.0)), H - p.y, i, threads * (0.25 + 0.55 * smoothstep(0.1, 0.9, x) + 0.3 * (noise(vec2(i / 13.0, 1.0)) - 0.4)), 11.0), 0.92);
    rub(c, a < 0.32 + 0.3 * (0.2 - x) ? WHITE : OLIVE, f.x * thread(0.0, H * (0.20 + 0.50 * left * (0.35 + 0.9 * a)), p.y, i, threads * (0.12 + 0.72 * left), 12.0), 0.9);
    rub(c, NAVY, f.x * thread(H * (0.02 + 0.10 * a), H * (0.60 + 0.30 * b), p.y, i, threads * (0.24 + 0.72 * exp(-m * m)), 13.0), 0.92);
    rub(c, a < 0.75 ? TEAL : OLIVE, f.x * thread(0.0, H * (0.12 + 0.55 * smoothstep(0.62, 1.0, x) * (0.4 + 0.7 * b)), p.y, i, threads * 0.75 * smoothstep(0.66, 0.98, x), 14.0), 0.92);
  } else {
    float i = cell.y, y = p.y / H, a = hash(vec2(i, 5.0)), b = hash(vec2(i, 6.0)), m = (y - 0.47) / 0.24, v = (y - 0.66) / 0.16;
    rub(c, TEAL, f.y * thread(0.0, W * (0.19 + 0.26 * b + (a > 0.86 ? 0.12 : 0.0)), W - p.x, i, threads * (0.34 + 0.32 * smoothstep(0.95, 0.3, y) + 0.4 * (noise(vec2(i / 13.0, 9.0)) - 0.4)) * (1.0 - 0.6 * smoothstep(0.75, 1.0, y)), 21.0), 0.92);
    rub(c, VIOLET, f.y * thread(0.0, W * (0.22 + 0.26 * a), p.x, i, threads * (0.10 + 0.72 * exp(-v * v)), 22.0), 0.92);
    rub(c, NAVY, f.y * thread(W * (0.03 + 0.18 * a), W * (0.62 + 0.20 * b), p.x, i, threads * (0.18 + 0.70 * exp(-m * m)), 23.0), 0.92);
    rub(c, a < 0.4 ? WHITE : OLIVE, f.y * thread(0.0, W * (0.20 + 0.24 * b), p.x, i, threads * 0.5 * smoothstep(0.55, 0.05, y), 24.0), 0.9);
  }
}
void main() {
  most = textureSize(paint, 0) - 1; scale = unit * 10.0 / 9.0; vec2 whole = vec2(textureSize(paint, 0)) * 0.5; page = whole / scale;
  vec2 p = vec2(gl_FragCoord.x, whole.y - gl_FragCoord.y) / scale; vec3 c = paperAt(paper, p);
  // The hand is not a machine: what it draws again it draws a little off.
  vec2 off = (vec2(noise(p / 26.0 + boil * 7.3), noise(p / 26.0 + 50.0 + boil * 3.1)) - 0.5) * 2.6, o = sheet(p + off); bool here = kindOf(paintAt(o)) != 0;
  if (!here && threads > 0.0) { bool near = false; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; near = near || kindOf(paintAt(sheet(p + vec2(cos(a), sin(a)) * 4.5))) != 0; } if (!near) weave(c, p); }
  if (here) {
    // First the flat of each color, rubbed in; then the strokes, the light ones first.
    float mid, own; Wants w = wants(p + off); rub(c, bright, w.orange * 0.50, 0.60); rub(c, OLIVE, w.olive * 0.50, 0.60); rub(c, TEAL, w.teal * 0.45, 0.60); rub(c, WHITE, w.white * 0.60, 0.65); rub(c, VIOLET, w.violet * 0.40, 0.60); rub(c, NAVY, w.navy * 0.62, 0.90);
    float v1 = stroke(p, 4.6, 11.0 + boil, mid, own); w = wants(vec2(mid, p.y) + off * 0.5); rub(c, bright, v1 * w.orange * (0.7 + 0.8 * own), 0.85); rub(c, OLIVE, v1 * w.olive * (0.6 + 0.9 * own), 0.85);
    float h1 = stroke(p.yx, 4.9, 23.0 + boil, mid, own); w = wants(vec2(p.x, mid) + off * 0.5); rub(c, WHITE, h1 * w.white * (0.6 + 0.7 * own), 0.85); rub(c, VIOLET, h1 * w.violet * (0.7 + 0.7 * own), 0.80); rub(c, NAVY, h1 * w.navy * (0.55 + 0.6 * own), 0.85);
    float v2 = stroke(p + 1.3, 4.1, 37.0 + boil, mid, own); w = wants(vec2(mid - 1.3, p.y) + off * 0.5); rub(c, NAVY, v2 * w.navy * (0.6 + 0.7 * own), 0.90);
    float h2 = stroke(p.yx + 0.7, 4.4, 53.0 + boil, mid, own); w = wants(vec2(p.x, mid - 0.7) + off * 0.5); rub(c, TEAL, h2 * w.teal * (0.8 + 0.6 * own), 0.92);
  }
  // The outline: where one thing ends and another begins, gone over twice.
  float cut = 0.0;
  for (int s = 0; s < 2; s++) {
    vec2 q0 = s == 0 ? o : sheet(p - off * 0.8); float wide = line * scale * 2.0 * (s == 0 ? 1.0 : 0.7), mid = far(q0), got = 0.0; vec4 pc = paintAt(q0), fc = formAt(q0); int kc = kindOf(pc);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982; vec2 q = q0 + vec2(cos(a), sin(a)) * wide; vec4 pq = paintAt(q); int kq = kindOf(pq);
      if (kc == 0) { if (kq != 0) got += 1.0; continue; } if (kq == 0) continue;
      if ((far(q) - mid) / max(0.3, mid) > 0.035) got += 1.0; if (kc == ${KIND.hair} || kq == ${KIND.hair}) continue;
      if (kc != kq && kc < 4 && kq < 4) got += 0.6; if (distance(formAt(q).xy, fc.xy) > 0.36) got += 0.35; if (distance(pq.rgb, pc.rgb) > 0.34) got += 0.25;
    }
    cut = max(cut, smoothstep(0.7, 1.8, got) * (s == 0 ? 0.90 : 0.55));
  }
  // (With no paper of its own, only the line is left outside of what is drawn, as thick as it was laid.)
  if (bare > 0.5 && !here) { ink = vec4(NAVY, 1.0) * clamp(lay(cut) * 0.95, 0.0, 1.0) * step(0.01, cut); return; }
  rub(c, NAVY, cut, 0.95); ink = vec4(c, 1.0);
}`;

/**
 * How many times over to draw a page w by h, to be shown at that size: 1 for a big one. The tooth of the paper is finer than the pixels of a small one,
 * where it would come out as squares. (No more than 2: that is as far as a picture can be brought down in one go and stay smooth.)
 */
export const finely = (w, h) => Math.min(2, Math.max(1, 1440 / Math.max(1, Math.min(w, h))));

export function createCrosshatch() {
  const press = createPress({ finish: FRAGMENT });
  return {
    canvas: press.canvas,
    /**
     * Draws `scene` as `view` has it on a sheet w by h. `page` is one of PAPERS, or one's own { paper, threads }; `bright` is what the orange pencil is changed for ('#rrggbb').
     * `bare` leaves the paper out, so that the sheet is clear where nothing is and can be laid over another of the same page. `boil` is a number: another, and it is all drawn again by the same hand. Small sheets are better drawn bigger and brought down (`finely`). The rest is as print.js has it: `every`, `key`, `middle` and `reach`, and `line`.
     */
    print(scene, view, w, h, { page = 'gray', bright = PENCILS.orange, line = 1.1, bare = false, told = {}, ...more } = {}) {
      const { paper, threads = 0 } = typeof page === 'string' ? PAPERS[page] : page;
      return press.print(scene, view, w, h, { ...more, line, told: { paper: inkOf(paper), bright: inkOf(bright), threads, bare: bare ? 1 : 0, ...told } });
    },
  };
}
