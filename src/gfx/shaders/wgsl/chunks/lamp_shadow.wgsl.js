export default `// The spotlights' shadows (renderer.js, _renderLampShadows): each lamp's in its own quarter of one map, looked up from the camera's space.
fn lampShadow(shade: vec4f, place: vec3f, N: vec3f, off: f32) -> f32 {
  if (shade.x < 0.0) { return 1.0; }
  let i = i32(shade.x + 0.5);
  let c = u_frame.lampShadowMatrix[i] * vec4f(place + N * (off * shade.z * 2.0 + 0.004), 1.0);
  if (c.w <= 0.0) { return 1.0; }
  let at = c.xyz / c.w;
  let wide = u_frame.lampShadowShape.x;
  let corner = vec2f(f32(i & 1), f32(i >> 1u)) * 0.5;
  let low = corner + 1.5 / wide;
  let high = corner + 0.5 - 1.5 / wide;
  if (at.z >= 1.0 || any(at.xy < corner) || any(at.xy > corner + 0.5)) { return 1.0; }
  // (Depth is packed toward the lamp: the same hair's breadth counts for less of it the farther off.)
  let z = at.z - 0.015 * shade.w / max(off * off, 0.01);
  var lit = 0.0;
  for (var k = 0; k < LAMP_TAPS; k++) {
    let r = sqrt((f32(k) + 0.5) / f32(LAMP_TAPS)) * u_frame.lampShadowShape.y / wide;
    let a = f32(k) * 2.39996323;
    lit += textureSampleCompareLevel(t_lampShadow, s_shadow, clamp(at.xy + r * vec2f(cos(a), sin(a)), low, high), z);
  }
  return mix(1.0, lit / f32(LAMP_TAPS), shade.y);
}
`;
