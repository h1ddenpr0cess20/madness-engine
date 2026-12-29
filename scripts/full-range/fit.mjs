/**
 * Works out how each move is put right so that nothing goes through anything, and smoothly: `node scripts/full-range/fit.mjs [ids]` writes examples/full-range/src/fits.js.
 * At each of many moments what is wrong is looked for from where the fit already is; the fit is smoothed over time; and so on, until it is both clear and smooth.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCast } from '../../examples/full-range/src/cast.js';
import { CHANNELS, nameOf, read, SCALE } from '../../examples/full-range/src/fit.js';
import { FITS } from '../../examples/full-range/src/fits.js';
import { LIST, MOVES } from '../../examples/full-range/src/moves.js';

const SHARES = 4, me = fileURLToPath(import.meta.url), args = process.argv.slice(2), share = args.find((a) => /^\d+\/\d+$/.test(a))?.split('/').map(Number), ids = args.filter((a) => !a.includes('/'));
const jobs = (ids.length ? ids.map((id) => MOVES[id]) : LIST).flatMap((m) => (m.other ? [[m, false], [m, true]] : [[m, false]]));
function fitted(cast, move, other) {
  const round = !move.stretch, N = move.still ? 1 : move.stretch ? 17 : 48, tAt = (i) => (round ? i / N : i / (N - 1)); let table = {};
  const at = (i) => { const a = (j) => (round ? ((j % N) + N) % N : Math.min(N - 1, Math.max(0, j))); return a(i); };
  for (let turn = 0; turn < 9; turn++) {
    const found = Array.from({ length: N }, (_, i) => { const from = read(table, tAt(i), round); return cast.play({ move, t: tAt(i), other, fit: from, solve: true }).map((v, c) => (Math.abs(v - from[c]) < 5e-4 ? from[c] : v)); });
    const more = found.some((f, i) => { const from = read(table, tAt(i), round); return f.some((v, c) => Math.abs(v - from[c]) * SCALE[c] > 1.5); }); if (!more) break;
    // Smoothed: wide at first, so that it starts in good time, and narrower as it gets close.
    const wide = N === 1 ? 0 : turn < 3 ? 2.2 : 1.3, W = Array.from({ length: 13 }, (_, k) => (wide ? Math.exp(-0.5 * ((k - 6) / wide) ** 2) : k === 6 ? 1 : 0)), all = W.reduce((a, b) => a + b);
    table = {}; for (let c = 0; c < CHANNELS; c++) { const v = Array.from({ length: N }, (_, i) => Math.round((W.reduce((s, w, k) => s + w * found[at(i + k - 6)][c], 0) / all) * SCALE[c])); if (v.some((q) => q)) table[c] = v; }
  }
  return table;
}
if (share) { const cast = await createCast(), out = {}; jobs.forEach(([m, other], i) => { if (i % share[1] === share[0]) out[nameOf(m, other)] = fitted(cast, m, other); }); console.log(JSON.stringify(out)); } else {
  const parts = await Promise.all(Array.from({ length: Math.min(SHARES, jobs.length) }).map((_, i, { length }) => new Promise((done, bad) => { let said = ''; const p = spawn(process.execPath, [me, ...ids, `${i}/${length}`], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', (d) => { said += d; }); p.on('close', (code) => (code ? bad(new Error(`share ${i} failed`)) : done(JSON.parse(said)))); }))), all = Object.assign({ ...FITS }, ...parts);
  const names = LIST.flatMap((m) => (m.other ? [m.id, `${m.id}~`] : [m.id])).filter((n) => all[n]);
  writeFileSync(new URL('../../examples/full-range/src/fits.js', import.meta.url), `/** Written by scripts/full-range/fit.mjs; read by fit.js. { move: { channel: [thousandths of a meter, or hundredths of a turn aside, all through it] } } */\nexport const FITS = {\n${names.map((n) => `  '${n}': ${JSON.stringify(all[n]).replaceAll('"', '')},`).join('\n')}\n};\n`);
}
