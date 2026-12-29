/**
 * Hard things made of simple parts: slabs cut from a side view with their edges broken, rods, boxes. Forward is +z and up +y.
 *
 *     const { slab, rod, box, dispose } = fabricate(GFX, group, { steel, rubber });
 *     slab('stock', [[-0.26, 0.05], [-0.26, -0.07], [-0.1, 0]], 0.036, 'steel', { bevel: 0.005 });   // [z, y] as seen from the side, 36 mm across
 *     rod('barrel', 0.38, 0.56, 0.0085, 0.036, 'steel');                                             // from z to z, its radius, its height
 */
export function fabricate(GFX, group, materials) {
  const geometries = [];
  const put = (name, geometry, material, parent = group) => { const m = new GFX.Mesh(geometry, materials[material]); m.name = name; m.castShadow = m.receiveShadow = true; geometries.push(geometry); parent.add(m); return m; };
  return {
    put,
    /** What is seen from the side, `points` of [z, y], `wide` across and `x` off the middle, its edges broken by `bevel`. */
    slab(name, points, wide, material, { bevel = 0.0022, x = 0, parent } = {}) {
      const s = new GFX.Shape();
      points.forEach(([z, y], i) => (i ? s.lineTo(-z, y) : s.moveTo(-z, y)));
      s.lineTo(-points[0][0], points[0][1]);
      const g = new GFX.ExtrudeGeometry(s, { depth: wide - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 6 });
      // (The picture's across is forward, and its depth is across.)
      g.translate(0, 0, bevel - wide / 2);
      g.rotateY(Math.PI / 2);
      g.translate(x, 0, 0);
      return put(name, g, material, parent);
    },
    /** Along z, from `z0` to `z1`, `r` round (`r1` at its far end), its middle `y` up. */
    rod(name, z0, z1, r, y, material, { x = 0, sides = 20, r1 = r, parent } = {}) { const g = new GFX.CylinderGeometry(r1, r, z1 - z0, sides); g.rotateX(Math.PI / 2); g.translate(x, y, (z0 + z1) / 2); return put(name, g, material, parent); },
    /** Across, like an axle: `wide`, `r` round, at [x, y, z]. */
    wheel(name, [x, y, z], r, wide, material, { sides = 28, parent } = {}) { const g = new GFX.CylinderGeometry(r, r, wide, sides); g.rotateZ(Math.PI / 2); g.translate(x, y, z); return put(name, g, material, parent); },
    box(name, [x, y, z], [w, h, d], material, { turn = [0, 0, 0], parent } = {}) { const g = new GFX.BoxGeometry(w, h, d); if (turn[0]) g.rotateX(turn[0]); if (turn[1]) g.rotateY(turn[1]); if (turn[2]) g.rotateZ(turn[2]); g.translate(x, y, z); return put(name, g, material, parent); },
    /** Makes one mesh of all that have the same parent and the same material: a hundred bolts are one draw. For when it is all made. (Not what has `userData.moves`: its points are changed after.) */
    gather() {
      const heaps = new Map(), places = new Set([group]);
      group.traverse((o) => { if (!o.isMesh) { places.add(o); return; } if (o.userData.moves) return; const key = `${o.parent.id ?? [...places].indexOf(o.parent)} ${o.material.name}`; if (!heaps.has(key)) heaps.set(key, []); heaps.get(key).push(o); });
      for (const list of heaps.values()) {
        if (list.length < 2) continue;
        const P = [], N = [], index = [], [first] = list;
        for (const { geometry: g } of list) { const o = P.length / 3, p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i++) { P.push(p[i]); N.push(n[i]); } if (g.index) for (const v of g.index.array) index.push(v + o); else for (let i = 0; i < p.length / 3; i++) index.push(i + o); }
        const g = new GFX.BufferGeometry(); g.setAttribute('position', new GFX.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(N), 3)); g.setIndex(index);
        const { parent, material, name } = first; for (const o of list) { parent.remove(o); o.geometry.dispose(); geometries.splice(geometries.indexOf(o.geometry), 1); }
        const m = new GFX.Mesh(g, material); m.name = [...new Set(list.map((o) => o.name))].length > 1 ? material.name : name; m.castShadow = m.receiveShadow = true; geometries.push(g); parent.add(m);
      }
    },
    dispose() { for (const g of geometries) g.dispose(); for (const m of Object.values(materials)) m.dispose(); },
  };
}
