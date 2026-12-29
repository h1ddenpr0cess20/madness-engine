import { createHuman, CLIPS, HAND_POSES } from '../human.js';
import { MOVES, STANCES, BOWS } from '../human/martial.js';
import { slouched } from '../human/motion.js';
import { DANCES } from '../human/dance.js';
import { FLIGHTS } from '../human/flight.js';
import { boneAt } from '../human/carry.js';

const attacks = [...new Set(['slash', 'chop', 'thrust', 'smite', 'punch', 'shove', ...MOVES])];
const alias = { guard: 'stance', knockdown: 'ko', kick: 'front-kick', block: 'high-block', dodge: 'slip' };
const slug = (s) => s.toLowerCase().replaceAll(' ', '-');
const seconds = { idle: 3, dance: 6, wave: 2.1, stance: 2, talk: 3, read: 4, yell: 2.2, flip: 1.6, bow: 1.6, play: 8, sing: 8, fly: 4 };

// One-shot actions finish in a different pose. Only automatic replays
// include a recovery. Explicit t still reaches and holds the authored end.
const recovery = { ko: 0.52, sit: 0.64, read: 0.78, noto: 0.62 };
function replay(clip, t) {
  // (Slouched in a seat, he stays in it.)
  if (clip === 'slouch') return 1;
  const start = recovery[clip];
  if (!start) return t;
  const end = clip === 'ko' || clip === 'noto' ? 0.85 : start;
  return end * (t <= start ? t / start : (1 - t) / (1 - start));
}

// Keep the original clip sampler for authored takes. The live path uses the
// engine's motion solver, hand articulation, grip sizing and two-handed IK.
export function liveMotion(GFX, hero, body, sampled, ratio) {
  const clips = [...new Set([...sampled.clips, ...CLIPS, ...attacks])];
  const actions = { attacks, stances: STANCES, dances: DANCES, flights: FLIGHTS, bows: Object.keys(BOWS), hands: Object.keys(HAND_POSES) };
  // (`laid`: how far the hands are to lying on the thighs, and were in the pose that was frozen.)
  let guide, current = { clip: 'idle' }, style = {}, custom = false, frozen, laid = 0, settled = 0;
  function driver() {
    if (!guide) {
      guide = createHuman(GFX, { sex: hero.sex, outfit: [], detail: 0.3, motionOnly: true,
        hair: null, brows: null, beard: null, glasses: null, style });
      // (It is posed for the hero, whose lids meet sooner than its own.)
      guide.skeleton.lids = hero.skeleton.lids;
      // Only items equipped after setup belong in the hero's scene.
      guide.group.clear();
      guide.group.name = 'Held items';
      body.add(guide.group);
    }
    return guide;
  }
  const held = (hand) => guide?.held(hand) ?? null;
  function duration(key) {
    const name = slug(key);
    if (sampled.clips.includes(name)) return sampled.duration(name);
    if (attacks.includes(name) || CLIPS.includes(name)) return seconds[name] ?? 1.2;
    if (Object.hasOwn(alias, name)) return duration(alias[name]);
    throw new RangeError('Unknown hero action: ' + key);
  }
  function stateOf(state) {
    if (state === 'frozen') return state;
    const key = slug(state.clip ?? 'idle');
    const name = alias[key] ?? key;
    const attack = attacks.includes(name) ? name : state.attack ?? style.attack;
    const clip = attacks.includes(name) ? 'attack' : name;
    if (!CLIPS.includes(clip)) throw new RangeError('Unknown hero action: ' + key);
    if (attack && !attacks.includes(attack)) throw new RangeError('Unknown hero attack: ' + attack);
    const d = duration(key);
    const time = state.time ?? (state.t ?? 0) * d;
    const phase = state.t ?? (((time * (state.speed ?? 1)) % d + d) % d) / d;
    const loop = state.loop ?? state.t == null;
    const t = loop ? replay(clip === 'attack' ? attack : clip, phase) : phase;
    return { ...state, clip, t, time, attack, loop, from: state.from && stateOf(state.from) };
  }

  // Convert the carrier matrix through the two wrist frames. The blade
  // retains the solver's slant and local orientation even during a crossfade.
  const fromHand = new GFX.Matrix4(), toHand = new GFX.Matrix4(), offset = new GFX.Matrix4();
  const local = {};
  function handMatrix(m, skel, bone) {
    return m.set(...boneAt(skel, bone), 0, 0, 0, 1);
  }
  function place(refresh) {
    for (const side of ['L', 'R']) {
      const item = held(side);
      if (!item) continue;
      const bone = 'hand' + side, object = item.group ?? item;
      if (refresh) {
        const src = guide.skeleton, dst = hero.skeleton;
        const p = src.pivots[src.index.get(bone)], q = dst.pivots[dst.index.get(bone)];
        const relative = handMatrix(fromHand, src, bone).invert().multiply(object.matrix);
        const transform = local[side] ??= new GFX.Matrix4();
        offset.makeTranslation(...q.map((v, i) => v - p[i] * ratio));
        transform.copy(offset).multiply(new GFX.Matrix4().makeScale(ratio, ratio, ratio)).multiply(relative);
      }
      object.matrix.multiplyMatrices(handMatrix(toHand, hero.skeleton, bone), local[side]);
      object.matrixWorldNeedsUpdate = true;
    }
  }
  // Keep the actual displayed pose. Re-solving the starting frame would
  // apply shoulder, finger and grip corrections to it a second time.
  function freeze() {
    frozen ??= hero.skeleton.pose.map(() => new Float64Array(9));
    settled = laid;
    hero.skeleton.pose.forEach((p, i) => {
      frozen[i].set(p.rot);
      frozen[i].set(p.move, 3);
      frozen[i].set(p.scale, 6);
    });
    guide?.freeze();
    hero.steady?.();
    return hero;
  }
  const rotation = new GFX.Euler(), source = new GFX.Quaternion(), target = new GFX.Quaternion();
  function blendSnapshot(dst, mix) {
    // Rig turns are ZYX. Their inverses are XYZ, supported by both renderers.
    dst.pose.forEach((p, i) => {
      const a = frozen[i];
      if (mix > 0) {
        source.setFromEuler(rotation.set(-a[0], -a[1], -a[2]));
        target.setFromEuler(rotation.set(-p.rot[0], -p.rot[1], -p.rot[2]));
        rotation.setFromQuaternion(source.slerp(target, mix));
        p.rot[0] = -rotation.x; p.rot[1] = -rotation.y; p.rot[2] = -rotation.z;
      }
      for (let j = 0; j < 3; j++) {
        if (mix === 0) p.rot[j] = a[j];
        p.move[j] = a[j + 3] * (1 - mix) + p.move[j] * mix;
        p.scale[j] = a[j + 6] * (1 - mix) + p.scale[j] * mix;
      }
    });
  }
  function livePose(state = {}) {
    const resolved = stateOf(state);
    current = state;
    const snapshot = frozen && resolved.from === 'frozen' && resolved.mix < 1;
    const armed = held('L') || held('R');
    const on = resolved.from ? Math.max(0, Math.min(1, resolved.mix ?? 1)) : 1;
    laid = armed ? 0 : slouched(resolved) * on + (snapshot ? settled : slouched(resolved.from)) * (1 - on);
    if (snapshot && !armed) delete resolved.from;
    driver().pose(resolved);
    sampled.follow(guide.skeleton, ratio, (dst) => {
      // The wider shoulders leave the support hand off the handle. Match
      // the solver's shoulder-to-wrist spans as the second hand closes.
      if (guide.supportGrip) {
        const src = guide.skeleton;
        for (const side of ['L', 'R']) {
          for (const joint of ['clavicle', 'arm', 'fore', 'hand']) {
            const i = dst.index.get(joint + side), j = dst.parents[i];
            const a = src.index.get(joint + side), b = src.parents[a];
            for (let k = 0; k < 3; k++) {
              const span = (src.pivots[a][k] - src.pivots[b][k]) * ratio;
              dst.pose[i].move[k] += guide.supportGrip * (span - (dst.pivots[i][k] - dst.pivots[j][k]));
            }
          }
        }
      }
      // For held items let the two-hand solver take over as the blend
      // progresses. Unarmed transitions interpolate the solved poses directly.
      if (snapshot) {
        const u = Math.max(0, resolved.mix);
        const mix = armed ? 1 - (1 - u) ** 4 : u;
        blendSnapshot(dst, mix);
      }
      state.after?.(dst, laid);
    }, { ...resolved, dance: state.dance ?? style.dance, from: snapshot ? 'frozen' : resolved.from });
    place(true);
    return hero;
  }
  function pose(state = {}) {
    const baked = (s) => {
      if (!s) return true;
      if (s === 'frozen' || s.stance || s.dance || s.bow || s.speaking || s.aloft) return false;
      const key = slug(s.clip ?? 'idle');
      if ((s.loop ?? s.t == null) && (recovery[alias[key] ?? key] || ['talk', 'win', 'wave', 'yell'].includes(key))) return false;
      return sampled.clips.includes(key === 'attack' ? s.attack : key);
    };
    if (custom || held('L') || held('R') || !baked(state) || !baked(state.from)) return livePose(state);
    sampled.pose(state);
    current = state;
    laid = 0;
    return hero;
  }
  function hold(thing, options) {
    driver().hold(thing, options);
    return livePose(current);
  }
  function release(hand = 'R') {
    const thing = guide?.release(hand) ?? null;
    if (thing) pose(current);
    return thing;
  }
  function disposeDriver() {
    if (!guide) return;
    guide.release('R');
    guide.release('L');
    guide.group.parent?.remove(guide.group);
    guide.body.geometry.dispose();
    for (const m of new Set(Object.values(guide.materials))) m.dispose?.();
  }
  const api = {
    clips, actions, duration, bakedClips: sampled.clips, pose, livePose, hold, held, release,
    follow(skeleton, scale) { sampled.follow(skeleton, scale); laid = 0; place(false); return hero; },
    /** Poses again as last posed, after a change to what is worn. */
    repose() { return pose(current); },
    setStyle(next) { style = next; custom = true; driver().setStyle(style); return livePose(current); },
    hands(shape, options) { custom = true; driver().hands(shape, options); return livePose(current); },
    face(change) { custom = true; driver().face(change); return livePose(current); },
    freeze,
    point(name, point) { return hero.skeleton.point(name, point); },
  };
  return { api, disposeDriver };
}
