import { clamp, counterclockwise, edgeDistance, lerp, smooth, spline } from '../shape.js';

/**
 * Where everything on the Claudegear is, in millimeters, after an Ibanez SR four-string (its published sizes, and the outlines
 * traced from a photograph and scaled to it by its frets): 34 inch scale, 24 frets on a 305 mm radius, a 38 mm nut, a slim neck
 * 19.5 mm deep at the first fret, strings 19 mm apart at the bridge, and a small, deeply cut away body carved thin toward its edges.
 * Seen from the front with the neck up: y runs up the strings from the saddles, x to the treble side, z out of the front from the
 * middle of the body's thickness.
 */
export const INCH = 25.4;
export const SCALE = 864;
export const FRETS = 24;
export const BODY_THICKNESS = 38;
export const TOP = BODY_THICKNESS / 2;
export const FRETBOARD_RADIUS = 305;
export const NUT_WIDTH = 38;
/** The fingerboard's end, past the last fret, and how wide it is there. */
export const HEEL = 203;
export const HEEL_WIDTH = 62;
export const BOARD_TOP = TOP + 9.5;
export const BOARD_THICKNESS = 6;
export const HEADSTOCK_LENGTH = 146.5;
export const HEADSTOCK_THICKNESS = 14.5;
/** How far back the headstock is raked, radians. */
export const RAKE = 0.17;
/** The strings from the lowest: a .045 to .105 set, all wound. */
export const STRINGS = Object.freeze([
  { note: 'E1', gauge: 0.105, wound: true, hz: 41.2 }, { note: 'A1', gauge: 0.085, wound: true, hz: 55 },
  { note: 'D2', gauge: 0.065, wound: true, hz: 73.42 }, { note: 'G2', gauge: 0.045, wound: true, hz: 98 },
]);
const NUT_SPREAD = 28.8, BRIDGE_SPREAD = 57;

/** How far up from the saddles fret `n` is (0 is the nut). */
export const fretAt = (n) => SCALE * 2 ** (-n / 12);
/** Half the neck's width at `y`. */
export const neckHalf = (y) => lerp(HEEL_WIDTH, NUT_WIDTH, clamp((y - HEEL) / (SCALE - HEEL))) / 2;
/** The fingerboard's rounded top at `x`. */
export const boardZ = (x) => BOARD_TOP - FRETBOARD_RADIUS + Math.sqrt(FRETBOARD_RADIUS ** 2 - x * x);
/** String `i` (0 the low E) at `y`: how far across, and how high its middle. */
export const stringX = (i, y) => (i / 3 - 0.5) * lerp(BRIDGE_SPREAD, NUT_SPREAD, y / SCALE);
export function stringZ(i, y) {
  const r = (STRINGS[i].gauge * INCH) / 2, nut = boardZ(stringX(i, SCALE)) + 1.6 + r, twelfth = boardZ(stringX(i, SCALE / 2)) + 1.1 + 2.2 - 0.1 * i + r;
  return lerp(2 * twelfth - nut, nut, y / SCALE);
}

// The body, from the front: up the long bass horn from the neck and round it, down the bass side, round the bottom, up the
// treble side to its short horn, and down into the deep cutaway.
const BODY = [
  [-37.5, 280.9], [-48.3, 288.1], [-59, 297.5], [-69.8, 308.8], [-78.4, 322], [-85.6, 338], [-91, 356.4], [-94.9, 377.9], [-97.6, 399.3], [-100.4, 415], [-105.4, 426], [-113.2, 430.7], [-121.2, 428.6], [-127.9, 420.6], [-133, 407.2], [-136.2, 389],
  [-136.6, 370], [-134, 351], [-129, 331], [-122.8, 311.2], [-116.8, 292.2], [-111.7, 273.4], [-108.2, 254.6], [-106.7, 236.4], [-107.2, 219.8], [-110.3, 203.6], [-116.6, 187.4], [-125.8, 170.2], [-137.2, 152.8], [-148.6, 135.4],
  [-157.9, 117.8], [-164, 99.2], [-166.2, 80.4], [-164.6, 61.8], [-158.8, 44.2], [-149, 28.2], [-135.6, 14.4], [-119.2, 2.8], [-101, -7.2], [-82, -16], [-62.6, -23.2], [-41.6, -28.7], [-19.9, -32.4], [4.2, -35.2], [31, -37], [57.4, -37.4],
  [82, -35.8], [105, -31], [124.8, -21.8], [140.8, -8], [152.8, 9.6], [160.2, 29.4], [162, 49.8], [158.6, 70.4], [150.4, 91.4], [138.9, 112.6], [125.6, 133.4], [113.8, 152.2], [105, 168.6], [100, 182.6], [98.2, 196], [99.8, 209.2], [104.9, 222.4],
  [112.4, 235.8], [119, 249.2], [123.2, 262.6], [124.2, 276], [121.6, 289.2], [116.2, 299.6], [110.8, 302.6], [106, 297.6], [101.4, 286.4], [96.2, 273.6], [89.4, 261.8], [80.4, 252], [69.9, 244.4], [59.2, 239], [48.5, 237], [39.6, 239.2],
];
const BEHIND = [[33, 246], [27, 258], [18, 268], [6, 274], [-8, 277.6], [-22, 279.4]];
export const BODY_OUTLINE = Object.freeze(counterclockwise([...spline([...BODY, ...BEHIND], 5, true)]));
export const BODY_BOTTOM = Math.min(...BODY_OUTLINE.map((p) => p[1]));

/** How far the front falls at (x, y): carved down from a flat middle to a thin edge, most along the bass side, where the forearm lies, and out along the horns. */
export function carve(x, y) {
  const d = edgeDistance(BODY_OUTLINE, x, y), bass = smooth(-20, -110, x), horn = smooth(236, 320, y) * smooth(-40, -80, x);
  // (Level under the bridge, the pickups and beside the neck.)
  const flat = smooth(62, 46, Math.abs(x)) * smooth(300, 270, y), wide = lerp(30, 52, bass);
  return (1 - flat) * (lerp(4.2, 8.6, bass) * (1 - smooth(0, wide, d)) + 3.4 * horn);
}
/** How far the back rises at (x, y): scooped at the waist for the ribs, eased toward the edges, and cut away behind the treble cutaway for the hand. */
export function scoop(x, y) {
  const d = edgeDistance(BODY_OUTLINE, x, y);
  const ribs = 11 * clamp((-x - 28) / 86, 0, 1.2) ** 1.4 * smooth(1, 0.1, Math.abs(y - 140) / 122), hand = 10 * smooth(178, 236, y) * smooth(18, 66, x), horn = 5 * smooth(262, 372, y);
  return Math.min(13, ribs + hand + horn + 2.6 * (1 - smooth(0, 24, d)));
}

/** Each pickup's middle, up from the saddles. */
export const PICKUP_AT = Object.freeze({ neck: 131, bridge: 66 });
/** The controls: volume, the balance between the pickups, and three bands of its preamp, with two little switches between them. */
export const KNOBS = Object.freeze({ volume: [75, 84], balance: [118, 62], bass: [73, 32], mid: [98, 5], treble: [128, 16] });
export const TOGGLES = Object.freeze({ eq: [97, 46], frequency: [97, 72] });
/** The jack, in the edge of the lower bout. */
export const JACK_AT = Object.freeze([140, -9]);

// The headstock from the nut (v from there, along it): its bass and treble edges, to its slanted end.
const HEAD_BASS = [[-19, 0], [-19.6, 6], [-23.6, 17], [-30.4, 31.6], [-36, 43.6], [-38, 54], [-36, 64.6], [-31, 84.4], [-27.6, 104.7], [-25.8, 118.6], [-24, 130.4], [-21.4, 139.8], [-17.8, 145], [-13.5, 146.5]];
const HEAD_TREBLE = [[19, 0], [19.4, 6], [22, 14.6], [27, 26.8], [32.4, 37.4], [34.8, 47.5], [33.4, 58], [29.4, 74.6], [25.8, 91.4], [23, 109], [21.2, 119.6], [17.6, 127.2], [11, 132.8], [-0.5, 139.6], [-9, 144.8], [-13.5, 146.5]];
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
/** The headstock's face `v` along it from the nut: (x, v, h over the face) in the bass's own frame. */
export const FACE_AT = 9;
export function onHead([x, v, h]) {
  const c = Math.cos(RAKE), s = Math.sin(RAKE), u = v - FACE_AT;
  return [x, SCALE + FACE_AT + u * c + h * s, BOARD_TOP - BOARD_THICKNESS - 0.4 - u * s + h * c];
}

/** The tuners' posts, two a side: [across, up from the nut]. */
export const POST_RADIUS = 5;
export const POSTS = Object.freeze([[-19.2, 55], [-12.4, 106], [11.6, 95], [18.8, 45]].map(Object.freeze));
