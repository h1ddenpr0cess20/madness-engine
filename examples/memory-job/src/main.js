/**
 * The Memory Job: Captain Claude and Ram Stealin' Sam fight over a stick of memory in cut paper, with no end to it, and cut as it is played.
 *
 *     npm install && npm run dev
 *
 * `#live` is stream mode: the two of them and nothing else, for as long as it is left on. For film scripts: `?still` leaves the clock alone, `?at=12.5` holds a
 * moment, `?seed=7` is another fight, `?from=232` the beat it is shown from, `?for=30` for how many seconds, `?fight=2` is which of the fights (fights.js), `?music=spy` to what (tune.js).
 */
import './style.css';
import { createFilm } from './film.js';
import { FIGHTS, makeFight, partOf } from './fights.js';
import { Player } from './player.js';
import { createScore, setTempo } from './score.js';
import { renderSound } from './sound.js';
import { musicOf } from './tune.js';
import { createControls } from './ui.js';

const ANGLES = { auto: 'Auto', side: 'Side', low: 'Low', top: 'Above', close: 'Close', over: 'Shoulder' };

const params = new URLSearchParams(location.search), still = params.has('still') || params.has('at'), $ = (s) => document.querySelector(s), canvas = $('#page'), stage = $('#stage'), note = $('#wait'), body = document.body.classList;
if (still) body.add('still');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let dpr = Math.min(still ? 2 : 1.5, devicePixelRatio || 1);
const size = () => { const { clientWidth: w, clientHeight: h } = stage, W = Math.round(w * dpr), H = Math.round(h * dpr); if (W && H && (canvas.width !== W || canvas.height !== H)) { canvas.width = W; canvas.height = H; } };
size();
const failed = (e) => { note.textContent = /WebGL/.test(e.message) ? 'This is drawn with WebGL 2, which this browser does not have.' : 'They could not be loaded. Reload the page to try again.'; throw e; };
// (Pressed before they are ready, it starts them as soon as they are.)
let asked = false; const ask = (e) => { if (e.target.closest?.('#play, #page')) { asked = true; player.open(); note.textContent = 'Starting\u2026'; } };
const player = new Player(), tuned = still ? null : (addEventListener('click', ask), player.tuneUp()), film = await createFilm(canvas, { textureSize: Math.min(innerWidth, innerHeight) < 600 && !still ? 512 : 1024 }).catch(failed);
if (still) {
  // A stretch of one fight, for whoever takes pictures of it.
  const fight = makeFight(FIGHTS[Number(params.get('fight') ?? 0)]), score = createScore({ seed: Number(params.get('seed') ?? 1), fight: partOf(fight) }), S = 60 / fight.bpm, duration = Number(params.get('for')) || 60, from = Number(params.get('from') ?? 0); setTempo(fight.bpm);
  globalThis.film = { ...film, score, duration, cuts: [0, ...score.cuts(from + duration / S).filter((b) => b > from).map((b) => (b - from) * S)], reset() {}, seek: (t) => film.draw(score, from + t / S), sound: async (rate, music = musicOf(params.get('music'))) => { const b = await renderSound(score, S, rate, duration, music, from); return [b.getChannelData(0), b.getChannelData(1)]; } };
  globalThis.film.seek(Number(params.get('at') ?? 0)); note.remove(); body.add('ready');
} else {
  film.draw(null, 0, { idle: true }); body.add('ready'); if (!asked) note.textContent = 'Tuning up\u2026';
  // (It can begin with a part of the band, and the rest come in as they are ready.)
  while (!player.able) await Promise.race([new Promise((r) => { setTimeout(r, 60); }), tuned.then(() => {})]).catch(failed);
  note.remove(); removeEventListener('click', ask); run();
}

function run() {
  const begin = (f, into) => player.play(createScore({ seed: 1 + Math.floor(Math.random() * 1e5), fight: partOf(f) }), player.paceOf(f), into);
  const ui = createControls({ angles: ANGLES, player, play: begin, stop: () => player.stop(), live: goLive, tempo: (bpm) => player.setTempo(bpm), changed(f, how) { player.setTempo(player.paceOf(f)); player.change(partOf(f), how); }, music: (into) => { if (player.playing) begin(ui.now, into); } });

  // ——— Stream mode. It goes from fight to fight, a few minutes each, and picks itself up if the sound or the graphics die.
  let live = null;
  const wanted = () => location.hash === '#live';
  function goLive() {
    if (live) return;
    live = { was: -1, still: 0, heard: false, next: 0, bag: [] }; player.alone = true; body.add('live'); if (!wanted()) history.replaceState(null, '', '#live');
    live.timer = setInterval(tend, 500); begin(another()); live.next = 90 + 90 * Math.random();
    if (navigator.userActivation?.isActive) document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function another() { if (!live.bag.length) live.bag = [...ui.mine, ...FIGHTS].sort(() => Math.random() - 0.5); return live.bag.pop(); }
  function tend() {
    const { ctx } = player, t = ctx.currentTime;
    if (ctx.state === 'running' && t !== live.was) { live.was = t; live.still = 0; live.heard = true; note.remove(); live.next -= 0.5; if (live.next < 0) { const f = another(); player.setTempo(player.paceOf(f)); player.change(partOf(f)); live.next = 90 + 90 * Math.random(); } return; }
    live.still += 0.5; ctx.resume().catch(() => {});
    // (A browser wants a click before the first sound. OBS does not.)
    if (!live.heard) { if (live.still > 1.5 && !note.isConnected) { note.textContent = 'Click anywhere to start the stream'; stage.append(note); } } else if (live.still > 15) location.reload();
  }
  function leave() { if (!live) return; clearInterval(live.timer); live = null; player.alone = false; player.stop(); body.remove('live'); note.remove(); history.replaceState(null, '', location.pathname + location.search); if (document.fullscreenElement) document.exitFullscreen(); ui.refresh(); }
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, (e) => { if (!live) return; if (e.key === 'Escape') leave(); else player.open(); });
  addEventListener('hashchange', () => (wanted() ? goLive() : leave()));
  addEventListener('film-lost', () => { if (live) setTimeout(() => location.reload(), 1500); });

  // If nothing moves, it says why.
  const say = (text) => { if (live) return; if (!text) { if (note.isConnected) note.remove(); } else if (note.textContent !== text || !note.isConnected) { note.textContent = text; stage.append(note); } };
  let heard = -1, stuck = 0;
  setInterval(() => { const t = player.ctx?.currentTime ?? -1; if (!player.playing || t !== heard) { stuck = 0; say(''); } else if (++stuck > 3) { player.open(); say('The browser is holding the sound back. Press Play again.'); } heard = t; }, 500);

  let slow = 0, before = 0, idle = '';
  requestAnimationFrame(function turn() {
    requestAnimationFrame(turn);
    const wall = performance.now() / 1000, took = wall - before, beat = player.playing ? player.beat() : -1; before = wall;
    // (Standing still, it is drawn only when the page has changed its size.)
    if (beat < 0) { const id = `${canvas.width} ${canvas.height}`; if (idle !== id) { idle = id; film.draw(null, 0, { idle: true }); ui.at(null); } return; }
    idle = ''; setTempo(player.pace); const plan = film.draw(player.score, beat, { amount: calm.matches ? 'clean' : live ? 'torn' : ui.ink, camera: live ? 'auto' : ui.angle }); ui.at(beat, plan.scene);
    // A machine that cannot keep up is given fewer pixels, not fewer pictures.
    if (took < 0.4 && !document.hidden) slow = slow * 0.96 + (took > 0.028 ? 0.04 : 0);
    if (slow > 0.6 && dpr > 0.6) { dpr = Math.max(0.6, dpr - 0.25); slow = 0; size(); }
  });
  new ResizeObserver(size).observe(stage);
  if (wanted()) goLive(); else if (asked) begin(ui.now);
  Object.assign(globalThis, { job: { player, ui, film, goLive, leave } });
}
