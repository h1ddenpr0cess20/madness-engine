/**
 * A scene of many things posed together, for a picture or a print: what a person can do with each thing in it (ride it, drive it,
 * sit on it, play it, hold it, stand on it), putting them to it and taking them off it, and standing things on what is under them.
 * The asset viewer's scene builder is made of it (examples/asset-viewer/scene.html).
 *
 *     import { usesOf, putTo, letGo, restOn } from 'madness-engine/diorama';
 *
 *     usesOf(GFX, bench, { person: man });     // [{ how: 'sit', seat: 0, label: 'Sit on it (seat 1 of 2)' }, …, { how: 'stand', … }]
 *     putTo(GFX, man, bench, use);             // sat on its first seat
 *     letGo(GFX, man, bench, use);             // stood up in front of it
 *
 * Everybody in the library has the same calls for it (people/music.js, people/seat.js and `hold`), so any of them can do any of it.
 */
import { isDrumKit, isInstrument, isMicrophone, isMotorcycle } from './people/music.js';
import { boxOf, seatsOf, topAt } from './people/seat.js';
import { hasStraps } from './people/shield.js';
import { gather } from './printable/gather.js';

/** What can be done with a thing, and what each is called. */
export const USES = Object.freeze({
  ride: 'Ride it', drive: 'Drive it', passenger: 'Ride along', drums: 'Play the drums', play: 'Play it', sing: 'Sing into it',
  hold: 'Hold it', sit: 'Sit on it', stand: 'Stand on it',
});
const HANDS = Object.freeze({ R: 'right hand', L: 'left hand' });

/** Whether `x` is one of the library's people: somebody who can be posed, hold things and sit down. */
export const isPerson = (x) => Boolean(x && typeof x === 'object' && typeof x.pose === 'function' && typeof x.hold === 'function' && typeof x.sitAt === 'function' && x.skeleton);

/** The object a thing is drawn as. */
export const objectOf = (thing) => thing?.group?.isObject3D ? thing.group : thing;

/** What of `object` is drawn, in the world's frame: its triangles (9 numbers each). */
export const cornersOf = (object) => gather(object).corners;

/** How tall `person` stands, in the world's units. */
export function heightOf(GFX, person) {
  const own = person.height ?? person.dimensions?.height ?? person.info?.height ?? 1.75, s = new GFX.Vector3();
  person.group.updateWorldMatrix(true, false);
  person.group.matrixWorld.decompose(new GFX.Vector3(), new GFX.Quaternion(), s);
  return own * s.y;
}

/** Whether `thing` can be held in a hand: something made to be (a weapon, a ball, a book, a shield, a sign), or small enough for `tall`. */
export function isHandheld(thing, { size = null, tall = 1.75 } = {}) {
  if (!thing || isMotorcycle(thing) || isDrumKit(thing) || isMicrophone(thing) || isInstrument(thing) || thing.seats?.driver) return false;
  if (thing.handling || thing.gripBounds || thing.holdAs || typeof thing.turnTo === 'function' || hasStraps(thing) || thing.raised) return true;
  return Boolean(size) && Math.max(...size) <= 0.45 * tall;
}

/**
 * What `person` (or anybody, without one) can do with `thing`: a list of { how, label } and, for `hold`, the `hand` ('R' or 'L') and, for
 * a book, whether it is `open` (read in both hands) or shut, and
 * for `sit` which `seat` of its seats. `how` is one of USES. `corners` (what `cornersOf` gives for it) saves measuring it again.
 */
export function usesOf(GFX, thing, { person = null, corners = null } = {}) {
  if (!thing || thing === person) return [];
  const object = objectOf(thing), out = [], tall = person ? heightOf(GFX, person) : 1.75;
  if (isPerson(thing)) return [];
  if (isMotorcycle(thing)) out.push({ how: 'ride' });
  if (thing.seats?.driver) out.push({ how: 'drive' }, ...(thing.seats.passenger ? [{ how: 'passenger' }] : []));
  if (isDrumKit(thing)) out.push({ how: 'drums' });
  if (isInstrument(thing)) out.push({ how: 'play' });
  if (isMicrophone(thing)) out.push({ how: 'sing' });
  const all = corners ?? cornersOf(object), { lo, hi } = boxOf(all), size = hi.map((v, i) => v - lo[i]);
  if (typeof thing.turnTo === 'function') {
    // A book: open in both hands, to be read, or shut in one, carried by its top edge.
    out.push({ how: 'hold', hand: 'R', open: true, label: 'Read it (open, in both hands)' });
    for (const hand of ['R', 'L']) out.push({ how: 'hold', hand, open: false, label: `Hold it shut (${HANDS[hand]})` });
  } else if (isHandheld(thing, { size, tall })) for (const hand of ['R', 'L']) out.push({ how: 'hold', hand, label: `${USES.hold} (${HANDS[hand]})` });
  // (What is made to be held, a sword or a ball, is not sat or stood on.)
  if (isHandheld(thing)) return out.map((u) => ({ label: USES[u.how], ...u }));
  if (!out.length || out.every((u) => u.how === 'hold')) {
    const seats = seatsOf(GFX, object);
    seats.forEach((_, seat) => out.push({ how: 'sit', seat, label: seats.length > 1 ? `${USES.sit} (seat ${seat + 1} of ${seats.length})` : USES.sit }));
  }
  // Anything with a top over its middle wide enough to stand on.
  const special = out.some((u) => u.how !== 'hold' && u.how !== 'sit');
  if (!special && Math.min(size[0], size[2]) >= 0.18 * tall && (standOn(thing, { corners: all })?.[1] ?? -Infinity) > lo[1] + 0.02 * tall) out.push({ how: 'stand' });
  return out.map((u) => ({ label: USES[u.how], ...u }));
}

/** Puts `person` to `use` (one of `usesOf`'s) with `thing`. Standing on it is where they are put, so it is `standOn`'s. */
export function putTo(GFX, person, thing, use) {
  switch (use.how) {
    case 'ride': person.ride(thing); break;
    case 'drive': person.sitAt(thing.seats.driver); break;
    case 'passenger': person.sitAt(thing.seats.passenger); break;
    case 'drums': person.sitAt(thing); break;
    case 'play': person.putOn(thing); break;
    case 'sing': person.singAt(thing); break;
    // (`as`, if given, is how it is held, as `hold` has it: 'pinch' for a coin, say. A book open is in both hands, said to be the right's.)
    case 'hold': person.hold(thing, { hand: use.open ? 'R' : use.hand ?? 'R', ...(use.as ? { how: use.as } : {}), ...(use.open !== undefined ? { open: use.open } : {}) }); break;
    case 'sit': {
      const seat = seatsOf(GFX, objectOf(thing))[use.seat ?? 0];
      if (!seat) throw new Error('There is no seat on it there');
      person.sitAt(seat);
      break;
    }
    case 'stand': break;
    default: throw new Error(`There is no use "${use.how}": ${Object.keys(USES).join(', ')}`);
  }
  return person;
}

/** Takes `person` off `use` with `thing`: off the bike, up from the seat, the instrument taken off, the hand let go. */
export function letGo(GFX, person, thing, use) {
  switch (use.how) {
    case 'ride': person.getOff(); break;
    case 'drive': case 'passenger': case 'drums': case 'sit': person.getUp(); break;
    case 'play': person.remove(thing); break;
    case 'sing': person.leaveMic(); break;
    case 'hold': person.release(use.open ? 'R' : use.hand ?? 'R'); break;
    default: break;
  }
  return person;
}

/**
 * How much bigger or smaller `thing` is to be for a hand, as the people of the library hold such things: a book with its cover 20 cm
 * high, a bowling ball 21.6 cm across, a coin 25 mm across and a ball or globe that spins on its own 9 cm. 1 for anything else, and for
 * what is already about that size (a football, a puck, a weapon made at its real size). `size` is how big it is now: [x, y, z].
 */
export function handFit(thing, size) {
  const long = Math.max(...size), to = (want, past) => (long > past ? want / long : 1);
  if (!(long > 0) || !thing) return 1;
  if (typeof thing.turnTo === 'function') return to(0.2, 0.3);
  if (thing.holdAs === 'bowl') return to(0.216, 0.3);
  if (thing.holdAs === 'pinch') return to(0.025, 0.1);
  if (typeof thing.spinRate === 'number') return to(0.09, 0.3);
  return 1;
}

/** The joints a person can be posed by, by hand: every figure of the library has them, by these names. */
export const JOINTS = Object.freeze([
  ['head', 'Head'], ['neck', 'Neck'], ['chest', 'Chest'], ['spine', 'Waist'], ['hips', 'Hips'],
  ...[['L', 'Left'], ['R', 'Right']].flatMap(([S, side]) => [
    [`clavicle${S}`, `${side} shoulder`], [`arm${S}`, `${side} upper arm`], [`fore${S}`, `${side} forearm`], [`hand${S}`, `${side} hand`],
    [`thigh${S}`, `${side} thigh`], [`shin${S}`, `${side} shin`], [`foot${S}`, `${side} foot`],
  ]),
]);

/**
 * A pose set by hand, as a person's `pose` takes it in `adjust`: `turns` is { joint: [x, y, z] }, degrees each joint is turned about its
 * own axes on top of whatever the clip, a seat, a bike or what is held did with it. Every figure applies it last, before it is drawn.
 *
 *     man.pose({ clip: 'sit', time, adjust: turnedBy({ head: [-20, 30, 0], armR: [0, 0, 70] }) });
 */
export function turnedBy(turns) {
  const list = Object.entries(turns ?? {}).filter(([, v]) => Array.isArray(v) && v.some((d) => d));
  if (!list.length) return null;
  return (skeleton) => {
    for (const [name, [x = 0, y = 0, z = 0]] of list) {
      if (!skeleton.index.has(name)) continue;
      const r = skeleton.bone(name).rot;
      r[0] += x * (Math.PI / 180); r[1] += y * (Math.PI / 180); r[2] += z * (Math.PI / 180);
    }
  };
}

/** How a seat of `thing`'s would fit `person`: how much bigger `thing` would have to be for its seat to be at their knees (1, it fits). */
export function seatFit(GFX, person, thing, use) {
  const seat = seatsOf(GFX, objectOf(thing))[use.seat ?? 0];
  if (!seat) return 1;
  const s = new GFX.Vector3();
  seat.group.updateWorldMatrix(true, false);
  seat.group.matrixWorld.decompose(new GFX.Vector3(), new GFX.Quaternion(), s);
  const top = seat.top * s.y, knees = 0.27 * heightOf(GFX, person);
  return top > 0 ? knees / top : 1;
}

/**
 * Where `object` comes to rest on what is under it, of `others` (each a list of triangles in the world's frame, as `cornersOf` gives):
 * the height of the highest top under the middle of its footprint and a little way in from its edges, or `floor` if nothing is.
 * `below`, if given, is as high as what it rests on may be (so that it does not jump up onto what is over it).
 */
export function restOn(object, others, options = {}) {
  return restingOn(object, others, options).height;
}

/** What `restOn` finds, and which of `others` it is on: { height, on (its index, or -1 for the floor) }. `box` ({ lo, hi }) may be given in place of `corners`. */
export function restingOn(object, others, { floor = 0, below = Infinity, corners = null, box = null } = {}) {
  const { lo, hi } = box ?? boxOf(corners ?? cornersOf(object)), cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, rx = (hi[0] - lo[0]) * 0.3, rz = (hi[2] - lo[2]) * 0.3;
  let height = floor, on = -1;
  others.forEach((list, i) => {
    for (const [x, z] of [[cx, cz], [cx - rx, cz], [cx + rx, cz], [cx, cz - rz], [cx, cz + rz]]) { const y = topAt(list, x, z, below); if (y > height) { height = y; on = i; } }
  });
  return { height, on };
}

/** Where to stand on `thing`: the middle of its top, in the world's frame ([x, y, z]), or null if it has none. */
export function standOn(thing, { corners = null } = {}) {
  const all = corners ?? cornersOf(objectOf(thing)), { lo, hi } = boxOf(all), x = (lo[0] + hi[0]) / 2, z = (lo[2] + hi[2]) / 2, tops = [];
  // (Round the middle, as a ray there may go down between a bench's slats.)
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const y = topAt(all, x + 0.05 * a * (hi[0] - lo[0]), z + 0.05 * b * (hi[2] - lo[2])); if (y > -Infinity) tops.push(y); }
  if (tops.length < 5) return null;
  tops.sort((p, q) => p - q);
  return [x, tops[Math.floor(tops.length / 2)], z];
}

/** Which of `JOINTS` of `person` (as posed now) is nearest `point` ([x, y, z] or a vector, in the world): what a click on them picks. */
export function nearestJoint(GFX, person, point) {
  const k = person.skeleton, at = new GFX.Vector3(), to = Array.isArray(point) ? new GFX.Vector3(...point) : point;
  person.group.updateWorldMatrix(true, false);
  let best = null, far = Infinity;
  for (const [name] of JOINTS) {
    if (!k.index.has(name)) continue;
    at.set(...k.point(name, k.pivots[k.index.get(name)])).applyMatrix4(person.group.matrixWorld);
    const d = at.distanceTo(to);
    if (d < far) { far = d; best = name; }
  }
  return best;
}
