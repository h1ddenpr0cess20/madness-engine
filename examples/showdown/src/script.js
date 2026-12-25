/** The script: how long it runs, its shots, what is said, and what is heard and when (scripts/showdown/score.py). */
export const LENGTH = 60;

export const SHOTS = [
  ['blackout', 0], ['heist', 5], ['mine', 9], ['landing', 11.5], ['cap', 14], ['volley', 16.5], ['charge', 19], ['punch', 22],
  ['chase', 24.5], ['street', 27], ['tail', 29.5], ['brawl', 32], ['cannon', 36.5], ['aim', 37.4], ['blast', 39], ['fall', 41], ['brake', 45], ['climb', 47],
  ['dive', 48.5], ['closing', 50], ['clash', 51], ['relight', 53.5], ['catch', 56], ['spire', 58],
].map(([name, from], i, all) => ({ name, from, to: all[i + 1]?.[1] ?? LENGTH }));

export const LINES = [
  { from: 0.7, to: 4.6, who: 'story', text: 'The city is running out of memory.' },
  { from: 9.3, to: 11.4, who: 'sam', text: 'Mine. Every last gigabyte.' },
  { from: 14.4, to: 16.4, who: 'cap', text: 'Put it back, Sam.' },
  { from: 37.2, to: 38.9, who: 'sam', text: 'Swap this!' },
  { from: 56.5, to: 57.9, who: 'cap', text: 'Memory is for everyone.' },
  { from: 58.7, to: 60, who: 'story', text: 'To be continued…' },
];

/** What lands, and how hard (0..1): the camera shakes, the picture kicks and the sound hits on these. */
export const HITS = [
  { at: 12.3, force: 1, kind: 'land' }, { at: 19.75, force: 0.3, kind: 'smash' }, { at: 20.3, force: 0.35, kind: 'smash' }, { at: 20.85, force: 0.35, kind: 'smash' }, { at: 21.4, force: 0.45, kind: 'smash' },
  { at: 22.55, force: 1, kind: 'punch' }, { at: 33, force: 0.6, kind: 'punch' }, { at: 34.05, force: 0.6, kind: 'punch' }, { at: 35.4, force: 0.85, kind: 'punch' },
  { at: 39.2, force: 0.9, kind: 'beam' }, { at: 45.22, force: 0.8, kind: 'land' }, { at: 47.12, force: 0.7, kind: 'launch' }, { at: 51.7, force: 1, kind: 'clash' },
];
