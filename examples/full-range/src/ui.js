/** The strip along the foot of the page, and the sheet it opens: programs, every move, a routine of one's own, and what there is to train with. */
import { HELD } from './director.js';
import { LIST, MOVES, worked } from './moves.js';
import at from './pictures.json';
import pictures from './pictures.webp';
import { AVOID, KITS, LEVELS, PROGRAMS } from './programs.js';
import { DEFAULTS, lacking } from './session.js';
import { MUSIC } from './sound.js';

const store = { read(k, or) { try { return JSON.parse(localStorage.getItem(`full-range/${k}`)) ?? or; } catch { return or; } }, write(k, v) { try { localStorage.setItem(`full-range/${k}`, JSON.stringify(v)); } catch { /* A private window: it is kept for as long as the page is open. */ } } };
/** What was chosen the last time. */
export const kept = { options() { const o = { ...DEFAULTS, ...store.read('options', {}) }; o.routine = (o.routine ?? []).filter((id) => MOVES[id]); if (!PROGRAMS[o.program] && !(o.program === 'mine' && o.routine.length)) o.program = DEFAULTS.program; if (!LEVELS[o.level]) o.level = DEFAULTS.level; return o; } };

const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); e.append(...kids.flat().filter((q) => q !== null && q !== undefined)); return e; };
const ICONS = { play: 'M7 4.5v15l13-7.5z', pause: 'M6 4.5h4.4v15H6zM13.6 4.5H18v15h-4.4z', back: 'M18.5 5v14L8 12zM5 5h2.6v14H5z', on: 'M5.500 5v14L16 12zM16.400 5H19v14h-2.600z', close: 'M6.400 4.600 12 10.200l5.600-5.600 1.800 1.800L13.800 12l5.600 5.600-1.800 1.800L12 13.800l-5.600 5.600-1.800-1.800L10.200 12 4.600 6.400z', loud: 'M4 9v6h4l5 4.500v-15L8 9zM15.500 8.200a5 5 0 0 1 0 7.600M17.800 5.600a8.600 8.600 0 0 1 0 12.800', mute: 'M4 9v6h4l5 4.500v-15L8 9zM16 9.500l5 5M21 9.500l-5 5' };
const icon = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (/loud|mute/.test(n)) s.classList.add('line'); p.setAttribute('d', ICONS[n]); s.append(p); return s; };
const select = (label, choices, value, change) => { const s = el('select', { 'aria-label': label, on: { change: () => change(s.value) } }, Object.entries(choices).map(([v, n]) => el('option', { value: v }, n))); s.value = value; return s; };
const picture = (id) => { const i = at.ids.indexOf(id), row = Math.ceil(at.ids.length / at.cols); return el('span', { className: 'picture', style: `background-image:url(${pictures});background-size:${at.cols * 100}% ${row * 100}%;background-position:${((i % at.cols) / (at.cols - 1)) * 100}% ${(Math.floor(i / at.cols) / Math.max(1, row - 1)) * 100}%` }); };
const AMOUNT = { calm: 'Calm', poster: 'Poster', fried: 'Fried' }, PACE = { '0.75': 'Slow', '0.90': 'Easy', '1.0': 'Usual', '1.10': 'Brisk', '1.25': 'Fast' }, MINUTES = [2, 5, 10, 15, 20, 30, 45];
const SHOWN = { all: 'All of them', desk: 'At a desk', stretch: 'Stretches', none: 'No equipment', ...Object.fromEntries(Object.entries(KITS).filter(([k]) => !['mat', 'chair'].includes(k))) };
const shows = (m, f) => (f === 'all' ? true : f === 'desk' ? m.desk : f === 'stretch' ? m.stretch : f === 'none' ? !m.stretch && !m.needs.some((n) => KITS[n]) : m.needs.includes(f));

export function createControls({ player, coach, sessions, begin, live, toggle, skip, change }) {
  const strip = document.querySelector('#strip'), panel = document.querySelector('#panel'), say = document.querySelector('#say'), body = document.body.classList; let tab = 'programs', filter = 'all', open = null, options = kept.options();
  const ui = { amount: store.read('amount', 'poster'), held: 'director', voice: store.read('voice', true), rev: 0 };
  player.volume = store.read('volume', 0.8); player.music = MUSIC[store.read('music', 'disco')] ? store.read('music', 'disco') : 'disco';
  const save = (o) => { options = { ...options, ...o }; store.write('options', options); };
  const start = (o) => { save(o.program === 'one' ? {} : o); begin({ ...options, ...o }); if (innerWidth < 900) ui.close(); ui.refresh(); };
  /** What is had or wanted changes what comes after this move, without starting again. */
  const adjust = (o) => { save(o); change({ ...o }); draw(); ui.refresh(); };

  // ——— The strip.
  const button = (name, i, f, more = {}) => el('button', { type: 'button', 'aria-label': name, title: name, className: 'round', on: { click: f }, ...more }, icon(i));
  const play = button('Pause', 'pause', () => { toggle(); ui.refresh(); }), sound = button('Turn the sound on', 'mute', () => { player.setLoud(!player.loud); if (!player.loud) coach.hush(); ui.refresh(); }), name = el('b'), about = el('span', { title: 'Time left' }), choose = el('button', { type: 'button', className: 'choose', 'aria-expanded': 'false', on: { click: () => (panel.hidden ? ui.open() : ui.close()) } }, name, about);
  const volume = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: player.volume, 'aria-label': 'Volume', on: { input: () => { player.setVolume(Number(volume.value)); store.write('volume', player.volume); if (!player.loud) { player.setLoud(true); ui.refresh(); } } } });
  const amount = select('How it is printed', AMOUNT, ui.amount, (v) => { ui.amount = v; store.write('amount', v); });
  strip.append(el('div', { className: 'group' }, button('Back one move', 'back', () => skip(-1)), play, button('On to the next move', 'on', () => skip(1))), choose, el('div', { className: 'group sound' }, sound, volume),
    el('div', { className: 'group more' }, select('Pace', PACE, '1.0', (v) => player.setPace(Number(v))), select('Camera', HELD, 'director', (v) => { ui.held = v; }), amount, el('button', { type: 'button', className: 'plain', title: 'Him and nothing else, with sound, until you click', on: { click: live } }, 'Stream')));

  // ——— The sheet.
  const chips = (all, has, turn) => el('div', { className: 'chips' }, Object.entries(all).map(([k, n]) => el('button', { type: 'button', 'aria-pressed': String(has(k)), on: { click: () => turn(k) } }, n))), flip = (list, k) => (list.includes(k) ? list.filter((q) => q !== k) : [...list, k]);
  const row = (label, control) => el('label', { className: 'row' }, el('span', {}, label), control);
  const TABS = {
    programs: ['Programs', () => {
      const groups = {}; for (const [id, p] of Object.entries(PROGRAMS)) (groups[p.group] ??= []).push([id, p]); const now = sessions().options;
      return [el('div', { className: 'pair' }, row('Length', select('Length', Object.fromEntries(MINUTES.map((m) => [m, `${m} minutes`])), String(options.minutes), (v) => adjust({ minutes: Number(v) }))), row('Level', select('Level', Object.fromEntries(Object.entries(LEVELS).map(([k, l]) => [k, l.name])), options.level, (v) => adjust({ level: v })))),
        ...Object.entries(groups).map(([g, list]) => el('section', {}, el('h2', {}, g), list.map(([id, p]) => { const no = lacking(id, options); return el('button', { type: 'button', className: 'program', disabled: no.length > 0, 'aria-current': String(now.program === id), on: { click: () => start({ program: id }) } }, el('b', {}, p.name), el('span', {}, no.length ? `Needs: ${no.map((k) => KITS[k].toLowerCase()).join(', ')}. Add it under Equipment.` : p.say)); })))];
    }],
    moves: ['Moves', () => {
      if (open) { const m = MOVES[open], mine = options.routine.includes(open); return [el('button', { type: 'button', className: 'plain', on: { click: () => { open = null; draw(); } } }, 'All moves'), el('div', { className: 'card' }, picture(m.id), el('h2', {}, m.name), m.works && Object.keys(m.works).length ? el('p', {}, `Works ${worked(m).join(', ')}.`) : null, el('ul', {}, m.cues.map((c) => el('li', {}, c))), el('dl', {}, ...[['Easier', m.easier], ['Harder', m.harder], ['Not like this', m.wrong]].filter(([, v]) => v).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])), el('div', { className: 'act' }, el('button', { type: 'button', className: 'main', on: { click: () => start({ program: 'one', one: m.id, minutes: 5 }) } }, 'Do this one'), el('button', { type: 'button', className: 'plain', on: { click: () => { save({ routine: flip(options.routine, m.id) }); draw(); } } }, mine ? 'Take out of my routine' : 'Add to my routine')))]; }
      return [row('Show', select('Which moves', SHOWN, filter, (v) => { filter = v; draw(); })), el('div', { className: 'grid' }, LIST.filter((m) => shows(m, filter)).map((m) => el('button', { type: 'button', className: 'move', on: { click: () => { open = m.id; draw(); } } }, picture(m.id), el('span', {}, m.name))))];
    }],
    mine: ['Routine', () => (options.routine.length ? [el('ol', { className: 'mine' }, options.routine.map((id, i) => el('li', {}, picture(id), el('span', {}, MOVES[id].name), el('button', { type: 'button', className: 'plain', disabled: i === 0, 'aria-label': `Move ${MOVES[id].name} up`, on: { click: () => { const r = [...options.routine]; [r[i - 1], r[i]] = [r[i], r[i - 1]]; save({ routine: r }); draw(); } } }, 'Up'), button(`Take out ${MOVES[id].name}`, 'close', () => { save({ routine: options.routine.filter((q) => q !== id) }); draw(); })))), el('button', { type: 'button', className: 'main', on: { click: () => start({ program: 'mine' }) } }, 'Start my routine'), el('p', {}, `It goes round until ${options.minutes} minutes are up. Set the length under Programs.`)] : [el('p', {}, 'Nothing in it yet. Under Moves, open one and choose Add to my routine.'), el('button', { type: 'button', className: 'main', on: { click: () => { tab = 'moves'; draw(); } } }, 'Look through the moves')])],
    settings: ['Equipment', () => [el('h2', {}, 'What you have'), chips(KITS, (k) => options.kit.includes(k), (k) => adjust({ kit: flip(options.kit, k) })), el('h2', {}, 'Leave out'), chips(AVOID, (k) => options.avoid.includes(k), (k) => adjust({ avoid: flip(options.avoid, k) })), el('p', {}, 'Changes start with the next move.'), el('h2', {}, 'Sound'), row('Music', select('Music', MUSIC, player.music, (v) => { player.setMusic(v); store.write('music', v); })),
      coach.has ? chips({ voice: 'Coach calls out the moves' }, () => ui.voice, () => { ui.voice = !ui.voice; store.write('voice', ui.voice); if (!ui.voice) coach.hush(); draw(); }) : null, el('p', { className: 'small' }, 'Warm up first, stop if something hurts, and ask a doctor before you start if you have an injury or a condition.')]],
  };
  function draw() { if (panel.hidden) return; const was = document.activeElement?.closest?.('#panel') ? document.activeElement.textContent : null, high = panel.querySelector('.inside')?.scrollTop ?? 0, same = panel.dataset.at === tab + open; panel.dataset.at = tab + open;
    panel.replaceChildren(el('header', {}, el('div', { className: 'tabs' }, Object.entries(TABS).map(([k, [n]]) => el('button', { type: 'button', 'aria-pressed': String(tab === k), on: { click: () => { tab = k; open = null; draw(); } } }, n))), button('Close', 'close', () => ui.close())), el('div', { className: 'inside' }, TABS[tab][1]()));
    if (same) panel.querySelector('.inside').scrollTop = high; if (was) [...panel.querySelectorAll('button')].find((b) => b.textContent === was)?.focus({ preventScroll: true }); }
  Object.assign(ui, {
    open(to) { if (to) tab = to; panel.hidden = false; body.add('open'); draw(); ui.refresh(); }, close() { panel.hidden = true; body.remove('open'); ui.refresh(); },
    refresh() { ui.rev++; const on = player.playing; play.replaceChildren(icon(on ? 'pause' : 'play')); play.title = on ? 'Pause' : 'Play'; play.setAttribute('aria-label', play.title); sound.replaceChildren(icon(player.loud ? 'loud' : 'mute')); sound.title = player.loud ? 'Turn the sound off' : 'Turn the sound on'; sound.setAttribute('aria-label', sound.title); sound.classList.toggle('ask', !player.loud); choose.setAttribute('aria-expanded', String(!panel.hidden)); const s = sessions().session(player.now()); name.textContent = s.name; if (!panel.hidden && tab === 'programs') for (const b of panel.querySelectorAll('.program')) b.setAttribute('aria-current', String(b.querySelector('b').textContent === s.name)); },
    at(seg, beat, t) { const s = sessions().session(t), left = Math.max(0, s.from + s.long - t) / player.pace, words = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`; if (about.textContent !== words) about.textContent = words; if (name.textContent !== s.name) ui.refresh(); const now = seg.move ? `${seg.kind === 'ready' ? 'Next: ' : ''}${seg.move.name}` : seg.title; if (say.textContent !== now) say.textContent = now; },
  });
  addEventListener('keydown', (e) => { if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey || body.contains('live')) return; if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); play.click(); } else if (e.key === 'ArrowRight') skip(1); else if (e.key === 'ArrowLeft') skip(-1); else if (e.key === 'm') sound.click(); else if (e.key === 'Escape' && !panel.hidden) { ui.close(); choose.focus(); } });
  ui.refresh(); return ui;
}
