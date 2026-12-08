import { createLavaSurface } from '../textures/lavapit.js';

/**
 * The dungeon as it is drawn: flagstone floors, brick walls falling away into
 * the dark, the lava (lavapit.js), torches with live flames, and the stairs down — a
 * ring of runes on the floor under a stone arch. Every texture is painted on
 * a canvas at startup; under node (the tests) there is no canvas and the
 * meshes go without.
 */

const textures = new Map();

/** A seeded random source, so every dungeon is painted the same. */
function random(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function texture(GFX, c, { srgb = true } = {}) {
  const t = new GFX.CanvasTexture(c);
  if (srgb) t.colorSpace = GFX.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const cached = (key, make) => {
  if (typeof document === 'undefined') return { map: null, bump: null };
  if (!textures.has(key)) textures.set(key, make());
  return textures.get(key);
};

/**
 * A flagstone, a tile across: four slabs of uneven size, worn at the edges,
 * speckled, with a crack or two. The color map is near white — the color
 * comes from the tile under it — and the bump map raises the slabs out of
 * their joints.
 */
export function stoneTexture(GFX) {
  return cached('stone', () => {
    const size = 256;
    const rnd = random(11);
    const slabs = [
      [0, 0, 0.56, 0.47], [0.56, 0, 0.44, 0.62], [0, 0.47, 0.42, 0.53], [0.42, 0.62, 0.58, 0.38], [0.42, 0.47, 0.14, 0.15],
    ];
    const speckle = Array.from({ length: 900 }, () => [rnd() * size, rnd() * size, rnd(), rnd() * 1.6 + 0.4]);
    const cracks = Array.from({ length: 2 }, () => {
      let x = rnd() * size, y = rnd() * size;
      const pts = [[x, y]];
      for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.5) * 40; pts.push([x, y]); }
      return pts;
    });
    const paint = (face, edge, joint, dots) => {
      const [c, ctx] = canvas(size);
      ctx.fillStyle = joint;
      ctx.fillRect(0, 0, size, size);
      for (const [sx, sy, sw, sh] of slabs) {
        const x = sx * size + 3, y = sy * size + 3, w = sw * size - 6, h = sh * size - 6;
        for (let k = 0; k <= 8; k++) {
          ctx.fillStyle = mix(edge, face, Math.sin((k / 8) * Math.PI / 2));
          ctx.beginPath();
          ctx.roundRect(x + k, y + k, w - k * 2, h - k * 2, 10 - k);
          ctx.fill();
        }
      }
      for (const [x, y, v, r] of speckle) {
        ctx.fillStyle = dots(v);
        ctx.fillRect(x, y, r, r);
      }
      ctx.strokeStyle = joint;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1;
      for (const pts of cracks) {
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return c;
    };
    const map = texture(GFX, paint('#e8e4dc', '#a9a49b', '#2a2622', (v) => (v > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)')));
    const bump = texture(GFX, paint('#ffffff', '#707070', '#000000', (v) => (v > 0.5 ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.3)')), { srgb: false });
    return { map, bump };
  });
}

/** Bricks, a tile wide and a tile high: four courses, each set half a brick over from the last. */
export function brickTexture(GFX) {
  return cached('brick', () => {
    const size = 256;
    const rnd = random(5);
    const tones = Array.from({ length: 40 }, () => rnd());
    const paint = (face, joint, vary) => {
      const [c, ctx] = canvas(size);
      ctx.fillStyle = joint;
      ctx.fillRect(0, 0, size, size);
      const rows = 4, per = 2, bh = size / rows, bw = size / per;
      let n = 0;
      for (let r = 0; r < rows; r++) {
        const shift = (r % 2) * bw / 2;
        for (let k = -1; k < per + 1; k++) {
          const x = k * bw + shift;
          ctx.fillStyle = vary ? mix(face, '#8a847a', tones[n++ % tones.length] * 0.5) : face;
          ctx.beginPath();
          ctx.roundRect(x + 4, r * bh + 4, bw - 8, bh - 8, 5);
          ctx.fill();
        }
      }
      return c;
    };
    return {
      map: texture(GFX, paint('#e2ddd4', '#3a342e', true)),
      bump: texture(GFX, paint('#ffffff', '#000000', false), { srgb: false }),
    };
  });
}

/** A ring of runes, glowing, for the floor of the stairs down. */
function runeTexture(GFX) {
  return cached('runes', () => {
    const size = 512;
    const rnd = random(31);
    const [c, ctx] = canvas(size);
    const mid = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = '#9fe1ff';
    ctx.fillStyle = '#9fe1ff';
    ctx.shadowColor = '#4ab8ff';
    ctx.shadowBlur = 18;
    for (const [r, w] of [[mid * 0.92, 6], [mid * 0.78, 3], [mid * 0.42, 4]]) {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(mid, mid, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Runes round the ring: little angular marks.
    ctx.lineWidth = 4;
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      ctx.save();
      ctx.translate(mid + Math.cos(a) * mid * 0.85, mid + Math.sin(a) * mid * 0.85);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      const strokes = 2 + Math.floor(rnd() * 3);
      for (let s = 0; s < strokes; s++) {
        ctx.moveTo((rnd() - 0.5) * 22, (rnd() - 0.5) * 22);
        ctx.lineTo((rnd() - 0.5) * 22, (rnd() - 0.5) * 22);
      }
      ctx.stroke();
      ctx.restore();
    }
    // A star in the middle.
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let k = 0; k <= 5; k++) {
      const a = (k * 2 * 2 * Math.PI) / 5 - Math.PI / 2;
      const x = mid + Math.cos(a) * mid * 0.4, y = mid + Math.sin(a) * mid * 0.4;
      if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.stroke();
    return { map: texture(GFX, c), bump: null };
  });
}

/** A soft round glow, for the flames' halos. */
function glowTexture(GFX) {
  return cached('glow', () => {
    const [c, ctx] = canvas(64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 220, 150, 1)');
    g.addColorStop(0.25, 'rgba(255, 150, 60, 0.45)');
    g.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return { map: texture(GFX, c), bump: null };
  });
}

function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
}

/** The meshes for a built dungeon (see `buildDungeon`): floors, walls and lava. `lava` flickers it. */
export function createDungeonMeshes(GFX, built) {
  const group = new GFX.Group();
  group.name = 'dungeon';

  const geometry = (parts) => {
    const g = new GFX.BufferGeometry();
    g.setAttribute('position', new GFX.BufferAttribute(parts.position, 3));
    g.setAttribute('normal', new GFX.BufferAttribute(parts.normal, 3));
    g.setAttribute('color', new GFX.BufferAttribute(parts.color, 3));
    g.setAttribute('uv', new GFX.BufferAttribute(parts.uv, 2));
    g.computeBoundingSphere();
    return g;
  };

  const stone = stoneTexture(GFX);
  const brick = brickTexture(GFX);
  const tops = new GFX.Mesh(geometry(built.tops), new GFX.MeshPhysicalMaterial({
    name: 'flagstones', vertexColors: true, map: stone.map, bumpMap: stone.bump, bumpScale: 2.2,
    roughness: 0.82, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.5,
  }));
  const walls = new GFX.Mesh(geometry(built.walls), new GFX.MeshStandardMaterial({
    name: 'bricks', vertexColors: true, map: brick.map, bumpMap: brick.bump, bumpScale: 2.5, roughness: 0.9,
  }));
  for (const m of [tops, walls]) {
    m.receiveShadow = true;
    m.castShadow = true;
    m.frustumCulled = false;
    group.add(m);
  }
  let lavaSurface = null;
  if (built.lava.position.length) {
    lavaSurface = createLavaSurface(GFX, geometry(built.lava));
    group.add(lavaSurface.mesh);
  }
  return {
    group,
    /** Slimey's lava (lavapit.js): its melt moves and glints. */
    update(time) {
      if (lavaSurface) lavaSurface.update(time);
    },
  };
}

/**
 * A flame tongue: a smooth teardrop, round at the base and drawn out to a point, `h` tall and `w` across.
 * `lean` bends the tip sideways a little so a tongue is never a symmetric cone.
 */
function flameGeometry(GFX, w, h, segments = 14) {
  const points = [];
  const rings = 12;
  for (let i = 0; i <= rings; i++) {
    const u = i / rings;
    // Fullest low down, narrowing in an S to a fine tip.
    const r = w * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.9) * (1 - 0.25 * u);
    points.push(new GFX.Vector2(Math.max(r, i === rings ? 0 : 0.0005), u * h));
  }
  return new GFX.LatheGeometry(points, segments);
}

/**
 * The torches: a turned-iron stand with a flared brazier bowl on each wall top, a pitch-wrapped
 * brand in it on a bed of coals, and a flame of three layered tongues (orange, yellow, white-hot)
 * with embers rising off it and a halo round it, all flickering. Returns where each flame is, for
 * the lights that follow the die about (`stage.js`).
 */
export function createTorches(GFX, dungeon) {
  const group = new GFX.Group();
  group.name = 'torches';
  const iron = new GFX.MeshStandardMaterial({ name: 'sconce', color: new GFX.Color('#34312e'), roughness: 0.42, metalness: 0.9 });
  const bronze = new GFX.MeshStandardMaterial({ name: 'sconce-band', color: new GFX.Color('#8a6a3c'), roughness: 0.35, metalness: 0.95 });
  const pitch = new GFX.MeshStandardMaterial({ name: 'brand', color: new GFX.Color('#1c1511'), roughness: 0.95, metalness: 0 });
  const rope = new GFX.MeshStandardMaterial({ name: 'brand-wrap', color: new GFX.Color('#6b5638'), roughness: 0.9, metalness: 0 });
  const coalMaterial = new GFX.MeshBasicMaterial({ name: 'coals', color: new GFX.Color('#ff5a14'), toneMapped: false });
  // Ordinary alpha blending, so the layers keep their colors and stack from orange to white-hot (additive ones blow out to white).
  const tongue = (name, color, opacity) => new GFX.MeshBasicMaterial({
    name, color: new GFX.Color(color), transparent: true, opacity, toneMapped: false, depthWrite: false, side: GFX.DoubleSide,
  });
  const outer = tongue('flame', '#ff4a0c', 0.6);
  const middle = tongue('flame-mid', '#ff9a22', 0.8);
  const inner = tongue('flame-core', '#ffe28a', 0.9);
  const emberMaterial = new GFX.MeshBasicMaterial({ name: 'ember', color: new GFX.Color('#ffa040'), toneMapped: false });
  const halo = glowTexture(GFX).map;
  const haloMaterial = halo ? new GFX.SpriteMaterial({ name: 'halo', map: halo, color: new GFX.Color('#ffb070'), blending: GFX.AdditiveBlending, depthWrite: false, opacity: 0.7 }) : null;

  // The stand: a lathe-turned post with a foot, collars and a swell, then the bowl.
  const V = (r, y) => new GFX.Vector2(r, y);
  const standGeometry = new GFX.LatheGeometry([
    V(0.0, 0), V(0.085, 0), V(0.085, 0.025), V(0.05, 0.05), V(0.04, 0.07), V(0.04, 0.12), V(0.058, 0.14), V(0.058, 0.155),
    V(0.04, 0.17), V(0.034, 0.22), V(0.04, 0.26), V(0.052, 0.285), V(0.036, 0.305), V(0.03, 0.32),
  ], 16);
  const collarGeometry = new GFX.TorusGeometry(0.046, 0.011, 8, 18);
  const bowlGeometry = new GFX.LatheGeometry([
    V(0.0, 0.0), V(0.03, 0.0), V(0.075, 0.025), V(0.115, 0.07), V(0.14, 0.12), V(0.152, 0.165), V(0.158, 0.185),
    V(0.15, 0.195), V(0.138, 0.19), V(0.13, 0.17), V(0.118, 0.125), V(0.085, 0.085), V(0.05, 0.06), V(0.0, 0.05),
  ], 20);
  const lipGeometry = new GFX.TorusGeometry(0.152, 0.012, 8, 28);
  const prongGeometry = new GFX.CylinderGeometry(0.009, 0.014, 0.17, 6);
  const brandGeometry = new GFX.CylinderGeometry(0.052, 0.04, 0.2, 12);
  const wrapGeometry = new GFX.TorusGeometry(0.048, 0.008, 6, 14);
  const coalGeometry = new GFX.IcosahedronGeometry(0.028, 0);
  const emberGeometry = new GFX.IcosahedronGeometry(0.009, 0);
  const tongues = [
    { order: 2, geo: flameGeometry(GFX, 0.105, 0.36), mat: outer, y: 0.0, h: 1.0, lean: 0.0, rate: 1.0 },
    { order: 3, geo: flameGeometry(GFX, 0.07, 0.27), mat: middle, y: 0.01, h: 1.0, lean: 0.0, rate: 1.3 },
    { order: 4, geo: flameGeometry(GFX, 0.038, 0.17), mat: inner, y: 0.01, h: 1.0, lean: 0.0, rate: 1.7 },
    // Two smaller licks off the side, so the outline is never a single cone.
    { order: 2, geo: flameGeometry(GFX, 0.045, 0.2), mat: outer, y: 0.0, h: 1.0, lean: 0.065, rate: 1.9, off: [0.05, 0.02] },
    { order: 2, geo: flameGeometry(GFX, 0.04, 0.17), mat: outer, y: 0.0, h: 1.0, lean: -0.06, rate: 2.3, off: [-0.04, -0.04] },
  ];
  const N_EMBERS = 7;

  const flames = dungeon.torches.map(({ x, z }, i) => {
    const c = dungeon.cell(x, z);
    const y = c ? Math.max(...c.h) : 0;
    const torch = new GFX.Group();
    torch.position.set(x + 0.5, y, z + 0.5);
    const post = new GFX.Mesh(standGeometry, iron);
    for (const cy of [0.115, 0.285]) {
      const collar = new GFX.Mesh(collarGeometry, bronze);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = cy;
      torch.add(collar);
    }
    const bowl = new GFX.Mesh(bowlGeometry, iron);
    bowl.position.y = 0.32;
    bowl.material.side = GFX.DoubleSide;
    const lip = new GFX.Mesh(lipGeometry, bronze);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 0.32 + 0.19;
    torch.add(post, bowl, lip);
    // Three prongs holding the brand.
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      const prong = new GFX.Mesh(prongGeometry, iron);
      prong.position.set(Math.cos(a) * 0.07, 0.32 + 0.2, Math.sin(a) * 0.07);
      prong.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
      torch.add(prong);
    }
    // The brand: a pitch-soaked head bound with rope, rising out of the coals.
    const brand = new GFX.Mesh(brandGeometry, pitch);
    brand.position.y = 0.32 + 0.2;
    torch.add(brand);
    for (let k = 0; k < 4; k++) {
      const wrap = new GFX.Mesh(wrapGeometry, rope);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.y = 0.32 + 0.12 + k * 0.045;
      wrap.scale.setScalar(1 - k * 0.04);
      torch.add(wrap);
    }
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const coal = new GFX.Mesh(coalGeometry, coalMaterial);
      coal.position.set(Math.cos(a) * 0.09 * (k % 2 ? 1 : 0.6), 0.32 + 0.17 + (k % 3) * 0.01, Math.sin(a) * 0.09 * (k % 2 ? 1 : 0.6));
      coal.scale.set(1, 0.7, 1);
      coal.rotation.set(k, k * 2, 0);
      torch.add(coal);
    }
    post.castShadow = bowl.castShadow = true;

    const fire = new GFX.Group();
    fire.position.y = 0.32 + 0.3;
    const parts = tongues.map((t) => {
      const m = new GFX.Mesh(t.geo, t.mat);
      m.position.set(t.off?.[0] ?? 0, t.y, t.off?.[1] ?? 0);
      m.renderOrder = t.order;
      fire.add(m);
      return { mesh: m, t };
    });
    torch.add(fire);
    const embers = Array.from({ length: N_EMBERS }, (_, k) => {
      const e = new GFX.Mesh(emberGeometry, emberMaterial);
      fire.add(e);
      return { mesh: e, phase: k / N_EMBERS, drift: (k * 2.399) % (Math.PI * 2) };
    });
    if (haloMaterial) {
      const glow = new GFX.Sprite(haloMaterial);
      glow.position.y = 0.32 + 0.36;
      glow.scale.set(1.5, 1.5, 1);
      torch.add(glow);
    }
    group.add(torch);
    return { fire, parts, embers, at: [x + 0.5, y + 0.6, z + 0.5], seed: i * 1.91 };
  });
  return {
    group,
    flames: flames.map((f) => f.at),
    update(time) {
      for (const f of flames) {
        const t = time * 9 + f.seed;
        for (const { mesh, t: spec } of f.parts) {
          const r = t * spec.rate;
          const k = 1 + 0.2 * Math.sin(r) + 0.1 * Math.sin(r * 2.7 + 1) + 0.05 * Math.sin(r * 5.3 + 2);
          mesh.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
          mesh.rotation.z = spec.lean + Math.sin(r * 0.7) * 0.13;
          mesh.rotation.x = Math.sin(r * 0.55 + 1.3) * 0.1;
          mesh.rotation.y = r * 0.3;
        }
        // Embers: each rises, drifting and shrinking, and starts again.
        for (const e of f.embers) {
          const u = (time * 0.55 + e.phase) % 1;
          e.mesh.position.set(Math.cos(e.drift) * 0.05 * u + Math.sin(t * 0.4 + e.drift) * 0.02, 0.05 + u * 0.6, Math.sin(e.drift) * 0.05 * u);
          e.mesh.scale.setScalar(Math.max(0.01, 1 - u * u) * (0.7 + 0.5 * Math.sin(t + e.drift)));
        }
      }
    },
  };
}

/** How bright a torch is at `time`, for the real lights that stand in for the nearest ones. */
export function flicker(time, seed = 0) {
  const t = time * 9 + seed;
  return 1 + 0.12 * Math.sin(t) + 0.07 * Math.sin(t * 2.7 + 1) + 0.05 * Math.sin(t * 5.1 + 2);
}

/**
 * The stairs down: a ring of runes turning slowly on the exit floor, and a
 * stone arch over the side the dungeon comes in from, with a lamp on each
 * post. Returns null if the level has no exit.
 */
export function createExit(GFX, dungeon, { last = false } = {}) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y = -Infinity;
  for (let z = 0; z < dungeon.rows; z++) {
    for (let x = 0; x < dungeon.cols; x++) {
      const c = dungeon.cell(x, z);
      if (c?.kind !== 'exit') continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1);
      z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1);
      y = Math.max(y, ...c.h);
    }
  }
  if (!Number.isFinite(y)) return null;

  const group = new GFX.Group();
  group.name = 'exit';

  const runes = runeTexture(GFX).map;
  const ring = new GFX.Mesh(
    new GFX.PlaneGeometry(1, 1),
    new GFX.MeshBasicMaterial({ name: 'runes', map: runes, color: new GFX.Color(runes ? '#ffffff' : '#4ab8ff'), transparent: true, depthWrite: false, toneMapped: false }),
  );
  const size = Math.min(x1 - x0, z1 - z0) * 0.95;
  ring.scale.set(size, size, 1);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set((x0 + x1) / 2, y + 0.02, (z0 + z1) / 2);
  group.add(ring);

  // Which side the dungeon comes in from: the one with the most floor next to it.
  const count = (cells) => cells.filter(([x, z]) => {
    const c = dungeon.cell(x, z);
    return c && c.kind !== 'exit' && c.kind !== 'wall';
  }).length;
  const span = (a, b, f) => Array.from({ length: b - a }, (_, i) => f(a + i));
  const side = [
    { n: count(span(x0, x1, (x) => [x, z0 - 1])), along: 'x', at: z0 },
    { n: count(span(x0, x1, (x) => [x, z1])), along: 'x', at: z1 },
    { n: count(span(z0, z1, (z) => [x0 - 1, z])), along: 'z', at: x0 },
    { n: count(span(z0, z1, (z) => [x1, z])), along: 'z', at: x1 },
  ].sort((a, b) => b.n - a.n)[0];
  const [from, to] = side.along === 'x' ? [x0, x1] : [z0, z1];
  const width = to - from;
  const height = 2.4;
  const stone = stoneTexture(GFX);
  const block = new GFX.MeshStandardMaterial({ name: 'arch', color: new GFX.Color('#9a958c'), map: stone.map, bumpMap: stone.bump, bumpScale: 2, roughness: 0.85 });
  const glow = new GFX.MeshStandardMaterial({ name: 'arch-lamp', color: new GFX.Color('#6fd0ff'), emissive: new GFX.Color('#4ab8ff'), emissiveIntensity: 1.8 });
  const sign = archSign(GFX, width, last ? 'OUT' : 'DOWN');
  const face = new GFX.MeshStandardMaterial({ name: 'arch-sign', color: new GFX.Color('#ffffff'), map: sign, roughness: 0.6, emissive: new GFX.Color('#ffffff'), emissiveIntensity: 0.1 });
  const place = (mesh, a, up) => {
    if (side.along === 'x') mesh.position.set(a, up, side.at);
    else mesh.position.set(side.at, up, a);
  };
  const lintel = side.along === 'x'
    ? new GFX.Mesh(new GFX.BoxGeometry(width + 0.5, 0.5, 0.4), [block, block, block, block, face, face])
    : new GFX.Mesh(new GFX.BoxGeometry(0.4, 0.5, width + 0.5), [face, face, block, block, block, block]);
  place(lintel, from + width / 2, y + height + 0.25);
  group.add(lintel);
  for (const a of [from + 0.2, to - 0.2]) {
    const post = new GFX.Mesh(new GFX.BoxGeometry(0.4, height, 0.4), block);
    place(post, a, y + height / 2);
    const lamp = new GFX.Mesh(new GFX.SphereGeometry(0.12, 16, 12), glow);
    place(lamp, a, y + height + 0.66);
    group.add(post, lamp);
  }
  group.traverse((o) => { if (o.isMesh && o !== ring) { o.castShadow = true; o.receiveShadow = true; } });
  return {
    group,
    at: [(x0 + x1) / 2, y, (z0 + z1) / 2],
    update(time) {
      ring.rotation.z = time * 0.25;
      ring.material.opacity = 0.75 + 0.25 * Math.sin(time * 2);
    },
  };
}

/** The sign over the arch: an arrow and a word, carved and lit blue. */
function archSign(GFX, width, word) {
  if (typeof document === 'undefined') return null;
  const h = 128, w = Math.round((h * (width + 0.5)) / 0.5);
  const [c, ctx] = canvas(w, h);
  ctx.fillStyle = '#5a564f';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#9fe1ff';
  ctx.shadowColor = '#4ab8ff';
  ctx.shadowBlur = 16;
  ctx.font = `800 ${Math.round(h * 0.62)}px ui-monospace, "SF Mono", Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(word === 'OUT' ? `▲ ${word} ▲` : `▼ ${word} ▼`, w / 2, h * 0.54);
  return texture(GFX, c);
}
