/** The controls along the bottom, and the grid a combo is written on. */
import { makeWorkout, MOVES, STEPS, tidy, WORKOUTS } from './workouts.js';

const $ = (id) => document.getElementById(id), KEY = 'training-montage', PLAY = 'M5 2l17 10L5 22z', STOP = 'M3 3h18v18H3z';
/** What is kept between visits. (A browser may refuse to keep anything.) */
function load() { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } }

/** `on` is told what happens: play(workout), stop(), live(), tempo(bpm), changed(workout, { same }). */
export function createControls({ angles, player, ...on }) {
  const kept = load(), mine = (Array.isArray(kept.mine) ? kept.mine : []).map(makeWorkout), option = (value, text) => Object.assign(document.createElement('option'), { value, textContent: text });
  const of = (id) => (id[0] === 'p' ? WORKOUTS : mine)[Number(id.slice(1))];
  let from = typeof kept.from === 'string' && of(kept.from) ? kept.from : 'p0', now = makeWorkout(kept.now ?? of(from)), touched = Boolean(kept.now && kept.touched), lit = -1, saying = 0;
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ mine, from, now, touched, ink: $('ink').value, angle: $('angle').value, volume: Number($('volume').value) })); return true; } catch { return false; } };
  const HINT = () => (now.steps ? 'He goes round these two bars.' : 'With nothing on the grid, he makes up his own.');
  const say = (text) => { $('say').textContent = text; clearTimeout(saying); saying = setTimeout(() => { $('say').textContent = HINT(); }, 3500); };

  $('angle').append(...Object.entries(angles).map(([k, v]) => option(k, v)));
  $('angle').value = Object.hasOwn(angles, kept.angle ?? '') ? kept.angle : 'auto';
  $('ink').value = ['clean', 'lines', 'fried'].includes(kept.ink) ? kept.ink : 'lines';
  $('volume').value = Number.isFinite(kept.volume) ? kept.volume : 80; player.setVolume($('volume').value / 100);

  // ——— The grid: a move to a step, since he has only the one body.
  const cells = {}, moves = Object.entries(MOVES);
  $('grid').append(...moves.map(([move, { key, name }], r) => {
    const row = document.createElement('div'), label = document.createElement('span'); row.className = 'row'; row.setAttribute('role', 'row'); label.textContent = name; label.setAttribute('role', 'rowheader');
    cells[key] = Array.from({ length: STEPS }, (_, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = `step${i % 2 ? '' : ' beat'}${i === 8 ? ' bar' : ''}`; b.setAttribute('role', 'gridcell'); Object.assign(b.dataset, { key, i, move }); b.tabIndex = r || i ? -1 : 0; return b; });
    row.append(label, ...cells[key]); return row;
  }));
  function show() {
    const steps = tidy(now.steps);
    for (const [, { key, name }] of moves) cells[key].forEach((b, i) => { const is = steps[i] === key; b.toggleAttribute('data-on', is); b.setAttribute('aria-label', `${name}, bar ${1 + Math.floor(i / 8)}, beat ${1 + (i % 8) / 2}${is ? ', on' : ''}`); });
    const group = (label, list, k) => { const g = document.createElement('optgroup'); g.label = label; g.append(...list.map((w, i) => option(k + i, k + i === from && touched ? `${w.name}*` : w.name))); return g; };
    $('workouts').replaceChildren(...(mine.length ? [group('Yours', mine, 'm')] : []), group('Workouts', WORKOUTS, 'p')); $('workouts').value = from;
    $('bpm').value = now.bpm; $('bpmOut').textContent = now.bpm; $('remove').hidden = from[0] !== 'm'; $('clear').disabled = !now.steps;
    if (document.activeElement !== $('name')) $('name').value = now.name;
    $('say').textContent = HINT(); keep();
  }
  function choose(id) { from = id; now = makeWorkout(of(id)); touched = false; show(); on.changed(now); }
  let writing = null, later = 0;
  /** A new combo comes in at the next bar, when the writing has stopped for a moment. */
  function rewrite(steps) {
    // (A combo wants something to hit.)
    const hits = now.drills.some((d) => d === 'bag' || d === 'shadow'), was = Boolean(now.steps);
    now = makeWorkout({ ...now, steps, drills: hits ? now.drills : ['bag', ...now.drills] }); touched = true; show();
    clearTimeout(later); later = setTimeout(() => on.changed(now, { same: true }), was ? 350 : 600);
  }
  function write(b) { const i = Number(b.dataset.i), s = [...tidy(now.steps)], v = writing.rub ? '.' : b.dataset.key; if (writing.rub ? s[i] !== b.dataset.key : s[i] === v) return; s[i] = v; rewrite(s.join('')); }
  const start = (b) => { writing = { rub: b.hasAttribute('data-on') }; write(b); };
  $('grid').addEventListener('pointerdown', (e) => { const b = e.target.closest('.step'); if (!b || e.button) return; if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); start(b); });
  addEventListener('pointermove', (e) => { if (!writing || !e.buttons) return; const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.step'); if (b) write(b); });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { writing = null; });
  $('grid').addEventListener('keydown', (e) => {
    const b = e.target.closest('.step'); if (!b) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) { start(b); writing = null; } return; }
    const way = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]; if (!way) return; e.preventDefault();
    const r = moves.findIndex(([, m]) => m.key === b.dataset.key), to = cells[moves[(r + way[0] + moves.length) % moves.length][1].key][(Number(b.dataset.i) + way[1] + STEPS) % STEPS]; b.tabIndex = -1; to.tabIndex = 0; to.focus();
  });
  $('clear').onclick = () => rewrite('');
  $('saveForm').onsubmit = (e) => {
    e.preventDefault(); let name = $('name').value.trim() || 'Untitled'; if (WORKOUTS.some((w) => w.name === name)) name = `My ${name}`;
    now = makeWorkout({ ...now, name }); const there = mine.findIndex((w) => w.name === now.name); if (there >= 0) mine[there] = now; else mine.push(now);
    from = `m${there >= 0 ? there : mine.length - 1}`; touched = false; $('name').blur(); show(); say(keep() ? `Saved “${now.name}” in this browser.` : `“${now.name}” lasts until you close the page: this browser isn’t keeping anything.`);
  };
  $('remove').onclick = () => { const [was] = mine.splice(Number(from.slice(1)), 1); from = 'p0'; touched = true; show(); say(`Deleted “${was.name}”.`); };

  // ——— The bar.
  const step = (d) => { const all = [...mine.map((_, i) => `m${i}`), ...WORKOUTS.map((_, i) => `p${i}`)]; choose(all[(all.indexOf(from) + d + all.length) % all.length]); };
  const icon = () => { $('playIcon').setAttribute('d', player.playing ? STOP : PLAY); $('play').setAttribute('aria-label', player.playing ? 'Stop' : 'Play'); };
  const toggle = () => { if (player.playing) on.stop(); else on.play(now); icon(); };
  $('play').onclick = toggle; $('live').onclick = () => on.live(); $('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('workouts').onchange = (e) => choose(e.target.value);
  $('edit').onclick = () => { const open = $('editor').hidden; $('editor').hidden = !open; $('edit').setAttribute('aria-expanded', open); $('edit').textContent = open ? 'Done' : 'Write a combo'; };
  $('bpm').oninput = (e) => { now = makeWorkout({ ...now, bpm: e.target.value }); $('bpmOut').textContent = now.bpm; on.tempo(now.bpm); };
  $('bpm').onchange = () => { touched = true; show(); };
  $('volume').oninput = (e) => { player.setVolume(e.target.value / 100); keep(); };
  $('ink').onchange = $('angle').onchange = keep;
  addEventListener('keydown', (e) => {
    if (document.body.classList.contains('live') || e.altKey || e.metaKey || e.ctrlKey || e.target.matches?.('input:not([type=range]), select, button')) return;
    if (e.key === ' ') { e.preventDefault(); if (!e.repeat) toggle(); }
  });
  show();
  return {
    mine, get now() { return now; }, get ink() { return $('ink').value; }, get angle() { return $('angle').value; }, refresh: icon,
    /** Lights the step that is being heard at `beat` of `scene` (null: none). */
    at(beat, scene) {
      if ($('editor').hidden) return;
      const long = /[^.]/.test(tidy(now.steps).slice(8)) ? 16 : 8, i = beat === null || !scene || !now.steps ? -1 : Math.floor((beat - scene.night.from) * 2 + 1e-6) % long; if (i === lit) return;
      for (const [, { key }] of moves) { cells[key][lit]?.classList.remove('now'); cells[key][i]?.classList.add('now'); } lit = i;
    },
  };
}
