/**
 * Who is in it: Captain Claude, Ram Stealin' Sam, and what it is about, a stick of memory. Each is hung by the hips, so that he can be turned any way
 * in the air, and every blow is measured: the one struck stands where the fist that is coming ends up, so that it lands on him and on its beat.
 */
import * as GFX from 'madness-engine/gfx';
import { createHero } from 'madness-engine/people/hero';
import { createRamStealinSam } from 'madness-engine/people/ram-stealin-sam';
import { KIND } from 'madness-engine/print';
import { createRam } from 'madness-engine/props/ram';
import { LAMP, SAMS } from './cut.js';

export const HIPS = 1.02, TAU = 2 * Math.PI;
export const clamp = (t) => Math.min(1, Math.max(0, t)), smooth = (a, b, t) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
export const mix = (a, b, t) => (typeof a === 'number' ? a + (b - a) * t : a.map((v, i) => v + (b[i] - v) * t));
export const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]);
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** The blows: how far through its move each lands, and with what. */
export const BLOWS = {
  cross: [0.33, 'fistR'], hook: [0.36, 'fistL'], uppercut: [0.35, 'fistR'], elbow: [0.35, 'elbowR'], palm: [0.35, 'palmR'], superman: [0.35, 'fistR'], backfist: [0.5, 'fistR'], 'tiger-claw': [0.38, 'palmR'],
  'front-kick': [0.4, 'soleR'], roundhouse: [0.41, 'shinR'], 'side-kick': [0.41, 'soleL'], 'back-kick': [0.47, 'soleR'], 'axe-kick': [0.43, 'soleR'], 'meia-lua': [0.5, 'shinR'], 'sweep-kick': [0.46, 'shinL'], knee: [0.39, 'kneeR'], headbutt: [0.36, 'brow'], teep: [0.37, 'soleL'], jab: [0.3, 'fistL'], shuto: [0.38, 'palmR'], hammerfist: [0.38, 'fistR'], 'chain-punch': [0.21, 'fistL'], 'straight-lead': [0.36, 'fistL'], tsuppari: [0.31, 'palmL'], 'stop-kick': [0.45, 'soleL'],
};

export async function createCast({ textureSize = 1024 } = {}) {
  let quiet = false;
  const scene = new GFX.Scene(), v = new GFX.Vector3();
  const [cap, sam] = await Promise.all([createHero(GFX, { textureSize }), createRamStealinSam(GFX, { textureSize })]);

  function actor(hero, sams) {
    const yaw = new GFX.Group(), pitch = new GFX.Group(), roll = new GFX.Group(), { skeleton: k } = hero, body = hero.group.children[0];
    scene.add(yaw); yaw.add(pitch); pitch.add(roll); roll.add(hero.group); hero.group.position.y = -HIPS;
    hero.group.traverse((m) => {
      if (!m.isMesh) return;
      const name = m.material.name, kind = m.name.endsWith(' edges') ? 0 : /lens/i.test(name) ? LAMP : name.startsWith('Skin') ? KIND.skin : name.startsWith('Iris') ? KIND.eye : name.startsWith('Groom') ? KIND.hair : name.startsWith('Brows') ? KIND.brow : KIND.cloth;
      m.userData.kind = kind && kind + (sams ? SAMS : 0); m.userData.bumps = name.startsWith('Suit') ? 1.3 : 0.8; m.userData.level = name.startsWith('Suit') ? 3.6 : 2.6;
      if (!m.material.map?.image && m.material.color) m.userData.tint = m.material.color.getHexString().match(/../g).map((h) => parseInt(h, 16) / 255);
    });
    const pivot = (n) => k.pivots[k.index.get(n)], past = (S, by) => add(pivot(`hand${S}`), sub(pivot(`hand${S}`), pivot(`fore${S}`)), by);
    const spots = {
      fistL: ['handL', past('L', 0.38)], fistR: ['handR', past('R', 0.38)], palmR: ['handR', past('R', 0.3)], palmL: ['handL', past('L', 0.3)], elbowR: ['foreR', pivot('foreR')], kneeR: ['shinR', add(pivot('shinR'), [0, 0, 0.06])], brow: ['head', add(pivot('head'), [0, 0.14, 0.11])],
      soleL: ['footL', add(pivot('footL'), [0, -0.085, 0.03])], soleR: ['footR', add(pivot('footR'), [0, -0.085, 0.09])], shinR: ['footR', add(pivot('footR'), [0, 0.05, 0.08])], shinL: ['footL', add(pivot('footL'), [0, 0.05, 0.08])], footL: ['footL', pivot('footL')], footR: ['footR', pivot('footR')], ankles: ['shinL', add(pivot('footL'), [0, 0.12, 0])],
      head: ['head', add(pivot('head'), [0, 0.09, 0.05])], face: ['head', add(pivot('head'), [0, 0.05, 0.12])], jaw: ['head', add(pivot('head'), [0, -0.0, 0.1])], cheekR: ['head', add(pivot('head'), [-0.075, 0.03, 0.07])], cheekL: ['head', add(pivot('head'), [0.075, 0.03, 0.07])], chest: ['chest', add(pivot('chest'), [0, 0.08, 0.16])], belly: ['spine', add(pivot('spine'), [0, 0.04, 0.14])], ribs: ['spine', add(pivot('spine'), [0.15, 0.08, 0.05])], hips: ['hips', pivot('hips')],
    };
    let was = null; const back = new GFX.Matrix4();
    const it = {
      hero, at: [0, 0, 0],
      /** Puts his hips at `p`, turned `y` to his left, tipped nose-up by `x`, rolled by `z`, posed as `state`. */
      set(p, [y = 0, x = 0, z = 0], state) {
        it.at = p; yaw.visible = true; yaw.position.set(...p); yaw.rotation.y = y; pitch.rotation.x = -x; roll.rotation.z = z;
        yaw.updateMatrixWorld(true); back.copy(body.matrixWorld).invert();
        // (Posing him is most of the work: not done again for the same pose. What a pose does `after` is told apart by its `tag`.)
        const key = JSON.stringify(state); if (key !== was || quiet) { hero.pose(state); was = quiet ? null : key; }
        return it;
      },
      /** A point of the scene, in his own skeleton's space. */
      inside(p) { v.set(...p).applyMatrix4(back); return [v.x, v.y, v.z]; },
      hide() { yaw.visible = false; },
      where(name) { const [bone, p] = spots[name]; v.set(...k.point(bone, p)).applyMatrix4(body.matrixWorld); return [v.x, v.y, v.z]; },
      /** A frame at his hand: where it is, and the ways its fingers and its thumb point. */
      grip(S) { const o = k.index.get(`hand${S}`) * 12, M = k.matrices, m = new GFX.Matrix4().set(M[o], M[o + 1], M[o + 2], 0, M[o + 4], M[o + 5], M[o + 6], 0, M[o + 8], M[o + 9], M[o + 10], 0, 0, 0, 0, 1); return new GFX.Matrix4().extractRotation(body.matrixWorld).multiply(m).setPosition(...it.where(`palm${S}`)); },
    };
    return it;
  }
  const A = actor(cap, false), S = actor(sam, true);

  // ——— The memory.
  const fine = createRam(GFX), plain = createRam(GFX, { fine: false }), sticks = [];
  for (let i = 0; i < 230; i++) { const s = (i < 4 ? fine : plain).stick(); s.visible = false; s.matrixAutoUpdate = false; s.traverse((m) => { if (m.isMesh) m.userData.kind = KIND.any; }); scene.add(s); sticks.push(s); }
  let near = 0, used = 4;
  const at = new GFX.Matrix4(), turn = new GFX.Matrix4(), size = new GFX.Matrix4(), mid = new GFX.Matrix4().makeTranslation(0, -0.155, 0), euler = new GFX.Euler();
  /** Lays a stick down: its middle at `p`, turned [x, y, z] (or as a matrix is), so long. */
  function stick(p, by, long = 0.3, close = false) {
    const s = close && near < 4 ? sticks[near++] : sticks[used++]; if (!s) return null;
    if (by.isMatrix4) turn.extractRotation(by); else turn.makeRotationFromEuler(euler.set(...by));
    s.matrix.copy(at.makeTranslation(...p)).multiply(turn).multiply(size.makeScale(long, long, long)).multiply(mid); s.visible = true; s.updateMatrixWorld(true); return s;
  }

  // Where he would be, without the work of drawing him.
  function quietly(fn) {
    const shown = []; for (const a of [A, S]) a.hero.group.traverse((m) => { if (m.isMesh && m.visible) { shown.push(m); m.visible = false; } });
    quiet = true; try { return fn(); } finally { quiet = false; for (const m of shown) m.visible = true; }
  }

  // ——— Where the one struck must be: from the hips of the one who strikes, if he faces +z.
  const reach = new Map(), GUARD = { clip: 'stance', stance: 'boxing', t: 0, time: 0 };
  /** For `who` striking with `move`: { off, touch }, the other's hips and the spot, when it lands. */
  function meet(who, move, spot = 'face', { aloft = false, lean = 0, guard = GUARD, turn: y = Math.PI } = {}) {
    const key = JSON.stringify([who === A, move, spot, aloft, lean, guard, y]); if (reach.has(key)) return reach.get(key);
    const other = who === A ? S : A, [contact, using] = BLOWS[move];
    const got = quietly(() => {
      const from = []; for (let i = 0; i <= 7; i++) { who.set([0, 0, 0], [0, lean], strike(move, contact * mix(0.62, 1, i / 7), 0, aloft)); from.push(who.where(using)); }
      other.set([0, 0, 0], [y], guard); const touch = from.at(-1), off = sub(touch, other.where(spot)); return { off, touch, using, contact, path: from };
    });
    reach.set(key, got); return got;
  }
  /** The way `who`'s fist, foot or brow goes in `move`, from his hips if he faces +z: up to where it lands. */
  const ways = new Map();
  function way(who, move, aloft = false) {
    const key = `${who === A}${move}${aloft}`; if (ways.has(key)) return ways.get(key);
    const [contact, using] = BLOWS[move], path = quietly(() => Array.from({ length: 8 }, (_, i) => who.set([0, 0, 0], [0], strike(move, contact * mix(0.62, 1, i / 7), 0, aloft)).where(using))), got = { using, contact, path, touch: path.at(-1) };
    ways.set(key, got); return got;
  }
  return {
    scene, A, S, stick, meet, way, quietly, GUARD,
    /** Everything put away, before a moment is set. */
    clear() { for (const s of sticks) s.visible = false; near = 0; used = 4; A.hide(); S.hide(); },
  };
}
/** The pose of a blow, `t` of the way through. */
export const strike = (attack, t, time = 0, aloft = false) => ({ clip: 'attack', attack, t, time, aloft, stance: 'boxing', gust: 0.45 });
