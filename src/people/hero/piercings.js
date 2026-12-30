import { faceBefore } from '../shonen/solids.js';
import { pierce, piercingOf, SHONEN_PIERCINGS } from '../shonen/piercings.js';
import { isLash } from './marks.js';

/**
 * Piercings for the heroes, and for everybody on their bodies: the shonen figures' own places and jewelry (shonen/piercings.js), made
 * the size it is on a person, finely enough to be looked at from close by, and fitted to the brow, nose, lips and ears of the sculpt.
 *
 * Each is rigid, as metal is. It holds on to the patch of skin it goes through, so it goes wherever that goes: with a slider, a smile or a word.
 */
export const HERO_PIERCINGS = SHONEN_PIERCINGS;
export { piercingOf };

/** What a piercing is made of: `jewelry` (the metal), `bead`, `stone`, or `ink`, the dark of a hole. */
export const jewelryMaterial = (GFX, name) => new GFX.MeshPhysicalMaterial({
  jewelry: { name: 'Jewelry', metalness: 1, roughness: 0.17 }, bead: { name: 'Jewelry beads', metalness: 0.6, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03 },
  stone: { name: 'Jewelry stones', metalness: 0.35, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.5, flatShading: true }, ink: { name: 'Jewelry hollows', color: 0x120a08, roughness: 1 },
}[name]);

// A real ring is a good deal finer than a drawn one: a millimeter of theirs is this much here.
const SCALE = 0.62;
const EAR = /^(lobe|helix|industrial|tragus|conch)/;
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The frame jewelry is made in: its middle between the eyes, as face.js's headFrame has it. */
function frameAt(eye) {
  const k = SCALE;
  return { k, eye, into: (p) => [p[0] / k, (p[1] - eye[1]) / k, (p[2] - eye[2]) / k + 0.0654], out: (p) => [p[0] * k, p[1] * k + eye[1], (p[2] - 0.0654) * k + eye[2]] };
}

/** Where the middle of a face has its nose and its lips (mm under the eyes), found on the way down it. */
function profile(lay) {
  const z = (y) => lay(0, y / 1000 / SCALE).p[2], best = (from, to, sign) => { let at = from; for (let y = from; y >= to; y -= 0.5) if (z(y) * sign > z(at) * sign) at = y; return at; };
  const tip = best(-20, -55, 1), base = best(tip - 10, tip - 21, -1), upper = best(base - 4, base - 15, 1), line = best(upper - 4, upper - 13, -1), lower = best(line - 2, line - 10, 1), crease = best(lower - 5, lower - 18, -1);
  // (Between the nostrils: where the nose is half way in from its tip to the lip.)
  const half = (z(tip) + z(base)) / 2;
  let under = tip;
  while (under > base && z(under) > half) under -= 0.25;
  return { tip, base, upper, line, lower, crease, under, deep: half };
}

/** An ear of the sculpt, on side `s`, as shonen/piercings.js's `earOf` has one: it is all one with the head, so it is told from it by how far it stands out. */
function earOf({ position: P, index: T }, frame, s) {
  const U = [0.34 * s, 0, -0.94], N = [0.94 * s, 0, 0.34], V = [0, 1, 0], OUT = 0.086, { k, eye } = frame;
  const near = (v) => { const y = P[3 * v + 1] - eye[1]; return P[3 * v] * s > 0.064 && P[3 * v + 2] > 0.026 && P[3 * v + 2] < 0.068 && y > -0.062 && y < 0.012; }, high = (v) => P[3 * v] * N[0] + P[3 * v + 2] * N[2] > OUT && P[3 * v + 2] < 0.065;
  const box = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]], tris = [];
  for (let i = 0; i < T.length; i += 3) {
    const t = [T[i], T[i + 1], T[i + 2]];
    if (!t.every(near)) continue;
    const own = t.every(high), q = t.map((v) => frame.into([P[3 * v], P[3 * v + 1], P[3 * v + 2]]));
    if (own) for (const p of q) p.forEach((c, a) => { box[0][a] = Math.min(box[0][a], c); box[1][a] = Math.max(box[1][a], c); });
    tris.push([q, own]);
  }
  const middle = [0, 1, 2].map((a) => (box[0][a] + box[1][a]) / 2), flat = tris.map(([q, own]) => [q.map((p) => { const d = p.map((c, a) => c - middle[a]); return [dot(d, U), d[1], dot(d, N)]; }), own]);
  const front = (OUT - dot(frame.out(middle), N)) / k, place = ([u, v, d]) => middle.map((c, a) => c + U[a] * u + V[a] * v + N[a] * d);
  const search = (u, v, side) => {
    let best = null;
    for (const [[A, B, C], own] of flat) {
      if (side < 0 && !own) continue;
      const D = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
      if (Math.abs(D) < 1e-14) continue;
      const a = ((B[1] - C[1]) * (u - C[0]) + (C[0] - B[0]) * (v - C[1])) / D, b = ((C[1] - A[1]) * (u - C[0]) + (A[0] - C[0]) * (v - C[1])) / D, c = 1 - a - b;
      if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
      const d = a * A[2] + b * B[2] + c * C[2];
      if (best === null || d * side > best * side) best = d;
    }
    return best;
  };
  const depth = (u, v, side = 1) => { const d = search(u, v, 1); if (side > 0 || d === null) return d; const back = search(u, v, -1); return back !== null && back < d - 0.002 ? back : d - 0.0065; };
  // (Past its edge there is the head, a good way behind it.)
  const edge = (angle) => { const c = Math.cos(angle * Math.PI / 180), e = Math.sin(angle * Math.PI / 180); let r = 0; for (let t = 0.002; t < 0.06; t += 0.0004) { const d = search(c * t, e * t, 1); if (d !== null && d > front) r = t; } return r; };
  let low = [0, 0];
  for (const [q, own] of flat) if (own) for (const [u, v] of q) if (v < low[1]) low = [u, v];
  return { place, depth, edge, tipped: Math.atan2(low[1], low[0]) * 180 / Math.PI, U, N, V, tragus: [-0.0165, -0.0055], conch: [0.0010, -0.0125] };
}

/**
 * `skins`: the faces he can show, each { mesh, rest }, `rest` as it lies with the sliders where they are; `brows`, his brows' points; `at`, his landmarks (shape.js); `body`, what
 * they go in. Nothing is made before something is pierced.
 */
export function createPiercings(GFX, { skins, brows, at, body }) {
  const eye = at.eye, frame = frameAt(eye), still = skins.map(({ rest }) => ({ position: rest.position.slice(), normal: rest.normal.slice() })), hairs = brows.position.slice();
  const made = new Map(), layers = new Map(), looks = {};
  let given = null, worn = [], said = '', version = -1;

  function measure() {
    const on = { ...still[0], index: skins[0].rest.index }, lay = faceBefore(on, frame, [-0.12, -0.2, 0.12, 0.08]), m = profile(lay), ears = new Map(), mm = (x, y) => [x / 1000 / SCALE, y / 1000 / SCALE];
    // (His brow where it is pierced, less the hairs that stray from it.)
    const brow = [];
    for (let i = 0; i < hairs.length; i += 3) if (Math.abs(hairs[i] - 0.0475 * at.s) < 0.002 && !isLash(hairs[i], hairs[i + 1], at)) brow.push((hairs[i + 1] - eye[1]) * 1000);
    brow.sort((a, b) => a - b);
    const [low, high] = [0.2, 0.8].map((t, i) => brow[Math.floor(t * brow.length)] ?? [12, 17][i]);
    return {
      lay, fine: 2, on, ear: (s) => { if (!ears.has(s)) ears.set(s, earOf(on, frame, s)); return ears.get(s); }, lip: mm(0, m.line), septum: { edge: (m.under + 0.4) / 1000 / SCALE, deep: frame.into([0, 0, m.deep * SCALE + eye[2] - 0.0654 * SCALE])[2] },
      at: {
        brow: [mm(48.5 * at.s, low - 2.6), mm(46 * at.s, high + 3)], bridge: [mm(-8.5, 3), mm(8.5, 3)], nostril: [mm(14.2 * at.s, m.under + 8.8), mm(13.4 * at.s, m.under + 1.2)], septum: [mm(0, m.under)],
        medusa: [mm(0, m.base + 0.55 * (m.upper - m.base))], monroe: [mm(15.5 * at.s, m.base + 0.5 * (m.upper - m.base))], labret: [mm(0, m.crease + 3.5), mm(0, m.line - 0.4)],
        lip: [mm(13 * at.s, m.crease + 4.5), mm(13 * at.s, m.line - 0.4)], cheek: [mm(36 * at.s, m.upper)],
      },
    };
  }

  /** The skin round `p` on face `f`, and how it lies there: what goes through it is held by it. */
  function held(f, p, reach) {
    const { position: P, normal: N } = still[f], ids = [], c = [0, 0, 0], n = [0, 0, 0];
    let nearest = 0, far = Infinity;
    for (let v = 0; v < P.length / 3; v++) { const d = Math.hypot(P[3 * v] - p[0], P[3 * v + 1] - p[1], P[3 * v + 2] - p[2]); if (d < far) { far = d; nearest = v; } if (d < reach) ids.push(v); }
    const own = ids.filter((v) => dot([N[3 * v], N[3 * v + 1], N[3 * v + 2]], [N[3 * nearest], N[3 * nearest + 1], N[3 * nearest + 2]]) > 0.2);
    for (const v of own) for (let a = 0; a < 3; a++) { c[a] += P[3 * v + a] / own.length; n[a] += N[3 * v + a]; }
    // Along the way it lies across `n`: how much each point tells of that.
    const m = unit(n), up = unit(cross(cross(m, Math.abs(m[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]), m)), by = own.map((v) => dot([0, 1, 2].map((a) => P[3 * v + a] - c[a]), up));
    const patch = { ids: own, by, nearest };
    patch.lay = lie(patch, P, N);
    return patch;
  }
  /** Where a patch is among the points `P`: { c, axes }. */
  function lie({ ids, by }, P, N) {
    const c = [0, 0, 0], n = [0, 0, 0], t = [0, 0, 0];
    for (const v of ids) for (let a = 0; a < 3; a++) { c[a] += P[3 * v + a] / ids.length; n[a] += N[3 * v + a]; }
    ids.forEach((v, i) => { for (let a = 0; a < 3; a++) t[a] += by[i] * (P[3 * v + a] - c[a]); });
    const m = unit(n), along = dot(t, m), u = unit(t.map((v, a) => v - along * m[a]));
    return { c, axes: [u, m, cross(u, m)] };
  }

  function make(site, spec) {
    given ??= measure();
    let hole = null;
    const parts = pierce(site, spec, 0, given.on, frame, given.lip, undefined, { ...given, held: (p) => { hole = frame.out(p); } });
    return { parts, holes: skins.map((_, f) => held(f, hole, EAR.test(site) ? (site.startsWith('industrial') ? 0.014 : 0.008) : 0.009)) };
  }

  const material = (name) => (looks[name] ??= jewelryMaterial(GFX, name));

  /** All that is worn, in as few pieces as there are things it is made of. */
  function assemble() {
    for (const { mesh } of layers.values()) { body.remove(mesh); mesh.geometry.dispose(); }
    layers.clear();
    for (const site of worn) for (const part of made.get(site).parts) {
      const name = part.name.endsWith(' stone') ? 'stone' : part.material;
      if (!layers.has(name)) layers.set(name, { runs: [], position: [], normal: [], index: [], count: 0 });
      const l = layers.get(name);
      for (const i of part.index) l.index.push(l.count + i);
      l.runs.push({ site, from: l.count, count: part.count });
      l.position.push(part.position); l.normal.push(part.normal); l.count += part.count;
    }
    const joined = (list, n) => { const out = new Float32Array(3 * n); let o = 0; for (const a of list) { out.set(a, o); o += a.length; } return out; };
    for (const [name, l] of layers) {
      l.position = joined(l.position, l.count); l.normal = joined(l.normal, l.count);
      const geometry = new GFX.BufferGeometry(), index = l.count > 65535 ? Uint32Array.from(l.index) : Uint16Array.from(l.index);
      geometry.setAttribute('position', new GFX.BufferAttribute(l.position.slice(), 3));
      geometry.setAttribute('normal', new GFX.BufferAttribute(l.normal.slice(), 3));
      geometry.setIndex(new GFX.BufferAttribute(index, 1));
      geometry.boundingSphere = new GFX.Sphere(new GFX.Vector3(0, 1, 0), 3);
      l.mesh = new GFX.Mesh(geometry, material(name));
      l.mesh.name = `piercings ${name}`; l.mesh.castShadow = l.mesh.receiveShadow = true;
      // (For whatever bakes him: how it lies at rest, and the bones it goes with.)
      l.mesh.userData.surface = { position: l.position.slice(), normal: l.normal.slice(), index, skinIndex: new Uint8Array(4 * l.count), skinWeight: new Float32Array(4 * l.count), posed: geometry.attributes.position.array, version: 0 };
      // (And by which point of his skin each piece goes, as one.)
      l.mesh.userData.root = new Uint32Array(l.count);
      body.add(l.mesh);
    }
    version = -1;
  }

  const face = () => Math.max(0, skins.findIndex(({ mesh }) => mesh.visible));
  /** Puts each where the skin it goes through is among the points `P`, into the arrays `into(layer)` gives. */
  function follow(P, N, f, into) {
    const moves = new Map(worn.map((site) => { const hole = made.get(site).holes[f]; return [site, [hole.lay, lie(hole, P, N)]]; }));
    for (const l of layers.values()) {
      const [Q, M] = into(l);
      for (const { site, from, count } of l.runs) {
        const [a, b] = moves.get(site), R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => b.axes[0][i] * a.axes[0][j] + b.axes[1][i] * a.axes[1][j] + b.axes[2][i] * a.axes[2][j]));
        for (let v = 3 * from; v < 3 * (from + count); v += 3) {
          const x = l.position[v] - a.c[0], y = l.position[v + 1] - a.c[1], z = l.position[v + 2] - a.c[2], nx = l.normal[v], ny = l.normal[v + 1], nz = l.normal[v + 2];
          for (let i = 0; i < 3; i++) { Q[v + i] = b.c[i] + R[i][0] * x + R[i][1] * y + R[i][2] * z; M[v + i] = R[i][0] * nx + R[i][1] * ny + R[i][2] * nz; }
        }
      }
    }
  }
  function deform() {
    if (!worn.length) return;
    const f = face(), { mesh, rest } = skins[f];
    if (rest.version !== version) {
      version = rest.version;
      follow(rest.position, rest.normal, f, ({ mesh: { userData: { surface } } }) => [surface.position, surface.normal]);
      for (const { mesh: { userData: { surface, root } }, runs } of layers.values()) {
        surface.version++;
        for (const { site, from, count } of runs) { const { nearest } = made.get(site).holes[f]; root.fill(nearest, from, from + count); for (let v = from; v < from + count; v++) for (let j = 0; j < 4; j++) { surface.skinIndex[4 * v + j] = rest.skinIndex[4 * nearest + j]; surface.skinWeight[4 * v + j] = rest.skinWeight[4 * nearest + j]; } }
      }
    }
    follow(rest.posed, mesh.geometry.attributes.normal.array, f, ({ mesh: { geometry: { attributes: { position, normal } } } }) => { position.needsUpdate = normal.needsUpdate = true; return [position.array, normal.array]; });
  }

  return {
    /** Wears what `design` says, but for what is under something: a helmet or a cowl (`covered`) has the ears, and a mask the brows too. */
    show({ piercings, colors, mask = 'none' }, covered = false) {
      const hidden = (site) => (EAR.test(site) ? covered || mask === 'cowl' : mask !== 'none' && /^(brow|bridge)/.test(site));
      worn = Object.keys(piercings).filter((site) => piercings[site] && !hidden(site));
      const now = JSON.stringify(worn.map((site) => [site, piercings[site]]));
      if (now !== said) {
        said = now;
        for (const site of worn) { const key = JSON.stringify(piercings[site]); if (made.get(site)?.key !== key) made.set(site, { key, ...make(site, piercings[site]) }); }
        assemble();
      }
      looks.jewelry?.color.set(colors.Jewelry); looks.bead?.color.set(colors.Beads); looks.stone?.color.set(colors.Beads);
      deform();
    },
    deform,
    dispose() { for (const { mesh } of layers.values()) mesh.geometry.dispose(); for (const m of Object.values(looks)) m.dispose(); },
  };
}
