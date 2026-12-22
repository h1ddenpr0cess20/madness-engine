import { BRIDGE_SLANT, GUARD_TOP, PICKUP_AT, stringX, stringZ } from './layout.js';
import { screw } from '../fittings.js';
import { placed, roundedRect, Solid, steps } from '../shape.js';

/**
 * The pickups that fit the Claudecaster's scratchplate, by kind, each at its real size (`length` across the strings, `width`
 * along them, millimeters). `plastic` ones take a cover color; `metal` ones the hardware's finish.
 */
export const PICKUPS = Object.freeze({
  'single coil': { length: 70, width: 18.4, about: 'six staggered magnets under a plastic cover' },
  'hot rails': { length: 70, width: 18.4, about: 'two steel blades in a single coil’s space' },
  lipstick: { length: 70, width: 16, about: 'a coil in a chromed tube' },
  humbucker: { length: 69, width: 37, about: 'two open coils, one of slugs and one of screws' },
  'covered humbucker': { length: 70, width: 38.4, about: 'two coils under a metal cover' },
  p90: { length: 85.5, width: 44.5, about: 'one wide coil under a soapbar cover' },
  none: { length: 0, width: 0, about: 'an uncut scratchplate' },
});
export const PICKUP_SLOTS = Object.freeze(['neck', 'middle', 'bridge']);

/** Where the pickup of `kind` in `slot` sits: up from the saddles, and its slant. */
export function pickupPlace(slot, kind) {
  const wide = PICKUPS[kind].width > 30;
  // A wide one by the bridge is set square and moved up to clear it; one by the neck moved down to clear the fingerboard.
  const y = !wide ? PICKUP_AT[slot] : slot === 'bridge' ? PICKUP_AT.bridge + (kind === 'p90' ? 3.5 : 2.5) : slot === 'neck' ? PICKUP_AT.neck - (kind === 'p90' ? 2.6 : 0) : PICKUP_AT.middle;
  return { y, angle: slot === 'bridge' && !wide ? BRIDGE_SLANT : 0 };
}

/** How far the pole under each string stands out of its cover: the old stagger, tallest under the G. */
const STAGGER = [1.1, 1.3, 1.9, 2.1, 0.7, 1.0];

/**
 * The pickup of `kind` in `slot`, as solids by what they are made of: { cover (plastic), bobbin, poles (magnet and steel),
 * metal, dark }. Empty ones are for the caller to leave out.
 */
export function buildPickup(slot, kind) {
  const parts = { cover: new Solid(), bobbin: new Solid(), poles: new Solid(), metal: new Solid(), dark: new Solid() };
  if (kind === 'none') return parts;
  const { length, width } = PICKUPS[kind], { y, angle } = pickupPlace(slot, kind);
  const c = Math.cos(angle), s = Math.sin(angle), base = GUARD_TOP;
  // It is raised to stand so far under the strings, higher by the bridge, where they move least.
  const strings = (stringZ(2, y) + stringZ(3, y)) / 2, top = strings - (slot === 'bridge' ? 3.6 : slot === 'middle' ? 4 : 4.6);
  const to = ([a, b, z]) => [a * c - b * s, y + a * s + b * c, z];
  const at = (a, b, z) => placed(to([a, b, z]), [0, 0, 1], [c, s, 0]);
  // (Across the pickup to the place under string `i`, `off` along the strings from its middle.)
  const under = (i, off = 0) => stringX(i, y + off) / c;
  // A cover with its top edge rounded over by `round`.
  const cover = (solid, l, w, corner, h, round) => solid.plate(roundedRect(l, w, corner, 10), [
    [[0, base - 1], [0, h - round]],
    steps(0, Math.PI / 2, 5).map((t) => [round * (1 - Math.cos(t)), h - round * (1 - Math.sin(t))]),
  ], { to });
  const mounts = (span, r = 2.5) => { for (const m of [-1, 1]) screw(parts.metal, parts.dark, to([m * span / 2, 0, base]), [0, 0, 1], r, m); };
  // The gap round it, where it comes up through the plate.
  parts.dark.plate(roundedRect(length + 1, width + 1, Math.min(9.6, width / 2), 8), [[[0, base], [0, base + 0.04]]], { to });

  if (kind === 'single coil') {
    cover(parts.cover, length, width, 8.8, top - 1.4, 1.3);
    for (let i = 0; i < 6; i++) parts.poles.lathe([[[2.4, -4], [2.4, STAGGER[i] - 0.25], [2.1, STAGGER[i]]], [[2.1, STAGGER[i]], [0, STAGGER[i]]]], { to: at(under(i), 0, top - 1.4), around: 24 });
    mounts(76.5);
  } else if (kind === 'hot rails') {
    cover(parts.bobbin, length, width, 5, top - 1, 0.8);
    for (const m of [-1, 1]) parts.metal.plate(roundedRect(58, 2.4, 0.9), [[[0, top - 2], [0, top], [0.4, top + 0.35]]], { to: ([a, b, z]) => to([a, b + m * 4.4, z]) });
    mounts(76.5);
  } else if (kind === 'lipstick') {
    // A round tube, its ends rounded over, half sunk in the plate.
    const r = width / 2, half = length / 2, round = steps(0, Math.PI / 2, 6).map((t) => [r - 3 + 3 * Math.sin(t), 3 * (1 - Math.cos(t))]);
    parts.metal.lathe([[[0, 0], ...round, ...round.slice().reverse().map(([q, z]) => [q, 2 * half - z]), [0, 2 * half]]], { to: placed(to([-half, 0, top - r]), [c, s, 0]), around: 36 });
    mounts(76.5);
  } else if (kind === 'humbucker') {
    for (const m of [-1, 1]) {
      parts[m < 0 ? 'bobbin' : 'cover'].plate(roundedRect(length, 17.6, 1.6), [[[0, base - 1], [0, top - 1.2]], [[0, top - 1.2], [0.25, top - 0.8], [0.7, top - 0.6]]], { to: ([a, b, z]) => to([a, b + m * 9.4, z]) });
      for (let i = 0; i < 6; i++) {
        const x = under(i, m * 9.4);
        if (m > 0) parts.poles.lathe([[[2.4, -2], [2.4, 0.2], [2.2, 0.45]], [[2.2, 0.45], [0, 0.45]]], { to: at(x, m * 9.4, top - 0.6), around: 20 });
        else {
          parts.poles.lathe([[[2.7, 0], [2.6, 0.7], [1.9, 1.25], [0, 1.45]]], { to: at(x, m * 9.4, top - 0.6), around: 20 });
          parts.dark.plate(roundedRect(5.1, 0.8, 0.1, 1), [[[0, 0.9], [0, 1.46]]], { to: at(x, m * 9.4, top - 0.6) });
        }
      }
    }
    mounts(78.5);
  } else if (kind === 'covered humbucker') {
    cover(parts.metal, length, width, 3.4, top - 0.7, 1.5);
    for (let i = 0; i < 6; i++) {
      const x = under(i, -9.4);
      parts.poles.lathe([[[2.7, 0], [2.6, 0.6], [1.9, 1.05], [0, 1.2]]], { to: at(x, -9.4, top - 0.7), around: 20 });
      parts.dark.plate(roundedRect(5.1, 0.8, 0.1, 1), [[[0, 0.7], [0, 1.21]]], { to: at(x, -9.4, top - 0.7) });
    }
    mounts(78.5);
  } else if (kind === 'p90') {
    cover(parts.cover, length, width, 5, top - 0.8, 2.6);
    for (let i = 0; i < 6; i++) {
      const x = under(i);
      parts.poles.lathe([[[2.6, 0], [2.5, 0.6], [1.8, 1], [0, 1.15]]], { to: at(x, 0, top - 0.8), around: 20 });
      parts.dark.plate(roundedRect(4.9, 0.8, 0.1, 1), [[[0, 0.7], [0, 1.16]]], { to: at(x, 0, top - 0.8) });
    }
    // (Its screws go through the cover, between the poles.)
    for (const m of [-1, 1]) screw(parts.metal, parts.dark, to([m * 16.8, 0, top - 0.85]), [0, 0, 1], 2.2, m);
  }
  return parts;
}
