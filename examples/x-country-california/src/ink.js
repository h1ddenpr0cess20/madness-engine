/**
 * The pen everything in the world is drawn with, to go with the ink man: white paper, black ink, no shading but strokes.
 * A kit gathers boxes, round things, strokes and lettering, and `build()` makes them a few big meshes.
 *
 *     const k = createKit(GFX);
 *     k.box([0, 0, 0], [1.6, 0.7, 0.8], { hatch: 'x' });        // the middle of its foot, and its size
 *     k.stroke([[0, 0, 0], [1, 0, 0]]);
 *     k.text('HONK', [0, 2, 0], { height: 0.4 });
 *     scene.add(k.build());
 */

import { random } from './random.js';

/** The pen: its usual line (a stroke's radius, in meters), and how much a hand shakes. */
const LINE = 0.0085, SHAKE = 0.007;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const GLSL = {
  vertex: `varying float vFar;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vFar = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`,
  fragment: `uniform vec3 uColor; uniform vec3 uPaper; uniform vec3 uHaze;
varying float vFar;
void main() {
  float lost = smoothstep(uHaze.x, uHaze.y, vFar) * uHaze.z;
  vec3 c = mix(uColor, uPaper, lost);
  gl_FragColor = vec4(OUTPUT_SRGB ? mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)) : c, 1.0);
}`,
};
const WGSL = `struct Varyings { @builtin(position) position: vec4f, @location(0) vFar: f32 };
@vertex fn vs(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f) -> Varyings {
  var out: Varyings;
  let mv = object.modelViewMatrix * vec4f(position, 1.0);
  out.vFar = length(mv.xyz);
  out.position = object.projectionMatrix * mv;
  return out;
}
@fragment fn fs(in: Varyings) -> @location(0) vec4f {
  let m = material;
  let lost = smoothstep(m.uHaze.x, m.uHaze.y, in.vFar) * m.uHaze.z;
  let c = mix(m.uColor, m.uPaper, lost);
  return vec4f(select(c, mix(c * 12.92, 1.055 * pow(max(c, vec3f(1e-5)), vec3f(1.0 / 2.4)) - 0.055, step(vec3f(0.0031308), c)), OUTPUT_SRGB), 1.0);
}`;

let shared = null, haze = null;
/**
 * The materials the whole world shares: flat, as a drawing is, and gone into the paper with distance (`see`). What is `far` is a
 * backdrop, and never fades.
 */
export function pens(GFX) {
  if (shared) return shared;
  haze = { value: new GFX.Vector3(300, 600, 1) };
  const flat = (name, color, side, hazy = haze) => new GFX.ShaderMaterial({ name, side, uniforms: { uColor: { value: new GFX.Color(color) }, uPaper: { value: new GFX.Color('#ffffff') }, uHaze: hazy }, glsl: GLSL, wgsl: WGSL });
  const clear = { value: new GFX.Vector3(1, 2, 0) };
  shared = {
    paper: flat('paper', '#ffffff', GFX.DoubleSide), ink: flat('ink', '#000000', GFX.DoubleSide), line: flat('line', '#000000', GFX.BackSide),
    far: { paper: flat('far paper', '#ffffff', GFX.DoubleSide, clear), ink: flat('far ink', '#000000', GFX.DoubleSide, clear), line: flat('far line', '#000000', GFX.BackSide, clear) },
  };
  return shared;
}
/** How far can be seen: ink starts going into the paper at `from` meters, and is gone at `to`. */
export function see(GFX, from, to) { pens(GFX); haze.value.set(from, to, 1); }
/** How much of a thing `d` meters off is left to see. */
export function seen(d) { if (!haze) return 1; const t = Math.min(1, Math.max(0, (d - haze.value.x) / (haze.value.y - haze.value.x))); return 1 - t * t * (3 - 2 * t); }

/** A canvas with `text` lettered on it, as wide as it needs to be: { canvas, aspect }. */
export function lettering(text, { ink = '#000', paper = null, border = false, align = 'center', px = 96, pad = 0.3 } = {}) {
  const lines = String(text).split('\n'), canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  const font = `${px}px "Patrick Hand", "Comic Sans MS", cursive`;
  g.font = font;
  const wide = Math.max(...lines.map((l) => g.measureText(l).width)), room = px * pad;
  canvas.width = Math.ceil(wide + room * 2);
  canvas.height = Math.ceil(lines.length * px * 1.05 + room * 1.2);
  if (paper) { g.fillStyle = paper; g.fillRect(0, 0, canvas.width, canvas.height); }
  if (border) { g.strokeStyle = ink; g.lineWidth = px * 0.07; g.strokeRect(g.lineWidth, g.lineWidth, canvas.width - 2 * g.lineWidth, canvas.height - 2 * g.lineWidth); }
  g.font = font;
  g.fillStyle = ink;
  g.textBaseline = 'middle';
  g.textAlign = align;
  const x = align === 'center' ? canvas.width / 2 : room;
  lines.forEach((l, i) => g.fillText(l, x, room * 0.6 + px * (0.55 + i * 1.05)));
  return { canvas, aspect: canvas.width / canvas.height };
}

/** `text` lettered on a card `height` meters high (a mesh facing +z, its middle at its origin). */
export function sign(GFX, text, { height = 0.4, wide = null, ...how } = {}) {
  const { canvas, aspect } = lettering(text, how), map = new GFX.CanvasTexture(canvas);
  map.colorSpace = GFX.SRGBColorSpace;
  map.anisotropy = 4;
  const h = wide ? wide / aspect : height;
  const material = new GFX.MeshBasicMaterial({ map, transparent: !how.paper, side: how.paper ? GFX.DoubleSide : GFX.FrontSide });
  material.toneMapped = false;
  const mesh = new GFX.Mesh(new GFX.PlaneGeometry(h * aspect, h), material);
  mesh.name = `sign: ${text}`;
  mesh.userData = { sign: true, wide: h * aspect, high: h };
  return mesh;
}

export function createKit(GFX, { seed = 7, line = LINE } = {}) {
  const rand = random(seed), out = { paper: [], ink: [], line: [] }, extras = [], solids = [];
  // Where things are put: moved, and turned about the vertical.
  let at = { x: 0, y: 0, z: 0, c: 1, s: 0, yaw: 0 };
  const place = ([x, y, z]) => [at.x + x * at.c + z * at.s, at.y + y, at.z - x * at.s + z * at.c];
  const tri = (into, a, b, c) => { out[into].push(...a, ...b, ...c); };
  const quad = (into, a, b, c, d) => { tri(into, a, b, c); tri(into, a, c, d); };

  /** A stroke through world points, wobbling and thinning toward its ends as a pen's does: a thin three-sided rod. */
  function inkLine(points, { w = line, shake = SHAKE, taper = 0.35 } = {}) {
    const rail = [];
    for (let i = 0; i < points.length - 1; i++) {
      const l = Math.hypot(...sub(points[i + 1], points[i])), n = Math.max(1, Math.min(14, Math.round(l / 0.3)));
      for (let j = i ? 1 : 0; j <= n; j++) {
        const inner = j > 0 && j < n, p = lerp(points[i], points[i + 1], j / n), k = Math.min(shake, l * 0.012);
        rail.push(inner ? p.map((v) => v + (rand() - 0.5) * 2 * k) : p);
      }
    }
    const rings = rail.map((p, i) => {
      const d = unit(sub(rail[Math.min(rail.length - 1, i + 1)], rail[Math.max(0, i - 1)]));
      const u = unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(d, u);
      const end = Math.min(1, taper + Math.min(i, rail.length - 1 - i) * 0.5), r = w * end * (0.8 + 0.45 * rand());
      return [0, 1, 2].map((q) => { const a = (q / 3) * Math.PI * 2; return p.map((x, k) => x + r * (Math.cos(a) * u[k] + Math.sin(a) * v[k])); });
    });
    for (let i = 0; i < rings.length - 1; i++) for (let q = 0; q < 3; q++) quad('ink', rings[i][q], rings[i][(q + 1) % 3], rings[i + 1][(q + 1) % 3], rings[i + 1][q]);
  }

  const kit = {
    GFX, rand, solids,
    /** Draws what `draw` does moved to `where` and turned by `yaw`. */
    in(where, yaw, draw) {
      const was = at, [x, y, z] = place(where), turned = was.yaw + yaw;
      at = { x, y, z, yaw: turned, c: Math.cos(turned), s: Math.sin(turned) };
      draw(kit);
      at = was;
      return kit;
    },
    stroke(points, how) { inkLine(points.map(place), how); return kit; },
    /** A flat shape, its corners in order: paper, or filled with ink. */
    shape(points, { fill = 'paper', edge = true, w } = {}) {
      const P = points.map(place);
      for (let i = 1; i < P.length - 1; i++) tri(fill, P[0], P[i], P[i + 1]);
      if (edge) P.forEach((p, i) => inkLine([p, P[(i + 1) % P.length]], { w }));
      return kit;
    },
    /**
     * A box: `foot` the middle of its underside, `size` [across, up, deep]. `hatch` names the faces ('x', '-x', 'z', '-z') shaded with
     * strokes, `solid` keeps people out of it, `fill: 'ink'` blacks it in (with its edges scratched out of the black).
     */
    box([x, y, z], [w, h, d], { fill = 'paper', hatch = '', gap = 0.09, solid = false, w: pen = line, edges = true } = {}) {
      const X = [x - w / 2, x + w / 2], Y = [y, y + h], Z = [z - d / 2, z + d / 2], c = (i, j, k) => place([X[i], Y[j], Z[k]]);
      quad(fill, c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1));
      quad(fill, c(1, 0, 0), c(0, 0, 0), c(0, 1, 0), c(1, 1, 0));
      quad(fill, c(1, 0, 1), c(1, 0, 0), c(1, 1, 0), c(1, 1, 1));
      quad(fill, c(0, 0, 0), c(0, 0, 1), c(0, 1, 1), c(0, 1, 0));
      quad(fill, c(0, 1, 1), c(1, 1, 1), c(1, 1, 0), c(0, 1, 0));
      quad(fill, c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1));
      if (edges && fill !== 'ink') {
        for (const j of [0, 1]) for (const k of [0, 1]) inkLine([c(0, j, k), c(1, j, k)], { w: pen });
        for (const i of [0, 1]) for (const k of [0, 1]) inkLine([c(i, 0, k), c(i, 1, k)], { w: pen });
        for (const i of [0, 1]) for (const j of [0, 1]) inkLine([c(i, j, 0), c(i, j, 1)], { w: pen });
      }
      for (const face of hatch.split(' ').filter(Boolean)) {
        const away = face.startsWith('-') ? 0 : 1, sideways = face.endsWith('x');
        const long = sideways ? d : w, on = (u, v) => (sideways ? place([X[away] + (away ? 0.003 : -0.003), y + v, z - d / 2 + u]) : place([x - w / 2 + u, y + v, Z[away] + (away ? 0.003 : -0.003)]));
        // Slanting strokes, clipped to the face, a few left short.
        for (let t = gap; t < long + h; t += gap * (0.8 + 0.4 * rand())) {
          const a = [Math.max(0, t - h), Math.min(h, t)], b = [Math.min(long, t), Math.max(0, t - long)], short = 1 - 0.25 * rand();
          inkLine([on(...a), on(a[0] + (b[0] - a[0]) * short, a[1] + (b[1] - a[1]) * short)], { w: pen * 0.62 });
        }
      }
      if (solid) kit.solid([x, z], [w, d]);
      return kit;
    },
    /** Keeps people out of a block of the floor. */
    solid([x, z], [w, d]) {
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => place([x + (i * w) / 2, 0, z + (j * d) / 2]));
      solids.push({ x0: Math.min(...c.map((p) => p[0])), x1: Math.max(...c.map((p) => p[0])), z0: Math.min(...c.map((p) => p[2])), z1: Math.max(...c.map((p) => p[2])) });
      return kit;
    },
    /** Anything round: a geometry put at `where`, with a line round it however it is seen from. */
    round(geometry, where, { fill = 'paper', w = line * 1.1, tilt = [0, 0, 0], scale = [1, 1, 1] } = {}) {
      const { position, normal } = geometry.attributes, index = geometry.index?.array ?? Uint32Array.from({ length: position.count }, (_, i) => i);
      const e = new GFX.Euler(...tilt), v = new GFX.Vector3(), P = [], sums = new Map(), keys = [];
      for (let i = 0; i < position.count; i++) {
        v.set(position.getX(i) * scale[0], position.getY(i) * scale[1], position.getZ(i) * scale[2]).applyEuler(e);
        P.push([v.x + where[0], v.y + where[1], v.z + where[2]]);
        // (Its corners' normals run together, so that the line round it has no gaps.)
        const key = P[i].map((q) => Math.round(q * 2e3)).join();
        v.set(normal.getX(i) / scale[0], normal.getY(i) / scale[1], normal.getZ(i) / scale[2]).applyEuler(e).normalize();
        const s = sums.get(key) ?? [0, 0, 0];
        s[0] += v.x; s[1] += v.y; s[2] += v.z;
        sums.set(key, s);
        keys.push(key);
      }
      const shell = P.map((p, i) => { const n = unit(sums.get(keys[i])); return place(p.map((q, a) => q + n[a] * w * 1.6)); });
      const placed = P.map(place);
      for (let i = 0; i < index.length; i += 3) {
        tri(fill, placed[index[i]], placed[index[i + 1]], placed[index[i + 2]]);
        if (fill !== 'ink') tri('line', shell[index[i]], shell[index[i + 1]], shell[index[i + 2]]);
      }
      geometry.dispose();
      return kit;
    },
    /** An upright cylinder (`r2` its top, if it narrows), its foot at `where`, its rims drawn. */
    can(where, r, h, { r2 = r, ...how } = {}) {
      kit.round(new GFX.CylinderGeometry(r2, r, h, 20), [where[0], where[1] + h / 2, where[2]], how);
      if (how.fill !== 'ink' && r2 > 0.02) kit.ring([where[0], where[1] + h, where[2]], r2, { w: (how.w ?? line) * 0.8 });
      return kit;
    },
    ball(where, r, how) { return kit.round(new GFX.SphereGeometry(r, 18, 12), where, how); },
    ring([x, y, z], r, how = {}) {
      const n = how.n ?? 16;
      return kit.stroke(Array.from({ length: n + 1 }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y, z + Math.sin((i / n) * Math.PI * 2) * r]), { shake: 0.003, taper: 0.9, ...how });
    },
    /** A ring stood up, facing +z (a loudspeaker's). */
    ring3([x, y, z], r, { fill = 'paper' } = {}) {
      const P = Array.from({ length: 16 }, (_, i) => [x + Math.cos((i / 16) * Math.PI * 2) * r, y + Math.sin((i / 16) * Math.PI * 2) * r, z]);
      return kit.shape(P, { fill });
    },
    /** Lettering facing the kit's +z (turned by `yaw`). `paper` puts it on a card. */
    text(words, where, { yaw = 0, tilt = 0, ...how } = {}) {
      const mesh = sign(GFX, words, how);
      mesh.position.set(...place(where));
      mesh.rotation.set(tilt, at.yaw + yaw, 0, 'YXZ');
      extras.push(mesh);
      return kit;
    },
    /** A white line, for scratching out of the black. */
    rib(points, w) { const at = points.map(place); for (let i = 0; i < at.length - 1; i++) { const [a, b] = [at[i], at[i + 1]]; quad('paper', [a[0], a[1] - w, a[2]], [b[0], b[1] - w, b[2]], [b[0], b[1] + w, b[2]], [a[0], a[1] + w, a[2]]); } return kit; },
    /** One triangle or four-cornered patch, its corners as they are, with no line round it. */
    patch(into, points) { const P = points.map(place); for (let i = 1; i < P.length - 1; i++) tri(into, P[0], P[i], P[i + 1]); return kit; },
    /** Puts another object in what is built. */
    add(object) { extras.push(object); return kit; },
    /** All of it, as a group: one mesh of paper, one of ink, one of lines round things, and its lettering. */
    build(name = 'drawing', { far = false } = {}) {
      const group = new GFX.Group(), mats = far ? pens(GFX).far : pens(GFX);
      group.name = name;
      for (const key of ['paper', 'ink', 'line']) {
        if (!out[key].length) continue;
        const geometry = new GFX.BufferGeometry(), P = new Float32Array(out[key]);
        geometry.setAttribute('position', new GFX.BufferAttribute(P, 3));
        geometry.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(P.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
        geometry.computeBoundingSphere();
        const mesh = new GFX.Mesh(geometry, mats[key]);
        mesh.name = `${name} ${key}`;
        group.add(mesh);
      }
      for (const o of extras) group.add(o);
      return group;
    },
  };
  return kit;
}

/** Another of what a kit has built, sharing its meshes' shapes. */
export function copy(GFX, group) {
  const g = new GFX.Group();
  g.name = group.name;
  for (const m of group.children) { const c = new GFX.Mesh(m.geometry, m.material); c.userData = m.userData; c.name = m.name; c.position.copy(m.position); c.quaternion.copy(m.quaternion); g.add(c); }
  return g;
}
