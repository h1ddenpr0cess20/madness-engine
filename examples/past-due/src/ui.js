/** The controls along the bottom: what he is told to do as it goes, and the grid his orders are written on. */
import { MUSIC, musicOf } from './music.js';
import { byTaps, openTrack } from './track.js';
import { ACTS, DEFENSES, makeDefense, STEPS, tidy } from './defenses.js';

const $ = (id) => document.getElementById(id), KEY = 'past-due', PLAY = 'M5 2l17 10L5 22z', STOP = 'M3 3h18v18H3z';
/** What is kept between visits. (A browser may refuse to keep anything.) */
function load() { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } }

/** `on` is told what happens: play(defense), stop(), live(), strike(act), tempo(bpm), changed(defense, { same }), music(into): he goes to something else now, a song from `into` seconds. */
export function createControls({ angles, player, ...on }) {
  const kept = load(), mine = (Array.isArray(kept.mine) ? kept.mine : []).map(makeDefense), option = (value, text) => Object.assign(document.createElement('option'), { value, textContent: text });
  const of = (id) => (id[0] === 'p' ? DEFENSES : mine)[Number(id.slice(1))];
  let from = typeof kept.from === 'string' && of(kept.from) ? kept.from : 'p0', now = makeDefense(kept.now ?? of(from)), touched = Boolean(kept.now && kept.touched), lit = -1, saying = 0, synth = musicOf(kept.music);
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ mine, from, now, touched, music: synth, picture: $('picture').value, angle: $('angle').value, volume: Number($('volume').value) })); return true; } catch { return false; } };
  const HINT = () => (now.steps ? 'He goes round these two bars.' : 'With nothing on the grid, he makes it up as he goes.');
  const say = (text) => { $('say').textContent = text; clearTimeout(saying); saying = setTimeout(() => { $('say').textContent = HINT(); }, 3500); };

  $('angle').append(...Object.entries(angles).map(([k, v]) => option(k, v)));
  $('angle').value = Object.hasOwn(angles, kept.angle ?? '') ? kept.angle : 'auto';
  $('picture').value = ['clean', 'lines', 'fried'].includes(kept.picture) ? kept.picture : 'lines';
  $('volume').value = Number.isFinite(kept.volume) ? kept.volume : 80; player.setVolume($('volume').value / 100);

  // ——— The music: made here, or a song of theirs, which stays in this page.
  $('music').append(...Object.entries(MUSIC).map(([k, v]) => option(k, v))); $('music').value = player.music = synth;
  let taps = [], tapping = 0, opening = 0;
  const showSong = (text) => { $('song').textContent = text ?? player.track?.name ?? 'Choose a song'; $('song').hidden = !player.own && !text; $('tap').hidden = !player.own; $('music').value = player.music; $('bpm').disabled = player.own; $('bpm').value = $('bpmOut').textContent = Math.round(player.paceOf(now)); };
  function setMusic(to, into) { const before = player.own; if (to !== 'own') synth = to; player.music = to; showSong(); keep(); if (before || player.own) on.music(into); }
  async function open(file) {
    if (!file) return; const turn = ++opening; showSong('Finding the beat…');
    try { player.open(); const track = await openTrack(player.ctx, file); if (turn !== opening) return; player.track = track; setMusic('own'); } catch { if (turn === opening) showSong('That file can’t be played. Choose another'); }
  }
  $('music').onchange = () => { const to = $('music').value; if (to !== 'own' || player.track) { opening++; setMusic(to); } else { $('music').value = player.music; $('file').click(); } };
  $('song').onclick = () => $('file').click(); $('file').onchange = () => { open($('file').files[0]); $('file').value = ''; };
  addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); open(e.dataTransfer?.files[0]); });
  // Tapped along to, four times or more, when the beat was found in the wrong place.
  $('tap').onpointerdown = (e) => { if (!e.button) tap(); }; $('tap').onkeydown = (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); tap(); } };
  function tap() {
    if (!player.song) return; const at = player.into; if (taps.length && at <= taps.at(-1)) taps = []; taps.push(at); $('tap').textContent = taps.length < 4 ? `Tap ${4 - taps.length} more` : 'Keep going, or stop';
    clearTimeout(tapping); tapping = setTimeout(() => { const said = taps; taps = []; $('tap').textContent = 'Tap the beat'; if (said.length < 4 || !player.song) return; Object.assign(player.track, byTaps(player.track, said)); showSong(); on.music(player.into); }, 1300);
  }

  // ——— The grid: a move to a step, since he has only the one body.
  const cells = {}, moves = Object.entries(ACTS);
  $('grid').append(...moves.map(([move, { key, name }], r) => {
    const row = document.createElement('div'), label = document.createElement('span'); row.className = 'row'; row.setAttribute('role', 'row'); label.textContent = name; label.setAttribute('role', 'rowheader');
    cells[key] = Array.from({ length: STEPS }, (_, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = `step${i % 2 ? '' : ' beat'}${i === 8 ? ' bar' : ''}`; b.setAttribute('role', 'gridcell'); Object.assign(b.dataset, { key, i, move }); b.tabIndex = r || i ? -1 : 0; return b; });
    row.append(label, ...cells[key]); return row;
  }));
  function show() {
    const steps = tidy(now.steps);
    for (const [, { key, name }] of moves) cells[key].forEach((b, i) => { const is = steps[i] === key; b.toggleAttribute('data-on', is); b.setAttribute('aria-label', `${name}, bar ${1 + Math.floor(i / 8)}, beat ${1 + (i % 8) / 2}${is ? ', on' : ''}`); });
    const group = (label, list, k) => { const g = document.createElement('optgroup'); g.label = label; g.append(...list.map((w, i) => option(k + i, k + i === from && touched ? `${w.name}*` : w.name))); return g; };
    $('defenses').replaceChildren(...(mine.length ? [group('Yours', mine, 'm')] : []), group('Defenses', DEFENSES, 'p')); $('defenses').value = from;
    $('bpm').value = $('bpmOut').textContent = Math.round(player.paceOf(now)); $('remove').hidden = from[0] !== 'm'; $('clear').disabled = !now.steps;
    if (document.activeElement !== $('name')) $('name').value = now.name;
    $('say').textContent = HINT(); keep();
  }
  function choose(id) { from = id; now = makeDefense(of(id)); touched = false; show(); on.changed(now); }
  let writing = null, later = 0;
  /** New orders come in at the next bar, when the writing has stopped for a moment. */
  function rewrite(steps) {
    const was = Boolean(now.steps); now = makeDefense({ ...now, steps }); touched = true; show();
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
    e.preventDefault(); let name = $('name').value.trim() || 'Untitled'; if (DEFENSES.some((w) => w.name === name)) name = `My ${name}`;
    now = makeDefense({ ...now, name }); const there = mine.findIndex((w) => w.name === now.name); if (there >= 0) mine[there] = now; else mine.push(now);
    from = `m${there >= 0 ? there : mine.length - 1}`; touched = false; $('name').blur(); show(); say(keep() ? `Saved “${now.name}” in this browser.` : `“${now.name}” lasts until you close the page: this browser isn’t keeping anything.`);
  };
  $('remove').onclick = () => { const [was] = mine.splice(Number(from.slice(1)), 1); from = 'p0'; touched = true; show(); say(`Deleted “${was.name}”.`); };

  // ——— What he does this minute. Any of these starts it, if it is not going.
  const strike = (act, how) => { if (!player.playing) { on.play(now); icon(); } on.strike(act, how); const b = $('acts').querySelector(`[data-act='${act}']`); b?.classList.remove('hit'); void b?.offsetWidth; b?.classList.add('hit'); };
  $('acts').append(...[...moves, ['slam', { key: 'd', name: 'Drop on them' }]].map(([act, { key, name }]) => { const b = document.createElement('button'), k = document.createElement('kbd'); b.type = 'button'; b.dataset.act = act; k.textContent = key; b.append(name, k); b.setAttribute('aria-keyshortcuts', key); return b; }));
  $('acts').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-act]'); if (b && !e.button) strike(b.dataset.act); });
  $('acts').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !e.detail) strike(b.dataset.act); });
  // On the picture: it starts, and then he shoots to that side.
  $('page').addEventListener('pointerdown', (e) => { if (e.button || document.body.classList.contains('live')) return; if (!player.playing) { on.play(now); icon(); } else strike('shot', { yaw: (e.offsetX / $('page').clientWidth - 0.5) * 1.7 }); });

  // ——— The bar.
  const step = (d) => { const all = [...mine.map((_, i) => `m${i}`), ...DEFENSES.map((_, i) => `p${i}`)]; choose(all[(all.indexOf(from) + d + all.length) % all.length]); };
  const icon = () => { $('playIcon').setAttribute('d', player.playing ? STOP : PLAY); $('play').setAttribute('aria-label', player.playing ? 'Stop' : 'Play'); };
  const toggle = () => { if (player.playing) on.stop(); else on.play(now); icon(); };
  $('play').onclick = toggle; $('live').onclick = () => on.live(); $('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('defenses').onchange = (e) => choose(e.target.value);
  $('edit').onclick = () => { const open = $('editor').hidden; $('editor').hidden = !open; $('edit').setAttribute('aria-expanded', open); $('edit').textContent = open ? 'Done' : 'Write his orders'; };
  $('bpm').oninput = (e) => { now = makeDefense({ ...now, bpm: e.target.value }); $('bpmOut').textContent = now.bpm; on.tempo(now.bpm); };
  $('bpm').onchange = () => { touched = true; show(); };
  $('volume').oninput = (e) => { player.setVolume(e.target.value / 100); keep(); };
  $('picture').onchange = $('angle').onchange = keep;
  addEventListener('keydown', (e) => {
    if (document.body.classList.contains('live') || e.altKey || e.metaKey || e.ctrlKey || e.target.matches?.('input:not([type=range]), select')) return;
    const key = e.key.toLowerCase(), act = key === 'd' ? 'slam' : moves.find(([, m]) => m.key === key)?.[0];
    if (act) { if (!e.repeat) strike(act); } else if (e.key === ' ' && !e.target.matches?.('button')) { e.preventDefault(); if (!e.repeat) toggle(); }
  });
  show();
  return {
    mine, get now() { return now; }, get picture() { return $('picture').value; }, get angle() { return $('angle').value; }, refresh: icon,
    /** Lights the step that is being heard at `beat` of `scene` (null: none). */
    at(beat, scene) {
      if ($('editor').hidden) return;
      const long = /[^.]/.test(tidy(now.steps).slice(8)) ? 16 : 8, i = beat === null || !scene || !now.steps ? -1 : Math.floor((beat - scene.wave.from) * 2 + 1e-6) % long; if (i === lit) return;
      for (const [, { key }] of moves) { cells[key][lit]?.classList.remove('now'); cells[key][i]?.classList.add('now'); } lit = i;
    },
  };
}
