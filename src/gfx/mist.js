/**
 * Lamplight in mist: a street lamp's halo, the beams of a car, the shafts of whatever stands in them, and the sun's between trees. It is part of the picture
 * (picture.js), and is there wherever the scene's fog takes the light:
 *
 *     scene.fog = new GFX.FogExp2('#0c1016', 0.02);
 *     Object.assign(scene.fog, { lit: 0.8, falloff: 0.25, patchy: 0.5 });   // most of the light, thinner going up, in banks that drift
 *
 * For every place on the screen (half as many as there are) each lamp's light is added up along the way to it, at looks spread evenly round the lamp as seen
 * from the way (Kulla and Fajardo's equi-angular sampling, 2012): a few are enough, however near the lamp the way passes. A spot's looks ask its shadow as well.
 * Both backends draw it from the shaders here: `mist`, and `settle`, which lays it over the picture without spilling it past the edges of things.
 */
import { depthTerms } from './lens.js';

/** How many lamps are taken, how many looks are given to a lamp, to a spot (whose beam is narrow), and to the key light. */
export const MIST_LAMPS = 32, LOOKS = 6, BEAM_LOOKS = 14, SUN_LOOKS = 20;
/** The floats of what the shader is told (`packMist`). */
export const MIST_FLOATS = 40 + MIST_LAMPS * 16 + 64 + 16 + 64;

const AT = Object.freeze({ lamps: 40, matrices: 40 + MIST_LAMPS * 16, sun: 40 + MIST_LAMPS * 16 + 64 });

/** Everything the shader asks, in one row of floats, four to a place, the same for both languages. */
export function packMist(m, projection, [width, height], out = new Float32Array(MIST_FLOATS)) {
  const p = projection, { frame } = m, lamps = frame.point.slice(0, MIST_LAMPS), shadow = frame.lampShadow;
  out.fill(0);
  out.set([width, height, ...depthTerms(p), 1 / p[0], 1 / p[5], p[8], p[9]], 0);
  out.set(m.back, 8);
  out.set([m.density, m.base, m.falloff, m.lit], 24);
  out.set([...m.drift, m.patchy], 28);
  out.set([m.size, m.forward, m.reach, lamps.length], 32);
  out.set([shadow?.size ?? 1, m.sun ? 1 : 0, 0, 0], 36);
  lamps.forEach((l, i) => {
    const o = AT.lamps + i * 16;
    out.set([...l.position, l.distance, ...l.color, l.decay], o);
    out.set(l.cone ? l.cone.slice(0, 4) : [0, 0, 0, -2], o + 8);
    out.set([l.cone ? l.cone[4] : -2, l.shade ? l.shade[0] : -1, l.shade ? l.shade[1] : 0, l.shade ? l.shade[3] : 1], o + 12);
  });
  if (shadow) out.set(shadow.matrices, AT.matrices);
  if (m.sun) {
    out.set([...m.sun.direction, 0, ...m.sun.color, m.sun.intensity, ...m.sun.splits], AT.sun);
    out.set(m.sun.matrices, AT.sun + 16);
  }
  return out;
}

const VEC4S = MIST_FLOATS / 4;

export const MIST_GLSL = Object.freeze({
  mist: `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
in vec2 vUv;
out vec4 pc_fragColor;
uniform sampler2D depth;
uniform sampler2DShadow lampShadowMap;
uniform sampler2DShadow sunShadowMap;
uniform vec4 m[ ${VEC4S} ];
#define SIZE m[ 0 ].xy
#define FOG m[ 6 ]
#define SHAPE m[ 8 ]
mat4 matrixAt( int i ) { return mat4( m[ i ], m[ i + 1 ], m[ i + 2 ], m[ i + 3 ] ); }
float hash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float noise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  vec2 o = vec2( 0.0, 1.0 );
  return mix( mix( mix( hash( i ), hash( i + o.yxx ), f.x ), mix( hash( i + o.xyx ), hash( i + o.yyx ), f.x ), f.y ), mix( mix( hash( i + o.xxy ), hash( i + o.yxy ), f.x ), mix( hash( i + o.xyy ), hash( i + o.yyy ), f.x ), f.y ), f.z );
}
// How thick it is at a place in the world.
float thick( vec3 p ) {
  float d = FOG.x * exp( - clamp( ( p.y - FOG.y ) * FOG.z, - 6.0, 60.0 ) );
  if ( m[ 7 ].w > 0.0 ) {
    vec3 q = ( p - m[ 7 ].xyz ) / SHAPE.x * vec3( 1.0, 1.8, 1.0 );
    float n = noise( q ) * 0.65 + noise( q * 2.7 + 11.0 ) * 0.35;
    d *= mix( 1.0, smoothstep( 0.25, 0.75, n ) * 2.0, m[ 7 ].w );
  }
  return d;
}
// How much of the light gets \`far\` along a way that climbs \`climb\` for every unit from a height.
float through( float high, float climb, float far ) {
  float much = FOG.x * far * exp( - clamp( ( high - FOG.y ) * FOG.z, - 6.0, 60.0 ) ), rise = climb * far * FOG.z;
  return exp( - much * ( abs( rise ) < 1e-3 ? 1.0 - 0.5 * rise : ( 1.0 - exp( clamp( - rise, - 40.0, 40.0 ) ) ) / rise ) );
}
float phase( float c ) { float g = SHAPE.y, k = 1.0 + g * g - 2.0 * g * c; return ( 1.0 - g * g ) / ( 12.566370614 * k * sqrt( k ) ); }
float shadeOf( vec4 how, vec3 p, float off ) {
  int i = int( how.y + 0.5 );
  vec4 c = matrixAt( ${AT.matrices / 4} + i * 4 ) * vec4( p, 1.0 );
  if ( c.w <= 0.0 ) return 1.0;
  vec3 at = c.xyz / c.w;
  vec2 corner = vec2( float( i & 1 ), float( i >> 1 ) ) * 0.5;
  if ( at.z >= 1.0 || any( lessThan( at.xy, corner ) ) || any( greaterThan( at.xy, corner + 0.5 ) ) ) return 1.0;
  return mix( 1.0, texture( lampShadowMap, vec3( at.xy, at.z - 0.02 * how.w / max( off * off, 0.01 ) ) ), how.z );
}
void main() {
  // (A place on the small picture is where four of the large one's meet: always the same one of them, here and in settle.)
  float d = m[ 0 ].w / ( 2.0 * texelFetch( depth, ivec2( max( floor( vUv * SIZE - 0.25 ), 0.0 ) ), 0 ).r - 1.0 + m[ 0 ].z );
  vec3 way = vec3( ( vUv * 2.0 - 1.0 + m[ 1 ].zw ) * m[ 1 ].xy, - 1.0 );
  float slant = length( way ), end = min( d * slant, SHAPE.z );
  way /= slant;
  mat4 back = matrixAt( 2 );
  vec3 eye = back[ 3 ].xyz, ray = mat3( back ) * way, sum = vec3( 0.0 );
  ivec2 px = ivec2( gl_FragCoord.xy );
  float start = ( float( ( ( ( px.x + px.y ) & 3 ) << 2 ) + ( px.x & 3 ) ) + 0.5 ) / 16.0;
  int lamps = int( SHAPE.w + 0.5 );
  for ( int i = 0; i < lamps; i ++ ) {
    vec4 at = m[ ${AT.lamps / 4} + i * 4 ], color = m[ ${AT.lamps / 4 + 1} + i * 4 ], cone = m[ ${AT.lamps / 4 + 2} + i * 4 ], how = m[ ${AT.lamps / 4 + 3} + i * 4 ];
    float along = dot( at.xyz, way ), near = 0.0, far = end, D = sqrt( max( dot( at.xyz, at.xyz ) - along * along, 0.0025 ) );
    if ( at.w > 0.0 ) {
      if ( D >= at.w ) continue;
      float half_ = sqrt( at.w * at.w - D * D );
      near = max( near, along - half_ ); far = min( far, along + half_ );
    }
    if ( far <= near ) continue;
    float a = atan( near - along, D ), b = atan( far - along, D );
    // (What would not show is not worked out.)
    if ( max( color.r, max( color.g, color.b ) ) * ( b - a ) / D * FOG.x * FOG.w < 0.0006 ) continue;
    int looks = cone.w > - 1.5 ? ${BEAM_LOOKS} : ${LOOKS};
    vec3 got = vec3( 0.0 );
    for ( int k = 0; k < looks; k ++ ) {
      float t = along + D * tan( mix( a, b, ( float( k ) + start ) / float( looks ) ) );
      vec3 p = way * t, to = at.xyz - p;
      float off2 = max( dot( to, to ), 0.0025 ), off = sqrt( off2 ), much = pow( off, 2.0 - color.w );
      to /= off;
      if ( at.w > 0.0 ) { float q = off / at.w; q *= q; q = clamp( 1.0 - q * q, 0.0, 1.0 ); much *= q * q; }
      if ( cone.w > - 1.5 ) {
        much *= smoothstep( cone.w, how.x, dot( to, cone.xyz ) );
        if ( much > 0.0 && how.y > - 0.5 ) much *= shadeOf( how, p, off );
      }
      if ( much <= 0.0 ) continue;
      vec3 world = eye + ray * t;
      float here = thick( world );
      got += much * here * through( eye.y, ray.y, t ) * exp( - here * off * 0.7 ) * phase( dot( way, to ) );
    }
    sum += got * color.rgb * ( b - a ) / ( D * float( looks ) );
  }
  if ( m[ 9 ].y > 0.0 ) {
    vec3 sun = m[ ${AT.sun / 4} ].xyz;
    float got = 0.0, stride = end / ${SUN_LOOKS}.0;
    for ( int k = 0; k < ${SUN_LOOKS}; k ++ ) {
      float t = ( float( k ) + start ) * stride;
      vec3 p = way * t;
      vec4 splits = m[ ${AT.sun / 4 + 2} ];
      int s = - p.z <= splits.x ? 0 : - p.z <= splits.y ? 1 : - p.z <= splits.z ? 2 : 3;
      float lit = 1.0;
      if ( - p.z <= splits.w ) {
        vec4 c = matrixAt( ${AT.sun / 4 + 4} + s * 4 ) * vec4( p, 1.0 );
        c.xyz /= c.w;
        if ( c.z < 1.0 && all( greaterThan( c.xy, vec2( 0.0 ) ) ) && all( lessThan( c.xy, vec2( 1.0 ) ) ) ) lit = mix( 1.0, texture( sunShadowMap, vec3( c.xy, c.z - 0.0004 ) ), m[ ${AT.sun / 4 + 1} ].w );
      }
      if ( lit > 0.0 ) got += lit * thick( eye + ray * t ) * through( eye.y, ray.y, t );
    }
    sum += got * stride * phase( dot( way, sun ) ) * m[ ${AT.sun / 4 + 1} ].rgb;
  }
  pc_fragColor = vec4( min( sum * FOG.w, vec3( 60000.0 ) ), 1.0 );
}
`,
  settle: `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 vUv;
out vec4 pc_fragColor;
uniform sampler2D depth;
uniform sampler2D source;
uniform sampler2D mist;
uniform vec2 terms;
uniform vec2 small; // the mist's own size
float away( ivec2 at ) { return terms.y / ( 2.0 * texelFetch( depth, at, 0 ).r - 1.0 + terms.x ); }
void main() {
  vec4 from = texelFetch( source, ivec2( gl_FragCoord.xy ), 0 );
  vec2 size = vec2( textureSize( depth, 0 ) );
  float d = away( ivec2( gl_FragCoord.xy ) ), all_ = 0.0;
  vec3 sum = vec3( 0.0 );
  // The sixteen neighbors that between them looked everywhere along the way, where they are about as far off.
  vec2 base = floor( vUv * small - 0.5 );
  for ( int y = - 1; y < 3; y ++ ) for ( int x = - 1; x < 3; x ++ ) {
    vec2 at = clamp( base + vec2( float( x ), float( y ) ), vec2( 0.0 ), small - 1.0 );
    float w = max( 1e-4, 1.0 - abs( away( ivec2( max( floor( ( at + 0.5 ) / small * size - 0.25 ), 0.0 ) ) ) - d ) / ( d * 0.12 + 0.05 ) );
    sum += texelFetch( mist, ivec2( at ), 0 ).rgb * w; all_ += w;
  }
  pc_fragColor = vec4( from.rgb + sum / all_, from.a );
}
`,
});

export const mistWGSL = (common) => `${common}
struct Mist { m: array<vec4f, ${VEC4S}> }
@group(0) @binding(0) var<uniform> u: Mist;
@group(0) @binding(1) var t_depth: texture_depth_2d;
@group(0) @binding(2) var t_lamps: texture_depth_2d;
@group(0) @binding(3) var t_sun: texture_depth_2d;
@group(0) @binding(4) var s_shadow: sampler_comparison;
fn matrixAt(i: i32) -> mat4x4f { return mat4x4f(u.m[i], u.m[i + 1], u.m[i + 2], u.m[i + 3]); }
fn hash(p0: vec3f) -> f32 { var p = fract(p0 * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
fn noise(p: vec3f) -> f32 {
  let i = floor(p);
  var f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  let o = vec2f(0.0, 1.0);
  return mix(mix(mix(hash(i), hash(i + o.yxx), f.x), mix(hash(i + o.xyx), hash(i + o.yyx), f.x), f.y), mix(mix(hash(i + o.xxy), hash(i + o.yxy), f.x), mix(hash(i + o.xyy), hash(i + o.yyy), f.x), f.y), f.z);
}
fn thick(p: vec3f) -> f32 {
  let fog = u.m[6];
  var d = fog.x * exp(-clamp((p.y - fog.y) * fog.z, -6.0, 60.0));
  if (u.m[7].w > 0.0) {
    let q = (p - u.m[7].xyz) / u.m[8].x * vec3f(1.0, 1.8, 1.0);
    let n = noise(q) * 0.65 + noise(q * 2.7 + 11.0) * 0.35;
    d *= mix(1.0, smoothstep(0.25, 0.75, n) * 2.0, u.m[7].w);
  }
  return d;
}
fn through(high: f32, climb: f32, far: f32) -> f32 {
  let fog = u.m[6];
  let much = fog.x * far * exp(-clamp((high - fog.y) * fog.z, -6.0, 60.0));
  let rise = climb * far * fog.z;
  if (abs(rise) < 1e-3) { return exp(-much * (1.0 - 0.5 * rise)); }
  return exp(-much * (1.0 - exp(clamp(-rise, -40.0, 40.0))) / rise);
}
fn phase(c: f32) -> f32 { let g = u.m[8].y; let k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (12.566370614 * k * sqrt(k)); }
fn shadeOf(how: vec4f, p: vec3f, off: f32) -> f32 {
  let i = i32(how.y + 0.5);
  let c = matrixAt(${AT.matrices / 4} + i * 4) * vec4f(p, 1.0);
  if (c.w <= 0.0) { return 1.0; }
  let at = c.xyz / c.w;
  let corner = vec2f(f32(i & 1), f32(i >> 1u)) * 0.5;
  if (at.z >= 1.0 || any(at.xy < corner) || any(at.xy > corner + 0.5)) { return 1.0; }
  return mix(1.0, textureSampleCompareLevel(t_lamps, s_shadow, at.xy, at.z - 0.02 * how.w / max(off * off, 0.01)), how.z);
}
@fragment
fn mist(in: Out) -> @location(0) vec4f {
  let deep = vec2f(textureDimensions(t_depth));
  let d = u.m[0].w / (2.0 * textureLoad(t_depth, vec2i(max(floor(in.uv * deep - 0.25), vec2f(0.0))), 0) - 1.0 + u.m[0].z);
  var way = vec3f((in.uv * 2.0 - 1.0 + u.m[1].zw) * u.m[1].xy, -1.0);
  let slant = length(way);
  let end = min(d * slant, u.m[8].z);
  way /= slant;
  let back = matrixAt(2);
  let eye = back[3].xyz;
  let ray = (back * vec4f(way, 0.0)).xyz;
  var sum = vec3f(0.0);
  let px = vec2i(in.position.xy);
  let start = (f32((((px.x + px.y) & 3) << 2u) + (px.x & 3)) + 0.5) / 16.0;
  let lamps = i32(u.m[8].w + 0.5);
  for (var i = 0; i < lamps; i++) {
    let at = u.m[${AT.lamps / 4} + i * 4];
    let color = u.m[${AT.lamps / 4 + 1} + i * 4];
    let cone = u.m[${AT.lamps / 4 + 2} + i * 4];
    let how = u.m[${AT.lamps / 4 + 3} + i * 4];
    let along = dot(at.xyz, way);
    let D = sqrt(max(dot(at.xyz, at.xyz) - along * along, 0.0025));
    var near = 0.0;
    var far = end;
    if (at.w > 0.0) {
      if (D >= at.w) { continue; }
      let half_ = sqrt(at.w * at.w - D * D);
      near = max(near, along - half_);
      far = min(far, along + half_);
    }
    if (far <= near) { continue; }
    let a = atan((near - along) / D);
    let b = atan((far - along) / D);
    if (max(color.r, max(color.g, color.b)) * (b - a) / D * u.m[6].x * u.m[6].w < 0.0006) { continue; }
    let looks = select(${LOOKS}, ${BEAM_LOOKS}, cone.w > -1.5);
    var got = 0.0;
    for (var k = 0; k < looks; k++) {
      let t = along + D * tan(mix(a, b, (f32(k) + start) / f32(looks)));
      let p = way * t;
      var to = at.xyz - p;
      let off = sqrt(max(dot(to, to), 0.0025));
      to /= off;
      var much = pow(off, 2.0 - color.w);
      if (at.w > 0.0) { var q = off / at.w; q *= q; q = clamp(1.0 - q * q, 0.0, 1.0); much *= q * q; }
      if (cone.w > -1.5) {
        much *= smoothstep(cone.w, how.x, dot(to, cone.xyz));
        if (much > 0.0 && how.y > -0.5) { much *= shadeOf(how, p, off); }
      }
      if (much <= 0.0) { continue; }
      let here = thick(eye + ray * t);
      got += much * here * through(eye.y, ray.y, t) * exp(-here * off * 0.7) * phase(dot(way, to));
    }
    sum += got * color.rgb * (b - a) / (D * f32(looks));
  }
  if (u.m[9].y > 0.0) {
    let sun = u.m[${AT.sun / 4}].xyz;
    let splits = u.m[${AT.sun / 4 + 2}];
    let stride = end / ${SUN_LOOKS}.0;
    var got = 0.0;
    for (var k = 0; k < ${SUN_LOOKS}; k++) {
      let t = (f32(k) + start) * stride;
      let p = way * t;
      var s = 3;
      if (-p.z <= splits.x) { s = 0; } else if (-p.z <= splits.y) { s = 1; } else if (-p.z <= splits.z) { s = 2; }
      var lit = 1.0;
      if (-p.z <= splits.w) {
        let h = matrixAt(${AT.sun / 4 + 4} + s * 4) * vec4f(p, 1.0);
        let c = h.xyz / h.w;
        if (c.z < 1.0 && all(c.xy > vec2f(0.0)) && all(c.xy < vec2f(1.0))) { lit = mix(1.0, textureSampleCompareLevel(t_sun, s_shadow, c.xy, c.z - 0.0004), u.m[${AT.sun / 4 + 1}].w); }
      }
      if (lit > 0.0) { got += lit * thick(eye + ray * t) * through(eye.y, ray.y, t); }
    }
    sum += got * stride * phase(dot(way, sun)) * u.m[${AT.sun / 4 + 1}].rgb;
  }
  return vec4f(min(sum * u.m[6].w, vec3f(60000.0)), 1.0);
}
`;

export const settleWGSL = (common) => `${common}
struct Settle { terms: vec2f, small: vec2f }
@group(0) @binding(0) var<uniform> u: Settle;
@group(0) @binding(1) var t_depth: texture_depth_2d;
@group(0) @binding(2) var t_source: texture_2d<f32>;
@group(0) @binding(3) var t_mist: texture_2d<f32>;
fn away(at: vec2i) -> f32 { return u.terms.y / (2.0 * textureLoad(t_depth, at, 0) - 1.0 + u.terms.x); }
@fragment
fn settle(in: Out) -> @location(0) vec4f {
  let whole = vec2f(textureDimensions(t_source));
  let from_ = textureLoad(t_source, vec2i(in.position.xy), 0);
  let d = away(vec2i(in.position.xy));
  var total = 0.0;
  var sum = vec3f(0.0);
  let base = vec2i(floor(in.uv * u.small - 0.5));
  for (var y = -1; y < 3; y++) {
    for (var x = -1; x < 3; x++) {
      let at = clamp(base + vec2i(x, y), vec2i(0), vec2i(u.small) - 1);
      let w = max(1e-4, 1.0 - abs(away(vec2i(max(floor((vec2f(at) + 0.5) / u.small * whole - 0.25), vec2f(0.0)))) - d) / (d * 0.12 + 0.05));
      sum += textureLoad(t_mist, at, 0).rgb * w;
      total += w;
    }
  }
  return vec4f(from_.rgb + sum / total, from_.a);
}
`;
