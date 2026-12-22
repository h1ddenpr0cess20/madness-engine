import { screw } from '../fittings.js';
import { placed, roundedRect, Solid, steps } from '../shape.js';
import { PICKUP_AT, STRINGS, stringX, stringZ, TOP } from './layout.js';

/** The pickups that fit it, by kind, each at its real size (`length` across the strings, `width` along them, millimeters). */
export const BASS_PICKUPS = Object.freeze({
  soapbar: { length: 89, width: 38.4, about: 'two coils sealed in a plain black cover' },
  'music humbucker': { length: 96, width: 47, about: 'two coils of big round magnets, eight in all' },
  'jazz single': { length: 92, width: 18.6, about: 'one narrow coil, two magnets to a string' },
  'split coil': { length: 104, width: 56, about: 'two half-length coils set in a step, a pair of strings to each' },
  none: { length: 0, width: 0, about: 'an uncut body' },
});
export const BASS_SLOTS = Object.freeze(['neck', 'bridge']);

/** The pickup of `kind` in `slot`, as solids by what they are made of: { cover, poles, metal, dark }. */
export function buildBassPickup(slot, kind) {
  const parts = { cover: new Solid(), poles: new Solid(), metal: new Solid(), dark: new Solid() };
  if (kind === 'none') return parts;
  const { length, width } = BASS_PICKUPS[kind], y = PICKUP_AT[slot], base = TOP;
  const lowest = Math.min(...STRINGS.map((s, i) => stringZ(i, y) - (s.gauge * 25.4) / 2)), top = lowest - (slot === 'bridge' ? 3 : 4);
  const block = (x, dy, l, w, corner, round = 1.6) => {
    parts.dark.plate(roundedRect(l + 1.6, w + 1.6, corner + 0.8, 8), [[[0, base - 0.1], [0, base + 0.05]]], { to: ([a, b, z]) => [a + x, y + dy + b, z] });
    parts.cover.plate(roundedRect(l, w, corner, 8), [[[0, base - 1], [0, top - round]], steps(0, Math.PI / 2, 5).map((t) => [round * (1 - Math.cos(t)), top - round * (1 - Math.sin(t))])], { to: ([a, b, z]) => [a + x, y + dy + b, z] });
  };
  const pole = (x, dy, r) => parts.poles.lathe([[[r, -1], [r, 0.5], [r - 0.35, 0.85]], [[r - 0.35, 0.85], [0, 0.85]]], { to: placed([x, y + dy, top]), around: 24 });
  const at = (x, dy, r = 2.6) => screw(parts.metal, parts.dark, [x, y + dy, top - 0.05], [0, 0, 1], r, x + dy);
  if (kind === 'soapbar') {
    block(0, 0, length, width, 4.6, 2);
    for (const m of [-1, 1]) at(0, m * (width / 2 - 5.2), 2.4);
  } else if (kind === 'music humbucker') {
    block(0, 0, length, width, 9, 1.4);
    for (let i = 0; i < 4; i++) for (const m of [-1, 1]) pole(stringX(i, y + m * 10), m * 10, 4.8);
    for (const m of [-1, 1]) at(m * (length / 2 - 5), 0);
  } else if (kind === 'jazz single') {
    block(0, 0, length, width, 4, 1.2);
    for (let i = 0; i < 4; i++) for (const m of [-1, 1]) pole(stringX(i, y) + m * 4.6, 0, 2.4);
    for (const m of [-1, 1]) { at(m * (length / 2 - 4.4), -4.8, 2.2); at(m * (length / 2 - 4.4), 4.8, 2.2); }
  } else {
    // (The half under the bass strings nearer the neck.)
    for (const [m, pair] of [[-1, [0, 1]], [1, [2, 3]]]) {
      block(m * 25.6, -m * 13.6, 52, 27.4, 3.4, 1.4);
      for (const i of pair) for (const k of [-1, 1]) pole(stringX(i, y - m * 13.6) + k * 4.8, -m * 13.6, 2.4);
      for (const k of [-1, 1]) at(m * 25.6 + k * 22, -m * 13.6, 2.4);
    }
  }
  return parts;
}
