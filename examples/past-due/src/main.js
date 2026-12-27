/**
 * Past Due: he is not going to pay. It is a film, and plays once, to its end.
 *
 *     npm install && npm run dev
 *
 * For scripts/training-montage/film.mjs: `?still` leaves the clock alone, `?at=12.5` holds a moment, `?picture=fried` how much is done to it, and
 * `?size=640x360` is a page of just that many pixels.
 */
import './style.css';
import { AMOUNTS, createFilm } from './film.js';
import { LENGTH, SECOND, SECONDS } from './score.js';

const params = new URLSearchParams(location.search), still = params.has('still') || params.has('at'), $ = (s) => document.querySelector(s), canvas = $('#page'), stage = $('#stage'), note = $('#wait'), body = document.body.classList;
if (still) body.add('still');
const [fixedW, fixedH] = (params.get('size') ?? '').split('x').map(Number);
let dpr = Math.min(still ? 2 : 1.5, devicePixelRatio || 1);
const size = () => { const w = fixedW || Math.round(stage.clientWidth * dpr), h = fixedH || Math.round(stage.clientHeight * dpr); if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; } };
size();
const film = await createFilm(canvas).catch((e) => { note.textContent = /WebGL/.test(e.message) ? 'This is drawn with WebGL 2, which this browser does not have.' : 'It could not be loaded. Reload the page to try again.'; throw e; });
if (Object.hasOwn(AMOUNTS, params.get('picture') ?? '')) film.amount = params.get('picture');
globalThis.film = film; note.remove();
if (still) film.seek(Number(params.get('at') ?? 0)); else run();

function run() {
  const PLAY = 'M5 2l17 10L5 22z', STOP = 'M5 3h5v18H5zM14 3h5v18h-5z', AGAIN = 'M12 4V0L5 6l7 6V8a5.5 5.5 0 1 1-5.5 5.5H2.5A9.5 9.5 0 1 0 12 4z', calm = matchMedia('(prefers-reduced-motion: reduce)');
  let ctx = null, loud = null, song = null, from = 0, at = 0, starting = false, stale = true, drawn = '';
  const loudness = () => ($('#volume').value / 100) ** 2 * 1.3, playing = () => song !== null, over = () => at >= SECONDS;
  const icon = () => { $('#playIcon').setAttribute('d', playing() ? STOP : over() ? AGAIN : PLAY); $('#play').setAttribute('aria-label', playing() ? 'Pause' : over() ? 'Play it again' : 'Play'); };
  /** Where it is being heard to be, in seconds: what is coming out of the speakers, not what is being worked on. */
  const heard = () => Math.max(from, from + ctx.currentTime - song.time - (ctx.outputLatency || ctx.baseLatency || 0));
  function halt() { if (!song) return; const { source, gate } = song; song = null; gate.gain.setTargetAtTime(0, ctx.currentTime, 0.02); source.stop(ctx.currentTime + 0.15); }
  async function begin() {
    if (starting) return; starting = true;
    try {
      ctx ??= new AudioContext(); loud ??= (() => { const g = ctx.createGain(); g.connect(ctx.destination); return g; })(); loud.gain.value = loudness();
      const [buffer] = await Promise.all([film.buffer(ctx.sampleRate), ctx.resume()]); if (over()) at = 0;
      const source = ctx.createBufferSource(), gate = ctx.createGain(); source.buffer = buffer; source.connect(gate).connect(loud); from = at; song = { source, gate, time: ctx.currentTime + 0.08 }; source.start(song.time, from);
    } finally { starting = false; icon(); }
  }
  const toggle = () => { if (playing()) { at = Math.min(SECONDS, heard()); halt(); icon(); } else begin(); };
  $('#play').onclick = toggle; canvas.onclick = toggle;
  $('#volume').oninput = () => loud?.gain.setTargetAtTime(loudness(), ctx.currentTime, 0.02);
  $('#seek').oninput = () => { const was = playing(); halt(); at = ($('#seek').value / 1000) * SECONDS; if (was) begin(); icon(); };
  $('#picture').onchange = () => { stale = true; };
  if (Object.hasOwn(AMOUNTS, params.get('picture') ?? '')) $('#picture').value = params.get('picture');
  addEventListener('keydown', (e) => { if (e.key !== ' ' || e.repeat || e.altKey || e.metaKey || e.ctrlKey || e.target.matches?.('select, button')) return; e.preventDefault(); toggle(); });
  addEventListener('film-lost', () => location.reload());
  icon();

  let slow = 0, before = 0;
  requestAnimationFrame(function turn() {
    requestAnimationFrame(turn);
    const wall = performance.now() / 1000, took = wall - before; before = wall;
    if (playing()) { at = heard(); if (over()) { at = SECONDS; halt(); icon(); } $('#seek').value = Math.round((at / SECONDS) * 1000); }
    // Before it has been started, he is on his wall, and the cape moves. At the end it stays at its end.
    const waiting = !playing() && at === 0, amount = calm.matches ? 'clean' : $('#picture').value, beat = waiting ? 0.5 + (calm.matches ? 0 : 0.5 * Math.sin(wall * 0.7)) : Math.min(LENGTH - 1e-4, at / SECOND), is = `${beat} ${amount} ${canvas.width}x${canvas.height}`;
    if (is !== drawn || stale) { film.draw(beat, { amount }); drawn = is; stale = false; }
    // A machine that cannot keep up is given fewer pixels, not fewer pictures.
    if (playing() && took < 0.4 && !document.hidden) slow = slow * 0.96 + (took > 0.034 ? 0.04 : 0);
    if (slow > 0.6 && dpr > 0.5) { dpr = Math.max(0.5, dpr - 0.25); slow = 0; size(); }
  });
  new ResizeObserver(size).observe(stage);
}
