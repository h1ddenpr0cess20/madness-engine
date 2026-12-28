/**
 * The two of them: Angst, as he is, on a cruiser; and Angst in negative, on a chopper. Each has a greatsword in his right hand and the bars in
 * his left. `pose` puts one of them anywhere on the road, at any speed, with his sword anywhere he can reach, from what it is told alone.
 */
import * as GFX from 'madness-engine/gfx';
import { createShonen } from 'madness-engine/people/shonen.js';
import * as ANGST from 'madness-engine/people/shonen/angst_male.js';
import { createMotorcycle } from 'madness-engine/vehicles/motorcycles';
import { createRegularGreatsword } from 'madness-engine/weapons/variants.js';
import { add, clamp, cross, dot, HOLDS, lerp, SHOULDER, sub, SWORD, unit } from './holds.js';
import { mix } from './sums.js';

const LOOKS = {
  /** As he is. */
  black: { tones: {}, kind: 'cruiser', design: { palette: 'midnight oil', scheme: 'plain', name: 'Angst', plateText: 'ANGST', colors: { body: '#7a7a7a', panel: '#7a7a7a', stripe: '#111111', bags: '#101010', seat: '#101010', lettering: '#f4f4f4', piping: '#101010' }, tires: 'black' }, blade: '#101012', hilt: '#e8e8e8', grip: '#101012', ribbon: '#0c0c0c' },
  /** And as he is not. */
  white: { tones: { hair: 'white', gi: 'white', pants: 'dark', boots: 'white' }, kind: 'chopper', design: { palette: 'police line', scheme: 'plain', name: '', plateText: 'TSGNA', colors: { body: '#f4f4f4', panel: '#f4f4f4', stripe: '#777777', frame: '#f0f0f0', seat: '#6f6f6f' }, bars: 'zed', wheels: 'solid', tires: 'black', metal: 'chrome', gear: { sissybar: true, plate: true } }, blade: '#ffffff', hilt: '#ffffff', grip: '#777777', ribbon: '#ffffff' },
};
const RIBBON = { n: 30, long: 0.95, wide: 0.034 };

export async function createRider(name) {
  const look = LOOKS[name], him = createShonen(GFX, { figure: ANGST, drawing: 'manga', design: Object.keys(look.tones).length ? { tones: look.tones } : {} }), bike = await createMotorcycle(GFX, look.kind, look.design), sword = createRegularGreatsword(GFX), all = new GFX.Group();
  // Flat black, or flat white, all of it.
  sword.group.traverse((o) => { if (!o.isMesh) return; const c = /blade/.test(o.name) ? look.blade : /leather/.test(o.name) ? look.grip : look.hilt; o.material = new GFX.MeshStandardMaterial({ name: o.name, color: new GFX.Color(c), side: GFX.DoubleSide }); });
  // A strip of cloth tied at the end of the grip. It goes where the wind has it.
  const strip = new GFX.BufferGeometry(), P = new GFX.BufferAttribute(new Float32Array((RIBBON.n + 1) * 6), 3), N = new GFX.BufferAttribute(new Float32Array((RIBBON.n + 1) * 6), 3), I = [];
  for (let i = 0; i < RIBBON.n; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  strip.setAttribute('position', P); strip.setAttribute('normal', N); strip.setAttribute('uv', new GFX.BufferAttribute(new Float32Array((RIBBON.n + 1) * 4), 2)); strip.setIndex(I);
  const ribbon = new GFX.Mesh(strip, new GFX.MeshStandardMaterial({ name: 'ribbon', color: new GFX.Color(look.ribbon), side: GFX.DoubleSide })); ribbon.name = 'ribbon'; ribbon.frustumCulled = false; sword.group.add(ribbon);
  all.add(him.group, bike.group); him.pose({ clip: 'idle', time: 0 }); him.hold(sword); him.ride(bike);

  const V = new GFX.Vector3(), M = new GFX.Matrix4(), k = him.skeleton, headAt = k.pivots[k.index.get('head')];
  const world = (o, p) => V.set(...p).applyMatrix4(o.matrixWorld).toArray(), turned = (o, d) => sub(world(o, d), world(o, [0, 0, 0]));
  let blade = null, last = null;
  /** His right shoulder in the saddle, in the machine's space; and `hold` (as HOLDS has them) in the world. */
  const shoulder = SHOULDER[name], inWorld = (h) => { bike.group.updateMatrixWorld(true); return { at: world(bike.machine, add(shoulder, h.from)), dir: unit(turned(bike.machine, h.dir)), edge: turned(bike.machine, h.edge) }; };

  /**
   * `state`: { speed (m/s), lean, foot (0 to 1, down on the road), squat, dive, steer }, `hold` where the sword is
   * (as HOLDS has it), `turns` of his own on top (by bone), `lids`, `gaze`, `time` (s), `wind` (0 to 1).
   */
  function pose({ speed = 0, lean = 0, foot = 0, squat = 0.22, dive = 0.13, steer = 0, hold = HOLDS.up, turns = {}, lids = 0, gaze, time = 0, wind = clamp(speed / 24), keys = {} }) {
    Object.assign(bike.state, { x: 0, z: 0, heading: 0, speed, lean, foot, stand: 0, front: dive, rear: squat, turn: 0, steer, throttle: 0, brake: 0 });
    bike.update(0); bike.group.updateMatrixWorld(true);
    blade = inWorld(hold);
    him.pose({ clip: 'idle', time, turns, gaze, keys: { blink: lids, speak: 0, ...keys }, mounted: () => {
      him.group.updateMatrixWorld(true); M.copy(him.group.matrixWorld).invert();
      const local = (p) => V.set(...p).applyMatrix4(M).toArray(), o = local([0, 0, 0]), way = (d) => unit(sub(local(d), o));
      const at = local(blade.at), Y = way(blade.dir), e = way(blade.edge), X = unit(add(e, Y, -dot(e, Y))), Z = cross(X, Y), root = add(at, Y, -SWORD.fist);
      return { R: { at, along: Y, out: X, ease: true, firm: true, place: [X[0], Y[0], Z[0], root[0], X[1], Y[1], Z[1], root[1], X[2], Y[2], Z[2], root[2]] } };
    } });
    him.group.updateMatrixWorld(true);
    last = { speed, time, wind };
    blow(wind, time); fly();
    // (The blade is one flat black, or one flat white, whichever way it is turned.)
    sword.group.traverse((o) => { if (/blade|ribbon/.test(o.name) && o.material.uniforms?.uShaded) o.material.uniforms.uShaded.value = 0; });
  }

  /** Puts him, held as he is, at (x, z), pointed at `heading` (radians; 0 is toward +z), his wheels turned as far as `rolled` meters takes them. */
  function move({ x = 0, z = 0, heading = 0, rolled = 0 }) { all.position.set(x, 0, z); all.rotation.set(0, heading, 0); bike.work({ wheels: { front: rolled / bike.info.front.at[1], rear: rolled / bike.info.rear.at[1] } }); all.updateMatrixWorld(true); }

  /** His hair, in the wind: what hangs lowest is carried farthest, round his head and back. */
  function blow(wind, time) {
    if (wind < 0.01) return;
    const c = k.point('head', add(headAt, [0, 0.075, 0.005])), beat = Math.floor(time * 15);
    for (const p of him.parts) {
      if (!p.hair || !p.mesh.visible) continue;
      for (const A of [p.position, p.line?.position]) { if (!A) continue; const a = A.array; for (let i = 0; i < a.length; i += 3) {
        const r = [a[i] - c[0], a[i + 1] - c[1], a[i + 2] - c[2]], l = Math.hypot(...r) || 1, w = clamp((0.105 - r[1]) / 0.20) ** 1.4 * clamp((l - 0.075) / 0.04); if (w <= 0) continue;
        const n = r.map((q) => q / l), into = Math.min(0, -n[2]), f = Math.sin(beat * 2.4 + r[0] * 38 + r[1] * 17) * 0.35, by = wind * w * 0.085;
        // (Along him, never into him.)
        a[i] += by * (-n[0] * into * -1.1 + f * 0.5); a[i + 1] += by * (0.42 - n[1] * into + f * 0.4); a[i + 2] += by * (-1 - n[2] * into);
      } A.needsUpdate = true; }
    }
  }
  /** `p` moved, if it has to be, to go round him and not through him: he is a post, from his hips to the top of his head. */
  function round(p, foot, top) {
    const f = clamp((p[1] - foot[1]) / (top[1] - foot[1])), x = p[0] - mix(foot[0], top[0], f), z = p[2] - mix(foot[2], top[2], f), far = Math.hypot(x, z), R = mix(0.27, 0.19, f), over = Math.max(0, p[1] - top[1] - 0.05);
    if (far >= R || over > 0.12) return p;
    // (By his right, where the sword is.)
    return [mix(foot[0], top[0], f) - Math.sqrt(R * R - Math.min(R * R, z * z)), p[1], p[2]];
  }
  /** `p`, laid over the ball at the end of the grip (its middle at `ball`) if it would go through it. */
  function over(p, ball) { const d = sub(p, ball), l = Math.hypot(...d); return l >= 0.037 ? p : add(ball, unit(add(d, [-0.5, 0, -0.9], 0.012 + 0.03 * (1 - l / 0.037))), 0.037); }
  /** The cloth: straight out behind him at speed, and down when he stands. */
  function fly() {
    const { speed, time } = last, q = clamp(speed / 14), way = unit([-0.10 * (1 - q) - 0.06 * q, -(1 - q) - 0.06, -q]), side = unit(cross(way, [0.2, 1, 0.1])), up = cross(side, way), s = Math.floor(time * 15) / 15;
    sword.group.updateMatrixWorld(true); M.copy(sword.group.matrixWorld).invert(); const from = add(blade.at, blade.dir, 0.062 - SWORD.fist), ball = add(blade.at, blade.dir, 0.027 - SWORD.fist), foot = k.point('hips', k.pivots[k.index.get('hips')]), top = k.point('head', add(headAt, [0, 0.10, 0.01]));
    for (let i = 0; i <= RIBBON.n; i++) {
      const t = i / RIBBON.n, a = 0.16 * t * (0.25 + q), wave = Math.sin(t * 9 - s * (6 + 30 * q)) * a, other = Math.sin(t * 6 - s * (4 + 19 * q) + 1) * a * 0.7, c = over(round(add(add(add(from, way, t * RIBBON.long * (1 - 0.12 * q)), up, wave), side, other), foot, top), ball), across = unit(add(up, side, Math.sin(t * 5 - s * 9) * 0.7)), w = RIBBON.wide * (0.45 + 0.55 * t) * (i === RIBBON.n ? 0.75 : 1);
      for (const m of [0, 1]) { const v = V.set(...add(c, across, (m - 0.5) * 2 * w)).applyMatrix4(M); P.setXYZ(i * 2 + m, v.x, v.y, v.z); N.setXYZ(i * 2 + m, 0, 0, 1); }
    }
    P.needsUpdate = N.needsUpdate = true;
  }
  const api = {
    name, him, bike, sword, all, pose, move, shoulder,
    /** Along his sword, from his fist (m), in the world; and `out` to its edge. */
    along: (d, out = 0) => world(sword.group, [out, SWORD.fist + d, 0]),
    get tip() { return world(sword.group, [0, SWORD.to, 0]); },
    /** A place on one of his bones, `d` from its joint, in the world. */
    bone: (b, d = [0, 0, 0]) => world(him.group, k.point(b, add(k.pivots[k.index.get(b)], d))),
    /** And on his machine. */
    on: (p) => world(bike.machine, p),
    /** The middle of what is called `name` on him or his machine, in the world. */
    middle(re) {
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], see = (p) => p.forEach((v, i) => { lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); });
      all.traverse((o) => { if (!o.isMesh || !o.visible || !re.test(o.name) || / (ink|line|again)$/.test(o.name)) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 7) see(V.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray()); });
      return lerp(lo, hi, 0.5);
    },
  };
  return api;
}
