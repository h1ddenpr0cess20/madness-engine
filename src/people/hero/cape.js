/**
 * The air in a cape: waves running down it from the shoulders, higher the nearer the hem. Returns
 * `blow({ amount, time })`, the cape at rest with the wave of that moment in it, for the skeleton to carry.
 */
export function ripple(rest) {
  const n = rest.position.length / 3;
  const out = { ...rest, position: new Float32Array(3 * n), normal: new Float32Array(3 * n) };
  let top = -Infinity, hem = Infinity;
  for (let i = 1; i < 3 * n; i += 3) { top = Math.max(top, rest.position[i]); hem = Math.min(hem, rest.position[i]); }
  const long = top - hem;
  return ({ amount, time }) => {
    const P = rest.position, N = rest.normal, high = 0.075 * amount;
    for (let i = 0; i < 3 * n; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2], down = Math.max(0, (top - y) / long - 0.12), swell = high * down * (1 + down);
      const a = 7.5 * down - 11 * time + 2.2 * x, b = 13 * down - 17 * time - 5 * x;
      // (Always a little out, so it is never blown through his back.)
      const wave = Math.sin(a) + 0.35 * Math.sin(b) + 0.8;
      const slope = swell * (7.5 * Math.cos(a) + 4.5 * Math.cos(b)) / long, across = swell * (2.2 * Math.cos(a) - 1.75 * Math.cos(b));
      // (Its yoke rides up as it fills, clear of a shoulder raised under it.)
      const up = 0.022 * Math.min(1, amount * 1.5) * Math.max(0, 1 - 6 * down);
      out.position[i] = x * (1 + 0.6 * up);
      out.position[i + 1] = y + up;
      out.position[i + 2] = z + up * Math.min(1, Math.max(0, z * 20)) - swell * wave;
      // The sheet leans as the wave does: dz/dy and dz/dx of what was added.
      const nz = N[i + 2], nx = N[i] + across * nz, ny = N[i + 1] - slope * nz, l = Math.hypot(nx, ny, nz) || 1;
      out.normal[i] = nx / l; out.normal[i + 1] = ny / l; out.normal[i + 2] = nz / l;
    }
    return out;
  };
}
