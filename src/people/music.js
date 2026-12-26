import { cabSeat, createDriver } from './driver.js';
import { createDrummer, isDrumKit } from './drummer.js';
import { createRider, isMotorcycle } from './rider.js';
import { createSinger, isMicrophone } from './singer.js';
import { createSling, isInstrument } from './sling.js';

/**
 * The instruments of a figure, whichever they are: one worn on a strap (sling.js) or a drum kit sat down at (drummer.js), one at a
 * time, and a microphone (singer.js) by itself or with what is worn; or, in place of them all, a seat in a truck (driver.js) or a
 * motorcycle (rider.js). Every figure in the library has one of these, given its skeleton, the surfaces it shows, the `root` group it
 * stands by and the `parent` its meshes are in (often the same), and, if it is drawn in a style of its own, `art`, which gives that
 * style's name (what two people in a truck must share for it to be drawn so: driver.js).
 */
export function createMusic(GFX, options) {
  const sling = createSling(GFX, options), drummer = createDrummer(GFX, options), singer = createSinger(GFX, options), rider = createRider(GFX, options);
  const driver = createDriver(GFX, options), up = () => driver.off() ?? drummer.up();
  return {
    get thing() { return sling.thing; },
    /** The drum kit or the seat in a truck's cab that is sat at, or null. */
    get kit() { return drummer.kit ?? driver.seat; },
    get microphone() { return singer.microphone; },
    get bike() { return rider.bike; },
    /** The wind there is in what hangs from a rider, and what it hangs over (hero/cape.js's `amount`, `gale` and `over`), or null. */
    get air() { return rider.air; },
    get active() { return Boolean(sling.thing || drummer.kit || driver.seat || singer.microphone || rider.bike); },
    /** All that is played, sat at, ridden or sung into, and what it is played with, for a figure drawn in a style of its own. */
    get objects() { return [...sling.objects, ...drummer.objects, ...driver.objects, ...singer.objects, ...(rider.bike ? [rider.bike.group] : [])]; },
    put(thing) { rider.off(); up(); sling.put(thing); },
    take: () => sling.take(),
    is: (what) => sling.is(what),
    /** Sits down at `kit`, a drum kit, or in a truck (or a `seat` of one: driver.js); `left` is called if somebody else takes the seat. */
    sit(kit, left) { rider.off(); sling.take(); singer.leave(); const seat = cabSeat(kit); if (seat) { drummer.up(); driver.sit(seat, left); } else { driver.off(); drummer.sit(kit, left); } },
    up,
    /** Gets on `bike`; `left` is called if somebody else takes it. */
    ride(bike, left) { sling.take(); singer.leave(); up(); rider.ride(bike, left); },
    off: () => rider.off(),
    /** Takes `mic`, or steps up to it if it is on a stand; `left` is called if somebody else takes it. */
    sing(mic, how) { rider.off(); up(); singer.take(mic, how); },
    hush: () => singer.leave(),
    pose(state, held) {
      const busy = Boolean(sling.thing), sung = { ...held };
      for (const S of ['L', 'R']) if (singer.has(S, held, busy)) sung[S] = singer.microphone;
      singer.lean(state);
      sling.pose(state, sung);
      drummer.pose(state, held);
      driver.pose(state, held);
      rider.pose(state, held);
      singer.pose(state, held, busy);
    },
    lay() { sling.lay(); },
    freeze() { sling.freeze(); drummer.freeze(); driver.freeze(); singer.freeze(); rider.freeze(); },
    dispose() { rider.off(); up(); singer.leave(); sling.dispose(); },
  };
}
/** Whether `thing` is something to sit down at: a drum kit, a truck, or a seat of one. */
export const isSeat = (thing) => isDrumKit(thing) || Boolean(cabSeat(thing));
export { isDrumKit, isInstrument, isMicrophone, isMotorcycle };
