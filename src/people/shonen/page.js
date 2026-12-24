/**
 * The paper a surface is drawn on, laid over the surface itself. Paper that belongs to the screen stays put while the view turns, and the
 * world slides about under it like something seen through a dirty window. Here the grain and the strokes are where they are on the thing
 * drawn, and go with it; and so that they stay the size of a hand's strokes however near or far that is, they come in sizes, each twice
 * the last, and one fades into the next as it is walked up to.
 *
 *     Page page = pageOn(vAt, vOut);          // where on the surface (in its own space), and its normal there
 *     color *= pageGrain(page);               // the tooth of the paper
 *     color *= 1.0 - 0.5 * pageMix(strokes(page.at), strokes(page.next), page);
 *
 * PAGE_GLSL and PAGE_WGSL need `vnoise(vec2)` before them; the GLSL also a uniform `uPixel` (device pixels to a CSS pixel).
 */
export const PAGE_GLSL = `
// \`at\` and \`next\`: the place on the page, in about CSS pixels, at this size of stroke and at the next one up; \`blend\`, how far over to that; \`broad\`, the same place with no seams, for what is wide.
struct Page { vec2 at; vec2 next; float blend; vec2 broad; };
Page pageAt(vec2 flat_, vec2 broad, vec3 dx, vec3 dy) {
  // How much of the surface a pixel covers: the longer way over it and the shorter.
  float a = dot(dx, dx), b = dot(dy, dy), c = dot(dx, dy), s = 0.5 * (a + b), r = sqrt(max(0.25 * (a - b) * (a - b) + c * c, 0.0));
  float far = sqrt(s + r), near = sqrt(max(s - r, 0.0));
  float level = log2(max(max(sqrt(far * near), far * 0.55) * uPixel, 1e-7)), l0 = floor(level), k = exp2(-l0);
  return Page(flat_ * k, flat_ * k * 0.5 + 31.7, smoothstep(0.2, 0.8, level - l0), broad * k);
}
Page pageOn(vec3 p, vec3 n) {
  // Laid flat on it from whichever side it faces most, the same way up and the same way round as it is seen from there.
  vec3 w = abs(n); vec2 at = w.y > max(w.x, w.z) ? vec2(p.x, -p.z) : w.z > w.x ? vec2(n.z < 0.0 ? -p.x : p.x, p.y) : vec2(n.x < 0.0 ? p.z : -p.z, p.y);
  return pageAt(at, p.xy + p.z * vec2(0.73, 0.61), dFdx(p), dFdy(p));
}
// Two of anything, one of each size, gone over from one to the other.
float pageMix(float at, float next, Page page) { return mix(at, next, page.blend); }
float pageNoise(Page page, float k) {
  // (Halfway over, two noises cancel: made up for.)
  float b = page.blend; return clamp((mix(vnoise(page.at * k), vnoise(page.next * k), b) - 0.5) / sqrt(b * b + (1.0 - b) * (1.0 - b)) + 0.5, 0.0, 1.0);
}
float pageGrain(Page page) {
  return (pageNoise(page, 0.75) * 0.22 + 0.85) * (mix(vnoise(page.broad / 110.0), vnoise(page.broad / 220.0), page.blend) * 0.14 + 0.93);
}
`;
export const PAGE_WGSL = `
struct Page { at: vec2f, next: vec2f, blend: f32, broad: vec2f };
fn pageOn(p: vec3f, n: vec3f, dx: vec3f, dy: vec3f, pixel: f32) -> Page {
  let w = abs(n); var at = vec2f(select(-p.z, p.z, n.x < 0.0), p.y);
  if (w.z > w.x) { at = vec2f(select(p.x, -p.x, n.z < 0.0), p.y); }
  if (w.y > max(w.x, w.z)) { at = vec2f(p.x, -p.z); }
  let a = dot(dx, dx); let b = dot(dy, dy); let c = dot(dx, dy); let s = 0.5 * (a + b); let r = sqrt(max(0.25 * (a - b) * (a - b) + c * c, 0.0));
  let far = sqrt(s + r); let near = sqrt(max(s - r, 0.0));
  let level = log2(max(max(sqrt(far * near), far * 0.55) * pixel, 1e-7)); let l0 = floor(level); let k = exp2(-l0);
  return Page(at * k, at * k * 0.5 + 31.7, smoothstep(0.2, 0.8, level - l0), (p.xy + p.z * vec2f(0.73, 0.61)) * k);
}
fn pageNoise(page: Page, k: f32) -> f32 {
  let b = page.blend; return clamp((mix(vnoise(page.at * k), vnoise(page.next * k), b) - 0.5) / sqrt(b * b + (1.0 - b) * (1.0 - b)) + 0.5, 0.0, 1.0);
}
fn pageGrain(page: Page) -> f32 {
  return (pageNoise(page, 0.75) * 0.22 + 0.85) * (mix(vnoise(page.broad / 110.0), vnoise(page.broad / 220.0), page.blend) * 0.14 + 0.93);
}
`;
