export default `// What a surface reflects of the picture itself (picture.js, reflections): a ray sent from it over the depths drawn ahead of the scene, and what
// is there taken from a copy of everything solid that does not itself reflect. rgb, and how sure it is of it.
fn mirrorAway(uv: vec2f) -> f32 {
  let P = u_frame.glProjectionMatrix;
  return P[3].z / (2.0 * textureLoad(t_ahead, vec2i(clamp(uv, vec2f(0.0), vec2f(0.99999)) * u_frame.mirrorSize.xy), 0) - 1.0 + P[2].z);
}
fn mirrorUv(p: vec3f) -> vec2f { let c = u_frame.glProjectionMatrix * vec4f(p, 1.0); return c.xy / c.w * 0.5 + 0.5; }

fn mirrored(P: vec3f, N: vec3f, V: vec3f, rough: f32, pixel: vec2f) -> vec4f {
  let R = reflect(-V, N);
  let shape = u_frame.mirrorShape;
  // (What comes back past the camera is of the side of things it cannot see.)
  let sure = (1.0 - smoothstep(0.0, 0.45, R.z)) * (1.0 - smoothstep(0.4, 0.6, rough));
  if (sure <= 0.0) { return vec4f(0.0); }
  let start = P + N * (0.01 - P.z * 0.0015);
  let jitter = fract(52.9829189 * fract(dot(pixel, vec2f(0.06711056, 0.00583715))));
  var last = 0.0;
  var far = 0.0;
  var found = false;
  for (var k = 0; k < MIRROR_STEPS; k++) {
    let q = (f32(k) + 0.3 + 0.7 * jitter) / f32(MIRROR_STEPS);
    far = shape.x * q * q;
    let p = start + R * far;
    if (p.z > -0.02) { break; }
    let uv = mirrorUv(p);
    if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { break; }
    let gap = -p.z - mirrorAway(uv);
    if (gap > 0.0 && gap < shape.z + (far - last) * abs(R.z)) { found = true; break; }
    last = far;
  }
  if (!found) { return vec4f(0.0); }
  var a = last;
  var b = far;
  for (var k = 0; k < 6; k++) {
    let m = (a + b) * 0.5;
    let p = start + R * m;
    if (-p.z > mirrorAway(mirrorUv(p))) { b = m; } else { a = m; }
  }
  let hit = start + R * b;
  let uv = mirrorUv(hit);
  if (-hit.z - mirrorAway(uv) > shape.z) { return vec4f(0.0); }
  // The rougher it is and the farther off, the wider what is seen in it spreads; and seen slantwise it is drawn out along the way it came.
  let wide = rough * rough * b * u_frame.glProjectionMatrix[1].y * 0.5 / max(-hit.z, 0.05);
  var along = uv - mirrorUv(P);
  along /= max(length(along), 1e-4);
  let stretch = min(wide / max(dot(N, V), 0.12), 0.16);
  let level = clamp(log2(max(wide * u_frame.mirrorSize.y * 0.9, 1.0)), 0.0, shape.w);
  var sum = vec3f(0.0);
  var total = 0.0;
  for (var k = -3; k <= 3; k++) {
    let o = f32(k) / 3.0;
    let c = textureSampleLevel(t_mirror, s_trilinear, uv + along * o * stretch, level);
    // (Where nothing but what reflects was drawn there is nothing to see; and one hot spot does not flash.)
    let w = exp(-2.0 * o * o) * c.a;
    sum += min(c.rgb, vec3f(24.0)) * w;
    total += w;
  }
  if (total < 0.05) { return vec4f(0.0); }
  let edge = smoothstep(vec2f(0.0), vec2f(0.07), uv) * smoothstep(vec2f(0.0), vec2f(0.07), 1.0 - uv);
  return vec4f(sum / total, sure * edge.x * edge.y * (1.0 - smoothstep(0.75, 1.0, b / shape.x)) * shape.y);
}
`;
