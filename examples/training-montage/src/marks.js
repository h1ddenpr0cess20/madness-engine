/** What is drawn over him by hand when something lands: bursts, rings, sweeps, sweat. All of it hangs in his space, so it goes with the camera, and all of it dies away. */
import { sunburst } from './captain.js';
import { hash, mix } from './montage.js';
import { BPM } from './score.js';

const TAU = 2 * Math.PI, SECOND = 60 / BPM;
/** A line through `points` ([x, y]), `wide` in its middle and nothing at its ends. */
function taper(g, points, wide, skew = 0.5) {
  if (points.length < 3 || points.some((p) => !p)) return;
  const out = points.map(([x, y], i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = i / (points.length - 1), w = (wide / 2) * Math.sin(Math.PI * u ** (Math.log(0.5) / Math.log(skew))); return [x, y, (-(b[1] - a[1]) / l) * w, ((b[0] - a[0]) / l) * w]; });
  g.beginPath(); out.forEach(([x, y, a, b], i) => (i ? g.lineTo(x + a, y + b) : g.moveTo(x + a, y + b))); out.reverse().forEach(([x, y, a, b]) => g.lineTo(x - a, y - b)); g.fill();
}

/** Points between `points`, on a smooth curve through them. */
const bend = (p) => (p.some((q) => !q) ? p : p.flatMap((b, i) => { const a = p[i - 1] ?? b, c = p[i + 1], d = p[i + 2] ?? c; return c ? [0, 0.25, 0.5, 0.75].map((u) => b.slice(0, 2).map((_, x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * u + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * u * u + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * u ** 3))) : [b]; }));
/** A drop flying from `b` to `a`, round in front and drawn out behind. */
function drop(g, b, a, r, color, edge, unit) {
  if (!a || !b || r < 0.3) return;
  const way = Math.atan2(a[1] - b[1], a[0] - b[0]), tail = r * 1.8 + Math.min(r * 2.2, Math.hypot(a[0] - b[0], a[1] - b[1]));
  g.save(); g.translate(a[0], a[1]); g.rotate(way); g.beginPath(); g.moveTo(-tail, 0); g.quadraticCurveTo(-r * 0.9, -r * 0.35, -r * 0.35, -r * 0.94); g.arc(0, 0, r, -1.93, 1.93); g.quadraticCurveTo(-r * 0.9, r * 0.35, -tail, 0); g.closePath();
  g.lineWidth = 3 * unit; g.lineJoin = 'round'; g.strokeStyle = edge; g.stroke(); g.fillStyle = color; g.fill(); g.restore();
}

export function drawMarks(g, { to, beat, seed, lands, state, captain, colors, amount, unit }) {
  if (!amount) return;
  const { cream, clay, black } = colors, blows = state.blows ?? [];
  for (const e of lands) {
    const s = (beat - e.beat) * SECOND, mine = e.move ? state.drill === 'bag' || state.drill === 'finish' : state.drill === { foot: 'run' }[e.kind] || state.drill === e.kind;
    if (!mine || (state.drill === 'bag' && !blows.some((b) => b.beat === e.beat))) continue;
    if (e.move) {
      const big = e.kind === 'finish', p = captain.contact(big ? [{ ...e, beat: 0 }] : blows, big ? { ...e, beat: 0 } : e), q = to(p);
      if (!q) continue;
      // The sweep of the fist or foot, in the last of its swing: gone as it lands.
      if (s > -0.08 && s < 0.02 && !state.hold) {
        const way = captain.path(e.move), end = way.at(-1), n = Math.max(3, Math.round(way.length * (1 + Math.min(0, s) / 0.12)));
        g.fillStyle = cream; taper(g, bend(way.slice(0, n).map((w) => to(w.map((v, i) => v - end[i] + p[i])))), 0.075 * q[2] * e.force, 0.75);
      }
      if (e.air || s < 0 || s > (big ? 0.8 : 0.3)) continue;
      const life = big ? 0.8 : 0.3, u = s / life, r = Math.min(q[2] * (big ? 1.15 : 0.5) * (0.5 + 0.5 * e.force), (big ? 1200 : 420) * unit) * (0.55 + 0.45 * u ** 0.4), turn = seed * 1.3;
      // Slivers of cut paper, three sheets of it, flying out from where it landed: pointed at both ends.
      // (None across his face.)
      const eyes = to(captain.where('head')), at = eyes ? Math.atan2(eyes[1] - q[1], eyes[0] - q[0]) : 0, off = (a) => Math.abs(Math.atan2(Math.sin(a - at), Math.cos(a - at)));
      const n = big ? 21 : 13, hole = r * mix(0.12, 0.95, u ** 0.7);
      for (const [far, wide, color] of [[1.08, 1.9, black], [1, 1.15, cream], [0.8, 0.45, clay]]) {
        g.fillStyle = color; g.beginPath();
        for (let i = 0; i < n; i++) {
          const a = turn + ((i + 0.6 * (hash(i + seed * 3) - 0.5)) / n) * TAU, long = r * (0.6 + 0.7 * hash(i * 5 + seed)) * (1 - 0.75 * u), in_ = hole + long * (1 - far) * 0.5, out = hole + long * far, mid = mix(in_, out, 0.3), w = (0.028 * long + 0.008 * r) * wide * (1 - u) ** 0.7;
          if (w < 0.9 * unit * wide || off(a) < (big ? 0.5 : 0.2)) continue;
          const c = Math.cos(a), d = Math.sin(a); g.moveTo(q[0] + c * in_, q[1] + d * in_); g.lineTo(q[0] + c * mid - d * w, q[1] + d * mid + c * w); g.lineTo(q[0] + c * out, q[1] + d * out); g.lineTo(q[0] + c * mid + d * w, q[1] + d * mid - c * w); g.closePath();
        }
        g.fill();
      }
      // Sweat, off his brow.
      const head = captain.where('head');
      for (let i = 0; i < (big ? 22 : 8); i++) {
        const v = [(hash(i + e.beat) - 0.5) * 3, 1 + 2 * hash(i * 3 + e.beat), (hash(i * 7 + e.beat) - 0.3) * 2.6], a = s + 0.02, w = (x) => to(head.map((c, j) => c + (0.1 + 0.05 * hash(i)) * v[j] + v[j] * x - (j === 1 ? 4.9 * x * x : 0)));
        drop(g, w(a), w(a + 0.02), 0.0045 * q[2] * (0.6 + 0.8 * hash(i + 2)) * (1 - u) ** 0.5, cream, black, unit);
      }
    } else if (s >= 0 && s < 0.32) {
      // A foot, a fist or the rope on a floor that is not there: rings going out along it.
      const u = s / 0.32, spots = e.kind === 'push' ? (state.one ? ['fistR'] : ['fistL', 'fistR']) : e.kind === 'rope' ? [null] : e.kind === 'squat' ? ['footL', 'footR'] : [Math.round(e.beat * 2) % 2 ? 'footR' : 'footL'];
      for (const spot of spots) {
        const c = spot ? captain.where(spot) : [0, 0, 0]; c[1] = 0;
        if (e.kind === 'foot') { c[0] = spot === 'footL' ? 0.09 : -0.09; c[2] = 0.12; }
        for (let j = 0; j < 2; j++) {
          // (Cut from the floor itself, so that they lie on it.)
          const r = (e.kind === 'rope' ? 0.4 : 0.17) * (1 + 1.6 * u ** 0.6 + 0.4 * j), n = 3, w = 0.045 * (1 - u) * (0.5 + e.force) * (j ? 0.7 : 1);
          g.fillStyle = j ? clay : cream;
          for (let i = 0; i < n; i++) {
            const a0 = ((i + hash(i + e.beat * 3 + j * 9) * 0.5) / n) * TAU, len = (TAU / n) * 0.66, edge = (m, side) => { const q = m / 24, a = a0 + q * len, o = r + side * w * Math.sin(Math.PI * q); return to([c[0] + Math.cos(a) * o, 0, c[2] + Math.sin(a) * o]); };
            const line = [...Array.from({ length: 25 }, (_, m) => edge(m, 1)), ...Array.from({ length: 25 }, (_, m) => edge(24 - m, -1))];
            if (line.some((q) => !q)) continue;
            g.beginPath(); line.forEach(([x, y], m) => (m ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill();
          }
        }
      }
    }
  }
}

/** Behind him: the burst from the bag, grown to the size of the page. */
export function drawBehind(g, W, H, plan, beat, colors) {
  const long = Math.hypot(W, H);
  if (plan.rays) {
    const s = (beat - plan.at.from) * SECOND, life = Math.min(1, s / 0.09), n = 26; g.save(); g.translate(W * (plan.rays === 1 ? 0.36 : 0.5), H * 0.46); g.rotate(s * 0.05); g.fillStyle = colors.ray;
    for (let i = 0; i < n; i++) { const a = ((i + 0.5 * hash(i)) / n) * TAU, w = 0.05 + 0.05 * hash(i + 9), from = mix(1, 0.16 + 0.1 * hash(i + 4), life) * long * 0.6; g.beginPath(); g.moveTo(Math.cos(a) * from, Math.sin(a) * from); g.lineTo(Math.cos(a - w) * long, Math.sin(a - w) * long); g.lineTo(Math.cos(a + w) * long, Math.sin(a + w) * long); g.fill(); }
    g.restore();
  }
  if (plan.sunrise !== undefined) { const u = 1 - (1 - Math.min(1, plan.sunrise * 2.2)) ** 3; g.fillStyle = colors.rise; sunburst(g, W / 2, H * mix(1.3, 0.47, u), Math.min(W, H) * 0.82, beat * 0.06, 16, 0.34); }
  if (plan.sun) { const r = Math.min(W, H) * (W < H ? 0.185 : 0.142) * (1 + 0.05 * Math.exp(-(beat % 0.5) * 5)); g.fillStyle = colors.sun; sunburst(g, W / 2, H / 2, r, plan.turn * 1.0 + beat * 0.1, 12, 0.3); }
}
