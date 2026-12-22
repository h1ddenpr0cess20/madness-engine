/**
 * Where everything in the drum kit is, in millimeters: a right-handed five-piece as it is commonly set. Drums are sold in inches
 * and are cut to them here. The floor is y 0; the drummer sits over (0, 0) looking along +z, to the audience, with +x to the left
 * hand: the hi-hat is at +x and the floor tom at −x.
 */
export const INCH = 25.4;

/** The kits there are: each drum's diameter and depth, in inches, as makers list them. */
export const KIT_SIZES = Object.freeze({
  rock: { kick: [22, 16], snare: [14, 6.5], tom1: [12, 8], tom2: [13, 9], floor: [16, 16] },
  fusion: { kick: [20, 16], snare: [14, 5.5], tom1: [10, 7.5], tom2: [12, 8], floor: [14, 14] },
  power: { kick: [24, 18], snare: [14, 8], tom1: [13, 10], tom2: [14, 11], floor: [18, 16] },
});
export const DRUMS = Object.freeze(['kick', 'snare', 'tom1', 'tom2', 'floor']);
/** How many lugs go round each, as is usual at that diameter. */
const LUGS = { 10: 6, 12: 6, 13: 6, 14: 8, 16: 8, 18: 8, 20: 8, 22: 8, 24: 10 };
/** The cymbals' diameters, inches. */
export const CYMBALS = Object.freeze({ hihat: 14, crash: 16, ride: 20 });

const unit = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
/** The way up for something tipped by `angle` radians toward (dx, dz). */
const tipped = (angle, dx, dz) => { const l = Math.hypot(dx, dz) || 1; return [Math.sin(angle) * dx / l, Math.cos(angle), Math.sin(angle) * dz / l]; };
export const along = (p, d, k) => p.map((v, i) => v + d[i] * k);

/**
 * Everything's place for a kit of `size`. Each drum is { r, depth, at (the middle of the head that is played), up (out of that head),
 * x (a way across it), lugs }; each cymbal { r, at (the middle of its bell, where it is held), up, base (its stand's foot) }.
 */
export function layoutOf(size) {
  const inches = KIT_SIZES[size], drum = (name, at, up, x, turn = 0) => {
    const [d, depth] = inches[name];
    return { name, r: (d * INCH) / 2, depth: depth * INCH, at, up: unit(up), x, turn, lugs: name === 'snare' ? 10 : LUGS[d] };
  };
  const r = (n) => (inches[n][0] * INCH) / 2, deep = (n) => inches[n][1] * INCH, HOOP = 8;
  const kickX = -185, kickHead = 735, kickY = r('kick') + 24, kickTop = kickY + r('kick') + 14;
  // The two on the kick hang either side of their post, clear of it and of each other, tipped to the player.
  const gap = 22, across = r('tom1') + r('tom2') + 2 * HOOP + gap, mid = kickX + 14, tomX1 = mid + across / 2 + (r('tom1') - r('tom2')) / 2, tomX2 = tomX1 - across, tip = 0.33;
  const lowest = Math.max(deep('tom1'), deep('tom2')) * Math.cos(tip) + Math.max(r('tom1'), r('tom2')) * Math.sin(tip), tomTop = Math.max(872, kickTop + lowest + 14);
  const tomZ = Math.max(804, 440 + r('snare') + HOOP + r('tom1') * Math.cos(tip) + 6);
  const floorX = -315 - r('floor');
  const drums = {
    kick: drum('kick', [kickX, kickY, kickHead], [0, 0, -1], [1, 0, 0], Math.PI / LUGS[inches.kick[0]]),
    snare: drum('snare', [42, 690, 440], tipped(0.06, 0, -1), [1, 0, 0]),
    tom1: drum('tom1', [tomX1, tomTop, tomZ], tipped(tip, -0.1, -1), [1, 0, 0]),
    tom2: drum('tom2', [tomX2, tomTop, tomZ], tipped(tip, 0.25, -1), [1, 0, 0]),
    floor: drum('floor', [floorX, 640, 405], tipped(0.05, 0.6, -1), [1, 0, 0]),
  };
  const cymbal = (name, at, up, base) => ({ name, r: (CYMBALS[name] * INCH) / 2, at, up: unit(up), base });
  const crashX = Math.max(300, tomX1 + r('tom1') + 118), rideX = Math.min(-690, tomX2 - r('tom2') - 150);
  const cymbals = {
    hihat: cymbal('hihat', [440, 900, 530], [0, 1, 0], [440, 0, 530]),
    crash: cymbal('crash', [crashX, tomTop + 318, 900], tipped(0.3, -0.35, -1), [crashX + 40, 0, 985]),
    ride: cymbal('ride', [rideX, tomTop + 122, 800], tipped(0.24, 0.65, -1), [rideX - 45, 0, 880]),
  };
  return { size, drums, cymbals, kickTop, mount: [mid + (r('tom1') - r('tom2')) / 2 * 0.2, kickTop, tomZ + 118], tomTop };
}

/** The gap left between the hats' edges when they are shut. */
export const HAT_CLOSED = 1.5;
/** The two pedals: where the heel's hinge is, which way the board runs from it (level), how long it is, its slope at rest and pressed. */
export function pedalsOf({ drums, cymbals }) {
  const { kick } = drums, hat = cymbals.hihat.at, way = unit([-300, 0, -470]);
  return {
    kick: { heel: [kick.at[0], 26, kick.at[2] - 359], dir: [0, 0, 1], length: 288, width: 84, rest: 0.35, pressed: 0.255, axle: [kick.at[0], 178, kick.at[2] - 50], cam: 34, hit: 0.138 },
    hihat: { heel: [hat[0] + way[0] * 262, 24, hat[2] + way[2] * 262], dir: way.map((v) => -v), length: 272, width: 82, rest: 0.33, pressed: 0.25 },
  };
}
/** The throne's seat: round, its height set to whoever sits on it. */
export const THRONE = Object.freeze({ r: 172, pad: 88, low: 380, high: 660, height: 510 });
/** The sticks: 5A, 16 inches by 0.567, held a third of the way up from the butt. */
export const STICK = Object.freeze({ length: 406, r: 7.2, tip: 5.2, hold: 278 });
/** The kit's own origin: on the floor between the drummer and the kick, so that it turns about its middle. */
export const ORIGIN = Object.freeze([-60, 0, 600]);

/** How far a cymbal of radius `r` falls from its bell to its edge, and how thick it is there. */
export const cymbalShape = (r) => { const bell = 30 + r * 0.125, cup = 9 + r * 0.032, bow = r * 0.098, thick = 0.75 + r * 0.0022; return { bell, cup, bow, thick, drop: cup + bow + 0.2, edge: thick * 0.65 }; };
/** How far under the top hat's bell the bottom one's is, the two shut. */
export const hatsApart = () => { const { drop, edge } = cymbalShape((CYMBALS.hihat * INCH) / 2); return 2 * (drop + edge) + HAT_CLOSED; };
