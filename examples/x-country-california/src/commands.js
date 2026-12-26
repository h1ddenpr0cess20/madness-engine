import { CARGO } from './cargo.js';
import { CITIES, DIRECTIONS } from './map.js';

/**
 * What he may type, as it was in the trucking games in the school computer lab: a verb and what to do it to. `parse('go to fresno')` is
 * { verb: 'go', to: 'fresno' }; what it does not know is { verb: null, words }.
 */
const clean = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const SHORT = { n: 'north', s: 'south', e: 'east', w: 'west', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest' };
const NICK = { frisco: 'sf', 'san fran': 'sf', 'the city': 'sf', la: 'longbeach', 'los angeles': 'longbeach', 'l a': 'longbeach', slo: 'slo', bako: 'bakersfield', sac: 'sacramento', yuba: 'yuba', sd: 'sandiego', sj: 'sanjose', lb: 'longbeach', honk: 'sf', hq: 'sf' };

export function cityOf(words) {
  const w = clean(words).replace(/^(to|the|for) /, '');
  if (!w) return null;
  if (NICK[w]) return NICK[w];
  return Object.keys(CITIES).find((id) => id === w.replace(/ /g, '') || clean(CITIES[id].name) === w) ?? (w.length > 3 ? Object.keys(CITIES).find((id) => clean(CITIES[id].name).startsWith(w)) ?? null : null);
}
export function cargoOf(words) {
  const w = clean(words).replace(/^(the|some|a|up) /, '');
  if (!w) return null;
  return Object.keys(CARGO).find((id) => id === w || clean(CARGO[id].name).replace(/^a /, '') === w || CARGO[id].words?.includes(w) || `${w}s` === id) ?? null;
}
const wayOf = (w) => (SHORT[w] ?? (w in DIRECTIONS ? w : w.replace(/ /g, '') in DIRECTIONS ? w.replace(/ /g, '') : null));

/** The verbs, by what they start with, the longest first. */
const VERBS = [
  [/^(go|drive|head|travel|turn|steer)( to| toward| towards)? (.+)$/, (m) => { const way = wayOf(m[3]); if (way) return { verb: 'go', way }; const to = cityOf(m[3]); if (to) return { verb: 'go', to }; return m[1] === 'turn' || m[1] === 'steer' ? null : { verb: 'go', lost: m[3] }; }],
  [/^(turn|switch|put)( on| off)( the| my)? (.+)$/, (m) => ({ on: m[2] === ' on', what: m[4] })],
  [/^(turn|switch|put)( the| my)? (.+) (on|off)$/, (m) => ({ on: m[4] === 'on', what: m[3] })],
  [/^(start)( the| my)?( truck| engine| rig)?$/, () => ({ verb: 'engine', on: true })],
  [/^(head ?lights?|lights?)( on| off)?$/, (m) => ({ verb: 'lights', on: m[2] !== ' off' })], [/^wipers?( on| off)?$/, (m) => ({ verb: 'wipers', on: m[1] !== ' off' })],
  [/^(release|let off|push in)( the)?( parking| trailer| air)? brakes?$/, () => ({ verb: 'brake', on: false })],
  [/^(get gas|get fuel|buy gas|buy fuel|buy diesel|get diesel|gas|gas up|fuel|fuel up|diesel|fill|fill up|fill the tank|refuel)$/, () => ({ verb: 'fuel' })],
  [/^(eat|get food|food|buy food|lunch|dinner|breakfast|eat food)$/, () => ({ verb: 'eat' })], [/^eat( the| some)? (.+)$/, (m) => ({ verb: 'eat', what: m[2], cargo: cargoOf(m[2]) })],
  [/^(sleep|rest|nap|go to (bed|sleep)|get a (hotel|motel)|hotel|motel)$/, () => ({ verb: 'sleep' })], [/^(shower|wash|take a shower|bathe)$/, () => ({ verb: 'shower' })],
  [/^(load|pick ?up|pick up|get|buy|take|load up)$/, () => ({ verb: 'load' })], [/^(load|pick ?up|pick up|get|buy|take|collect)( the| some| a)? (.+)$/, (m) => ({ verb: 'load', cargo: cargoOf(m[3]), what: m[3] })],
  [/^(deliver|unload|drop off)( .+)?$/, () => ({ verb: 'deliver' })],
  [/^(map|atlas|look at( the)? map|check( the)? map|open( the)? map|m)$/, () => ({ verb: 'map' })], [/^(list|manifest|cargo|orders?|clues?|check( the)? (list|manifest))$/, () => ({ verb: 'list' })],
  [/^(log|logbook|facts|check( the)? log(book)?)$/, () => ({ verb: 'log' })], [/^(hint|dispatch|call dispatch|ask( patience| dispatch)?|patience|call patience)( .+)?$/, (m) => ({ verb: 'hint', cargo: cargoOf(m[3] ?? '') })],
  [/^(look|look around|where am i|where|l)$/, () => ({ verb: 'look' })], [/^(honk|horn|honk( the)? horn|toot|beep)$/, () => ({ verb: 'honk' })], [/^(inspect|check|check( the)? truck|inspect( the)? truck|status)$/, () => ({ verb: 'status' })],
  [/^(help|commands|what can i (do|say)|h)$/, () => ({ verb: 'help' })], [/^(jake|engine brake|jake brake)( ?([0-3]))?$/, (m) => ({ verb: 'jake', n: m[3] === undefined ? null : Number(m[3]) })],
  [/^(view|camera|cab|look out( the)? window|change view)$/, () => ({ verb: 'view' })], [/^(slow|slow down|brake|stop)$/, () => ({ verb: 'slow' })], [/^(faster|speed up|gas it|accelerate|floor it)$/, () => ({ verb: 'faster' })],
  [/^(quit|quit job|resign|give up|exit)$/, () => ({ verb: 'quit' })], [/^(pivot|disrupt|ship it|raise|raise money|fundraise|circle back|synergize|scale|iterate)$/, () => ({ verb: 'pivot' })],
  [/^(are we there yet|how far)$/, () => ({ verb: 'there' })], [/^(open|open( the)? (container|trailer|crate|seal))$/, () => ({ verb: 'open' })], [/^(xyzzy|plugh)$/, () => ({ verb: 'xyzzy' })], [/^(hello|hi|thanks|thank you|please)$/, () => ({ verb: 'manners' })],
];
const SWITCHES = [[/light/, 'lights'], [/wiper/, 'wipers'], [/truck|engine|ignition|rig/, 'engine'], [/radio|music|sound/, 'radio'], [/brake|jake/, 'jake']];

export function parse(line) {
  const words = clean(line);
  if (!words) return { verb: null, words };
  const way = wayOf(words);
  if (way && words !== 'l') return { verb: 'go', way };
  for (const [pattern, make] of VERBS) {
    const m = words.match(pattern), out = m && make(m);
    if (!out) continue;
    if (out.verb) return out;
    const which = SWITCHES.find(([p]) => p.test(out.what));
    return which ? { verb: which[1], on: out.on, n: out.on ? 3 : 0 } : { verb: 'switch', what: out.what };
  }
  const to = cityOf(words);
  return to ? { verb: 'go', to } : { verb: null, words };
}
