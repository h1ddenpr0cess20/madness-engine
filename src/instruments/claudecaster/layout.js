import { clamp, counterclockwise, lerp, smooth, spline, steps } from '../shape.js';

/**
 * Where everything on the Claudecaster is, in millimeters, after an early sixties Stratocaster (its published sizes,
 * and the outlines scaled to them from square-on photographs): 25½ inch scale, 21 frets
 * on a 7¼ inch radius, a 1⅝ inch nut, a contoured body 1¾ inches thick. Seen from the front with the neck up: y runs up
 * the strings from the saddles, x to the treble side, z out of the front from the middle of the body's thickness.
 */
export const INCH = 25.4;
export const SCALE = 25.5 * INCH;
export const FRETS = 21;
export const BODY_THICKNESS = 1.75 * INCH;
export const TOP = BODY_THICKNESS / 2;
export const FRETBOARD_RADIUS = 7.25 * INCH;
export const NUT_WIDTH = 42;
export const HEEL_WIDTH = 56;
/** The end of the neck in its pocket, 7¼ inches up from the saddles. */
export const HEEL = 7.25 * INCH;
/** The fingerboard's top: a one inch neck heel in a ⅝ inch pocket. */
export const BOARD_TOP = TOP + 0.375 * INCH;
export const BOARD_THICKNESS = 4.8;
export const HEADSTOCK_LENGTH = 185;
export const HEADSTOCK_FACE = BOARD_TOP - 7.9;
export const HEADSTOCK_THICKNESS = 14;
export const GUARD_THICKNESS = 2.3;
export const GUARD_TOP = TOP + GUARD_THICKNESS;
/** The strings from the lowest: how thick each is (a .010 set), whether it is wound, and what it sounds open (Hz). */
export const STRINGS = Object.freeze([
  { note: 'E2', gauge: 0.046, wound: true, hz: 82.41 }, { note: 'A2', gauge: 0.036, wound: true, hz: 110 },
  { note: 'D3', gauge: 0.026, wound: true, hz: 146.83 }, { note: 'G3', gauge: 0.017, wound: false, hz: 196 },
  { note: 'B3', gauge: 0.013, wound: false, hz: 246.94 }, { note: 'E4', gauge: 0.010, wound: false, hz: 329.63 },
]);
const NUT_SPREAD = 35.5, BRIDGE_SPREAD = 56.4;

/** How far up from the saddles fret `n` is (0 is the nut). */
export const fretAt = (n) => SCALE * 2 ** (-n / 12);
/** Half the neck's width at `y`. */
export const neckHalf = (y) => lerp(HEEL_WIDTH, NUT_WIDTH, clamp((y - HEEL) / (SCALE - HEEL))) / 2;
/** The fingerboard's rounded top at `x`. */
export const boardZ = (x) => BOARD_TOP - FRETBOARD_RADIUS + Math.sqrt(FRETBOARD_RADIUS ** 2 - x * x);
/** String `i` (0 the low E) at `y`: how far across, and how high its middle. */
export const stringX = (i, y) => (i / 5 - 0.5) * lerp(BRIDGE_SPREAD, NUT_SPREAD, y / SCALE);
export function stringZ(i, y) {
  // In the nut's slot half a millimeter over the frets; 1.8 mm over the twelfth, a touch more under the bass strings.
  const nut = boardZ(stringX(i, SCALE)) + 1.55, twelfth = boardZ(stringX(i, SCALE / 2)) + 1.05 + 1.95 - 0.08 * i;
  return lerp(2 * twelfth - nut, nut, y / SCALE);
}

// The body, traced from the front: down the bass side from the neck, round the bottom, up the treble side into its deeper
// cutaway, and behind the neck back to where it began.
const BODY = [
  [-28.6, 256], [-33.5, 245.5], [-41, 238], [-49.5, 234.7], [-59, 234.6], [-70, 237.6], [-79.6, 243.4], [-87, 251.6], [-92.5, 262], [-96, 274], [-98.4, 287], [-100.8, 299], [-105, 306.6], [-112, 308.6],
  [-120.8, 304], [-129, 294.4], [-135, 281.7], [-138.4, 267.6], [-139.6, 251], [-138.6, 233.4], [-135.8, 216], [-131.4, 197.4], [-126, 178.8], [-120.3, 159.8], [-116.6, 143], [-115.2, 127.2], [-116.3, 111.5],
  [-120, 95.4], [-126, 78.5], [-133.4, 60.9], [-141, 43.1], [-147.6, 25.4], [-153, 7.6], [-157.2, -9.9], [-160, -28], [-160.8, -44.9], [-159.6, -61.1], [-156, -77.3], [-150.4, -91.2], [-142.6, -103.9], [-132.4, -115.2],
  [-120, -125.2], [-106, -133.4], [-90.8, -139.7], [-73.6, -144.8], [-55.9, -148.3], [-36.6, -151], [-17.9, -152.3], [0, -152.6], [20, -152.3], [41, -151], [60, -149], [77.3, -146], [93.1, -141.7], [108.9, -135.4],
  [122, -127.7], [134.2, -117.5], [143.9, -106], [151, -93.6], [156, -79.7], [158.9, -64], [159.2, -47], [157.3, -29.3], [153.6, -11.7], [148.3, 5.1], [141.7, 22.6], [134.1, 40.1], [126.3, 57.2], [119, 75],
  [114.1, 90.6], [112, 104.7], [112.9, 118.7], [117.3, 134.5], [123.8, 152.4], [129.8, 169.9], [134.2, 186.7], [135.9, 202.2], [135.3, 218], [132.3, 231], [127.2, 240.4], [121.2, 246], [115.4, 247.6], [109.9, 245.8], [105.4, 241],
  [102, 233], [98.2, 221], [93.1, 209.2], [86, 200], [76.8, 194.2], [65.5, 190.8], [53.6, 190.6], [43, 193.6], [34.6, 199.2], [29, 208],
];
const BEHIND = [[27.6, 218], [27.2, 230], [26, 243], [21, 252], [12, 256.5], [0, 257.6], [-12, 257.6], [-22, 257.2]];
export const BODY_OUTLINE = Object.freeze(counterclockwise([...spline(BODY, 5), ...spline(BEHIND, 4)]));
export const BODY_BOTTOM = -152.6;

/** How deep the forearm contour is cut into the front at (x, y): a long bevel across the bass corner of the lower bout. */
export function forearm(x, y) {
  const s = (x + 95) * -0.725 + (y + 78) * -0.689;
  // (Its inner edge is a soft roll, not a line.)
  const rolled = s <= -12 ? 0 : s >= 12 ? s : (s + 12) ** 2 / 48;
  return Math.min(18, rolled * 0.34);
}
/** How deep the belly cut is scooped from the back at (x, y): at the waist on the bass side, where the player's ribs go. */
export function belly(x, y) {
  const across = clamp((-x - 34) / 82, 0, 1.25), along = (y - 112 - 0.12 * (-x - 34)) / 92;
  return 20 * across ** 1.6 * smooth(1, 0.12, Math.abs(along));
}

// The scratchplate of eleven screws: its outline as smooth runs between corners. It comes up beside the neck on the bass
// side and leaves the horn bare; on the treble side it runs out into the horn.
const NECK_SLOT = HEEL_WIDTH / 2 + 0.25;
const GUARD = [
  [[-NECK_SLOT, 218.6], [-39.5, 219.6], [-49, 220], [-55, 217.4], [-57.6, 211.6], [-56, 204.6]],
  [[-56, 204.6], [-53, 193], [-52, 174], [-52.4, 152], [-54.2, 130], [-59, 111.5], [-67, 91], [-73, 74], [-76.8, 59], [-77.9, 44], [-76, 29], [-71, 16], [-62.6, 6.8], [-52.6, 0.4], [-42.6, -1.6]],
  [[-42.6, -1.6], [-42.6, 16.6]], [[-42.6, 16.6], [42.6, 16.6]], [[42.6, 16.6], [42.6, -1.6]],
  [[42.6, -1.6], [50, -2.4], [63, -4], [76, -8.4], [91, -17.8], [106, -29], [121, -39.4], [132, -45], [140.4, -44.2], [145.6, -38.4], [146.8, -27.6], [144.2, -12.2], [138, 6.5], [130.3, 25.2], [118.8, 47.6], [108.5, 70],
    [102.6, 88.8], [101.1, 107.5], [103.3, 126], [110, 144.9], [117.3, 163.6], [123.2, 182.3], [125.8, 201], [124.7, 217.8], [121, 230.8], [115.9, 235.3], [111.8, 232.7]],
  [[111.8, 232.7], [108, 219.7], [100.4, 204.7], [89.3, 191.6], [75.3, 183.4], [60.5, 179.7], [45, 180.4], [34, 184.6], [NECK_SLOT, 191]],
  [[NECK_SLOT, 191], [NECK_SLOT, HEEL - 0.4]], [[NECK_SLOT, HEEL - 0.4], [-NECK_SLOT, HEEL - 0.4]], [[-NECK_SLOT, HEEL - 0.4], [-NECK_SLOT, 218.6]],
];
export const GUARD_OUTLINE = Object.freeze(counterclockwise(GUARD.flatMap((run) => (run.length > 2 ? spline(run, 5) : steps(0, 1, 10).map((t) => run[0].map((v, k) => lerp(v, run[1][k], t)))))
  .filter((p, i, all) => { const q = all[(i + 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.01; })));
export const GUARD_SCREWS = Object.freeze([
  [-49, 7.5], [-70.5, 62.4], [-47.6, 121], [-50.6, 212.5], [47.8, 7], [33.6, 180.4], [116.8, 226.6], [109.5, 162.7], [96, 92.4], [124.5, 25], [138, -36.4],
]);

/** Each pickup's middle, up from the saddles (6⅜, 3⅞ and 1⅝ inches), and the slant of the one by the bridge. */
export const PICKUP_AT = Object.freeze({ neck: 6.375 * INCH, middle: 3.875 * INCH, bridge: 1.625 * INCH });
export const BRIDGE_SLANT = -0.17;
export const KNOBS = Object.freeze({ volume: [61, 31], tone: [94, 9.6], tone2: [126, -18] });
export const SWITCH = Object.freeze({ at: [91, 60], angle: 0.77 });
/** The jack's cup: its middle, the way its pointed end lies, and the holes of its screws, `span` apart. */
export const JACK = Object.freeze({ at: [95, -64], angle: -0.67, length: 82, width: 31, span: 70 });

/** The mouth of its bowl about that middle, x toward the point: square across at the blunt end, following the edge down to the pointed one. */
export const JACK_MOUTH = Object.freeze(Array.from({ length: 64 }, (_, j) => {
  const a = (j / 64) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
  return Object.freeze([8.5 + (c < 0 ? 22 : 20.5) * Math.sign(c) * Math.abs(c) ** (c < 0 ? 0.62 : 1), 10.8 * Math.sign(s) * Math.abs(s) ** (c < 0 ? 0.8 : 1.4)]);
}));

// The headstock from the nut (y from there): its two edges, the bass one straight along the tuners, the treble one in the scroll.
const HEAD_BASS = [[-21, 0], [-21.5, 6], [-25.5, 13.5], [-31.4, 20.5], [-34, 27], [-33.8, 33.5], [-30.2, 48], [-18.5, 89], [-5.8, 131], [1.6, 154], [9.4, 169.6], [20, 180.8], [25.5, 183.9], [31, 185]];
const HEAD_TREBLE = [[21, 0], [21.4, 9], [23.2, 18], [27.8, 26.5], [36, 35], [44, 43], [47.6, 49], [48, 56], [44.8, 79], [38.8, 103], [34.4, 121], [33.4, 127.6], [35.4, 132], [42, 136.4], [49.6, 143], [54.6, 151.6], [56, 161],
  [53.8, 170], [48.6, 177.6], [41.6, 183], [36.5, 184.6], [31, 185]];
function reader(points) {
  const c = spline(points, 14);
  return (v) => {
    if (v <= 0) return c[0][0];
    let i = 1;
    while (i < c.length - 1 && c[i][1] < v) i++;
    const [a, b] = [c[i - 1], c[i]];
    return lerp(a[0], b[0], clamp((v - a[1]) / (b[1] - a[1] || 1)));
  };
}
export const headBass = reader(HEAD_BASS);
export const headTreble = reader(HEAD_TREBLE);

/** The tuners' posts, up from the nut, each beside its own string so that every string runs straight from the nut. */
export const POST_RADIUS = 3;
export const POSTS = Object.freeze(STRINGS.map((s, i) => {
  const v = 38 + i * 24.8;
  return Object.freeze([stringX(i, SCALE + v) - POST_RADIUS - (s.gauge * INCH) / 2, v]);
}));
