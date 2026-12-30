import { ACES_IN, ACES_OUT, AGX_IN, AGX_OUT, FROM_2020, TAPS_FOCUS as TAPS, TO_2020 } from './picture.js';

/** The shaders of picture.js, in both languages, pass by pass: what is shut in (`occlude`, `soften`), how bright it all is (`measure`, `adapt`), depth of field (`defocus`), what spills (`down`, `up`), and the last of it (`finish`). */

const f = (v) => { const s = String(v); return /[.e]/.test(s) ? s : `${s}.0`; };
const glslMat = (m) => `mat3( ${m.map(f).join(', ')} )`, wgslMat = (m) => `mat3x3f(${m.map(f).join(', ')})`;
/** How many places on the screen the light is measured at, across and up; halved until there is one. */
export const METER = 64;
/** How many directions round a point are looked along for what shuts it in, and how many steps each way. */
export const SLICES = 3, STEPS = 4;

// ------------------------------------------------------------ WebGL 2

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 vUv;
out vec4 pc_fragColor;
`;
// (A pixel that is no number counts for nothing: spread by the spill it would be a black disc.)
const SAFE = `vec3 safe( vec3 c ) { return any( equal( floatBitsToUint( c ) & 0x7f800000u, uvec3( 0x7f800000u ) ) ) ? vec3( 0.0 ) : clamp( c, 0.0, 60000.0 ); }
float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
`;
const AWAY = `uniform sampler2D depth;
uniform vec2 terms;
float away( vec2 uv ) { return terms.y / ( 2.0 * textureLod( depth, uv, 0.0 ).r - 1.0 + terms.x ); }
`;

export const PICTURE_GLSL = Object.freeze({
  // Ground-truth ambient occlusion (Jimenez and others, 2016): how much of the sky over a point its surroundings leave open, from the depths round it.
  occlude: `${HEAD}${AWAY}uniform vec2 size;
uniform vec4 lens; // the picture's half width and height a unit away, and how far off the middle it is looked at
uniform vec3 shut; // how far round, how strongly, and how many pixels a unit is a unit away
vec3 at( vec2 uv ) { float d = away( uv ); return vec3( ( uv * 2.0 - 1.0 + lens.zw ) * lens.xy * d, - d ); }
void main() {
  if ( textureLod( depth, vUv, 0.0 ).r >= 1.0 ) { pc_fragColor = vec4( 1.0 ); return; }
  vec2 px = 1.0 / size;
  vec3 P = at( vUv );
  // The surface's own turn, from whichever neighbor on each side is on it.
  vec3 l = P - at( vUv - vec2( px.x, 0.0 ) ), r = at( vUv + vec2( px.x, 0.0 ) ) - P, b = P - at( vUv - vec2( 0.0, px.y ) ), t = at( vUv + vec2( 0.0, px.y ) ) - P;
  vec3 N = normalize( cross( abs( l.z ) < abs( r.z ) ? l : r, abs( b.z ) < abs( t.z ) ? b : t ) ), V = normalize( - P );
  // (Off its own surface by a hair, so that it does not shut itself in.)
  P += N * ( - P.z ) * 0.0015;
  float reach = min( shut.x * shut.z / - P.z, size.y * 0.25 ), open = 0.0;
  if ( reach < 1.5 ) { pc_fragColor = vec4( 1.0 ); return; }
  ivec2 p = ivec2( gl_FragCoord.xy );
  float turn = float( ( ( ( p.x + p.y ) & 3 ) << 2 ) + ( p.x & 3 ) ) / 16.0, start = float( ( p.y - p.x ) & 3 ) * 0.25;
  for ( int s = 0; s < ${SLICES}; s ++ ) {
    float phi = ( float( s ) + turn ) * 3.14159265 / ${f(SLICES)};
    vec2 way = vec2( cos( phi ), sin( phi ) );
    vec3 along = vec3( way, 0.0 ), ortho = along - V * dot( along, V ), axis = normalize( cross( along, V ) ), flat_ = N - axis * dot( N, axis );
    float much = length( flat_ ), cosN = clamp( dot( flat_, V ) / max( much, 1e-4 ), 0.0, 1.0 ), n = sign( dot( ortho, flat_ ) ) * acos( cosN );
    vec2 low = vec2( cos( n + 1.5707963 ), cos( n - 1.5707963 ) ), horizon = low;
    for ( int k = 0; k < ${STEPS}; k ++ ) {
      float far = ( float( k ) + start + 0.2 ) / ${f(STEPS)};
      vec2 off = way * max( far * far * reach, 1.0 + float( k ) ) * px;
      vec3 a = at( vUv + off ) - P, c = at( vUv - off ) - P;
      float da = length( a ), dc = length( c );
      horizon.x = max( horizon.x, mix( low.x, dot( a, V ) / da, clamp( ( 1.0 - da / shut.x ) * 2.0, 0.0, 1.0 ) ) );
      horizon.y = max( horizon.y, mix( low.y, dot( c, V ) / dc, clamp( ( 1.0 - dc / shut.x ) * 2.0, 0.0, 1.0 ) ) );
    }
    float h0 = - acos( clamp( horizon.y, - 1.0, 1.0 ) ), h1 = acos( clamp( horizon.x, - 1.0, 1.0 ) );
    h0 = n + clamp( h0 - n, - 1.5707963, 1.5707963 ); h1 = n + clamp( h1 - n, - 1.5707963, 1.5707963 );
    open += much * ( 2.0 * cosN + 2.0 * ( h0 + h1 ) * sin( n ) - cos( 2.0 * h0 - n ) - cos( 2.0 * h1 - n ) ) * 0.25;
  }
  pc_fragColor = vec4( pow( clamp( open / ${f(SLICES)}, 0.02, 1.0 ), shut.y ) );
}
`,
  // The sixteen neighbors that between them looked every way, where they are on the same surface.
  soften: `${HEAD}${AWAY}uniform sampler2D source;
uniform vec2 size;
void main() {
  vec2 px = 1.0 / size;
  float d = away( vUv ), l = d - away( vUv - vec2( px.x, 0.0 ) ), r = away( vUv + vec2( px.x, 0.0 ) ) - d, b = d - away( vUv - vec2( 0.0, px.y ) ), t = away( vUv + vec2( 0.0, px.y ) ) - d;
  vec2 slope = vec2( abs( l ) < abs( r ) ? l : r, abs( b ) < abs( t ) ? b : t );
  float sum = 0.0, all = 0.0;
  for ( int y = - 2; y < 2; y ++ ) for ( int x = - 2; x < 2; x ++ ) {
    vec2 o = vec2( float( x ), float( y ) ), uv = vUv + o * px;
    float w = max( 0.001, 1.0 - abs( away( uv ) - d - dot( slope, o ) ) / ( d * 0.012 + 0.001 ) );
    sum += textureLod( source, uv, 0.0 ).r * w; all += w;
  }
  pc_fragColor = vec4( sum / all );
}
`,
  measure: `${HEAD}${SAFE}uniform sampler2D source;
void main() {
  vec2 q = vec2( 0.25 / ${f(METER)} ), c = vUv * 2.0 - 1.0;
  vec3 s = safe( texture( source, vUv - q ).rgb ) + safe( texture( source, vUv + q ).rgb ) + safe( texture( source, vUv + vec2( q.x, - q.y ) ).rgb ) + safe( texture( source, vUv + vec2( - q.x, q.y ) ).rgb );
  // (The middle of the picture matters more than its corners.)
  float w = exp( - dot( c, c ) * 1.2 );
  pc_fragColor = vec4( log2( clamp( lum( s ) * 0.25, 1e-4, 1e4 ) ) * w, w, 0.0, 1.0 );
}
`,
  // How far, in stops, the eye has opened: toward what it would be for this much light, a little every frame.
  adapt: `${HEAD}uniform sampler2D source;
uniform sampler2D before;
uniform vec4 eye; // how far it goes, how much of the way this frame, the most stops
void main() {
  vec2 m = textureLod( source, vec2( 0.5 ), ${f(Math.log2(METER))} ).rg;
  float want = clamp( ( - 2.4739 - m.x / max( m.y, 1e-5 ) ) * eye.x, - eye.z, eye.z ), was = texelFetch( before, ivec2( 0 ), 0 ).r;
  pc_fragColor = vec4( mix( was, want, eye.y ), 0.0, 0.0, 1.0 );
}
`,
  defocus: `${HEAD}${SAFE}${AWAY}uniform sampler2D source;
uniform vec2 size;
uniform vec3 focus; // how far off, how far round that is sharp, the largest radius in pixels
float softness( float d ) { return focus.z * clamp( ( abs( d - focus.x ) - focus.y ) / max( d, 0.001 ), 0.0, 1.0 ); }
void main() {
  vec4 c = texture( source, vUv );
  float d = away( vUv ), own = softness( d ), total = 1.0;
  vec3 sum = safe( c.rgb );
  for ( int i = 1; i <= ${TAPS}; i ++ ) {
    float r = focus.z * sqrt( float( i ) / ${f(TAPS)} ), a = float( i ) * 2.39996323;
    vec2 uv = vUv + r * vec2( cos( a ), sin( a ) ) / size;
    float there = away( uv ), wide = softness( there );
    // What is behind does not spill over what is sharp before it.
    if ( there > d ) wide = min( wide, own * 2.0 );
    float w = smoothstep( r - 1.0, r + 1.0, wide );
    sum += min( safe( texture( source, uv ).rgb ), vec3( 40.0 ) ) * w; total += w;
  }
  pc_fragColor = vec4( sum / total, c.a );
}
`,
  // Halved, by thirteen looks in five squares (Jimenez, 2014); the first time each square counts for less the brighter it is, or one hot pixel would flash.
  down: `${HEAD}${SAFE}uniform sampler2D source;
uniform vec2 texel;
uniform float first;
vec3 s( float x, float y ) { return safe( texture( source, vUv + texel * vec2( x, y ) ).rgb ); }
void main() {
  vec3 a = s( -2.0, 2.0 ), b = s( 0.0, 2.0 ), c = s( 2.0, 2.0 ), d = s( -2.0, 0.0 ), e = s( 0.0, 0.0 ), f = s( 2.0, 0.0 ), g = s( -2.0, -2.0 ), h = s( 0.0, -2.0 ), i = s( 2.0, -2.0 ), j = s( -1.0, 1.0 ), k = s( 1.0, 1.0 ), l = s( -1.0, -1.0 ), m = s( 1.0, -1.0 );
  vec3 q0 = ( j + k + l + m ) * 0.25, q1 = ( a + b + d + e ) * 0.25, q2 = ( b + c + e + f ) * 0.25, q3 = ( d + e + g + h ) * 0.25, q4 = ( e + f + h + i ) * 0.25;
  if ( first > 0.0 ) {
    float w0 = 0.5 / ( 1.0 + lum( q0 ) ), w1 = 0.125 / ( 1.0 + lum( q1 ) ), w2 = 0.125 / ( 1.0 + lum( q2 ) ), w3 = 0.125 / ( 1.0 + lum( q3 ) ), w4 = 0.125 / ( 1.0 + lum( q4 ) );
    pc_fragColor = vec4( ( q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3 + q4 * w4 ) / ( w0 + w1 + w2 + w3 + w4 ), 1.0 );
  } else pc_fragColor = vec4( q0 * 0.5 + ( q1 + q2 + q3 + q4 ) * 0.125, 1.0 );
}
`,
  up: `${HEAD}uniform sampler2D source;
uniform sampler2D level;
uniform vec2 texel;
vec3 s( float x, float y ) { return texture( source, vUv + texel * vec2( x, y ) ).rgb; }
void main() {
  vec3 c = s( 0.0, 0.0 ) * 4.0 + ( s( -1.0, 0.0 ) + s( 1.0, 0.0 ) + s( 0.0, -1.0 ) + s( 0.0, 1.0 ) ) * 2.0 + s( -1.0, -1.0 ) + s( 1.0, -1.0 ) + s( -1.0, 1.0 ) + s( 1.0, 1.0 );
  pc_fragColor = vec4( mix( texture( level, vUv ).rgb, c / 16.0, 0.65 ), 1.0 );
}
`,
  finish: `${HEAD}${SAFE}uniform sampler2D source;
uniform sampler2D spill;
uniform sampler2D eye;
uniform vec2 size;
uniform vec4 let_; // how much light is let in, how much of it spills, the contrast, the color
uniform vec4 white; // the light's balance; and which frame this is, for the grain
uniform vec3 last; // the corners, the grain, the curve
uniform vec4 shadows; // what the dark is tinted with; and how far the lens parts the colors
uniform vec4 highlights; // what the bright is tinted with; and how much crisper it is made
vec3 agx( vec3 c ) {
  c = ${glslMat(AGX_IN)} * ( ${glslMat(TO_2020)} * c );
  vec3 x = clamp( ( log2( max( c, vec3( 1e-10 ) ) ) + 12.47393 ) / 16.499999, 0.0, 1.0 ), x2 = x * x, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  return ${glslMat(FROM_2020)} * pow( max( ${glslMat(AGX_OUT)} * c, vec3( 0.0 ) ), vec3( 2.2 ) );
}
vec3 aces( vec3 c ) { c = ${glslMat(ACES_IN)} * ( c / 0.6 ); return ${glslMat(ACES_OUT)} * ( ( c * ( c + 0.0245786 ) - 0.000090537 ) / ( c * ( 0.983729 * c + 0.432951 ) + 0.238081 ) ); }
vec3 neutral( vec3 c ) {
  float x = min( c.r, min( c.g, c.b ) ); c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
  float peak = max( c.r, max( c.g, c.b ) ); if ( peak < 0.76 ) return c;
  float top = 1.0 - 0.0576 / ( peak - 0.52 );
  return mix( c * top / peak, vec3( top ), 1.0 - 1.0 / ( 0.15 * ( peak - top ) + 1.0 ) );
}
float chance( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
// A lens bends red least and blue most: nothing in the middle, a hair at the corners.
vec3 look( vec2 uv ) {
  vec3 c = safe( textureLod( source, uv, 0.0 ).rgb );
  if ( shadows.w > 0.0 ) {
    vec2 o = ( uv - 0.5 ) * dot( uv - 0.5, uv - 0.5 ) * shadows.w * 0.024;
    c.r = safe( textureLod( source, uv - o, 0.0 ).rgb ).r; c.b = safe( textureLod( source, uv + o, 0.0 ).rgb ).b;
  }
  return c;
}
void main() {
  vec4 from = textureLod( source, vUv, 0.0 );
  vec3 c = look( vUv );
  if ( highlights.w > 0.0 ) {
    // Lighter where it is lighter than what is round it, darker where darker: by its share, so that no edge gets a rim.
    vec2 px = 1.0 / size;
    float here = lum( c ), round_ = 0.25 * ( lum( look( vUv + vec2( px.x, 0.0 ) ) ) + lum( look( vUv - vec2( px.x, 0.0 ) ) ) + lum( look( vUv + vec2( 0.0, px.y ) ) ) + lum( look( vUv - vec2( 0.0, px.y ) ) ) );
    c *= 1.0 + highlights.w * clamp( ( here - round_ ) / ( here + round_ + 1e-3 ) * 1.6, - 0.3, 0.3 );
  }
  if ( let_.y > 0.0 ) c = mix( c, texture( spill, vUv ).rgb, let_.y );
  c *= let_.x * exp2( texelFetch( eye, ivec2( 0 ), 0 ).r ) * white.rgb;
  vec2 o = ( vUv - 0.5 ) * vec2( min( size.x / size.y, 1.8 ), 1.0 );
  c *= 1.0 - last.x * smoothstep( 0.25, 1.05, length( o ) );
  if ( let_.z != 1.0 ) c = 0.18 * pow( c / 0.18 + 1e-6, vec3( let_.z ) );
  c = max( mix( vec3( lum( c ) ), c, let_.w ), vec3( 0.0 ) );
  c = clamp( last.z < 0.5 ? agx( c ) : last.z < 1.5 ? aces( c ) : last.z < 2.5 ? neutral( c ) : c, 0.0, 1.0 );
  float tone = sqrt( lum( c ) );
  c = clamp( c * mix( shadows.rgb, vec3( 1.0 ), smoothstep( 0.0, 0.6, tone ) ) * mix( vec3( 1.0 ), highlights.rgb, smoothstep( 0.4, 1.0, tone ) ), 0.0, 1.0 );
  c = mix( c * 12.92, 1.055 * pow( max( c, vec3( 1e-6 ) ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
  // Grain, most of it in the middle tones; and less than a step of the screen's own, so that a sky does not go in bands.
  vec2 p = gl_FragCoord.xy + fract( white.w * vec2( 0.7548777, 0.5698403 ) ) * 311.0;
  float g = chance( p ) + chance( p + 71.7 ) - 1.0, y = lum( c );
  c += g * ( last.y * 0.16 * sqrt( max( y * ( 1.0 - y ), 0.0 ) ) + 1.0 / 255.0 );
  pc_fragColor = vec4( clamp( c, 0.0, 1.0 ), clamp( from.a, 0.0, 1.0 ) );
}
`,
});

// ------------------------------------------------------------ WebGPU (the same, in rows from the bottom, turned upright at the last)

export const COMMON_WGSL = `struct Out { @builtin(position) position: vec4f, @location(0) uv: vec2f }
@vertex
fn vs(@builtin(vertex_index) i: u32) -> Out {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  var out: Out;
  out.position = vec4f(p * 2.0 - 1.0, 0.0, 1.0);
  out.uv = vec2f(p.x, 1.0 - p.y);
  return out;
}
fn safe(c: vec3f) -> vec3f { return select(clamp(c, vec3f(0.0), vec3f(60000.0)), vec3f(0.0), any((bitcast<vec3u>(c) & vec3u(0x7f800000u)) == vec3u(0x7f800000u))); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
`;

/** What reads the depths: `occlude`, `soften`, and (of the picture's own, multisampled) `defocus`. */
export const depthWGSL = (multisampled) => `${COMMON_WGSL}
struct See { size: vec2f, terms: vec2f, lens: vec4f, shut: vec4f, focus: vec4f }
@group(0) @binding(0) var<uniform> u: See;
@group(0) @binding(1) var t_depth: ${multisampled ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'};
@group(0) @binding(2) var t_source: texture_2d<f32>;
@group(0) @binding(3) var s_linear: sampler;
fn raw(uv: vec2f) -> f32 { return textureLoad(t_depth, clamp(vec2i(floor(uv * u.size)), vec2i(0), vec2i(u.size) - 1), 0); }
fn away(uv: vec2f) -> f32 { return u.terms.y / (2.0 * raw(uv) - 1.0 + u.terms.x); }
fn at(uv: vec2f) -> vec3f { let d = away(uv); return vec3f((uv * 2.0 - 1.0 + u.lens.zw) * u.lens.xy * d, -d); }
${multisampled ? `
fn softness(d: f32) -> f32 { return u.focus.z * clamp((abs(d - u.focus.x) - u.focus.y) / max(d, 0.001), 0.0, 1.0); }
@fragment
fn defocus(in: Out) -> @location(0) vec4f {
  let c = textureSampleLevel(t_source, s_linear, in.uv, 0.0);
  let d = away(in.uv);
  let own = softness(d);
  var total = 1.0;
  var sum = safe(c.rgb);
  for (var i = 1; i <= ${TAPS}; i++) {
    let r = u.focus.z * sqrt(f32(i) / ${f(TAPS)});
    let a = f32(i) * 2.39996323;
    let uv = in.uv + r * vec2f(cos(a), sin(a)) / u.size;
    let there = away(uv);
    var wide = softness(there);
    if (there > d) { wide = min(wide, own * 2.0); }
    let w = smoothstep(r - 1.0, r + 1.0, wide);
    sum += min(safe(textureSampleLevel(t_source, s_linear, uv, 0.0).rgb), vec3f(40.0)) * w;
    total += w;
  }
  return vec4f(sum / total, c.a);
}` : `
@fragment
fn occlude(in: Out) -> @location(0) vec4f {
  if (raw(in.uv) >= 1.0) { return vec4f(1.0); }
  let px = 1.0 / u.size;
  var P = at(in.uv);
  let l = P - at(in.uv - vec2f(px.x, 0.0));
  let r = at(in.uv + vec2f(px.x, 0.0)) - P;
  let b = P - at(in.uv - vec2f(0.0, px.y));
  let t = at(in.uv + vec2f(0.0, px.y)) - P;
  let N = normalize(cross(select(r, l, abs(l.z) < abs(r.z)), select(t, b, abs(b.z) < abs(t.z))));
  let V = normalize(-P);
  P += N * (-P.z) * 0.0015;
  let reach = min(u.shut.x * u.shut.z / -P.z, u.size.y * 0.25);
  if (reach < 1.5) { return vec4f(1.0); }
  let p = vec2i(in.position.xy);
  let turn = f32((((p.x + p.y) & 3) << 2u) + (p.x & 3)) / 16.0;
  let start = f32((p.y - p.x) & 3) * 0.25;
  var open = 0.0;
  for (var s = 0; s < ${SLICES}; s++) {
    let phi = (f32(s) + turn) * 3.14159265 / ${f(SLICES)};
    let way = vec2f(cos(phi), sin(phi));
    let along = vec3f(way, 0.0);
    let ortho = along - V * dot(along, V);
    let axis = normalize(cross(along, V));
    let plane = N - axis * dot(N, axis);
    let much = length(plane);
    let cosN = clamp(dot(plane, V) / max(much, 1e-4), 0.0, 1.0);
    let n = sign(dot(ortho, plane)) * acos(cosN);
    let low = vec2f(cos(n + 1.5707963), cos(n - 1.5707963));
    var horizon = low;
    for (var k = 0; k < ${STEPS}; k++) {
      let far = (f32(k) + start + 0.2) / ${f(STEPS)};
      let off = way * max(far * far * reach, 1.0 + f32(k)) * px;
      let a = at(in.uv + off) - P;
      let c = at(in.uv - off) - P;
      let da = length(a);
      let dc = length(c);
      horizon.x = max(horizon.x, mix(low.x, dot(a, V) / da, clamp((1.0 - da / u.shut.x) * 2.0, 0.0, 1.0)));
      horizon.y = max(horizon.y, mix(low.y, dot(c, V) / dc, clamp((1.0 - dc / u.shut.x) * 2.0, 0.0, 1.0)));
    }
    var h0 = -acos(clamp(horizon.y, -1.0, 1.0));
    var h1 = acos(clamp(horizon.x, -1.0, 1.0));
    h0 = n + clamp(h0 - n, -1.5707963, 1.5707963);
    h1 = n + clamp(h1 - n, -1.5707963, 1.5707963);
    open += much * (2.0 * cosN + 2.0 * (h0 + h1) * sin(n) - cos(2.0 * h0 - n) - cos(2.0 * h1 - n)) * 0.25;
  }
  return vec4f(pow(clamp(open / ${f(SLICES)}, 0.02, 1.0), u.shut.y));
}
@fragment
fn soften(in: Out) -> @location(0) vec4f {
  let px = 1.0 / u.size;
  let d = away(in.uv);
  let l = d - away(in.uv - vec2f(px.x, 0.0));
  let r = away(in.uv + vec2f(px.x, 0.0)) - d;
  let b = d - away(in.uv - vec2f(0.0, px.y));
  let t = away(in.uv + vec2f(0.0, px.y)) - d;
  let slope = vec2f(select(r, l, abs(l) < abs(r)), select(t, b, abs(b) < abs(t)));
  var sum = 0.0;
  var all_ = 0.0;
  for (var y = -2; y < 2; y++) {
    for (var x = -2; x < 2; x++) {
      let o = vec2f(f32(x), f32(y));
      let uv = in.uv + o * px;
      let w = max(0.001, 1.0 - abs(away(uv) - d - dot(slope, o)) / (d * 0.012 + 0.001));
      sum += textureSampleLevel(t_source, s_linear, uv, 0.0).r * w;
      all_ += w;
    }
  }
  return vec4f(sum / all_);
}`}
`;

export const PICTURE_WGSL = `${COMMON_WGSL}
struct Last { size: vec2f, texel: vec2f, eye: vec4f, let_: vec4f, white: vec4f, last: vec4f, shadows: vec4f, highlights: vec4f }
@group(0) @binding(0) var<uniform> u: Last;
@group(0) @binding(1) var s_linear: sampler;
@group(0) @binding(2) var t_source: texture_2d<f32>;
@group(0) @binding(3) var t_level: texture_2d<f32>;
@group(0) @binding(4) var t_eye: texture_2d<f32>;
fn at(uv: vec2f) -> vec3f { return safe(textureSampleLevel(t_source, s_linear, uv, 0.0).rgb); }

@fragment
fn measure(in: Out) -> @location(0) vec4f {
  let q = vec2f(0.25 / ${f(METER)});
  let c = in.uv * 2.0 - 1.0;
  let s = at(in.uv - q) + at(in.uv + q) + at(in.uv + vec2f(q.x, -q.y)) + at(in.uv + vec2f(-q.x, q.y));
  let w = exp(-dot(c, c) * 1.2);
  return vec4f(log2(clamp(lum(s) * 0.25, 1e-4, 1e4)) * w, w, 0.0, 1.0);
}
@fragment
fn adapt(in: Out) -> @location(0) vec4f {
  let m = textureLoad(t_source, vec2i(0), ${Math.log2(METER)}).rg;
  let want = clamp((-2.4739 - m.x / max(m.y, 1e-5)) * u.eye.x, -u.eye.z, u.eye.z);
  return vec4f(mix(textureLoad(t_eye, vec2i(0), 0).r, want, u.eye.y), 0.0, 0.0, 1.0);
}
fn s(uv: vec2f, x: f32, y: f32) -> vec3f { return at(uv + u.texel * vec2f(x, y)); }
@fragment
fn down(in: Out) -> @location(0) vec4f {
  let a = s(in.uv, -2.0, 2.0); let b = s(in.uv, 0.0, 2.0); let c = s(in.uv, 2.0, 2.0);
  let d = s(in.uv, -2.0, 0.0); let e = s(in.uv, 0.0, 0.0); let f = s(in.uv, 2.0, 0.0);
  let g = s(in.uv, -2.0, -2.0); let h = s(in.uv, 0.0, -2.0); let i = s(in.uv, 2.0, -2.0);
  let j = s(in.uv, -1.0, 1.0); let k = s(in.uv, 1.0, 1.0); let l = s(in.uv, -1.0, -1.0); let m = s(in.uv, 1.0, -1.0);
  let q0 = (j + k + l + m) * 0.25; let q1 = (a + b + d + e) * 0.25; let q2 = (b + c + e + f) * 0.25; let q3 = (d + e + g + h) * 0.25; let q4 = (e + f + h + i) * 0.25;
  if (u.eye.w > 0.0) {
    let w0 = 0.5 / (1.0 + lum(q0)); let w1 = 0.125 / (1.0 + lum(q1)); let w2 = 0.125 / (1.0 + lum(q2)); let w3 = 0.125 / (1.0 + lum(q3)); let w4 = 0.125 / (1.0 + lum(q4));
    return vec4f((q0 * w0 + q1 * w1 + q2 * w2 + q3 * w3 + q4 * w4) / (w0 + w1 + w2 + w3 + w4), 1.0);
  }
  return vec4f(q0 * 0.5 + (q1 + q2 + q3 + q4) * 0.125, 1.0);
}
@fragment
fn up(in: Out) -> @location(0) vec4f {
  let c = s(in.uv, 0.0, 0.0) * 4.0 + (s(in.uv, -1.0, 0.0) + s(in.uv, 1.0, 0.0) + s(in.uv, 0.0, -1.0) + s(in.uv, 0.0, 1.0)) * 2.0
    + s(in.uv, -1.0, -1.0) + s(in.uv, 1.0, -1.0) + s(in.uv, -1.0, 1.0) + s(in.uv, 1.0, 1.0);
  return vec4f(mix(textureSampleLevel(t_level, s_linear, in.uv, 0.0).rgb, c / 16.0, 0.65), 1.0);
}
fn agx(c0: vec3f) -> vec3f {
  let c = ${wgslMat(AGX_IN)} * (${wgslMat(TO_2020)} * c0);
  let x = clamp((log2(max(c, vec3f(1e-10))) + 12.47393) / 16.499999, vec3f(0.0), vec3f(1.0));
  let x2 = x * x;
  let x4 = x2 * x2;
  let y = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  return ${wgslMat(FROM_2020)} * pow(max(${wgslMat(AGX_OUT)} * y, vec3f(0.0)), vec3f(2.2));
}
fn aces(c0: vec3f) -> vec3f {
  let c = ${wgslMat(ACES_IN)} * (c0 / 0.6);
  return ${wgslMat(ACES_OUT)} * ((c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081));
}
fn neutral(c0: vec3f) -> vec3f {
  let x = min(c0.r, min(c0.g, c0.b));
  let c = c0 - select(0.04, x - 6.25 * x * x, x < 0.08);
  let peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) { return c; }
  let top = 1.0 - 0.0576 / (peak - 0.52);
  return mix(c * top / peak, vec3f(top), 1.0 - 1.0 / (0.15 * (peak - top) + 1.0));
}
fn chance(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn look(uv: vec2f) -> vec3f {
  var c = at(uv);
  if (u.shadows.w > 0.0) {
    let o = (uv - 0.5) * dot(uv - 0.5, uv - 0.5) * u.shadows.w * 0.024;
    c.r = at(uv - o).r;
    c.b = at(uv + o).b;
  }
  return c;
}
@fragment
fn finish(in: Out) -> @location(0) vec4f {
  let uv = vec2f(in.uv.x, 1.0 - in.uv.y);
  let from_ = textureSampleLevel(t_source, s_linear, uv, 0.0);
  var c = look(uv);
  if (u.highlights.w > 0.0) {
    let px = 1.0 / u.size;
    let here = lum(c);
    let round_ = 0.25 * (lum(look(uv + vec2f(px.x, 0.0))) + lum(look(uv - vec2f(px.x, 0.0))) + lum(look(uv + vec2f(0.0, px.y))) + lum(look(uv - vec2f(0.0, px.y))));
    c *= 1.0 + u.highlights.w * clamp((here - round_) / (here + round_ + 1e-3) * 1.6, -0.3, 0.3);
  }
  if (u.let_.y > 0.0) { c = mix(c, textureSampleLevel(t_level, s_linear, uv, 0.0).rgb, u.let_.y); }
  c *= u.let_.x * exp2(textureLoad(t_eye, vec2i(0), 0).r) * u.white.rgb;
  let o = (uv - 0.5) * vec2f(min(u.size.x / u.size.y, 1.8), 1.0);
  c *= 1.0 - u.last.x * smoothstep(0.25, 1.05, length(o));
  if (u.let_.z != 1.0) { c = 0.18 * pow(c / 0.18 + 1e-6, vec3f(u.let_.z)); }
  c = max(mix(vec3f(lum(c)), c, u.let_.w), vec3f(0.0));
  if (u.last.z < 0.5) { c = agx(c); } else if (u.last.z < 1.5) { c = aces(c); } else if (u.last.z < 2.5) { c = neutral(c); }
  c = clamp(c, vec3f(0.0), vec3f(1.0));
  let tone = sqrt(lum(c));
  c = clamp(c * mix(u.shadows.rgb, vec3f(1.0), smoothstep(0.0, 0.6, tone)) * mix(vec3f(1.0), u.highlights.rgb, smoothstep(0.4, 1.0, tone)), vec3f(0.0), vec3f(1.0));
  c = select(1.055 * pow(max(c, vec3f(1e-6)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308));
  let p = vec2f(in.position.x, u.size.y - in.position.y) + fract(u.white.w * vec2f(0.7548777, 0.5698403)) * 311.0;
  let g = chance(p) + chance(p + 71.7) - 1.0;
  let y = lum(c);
  c += g * (u.last.y * 0.16 * sqrt(max(y * (1.0 - y), 0.0)) + 1.0 / 255.0);
  return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), clamp(from_.a, 0.0, 1.0));
}
`;
