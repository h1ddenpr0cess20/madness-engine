/** Plays the tune in a thread of its own, so that the page is never held up. */
import { record } from './tune.js';

globalThis.onmessage = ({ data: rate }) => { const [L, R] = record(rate); globalThis.postMessage([L, R], [L.buffer, R.buffer]); };
