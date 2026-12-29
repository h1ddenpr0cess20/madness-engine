/**
 * What the shutter blurs while it is open (picture.js, `motion`): each place on the screen is spread along the way it went since the picture before, by how far
 * that was: the road under a car, a ball in flight, everything when the camera swings round, and nothing that keeps still in it. How far each thing went is
 * drawn ahead of the scene with the depths (renderer.js, `_renderDepths`); what has none, the sky, goes as the camera turns. (After McGuire and others, 2012.)
 */

/** How many looks are taken along the way, and how far it may be, as a part of the picture's height. */
export const SHUTTER_LOOKS = 14, SHUTTER_FAR = 0.06;
/** What stands for "nothing was drawn here" among the ways things went. */
export const NOWHERE = 1e4;

export const SHUTTER_GLSL = Object.freeze({
  smear: `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 vUv;
out vec4 pc_fragColor;
uniform sampler2D source;
uniform sampler2D depth;
uniform sampler2D moved;
uniform mat4 sky;
uniform vec4 open; // the picture's size, how long the shutter is open, the farthest in pixels
uniform vec2 terms;
float away( vec2 uv ) { return terms.y / ( 2.0 * textureLod( depth, uv, 0.0 ).r - 1.0 + terms.x ); }
// How many pixels it went while the shutter was open.
vec2 went( vec2 uv ) {
  vec2 v = textureLod( moved, uv, 0.0 ).rg;
  if ( v.x > 1e3 ) { vec4 b = sky * vec4( uv * 2.0 - 1.0, 1.0, 1.0 ); v = b.w > 0.0 ? uv - ( b.xy / b.w * 0.5 + 0.5 ) : vec2( 0.0 ); }
  v *= open.xy * open.z;
  float far = length( v );
  return far > open.w ? v * ( open.w / far ) : v;
}
void main() {
  vec4 from = textureLod( source, vUv, 0.0 );
  vec2 px = 1.0 / open.xy, own = went( vUv ), way = own;
  float d = away( vUv );
  // What passes in front spills over its own edge: the longest way near by, of what is nearer.
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) for ( int k = 1; k <= 2; k ++ ) {
    vec2 uv = clamp( vUv + vec2( float( x ), float( y ) ) * px * open.w * 0.25 * float( k ), 0.0, 1.0 ), v = went( uv );
    if ( away( uv ) < d * 0.98 && dot( v, v ) > dot( way, way ) ) way = v;
  }
  float far = length( way );
  if ( far < 0.75 ) { pc_fragColor = from; return; }
  // (Looks closer together than a pixel need no scattering to hide the gaps.)
  float mine = length( own ), start = 0.5 + ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) * min( 1.0, max( 0.0, far / ${SHUTTER_LOOKS}.0 - 0.75 ) ), total = 1.0 / max( mine, 1.0 );
  vec3 sum = from.rgb * total;
  for ( int k = 0; k < ${SHUTTER_LOOKS}; k ++ ) {
    float o = ( float( k ) + start ) / ${SHUTTER_LOOKS}.0 - 0.5, off = abs( o ) * far;
    vec2 uv = vUv + way * o * px;
    if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) continue;
    float there = away( uv ), theirs = length( went( uv ) ), before = clamp( ( d - there ) / ( d * 0.02 ) + 0.5, 0.0, 1.0 );
    // Seen here if it is in front and went this far, or if this did and it is what this uncovers.
    float w = before * clamp( 1.5 + theirs * 0.5 - off, 0.0, 1.0 ) / max( theirs, 1.0 ) + ( 1.0 - before ) * clamp( 1.5 + mine * 0.5 - off, 0.0, 1.0 ) / max( mine, 1.0 );
    sum += min( textureLod( source, uv, 0.0 ).rgb, vec3( 60000.0 ) ) * w; total += w;
  }
  pc_fragColor = vec4( sum / total, from.a );
}
`,
});

export const shutterWGSL = (common) => `${common}
struct Open { sky: mat4x4f, open: vec4f, terms: vec4f }
@group(0) @binding(0) var<uniform> u: Open;
@group(0) @binding(1) var t_depth: texture_depth_2d;
@group(0) @binding(2) var t_source: texture_2d<f32>;
@group(0) @binding(3) var t_moved: texture_2d<f32>;
@group(0) @binding(4) var s_linear: sampler;
fn pixel(uv: vec2f) -> vec2i { return clamp(vec2i(floor(uv * u.open.xy)), vec2i(0), vec2i(u.open.xy) - 1); }
fn away(uv: vec2f) -> f32 { return u.terms.y / (2.0 * textureLoad(t_depth, pixel(uv), 0) - 1.0 + u.terms.x); }
fn went(uv: vec2f) -> vec2f {
  var v = textureLoad(t_moved, pixel(uv), 0).rg;
  if (v.x > 1e3) {
    let b = u.sky * vec4f(uv * 2.0 - 1.0, 1.0, 1.0);
    v = select(vec2f(0.0), uv - (b.xy / b.w * 0.5 + 0.5), b.w > 0.0);
  }
  v *= u.open.xy * u.open.z;
  let far = length(v);
  return select(v, v * (u.open.w / max(far, 1e-6)), far > u.open.w);
}
@fragment
fn smear(in: Out) -> @location(0) vec4f {
  let from_ = textureSampleLevel(t_source, s_linear, in.uv, 0.0);
  let px = 1.0 / u.open.xy;
  let own = went(in.uv);
  var way = own;
  let d = away(in.uv);
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      for (var k = 1; k <= 2; k++) {
        let uv = clamp(in.uv + vec2f(f32(x), f32(y)) * px * u.open.w * 0.25 * f32(k), vec2f(0.0), vec2f(1.0));
        let v = went(uv);
        if (away(uv) < d * 0.98 && dot(v, v) > dot(way, way)) { way = v; }
      }
    }
  }
  let far = length(way);
  if (far < 0.75) { return from_; }
  let mine = length(own);
  let start = 0.5 + (fract(52.9829189 * fract(dot(in.position.xy, vec2f(0.06711056, 0.00583715)))) - 0.5) * clamp(far / ${SHUTTER_LOOKS}.0 - 0.75, 0.0, 1.0);
  var total = 1.0 / max(mine, 1.0);
  var sum = from_.rgb * total;
  for (var k = 0; k < ${SHUTTER_LOOKS}; k++) {
    let o = (f32(k) + start) / ${SHUTTER_LOOKS}.0 - 0.5;
    let off = abs(o) * far;
    let uv = in.uv + way * o * px;
    if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { continue; }
    let theirs = length(went(uv));
    let before = clamp((d - away(uv)) / (d * 0.02) + 0.5, 0.0, 1.0);
    let w = before * clamp(1.5 + theirs * 0.5 - off, 0.0, 1.0) / max(theirs, 1.0) + (1.0 - before) * clamp(1.5 + mine * 0.5 - off, 0.0, 1.0) / max(mine, 1.0);
    sum += min(textureSampleLevel(t_source, s_linear, uv, 0.0).rgb, vec3f(60000.0)) * w;
    total += w;
  }
  return vec4f(sum / total, from_.a);
}
`;
