/** Keep relative shading between roots, fibers and highlights, without baking
 * the Blender material's dark base color into every dye. */
export function prepareHair(groups) {
  const maps = new Set(), peaks = new Map();
  for (const { cut, map, shade } of groups) {
    if (!cut) continue;
    if (map) maps.add(map);
    if (shade) peaks.set(cut, Math.max(peaks.get(cut) ?? 0, shade));
  }
  for (const part of groups) {
    if (part.cut && part.shade) part.shade /= peaks.get(part.cut);
  }
  return maps;
}

/** Turn colored hair cards into a neutral detail map once at load time.
 * Use each card's alpha-weighted mean so transparent padding and the original
 * hair color don't change the strength of the applied dye. */
export function hairDetail(rgba) {
  let total = 0, weight = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const gray = Math.round(0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]);
    rgba[i] = gray;
    total += gray * rgba[i + 3];
    weight += rgba[i + 3];
  }
  const mean = total / weight || 1;
  for (let i = 0; i < rgba.length; i += 4) {
    // Reserve highlights above the midtone and keep depth in the roots.
    const detail = Math.min(255, Math.round(214 + 75 * (rgba[i] / mean - 1)));
    rgba[i] = rgba[i + 1] = rgba[i + 2] = detail;
  }
}
