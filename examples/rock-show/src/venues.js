/** The venues of the Rock'n'roller games, in the order they are played: each its mood (light, colors, song and tempo), as the engine has them. */
import * as first from 'madness-engine/music/band.rocknroller';
import * as second from 'madness-engine/music/band.rocknroller-ii';
import * as third from 'madness-engine/music/band.rocknroller-iii';
import { MOODS } from 'madness-engine/moods';

const BANDS = { rocknroller: first, 'rocknroller-ii': second, 'rocknroller-iii': third };
export const GAMES = { rocknroller: "Rock'n'roller", 'rocknroller-ii': "Rock'n'roller II", 'rocknroller-iii': "Rock'n'roller III" };

/** Which granite Rock is cut from there; gray where it does not say. */
const GRANITE = { rehearsal: 'black', dive: 'pink', club: 'black', opera: 'white', arena: 'black', musical: 'pink', scifi: 'black', horror: 'green', noir: 'white', premiere: 'black', paris: 'white', alps: 'white', spain: 'pink', egypt: 'pink', tokyo: 'black', rio: 'green', newyork: 'black' };

/** { id, title, game, mood, theme, tempo, band (its module), granite } */
export const VENUES = Object.entries(MOODS).filter(([, mood]) => mood.game in BANDS).map(([id, mood]) => {
  const band = BANDS[mood.game], { theme, tempo } = mood.music;
  return { id, title: mood.name, game: mood.game, mood, theme: band.THEMES[theme], tempo, band, granite: GRANITE[id] ?? 'gray' };
});
export const venueOf = (id) => VENUES.find((v) => v.id === id) ?? VENUES.find((v) => v.id === 'stadium');
