/** The film: the picture at any beat, worked out from the seed and the beat alone. */
import * as GFX from 'madness-engine/gfx';
import { createRenderer } from 'madness-engine/stage';
import { beams, blare, honk, road, signs, sparks } from './energy.js';
import { createPage } from './page.js';
import { ACTS, createPerson } from './people.js';
import { createRig, HAUL } from './rig.js';
import { BAR, BPM, CAST, PAGES, TURN, pageOf } from './roster.js';
import { direct, lens, projectionOf, viewOf } from './scenes.js';
import { ease, hash, pick } from './sums.js';
import { drawn } from './traffic.js';

export const AMOUNTS = { clean: { much: 0, jolt: 0, trippy: false }, lines: { much: 1, jolt: 1, trippy: true }, fried: { much: 1.8, jolt: 2, trippy: true } };
const SECOND = 60 / BPM, SLOT = 1 / 12;

// ———————————————————————————————————————————— where to stand, for each kind of them
const FACE = [0, 1.64, 0.04];
const personParts = (k) => ({
  face: { at: FACE.map((v) => v * k), radius: 0.2 * k, from: [0.35, -0.06, 1], fov: 40 }, chin: { at: [0, 1.6 * k, 0.05 * k], radius: 0.24 * k, from: [-0.5, -0.75, 1], fov: 62, roll: 0.18 }, chest: { at: [0, 1.27 * k, 0.08 * k], radius: 0.3 * k, from: [-0.4, 0.08, 1], fov: 46 },
  shoes: { at: [0, 0.15 * k, 0.08 * k], radius: 0.36 * k, from: [0.8, 0.1, 1], fov: 68 }, profile: { at: [0, 1.62 * k, 0.03 * k], radius: 0.23 * k, from: [1, 0.02, 0.12], fov: 38 }, crown: { at: [0, 1.68 * k, 0], radius: 0.25 * k, from: [-0.6, 0.75, 1], fov: 58, roll: -0.15 },
});
const RIG_PARTS = {
  grille: { at: [0, 1.25, 6.9], radius: 1.25, from: [0.4, -0.14, 1], fov: 66 }, wheel: { at: [1.0, 0.62, 5.8], radius: 0.8, from: [1, 0.05, 0.35], fov: 52 }, drives: { at: [1.0, 0.62, 0], radius: 1.35, from: [1, -0.12, -0.35], fov: 58 }, sign: { at: [1.3, 2.65, -12], radius: 1.75, from: [1, -0.1, 0.35], fov: 56 },
  driver: { at: [0.62, 2.4, 4.45], radius: 0.95, from: [1, 0.02, 0.12], fov: 42 }, name: { at: [1.3, 2.9, -4.3], radius: 2.3, from: [1, -0.2, 0.5], fov: 60 },
};
const HOOD = { engine: { at: [0, 1.25, 5.7], radius: 1.0, from: [1, 0.5, 0.35], fov: 50 }, fan: { at: [0, 1.1, 6.1], radius: 0.95, from: [0.75, 0.75, -0.1], fov: 56 }, bay: { at: [0, 1.3, 5.6], radius: 1.25, from: [-1, 0.25, 0.6], fov: 58 }, grille: RIG_PARTS.grille, driver: RIG_PARTS.driver };
const TRUCK = { front: { at: [0, 1.5, 7.1], radius: 1.35, from: [0.5, -0.12, 1], fov: 62 }, wheel: { at: [1.1, 0.7, 6.2], radius: 0.95, from: [1, 0, 0.45], fov: 54 }, words: { at: [1.3, 2.5, -4.4], radius: 2.4, from: [1, -0.12, 0.45], fov: 58 }, back: { at: [0, 2.4, -11], radius: 1.8, from: [0.45, -0.18, -1], fov: 58 } };
const carParts = (wide, tall) => ({ lamp: { at: [wide * 0.36, tall * 0.42, 2.25], radius: 0.5, from: [0.5, 0, 1], fov: 58 }, wheel: { at: [wide / 2, 0.38, 1.35], radius: 0.5, from: [1, 0, 0.5], fov: 54 }, plate: { at: [0, tall * 0.42, -2.35], radius: 0.75, from: [0.35, -0.05, -1], fov: 54 }, window: { at: [wide * 0.45, tall * 0.8, 0.1], radius: 0.75, from: [1, 0.05, 0.45], fov: 50 } });
const GAGGLE = [[0, 0.75], [-0.75, 0.05], [0.72, 0], [-0.4, -0.85], [0.5, -0.95]];

export async function createFilm(canvas, { seed, whoOf, score, pixelRatio = 1, rested = () => {} }) {
  const renderer = await createRenderer('webgl', { label: 'deadhead' }), camera = new GFX.Camera(), place = new GFX.Matrix4(), size = new GFX.Vector3(), scene = new GFX.Scene(), page = createPage(canvas, { copies: 4 }), sheets = {};
  const sheet = (name) => (sheets[name] ??= (() => { const c = document.createElement('canvas'); return { c, g: c.getContext('2d') }; })());
  renderer.domElement.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));

  // ———————————————————————————————————————————— everybody
  /** By id: { kind, center, radius, parts, group, pose(beat, turn), gone(beat), marks: { hit, r, horn, foot, lanes, every } }. */
  const subjects = {};
  /** What a person does with their turn, two bars at a time: they walk on, and then what they are like. */
  const acts = (who, turn) => { const { acts: list } = CAST[who], out = ['walk']; for (let i = 1; i < TURN / 2; i++) { const n = seed + turn * 13.7 + i * 3.1, rest = list.filter((a) => a !== out[i - 1]); out.push(hash(n) < 0.5 ? rest[0] : pick(rest, n + 1)); } return out; };
  const rested_ = async (who, what) => { scene.add(what.group); what.group.visible = false; subjects[CAST[who].id] = { kind: CAST[who].kind, ...what }; await rested(who, CAST[who]); };

  let rig = null;
  for (const [who, { id, kind, act, parked }] of CAST.entries()) {
    if (kind === 'person') {
      const it = createPerson(id), k = it.size;
      const at = (beat, turn) => { const list = acts(who, turn), into = beat - turn * TURN * BAR, i = Math.min(3, Math.max(0, Math.floor(into / 8))); return { list, i, in: into - i * 8 }; };
      await rested_(who, {
        man: it.man, group: it.group, center: [0, 0.92 * k, 0], radius: 0.98 * k, parts: personParts(k),
        pose(beat, turn) { const { list, i, in: into } = at(beat, turn), state = ACTS[list[i]].state(beat, SECOND); it.pose(i && into < 0.6 ? { ...state, from: ACTS[list[i - 1]].state(beat, SECOND), mix: ease(into / 0.6) } : state); },
        gone(beat, turn) { const { list, i, in: into } = at(beat, turn); let v = turn * 3.1; for (let j = 0; j < i; j++) v += ACTS[list[j]].pace * 8; return (v + ACTS[list[i]].pace * into) * k; },
        marks: { hit: [0, 1.66 * k, 0], r: 0.17 * k, foot: [0, 0, 0], round: 0.55, lanes: [-0.62, 0.62], every: 1.22 },
      });
    } else if (kind === 'truck' || kind === 'car') {
      const group = drawn(id), truck = kind === 'truck', tall = ['sedan', 'dark'].includes(id) ? 1.42 : 1.76, wide = tall < 1.5 ? 1.8 : 1.95;
      await rested_(who, {
        group, center: truck ? [0, 1.9, 3] : [0, tall * 0.5, 0], radius: truck ? 4.4 : 1.95, parts: truck ? TRUCK : carParts(wide, tall),
        // (They drift about in their lane, as they do in the game.)
        pose(beat) { group.rotation.y = parked ? 0 : 0.035 * Math.sin(beat * 0.39 + who); }, gone: (beat) => (parked ? 0 : beat * HAUL),
        marks: { hit: truck ? [0, 2.6, 6.4] : [0, tall * 0.6, 1.9], r: truck ? 1.5 : 0.95, horn: truck ? [0, 3.6, 5] : [0, 0.7, 2.2], foot: truck ? [0, 0, 3] : [0, 0, 0], round: truck ? 3.2 : 1.7, lanes: truck ? [-1.95, 1.95] : [-1.7, 1.7], every: HAUL },
      });
    } else if (kind === 'animal') {
      const group = new GFX.Group(), flock = id === 'geese' ? GAGGLE.map(([x, z], i) => { const one = drawn('goose'); one.position.set(x, 0, z); one.userData = { x, z, i }; group.add(one); return one; }) : [group.add(drawn('cow'))].slice(1);
      await rested_(who, {
        group, center: flock.length ? [0, 0.62, 0] : [0, 0.86, 0.15], radius: flock.length ? 1.2 : 1.1,
        parts: flock.length ? { beak: { at: [0, 1.2, 1.05], radius: 0.26, from: [0.8, 0, 1], fov: 48 }, gang: { at: [0, 0.9, 0.1], radius: 0.72, from: [-0.3, -0.18, 1], fov: 70 }, feet: { at: [0, 0.16, 0.6], radius: 0.45, from: [0.7, 0.05, 1], fov: 66 } } : { face: { at: [0, 1.36, 1.2], radius: 0.42, from: [0.45, 0, 1], fov: 48 }, nose: { at: [0, 1.28, 1.4], radius: 0.24, from: [0.1, -0.1, 1], fov: 70 }, spots: { at: [0.3, 1.15, -0.1], radius: 0.6, from: [1, -0.05, 0.3], fov: 46 }, feet: { at: [0, 0.4, 0.5], radius: 0.6, from: [0.6, -0.05, 1], fov: 62 } },
        pose(beat, turn) {
          // They sway where they stand, and go up at the horn: each when it hears it.
          for (const one of flock) { const { x, z, i } = one.userData, [e] = score.recent(['horn'], beat, 3), t = e ? Math.max(0, (beat - e.beat - i * 0.12) * SECOND) : 0, up = t ? Math.max(0, 3.4 * t - 5.5 * t * t) : 0; one.position.set(x, up, z); one.rotation.set(up ? -0.3 * Math.min(1, up * 4) : 0, 0.5 * Math.sin(beat * Math.PI * 0.5 + i * 1.4 + turn), 0); }
        },
        gone: () => 0, marks: { hit: flock.length ? [0, 1.15, 1] : [0, 1.36, 1.2], r: flock.length ? 0.4 : 0.35, horn: flock.length ? [0, 1.2, 1.3] : null, foot: [0, 0, 0], round: 0.9, lanes: [], every: 1.22 },
      });
    } else {
      rig ??= await createRig({ pixelRatio });
      const middle = { center: [0, 1.9, 2.6], radius: 4.4 };
      await rested_(who, {
        ...middle, group: rig.group, parts: act === 'hood' ? HOOD : act === 'cab' ? { driver: RIG_PARTS.driver, passenger: { at: [0.53, 2.27, 4.3], radius: 0.42, from: [-1, 0.06, 0.4], fov: 58 }, side: { at: [0.9, 2.35, 4.35], radius: 0.6, from: [1, 0.02, 0.1], fov: 42 }, glass: { at: [0, 2.4, 5], radius: 1.1, from: [0.12, 0.1, 1], fov: 50 } } : RIG_PARTS,
        pose(beat) { rig.pose(act, beat, { kick: score.feel('kick', beat, 0.2), snare: score.feel('snare', beat, 0.35), second: SECOND }); }, gone: (beat) => beat * HAUL,
        marks: { hit: [0, 1.3, 7], r: 1.3, horn: [0, 3.5, 4.4], foot: [0, 0, 2.6], round: 3.2, lanes: [-1.95, 1.95], every: HAUL, lamps: [[0.86, 1.0, 6.62], [-0.86, 1.0, 6.62]] },
      });
    }
  }

  // ———————————————————————————————————————————— the picture
  let W0 = 0, H0 = 0;
  /** What is in sight, as `v` sees it, on the renderer's own canvas. */
  function shoot(v, W, H, it) {
    if (W !== W0 || H !== H0) { W0 = W; H0 = H; renderer.setSize(W, H, false); }
    const far = Math.hypot(...v.at.map((a, i) => a - it.center[i])), near = Math.max(0.03, Math.min(0.4, (far - it.radius) * 0.2));
    place.fromArray(viewOf(v)).invert().decompose(camera.position, camera.quaternion, size); camera.projectionMatrix.fromArray(projectionOf(v, W / H, near, far + 60)); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); renderer.render(scene, camera);
  }
  /** Its outline, filled in with `color`. */
  function cutout(name, color, W, H) { const { c, g } = sheet(name); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } g.globalCompositeOperation = 'copy'; g.drawImage(renderer.domElement, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, W, H); return c; }

  function draw(beat, { amount = 'lines', only = null } = {}) {
    beat = Math.max(0, beat); const a = AMOUNTS[amount], turn = Math.floor(beat / BAR / TURN + 1e-9), who = whoOf(turn), me = CAST[who], it = subjects[me.id], tall = canvas.width < canvas.height * 0.95, frame = Math.floor((beat * SECOND) / SLOT + 1e-6);
    const plan = direct({ seed, beat, subject: it, tall, trippy: a.trippy, accents: score.accents, only }), first = pageOf(seed, turn), sign = plan.swap && a.much ? PAGES[first.other] : first, partner = PAGES[sign.other], { paper, paint } = sign;
    for (const s of Object.values(subjects)) s.group.visible = false; it.group.visible = true; it.pose(beat, turn);
    const kick = score.feel('kick', beat, 0.13), snare = score.feel('snare', beat, 0.12), crash = score.feel('crash', beat, 0.4), shake = Math.floor(beat * SECOND * 30), about = { score, beat, paint, frame, much: a.much };
    const jolted = (v) => ({ ...v, x: v.x + 0.006 * snare * a.jolt * (shake % 2 ? 1 : -1), y: v.y - 0.011 * kick * a.jolt, roll: (v.roll ?? 0) + 0.012 * crash * a.jolt * (hash(shake) - 0.5), k: v.k * (1 + 0.022 * kick * a.jolt + 0.05 * crash * a.jolt) });
    page.print(plan, paper, (g, view, W, H, stamped) => {
      const v = jolted(view), project = lens(v, W, H), small = Math.min(W, H), px = small / 1080, m = it.marks, k = Math.min(1.6, Math.max(0.55, v.k)), size = small * k, gone = it.gone(beat, turn);
      if (rig && me.kind === 'rig') rig.show(me.act === 'hood' || v.at[1] < 1.0);
      if (a.much && !stamped) {
        if (m.lanes.length && gone) road(g, project, { gone, every: m.every, at: m.lanes, paint, z: it.center[2], reach: 9 });
        if (m.lamps) beams(g, project, { lamps: m.lamps, k: kick, light: paint });
        signs(g, project, { ...about, radius: m.round, center: m.foot, size }); sparks(g, project, { ...about, at: m.hit, r: m.r, size }); if (m.horn) honk(g, project, { ...about, from: m.horn, size });
      }
      shoot(v, W, H, it);
      // They are cut out and stuck on, as a sign is: a white edge. Fried, whoever stuck them on had been up all night.
      if (a.much > 1) { const off = (16 + 30 * Math.max(kick, snare) + 14 * crash) * px * k, c = [cutout('one', partner.paper, W, H), cutout('two', partner.paint === paint ? '#1d1e23' : partner.paint, W, H)], turnBy = hash(frame >> 2) - 0.5; g.drawImage(c[0], -off, off * turnBy); g.drawImage(c[1], off, -off * turnBy); }
      const edge = cutout('edge', '#ffffff', W, H), e = 4.2 * px * Math.max(0.6, Math.min(1.2, v.k)); for (const [x, y] of [[e, 0], [-e, 0], [0, e], [0, -e], [e * 0.7, e * 0.7], [-e * 0.7, e * 0.7], [e * 0.7, -e * 0.7], [-e * 0.7, -e * 0.7]]) g.drawImage(edge, x, y);
      g.drawImage(renderer.domElement, 0, 0);
    }, (g, W, H) => { const v = plan.views[0]; blare(g, W, H, { ...about, x: W * (0.5 + v.x * 0.5), y: H * (0.5 - v.y * 0.5) }); });
    return plan;
  }
  /** Draws everybody once, small, so that nothing is held up the first time they come on. */
  async function warm() { for (const [who, { id }] of CAST.entries()) { const it = subjects[id]; for (const s of Object.values(subjects)) s.group.visible = false; it.group.visible = true; it.pose(0, 0); rig?.show(true); shoot({ at: [it.center[0], it.center[1], it.center[2] + it.radius * 4], look: it.center, fov: 40, k: 1 }, 64, 64, it); await rested(who, null); } }
  return { canvas, draw, warm, subjects, acts, get rig() { return rig; }, reset: () => page.reset() };
}
