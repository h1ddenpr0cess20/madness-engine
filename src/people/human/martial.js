/**
 * Fighting forms: how the human stands to fight, and what he does from there.
 *
 * `STANCES` are held poses (boxing, karate, kung fu, muay thai, taekwondo, fencing, kendo, ...);
 * `MOVES` are the strikes, kicks, blocks and sword cuts made from them, each a keyed pass over the
 * stance he is in (`style.stance`) that ends where it began, so one flows into the next.
 *
 * Every pose here is absolute, in the bones' own turns [x, y, z] (see models/rig.js): the arm's and
 * thigh's x swings it forward (−) or back (+), the shin's x bends the knee (+), y turns a limb about
 * the vertical (+ to his left) and z swings it out from his side (+ for the left limb, − for the
 * right). Keys named `@hips` and `@root` are a move, in meters. Poses are written for one lead
 * (the foot, and for a blade the hand, forward) and mirrored for the other.
 *
 * However he stands or strikes, the feet are kept on the floor (`plant`): the hips are lowered or
 * raised by as much as the lowest sole is off the ground, so a deep stance or a kick's standing leg
 * never hovers or sinks, whatever the legs' angles are.
 */

import { ease, pos } from '../../motion.js';
import { smoothKeys } from './curve.js';
import { flightHands } from './flight.js';


// ———————————————————————————————————————————————— mirroring

/** `pose` as the reflection of itself in the plane between his left and right: every L bone is R and the turns about y and z reverse. */
export function mirrorPose(pose) {
  const out = {};
  for (const [bone, v] of Object.entries(pose)) {
    const name = bone.replace(/L$|R$/, (s) => (s === 'L' ? 'R' : 'L'));
    out[name] = bone.startsWith('@') ? [-v[0], v[1], v[2]] : [v[0], -v[1], -v[2]];
  }
  return out;
}

// ———————————————————————————————————————————————— stances

/**
 * One leg, posed: `c` the thigh swung forward (− back), `out` the way it points about the vertical
 * (a world turn, + outward), `knee` bent, `toe` the foot turned out; `hips` is the hips' own [x, y]
 * turn, taken off so the leg is as said however the hips are turned, and the foot kept flat.
 */
function leg(S, hips, { c = 0, out = 0, knee = 0.1, toe = 0 }) {
  const m = S === 'L' ? 1 : -1;
  return {
    [`thigh${S}`]: [-c, m * out - hips[1], 0],
    [`shin${S}`]: [knee, 0, 0],
    [`foot${S}`]: [c - knee - hips[0], m * (toe - out), 0],
  };
}
/** A stance's pose: the hips' turn, `L` and `R` (the legs, see `leg`) and whatever else is given. */
const stand = (hips, L, R, rest) => ({ hips: [...hips, 0], ...leg('L', hips, L), ...leg('R', hips, R), ...rest });

/**
 * The held stances, each `{ lead, bounce, hands, pose }`: `lead` is the side (of the foot, or of the
 * blade hand when `armed`) it is written for, `bounce` how much (meters) and how fast (rad/s) he bobs on
 * his feet in it, `armed` whether it needs a weapon in the hand ('R' as written), `both` whether the left
 * hand is on the grip too, and `hands` the shape each hand makes if not holding anything.
 */
export const STANCE_DATA = {
  // Orthodox: the left foot and shoulder forward, the chin down behind the shoulder, fists up by the face.
  boxing: {
    lead: 'L', bounce: [0.012, 5.5], hands: 'fist',
    pose: {
      hips: [0.06, -0.5, 0], spine: [0.12, -0.1, 0], chest: [0.12, -0.08, 0], neck: [0.14, 0.38, 0], head: [0.08, 0.3, 0],
      thighL: [-0.38, 0.5, 0.07], shinL: [0.55, 0, 0], footL: [-0.23, 0, 0],
      thighR: [0.05, 0.5, -0.07], shinR: [0.5, 0, 0], footR: [-0.35, -0.8, 0],
      armL: [-0.65, -0.15, 0.22], foreL: [-2.1, -0.3, 0], handL: [0.1, 0, 0],
      armR: [-0.5, 0.5, -0.32], foreR: [-2.25, 0.3, 0], handR: [0.1, 0, 0],
    },
  },
  // Karate's front stance (zenkutsu-dachi): the front knee over the toes, the back leg straight, the
  // hips turned a little; the front forearm across as a block, the other fist drawn back to the hip.
  karate: {
    lead: 'L', hands: 'fist',
    pose: stand([0, -0.3], { c: 0.95, out: 0.2, knee: 1.25 }, { c: -0.62, out: 0.22, knee: 0.1, toe: 0.6 }, {
      '@hips': [0, 0, -0.1], spine: [0, 0.15, 0], chest: [0, 0.15, 0], neck: [0, 0.1, 0], head: [0, 0.05, 0],
      armL: [-0.7, -0.2, 0.2], foreL: [-1.7, -0.5, 0], handL: [0, 0, 0],
      armR: [0.45, 0.2, -0.1], foreR: [-1.95, 0.2, 0], handR: [0, 0, 0],
    }),
  },
  // Kung fu's horse stance (ma bu): feet wide, thighs near level, knees out over the feet, the back upright, fists at the hips.
  horse: {
    lead: 'L', hands: 'fist',
    pose: stand([0, 0], { c: 1.15, out: 0.9, knee: 1.15, toe: 0 }, { c: 1.15, out: 0.9, knee: 1.15, toe: 0 }, {
      '@hips': [0, 0, -0.2], spine: [-0.02, 0, 0], neck: [0, 0, 0],
      armL: [0.35, 0, 0.05], foreL: [-1.95, 0, 0], armR: [0.35, 0, -0.05], foreR: [-1.95, 0, 0],
    }),
  },
  // The crane: all the weight on the right leg, the left knee drawn high with the foot hooked down, one hand a beak, the other wing raised.
  crane: {
    lead: 'L', hands: 'blade',
    pose: stand([0, 0.15], { c: 1.45, out: 0.1, knee: 1.7 }, { c: 0.05, out: 0, knee: 0.2 }, {
      footL: [0.75, 0, 0], spine: [-0.03, 0, 0], neck: [0, -0.15, 0],
      armL: [-0.6, -0.2, 0.35], foreL: [-1.1, -0.3, 0], handL: [1.0, 0, 0],
      armR: [0.1, 0, -1.65], foreR: [-0.25, 0, 0], handR: [0, 0, 0.4],
    }),
  },
  // Muay Thai: upright and light on the lead foot, the weight back, the gloves up at the temples, elbows tight.
  muaythai: {
    lead: 'L', bounce: [0.01, 4.5], hands: 'fist',
    pose: stand([0.02, -0.3], { c: 0.4, out: 0.1, knee: 0.5, toe: 0 }, { c: -0.12, out: 0.12, knee: 0.55, toe: 0.55 }, {
      '@hips': [0, 0, -0.05], spine: [-0.03, 0.1, 0], chest: [0, 0.1, 0], neck: [0.15, 0.1, 0], head: [0.05, 0.1, 0],
      armL: [-0.7, -0.1, 0.15], foreL: [-2.2, -0.3, 0], armR: [-0.7, 0.25, -0.15], foreR: [-2.3, 0.45, 0],
    }),
  },
  // Taekwondo: bladed and bouncy, the lead hand low and forward over the belt, the rear fist by the jaw.
  taekwondo: {
    lead: 'L', bounce: [0.02, 6.5], hands: 'fist',
    pose: stand([0.04, -0.85], { c: 0.4, out: 0.1, knee: 0.8, toe: 0.2 }, { c: -0.3, out: 0.15, knee: 0.4, toe: 0.9 }, {
      spine: [0.05, 0.25, 0], chest: [0.04, 0.25, 0], neck: [0.1, 0.35, 0], head: [0.04, 0.25, 0],
      armL: [-0.7, -0.3, 0.15], foreL: [-1.55, -0.3, 0], armR: [-0.45, 0.4, -0.15], foreR: [-2.25, 0.5, 0],
    }),
  },
  // En garde: right foot forward on the line, the left turned out behind, both knees bent, the blade arm
  // forward with the point at the opponent's chest, the other hand raised behind.
  fencing: {
    lead: 'R', armed: true, hands: 'fist',
    pose: stand([0.04, 1.15], { c: -0.15, out: 0.3, knee: 0.7, toe: 1.45 }, { c: 0.55, out: 0, knee: 0.85, toe: 0 }, {
      '@hips': [0, 0, -0.1], spine: [0, -0.35, 0], chest: [0, -0.4, 0], neck: [0, -0.2, 0], head: [0, -0.15, 0],
      armR: [-0.55, -0.2, -0.1], foreR: [-1.0, 0.15, 0], handR: [1.2, 0, 0],
      armL: [0, 1.4, 1.2], foreL: [-1.5, 0, 0], handL: [-0.3, 0, 0],
    }),
  },
  // Kendo's middle guard (chudan-no-kamae): both hands on the sword, the point at the opponent's throat, right foot forward.
  kendo: {
    lead: 'R', armed: true, both: true, hands: 'fist',
    pose: stand([0.03, 0], { c: 0.2, out: 0.02, knee: 0.3 }, { c: -0.15, out: 0.03, knee: 0.35, toe: 0.05 }, {
      footL: [-0.25, 0, 0], spine: [0.02, 0, 0],
      armR: [-0.62, 0.2, -0.12], foreR: [-1.22, 0.1, 0], handR: [1.24, 0, 0],
    }),
  },
  // Hasso: the sword upright by the right side of the head, both hands near the shoulder, ready to cut down.
  hasso: {
    lead: 'R', armed: true, both: true, hands: 'fist',
    pose: stand([0.03, 0.15], { c: 0.2, out: 0.02, knee: 0.35 }, { c: -0.2, out: 0.03, knee: 0.4, toe: 0.3 }, {
      spine: [0, -0.1, 0], chest: [0, -0.1, 0], neck: [0, 0.1, 0],
      armR: [-0.85, 0, -1.05], foreR: [-1.9, 0, 0], handR: [1.3, 0, 0],
    }),
  },
  // Waki-gamae: the blade hidden behind the right hip, the point back and low, the left hand forward and open to hide its length.
  waki: {
    lead: 'L', armed: true, hands: 'blade',
    pose: stand([0.05, -0.6], { c: 0.35, out: 0.1, knee: 0.55 }, { c: -0.2, out: 0.15, knee: 0.5, toe: 0.5 }, {
      spine: [0.08, 0.2, 0], chest: [0.05, 0.2, 0], neck: [0.05, 0.3, 0], head: [0, 0.2, 0],
      armR: [0.15, -1.5, -0.45], foreR: [-0.6, -1.4, 0], handR: [0.5, 0, 0],
      armL: [-1.0, -0.15, 0.2], foreL: [-0.5, -0.2, 0],
    }),
  },
  // Gedan: the point low and forward, the guard of the lower quadrants, a wary crouch behind it.
  gedan: {
    lead: 'R', armed: true, hands: 'fist',
    pose: stand([0.08, 0.5], { c: 0.4, out: 0.05, knee: 0.55 }, { c: -0.25, out: 0.1, knee: 0.5, toe: 0.6 }, {
      spine: [0.08, -0.2, 0], chest: [0.05, -0.2, 0], neck: [0.05, -0.3, 0], head: [0.05, -0.2, 0],
      armR: [-0.4, -0.1, -0.05], foreR: [-0.3, 0.1, 0], handR: [1.3, 0, 0],
      armL: [-0.3, -0.1, 0.35], foreL: [-1.3, -0.2, 0],
    }),
  },
  // Tai chi's ward-off: a bow stance, the weight rolling slowly forward and back, one arm rounded before the chest, the other pressing low.
  taiji: {
    lead: 'L', sway: true, hands: 'open',
    pose: stand([0, -0.35], { c: 0.6, out: 0.15, knee: 0.9 }, { c: -0.3, out: 0.2, knee: 0.3, toe: 0.7 }, {
      '@hips': [0, 0, -0.05], spine: [0, 0.2, 0], chest: [0, 0.15, 0], neck: [0, 0.15, 0],
      armL: [-1.0, -0.4, 0.25], foreL: [-1.35, -0.6, 0], handL: [0.2, 0, 0.2],
      armR: [-0.3, 0.3, -0.35], foreR: [-0.9, 0.5, 0], handR: [-0.3, 0, 0],
    }),
  },
  // Tiger: a long bow stance (gong bu), the front hand a claw raking low, the other claw raised by the head.
  tiger: {
    lead: 'L', hands: 'claw',
    pose: stand([0, -0.25], { c: 0.8, out: 0.18, knee: 1.15 }, { c: -0.5, out: 0.2, knee: 0.1, toe: 0.55 }, {
      '@hips': [0, 0, -0.08], spine: [0.04, 0.12, 0], chest: [0.02, 0.12, 0], neck: [0, 0.1, 0],
      armL: [-0.75, -0.25, 0.25], foreL: [-1.0, -0.3, 0], handL: [0.3, 0, 0],
      armR: [-0.5, 0.3, -0.6], foreR: [-1.9, 0.15, 0], handR: [0.2, 0, 0],
    }),
  },
  // The cat (xu bu): all the weight on the bent back leg, the front foot light, only its ball on the floor; one palm forward, the other hooked back.
  cat: {
    lead: 'L', bounce: [0.006, 2.5], hands: 'open',
    pose: stand([0, -0.55], { c: 0.55, out: 0.1, knee: 0.3 }, { c: 0.4, out: 0.2, knee: 1.15, toe: 0.7 }, {
      '@hips': [0, 0, -0.14], footL: [0.5, 0, 0], spine: [0, 0.2, 0], chest: [0, 0.2, 0], neck: [0, 0.2, 0], head: [0, 0.1, 0],
      armL: [-1.0, -0.1, 0.18], foreL: [-0.6, -0.25, 0], handL: [-0.2, 0, 0],
      armR: [-0.1, 0.4, -0.35], foreR: [-1.6, 0.3, 0], handR: [0.5, 0, 0],
    }),
  },
  // Wing Chun's stance (yi ji kim yeung ma): upright, the knees bent and turned in, the toes in, one hand
  // palm up before the chest (tan sao) and the other guarding it at the center line.
  wingchun: {
    lead: 'L', hands: 'open',
    pose: stand([0.02, -0.25], { c: 0.45, out: 0.04, knee: 0.85, toe: -0.35 }, { c: 0.3, out: 0.04, knee: 0.75, toe: -0.35 }, {
      spine: [0, 0.1, 0], chest: [0, 0.12, 0],
      armL: [-0.55, -0.3, 0.12], foreL: [-1.3, -0.5, 0], handL: [0.1, 0, 0.4],
      armR: [-0.4, 0.25, -0.2], foreR: [-1.5, 0.7, 0], handR: [0.1, 0, 0],
    }),
  },
  // Come on: weight loose and easy, the lead hand out palm up, the wrist beckoning, the chin up.
  beckon: {
    lead: 'L', bounce: [0.008, 3], hands: 'open',
    pose: stand([0.02, -0.35], { c: 0.3, out: 0.12, knee: 0.45 }, { c: -0.15, out: 0.14, knee: 0.5, toe: 0.5 }, {
      spine: [-0.03, 0.1, 0], chest: [-0.03, 0.1, 0], neck: [-0.1, 0.3, 0], head: [-0.05, 0.2, 0.08],
      armL: [-1.0, -0.05, 0.3], foreL: [-0.55, -0.1, 0], handL: [0, 0, 0.8],
      armR: [-0.15, 0.2, -0.3], foreR: [-0.9, 0.3, 0],
    }),
    // The hand drawn in and flicked out again.
    animate: (k, T) => { const w = Math.sin(T * 7) * 0.5 + 0.5; k.turn('handL', 0.2 - 0.6 * w, 0, 0); k.turn('foreL', 0, 0, 0); },
  },
  // Seiza: kneeling, sitting back on the heels, the back straight, the hands on the thighs: how a samurai sits.
  seiza: {
    lead: 'L', kneeling: true, hands: 'open',
    pose: {
      hips: [0.02, 0, 0, ], spine: [-0.02, 0, 0], neck: [0, 0, 0],
      thighL: [-1.25, 0, 0.06], shinL: [2.8, 0, 0], footL: [1.4, 0, 0],
      thighR: [-1.25, 0, -0.06], shinR: [2.8, 0, 0], footR: [1.4, 0, 0],
      '@hips': [0, 0, -0.12],
      // The hands laid flat on the thighs, short of the knees (and then put there: handsOnThighs).
      armL: [-0.2, -0.45, -0.2], foreL: [-0.2, -0.2, 0], handL: [0.2, 0, 0],
      armR: [-0.2, 0.45, 0.2], foreR: [-0.2, 0.2, 0], handR: [0.2, 0, 0],
    },
    after: (k, style) => handsOnThighs(k, style.lap, style.thigh),
  },
  // Jodan: the sword held high above the head in both hands, the blade angled back, right foot forward, a cut waiting to fall.
  jodan: {
    lead: 'R', armed: true, both: true, hands: 'fist',
    pose: stand([0.03, 0], { c: 0.25, out: 0.02, knee: 0.4 }, { c: -0.2, out: 0.03, knee: 0.45, toe: 0.05 }, {
      footL: [-0.1, 0, 0], spine: [-0.04, 0, 0], chest: [-0.03, 0, 0], head: [-0.1, 0, 0],
      armR: [-2.55, 0.05, -0.25], foreR: [-0.7, 0.1, 0], handR: [0.8, 0, 0],
    }),
  },
  // Iai: crouched to draw, the left hand at the hip on the belt (where the scabbard rides), the right on the hilt across the belly.
  iai: {
    lead: 'R', armed: true, hands: 'fist',
    pose: stand([0.04, -0.45], { c: 0.55, out: 0.1, knee: 0.9 }, { c: -0.2, out: 0.2, knee: 0.6, toe: 0.6 }, {
      '@hips': [0, 0, -0.06], spine: [0.04, 0.3, 0], chest: [0.03, 0.3, 0], neck: [0, 0.2, 0], head: [0, 0.15, 0],
      armR: [-0.6, 0.55, -0.1], foreR: [-0.9, 0.5, 0], handR: [1.25, 0, 0],
      armL: [0.32, 0.12, -0.18], foreL: [-0.96, -0.91, -0.62], handL: [0.32, 0.89, -0.16],
    }),
  },
  // The batter's stance: side-on to the pitcher (the pitcher is where he faces, +z), feet wide and square to the plate, the knees
  // soft, the weight back on the rear foot, both hands on the handle back by the rear shoulder, the bat tilted up behind
  // the head, the eyes over the lead shoulder at the pitch. A right-handed batter's right hand is the top hand.
  batter: {
    lead: 'R', armed: true, both: true, hands: 'fist',
    pose: stand([0.03, -1.15], { c: 0.6, out: -0.55, knee: 0.65, toe: -1.4 }, { c: 0.6, out: 2.55, knee: 0.7, toe: 1.45 }, {
      '@root': [0.1, 0, 0],
      spine: [0.1, -0.15, 0], chest: [0.05, -0.15, 0], neck: [0.05, 0.85, 0], head: [0, 0.4, 0],
      armR: [-0.37, 0.68, -0.34], foreR: [-2.07, -0.88, -0.49], handR: [1.22, -1, -0.78],
    }),
    // The waggle: the wrists working the bat's head in a small slow circle as he waits for the pitch, the knees easing with it.
    animate: (k, T) => {
      const a = T * 3.1;
      k.turn('handR', 0.09 * Math.sin(a), 0.07 * Math.cos(a), 0.06 * Math.sin(a + 0.8));
      k.turn('foreR', 0.04 * Math.sin(a + 0.5), 0, 0);
      k.move('hips', 0, 0.006 * (Math.sin(a * 0.5) - 1), 0);
    },
  },
  // ——— Krav Maga, and the other styles the training program loads.
  // Krav Maga's fighting stance: square enough to strike with either hand, the knees soft, the weight on the
  // balls of the feet, the hands up and open before the face, the elbows in, the chin down.
  krav: {
    lead: 'L', bounce: [0.008, 4], hands: 'open',
    pose: stand([0.06, -0.3], { c: 0.35, out: 0.1, knee: 0.6 }, { c: -0.2, out: 0.15, knee: 0.55, toe: 0.5 }, {
      '@hips': [0, 0, -0.04], spine: [0.08, 0.1, 0], chest: [0.08, 0.1, 0], neck: [0.1, 0.2, 0], head: [0.06, 0.1, 0],
      armL: [-0.9, -0.15, 0.15], foreL: [-1.6, -0.35, 0], handL: [-0.25, 0, 0],
      armR: [-0.7, 0.3, -0.15], foreR: [-2.05, 0.45, 0], handR: [-0.25, 0, 0],
    }),
  },
  // The fence (Krav Maga's passive stance): upright, as if talking a fight down, the palms raised toward the
  // other man at chest height, but the feet already set and the hands already between him and the face.
  fence: {
    lead: 'L', hands: 'open',
    pose: stand([0.02, -0.25], { c: 0.22, out: 0.1, knee: 0.3 }, { c: -0.12, out: 0.14, knee: 0.3, toe: 0.4 }, {
      spine: [0, 0.1, 0], chest: [0, 0.1, 0], neck: [0, 0.15, 0], head: [-0.03, 0.1, 0],
      armL: [-0.75, -0.25, 0.2], foreL: [-1.35, -0.4, 0], handL: [-0.6, 0, 0],
      armR: [-0.55, 0.3, -0.22], foreR: [-1.6, 0.5, 0], handR: [-0.6, 0, 0],
    }),
  },
  // Jeet Kune Do's on guard: narrow and bladed, light and bouncing on the feet, the lead hand low and loose,
  // the rear fist at the chin. (Bruce Lee put the strong side forward: `style.lead: 'R'` for a right-hander.)
  jkd: {
    lead: 'L', bounce: [0.014, 7], hands: 'fist',
    pose: stand([0.04, -0.7], { c: 0.3, out: 0.08, knee: 0.55 }, { c: -0.25, out: 0.12, knee: 0.45, toe: 0.8 }, {
      spine: [0.06, 0.22, 0], chest: [0.04, 0.2, 0], neck: [0.1, 0.3, 0], head: [0.04, 0.2, 0],
      armL: [-0.6, -0.25, 0.15], foreL: [-1.2, -0.3, 0], armR: [-0.45, 0.4, -0.15], foreR: [-2.25, 0.5, 0],
    }),
  },
  // Capoeira's ginga: low and wide, the rear leg back, the rear arm across before the face, the body never still.
  ginga: {
    lead: 'L', hands: 'open',
    pose: stand([0.15, -0.3], { c: 0.75, out: 0.3, knee: 1.1 }, { c: -0.4, out: 0.3, knee: 0.15, toe: 0.4 }, {
      '@hips': [0, 0, -0.06], spine: [0.12, 0.2, 0], chest: [0.06, 0.15, 0], neck: [-0.05, 0.2, 0], head: [-0.05, 0.1, 0],
      armL: [-0.35, -0.05, 0.45], foreL: [-0.6, -0.1, 0],
      armR: [-1.05, 0.5, -0.25], foreR: [-1.85, 0.6, 0], handR: [-0.2, 0, 0],
    }),
    // The sway: the trunk turning and rocking side to side, the loose arm swinging up and down with it.
    animate: (k, T) => {
      const s = Math.sin(T * 2.4);
      k.turn('spine', 0, 0.12 * s, 0.05 * s); k.turn('chest', 0, 0.08 * s, 0);
      k.turn('armL', -0.3 * (s * 0.5 + 0.5), 0, 0);
      k.move('hips', 0, 0.01 * (Math.cos(T * 4.8) - 1), 0);
    },
  },
  // The wrestler's stance: crouched low, the hips back, the back flat and the head up, the hands out in front to hand-fight.
  wrestling: {
    lead: 'L', bounce: [0.006, 3.5], hands: 'open',
    pose: stand([0.45, -0.2], { c: 1.05, out: 0.25, knee: 1.3 }, { c: 0.55, out: 0.3, knee: 1.15, toe: 0.4 }, {
      '@hips': [0, 0, -0.12], spine: [0.22, 0.08, 0], chest: [0.12, 0.08, 0], neck: [-0.45, 0.1, 0], head: [-0.25, 0.05, 0],
      armL: [-1.0, -0.15, 0.25], foreL: [-1.0, -0.3, 0], armR: [-0.85, 0.15, -0.25], foreR: [-1.15, 0.3, 0],
    }),
  },
  // The sumo wrestler's crouch: the feet very wide and turned out, the knees deep and pressed out over them, the back upright, the hands at the knees.
  sumo: {
    lead: 'L', hands: 'open',
    pose: stand([0.1, 0], { c: 1.1, out: 0.95, knee: 1.2, toe: 0.45 }, { c: 1.1, out: 0.95, knee: 1.2, toe: 0.45 }, {
      '@hips': [0, 0, -0.15], spine: [0.08, 0, 0], chest: [0.05, 0, 0], neck: [-0.15, 0, 0],
      armL: [-0.5, 0, 0.35], foreL: [-0.6, -0.2, 0], armR: [-0.5, 0, -0.35], foreR: [-0.6, 0.2, 0],
    }),
  },
};

export const STANCES = Object.freeze(Object.keys(STANCE_DATA));

// ———————————————————————————————————————————————— posing

/** Sets each bone of `pose` to its turn (a `@` name is a move of that bone), whatever it was. */
export function setPose(k, pose) {
  for (const [bone, v] of Object.entries(pose)) {
    if (bone.startsWith('@')) { const m = k.bone(bone.slice(1)).move; m[0] = v[0]; m[1] = v[1]; m[2] = v[2]; } else { const r = k.bone(bone).rot; r[0] = v[0]; r[1] = v[1]; r[2] = v[2]; }
  }
}

/**
 * Key `pose` as absolute turns over stance `base`, for every bone in `bones`: a bone it names is its own
 * turn; a `+bone` is a turn added to the stance's; one it leaves out is the stance's (or, for a move, nothing).
 */
function resolveKey(pose, base, bones) {
  const out = {};
  for (const bone of bones) {
    const own = pose[bone], add = pose[`+${bone}`], at = base[bone] ?? [0, 0, 0];
    out[bone] = own ? own : add ? [at[0] + add[0], at[1] + add[1], at[2] + add[2]] : at;
  }
  return out;
}

/**
 * The stance `base` with the move's keys at `t` laid over it, as a pose of absolute turns: the keys joined by one
 * smooth curve (curve.js), so a strike carries its speed through to the blow and does not stop at every key.
 */
export function keyedPose(t, keys, base) {
  const bones = new Set();
  for (const [, pose] of keys) for (const bone of Object.keys(pose)) bones.add(bone.replace(/^\+/, ''));
  const resolved = keys.map(([u, pose]) => [u, resolveKey(pose, base, bones)]);
  return { ...base, ...smoothKeys(resolved, t) };
}

/** The lower of two heights, going over from one to the other within a few millimeters of their being level and not at once. */
const lower = (a, b, e = 0.006) => { const d = Math.max(0, e - Math.abs(a - b)); return Math.min(a, b) - (d * d) / (4 * e); };

/** The height of the lowest point of side `S`'s sole (heel or toe), as he is posed (after `compute`). */
function sole(k, S) {
  const foot = k.pivots[k.index.get(`foot${S}`)], toes = k.pivots[k.index.get(`toes${S}`)];
  return lower(k.point(`foot${S}`, [foot[0], 0, foot[2] - 0.05])[1], k.point(`toes${S}`, [toes[0], 0, toes[2] + 0.045])[1]);
}

/**
 * Puts the feet on the floor: the hips are moved up or down so the lowest sole is on y = 0, and a foot
 * close to it has its knee straightened toward contact. The correction fades away as the foot
 * rises (earlier for a lifted thigh), so a kick can leave the floor cleanly.
 */
export function plant(k, kneeling = false) {
  if (typeof k.compute !== 'function') return;
  k.compute();
  // Kneeling, it is the knees that are on the floor (half their thickness above it), and the feet are laid flat behind.
  if (kneeling) {
    const knee = (S) => k.point(`shin${S}`, k.pivots[k.index.get(`shin${S}`)])[1] - 0.05;
    k.move('hips', 0, -lower(knee('L'), knee('R')), 0);
    return;
  }
  const low = lower(sole(k, 'L'), sole(k, 'R'));
  if (!Number.isFinite(low)) return;
  k.move('hips', 0, -low, 0);
  for (const S of ['L', 'R']) {
    k.compute();
    const h = sole(k, S);
    if (h <= 0 || h >= 0.22) continue;
    const shin = k.bone(`shin${S}`).rot, foot = k.bone(`foot${S}`).rot;
    // Release the foot early as the thigh rises into a kick. Pulling a
    // lifting foot to the floor straightens it just before it folds back.
    const lift = ease((-k.bone(`thigh${S}`).rot[0] - 0.35) / 0.65);
    const want = h * ease((h - 0.1 + 0.09 * lift) / (0.12 - 0.03 * lift));
    let trust = 1;
    for (let i = 0; i < 5; i++) {
      k.compute();
      const here = sole(k, S), err = here - want;
      if (err <= 0.00001) break;
      // How the sole's height changes with the knee (the foot kept flat as it bends), by trying a little more bend.
      const x0 = shin[0], f0 = foot[0], room = x0 - 0.03;
      if (room <= 1e-6) break;
      shin[0] = x0 + 0.04; foot[0] = f0 - 0.04; k.compute();
      const slope = (sole(k, S) - here) / 0.04;
      // A near-vertical shin has almost no leverage. Dividing by that
      // slope used to snap a chambered knee straight in a single frame.
      // Damped least squares fades the correction as leverage disappears.
      const leverage = Math.max(0, slope);
      // (And a leg that starts with next to none is let be: it gains some as it straightens, and would run away with it.)
      if (i === 0) trust = ease(leverage / 0.08);
      const step = trust * err * leverage / (leverage * leverage + 0.105 ** 2);
      // Never past straight, and closing on it rather than stopping dead there.
      const x1 = x0 - room * (1 - Math.exp((-0.16 * Math.tanh(step / 0.16)) / room));
      shin[0] = x1; foot[0] = f0 + x0 - x1;
      if (x1 === x0) break;
    }
  }
}

/**
 * Poses him in stance `name`, `style.lead` ('L' or 'R') forward if he is to lead with the other side
 * than it was written for; `T` is the time, for the bob on his feet.
 */
export function holdStance(k, name, T, style = {}) {
  const data = STANCE_DATA[name] ?? STANCE_DATA.boxing;
  const pose = poseOf(data, style);
  setPose(k, pose);
  const [amp, rate] = data.bounce ?? [0, 0];
  if (amp) k.move('hips', 0, amp * (Math.sin(T * rate) * 0.5 - 0.5), 0);
  data.animate?.(k, T);
  plant(k, data.kneeling);
  if (typeof k.compute === 'function') data.after?.(k, style);
  return pose;
}

/** The stance as written, or mirrored: for the other lead, or (a stance with a blade) for a blade in the left hand. */
export function poseOf(data, style = {}) {
  const flip = data.armed ? style.armed === 'L' : (style.lead ?? data.lead) !== data.lead;
  return flip ? mirrorPose(data.pose) : data.pose;
}


// ———————————————————————————————————————————————— moves

/** The hips turned `d` more (+ to his left) with both thighs turned back by as much, so the feet stay as they were. */
const hipTurn = (d) => ({ '+hips': [0, d, 0], '+thighL': [0, -d, 0], '+thighR': [0, -d, 0] });
const at = (t, pose) => [t, pose];
/** Additive keys (`+bone`) summed where more than one names the same bone; the rest laid over in order. */
const mix = (...poses) => {
  const out = {};
  for (const pose of poses) for (const [bone, v] of Object.entries(pose)) out[bone] = bone.startsWith('+') && out[bone] ? out[bone].map((x, i) => x + v[i]) : v;
  return out;
};
/** Both knees bent `a` more, the thighs forward and the feet flat by as much, so he sinks straight down. */
const dip = (a) => ({ '+thighL': [-a, 0, 0], '+shinL': [2 * a, 0, 0], '+footL': [-a, 0, 0], '+thighR': [-a, 0, 0], '+shinR': [2 * a, 0, 0], '+footR': [-a, 0, 0] });

/**
 * The moves `style.attack` can name, beside the swings in motion.js. Each is `{ stance, from, hands, keys }`:
 * the stance it is made from (and the others it can be made from, `from`: they have the same hands and
 * feet), the hand shape, and `keys`, [[t, pose], ...] laid over the stance, ending where it began. A pose
 * names bones by their own turn, or with a `+` by a turn added to the stance's; `@root` and `@hips` are
 * moves in meters. The names with a `blade` need a weapon in the hand (the right as written).
 */
export const MOVE_DATA = {
  // The lead hand shot straight out from the guard, the shoulder behind it.
  jab: {
    stance: 'boxing', from: ['boxing', 'muaythai', 'taekwondo', 'karate', 'krav', 'jkd', 'fence'], hands: 'fist',
    keys: [at(0, {}),
      at(0.14, { '+chest': [0.04, -0.1, 0], armL: [-0.7, 0.2, 0.1], foreL: [-1.9, -0.2, 0] }),
      at(0.28, { ...hipTurn(-0.1), '+chest': [0.05, -0.25, 0], '+spine': [0.03, -0.1, 0], armL: [-1.5, 0.95, 0.05], foreL: [-0.08, 0, 0], handL: [0, 0, 0], '@root': [0, 0, 0.06] }),
      at(0.4, { ...hipTurn(-0.1), '+chest': [0.05, -0.25, 0], '+spine': [0.03, -0.1, 0], armL: [-1.5, 0.95, 0.05], foreL: [-0.08, 0, 0], '@root': [0, 0, 0.06] }),
      at(0.7, {}), at(1, {})],
  },
  // The rear hand: the hip and shoulder driven through it, the back heel turning up.
  cross: {
    stance: 'boxing', from: ['boxing', 'muaythai', 'taekwondo', 'karate', 'krav', 'jkd', 'fence'], hands: 'fist',
    keys: [at(0, {}),
      at(0.18, { ...hipTurn(-0.15), '+chest': [0.04, -0.1, 0], armR: [-0.5, 0.4, -0.3], foreR: [-2.5, 0.4, 0] }),
      at(0.32, { ...hipTurn(0.7), '+spine': [0.04, 0.1, 0], '+chest': [0.05, 0.25, 0], '+neck': [0, -0.4, 0], '+head': [0, -0.3, 0], armR: [-1.5, -0.5, -0.05], foreR: [-0.08, 0, 0], '+footR': [0.3, 0, 0], '@root': [0, 0, 0.1] }),
      at(0.44, { ...hipTurn(0.7), '+spine': [0.04, 0.1, 0], '+chest': [0.05, 0.25, 0], '+neck': [0, -0.4, 0], '+head': [0, -0.3, 0], armR: [-1.5, -0.5, -0.05], foreR: [-0.08, 0, 0], '+footR': [0.3, 0, 0], '@root': [0, 0, 0.1] }),
      at(0.75, {}), at(1, {})],
  },
  // The lead hook: the elbow lifted level with the fist, swung round in a flat arc through the chin.
  hook: {
    stance: 'boxing', from: ['boxing', 'muaythai', 'taekwondo', 'karate', 'krav', 'jkd'], hands: 'fist',
    keys: [at(0, {}),
      at(0.2, { ...hipTurn(0.2), '+chest': [0, 0.15, 0], armL: [-1.45, 1.0, 0.1], foreL: [0, 0, -0.6] }),
      at(0.34, { ...hipTurn(-0.45), '+chest': [0.04, -0.3, 0], armL: [-1.5, 0.7, 0.05], foreL: [0, 0, -1.7] }),
      at(0.46, { ...hipTurn(-0.45), '+chest': [0.04, -0.3, 0], armL: [-1.5, 0.7, 0.05], foreL: [0, 0, -1.7] }),
      at(0.78, {}), at(1, {})],
  },
  // The rear uppercut: dipping, then rising under the chin with the legs and hip.
  uppercut: {
    stance: 'boxing', from: ['boxing', 'muaythai', 'taekwondo', 'karate', 'krav', 'jkd'], hands: 'fist',
    keys: [at(0, {}),
      at(0.2, { ...hipTurn(-0.2), '+spine': [0.12, 0, 0.05], '+shinL': [0.25, 0, 0], '+shinR': [0.25, 0, 0], armR: [0.1, 0.3, -0.3], foreR: [-1.5, 0.35, 0] }),
      at(0.34, { ...hipTurn(0.6), '+spine': [-0.1, 0.1, 0], '+chest': [-0.08, 0.2, 0], '+neck': [0, -0.4, 0], '+head': [0, -0.3, 0], armR: [-0.95, -0.1, -0.05], foreR: [-2.2, 0.1, 0] }),
      at(0.46, { ...hipTurn(0.6), '+spine': [-0.1, 0.1, 0], '+chest': [-0.08, 0.2, 0], '+neck': [0, -0.4, 0], '+head': [0, -0.3, 0], armR: [-0.95, -0.1, -0.05], foreR: [-2.2, 0.1, 0] }),
      at(0.78, {}), at(1, {})],
  },
  // The rear elbow, horizontal: the forearm folded tight and the whole body turned through it.
  elbow: {
    stance: 'muaythai', from: ['muaythai', 'boxing', 'taekwondo', 'karate', 'krav'], hands: 'fist',
    keys: [at(0, {}),
      at(0.2, { ...hipTurn(-0.2), '+chest': [0, -0.1, 0], armR: [-0.8, 0.2, -0.45], foreR: [-0.6, 0.1, 1.3] }),
      at(0.34, { ...hipTurn(0.8), '+chest': [0.05, 0.3, 0], '+neck': [0, -0.5, 0], '+head': [0, -0.3, 0], armR: [-1.4, -0.15, -0.2], foreR: [0, 0, 2.2], '@root': [0, 0, 0.1] }),
      at(0.46, { ...hipTurn(0.8), '+chest': [0.05, 0.3, 0], '+neck': [0, -0.5, 0], '+head': [0, -0.3, 0], armR: [-1.4, -0.15, -0.2], foreR: [0, 0, 2.2], '@root': [0, 0, 0.1] }),
      at(0.78, {}), at(1, {})],
  },
  // A palm-heel strike: the cross thrown with the hand open, the fingers up.
  palm: {
    stance: 'karate', from: ['karate', 'boxing', 'horse', 'muaythai', 'taekwondo', 'krav', 'fence'], hands: 'open',
    keys: [at(0, {}),
      at(0.2, { ...hipTurn(-0.2), armR: [0.1, 0.1, -0.1], foreR: [-1.9, 0.2, 0] }),
      at(0.34, { ...hipTurn(0.4), '+chest': [0.04, 0.2, 0], armR: [-1.5, -0.3, -0.1], foreR: [-0.1, 0, 0], handR: [-1.2, 0, 0], '@root': [0, 0, 0.1] }),
      at(0.46, { ...hipTurn(0.4), '+chest': [0.04, 0.2, 0], armR: [-1.5, -0.3, -0.1], foreR: [-0.1, 0, 0], handR: [-1.2, 0, 0], '@root': [0, 0, 0.1] }),
      at(0.8, {}), at(1, {})],
  },
  // The knife-hand (shuto): swung down and across from beside the head, the hand open and edge on.
  shuto: {
    stance: 'karate', from: ['karate', 'boxing', 'taekwondo', 'muaythai'], hands: 'blade',
    keys: [at(0, {}),
      at(0.22, { '+chest': [-0.05, -0.2, 0], armR: [-0.6, 0.2, -1.5], foreR: [-1.9, 0.3, 0], armL: [-0.5, -0.5, 0.3] }),
      at(0.36, { '+chest': [0.12, 0.3, 0], armR: [-1.2, -0.7, -0.4], foreR: [-0.35, 0, 0], armL: [0.2, 0, 0.1], foreL: [-2.0, 0.1, 0] }),
      at(0.48, { '+chest': [0.12, 0.3, 0], armR: [-1.2, -0.7, -0.4], foreR: [-0.35, 0, 0], armL: [0.2, 0, 0.1], foreL: [-2.0, 0.1, 0] }),
      at(0.8, {}), at(1, {})],
  },
  // The front kick (mae geri): the rear knee driven up, then the leg snapped out, the ball of the foot first.
  'front-kick': {
    stance: 'taekwondo', from: ['taekwondo', 'boxing', 'muaythai', 'karate', 'krav', 'jkd'], hands: 'fist',
    keys: [at(0, {}),
      at(0.24, { '+thighR': [-1.4, 0, 0], '+shinR': [1.4, 0, 0], '+spine': [-0.08, 0, 0] }),
      at(0.38, { '+thighR': [-1.6, 0, 0], '+shinR': [-0.45, 0, 0], '+footR': [-0.2, 0, 0], '+spine': [-0.2, 0, 0], '+chest': [-0.06, 0, 0] }),
      at(0.5, { '+thighR': [-1.6, 0, 0], '+shinR': [-0.45, 0, 0], '+footR': [-0.2, 0, 0], '+spine': [-0.2, 0, 0], '+chest': [-0.06, 0, 0] }),
      at(0.66, { '+thighR': [-1.4, 0, 0], '+shinR': [1.4, 0, 0], '+footR': [0.7, 0, 0] }),
      at(0.9, {}), at(1, {})],
  },
  // The roundhouse: the rear knee swung up and out, the hip and standing foot turned over, the shin whipped across.
  roundhouse: {
    stance: 'muaythai', from: ['muaythai', 'taekwondo', 'boxing', 'krav'], hands: 'fist', pivot: 'L',
    keys: [at(0, {}),
      at(0.24, { '@spin': [0.3, 0, 0], '+thighR': [-1.2, 0, -0.5], '+shinR': [1.7, 0, 0], '+spine': [0, 0, -0.1] }),
      at(0.4, { '@spin': [0.95, 0, 0], '+thighR': [-1.45, -0.65, -0.3], '+shinR': [-0.35, 0, 0], '+spine': [0, 0, -0.3], '+chest': [0, 0.2, 0], '+neck': [0, -0.6, 0], '+head': [0, -0.4, 0] }),
      at(0.52, { '@spin': [0.95, 0, 0], '+thighR': [-1.45, -0.65, -0.3], '+shinR': [-0.35, 0, 0], '+spine': [0, 0, -0.3], '+chest': [0, 0.2, 0], '+neck': [0, -0.6, 0], '+head': [0, -0.4, 0] }),
      at(0.72, { '@spin': [0.3, 0, 0], '+thighR': [-1.2, 0, -0.5], '+shinR': [1.7, 0, 0], '+footR': [0.5, 0, 0] }),
      at(0.92, {}), at(1, {})],
  },
  // The side kick: the lead knee chambered, the body turned side-on, the heel driven out in line with the hip.
  'side-kick': {
    stance: 'taekwondo', from: ['taekwondo', 'boxing', 'muaythai', 'karate', 'jkd'], hands: 'fist', pivot: 'R',
    keys: [at(0, {}),
      at(0.24, { '@spin': [-0.5, 0, 0], '+thighL': [-1.2, 0, 0.1], '+shinL': [1.5, 0, 0], '+footL': [0.3, 0, 0], '+spine': [0, 0, 0.12] }),
      at(0.4, { '@spin': [-0.9, 0, 0], '+thighL': [-0.35, 0, 1.2], '+shinL': [-0.3, 0, 0], '+footL': [0, 0, 0.3], '+spine': [0, 0, 0.4], '+neck': [0, 0.5, 0], '+head': [0, 0.3, 0] }),
      at(0.52, { '@spin': [-0.9, 0, 0], '+thighL': [-0.35, 0, 1.2], '+shinL': [-0.3, 0, 0], '+footL': [0, 0, 0.3], '+spine': [0, 0, 0.4], '+neck': [0, 0.5, 0], '+head': [0, 0.3, 0] }),
      at(0.7, { '@spin': [-0.5, 0, 0], '+thighL': [-1.2, 0, 0.1], '+shinL': [1.5, 0, 0] }),
      at(0.92, {}), at(1, {})],
  },
  // The rear knee strike: the hands pulling the head down, the hips thrust forward into it.
  knee: {
    stance: 'muaythai', from: ['muaythai', 'boxing', 'taekwondo', 'krav'], hands: 'fist',
    keys: [at(0, {}),
      at(0.22, { ...hipTurn(0.25), '+spine': [-0.1, 0, 0], armL: [-1.0, -0.1, 0.1], foreL: [-1.0, -0.4, 0], armR: [-1.0, 0.1, -0.1], foreR: [-1.0, 0.4, 0] }),
      at(0.38, { ...hipTurn(0.25), '+thighR': [-1.9, 0, 0], '+shinR': [2.2, 0, 0], '+footR': [0.6, 0, 0], '+spine': [-0.15, 0, 0], armL: [-1.1, -0.1, 0.1], foreL: [-0.9, -0.4, 0], armR: [-1.1, 0.1, -0.1], foreR: [-0.9, 0.4, 0] }),
      at(0.5, { ...hipTurn(0.25), '+thighR': [-1.9, 0, 0], '+shinR': [2.2, 0, 0], '+footR': [0.6, 0, 0], '+spine': [-0.15, 0, 0], armL: [-1.1, -0.1, 0.1], foreL: [-0.9, -0.4, 0], armR: [-1.1, 0.1, -0.1], foreR: [-0.9, 0.4, 0] }),
      at(0.8, {}), at(1, {})],
  },
  // The spinning back kick: turned right round with the back to him, bent forward at the hips to counterbalance, the heel sent out behind; then the spin carried on round to face him again.
  'back-kick': {
    stance: 'taekwondo', from: ['taekwondo', 'boxing', 'muaythai'], hands: 'fist', pivot: 'L',
    keys: [at(0, {}),
      at(0.3, { '@spin': [-2.6, 0, 0], '+neck': [0, -0.3, 0], '+spine': [0.2, 0, 0] }),
      at(0.46, { '@spin': [-3.1, 0, 0], '+thighR': [1.5, 0, 0], '+shinR': [-0.4, 0, 0], '+footR': [0.3, 0, 0], '+spine': [0.5, 0, 0], '+chest': [0.3, 0, 0], '+neck': [-0.4, 0, 0], '+head': [-0.3, 0, 0] }),
      at(0.56, { '@spin': [-3.1, 0, 0], '+thighR': [1.5, 0, 0], '+shinR': [-0.4, 0, 0], '+footR': [0.3, 0, 0], '+spine': [0.5, 0, 0], '+chest': [0.3, 0, 0], '+neck': [-0.4, 0, 0], '+head': [-0.3, 0, 0] }),
      at(0.78, { '@spin': [-4.7, 0, 0], '+spine': [0.15, 0, 0] }),
      at(1, { '@spin': [-2 * Math.PI, 0, 0] })],
  },
  // Wing Chun's chain punch: three quick punches up the center line, right, left, right, each from the elbow, the body still.
  'chain-punch': {
    stance: 'wingchun', from: ['wingchun', 'boxing', 'karate'], hands: 'fist',
    keys: [at(0, {}),
      at(0.1, { armR: [-1.5, -0.3, -0.05], foreR: [-0.08, 0, 0], handR: [0, 0, 0], '+chest': [0, 0.05, 0] }),
      at(0.22, { armR: [-0.4, 0.25, -0.2], foreR: [-1.5, 0.7, 0], armL: [-1.5, 0.3, 0.05], foreL: [-0.08, 0, 0], handL: [0, 0, 0] }),
      at(0.34, { armR: [-1.5, -0.3, -0.05], foreR: [-0.08, 0, 0], armL: [-0.55, -0.3, 0.12], foreL: [-1.3, -0.5, 0], handL: [0, 0, 0] }),
      at(0.46, { armR: [-0.4, 0.25, -0.2], foreR: [-1.5, 0.7, 0], armL: [-1.5, 0.3, 0.05], foreL: [-0.08, 0, 0], handL: [0, 0, 0] }),
      at(0.58, { armR: [-1.5, -0.3, -0.05], foreR: [-0.08, 0, 0], armL: [-0.55, -0.3, 0.12], foreL: [-1.3, -0.5, 0], handL: [0, 0, 0], '+chest': [0, 0.08, 0] }),
      at(0.85, {}), at(1, {})],
  },
  // The tiger's claw: the raised hand swung down and forward, the fingers hooked, a step into it.
  'tiger-claw': {
    stance: 'tiger', from: ['tiger'], hands: 'claw',
    keys: [at(0, {}),
      at(0.22, { '+chest': [-0.1, -0.2, 0], armR: [-2.3, -0.15, -0.45], foreR: [-0.6, 0.1, 0], handR: [-0.3, 0, 0] }),
      at(0.38, { '+chest': [0.2, 0.3, 0], '+spine': [0.1, 0.1, 0], armR: [-1.15, -0.45, -0.1], foreR: [-0.2, 0, 0], handR: [0.4, 0, 0], '@root': [0, 0, 0.08] }),
      at(0.5, { '+chest': [0.2, 0.3, 0], '+spine': [0.1, 0.1, 0], armR: [-1.15, -0.45, -0.1], foreR: [-0.2, 0, 0], handR: [0.4, 0, 0], '@root': [0, 0, 0.08] }),
      at(0.85, {}), at(1, {})],
  },
  // The crane's beak: the wing swept up and round while the hooked hand strikes out with the back of the wrist.
  'crane-strike': {
    stance: 'crane', from: ['crane'], hands: 'blade',
    keys: [at(0, {}),
      at(0.25, { armL: [-0.2, -0.2, 0.2], foreL: [-1.5, -0.4, 0], handL: [1.2, 0, 0], armR: [0.1, 0, -1.0], foreR: [-0.25, 0, 0] }),
      at(0.4, { armL: [-1.45, 0.1, 0.05], foreL: [-0.1, 0, 0], handL: [1.1, 0, 0], armR: [0.1, 0, -1.7], foreR: [-0.2, 0, 0], '+spine': [0.05, 0.15, 0] }),
      at(0.55, { armL: [-1.45, 0.1, 0.05], foreL: [-0.1, 0, 0], handL: [1.1, 0, 0], armR: [0.1, 0, -1.7], foreR: [-0.2, 0, 0], '+spine': [0.05, 0.15, 0] }),
      at(0.85, {}), at(1, {})],
  },
  // The low sweep: down into a deep crouch with a hand to the floor, the other leg flung out along it and the body spun right round on the one foot.
  'sweep-kick': {
    stance: 'horse', from: ['horse', 'taekwondo', 'boxing'], hands: 'fist', pivot: 'R',
    keys: [at(0, {}),
      at(0.2, { '+thighR': [-0.38, 0, 0], '+shinR': [0.78, 0, 0], '+footR': [-0.5, 0, 0], armL: [-0.6, 0.2, 0.9], foreL: [-0.3, 0, 0], armR: [-0.1, 0, -0.9], '+spine': [0.3, 0, 0] }),
      at(0.4, { '@spin': [-2.4, 0, 0], '+thighL': [0.25, 0, 0.88], '+shinL': [-1.3, 0, 0], '+thighR': [-0.7, 0, 0], '+shinR': [1.34, 0, 0], '+footR': [-0.5, 0, 0], armL: [-0.1, 0.2, 1.2], foreL: [-0.2, 0, 0], armR: [0.3, 0, -1.2], foreR: [-1.2, 0, 0], '+spine': [0.45, 0, 0] }),
      at(0.62, { '@spin': [-4.6, 0, 0], '+thighL': [0.25, 0, 0.88], '+shinL': [-1.3, 0, 0], '+thighR': [-0.7, 0, 0], '+shinR': [1.34, 0, 0], '+footR': [-0.5, 0, 0], armL: [-0.1, 0.2, 1.2], foreL: [-0.2, 0, 0], armR: [0.3, 0, -1.2], foreR: [-1.2, 0, 0], '+spine': [0.45, 0, 0] }),
      at(0.85, { '@spin': [-2 * Math.PI, 0, 0], '+thighR': [-0.38, 0, 0], '+shinR': [0.78, 0, 0] }),
      at(1, { '@spin': [-2 * Math.PI, 0, 0] })],
  },
  // The rising block (jodan uke): the forearm swept up across the front to turn a blow over the head.
  'high-block': {
    stance: 'karate', from: ['karate', 'boxing', 'wingchun', 'tiger'], hands: 'fist',
    keys: [at(0, {}),
      at(0.22, { armL: [-0.7, -0.5, 0.15], foreL: [-1.6, -0.9, 0], armR: [0.45, 0.2, -0.1], foreR: [-1.95, 0.2, 0], '+chest': [0, -0.15, 0] }),
      at(0.38, { armL: [-1.7, -0.1, 0.35], foreL: [-2.2, -0.3, 0], '+chest': [0, 0.1, 0] }),
      at(0.55, { armL: [-1.7, -0.1, 0.35], foreL: [-2.2, -0.3, 0], '+chest': [0, 0.1, 0] }),
      at(0.85, {}), at(1, {})],
  },
  // The low block (gedan barai): the arm crossed high over the opposite shoulder, then swept down and out to turn a kick aside.
  'low-block': {
    stance: 'karate', from: ['karate', 'boxing', 'wingchun', 'tiger'], hands: 'fist',
    keys: [at(0, {}),
      at(0.22, { armL: [-1.25, -0.4, 0.35], foreL: [-1.7, -0.3, 0], armR: [0.45, 0.2, -0.1], foreR: [-1.95, 0.2, 0], '+chest': [0, -0.2, 0] }),
      at(0.38, { armL: [-0.55, 0.15, 0.3], foreL: [-0.25, 0, 0], '+chest': [0.06, 0.1, 0] }),
      at(0.55, { armL: [-0.55, 0.15, 0.3], foreL: [-0.25, 0, 0], '+chest': [0.06, 0.1, 0] }),
      at(0.85, {}), at(1, {})],
  },
  // The draw cut (nukitsuke): the blade ripped from the scabbard and across in one stroke, the scabbard hand hauling back, a step into it.
  nukitsuke: {
    stance: 'iai', armed: true, oneHanded: true, from: ['iai'], hands: 'fist',
    keys: [at(0, {}),
      at(0.2, { '+spine': [0.1, 0.1, 0], '+shinL': [0.2, 0, 0], '+shinR': [0.2, 0, 0] }),
      at(0.34, { ...hipTurn(0.95), '+chest': [0.04, 0.45, 0], '+neck': [0, -0.5, 0], '+head': [0, -0.3, 0], armR: [-1.45, -0.55, -0.05], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0], armL: [0.35, 0.3, 0.5], foreL: [-0.9, 0, 0], '@root': [0, 0, 0.12] }),
      at(0.5, { ...hipTurn(0.95), '+chest': [0.04, 0.45, 0], '+neck': [0, -0.5, 0], '+head': [0, -0.3, 0], armR: [-1.45, -0.55, -0.05], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0], armL: [0.35, 0.3, 0.5], foreL: [-0.9, 0, 0], '@root': [0, 0, 0.12] }),
      at(0.85, {}), at(1, {})],
  },
  // Chiburi: the blade flicked out and down to the right, as the blood is shaken off, from a hold at the side.
  chiburi: {
    stance: 'kendo', armed: true, oneHanded: true, from: ['kendo', 'hasso', 'jodan', 'gedan'], hands: 'fist',
    keys: [at(0, {}),
      at(0.25, { armR: [-1.0, -0.5, -0.45], foreR: [-0.5, 0.1, 0], handR: [0.9, 0, 0], armL: [-0.1, 0, 0.2], foreL: [-0.4, 0, 0] }),
      at(0.4, { armR: [-0.35, -0.7, -0.55], foreR: [-0.3, 0.1, 0], handR: [-0.1, 0, 0], armL: [-0.1, 0, 0.2], foreL: [-0.4, 0, 0] }),
      at(0.6, { armR: [-0.35, -0.7, -0.55], foreR: [-0.3, 0.1, 0], handR: [-0.1, 0, 0], armL: [-0.1, 0, 0.2], foreL: [-0.4, 0, 0] }),
      at(0.9, {}), at(1, {})],
  },
  // Noto: the blade laid back along the arm and returned to the scabbard at the hip, slowly, the body settling.
  noto: {
    stance: 'iai', armed: true, oneHanded: true, from: ['iai'], hands: 'fist',
    keys: [at(0, { armR: [-1.45, -0.55, -0.05], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0] }),
      at(0.4, { armR: [-0.8, -0.1, -0.15], foreR: [-1.4, 0.4, 0], handR: [1.0, 0, 0] }),
      at(0.8, {}), at(1, {})],
  },
  // Men: the kendo strike to the head: the sword raised high, then thrown straight down with a long step in and the arms driven out.
  men: {
    stance: 'kendo', armed: true, from: ['kendo', 'jodan'], hands: 'fist',
    keys: [at(0, {}),
      at(0.2, { armR: [-2.5, 0.05, -0.2], foreR: [-0.7, 0.1, 0], handR: [0.8, 0, 0], '+chest': [-0.06, 0, 0] }),
      at(0.34, { armR: [-1.75, 0.05, -0.15], foreR: [-0.2, 0.1, 0], handR: [0.9, 0, 0], '+chest': [0.04, 0, 0], '+spine': [0.03, 0, 0], '@root': [0, 0, 0.35], '+thighR': [-0.45, 0, 0], '+shinR': [0.3, 0, 0], '+thighL': [-0.3, 0, 0], '+shinL': [-0.3, 0, 0] }),
      at(0.5, { armR: [-1.75, 0.05, -0.15], foreR: [-0.2, 0.1, 0], handR: [0.9, 0, 0], '+chest': [0.04, 0, 0], '+spine': [0.03, 0, 0], '@root': [0, 0, 0.35], '+thighR': [-0.45, 0, 0], '+shinR': [0.3, 0, 0], '+thighL': [-0.3, 0, 0], '+shinL': [-0.3, 0, 0] }),
      at(0.85, {}), at(1, {})],
  },
  // A rising cut (from low on the left, up through the right shoulder), the blade carried through and recovered.
  rising: {
    stance: 'gedan', armed: true, from: ['gedan', 'kendo', 'hasso'], hands: 'fist',
    keys: [at(0, {}),
      at(0.22, { ...hipTurn(-0.3), '+chest': [0.12, -0.3, 0], armR: [-0.1, 0.5, 0.1], foreR: [-0.3, 0.1, 0], handR: [1.0, 0, 0], armL: [-0.1, 0, 0.2] }),
      at(0.4, { ...hipTurn(0.5), '+chest': [-0.12, 0.35, 0], armR: [-2.0, -0.4, -0.4], foreR: [-0.5, 0.2, 0], handR: [0.8, 0, 0] }),
      at(0.52, { ...hipTurn(0.5), '+chest': [-0.12, 0.35, 0], armR: [-2.3, -0.4, -0.5], foreR: [-0.6, 0.2, 0], handR: [0.6, 0, 0] }),
      at(0.9, {}), at(1, {})],
  },
  // The horizontal cut across the middle (do), drawn from behind the hip and swept round, the hips leading.
  sweep: {
    stance: 'waki', armed: true, from: ['waki'], hands: 'fist',
    keys: [at(0, {}),
      at(0.22, { '+chest': [0, -0.25, 0], '+hips': [0, -0.2, 0], '+thighL': [0, 0.2, 0], '+thighR': [0, 0.2, 0] }),
      at(0.38, { ...hipTurn(0.9), '+chest': [0.05, 0.5, 0], '+neck': [0, -0.6, 0], '+head': [0, -0.3, 0], armR: [-1.45, -0.7, -0.1], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0], armL: [-0.5, 0.2, 0.3] }),
      at(0.5, { ...hipTurn(0.9), '+chest': [0.05, 0.5, 0], '+neck': [0, -0.6, 0], '+head': [0, -0.3, 0], armR: [-1.45, -0.7, -0.1], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0], armL: [-0.5, 0.2, 0.3] }),
      at(0.9, {}), at(1, {})],
  },
  // The fencing lunge: the point driven out first, then the front foot flung ahead and the back leg straightened, the free arm thrown back.
  lunge: {
    stance: 'fencing', armed: true, from: ['fencing'], hands: 'fist',
    keys: [at(0, {}),
      at(0.2, { armR: [-0.5, -0.4, -0.1], foreR: [-0.9, 0.1, 0], handR: [1.1, 0, 0] }),
      at(0.34, { armR: [-1.4, -0.4, -0.05], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0], '+thighR': [-0.5, 0, 0], '+shinR': [0.1, 0, 0], '+thighL': [-0.5, 0, 0], '+shinL': [-0.55, 0, 0], '@hips': [0, 0, 0.4], armL: [0.3, 0, 0.9], foreL: [-0.5, 0, 0], '+spine': [0.06, 0, 0] }),
      at(0.5, { armR: [-1.4, -0.4, -0.05], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0], '+thighR': [-0.5, 0, 0], '+shinR': [0.1, 0, 0], '+thighL': [-0.5, 0, 0], '+shinL': [-0.55, 0, 0], '@hips': [0, 0, 0.4], armL: [0.3, 0, 0.9], foreL: [-0.5, 0, 0], '+spine': [0.06, 0, 0] }),
      at(0.85, {}), at(1, {})],
  },
  // A parry: the blade swept aside in a small circle, the hand leading, the feet unmoved.
  parry: {
    stance: 'fencing', armed: true, from: ['fencing', 'kendo'], hands: 'fist',
    keys: [at(0, {}),
      at(0.25, { armR: [-0.6, -0.9, -0.1], foreR: [-0.9, -0.2, 0], handR: [1.2, 0.25, 0] }),
      at(0.45, { armR: [-0.6, -0.9, -0.1], foreR: [-0.9, -0.2, 0], handR: [1.2, 0.25, 0] }),
      at(0.8, {}), at(1, {})],
  },
  // The riposte: the opponent's blade parried aside and the lunge made in answer, one movement.
  riposte: {
    stance: 'fencing', armed: true, from: ['fencing'], hands: 'fist',
    keys: [at(0, {}),
      at(0.14, { armR: [-0.6, -0.9, -0.1], foreR: [-0.9, -0.2, 0], handR: [1.2, 0.25, 0] }),
      at(0.28, { armR: [-0.6, -0.9, -0.1], foreR: [-0.9, -0.2, 0], handR: [1.2, 0.25, 0] }),
      at(0.46, { armR: [-1.4, -0.4, -0.05], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0], '+thighR': [-0.5, 0, 0], '+shinR': [0.1, 0, 0], '+thighL': [-0.5, 0, 0], '+shinL': [-0.55, 0, 0], '@hips': [0, 0, 0.4], armL: [0.3, 0, 0.9], foreL: [-0.5, 0, 0], '+spine': [0.06, 0, 0] }),
      at(0.6, { armR: [-1.4, -0.4, -0.05], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0], '+thighR': [-0.5, 0, 0], '+shinR': [0.1, 0, 0], '+thighL': [-0.5, 0, 0], '+shinL': [-0.55, 0, 0], '@hips': [0, 0, 0.4], armL: [0.3, 0, 0.9], foreL: [-0.5, 0, 0], '+spine': [0.06, 0, 0] }),
      at(0.9, {}), at(1, {})],
  },
  // The whirling cut: the blade held out level and the whole body turned a full circle behind it.
  whirl: {
    stance: 'hasso', armed: true, oneHanded: true, from: ['hasso', 'kendo', 'gedan'], hands: 'fist', pivot: 'R',
    keys: [at(0, {}),
      at(0.2, { '+shinL': [0.3, 0, 0], '+shinR': [0.3, 0, 0], armR: [-1.45, -1.2, -0.05], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0], armL: [-0.4, 0, 0.8] }),
      at(0.6, { '@spin': [-Math.PI * 1.6, 0, 0], '+shinL': [0.3, 0, 0], '+shinR': [0.3, 0, 0], armR: [-1.45, -1.2, -0.05], foreR: [-0.05, 0, 0], handR: [1.25, 0, 0], armL: [-0.4, 0, 0.8] }),
      at(0.85, { '@spin': [-Math.PI * 2, 0, 0], armR: [-1.0, -0.6, -0.05], foreR: [-0.8, 0, 0], handR: [0.8, 0, 0] }),
      at(1, { '@spin': [-Math.PI * 2, 0, 0] })],
  },

  // The swing: the hands cocked back, a coil and a stride, then the hips driven round first, the shoulders after them and the
  // hands last, the bat brought through level at the ball (contact is about t = 0.42), and carried round over the front shoulder.
  swing: {
    stance: 'batter', armed: true, from: ['batter'], hands: 'fist',
    keys: [at(0, {}),
      at(0.16, { ...hipTurn(-0.2), '+spine': [0, -0.05, 0], '+chest': [0, -0.1, 0], '+neck': [0, 0.3, 0], '+head': [0, 0.1, 0], '@hips': [0, 0, -0.03] }),
      at(0.3, { ...hipTurn(0.05), '+chest': [0, -0.06, 0], '+neck': [0, 0.05, 0], '@hips': [0, 0, 0.02] }),
      at(0.42, { ...hipTurn(0.6), '+spine': [0, 0.1, 0], '+chest': [0.03, 0.1, 0], '+neck': [0, -0.9, 0], '+head': [0, -0.5, 0], '@hips': [0, 0, 0.06], armR: [-1.08, 0.27, -0.22], foreR: [-0.5, -0.81, -0.5], handR: [1.52, -1, -0.08], '+thighL': [0.011,-0.829,0], '+shinL': [-0.042,0,0], '+footL': [0.031,0.229,0], '+thighR': [0,-0.929,0], '+shinR': [-0.058,0,0], '+footR': [0.058,0.329,0] }),
      at(0.5, { ...hipTurn(0.85), '+spine': [0, 0.12, 0], '+chest': [0, 0.2, 0], '+neck': [0, -1.0, 0], '+head': [0, -0.45, 0], '@hips': [0, 0, 0.08], armR: [-1.17, 1.1, 0.07], foreR: [-0.54, -1.34, -0.5], handR: [1.07, 0.72, -0.3], '+thighL': [0.014,-1.096,0], '+shinL': [0.036,0,0], '+footL': [-0.05,0.246,0], '+thighR': [-0.003,-1.227,0], '+shinR': [-0.212,0,0], '+footR': [0.215,0.377,0] }),
      at(0.62, { ...hipTurn(1.05), '+spine': [0, 0.15, 0], '+chest': [0, 0.3, 0], '+neck': [0, -1.1, 0], '+head': [0, -0.4, 0], '@hips': [0, 0, 0.1], armR: [-2.7, 0.49, -1.67], foreR: [-1.37, 0.07, -0.5], handR: [1.21, 0.64, -0.18], '+thighL': [0.018,-1.307,0], '+shinL': [-0.075,0,0], '+footL': [0.056,0.257,0], '+thighR': [-0.005,-1.45,0], '+shinR': [-0.284,0,0], '+footR': [0.289,0.4,0] }),
      at(0.74, { ...hipTurn(1.05), '+spine': [0, 0.15, 0], '+chest': [0, 0.3, 0], '+neck': [0, -1.1, 0], '+head': [0, -0.4, 0], '@hips': [0, 0, 0.1], armR: [-2.7, 0.49, -1.67], foreR: [-1.37, 0.07, -0.5], handR: [1.21, 0.64, -0.18], '+thighL': [0.018,-1.307,0], '+shinL': [-0.075,0,0], '+footL': [0.056,0.257,0], '+thighR': [-0.005,-1.45,0], '+shinR': [-0.284,0,0], '+footR': [0.289,0.4,0] }),
      at(0.84, { ...hipTurn(0.5), '+spine': [0, 0.07, 0], '+chest': [0, 0.14, 0], '+neck': [0, -0.55, 0], '+head': [0, -0.2, 0], '@hips': [0, 0, 0.05], armR: [0.05, 0.8, -0.33], foreR: [-2.2, -0.46, -0.45], handR: [0.92, -1, -0.8], '+thighL': [0.003,-0.704,0], '+shinL': [-0.021,0,0], '+footL': [0.018,0.204,0], '+thighR': [0,-0.794,0], '+shinR': [0.085,0,0], '+footR': [-0.085,0.294,0] }),
      at(0.94, {}), at(1, {})],
  },
  // The bunt: squared round to face the pitcher, the bat held out level and still at the top of the zone, the arms giving as the ball lands on it.
  bunt: {
    stance: 'batter', armed: true, from: ['batter'], hands: 'fist',
    keys: [at(0, {}),
      at(0.3, { ...hipTurn(0.95), '+spine': [0.02, 0.1, 0], '+chest': [0.03, 0.1, 0], '+neck': [0, -0.7, 0], '+head': [0, -0.1, 0], armR: [-0.96, 0.22, 0.06], foreR: [-1.33, -0.78, 0.26], handR: [1.8, -1, -0.47], '+thighL': [-0.006, -0.991, 0], '+shinL': [-0.161, 0, 0], '+footL': [0.167, 0.041, 0], '+thighR': [0.023, -1.321, 0], '+shinR': [0.288, 0, 0], '+footR': [-0.311, 0.371, 0] }),
      at(0.46, { ...hipTurn(0.95), '+spine': [0.02, 0.1, 0], '+chest': [0.03, 0.1, 0], '+neck': [0, -0.7, 0], '+head': [0, -0.1, 0], armR: [-0.96, 0.22, 0.06], foreR: [-1.33, -0.78, 0.26], handR: [1.8, -1, -0.47], '+thighL': [-0.006, -0.991, 0], '+shinL': [-0.161, 0, 0], '+footL': [0.167, 0.041, 0], '+thighR': [0.023, -1.321, 0], '+shinR': [0.288, 0, 0], '+footR': [-0.311, 0.371, 0] }),
      at(0.58, { ...hipTurn(0.95), '+spine': [0.02, 0.1, 0], '+chest': [0.03, 0.1, 0], '+neck': [0, -0.7, 0], '+head': [0, -0.1, 0], armR: [-0.96, 0.22, 0.06], foreR: [-1.33, -0.78, 0.26], handR: [1.8, -1, -0.47], '+thighL': [-0.006, -0.991, 0], '+shinL': [-0.161, 0, 0], '+footL': [0.167, 0.041, 0], '+thighR': [0.023, -1.321, 0], '+shinR': [0.288, 0, 0], '+footR': [-0.311, 0.371, 0] }),
      at(0.85, {}), at(1, {})],
  },
  // ——— Krav Maga.
  // The hammerfist: the rear fist raised high and brought straight down like a hammer, the body dropping behind it.
  hammerfist: {
    stance: 'krav', from: ['krav', 'fence', 'boxing', 'muaythai', 'wingchun'], hands: 'fist',
    keys: [at(0, {}),
      at(0.22, { ...hipTurn(-0.15), '+chest': [-0.06, -0.1, 0], armR: [-2.4, 0.1, -0.35], foreR: [-1.5, 0.3, 0], handR: [0.2, 0, 0] }),
      at(0.36, mix(hipTurn(0.45), dip(0.12), { '+spine': [0.12, 0.1, 0], '+chest': [0.12, 0.2, 0], armR: [-0.9, -0.15, -0.5], foreR: [-1.8, 0, 0], handR: [0.3, 0, 0], '@root': [0, 0, 0.06] })),
      at(0.48, mix(hipTurn(0.45), dip(0.12), { '+spine': [0.12, 0.1, 0], '+chest': [0.12, 0.2, 0], armR: [-0.9, -0.15, -0.5], foreR: [-1.8, 0, 0], handR: [0.3, 0, 0], '@root': [0, 0, 0.06] })),
      at(0.8, {}), at(1, {})],
  },
  // The groin kick: the rear leg swung straight up from the hip, the knee snapping it, the instep (or the shin) first.
  'groin-kick': {
    stance: 'krav', from: ['krav', 'fence', 'boxing', 'muaythai', 'taekwondo', 'jkd'], hands: 'open',
    keys: [at(0, {}),
      at(0.2, { '+thighR': [-0.7, 0, 0], '+shinR': [1.3, 0, 0], '+footR': [0.4, 0, 0] }),
      at(0.34, { ...hipTurn(0.15), '+thighR': [-1.45, 0, 0], '+shinR': [-0.35, 0, 0], '+footR': [0.7, 0, 0], '+spine': [-0.12, 0, 0], '@root': [0, 0, 0.05] }),
      at(0.44, { ...hipTurn(0.15), '+thighR': [-1.45, 0, 0], '+shinR': [-0.35, 0, 0], '+footR': [0.7, 0, 0], '+spine': [-0.12, 0, 0], '@root': [0, 0, 0.05] }),
      at(0.6, { '+thighR': [-0.8, 0, 0], '+shinR': [1.4, 0, 0], '+footR': [0.4, 0, 0] }),
      at(0.88, {}), at(1, {})],
  },
  // Burst: the 360 defense and the counter at once: the lead forearm thrown up and out, upright, to meet a blow
  // swung round at the head, and in the same beat the rear hand driven straight in with a step.
  burst: {
    stance: 'krav', from: ['krav', 'fence', 'boxing', 'muaythai'], hands: 'fist',
    keys: [at(0, {}),
      at(0.18, { armL: [-1.4, 0.15, 0.1], foreL: [-1.6, -0.1, 0], '+chest': [0, -0.05, 0] }),
      at(0.32, { ...hipTurn(0.5), '+spine': [0.05, 0.08, 0], '+chest': [0.05, 0.2, 0], '+neck': [0, -0.3, 0], '+head': [0, -0.2, 0], armL: [-1.85, 0.4, 0], foreL: [-1.4, 0, 0], armR: [-1.5, -0.5, -0.05], foreR: [-0.08, 0, 0], '+footR': [0.3, 0, 0], '@root': [0, 0, 0.16] }),
      at(0.46, { ...hipTurn(0.5), '+spine': [0.05, 0.08, 0], '+chest': [0.05, 0.2, 0], '+neck': [0, -0.3, 0], '+head': [0, -0.2, 0], armL: [-1.85, 0.4, 0], foreL: [-1.4, 0, 0], armR: [-1.5, -0.5, -0.05], foreR: [-0.08, 0, 0], '+footR': [0.3, 0, 0], '@root': [0, 0, 0.16] }),
      at(0.8, {}), at(1, {})],
  },
  // The headbutt: both hands taking the other man's head, the head drawn back and then the forehead driven forward and down into him.
  headbutt: {
    stance: 'krav', from: ['krav', 'fence', 'boxing', 'muaythai', 'wrestling'], hands: 'fist',
    keys: [at(0, {}),
      at(0.22, { '+spine': [-0.12, 0, 0], '+chest': [-0.08, 0, 0], '+neck': [-0.25, 0, 0], '+head': [-0.15, 0, 0], armL: [-1.25, -0.1, 0.15], foreL: [-0.9, -0.4, 0], armR: [-1.25, 0.1, -0.15], foreR: [-0.9, 0.4, 0] }),
      at(0.36, { '+spine': [0.2, 0, 0], '+chest': [0.15, 0, 0], '+neck': [0.3, 0, 0], '+head': [0.2, 0, 0], armL: [-1.05, -0.1, 0.15], foreL: [-1.3, -0.4, 0], armR: [-1.05, 0.1, -0.15], foreR: [-1.3, 0.4, 0], '@root': [0, 0, 0.08] }),
      at(0.46, { '+spine': [0.2, 0, 0], '+chest': [0.15, 0, 0], '+neck': [0.3, 0, 0], '+head': [0.2, 0, 0], armL: [-1.05, -0.1, 0.15], foreL: [-1.3, -0.4, 0], armR: [-1.05, 0.1, -0.15], foreR: [-1.3, 0.4, 0], '@root': [0, 0, 0.08] }),
      at(0.8, {}), at(1, {})],
  },
  // The teep (the push kick of Muay Thai, Krav Maga's defensive kick): the lead knee raised, then the sole driven out flat, the body leaning back behind it.
  teep: {
    stance: 'muaythai', from: ['muaythai', 'krav', 'boxing', 'jkd', 'taekwondo'], hands: 'fist',
    keys: [at(0, {}),
      at(0.22, { '+thighL': [-1.3, 0, 0], '+shinL': [1.2, 0, 0], '+footL': [-0.2, 0, 0], '+spine': [-0.08, 0, 0] }),
      at(0.36, { '+thighL': [-1.35, 0, 0], '+shinL': [-0.4, 0, 0], '+footL': [-0.45, 0, 0], '+spine': [-0.25, 0, 0], '+chest': [-0.05, 0, 0], '@root': [0, 0, 0.06] }),
      at(0.48, { '+thighL': [-1.35, 0, 0], '+shinL': [-0.4, 0, 0], '+footL': [-0.45, 0, 0], '+spine': [-0.25, 0, 0], '+chest': [-0.05, 0, 0], '@root': [0, 0, 0.06] }),
      at(0.66, { '+thighL': [-1.2, 0, 0], '+shinL': [1.2, 0, 0] }),
      at(0.9, {}), at(1, {})],
  },

  // ——— Boxing and kickboxing.
  // The slip: the head and shoulders dropped off the line to the outside, the knees giving, and back.
  slip: {
    stance: 'boxing', from: ['boxing', 'muaythai', 'krav', 'jkd', 'taekwondo'], hands: 'fist',
    keys: [at(0, {}),
      at(0.25, mix(hipTurn(-0.2), dip(0.12), { '+spine': [0.08, -0.1, 0.22], '+chest': [0.05, -0.1, 0.12], '+neck': [0, 0.1, -0.15] })),
      at(0.45, mix(hipTurn(-0.2), dip(0.12), { '+spine': [0.08, -0.1, 0.22], '+chest': [0.05, -0.1, 0.12], '+neck': [0, 0.1, -0.15] })),
      at(0.8, {}), at(1, {})],
  },
  // The bob and weave: down under a hook in a U, from one side across to the other, the eyes kept up.
  weave: {
    stance: 'boxing', from: ['boxing', 'muaythai', 'krav', 'jkd'], hands: 'fist',
    keys: [at(0, {}),
      at(0.22, { ...dip(0.18), '+spine': [0.18, 0, 0.15], '+chest': [0.08, 0, 0.08], '+neck': [-0.12, 0, 0] }),
      at(0.42, { ...dip(0.32), '+spine': [0.3, 0, 0], '+chest': [0.12, 0, 0], '+neck': [-0.3, 0, 0], '+head': [-0.1, 0, 0] }),
      at(0.62, { ...dip(0.18), '+spine': [0.18, 0, -0.15], '+chest': [0.08, 0, -0.08], '+neck': [-0.12, 0, 0] }),
      at(0.88, {}), at(1, {})],
  },
  // The superman punch: the rear knee thrown up as a feint, then kicked back as he springs off the lead foot, the cross landing at the top of the leap.
  superman: {
    stance: 'boxing', from: ['boxing', 'muaythai', 'krav', 'jkd'], hands: 'fist',
    keys: [at(0, {}),
      at(0.18, { ...hipTurn(-0.1), '+thighR': [-0.9, 0, 0], '+shinR': [1.2, 0, 0], '+spine': [0.05, 0, 0] }),
      at(0.34, { ...hipTurn(0.6), '+thighR': [0.6, 0, 0], '+shinR': [0.3, 0, 0], '+footR': [0.4, 0, 0], '+spine': [0.12, 0.1, 0], '+chest': [0.05, 0.25, 0], '+neck': [-0.15, -0.4, 0], '+head': [0, -0.3, 0], armR: [-1.5, -0.5, -0.05], foreR: [-0.08, 0, 0], armL: [-0.3, -0.1, 0.3], foreL: [-1.9, -0.3, 0], '@root': [0, 0, 0.3] }),
      at(0.46, { ...hipTurn(0.6), '+thighR': [0.6, 0, 0], '+shinR': [0.3, 0, 0], '+footR': [0.4, 0, 0], '+spine': [0.12, 0.1, 0], '+chest': [0.05, 0.25, 0], '+neck': [-0.15, -0.4, 0], '+head': [0, -0.3, 0], armR: [-1.5, -0.5, -0.05], foreR: [-0.08, 0, 0], armL: [-0.3, -0.1, 0.3], foreL: [-1.9, -0.3, 0], '@root': [0, 0, 0.3] }),
      at(0.64, { '+thighR': [0.2, 0, 0], '+shinR': [0.4, 0, 0], '@root': [0, 0, 0.3] }),
      at(0.92, {}), at(1, {})],
  },
  // The spinning backfist: turned right round on the lead foot, a look back over the shoulder, and the back of the rear fist whipped out level as he comes round.
  backfist: {
    stance: 'boxing', from: ['boxing', 'muaythai', 'taekwondo', 'krav', 'jkd'], hands: 'fist', pivot: 'L',
    keys: [at(0, {}),
      at(0.28, { '@spin': [-2.4, 0, 0], '+neck': [0, -0.6, 0], '+head': [0, -0.3, 0], armR: [-0.9, -0.5, -0.4], foreR: [-1.9, 0.2, 0] }),
      at(0.46, { '@spin': [-4.5, 0, 0], '+neck': [0, -0.4, 0], armR: [-0.7, 0, -1.3], foreR: [-0.15, 0, 0], handR: [-0.2, 0, 0] }),
      at(0.56, { '@spin': [-5.1, 0, 0], armR: [-1.2, -0.1, -0.9], foreR: [-0.1, 0, 0] }),
      at(0.85, { '@spin': [-2 * Math.PI, 0, 0] }),
      at(1, { '@spin': [-2 * Math.PI, 0, 0] })],
  },

  // ——— Taekwondo, Jeet Kune Do and capoeira.
  // The axe kick: the rear leg swung straight up high, then brought down heel first like an axe.
  'axe-kick': {
    stance: 'taekwondo', from: ['taekwondo', 'boxing', 'muaythai', 'krav', 'jkd'], hands: 'fist',
    keys: [at(0, {}),
      at(0.22, { '+thighR': [-1.5, 0, -0.25], '+shinR': [0.6, 0, 0], '+spine': [-0.1, 0, 0] }),
      at(0.38, { '+thighR': [-2.2, 0, -0.1], '+shinR': [-0.3, 0, 0], '+footR': [0.2, 0, 0], '+spine': [-0.25, 0, 0], '+chest': [-0.08, 0, 0], '+neck': [0.25, 0, 0] }),
      at(0.52, { ...hipTurn(0.1), '+thighR': [-1.0, 0, 0], '+shinR': [-0.3, 0, 0], '+footR': [-0.1, 0, 0], '+spine': [0.1, 0, 0] }),
      at(0.66, { '+thighR': [-0.5, 0, 0], '+shinR': [0.3, 0, 0] }),
      at(0.9, {}), at(1, {})],
  },
  // Jeet Kune Do's straight lead: the lead fist, vertical, fired first and the feet sliding in after it, no wind-up.
  'straight-lead': {
    stance: 'jkd', from: ['jkd', 'boxing', 'krav', 'taekwondo'], hands: 'fist',
    keys: [at(0, {}),
      at(0.12, { '+chest': [0.03, -0.08, 0], armL: [-0.9, 0.3, 0.1], foreL: [-1.5, -0.2, 0] }),
      at(0.24, { ...hipTurn(-0.15), '+chest': [0.05, -0.25, 0], '+spine': [0.04, -0.1, 0], armL: [-1.5, 0.9, 0.05], foreL: [-0.08, 0, 0], handL: [0, 0, 0], '@root': [0, 0, 0.15] }),
      at(0.36, { ...hipTurn(-0.15), '+chest': [0.05, -0.25, 0], '+spine': [0.04, -0.1, 0], armL: [-1.5, 0.9, 0.05], foreL: [-0.08, 0, 0], handL: [0, 0, 0], '@root': [0, 0, 0.15] }),
      at(0.65, {}), at(1, {})],
  },
  // The stop kick: the lead foot turned out and stamped low, heel first, at the shin or knee of a man stepping in.
  'stop-kick': {
    stance: 'jkd', from: ['jkd', 'boxing', 'krav', 'muaythai', 'taekwondo'], hands: 'fist',
    keys: [at(0, {}),
      at(0.2, { '+thighL': [-0.9, 0.4, 0], '+shinL': [0.9, 0, 0], '+footL': [0, -0.6, 0] }),
      at(0.34, { '+thighL': [-0.65, 0.5, 0], '+shinL': [-0.45, 0, 0], '+footL': [-0.3, -0.7, 0], '+spine': [-0.15, 0, 0.1], '@root': [0, 0, 0.06] }),
      at(0.46, { '+thighL': [-0.65, 0.5, 0], '+shinL': [-0.45, 0, 0], '+footL': [-0.3, -0.7, 0], '+spine': [-0.15, 0, 0.1], '@root': [0, 0, 0.06] }),
      at(0.62, { '+thighL': [-0.8, 0.3, 0], '+shinL': [0.8, 0, 0] }),
      at(0.88, {}), at(1, {})],
  },
  // Capoeira's meia-lua de frente: the rear leg kept straight and swept up in a half moon, from outside across to inside.
  'meia-lua': {
    stance: 'ginga', from: ['ginga', 'taekwondo', 'boxing', 'muaythai'], hands: 'open',
    keys: [at(0, {}),
      at(0.2, { '+thighR': [-0.7, 0, -0.5], '+shinR': [-0.1, 0, 0], '+spine': [0, 0, 0.1] }),
      at(0.36, { '+thighR': [-1.9, 0, -0.55], '+shinR': [-0.1, 0, 0], '+footR': [0.3, 0, 0], '+spine': [-0.1, 0, 0.2] }),
      at(0.5, { '+thighR': [-2.3, 0, 0.05], '+shinR': [-0.1, 0, 0], '+footR': [0.3, 0, 0], '+spine': [-0.2, 0, 0] }),
      at(0.64, { '+thighR': [-1.8, 0, 0.5], '+shinR': [-0.1, 0, 0], '+footR': [0.3, 0, 0], '+spine': [-0.1, 0, -0.15] }),
      at(0.8, { '+thighR': [-0.3, 0, 0.2] }),
      at(1, {})],
  },
  // Capoeira's esquiva: dropped low and to the side out from under a kick, the rear arm over the head.
  esquiva: {
    stance: 'ginga', from: ['ginga', 'wrestling'], hands: 'open',
    keys: [at(0, {}),
      at(0.3, { ...dip(0.3), '+spine': [0.35, 0.1, 0.25], '+chest': [0.15, 0, 0.1], '+neck': [-0.3, 0, 0], armR: [-1.9, 0.3, -0.4], foreR: [-1.6, 0.5, 0], armL: [-0.55, 0, 0.6], foreL: [-0.3, 0, 0] }),
      at(0.55, { ...dip(0.3), '+spine': [0.35, 0.1, 0.25], '+chest': [0.15, 0, 0.1], '+neck': [-0.3, 0, 0], armR: [-1.9, 0.3, -0.4], foreR: [-1.6, 0.5, 0], armL: [-0.55, 0, 0.6], foreL: [-0.3, 0, 0] }),
      at(0.85, {}), at(1, {})],
  },

  // ——— Wrestling and sumo.
  // The sprawl: the legs thrown back and the hips driven down onto a shot, the chest over the other man's back, the arms down to block.
  sprawl: {
    stance: 'wrestling', from: ['wrestling', 'boxing', 'muaythai', 'krav'], hands: 'open',
    keys: [at(0, {}),
      at(0.25, { '+hips': [0.45, 0, 0], '+thighL': [0.55, 0, 0.1], '+thighR': [0.4, 0, -0.1], '+shinL': [-0.75, 0, 0], '+shinR': [-0.6, 0, 0], '+footL': [0.5, 0, 0], '+footR': [0.5, 0, 0], '+spine': [0.05, 0, 0], '+neck': [-0.35, 0, 0], armL: [-1.1, -0.3, 0.35], foreL: [-0.5, 0, 0], armR: [-1.1, 0.3, -0.35], foreR: [-0.5, 0, 0] }),
      at(0.5, { '+hips': [0.45, 0, 0], '+thighL': [0.55, 0, 0.1], '+thighR': [0.4, 0, -0.1], '+shinL': [-0.75, 0, 0], '+shinR': [-0.6, 0, 0], '+footL': [0.5, 0, 0], '+footR': [0.5, 0, 0], '+spine': [0.05, 0, 0], '+neck': [-0.35, 0, 0], armL: [-1.1, -0.3, 0.35], foreL: [-0.5, 0, 0], armR: [-1.1, 0.3, -0.35], foreR: [-0.5, 0, 0] }),
      at(0.85, {}), at(1, {})],
  },
  // The double-leg shot: a level change, then a long penetration step, the head up and the arms reaching to wrap behind the knees.
  shoot: {
    stance: 'wrestling', from: ['wrestling', 'boxing', 'muaythai', 'krav'], hands: 'open',
    keys: [at(0, {}),
      at(0.2, { ...dip(0.15), '+neck': [-0.1, 0, 0] }),
      at(0.4, { '+thighL': [-0.25, 0, 0], '+shinL': [0.4, 0, 0], '+footL': [-0.15, 0, 0], '+thighR': [0.4, 0, 0], '+shinR': [0.6, 0, 0], '+footR': [0.5, 0, 0], '+spine': [0.08, 0, 0], '+neck': [-0.2, 0, 0], armL: [-1.3, 0.25, 0.25], foreL: [-0.9, 0.3, 0], armR: [-1.3, -0.25, -0.25], foreR: [-0.9, -0.3, 0], '@root': [0, 0, 0.35] }),
      at(0.55, { '+thighL': [-0.25, 0, 0], '+shinL': [0.4, 0, 0], '+footL': [-0.15, 0, 0], '+thighR': [0.4, 0, 0], '+shinR': [0.6, 0, 0], '+footR': [0.5, 0, 0], '+spine': [0.08, 0, 0], '+neck': [-0.2, 0, 0], armL: [-1.3, 0.25, 0.25], foreL: [-0.9, 0.3, 0], armR: [-1.3, -0.25, -0.25], foreR: [-0.9, -0.3, 0], '@root': [0, 0, 0.35] }),
      at(0.9, {}), at(1, {})],
  },
  // Shiko, sumo's leg stomp: the weight shifted over one leg as it straightens, the other raised high out to the side, held, and stamped down.
  shiko: {
    stance: 'sumo', from: ['sumo', 'horse'], hands: 'open',
    keys: [at(0, {}),
      at(0.3, { '+thighL': [0.8, 0, 0], '+shinL': [-0.9, 0, 0], '+footL': [0.1, 0, 0], '+spine': [0, 0, -0.3], '+chest': [0, 0, -0.1], '+thighR': [-0.2, 0, -0.8], '+shinR': [-0.9, 0, 0], '+footR': [0.4, 0, 0], armR: [-0.4, 0, -0.75], foreR: [-0.3, 0, 0] }),
      at(0.52, { '+thighL': [0.8, 0, 0], '+shinL': [-0.9, 0, 0], '+footL': [0.1, 0, 0], '+spine': [0, 0, -0.3], '+chest': [0, 0, -0.1], '+thighR': [-0.2, 0, -0.8], '+shinR': [-0.9, 0, 0], '+footR': [0.4, 0, 0], armR: [-0.4, 0, -0.75], foreR: [-0.3, 0, 0] }),
      at(0.64, {}),
      at(0.74, { ...dip(0.08) }),
      at(1, {})],
  },
  // Tsuppari: sumo's thrusting slaps, right, left, right, the open palms driven out from the shoulders, the feet shuffling in behind them.
  tsuppari: {
    stance: 'sumo', from: ['sumo', 'horse', 'wrestling'], hands: 'open',
    keys: [at(0, {}),
      at(0.14, { ...hipTurn(0.25), '+chest': [0.05, 0.15, 0], armR: [-1.45, -0.35, -0.15], foreR: [-0.1, 0, 0], handR: [-1.2, 0, 0], '@root': [0, 0, 0.05] }),
      at(0.3, { ...hipTurn(-0.25), '+chest': [0.05, -0.15, 0], armL: [-1.45, 0.35, 0.15], foreL: [-0.1, 0, 0], handL: [-1.2, 0, 0], '@root': [0, 0, 0.1] }),
      at(0.46, { ...hipTurn(0.25), '+chest': [0.05, 0.15, 0], armR: [-1.45, -0.35, -0.15], foreR: [-0.1, 0, 0], handR: [-1.2, 0, 0], '@root': [0, 0, 0.15] }),
      at(0.58, { ...hipTurn(0.25), '+chest': [0.05, 0.15, 0], armR: [-1.45, -0.35, -0.15], foreR: [-0.1, 0, 0], handR: [-1.2, 0, 0], '@root': [0, 0, 0.15] }),
      at(0.9, {}), at(1, {})],
  },
};

/** The move names, and which of them need a blade. */
export const MOVES = Object.freeze(Object.keys(MOVE_DATA));
export const BLADE_MOVES = Object.freeze(MOVES.filter((m) => MOVE_DATA[m].armed));

/** The stance a move is made from, given the stance he is in (the move's own unless he is in one it can be made from). */
export function homeOf(move, stance) {
  const m = MOVE_DATA[move];
  return m.from.includes(stance) ? stance : m.stance;
}

/**
 * Turns all of him by `angle` about the vertical through where foot `side` stands (the middle between the
 * feet for 'mid'), as he is posed: so the foot he stands on stays where it is, and turns on it.
 */
function spinOn(k, side, angle) {
  k.compute();
  const ankle = (S) => k.point(`foot${S}`, k.pivots[k.index.get(`foot${S}`)]);
  const [l, r] = [ankle('L'), ankle('R')];
  const at = side === 'mid' ? [(l[0] + r[0]) / 2, 0, (l[2] + r[2]) / 2] : side === 'L' ? l : r;
  const c = Math.cos(angle), s = Math.sin(angle), root = k.bone('root');
  root.rot[1] += angle;
  root.move[0] += at[0] - (at[0] * c + at[2] * s);
  root.move[2] += at[2] - (-at[0] * s + at[2] * c);
}

/**
 * A knee does not bend backward. A move's kick straightens the leg by a turn added to the stance's knee, but
 * the stance's knees are settled on the floor first (straighter than written, in a shallow stance), so the
 * kick can carry the knee past straight. It is held at straight (or all but) instead, the foot keeping the angle it had.
 */
function straightKnees(k) {
  for (const S of ['L', 'R']) {
    const shin = k.bone(`shin${S}`).rot, foot = k.bone(`foot${S}`).rot;
    // (Rounded off, so the knee eases into its stop.)
    const held = 0.02 + pos(shin[0] - 0.02);
    foot[0] += shin[0] - held;
    shin[0] = held;
  }
}

/**
 * Performs move `name` at `t` (0..1): its stance, laid over with the move's keys. Returns the hand shape the move makes.
 */
export function performMove(k, name, t, T, style = {}) {
  const move = MOVE_DATA[name], stance = homeOf(name, style.stance), data = STANCE_DATA[stance];
  const flip = data.armed ? style.armed === 'L' : (style.lead ?? data.lead) !== data.lead;
  // A bone the stance leaves alone is as it already is (hanging, say), not at nothing.
  const base = { ...poseOf(data, style) };
  // The stance's legs as they stand on the floor (the knees settled so both feet are down), for the move to
  // leave from, so the foot he stands on is not moved by the other leaving the ground.
  setPose(k, base);
  plant(k);
  for (const bone of ['shinL', 'shinR', 'footL', 'footR']) base[bone] = [...k.bone(bone).rot];
  k.bone('hips').move.fill(0);
  for (const [, pose] of move.keys) for (const bone of Object.keys(pose)) {
    const name = bone.replace(/^\+/, '');
    if (!name.startsWith('@') && !base[name]) base[name] = [...k.bone(name).rot];
  }
  const keys = flip ? move.keys.map(([u, p]) => [u, mirrorPose(p)]) : move.keys;
  const pose = keyedPose(t, keys, base);
  setPose(k, pose);
  straightKnees(k);
  // A turn about the foot he stands on (or the middle between them): the whole of him turns, that foot with it, and it stays where it is.
  if (pose['@spin']?.[0]) spinOn(k, move.pivot === 'mid' || !move.pivot ? 'mid' : flip ? (move.pivot === 'L' ? 'R' : 'L') : move.pivot, pose['@spin'][0]);
  const [amp, rate] = data.bounce ?? [0, 0];
  if (amp && t < 0.1) k.move('hips', 0, amp * (Math.sin(T * rate) * 0.5 - 0.5), 0);
  plant(k);
  return move.hands;
}

// ———————————————————————————————————————————————— the bow

/** The bows (`style.bow`, or `state.bow`): how far he folds from the hips, and what the hands do. */
export const BOWS = Object.freeze({
  // The standing bow (rei): heels together, hands slid down the thighs, about thirty degrees.
  rei: { fold: 0.55, hands: 'slide' },
  // The formal bow: lower and held longer, the eyes on the floor.
  deep: { fold: 0.85, hands: 'slide', hold: 0.5 },
  // The fist-in-palm salute (baoquan): the left palm over the right fist at the chest, a short nod of a bow.
  salute: { fold: 0.3, hands: 'salute' },
  // The kneeling bow (zarei), from seiza: the hands laid on the floor before the knees, the head lowered between them.
  zarei: { fold: 1.0, hands: 'floor', kneeling: true, hold: 0.45 },
});

const winOf = (t, a, b) => ease((t - a) / (b - a));

/** The bow from seiza: the body folded forward over the knees and the hands put down flat before them. */
function kneelingBow(k, t, data, style = {}) {
  setPose(k, STANCE_DATA.seiza.pose);
  const f = data.fold * winOf(t, 0, 0.35) * (1 - winOf(t, 0.35 + data.hold, 1));
  // Deep enough for the hands to reach the floor before the knees, the back long and the head between the arms.
  k.turn('hips', 0.3 * f, 0, 0);
  // (The legs kept where they knelt as the hips tip forward over them.)
  k.turn('thighL', -0.3 * f, 0, 0); k.turn('thighR', -0.3 * f, 0, 0);
  k.turn('spine', 0.6 * f, 0, 0);
  k.turn('chest', 0.45 * f, 0, 0);
  k.turn('neck', 0.15 * f, 0, 0);
  k.turn('head', 0.1 * f, 0, 0);
  k.move('hips', 0, 0, 0.06 * f);
  plant(k, true);
  if (typeof k.compute !== 'function') return;
  // The hands slide forward off the thighs, as he sat, to the floor, the fingers turned in to make a triangle.
  const sat = handsOnThighs(k, style.lap, style.thigh);
  if (f > 0) handsToFloor(k, f / data.fold, sat);
}

// (Small sums on 3-vectors and 3×3 turns, rows: for laying the hands down exactly.)
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, s) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
const times3 = (A, v) => [dot3(A[0], v), dot3(A[1], v), dot3(A[2], v)];
const mul33 = (A, B) => A.map((r) => [0, 1, 2].map((c) => r[0] * B[0][c] + r[1] * B[1][c] + r[2] * B[2][c]));
const tr33 = (A) => [0, 1, 2].map((c) => [A[0][c], A[1][c], A[2][c]]);
/** The turn taking the frame (a, toward b) to the frame (c, toward d). */
function frameTurn(a, b, c, d) {
  const f = (x, y) => { const u = unit3(x), v = unit3(sub3(y, u.map((q) => q * dot3(u, y)))); return [u, v, cross3(u, v)]; };
  const F0 = f(a, b), F1 = f(c, d);
  // F1ᵀ·F0 (as columns): Σ F1[i] ⊗ F0[i].
  return [0, 1, 2].map((r) => [0, 1, 2].map((c2) => F1[0][r] * F0[0][c2] + F1[1][r] * F0[1][c2] + F1[2][r] * F0[2][c2]));
}
/** A turn about the unit axis `n` by `angle`. */
function axisTurn(n, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), C = 1 - c, [x, y, z] = n;
  return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]];
}
/** Euler x, y, z of the turn R = Rz·Ry·Rx (the rig's order). */
const eulerOf = (R) => [Math.atan2(R[2][1], R[2][2]), Math.asin(Math.max(-1, Math.min(1, -R[2][0]))), Math.atan2(R[1][0], R[0][0])];
const rotX = (a) => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const turnOf = (k, b) => { const M = k.matrices, o = b * 12; return [[M[o], M[o + 1], M[o + 2]], [M[o + 4], M[o + 5], M[o + 6]], [M[o + 8], M[o + 9], M[o + 10]]]; };

/**
 * Puts side `S`'s hand exactly so, laid flat: its knuckles (the middle finger's) at the world point `knuckle`,
 * the line from its wrist to its middle fingertip along `along` (both ends of it down on what it lies on, the
 * knuckles arched a little between) and the row of its knuckles (little finger to index) along `across`, the
 * arm reaching it with the elbow bending only as an elbow does (no sideways bend at it), out toward the world
 * point `pole`. Worked out, not searched for: the same however it was posed before, and moving smoothly as the
 * targets do. If the hand is out of reach, it goes as far toward it as it will.
 */
function placeHand(k, S, knuckle, along, across, pole) {
  k.compute();
  const idx = (n) => k.index.get(n), P = (n) => k.pivots[idx(n)];
  const sh = P(`arm${S}`), el = P(`fore${S}`), wr = P(`hand${S}`), kn = P(`middle1${S}`);
  // The hand as it is to lie, and so where the wrist is.
  const m2 = P(`middle2${S}`), m3 = P(`middle3${S}`), tip = [0, 1, 2].map((i) => m3[i] + (m3[i] - m2[i]) * 0.85);
  const H = frameTurn(sub3(tip, wr), sub3(P(`index1${S}`), P(`pinky1${S}`)), along, across);
  const wrist = sub3(knuckle, times3(H, sub3(kn, wr)));
  const shoulder = k.point(`arm${S}`, sh), Rp = turnOf(k, k.parents[idx(`arm${S}`)]);
  const u0 = sub3(el, sh), f0 = sub3(wr, el), a = Math.hypot(...u0), b = Math.hypot(...f0);
  const toWrist = sub3(wrist, shoulder), dir = unit3(toWrist);
  // (Short of straight, the arm eases toward it rather than stopping dead: no jolt as a hand comes into reach.)
  const far = Math.hypot(...toWrist), most = (a + b) * 0.99, ease0 = 0.04;
  const d = Math.max(Math.abs(a - b) * 1.02, far < most - ease0 ? far : most - ease0 * Math.exp(-(far - most + ease0) / ease0));
  // The elbow: on the circle it can lie on, toward `pole`.
  const cosA = (a * a + d * d - b * b) / (2 * a * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const off = sub3(pole, shoulder), side = unit3(sub3(off, dir.map((q) => q * dot3(off, dir))));
  const elbow = [0, 1, 2].map((q) => shoulder[q] + dir[q] * a * cosA + side[q] * a * sinA);
  const u1 = unit3(sub3(elbow, shoulder)), f1 = unit3(sub3([0, 1, 2].map((q) => shoulder[q] + dir[q] * d), elbow));
  // The elbow's bend: its turn about its own x that opens the arm to the angle the triangle has. (Of the two that
  // do, the one that bends it the way an elbow bends, the forearm's x turn negative.)
  const un = unit3(u0), fn = unit3(f0), want = dot3(u1, f1);
  const A = un[0] * fn[0], B = Math.hypot(un[1], un[2]) * Math.hypot(fn[1], fn[2]);
  const delta = Math.atan2(fn[2], fn[1]) - Math.atan2(un[2], un[1]);
  const g = Math.acos(Math.max(-1, Math.min(1, B > 1e-9 ? (want - A) / B : 1)));
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const roots = [wrap(-delta + g), wrap(-delta - g)];
  const theta = roots.filter((r) => r <= 0.05).sort((p, q) => q - p)[0] ?? Math.min(...roots);
  // The upper arm: its rest line onto the shoulder-to-elbow line, then turned about it till the bent forearm points at the wrist.
  const base = (() => { const n = cross3(un, u1), sn = Math.hypot(...n), cn = dot3(un, u1); return sn < 1e-9 ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : axisTurn(unit3(n), Math.atan2(sn, cn)); })();
  const v = times3(base, times3(rotX(theta), fn));
  const pv = sub3(v, u1.map((q) => q * dot3(u1, v))), pf = sub3(f1, u1.map((q) => q * dot3(u1, f1)));
  const psi = Math.atan2(dot3(cross3(pv, pf), u1), dot3(pv, pf));
  const Ra = mul33(axisTurn(u1, psi), base);
  // The hand's turn on the forearm, half of its twist about the forearm taken by the forearm itself (it turns
  // over, as a forearm does), the rest at the wrist: neither wrung right round.
  const bent = rotX(theta), Q = mul33(tr33(mul33(Ra, bent)), H);
  const w = Math.sqrt(Math.max(0, 1 + Q[0][0] + Q[1][1] + Q[2][2])) / 2;
  const qv = [Q[2][1] - Q[1][2], Q[0][2] - Q[2][0], Q[1][0] - Q[0][1]].map((x) => x / (4 * Math.max(w, 1e-9)));
  const tau = 2 * Math.atan2(dot3(qv, fn), w), twist = axisTurn(fn, tau * FOREARM_TWIST);
  const Rf = mul33(Ra, mul33(bent, twist));
  const arm = k.bone(`arm${S}`).rot, fore = k.bone(`fore${S}`).rot, hand = k.bone(`hand${S}`).rot;
  arm.splice(0, 3, ...eulerOf(mul33(tr33(Rp), Ra)));
  fore.splice(0, 3, ...eulerOf(mul33(bent, twist)));
  hand.splice(0, 3, ...eulerOf(mul33(tr33(Rf), H)));
  k.compute();
}

/** How much of the hand's twist about the forearm the forearm takes, laying a hand down (placeHand). */
const FOREARM_TWIST = 0.5;

/**
 * Lays the hands on the thighs, kneeling: palm down on the top of each, most of the way to the knee, the
 * fingers along it and turned in a little, the elbows out by his sides (the forearms over his hips, not
 * through them). `lap` is how far over the line from the hip to the knee the knuckles lie: as thick as the
 * thigh is there, and what is worn on it, and half the hand (the figure's own, if it knows; the human's
 * otherwise). `each` ({ L, R }) lays a hand another way: `rest` of the way down the thigh, `inward` that far turned in,
 * `over` that far in from the middle of it, the `elbow` out toward that point (from the shoulder across, from the hip up and
 * ahead), `sloped` as what is under it is (a full thigh falls away to the knee more than the line does), the `thumb` not
 * counted if it is `false`; or, `false`, leaves it be. Returns, for each side, where the hand is put and how ([knuckle, along, across, pole]).
 */
export function handsOnThighs(k, lap = 0.1, thigh = null, each = {}) {
  const P = (n) => k.pivots[k.index.get(n)];
  const out = {};
  for (const [S, m] of [['L', 1], ['R', -1]]) {
    if (each[S] === false) continue;
    k.compute();
    const hip = k.point(`thigh${S}`, P(`thigh${S}`)), knee = k.point(`shin${S}`, P(`shin${S}`));
    const { rest = THIGH_REST, inward = 0.6, over = 0.03, elbow = [0.2, 0.2, -0.05], sloped = false, thumb = true } = each[S] ?? {}, at = mix3(hip, knee, rest), run = unit3(sub3(knee, hip));
    // Along the thigh (down it toward the knee as it slopes), turned in a little; the knuckles' row level.
    const level = Math.hypot(run[0], run[2]), fwd = [run[0] / level, 0, run[2] / level];
    const flat = [fwd[0] * Math.cos(inward) - m * Math.sin(inward) * fwd[2], 0, fwd[2] * Math.cos(inward) + m * Math.sin(inward) * fwd[0]];
    // How high over the line the thigh stands `a` of the way down it.
    const len = Math.hypot(...sub3(knee, hip)), high = (a) => { const f = Math.max(0, Math.min(thigh.length - 1.001, (a / 1.2) * (thigh.length - 1))), i = Math.floor(f); return thigh[i] + (thigh[i + 1] - thigh[i]) * (f - i); };
    const palm = Math.hypot(...sub3(P(`middle1${S}`), P(`hand${S}`))) / len;
    const fall = thigh && sloped ? (high(rest + palm * 0.8) - high(rest - palm)) / (palm * 1.8 * len) : 0;
    const along = unit3([flat[0] * level, run[1] + fall, flat[2] * level]), across = [-m * flat[2], 0, m * flat[0]];
    const shoulder = k.point(`arm${S}`, P(`arm${S}`));
    const place = [[at[0] - m * over, at[1] + lap, at[2]], along, across, [shoulder[0] + m * elbow[0], hip[1] + elbow[1], hip[2] + elbow[2]]];
    placeHand(k, S, ...place);
    // Then down (or up) onto the thigh, if how high it stands is known: its lowest point just on it.
    if (thigh) {
      const under = (p) => { const a = dot3(sub3(p, hip), run); return hip[1] + run[1] * a + high(a / len); };
      for (let pass = 0; pass < 3; pass++) {
        const low = handLow(k, S, under, thumb);
        if (Math.abs(low) < 0.0005) break;
        place[0][1] -= low;
        placeHand(k, S, ...place);
      }
    }
    out[S] = place;
  }
  return out;
}

/** How far down the thigh, from the hip to the knee, the knuckles lie as he sits kneeling (handsOnThighs). */
export const THIGH_REST = 0.75;

/**
 * Lays the hands flat on the floor before the knees, `s` of the way there (0..1) from the thighs (`from`, as
 * handsOnThighs put them): the palms down, the fingers forward and turned in, their tips almost meeting. On the
 * way they go up over the knees and come down in front of them, never through them.
 */
function handsToFloor(k, s, from) {
  const P = (n) => k.pivots[k.index.get(n)];
  for (const [S, m] of [['L', 1], ['R', -1]]) {
    k.compute();
    const knee = k.point(`shin${S}`, P(`shin${S}`));
    const [here, along0, across0, pole0] = from[S];
    // Before the knee, a little in from it; the knuckles a palm's thickness off the floor.
    const floor = [knee[0] - m * 0.045, 0.016, knee[2] + 0.24];
    // On a curve that goes up and out over the front of the knee, then comes down onto the floor.
    const over = [knee[0] + m * 0.1, 0.3, knee[2] + 0.3];
    const to = [0, 1, 2].map((i) => (1 - s) ** 2 * here[i] + 2 * (1 - s) * s * over[i] + s * s * floor[i]);
    const inward = 0.45;
    const along1 = [-m * Math.sin(inward), 0, Math.cos(inward)], across1 = [-m * Math.cos(inward), 0, -Math.sin(inward)];
    // The palm turned down as it goes; the elbows out past the thighs, not down through them.
    const turn = Math.min(1, s * 1.6);
    const along = unit3(mix3(along0, along1, turn)), across = unit3(mix3(across0, across1, turn));
    const pole = mix3(pole0, [knee[0] + m * 0.35, 0.15, knee[2] + 0.05], s);
    placeHand(k, S, to, along, across, pole);
    // Then down (or up) till the lowest of the fingertips and the heel of the hand is on the floor, never under it.
    for (let pass = 0; pass < 3; pass++) {
      const low = handLow(k, S), by = low < 0 ? -low : -low * s ** 4;
      if (Math.abs(by) < 0.0005) break;
      to[1] += by;
      placeHand(k, S, to, along, across, pole);
    }
  }
  k.compute();
}

/**
 * How high the lowest of side `S`'s fingertips, its thumb and the heel of its hand are over what it is laid on
 * (`under(point)`: how high that is under a world point; the floor if not given), its matrices worked out first.
 * From the joints alone: a fingertip is its last joint and as far again as the joint before it, less a pad a
 * third of that; the thumb (if it is not to be left out, lying beside it) its joints and tip so; the heel is under the
 * wrist by a sixth of the palm's length.
 */
function handLow(k, S, under = () => 0, thumb = true) {
  k.compute();
  const P = (n) => k.pivots[k.index.get(n)];
  const wrist = P(`hand${S}`), knuckle = P(`middle1${S}`);
  const heel = k.point(`hand${S}`, wrist), palm = Math.hypot(...sub3(knuckle, wrist)) / 6;
  let low = heel[1] - palm - under(heel);
  for (const f of [...(thumb ? ['thumb'] : []), 'index', 'middle', 'ring', 'pinky']) {
    const a = P(`${f}2${S}`), b = P(`${f}3${S}`), seg = sub3(b, a), pad = Math.hypot(...seg) / 3;
    // (The thumb's root, the ball of it, thicker than the heel.)
    const points = [[`${f}3${S}`, [0, 1, 2].map((i) => b[i] + seg[i] * 0.85), pad], ...(f === 'thumb' ? [[`thumb1${S}`, P(`thumb1${S}`), palm * 1.4], [`thumb2${S}`, a, pad], [`thumb3${S}`, b, pad]] : [])];
    for (const [bone, rest, r] of points) { const p = k.point(bone, rest); low = Math.min(low, p[1] - r - under(p)); }
  }
  return low;
}

/**
 * The bow, `t` 0..1: stood at attention, folded from the hips, held, and up again. The
 * back is kept straight (the fold is shared between the hips, the spine and the chest), the head
 * following it, the knees soft, the arms hanging so the hands slide down the thighs, or bringing
 * the fist and palm together at the chest.
 */
export function bow(k, t, style = {}) {
  const data = BOWS[style.bow] ?? BOWS.rei;
  const hold = data.hold ?? 0.3;
  const down = winOf(t, 0, 0.35) * (1 - winOf(t, 0.35 + hold, 1)), f = data.fold * down;
  if (data.kneeling) return kneelingBow(k, t, data, style);
  // Heels together, toes a little out.
  for (const [S, m] of [['L', 1], ['R', -1]]) {
    k.bone(`thigh${S}`).rot[2] = -m * -0.03; k.bone(`thigh${S}`).rot[1] = m * 0.1;
    k.bone(`foot${S}`).rot[1] = m * 0.2;
  }
  k.turn('hips', 0.45 * f, 0, 0);
  // The legs stay upright under the folding hips.
  k.turn('thighL', -0.45 * f, 0, 0); k.turn('thighR', -0.45 * f, 0, 0);
  k.turn('spine', 0.3 * f, 0, 0);
  k.turn('chest', 0.25 * f, 0, 0);
  k.turn('neck', 0.1 * f, 0, 0);
  k.turn('head', 0.1 * f, 0, 0);
  // The weight goes back over the heels as the body folds forward.
  k.move('hips', 0, 0, -0.1 * f);
  if (data.hands === 'salute') {
    const up = winOf(t, 0, 0.25) * (1 - winOf(t, 0.75, 1));
    k.turn('armR', -0.4 * up, 0.1 * up, -0.7 * up); k.turn('foreR', -1.8 * up, 1.3 * up, 0);
    k.turn('armL', -0.4 * up, -0.1 * up, 0.7 * up); k.turn('foreL', -1.8 * up, -1.3 * up, 0);
  } else {
    // Hands run down the thighs as he folds.
    for (const [S, m] of [['L', 1], ['R', -1]]) { k.turn(`arm${S}`, 0.05 * f, 0, m * 0.05 * f); k.turn(`fore${S}`, -0.05 * f, 0, 0); }
  }
  plant(k);
}

import { DANCE_DATA } from './dance.js';

/** The hand shape (a name in `HAND_POSES`) a fighting clip makes of both hands, or null if it says none. */
export function fightHands(state = {}, style = {}) {
  if (state.clip === 'dance') return DANCE_DATA[state.dance ?? style.dance ?? 'bounce']?.hands ?? null;
  if (state.clip === 'fly') return flightHands(state, style);
  if (state.clip === 'stance') return (STANCE_DATA[state.stance ?? style.stance] ?? STANCE_DATA.boxing).hands ?? null;
  if (state.clip === 'attack' && MOVE_DATA[style.attack]) return MOVE_DATA[style.attack].hands ?? null;
  return null;
}

/** Whether the stance he is in (or the one a move is made from) takes the sword in both hands. */
export function stanceTakesBoth(state = {}, style = {}) {
  // (A move that lets go with the left hand, the whirl, does.)
  if (state.clip === 'attack' && MOVE_DATA[style.attack]?.oneHanded) return false;
  const name = state.clip === 'attack' && MOVE_DATA[style.attack] ? homeOf(style.attack, style.stance) : state.stance ?? style.stance;
  return !!STANCE_DATA[name]?.both;
}
