/**
 * How it is all drawn: his own noir (madness-engine's), and everything else in the same hand: two flat tones off one low lamp, a thin dark line, a film's
 * grain. What color there is comes from what lights him: a flame, a coal, a screen. Those are `lights`, laid on as flat shapes too.
 */
import * as GFX from 'madness-engine/gfx';

const f = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(', ')})`;
/** The page, and the ink (linear). */
export const PAPER = [0.0028, 0.0046, 0.0032], INK = [0.0011, 0.0018, 0.0012];
/** '#rrggbb' to linear. */
export const linear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

const NOISE = `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return v / 0.9375; }`;
const PAGE = `uniform float uBoil, uPixel;${NOISE}
vec3 srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
vec3 grain(vec3 c, vec2 px) { float g = hash12(floor(px) + uBoil * 17.0) - 0.5, h = vnoise(px * 0.55 + uBoil * 5.3) - 0.5; return max(c * (1.0 + 0.17 * g + 0.15 * h) + 0.0010 * (g + h), 0.0); }`;
// Three lights. Each falls in two flat tones, and dies away in steps.
const SHINE = `uniform vec4 uAt0, uAt1, uAt2; uniform vec3 uCol0, uCol1, uCol2;
float steps(float v, float n) { float q = v * n; return (floor(q) + smoothstep(0.42, 0.58, fract(q))) / n; }
vec3 one(vec4 at, vec3 color, vec3 P, vec3 N) {
  vec3 d = at.xyz - P; float r = length(d), n = dot(N, d / max(r, 1e-4)), near = at.w * at.w / (at.w * at.w + r * r);
  return color * (0.45 * smoothstep(0.085, 0.115, n) + 0.55 * smoothstep(0.60, 0.63, n)) * steps(near, 9.0);
}
vec3 shine(vec3 P, vec3 N) { return one(uAt0, uCol0, P, N) + one(uAt1, uCol1, P, N) + one(uAt2, uCol2, P, N); }`;
const VERTEX = (colored = true, body = '') => `varying vec3 vP, vN, vC; varying vec2 vUv;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0); vP = at.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = ${colored ? 'color' : 'vec3(0.0)'}; vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;${body}
}`;

/** All the materials share these, so that one `set` is seen by every one of them. */
export function createLook() {
  const value = (v) => ({ value: v }), four = () => new GFX.Vector4(0, 0, 0, 1), three = () => new GFX.Vector3();
  const shared = { uBurn: value(0), uBoil: value(0), uPixel: value(1), uLamp: value(1), uAt0: value(four()), uAt1: value(four()), uAt2: value(four()), uCol0: value(three()), uCol1: value(three()), uCol2: value(three()), uKey: value(three()), uHead: value(four()), uHaze: value(1), uTime: value(0) };
  const make = (name, uniforms, vertex, fragment, more = {}) => new GFX.ShaderMaterial({ name, uniforms: { ...shared, ...uniforms }, glsl: { vertex, fragment: `varying vec3 vP, vN, vC; varying vec2 vUv;\n${fragment}` }, ...more });

  // ——— Things. A vertex has its color, and in `uv` what it is: x 1 burns with its own light, 2 is glass or steel.
  const thing = make('up late thing', {}, VERTEX(), `${PAGE}${SHINE} uniform vec3 uKey; uniform float uLamp;
void main() {
  vec2 px = gl_FragCoord.xy / uPixel; vec3 N = normalize(vN), eye = normalize(cameraPosition - vP); if (!gl_FrontFacing) N = -N;
  float ndl = dot(N, uKey), lit = smoothstep(-0.012, 0.012, ndl - 0.16); vec3 base = vC * vec3(0.80, 0.82, 0.74);
  vec3 c = base * mix(${f([0.36, 0.40, 0.39])}, vec3(1.0), lit) * uLamp + (vC * 1.5 + 0.012) * shine(vP, N);
  if (vUv.x > 1.5) { vec3 h = reflect(-eye, N); c += (vec3(0.10, 0.12, 0.11) * uLamp + 0.35 * shine(vP, h)) * smoothstep(0.80, 0.83, dot(h, uKey) + 0.02) + 0.5 * shine(vP, h) * smoothstep(0.02, 0.05, length(shine(vP, h))); }
  if (vUv.x > 0.5 && vUv.x < 1.5) c = vC;
  gl_FragColor = vec4(srgb(grain(c, px)), 1.0);
}`, { side: GFX.DoubleSide, vertexColors: true });
  // Its line: the same thing a little fatter, seen from inside, as wide on the page wherever it is.
  const line = make('up late line', { uWide: value(1.5), uTall: value(1080) }, `uniform float uWide, uTall, uBoil; varying vec3 vP, vN, vC; varying vec2 vUv;${NOISE}
void main() {
  vP = vN = vC = vec3(0.0); vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); float px = -mv.z * 2.0 / (projectionMatrix[1][1] * uTall);
  mv.xyz += normalize(normalMatrix * normal) * min(uWide * px, 0.004) * (0.75 + 0.5 * vnoise(position.xy * 9.0 + position.z * 5.0 + uBoil * 3.0)) * step(uv.x, 0.9 + uv.y);
  gl_Position = projectionMatrix * mv;
}`, `${PAGE} void main() { gl_FragColor = vec4(srgb(grain(${f(INK)}, gl_FragCoord.xy / uPixel)), 1.0); }`, { side: GFX.BackSide });
  /** A picture on glass (a canvas): a tube's lines over it, brighter in the middle. */
  const screen = (map, lines) => make('up late screen', { uMap: value(map), uLit: value(1), uLines: value(lines) }, VERTEX(false), `${PAGE} uniform sampler2D uMap; uniform float uLit, uLines;
void main() {
  vec2 q = vUv * 2.0 - 1.0; vec3 c = texture(uMap, vUv).rgb; c = pow(c, vec3(2.2));
  c *= 0.80 + 0.20 * mix(smoothstep(-0.4, 0.4, sin(vUv.y * uLines * 6.2832)), 0.5, smoothstep(0.28, 0.45, fwidth(vUv.y * uLines))); c *= 1.0 - 0.35 * dot(q, q) * 0.6; c = c * uLit + vec3(0.004, 0.006, 0.005);
  vec2 g = vUv - vec2(0.24, 0.80); c += 0.02 * step(abs(g.x + g.y * 0.6) * 1.0, 0.05) * step(abs(g.y), 0.10);
  gl_FragColor = vec4(srgb(grain(c, gl_FragCoord.xy / uPixel)), 1.0);
}`);

  /** What a light does to one of his surfaces, over the noir: it is let down by the lamp (`uLamp`), and lit by the lights, in its own `color`. */
  const over = (color, { skin = false, eye = false, rolled = false, floor = 0.02, gain = 1 } = {}) => make('up late light', { uAlbedo: value(new GFX.Vector3(...color.map((v) => v * gain + floor))) }, VERTEX(false, '\n  gl_Position.z -= 0.00002 * gl_Position.w;'), `${PAGE}${SHINE} uniform vec3 uAlbedo; uniform vec4 uHead; uniform float uLamp;
void main() {
  vec3 N = normalize(vN), albedo = uAlbedo;${eye ? `
  // (An iris, as the engine draws one: people/shonen.js, irisTexels.)
  float r = length((vUv - 0.5) * vec2(1.0, 0.86)); albedo = r < 0.095 ? vec3(0.0) : r < 0.325 ? vec3(0.075, 0.150, 0.095) * (r > 0.283 ? 0.12 : 1.0) * (1.0 - 0.75 * smoothstep(0.40, 0.75, vUv.y)) : uAlbedo;` : ''}${skin ? `
  // (On his face the light has the shape of his head more than of every plane of it, as it would be drawn.)
  vec3 h = vP - uHead.xyz; float by = 1.0 - smoothstep(0.10, 0.15, length(h)); N = normalize(N + 0.9 * by * normalize(h));` : ''}
  ${rolled ? `// (The paper of it is lit by its own end, which it points away from.)
  N = normalize(0.55 * N + normalize(uAt0.xyz - vP));` : ''}
  vec3 c = srgb(albedo * shine(vP, N)); float a = max(1.0 - uLamp, max(c.r, max(c.g, c.b)));
  if (a < 0.004) discard;
  gl_FragColor = vec4(c / a, a);
}`, { transparent: true, depthWrite: false });

  /** The end of it: gray ash over a coal, which shows through in cracks, and burns through altogether while he draws on it. */
  const coal = make('up late coal', {}, VERTEX(false, '\n  gl_Position.z -= 0.00004 * gl_Position.w;'), `${PAGE} uniform vec4 uAt0; uniform float uBurn;
void main() {
  vec3 q = (vP - uAt0.xyz) * 420.0; float n = 0.6 * vnoise(q.xy + q.z * 0.7) + 0.4 * vnoise(q.yz * 2.3 + q.x), hot = 0.24 + 0.86 * uBurn, open = smoothstep(1.0 - hot - 0.05, 1.0 - hot + 0.05, n), core = smoothstep(1.62 - hot - 0.05, 1.62 - hot + 0.05, n);
  vec3 c = mix(vec3(0.060, 0.045, 0.040) + vec3(0.10, 0.02, 0.0) * uBurn, vec3(1.0, 0.24, 0.03), open); c = mix(c, vec3(1.0, 0.70, 0.30), core);
  gl_FragColor = vec4(srgb(c), 1.0);
}`);

  // ——— Smoke: ribbons (uv.x across, uv.y how old, 0 to 1), puffs and rings.
  const smokeVertex = `varying vec3 vP, vN, vC; varying vec2 vUv; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = normal; vC = color; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const LIT = `${PAGE}${SHINE} uniform float uLamp;
vec3 smoke(float tone) { vec3 L = vec3(0.0); L += uCol0 * uAt0.w * uAt0.w / (uAt0.w * uAt0.w + dot(uAt0.xyz - vP, uAt0.xyz - vP)); L += uCol1 * uAt1.w * uAt1.w / (uAt1.w * uAt1.w + dot(uAt1.xyz - vP, uAt1.xyz - vP)); L += uCol2 * uAt2.w * uAt2.w / (uAt2.w * uAt2.w + dot(uAt2.xyz - vP, uAt2.xyz - vP));
  return (vec3(0.115, 0.135, 0.120) * (0.35 + 0.65 * uLamp) + L * 0.42) * tone; }`;
  const see = { vertexColors: true, transparent: true, depthWrite: false, side: GFX.DoubleSide };
  // (A sheet, folded: thick at its folds, next to nothing between. vC: a number of its own, how strong, how far up it is in meters.)
  const ribbon = make('up late ribbon', {}, smokeVertex, `${LIT}
void main() {
  float a = vUv.y, u = vUv.x, s = vC.z * 11.0 + vC.x * 9.0; float open = smoothstep(0.0, 0.35, a);
  float e1 = (0.72 + 0.2 * sin(s * 0.9)) * mix(0.3, 1.0, open), e2 = -(0.70 + 0.22 * sin(s * 0.7 + 1.9)) * mix(0.3, 1.0, open), m = mix(e2, e1, 0.5 + 0.42 * sin(s * 1.15 + vC.x * 4.0)), k = mix(e2, e1, 0.5 + 0.4 * sin(s * 0.8 + 2.6 + vC.x * 2.0));
  float w = mix(0.24, 0.055, smoothstep(0.0, 0.3, a)), l = max(max(smoothstep(w, w * 0.45, abs(u - e1)), smoothstep(w, w * 0.45, abs(u - e2))), max(smoothstep(w * 1.5, w * 0.7, abs(u - m)), 0.7 * smoothstep(w, w * 0.4, abs(u - k))));
  float inside = smoothstep(e2 - 0.02, e2 + 0.02, u) * smoothstep(e1 + 0.02, e1 - 0.02, u), sheet = inside * (0.16 + 0.16 * step(m, u) + 0.12 * step(u, k));
  float gone = smoothstep(1.0, 0.45, a) * smoothstep(0.0, 0.012, a), torn = smoothstep(a * 0.9 - 0.35, a * 0.9 - 0.2, vnoise(vec2(u * 2.5, s * 0.8)));
  float al = clamp(max(l * 0.80, sheet) * gone * torn * vC.y, 0.0, 0.9); if (al < 0.01) discard;
  gl_FragColor = vec4(srgb(smoke(l > 0.5 ? 1.35 : 0.75)), al);
}`, see);
  // (A cloud with a hard edge, in two tones. vC: a number of its own, how strong, how old 0 to 1.)
  const puff = make('up late puff', {}, smokeVertex, `${LIT}
void main() {
  vec2 q = vUv * 2.0 - 1.0; float r = length(q), a = atan(q.y, q.x), n = vnoise(vec2(cos(a), sin(a)) * 1.5 + vC.x * 41.0), b = vnoise(q * 2.6 + vC.x * 17.0 - vec2(0.0, vC.z * 1.5));
  // (Lobes, as a cloud is drawn; it thins from the outside, and then holes come in it.)
  float d = 0.62 + 0.34 * n - r, hole = smoothstep(vC.z * 1.5 - 0.62, vC.z * 1.5 - 0.56, b), body = smoothstep(0.0, 0.025, d) * hole, top = smoothstep(0.0, 0.03, q.y * 0.7 + 0.5 * (n - 0.5) + 0.35 * (b - 0.5));
  float al = body * mix(0.17, 0.27, top) * vC.y * (1.0 - 0.5 * vC.z); if (al < 0.01) discard;
  gl_FragColor = vec4(srgb(smoke(0.80 + 0.45 * top)), al);
}`, see);
  const ring = make('up late ring', {}, smokeVertex, `${LIT}
void main() {
  vec2 q = vUv * 2.0 - 1.0; float a = atan(q.y, q.x), r = length(q), age = vC.z; vec2 at = vec2(cos(a), sin(a));
  float wob = (fbm(at * 1.6 + vC.x * 13.0 + age) - 0.5) * (0.05 + 0.22 * age), mid = 0.74 + wob, w = mix(0.13, 0.075, age) * (0.7 + 0.6 * fbm(at * 2.3 + vC.x * 5.0));
  float d = (r - mid) / w, body = smoothstep(1.0, 0.9, abs(d)), curl = sin(a * 9.0 + d * 2.4 + vC.x * 20.0 + age * 9.0), dark = smoothstep(0.05, 0.2, curl), rim = smoothstep(0.62, 0.72, abs(d)) * body;
  float torn = smoothstep(age * 1.25 - 0.42, age * 1.25 - 0.32, fbm(vec2(at * 2.0 + vC.x * 3.0)));
  float al = body * torn * (0.42 + 0.20 * dark + 0.38 * rim) * vC.y; if (al < 0.01) discard;
  gl_FragColor = vec4(srgb(smoke(0.8 + 0.4 * dark + 0.45 * rim)), al);
}`, see);
  // (What burns. vC: 0 a flame or 1 a coal, how strong, a number of its own.)
  const fire = make('up late fire', {}, smokeVertex, `${PAGE}
void main() {
  vec2 q = vUv * 2.0 - 1.0; vec3 c = vec3(0.0); float al = 0.0;
  if (vC.x < 0.5) {
    float y = vUv.y, lean = 0.22 * y * y * sin(vC.z * 9.0 + y * 3.0), x = q.x - lean, wide = 0.62 * pow(max(sin(3.1416 * pow(y, 0.62)), 0.0), 0.9) * (1.0 - 0.45 * y) + 0.02, in_ = 0.56 * wide, tall = smoothstep(0.80, 0.70, y);
    float body = smoothstep(wide, wide - 0.05, abs(x)) * step(0.015, y) * step(y, 0.985), core = smoothstep(in_, in_ - 0.05, abs(x)) * tall * step(0.10, y);
    c = mix(vec3(1.0, 0.30, 0.035), vec3(1.0, 0.80, 0.36), core); c = mix(c, vec3(0.09, 0.16, 0.50), smoothstep(0.16, 0.10, y) * 0.8); al = body * vC.y;
  } else {
    // (Only what it throws on the smoke round it: the coal is his cigarette's own end.)
    float r = length(q), k = vC.y; c = vec3(1.0, 0.24, 0.035);
    al = (0.10 + 0.34 * k) * (smoothstep(0.36, 0.33, r) * 0.42 + smoothstep(0.64, 0.61, r) * 0.34 + smoothstep(0.98, 0.95, r) * 0.24);
  }
  if (al < 0.01) discard; gl_FragColor = vec4(srgb(c), al);
}`, see);
  // ——— The page: what hangs in the air of the room, in three flat tones, and the light in it.
  const spot = () => value(four()), dye = () => value(three());
  const haze = make('up late haze', { uSpot0: spot(), uSpot1: spot(), uDye0: dye(), uDye1: dye(), uWay: value(four()), uAspect: value(1.6), uPaper: value(new GFX.Vector3(...PAPER)), uDrift: value(new GFX.Vector2()) }, `varying vec3 vP, vN, vC; varying vec2 vUv; void main() { vP = vN = vC = vec3(0.0); vUv = position.xy; gl_Position = vec4(position.xy, 0.5, 1.0); }`, `${PAGE}
uniform vec4 uSpot0, uSpot1, uWay; uniform vec3 uDye0, uDye1, uPaper; uniform float uAspect, uTime, uHaze; uniform vec2 uDrift;
float flat5(float v, float n) { float q = v * n; return (floor(q) + smoothstep(0.46, 0.54, fract(q))) / n; }
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y), q = p * 0.75 + uDrift + vec2(uTime * 0.018, -uTime * 0.03);
  float w = fbm(q * vec2(0.8, 1.5) + 3.0), n = fbm(vec2(q.x * 0.9, q.y * 2.1) + vec2(w * 1.9, w * 1.1) - uTime * 0.012);
  float tone = smoothstep(0.500, 0.510, n) + smoothstep(0.585, 0.595, n) + smoothstep(0.665, 0.675, n);
  vec3 c = uPaper * (1.0 + 0.42 * tone * uHaze);
  // A light in it: strongest near, in steps, and where the smoke is thick. uWay: which way the first shines (x, y), how wide, how much of it that is.
  vec2 d0 = p - uSpot0.xy * vec2(uAspect, 1.0), d1 = p - uSpot1.xy * vec2(uAspect, 1.0); float r0 = length(d0), r1 = length(d1);
  float cone = mix(1.0, smoothstep(uWay.z - 0.012, uWay.z + 0.012, dot(d0 / max(r0, 1e-3), uWay.xy) + (n - 0.5) * 0.10), uWay.w);
  float g0 = uSpot0.z * uSpot0.z / (uSpot0.z * uSpot0.z + r0 * r0) * cone, g1 = uSpot1.z * uSpot1.z / (uSpot1.z * uSpot1.z + r1 * r1), thick = 0.45 + 0.35 * tone * min(uHaze, 1.3);
  c += uDye0 * flat5(clamp(g0 * thick, 0.0, 1.0), 14.0) + uDye1 * flat5(clamp(g1 * thick, 0.0, 1.0), 14.0);
  gl_FragColor = vec4(srgb(grain(c, gl_FragCoord.xy / uPixel)), 1.0);
}`, { depthTest: false, depthWrite: false });

  return {
    shared, thing, line, screen, over, coal, ribbon, puff, ring, fire, haze,
    /** `lights`: up to three { at, range, color (linear) }; `lamp`, how much of the noir's own light is left; `key`, which way that comes from in the world. */
    set({ boil, pixel, burn = 0, lamp = 1, lights = [], key, head, time, thick = 1 }) {
      shared.uBoil.value = boil % 64; shared.uPixel.value = pixel; shared.uBurn.value = burn; shared.uLamp.value = lamp; shared.uTime.value = time; shared.uHaze.value = thick;
      if (key) shared.uKey.value.set(...key); if (head) shared.uHead.value.set(...head, 0);
      for (let i = 0; i < 3; i++) { const l = lights[i]; shared[`uAt${i}`].value.set(...(l?.at ?? [0, 0, 0]), l?.range ?? 1); shared[`uCol${i}`].value.set(...(l?.color ?? [0, 0, 0])); }
    },
  };
}
