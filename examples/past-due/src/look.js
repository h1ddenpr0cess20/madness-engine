/** How it is drawn: as a banknote is, by the engine (madness-engine/engrave). What is his is cut in green, and what he owes in red. */
import { ENGRAVED, NOTES } from 'madness-engine/engrave';
import { KIND } from 'madness-engine/print';

/** What a mesh is cut as (its userData.kind): his, lit up, or theirs. */
export const HIS = KIND.cloth, SKIN = KIND.skin, LIT = ENGRAVED.lit, THEIRS = ENGRAVED.second;
const OUT = '#05110d';
/** The pages, and on each the color of the number of what he owes. */
export const PAGES = {
  note: { ...NOTES.note, debt: '#b3201f' }, vault: { ...NOTES.vault, debt: '#ff5a4a' }, alarm: { ...NOTES.alarm, debt: '#f6ecdc' },
  /** With the power off: nothing is seen but what is lit. */
  dark: { paper: OUT, body: OUT, main: OUT, second: OUT, lit: '#4dffc4', rim: OUT, faint: OUT, debt: '#ff5a4a' },
};
