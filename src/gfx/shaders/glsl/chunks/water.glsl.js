export default `// Water on a surface: a film over its grain, pools in its low places, and rain ringing in them.
#ifdef USE_WATER
  uniform vec4 wet; // how wet, how much of it is under water, how hard it rains there, how large the pools are
  uniform float sceneTime;

  float waterHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
  float waterNoise( vec2 p ) {
    vec2 i = floor( p ), f = fract( p );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( waterHash( i ), waterHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( waterHash( i + vec2( 0.0, 1.0 ) ), waterHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
  }
  // How deep the ground lies here, 0 to 1 about 0.5: broad hollows, and smaller ones in them.
  float waterLie( vec2 p ) { return clamp( ( waterNoise( p ) * 0.55 + waterNoise( p * 2.17 + 31.7 ) * 0.3 + waterNoise( p * 5.3 + 7.1 ) * 0.15 - 0.5 ) * 1.5 + 0.5, 0.0, 1.0 ); }
  // One lot of drops: each square of the ground has a drop of its own, which rings out and is gone, and falls somewhere else in it the next time.
  vec2 waterRings( vec2 p, float cell, float much, float seed ) {
    vec2 i = floor( p / cell ), f = fract( p / cell );
    float own = waterHash( i + seed ), t = sceneTime * ( 1.3 + own * 0.9 ) + own * 17.0, turn = floor( t );
    t -= turn;
    vec2 id = i + seed + turn * vec2( 3.7, 9.1 );
    if ( waterHash( id + 5.3 ) > much ) return vec2( 0.0 );
    vec2 o = f - ( 0.32 + 0.36 * vec2( waterHash( id + 1.7 ), waterHash( id + 2.9 ) ) );
    float d = length( o ), r = t * 0.32, w = ( d - r ) * 42.0;
    return o / max( d, 1e-3 ) * sin( w ) * exp( - w * w * 0.09 ) * ( 1.0 - t ) * ( 1.0 - t ) * smoothstep( 0.0, 0.06, t );
  }
#endif
`;
