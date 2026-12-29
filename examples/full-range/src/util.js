/** Small sums everybody uses. Nothing here is random: `hash` gives the same for the same. */
export const TAU = 2 * Math.PI, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t), smooth = (a, b, v) => ease(clamp((v - a) / (b - a)));
/** 0 to 1, from any numbers. */
export function hash(...of) { let h = 2166136261; for (const n of of) { const v = Math.round(n * 1000) | 0; for (let i = 0; i < 32; i += 8) h = Math.imul(h ^ ((v >>> i) & 255), 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export const pick = (list, ...of) => list[Math.floor(hash(...of) * list.length) % list.length];
