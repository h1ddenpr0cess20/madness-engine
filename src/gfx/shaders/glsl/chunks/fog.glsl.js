export default `// Haze: how much of what is at a place (from the camera, in its own space) is lost in it. It can lie low: thinner by e every 1 / falloff above its base.
uniform vec3 fogColor;
uniform float fogDensity;
uniform vec2 fogShape; // the height its density is given at, and how fast it thins
float fogAmount( vec3 p ) {
  float far = length( p ), much = fogDensity * far;
  if ( fogShape.y > 0.0 ) {
    float rise = dot( viewMatrix[ 1 ].xyz, p ) * fogShape.y, base = exp( clamp( ( fogShape.x - cameraPosition.y ) * fogShape.y, - 40.0, 40.0 ) );
    much *= base * ( abs( rise ) < 1e-3 ? 1.0 - 0.5 * rise : ( 1.0 - exp( clamp( - rise, - 40.0, 40.0 ) ) ) / rise );
  }
  return 1.0 - exp( - much );
}
`;
