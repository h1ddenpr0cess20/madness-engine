/** The two sheets over the controls: one to write a song on, and one to dress the band. What is made on them is kept in this browser. */
import { SHONEN_HAIRSTYLES } from 'madness-engine/people/shonen';
import { drumsOf } from './arrange.js';
import { CLOTHES, LINEUP, ROLES, WHO } from './band.js';
import { FEELS } from './songs.js';

const KEYS = { songs: 'pencil-band.songs', draft: 'pencil-band.draft', lineup: 'pencil-band.lineup' }, LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const keep = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* (Nowhere to keep it: it lasts as long as the page.) */ } }, kept = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const make = (tag, set = {}, ...inside) => { const e = Object.assign(document.createElement(tag), set); e.append(...inside); return e; }, choice = (options, value, onchange) => { const s = make('select', { onchange: () => onchange(s.value) }, ...options.map(([v, t]) => new Option(t, v, false, v === value))); return s; };
const hue = () => `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0')}`, one = (list) => list[Math.floor(Math.random() * list.length)];

/** The chords there are in a key, the ones that belong first. */
export function chordsIn(key, mode, feel) {
  const root = LETTERS.indexOf(key), steps = mode === 'major' ? [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm'], [10, '']] : [[0, 'm'], [3, ''], [5, 'm'], [7, 'm'], [8, ''], [10, ''], [7, '7']], soft = feel === 'city' || feel === 'funk';
  return steps.map(([s, k]) => LETTERS[(root + s) % 12] + (soft && k !== '7' ? (k === 'm' ? 'm7' : s === 0 || s === 5 || s === 3 || s === 8 ? 'maj7' : k) : k));
}
const WAYS = { major: { verse: [0, 4, 5, 3], chorus: [3, 4, 2, 5] }, minor: { verse: [0, 4, 1, 5], chorus: [4, 5, 0, 1] } };
const fresh = () => ({ name: '', bpm: 140, key: 'A', mode: 'minor', feel: 'rock', seed: 1 + Math.floor(Math.random() * 9000), verse: [0, 4, 1, 5], chorus: [4, 5, 0, 1], beat: null });
/** What the sheet has on it, as a song (songs.js). */
export function songFrom(d) {
  const list = chordsIn(d.key, d.mode, d.feel), say = (ns) => ns.map((n) => list[n]).join(' '), lights = [['#ff5a4e', '#ffd05a', '#5aa9ff'], ['#ff7ac0', '#7a8cff', '#5fe0d0'], ['#b56bff', '#ffd23f', '#3fd6a0'], ['#ff8a3c', '#ff4f7b', '#6fd0ff']][d.seed % 4];
  return { name: d.name.trim() || 'Untitled', by: 'written by you', bpm: d.bpm, swing: d.feel === 'city' || d.feel === 'funk' ? 0.25 : 0, key: d.key, mode: d.mode, feel: d.feel, lights, seed: d.seed, words: 'la la na ra sha la na na hey yo ra ri ru ra', ...(d.beat && { beat: d.beat }), draft: d,
    chords: { intro: say(d.chorus), verse: say(d.verse), build: say([d.mode === 'major' ? 3 : 2, d.mode === 'major' ? 3 : 2, d.mode === 'major' ? 4 : 6, d.mode === 'major' ? 4 : 6]), chorus: say(d.chorus), solo: say(d.verse) } };
}
export const savedSongs = () => { const list = kept(KEYS.songs); return Array.isArray(list) ? list.flatMap((d) => { try { return [songFrom({ ...fresh(), ...d })]; } catch { return []; } }) : []; };
export const savedLineup = () => { const own = kept(KEYS.lineup); return Object.fromEntries(WHO.map((who) => [who, { ...LINEUP[who], ...own?.[who] }])); };

export function buildMaker(el, { current, put, remove, index, own, first, open }) {
  let d = { ...fresh(), ...kept(KEYS.draft) }, at;
  const saveAll = () => keep(KEYS.songs, own().map((s) => s.draft)), lanes = () => d.beat ?? drumsOf(d.feel).verse;
  /** What is on the sheet and not played yet is kept too. */
  const note = () => keep(KEYS.draft, at === undefined ? d : null);
  function draw() {
    note(); el.onchange = el.onclick = note;
    const chords = chordsIn(d.key, d.mode, d.feel), bars = (part) => make('div', { className: 'bars' }, ...d[part].map((n, i) => { const s = choice(chords.map((c, k) => [String(k), c]), String(n), (v) => { d[part][i] = Number(v); }); s.setAttribute('aria-label', `${part}, bar ${i + 1}`); return s; }));
    const name = make('input', { type: 'text', value: d.name, maxLength: 28, placeholder: 'Name it', ariaLabel: 'Name', oninput: () => { d.name = name.value; } }), bpm = make('input', { type: 'range', min: 70, max: 190, value: d.bpm, oninput: () => { d.bpm = Number(bpm.value); told.textContent = d.bpm; } }), told = make('output', { textContent: d.bpm });
    const again = (change) => { Object.assign(d, change); draw(); }, play = make('button', { type: 'button', className: 'act main', textContent: 'Play it', onclick: () => { open(); d.name ||= `Untitled ${own().length + (at === undefined ? 1 : 0)}`; at = put(songFrom(structuredClone(d)), at); saveAll(); draw(); } });
    const rows = [
      make('div', { className: 'row' }, name, make('label', {}, 'Feel', choice(Object.entries(FEELS), d.feel, (v) => again({ feel: v, beat: null }))), make('label', {}, 'Key', choice(LETTERS.map((k) => [k, k]), d.key, (v) => again({ key: v })), choice([['major', 'major'], ['minor', 'minor']], d.mode, (v) => again({ mode: v, ...structuredClone(WAYS[v]) }))), make('label', {}, 'Tempo', bpm, told)),
      make('div', { className: 'row' }, make('b', { textContent: 'Verse' }), bars('verse')), make('div', { className: 'row' }, make('b', { textContent: 'Chorus' }), bars('chorus')),
    ];
    const kinds = [['Cymbals', ['.', 'h', 'o', 'r']], ['Snare', ['.', 's', 'g']], ['Kick', ['.', 'k']]], TOLD = { '.': 'rest', h: 'hat', o: 'open hat', r: 'ride', s: 'hit', g: 'soft', k: 'hit' }, grid = make('div', { className: 'grid' });
    kinds.forEach(([title, marks], lane) => { grid.append(make('b', { textContent: title })); for (let s = 0; s < 16; s++) { const b = make('button', { type: 'button' }), show = () => { const c = lanes()[lane][s]; b.setAttribute('aria-pressed', c !== '.'); b.setAttribute('aria-label', `${title}, step ${s + 1}: ${TOLD[c]}`); b.title = TOLD[c]; b.style.opacity = c === 'g' ? 0.55 : ''; b.textContent = c === 'o' ? '○' : c === 'r' ? '◇' : ''; b.style.color = '#1a1420'; }; b.onclick = () => { d.beat ??= [...drumsOf(d.feel).verse]; const row = [...d.beat[lane]]; row[s] = marks[(marks.indexOf(row[s]) + 1) % marks.length]; d.beat = d.beat.map((l, i) => (i === lane ? row.join('') : l)); show(); }; show(); grid.append(b); } });
    const last = make('div', { className: 'row' }, play, make('button', { type: 'button', className: 'act', textContent: 'New tune', title: 'Another melody and solo over the same chords', onclick: () => { d.seed = 1 + Math.floor(Math.random() * 9000); play.click(); } }), make('button', { type: 'button', className: 'act', textContent: 'Roll the dice', onclick: () => { const mode = one(['major', 'minor']), feel = one(Object.keys(FEELS)); again({ ...fresh(), name: d.name, mode, feel, key: one(LETTERS), bpm: { rock: 150, punk: 180, city: 104, funk: 112, ballad: 84 }[feel] + Math.floor(Math.random() * 12) - 6, verse: [0, ...Array.from({ length: 3 }, () => Math.floor(Math.random() * 6))], chorus: Array.from({ length: 4 }, () => Math.floor(Math.random() * 6)) }); } }));
    if (at !== undefined) last.append(make('button', { type: 'button', className: 'act', textContent: 'Start another', onclick: () => { at = undefined; d = fresh(); draw(); } }), make('button', { type: 'button', className: 'act', textContent: 'Delete', onclick: () => { const gone = at; at = undefined; d = fresh(); remove(gone); saveAll(); draw(); } }));
    el.replaceChildren(...rows, grid, last);
  }
  draw();
  // A song of your own that is on is the one on the sheet.
  document.querySelector('#write').addEventListener('click', () => { const s = current(); if (index() >= first && s.draft) { d = structuredClone(s.draft); at = index(); draw(); } });
}

export function buildWardrobe(el, { band, changed }) {
  const HAIR = SHONEN_HAIRSTYLES.map((h) => [h, h[0].toUpperCase() + h.slice(1)]), COLORS = [['hair', 'Hair color'], ['top', 'Main color'], ['under', 'Shirt'], ['legs', 'Pants'], ['print', 'Print'], ['skin', 'Skin']];
  const save = () => keep(KEYS.lineup, band.wear), put = (who, set) => { band.dress(who, set); save(); changed(); };
  function draw() {
    const cards = WHO.map((who) => { const w = band.wear[who], rows = [make('h2', { textContent: ROLES[who] }), make('label', {}, 'Clothes', choice(Object.entries(CLOTHES), w.clothes, (v) => { put(who, { clothes: v }); draw(); })), make('label', {}, 'Hair', choice(HAIR, w.hairstyle, (v) => put(who, { hairstyle: v })))];
      for (const [key, title] of [...COLORS, ...(w.gear ? [['gear', who === 'drums' ? 'Drums' : 'Guitar']] : [])]) { if (key === 'under' && w.clothes === 'tee') continue; const c = make('input', { type: 'color', value: w[key], onchange: () => put(who, { [key]: c.value }) }); rows.push(make('label', {}, title, c)); } return make('div', {}, ...rows); });
    const all = (fn) => { for (const who of WHO) band.dress(who, fn(who)); save(); changed(); draw(); };
    el.replaceChildren(make('div', { className: 'row' }, make('button', { type: 'button', className: 'act main', textContent: 'Surprise me', onclick: () => all((who) => ({ clothes: one(Object.keys(CLOTHES)), hairstyle: one(SHONEN_HAIRSTYLES), hair: hue(), top: hue(), under: one(['#17161f', '#f1efe6', hue()]), legs: one(['#1b1b22', '#2f4668', '#241f2c', hue()]), belt: one(['#101014', '#8c1d2a']), print: hue(), shoes: hue(), ...(LINEUP[who].gear && { gear: hue() }) })) }), make('button', { type: 'button', className: 'act', textContent: 'Put them back', onclick: () => all((who) => LINEUP[who]) })), make('div', { className: 'people' }, ...cards));
  }
  draw();
}
