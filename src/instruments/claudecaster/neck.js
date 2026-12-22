import {
  BOARD_THICKNESS, BOARD_TOP, boardZ, fretAt, FRETS, headBass, HEADSTOCK_FACE, HEADSTOCK_LENGTH, HEADSTOCK_THICKNESS, headTreble, HEEL, INCH, neckHalf, SCALE,
} from './layout.js';
import { circle, lerp, placed, smooth, Solid, steps } from '../shape.js';

const UNDER = BOARD_TOP - BOARD_THICKNESS;
/** How far past the nut the board runs before the headstock drops away from it. */
const LEDGE = 4.6;

/** The neck's section at `y`: its edges, the height of its top and back, and how square its back is (2 a half round, 14 a slab). */
function section(y) {
  const v = y - SCALE;
  const [left, right] = v > 0 ? [headBass(v), headTreble(v)] : [-neckHalf(y), neckHalf(y)];
  const top = v <= LEDGE ? UNDER : lerp(UNDER, HEADSTOCK_FACE, smooth(LEDGE - 5, 25, v) * smooth(LEDGE - 0.1, LEDGE + 3, v));
  // 21 mm deep at the first fret, 23.6 at the twelfth, and a square one inch heel.
  const shaft = BOARD_TOP - lerp(23.8, 20.8, (y - fretAt(12)) / (SCALE - fretAt(12)));
  const heel = smooth(292, 262, y), head = smooth(-6, 30, v);
  const back = lerp(lerp(shaft, BOARD_TOP - INCH, heel), HEADSTOCK_FACE - HEADSTOCK_THICKNESS, head);
  return { left, right, top, back, power: lerp(lerp(2.15, 14, heel), 16, head), round: 1.6 * smooth(6, 26, v) };
}

/** The back of the neck at `y`, `x` from its middle line. */
export function neckBack(y, x = 0) {
  const s = section(y), half = (s.right - s.left) / 2, u = Math.min(1, Math.abs(x) / half);
  return s.top - (s.top - s.back) * (1 - u ** s.power) ** (1 / s.power);
}

const wood = ([x, y, z]) => [(x - 0.8 * z) / 400 + 0.31, y / 400];

export function buildNeck() {
  const neck = new Solid(), board = new Solid(), dots = new Solid(), sideDots = new Solid(), frets = new Solid(), nut = new Solid(), stripe = new Solid();
  const end = SCALE + HEADSTOCK_LENGTH;
  const ys = [
    ...steps(HEEL, 296, 28), ...steps(302, SCALE - 8, 40), ...steps(SCALE - 6, SCALE + 50, 56), ...steps(SCALE + 53, end - 22, 32),
    ...steps(0, 1, 26).slice(1).map((t) => end - 22 * (1 - Math.sin((t * Math.PI) / 2))),
  ];
  const rows = ys.map((y) => {
    const { left, right, top, back, power, round } = section(y);
    const mid = (left + right) / 2, half = Math.max(0.001, (right - left) / 2), r = Math.min(round, half * 0.5), out = [];
    for (const a of steps(0, Math.PI, 36)) {
      const c = Math.cos(a), s = Math.sin(a);
      out.push([mid + half * Math.sign(c) * Math.abs(c) ** (2 / power), y, top - r - (top - r - back) * s ** (2 / power)]);
    }
    // Over the bass edge, across the top, and down over the treble one.
    for (const a of steps(0, Math.PI / 2, 5)) out.push([left + r * (1 - Math.cos(a)), y, top - r * (1 - Math.sin(a))]);
    for (const t of steps(0, 1, 8).slice(1, -1)) out.push([lerp(left + r, right - r, t), y, top]);
    for (const a of steps(Math.PI / 2, 0, 5)) out.push([right - r * (1 - Math.cos(a)), y, top - r * (1 - Math.sin(a))]);
    return out;
  });
  // (The shaft and the headstock are each faced from inside themselves.)
  neck.grid(rows, { closed: true, core: [0, 420, 18], uv: wood });
  neck.mesh(rows[0], rows[0].slice(2).map((_, i) => [0, i + 1, i + 2]), { core: [0, HEEL + 9, 18], uv: wood });

  // The fingerboard: a slab with a rounded top, its corners broken by a rolled edge.
  const along = steps(HEEL, SCALE + LEDGE, 40), across = steps(-1, 1, 20);
  const edge = (y) => (y > SCALE ? (neckHalf(SCALE) + headTreble(y - SCALE) - 0) / 2 : neckHalf(y));
  const face = along.map((y) => across.map((t) => { const x = t * (edge(y) - 0.35); return [x, y, boardZ(x)]; }));
  const core = [0, 420, BOARD_TOP - 3];
  const grain = ([x, y, z]) => [(x + z) / 400 + 0.13, y / 400 + 0.2];
  board.grid(face, { core, uv: grain });
  for (const m of [-1, 1]) {
    board.grid(along.map((y) => {
      const e = edge(y), z = boardZ(e - 0.35);
      return [[m * e, y, UNDER - 0.05], [m * e, y, z - 0.5], [m * (e - 0.1), y, z - 0.15], [m * (e - 0.35), y, z]];
    }), { core, uv: grain });
  }
  for (const y of [HEEL, SCALE + LEDGE]) board.grid([across.map((t) => [t * edge(y), y, UNDER - 0.05]), across.map((t) => { const x = t * (edge(y) - 0.35); return [x, y, boardZ(x)]; })], { core, uv: grain });

  // The frets: a rounded crown two millimeters wide, bent to the board, its ends beveled off.
  for (let n = 1; n <= FRETS; n++) {
    const y = fretAt(n), half = neckHalf(y) - 0.25;
    frets.grid(steps(-1, 1, 18).map((t) => {
      const x = t * half, k = Math.min(1, (half - Math.abs(x)) / 1.3) * 0.92 + 0.08;
      return steps(0, Math.PI, 8).map((a) => [x, y + 1.05 * Math.cos(a), boardZ(x) - 0.06 + (1.06 * k + 0.06) * Math.sin(a)]);
    }), { core: [0, y, BOARD_TOP - 3] });
  }

  // The inlays: ¼ inch dots at the odd frets, a pair at the twelfth, and small ones down the bass edge for the player.
  const dot = (x, y, r) => {
    const rim = circle(r, 28).map(([a, b]) => [x + a, y + b, boardZ(x + a) + 0.03]);
    dots.mesh([...rim, [x, y, boardZ(x) + 0.03]], rim.map((_, i) => [i, (i + 1) % rim.length, rim.length]), { core: [x, y, 0] });
  };
  for (const n of [3, 5, 7, 9, 12, 15, 17, 19, 21]) {
    const y = (fretAt(n) + fretAt(n - 1)) / 2;
    for (const x of n === 12 ? [-10.5, 10.5] : [0]) dot(x, y, 3.17);
    for (const s of n === 12 ? [-3, 3] : [0]) {
      sideDots.plate(circle(1.1, 16), [[[0, 0], [0, 0.04]]], { to: placed([-neckHalf(y + s) - 0.01, y + s, BOARD_TOP - 3.6], [-1, 0, 0], [0, 1, 0]) });
    }
  }

  // The nut, standing over the board to the depth of its slots.
  const w = neckHalf(SCALE) - 0.15, top = (x) => boardZ(x) + 1.7;
  const xs = steps(-w, w, 24), mid = [0, SCALE + 1.7, BOARD_TOP - 1];
  nut.grid([[0, -4], [0, 0]].map(([y, z]) => xs.map((x) => [x, SCALE + y, top(x) + z])), { core: mid });
  nut.grid([[0, 0], [0.5, 0.05], [2.4, -0.5], [3.4, -1.3]].map(([y, z]) => xs.map((x) => [x, SCALE + y, top(x) + z])), { core: mid });
  nut.grid([[3.4, -1.3], [3.4, -4]].map(([y, z]) => xs.map((x) => [x, SCALE + y, top(x) + z])), { core: mid });
  for (const x of [-w, w]) nut.grid([[0, 0], [2.4, -0.5], [3.4, -1.3]].map(([y, z]) => [[x, SCALE + y, top(x) + z], [x, SCALE + y, top(x) - 4]]), { core: mid });

  // The walnut stripe down the back of a one-piece neck, where the truss rod went in: round at each end.
  const from = 268, to = SCALE + 16, r = 3.2;
  stripe.grid([...steps(0, 1, 8).map((t) => from + r * 2 * t ** 2), ...steps(from + 12, to - 24, 40), ...steps(0, 1, 14).map((t) => to - 22 * (1 - t))].map((y) => {
    const k = Math.min(1, Math.sqrt(Math.max(0, (y - from) / r)), Math.sqrt(Math.max(0, (to - y) / 20)));
    return steps(-1, 1, 6).map((t) => { const x = t * r * k; return [x, y, neckBack(y, x) - 0.05]; });
  }), { core: [0, 440, 30], uv: grain });
  return { neck, board, dots, sideDots, frets, nut, stripe };
}
