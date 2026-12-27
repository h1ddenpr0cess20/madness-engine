/** The one list that everything reads: the picture, the cuts, the band and the blows. All of it in beats. */
export const BPM = 150, BEAT = 60 / BPM, LENGTH = 148;

/** The scenes, and the page each opens on. No two are staged alike. */
export const SCENES = [
  ['slot', 0, 'black'], ['sneak', 8, 'mint'], ['eyes', 16, 'black'], ['drop', 20, 'mint'], ['first', 28, 'clay'], ['ride', 36, 'mint'], ['catch', 44, 'black'], ['flurry', 47.5, 'mint'],
  ['stolen', 63.5, 'clay'], ['army', 72, 'mint'], ['sword', 84, 'mint'], ['fall', 92, 'black'], ['saw', 104, 'mint'], ['wind', 108, 'black'], ['hit', 116, 'clay'], ['rain', 124, 'clay'], ['home', 132, 'black'], ['coda', 140, 'black'],
].map(([name, from, page], i, all) => ({ name, from, to: all[i + 1]?.[1] ?? LENGTH, page }));
export const sceneAt = (beat) => SCENES.findLast((s) => beat >= s.from - 1e-6) ?? SCENES[0];

/**
 * What lands. `by` A is Captain Claude, S is Sam; `move` is never thrown twice; `on` is where it lands, `air` that it misses. `how` is what becomes of
 * the one struck, and `mark` what is torn out of the page there.
 */
export const HITS = [
  { beat: 7, kind: 'grab', force: 0.7 }, { beat: 24, kind: 'land', force: 1 },
  { beat: 29, by: 'S', move: 'jab', on: 'face', air: true, force: 0.4 }, { beat: 31, by: 'S', move: 'backfist', on: 'face', air: true, force: 0.5 },
  { beat: 33, by: 'A', move: 'cross', on: 'face', how: 'stagger', force: 0.8, mark: 'star' }, { beat: 35, by: 'A', move: 'side-kick', on: 'belly', how: 'fly', force: 1, mark: 'wedges' },
  { beat: 38, kind: 'throw', force: 0.5 }, { beat: 44, kind: 'catch', force: 0.8 }, { beat: 47, kind: 'snap', force: 0.7 },
  { beat: 48, by: 'A', move: 'hook', on: 'cheekR', how: 'spin', force: 0.9, mark: 'slabs' }, { beat: 50, by: 'S', move: 'knee', on: 'belly', how: 'fold', force: 0.8, mark: 'ring' },
  { beat: 51.5, by: 'A', move: 'elbow', on: 'cheekL', how: 'stagger', force: 0.7, mark: 'star' }, { beat: 53, by: 'S', move: 'tiger-claw', on: 'face', how: 'spin', force: 0.8, mark: 'claws' },
  { beat: 54, by: 'A', move: 'uppercut', on: 'jaw', how: 'rise', force: 1, mark: 'wedges' }, { beat: 56, by: 'S', move: 'roundhouse', on: 'ribs', how: 'fold', force: 0.9, mark: 'slabs' },
  { beat: 57.5, by: 'A', move: 'palm', on: 'face', how: 'stagger', force: 0.7, mark: 'ring' }, { beat: 59, by: 'S', move: 'sweep-kick', on: 'ankles', how: 'trip', force: 0.8, mark: 'wedges' },
  { beat: 60, by: 'A', move: 'axe-kick', on: 'head', how: 'drop', force: 0.9, mark: 'split' }, { beat: 62, by: 'S', move: 'headbutt', on: 'brow', how: 'stagger', force: 0.9, mark: 'star' },
  { beat: 64, kind: 'steal', force: 0.9 }, { beat: 80, kind: 'break', force: 0.8 }, { beat: 81, kind: 'break', force: 0.8 }, { beat: 82, kind: 'break', force: 0.9 }, { beat: 83, kind: 'break', force: 1 },
  { beat: 88, kind: 'block', force: 1 }, { beat: 91, kind: 'shatter', force: 1 },
  { beat: 96, by: 'S', move: 'shuto', on: 'face', how: 'stagger', force: 0.7, mark: 'slabs' }, { beat: 99, by: 'A', move: 'hammerfist', on: 'face', how: 'stagger', force: 0.8, mark: 'star' }, { beat: 102, by: 'A', move: 'teep', on: 'chest', how: 'fly', force: 1, mark: 'wedges' },
  { beat: 106, by: 'S', move: 'meia-lua', on: 'head', air: true, force: 0.8 }, { beat: 116, by: 'A', move: 'superman', on: 'jaw', how: 'gone', force: 1.4, mark: 'split' },
  { beat: 131, kind: 'pluck', force: 0.5 }, { beat: 136, kind: 'click', force: 0.7 }, { beat: 142, kind: 'eyes', force: 0.6 },
];
export const hitOf = (move) => HITS.find((h) => h.move === move);

/** Where the picture is cut inside a scene, in beats of the whole. */
export const CUTS = {
  slot: [5], drop: [24], ride: [38], flurry: [49.5, 51, 52.5, 53.5, 55.5, 57, 58.5, 59.5, 61.5], stolen: [65.5], sword: [87], fall: [97.5, 100.5], wind: [110, 112, 114], hit: [118], rain: [130],
};
export const allCuts = () => SCENES.flatMap((s) => [s.from, ...(CUTS[s.name] ?? [])]);
/** How strongly `beat` still feels what has landed: each dies away in `tau` seconds. */
export function feel(beat, tau = 0.08, test = () => true) { let n = 0; for (const h of HITS) if (!h.air && beat >= h.beat && beat < h.beat + 4 && test(h)) n = Math.max(n, h.force * Math.exp((-(beat - h.beat) * BEAT) / tau)); return n; }
