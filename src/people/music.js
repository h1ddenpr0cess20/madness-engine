import { createDrummer, isDrumKit } from './drummer.js';
import { createSinger, isMicrophone } from './singer.js';
import { createSling, isInstrument } from './sling.js';

/**
 * The instruments of a figure, whichever they are: one worn on a strap (sling.js) or a drum kit sat down at (drummer.js), one at a
 * time, and a microphone (singer.js) by itself or with what is worn. Every figure in the library has one of these, given its skeleton,
 * the surfaces it shows, the `root` group it stands by and the `parent` its meshes are in (often the same).
 */
export function createMusic(GFX, options) {
  const sling = createSling(GFX, options), drummer = createDrummer(GFX, options), singer = createSinger(GFX, options);
  return {
    get thing() { return sling.thing; },
    get kit() { return drummer.kit; },
    get microphone() { return singer.microphone; },
    get active() { return Boolean(sling.thing || drummer.kit || singer.microphone); },
    /** All that is played, sat at or sung into, and what it is played with, for a figure drawn in a style of its own. */
    get objects() { return [...sling.objects, ...drummer.objects, ...singer.objects]; },
    put(thing) { drummer.up(); sling.put(thing); },
    take: () => sling.take(),
    is: (what) => sling.is(what),
    /** Sits down at `kit`; `left` is called if somebody else takes the seat. */
    sit(kit, left) { sling.take(); singer.leave(); drummer.sit(kit, left); },
    up: () => drummer.up(),
    /** Takes `mic`, or steps up to it if it is on a stand; `left` is called if somebody else takes it. */
    sing(mic, how) { drummer.up(); singer.take(mic, how); },
    hush: () => singer.leave(),
    pose(state, held) {
      const busy = Boolean(sling.thing), sung = { ...held };
      for (const S of ['L', 'R']) if (singer.has(S, held, busy)) sung[S] = singer.microphone;
      singer.lean(state);
      sling.pose(state, sung);
      drummer.pose(state, held);
      singer.pose(state, held, busy);
    },
    lay() { sling.lay(); },
    freeze() { sling.freeze(); drummer.freeze(); singer.freeze(); },
    dispose() { drummer.up(); singer.leave(); sling.dispose(); },
  };
}
export { isDrumKit, isInstrument, isMicrophone };
