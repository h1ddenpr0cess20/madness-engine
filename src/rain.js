/**
 * Rain and spray that are seen by the light they catch: hardly there in the dark, bright where a street lamp or a headlight shines through them toward
 * whoever is looking. (The rain of effects.js is lines of one color, for a course seen from far off.)
 *
 *     const rain = createRain(GFX, scene, { ground: 0, wind: [1.5, 0, 0.4] });
 *     const spray = createSpray(GFX, scene);
 *     // every frame, once the lamps are where they are:
 *     spray.emit({ at: [x, 0.1, z], velocity: [0, 1, -3], count: 2 });   // off a wheel
 *     rain.update(dt, camera); spray.update(dt, camera);
 *
 * Both look at the scene's own point and spot lights, and need nothing said about them. Meters, and seconds.
 */

/** What rain is unless it is said otherwise: a steady one, round the camera. */
export const RAINFALL = Object.freeze({ drops: 2600, reach: 14, height: 9, speed: 8.5, wind: [0.8, 0, 0.3], shutter: 1 / 48, width: 0.0022, splashes: 420, splashReach: 9, gather: 0.055 });

/** The scene's lamps as rows of numbers, for `lightOn`: what is off, or hidden, is left out. */
export function lampsOf(scene) {
  const lamps = [];
  const visit = (o) => {
    if (o.visible === false) return;
    if ((o.isPointLight || o.isSpotLight) && o.intensity > 0) {
      const e = o.matrixWorld.elements, { r, g, b } = o.color, lamp = { x: e[12], y: e[13], z: e[14], r: r * o.intensity, g: g * o.intensity, b: b * o.intensity, distance: o.distance, decay: o.decay, spot: false, ax: 0, ay: 0, az: 0, edge: 0, whole: 0 };
      if (o.isSpotLight) {
        const t = o.target.matrixWorld.elements, x = t[12] - lamp.x, y = t[13] - lamp.y, z = t[14] - lamp.z, l = Math.hypot(x, y, z) || 1;
        Object.assign(lamp, { spot: true, ax: x / l, ay: y / l, az: z / l, edge: Math.cos(o.angle), whole: Math.cos(o.angle * (1 - o.penumbra)) });
      }
      lamps.push(lamp);
    }
    for (const c of o.children) visit(c);
  };
  visit(scene);
  return lamps;
}

/** The light that a drop at (x, y, z) throws to an eye at (ex, ey, ez), in `out` [r, g, b]: most of it onward, the way it was going, as water does. */
export function lightOn(lamps, x, y, z, ex, ey, ez, out, forward = 0.6) {
  out[0] = out[1] = out[2] = 0;
  const vx = ex - x, vy = ey - y, vz = ez - z, v = Math.hypot(vx, vy, vz) || 1, g = forward, g2 = g * g;
  for (const l of lamps) {
    const dx = x - l.x, dy = y - l.y, dz = z - l.z, d2 = Math.max(0.04, dx * dx + dy * dy + dz * dz);
    if (l.distance > 0 && d2 >= l.distance * l.distance) continue;
    const d = Math.sqrt(d2);
    let k = l.decay === 2 ? 1 / d2 : d ** -l.decay;
    if (l.distance > 0) { const q = d2 / (l.distance * l.distance), w = 1 - q * q; k *= w * w; }
    if (l.spot) {
      const c = (dx * l.ax + dy * l.ay + dz * l.az) / d;
      if (c <= l.edge) continue;
      if (c < l.whole) { const t = (c - l.edge) / (l.whole - l.edge); k *= t * t * (3 - 2 * t); }
    }
    const c = (dx * vx + dy * vy + dz * vz) / (d * v), m = 1 + g2 - 2 * g * c;
    k *= (1 - g2) / (m * Math.sqrt(m));
    out[0] += l.r * k; out[1] += l.g * k; out[2] += l.b * k;
  }
  return out;
}

const groundOf = (ground) => (ground === null || ground === undefined ? () => null : typeof ground === 'number' ? () => ground : typeof ground === 'function' ? ground : (x, z) => ground.heightAt(x, z));

/** Many quads in one mesh, their corners and colors set every frame. */
function quads(GFX, name, count, { map = null, additive = true } = {}) {
  const position = new GFX.BufferAttribute(new Float32Array(count * 12), 3), color = new GFX.BufferAttribute(new Float32Array(count * 16), 4), index = new Uint32Array(count * 6), g = new GFX.BufferGeometry();
  for (let i = 0; i < count; i++) index.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
  g.setAttribute('position', position); g.setAttribute('color', color); g.setIndex(new GFX.BufferAttribute(index, 1));
  if (map) { const uv = new Float32Array(count * 8); for (let i = 0; i < count; i++) uv.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8); g.setAttribute('uv', new GFX.BufferAttribute(uv, 2)); }
  const material = new GFX.MeshBasicMaterial({ name, map, vertexColors: true, transparent: true, depthWrite: false, side: GFX.DoubleSide, ...(additive ? { blending: GFX.AdditiveBlending } : {}) }), mesh = new GFX.Mesh(g, material);
  mesh.name = name; mesh.frustumCulled = false; mesh.renderOrder = 5;
  return { mesh, P: position.array, C: color.array, send(used) { position.needsUpdate = color.needsUpdate = true; g.setDrawRange(0, used * 6); }, dispose() { g.dispose(); material.dispose(); map?.dispose(); } };
}

/** How wide a pixel is a unit away, or thereabouts. */
const pixelOf = (camera) => (2 * Math.tan(((camera.fov ?? 40) * Math.PI) / 360)) / 1080;

/**
 * @param {object} GFX the engine
 * @param {object} scene where it falls, and whose lamps it catches
 * @param {object} [options] any of RAINFALL's, and
 *   - `ground`: what it lands on: a height, `(x, z) => height`, or anything with `heightAt(x, z)`; null for nowhere
 *   - `under`: `(x, y, z) => true` where something keeps the rain off (a roof, a tunnel)
 *   - `ambient`: [r, g, b], the light it catches from no lamp
 * @returns {{ mesh, amount, wind, update(dt, camera), dispose() }} `amount`: how much of it falls, 0 to 1
 */
export function createRain(GFX, scene, { ground = 0, under = null, ambient = [0.01, 0.011, 0.014], random = Math.random, ...options } = {}) {
  const o = { ...RAINFALL, ...options }, heightAt = groundOf(ground), BEADS = 3, all = o.drops + o.splashes * BEADS, lot = quads(GFX, 'rain', all), { P, C } = lot, light = [0, 0, 0];
  const drops = Float32Array.from({ length: o.drops * 4 }, () => random());
  const splashes = Array.from({ length: o.splashes }, () => ({ x: 0, y: 0, z: 0, age: 1, life: 0, seed: 0, on: false }));
  const fallen = [0, 0, 0];
  scene.add(lot.mesh);
  const wrap = (v, size) => v - Math.floor(v / size) * size;
  let used = 0;
  /** A streak from a to b, `wide` across, brightest at a. */
  const streak = (ax, ay, az, bx, by, bz, eye, wide, share) => {
    let ux = bx - ax, uy = by - ay, uz = bz - az, vx = eye.x - ax, vy = eye.y - ay, vz = eye.z - az, sx = uy * vz - uz * vy, sy = uz * vx - ux * vz, sz = ux * vy - uy * vx;
    const l = (wide * 0.5) / (Math.hypot(sx, sy, sz) || 1); sx *= l; sy *= l; sz *= l;
    const i = used * 12, c = used * 16; used++;
    P[i] = ax - sx; P[i + 1] = ay - sy; P[i + 2] = az - sz; P[i + 3] = ax + sx; P[i + 4] = ay + sy; P[i + 5] = az + sz;
    P[i + 6] = bx - sx; P[i + 7] = by - sy; P[i + 8] = bz - sz; P[i + 9] = bx + sx; P[i + 10] = by + sy; P[i + 11] = bz + sz;
    for (let k = 0; k < 4; k++) { C[c + k * 4] = light[0]; C[c + k * 4 + 1] = light[1]; C[c + k * 4 + 2] = light[2]; C[c + k * 4 + 3] = k < 2 ? share : share * 0.25; }
  };
  return {
    mesh: lot.mesh, amount: 1, wind: [...o.wind],
    update(dt, camera) {
      used = 0;
      const lamps = lampsOf(scene), eye = { x: camera.matrixWorld.elements[12], y: camera.matrixWorld.elements[13], z: camera.matrixWorld.elements[14] }, pixel = pixelOf(camera), size = o.reach * 2, [wx, wy, wz] = this.wind, n = Math.round(o.drops * Math.min(1, Math.max(0, this.amount)));
      fallen[0] += wx * dt; fallen[1] += (wy - o.speed) * dt; fallen[2] += wz * dt;
      // (More of the box ahead of the camera than behind it.)
      const e = camera.matrixWorld.elements, cx = eye.x - e[8] * o.reach * 0.6, cz = eye.z - e[10] * o.reach * 0.6;
      const lit = (x, y, z) => { lightOn(lamps, x, y, z, eye.x, eye.y, eye.z, light); for (let k = 0; k < 3; k++) light[k] = light[k] * o.gather + ambient[k]; };
      for (let i = 0; i < n; i++) {
        const fast = 0.85 + drops[i * 4 + 3] * 0.3, x = cx - o.reach + wrap(drops[i * 4] * size + fallen[0] - cx + o.reach, size), z = cz - o.reach + wrap(drops[i * 4 + 2] * size + fallen[2] - cz + o.reach, size), y = eye.y - o.height * 0.5 + wrap(drops[i * 4 + 1] * o.height + fallen[1] * fast - eye.y + o.height * 0.5, o.height), floor = heightAt(x, z);
        if ((floor !== null && y < floor) || under?.(x, y, z)) continue;
        const far = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
        // (One right before the lens would be a bar across the picture.)
        if (far < 0.8) continue;
        lit(x, y, z);
        // Never thinner than most of a pixel, but fainter by as much as it was widened, or it would break up into dots.
        const least = far * pixel * 0.9, wide = Math.max(o.width, least), t = o.shutter;
        streak(x, y, z, x - wx * t, y - (wy - o.speed * fast) * t, z - wz * t, eye, wide, Math.min(1, o.width / wide + 0.12) * Math.min(1, (far - 0.8) * 0.8));
      }
      for (const s of splashes) {
        s.age += dt;
        if (s.age >= s.life) {
          const a = random() * Math.PI * 2, r = Math.sqrt(random()) * o.splashReach, x = eye.x - e[8] * o.splashReach * 0.7 + Math.cos(a) * r, z = eye.z - e[10] * o.splashReach * 0.7 + Math.sin(a) * r, y = heightAt(x, z);
          Object.assign(s, { x, z, y: y ?? 0, age: s.life ? 0 : random() * 0.2, life: 0.13 + random() * 0.1, seed: random() * 100, on: y !== null && random() < this.amount && !under?.(x, y + 0.05, z) });
        }
        if (!s.on) continue;
        lit(s.x, s.y + 0.03, s.z);
        for (let k = 0; k < BEADS; k++) {
          const a = s.seed + k * 2.4, out = 0.25 + ((s.seed * (k + 3)) % 1) * 0.3, up = 0.75 + ((s.seed * (k + 7)) % 1) * 0.5, at = (t) => [s.x + Math.cos(a) * out * t, s.y + Math.max(0.002, up * t - 4.9 * t * t), s.z + Math.sin(a) * out * t], p = at(s.age), q = at(Math.max(0, s.age - 0.012)), far = Math.hypot(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z), wide = Math.max(0.0035, far * pixel);
          streak(...p, q[0], q[1] - 0.002, q[2], eye, wide, (1 - s.age / s.life) * Math.min(1, 0.0035 / wide + 0.1));
        }
      }
      lot.send(used);
    },
    dispose() { scene.remove(lot.mesh); lot.dispose(); },
  };
}

/** A soft round puff, uneven in the middle, as texels: white, and how much of it is there. */
export function puffTexels(size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = ((x + 0.5) / size) * 2 - 1, v = ((y + 0.5) / size) * 2 - 1, r = Math.hypot(u, v), ragged = 0.5 + 0.25 * Math.sin(u * 5.1 + v * 2.3 + Math.sin(v * 6.7) * 1.4) + 0.25 * Math.sin(v * 7.3 - u * 3.1 + Math.sin(u * 5.9) * 1.7), k = Math.max(0, 1 - r), i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = Math.round(255 * Math.min(1, k * k * (3 - 2 * k) * (0.45 + 0.75 * ragged)));
  }
  return data;
}

/**
 * Water thrown up fine: off a wheel, a skate, a boot in a puddle, a bow; or breath on a cold night. Soft puffs that spread, slow and thin away.
 *
 * @param {object} [options] `most` (240), the puffs there are at once; `gather`, how much light they catch; `ambient`; `color`
 * @returns {{ mesh, emit({ at, velocity, count, size, life, spread, thick }), update(dt, camera), clear(), dispose() }}
 */
export function createSpray(GFX, scene, { most = 240, gather = 0.05, ambient = [0.02, 0.022, 0.026], color = '#ffffff', drag = 2.2, gravity = 1.6, random = Math.random } = {}) {
  const map = new GFX.DataTexture(puffTexels(), 64, 64);
  map.needsUpdate = true;
  const lot = quads(GFX, 'spray', most, { map, additive: false }), { P, C } = lot, light = [0, 0, 0], own = new GFX.Color(color), puffs = [];
  scene.add(lot.mesh);
  return {
    mesh: lot.mesh,
    emit({ at, velocity = [0, 0.6, 0], count = 1, size = 0.12, life = 0.9, spread = 0.35, thick = 0.35 }) {
      for (let i = 0; i < count; i++) {
        if (puffs.length >= most) puffs.shift();
        const r = () => (random() - 0.5) * 2 * spread;
        puffs.push({ p: [...at], v: [velocity[0] + r(), velocity[1] + r(), velocity[2] + r()], size: size * (0.7 + random() * 0.6), age: 0, life: life * (0.6 + random() * 0.8), turn: random() * 6.3, thick });
      }
    },
    update(dt, camera) {
      const e = camera.matrixWorld.elements, lamps = puffs.length ? lampsOf(scene) : [], slow = Math.exp(-drag * dt);
      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i]; q.age += dt;
        if (q.age >= q.life) { puffs.splice(i, 1); continue; }
        q.v[1] -= gravity * dt;
        for (let k = 0; k < 3; k++) { q.v[k] *= slow; q.p[k] += q.v[k] * dt; }
      }
      // (The farthest first, since each hides a little of what is behind it.)
      const deep = (q) => (q.p[0] - e[12]) * e[8] + (q.p[1] - e[13]) * e[9] + (q.p[2] - e[14]) * e[10], order = [...puffs].sort((a, b) => deep(a) - deep(b));
      order.forEach((q, n) => {
        const t = q.age / q.life, grown = 0.6 + 2.2 * Math.sqrt(t), half = q.size * grown, c = Math.cos(q.turn + t) * half, s = Math.sin(q.turn + t) * half, i = n * 12, j = n * 16;
        lightOn(lamps, ...q.p, e[12], e[13], e[14], light, 0.45);
        [[-c + s, -s - c], [c + s, s - c], [-c - s, -s + c], [c - s, s + c]].forEach(([x, y], k) => {
          for (let a = 0; a < 3; a++) P[i + k * 3 + a] = q.p[a] + e[a] * x + e[4 + a] * y;
          C[j + k * 4] = (light[0] * gather + ambient[0]) * own.r; C[j + k * 4 + 1] = (light[1] * gather + ambient[1]) * own.g; C[j + k * 4 + 2] = (light[2] * gather + ambient[2]) * own.b;
          C[j + k * 4 + 3] = q.thick * (1 - t) * Math.min(1, t * 12, (0.9 / grown) ** 1.5);
        });
      });
      lot.send(order.length);
    },
    clear() { puffs.length = 0; lot.send(0); },
    dispose() { scene.remove(lot.mesh); lot.dispose(); },
  };
}
