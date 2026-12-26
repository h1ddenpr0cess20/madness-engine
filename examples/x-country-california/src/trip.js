import { random } from './random.js';
import { CARGO } from './cargo.js';
import { CITIES, exits, shortest } from './map.js';

/** The trip as numbers: what he has, what he has left, and what a mile, a meal and a night do to them. Nothing here is drawn. */
export const TANK = 120, MPG = 6.5, MPH = 52, DIESEL = 6.29, SHIFT = 11, REST = 10;
export const HOME = 'longbeach', END = 'sf';
/** The first morning is a Monday, at six. */
const SIX = 6, DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function newTrip({ pickups = 3, seed = 1, cargo = null } = {}) {
  const rand = random(seed), all = Object.keys(CARGO);
  let want = cargo, plan;
  // Far enough to see the place, not so far that he is still out there in spring.
  const most = { 2: 900, 3: 1200, 5: 1750 }[pickups] ?? 1400;
  for (let i = 0; !want || (!cargo && i < 400 && (plan.miles > most || plan.miles < most * 0.5)); i++) {
    want = [...all].map((c) => [rand(), c]).sort((a, b) => a[0] - b[0]).slice(0, pickups).map((p) => p[1]);
    plan = shortest(HOME, want.map((c) => CARGO[c].city), END);
  }
  plan ??= shortest(HOME, want.map((c) => CARGO[c].city), END);
  const drive = plan.miles / MPH, nights = Math.floor(drive / SHIFT * 1.15);
  // The time it takes done well, and two thirds as much again, up to a five o'clock.
  const hours = drive + nights * REST + want.length * 2.5 + 3, due = Math.ceil((hours * 1.6 + SIX - 17) / 24) * 24 + 17 - SIX;
  return {
    v: 1, seed, city: HOME, clock: 0, cash: 420, fuel: 78, food: 70, driven: 0, safety: 100, honks: 0, miles: 0, legs: 0, nights: 0,
    want, got: [], hints: {}, guessed: 0, log: [], beats: [], heard: [], due, best: plan.miles, pay: Math.round((plan.miles * 1.2) / want.length / 10) * 10,
    debt: 0, waited: 0, tickets: 0, washed: 0, take: null, choice: null, wrecks: 0, done: false,
  };
}
/** Whether what was saved is a trip that can be gone on with. */
export const sound = (t) => Boolean(t && t.v === 1 && CITIES[t.city] && Array.isArray(t.want) && t.want.every((c) => CARGO[c]) && ['clock', 'cash', 'fuel', 'food', 'driven', 'safety', 'due', 'seed'].every((k) => Number.isFinite(t[k])));

const hourOf = (t) => (t.clock + SIX) % 24;
/** Before half past six and after five: it is December. */
export const isNight = (t) => hourOf(t) < 6 || hourOf(t) >= 17.5;
export function when(clock) {
  const h = clock + SIX, day = Math.floor(h / 24), at = h % 24, hour = Math.floor(at), m = Math.floor((at - hour) * 60);
  return `${DAYS[day % 7].slice(0, 3)} ${((hour + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}
/** Hours, minutes, dinners: `hours` go by, of which `driving`. */
export function pass(t, hours, driving = 0) { t.clock += hours; t.driven += driving; t.food = Math.max(0, t.food - hours * (driving ? 6 : 3)); }

/** Whether the law, and the tank, will let him take `road`: null, or why not. */
export function stops(t, road) {
  const h = road.miles / MPH;
  if (t.driven + h > SHIFT + 1e-6) return 'hours';
  return null;
}
/** Takes `road` to the other end. What happened on it that costs him: ['empty', 'hungry']. */
export function takeRoad(t, road) {
  const h = road.miles / MPH, out = [];
  pass(t, h, h);
  t.fuel -= road.miles / MPG; t.miles += road.miles; t.legs += 1;
  t.city = road.a === t.city ? road.b : road.a;
  if (t.fuel <= 0) { t.fuel = 30; spend(t, 340); pass(t, 3); out.push('empty'); }
  if (t.food <= 0) { t.food = 25; spend(t, 14); t.safety = Math.max(0, t.safety - 5); out.push('hungry'); }
  return out;
}
/** Pays `n`; what he has not got, the dentists lend him, at a dentist's rate. */
export function spend(t, n) {
  t.cash -= n;
  if (t.cash < 0) { const short = Math.ceil(-t.cash / 100) * 100; t.debt += Math.round(short * 1.2); t.cash += short; return short; }
  return 0;
}
export const fill = (t) => { const gallons = Math.max(0, TANK - t.fuel), cost = Math.round(gallons * DIESEL); return { gallons: Math.round(gallons), cost }; };
export function sleep(t) { pass(t, REST); t.driven = 0; t.nights += 1; }

/** Loads what is here, if it is on the list: its id, or null. */
export function load(t) {
  const id = t.want.find((c) => !t.got.includes(c) && CARGO[c].city === t.city);
  if (!id) return null;
  t.got.push(id); t.cash += t.pay; pass(t, 1.5);
  return id;
}
export const ready = (t) => t.want.every((c) => t.got.includes(c));

/** What the week came to, a line at a time: [what for, how much]. */
export function settle(t) {
  const late = Math.max(0, t.clock - t.due), clean = t.safety >= 80;
  const lines = [['Line haul, on delivery', 900], late ? [`Late, ${Math.ceil(late)} h`, -Math.min(700, Math.ceil(late) * 25)] : ['On time', 150]];
  if (clean) lines.push(['Safety bonus', 100]);
  lines.push(['Dispatch fee (Patience, 12%)', -126], ['Truck lease, to the dentists', -410], ['Insurance', -175], ['Maintenance escrow (you will not see it again)', -98]);
  if (t.waited) lines.push([`Detention, ${t.waited} h (invoice under review)`, 0]);
  if (t.debt) lines.push(['Advance from Dr. Molar, with interest', -t.debt]);
  lines.push(['Horn usage', -Math.min(60, t.honks)], ['Commemorative pen', -9]);
  const net = lines.reduce((n, l) => n + l[1], t.cash);
  return { lines, net, hourly: net / Math.max(1, t.clock), late };
}
/** What he is, going by how it went. */
export function rankOf(t) {
  const { net, late } = settle(t), right = t.want.length ? 1 - Math.min(1, t.guessed / t.want.length) : 0;
  const score = (late ? 0 : 1) + (t.safety >= 80 ? 1 : 0) + (net > 0 ? 1 : 0) + (right >= 0.6 ? 1 : 0) + (t.log.length >= 24 ? 1 : 0);
  return ['A Hazard, Professionally', 'Steering Wheel Holder', 'Trucker (Provisional)', 'Trucker', 'Million Miler (at heart)', 'Road Captain of All California'][score];
}
/** The ways on from here, as he would say them. */
export const signpost = (city) => exits(city).map((e) => `${e.way} on ${e.road.name} to ${CITIES[e.to].name} (${e.road.miles} mi)`);
