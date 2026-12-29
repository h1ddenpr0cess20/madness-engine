/** Small sums everything else is made of. */
export const TAU = 2 * Math.PI;
export const mix = (a, b, t) => a + (b - a) * t, clamp01 = (t) => Math.min(1, Math.max(0, t)), ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
/** 0 to 1, always the same for the same `n`. */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export const pick = (list, n) => list[Math.floor(hash(n) * list.length) % list.length];
