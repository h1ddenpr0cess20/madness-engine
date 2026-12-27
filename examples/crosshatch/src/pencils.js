/**
 * Six colored pencils and a sheet of gray paper. The page comes in as him.js has it (which way things face, how light they are, or which pencil they are
 * asked for in), and is drawn here with strokes that only go up and down or side to side. What is behind him and over him are the threads of weave.js.
 */
import { inkOf as rgb, PAPERS, STROKES, leads } from 'madness-engine/crosshatch';
import { PITCH, STRANDS, THREADS } from './weave.js';

const VERTEX = `#version 300 es
in vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uPage, uWarp, uWeft; uniform vec2 uSize; uniform float uUnit, uBoil, uWoven, uSplit; out vec4 outColor;
const vec3 PAPER = vec3(${rgb(PAPERS.gray.paper).join(', ')});
${leads()}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 leadOf(int i) { return i == 0 ? NAVY : i == 1 ? VIOLET : i == 2 ? OLIVE : i == 3 ? WHITE : i == 4 ? TEAL : ORANGE; }
// The page at (units, down). a: how much of him is there.
vec4 page(vec2 p) { return texelFetch(uPage, ivec2(clamp(p * uUnit, vec2(0), uSize - 1.0)), 0); }

${STROKES}
bool isInk(vec4 d) { vec2 n = abs(d.xy - 0.5); return min(n.x, n.y) > 0.42; }
int inkOf(vec4 d) { bool r = d.x > 0.5, g = d.y > 0.5, b = d.z > 0.5; return r ? (g ? 5 : 4) : g ? (b ? 3 : 2) : b ? 1 : 0; }

// How much of each pencil a place on him asks for.
struct Wants { float white, olive, orange, teal, violet, navy; };
Wants wants(vec4 d) {
  Wants w = Wants(0., 0., 0., 0., 0., 0.); if (d.a < 0.5) return w;
  if (isInk(d)) { w.navy = inkOf(d) == 0 ? 0.55 : 0.0; return w; }
  vec3 n = vec3(d.xy * 2.0 - 1.0, 0.0); n.z = sqrt(max(0.0, 1.0 - dot(n, n)));
  float key = dot(n, vec3(-0.52, 0.50, 0.69)), shade = smoothstep(0.56, 0.02, key), deep = smoothstep(0.18, -0.45, key), right = smoothstep(0.52, 0.95, n.x), below = smoothstep(0.35, 0.95, -n.y), lit = smoothstep(0.62, 0.96, key);
  if (d.z > 0.66) { // skin, and what is as light
    float pale = smoothstep(0.86, 0.98, d.z);
    w.white = 0.30 + 0.62 * lit + 0.5 * pale - 0.5 * shade; w.orange = (0.30 + 0.42 * shade + 0.35 * below) * (1.0 - 0.8 * pale); w.olive = 0.20 * smoothstep(0.2, 0.7, key) * (1.0 - lit) * (1.0 - pale);
    w.violet = 0.62 * shade * (1.0 - 0.6 * right) + 0.25 * deep; w.navy = 0.45 * deep * (1.0 - right); w.teal = 0.75 * right;
  } else if (d.z < 0.32) { // black things and denim
    float dark = d.z < 0.15 ? 1.0 : 0.80;
    w.navy = clamp(dark * (0.95 - 0.55 * lit) + 0.40 * shade, 0.0, 1.2); w.violet = 0.60 * shade; w.teal = 0.9 * right + (1.0 - dark) * 0.9 * smoothstep(0.1, 0.8, key); w.white = (1.0 - dark) * 0.9 * lit; w.olive = 0.42 * lit * dark; w.orange = 0.75 * below;
  } else if (d.z < 0.47) { // rust
    w.orange = 0.92 - 0.25 * lit; w.olive = 0.75 * lit; w.violet = 0.95 * shade; w.navy = 0.55 * shade + 0.45 * deep; w.teal = 0.85 * right;
  } else { // teal
    w.teal = 0.92 - 0.2 * lit; w.white = 0.45 * lit; w.olive = 0.55 * lit; w.navy = 0.75 * shade + 0.3 * deep; w.violet = 0.6 * shade; w.orange = 0.7 * below;
  }
  return w;
}

// The threads: s is which of the strands of this column or row, q how far along it. Gives its pressure here; x is its color.
float strand(sampler2D set, int col, int s, float along, float seed, out int lead) {
  vec4 t = texelFetch(set, ivec2(col, s), 0); lead = int(t.w + 0.5); if (t.z <= 0.0) return 0.0;
  float a = min(t.x, t.y), b = max(t.x, t.y); if (along < a || along > b) return 0.0;
  // (Its free end is worn away to dashes.)
  float left = abs(t.y - along) / max(60.0, 0.55 * (b - a)), cell = hash(vec2(floor(along / 5.0 + hash(vec2(float(col), seed)) * 9.0), float(col) * 1.7 + seed + float(s) * 31.0));
  return cell < 0.12 + 1.25 * left ? t.z * (0.75 + 0.25 * noise(vec2(along / 30.0, float(col) + seed))) : 0.0;
}
void threads(inout vec3 c, vec2 p, float gate, float bare) {
  const float PITCH = ${PITCH.toFixed(1)}; ivec2 at = ivec2(floor(p / PITCH)); vec2 f = fract(p / PITCH) - 0.5; float turn = hash(vec2(at) + 3.0);
  for (int k = 0; k < 2; k++) {
    // Over one and under the next, as cloth is.
    bool up = (k == 0) == (turn < 0.5); int i = up ? at.x : at.y; float along = up ? p.y : p.x, across = up ? f.x : f.y;
    // (In the weave he is let show by where the threads leave off: how light he is there, along the thread.)
    float room = 1.0; if (bare > 0.0) { vec2 q = up ? vec2((float(i) + 0.5) * PITCH, p.y) : vec2(p.x, (float(i) + 0.5) * PITCH); vec4 d = page(q); if (d.a > 0.5) { Wants w = wants(d); float light = isInk(d) ? 0.0 : clamp(1.5 * w.white + 0.5 * w.orange * step(0.66, d.z) + 0.3 * w.olive - 0.35 * w.navy, 0.0, 1.0); room = 1.0 - bare * light; } }
    for (int s = 0; s < ${STRANDS}; s++) { int lead; float press; if (up) press = strand(uWarp, i, s, along, 1.0, lead); else press = strand(uWeft, i, s, along, 7.0, lead); if (press <= 0.0) continue; rub(c, leadOf(lead), press * gate * smoothstep(0.0, 0.45, room) * room * smoothstep(0.75, 0.25, abs(across)), lead == 3 ? 0.85 : 0.92); }
  }
}

vec3 drawAt(vec2 frag) {
  vec2 p = frag / uUnit;
  // The paper: gray, laid, a little uneven.
  vec3 c = paperAt(PAPER, p);
  // The hand is not a machine: what it draws again it draws a little off.
  vec2 off = (vec2(noise(p / 26.0 + uBoil * 7.3), noise(p / 26.0 + 50.0 + uBoil * 3.1)) - 0.5) * 2.6; vec4 here = page(p + off); bool him = here.a > 0.5;
  // (The threads behind stop short of him, so that he has an edge whatever is going on there.)
  float gate = him ? 0.0 : 1.0; if (!him && uWoven < 1.0) for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; if (page(p + vec2(cos(a), sin(a)) * 4.5).a > 0.5) { gate = 0.0; break; } }
  if (gate > 0.0 && uWoven < 1.0) threads(c, p, gate, 0.0);
  if (him && uWoven < 1.0) {
    vec3 under = c; c = paperAt(PAPER, p);
    float mid, own; Wants w;
    // First the flat of each color, rubbed in; then the strokes, the light ones first.
    w = wants(here); rub(c, ORANGE, w.orange * 0.45, 0.55); rub(c, WHITE, w.white * 0.55, 0.60); rub(c, VIOLET, w.violet * 0.35, 0.6); rub(c, NAVY, w.navy * 0.62, 0.90);
    float v1 = stroke(p, 4.6, 11.0 + uBoil, mid, own); w = wants(page(vec2(mid, p.y) + off * 0.5)); rub(c, ORANGE, v1 * w.orange * (0.7 + 0.8 * own), 0.80); rub(c, OLIVE, v1 * w.olive * (0.6 + 0.9 * own), 0.85);
    float h1 = stroke(p.yx, 4.9, 23.0 + uBoil, mid, own); w = wants(page(vec2(p.x, mid) + off * 0.5)); rub(c, WHITE, h1 * w.white * (0.6 + 0.7 * own), 0.85); rub(c, VIOLET, h1 * w.violet * (0.7 + 0.7 * own), 0.80); rub(c, NAVY, h1 * w.navy * (0.55 + 0.6 * own), 0.85);
    float v2 = stroke(p + 1.3, 4.1, 37.0 + uBoil, mid, own); w = wants(page(vec2(mid - 1.3, p.y) + off * 0.5)); rub(c, NAVY, v2 * w.navy * (0.6 + 0.7 * own), 0.90);
    float h2 = stroke(p.yx + 0.7, 4.4, 53.0 + uBoil, mid, own); w = wants(page(vec2(p.x, mid - 0.7) + off * 0.5)); rub(c, TEAL, h2 * w.teal * (0.8 + 0.6 * own), 0.92);
    // What was asked for by name, pressed hard, and gone over again a little off.
    vec4 twice = page(p - off * 0.8); if (isInk(here)) rub(c, leadOf(inkOf(here)), 0.82, 0.95); if (twice.a > 0.5 && isInk(twice)) rub(c, leadOf(inkOf(twice)), 0.55, 0.8);
    c = mix(c, under, uWoven);
  }
  // Threads that cross in front of him; and all of him, when he is only what they leave.
  if (uWoven > 0.0) {
    // (Under the threads: his darks rubbed in, and the light on him gone over in white.)
    if (him) { float mid, own, h = stroke(p.yx, 4.4, 61.0 + uBoil, mid, own); Wants w = wants(page(vec2(p.x, mid))); bool ink = isInk(here); rub(c, NAVY, uWoven * (ink ? 0.95 : 0.62 * w.navy), 0.95); if (!ink) { rub(c, ORANGE, uWoven * 0.6 * wants(here).orange, 0.8); rub(c, WHITE, uWoven * h * 1.1 * w.white, 0.9); } }
    threads(c, p, uWoven, uWoven);
    if (him && isInk(here)) rub(c, leadOf(inkOf(here)), 0.8 * uWoven, 0.9);
  }
  return c;
}
void main() {
  vec2 frag = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y); vec3 c = drawAt(frag);
  // (Printed twice, a little apart: the plates for the warm and the cold no longer meet.)
  if (uSplit > 0.0) { vec3 b = drawAt(frag + vec2(uSplit * uUnit, 0.0)); c = vec3(c.r, 0.5 * (c.g + b.g), b.b); }
  outColor = vec4(c, 1.0);
}`;

export function createPencils(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('WebGL 2 is not to be had');
  canvas.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const program = gl.createProgram(); gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT)); gl.bindAttribLocation(program, 0, 'at'); gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program)); gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = (n) => gl.getUniformLocation(program, n), where = Object.fromEntries(['uSize', 'uUnit', 'uBoil', 'uWoven', 'uSplit'].map((n) => [n, at(n)]));
  const sheets = ['uPage', 'uWarp', 'uWeft'].map((name, i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.uniform1i(at(name), i); return t; });
  return {
    /** Draws `page` (a canvas) with the threads `warp` and `weft`; `unit` is how many pixels a pencil's unit is, `woven` 0 to 1 how far he is made of nothing but threads. */
    draw(page, { warp, weft }, { unit, boil = 0, woven = 0, split = 0 }) {
      const { width: W, height: H } = canvas; gl.viewport(0, 0, W, H);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sheets[0]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page);
      [warp, weft].forEach((set, i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, THREADS, STRANDS, 0, gl.RGBA, gl.FLOAT, set); });
      gl.uniform2f(where.uSize, W, H); for (const [k, v] of Object.entries({ uUnit: unit, uBoil: boil, uWoven: woven, uSplit: split })) gl.uniform1f(where[k], v);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
