/**
 * Makes the letters: every character the lessons use, from the outlines of the typefaces to flat triangles with their edges (public/letters.json),
 * and the small type for the captions (public/fonts). The typefaces are Dela Gothic One, Noto Sans SC Black and Onest, from Google Fonts (SIL OFL).
 *
 *     node scripts/letters.mjs
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import earcut from 'earcut';
import opentype from 'opentype.js';
import { LANGUAGES, TOPICS, WORDS } from '../src/lessons.js';

const STEPS = 5, INSET = 0.014, get = (url, agent) => execFileSync('curl', ['-sS', '-f', '--retry', '3', '-A', agent, url], { maxBuffer: 1e8 });
const MODERN = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36', OLD = 'Mozilla/4.0';
const css = (family, chars, agent) => get(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}&text=${encodeURIComponent(chars)}`, agent).toString();
const set = (...texts) => [...new Set(texts.flat(3).join(''))].filter((c) => c.trim()).sort().join('');
const { zh, ...rest } = LANGUAGES;
const latin = set(Object.values(rest).map((l) => [l.name, l.words, l.lines, l.calls]), WORDS.map((w) => w[1]), 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,’'), han = set(zh.name, zh.words, zh.lines, zh.calls);

function face(family, chars) {
  const url = css(family, chars, OLD).match(/url\((https:[^)]+)\)/)[1], file = get(url, OLD);
  return opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
}
const area = (p) => p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0) / 2;
const holds = (p, [x, y]) => { let inside = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside; return inside; };

/** A character's outlines as rings of points, in ems. */
function rings(glyph, em) {
  const out = []; let ring = [], at = [0, 0];
  const go = (x, y) => { at = [x, y]; ring.push([x / em, y / em]); };
  for (const c of glyph.path.commands) {
    if (c.type === 'M') { if (ring.length > 2) out.push(ring); ring = []; go(c.x, c.y); } else if (c.type === 'L') go(c.x, c.y);
    else if (c.type === 'Q') { const [x, y] = at; for (let i = 1; i <= STEPS; i++) { const t = i / STEPS, u = 1 - t; go(u * u * x + 2 * u * t * c.x1 + t * t * c.x, u * u * y + 2 * u * t * c.y1 + t * t * c.y); } }
    else if (c.type === 'C') { const [x, y] = at; for (let i = 1; i <= STEPS; i++) { const t = i / STEPS, u = 1 - t; go(u ** 3 * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x, u ** 3 * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y); } }
  }
  if (ring.length > 2) out.push(ring);
  return out.map((p) => p.filter((q, i) => { const r = p[(i + 1) % p.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 0.002; })).filter((p) => p.length > 2 && Math.abs(area(p)) > 1e-5);
}
/** The same ring, `d` in from its edge, for the bevel. */
function inset(ring, d) {
  const n = ring.length, unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  return ring.map((p, i) => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], u = unit(p[0] - a[0], p[1] - a[1]), v = unit(b[0] - p[0], b[1] - p[1]), m = unit(-u[1] - v[1], u[0] + v[0]), k = Math.min(2, 1 / Math.max(0.3, -m[0] * u[1] + m[1] * u[0]));
    return [p[0] + m[0] * d * k, p[1] + m[1] * d * k];
  });
}
const round = (v) => Math.round(v * 1000), letters = {};
function add(font, chars) {
  for (const c of chars) {
    const glyph = font.charToGlyph(c); if (!glyph.index) { console.warn('no outline for', c); continue; }
    let list = rings(glyph, font.unitsPerEm); if (!list.length) continue;
    // The largest goes round the letter; what goes the other way is a hole in whichever holds it. Solid is to the left, all round.
    const way = Math.sign(area(list.reduce((a, b) => (Math.abs(area(a)) > Math.abs(area(b)) ? a : b)))); if (way < 0) list = list.map((p) => p.reverse());
    const solid = list.filter((p) => area(p) > 0), holes = list.filter((p) => area(p) < 0), points = [], insets = [], ends = [], faces = [];
    for (const outer of solid) {
      const mine = [outer, ...holes.filter((h) => holds(outer, h[0]) && !solid.some((s) => s !== outer && holds(outer, s[0]) && holds(s, h[0])))], base = points.length, flat = [], starts = [];
      for (const [i, ring] of mine.entries()) { if (i) starts.push(flat.length / 2); const inn = inset(ring, INSET); points.push(...ring); insets.push(...inn); flat.push(...inn.flat()); ends.push(points.length); }
      faces.push(...earcut(flat, starts).map((i) => i + base));
    }
    letters[c] = { a: round(glyph.advanceWidth / font.unitsPerEm), p: points.flat().map(round), q: insets.flat().map(round), e: ends, f: faces };
  }
}
add(face('Dela Gothic One', latin), latin); const both = [...han].filter((c) => !letters[c]); 
// (Chinese has a face of its own: a few of its characters are written otherwise in Japan.)
const chinese = {}, japanese = { ...letters }; for (const c of han) delete letters[c]; add(face('Noto Sans SC:wght@900', han), han); for (const c of han) { chinese[c] = letters[c]; if (japanese[c]) letters[c] = japanese[c]; else delete letters[c]; }
writeFileSync(new URL('../public/letters.json', import.meta.url), JSON.stringify({ letters, zh: chinese }));
const small = set(latin, Object.values(LANGUAGES).map((l) => [l.name, l.words, l.lines, l.calls, l.spoken ?? '', l.say ?? '']), TOPICS.map((t) => t.en), '0123456789.,?!’\'"-–·/:()') + ' ';
const latinOnly = [...small].filter((c) => c.codePointAt(0) < 0x3000).join('');
writeFileSync(new URL('../public/fonts/text.woff2', import.meta.url), get(css('Onest:wght@600', latinOnly, MODERN).match(/url\((https:[^)]+)\)/)[1], MODERN));
console.log(Object.keys(letters).length, 'letters', han.length, 'han', both.length);
