/**
 * Who is on the page: Captain Claude, the heavy bag and the rope. `play(drill, beat, ...)` puts them where they are at a beat, worked out from the
 * score alone: every blow lands on its event, and every pass of the rope goes under his feet on one.
 */
import * as GFX from 'madness-engine/gfx';
import { createHero } from 'madness-engine/people/hero';
import { reach } from './limbs.js';
import { mix, hash } from './montage.js';
import { KIND } from 'madness-engine/print';

const TAU = 2 * Math.PI, clamp = (t) => Math.min(1, Math.max(0, t)), smooth = (a, b, t) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]);
export const BEAT = 0.5;
export const BAG = { at: [0, 1.32, 0.95], radius: 0.2, half: 0.55, hung: 4.6 };

/** The blows: `contact` how far through the move it lands, `with` what, `on` the way from the bag's middle to where, `push` the way the bag goes. */
export const BLOWS = {
  jab: { contact: 0.3, with: 'fistL', on: [0.1, 0, -1], push: [-0.1, 1] }, cross: { contact: 0.34, with: 'fistR', on: [-0.1, 0, -1], push: [0.1, 1] },
  hook: { contact: 0.36, with: 'fistL', on: [0.75, 0, -0.65], push: [-1, 0.5] }, uppercut: { contact: 0.36, with: 'fistR', on: [0, 0, -1], push: [0, 0.8] },
  roundhouse: { contact: 0.42, with: 'shinR', on: [-0.8, 0, -0.6], push: [1, 0.5] }, 'front-kick': { contact: 0.4, with: 'soleR', on: [0, 0, -1], push: [0, 1.2] },
  'side-kick': { contact: 0.42, with: 'soleL', on: [0, 0, -1], push: [0, 1.3] }, superman: { contact: 0.36, with: 'fistR', on: [0, 0, -1], push: [0, 1.4] },
};

/** The sun he trains for, drawn on the bag: uneven rays, as if cut by hand. */
function drawBag() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1024; c.height = 896;
  g.fillStyle = '#f4ecdc'; g.fillRect(0, 0, 1024, 896);
  g.fillStyle = '#141014'; for (const [y, h] of [[0, 84], [806, 90], [112, 12], [768, 12]]) g.fillRect(0, y, 1024, h);
  // Its eyelets, the seam up its back with the stitches either side, tape where it has split, and years of fists.
  g.fillStyle = '#f4ecdc'; for (let x = 32; x < 1024; x += 64) for (const y of [40, 852]) { g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill(); }
  g.fillStyle = '#141014'; for (const x of [250, 762]) { g.fillRect(x + 4, 124, 4, 644); for (let y = 136; y < 764; y += 22) { g.fillRect(x - 10, y, 9, 4); g.fillRect(x + 13, y + 8, 9, 4); } }
  for (const x of [170, 690]) { g.save(); g.translate(x + 85, 690); g.rotate(-0.07); g.fillStyle = '#141014'; g.fillRect(-104, -26, 208, 52); g.fillStyle = '#d2653f'; g.fillRect(-99, -21, 198, 42); g.restore(); }
  g.strokeStyle = '#141014'; g.lineCap = 'round'; for (let i = 0; i < 46; i++) { const x = hash(i) * 1024, y = 150 + hash(i + 50) * 590, a = hash(i + 90) * 0.9 - 0.45, l = 8 + 26 * hash(i + 70); g.lineWidth = 1.5 + 2.5 * hash(i + 30); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5, y + a * l + 5, x + l * Math.cos(a), y + l * Math.sin(a)); g.stroke(); }
  const map = new GFX.CanvasTexture(c), clean = g.getImageData(0, 0, 1024, 896);
  let was = null;
  return { map, turn(a) {
    a = Math.round(a * 200) / 200; if (a === was) return; was = a;
    g.putImageData(clean, 0, 0); g.fillStyle = '#d2653f';
    // Twice round it, so there is always one to see.
    for (const x of [0, 512, 1024]) { sunburst(g, x, 448, 236, a); }
    map.needsUpdate = true;
  } };
}
/** A burst of `n` blunt rays about (x, y). */
export function sunburst(g, x, y, r, turn = 0, n = 12, inner = 0.16) {
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = turn + ((i + 0.24 * (hash(i + 3) - 0.5)) / n) * TAU, long = r * (0.8 + 0.2 * hash(i * 7 + 1)), w = 0.34 / n * TAU, c = (v, q) => [x + Math.cos(v) * q, y + Math.sin(v) * q];
    g.moveTo(...c(a - w * 1.3, r * inner)); g.lineTo(...c(a - w * 0.62, long)); g.lineTo(...c(a + w * 0.5, long * 1.03)); g.lineTo(...c(a + w * 1.3, r * inner)); g.closePath();
  }
  g.moveTo(x + r * inner * 1.5, y); g.arc(x, y, r * inner * 1.5, 0, TAU); g.fill();
}

export async function createCaptain({ textureSize = 2048 } = {}) {
  const scene = new GFX.Scene(), hero = await createHero(GFX, { textureSize }), k = hero.skeleton, body = hero.group.children[0], v = new GFX.Vector3();
  scene.add(hero.group);
  hero.group.traverse((m) => {
    if (!m.isMesh) return;
    const name = m.material.name;
    // (The hair's soft edges are for a screen that can blend; here it is cut out.)
    m.userData.kind = m.name.endsWith(' edges') ? 0 : name.startsWith('Skin') ? KIND.skin : name.startsWith('Iris') ? KIND.eye : name.startsWith('Groom') ? KIND.hair : name.startsWith('Brows') ? KIND.brow : KIND.cloth;
    m.userData.bumps = name.startsWith('Suit') ? 1.6 : 1; m.userData.level = name.startsWith('Suit') ? 3.2 : name.startsWith('Skin') ? 2 : name.startsWith('Groom') ? 0.5 : 1.5;
    if (name.startsWith('Groom')) m.userData.bumps = 2.4;
    if (name.startsWith('Radiance')) m.userData.tint = [0.95, 0.9, 0.8];
  });

  // ——— The bag, on its chain, and the rope.
  const thing = (geometry, material, more = {}) => { const m = new GFX.Mesh(geometry, new GFX.MeshBasicMaterial(material)); Object.assign(m.userData, { kind: KIND.gear, ...more }); return m; };
  const swing = new GFX.Group(), bag = new GFX.Group(), chain = new GFX.Group(), art = drawBag(), black = { tint: [0.07, 0.06, 0.07] }, steel = { tint: [0.96, 0.93, 0.86] };
  swing.position.set(BAG.at[0], BAG.at[1] + BAG.hung, BAG.at[2]); scene.add(swing); swing.add(bag, chain);
  const { radius: R, half: H } = BAG, side = [[R, -H + 0.05], [R * 1.03, -H * 0.4], [R * 1.02, 0], [R, H * 0.5], [R, H - 0.05]];
  bag.add(thing(new GFX.LatheGeometry(side.map(([x, y]) => new GFX.Vector2(x, y)), 48), { map: art.map }));
  for (const s of [-1, 1]) bag.add(thing(new GFX.LatheGeometry([[R, s * (H - 0.05)], [R * 0.96, s * (H - 0.015)], [R * 0.85, s * H], [0.001, s * H]].map(([x, y]) => new GFX.Vector2(x, y)), 48), {}, black));
  bag.position.y = -BAG.hung;
  const link = new GFX.TorusGeometry(0.026, 0.0075, 6, 14);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { const a = (i / 4) * TAU + 0.785, u = j / 6, m = thing(link, {}, steel); m.position.set(Math.cos(a) * R * 0.9 * (1 - u), H + 0.02 + u * 0.26, Math.sin(a) * R * 0.9 * (1 - u)); m.rotation.set(0, -a + (j % 2) * 1.57, 0); m.scale.set(1, 1.35, 1); bag.add(m); }
  for (let i = 0; i < 74; i++) { const m = thing(link, {}, steel); m.position.y = -BAG.hung + H + 0.3 + i * 0.052; m.rotation.y = (i % 2) * 1.57; m.scale.set(1, 1.45, 1); chain.add(m); }
  const TURNS = 56, ROUND = 7, line = new GFX.BufferGeometry(), index = [];
  for (let i = 0; i < TURNS; i++) for (let j = 0; j < ROUND; j++) { const a = i * ROUND + j, b = i * ROUND + ((j + 1) % ROUND); index.push(a, b, a + ROUND, b, b + ROUND, a + ROUND); }
  line.setAttribute('position', new GFX.BufferAttribute(new Float32Array((TURNS + 1) * ROUND * 3), 3)); line.setAttribute('normal', new GFX.BufferAttribute(new Float32Array((TURNS + 1) * ROUND * 3), 3)); line.setAttribute('uv', new GFX.BufferAttribute(new Float32Array((TURNS + 1) * ROUND * 2), 2)); line.setIndex(new GFX.BufferAttribute(new Uint16Array(index), 1));
  const rope = thing(line, {}, { tint: [0.96, 0.93, 0.86] }); scene.add(rope);
  function layRope(at, thick) {
    const { position: p, normal: n } = line.attributes;
    for (let i = 0; i <= TURNS; i++) {
      const o = at[i], d = sub(at[Math.min(TURNS, i + 1)], at[Math.max(0, i - 1)]), l = Math.hypot(...d) || 1, t = d.map((q) => q / l), up = Math.abs(t[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
      let a = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]]; const m = Math.hypot(...a); a = a.map((q) => q / m);
      const b = [t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0]];
      // (Thick where he holds it.)
      const r = thick * (i < 5 || i > TURNS - 5 ? 2.1 : 1);
      for (let j = 0; j < ROUND; j++) { const q = (j / ROUND) * TAU, c = Math.cos(q), s = Math.sin(q), at3 = (i * ROUND + j) * 3; for (let x = 0; x < 3; x++) { n.array[at3 + x] = a[x] * c + b[x] * s; p.array[at3 + x] = o[x] + n.array[at3 + x] * r; } }
    }
    p.needsUpdate = n.needsUpdate = true;
  }

  // ——— Where the parts of him are.
  const pivot = (n) => k.pivots[k.index.get(n)], past = (S, by) => add(pivot(`hand${S}`), sub(pivot(`hand${S}`), pivot(`fore${S}`)), by);
  const SPOTS = {
    fistL: ['handL', past('L', 0.38)], fistR: ['handR', past('R', 0.38)], soleL: ['footL', add(pivot('footL'), [0, -0.085, 0.03])], soleR: ['footR', add(pivot('footR'), [0, -0.085, 0.09])], shinR: ['footR', add(pivot('footR'), [0, 0.03, 0.09])],
    footL: ['footL', add(pivot('footL'), [0, -0.03, 0.06])], footR: ['footR', add(pivot('footR'), [0, -0.03, 0.06])], head: ['head', add(pivot('head'), [0, 0.09, 0.05])], face: ['head', add(pivot('head'), [0, 0.06, 0.12])], chest: ['chest', add(pivot('chest'), [0, 0.02, 0.14])], hips: ['hips', pivot('hips')],
  };
  function where(name) { const [bone, p] = SPOTS[name]; v.set(...k.point(bone, p)).applyMatrix4(body.matrixWorld); return [v.x, v.y, v.z]; }
  const settle = () => scene.updateMatrixWorld(true);
  function stand(at = [0, 0, 0], yaw = 0) { hero.group.position.set(...at); hero.group.rotation.set(0, yaw, 0); }

  /** His face: `hard` he scowls and sets his jaw, `yell` it opens. */
  const face = (sk, hard, yell = 0) => { for (const [S, m] of [['L', 1], ['R', -1]]) { sk.move(`brow${S}`, -0.003 * hard * m, -0.0045 * hard, 0); sk.turn(`brow${S}`, 0, 0, m * 0.16 * hard); sk.turn(`lidUp${S}`, 0.16 * hard, 0, 0); } sk.turn('jaw', 0.36 * yell, 0, 0); };
  const FISTS = { clip: 'stance', stance: 'boxing', time: 0 };
  /** His body forgotten and his fists kept, for a pose made from nothing. */
  function bare(sk) { for (const n of sk.names) if (!/thumb|index|middle|ring|pinky|lip|eye|lid|brow|jaw/.test(n)) { const p = sk.bone(n); p.rot.fill(0); p.move.fill(0); } }

  // Where each blow's fist or foot is when it lands, from where he stands.
  const REACH = {}, PATHS = {};
  for (const [name, b] of Object.entries(BLOWS)) { stand(); hero.pose({ clip: 'attack', attack: name, stance: 'boxing', t: b.contact, time: 0 }); settle(); REACH[name] = where(b.with);
    PATHS[name] = Array.from({ length: 9 }, (_, i) => { hero.pose({ clip: 'attack', attack: name, stance: 'boxing', t: b.contact * (0.6 + 0.05 * i), time: 0 }); settle(); return where(b.with); });
  }

  /** How far the bag has been knocked, [x, z] at its middle, by `blows` before `beat`. */
  function knocked(blows, beat) {
    const d = [0, 0];
    for (const b of blows) { const s = (beat - b.beat) * BEAT; if (s <= 0 || s > 5) continue; const p = BLOWS[b.move].push, a = 0.17 * b.force * Math.exp(-s / 0.75) * Math.sin(s * TAU * 0.98); d[0] += p[0] * a; d[1] += p[1] * a; }
    return d;
  }
  /** Where he must stand for blow `b` to touch it. */
  function footing(blows, b) {
    const m = BLOWS[b.move], d = knocked(blows, b.beat), l = Math.hypot(m.on[0], m.on[2]), r = REACH[b.move], rad = BAG.radius * 1.0;
    return [BAG.at[0] + d[0] + (m.on[0] / l) * rad - r[0], 0, BAG.at[2] + d[1] + (m.on[2] / l) * rad - r[2]];
  }
  /** How far through its move a blow is, `s` seconds from landing; `next` how long until the one after. */
  function through(m, s, before, after) {
    const wind = Math.min(0.24, before * 0.55), back = Math.min(0.42, after * 0.5), hold = Math.min(0.06, after * 0.12);
    if (s < 0) { const u = clamp(1 + s / wind); return m.contact * (u < 0.6 ? 0.62 * smooth(0, 0.6, u) : 0.62 + 0.38 * ((u - 0.6) / 0.4) ** 1.4); }
    return s < hold ? m.contact + 0.08 * (s / hold) : mix(m.contact + 0.08, 0.82, smooth(0, 1, (s - hold) / back));
  }

  const DRILLS = {
    /** Waiting: he breathes. */
    rest({ beat, caped }) { stand(); hero.pose({ clip: 'idle', time: beat * BEAT, gust: 0.2, after: (sk) => { face(sk, 0.4); if (caped) sk.turn('head', -0.06, 0, 0); } }); return { bag: true }; },
    /** The fists up, not yet thrown. */
    guard({ beat }) { stand(); hero.pose({ ...FISTS, time: beat * BEAT, after: (sk) => face(sk, 1) }); return { bag: true }; },
    bag({ beat, blows, hold = false }) {
      const next = blows.findIndex((b) => b.beat > beat), last = blows[next < 0 ? blows.length - 1 : next - 1], to = blows[next], since = last ? (beat - last.beat) * BEAT : 9, until = to ? (to.beat - beat) * BEAT : 9, gap = since + until;
      const wind = Math.min(0.24, gap * 0.55), winding = to && until <= wind && !(hold && last), now = winding || !last ? to : last, m = BLOWS[now.move];
      const from = last ? footing(blows, last) : footing(blows, to), on = to ? footing(blows, to) : from, u = hold ? 0 : smooth(Math.min(0.1, gap * 0.2), Math.max(gap * 0.8, gap - 0.05), since);
      stand(gap > 8 ? (last ? from : on) : from.map((q, i) => mix(q, on[i], u)));
      const t = winding ? through(m, -until, gap, 9) : last ? (hold ? m.contact + 0.1 * (1 - Math.exp(-since / 0.3)) : through(m, since, 9, gap)) : 0, hit = Math.exp(-since / 0.12);
      hero.pose({ clip: 'attack', attack: now.move, stance: 'boxing', t, time: beat * BEAT, after: (sk) => { face(sk, 1, 0.8 * (winding ? 1 - until / wind : hit)); } });
      return { bag: true, knock: knocked(blows, beat) };
    },
    /** Running on nothing: a foot comes down on every half beat, or every beat if `slow`. */
    run({ beat, slow = false }) {
      const stride = slow ? 2 : 1; stand();
      hero.pose({ clip: 'run', t: (((beat / stride + RUN.offset) % 1) + 1) % 1, time: beat * BEAT, gust: 0.8, loop: true, after: (sk) => face(sk, 0.7, 0.25) }); return {};
    },
    /** Push-ups, on his fists: down on the event, up between. `one`: the other arm behind his back. */
    push({ beat, one = false, rate = 1 }) {
      stand();
      const low = 0.5 + 0.5 * Math.cos(beat * rate * TAU * 0.5), dip = low ** 0.8, floor = 0, high = mix(0.63, 0.29, dip), ankle = 0.17, tilt = Math.asin((high - ankle) / 1.45);
      hero.pose({ ...FISTS, after: (sk) => {
        bare(sk); face(sk, 1, 0.5 * (1 - low) + 0.1);
        // Tipped forward about his ankles till he lies along +z, his face to the floor.
        const a = Math.PI / 2 - tilt, heel = pivot('footL'), y = heel[1], z = heel[2];
        const root = sk.bone('root'); root.rot[0] = a; root.move[1] = ankle - (y * Math.cos(a) - z * Math.sin(a)); root.move[2] = -0.78 - (y * Math.sin(a) + z * Math.cos(a));
        sk.turn('spine', 0.03 - 0.05 * dip); sk.turn('neck', -0.32); sk.turn('head', -0.3 + 0.1 * dip);
        for (const S of ['L', 'R']) { const m = S === 'L' ? 1 : -1; sk.turn(`thigh${S}`, 0, 0, m * (one ? 0.2 : 0.06)); sk.turn(`toes${S}`, -0.7); }
        sk.compute();
        const across = sk.point('chest', [0, 1.5, 0])[2] + 0.02;
        for (const S of ['L', 'R']) {
          const m = S === 'L' ? 1 : -1;
          if (one && S === 'L') reach(sk, 'arm', S, sk.point('spine', [0.06, 1.17, -0.2]), [1, 0.5, 0], { down: [-1, 0, 0.2], across: [0, 0, 1] });
          else reach(sk, 'arm', S, [m * (one ? 0.1 : 0.31), floor + 0.105, across], [m * 1, 0.1, -0.9], { down: [0, -1, 0], across: [1, 0, 0] });
        }
      } });
      return {};
    },
    /** Down on the event, up between, his fists at his chin and his feet where they are. */
    squat({ beat, rate = 1 }) {
      stand(); const low = (0.5 + 0.5 * Math.cos(beat * rate * TAU * 0.5)) ** 0.8;
      hero.pose({ ...FISTS, after: (sk) => {
        bare(sk); face(sk, 0.9, 0.5 * (1 - low));
        sk.move('hips', 0, -0.02 - 0.4 * low, -0.2 * low); sk.turn('spine', 0.05 + 0.4 * low); sk.turn('chest', 0.1 * low); sk.turn('neck', -0.2 * low); sk.turn('head', -0.24 * low); sk.compute();
        for (const S of ['L', 'R']) { const m = S === 'L' ? 1 : -1, on = pivot(`foot${S}`), c = sk.point('chest', [m * 0.13, 1.44, 0.34]); reach(sk, 'leg', S, [m * 0.2, on[1], on[2]], [m * 0.5, 0, 1], { down: [m * 0.12, -0.92, 0.32], across: [1, 0, 0] }); reach(sk, 'arm', S, c, [m * 0.7, -1, 0.1], { down: [-m * 0.25, 1, 0.2], across: [0, 0.2, 1] }); }
      } });
      return {};
    },
    /** The rope: under his feet on the event, over his head between. */
    rope({ beat, rate = 1, crossed = false }) {
      stand();
      const p = beat * rate, u = p - Math.floor(p), near = Math.min(u, 1 - u), air = Math.max(0, 1 - (near / 0.3) ** 2), hop = 0.15 * air, land = smooth(0.3, 0.42, near) * (1 - smooth(0.42, 0.5, near) * 0.5), tuck = air * 0.35;
      hero.pose({ ...FISTS, after: (sk) => {
        bare(sk); face(sk, 0.8, 0.3);
        const drop = 0.035 + 0.05 * land; sk.move('root', 0, hop, 0); sk.move('hips', 0, -drop, 0);
        sk.turn('spine', 0.06 + 0.05 * land); sk.turn('chest', 0.02); sk.turn('head', -0.06 + 0.1 * land);
        sk.compute();
        for (const S of ['L', 'R']) {
          const m = S === 'L' ? 1 : -1, q = -p * TAU, on = pivot(`foot${S}`);
          reach(sk, 'leg', S, [m * 0.09, on[1] + 0.035 + hop + 0.06 * tuck, on[2] - 0.1 * tuck], [m * 0.12, 0, 1], { down: [0, -0.92 - 0.0 * air, -0.32 - 0.25 * air], across: [1, 0, 0] });
          const w = crossed ? -0.16 : 0.4; reach(sk, 'arm', S, [m * w, 1.0 + hop * 0.7 + 0.035 * Math.cos(q), 0.2 + 0.035 * Math.sin(q)], [m * 1, -0.2, -1], { down: [m * 0.75, -0.35, 0.5], across: [0, 0.6, 0.6] });
        }
      } });
      settle();
      const a = where('fistL'), b = where('fistR'), mid = (a[1] + b[1]) / 2, radius = mid + 0.0, pts = [];
      for (let i = 0; i <= TURNS; i++) {
        // The middle of it trails its ends a little.
        const s = i / TURNS, w = Math.sin(s * Math.PI) ** 0.62, ang = (p - 0.045 * w) * TAU, r = radius * w, wide = mix(a[0], b[0], s) + 0.18 * Math.sin(s * TAU) * Math.sign(a[0]);
        pts.push([wide, mix(a[1], b[1], s) - Math.cos(ang) * r, mix(a[2], b[2], s) - Math.sin(ang) * r]);
      }
      layRope(pts, 0.011); rope.visible = true;
      return { rope: true };
    },
    /** The one the whole night was for: it lands at beat 0, and the clock all but stops. `beat` counts from it. */
    finish({ beat }) {
      const m = BLOWS.superman, s = beat * BEAT, one = [{ beat: 0, move: 'superman', force: 0 }]; stand(footing(one, one[0]));
      const t = s < 0 ? m.contact * (s < -0.5 ? 0.42 : mix(0.42, 1, ((s + 0.5) / 0.5) ** 3)) : m.contact + 0.1 * (1 - Math.exp(-s / 1.2));
      hero.pose({ clip: 'attack', attack: 'superman', stance: 'boxing', t, time: 0, after: (sk) => face(sk, 1, smooth(-0.3, 0, s)) });
      return { bag: true, gone: s };
    },
    /** Both fists up, the cape out. */
    champion({ beat }) {
      stand();
      hero.pose({ ...FISTS, time: beat * BEAT, gust: 0.95, after: (sk) => {
        bare(sk); face(sk, 0.1, 0.55); const b = Math.sin(beat * BEAT * 2.4), up = 1 - Math.exp(-(beat + 0.35) * 2.6);
        sk.turn('spine', -0.08 - 0.02 * b); sk.turn('chest', -0.12); sk.turn('head', -0.14); sk.compute();
        for (const S of ['L', 'R']) { const q = S === 'L' ? 1 : -1; reach(sk, 'leg', S, [q * 0.27, pivot('footL')[1], S === 'L' ? 0.1 : -0.1], [q * 0.4, 0, 1], { down: [0, -1, 0], across: [1, 0, -0.3 * q] }); reach(sk, 'arm', S, [q * mix(0.5, 0.44, up), mix(1.2, 2.03, up) + 0.015 * b, 0.02], [q, 0, 0.2], { down: [q * 0.12, 1, 0], across: [-1, 0, 0] }); }
      } });
      return {};
    },
  };
  // How far through the clip a foot comes down: both are half a stride apart.
  const RUN = { offset: 0 };
  { let best = 9; for (let i = 0; i < 60; i++) { stand(); hero.pose({ clip: 'run', t: i / 60 }); settle(); const y = where('footL')[1]; if (y < best - 1e-4) { best = y; RUN.offset = i / 60; } } }

  let caped = true;
  return {
    scene, hero, where, reach: REACH,
    /** Where blow `b` of `blows` lands. */
    contact(blows, b) { return add(footing(blows, b), REACH[b.move]); },
    /** The way the fist or foot of `move` came, over the last of its swing, from where he stands: points, the oldest first. */
    path: (move) => PATHS[move],
    /** Plays `state` { drill, beat, blows, spin, caped, ... }; gives back what is there: { bag, knock, ... }. */
    play(state) {
      if (Boolean(state.caped) !== caped) { caped = Boolean(state.caped); hero.setCape(caped); }
      rope.visible = false; bag.visible = chain.visible = true; bag.rotation.set(0, 0, 0); bag.position.set(0, -BAG.hung, 0); chain.rotation.set(0, 0, 0);
      const got = DRILLS[state.drill](state), [x, z] = got.knock ?? [0, 0];
      swing.visible = Boolean(got.bag) && !state.alone; swing.rotation.set(-z / BAG.hung, 0, x / BAG.hung);
      if (got.gone > 0) {
        // The chain lets go: the bag is off into the page, end over end, and the chain cracks like a whip.
        const s = got.gone, f = s * 1.0; bag.position.set(0.25 * f, -BAG.hung + 1.1 * f - 0.18 * f * f, 5.2 * f); bag.rotation.set(2.6 * f, 0.6 * f, 0.5 * f);
        chain.rotation.set(-0.5 * Math.exp(-s / 0.9) * Math.sin(s * 5), 0, 0.12 * Math.exp(-s) * Math.sin(s * 7));
      }
      if (state.fallen !== undefined) { const f = state.fallen; swing.visible = true; chain.visible = false; swing.rotation.set(0, 0, 0); bag.position.set(...sub([1.05, 0, 0.1], [BAG.at[0], BAG.at[1] + BAG.hung, BAG.at[2]])); if (f < 0) { bag.position.y += BAG.half + 9.8 * 0.5 * ((f * 2.2) ** 2); } else { const tip = Math.min(1, (f / 0.9) ** 2.2), r = BAG.radius; bag.position.y += mix(BAG.half, r, tip) + 0.1 * Math.max(0, Math.sin(Math.min(1, f / 0.22) * Math.PI)); bag.position.x += tip * 0.5; bag.rotation.z = -tip * TAU / 4; } }
      art.turn(state.spin ?? 0);
      settle();
      return got;
    },
    bagAt() { bag.updateMatrixWorld(true); v.set(0, 0, 0).applyMatrix4(bag.matrixWorld); return [v.x, v.y, v.z]; },
  };
}
