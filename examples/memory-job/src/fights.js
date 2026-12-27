/** What can be asked for: the blows there are, the fights to pick from, and how one is written down. */
export const STEPS = 16;

/**
 * Every blow: `quick` ones fit in half a beat, the others want room. `on` is where it may land, and `how` what becomes of whoever it lands on when it
 * is the last of a run (fight.js). `leg` is one that is not an arm.
 */
export const MOVES = {
  jab: { force: 0.5, quick: true, on: ['face'], how: ['stagger'] }, cross: { force: 0.8, quick: true, on: ['face', 'jaw'], how: ['stagger', 'spin'] }, hook: { force: 0.85, quick: true, on: ['cheekR'], how: ['spin'] },
  uppercut: { force: 1, on: ['jaw'], how: ['rise'] }, elbow: { force: 0.7, quick: true, on: ['cheekL'], how: ['stagger', 'spin'] }, palm: { force: 0.75, quick: true, on: ['face', 'chest'], how: ['stagger', 'fly'] },
  shuto: { force: 0.7, on: ['face'], how: ['stagger'] }, 'tiger-claw': { force: 0.8, on: ['face'], how: ['spin'] }, backfist: { force: 0.75, on: ['face'], how: ['spin'] }, hammerfist: { force: 0.85, on: ['face', 'head'], how: ['drop', 'stagger'] },
  'chain-punch': { force: 0.5, quick: true, on: ['chest'], how: ['stagger'] }, 'straight-lead': { force: 0.6, quick: true, on: ['face'], how: ['stagger'] }, tsuppari: { force: 0.65, quick: true, on: ['chest', 'face'], how: ['fly', 'stagger'] },
  headbutt: { force: 0.9, quick: true, on: ['brow'], how: ['stagger', 'drop'] }, knee: { force: 0.8, leg: true, quick: true, on: ['belly'], how: ['fold'] }, 'front-kick': { force: 0.9, leg: true, quick: true, on: ['belly', 'chest'], how: ['fold', 'fly'] },
  'side-kick': { force: 1, leg: true, on: ['belly', 'chest'], how: ['fly'] }, 'back-kick': { force: 1, leg: true, on: ['belly'], how: ['fly', 'fold'] }, roundhouse: { force: 0.95, leg: true, on: ['ribs', 'cheekL'], how: ['fold', 'spin'] },
  teep: { force: 0.8, leg: true, quick: true, on: ['chest', 'belly'], how: ['fly'] }, 'axe-kick': { force: 1, leg: true, on: ['head'], how: ['drop'] }, 'sweep-kick': { force: 0.8, leg: true, on: ['ankles'], how: ['trip'] },
  'stop-kick': { force: 0.6, leg: true, quick: true, on: ['hips'], how: ['stagger'] }, 'meia-lua': { force: 0.95, leg: true, on: ['cheekL'], how: ['spin'] }, superman: { force: 1, on: ['jaw', 'face'], how: ['fly'] },
};
const ALL = Object.keys(MOVES);

/** The rows of the grid. A small letter is Captain Claude's, a capital Sam's; a step is half a beat. */
export const ROWS = { j: ['jab', 'Jab'], c: ['cross', 'Cross'], h: ['hook', 'Hook'], u: ['uppercut', 'Uppercut'], e: ['elbow', 'Elbow'], b: ['headbutt', 'Headbutt'], k: ['knee', 'Knee'], r: ['roundhouse', 'Roundhouse'], s: ['side-kick', 'Side kick'], a: ['axe-kick', 'Axe kick'], w: ['sweep-kick', 'Sweep'] };
/** What is on the grid, as text of exactly STEPS characters. */
export const tidy = (text) => [...String(text ?? '').replace(/[|\s]/g, '')].slice(0, STEPS).map((c) => (Object.hasOwn(ROWS, c.toLowerCase()) ? c : '.')).join('').padEnd(STEPS, '.');
/** [{ beat, by, move }] and how many bars it lasts, or null if there is nothing in it. */
export function read(text) { const t = tidy(text), hits = [...t].flatMap((c, i) => (c === '.' ? [] : [{ beat: i / 2, by: c === c.toLowerCase() ? 'A' : 'S', move: ROWS[c.toLowerCase()][0] }])); return hits.length ? { hits, bars: /[^.]/.test(t.slice(8)) ? 2 : 1 } : null; }

/** `moves` they know, `luck` how much of it goes Captain Claude's way, `like` the scenes it leans to (score.js), `steps` a fight written out. */
export const FIGHTS = [
  { name: 'The Memory Job', bpm: 150, moves: ALL, luck: 0.55, like: [], steps: '' },
  { name: 'Fists Only', bpm: 138, moves: ['jab', 'cross', 'hook', 'uppercut', 'elbow', 'palm', 'backfist', 'hammerfist', 'chain-punch', 'straight-lead', 'superman', 'headbutt'], luck: 0.5, like: ['bout', 'cutup'], steps: '' },
  { name: 'All Kicks', bpm: 132, moves: ['front-kick', 'side-kick', 'back-kick', 'roundhouse', 'teep', 'axe-kick', 'sweep-kick', 'stop-kick', 'meia-lua', 'knee'], luck: 0.5, like: ['pinwheel', 'strobe', 'wide'], steps: '' },
  { name: 'Sam’s Night', bpm: 156, moves: ['tiger-claw', 'headbutt', 'sweep-kick', 'knee', 'backfist', 'elbow', 'hook', 'stop-kick', 'roundhouse', 'uppercut', 'hammerfist'], luck: 0.22, like: ['dark', 'giant'], steps: '' },
  { name: 'Payback', bpm: 144, moves: ['cross', 'hook', 'uppercut', 'side-kick', 'superman', 'hammerfist', 'teep', 'axe-kick', 'jab', 'headbutt'], luck: 0.85, like: ['cutup', 'panels'], steps: '' },
  { name: 'Weightless', bpm: 118, moves: ALL.filter((m) => m !== 'sweep-kick'), luck: 0.5, like: ['fall', 'fall', 'pinwheel'], steps: '' },
  { name: 'Phone Booth', bpm: 162, moves: ['elbow', 'knee', 'headbutt', 'hook', 'uppercut', 'chain-punch', 'tsuppari', 'palm', 'cross'], luck: 0.5, like: ['cutup', 'giant'], steps: '' },
  { name: 'Slow Burn', bpm: 104, moves: ALL, luck: 0.5, like: ['wide', 'dark', 'strobe'], steps: '' },
  { name: 'Back and Forth', bpm: 146, moves: ALL, luck: 0.5, like: ['bout', 'cutup'], steps: 'j.cH..k.R...u.S.' },
];
/** One made safe, whatever it was read from. */
export function makeFight(f) {
  const moves = Array.isArray(f?.moves) ? f.moves.filter((m) => Object.hasOwn(MOVES, m)) : [], luck = Number(f?.luck ?? 0.5);
  return { name: String(f?.name ?? 'Untitled').slice(0, 24) || 'Untitled', bpm: Math.min(170, Math.max(90, Math.round(Number(f?.bpm)) || 150)), moves: moves.length > 2 ? moves : ALL, luck: Number.isFinite(luck) ? Math.min(1, Math.max(0, luck)) : 0.5, like: Array.isArray(f?.like) ? f.like.filter((s) => typeof s === 'string').slice(0, 6) : [], steps: /[^.]/.test(tidy(f?.steps)) ? tidy(f.steps) : '' };
}
/** What the score wants of it. */
export const partOf = (f) => ({ moves: f.moves, luck: f.luck, like: f.like, combo: read(f.steps) });
