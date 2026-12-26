import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARGO } from '../src/cargo.js';
import { parse } from '../src/commands.js';
import { EVENTS } from '../src/events.js';
import { FACTS } from '../src/facts.js';
import { LEG_KINDS, legFor } from '../src/legs.js';
import { CITIES, ROADS, exits, miles, nextTown, shortest } from '../src/map.js';
import { route } from '../src/road.js';
import { ENDINGS, tell } from '../src/story.js';
import { BOARDS, CAST, LOCAL, RADIO } from '../src/text.js';
import { SHIFT, newTrip, rankOf, ready, settle, sound } from '../src/trip.js';
import { weigh } from '../src/games/scale.js';
import { random } from '../src/random.js';

const KINDS = ['port', 'sheds', 'farm', 'desert', 'oil', 'forest', 'snow', 'city', 'stop', 'scale', 'shoulder', 'curb'];

/** A director who plays it by itself: picks option `pick(options)`, knows where everything is, and does as `luck` has it in the games. */
function reader(trip, { pick, luck, wheel = 0 }) {
  const said = [], typed = [], words = (...all) => { for (const w of all.flat()) { assert.equal(typeof w, 'string'); assert.ok(w && !/undefined|NaN|\[object|null/.test(w), w); said.push(w); } };
  /** What somebody who can read a map would type here. */
  function next() {
    if (trip.city === 'sf' && ready(trip)) return 'deliver';
    const here = trip.want.find((w) => !trip.got.includes(w) && CARGO[w].city === trip.city);
    if (here) return `load ${CARGO[here].name}`;
    if (trip.food < 40) return 'eat';
    const to = shortest(trip.city, trip.want.filter((w) => !trip.got.includes(w)).map((w) => CARGO[w].city), 'sf').order[0] ?? 'sf', step = nextTown(trip.city, to), road = exits(trip.city).find((e) => e.to === step).road;
    if (trip.fuel - road.miles / 6.5 < 12) return 'get gas';
    if (trip.driven + road.miles / 52 > SHIFT) return 'sleep';
    return `go to ${CITIES[step].name}`;
  }
  return {
    said, typed,
    async card(a, b) { words(a, b); }, async go(kind, { with: who = {} } = {}) { assert.ok(KINDS.includes(kind), kind); for (const w of Object.values(who)) assert.ok(CAST[w], w); }, async town() {},
    async say(who, w) { assert.ok(CAST[who], who); words(w); assert.ok(w.length < 200, `too long for a bubble: ${w}`); }, leave() {},
    async choose(options) { words(options); return options[0].startsWith('Take the wheel') ? wheel : pick(options); },
    async message(from, lines) { words(from, lines); }, tell(w) { words(w); }, hush() {}, refresh() {}, sound() {}, honk() { trip.honks++; },
    async command(options) { for (const [a, b] of options) words(a, b); const first = options[0][1], line = first === '1' || /truck|brake/.test(first) || /^go to/.test(first) ? options[pick(options)][1] : next(); typed.push(line); assert.ok(typed.length < 400, `lost: ${typed.slice(-8)}`); return line; },
    async map() { return null; }, async ride(road, w) { words(w); }, async book() {},
    log(id) { assert.ok(FACTS[id], id); if (!trip.log.includes(id)) trip.log.push(id); },
    change(by) { for (const [k, v] of Object.entries(by)) { assert.ok(Number.isFinite(v), k); trip[k] += v; } },
    async play(game, { leg } = {}) {
      if (game === 'drive') { assert.ok(leg.road.length > 3 && leg.title && leg.how); return { hits: luck > 0.5 ? 0 : 1, ticket: luck < 0.3 }; }
      return { inspect: { right: Math.round(luck * 5), of: 5 }, dock: { bumps: luck > 0.5 ? 0 : 2, helped: luck < 0.2 }, scale: { tries: luck > 0.5 ? 1 : 3 }, signs: { right: Math.round(luck * 4), of: 4 } }[game] ?? assert.fail(game);
    },
  };
}

for (const pickups of [2, 3, 5]) for (const [i, end] of ['mile', 'wait', 'nap'].entries()) for (const seed of [3, 77, 4242]) {
  test(`${pickups} pickups can be found and delivered: ${end}, seed ${seed}`, async () => {
    const trip = newTrip({ pickups, seed }), d = reader(trip, { luck: i / 2, wheel: i % 2, pick: (o) => Math.min(i, o.length - 1) }), saves = [];
    const out = await tell(d, trip, (t) => saves.push(JSON.stringify(t)));
    assert.equal(out.title, ENDINGS[end].title);
    assert.ok(trip.got.length === pickups && d.said.length > 120);
    assert.ok(trip.log.length > 12, `only ${trip.log.length} things learned`);
    assert.ok(trip.clock < trip.due + 1, `played well, it is ${trip.clock - trip.due} h late`);
    assert.ok(Number.isFinite(settle(trip).net) && rankOf(trip));
    for (const beat of ['dock', 'scale', 'lounge']) assert.ok(trip.beats.includes(beat), `no ${beat}`);
    // Whatever was saved can be gone on with.
    for (const s of saves) assert.ok(sound(JSON.parse(s)));
  });
}

test('a saved trip goes on from where it was', async () => {
  const trip = newTrip({ pickups: 3, seed: 9 }), all = [];
  await tell(reader(trip, { luck: 1, wheel: 1, pick: () => 0 }), trip, (t) => all.push(JSON.stringify(t)));
  for (const at of [1, Math.floor(all.length / 2), all.length - 1]) { const again = JSON.parse(all[at]); assert.ok((await tell(reader(again, { luck: 1, wheel: 1, pick: () => 0 }), again)).title); }
});

test('every road goes both ways, and every town can be reached', () => {
  for (const a of Object.keys(CITIES)) for (const b of Object.keys(CITIES)) assert.ok(miles(a, b) < 1500 && miles(a, b) === miles(b, a), `${a} to ${b}`);
  assert.equal(new Set(ROADS.map((r) => r.id)).size, ROADS.length);
  for (const r of ROADS) assert.ok(LEG_KINDS.includes(r.type), r.type);
});

test('everything on a list comes from a real town, has a clue that does not give it away, and a fact', () => {
  for (const [id, c] of Object.entries(CARGO)) {
    assert.ok(CITIES[c.city], id);
    assert.ok(!c.clue.includes(CITIES[c.city].name), `${id}: the clue is the answer`);
    assert.ok(FACTS[c.fact], c.fact);
    assert.deepEqual(parse(`pick up ${c.name}`).cargo, id);
    for (const t of Object.keys(c.not ?? {})) assert.ok(CITIES[t], t);
  }
});

test('every fact says where it is from, and every fact that is logged is one', () => {
  for (const [id, f] of Object.entries(FACTS)) { assert.ok(f.title && f.words.length > 40, id); assert.ok(f.from.length && f.from.every((u) => /^https:\/\/[a-z0-9.-]+\//i.test(u)), id); }
  for (const x of [...RADIO, ...EVENTS]) if (x.log) assert.ok(FACTS[x.log], x.log);
  for (const r of RADIO) { assert.ok(CAST[r.who], r.who); for (const k of r.for ?? []) assert.ok(LEG_KINDS.includes(k), k); }
  for (const e of EVENTS) { assert.ok(e.words.length < 330, e.id); for (const k of e.on ?? []) assert.ok(LEG_KINDS.includes(k), k); for (const o of e.options) assert.ok(o[0] && o[1] && o[2], e.id); }
  assert.ok(BOARDS.length && Object.keys(LOCAL).every((k) => LEG_KINDS.includes(k)));
});

test('he understands what people type', () => {
  const is = (line, want) => assert.deepEqual({ ...parse(line), n: undefined }, { n: undefined, ...want }, line);
  is('Go north!', { verb: 'go', way: 'north' }); is('n', { verb: 'go', way: 'north' }); is('drive to san jose', { verb: 'go', to: 'sanjose' }); is('Fresno', { verb: 'go', to: 'fresno' }); is('go to vegas', { verb: 'go', lost: 'vegas' });
  is('turn on headlights', { verb: 'lights', on: true }); is('turn the wipers off', { verb: 'wipers', on: false }); is('turn on the truck', { verb: 'engine', on: true });
  for (const [line, verb] of [['get gas', 'fuel'], ['eat', 'eat'], ['sleep', 'sleep'], ['load', 'load'], ['take a shower', 'shower'], ['honk the horn', 'honk'], ['look at the map', 'map'], ['help', 'help'], ['release brake', 'brake'], ['jake 2', 'jake'], ['deliver', 'deliver'], ['hint garlic', 'hint'], ['', null], ['flarb the wug', null]]) assert.equal(parse(line).verb, verb, line);
  assert.equal(parse('hint garlic').cargo, 'garlic');
});

test('the road goes where it says', () => {
  const r = route([{ m: 400, turn: 0.5, grade: 0.05 }, { m: 200 }]);
  assert.ok(Math.abs(r.at(600).heading - 0.5) < 0.02);
  for (const [s, left] of [[50, 3], [300, -8], [590, 0]]) { const [x, , z] = r.point(s, left), back = r.locate(x, z, s + 5); assert.ok(Math.abs(back.s - s) < 0.05 && Math.abs(back.left - left) < 0.05); }
});

test('every road can be made into a leg from either end, at any hour', () => {
  const rand = random(8);
  for (const road of ROADS) for (const city of [road.a, road.b]) { const trip = { ...newTrip({ seed: 5 }), city, clock: rand() * 60, legs: Math.floor(rand() * 9) }, leg = legFor(trip, road), long = leg.road.reduce((n, s) => n + s.m, 0); assert.ok(long > 1000 && long < 3000, `${road.id}: ${long}`); assert.ok(leg.radio.every((r) => r.at >= 0 && r.at < 1)); }
});

test('the scale can be passed, and not by leaving it alone', () => {
  const legal = Array.from({ length: 12 }, (_, n) => n).filter((n) => weigh(n).legal);
  assert.ok(!legal.includes(0) && legal.length >= 2, String(legal));
});
