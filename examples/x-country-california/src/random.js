/** A repeatable random, so what a seed makes is the same every time. */
export function random(seed = 1) {
  let s = Math.abs(Math.floor(seed)) % 2147483647 || 1;
  for (let i = 0; i < 3; i++) s = (s * 16807) % 2147483647;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
