import { createHuman, CLIPS, HAND_POSES } from '../human.js';
import { MOVES, STANCES, BOWS } from '../human/martial.js';
import { DANCES } from '../human/dance.js';
import { boneAt } from '../human/carry.js';

const attacks = [...new Set(['slash', 'chop', 'thrust', 'smite', 'punch', 'shove', ...MOVES])];
const alias = { guard: 'stance', knockdown: 'ko', kick: 'front-kick', block: 'high-block', dodge: 'slip' };
const slug = (s) => s.toLowerCase().replaceAll(' ', '-');
const seconds = { idle: 3, dance: 6, wave: 2.1, stance: 2, talk: 3, read: 4, yell: 2.2, flip: 1.6, bow: 1.6 };

// Keep the original clip sampler for authored takes. The live path uses the
// engine's motion solver, hand articulation, grip sizing and two-handed IK.
export function liveMotion(GFX, hero, body, sampled, ratio) {
  const clips = [...new Set([...sampled.clips, ...CLIPS, ...attacks])];
  const actions = { attacks, stances: STANCES, dances: DANCES, bows: Object.keys(BOWS), hands: Object.keys(HAND_POSES) };
  let guide, current = { clip: 'idle' }, style = {}, custom = false;
  function driver() {
    if (!guide) {
      guide = createHuman(GFX, { sex: hero.sex, outfit: [], detail: 0.3, motionOnly: true,
        hair: null, brows: null, beard: null, glasses: null, style });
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
    throw new RangeError('Unknown Zenith action: ' + key);
  }
  function stateOf(state) {
    if (state === 'frozen') return state;
    const key = slug(state.clip ?? 'idle');
    const name = alias[key] ?? key;
    const attack = attacks.includes(name) ? name : state.attack ?? style.attack;
    const clip = attacks.includes(name) ? 'attack' : name;
    if (!CLIPS.includes(clip)) throw new RangeError('Unknown Zenith action: ' + key);
    if (attack && !attacks.includes(attack)) throw new RangeError('Unknown Zenith attack: ' + attack);
    const d = duration(key);
    const time = state.time ?? (state.t ?? 0) * d;
    const t = state.t ?? (((time * (state.speed ?? 1)) % d + d) % d) / d;
    return { ...state, clip, t, time, attack, from: state.from && stateOf(state.from) };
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
  function livePose(state = {}) {
    const resolved = stateOf(state);
    current = state;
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
      state.after?.(dst);
    });
    place(true);
    return hero;
  }
  function pose(state = {}) {
    const baked = (s) => {
      if (!s) return true;
      if (s === 'frozen' || s.stance || s.dance || s.bow || s.speaking) return false;
      const key = slug(s.clip ?? 'idle');
      return sampled.clips.includes(key === 'attack' ? s.attack : key);
    };
    if (custom || held('L') || held('R') || !baked(state) || !baked(state.from)) return livePose(state);
    sampled.pose(state);
    current = state;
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
    follow(skeleton, scale) { sampled.follow(skeleton, scale); place(false); return hero; },
    setStyle(next) { style = next; custom = true; driver().setStyle(style); return livePose(current); },
    hands(shape, options) { custom = true; driver().hands(shape, options); return livePose(current); },
    face(change) { custom = true; driver().face(change); return livePose(current); },
    freeze() { livePose(current); guide.freeze(); return hero; },
    point(name, point) { return hero.skeleton.point(name, point); },
  };
  return { api, disposeDriver };
}
