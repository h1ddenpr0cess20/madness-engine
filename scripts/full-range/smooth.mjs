/**
 * Whether he moves smoothly: `node scripts/full-range/smooth.mjs [ids] [0/4, a share of them]` goes through every move at 60 frames a second and says where a joint
 * jumps. What is measured is how far each is from where the frames on either side of it say it should be, in millimeters.
 */
import { createCast } from '../../examples/full-range/src/cast.js';
import { breathing } from '../../examples/full-range/src/film.js';
import { LIST, MOVES } from '../../examples/full-range/src/moves.js';
import { paceOf } from '../../examples/full-range/src/session.js';

const POSED = Symbol('posed'), JOINTS = ['head', 'hips', ...['L', 'R'].flatMap((S) => ['fore', 'hand', 'middle2', 'shin', 'foot', 'toes'].map((n) => n + S))];
export async function createSmooth() {
  const cast = await createCast(), k = cast.man.skeleton, rest = JOINTS.map((n) => [n, k.pivots[k.index.get(n)]]);
  // Only his bones are looked at, so each pose is left as soon as they are where they go, before his skin and clothes are bent to them, which is nearly all the work.
  const { pose } = cast.man; cast.man.pose = (state) => { try { pose({ ...state, settle() { throw POSED; } }); } catch (e) { if (e !== POSED) throw e; } };
  const where = (move, t, other) => { cast.play({ move, t, other }); return rest.map(([n, p]) => [...k.point(n, p)]); };
  /** The worst jump of `move`: { by (mm), joint, t }. `skip` frames are left out between those tried. */
  function worst(move, { other = false, stride = 1 } = {}) {
    const { bpm, cycle } = paceOf(move), beats = move.stretch ? 24 : cycle, frames = Math.round((beats * 3600) / bpm), at = (i) => where(move, move.stretch ? breathing((i * bpm) / 3600, cycle).t : (((i / frames) % 1) + 1) % 1, other); let out = { by: 0 };
    if (move.still) return out;
    if (stride === 1) { const all = Array.from({ length: frames }, (_, i) => at(i)); for (let i = 0; i < frames; i++) { if (move.stretch && (!i || i === frames - 1)) continue; judge(all[(i + frames - 1) % frames], all[i], all[(i + 1) % frames], i); } } else for (let i = 1; i < frames - 1; i += stride) judge(at(i - 1), at(i), at(i + 1), i);
    function judge(a, b, c, i) { rest.forEach(([n], j) => { const by = 1000 * Math.hypot(...[0, 1, 2].map((q) => a[j][q] - 2 * b[j][q] + c[j][q])); if (by > out.by) out = { by, joint: n, t: i / frames }; }); }
    return out;
  }
  return { cast, worst };
}
if (process.argv[1]?.endsWith('smooth.mjs')) {
  const { worst } = await createSmooth(), share = process.argv.find((a) => /^\d+\/\d+$/.test(a))?.split('/').map(Number), ids = process.argv.slice(2).filter((a) => !a.includes('/'));
  for (const m of (ids.length ? ids.map((id) => MOVES[id]) : LIST).filter((_, i) => !share || i % share[1] === share[0])) { const w = worst(m); if (w.by > 6) console.log(`${w.by.toFixed(1).padStart(6)} mm  ${m.id.padEnd(13)} ${w.joint} at ${w.t.toFixed(2)}`); }
}
