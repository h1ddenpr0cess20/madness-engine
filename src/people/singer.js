import { TEMPO } from './human/motion.js';
import { add, applied, basis, clamp, clasp, cross, dot, handOf, mat, mul, scaled, sub, transpose, unit } from './sling/hand.js';
import { bendFingers, reachLimb } from './sling/reach.js';

/**
 * Somebody at a microphone: what `man.singAt(mic)` does. Like the sling and the drummer, it works from a figure's skeleton alone. A
 * loose one is taken in the hand, carried at the side, and brought to the mouth to sing or speak. To one on a stand he steps up: it is
 * set to the height of his mouth, and he keeps his mouth to it as he moves, a hand round the stand if it has nothing to play (a boom leaves
 * nothing there to hold, and both are free).
 */
const SUNG = new Set(['sing', 'talk', 'yell']);
/** Which way the ball points from the handle, held to the mouth: up and back, and in from the hand's own side. */
const HELD = { up: 0.62, back: 0.74, in: 0.3 };

export function createSinger(GFX, { skeleton, root, parent }) {
  let at = null, hands = null, lastOn = 0, frozenOn = 0;
  const pivot = (n) => skeleton.pivots[skeleton.index.get(n)], sideways = { L: 1, R: -1 };
  const M = new GFX.Matrix4(), N = new GFX.Matrix4(), one = new GFX.Vector3(1, 1, 1);
  /** Between his lips, as he is now: { p, R (the head's turn) }. */
  function mouth() {
    const { R, p } = mat(skeleton, 'head'), up = pivot('lipUpper'), low = pivot('lipLower');
    return { R, p: applied(R, scaled(add(up, low), 0.5), p) };
  }
  /** The skeleton's units to a meter. */
  const unitsPerMeter = () => { parent.updateWorldMatrix(true, false); const e = parent.matrixWorld.elements; return 1 / (Math.hypot(e[0], e[1], e[2]) || 1); };

  /** Stands him where his mouth, at rest, comes to the microphone, and brings that to the height of it. */
  function place(k) {
    const { mic } = at, { clear, range } = mic.station, lips = scaled(add(pivot('lipUpper'), pivot('lipLower')), 0.5 / k);
    mic.group.updateWorldMatrix(true, false);
    // (A little lower than his lips when he stands up straight: his knees give as he sings.)
    if (!at.set) { at.set = true; mic.setHeight(clamp(lips[1] * (root.scale.y || 1) - 0.012, ...range)); }
    N.makeTranslation(-lips[0], 0, -clear - lips[2] - 0.02);
    M.multiplyMatrices(mic.group.matrixWorld, N);
    if (root.parent) { root.parent.updateWorldMatrix(true, false); M.premultiply(N.copy(root.parent.matrixWorld).invert()); }
    M.decompose(root.position, root.quaternion, one);
    root.updateMatrix(); root.updateWorldMatrix(true, false);
    if (parent !== root) { parent.updateMatrix(); parent.updateWorldMatrix(false, false); }
  }
  /** The microphone on its stand as the skeleton has it: its turn, the middle of its ball, and the way out of its ball. */
  function stood() {
    const { mic } = at;
    mic.group.updateWorldMatrix(true, false); mic.station.microphone.updateWorldMatrix(false, false);
    const e = M.copy(parent.matrixWorld).invert().multiply(mic.station.microphone.matrixWorld).elements, s = Math.hypot(e[4], e[5], e[6]), dir = [e[4] / s, e[5] / s, e[6] / s], b = mic.station.ball;
    return { dir, tail: [e[12], e[13], e[14]], ball: [e[12] + e[4] * b, e[13] + e[5] * b, e[14] + e[6] * b], k: s };
  }

  /** The part of the stand a hand takes, as the skeleton has it. */
  function tube({ at: p, dir }) {
    const e = M.copy(parent.matrixWorld).invert().multiply(at.mic.group.matrixWorld).elements, to = ([x, y, z], w) => [0, 1, 2].map((i) => e[i] * x + e[4 + i] * y + e[8 + i] * z + e[12 + i] * w);
    return { spot: to(p, 1), dir: unit(to(dir, 0)) };
  }
  /** The arm that would hold it, with nothing to hold: as the other one is. */
  function loosen(S, on) {
    const other = S === 'L' ? 'R' : 'L';
    for (const n of ['arm', 'fore', 'hand']) {
      const r = skeleton.bone(n + S).rot, o = skeleton.bone(n + other).rot;
      [0.85, -0.85, -0.85].forEach((v, i) => { r[i] += (v * o[i] - r[i]) * on; });
    }
  }

  /** How much he sings (or speaks) into it in `state`, 0 to 1. */
  function singing(state) {
    const on = (s) => (SUNG.has(s?.clip) || s?.speaking ? 1 : 0), mix = state.from ? clamp(state.mix ?? 1) : 1;
    return on(state) * mix + (mix >= 1 ? 0 : (state.from === 'frozen' ? frozenOn : on(state.from)) * (1 - mix));
  }
  /** The hand that has it, or null: his right unless told, or unless that has something else. */
  function handFor(held, busy) {
    if (!at || (at.mic.station.stands && busy)) return null;
    const S = at.hand ?? 'R';
    return held[S] ? null : S;
  }

  /** Before his hands go to anything: on a stand, his mouth kept to it, whatever the clip does with the rest of him. */
  function lean(state) {
    if (!at?.mic.station.stands) return;
    const k = unitsPerMeter();
    place(k);
    const on = singing(state), { ball } = stood(), clear = at.mic.station.clear * k;
    if (on <= 0) return;
    const wanted = add(ball, [0, 0, -clear]), rot = (n) => skeleton.bone(n).rot;
    // His face to it, and his back and knees as they must be for that.
    rot('neck')[1] *= 1 - 0.75 * on; rot('head')[1] *= 1 - 0.75 * on; rot('head')[2] *= 1 - 0.6 * on; rot('head')[0] *= 1 - 0.5 * on;
    for (let i = 0; i < 4; i++) {
      skeleton.compute();
      const now = mouth().p, off = sub(now, wanted), high = Math.max(0.1, now[1] - skeleton.point('spine', pivot('spine'))[1]);
      for (const [n, share] of [['spine', 0.45], ['chest', 0.35], ['neck', 0.45]]) { rot(n)[2] += (off[0] / high) * share * on; rot(n)[0] -= (off[2] / high) * share * on; }
    }
    skeleton.compute();
  }

  /** The microphone in hand `S`, and his arm where it is to be. (After whatever he plays.) */
  function pose(state, held, busy) {
    if (!at) return;
    hands ??= { L: handOf(skeleton, 'L'), R: handOf(skeleton, 'R') };
    const { mic } = at, { station } = mic, k = unitsPerMeter(), on = singing(state), S = handFor(held, busy), { hold } = station;
    lastOn = on;
    if (S && station.stands && !hold) loosen(S, on);
    skeleton.compute();
    if (!S || (station.stands && !hold)) return;
    const hand = hands[S], m = sideways[S], r = (hold ? hold.radius : station.radius) * k;
    if (hand.size !== r) { hand.size = r; hand.grip = clasp(hand, r); }
    const g = hand.grip, face = mouth(), b = state.clip === 'sing' || state.clip === 'play' ? Math.cos((state.time ?? 0) * TEMPO * 2 * Math.PI) : 0;
    let dir, spot;
    if (station.stands) {
      ({ dir, spot } = tube(hold));
    } else {
      // Held to his mouth, it goes where his head does.
      dir = unit(applied(face.R, [m * -HELD.in, HELD.up + 0.03 * b, -HELD.back]));
      const ball = add(face.p, scaled(dir, -station.clear * k));
      spot = add(ball, scaled(dir, (station.grip - station.ball) * k));
    }
    // The back of the hand out to his side, the palm in and a little up to his face.
    const want = station.stands ? [-m * 0.8, 0, -0.6] : applied(face.R, [-m * 0.85, 0.25, -0.35]), palm = unit(sub(want, scaled(dir, dot(want, dir))));
    const R = mul(basis(dir, palm, cross(palm, dir)), transpose(g.frame));
    let to = { R, p: sub(spot, applied(R, g.at)) };
    // (Its fingers are round it all the while; on a stand, only as they come to it.)
    for (let i = 0; on > 0 && i < (on < 1 ? 1 : 3); i++) {
      reachLimb(skeleton, hand, to, { bends: station.stands ? g.bends : {}, pole: station.stands ? [m, -0.75, -0.2] : [m * 0.55, -1, -0.1], amount: on });
      skeleton.compute();
      // (As near as it came, put right by what it missed by.)
      to = { R, p: add(to.p, sub(spot, skeleton.point(`hand${S}`, g.at))) };
    }
    if (!station.stands) bendFingers(skeleton, S, g.bends);
    skeleton.compute();
    if (station.stands) return;
    const H = mat(skeleton, `hand${S}`), y = unit(applied(H.R, g.dir)), out = unit(applied(H.R, scaled(g.frame.map((row) => row[1]), -1))), x = cross(y, out), p = add(applied(H.R, g.at, H.p), scaled(y, -(station.grip + station.microphone.position.y) * k));
    mic.group.matrix.set(x[0] * k, y[0] * k, out[0] * k, p[0], x[1] * k, y[1] * k, out[1] * k, p[1], x[2] * k, y[2] * k, out[2] * k, p[2], 0, 0, 0, 1);
    mic.group.matrixWorldNeedsUpdate = true;
  }

  function leave() {
    if (!at) return null;
    const { mic, was, home } = at;
    at = null;
    if (mic.station.stands) { root.position.copy(was.position); root.quaternion.copy(was.quaternion); } else {
      mic.group.parent?.remove(mic.group);
      mic.group.matrixAutoUpdate = true;
      home?.add(mic.group);
    }
    mic.station.leave();
    return mic;
  }
  return {
    get microphone() { return at?.mic ?? null; },
    get objects() { return at && !at.mic.station.stands ? [at.mic.group] : []; },
    /** Whether hand `S` has a microphone in it, and so nothing else. */
    has: (S, held, busy) => Boolean(at) && !at.mic.station.stands && handFor(held, busy) === S,
    take(mic, { hand, left = () => {} } = {}) {
      if (hand !== undefined && hand !== 'L' && hand !== 'R') throw new Error("singAt's hand is 'L' or 'R'");
      if (at?.mic === mic && at.hand === hand) return;
      leave();
      const { station } = mic;
      station.take(() => { const objects = station.stands ? [] : [mic.group]; leave(); left(objects); });
      at = { mic, hand, set: false, home: mic.group.parent, was: { position: root.position.clone(), quaternion: root.quaternion.clone() } };
      if (!station.stands) { mic.group.matrixAutoUpdate = false; parent.add(mic.group); }
    },
    leave, lean, pose,
    /** Keeps how much he was singing, to crossfade from (`from: 'frozen'`). */
    freeze() { frozenOn = lastOn; },
  };
}

/** Whether `thing` is a microphone to sing into. */
export const isMicrophone = (thing) => Boolean(thing && typeof thing === 'object' && thing.kind === 'microphone' && thing.station);
