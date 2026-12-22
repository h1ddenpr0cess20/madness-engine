import { placed, roundedRect } from './shape.js';

/** Small metal parts the instruments share. */
const UP = [0, 0, 1];

/** An oval-headed cross-point screw of head radius `r` at `at`, its head facing `dir`: the head to `metal`, its recess to `dark`. */
export function screw(metal, dark, at, dir = UP, r = 3, turn = 0.4) {
  const to = placed(at, dir, [Math.cos(turn), Math.sin(turn), 0.01]);
  metal.lathe([[[r, -0.2], [r, 0.15], [r * 0.93, 0.4], [r * 0.75, 0.66], [r * 0.5, 0.82], [0, 0.88]]], { to, around: 18 });
  for (const a of [[r * 1.05, r * 0.2], [r * 0.2, r * 1.05]]) dark.plate(roundedRect(a[0], a[1], r * 0.08, 1), [[[0, 0.8], [0, 0.9]]], { to });
}

/** A strap button at `at`, standing out along `dir`. */
export function strapButton(metal, dark, at, dir) {
  const to = placed(at, dir);
  metal.lathe([[[6.6, -1], [6.4, 0.5], [4.6, 2.2], [3.7, 5], [3.9, 7.4], [6, 9.4], [7.1, 10.4], [7.1, 11.1], [6.3, 12], [3.4, 12.8], [0, 12.9]]], { to, around: 32 });
  screw(metal, dark, to([0, 0, 12.6]), dir, 2.6);
}
