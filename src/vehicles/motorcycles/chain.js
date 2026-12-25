const TAU = Math.PI * 2;

/**
 * A roller chain, link by link round two sprockets, that runs with them. `info` has where they are ([y, z] each), how many teeth they
 * have, their radii, and its links and pitch; `links` its two kinds of link ({ outer, inner }), each about its first pin and out along +z.
 * `run(turned)` lays it with the rear sprocket `turned` radians, and gives how far round the front one is then. `drawn(on)` swaps its copies for one
 * mesh of them all, for a figure whose drawing's shaders (people/shonen/held.js) know nothing of copies.
 */
export function createChain(GFX, { x, front, rear, radius: [ra, rb], teeth: [small, large], links: count, pitch }, links, material) {
  // It is laid out in the plane of its run: `e` from the rear sprocket to the front, `p` up from that.
  const [dy, dz] = [front[0] - rear[0], front[1] - rear[1]], far = Math.hypot(dy, dz), e = [dy / far, dz / far], p = [e[1], -e[0]];
  const wrap = Math.acos((rb - ra) / far), straight = far * Math.sin(wrap), long = 2 * straight + ra * 2 * wrap + rb * (TAU - 2 * wrap);
  const round = ([y, z], r, a) => { const c = Math.cos(a) * r, s = Math.sin(a) * r; return [y + e[0] * c + p[0] * s, z + e[1] * c + p[1] * s]; };
  /** Where its line is `s` meters on from the rear sprocket's top: forward, down round the front one, back, and up round the rear. */
  function at(s) {
    s = ((s % long) + long) % long;
    if (s < straight) { const a = round(rear, rb, wrap), b = round(front, ra, wrap), t = s / straight; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
    s -= straight;
    if (s < ra * 2 * wrap) return round(front, ra, wrap - s / ra);
    s -= ra * 2 * wrap;
    if (s < straight) { const a = round(front, ra, -wrap), b = round(rear, rb, -wrap), t = s / straight; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
    return round(rear, rb, -wrap - (s - straight) / rb);
  }
  /** How far round from its top a point of a sprocket's rim is, forward. */
  const angle = ([y, z], [cy, cz]) => Math.atan2(z - cz, y - cy);
  // Its pins lie between the teeth: at the back of the rear sprocket as that stands, and the front sprocket is turned to suit.
  const back = long - (rb * (TAU - 2 * wrap)) / 2, tooth = TAU / large, off = angle(at(back), rear) / tooth - 0.5, start = back - (off - Math.round(off)) * tooth * rb;
  const nose = straight + ra * wrap, pin = nose + ((((start - nose) % pitch) + pitch) % pitch), lead = angle(at(pin), front) - (TAU / small) * 0.5;

  const meshes = ['outer', 'inner'].map((kind) => {
    // (Copies are turned about their own y, so that is laid along the pins.)
    links[kind].applyMatrix4(new GFX.Matrix4().makeRotationZ(Math.PI / 2));
    const mesh = new GFX.InstancedMesh(links[kind], material, count / 2);
    mesh.name = 'chain';
    mesh.rotation.z = -Math.PI / 2;
    mesh.castShadow = mesh.receiveShadow = true;
    for (let i = 0; i < count / 2; i++) mesh.add(0, 0, 0);
    return mesh;
  });
  let was = null, whole = null;
  /** All its links as one mesh, laid where the copies are. */
  function together() {
    const sizes = meshes.map((m) => m.geometry.attributes.position.count), turns = meshes.map((m) => m.geometry.index.count), half = count / 2;
    const g = new GFX.BufferGeometry(), index = new Uint32Array(half * (turns[0] + turns[1]));
    for (const name of ['position', 'normal']) g.setAttribute(name, new GFX.BufferAttribute(new Float32Array(half * (sizes[0] + sizes[1]) * 3), 3));
    let at = 0, base = 0;
    meshes.forEach((m, k) => { for (let i = 0; i < half; i++) { for (const v of m.geometry.index.array) index[at++] = base + v; base += sizes[k]; } });
    g.setIndex(new GFX.BufferAttribute(index, 1));
    const mesh = new GFX.Mesh(g, material);
    mesh.name = 'chain';
    mesh.rotation.z = -Math.PI / 2;
    mesh.castShadow = mesh.receiveShadow = true;
    // (Its links are too fine to be outlined one by one, and it moves.)
    mesh.userData.fine = true;
    return mesh;
  }
  function lay() {
    const { position, normal } = whole.geometry.attributes;
    let o = 0;
    for (const m of meshes) {
      const P = m.geometry.attributes.position.array, N = m.geometry.attributes.normal.array;
      for (let i = 0; i < count / 2; i++) {
        const [x_, y, z, yaw] = m.instancePlace.array.subarray(i * 4, i * 4 + 4), c = Math.cos(yaw), s = Math.sin(yaw);
        for (let v = 0; v < P.length; v += 3, o += 3) {
          position.array[o] = P[v] * c + P[v + 2] * s + x_; position.array[o + 1] = P[v + 1] + y; position.array[o + 2] = P[v + 2] * c - P[v] * s + z;
          normal.array[o] = N[v] * c + N[v + 2] * s; normal.array[o + 1] = N[v + 1]; normal.array[o + 2] = N[v + 2] * c - N[v] * s;
        }
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
    if (!whole.geometry.boundingSphere) whole.geometry.computeBoundingSphere();
  }
  return {
    meshes,
    drawn(on) {
      if (on && !whole) { whole = together(); meshes[0].parent.add(whole); }
      for (const mesh of meshes) mesh.visible = !on;
      if (whole) { whole.visible = on; if (on) lay(); }
    },
    run(turned) {
      // (It is the same again two links on.)
      const on = ((((turned / tooth) * pitch) % (2 * pitch)) + 2 * pitch) % (2 * pitch);
      if (on !== was) {
        was = on;
        for (let i = 0; i < count; i++) {
          const a = at(start + on + i * pitch), b = at(start + on + (i + 1) * pitch);
          meshes[i % 2].setInstance(i >> 1, -a[0], x, a[1], Math.atan2(a[0] - b[0], b[1] - a[1]));
        }
        for (const mesh of meshes) mesh.update();
        if (whole?.visible) lay();
      }
      return lead + (turned * large) / small;
    },
  };
}
