import { circle, clamp, lerp, placed, smooth, Solid, steps } from '../shape.js';
import {
  BOARD_THICKNESS, BOARD_TOP, boardZ, FACE_AT, fretAt, FRETS, headBass, HEADSTOCK_LENGTH, HEADSTOCK_THICKNESS, headTreble, HEEL, neckHalf, onHead, SCALE,
} from './layout.js';

const UNDER = BOARD_TOP - BOARD_THICKNESS;
/** How far past the nut the board runs, before the headstock's face. */
const LEDGE = 5.5;
/** Its five plies across: the edges of the two thin stripes. */
const PLIES = [-Infinity, -10.6, -7, 7, 10.6, Infinity];

/** The section `y` up the neck: its edges, its back under the board, and how square that is (2 a half round, 14 a slab). */
function section(y) {
  // 19.5 mm deep at the first fret, 21.5 at the twelfth.
  const shaft = BOARD_TOP - lerp(21.5, 19.5, (y - fretAt(12)) / (fretAt(1) - fretAt(12))), heel = smooth(292, 250, y);
  return { half: neckHalf(y), back: lerp(shaft, BOARD_TOP - 25, heel), power: lerp(2.25, 14, heel) };
}
/** The back of the neck at `y`, `x` from its middle line. */
export function neckBack(y, x = 0) {
  const s = section(y), u = Math.min(1, Math.abs(x) / s.half);
  return UNDER - (UNDER - s.back) * (1 - u ** s.power) ** (1 / s.power);
}

const wood = ([x, y, z]) => [(x - 0.8 * z) / 400 + 0.31, y / 400];
const grain = ([x, y, z]) => [(x + z) / 400 + 0.13, y / 400 + 0.2];

/** Rows of the neck's back, or the headstock's face, between plies `a` and `b` across. */
function strip(rows, a, b, n) {
  return rows.map(({ left, right, at }) => {
    const mid = (left + right) / 2, half = Math.max(0.01, (right - left) / 2), u0 = clamp((a - mid) / half, -1, 1), u1 = clamp((b - mid) / half, -1, 1);
    return steps(0, 1, n).map((t) => at(u0, u1, t, mid, half));
  });
}

export function buildNeck() {
  const main = new Solid(), stripe = new Solid(), board = new Solid(), dots = new Solid(), sideDots = new Solid(), frets = new Solid(), nut = new Solid();
  const V = HEADSTOCK_LENGTH;
  const back = [
    ...[...steps(HEEL, 292, 26), ...steps(300, SCALE - 34, 44), ...steps(SCALE - 32, SCALE - 2, 14)].map((y) => {
      const { half, back: low, power } = section(y);
      return { left: -half, right: half, y, power, place: (x, s) => [x, y, UNDER - (UNDER - low) * s] };
    }),
    // On into the back of the headstock, raked away from the strings and flattening out past the volute.
    ...[...steps(4, 44, 24), ...steps(47, V - 30, 24), ...steps(0, 1, 60).slice(1).map((t) => V - 30 * (1 - Math.sin((t * Math.PI) / 2)))].map((v) => {
      const flat = smooth(0, 34, v), thick = lerp(15.4, HEADSTOCK_THICKNESS, flat);
      return { left: headBass(v), right: headTreble(v), v, power: lerp(2.25, 16, flat), place: (x, s) => onHead([x, v, -thick * s]) };
    }),
  ].map((r) => ({
    ...r, at: (u0, u1, t, mid, half) => {
      // (Even in angle round the back, so that its sides are as smooth as its middle.)
      const angle = (u) => Math.acos(Math.sign(u) * Math.abs(u) ** (r.power / 2)), a = lerp(angle(u0), angle(u1), t), c = Math.cos(a);
      return r.place(mid + half * Math.sign(c) * Math.abs(c) ** (2 / r.power), Math.max(0, Math.sin(a)) ** (2 / r.power));
    },
  }));
  const face = [...steps(LEDGE - 1, 40, 22), ...steps(43, V - 30, 22), ...steps(0, 1, 60).slice(1).map((t) => V - 30 * (1 - Math.sin((t * Math.PI) / 2)))]
    .map((v) => ({ left: headBass(v), right: headTreble(v), at: (u0, u1, t, mid, half) => onHead([mid + half * lerp(u0, u1, t), v, 0]) }));
  for (let i = 0; i < 5; i++) {
    const solid = i % 2 ? stripe : main, outer = i === 0 || i === 4;
    solid.grid(strip(back, PLIES[i], PLIES[i + 1], outer ? 16 : i === 2 ? 14 : 4), { core: [0, 560, 23], uv: wood });
    solid.grid(strip(face, PLIES[i], PLIES[i + 1], outer ? 8 : i === 2 ? 6 : 3), { core: [0, SCALE + 60, -40], uv: wood });
  }
  const end = back[0];
  main.mesh(steps(0, 1, 40).map((t) => end.at(-1, 1, t, 0, end.right)), steps(1, 39, 38).map((i) => [0, i, i + 1]), { core: [0, HEEL + 9, 18], uv: wood });

  // The fingerboard, its edges rolled.
  const along = steps(HEEL, SCALE + LEDGE, 46), across = steps(-1, 1, 20), core = [0, 500, BOARD_TOP - 3];
  board.grid(along.map((y) => across.map((t) => { const x = t * (neckHalf(y) - 0.5); return [x, y, boardZ(x)]; })), { core, uv: grain });
  for (const m of [-1, 1]) {
    board.grid(along.map((y) => {
      const e = neckHalf(y), z = boardZ(e - 0.5);
      return [[m * e, y, UNDER - 0.05], [m * e, y, z - 0.6], [m * (e - 0.14), y, z - 0.2], [m * (e - 0.5), y, z]];
    }), { core, uv: grain });
  }
  for (const y of [HEEL, SCALE + LEDGE]) board.grid([across.map((t) => [t * neckHalf(y), y, UNDER - 0.05]), across.map((t) => { const x = t * (neckHalf(y) - 0.5); return [x, y, boardZ(x)]; })], { core, uv: grain });

  // Medium frets, bent to the board, their ends beveled off.
  for (let n = 1; n <= FRETS; n++) {
    const y = fretAt(n), half = neckHalf(y) - 0.3;
    frets.grid(steps(-1, 1, 16).map((t) => {
      const x = t * half, k = Math.min(1, (half - Math.abs(x)) / 1.4) * 0.92 + 0.08;
      return steps(0, Math.PI, 8).map((a) => [x, y + 1.2 * Math.cos(a), boardZ(x) - 0.06 + (1.1 * k + 0.06) * Math.sin(a)]);
    }), { core: [0, y, BOARD_TOP - 3] });
  }

  // The inlays: abalone ovals, a pair at each octave, and dots down the bass edge for the player.
  const oval = (x, y, rx, ry) => {
    const rim = circle(1, 32).map(([a, b]) => [x + a * rx, y + b * ry, boardZ(x + a * rx) + 0.03]);
    dots.mesh([...rim, [x, y, boardZ(x) + 0.03]], rim.map((_, i) => [i, (i + 1) % rim.length, rim.length]), { core: [x, y, 0] });
  };
  for (const n of [3, 5, 7, 9, 12, 15, 17, 19, 21, 24]) {
    const y = (fretAt(n) + fretAt(n - 1)) / 2, twin = n % 12 === 0, size = lerp(1, 0.72, clamp((n - 12) / 12));
    for (const x of twin ? [-11, 11] : [0]) oval(x, y, 3.1 * size, 4.6 * size);
    for (const s of twin ? [-2.6, 2.6] : [0]) sideDots.plate(circle(1.1, 16), [[[0, 0], [0, 0.04]]], { to: placed([-neckHalf(y + s) - 0.01, y + s, BOARD_TOP - 3.8], [-1, 0, 0], [0, 1, 0]) });
  }

  // The nut.
  const w = neckHalf(SCALE) - 0.15, top = (x) => boardZ(x) + 2, xs = steps(-w, w, 24), mid = [0, SCALE + 2, BOARD_TOP - 1];
  const rib = (list) => nut.grid(list.map(([y, z]) => xs.map((x) => [x, SCALE + y, top(x) + z])), { core: mid });
  rib([[0, -4], [0, 0]]); rib([[0, 0], [0.6, 0.05], [2.8, -0.5], [4.2, -1.4]]); rib([[4.2, -1.4], [4.2, -5]]);
  for (const x of [-w, w]) nut.grid([[0, 0], [2.8, -0.5], [4.2, -1.4]].map(([y, z]) => [[x, SCALE + y, top(x) + z], [x, SCALE + y, top(x) - 5]]), { core: mid });

  // The truss rod's cover, a little shield behind the nut.
  const cover = new Solid();
  cover.plate([[-7.5, FACE_AT], [7.5, FACE_AT], [7, 26], [4.6, 34], [0, 37], [-4.6, 34], [-7, 26]], [[[0, 0], [0, 1.4]], [[0, 1.4], [0.7, 2]]], { to: onHead });
  return { neck: main, stripe, board, dots, sideDots, frets, nut, cover };
}
