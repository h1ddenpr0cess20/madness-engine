export default `// Haze: how much of what is at a place (from the camera, in its own space) is lost in it. It can lie low: thinner by e every 1 / falloff above its base.
fn fogAmount(p: vec3f) -> f32 {
  var much = u_frame.fogDensity * length(p);
  let base = u_frame.fogShape.x;
  let falloff = u_frame.fogShape.y;
  if (falloff > 0.0) {
    let rise = dot(u_frame.viewMatrix[1].xyz, p) * falloff;
    much *= exp(clamp((base - u_frame.cameraPosition.y) * falloff, -40.0, 40.0));
    if (abs(rise) < 1e-3) { much *= 1.0 - 0.5 * rise; } else { much *= (1.0 - exp(clamp(-rise, -40.0, 40.0))) / rise; }
  }
  return 1.0 - exp(-much);
}
`;
