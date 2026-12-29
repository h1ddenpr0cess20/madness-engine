/**
 * How he is drawn: a photograph pulled apart into flat tones, as sports posters were in 1972, with no lines. Every surface has four steps of its
 * own color; where one part of him crosses another a hair of the paper shows, as it does round the edge of a stencil. The one thing that is not
 * calm is the muscle at work, in hot rings that travel as it pulls.
 *
 * This is a finish for the engine's press (madness-engine/print), and so a second pass over what it noted of each pixel.
 */
import { createPress, FINISH, inkOf } from 'madness-engine/print';

/** What each surface is noted as (`kind` in a mesh's userData). 7 is the press's own. */
export const KIND = { shirt: 1, skin: 2, eye: 3, hair: 4, brow: 5, shorts: 6, shoes: 8, socks: 9, face: 10, floor: 11, mat: 12, iron: 13, steel: 14, accent: 15 };

/** The pages. Tones go from lit to dark; `hot` from the edge of a muscle to its middle. */
export const PAGES = {
  sky: { paper: '#8ecbea', big: '#a9dbf3', ink: '#0a2a55', skin: ['#ffffff', '#cfe6f1', '#6fa3c8', '#24568c'], shirt: ['#2f80c8', '#1a5ea6', '#0f427e', '#0a2a55'], shorts: ['#f4f8fa', '#b9d6e6', '#6d9fc4', '#2b5f93'], dark: ['#1a4f8c', '#0a2a55'], hot: ['#ffd93b', '#ff8f1f', '#ec3a1a'], fall: '#6fb3d8' },
  leaf: { paper: '#7fc06a', big: '#93cf7e', ink: '#0d3a2a', skin: ['#ffffff', '#d9efc9', '#86bb80', '#2c7049'], shirt: ['#1f8a5b', '#126c48', '#0c4f38', '#0d3a2a'], shorts: ['#f6faf0', '#c2dfb4', '#78ae78', '#2f7450'], dark: ['#17573d', '#0d3a2a'], hot: ['#ffe14a', '#ff9a24', '#ea3d24'], fall: '#64a653' },
  silver: { paper: '#cfd6da', big: '#dfe5e8', ink: '#15294a', skin: ['#ffffff', '#e9eef0', '#9fb4c4', '#4b6c8c'], shirt: ['#4d9fd6', '#2a7dbb', '#1b5a94', '#15396a'], shorts: ['#2c4d7c', '#213c66', '#182d50', '#101f3a'], dark: ['#33547e', '#15294a'], hot: ['#ffd23a', '#ff8a28', '#e93620'], fall: '#b3bec5' },
  deep: { paper: '#123f86', big: '#1b4f9d', ink: '#f2f8fc', skin: ['#ffffff', '#bfe0f2', '#5b9fd0', '#2467a8'], shirt: ['#8fd0ee', '#5cb0de', '#3389c4', '#1f68a8'], shorts: ['#f4f8fa', '#a9cfe4', '#5a95c4', '#2b66a2'], dark: ['#0f3068', '#081f47'], hot: ['#ffe04a', '#ff9a24', '#f24a1f'], fall: '#0d3270' },
  sun: { paper: '#ffc93a', big: '#ffd866', ink: '#4a1030', skin: ['#ffffff', '#ffefc0', '#f3a53a', '#b9551f'], shirt: ['#1f8fc0', '#14709f', '#0e527a', '#0a3a5a'], shorts: ['#ffffff', '#ffe9ae', '#e7a03a', '#a8551f'], dark: ['#134a6a', '#0a2f48'], hot: ['#ff8fb0', '#f03a6a', '#b80f3c'], fall: '#f2b01e' },
  lilac: { paper: '#c3b0dc', big: '#d1c1e6', ink: '#33205c', skin: ['#ffffff', '#ece3f5', '#a58fc8', '#5f4893'], shirt: ['#7fc6a8', '#54a98a', '#378a6e', '#246752'], shorts: ['#5b4393', '#483379', '#36255f', '#281b48'], dark: ['#4c3680', '#33205c'], hot: ['#fff07a', '#ffc23a', '#ff7f2a'], fall: '#ad97cb' },
};

const finish = `${FINISH}
uniform vec3 skin[4], shirt[4], shorts[4], dark[2], hot[3], fall; uniform vec4 flat_; uniform float flowing, pull, rings, gap;
/** The tone at p: its color, and whether there is anything. */
vec4 tone(vec2 p) {
  vec4 c = paintAt(p); int k = kindOf(c); if (k == 0) return vec4(0.0);
  vec4 f = formAt(p); float many = 1.0, near = far(p);
  // (Evened out over its own surface, so that where one tone meets the next is a line and not a scatter.)
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963, r = sqrt((float(i) + 0.6) / 12.0) * 4.4 * unit * (k == ${KIND.hair} ? 0.7 : k == ${KIND.face} ? 0.55 : 1.0); vec2 q = p + vec2(cos(a), sin(a)) * r; vec4 o = paintAt(q); if (kindOf(o) == k && abs(far(q) - near) < 0.05) { f += formAt(q); c += o; many += 1.0; } }
  f /= many; c /= many; float lit = f.z * 2.0 - 1.0;
  if (k == ${KIND.floor}) return lit < 0.2 ? vec4(fall, 1.0) : vec4(0.0);
  if (k == ${KIND.eye}) return vec4(dot(c.rgb, vec3(0.33)) < 0.42 ? dark[1] : skin[0], 1.0);
  if (k == ${KIND.brow}) return vec4(dark[1], 1.0);
  int s = lit > 0.42 ? 0 : lit > 0.02 ? 1 : lit > -0.42 ? 2 : 3;
  float heat = c.r, ring = c.b; vec3 on;
  if (k == ${KIND.face}) { float lum = c.r; if (lum < 0.44) s = max(s, 2); if (lum < 0.3) s = 3; heat = c.b > 0.0 ? smoothstep(0.35, 0.75, 1.0 - c.b / max(c.r * 0.62, 0.01)) : 0.0; ring = 0.4; on = skin[s]; }
  else if (k == ${KIND.skin}) on = skin[s];
  else if (k == ${KIND.shirt}) on = shirt[s];
  else if (k == ${KIND.shorts}) on = shorts[s];
  else if (k == ${KIND.socks}) on = skin[s > 1 ? 1 : 0];
  else if (k == ${KIND.shoes}) on = c.g > 0.5 ? skin[s > 1 ? 1 : 0] : dark[s > 1 ? 1 : 0];
  else if (k == ${KIND.hair}) on = dark[lit > 0.34 ? 0 : 1];
  else if (k == ${KIND.mat}) on = s > 1 ? shirt[2] : shirt[1];
  else if (k == ${KIND.iron}) on = dark[s > 0 ? 1 : 0];
  else if (k == ${KIND.steel}) on = s > 1 ? skin[2] : skin[s];
  else on = s > 1 ? shirt[2] : shirt[0];
  if (k == ${KIND.shirt} || k == ${KIND.skin} || k == ${KIND.shorts} || k == ${KIND.face}) {
    // What works: from its edge to its middle, and rings that travel out of it as it pulls.
    float h = heat * (0.86 + 0.22 * pull);
    if (h > 0.24) {
      vec3 warm;
      if (h < 0.52) warm = s > 1 ? hot[1] : hot[0];
      else { float w = rings > 0.0 ? fract((1.0 - ring) * rings - flowing) : 0.7; int b = w < 0.42 ? 2 : 1; if (s > 1) b = 2; warm = hot[b]; if (s > 2) warm = mix(hot[2], dark[1], 0.35); if (s == 0 && w > 0.86) warm = hot[0]; }
      on = warm;
    }
  }
  return vec4(on, 1.0);
}
void main() {
  most = textureSize(paint, 0) - 1; vec2 at = gl_FragCoord.xy * 2.0; ink = vec4(0.0);
  for (int s = 0; s < 4; s++) {
    vec2 q = at + vec2(s & 1, s >> 1) - 0.5; int k = kindOf(paintAt(q)); if (k == 0) continue;
    if (flat_.a > 0.5) { if (k != ${KIND.floor}) ink += vec4(flat_.rgb, 1.0) * 0.25; continue; }
    vec4 c = tone(q); float mid = far(q), cut = 0.0;
    // The stencil's bridge: on whatever is further off, along the edge of what is in front of it.
    if (k != ${KIND.floor} && k != ${KIND.hair} && k != ${KIND.eye} && k != ${KIND.brow}) for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; vec2 o = q + vec2(cos(a), sin(a)) * gap * unit * 2.0; int n = kindOf(paintAt(o)); if (n != 0 && n != ${KIND.floor} && n != ${KIND.mat} && mid - far(o) > 0.028 + mid * 0.004) cut += 1.0; }
    if (cut > 1.5) c = vec4(k == ${KIND.mat} ? fall : shirt[3], 1.0);
    ink += c * 0.25;
  }
}`;

const tones = new Map(), list = (colors) => colors.flatMap(inkOf);
function inksOf(page) { if (!tones.has(page)) { const p = PAGES[page]; tones.set(page, { skin: list(p.skin), shirt: list(p.shirt), shorts: list(p.shorts), dark: list(p.dark), hot: list(p.hot), fall: inkOf(p.fall) }); } return tones.get(page); }

/** `print(scene, view, w, h, { page, flow, pull, rings, flat })`: him on a clear sheet; `flat` is one color for all of him. */
export function createPoster() {
  const press = createPress({ finish }), { canvas } = press, gl = canvas.getContext('webgl2');
  // (The press sends plain numbers and vectors. The lists of colors go to the program it is using by hand, once for every change of page.)
  let program = null, had = null;
  const use = gl.useProgram.bind(gl); gl.useProgram = (p) => { use(p); if (p === program?.p && had !== want) { had = want; for (const [name, v] of Object.entries(inksOf(want))) gl.uniform3fv(program.at[name], v); } };
  let want = 'sky';
  return {
    canvas,
    print(scene, view, w, h, { page = 'sky', flow = 0, pull = 0, rings = 3, flat = null, key, gap = 1.3, middle = [0, 0.9, 0] }) {
      want = page;
      if (!program) { press.print(scene, view, w, h, { key, middle, reach: 2.05 }); const p = gl.getParameter(gl.CURRENT_PROGRAM); program = { p, at: Object.fromEntries(['skin', 'shirt', 'shorts', 'dark', 'hot', 'fall'].map((n) => [n, gl.getUniformLocation(p, n)])) }; }
      return press.print(scene, view, w, h, { key, middle, reach: 2.05, flat, told: { flowing: flow, pull, rings, gap } });
    },
  };
}
