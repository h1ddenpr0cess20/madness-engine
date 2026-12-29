export default `// What a surface reflects of the picture itself (picture.js, reflections): a ray sent from it over the depths drawn ahead of the scene, and what
// is there taken from a copy of everything solid that does not itself reflect. rgb, and how sure it is of it.
#ifdef USE_MIRROR
  uniform sampler2D mirrorDepth;
  uniform sampler2D mirrorPicture;
  uniform vec4 mirrorShape; // how far, how strong, how deep things are taken to be, the smallest level of the copy
  uniform vec2 mirrorSize;

  float mirrorAway( vec2 uv ) { return projectionMatrix[ 3 ].z / ( 2.0 * texelFetch( mirrorDepth, ivec2( clamp( uv, 0.0, 0.99999 ) * mirrorSize ), 0 ).r - 1.0 + projectionMatrix[ 2 ].z ); }
  vec2 mirrorUv( vec3 p ) { vec4 c = projectionMatrix * vec4( p, 1.0 ); return c.xy / c.w * 0.5 + 0.5; }

  vec4 mirrored( vec3 P, vec3 N, vec3 V, float rough ) {
    vec3 R = reflect( - V, N );
    // (What comes back past the camera is of the side of things it cannot see.)
    float sure = ( 1.0 - smoothstep( 0.0, 0.45, R.z ) ) * ( 1.0 - smoothstep( 0.4, 0.6, rough ) );
    if ( sure <= 0.0 ) return vec4( 0.0 );
    vec3 start = P + N * ( 0.01 - P.z * 0.0015 );
    float reach = mirrorShape.x, last = 0.0, far = 0.0, jitter = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    bool found = false;
    for ( int k = 0; k < MIRROR_STEPS; k ++ ) {
      float q = ( float( k ) + 0.3 + 0.7 * jitter ) / float( MIRROR_STEPS );
      far = reach * q * q;
      vec3 p = start + R * far;
      if ( p.z > - 0.02 ) break;
      vec2 uv = mirrorUv( p );
      if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) break;
      float gap = - p.z - mirrorAway( uv );
      if ( gap > 0.0 && gap < mirrorShape.z + ( far - last ) * abs( R.z ) ) { found = true; break; }
      last = far;
    }
    if ( ! found ) return vec4( 0.0 );
    float a = last, b = far;
    for ( int k = 0; k < 6; k ++ ) {
      float m = ( a + b ) * 0.5;
      vec3 p = start + R * m;
      if ( - p.z > mirrorAway( mirrorUv( p ) ) ) b = m; else a = m;
    }
    vec3 hit = start + R * b;
    vec2 uv = mirrorUv( hit ), here = mirrorUv( P );
    if ( - hit.z - mirrorAway( uv ) > mirrorShape.z ) return vec4( 0.0 );
    // The rougher it is and the farther off, the wider what is seen in it spreads; and seen slantwise it is drawn out along the way it came.
    float wide = rough * rough * b * projectionMatrix[ 1 ].y * 0.5 / max( - hit.z, 0.05 );
    vec2 along = uv - here;
    along /= max( length( along ), 1e-4 );
    float stretch = min( wide / max( dot( N, V ), 0.12 ), 0.16 ), level = clamp( log2( max( wide * mirrorSize.y * 0.9, 1.0 ) ), 0.0, mirrorShape.w );
    vec3 sum = vec3( 0.0 );
    float all = 0.0;
    for ( int k = - 3; k <= 3; k ++ ) {
      float o = float( k ) / 3.0, w = exp( - 2.0 * o * o );
      vec4 c = textureLod( mirrorPicture, uv + along * o * stretch, level );
      // (Where nothing but what reflects was drawn there is nothing to see; and one hot spot does not flash.)
      w *= c.a;
      sum += min( c.rgb, vec3( 24.0 ) ) * w; all += w;
    }
    if ( all < 0.05 ) return vec4( 0.0 );
    vec2 edge = smoothstep( vec2( 0.0 ), vec2( 0.07 ), uv ) * smoothstep( vec2( 0.0 ), vec2( 0.07 ), 1.0 - uv );
    return vec4( sum / all, sure * edge.x * edge.y * ( 1.0 - smoothstep( 0.75, 1.0, b / reach ) ) * mirrorShape.y );
  }
#endif
`;
