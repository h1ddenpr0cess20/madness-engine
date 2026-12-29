/**
 * Full Range: workouts and stretches to follow, printed as posters while you do them. No two sessions are the same, and there is always another.
 *
 *     npm install && npm run dev
 *
 * `#live` is stream mode: him and nothing else, one program after another. For contact sheets: `?still` leaves the clock alone, `?at=95` holds a
 * moment, `?seed=7`, `?program=barbell`, `?minutes=5`, `?for=30` how many seconds of it `film` says it is.
 */
import '@fontsource-variable/archivo';
import './style.css';
import { createFilm } from './film.js';
import { createCoach, Player } from './player.js';
import { PROGRAMS } from './programs.js';
import { createSessions } from './session.js';
import { createControls, kept } from './ui.js';

const params = new URLSearchParams(location.search), still = params.has('still') || params.has('at'), $ = (s) => document.querySelector(s), canvas = $('#page'), stage = $('#stage'), note = $('#wait'), body = document.body.classList;
const calm = matchMedia('(prefers-reduced-motion: reduce)'), fresh = () => 1 + Math.floor(Math.random() * 1e6); if (still) body.add('still');
let dpr = Math.min(still ? 2 : 1.5, devicePixelRatio || 1);
const size = () => { const { clientWidth: w, clientHeight: h } = stage, a = Math.round(w * dpr), b = Math.round(h * dpr); if (a && b && (canvas.width !== a || canvas.height !== b)) { canvas.width = a; canvas.height = b; return true; } return false; };
size();
const options = { ...kept.options(), ...(PROGRAMS[params.get('program')] && { program: params.get('program') }), ...(params.get('minutes') && { minutes: Number(params.get('minutes')) }) };
await Promise.all([500, 640, 720].map((w) => document.fonts.load(`${w} 40px "Archivo Variable"`))).catch(() => {});
const film = await createFilm(canvas, { sessions: createSessions(options, Number(params.get('seed')) || fresh()), seconds: Number(params.get('for')) || 60 }).catch((e) => { note.textContent = /WebGL/.test(e.message) ? 'This is drawn with WebGL 2, which this browser does not have.' : 'He could not be loaded. Reload the page to try again.'; throw e; });
globalThis.film = film; note.remove(); body.add('ready');
if (still) film.seek(Number(params.get('at') ?? 0)); else run();

function run() {
  const player = new Player(film.sessions), coach = createCoach(); let live = null, awake = null;
  const begin = (options_, on = true) => { film.sessions = player.sessions = createSessions(options_, fresh()); film.reset(); coach.hush(); player.seek(0); if (on) player.play(); wake(); ui?.refresh(); };
  let ui = null; ui = createControls({ player, coach, sessions: () => film.sessions, begin, live: goLive, change(o) { film.sessions.change(o, player.now()); player.seek(player.now()); }, toggle() { if (player.playing) { player.pause(); coach.hush(); awake?.release?.().catch(() => {}); awake = null; } else { player.play(); wake(); } },
    skip(by) { const s = film.sessions, t = player.now(), seg = s.at(t); const rests = (g) => g.kind === 'ready' && !g.change; let g = seg; if (by > 0) { do g = s.next(g); while (!rests(g) && g.kind !== 'done' && g.kind !== 'intro'); } else { while (!rests(g) && g.at > 0 && g.kind !== 'intro') g = s.before(g); if (t - g.at < 3 && g.at > 0) { do g = s.before(g); while (!rests(g) && g.at > 0 && g.kind !== 'intro'); } } coach.hush(); player.seek(g.at); } });
  /** A phone is kept from going dark in the middle of a set. */
  let refused = false;
  async function wake() { if (refused || awake) return; if ((document.permissionsPolicy ?? document.featurePolicy)?.allowsFeature?.('screen-wake-lock') === false) { refused = true; return; } try { awake = await navigator.wakeLock?.request('screen'); awake?.addEventListener?.('release', () => { awake = null; }); } catch { awake = null; refused = true; } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && player.playing) wake(); });

  // ——— Stream mode: program after program, and it picks itself up if the sound or the graphics die.
  const address = (hash) => { try { history.replaceState(null, '', hash || location.pathname + location.search); } catch { /* A framed page may not have an address of its own. */ } };
  function goLive() {
    if (live) return; live = { was: -1, stuck: 0, heard: false, bag: [], since: performance.now() }; body.add('live'); address('#live'); ui.close();
    player.setLoud(true); another(); live.timer = setInterval(tend, 500);
    if (document.fullscreenEnabled && navigator.userActivation?.isActive) document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function another() { if (!live.bag.length) live.bag = Object.keys(PROGRAMS).sort(() => Math.random() - 0.5); begin({ ...film.sessions.options, program: live.bag.pop(), minutes: 10 }); live.session = film.sessions.at(0).session; }
  function tend() {
    if (film.sessions.at(player.now()).session !== live.session) another();
    const { ctx } = player; if (!ctx) return; if (ctx.state === 'running' && ctx.currentTime !== live.was) { live.was = ctx.currentTime; live.stuck = 0; live.heard = true; return; }
    live.stuck += 0.5; ctx.resume().catch(() => {}); if (live.heard && live.stuck > 15) location.reload();
  }
  function leave() { if (!live) return; clearInterval(live.timer); live = null; body.remove('live'); address(''); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); ui.refresh(); }
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, (e) => { if (live && performance.now() - live.since > 600 && (type === 'pointerdown' || e.key === 'Escape')) { leave(); e.stopPropagation(); } }, true);
  addEventListener('hashchange', () => (location.hash === '#live' ? goLive() : leave()));
  addEventListener('film-lost', () => { if (live) setTimeout(() => location.reload(), 1500); else { stage.append(note); note.textContent = 'The graphics stopped. Reload the page to go on.'; } });

  let slow = 0, before = 0, shown = '';
  requestAnimationFrame(function turn() {
    requestAnimationFrame(turn); const w = performance.now() / 1000, took = w - before, t = player.now(); before = w;
    const amount = calm.matches ? 'calm' : live ? 'fried' : ui.amount, key = player.playing ? '' : [t, amount, ui.held, canvas.width, canvas.height, film.sessions.seed, ui.rev].join();
    if (key && key === shown) return; shown = key;
    const plan = film.draw(t, { amount, held: live ? 'director' : ui.held }); document.documentElement.style.setProperty('--page', plan.paper); document.documentElement.style.setProperty('--ink', plan.ink);
    ui.at(plan.seg, plan.beat, t); if (player.playing && ui.voice && player.loud && !live) coach.at(plan.seg, plan.beat);
    // A machine that cannot keep up is given fewer pixels, not fewer pictures.
    if (took < 0.4 && !document.hidden && player.playing) slow = slow * 0.96 + (took > 0.028 ? 0.04 : 0); if (slow > 0.6 && dpr > 0.75) { dpr = Math.max(0.75, dpr - 0.25); slow = 0; size(); }
  });
  new ResizeObserver(size).observe(stage); player.play(); ui.refresh(); if (location.hash === '#live') goLive();
  Object.assign(globalThis, { range: { player, ui, coach, goLive, leave, begin } });
}
