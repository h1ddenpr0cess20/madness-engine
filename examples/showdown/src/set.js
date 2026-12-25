/** The city, at real size (a unit is a meter): towers either side of long avenues, and in the middle the Memory Reserve. */

export const ROOF = 180;
export const AVENUE = 29;
const PITCH = [58, 44], TILE = 28.8;

export function prng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

/** Blue hour: the last of the sun along the horizon, cloud lit from under, the first stars. */
export function paintSky() {
  const [c, x] = canvas(4096, 2048), r = prng(5);
  const g = x.createLinearGradient(0, 0, 0, 2048);
  for (const [at, color] of [[0, '#050a1c'], [0.28, '#0b1a3c'], [0.4, '#1f3a6b'], [0.455, '#6b5a86'], [0.482, '#d9795a'], [0.497, '#ffb46a'], [0.503, '#5a4458'], [0.54, '#141a2c'], [1, '#070a14']]) g.addColorStop(at, color);
  x.fillStyle = g; x.fillRect(0, 0, 4096, 2048);
  for (let i = 0; i < 900; i++) { const y = r() ** 1.5 * 760; x.fillStyle = `rgba(220,232,255,${(0.15 + 0.7 * r()) * (1 - y / 800)})`; x.fillRect(r() * 4096, y, r() < 0.1 ? 3 : 1.6, r() < 0.1 ? 3 : 1.6); }
  // Long bars of cloud, dark on top and ember beneath.
  for (let i = 0; i < 150; i++) {
    const cx = r() * 4096, y = 690 + r() ** 0.7 * 280, w = 160 + r() * 620, h = 5 + r() * 22 * (1 - (y - 690) / 420);
    for (let k = 0; k < 26; k++) {
      const px = cx + (r() - 0.5) * w, py = y + (r() - 0.5) * h, rx = 30 + r() * w * 0.16, ry = 3 + r() * h * 0.5, low = (y - 690) / 280;
      x.fillStyle = `rgba(${40 + 70 * low | 0},${44 + 20 * low | 0},${78 + 10 * low | 0},0.09)`;
      x.beginPath(); x.ellipse(px, py, rx, ry, 0, 0, 7); x.fill();
      x.fillStyle = `rgba(255,${130 + 40 * r() | 0},90,${0.05 * low + 0.015})`;
      x.beginPath(); x.ellipse(px, py + ry * 0.8, rx * 0.9, ry * 0.45, 0, 0, 7); x.fill();
    }
  }
  return c;
}

/** What the costumes reflect: the same sky, with big soft lights in it. */
export function paintRoom() {
  const [c, x] = canvas(1024, 512), g = x.createLinearGradient(0, 0, 0, 512);
  for (const [at, color] of [[0, '#5a78b4'], [0.3, '#3a5590'], [0.44, '#8a6a92'], [0.49, '#ffb27a'], [0.52, '#6a4a4a'], [0.6, '#1c2232'], [1, '#0c0f18']]) g.addColorStop(at, color);
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  x.filter = 'blur(10px)';
  x.fillStyle = '#ffffff'; x.fillRect(120, 70, 150, 90); x.fillStyle = '#cfe2ff'; x.fillRect(620, 60, 90, 130); x.fillStyle = '#ffd9b0'; x.fillRect(840, 170, 130, 50);
  x.filter = 'none';
  return c;
}

/** One tile of a tower's face, eight windows by eight stories: [how it looks, what is lit]. */
function facade(kind, seed) {
  const N = 1024, S = N / 8, [a, x] = canvas(N, N), [b, y] = canvas(N, N), r = prng(seed);
  const tone = ['#39414f', '#4b4650', '#2c3644'][kind];
  x.fillStyle = tone; x.fillRect(0, 0, N, N);
  y.fillStyle = '#000'; y.fillRect(0, 0, N, N);
  for (let j = 0; j < 8; j++) {
    // Whole floors are lit alike, as offices are.
    const busy = r() < 0.3 ? 0.85 : 0.28, floor = r() < 0.65 ? [255, 196, 122] : [205, 226, 255];
    for (let i = 0; i < 8; i++) {
      const [w, h, u, v] = [[0.7, 0.62, 0.15, 0.16], [0.44, 0.6, 0.28, 0.18], [0.94, 0.7, 0.03, 0.12]][kind], px = (i + u) * S, py = (j + v) * S, pw = w * S, ph = h * S;
      const g = x.createLinearGradient(0, py, 0, py + ph); g.addColorStop(0, '#26364f'); g.addColorStop(1, '#101722');
      x.fillStyle = '#12161e'; x.fillRect(px - 3, py - 3, pw + 6, ph + 6);
      x.fillStyle = g; x.fillRect(px, py, pw, ph);
      x.fillStyle = 'rgba(255,255,255,0.09)'; x.fillRect(px, py + ph + 4, pw, 5);
      if (r() < busy) {
        const k = 0.45 + 0.55 * r(), glow = y.createLinearGradient(0, py, 0, py + ph);
        const lit = (m) => `rgb(${floor.map((q) => q * k * m | 0).join()})`;
        glow.addColorStop(0, lit(1)); glow.addColorStop(0.5, lit(0.72)); glow.addColorStop(1, lit(0.34));
        y.fillStyle = glow; y.fillRect(px, py, pw, ph);
        // Blinds, a mullion, somebody's desk.
        y.fillStyle = 'rgba(0,0,0,0.55)';
        if (r() < 0.35) y.fillRect(px, py, pw, ph * (0.15 + 0.5 * r()));
        y.fillRect(px + pw / 2 - 1.5, py, 3, ph);
        for (let q = 0; q < 3; q++) y.fillRect(px + r() * pw * 0.8, py + ph * (0.62 + 0.2 * r()), pw * (0.08 + 0.2 * r()), ph);
      }
      x.fillStyle = 'rgba(190,200,215,0.35)'; x.fillRect(px + pw / 2 - 1.5, py, 3, ph);
    }
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(0, j * S, N, 4);
  }
  return [a, b];
}

/** Boxes gathered into one geometry: UVs in tiles of the facade, a tint to each. */
function boxes(GFX) {
  const pos = [], nor = [], uv = [], col = [];
  return {
    get count() { return pos.length / 3; },
    add(cx, cz, w, d, y0, y1, tint = [1, 1, 1], off = [0, 0], top = true) {
      const quad = (p, n, t) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); nor.push(...n); uv.push(...t[i]); col.push(...tint); } };
      const [x0, x1, z0, z1] = [cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2];
      const side = (a, b, n, len) => quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], n, [[off[0], y0 / TILE], [off[0] + len / TILE, y0 / TILE], [off[0] + len / TILE, y1 / TILE], [off[0], y1 / TILE]].map(([u, v]) => [u, v + off[1]]));
      side([x0, z1], [x1, z1], [0, 0, 1], w); side([x1, z0], [x0, z0], [0, 0, -1], w);
      side([x1, z1], [x1, z0], [1, 0, 0], d); side([x0, z0], [x0, z1], [-1, 0, 0], d);
      // (A roof is all one dark texel.)
      if (top) quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], [[0.003, 0.002], [0.003, 0.002], [0.003, 0.002], [0.003, 0.002]]);
    },
    /** One flat face, its points counterclockwise from outside, all a color. */
    face(points, tint) {
      const [a, b, c] = points, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
      for (let k = 2; k < points.length; k++) for (const p of [points[0], points[k - 1], points[k]]) { pos.push(...p); nor.push(...n.map((v) => v / l)); uv.push(0, 0); col.push(...tint); }
    },
    done() {
      const g = new GFX.BufferGeometry();
      for (const [name, data, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(name, new GFX.BufferAttribute(new Float32Array(data), n));
      g.computeBoundingSphere();
      return g;
    },
  };
}

const texture = (GFX, c, { repeat = true, color = true } = {}) => {
  const map = new GFX.CanvasTexture(c);
  if (color) map.colorSpace = GFX.SRGBColorSpace;
  if (repeat) map.wrapS = map.wrapT = GFX.RepeatWrapping;
  map.anisotropy = 8;
  return map;
};

function lettering(text, w, h, size, ink = '#ffffff') {
  const [c, x] = canvas(w, h);
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
  x.font = `900 ${size}px "Archivo Black", "Arial Black", Impact, sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = ink;
  x.fillText(text, w / 2, h / 2, w * 0.96);
  return c;
}

/** A car standing at (x, z), its nose to `way`: a shaped body, a glasshouse leaning in under a painted roof, arches, wheels. */
function car(put, x, z, way, paint) {
  const at = ([u, y, v]) => [x + u * way, y, z + v * way], glass = [0.018, 0.024, 0.034], black = [0.02, 0.02, 0.024];
  /** Sections from nose to tail, [v, half width at the foot, half width at the shoulder, foot, shoulder], joined up. */
  const shell = (rows, color, over = color) => {
    const ring = ([v, w0, w1, y0, y1]) => [[-w0, y0, v], [-w1, y1 - (y1 - y0) * 0.35, v], [-w1 * 0.93, y1, v], [w1 * 0.93, y1, v], [w1, y1 - (y1 - y0) * 0.35, v], [w0, y0, v]].map(at);
    const rings = rows.map(ring);
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < 5; k++) { const [a, b] = [rings[i], rings[i + 1]]; put.face([a[k], b[k], b[k + 1], a[k + 1]].reverse(), k === 2 ? over : color); }
    put.face(rings[0].slice(), color); put.face(rings.at(-1).slice().reverse(), color);
  };
  shell([[2.28, 0.72, 0.74, 0.34, 0.66], [2.08, 0.84, 0.86, 0.26, 0.76], [1.0, 0.88, 0.92, 0.24, 0.93], [-0.2, 0.88, 0.92, 0.24, 0.97], [-1.5, 0.88, 0.91, 0.24, 0.99], [-2.1, 0.84, 0.87, 0.28, 0.96], [-2.26, 0.76, 0.8, 0.38, 0.86]], paint);
  shell([[1.02, 0.78, 0.78, 0.9, 0.94], [0.32, 0.8, 0.62, 0.92, 1.4], [-0.9, 0.8, 0.62, 0.94, 1.42], [-1.72, 0.76, 0.72, 0.94, 0.99]], glass);
  shell([[0.24, 0.63, 0.6, 1.385, 1.43], [-0.3, 0.64, 0.61, 1.4, 1.465], [-0.92, 0.63, 0.6, 1.395, 1.435]], paint);
  for (const v of [1.42, -1.36]) for (const side of [-1, 1]) {
    const disc = (u, r, color, n = 14) => { const points = Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI * side; return at([u, 0.33 + r * Math.sin(a), v - r * Math.cos(a)]); }); put.face(points, color); };
    disc(side * 0.925, 0.4, black); disc(side * 0.94, 0.32, [0.03, 0.03, 0.034]); disc(side * 0.95, 0.2, [0.42, 0.44, 0.48], 10); disc(side * 0.955, 0.07, black, 8);
  }
  put.face([[-0.55, 0.4, 2.29], [0.55, 0.4, 2.29], [0.55, 0.56, 2.29], [-0.55, 0.56, 2.29]].map(at), black);
}

export function createCity(GFX, scene) {
  const r = prng(77), group = new GFX.Group();
  group.name = 'city';
  scene.add(group);
  const add = (geometry, material, name, shadow = true) => { const m = new GFX.Mesh(geometry, material); m.name = name; m.castShadow = m.receiveShadow = shadow; group.add(m); return m; };

  // The towers, by how far out they are (six rings, which go dark one by one) and by their face.
  const RINGS = 6, faces = [0, 1, 2].map((k) => facade(k, 11 + k)), lots = [], districts = [];
  const batches = Array.from({ length: RINGS }, () => [0, 1, 2].map(() => boxes(GFX)));
  const lamps = boxes(GFX), clutter = boxes(GFX), shops = Array.from({ length: RINGS }, () => boxes(GFX));
  for (let i = -9; i <= 9; i++) {
    for (let j = -12; j <= 12; j++) {
      if (!i && !j) continue;
      const x = i * PITCH[0], z = j * PITCH[1], out = Math.hypot(x, z), ring = Math.min(RINGS - 1, Math.floor(out / 92)), b = batches[ring][Math.floor(r() * 3)];
      const beside = i === 0 || i === 1, high = Math.min((beside ? 100 : 60) + r() ** 2 * (out < 150 ? 70 : 165) + 25 * r(), 260), w = 30, d = 30;
      const shade = 0.7 + 0.6 * r(), tint = [shade * (0.92 + 0.16 * r()), shade, shade * (0.95 + 0.15 * r())], off = [Math.floor(r() * 8) / 8, Math.floor(r() * 8) / 8];
      const step = r() < 0.55 ? 0.55 + 0.3 * r() : 1, waist = high * step;
      b.add(x, z, w, d, 5, waist, tint, off);
      if (step < 1) b.add(x, z, w * 0.72, d * 0.72, waist, high, tint, off);
      shops[ring].add(x, z, w + 0.4, d + 0.4, 0, 5, [1, 1, 1], off);
      const k = step < 1 ? 0.72 : 1;
      for (let q = 0; q < 4; q++) clutter.add(x + (r() - 0.5) * w * k * 0.7, z + (r() - 0.5) * d * k * 0.7, 2 + 4 * r(), 2 + 4 * r(), high, high + 1.5 + 3 * r(), [0.5, 0.52, 0.56]);
      clutter.add(x, z, w * k, 0.5, high, high + 1.1); 
      if (high > 150) { clutter.add(x, z, 0.5, 0.5, high, high + 22); lamps.add(x, z, 0.9, 0.9, high + 22, high + 22.9, [1, 0.08, 0.05]); }
      lots.push({ x, z, high, k });
    }
  }
  batches.forEach((kinds, ring) => {
    const materials = kinds.map((b, k) => {
      const m = new GFX.MeshStandardMaterial({ name: `towers ${ring}`, map: texture(GFX, faces[k][0]), emissiveMap: texture(GFX, faces[k][1]), emissive: new GFX.Color('#ffffff'), vertexColors: true, roughness: 0.78, metalness: 0 });
      add(b.done(), m, `towers ${ring}`);
      return m;
    });
    const s = new GFX.MeshStandardMaterial({ name: 'shops', map: texture(GFX, faces[2][0]), emissiveMap: texture(GFX, faces[2][1]), emissive: new GFX.Color('#ffd2a0'), roughness: 0.75 });
    add(shops[ring].done(), s, 'shops');
    districts.push([...materials, s]);
  });
  add(clutter.done(), new GFX.MeshStandardMaterial({ name: 'roofs', color: new GFX.Color('#4a505c'), vertexColors: true, roughness: 0.85 }), 'roofs');
  add(lamps.done(), new GFX.MeshBasicMaterial({ name: 'beacons', vertexColors: true }), 'beacons', false);

  // The streets: wet asphalt, painted, with the traffic's lights on it.
  const road = (() => {
    const [w, h] = [PITCH[0] * 16, PITCH[1] * 16], [c, x] = canvas(w, h), [e, y] = canvas(w, h), s = 16, q = prng(3);
    x.fillStyle = '#20242c'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${q() < 0.5 ? '0,0,0' : '150,165,190'},${0.05 * q()})`; x.fillRect(q() * w, q() * h, 1 + 5 * q(), 1 + 5 * q()); }
    // (A tile is centered on a lot: the lot's sidewalk, and half a street all round.)
    x.fillStyle = '#4a4e57'; x.fillRect(w / 2 - 18 * s, h / 2 - 17.5 * s, 36 * s, 35 * s);
    x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2;
    for (let i = -9; i <= 9; i++) { x.strokeRect(w / 2 + i * 2 * s, h / 2 - 17.5 * s, 0, 35 * s); x.strokeRect(w / 2 - 18 * s, h / 2 + i * 1.95 * s, 36 * s, 0); }
    x.fillStyle = '#e8b13c'; for (const at of [2, w - 6]) x.fillRect(at, 0, 3, h);
    x.fillStyle = '#c8ccd4';
    for (let i = 0; i < 12; i++) for (const at of [6.2 * s, w - 6.4 * s]) x.fillRect(at, i * h / 12, 3, h / 26);
    for (const top of [h / 2 - 19.6 * s, h / 2 + 17.9 * s]) for (let i = 0; i < 11; i++) for (const at of [0.6 * s, w - 11 * s]) x.fillRect(at + i * 0.95 * s, top, 0.5 * s, 1.8 * s);
    y.fillStyle = '#000'; y.fillRect(0, 0, w, h);
    return [c, e];
  })();
  const flat = new GFX.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), uv = flat.attributes.uv, P = flat.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, P.getX(i) / PITCH[0] + 0.5, P.getZ(i) / PITCH[1] + 0.5);
  add(flat, new GFX.MeshPhysicalMaterial({ name: 'street', map: texture(GFX, road[0]), roughness: 0.7, metalness: 0, clearcoat: 0.22, clearcoatRoughness: 0.45 }), 'street');
  // Cars, by the hundred: a body, a cabin, lamps front and back. And street lamps.
  const cars = boxes(GFX), head = boxes(GFX), posts = boxes(GFX), bulbs = boxes(GFX);
  const paint = [[0.5, 0.52, 0.56], [0.05, 0.06, 0.08], [0.6, 0.12, 0.08], [0.1, 0.2, 0.42], [0.72, 0.5, 0.06]];
  for (let i = -4; i <= 4; i++) {
    const mid = i * PITCH[0] + AVENUE;
    for (let z = -520; z < 520; z += 9 + 16 * r()) {
      for (const lane of [-7.6, -3.4, 3.4, 7.6]) {
        if (r() < 0.55 || (i === 0 && Math.abs(z - 150) < 26)) continue;
        const at = z + 5 * r(), way = lane > 0 ? -1 : 1, color = paint[Math.floor(r() * 5)], x = mid + lane;
        car(cars, x, at, way, color);
        for (const s of [-0.62, 0.62]) { head.add(x + s, at + way * 2.2, 0.3, 0.2, 0.58, 0.68, [1, 0.93, 0.78]); head.add(x + s, at - way * 2.2, 0.34, 0.14, 0.7, 0.79, [1, 0.03, 0.02]); }
      }
    }
    if (Math.abs(i) < 3) for (let z = -396; z <= 396; z += 22) for (const s of [-1, 1]) { posts.add(mid + s * 11.6, z, 0.16, 0.16, 0, 7.6); posts.add(mid + s * 10.7, z, 1.9, 0.12, 7.5, 7.62); bulbs.add(mid + s * 10, z, 0.8, 0.3, 7.38, 7.5, [1, 0.8, 0.52]); }
  }
  add(cars.done(), new GFX.MeshPhysicalMaterial({ name: 'cars', vertexColors: true, roughness: 0.3, metalness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.2 }), 'cars');
  add(posts.done(), new GFX.MeshStandardMaterial({ name: 'posts', color: new GFX.Color('#2c3038'), roughness: 0.5, metalness: 0.6 }), 'posts');
  const night = [add(head.done(), new GFX.MeshBasicMaterial({ name: 'headlights', vertexColors: true }), 'headlights', false), add(bulbs.done(), new GFX.MeshBasicMaterial({ name: 'street lamps', vertexColors: true }), 'lamps', false)];

  // ——— The Memory Reserve.
  const reserve = boxes(GFX);
  reserve.add(0, 0, 34, 34, 0, ROOF - 1.2, [0.55, 0.6, 0.7]);
  const own = new GFX.MeshStandardMaterial({ name: 'reserve', map: texture(GFX, faces[2][0]), emissiveMap: texture(GFX, faces[2][1]), emissive: new GFX.Color('#b8ffe6'), emissiveIntensity: 0.55, vertexColors: true, roughness: 0.7, metalness: 0.1 });
  add(reserve.done(), own, 'reserve');
  const deck = (() => {
    const [c, x] = canvas(2048, 2048), q = prng(9), s = 2048 / 34;
    x.fillStyle = '#3d434e'; x.fillRect(0, 0, 2048, 2048);
    for (let i = 0; i < 17; i++) for (let j = 0; j < 17; j++) { const k = 52 + 14 * q() | 0; x.fillStyle = `rgb(${k},${k + 5},${k + 13})`; x.fillRect(i * 2 * s + 2, j * 2 * s + 2, 2 * s - 4, 2 * s - 4); }
    for (let i = 0; i < 260; i++) { const px = q() * 2048, py = q() * 2048, g = x.createRadialGradient(px, py, 0, px, py, 30 + 120 * q()); g.addColorStop(0, `rgba(8,10,16,${0.22 * q()})`); g.addColorStop(1, 'rgba(8,10,16,0)'); x.fillStyle = g; x.fillRect(px - 160, py - 160, 320, 320); }
    x.strokeStyle = '#d8dce2'; x.lineWidth = 0.28 * s; x.beginPath(); x.arc(1024, 1024, 7 * s, 0, 7); x.stroke();
    x.strokeStyle = '#d9a13a'; x.lineWidth = 0.16 * s; x.beginPath(); x.arc(1024, 1024, 7.6 * s, 0, 7); x.stroke();
    return c;
  })();
  const roof = new GFX.PlaneGeometry(34, 34).rotateX(-Math.PI / 2).translate(0, ROOF, 0);
  add(roof, new GFX.MeshPhysicalMaterial({ name: 'deck', map: texture(GFX, deck, { repeat: false }), roughness: 0.6, metalness: 0.05, clearcoat: 0.25, clearcoatRoughness: 0.4 }), 'deck');
  const rim = boxes(GFX), strip = boxes(GFX), G = [0.3, 1, 0.77];
  for (const s of [-1, 1]) {
    rim.add(s * 16.7, 0, 0.6, 34, ROOF - 1.2, ROOF + 0.9); rim.add(0, s * 16.7, 34, 0.6, ROOF - 1.2, ROOF + 0.9);
    strip.add(s * 17.02, 0, 0.06, 33, ROOF - 0.5, ROOF - 0.3, G); strip.add(0, s * 17.02, 33, 0.06, ROOF - 0.5, ROOF - 0.3, G);
    strip.add(s * 16.38, 0, 0.04, 32, ROOF + 0.62, ROOF + 0.7, G); strip.add(0, s * 16.38, 32, 0.04, ROOF + 0.62, ROOF + 0.7, G);
  }
  // The rack: a wall of slots across the back of the roof.
  for (const x of [-8.4, -2.8, 2.8, 8.4]) {
    rim.add(x, -11.6, 5.2, 2.2, ROOF, ROOF + 0.5, [0.35, 0.37, 0.42]);
    rim.add(x, -12.2, 5.2, 0.9, ROOF + 0.5, ROOF + 5.6, [0.22, 0.24, 0.28]);
    for (const s of [-2.5, 2.5]) rim.add(x + s, -11.7, 0.24, 1.5, ROOF + 0.5, ROOF + 5.8, [0.5, 0.53, 0.6]);
    for (let k = 0; k < 5; k++) { rim.add(x, -11.6, 4.8, 0.9, ROOF + 0.62 + k * 1.02, ROOF + 0.74 + k * 1.02, [0.4, 0.43, 0.5]); strip.add(x, -11.14, 4.7, 0.03, ROOF + 0.66 + k * 1.02, ROOF + 0.7 + k * 1.02, G); }
  }
  for (const [x, z, w, d, h] of [[-13, 8, 3.2, 5, 2.4], [-13, 1, 3, 3, 1.6], [13, 10, 4, 3, 2.2], [13.4, 3, 2.2, 2.2, 3]]) { rim.add(x, z, w, d, ROOF, ROOF + h, [0.62, 0.65, 0.7]); rim.add(x, z, w * 0.8, d * 0.8, ROOF + h, ROOF + h + 0.25, [0.3, 0.32, 0.36]); }
  add(rim.done(), new GFX.MeshStandardMaterial({ name: 'roof metal', color: new GFX.Color('#8a92a2'), vertexColors: true, roughness: 0.45, metalness: 0.55 }), 'roof metal');
  add(strip.done(), new GFX.MeshBasicMaterial({ name: 'strips', vertexColors: true }), 'strips', false);
  // Its name, over the rack and down its front.
  const sign = texture(GFX, lettering('MEMORY RESERVE', 2048, 200, 178), { repeat: false });
  const boards = [];
  const board = (w, h, x, y, z, turn) => { const m = add(new GFX.PlaneGeometry(w, h), new GFX.MeshStandardMaterial({ name: 'sign', map: sign, emissiveMap: sign, emissive: new GFX.Color('#ffffff'), emissiveIntensity: 0.9, side: GFX.DoubleSide }), 'sign', false); m.position.set(x, y, z); m.rotation.y = turn; boards.push(m.material); return m; };
  board(20, 1.95, 0, ROOF + 7.2, -11.9, 0); board(30, 2.93, 0, ROOF - 5, 17.1, 0); board(30, 2.93, 17.1, ROOF - 5, 0, Math.PI / 2);
  const legs = boxes(GFX);
  for (const x of [-9.4, -3, 3, 9.4]) legs.add(x, -12.05, 0.2, 0.2, ROOF + 5.6, ROOF + 8.2);
  legs.add(0, -12.02, 20.4, 0.1, ROOF + 6.1, ROOF + 8.3, [0.2, 0.2, 0.24]);
  add(legs.done(), new GFX.MeshStandardMaterial({ name: 'sign frame', color: new GFX.Color('#40454f'), vertexColors: true, roughness: 0.6 }), 'sign frame');

  /** Where a stick sits in the rack, 0 to 159: contacts down, side on. */
  const slot = (i) => { const bay = i % 4, k = Math.floor(i / 4), row = k % 5, n = Math.floor(k / 5); return [-8.4 + bay * 5.6 - 2 + n * 0.57, ROOF + 0.76 + row * 1.02, -11.45]; };
  return {
    group, lots, slot, slots: 160,
    /** How brightly the Reserve's name is lit. */
    sign(k) { for (const m of boards) { m.color.setScalar(0.25 + 0.75 * Math.min(1, k)); m.emissiveIntensity = 0.9 * k; } },
    /** How brightly each ring of the city is lit, middle first; the last holds for whatever is not given. */
    light(levels) {
      districts.forEach((ms, i) => { const k = levels[Math.min(i, levels.length - 1)]; for (const m of ms) m.emissiveIntensity = k; });
      const k = levels[0];
      for (const m of night) { m.material.color.setScalar(0.12 + 0.88 * Math.min(1, k)); }
      own.emissiveIntensity = 0.55;
    },
  };
}
