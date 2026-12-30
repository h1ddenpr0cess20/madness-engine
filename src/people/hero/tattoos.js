import { SHONEN_TATTOOS, tattoo, tattooOf as drawn } from '../shonen/tattoos.js';
import { FACE_TATTOOS } from './marks.js';

/**
 * Tattoos for the heroes, and for everybody on their bodies: the shonen figures' own drawings and places (shonen/tattoos.js), and the
 * whole face besides (marks.js paints that one). Each is a picture laid on the skin's own points. So it bends exactly as the skin does, cannot
 * flicker against it, and has the soft edge ink has. It is on whatever skin he shows; clothes cover it.
 */
export const HERO_TATTOOS = Object.freeze({ face: FACE_TATTOOS, ...SHONEN_TATTOOS });

/** Tattoo `v` as it is kept, `{ of, size, turn, text }`, or null for none; throws for one place `spot` cannot have. */
export function tattooOf(spot, v) {
  if (spot !== 'face') return drawn(spot, v);
  if (v == null || v === false) return null;
  const of = v === true ? FACE_TATTOOS[0] : typeof v === 'object' ? v.of : v;
  if (!FACE_TATTOOS.includes(of)) throw new Error(`no tattoo of '${of}' on a face (${FACE_TATTOOS.join(', ')})`);
  return { of };
}

/** Ink in the skin, drawn by the picture `map`. */
export const tattooMaterial = (GFX, more) => new GFX.MeshPhysicalMaterial({
  name: 'Tattoo', transparent: true, depthWrite: false, side: GFX.DoubleSide, roughness: 0.5, specularIntensity: 0.6, subsurface: 0.4, subsurfaceColor: new GFX.Color().setRGB(0.42, 0.16, 0.09), ...more,
});

const FINE = 3;
/** Fills `tris` into a mask `w` × `h`, FINE points to a texel each way, `at` taking a point of the drawing to one of the mask's. */
function fill(mask, w, h, tris, at) {
  for (const t of tris) {
    const [a, b, c] = t.map(at), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)), y1 = Math.min(h - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5));
    for (let y = y0; y <= y1; y++) {
      let from = Infinity, to = -Infinity;
      for (const [p, q] of [[a, b], [b, c], [c, a]]) {
        const [low, high] = p[1] < q[1] ? [p, q] : [q, p], yy = y + 0.5;
        if (yy < low[1] || yy > high[1] || high[1] === low[1]) continue;
        const x = low[0] + (yy - low[1]) / (high[1] - low[1]) * (high[0] - low[0]);
        from = Math.min(from, x); to = Math.max(to, x);
      }
      if (from <= to) mask.fill(1, y * w + Math.max(0, Math.ceil(from - 0.5)), y * w + Math.min(w, Math.floor(to - 0.5) + 1));
    }
  }
}
/** A drawing's two pictures, its lines and what they are filled with, white where there is ink; `period` for one that goes round and meets itself. */
function pictures(GFX, drawing, period, most) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const t of [...drawing.ink, ...drawing.color]) for (const [x, y] of t) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  if (period) { box[0] = -period / 2; box[2] = period / 2; }
  const pad = 0.03 * Math.max(period ? 0 : box[2] - box[0], box[3] - box[1]);
  if (!period) { box[0] -= pad; box[2] += pad; }
  box[1] -= pad; box[3] += pad;
  const [wide, tall] = [box[2] - box[0], box[3] - box[1]], sized = (v) => Math.max(16, 4 * Math.round(most * v / Math.max(wide, tall) / 4)), [w, h] = [sized(wide), sized(tall)], W = w * FINE, H = h * FINE;
  const at = ([x, y]) => [(x - box[0]) / wide * W, (y - box[1]) / tall * H], round = period ? [-period, 0, period] : [0];
  const masked = (tris) => { const mask = new Uint8Array(W * H); for (const by of round) fill(mask, W, H, by ? tris.map((t) => t.map(([x, y]) => [x + by, y])) : tris, at); return mask; };
  const layer = (mask) => {
    const data = new Uint8Array(4 * w * h).fill(255);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let n = 0;
      for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) n += mask[(y * FINE + j) * W + x * FINE + i];
      data[4 * (y * w + x) + 3] = 255 * n / FINE ** 2;
    }
    const map = new GFX.DataTexture(data, w, h);
    map.wrapS = period ? GFX.RepeatWrapping : GFX.ClampToEdgeWrapping;
    map.generateMipmaps = true; map.minFilter = GFX.LinearMipmapLinearFilter; map.anisotropy = 8; map.needsUpdate = true;
    return map;
  };
  const ink = masked(drawing.ink), color = [...drawing.color, ...drawing.hollow ?? []];
  if (drawing.hollow) { const open = masked(drawing.hollow); for (let i = 0; i < ink.length; i++) if (open[i]) ink[i] = 0; }
  return { box, ink: layer(ink), color: color.length ? layer(masked(color)) : null };
}

/**
 * `skins()`: every surface of his skin there is, each { mesh, rest: { position, normal, index, skinIndex, skinWeight } as it was modeled }; `skeleton`: his bones; `at`, his
 * landmarks (shape.js).
 */
export function createTattoos(GFX, { skins, skeleton, at }) {
  const { eye, lip, s } = at, k = eye[0] / 0.0335, frame = { k, eye, out: (p) => [p[0] * k, p[1] * k + eye[1], (p[2] - 0.0654) * k + eye[2]] };
  const joint = (n) => skeleton.pivots[skeleton.index.get(n)], bone = (n) => skeleton.index.get(n);
  // Between his collar and his jaw.
  const under = (down) => (eye[1] - lip[1] + down * s) / k, necks = { neck: under(0.042), throat: under(0.063), nape: under(0.034), wide: { throat: 0.7, neck: 0.8 } };
  const inked = new Map(), drawings = new Map();
  let said = '';

  function pictured(drawing, period, most) {
    const key = drawings.get(drawing) ?? new Map();
    drawings.set(drawing, key);
    if (!key.has(most)) {
      const p = pictures(GFX, drawing, period, most), look = (map, name, opacity) => tattooMaterial(GFX, { map, name, opacity });
      // (Healed ink lies under the skin: a little of its tone is over it.)
      key.set(most, { box: p.box, worn: 0, ink: look(p.ink, 'Tattoo', 0.9), color: p.color && look(p.color, 'Tattoo fill', 0.8) });
    }
    return key.get(most);
  }

  /** Lays tattoo `spec` at `spot` on all of `on`: a mesh for each drawing in it on each skin it touches. */
  function ink(spot, spec, on) {
    const laid = new Map(), most = spot.startsWith('knuckles') ? 256 : spot.startsWith('sleeve') ? 512 : 1024;
    function lay(drawing, skin, flat, period = 0, allowed = () => true) {
      const { position: P, normal: N, index: T } = skin, picture = pictured(drawing, period, period ? most * 2 : most), [x0, y0, x1, y1] = picture.box, seen = new Map();
      const place = (v) => { if (!seen.has(v)) seen.set(v, allowed(v) ? flat([P[3 * v], P[3 * v + 1], P[3 * v + 2]], [N[3 * v], N[3 * v + 1], N[3 * v + 2]]) : null); return seen.get(v); };
      if (!laid.has(skin)) laid.set(skin, new Map());
      const list = laid.get(skin);
      if (!list.has(picture)) list.set(picture, { from: [], uv: [], index: [] });
      const out = list.get(picture), own = new Map();
      for (let i = 0; i < T.length; i += 3) {
        const t = [T[i], T[i + 1], T[i + 2]], q = t.map(place);
        if (q.includes(null)) continue;
        // (Where it meets itself, a triangle goes on past the end of it.)
        const turns = q.map((p) => (period ? Math.round((p[0] - q[0][0]) / period) : 0)), x = q.map((p, j) => p[0] - turns[j] * period), y = q.map((p) => p[1]);
        if (Math.max(...y) < y0 || Math.min(...y) > y1 || (!period && (Math.max(...x) < x0 || Math.min(...x) > x1))) continue;
        t.forEach((v, j) => {
          const key = v * 8 + turns[j] + 3;
          if (!own.has(key)) { own.set(key, out.from.length); out.from.push(v); out.uv.push((x[j] - x0) / (x1 - x0), (y[j] - y0) / (y1 - y0)); }
          out.index.push(own.get(key));
        });
      }
    }
    const all = on.map(({ rest }) => rest), draw = (rest, body) => tattoo(spot, spec, { body: rest, hands: rest }, joint, bone, frame, { lay, arms: body, necks, temple: [0.0585, 0.007, 0.043] });
    if (/^(sleeve|upper|forearm|inner|band|wrist)/.test(spot)) draw(null, all); else for (const rest of all) draw(rest, all);
    const meshes = [];
    for (const [rest, list] of laid) for (const [picture, { from, uv, index }] of list) {
      if (!index.length) continue;
      const { mesh: skin } = on.find((o) => o.rest === rest), geometry = new GFX.BufferGeometry(), n = from.length;
      geometry.setAttribute('position', new GFX.BufferAttribute(new Float32Array(3 * n), 3));
      geometry.setAttribute('normal', new GFX.BufferAttribute(new Float32Array(3 * n), 3));
      geometry.setAttribute('uv', new GFX.BufferAttribute(Float32Array.from(uv), 2));
      geometry.setIndex(new GFX.BufferAttribute(n > 65535 ? Uint32Array.from(index) : Uint16Array.from(index), 1));
      geometry.boundingSphere = skin.geometry.boundingSphere;
      // (Which of the skin's points each of its own is, for whatever bakes him.)
      const lies = Uint32Array.from(from);
      const own = [picture.color, picture.ink].filter(Boolean).map((material, i, both) => { const mesh = new GFX.Mesh(geometry, material); mesh.name = `tattoo ${spot}`; mesh.receiveShadow = true; mesh.userData.from = lies; mesh.renderOrder = i === both.length - 1 ? -2 : -3; skin.add(mesh); return mesh; });
      picture.worn++;
      meshes.push({ skin, geometry, from: lies, own, picture });
    }
    return meshes;
  }
  function takeOff(key) {
    for (const { skin, geometry, own, picture } of inked.get(key)) { for (const mesh of own) skin.remove(mesh); geometry.dispose(); picture.worn--; }
    inked.delete(key);
  }
  /** The very points of the skin, wherever they are now. */
  function deform() {
    for (const list of inked.values()) for (const { skin, geometry, from } of list) {
      if (!skin.visible) continue;
      for (const name of ['position', 'normal']) {
        const { array: A } = skin.geometry.attributes[name], to = geometry.attributes[name], B = to.array;
        for (let i = 0; i < from.length; i++) { B[3 * i] = A[3 * from[i]]; B[3 * i + 1] = A[3 * from[i] + 1]; B[3 * i + 2] = A[3 * from[i] + 2]; }
        to.needsUpdate = true;
      }
    }
  }

  return {
    show({ tattoos, colors }) {
      const wanted = Object.entries(tattoos).filter(([spot, spec]) => spec && spot !== 'face');
      if (wanted.length || inked.size) {
        const on = skins().filter(({ mesh }) => mesh.visible), where = on.map(({ mesh }) => mesh.id).join(), keys = new Map(wanted.map(([spot, spec]) => [`${spot} ${JSON.stringify(spec)} ${where}`, [spot, spec]])), now = [...keys.keys()].join('|');
        if (now !== said) {
          said = now;
          for (const key of [...inked.keys()]) if (!keys.has(key)) takeOff(key);
          for (const [key, [spot, spec]] of keys) if (!inked.has(key)) inked.set(key, ink(spot, spec, on));
          for (const [drawing, sizes] of drawings) for (const [most, p] of sizes) if (!p.worn) { for (const m of [p.ink, p.color]) if (m) { m.map.dispose(); m.dispose(); } sizes.delete(most); if (!sizes.size) drawings.delete(drawing); }
        }
        for (const sizes of drawings.values()) for (const p of sizes.values()) { p.ink.color.set(colors.Tattoo); p.color?.color.set(colors['Tattoo fill']); }
      }
      deform();
    },
    deform,
    dispose() {
      for (const key of [...inked.keys()]) takeOff(key);
      for (const sizes of drawings.values()) for (const p of sizes.values()) for (const m of [p.ink, p.color]) if (m) { m.map.dispose(); m.dispose(); }
    },
  };
}
