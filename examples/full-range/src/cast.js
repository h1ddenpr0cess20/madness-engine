/** Him, and whatever he has in his hands or under him. `play(move, t, ...)` puts them where they are at that moment. */
import * as GFX from 'madness-engine/gfx';
import { createTrainer } from 'madness-engine/people/trainer';
import { expressionOf, mixFaces, poseFace } from 'madness-engine/people/human/face';
import { createAbWheel, createBarbell, createDumbbell, createGripper, createKettlebell, createPushupBar, createYogaMat } from 'madness-engine/props/gym';
import { lit, mapped, ZONES } from './body.js';
import { fitOf } from './fit.js';
import { EASE_POSE } from './moves.js';
import { createPoser } from './posture.js';
import { createFlesh } from './flesh.js';
import { KIND } from './press.js';

const kindOf = (mesh) => {
  const n = mesh.name, m = mesh.material.name ?? '';
  if (/ edges$/.test(n)) return 0;
  if (/^(arms|legs)$/.test(n)) return KIND.skin; if (/^shirt/.test(n)) return KIND.shirt; if (/^shorts/.test(n)) return KIND.shorts; if (/^socks/.test(n)) return KIND.socks; if (/^(shoe|sole)/.test(n)) return KIND.shoes;
  if (m.startsWith('Skin')) return KIND.face; if (m.startsWith('Iris')) return KIND.eye; if (m.startsWith('Brows')) return KIND.brow; if (/Groom|hair/i.test(m + n)) return KIND.hair;
  return 0;
};
const PART = { iron: KIND.iron, grip: KIND.iron, steel: KIND.steel, accent: KIND.accent, mat: KIND.mat };

export async function createCast() {
  const scene = new GFX.Scene(), man = await createTrainer(GFX, { hairStyle: 'crop' }), flesh = (() => { let made = null; return () => (made ??= createFlesh(man)); })(), poser = createPoser(man, flesh), root = man.group.children[0], k = man.skeleton, coded = [];
  scene.add(man.group); man.pose({ clip: 'idle', time: 0 });
  man.group.traverse((m) => {
    if (!m.isMesh) return; const kind = m.userData.kind = kindOf(m); if (!kind) return;
    if (kind === KIND.eye || kind === KIND.brow || kind === KIND.hair) { m.userData.bumps = kind === KIND.hair ? 1.6 : 0; return; }
    const { surface } = m.userData, count = m.geometry.attributes.position.count, color = new GFX.BufferAttribute(new Float32Array(count * 3), 3), face = kind === KIND.face;
    m.geometry.setAttribute('color', color); m.userData.bumps = face ? 0.8 : kind === KIND.skin ? 1.5 : 0; m.userData.level = 2;
    // (All but the face are drawn from what they are and how they are lit, not from a picture.)
    if (!face) m.material = Object.assign(new GFX.MeshBasicMaterial({}), { name: m.material.name, normalMap: kind === KIND.skin ? m.material.normalMap : null, vertexColors: true }); else m.material.vertexColors = true;
    if (kind === KIND.shoes || kind === KIND.socks) { const light = /sole|lace|flash|rand/.test(m.name) ? 1 : 0; for (let i = 0; i < count; i++) color.array[3 * i + 1] = light; return; }
    coded.push({ own: mapped(surface), color, face });
  });
  let working = null;
  function warm(works, side) { const key = JSON.stringify([works, side]); if (key === working) return; working = key; for (const c of coded) { lit(c.own, works, c.color.array, c.face, side); c.color.needsUpdate = true; } }

  // ——— What he trains with.
  const props = { barbell: createBarbell(GFX), bellL: createDumbbell(GFX), bellR: createDumbbell(GFX), kettlebell: createKettlebell(GFX, { size: 1.12 }), barL: createPushupBar(GFX), barR: createPushupBar(GFX), wheel: createAbWheel(GFX), gripper: createGripper(GFX), mat: createYogaMat(GFX), chair: createChair() };
  for (const p of Object.values(props)) { p.group.traverse((m) => { if (m.isMesh) m.userData.kind = p === props.gripper && m.userData.part === 'accent' ? KIND.iron : PART[m.userData.part]; }); p.group.visible = false; p.group.matrixAutoUpdate = true; scene.add(p.group); }
  function createChair() {
    // An office chair with the wheels off: a seat 0.46 up, a low back, four thin legs.
    const group = new GFX.Group(), put = (g, part, at, turn = [0, 0, 0]) => { const m = new GFX.Mesh(g, new GFX.MeshBasicMaterial({})); m.position.set(...at); m.rotation.set(...turn); m.userData.part = part; group.add(m); };
    put(new GFX.BoxGeometry(0.46, 0.05, 0.44), 'accent', [0, 0.435, 0]); put(new GFX.BoxGeometry(0.42, 0.26, 0.03), 'accent', [0, 0.77, -0.245], [-0.1, 0, 0]);
    for (const x of [-1, 1]) { put(new GFX.CylinderGeometry(0.011, 0.011, 0.44, 12), 'steel', [x * 0.2, 0.21, 0.2], [-0.05, 0, x * 0.05]); put(new GFX.CylinderGeometry(0.011, 0.011, 0.92, 12), 'steel', [x * 0.2, 0.44, -0.235], [-0.06, 0, x * 0.02]); }
    return { group };
  }
  const floor = new GFX.Mesh(new GFX.PlaneGeometry(4.2, 4.2), new GFX.MeshBasicMaterial({})); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.004; floor.userData.kind = KIND.floor; scene.add(floor);

  const v = new GFX.Vector3(), basis = new GFX.Matrix4(), world = (bone, p) => { v.set(...k.point(bone, p)).applyMatrix4(root.matrixWorld); return [v.x, v.y, v.z]; }, pivot = (n) => k.pivots[k.index.get(n)];
  const add = (a, b, q = 1) => a.map((x, i) => x + b[i] * q), sub = (a, b) => add(a, b, -1), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** Hand `S`: the middle of what it holds, `thick` off the palm, the way it runs, the way the palm faces, and across it. */
  function held(S, thick) { const h = poser.palm(S), [o, r, f] = [h.at, add(h.at, h.run), add(h.at, h.face)].map((p) => world(`hand${S}`, p)), run = unit(sub(r, o)), face = unit(sub(f, o)); return { at: add(o, face, thick), run, face, across: cross(run, face) }; }
  /** Lays `group` with its origin at `at`, its x along `x` and its y as near `y` as may be. */
  function lay(group, at, x, y) { const X = unit(x), Y = unit(add(y, X, -dot(X, y))), Z = cross(X, Y); basis.set(X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, 0, 0, 0, 1); group.quaternion.setFromRotationMatrix(basis); group.position.set(...at); group.visible = true; }

  const HANDLE = {
    barbell() { const a = held('L', 0.014), b = held('R', 0.014); lay(props.barbell.group, a.at.map((q, i) => (q + b.at[i]) / 2), sub(a.at, b.at), [0, 1, 0]); },
    dumbbells(_, S = 'both') { for (const s of S === 'both' ? ['L', 'R'] : [S]) { const h = held(s, 0.0165); lay(props[`bell${s}`].group, h.at, h.across, h.run); } },
    /** Which way it hangs from the hand: on past the fingers, back over the wrist, or straight down. */
    kettlebell(how = 'down', side_ = 'both') {
      const S = side_ === 'both' ? null : side_, a = held(S ?? 'L', 0.016), b = held(S ?? 'R', 0.016), at = a.at.map((q, i) => (q + b.at[i]) / 2), across = S ? a.across : how === 'horns' || how === 'up' ? [1, 0, 0] : sub(a.at, b.at);
      const hang = how === 'up' ? [0, 1, 0] : how === 'on' ? unit(add(a.run, b.run)) : how === 'wrist' ? unit(add(a.face, a.run, 0.35).map((q) => -q)) : [0, -1, 0]; lay(props.kettlebell.group, at, across, hang.map((q) => -q));
    },
    pushupbars() { for (const S of ['L', 'R']) { const h = held(S, 0.0165), g = props[`bar${S}`].group; g.position.set(h.at[0], props.barL.height, h.at[2]); g.rotation.set(0, 0, 0); g.visible = true; } },
    wheel() { const a = held('L', 0.0165), b = held('R', 0.0165), at = a.at.map((q, i) => (q + b.at[i]) / 2); lay(props.wheel.group, [at[0], props.wheel.radius, at[2]], [1, 0, 0], [0, 1, 0]); props.wheel.roll(at[2]); },
    gripper(how, S = 'R', shut = 0) { const h = held(S, 0.028); lay(props.gripper.group, h.at, h.run.map((q) => -q), h.across.map((q) => q * (S === 'R' ? 1 : -1))); props.gripper.squeeze(shut); },
  };
  // Points of the outside of what he holds, in its own frame: what must stay out of him.
  const ring = (x, y, z, axis, r, n = 10) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r; return axis === 0 ? [x, y + c, z + s] : axis === 1 ? [x + c, y, z + s] : [x + c, y + s, z]; });
  const OUTSIDE = {
    barbell: Array.from({ length: 17 }, (_, i) => ring((i / 8 - 1) * 0.5, 0, 0, 0, 0.014, 4)).flat(), bell: [-1, 1].flatMap((m) => [props.bellL.grip, (props.bellL.grip + props.bellL.reach) / 2, props.bellL.reach].flatMap((x) => ring(m * x, 0, 0, 0, props.bellL.girth * 0.93, 12))),
    kettlebell: [-0.8, -0.4, 0, 0.4, 0.8].flatMap((h) => ring(0, props.kettlebell.bell + h * props.kettlebell.girth, 0, 1, props.kettlebell.girth * Math.sqrt(1 - h * h), 14)).concat([[0, props.kettlebell.bell - props.kettlebell.girth, 0]]),
  };
  /** Where those are on `group`, as points of the posed body. */
  function outside(group, points) { group.updateMatrixWorld(true); basis.copy(root.matrixWorld).invert().multiply(group.matrixWorld); return points.map((p) => { v.set(...p).applyMatrix4(basis); return [v.x, v.y, v.z]; }); }
  const BURDEN = {
    barbell: () => { HANDLE.barbell(); return { both: outside(props.barbell.group, OUTSIDE.barbell) }; }, wheel: () => ({ both: [] }),
    dumbbells: (_, S = 'both') => { HANDLE.dumbbells(_, S); return Object.fromEntries((S === 'both' ? ['L', 'R'] : [S]).map((s) => [s, outside(props[`bell${s}`].group, OUTSIDE.bell)])); },
    kettlebell: (how, S = 'both') => { HANDLE.kettlebell(how, S); return { [S]: outside(props.kettlebell.group, OUTSIDE.kettlebell) }; },
  };
  const settle = () => scene.updateMatrixWorld(true);

  /**
   * `move` at `t`: how far through a repetition, or (a stretch) how far into it. `other` is its other side. `face` a name of an expression and
   * `much` of it. `ready` a posture to come from, `into` how far.
   */
  function play({ move, t = 0, idle = null, other = false, face = 'neutral', much = 1, blink = 0, works = move?.works ?? {}, breath = 0, fit = fitOf(move, t, other), solve = !fit }) {
    let found = null;
    const keys = move ? (other && move.other ? move.other : move.keys) : null;
    const { kit, hang, hand } = move ?? {}, mine = hand && other ? { L: 'R', R: 'L' }[hand] : hand; poser.burden = BURDEN[kit] ? () => BURDEN[kit](hang, mine) : null;
    man.pose({ clip: 'idle', time: idle ?? 0, after: (sk) => {
      if (!move) { if (idle === null) poser.lean(EASE_POSE, EASE_POSE, 0); } else if (move.stretch) found = keys.length > 2 ? poser.path(keys, t, fit, solve) : poser.lean(keys[0], keys[1], t, fit, solve); else found = poser.take(keys, t, fit, solve);
      if (breath && idle === null) { sk.turn('chest', -0.02 * breath, 0, 0); sk.compute(); }
      poseFace(sk, { ...mixFaces(expressionOf('neutral'), expressionOf(face), much), blink, auto: false }, 0); sk.compute();
    } });
    settle(); for (const p of Object.values(props)) p.group.visible = false;
    if (kit) HANDLE[kit]?.(hang, mine, move.shut ? move.shut(t) : 0);
    if (move?.chair) { props.chair.group.position.set(...move.chair); props.chair.group.visible = true; }
    props.mat.group.visible = Boolean(move && move.down > 0 && !move.chair); props.mat.group.rotation.y = move?.across ? Math.PI / 2 : 0; props.mat.group.position.set(...(move?.lies ?? [0, 0, 0])); props.mat.group.position.y = 0;
    warm(works, move?.lit && (other ? { L: 'R', R: 'L' }[move.lit] : move.lit)); settle(); return found;
  }
  // ——— What there is of him to see, for the cameras: points of him, and of what he holds, all through a move.
  const BONES = Object.fromEntries([...['neck', 'traps', 'chest', 'upperback', 'lats', 'abs', 'obliques', 'lowerback'].map((m) => [m, m === 'neck' ? 'neck' : ['abs', 'obliques', 'lowerback', 'lats'].includes(m) ? 'spine' : 'chest']), ['delts', 'armL'], ['biceps', 'armL'], ['triceps', 'armL'], ['forearms', 'foreL'], ['glutes', 'hips'], ['hipflexors', 'hips'], ['quads', 'thighL'], ['hams', 'thighL'], ['adductors', 'thighL'], ['calves', 'shinL']]), seen = new Map();
  const box = (p, r) => [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [p[0] + x * r, p[1] + y * r, p[2] + z * r])));
  /** { all, bust, muscle, face }: lists of points. */
  function seenOf(move, other = false) {
    const key = `${move?.id}/${other}`; if (seen.has(key)) return seen.get(key);
    const out = { all: [], bust: [], muscle: [], face: [] }, main = move && Object.entries(move.works).sort((a, b) => b[1] - a[1])[0]?.[0];
    for (const t of !move ? [0] : move.stretch ? [0, 1] : move.still ? [0] : [0, 0.17, 0.33, 0.5, 0.67, 0.83]) {
      play({ move, t, other }); const head = pivot('head'), top = add(head, [0, 0.13, 0.03]), H = world('head', top), limbs = ['L', 'R'].flatMap((S) => [world(`hand${S}`, add(poser.palm(S).at, poser.palm(S).run, 0.06)), world(`fore${S}`, pivot(`fore${S}`))]);
      const kit = Object.values(props).filter((p) => p.group.visible && p !== props.mat).flatMap((p) => { const g = p.group.matrixWorld, at = (x, y, z) => { v.set(x, y, z).applyMatrix4(g); return [v.x, v.y, v.z]; }; return p === props.barbell ? [-0.8, 0.8].flatMap((x) => [[0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]].map(([a, b]) => at(x, a, b))) : p === props.bellL || p === props.bellR ? [at(0.14, 0, 0), at(-0.14, 0, 0)] : p === props.kettlebell ? [at(0, -0.3, 0), at(0.1, -0.2, 0), at(-0.1, -0.2, 0)] : p === props.chair ? box([0, 0.45, 0], 0.25) : []; });
      const bust = [...box(H, 0.13), ...limbs, ...kit, world('chest', [0.2, 1.4, 0]), world('chest', [-0.2, 1.4, 0]), world('hips', [0, 1.05, 0])];
      out.bust.push(...bust); out.all.push(...bust, ...['L', 'R'].flatMap((S) => [world(`shin${S}`, pivot(`shin${S}`)), ...box(world(`foot${S}`, add(pivot(`foot${S}`), [0, -0.05, 0.06])), 0.06)]), ...box(world('hips', [0, 0.95, 0]), 0.12));
      if (!t) out.face.push(...box(add(H, [0, -0.01, 0]), 0.15));
      const focus = move?.focus, of = !move ? [0, 1.45, 0.1] : null, S = move?.lit && other ? { L: 'R', R: 'L' }[move.lit] : move?.lit ?? 'L', put = (bone, p, r) => out.muscle.push(...box(world(bone, S === 'R' && p[0] > 0 && !/^(hips|spine|chest|neck|head)$/.test(bone) ? [-p[0], p[1], p[2]] : S === 'R' ? [-p[0], p[1], p[2]] : p), r));
      if (of) out.muscle.push(...box(world('chest', of), 0.28)); else if (/^hand/.test(focus ?? '')) for (const q of focus === 'hands' ? ['L', 'R'] : [S]) out.muscle.push(...box(world(`hand${q}`, poser.palm(q).at), 0.14)); else if (focus === 'head') out.muscle.push(...box(add(H, [0, -0.08, 0]), 0.24));
      else if (main) { const [a, b, r] = ZONES[main]; put(BONES[main].replace(/L$/, S), a, 0.05 + r); put(BONES[main].replace(/L$/, S), b, 0.05 + r); if (r < 0.1 && !/L$/.test(BONES[main])) out.muscle.push(...box(world(BONES[main], [0, a[1], a[2]]), 0.18)); }
      else out.muscle.push(...box(H, 0.2));
    }
    seen.set(key, out); return out;
  }
  return { scene, man, flesh, poser, props, floor, play, seenOf };
}
