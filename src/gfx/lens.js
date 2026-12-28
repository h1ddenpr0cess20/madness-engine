/**
 * What the renderer does to a finished picture before it is shown: light that spills from what is bright (`bloom`), and
 * what is nearer or farther than the subject going soft (`focus`), as through a real lens. Off until asked for:
 *
 *     renderer.lens = { bloom: 0.6 };                               // embers, lamps and hot metal glow
 *     renderer.lens = { bloom: 0.6, focus: 2.4, range: 0.3 };       // and a face 2.4 away is all that is sharp
 *     renderer.lens = null;                                         // straight to the canvas, and nothing it costs
 *
 * Both backends draw it (webgl-lens.js, webgpu-lens.js) from the shaders here. The picture is kept in floats, so an
 * emissive color past 1 spills more than one that is only white. A `capture` is always taken without it.
 */

/** What each part of a lens is unless it is said. */
export const LENS_DEFAULTS = Object.freeze({
  /** How much of the spilled light is added: 0 for none. */
  bloom: 0,
  /** How bright (0 to 1, as it is shown) a color is before it spills. */
  threshold: 0.86,
  /** How far it spills: how many times the picture is halved, 1 to 7. */
  spread: 5,
  /** How far off what is sharp is, in world units; null for everything. */
  focus: null,
  /** How far before and behind that is sharp too. */
  range: 0.35,
  /** How soft the softest gets: the radius of its circle, as a part of the picture's height. */
  blur: 0.011,
});

const within = (v, lo, hi, or) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);

/** `settings` made whole and kept within reason, or null where they come to nothing (an orthographic camera has no focus). */
export function lensOf(settings, { orthographic = false } = {}) {
  if (!settings) return null;
  const s = { ...LENS_DEFAULTS, ...settings };
  const lens = {
    bloom: within(s.bloom, 0, 4, 0),
    threshold: within(s.threshold, 0, 4, LENS_DEFAULTS.threshold),
    spread: Math.round(within(s.spread, 1, 7, LENS_DEFAULTS.spread)),
    focus: orthographic || !(s.focus > 0) ? null : s.focus,
    range: within(s.range, 0, Infinity, LENS_DEFAULTS.range),
    blur: within(s.blur, 0, 0.05, LENS_DEFAULTS.blur),
  };
  if (!(lens.blur > 0)) lens.focus = null;
  return lens.bloom > 0 || lens.focus !== null ? lens : null;
}

/** The sizes the spilled light is worked out at, each half the one before, down to 2 pixels at the least. */
export function lensLevels(width, height, spread) {
  const levels = [];
  let w = width, h = height;
  for (let i = 0; i < spread; i++) {
    w = Math.floor(w / 2); h = Math.floor(h / 2);
    if (Math.min(w, h) < 2) break;
    levels.push([w, h]);
  }
  return levels;
}

/** The two numbers of a perspective projection that turn a depth back into a distance: distance = b / (2 * depth - 1 + a). */
export const depthTerms = (projection) => [projection[10], projection[14]];

/** How many places round a point are looked at for its blur. */
export const TAPS = 36;

// ------------------------------------------------------------ WebGL 2

const HEAD = '#version 300 es\nprecision highp float;\nprecision highp sampler2D;\nin vec2 vUv;\nout vec4 pc_fragColor;\n';

// A pixel that is no number, or far less than black (a material's sums gone wrong, somewhere) is one black dot by itself; averaged in with
// the rest it is a black disc. So it counts for nothing.
const WHOLE_GLSL = `bool broken( vec3 c ) { return any( lessThan( c, vec3( -1.0 ) ) ) || any( equal( floatBitsToUint( c ) & 0x7f800000u, uvec3( 0x7f800000u ) ) ); }
vec3 whole( sampler2D from, vec2 uv ) { vec3 c = texture( from, uv ).rgb; return broken( c ) ? vec3( 0.0 ) : c; }
`;

export const LENS_GLSL = Object.freeze({
  vertex: `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2( float( ( gl_VertexID << 1 ) & 2 ), float( gl_VertexID & 2 ) );
  vUv = p;
  gl_Position = vec4( p * 2.0 - 1.0, 0.0, 1.0 );
}
`,
  // Halved; the first time, only what is bright.
  down: `${HEAD}${WHOLE_GLSL}uniform sampler2D source;
uniform vec2 texel;
uniform float threshold;
void main() {
  vec3 c = whole( source, vUv ) * 4.0;
  c += whole( source, vUv + texel * vec2( -1.0, -1.0 ) ) + whole( source, vUv + texel * vec2( 1.0, -1.0 ) );
  c += whole( source, vUv + texel * vec2( -1.0, 1.0 ) ) + whole( source, vUv + texel * vec2( 1.0, 1.0 ) );
  c /= 8.0;
  if ( threshold > 0.0 ) {
    float bright = max( c.r, max( c.g, c.b ) );
    c = min( c * smoothstep( threshold, threshold + 0.35, bright ), vec3( 6.0 ) );
  }
  pc_fragColor = vec4( c, 1.0 );
}
`,
  // Doubled, over what was bright at that size.
  up: `${HEAD}uniform sampler2D source;
uniform sampler2D level;
uniform vec2 texel;
void main() {
  vec3 c = vec3( 0.0 );
  c += texture( source, vUv + texel * vec2( -2.0, 0.0 ) ).rgb + texture( source, vUv + texel * vec2( 2.0, 0.0 ) ).rgb;
  c += texture( source, vUv + texel * vec2( 0.0, -2.0 ) ).rgb + texture( source, vUv + texel * vec2( 0.0, 2.0 ) ).rgb;
  c += 2.0 * ( texture( source, vUv + texel * vec2( -1.0, -1.0 ) ).rgb + texture( source, vUv + texel * vec2( 1.0, -1.0 ) ).rgb );
  c += 2.0 * ( texture( source, vUv + texel * vec2( -1.0, 1.0 ) ).rgb + texture( source, vUv + texel * vec2( 1.0, 1.0 ) ).rgb );
  pc_fragColor = vec4( mix( texture( level, vUv ).rgb, c / 12.0, 0.6 ), 1.0 );
}
`,
  finish: `${HEAD}${WHOLE_GLSL}uniform sampler2D scene;
uniform sampler2D depth;
uniform sampler2D spill;
uniform vec2 size;
uniform vec2 terms;
uniform vec3 focus; // how far off, how far round that is sharp, the largest radius in pixels
uniform float bloom;
float away( vec2 uv ) { return terms.y / ( 2.0 * texture( depth, uv ).r - 1.0 + terms.x ); }
float softness( float d ) { return focus.z * clamp( ( abs( d - focus.x ) - focus.y ) / max( d, 0.001 ), 0.0, 1.0 ); }
void main() {
  vec4 c = texture( scene, vUv );
  float mine = broken( c.rgb ) ? 0.0 : 1.0;
  if ( mine == 0.0 ) c.rgb = vec3( 0.0 );
  if ( focus.z > 0.0 ) {
    float d = away( vUv ), own = softness( d ), total = mine;
    vec3 sum = c.rgb;
    for ( int i = 1; i <= ${TAPS}; i ++ ) {
      float r = focus.z * sqrt( float( i ) / ${TAPS}.0 ), a = float( i ) * 2.39996323;
      vec2 uv = vUv + r * vec2( cos( a ), sin( a ) ) / size;
      float there = away( uv ), wide = softness( there );
      // What is behind does not spill over what is sharp before it.
      if ( there > d ) wide = min( wide, own * 2.0 );
      float w = smoothstep( r - 1.0, r + 1.0, wide );
      vec3 s = texture( scene, uv ).rgb;
      if ( broken( s ) ) continue;
      sum += min( s, vec3( 4.0 ) ) * w; total += w;
    }
    c.rgb = sum / max( total, 0.001 );
  }
  c.rgb = clamp( c.rgb, 0.0, 1.0 );
  if ( bloom > 0.0 ) c.rgb = 1.0 - ( 1.0 - c.rgb ) * ( 1.0 - clamp( texture( spill, vUv ).rgb * bloom, 0.0, 1.0 ) );
  pc_fragColor = c;
}
`,
});

// ------------------------------------------------------------ WebGPU (the same, in rows from the bottom, turned upright at the last)

export const LENS_WGSL = `struct Lens {
  texel: vec2f,
  size: vec2f,
  terms: vec2f,
  threshold: f32,
  bloom: f32,
  focus: vec4f,
}
@group(0) @binding(0) var<uniform> u: Lens;
@group(0) @binding(1) var s_linear: sampler;
@group(0) @binding(2) var t_source: texture_2d<f32>;
@group(0) @binding(3) var t_level: texture_2d<f32>;
@group(0) @binding(4) var t_depth: texture_depth_multisampled_2d;

struct Out { @builtin(position) position: vec4f, @location(0) uv: vec2f }

@vertex
fn vs(@builtin(vertex_index) i: u32) -> Out {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  var out: Out;
  out.position = vec4f(p * 2.0 - 1.0, 0.0, 1.0);
  out.uv = vec2f(p.x, 1.0 - p.y);
  return out;
}

fn broken(c: vec3f) -> bool { return any(c < vec3f(-1.0)) || any((bitcast<vec3u>(c) & vec3u(0x7f800000u)) == vec3u(0x7f800000u)); }
fn at(uv: vec2f) -> vec3f { let c = textureSampleLevel(t_source, s_linear, uv, 0.0).rgb; return select(c, vec3f(0.0), broken(c)); }

@fragment
fn down(in: Out) -> @location(0) vec4f {
  var c = at(in.uv) * 4.0;
  c += at(in.uv + u.texel * vec2f(-1.0, -1.0)) + at(in.uv + u.texel * vec2f(1.0, -1.0));
  c += at(in.uv + u.texel * vec2f(-1.0, 1.0)) + at(in.uv + u.texel * vec2f(1.0, 1.0));
  c /= 8.0;
  if (u.threshold > 0.0) {
    let bright = max(c.r, max(c.g, c.b));
    c = min(c * smoothstep(u.threshold, u.threshold + 0.35, bright), vec3f(6.0));
  }
  return vec4f(c, 1.0);
}

@fragment
fn up(in: Out) -> @location(0) vec4f {
  var c = at(in.uv + u.texel * vec2f(-2.0, 0.0)) + at(in.uv + u.texel * vec2f(2.0, 0.0));
  c += at(in.uv + u.texel * vec2f(0.0, -2.0)) + at(in.uv + u.texel * vec2f(0.0, 2.0));
  c += 2.0 * (at(in.uv + u.texel * vec2f(-1.0, -1.0)) + at(in.uv + u.texel * vec2f(1.0, -1.0)));
  c += 2.0 * (at(in.uv + u.texel * vec2f(-1.0, 1.0)) + at(in.uv + u.texel * vec2f(1.0, 1.0)));
  return vec4f(mix(textureSampleLevel(t_level, s_linear, in.uv, 0.0).rgb, c / 12.0, 0.6), 1.0);
}

fn away(uv: vec2f) -> f32 {
  let p = clamp(vec2i(uv * u.size), vec2i(0), vec2i(u.size) - 1);
  return u.terms.y / (2.0 * textureLoad(t_depth, p, 0) - 1.0 + u.terms.x);
}
fn softness(d: f32) -> f32 { return u.focus.z * clamp((abs(d - u.focus.x) - u.focus.y) / max(d, 0.001), 0.0, 1.0); }

@fragment
fn finish(in: Out) -> @location(0) vec4f {
  let uv = vec2f(in.uv.x, 1.0 - in.uv.y);
  var c = textureSampleLevel(t_source, s_linear, uv, 0.0);
  let mine = select(1.0, 0.0, broken(c.rgb));
  c = vec4f(at(uv), c.a);
  if (u.focus.z > 0.0) {
    let d = away(uv);
    let own = softness(d);
    var total = mine;
    var sum = c.rgb;
    for (var i = 1; i <= ${TAPS}; i++) {
      let r = u.focus.z * sqrt(f32(i) / ${TAPS}.0);
      let a = f32(i) * 2.39996323;
      let there_uv = uv + r * vec2f(cos(a), sin(a)) / u.size;
      let there = away(there_uv);
      var wide = softness(there);
      if (there > d) { wide = min(wide, own * 2.0); }
      let w = smoothstep(r - 1.0, r + 1.0, wide);
      let s = textureSampleLevel(t_source, s_linear, there_uv, 0.0).rgb;
      if (broken(s)) { continue; }
      sum += min(s, vec3f(4.0)) * w;
      total += w;
    }
    c = vec4f(sum / max(total, 0.001), c.a);
  }
  var color = clamp(c.rgb, vec3f(0.0), vec3f(1.0));
  if (u.bloom > 0.0) { color = 1.0 - (1.0 - color) * (1.0 - clamp(textureSampleLevel(t_level, s_linear, uv, 0.0).rgb * u.bloom, vec3f(0.0), vec3f(1.0))); }
  return vec4f(color, c.a);
}
`;
