/** Plays the band's notes out of the way of the picture (band.js), and sends them over as they are done. */
import { record } from './band.js';

onmessage = ({ data: { rate, part, parts } }) => { record(rate, (name, i, sides) => postMessage({ name, i, sides }, sides.map((x) => x.buffer)), part, parts); postMessage(null); };
