/**
 * What a shonen figure has with him (what he holds, plays, sits at, rides or sings into) drawn by the hand that draws him.
 *
 * An instrument is made to look real: varnish, chrome, wood grain. Beside a figure in flat tones and ink that is a photograph
 * stuck on a drawing. So while he has it each of its surfaces is given a material of his drawing's, which keeps its color,
 * its map (a wood, a drum head's lettering), its vertex colors (a burst) and what is clear or cut out of it, and each of its
 * parts thick enough to take one has an ink line round it. When he puts it down it has its own materials again.
 */

// ---------------------------------------------------------------- in the pencil's and the manga's shaders

/** What of `material` a drawn one must keep: { name (what tells one kind from another), map, tint (its vertex colors), clear }. */
export function kindOf(material) {
  const map = Boolean(material.map), tint = material.vertexColors === true, clear = material.transparent === true;
  return { name: `${map ? 'map ' : ''}${tint ? 'tint ' : ''}${clear ? 'clear' : ''}`, map, tint, clear };
}

export function heldUniforms(GFX, kind) {
  const out = { uOpacity: { value: 1 }, uCut: { value: 0 } };
  if (kind.map) Object.assign(out, { uMapU: { value: new GFX.Vector3(1, 0, 0) }, uMapV: { value: new GFX.Vector3(0, 1, 0) }, uData: { value: null } });
  return out;
}

/** Lays `m`, drawn for `material`, as that is now: its map may have been changed, or how clear it is. */
export function lay(m, material) {
  const { uniforms: u } = m, { map } = material;
  Object.assign(m, { side: material.side, transparent: material.transparent, depthWrite: material.depthWrite, depthTest: material.depthTest, blending: material.blending, vertexColors: material.vertexColors === true });
  u.uOpacity.value = material.opacity;
  u.uCut.value = material.alphaTest;
  if (map && u.uMapU) {
    map.updateMatrix();
    const e = map.matrix.elements;
    u.uData.value = map;
    u.uMapU.value.set(e[0], e[3], e[6]);
    u.uMapV.value.set(e[1], e[4], e[7]);
  }
  return m;
}

/** The parts of a surface shader that read `own`, the color of what is held at a point (rgb) and how much of it is there (a). Each is empty for the figure's own surfaces. */
export const HELD_GLSL = Object.freeze({
  uniforms: (h) => (h ? `\nuniform float uOpacity; uniform float uCut;${h.map ? ' uniform sampler2D uData; uniform vec3 uMapU; uniform vec3 uMapV;' : ''}` : ''),
  varying: (h) => (h?.tint ? ' varying vec3 vTint;' : ''),
  vertex: (h) => (h?.tint ? '\n  vTint = color;' : ''),
  surface: (h) => (h ? `  vec4 own = ${h.map ? 'texture(uData, vec2(dot(uMapU, vec3(vUv, 1.0)), dot(uMapV, vec3(vUv, 1.0))))' : 'vec4(1.0)'};
  own.a *= uOpacity;
  if (own.a < uCut) discard;
${h.tint ? '  own.rgb *= vTint;\n' : ''}` : ''),
  // (Some of it is drawn on both its sides.)
  facing: (h) => (h ? '\n  if (dot(N, vView) > 0.0) N = -N;' : ''),
});
export const HELD_WGSL = Object.freeze({
  varying: (h) => (h?.tint ? ', @location(3) vTint: vec3f' : ''),
  input: (h) => (h?.tint ? ', @location(3) color: vec3f' : ''),
  vertex: (h) => (h?.tint ? '\n  out.vTint = color;' : ''),
  surface: (h) => (h ? `  var own = ${h.map ? 'textureSample(dataTex, dataSamp, vec2f(dot(m.uMapU, vec3f(in.vUv, 1.0)), dot(m.uMapV, vec3f(in.vUv, 1.0))))' : 'vec4f(1.0)'};
  own.a *= m.uOpacity;
  if (own.a < m.uCut) { discard; }
${h.tint ? '  own = vec4f(own.rgb * in.vTint, own.a);\n' : ''}` : ''),
  facing: (h) => (h ? '\n  if (dot(N, in.vView) > 0.0) { N = -N; }' : ''),
});

/** The color to draw `material` in, put in `color`: a metal's is what it mirrors, so in one flat tone it is a good deal darker. */
export function flatColor(color, material) {
  if (material.color) color.copy(material.color);
  return material.metalness > 0.6 && !material.map && !material.vertexColors ? color.multiplyScalar(0.55) : color;
}

// ---------------------------------------------------------------- in cel

const SHADE = [0.55, 0.5, 0.62];
/** The cel materials of what is held: `sketch(material)` is `material` in two flat tones, kept as that is changed. */
export function celMaterials(GFX, line) {
  const others = new WeakMap();
  return {
    sketch(material) {
      let m = others.get(material);
      if (!m) {
        // (What glows, or is flat already, is as it should be.)
        if ((!material.isMeshStandardMaterial && !material.userData?.drawnColor) || material.toon) return material;
        m = new GFX.MeshStandardMaterial({ name: `shonen cel for ${material.name || material.type}`, roughness: 1, metalness: 0 });
        Object.assign(m, { toon: true, toonThreshold: 0.08, toonSoft: 0.025 });
        m.toonShade.setRGB(...SHADE);
        others.set(material, m);
      }
      flatColor(m.color, material);
      if (material.emissive) m.emissive.copy(material.emissive);
      // Metal catches a rim of light.
      m.toonRim.setRGB(...(material.metalness > 0.6 ? [0.09, 0.09, 0.1] : [0, 0, 0]));
      if (Boolean(m.map) !== Boolean(material.map)) m.needsUpdate = true;
      const { map, side, transparent, opacity, alphaTest, depthWrite, depthTest, vertexColors, emissiveIntensity = 1, emissiveMap = null } = material;
      Object.assign(m, { map, side, transparent, opacity, alphaTest, depthWrite, depthTest, vertexColors, emissiveIntensity, emissiveMap });
      return m;
    },
    heldLine: () => line,
  };
}

// ---------------------------------------------------------------- the line round it

/** The line as wide as it gets (meters), as a share of how thick what it is round is, and too thin to draw. */
const WIDE = 0.0013, SHARE = 0.3, LEAST = 0.00035;
const shells = new WeakMap();

// Which points of a geometry lie at one place (`at`, of `n` places), worked out once: a figure posed or a strap moved keeps them together.
const welds = new WeakMap();
function weldOf(geometry, P) {
  const was = welds.get(geometry);
  if (was && was.at.length === P.length / 3) return was;
  const sums = new Map(), at = new Uint32Array(P.length / 3), key = (v) => Math.round(v * 1e5) + 0x80000;
  let n = 0;
  for (let v = 0; v < at.length; v++) {
    // (Three numbers of twenty bits do not go into one: the first two do, and the third is looked up under it.)
    const a = key(P[v * 3]) * 0x100000 + key(P[v * 3 + 1]), b = key(P[v * 3 + 2]);
    let row = sums.get(a);
    if (!row) sums.set(a, (row = new Map()));
    if (!row.has(b)) row.set(b, n++);
    at[v] = row.get(b);
  }
  const weld = { at, n };
  welds.set(geometry, weld);
  return weld;
}
/** Which way is out at each point of `geometry`, the same for all the points at one place (an edge's have a normal for each side). */
function outOf(geometry) {
  const { attributes: { position: { array: P }, normal: { array: N } } } = geometry, out = new Float32Array(N.length);
  const { at, n } = weldOf(geometry, P);
  const sum = new Float32Array(n * 3);
  for (let v = 0; v < at.length; v++) for (let i = 0; i < 3; i++) sum[at[v] * 3 + i] += N[v * 3 + i];
  for (let v = 0; v < at.length; v++) {
    const o = at[v] * 3, l = Math.hypot(sum[o], sum[o + 1], sum[o + 2]);
    for (let i = 0; i < 3; i++) out[v * 3 + i] = l > 1e-3 ? sum[o + i] / l : N[v * 3 + i];
  }
  return out;
}
/** How thick the parts of `geometry` are, about: twice what it holds, to its surface. (A string's is its radius.) */
function thickness({ index, attributes: { position: { array: P } } }) {
  let volume = 0, area = 0;
  const I = index.array;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    area += Math.hypot(x, y, z) / 2;
    volume += (P[a] * x + P[a + 1] * y + P[a + 2] * z) / 6;
  }
  return area ? (2 * Math.abs(volume)) / area : 0;
}
/** The shell its line is drawn on, or null for something too fine for one: { geometry, lay(ink) }, made once for each geometry. */
function shellOf(GFX, geometry) {
  if (shells.has(geometry)) return shells.get(geometry);
  const { index, attributes: { position, normal } } = geometry;
  let shell = null;
  const width = index && position && normal ? Math.min(WIDE, thickness(geometry) * SHARE) : 0;
  if (width >= LEAST) {
    const g = new GFX.BufferGeometry(), points = new GFX.BufferAttribute(new Float32Array(position.array.length), 3);
    g.setAttribute('position', points);
    const ways = new GFX.BufferAttribute(new Float32Array(position.array.length), 3);
    g.setAttribute('normal', ways);
    g.setIndex(index);
    let out = null, laid = null, version = -1;
    shell = {
      geometry: g,
      lay(ink) {
        if (laid === ink && version === position.version) return;
        // (One that is moved about, as a strap is, is worked out as it moves.)
        if (!out || version !== position.version) out = outOf(geometry);
        laid = ink; version = position.version;
        for (let i = 0; i < points.array.length; i++) points.array[i] = position.array[i] + out[i] * width * ink;
        points.needsUpdate = true;
        ways.array.set(out);
        ways.needsUpdate = true;
        if (geometry.boundingSphere) g.boundingSphere = geometry.boundingSphere;
      },
    };
    geometry.addEventListener('dispose', () => { g.dispose(); shells.delete(geometry); });
  }
  shells.set(geometry, shell);
  return shell;
}

/**
 * Keeps what he has with him drawn as he is. `draw(objects, look, ink)` is called every time he is posed, as an instrument is
 * rebuilt or refinished under him: `objects` is all that is to be drawn so, `look` the drawing's materials ({ sketch, heldLine }),
 * and `ink` how thick its lines are, of their own (0 for none); a mesh's `userData.ink` is how many times that its own are (more on something big). Whatever was drawn before and is not among them is put back as it was.
 */
export function createDresser(GFX) {
  const dressed = new Map();
  let lap = 0;
  function strip(mesh, { own, shown, line }) {
    if (mesh.material === shown) mesh.material = own;
    line?.parent?.remove(line);
    dressed.delete(mesh);
  }
  function dress(mesh, look, ink) {
    let d = dressed.get(mesh);
    if (!d) dressed.set(mesh, (d = { own: mesh.material, shown: null, line: null }));
    // (Given another material of its own while it was drawn.)
    if (d.shown && mesh.material !== d.shown) d.own = mesh.material;
    d.lap = lap;
    const { own } = d, drawn = (m) => (m.isShaderMaterial ? m : look.sketch(m));
    const next = Array.isArray(own) ? own.map(drawn) : drawn(own);
    if (!Array.isArray(own) || !Array.isArray(d.shown) || next.some((m, i) => m !== d.shown[i])) d.shown = next;
    mesh.material = d.shown;
    // Nothing is drawn round what is glass, printed or woven.
    const one = Array.isArray(own) ? own[0] : own, lined = ink > 0 && !one.transparent && !one.isShaderMaterial && !mesh.userData.fine;
    // A colored drawing has its own ink, as does a prop already outlined by its holder.
    const ownLine = one.userData?.drawnColor || mesh.children.some((o) => o !== d.line && o.userData.inkLine && o.visible);
    const shell = lined && !ownLine ? shellOf(GFX, mesh.geometry) : null;
    if (!shell) { if (d.line) d.line.visible = false; return; }
    if (!d.line) {
      d.line = new GFX.Mesh(shell.geometry, look.heldLine(one));
      d.line.name = `${mesh.name} ink`;
      d.line.castShadow = d.line.receiveShadow = false;
      d.line.frustumCulled = mesh.frustumCulled;
      // (Not printed: printable/gather.js.)
      d.line.userData.inkLine = true;
      mesh.add(d.line);
    }
    // (Taken off with the drawing's materials while they were lifted: put back.)
    if (d.line.parent !== mesh) mesh.add(d.line);
    shell.lay(ink);
    d.line.geometry = shell.geometry;
    d.line.material = look.heldLine(one);
    d.line.visible = true;
  }
  return {
    /**
     * Gives back, until the next `draw`, each mesh its own material, and takes its line off: so that what changes a model
     * by its meshes' materials (a recolor, a new map) between frames changes its own, which the drawing follows when it is
     * drawn again.
     */
    lift() {
      for (const [mesh, d] of dressed) {
        if (mesh.material === d.shown) mesh.material = d.own;
        d.line?.parent?.remove(d.line);
      }
    },
    draw(objects, look, ink) {
      lap++;
      const found = [];
      for (const { object, lines } of objects) object.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) found.push([o, lines ? ink * (o.userData.ink ?? 1) : 0]); });
      const inks = new Set([...dressed.values()].map((d) => d.line));
      for (const [mesh, thick] of found) if (!inks.has(mesh)) dress(mesh, look, thick);
      for (const [mesh, d] of dressed) if (d.lap !== lap) strip(mesh, d);
    },
  };
}
