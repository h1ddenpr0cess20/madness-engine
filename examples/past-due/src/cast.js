/**
 * Who and what there is: Sam, his gun, his compound of stolen memory, those he owes, and what flies about. Each moment `clear()` puts everything away, and the
 * scene then puts out what it wants, where the score says it is. Nothing here remembers anything.
 *
 * Sam stands on his floor at the origin, y 0, facing +z. The wall is WALL away all round him, and the ground they come over is GROUND.
 */
import * as GFX from 'madness-engine/gfx';
import { createRamStealinSam } from 'madness-engine/people/ram-stealin-sam';
import { createRam } from 'madness-engine/props/ram';
import { coinShape, createCreditors, gather, letterShape } from './creditors.js';
import { bare, reach } from './limbs.js';
import { HIS, LIT, SKIN, THEIRS } from './look.js';
import { hash, SECOND } from './score.js';

const TAU = 2 * Math.PI;
export const WALL = 3, GROUND = -1.62, GUN = [-0.04, 1.06, 0.62];
export const mix = (a, b, t) => a + (b - a) * t, clamp = (t) => Math.min(1, Math.max(0, t)), smooth = (a, b, t) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
export const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
/** `p` turned by `yaw` about the upright. */
export const spun = ([x, y, z], yaw) => [x * Math.cos(yaw) + z * Math.sin(yaw), y, z * Math.cos(yaw) - x * Math.sin(yaw)];

/** His moves, for a fist or a boot on somebody: `contact` how far through it lands, `with` what, `push` the way they go. */
export const MOVES = {
  jab: { contact: 0.3, with: 'fistL', push: [0.1, 0.35, 1] }, cross: { contact: 0.34, with: 'fistR', push: [0.25, 0.3, 1] }, hook: { contact: 0.36, with: 'fistL', push: [-1, 0.35, 0.5] }, uppercut: { contact: 0.36, with: 'fistR', push: [0.1, 1.3, 0.6] },
  roundhouse: { contact: 0.42, with: 'shinR', push: [1, 0.3, 0.5] }, 'side-kick': { contact: 0.42, with: 'soleL', push: [0, 0.3, 1.2] }, 'front-kick': { contact: 0.4, with: 'soleR', push: [0, 0.2, 1] }, swing: { contact: 0.42, with: 'bat', push: [0.3, 0.5, 1] },
};

export async function createCast({ textureSize = 2048 } = {}) {
  const scene = new GFX.Scene(), hero = await createRamStealinSam(GFX, { textureSize }), k = hero.skeleton, body = hero.group.children[0], v = new GFX.Vector3();
  const theirs = createCreditors(), { poses } = theirs;
  scene.add(hero.group);
  hero.group.traverse((m) => { if (!m.isMesh) return; const n = m.material.name; m.userData.kind = m.name.endsWith(' edges') ? 0 : /^(Lens|Radiance)/.test(n) ? LIT : /^Skin/.test(n) ? SKIN : HIS; m.userData.level = 3.4; m.userData.bumps = 0.8; });

  // ——— Drawn from a pool: anything that is there more than once.
  const drawn = new GFX.MeshBasicMaterial({ name: 'drawn', vertexColors: true }), lamp = new GFX.MeshBasicMaterial({ name: 'lamp' }), pool = [], empty = new GFX.BufferGeometry(); let used = 0;
  function put(geometry, kind, matrix, material = drawn) {
    let m = pool[used++]; if (!m) { m = new GFX.Mesh(empty, drawn); m.matrixAutoUpdate = false; pool.push(m); scene.add(m); }
    m.visible = true; m.geometry = geometry; m.material = material; m.userData.kind = kind; m.matrix.copy(matrix); return m;
  }
  /** Where a thing is: at `p`, turned to `yaw`, tipped by `pitch`, rolled by `roll`, `s` as big, all of it about its own point `about`. */
  const euler = new GFX.Euler(0, 0, 0, 'YXZ'), q = new GFX.Quaternion(), at3 = new GFX.Vector3(), s3 = new GFX.Vector3(), shift = new GFX.Matrix4();
  const place = (p, [yaw = 0, pitch = 0, roll = 0] = [], s = 1, about = null) => { const m = new GFX.Matrix4().compose(at3.set(...p), q.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ')), s3.set(s, s, s)); return about ? m.multiply(shift.makeTranslation(-about[0], -about[1], -about[2])) : m; };

  // ——— What he stole. A stick is one unit long, along x, its light along the top.
  const shapeOf = (ram) => { const [board, gold, light] = ram.stick().children.map((m) => m.geometry), tone = (g) => (i) => { const c = g.attributes.color.array; return clamp(Math.max(c[3 * i], c[3 * i + 1], c[3 * i + 2]) ** (1 / 2.2) * 1.15); }; return { solid: gather().geometry(board, tone(board)).geometry(gold, tone(gold)).done(), light: gather().geometry(light, 1).done() }; };
  const fine = shapeOf(createRam(GFX)), plain = shapeOf(createRam(GFX, { fine: false }));
  const laid = (g, m) => { const c = gather().geometry(g).done(); c.applyMatrix4(m); return c; };
  const stick = (p, turn, s = 0.5, { lit = 1, how = fine } = {}) => { const m = place(p, turn, s, [0, 0.15, 0]); put(how.solid, HIS, m); put(how.light, LIT, m, lamp).userData.tint = [lit, lit, lit]; };

  // ——— The compound: a ring of sticks on end, wire along the top of it, and a floor laid out like the back of a note.
  const copies = (geometry, kind, n, material = drawn) => { const m = new GFX.InstancedMesh(geometry, material, n); m.count = n; m.userData.kind = kind; scene.add(m); return m; };
  const POSTS = 30, post = new GFX.Matrix4().makeRotationZ(Math.PI / 2).premultiply(shift.makeTranslation(0.155 * 1.95, 0, 0).clone()).multiply(new GFX.Matrix4().makeScale(1.95, 1.95, 1.95)), posts = [copies(laid(plain.solid, post), HIS, POSTS), copies(laid(plain.light, post), LIT, POSTS, lamp)];
  const INNER = 10, OUTER = 20, flatLay = (s) => new GFX.Matrix4().makeRotationX(-Math.PI / 2).multiply(new GFX.Matrix4().makeScale(s, s, s)).premultiply(new GFX.Matrix4().makeTranslation(0, 0, 0.155 * s)), boards = [[INNER, 0.92, 0.5], [OUTER, 1.42, 1.44]].map(([n, s, r]) => ({ n, s, r, solid: copies(laid(plain.solid, flatLay(s)), HIS, n), light: copies(laid(plain.light, flatLay(s)), LIT, n, lamp) }));
  const wire = (() => {
    const g = gather(), turns = 54, N = turns * 10, p = (i) => { const a = (i / N) * TAU, b = (i / N) * turns * TAU, r = WALL + 0.17 * Math.cos(b); return [Math.sin(a) * r, 0.17 * Math.sin(b), Math.cos(a) * r]; };
    for (let i = 0; i < N; i++) {
      const a = p(i), b = p(i + 1), d = sub(b, a), l = Math.hypot(...d), t = d.map((x) => x / l), u = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], m = Math.hypot(...x), e = x.map((c) => c / m), f = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]], w = 0.009, pos = [], nor = [], idx = [];
      for (let j = 0; j < 3; j++) { const c = Math.cos(j * TAU / 3), s = Math.sin(j * TAU / 3), n = e.map((_, y) => e[y] * c + f[y] * s); pos.push(...add(a, n, w), ...add(b, n, w)); nor.push(...n, ...n); const h = ((j + 1) % 3) * 2; idx.push(2 * j, 2 * j + 1, h, h, 2 * j + 1, h + 1); }
      g.add(pos, nor, idx, 0.1);
      if (i % 5 === 0) { const c = e.map((_, y) => e[y] + f[y]); g.add([...add(a, c, 0.05), ...add(a, c, -0.05), ...add(a, t, 0.02)], [...e, ...e, ...e], [0, 1, 2], 0.1); }
    }
    const m = new GFX.Mesh(g.done(), drawn); m.userData.kind = HIS; m.matrixAutoUpdate = false; scene.add(m); return m;
  })();
  /** `lights(a, r)` is how bright the light at angle `a` is, on the wall (r 1) or the floor (r 0 to 1); `turn` how far the floor has gone round; `gone` how far out the wall is thrown. */
  function compound({ lights = () => 1, turn = 0, wall = true, floor = true, y = 0 } = {}) {
    for (const m of [...posts, wire]) m.visible = wall; for (const b of boards) b.solid.visible = b.light.visible = floor;
    wire.matrix.makeTranslation(0, 0.72 + y, 0);
    for (let i = 0; i < POSTS; i++) { const a = (i / POSTS) * TAU, l = lights(a, 1), h = (i % 2 ? 0.02 : -0.2) + GROUND + 0.975 + y; for (const m of posts) { m.instancePlace.array.set([Math.sin(a) * WALL, h, Math.cos(a) * WALL, a], 4 * i); m.instanceLook.array.set([1, l, l, l], 4 * i); m.instancePlace.needsUpdate = m.instanceLook.needsUpdate = true; } }
    // (Laid with their long sides pointing out from the middle, so that they are the rays of it.)
    boards.forEach((b, j) => { for (let i = 0; i < b.n; i++) { const a = (i / b.n) * TAU + turn * (j ? -1 : 1), r = b.r + b.s / 2, l = lights(a, j ? 0.6 : 0.2); for (const m of [b.solid, b.light]) { m.instancePlace.array.set([Math.sin(a) * r, y - 0.05, Math.cos(a) * r, a + Math.PI / 2], 4 * i); m.instanceLook.array.set([1, l, l, l], 4 * i); m.instancePlace.needsUpdate = m.instanceLook.needsUpdate = true; } } });
  }

  // ——— The gun: six sticks about a barrel, which go round one place at every shot.
  const gunBody = (() => {
    const g = gather(), lathe = (pts, tone) => { const l = new GFX.LatheGeometry(pts.map(([r, z]) => new GFX.Vector2(r, z)), 30); l.rotateX(Math.PI / 2); g.geometry(l, tone); };
    lathe([[0.001, -0.5], [0.12, -0.5], [0.15, -0.46], [0.2, -0.4], [0.2, -0.12], [0.17, -0.08], [0.17, -0.04], [0.001, -0.04]], 0.16); lathe([[0.206, -0.36], [0.21, -0.35], [0.21, -0.3], [0.206, -0.29]], 0.95); lathe([[0.206, -0.22], [0.21, -0.21], [0.21, -0.16], [0.206, -0.15]], 0.95);
    const bar = (r, h, at, tilt = 0) => { const c = new GFX.CylinderGeometry(r, r, h, 12); c.rotateX(tilt); c.translate(...at); g.geometry(c, 0.1); };
    bar(0.026, 0.2, [0, -0.27, -0.36], 0.25); bar(0.024, 0.14, [0, 0.24, -0.32]); bar(0.024, 0.14, [0, 0.24, -0.1]); const top = new GFX.CylinderGeometry(0.024, 0.024, 0.26, 12); top.rotateX(Math.PI / 2); top.translate(0, 0.31, -0.21); g.geometry(top, 0.1);
    return g.done();
  })();
  const barrels = (() => { const s = 0.86, core = new GFX.CylinderGeometry(0.055, 0.055, 0.9, 14); core.rotateX(Math.PI / 2); core.translate(0, 0, 0.4); const solid = gather().geometry(core, 0.08), light = gather(), front = new GFX.TorusGeometry(0.19, 0.02, 8, 30); front.translate(0, 0, 0.6); solid.geometry(front, 0.95);
    for (let i = 0; i < 6; i++) { const m = new GFX.Matrix4().makeRotationZ((i / 6) * TAU).multiply(new GFX.Matrix4().makeTranslation(0, 0.07, 0.42)).multiply(new GFX.Matrix4().makeRotationY(-Math.PI / 2)).multiply(new GFX.Matrix4().makeScale(s, s, s)); solid.geometry(laid(fine.solid, m)); light.geometry(laid(fine.light, m)); }
    return { solid: solid.done(), light: light.done() }; })();
  const GRIP = { R: [0, -0.27, -0.36], L: [0, 0.31, -0.21] }, MUZZLE = 0.9;
  let aimed = null;
  /** Puts out the gun as it was last held. `spin` in sixths of a turn. */
  function layGun(at, yaw, pitch, spin, lit = 1) {
    const m = place(at, [yaw, pitch]); aimed = { at, yaw, pitch, m };
    put(gunBody, HIS, m); const turned = m.clone().multiply(new GFX.Matrix4().makeRotationZ((spin / 6) * TAU)); put(barrels.solid, HIS, turned); put(barrels.light, LIT, turned, lamp).userData.tint = [lit, lit, lit];
  }
  const gunPoint = (p) => { v.set(...p).applyMatrix4(aimed.m); return [v.x, v.y, v.z]; };

  // ——— What he bats letters back with: a stick on a handle.
  const bat = (() => {
    const g = gather(), grip = new GFX.CylinderGeometry(0.017, 0.015, 0.36, 14); grip.translate(0, 0.18, 0); g.geometry(grip, 0.08); const knob = new GFX.CylinderGeometry(0.026, 0.026, 0.02, 14); g.geometry(knob, 0.9);
    const m = new GFX.Matrix4().makeTranslation(0.155 * 0.86, 0.36 + 0.43, 0).multiply(new GFX.Matrix4().makeRotationZ(Math.PI / 2)).multiply(new GFX.Matrix4().makeScale(0.86, 0.86, 0.86)); g.geometry(laid(fine.solid, m));
    const group = new GFX.Group(), solid = new GFX.Mesh(g.done(), drawn), light = new GFX.Mesh(laid(fine.light, m), lamp); solid.userData.kind = HIS; light.userData.kind = LIT; group.add(solid, light);
    return { group, handling: { hands: 'two-handed' }, gripBounds: { bottom: 0.05, top: 0.28 } };
  })();
  let holding = false;
  const hold = (on) => { if (on === holding) return; holding = on; if (on) hero.hold(bat, { hand: 'R' }); else hero.release('R'); };

  // ——— Theirs.
  const coin = coinShape(), letterGeometry = letterShape(), crowds = Object.fromEntries(Object.entries(poses).filter(([, p]) => p.far).map(([name, p]) => { const m = new GFX.InstancedMesh(p.far, drawn, 420); m.userData.kind = THEIRS; scene.add(m); return [name, m]; }));
  /** One of them, about its hips. `headless`: its coin is somewhere else. */
  const creditor = (pose, p, turn = [], { headless = false, far = false } = {}) => put(poses[pose][far ? 'far' : headless ? 'body' : 'full'], THEIRS, place(add(p, [0, 1, 0]), turn, 1, [0, 1, 0]));
  /** Where the coin of one in `pose` at `p` is. */
  const coinOf = (pose, p, turn = []) => { v.set(...poses[pose].head.at).applyMatrix4(place(add(p, [0, 1, 0]), turn, 1, [0, 1, 0])); return [v.x, v.y, v.z]; };
  function crowd(pose, list) { const m = crowds[pose], { array: a } = m.instancePlace, { array: b } = m.instanceLook; let n = m.visible ? m.count : 0; m.visible = true; for (const [x, y, z, yaw, s = 1] of list) { if (n >= 420) break; a.set([x, y, z, yaw], 4 * n); b.set([s, 1, 1, 1], 4 * n); n++; } m.count = n; m.instancePlace.needsUpdate = m.instanceLook.needsUpdate = true; }
  const LONG = 3.7, ladderShape = (() => { const g = gather(); for (const x of [-0.24, 0.24]) g.box([0.045, LONG, 0.06], [x, LONG / 2, 0], 0.55); for (let y = 0.2; y < LONG; y += 0.29) g.box([0.46, 0.035, 0.035], [0, y, 0], 0.55); return g.done(); })();

  // ——— Him.
  const pivot = (n) => k.pivots[k.index.get(n)], past = (S, by) => add(pivot(`hand${S}`), sub(pivot(`hand${S}`), pivot(`fore${S}`)), by);
  const SPOTS = {
    fistL: ['handL', past('L', 0.38)], fistR: ['handR', past('R', 0.38)], soleL: ['footL', add(pivot('footL'), [0, -0.085, 0.03])], soleR: ['footR', add(pivot('footR'), [0, -0.085, 0.09])], shinR: ['footR', add(pivot('footR'), [0, 0.03, 0.09])],
    head: ['head', add(pivot('head'), [0, 0.09, 0.05])], chest: ['chest', add(pivot('chest'), [0, 0.06, 0.14])], hips: ['hips', pivot('hips')], handL: ['handL', past('L', 0.3)], handR: ['handR', past('R', 0.3)],
  };
  function where(name) {
    if (name === 'bat') { v.set(0.13, 0.86, 0).applyMatrix4(bat.group.matrixWorld); return [v.x, v.y, v.z]; }
    const [bone, p] = SPOTS[name]; v.set(...k.point(bone, p)).applyMatrix4(body.matrixWorld); return [v.x, v.y, v.z];
  }
  const settle = () => scene.updateMatrixWorld(true);
  function stand(p = [0, 0, 0], yaw = 0) { hero.group.visible = true; hero.group.position.set(...p); hero.group.rotation.set(0, yaw, 0); hero.group.updateMatrixWorld(true); }
  const face = (sk, hard, yell = 0) => { sk.turn('jaw', 0.36 * yell, 0, 0); for (const [S, m] of [['L', 1], ['R', -1]]) { sk.move(`brow${S}`, -0.003 * hard * m, -0.0045 * hard, 0); } };
  const FISTS = { clip: 'stance', stance: 'boxing', time: 0 };

  // Where each of his moves lands, from where he stands, and the way it came.
  const REACH = {}, PATHS = {};
  const strike = (move, t, time = 0) => (move === 'swing' ? { clip: 'attack', attack: 'swing', stance: 'batter', t, time, gust: 0.4 } : { clip: 'attack', attack: move, stance: 'boxing', t, time, gust: 0.4 });
  for (const [name, m] of Object.entries(MOVES)) { hold(name === 'swing'); stand(); PATHS[name] = Array.from({ length: 9 }, (_, i) => { hero.pose(strike(name, m.contact * (0.6 + 0.05 * i))); settle(); return where(m.with); }); REACH[name] = PATHS[name].at(-1); }
  hold(false);
  /** How far through a move he is, `s` seconds from its landing, `before` and `after` it the time there is. */
  function through(m, s, before, after) {
    const wind = Math.min(0.26, before * 0.6), back = Math.min(0.42, after * 0.5), rest = Math.min(0.06, after * 0.12);
    if (s < 0) { const u = clamp(1 + s / wind); return m.contact * (u < 0.6 ? 0.62 * smooth(0, 0.6, u) : 0.62 + 0.38 * ((u - 0.6) / 0.4) ** 1.4); }
    return s < rest ? m.contact + 0.08 * (s / rest) : mix(m.contact + 0.08, 0.82, smooth(0, 1, (s - rest) / back));
  }
  const nothing = () => { hero.group.visible = false; };

  const sam = {
    /** He waits, his cape going. */
    watch(beat, { yaw = 0, gust = 0.45, at = [0, 0, 0], look = 0 } = {}) { hold(false); stand(at, yaw); hero.pose({ clip: 'idle', time: beat * SECOND, gust, after: (sk) => { face(sk, 0.6); sk.turn('head', look, 0, 0); sk.turn('chest', -0.08); for (const [S, m] of [['L', 1], ['R', -1]]) { sk.compute(); reach(sk, 'arm', S, [m * 0.26, 1.02, 0.03], [m, 0, -0.6]); } } }); },
    /** The gun going, at `yaw` and `pitch`; `kick` 0 to 1 how much of the last shot he still feels. */
    gun(beat, { yaw = 0, pitch = 0, kick = 0, spin = 0, at = [0, 0, 0], lit = 1, yell = 0 } = {}) {
      hold(false); stand(at, yaw); const back = add(GUN, [0, 0.02 * kick, -0.09 * kick]), tilt = pitch - 0.025 * kick, on = (p) => add(back, [p[0], p[1] * Math.cos(tilt) - p[2] * Math.sin(tilt), p[1] * Math.sin(tilt) + p[2] * Math.cos(tilt)]);
      hero.pose({ ...FISTS, time: beat * SECOND, gust: 0.75, after: (sk) => {
        bare(sk); face(sk, 1, yell); sk.move('hips', 0, -0.13, -0.03 - 0.03 * kick); sk.turn('spine', 0.1 - 0.05 * kick, 0.0, 0); sk.turn('chest', 0.06 - 0.08 * kick, 0.12, 0); sk.turn('neck', -0.02, -0.06, 0); sk.turn('head', -0.06 + tilt * 0.4, -0.06, 0); sk.compute();
        const y = pivot('footL')[1]; reach(sk, 'leg', 'L', [0.27, y, 0.26], [0.35, 0, 1], { down: [0, -1, 0], across: [1, 0, -0.25] }); reach(sk, 'leg', 'R', [-0.33, y, -0.28], [-0.7, 0, 1], { down: [0, -1, 0], across: [1, 0, 0.6] });
        reach(sk, 'arm', 'R', add(on(GRIP.R), [-0.05, 0.03, -0.09]), [-1, -0.1, -0.7], { down: [0.25, -0.2, 0.95], across: [0, 1, 0.2] }); reach(sk, 'arm', 'L', add(on(GRIP.L), [0.09, 0.07, -0.02]), [1, -0.25, -0.2], { down: [-0.85, -0.5, 0.1], across: [0.1, 0, 1] });
      } });
      hero.group.updateMatrixWorld(true); layGun(add(at, spun(back, yaw)), yaw, tilt, spin, lit);
    },
    /** A move landing: `s` seconds from it, with `before` and `after` it the time there is. `yell` as it goes in. */
    blow(move, s, { beat = 0, before = 1, after = 1, at = [0, 0, 0], yaw = 0 } = {}) { hold(move === 'swing'); stand(at, yaw); hero.pose({ ...strike(move, through(MOVES[move], s, before, after), beat * SECOND), after: (sk) => face(sk, 1, 0.8 * (s < 0 ? clamp(1 + s / 0.25) : Math.exp(-s / 0.12))) }); if (move === 'swing') hero.group.updateMatrixWorld(true); },
    /** Down out of the air onto one knee: he lands at `s` 0. */
    pound(s, time) { hold(false); const up = s < 0 ? 5.5 * Math.min(1, -s / 0.5) ** 1.3 : 0; stand([0, up, 0]); hero.pose({ clip: 'fly', flight: 'land', time, t: s < 0 ? mix(0.2, 0.36, clamp(1 + s / 0.3)) : 0.36 + 0.28 * clamp(s / 1.6), gust: s < 0 ? 0.9 : 0.35 + 0.5 * Math.exp(-s / 0.4) }); },
    /** In the air over it all, his arms out. */
    hover(beat, { at = [0, 1.4, 0], yaw = 0, wide = 1 } = {}) { hold(false); stand(at, yaw); hero.pose({ clip: 'fly', flight: 'hover', time: beat * SECOND, gust: 0.7, after: (sk) => { for (const [S, m] of [['L', 1], ['R', -1]]) { const a = sk.bone(`arm${S}`).rot, f = sk.bone(`fore${S}`).rot; a[0] = mix(a[0], -0.55, wide); a[2] = mix(a[2], m * 0.95, wide); f[0] = mix(f[0], -0.35, wide); } sk.bone('chest').rot[0] -= 0.12 * wide; } }); },
    away: nothing,
  };

  const cast = {
    scene, sam, where, reach: REACH, paths: PATHS, poses, coinOf, compound, creditor, crowd, gunPoint, stick, bat,
    muzzle: () => gunPoint([0, 0, MUZZLE]), get aimed() { return aimed; },
    coin: (p, turn, s = 1) => put(coin, THEIRS, place(p, turn, s)), letter: (p, turn, s = 1) => put(letterGeometry, THEIRS, place(p, turn, s)),
    /** A ladder on the ground at angle `yaw`, `far` out, leaning `lean` toward the wall (radians from upright; less than none is falling away). Gives back where on it is: (how far up, how far out from it). */
    ladder(yaw, far, lean) {
      const m = place(spun([0, GROUND, far], yaw), [yaw, -lean]); put(ladderShape, THEIRS, m);
      return (up, out = 0) => { v.set(0, up, out).applyMatrix4(m); return [v.x, v.y, v.z]; };
    },
    /** Puts everything away. */
    clear() { used = 0; aimed = null; for (const m of pool) m.visible = false; for (const m of [...posts, wire, ...boards.flatMap((b) => [b.solid, b.light]), ...Object.values(crowds)]) m.visible = false; nothing(); },
    settle() { settle(); }, SPOTS, hash,
  };
  cast.clear();
  return cast;
}
