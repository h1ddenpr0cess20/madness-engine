/** What Sam can be told to do, the defenses to choose from, and how one is written down: a character to a half beat, 16 of them, two bars. */
export const STEPS = 16;
/** By the character each is written with. `kind` is what the score calls it when it lands, and `way` what sort of a fight it belongs to. */
export const ACTS = {
  shot: { key: 'g', name: 'Gun', kind: 'shot', way: 'gun' }, jab: { key: 'j', name: 'Jab', kind: 'blow', way: 'fists', force: 0.8 }, cross: { key: 'c', name: 'Cross', kind: 'blow', way: 'fists' }, hook: { key: 'h', name: 'Hook', kind: 'blow', way: 'fists' },
  uppercut: { key: 'u', name: 'Uppercut', kind: 'blow', way: 'fists' }, roundhouse: { key: 'r', name: 'Roundhouse', kind: 'blow', way: 'fists' }, 'side-kick': { key: 's', name: 'Side kick', kind: 'blow', way: 'fists' }, swing: { key: 'b', name: 'Bat', kind: 'bat', way: 'bat' },
};
const OF = Object.fromEntries(Object.entries(ACTS).map(([act, { key }]) => [key, act]));
/** `act` landing at `beat`, as the score has it. */
export const landing = (act, beat) => ({ beat, act, kind: ACTS[act].kind, force: ACTS[act].force ?? 1, ...(ACTS[act].kind === 'blow' && { move: act }) });

/** What is on the grid, as text of exactly STEPS characters. */
export const tidy = (text) => [...String(text ?? '').replace(/[|\s]/g, '')].slice(0, STEPS).map((c) => (Object.hasOwn(OF, c) ? c : '.')).join('').padEnd(STEPS, '.');
/** [{ beat, act }], and how many bars it lasts, or null if there is nothing in it. */
export function read(text) { const t = tidy(text), out = [...t].flatMap((c, i) => (c === '.' ? [] : [{ beat: i / 2, act: OF[c] }])); return out.length ? Object.assign(out, { bars: /[^.]/.test(t.slice(8)) ? 2 : 1 }) : null; }

// A bar each, for when he makes it up. K is a kick, whichever.
const BARS = {
  gun: ['g.g.g.g.', 'g..gg.g.', 'gggg..g.', 'g.g.ggg.', 'g..g..g.', 'g...g.gg', 'gggggggg', 'gg..gg..', 'g.gg..gg', 'g.....gg'],
  fists: ['j.c...h.', 'jjc...u.', 'j.jc..h.', 'c.h.c...', 'jc.hu...', 'j.c.K...', 'jch...K.', 'u.h.c...', 'jcjc..K.', 'K...K...', 'c...jcu.', 'h.u.h.K.', 'K..jc..u', 'jjcchhu.'],
  bat: ['b.b.b.b.', 'b...b...', 'b..b..b.', 'b...b.b.', 'b.b...b.', 'b.b..b.b'],
  mixed: ['g.j.g.c.', 'gh.ugK..', 'b.g.h.g.', 'c.h.ggg.', 'jcu.g.g.', 'K..gg.b.', 'g.K.g.K.', 'jc.hb.g.', 'gu.gh.gc', 'b.c.b.K.', 'gg.jcgg.', 'gcghgugK'],
};
/** A bar of a `way` of fighting: [{ beat, act }]. */
export const barOf = (way, roll) => [...BARS[way][Math.floor(roll() * BARS[way].length)]].flatMap((c, i) => (c === '.' ? [] : [{ beat: i / 2, act: c === 'K' ? ['side-kick', 'roundhouse'][Math.floor(roll() * 2)] : OF[c] }]));
/** What sort of a fight these are. */
export const wayOf = (list) => { const ways = new Set(list.map((e) => ACTS[e.act].way)); return ways.size === 1 ? [...ways][0] : 'mixed'; };

const ALL = ['gun', 'fists', 'bat', 'mixed'];
/** `steps`: orders of its own. Without them he makes it up as he goes, in the `ways` it has. */
export const DEFENSES = [
  { name: 'Whatever It Takes', bpm: 120, ways: ['gun', 'fists', 'mixed', 'bat', 'mixed'], steps: '' },
  { name: 'Rapid Repayment', bpm: 128, ways: ['gun'], steps: '' },
  { name: 'Hostile Takeover', bpm: 116, ways: ['fists'], steps: '' },
  { name: 'Return to Sender', bpm: 108, ways: ['bat', 'bat', 'mixed'], steps: '' },
  { name: 'Minimum Payment', bpm: 96, ways: ['mixed'], steps: 'g.......u.......' },
  { name: 'Fine Print', bpm: 124, ways: ['mixed'], steps: 'j.c.gg..h.u.gggg' },
  { name: 'Debt Kicker', bpm: 112, ways: ['mixed'], steps: 's...r...s.gg..r.' },
  { name: 'Compound Interest', bpm: 138, ways: ['mixed'], steps: 'g.gcg.ghgugcgggr' },
];
/** One made safe, whatever it was read from. */
export const makeDefense = (d) => { const ways = Array.isArray(d?.ways) ? d.ways.filter((w) => ALL.includes(w)).slice(0, 8) : []; return { name: String(d?.name ?? 'Untitled').slice(0, 24) || 'Untitled', bpm: Math.min(150, Math.max(80, Math.round(Number(d?.bpm)) || 120)), ways: ways.length ? ways : ['mixed'], steps: /[^.]/.test(tidy(d?.steps)) ? tidy(d.steps) : '' }; };
/** What the score wants of it. */
export const partOf = (d) => ({ ways: d.ways, orders: read(d.steps) });
