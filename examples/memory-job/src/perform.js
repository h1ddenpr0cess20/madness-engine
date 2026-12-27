/** Plays what is written (tune.js) from beat `a` up to `b`: `when` gives the time of a beat, `SECOND` is how long one lasts. */
import { compose } from './tune.js';

const bars = new Map();
/** The bar from beat `b`, written once for as long as nothing in it changes. */
function barOf(score, b, music) { const s = score.sceneAt(b), id = `${score.seed} ${b} ${s.id} ${s.to} ${s.lands.length} ${music}`; let bar = bars.get(id); if (!bar) { if (bars.size > 6) bars.delete(bars.keys().next().value); bars.set(id, (bar = compose(score, b, music))); } return bar; }
export function perform(desk, score, a, b, when, SECOND, music) {
  // (Air is heard before what it belongs to, and so is begun early.)
  const early = 0.25 / SECOND;
  for (let bar = Math.floor(a / 4) * 4; bar < b + early; bar += 4) for (const [x, what, p] of barOf(score, bar, music)) {
    const lead = p.before ? p.before / SECOND : 0, from = x - lead; if (from < a || from >= b) continue;
    const long = p.until !== undefined ? undefined : p.long !== undefined ? p.long * SECOND : undefined;
    // A breath ends where it is told to, however long it takes.
    desk.play(what, when(from) + (p.until !== undefined ? Math.max(0, (p.until - (x - bar)) * SECOND - 1.6) : 0), { ...p, long });
    if (what === 'smack' && p.k > 0.9) desk.duck(when(x), Math.min(0.5, 0.35 * p.k)); if (what === 'boom') desk.duck(when(x), 0.45);
  }
}
