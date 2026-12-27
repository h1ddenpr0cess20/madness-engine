/**
 * Cut paper: the look of the whole film, and all it is allowed. Four papers (clay, mint, black, bone), hard edges, and no line round anything:
 * where one black thing passes in front of another, a sliver of the page is left between them, as if it had been cut out with a knife.
 */
import { FINISH, inkOf, KIND } from 'madness-engine/print';

export const PAPER = { clay: '#e4562f', mint: '#2cd3a0', black: '#0c0b0e', bone: '#f6ecdb' };
const RGB = Object.fromEntries(Object.entries(PAPER).map(([k, v]) => [k, inkOf(v)]));
/** Added to a mesh's `kind` if it is one of Sam's, and what shines whatever the light does. */
export const SAMS = 8, LAMP = 6;

/** The second pass of the press (madness-engine/print): what is lit in one paper, what is not in another. */
export const CUT = `${FINISH}
uniform vec3 clay, mint, black, bone; uniform vec4 flat_; uniform float gap, bite;
/** The color here, or nothing. */
vec4 cutAt(vec2 p) {
  vec4 c = paintAt(p); int k = kindOf(c); if (k == 0) return vec4(0.0);
  // (Each light smoothed over its own surface, so that its edge is one a pair of scissors could make.)
  vec4 f = formAt(p) * 2.0; float many = 2.0;
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963, r = sqrt(float(i) + 1.0) * 1.9; vec2 q = p + vec2(cos(a), sin(a)) * unit * r; if (kindOf(paintAt(q)) == k) { f += formAt(q); if (k == ${KIND.any}) c.rgb += paintAt(q).rgb; many += 1.0; } }
  f /= many; if (k == ${KIND.any}) c.rgb /= many - 1.0;
  bool sam = k > ${SAMS}; if (sam) k -= ${SAMS};
  vec3 own = sam ? mint : clay; float lit = f.z * 2.0 - 1.0 - bite, lum = dot(c.rgb, vec3(0.3, 0.59, 0.11)), hi = max(c.r, max(c.g, c.b)), chroma = hi - min(c.r, min(c.g, c.b));
  vec3 got = black;
  if (k == ${LAMP}) got = bone;
  else if (k == ${KIND.any}) got = chroma > 0.3 ? (c.r > c.g ? clay : mint) : lum > 0.45 ? (lit > -0.1 ? bone : mint) : f.w - bite > 0.5 ? mint : black;
  else if (k == ${KIND.eye}) got = lum < 0.42 ? black : bone;
  else if (k == ${KIND.brow}) got = black;
  else if (k == ${KIND.skin}) got = lit > 0.16 ? bone : lit > -0.3 ? own : black;
  else if (k == ${KIND.hair}) got = lit > 0.3 ? bone : lit > -0.15 ? own : black;
  else if (chroma > 0.2 && lum > 0.1) got = lit > 0.1 ? (f.w > 0.8 ? bone : own) : black;
  else if (lum > 0.3) got = lit > 0.12 ? bone : lit > -0.3 ? own : black;
  else got = f.w - bite > 0.55 ? (sam ? own : bone) : black;
  return vec4(got, 1.0);
}
void main() {
  most = textureSize(paint, 0) - 1; vec2 o = gl_FragCoord.xy * 2.0; ink = vec4(0.0); vec4 sum = vec4(0.0);
  float w = gap * unit * 2.0;
  for (int s = 0; s < 4; s++) {
    vec2 q0 = o + vec2(s & 1, s >> 1) - 0.5; int k0 = kindOf(paintAt(q0)); if (k0 == 0) continue;
    if (flat_.a > 0.5) { sum += vec4(flat_.rgb, 1.0) * 0.25; continue; }
    float mid = far(q0), cut = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982; vec2 d = vec2(cos(a), sin(a)); vec4 pq = paintAt(q0 + d * w); int k = kindOf(pq);
      if (k != 0 && far(q0 + d * w) < mid * 0.96 - 0.02) cut = 1.0;
      k = kindOf(paintAt(q0 + d * w * 2.2)); if (k != 0 && (k > ${SAMS}) != (k0 > ${SAMS}) && far(q0 + d * w * 2.2) < mid) cut = 1.0;
    }
    if (cut < 0.5) sum += cutAt(q0) * 0.25;
  }
  ink = sum;
}`;

/** What `print` is told: the papers (swapped, if `swap` names others for them), how wide the slivers are, and how much of him is dark. */
export const told = ({ swap = {}, flat = null, gap = 1.3, bite = 0 } = {}) => ({ clay: RGB[swap.clay ?? 'clay'], mint: RGB[swap.mint ?? 'mint'], black: RGB[swap.black ?? 'black'], bone: RGB[swap.bone ?? 'bone'], flat_: flat ? [...RGB[flat], 1] : [0, 0, 0, 0], gap, bite });
