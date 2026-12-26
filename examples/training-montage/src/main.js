/**
 * Captain Claude trains for the morning: a montage with no end, printed in three inks, and cut as it is played.
 *
 *     npm install && npm run dev
 *
 * `#live` is stream mode: him and nothing else, for as long as it is left on. For film.mjs: `?still` leaves the clock alone, `?at=12.5` holds a
 * moment, `?seed=7` is another film than the one made by hand, `?for=30` how many seconds of it, `?workout=2` of which workout,
 * `?music=trap` to what (music.js).
 */
import './style.css';
import { createFilm } from './film.js';
import { FIRST, STYLES } from './music.js';
import { Player } from './player.js';
import { ANGLES } from './scenes.js';
import { createScore, LENGTH, BPM } from './score.js';
import { createControls } from './ui.js';
import { partOf, WORKOUTS } from './workouts.js';

const params = new URLSearchParams(location.search), still = params.has('still') || params.has('at'), $ = (s) => document.querySelector(s), canvas = $('#page'), stage = $('#stage'), note = $('#wait'), body = document.body.classList;
if (still) body.add('still');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let dpr = Math.min(still ? 2 : 1.5, devicePixelRatio || 1);
const size = () => { const { clientWidth: w, clientHeight: h } = stage; if (w && h) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); } };
size();
const film = await createFilm(canvas, {
  music: params.get('music') in STYLES || ['eighties', 'none'].includes(params.get('music')) ? params.get('music') : FIRST,
  textureSize: Math.min(innerWidth, innerHeight) < 600 && !still ? 1024 : 2048,
  score: createScore({ seed: Number(params.get('seed') ?? 0), workout: partOf(WORKOUTS[Number(params.get('workout') ?? 0)] ?? WORKOUTS[0]) }), seconds: Number(params.get('for')) || (LENGTH * 60) / BPM,
}).catch((e) => {
  note.textContent = /WebGL/.test(e.message) ? 'This is drawn with WebGL 2, which this browser does not have.' : 'He could not be loaded. Reload the page to try again.';
  throw e;
});
globalThis.film = film;
note.remove(); body.add('ready');
if (still) film.seek(Number(params.get('at') ?? 0)); else run();

function run() {
  const player = new Player(), begin = (w, into) => player.play(createScore({ seed: 1 + Math.floor(Math.random() * 1e5), workout: partOf(w) }), player.paceOf(w), into);
  const ui = createControls({ angles: ANGLES, player, play: begin, stop: () => player.stop(), live: goLive, tempo: (bpm) => player.setTempo(bpm), changed(w, how) { player.setTempo(player.paceOf(w)); player.change(partOf(w), how); }, music: (into) => { if (player.playing) begin(ui.now, into); } });

  // ——— Stream mode. It goes from workout to workout, a few minutes each, and picks itself up if the sound or the graphics die.
  let live = null;
  const wanted = () => location.hash === '#live';
  function goLive() {
    if (live) return;
    live = { was: -1, still: 0, heard: false, next: 0, bag: [] }; player.alone = true; body.add('live'); if (!wanted()) history.replaceState(null, '', '#live');
    live.timer = setInterval(tend, 500); begin(another()); live.next = 90 + 90 * Math.random();
    if (navigator.userActivation?.isActive) document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function another() { if (!live.bag.length) live.bag = [...ui.mine, ...WORKOUTS].sort(() => Math.random() - 0.5); return live.bag.pop(); }
  function tend() {
    const { ctx } = player, t = ctx.currentTime;
    if (ctx.state === 'running' && t !== live.was) { live.was = t; live.still = 0; live.heard = true; note.remove(); live.next -= 0.5; if (live.next < 0) { const w = another(); player.setTempo(player.paceOf(w)); player.change(partOf(w)); live.next = 90 + 90 * Math.random(); } return; }
    live.still += 0.5; ctx.resume().catch(() => {});
    // (A browser wants a click before the first sound. OBS does not.)
    if (!live.heard) { if (live.still > 1.5 && !note.isConnected) { note.textContent = 'Click anywhere to start the stream'; stage.append(note); } } else if (live.still > 15) location.reload();
  }
  function leave() { if (!live) return; clearInterval(live.timer); live = null; player.alone = false; player.stop(); body.remove('live'); note.remove(); history.replaceState(null, '', location.pathname + location.search); if (document.fullscreenElement) document.exitFullscreen(); ui.refresh(); }
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, (e) => { if (!live) return; if (e.key === 'Escape') leave(); else player.open(); });
  addEventListener('hashchange', () => (wanted() ? goLive() : leave()));
  addEventListener('film-lost', () => { if (live) setTimeout(() => location.reload(), 1500); });

  let slow = 0, before = 0;
  requestAnimationFrame(function turn() {
    requestAnimationFrame(turn);
    const wall = performance.now() / 1000, took = wall - before, beat = player.playing ? player.beat() : -1; before = wall;
    film.score = player.score ?? film.score;
    const plan = film.draw(beat < 0 ? null : beat, { wall, amount: calm.matches ? 'clean' : live ? 'fried' : ui.ink, angle: live ? 'auto' : ui.angle });
    document.documentElement.style.setProperty('--page', plan.paper);
    ui.at(beat < 0 ? null : beat, plan.at);
    // A machine that cannot keep up is given fewer pixels, not fewer pictures.
    if (took < 0.4 && !document.hidden) slow = slow * 0.96 + (took > 0.028 ? 0.04 : 0);
    if (slow > 0.6 && dpr > 0.75) { dpr = Math.max(0.75, dpr - 0.25); slow = 0; size(); }
  });
  new ResizeObserver(size).observe(stage);
  if (wanted()) goLive();
  Object.assign(globalThis, { montage: { player, ui, goLive, leave } });
}
