/**
 * When something comes down in each move, for the sound: every foot, hand and weight that lands, and every hand that goes fast, read from the poses themselves
 * and written to `examples/full-range/src/steps.js`. Run it again when a move has changed: `node scripts/full-range/steps.mjs`.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LIST } from '../../examples/full-range/src/moves.js';
import { paceOf } from '../../examples/full-range/src/session.js';
import { createClip } from './clip.mjs';

const SHARES = 4, me = fileURLToPath(import.meta.url), share = process.argv[2] ? Number(process.argv[2]) : null, N = 48, two = (v) => Math.round(v * 100) / 100;
/** [when, 0 to 1 of the way through; what; how hard, 0 to 1] */
function stepsOf(clip, move) {
  const { bpm, cycle } = paceOf(move), each = (cycle * 60) / bpm / N, all = Array.from({ length: N }, (_, i) => clip.low(move, i / N)), out = [];
  for (const part of ['footL', 'footR', 'handL', 'handR', 'barbell', 'bellL', 'bellR', 'kettlebell']) {
    const y = all.map((a) => a[part] ?? 9), floor = Math.min(...y); if (floor > 0.035) continue; const down = y.map((v) => v < floor + 0.012 && v < 0.04);
    for (let i = 0; i < N; i++) if (down[i] && !down[(i + N - 1) % N]) {
      // How high it came from, and how fast it was coming just before.
      let top = 0; for (let k = 1; k < N && !down[(i + N - k) % N]; k++) top = Math.max(top, y[(i + N - k) % N] - floor); if (top < 0.035) continue;
      const fast = Math.max(...[1, 2, 3].map((k) => (y[(i + N - k - 1) % N] - y[(i + N - k) % N]) / each)); out.push([two(i / N), /^foot/.test(part) ? 'foot' : /^hand/.test(part) ? 'hand' : part === 'barbell' ? 'plates' : 'bell', two(Math.min(1, 0.15 + fast * 0.45))]);
    }
  }
  for (const part of ['handL', 'handR']) { const p = all.map((a) => a.hands[part]), v = p.map((q, i) => Math.hypot(...q.map((x, k) => x - p[(i + N - 1) % N][k])) / each); for (let i = 0; i < N; i++) if (v[i] > 2.6 && v[i] >= Math.max(...[1, 2, 3, 4, 5].flatMap((k) => [v[(i + N - k) % N], v[(i + k) % N] + 1e-6]))) out.push([two(i / N), 'air', two(Math.min(1, v[i] / 7))]); }
  // Two that come at once are one.
  out.sort((a, b) => a[0] - b[0]); return out.filter((e, i) => !out.slice(0, i).some((q) => q[1] === e[1] && Math.abs(q[0] - e[0]) * N * each < 0.05));
}
if (share !== null) { const clip = await createClip(), found = {}; LIST.forEach((m, i) => { if (i % SHARES === share && !m.stretch && !m.still) { const s = stepsOf(clip, m); if (s.length) found[m.id] = s; } }); console.log(JSON.stringify(found)); } else {
  const parts = await Promise.all(Array.from({ length: SHARES }, (_, i) => new Promise((done, bad) => { let said = ''; const p = spawn(process.execPath, [me, String(i)], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', (d) => { said += d; }); p.on('close', (code) => (code ? bad(new Error(`share ${i} failed`)) : done(JSON.parse(said)))); }))), all = Object.assign({}, ...parts);
  writeFileSync(new URL('../../examples/full-range/src/steps.js', import.meta.url), `/** What comes down, and when, in each move: [0 to 1 of the way through, what, how hard]. Written by scripts/full-range/steps.mjs from the poses. */\nexport const STEPS = {\n${LIST.filter((m) => all[m.id]).map((m) => `  ${m.id}: ${JSON.stringify(all[m.id]).replaceAll('"', "'").replaceAll(',', ', ')},`).join('\n')}\n};\n`);
}
