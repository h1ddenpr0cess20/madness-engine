import { skinDual } from '../../models/rig.js';
import { buildMouth } from '../human/head.js';
import { assemble } from '../human/kit.js';
import { FACE } from '../human/skeleton.js';

/**
 * What is inside a hero's mouth, and an athlete's: the human's teeth, gums and tongue (human/head.js), moved to where
 * the hero's lips are and made to the width of them. The heroes were sculpted with their mouths shut, on a lining and
 * nothing else.
 */
const COLORS = { teeth: [0.86, 0.79, 0.67], gums: [0.6, 0.2, 0.18], tongue: [0.4, 0.13, 0.13] };

/** Of the points about a mouth, which are nearer over the skin to the chin than to under the nose. */
function sides({ position: P, normal: N, index }, lip, wide) {
  const near = (v) => Math.hypot(P[3 * v] - lip[0], P[3 * v + 1] - lip[1], P[3 * v + 2] - lip[2]) < 1.9 * wide;
  // One place, one point: the skin is cut along its texture's seams.
  const at = new Map(), of = new Map(), places = [], out = [], next = [];
  const place = (v) => {
    if (of.has(v)) return of.get(v);
    const key = [0, 1, 2].map((c) => Math.round(P[3 * v + c] * 2e4)).join();
    if (!at.has(key)) { at.set(key, places.length); places.push([P[3 * v], P[3 * v + 1], P[3 * v + 2]]); out.push(N[3 * v + 2] > 0.2); next.push(new Set()); }
    of.set(v, at.get(key));
    return at.get(key);
  };
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = index[t + k], b = index[t + (k + 1) % 3];
    if (!near(a) || !near(b)) continue;
    const i = place(a), j = place(b);
    next[i].add(j); next[j].add(i);
  }
  const from = (sign) => {
    const far = new Float64Array(places.length).fill(Infinity), ring = [];
    places.forEach(([x, y, z], i) => { const up = sign * (y - lip[1]) / wide; if (Math.abs(x - lip[0]) < 0.6 * wide && up > 0.42 && up < 0.75 && out[i] && z > lip[2] - 0.6 * wide) { far[i] = 0; ring.push(i); } });
    // Out from there, each a little further than the last, until none is reached any sooner.
    for (let n = 0; n < ring.length; n++) {
      const i = ring[n];
      for (const j of next[i]) { const d = far[i] + Math.hypot(...places[i].map((c, k) => c - places[j][k])); if (d < far[j] - 1e-9) { far[j] = d; ring.push(j); } }
    }
    return far;
  };
  const chin = from(-1), nose = from(1);
  return (v) => { const i = of.get(v); return i !== undefined && chin[i] < nose[i]; };
}

/**
 * The lips of the skin `rest` let go of one another. As they were bound, each went some of the way with the other, and the
 * lower with the skull, so that a mouth opened like dough: between the corners the lower lip is the jaw's now and the
 * upper the head's, and at the corners they are as they were, one skin. Which lip a point is of is asked of the skin, and
 * not of how it was bound: whether it is a shorter way over it to the chin or to under the nose. Returns how near each point
 * is to where they meet, 0 to 1.
 */
export function partLips(rest, bones) {
  const isLower = letGo(rest, bones);
  return isLower && meet(rest, bones, isLower);
}
function letGo({ position, normal, index, skinIndex, skinWeight }, { names, pivots }) {
  const bone = (n) => names.indexOf(n), [head, jaw, upper, lower] = ['head', 'jaw', 'lipUpper', 'lipLower'].map(bone), lip = pivots[upper], corner = pivots[bone('lipCornerL')];
  if (!lip || !corner) return null;
  const wide = corner[0] - lip[0], smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const isLower = sides({ position, normal, index }, lip, wide);
  for (let v = 0; v < position.length / 3; v++) {
    const x = Math.abs(position[3 * v] - lip[0]), y = position[3 * v + 1] - lip[1], z = position[3 * v + 2] - lip[2];
    const much = (1 - smooth(0.5 * wide, 0.98 * wide, x)) * (1 - smooth(0.75 * wide, 1.3 * wide, Math.hypot(y, z)));
    if (much <= 0) continue;
    const at = (b) => { for (let k = 0; k < 4; k++) if (skinIndex[4 * v + k] === b && skinWeight[4 * v + k] > 0) return 4 * v + k; return -1; };
    const below = isLower(v);
    for (const [from, to] of below ? [[upper, lower], [head, jaw]] : [[lower, upper], [jaw, head]]) {
      const i = at(from);
      if (i < 0) continue;
      const j = at(to), part = skinWeight[i] * much;
      // (With none of the other yet, its place is taken once all of it goes.)
      if (j >= 0) { skinWeight[j] += part; skinWeight[i] -= part; } else if (much > 0.5) skinIndex[i] = to;
    }
  }
  return isLower;
}

/** How far every clip of theirs moves the bone of each lip toward the other (m): their mouths are shut so, not as they were sculpted. */
const SHUT = { lipUpper: -0.00109, lipLower: 0.00119 };
/**
 * Lips that meet. They were sculpted a millimeter apart, and what brings them together hardly moves them near the corners, so there was a
 * gap there, with the lining of the mouth showing in it. Each is drawn the rest of the way to the other, by how far apart the two are in every column across the mouth.
 */
function meet({ position: P, skinIndex, skinWeight }, { names, pivots }, isLower) {
  const lip = pivots[names.indexOf('lipUpper')], wide = pivots[names.indexOf('lipCornerL')][0] - lip[0], pulls = Object.entries(SHUT).map(([n, y]) => [names.indexOf(n), y]);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const STEP = 0.0005, N = Math.ceil(1.35 * wide / STEP), near = [];
  for (let v = 0; v < P.length / 3; v++) {
    const x = P[3 * v] - lip[0], y = P[3 * v + 1] - lip[1], z = P[3 * v + 2] - lip[2];
    if (Math.abs(x) > 1.35 * wide || Math.abs(y) > 0.55 * wide || z < -wide) continue;
    let shut = y;
    for (const [bone, by] of pulls) for (let k = 0; k < 4; k++) if (skinIndex[4 * v + k] === bone) shut += by * skinWeight[4 * v + k];
    near.push({ v, x, y: shut, z, below: isLower(v) });
  }
  // The edge of each lip, column by column: [the upper one's lowest, the lower one's highest].
  const edges = Array.from({ length: 2 * N + 1 }, (_, i) => {
    const x = (i - N) * STEP;
    let up = Infinity, low = -Infinity;
    const here = near.filter((p) => Math.abs(p.x - x) < 0.0014), front = [false, true].map((below) => here.reduce((z, p) => (p.below === below && Math.abs(p.y) < 0.16 * wide ? Math.max(z, p.z) : z), -Infinity));
    // (Not the lining, which goes on up and down behind them.)
    for (const p of here) if (p.z > front[+p.below] - 0.17 * wide) { if (p.below) low = Math.max(low, p.y); else up = Math.min(up, p.y); }
    return Number.isFinite(up) && Number.isFinite(low) ? [up, low] : null;
  });
  const known = (i) => { for (let d = 0; d <= 2 * N; d++) { const e = edges[i - d] ?? edges[i + d]; if (e) return e; } return [0, 0]; };
  const even = Array.from({ length: 2 * N + 1 }, (_, i) => { const sum = [0, 0]; let all = 0; for (let d = -6; d <= 6; d++) if (i + d >= 0 && i + d <= 2 * N) { const w = Math.exp(-((d / 3) ** 2)), e = known(i + d); sum[0] += w * e[0]; sum[1] += w * e[1]; all += w; } return sum.map((s) => s / all); });
  const seam = new Float32Array(P.length / 3);
  for (const { v, x, y, below } of near) {
    const at = Math.min(2 * N - 1e-6, Math.max(0, x / STEP + N)), i = Math.floor(at), t = at - i, [up, low] = [0, 1].map((k) => even[i][k] * (1 - t) + even[i + 1][k] * t);
    // (A hair past meeting, and more where they turn inward to the corners, so that no light is between them.)
    const past = (0.0005 + 0.0009 * smooth(0.6 * wide, 0.92 * wide, Math.abs(x))) * (1 - smooth(1.06 * wide, 1.2 * wide, Math.abs(x)));
    const apart = Math.max(0, up - low + past) * (1 - smooth(1.14 * wide, 1.3 * wide, Math.abs(x)));
    const off = Math.abs(y - (below ? low : up));
    P[3 * v + 1] += (below ? 1 : -1) * 0.5 * apart * (1 - smooth(0, 0.26 * wide, off));
    seam[v] = (1 - smooth(0.05 * wide, 0.15 * wide, off)) * (1 - smooth(1.02 * wide, 1.14 * wide, Math.abs(x)));
  }
  return seam;
}

/** The mouth of a head with these bones ({ names, pivots }), at rest: { position, normal, color, skinIndex, skinWeight, index }, and `parts`, whose faces are whose. */
export function mouthOf({ names, pivots }, detail = 0.5) {
  const lip = pivots[names.indexOf('lipUpper')], corner = pivots[names.indexOf('lipCornerL')];
  if (!lip || !corner) return null;
  const parts = buildMouth(detail), data = assemble(parts, names, ['teeth', 'gums', 'tongue']), size = (corner[0] - lip[0]) / FACE.lipCorner[0], { position, color } = data;
  for (let v = 0; v < data.count; v++) for (let c = 0; c < 3; c++) position[3 * v + c] = lip[c] + (position[3 * v + c] - FACE.mouth[c]) * size;
  let base = 0;
  for (const part of parts) {
    const tint = COLORS[part.material];
    for (let v = base; v < base + part.count; v++) for (let c = 0; c < 3; c++) color[3 * v + c] *= tint[c];
    base += part.count;
  }
  // It is dark in there: the farther back from the front teeth, the less light has got in.
  let front = -Infinity;
  for (let v = 0; v < data.count; v++) front = Math.max(front, position[3 * v + 2]);
  for (let v = 0; v < data.count; v++) { const k = Math.max(0, 1 - Math.max(0, front - position[3 * v + 2] - 0.004 * size) / (0.026 * size)), lit = 0.05 + 0.95 * k * k; for (let c = 0; c < 3; c++) color[3 * v + c] *= lit; }
  return { position, normal: data.normal, color, skinIndex: data.skinIndex, skinWeight: data.skinWeight, index: data.index, parts: { teeth: data.triangles[0], gums: data.triangles[1], tongue: data.triangles[2] } };
}

/** It, on a hero: not drawn, nor moved, while his mouth is shut over it. */
export function createMouth(GFX, { skeleton, body }) {
  let made = null;
  const open = () => skeleton.bone('jaw').rot[0] > 0.012 || skeleton.bone('lipUpper').move[1] > 0.0006 || skeleton.bone('lipLower').move[1] < -0.0006 || skeleton.bone('tongue').move[2] > 0.004;
  function make() {
    const rest = mouthOf(skeleton);
    if (!rest) return null;
    const geometry = new GFX.BufferGeometry(), position = new GFX.BufferAttribute(rest.position.slice(), 3), normal = new GFX.BufferAttribute(rest.normal.slice(), 3);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('color', new GFX.BufferAttribute(rest.color, 3));
    geometry.setIndex(new GFX.BufferAttribute(rest.index, 1));
    geometry.boundingSphere = new GFX.Sphere(new GFX.Vector3(0, 1, 0), 3);
    const mesh = new GFX.Mesh(geometry, new GFX.MeshPhysicalMaterial({ name: 'mouth', vertexColors: true, side: GFX.DoubleSide, roughness: 0.42, specularIntensity: 0.3 }));
    mesh.name = 'mouth';
    mesh.receiveShadow = true;
    body.add(mesh);
    return { rest, mesh, position, normal };
  }
  return {
    deform() {
      const shown = open();
      if (shown) made ??= make();
      if (!made) return;
      made.mesh.visible = shown;
      if (!shown) return;
      skinDual(made.rest, skeleton, made.position.array, made.normal.array);
      made.position.needsUpdate = made.normal.needsUpdate = true;
    },
    dispose() { if (!made) return; body.remove(made.mesh); made.mesh.geometry.dispose(); made.mesh.material.dispose(); },
  };
}
