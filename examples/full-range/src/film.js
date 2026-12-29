/** The picture, worked out from the time alone: `draw(t)` draws that moment of the sessions, whatever was drawn before. */
import { fit, keyOf } from './camera.js';
import { createCast } from './cast.js';
import { createDirector } from './director.js';
import { worked } from './moves.js';
import { createPoster, PAGES } from './press.js';
import { inkOf } from 'madness-engine/print';
import { createSessions } from './session.js';
import { clamp, ease, hash, mix, smooth, TAU } from './util.js';

const FONT = '"Archivo Variable", "Helvetica Neue", Helvetica, Arial, sans-serif';
/** How much is done to it. */
export const AMOUNTS = { calm: { trippy: false, knock: 0, rings: 2.4, flow: 0.12, swap: false }, poster: { trippy: true, knock: 1, rings: 3, flow: 0.3, swap: false }, fried: { trippy: true, knock: 2.2, rings: 5, flow: 0.9, swap: true } };
const OTHER = { sky: 'sun', leaf: 'lilac', silver: 'deep', deep: 'silver', lilac: 'leaf', sun: 'sky' };
const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s)) % 60).padStart(2, '0')}`;

/** How a stretch goes at `beat` of it: into it, then a little further with every breath out. { t, breath (0 out, 1 in), inward } */
export function breathing(beat, cycle = 12) {
  const at = ((beat % cycle) + cycle) % cycle, inward = at < 5, breath = inward ? ease(at / 5) : 1 - ease((at - 5) / (cycle - 5));
  return { breath, inward, t: smooth(0, 7, beat) * (0.9 + 0.07 * smooth(0, 30, beat) + 0.03 * (1 - breath)) };
}

export async function createFilm(canvas, { sessions = createSessions({}, 1), seconds = 60, direct = createDirector(), words = null } = {}) {
  const cast = await createCast(), press = createPoster(), g = canvas.getContext('2d', { alpha: false }), sheet = () => { const c = document.createElement('canvas'); return { c, g: c.getContext('2d') }; }, cel = sheet(), shades = [sheet(), sheet()], kept = new Map();
  press.canvas.addEventListener('webglcontextlost', () => globalThis.dispatchEvent(new Event('film-lost')));
  let marks = null, was = '', state = '', amount = 'poster', held = 'director';

  function text(ink, words, x, y, size, { weight = 600, width = Infinity, lead = 1.02, align = 'left', most = 3, up = false, alpha = 1 } = {}) {
    g.font = `${weight} ${size}px ${FONT}`; g.letterSpacing = `${size > 40 ? -0.022 * size : 0}px`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = ink; g.globalAlpha = alpha;
    const lines = []; let line = ''; for (const w of String(words).split(' ')) { const more = line ? `${line} ${w}` : w; if (line && g.measureText(more).width > width) { lines.push(line); line = w; } else line = more; } lines.push(line);
    const show = lines.slice(0, most), from = up ? y - (show.length - 1) * size * lead : y; show.forEach((l, i) => { if (marks) marks.push([x, x + g.measureText(l).width, from + i * size * lead - size * 0.76, from + i * size * lead + size * 0.2]); else g.fillText(l, x, from + i * size * lead); }); g.globalAlpha = 1; return from + show.length * size * lead;
  }
  /** As big as will go in `w`, in no more than `most` lines and no bigger than `size`. */
  function sized(words, w, size, weight, most) { for (let s = size; s > 12; s *= 0.94) { g.font = `${weight} ${s}px ${FONT}`; g.letterSpacing = `${-0.022 * s}px`; let n = 1, line = ''; let ok = true; for (const q of words.split(' ')) { const more = line ? `${line} ${q}` : q; if (g.measureText(q).width > w) ok = false; if (line && g.measureText(more).width > w) { n++; line = q; } else line = more; } if (ok && n <= most) return s; } return 12; }

  /** Him, as he is at `beat` of `seg` (or at `at` of its move), on the scene. Returns how hard he is at it, 0 to 1. */
  function act(seg, beat, at) {
    const { move, other, kind, cycle, beats } = seg; let t = 0, face = 'neutral', much = 1, pull = 0, breath = 0, idle = null, works = move?.works;
    const blinks = beat * (60 / seg.bpm), slot = Math.floor(blinks / 3.1), when = 3.1 * slot + 1 + 1.6 * hash(slot, seg.seed), blink = Math.max(0, 1 - Math.abs(blinks - when) / 0.09);
    if (!move) { idle = beat * (60 / seg.bpm); if (kind === 'done') { face = 'smile'; much = 0.8; } works = kind === 'done' ? Object.fromEntries(Object.entries(seg.loads).map(([m, v]) => [m, clamp(v / Math.max(1, ...Object.values(seg.loads)))])) : {}; pull = 0.5; }
    else if (move.stretch) {
      if (at !== undefined) t = at; else if (kind === 'hold') { const b = breathing(beat, cycle); t = b.t; breath = b.breath; pull = 0.4 + 0.6 * (1 - b.breath); face = 'relief'; much = 0.55 * smooth(4, 12, beat); } else { const u = beats - 5; t = seg.change ? 0 : smooth(0, u * 0.45, beat) * (1 - smooth(u * 0.62, u, beat)); pull = t; }
    } else {
      const going = kind === 'work' ? beat : Math.min(0, beat - (beats - 4)), turns = seg.change ? 0 : going / cycle; t = at ?? ((turns % 1) + 1) % 1;
      const w = move.half ? t * 2 : t; pull = move.still ? 0.75 + 0.25 * Math.sin(beat * TAU / 8) : 0.5 - 0.5 * Math.cos(w * TAU);
      if (kind === 'work') { const far = beat / beats; face = move.kind === 'mobility' || move.desk || move.kind === 'hands' ? 'neutral' : 'strain'; much = (0.12 + 0.75 * far * far) * (0.45 + 0.55 * pull); }
      if (move.id === 'eyes') { face = 'relief'; much = 0.4; }
    }
    const now = JSON.stringify([move?.id, other, t, face, much, blink, idle, breath, kind === 'done']);
    if (now !== state) { cast.play({ move, t, other, face, much, blink: Math.max(blink, 0), idle, breath, works }); state = now; }
    return pull;
  }

  function draw(T, o = {}) {
    ({ amount, held } = { amount, held, ...o });
    const a = AMOUNTS[amount], W = canvas.width, H = canvas.height, aspect = W / H, seg = sessions.at(T), into = T - seg.at, beat = Math.min(seg.beats - 1e-4, (into * seg.bpm) / 60), plan = direct(seg, beat, { aspect, trippy: a.trippy, held });
    const page = plan.trippy || (a.swap && hash(seg.seed, plan.from) < 0.5) ? OTHER[seg.page] : seg.page, P = PAGES[page], { move } = seg, tall = plan.room.tall, u = tall ? W / 620 : Math.min(W / 1600, H / 900), left = seg.beats - beat, flow = beat * a.flow, on = seg.kind === 'work' || seg.kind === 'hold';
    // The page is nudged a little as each repetition lands.
    const land = on && !move.stretch && !move.still ? Math.exp(-(((beat % (seg.cycle / (move.half ? 2 : 1))) * 60) / seg.bpm) / 0.09) : seg.kind === 'ready' && plan.trippy ? Math.exp(-(((beat % 1) * 60) / seg.bpm) / 0.09) * 0.5 : 0, zoom = 1 + 0.006 * a.knock * land;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = P.paper; g.fillRect(0, 0, W, H);

    // ——— Behind him.
    const man = plan.room.man, cx = W * (man.x + man.w / 2), cy = H * (man.y + man.h * 0.52);
    if (words) words.behind?.({ g, text, sized, W, H, u, P, plan, seg, beat, T });
    else if (seg.kind === 'hold' || move?.id === 'eyes') {
      const { breath } = breathing(beat, 12), r = Math.min(W * man.w, H * man.h) * mix(0.3, 0.56, breath); g.fillStyle = P.big; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
      g.strokeStyle = P.big; g.lineWidth = 7 * u; for (let i = 1; i < 4; i++) { g.globalAlpha = 1 - i * 0.27; g.beginPath(); g.arc(cx, cy, r + (i * 34 + 10 * breath * i) * u, 0, TAU); g.stroke(); } g.globalAlpha = 1;
    } else if (on || (seg.kind === 'ready' && !seg.change)) {
      const secs = Math.ceil(((left * 60) / seg.bpm) - 1e-3), last = seg.kind === 'ready' && left <= 3, turns = Math.floor(beat / seg.cycle) + 1, num = last ? Math.ceil(left) : seg.timed || !on ? secs : move.half ? Math.min(seg.reps, Math.floor(beat / (seg.cycle / 2)) + 1) : turns, words = String(num);
      if (on || left <= Math.max(12, seg.beats * 0.5)) { const size = tall ? Math.min(W * 0.92 / (words.length * 0.6), H * 0.5) : Math.min(H * 1.02, (W * 0.62) / (words.length * 0.58)); text(last ? P.hot[1] : P.big, words, tall ? W / 2 : W * 0.66, (tall ? H * 0.62 : H * 0.5) + size * 0.36, size, { weight: 720, align: 'center' }); }
    }
    if (seg.kind === 'done') { g.fillStyle = P.big; g.beginPath(); g.arc(cx, cy, Math.min(W * man.w, H * man.h) * 0.6, 0, TAU); g.fill(); }

    // ——— Him.
    if (cel.c.width !== W || cel.c.height !== H) { cel.c.width = W; cel.c.height = H; kept.clear(); }
    const bust = Boolean(move?.focus && !/^shin/.test(move.focus)) && ['plain', 'round', 'low', 'high', 'hero'].includes(plan.name), seen = cast.seenOf(move, Boolean(seg.other)), tricks = plan.effect, to = tricks ? cel.g : g; if (tricks) { to.setTransform(1, 0, 0, 1, 0, 0); to.clearRect(0, 0, W, H); }
    if (tricks === 'tunnel' || plan.scene !== was) state = ''; was = plan.scene; let live = null;
    function put(v, flat = null) {
      const of = v.of === 'all' && bust ? 'bust' : v.of, view = fit(seen[of], { ...v, aspect, ...(v.echo !== undefined && { rect: v.rect }), rect: of === 'all' || !v.rect.low ? v.rect : { ...v.rect, low: false } });
      view.k *= zoom; cast.floor.visible = view.at[1] > 0.03 && view.fov < 50 && !flat && tricks !== 'mirror'; cast.scene.updateMatrixWorld?.(true);
      const pull = act(seg, beat, v.at); live = view; if (tricks === 'tunnel') cast.props.mat.group.visible = false;
      return press.print(cast.scene, view, W, H, { page, flow, pull, rings: a.rings, key: keyOf(view), flat, middle: [view.look[0], Math.min(0.9, view.look[1]), view.look[2]] });
    }
    // A close-up is a picture of its own on the page, beside the words and not behind them.
    const pane = plan.panel ? (tall ? [0, H * 0.265, W, H * (plan.views.length > 1 ? 0.415 : 0.58)] : [W * 0.355, 0, W * (plan.views.length > 1 ? 0.395 : 0.645), H - 62 * u]) : null;
    for (const [i, v] of plan.views.entries()) {
      if (pane && i === 0) { g.fillStyle = P.big; g.fillRect(...pane); g.save(); g.beginPath(); g.rect(...pane); g.clip(); g.drawImage(put(v), 0, 0); g.restore(); continue; }
      if (v.echo === undefined) { to.drawImage(put(v), 0, 0); continue; }
      // What stands still is printed once.
      const key = `${plan.scene}/${v.echo}/${v.at}/${page}/${W}x${H}`; if (!kept.has(key)) { if (kept.size > 5) kept.delete(kept.keys().next().value); const s = sheet(); s.c.width = W; s.c.height = H; s.g.drawImage(put(v, v.full ? null : inkOf(P.fall)), 0, 0); kept.set(key, s.c); }
      g.drawImage(kept.get(key), 0, 0);
    }
    for (let i = 1; i < (plan.copies ?? 1); i++) { const step = tall ? [0, -H * 0.27] : [W * 0.215, 0]; if (plan.views.length === 1) g.drawImage(press.canvas, 0, 0, W, H, step[0] * i, step[1] * i, W, H); }
    if (tricks) {
      const { c } = cel, place = (img, x, y, turn, k, flip = 1) => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(k * flip, k); g.translate(-x, -y); g.drawImage(img, 0, 0); g.restore(); };
      const [mx, my] = [W * plan.middle[0], H * plan.middle[1]];
      if (tricks === 'hall') for (let i = 8; i >= 0; i--) place(c, mx, my, 0, 0.74 ** i);
      if (tricks === 'mirror') for (const flip of [1, -1]) place(c, mx, my, 0, 1, flip);
      if (tricks === 'wheel') for (let i = 0; i < 6; i++) place(c, mx, my, plan.turn + (i / 6) * TAU, 1);
      if (tricks === 'tunnel') {
        // Himself inside himself, coming at you: only his outline, in two colors by turns, and in the middle the man. (Printed large, and made small.)
        const v = plan.views[0], big = Math.min(plan.middle[0], 1 - plan.middle[0], 0.42) / (v.rect.w / 2), k = Math.min(big, 0.47 / (v.rect.h / 2)), rect = { x: plan.middle[0] - (v.rect.w * k) / 2, y: 0.5 - (v.rect.h * k) / 2, w: v.rect.w * k, h: v.rect.h * k };
        [P.big, P.shirt[1]].forEach((color, i) => { const s = shades[i]; if (s.c.width !== W || s.c.height !== H) { s.c.width = W; s.c.height = H; } else s.g.clearRect(0, 0, W, H); s.g.drawImage(put({ ...v, rect }, inkOf(color)), 0, 0); });
        const f = plan.count / 2, n = Math.floor(f), q = f - n; for (let i = 7; i >= 0; i--) { g.save(); g.translate(mx, my); g.rotate(plan.side * 0.05 * (i + q)); const z = 1.34 ** (i + q + 0.15) / k; g.scale(z, z); g.translate(-mx, -H / 2); g.drawImage(shades[(i + n) % 2].c, 0, 0); g.restore(); } g.drawImage(c, 0, 0);
      }
    }

    if (words) { words.front({ g, text, sized, W, H, u, P, plan, seg, beat, T }); return { ...plan, paper: P.paper, ink: P.ink, seg, beat, view: live }; }

    // ——— The words, on a piece of the paper where the page behind them is busy.
    const M = tall ? 24 * u : 58 * u, wide = tall ? W - 2 * M : W * 0.3, ink = P.ink, write = () => {
      let y = tall ? 44 * u : 70 * u;
    if (seg.kind === 'intro' || seg.kind === 'done') {
      const w = tall ? W - 2 * M : W * 0.4, s = sized(seg.title, w, (tall ? 104 : 170) * u, 640, 4), session = sessions.session(T);
      let q = text(ink, seg.title, M, (tall ? 50 : 60) * u + s * 0.74, s, { weight: 640, width: w, lead: 0.94 });
      const say = seg.kind === 'intro' ? [`${Math.round(session.long / 60)} minutes, ${seg.count} rounds`, `Starts in ${Math.ceil((left * 60) / seg.bpm)}`] : [`${seg.minutes} minutes${seg.reps ? `, ${seg.reps} reps` : ''}`, `Worked: ${Object.entries(seg.loads).sort((p, r) => r[1] - p[1]).slice(0, 4).map(([m]) => worked({ works: { [m]: 1 } })[0]).join(', ')}`, `Water. A new one in ${Math.ceil((left * 60) / seg.bpm)}`];
      q += 6 * u; for (const l of say) q = text(ink, l, M, q, (tall ? 24 : 34) * u, { weight: 500, width: w, lead: 1.25 });
    } else {
      const label = seg.kind === 'ready' ? (seg.change ? 'Switch sides' : seg.sets > 1 && seg.set > 1 ? `Rest. Next, set ${seg.set} of ${seg.sets}` : 'Next') : `${seg.title}, ${seg.index + 1} of ${seg.count}${seg.sets > 1 ? `, set ${seg.set} of ${seg.sets}` : ''}`;
      y = text(ink, label, M, y, (tall ? 20 : 25) * u, { weight: 500, width: wide }); const s = sized(move.name, wide, (tall ? 62 : 92) * u, 640, tall ? 2 : 4);
      y = text(ink, move.name, M, y + s * 0.62, s, { weight: 640, width: wide, lead: 0.96, most: 4 });
      const lines = [...move.cues, `Easier: ${low(move.easier)}`, ...move.cues, `Harder: ${low(move.harder)}`, `Not like this: ${low(move.wrong)}`], turn = Math.floor(into / 5.2), cue = seg.change ? 'The other side now' : seg.kind === 'ready' ? move.cues[Math.min(move.cues.length - 1, Math.floor(into / 4) % move.cues.length)] : seg.kind === 'hold' && turn % 3 === 2 ? (breathing(beat).inward ? 'Breathe in' : 'Breathe out, and sink') : lines[turn % lines.length];
      text(ink, cue, M, y + (tall ? 6 : 14) * u, (tall ? 26 : 35) * u, { weight: 480, width: wide, lead: 1.14, most: 4 });
      // Below: how far along, and what it is for.
      const base = tall ? H - 46 * u : H - 74 * u, secs = (left * 60) / seg.bpm, count = seg.kind === 'ready' ? `${clock(secs + 0.99)}` : seg.timed ? clock(secs + 0.99) : `${move.half ? Math.min(seg.reps, Math.floor(beat / (seg.cycle / 2)) + 1) : Math.floor(beat / seg.cycle) + 1} of ${seg.reps}`;
      const size = (tall ? 46 : 74) * u, side = seg.twice || seg.change ? (seg.other ? 'Side two' : 'Side one') : null, names = worked(move).slice(0, 3);
      text(ink, count, M, base, size, { weight: 640 }); g.font = `640 ${size}px ${FONT}`;
      const over = base - size * 0.98; let x = M; if (names.length) { g.fillStyle = P.hot[1]; g.beginPath(); g.arc(x + 9 * u, over - 8 * u, 9 * u, 0, TAU); g.fill(); g.fillStyle = P.hot[2]; g.beginPath(); g.arc(x + 9 * u, over - 8 * u, 4.6 * u, 0, TAU); g.fill(); x += 28 * u; }
      const words = [names.join(', '), side].filter(Boolean).join('. '); text(ink, words ? words[0].toUpperCase() + words.slice(1) : '', x, over, (tall ? 20 : 25) * u, { weight: 500, width: wide, up: true, most: 2 });
    }
    };
    if (tricks === 'tunnel' || plan.name === 'under' || plan.name === 'hero' || bust || move?.down > 0) { marks = []; write(); const all = marks; marks = null; for (const low of [false, true]) { const part = all.filter((q) => (q[2] > H / 2) === low); if (!part.length) continue; const right = tall && low && bust ? W : Math.max(...part.map((q) => q[1])) + 26 * u, top = low ? Math.min(...part.map((q) => q[2])) - 18 * u : 0, foot = low ? H : Math.max(...part.map((q) => q[3])) + 22 * u; g.fillStyle = P.paper; g.fillRect(0, top, right, foot - top); } }
    write();
    // All of the session along the foot of the page, and where this is in it.
    const all = sessions.session(T), w = W - 2 * M, yy = H - (tall ? 22 : 34) * u; for (const q of all.segs) { if (q.kind !== 'work' && q.kind !== 'hold') continue; const x = M + (q.from / all.long) * w, long = Math.max(2 * u, (q.long / all.long) * w - 1.5 * u), done = clamp((T - q.at) / q.long); g.fillStyle = P.fall; g.fillRect(x, yy, long, 7 * u); if (done > 0) { g.fillStyle = ink; g.fillRect(x, yy, long * done, 7 * u); } }
    return { ...plan, paper: P.paper, ink, seg, beat, view: live };
  }
  const film = {
    canvas, cast, press, draw, get sessions() { return sessions; }, set sessions(s) { sessions = s; }, set amount(v) { amount = v; }, set held(v) { held = v; }, duration: seconds, start: 0,
    reset() { state = ''; kept.clear(); }, seek: (t) => draw(film.start + t),
    get cuts() { const out = []; for (let t = film.start; t < film.start + film.duration;) { const seg = sessions.at(t); for (let b = 0; b < seg.beats;) { const p = direct(seg, b, { aspect: canvas.width / canvas.height, trippy: AMOUNTS[amount].trippy, held }), at = seg.at + (p.from * 60) / seg.bpm - film.start; if (at >= 0 && at < film.duration) out.push(at); b = p.from + p.long + 1e-6; } t = seg.at + seg.long + 1e-6; } return out; },
    async sound(rate = 48000) { const { renderSound } = await import('./sound.js'), b = await renderSound(sessions, rate, film.start, film.duration); return [b.getChannelData(0), b.getChannelData(1)]; },
  };
  return film;
}
const low = (s) => s[0].toLowerCase() + s.slice(1);
