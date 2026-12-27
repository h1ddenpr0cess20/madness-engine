/** Sums that need nothing of the engine, for the score and what is on television. */
export const mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
/** 0 to 1, always the same for the same `n`. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
