import { TYPEFACES } from '../../models/typefaces.js';
import { random } from '../../textures/painters.js';
import { SIGN_TYPEFACES } from './typefaces.js';

/**
 * What a picket sign says, set to fill its board: any message, broken into lines where that makes the letters biggest, and each line
 * sized to the width as a sign painter would. `layoutMessage` is sums alone (it needs no canvas); `paintMessage` draws what it gives.
 *
 * In a message a new line is a new line, and what is between *asterisks* is in the sign's second color.
 */

/** The hands a sign is lettered in. `by` says how it is laid on: `hand` lettering is never quite straight, `print` is. */
export const SIGN_LETTERINGS = Object.freeze({
  marker: Object.freeze({ name: 'marker', by: 'hand', streaks: 0.2, glyphs: { ...TYPEFACES.marker, ...SIGN_TYPEFACES.marker } }),
  brush: Object.freeze({ name: 'brush', by: 'hand', streaks: 0.32, glyphs: { ...TYPEFACES.brush, ...SIGN_TYPEFACES.brush } }),
  block: Object.freeze({ name: 'block', by: 'print', streaks: 0, glyphs: SIGN_TYPEFACES.block }),
});
/** `poster` sizes each line to the width, big words big; `even` keeps every line the same size. */
export const SIGN_LAYOUTS = Object.freeze(['poster', 'even']);

/** How much bigger than the smallest line a line may be; the room between two lines, and round a space, as shares of a capital. */
const MOST = 2.7, LEADING = 0.17, UNKNOWN = 0.85;
/** How much taller than it is drawn a letter may be made. */
const STRETCH = 1.45;

const graphemes = (text) => (typeof Intl !== 'undefined' && Intl.Segmenter
  ? Array.from(new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text), (s) => s.segment) : [...text]);

/** The message's letters: [{ ch, accent }] for each of its lines. Asterisks that come in pairs are taken out, and what they were round is accented. */
export function readMessage(message) {
  return String(message ?? '').normalize('NFC').replace(/\r\n?/g, '\n').split('\n').map((line) => {
    const out = [], marks = (line.match(/\*/g) ?? []).length;
    let left = marks - (marks % 2), accent = false;
    for (const ch of graphemes(line.replace(/\t/g, ' '))) {
      if (ch === '*' && left > 0) { left--; accent = !accent; continue; }
      out.push({ ch, accent });
    }
    return out;
  });
}

/** One line's letters set side by side, a capital one high: { letters: [{ ch, accent, x, wide, known }], left, right, low, high }. */
function set(letters, glyphs) {
  let pen = 0, left = Infinity, right = -Infinity, low = 0, high = 1;
  const out = letters.map(({ ch, accent }) => {
    const g = glyphs[ch], wide = g ? g[0] / 1000 : /\s/.test(ch) ? 0.35 : UNKNOWN, x = pen;
    pen += wide;
    if (g) for (let i = 0; i < g[1].length; i += 2) {
      left = Math.min(left, x + g[1][i] / 1000); right = Math.max(right, x + g[1][i] / 1000);
      low = Math.min(low, g[1][i + 1] / 1000); high = Math.max(high, g[1][i + 1] / 1000);
    } else if (ch.trim()) { left = Math.min(left, x); right = Math.max(right, pen); }
    return { ch, accent, x, wide, known: Boolean(g) };
  });
  return { letters: out, left: Math.min(left, right), right, low, high, wide: right > left ? right - left : 0 };
}

/** `words` in `count` lines, the widest as narrow as it can be. `wideOf(a, b)` is how wide words a to b are. */
function breakInto(words, count, wideOf) {
  const n = words.length, best = Array.from({ length: count + 1 }, () => new Float64Array(n + 1).fill(Infinity)), from = best.map(() => new Int32Array(n + 1));
  best[0][0] = 0;
  for (let k = 1; k <= count; k++) for (let b = k; b <= n; b++) for (let a = k - 1; a < b; a++) {
    const w = Math.max(best[k - 1][a], wideOf(a, b));
    if (w < best[k][b]) { best[k][b] = w; from[k][b] = a; }
  }
  const lines = [];
  for (let k = count, b = n; k > 0; k--) { const a = from[k][b]; lines.unshift([a, b]); b = a; }
  return lines;
}

/** How big each of `lines` can be in `width` × `height`: as wide as the board, the biggest brought down until all of them fit. */
function sizes(lines, width, height, layout) {
  const shown = lines.filter((l) => l.wide > 0);
  if (!shown.length) return null;
  const fit = lines.map((l) => (l.wide > 0 ? width / l.wide : 0)), least = Math.min(...fit.filter((s) => s > 0));
  const most = layout === 'even' ? least : least * MOST;
  // (A line left empty is a gap half as high as the smallest line.)
  const at = (cap) => { const s = fit.map((v) => Math.min(v || Math.min(least, cap) * 0.5, cap, most)); return { s, tall: s.reduce((sum, v, i) => sum + v * (lines[i].wide > 0 ? lines[i].high - lines[i].low : 0.6) + (i ? LEADING * (v + s[i - 1]) / 2 : 0), 0) }; };
  let lo = 0, hi = most;
  if (at(hi).tall > height) for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (at(mid).tall > height) hi = mid; else lo = mid; }
  else lo = hi;
  const { s, tall } = at(lo);
  return { s, tall, ink: s.reduce((sum, v, i) => sum + lines[i].wide * v * v, 0) };
}

/**
 * `message` set in `width` × `height` (meters, or any unit), centered on the origin, y up.
 * Gives { lines: [{ size, x, y, wide, text, letters }], height, stretch }: `stretch` is how much taller than they are drawn the letters
 * go (all of it, about the middle) where a few wide words would leave the board half empty; `size` how high a capital is, (x, y) where the line starts and its foot,
 * and each letter's own `x` in capitals from there. No lines for nothing to say.
 */
export function layoutMessage(message, { width, height, lettering = 'marker', layout = 'poster' }) {
  const { glyphs } = SIGN_LETTERINGS[lettering];
  const paragraphs = readMessage(message).map((letters) => {
    const words = [];
    let word = null;
    for (const l of letters) { if (/\s/.test(l.ch)) word = null; else { if (!word) words.push(word = []); word.push(l); } }
    const join = (a, b) => words.slice(a, b).flatMap((w, i) => (i ? [{ ch: ' ', accent: w[0].accent }, ...w] : w));
    const cache = new Map(), line = (a, b) => { const k = `${a},${b}`; if (!cache.has(k)) cache.set(k, set(join(a, b), glyphs)); return cache.get(k); };
    return { words, line, count: 1, broken(count) { return words.length ? breakInto(words, count, (a, b) => line(a, b).wide).map(([a, b]) => line(a, b)) : [line(0, 0)]; } };
  });
  while (paragraphs.length && !paragraphs[0].words.length) paragraphs.shift();
  while (paragraphs.length && !paragraphs.at(-1).words.length) paragraphs.pop();
  if (!paragraphs.length) return { lines: [], height: 0, stretch: 1 };
  // Broken once more wherever that puts the most ink on the board, for as long as it does (and a break or two past where it does not at first).
  const tryOut = (counts) => { const lines = paragraphs.flatMap((p, i) => p.broken(counts[i])); return { counts, lines, ...sizes(lines, width, height, layout) }; };
  // (What is read across a street is the smallest line, so that counts for as much as the ink does.)
  const worth = (t) => t.ink * Math.min(...t.s.filter((_, i) => t.lines[i].wide > 0));
  let now = tryOut(paragraphs.map(() => 1)), best = now;
  for (let missed = 0; missed < 3;) {
    const next = now.counts.flatMap((c, i) => (c < Math.min(paragraphs[i].words.length, 12) ? [tryOut(now.counts.map((v, j) => v + (i === j)))] : []));
    if (!next.length) break;
    now = next.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    if (worth(now) > worth(best)) { best = now; missed = 0; } else missed++;
  }
  let y = best.tall / 2;
  const lines = best.lines.map((l, i) => {
    const size = best.s[i], tall = l.wide > 0 ? l.high - l.low : 0.6;
    if (i) y -= LEADING * (size + best.s[i - 1]) / 2;
    const foot = y - (l.wide > 0 ? l.high : 0.6) * size;
    y -= tall * size;
    return { size, x: -(l.left + l.right) / 2 * size, y: foot, wide: l.wide * size, high: l.high, low: l.low, text: l.letters.map((c) => c.ch).join(''), letters: l.letters };
  }).filter((l) => l.wide > 0);
  const stretch = Math.min(STRETCH, Math.max(1, height / best.tall));
  return { lines, height: best.tall * stretch, stretch };
}

/** A whole number for a message, so that the same words are always written the same way. */
export const seedOf = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0) % 2147483646 + 1; };

/**
 * Draws what `layoutMessage` gave on `ctx`, whose units are the layout's with y down and the origin where the message is centered.
 * `ink` and `accent` are its colors. Lettered by hand, each letter is a little off the line, off upright and off its size.
 */
export function paintMessage(ctx, { lines, stretch }, { lettering = 'marker', ink, accent, seed = 1 }) {
  const { glyphs, by } = SIGN_LETTERINGS[lettering], rnd = random(seed), off = (most) => (rnd() - 0.5) * 2 * most, hand = by === 'hand';
  ctx.save();
  ctx.scale(1, stretch);
  for (const line of lines) {
    const drift = hand ? off(0.008) : 0;
    ctx.save();
    ctx.rotate(drift);
    for (const { ch, accent: second, x, wide, known } of line.letters) {
      const [turn, up, grow] = hand ? [off(0.028), off(0.022), 1 + off(0.03)] : [0, 0, 1];
      if (!ch.trim()) continue;
      ctx.save();
      ctx.translate(line.x + (x + wide / 2) * line.size, -(line.y + up * line.size));
      ctx.rotate(turn);
      ctx.fillStyle = second ? accent : ink;
      if (known) {
        const [, P, T] = glyphs[ch], k = line.size * grow / 1000, mid = wide * 500;
        ctx.scale(k, -k);
        ctx.translate(-mid, 0);
        ctx.beginPath();
        for (let i = 0; i < T.length; i += 3) { ctx.moveTo(P[T[i] * 2], P[T[i] * 2 + 1]); ctx.lineTo(P[T[i + 1] * 2], P[T[i + 1] * 2 + 1]); ctx.lineTo(P[T[i + 2] * 2], P[T[i + 2] * 2 + 1]); ctx.closePath(); }
        ctx.fill();
      } else {
        // (Whatever the typeface has no letter for, an emoji or another alphabet, in what the system has, set at a size a canvas can hint.)
        const k = line.size * grow / 100;
        ctx.scale(k, k);
        ctx.font = '700 128px "Arial Black", "Helvetica Neue", Arial, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(ch, 0, 0, wide * 100);
      }
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}
