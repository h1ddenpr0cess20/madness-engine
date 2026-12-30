import './creator.css';
import { GEAR_PAGES, TEAM_SWATCHES } from './creator-gear.js';

/**
 * The character creator, for the heroes and for everybody built on their bodies. What it edits is the design a game gives createHero,
 * createFootballPlayer and the rest of them, so what is saved here is loaded there as it is.
 */

/** The sliders, page by page and group by group. One the figure lacks is left out. */
const SLIDERS = {
  Body: {
    Build: ['Height', 'Muscle', 'Mass', 'V taper'],
    Torso: ['Chest', 'Waist', 'Belly', 'Hips', 'Glutes'],
    'Head, neck and limbs': ['Head size', 'Neck size', 'Arm size', 'Hands', 'Leg size'],
  },
  Face: {
    Head: ['Face shape', 'Forehead', 'Cheekbones', 'Cheeks', 'Cheek plane', 'Jaw', 'Chin', 'Chin dimple'],
    Eyes: ['Eye size', 'Eye spacing', 'Eye tilt', 'Blink'],
    Brows: ['Brow height', 'Brow slope', 'Brow thickness'],
    Nose: ['Nose width', 'Nose bridge', 'Nose length', 'Nose tip'],
    Mouth: ['Mouth width', 'Lip volume', 'Upper lip', 'Lower lip', 'Smile', 'Half smile'],
    Ears: ['Ear size', 'Ear angle', 'Ear point'],
  },
  Skin: { Marks: ['Age', 'Freckles'] },
  Makeup: { Eyes: ['Eyeshadow', 'Eyeliner'], Cheeks: ['Blush'] },
};
/** Where he can be pierced and tattooed, group by group: what each is called, and its place on a design, or his left and his right one. */
const both = (name) => [`${name}L`, `${name}R`];
const HOLES = {
  Face: [['Brow', both('brow')], ['Bridge', ['bridge']], ['Nostril', both('nostril')], ['Septum', ['septum']], ['Cheek', both('cheek')]],
  Mouth: [['Over the lip', ['medusa']], ['Beside that', both('monroe')], ['Lower lip', both('lip')], ['Under the lip', ['labret']]],
  Ears: [['Lobe', both('lobe')], ['Lobe, second', both('lobe2')], ['Lobe, third', both('lobe3')], ['Helix, upper', both('helix')], ['Helix, lower', both('helix2')], ['Industrial', both('industrial')], ['Tragus', both('tragus')], ['Conch', both('conch')]],
};
const INKED = {
  'Head and neck': [['Whole face', ['face']], ['Temple', both('temple')], ['Cheek', both('cheek')], ['Neck', both('neck')], ['Throat', ['throat']], ['Nape', ['nape']]],
  Arms: [['Sleeve', both('sleeve')], ['Upper arm', both('upper')], ['Arm band', both('band')], ['Forearm', both('forearm')], ['Inner forearm', both('inner')], ['Wrist band', both('wrist')]],
  Hands: [['Back of hand', both('hand')], ['Knuckles', both('knuckles')]],
};
const BUILDS = {
  Average: {}, Lean: { Muscle: -0.3, Mass: -0.13, 'V taper': 0.1, Waist: -0.24, Hips: -0.12, Belly: -0.3 }, Athletic: { Muscle: 0.15, Mass: 0.05, 'V taper': 0.29, Waist: -0.14, Chest: 0.2 },
  Power: { Muscle: 0.23, Mass: 0.23, 'V taper': 0.26, Waist: 0.19, Hips: 0.15, 'Neck size': 0.5, 'Arm size': 0.4, 'Leg size': 0.3 }, Heavy: { Muscle: -0.1, Mass: 0.32, Waist: 0.4, Hips: 0.3, Belly: 0.85, Chest: 0.3, Cheeks: 0.6, 'Neck size': 0.5, 'Arm size': 0.4, 'Leg size': 0.4 },
  Slight: { Muscle: -0.5, Mass: -0.2, 'V taper': -0.2, 'Neck size': -0.5, 'Arm size': -0.6, 'Leg size': -0.5, Chest: -0.4 },
};
const TONES = ['#ffe9dc', '#ffe3cd', '#f3cdb5', '#e6b896', '#d39c74', '#b97f58', '#9a6242', '#7a4a32', '#5c3524', '#432519'];
const DYES = ['#171210', '#2b1c14', '#4a2f1f', '#6d3824', '#8d5a34', '#b76534', '#c99a5b', '#e7c892', '#9d9890', '#f1efec', '#376592', '#981554', '#2f7a4a', '#6a3fa0'];
const IRISES = ['#5a3818', '#7a5a1c', '#8a7a3a', '#4e7a3a', '#3f8a7a', '#4a7fb0', '#8a9aa8', '#6a3fa0', '#a32a22', '#d8b030'];
const LIPS = ['#b5685a', '#a34a48', '#a3142a', '#7a1f3a', '#d0607a', '#e07a5a', '#5a2430', '#2a1a22'];
const INKS = ['#17242c', '#120e10', '#5a1a1a', '#1a3a6a', '#1f5a3a', '#e8e4da'];
const SHADOWS = ['#5b3b52', '#6a4a34', '#2f6f8f', '#3a6a4a', '#8a5a9a', '#b08a4a', '#22242a', '#a03a4a'];
const SWATCHES = { Skin: TONES, Hair: DYES, Brows: DYES.slice(0, 10), Beard: DYES.slice(0, 10), Eyes: IRISES, Lips: LIPS, Blush: ['#c4504e', '#d0708a', '#c87a50', '#8a3a4a'], Eyeshadow: SHADOWS, Eyeliner: ['#120e10', '#3a2a22', '#1a3a6a', '#1f5a3a', '#5a2a6a', '#e8e4da'], Tattoo: INKS, 'Tattoo fill': ['#8a2f2c', '#2f6f8f', '#3a6a4a', '#b8883a', '#6a3fa0', '#e8e4da'], Jewelry: ['#d3d6d8', '#d8b060', '#d59a7c', '#2a2b2e'], Beads: ['#8fb4c8', '#a01818', '#1f8a5a', '#e8e4da', '#15161a', '#7a4ab0'] };
/** What a color is when it has none of its own. */
const NATURAL = { Eyes: 'As the iris', Lips: 'Bare', Beard: 'As the hair' };
const LABELS = { brown: 'Brown', lightblue: 'Ice blue', bluegreen: 'Sea green', cuffs: 'Boot cuffs', Height: 'Height (m)', Wind: 'Cape wind', scar: 'Scar', mole: 'Mole', captive: 'Bead ring', horseshoe: 'Horseshoe', text: 'Lettering' };
const PALETTES = {
  Captain: ['#c96442', '#d97757', '#262523', '#f0eee6', '#ffd9c4', '#faf9f5'], Lovelace: ['#0f3f45', '#1d7a78', '#15191d', '#d99a6c', '#b6fff0', '#0c2a35'],
  Harbor: ['#12263f', '#c8452f', '#14171c', '#dfe5ea', '#ffd98a', '#c8452f'], Meadow: ['#2c5a3a', '#d8b24a', '#1c211c', '#efe6cc', '#fff2b0', '#2c5a3a'],
  Slate: ['#3b424c', '#8a97a5', '#15181c', '#c9d2da', '#9fe0ff', '#22272e'], Garnet: ['#5a1226', '#b8883a', '#1a1114', '#e8c878', '#ffb0a0', '#2a0c14'],
};
const DYED = ['Suit', 'Panels', 'Leather', 'Alloy', 'Core', 'Cape'];
const GI = { Shirt: 'Gi jacket', Tie: 'Belt', Accent: 'Belt stripes' };
const label = (key) => LABELS[key] ?? key[0].toUpperCase() + key.slice(1);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
/** Near the middle of the range mostly: people are. */
const some = ([min, max, middle], wide = 0.75) => { const t = (Math.random() + Math.random() + Math.random()) / 1.5 - 1; return Math.round((middle + t * wide * (t < 0 ? middle - min : max - middle)) * 100) / 100; };

/** @param {object} sport For somebody in a uniform: `sport`, and the `teams` and `positions` there are. A hero has none. */
export function editCharacter(who, root, { el, focus }, { sport = null, teams = {}, positions = {} } = {}) {
  const panel = el('div', { className: 'creator' }), tabs = el('div', { className: 'creator-tabs', role: 'tablist' }), fields = el('div', { className: 'creator-fields' }), status = el('output', { className: 'creator-status' });
  const button = (text, onclick, more = {}) => el('button', { type: 'button', onclick, ...more }, text), row = (name, ...rest) => el('label', { className: 'creator-row' }, el('span', {}, name), ...rest);
  const line = (...items) => el('div', { className: 'creator-line' }, ...items), heading = (text) => el('h3', { className: 'heading' }, text);
  const choices = { ...who.choices, ...who.choices.gear }, geared = (key) => !!who.choices.gear && Object.hasOwn(who.choices.gear, key);

  // ——— what was done, to be undone
  const past = [], next = [];
  let settled = JSON.stringify(who.design);
  const back = button('↶ Undo', () => step(past, next), { title: 'Undo (Ctrl+Z)' }), forth = button('↷ Redo', () => step(next, past), { title: 'Redo (Ctrl+Shift+Z)' });
  const able = () => { back.disabled = !past.length; forth.disabled = !next.length; };
  /** Once a change is done with (a slider let go of), it is one step. */
  function settle() {
    flush();
    const now = JSON.stringify(who.design);
    if (now === settled) return;
    past.push(settled); if (past.length > 100) past.shift();
    next.length = 0; settled = now; able();
  }
  function step(from, to) {
    settle();
    if (!from.length) return;
    to.push(settled); settled = from.pop();
    who.customize(JSON.parse(settled));
    able(); render();
  }
  // A slider says more than is drawn: what it said last is put on, once a frame.
  let waiting = null, frame = 0;
  function flush() { cancelAnimationFrame(frame); frame = 0; const patch = waiting; waiting = null; if (patch) who.customize(patch); }
  function soon(kind, key, value) { waiting = { ...waiting, [kind]: { ...waiting?.[kind], [key]: value } }; frame ||= requestAnimationFrame(flush); }
  function set(patch, again = true) { flush(); who.customize(patch); status.value = ''; settle(); if (again) render(); }

  // ——— controls
  function range(key) {
    const [min, max] = who.limits[key], own = who.defaults.features[key], name = label(key);
    const input = el('input', { type: 'range', min, max, step: 0.01, value: who.features[key], ariaLabel: name }), value = el('input', { type: 'number', min, max, step: 0.01, value: who.features[key].toFixed(2), ariaLabel: `${name}, value` });
    const undo = button('↺', () => say(own, true), { title: `Back to ${own}`, className: 'creator-reset' });
    const mark = (v) => { undo.style.visibility = Math.abs(v - own) > 0.004 ? 'visible' : 'hidden'; };
    function say(v, done) { v = Math.min(max, Math.max(min, Number(v) || 0)); input.value = v; value.value = v.toFixed(2); mark(v); soon('features', key, v); if (done) settle(); }
    input.oninput = () => say(input.value); input.onchange = settle; input.ondblclick = () => say(own, true); value.onchange = () => say(value.value, true);
    mark(who.features[key]);
    return el('div', { className: 'creator-row' }, el('span', {}, name), input, value, undo);
  }
  function color(key, title = label(key)) {
    const now = who.colors[key], input = el('input', { type: 'color', value: now ?? SWATCHES[key]?.[0] ?? '#808080', ariaLabel: title }), own = NATURAL[key];
    input.oninput = () => soon('colors', key, input.value); input.onchange = () => { settle(); render(); };
    const box = row(title, input, el('code', {}, now ?? own));
    if (!SWATCHES[key]) return box;
    const chips = el('div', { className: 'creator-chips' }, ...(own ? [button(own, () => set({ colors: { [key]: null } }), { className: now === null ? 'on natural' : 'natural' })] : []),
      ...SWATCHES[key].map((hex) => { const b = button('', () => set({ colors: { [key]: hex } }), { title: `${title} ${hex}`, ariaLabel: `${title} ${hex}`, className: hex === now ? 'chip on' : 'chip' }); b.style.background = hex; return b; }));
    return el('div', { className: 'creator-color' }, box, chips);
  }
  function choose(key, title = label(key)) {
    const options = choices[key];
    const menu = el('select', {}, ...options.map((v) => el('option', { value: v }, label(v))));
    menu.value = geared(key) ? who.gear[key] : who.design[key];
    const put = (v) => set(geared(key) ? { gear: { [key]: v } } : { [key]: v });
    menu.onchange = () => put(menu.value);
    const turn = (by) => put(options[(options.indexOf(menu.value) + by + options.length) % options.length]);
    return el('div', { className: 'creator-row' }, el('span', {}, title), button('‹', () => turn(-1), { ariaLabel: `${title}: the one before` }), menu, button('›', () => turn(1), { ariaLabel: `${title}: the next` }));
  }
  const toggle = (slot) => { const input = el('input', { type: 'checkbox', checked: who.parts[slot] }); input.onchange = () => set({ parts: { [slot]: input.checked } }); return el('label', {}, input, label(slot)); };
  const palette = (name, values, onclick) => { const b = button(name, onclick); b.prepend(...values.map((v) => { const i = el('i', {}); i.style.background = v; return i; })); return b; };
  const sliders = (page) => Object.entries(SLIDERS[page]).flatMap(([group, keys]) => { const have = keys.filter((k) => k in who.limits); return have.length ? [heading(group), ...have.map(range)] : []; });

  /** A piercing's or a tattoo's place, or his left and his right one side by side, and under it what else can be said of what is there. */
  function place(kind, title, places) {
    const now = who.design[kind], worn = places.filter((p) => now[p]), type = kind === 'piercings' ? 'type' : 'of', name = (p) => (places.length > 1 ? `${title}, ${p.endsWith('L') ? 'left' : 'right'}` : title);
    const menus = places.map((p) => {
      const menu = el('select', { ariaLabel: name(p), title: name(p), className: now[p] ? 'on' : '' }, el('option', { value: '' }, places.length > 1 ? (p.endsWith('L') ? 'Left' : 'Right') : 'None'), ...choices[kind][p].map((v) => el('option', { value: v }, label(v))));
      menu.value = now[p]?.[type] ?? '';
      menu.onchange = () => set({ [kind]: { [p]: menu.value ? { ...(now[p] && { size: now[p].size, turn: now[p].turn }), [type]: menu.value } : null } });
      return menu;
    });
    const out = [el('div', { className: 'creator-place' }, el('span', {}, title), ...menus)];
    const more = (text, key, min, max, step) => {
      const input = el('input', { type: 'range', min, max, step, value: now[worn[0]][key], ariaLabel: `${title}, ${text.toLowerCase()}` });
      input.onchange = () => set({ [kind]: Object.fromEntries(worn.map((p) => [p, { ...now[p], [key]: Number(input.value) }])) }, false);
      return el('label', { className: 'creator-more' }, el('span', {}, text), input);
    };
    if (worn.length && places[0] !== 'face') out.push(...(kind === 'piercings' ? [more('Size', 'size', 0.5, 2.5, 0.05)] : [more('Size', 'size', 0.4, 2, 0.05), ...(/^(sleeve|band|wrist)/.test(places[0]) ? [] : [more('Turn', 'turn', -180, 180, 5)])]));
    for (const p of worn) if (now[p].text !== undefined) {
      const words = el('input', { type: 'text', value: now[p].text, maxLength: p.startsWith('knuckles') ? 4 : 24, ariaLabel: `${name(p)}, what it says` });
      words.onchange = () => set({ [kind]: { [p]: { ...now[p], text: words.value || ' ' } } }, false);
      out.push(el('label', { className: 'creator-more' }, el('span', {}, places.length > 1 ? (p.endsWith('L') ? 'Left says' : 'Right says') : 'Says'), words));
    }
    return out;
  }
  const placed = (kind, groups) => Object.entries(groups).flatMap(([group, list]) => [heading(group), ...list.flatMap(([title, places]) => place(kind, title, places))]);
  const every = (kind, v = null) => Object.fromEntries(Object.keys(choices[kind]).map((p) => [p, v]));

  // ——— chance
  /** Features of somebody there might be: none of the expressions, and nothing past what a person has. */
  const chance = {
    Body: () => ({ features: Object.fromEntries(Object.values(SLIDERS.Body).flat().filter((k) => k in who.limits).map((k) => [k, some(who.limits[k], k === 'Height' ? 0.45 : 0.6)])), colors: { Skin: pick(TONES) } }),
    Face: () => ({ features: Object.fromEntries(Object.values(SLIDERS.Face).flat().filter((k) => k in who.limits && !['Blink', 'Smile', 'Half smile', 'Ear point'].includes(k)).map((k) => [k, some(who.limits[k])])), eyes: pick(choices.eyes), colors: { Eyes: Math.random() < 0.5 ? null : pick(IRISES.slice(0, 7)) } }),
    Hair() { const dye = pick(DYES.slice(0, 10)); return { hairStyle: pick(choices.hairStyle), ...(choices.beard && { beard: Math.random() < 0.5 ? 'none' : pick(choices.beard) }), colors: { Hair: dye, Beard: null, Brows: DYES.indexOf(dye) > 6 ? pick(['#6d4a2c', '#8d6a44']) : dye } }; },
    Skin: () => ({ features: { Age: Math.random() < 0.6 ? 0 : some([0, 1, 0.4]), Freckles: Math.random() < 0.7 ? 0 : some([0, 1, 0.4]) }, scar: Math.random() < 0.8 ? 'none' : pick(choices.scar), mole: Math.random() < 0.75 ? 'none' : pick(choices.mole) }),
    Makeup() { const on = Math.random() < 0.6; return { features: { Eyeshadow: on ? some([0, 1, 0.45]) : 0, Eyeliner: on ? some([0, 1, 0.45]) : 0, Blush: on ? some([0, 1, 0.35]) : 0 }, colors: { Lips: on ? pick(LIPS.slice(0, 6)) : null, Eyeshadow: pick(SHADOWS) } }; },
  };
  /** A few of what there can be, the same on both sides as often as not. */
  function few(kind, most, odds) {
    const all = every(kind);
    for (const [, places] of Object.values(kind === 'piercings' ? HOLES : INKED).flat()) {
      if (Object.values(all).filter(Boolean).length >= most || Math.random() > (typeof odds === 'function' ? odds(places[0]) : odds)) continue;
      const v = pick(choices[kind][places[0]]), pair = Math.random() < 0.5 ? places : [pick(places)];
      for (const p of pair) all[p] = v;
    }
    return { [kind]: all };
  }
  Object.assign(chance, {
    Piercings: () => ({ ...few('piercings', 7, (p) => (p.startsWith('lobe') ? 0.4 : /^(cheek|bridge|monroe|medusa)/.test(p) ? 0.06 : 0.16)), colors: { Jewelry: pick(SWATCHES.Jewelry), Beads: pick(SWATCHES.Beads) } }),
    Tattoos: () => ({ ...few('tattoos', 6, (p) => (/^(face|cheek|temple|throat)/.test(p) ? 0.07 : 0.22)), colors: { 'Tattoo fill': pick(SWATCHES['Tattoo fill']) } }),
  });
  function together(...patches) { const all = {}; for (const p of patches) for (const [k, v] of Object.entries(p)) all[k] = v && typeof v === 'object' ? { ...all[k], ...v } : v; return all; }
  const anyone = () => together(chance.Body(), chance.Face(), chance.Hair(), chance.Skin(), Math.random() < 0.35 ? chance.Piercings() : { piercings: every('piercings') }, Math.random() < 0.3 ? chance.Tattoos() : { tattoos: every('tattoos') }, { features: { Eyeshadow: 0, Eyeliner: 0, Blush: 0 }, colors: { Lips: null } });
  /** What a page has, as it came. */
  function fresh(page) {
    const d = who.defaults, features = Object.values(SLIDERS[page] ?? {}).flat().filter((k) => k in who.limits), only = (from, keys) => Object.fromEntries(keys.filter((k) => k in from).map((k) => [k, from[k]]));
    const more = { Body: [[], ['Skin']], Face: [['eyes'], ['Eyes']], Hair: [['hairStyle', 'beard'], ['Hair', 'Brows', 'Beard']], Skin: [['scar', 'mole'], []], Piercings: [['piercings'], ['Jewelry', 'Beads']], Tattoos: [['tattoos'], ['Tattoo', 'Tattoo fill']], Makeup: [[], ['Lips', 'Blush', 'Eyeshadow', 'Eyeliner']] }[page];
    return { features: only(d.features, features), ...only(d, more[0]), colors: only(d.colors, more[1]) };
  }
  const own = (page) => line(button(`Shuffle ${page.toLowerCase()}`, () => set(chance[page]())), button(`Reset ${page.toLowerCase()}`, () => set(fresh(page))));

  // ——— the pages
  /** What is on his head hides some of these: a way to take it off. */
  function covered() {
    const on = ['Helmet', 'Cap', 'Headpiece'].find((k) => geared(k) && choices[k].includes('None') && who.gear[k] !== 'None');
    return on ? [button(`Take off the ${on.toLowerCase()}`, () => set({ gear: { [on]: 'None' } }))] : [];
  }
  const pages = {
    Body: () => [heading('Presets'), el('div', { className: 'creator-palettes' }, ...Object.entries(BUILDS).map(([name, v]) => button(name, () => set({ features: { ...Object.fromEntries(['Muscle', 'Mass', 'V taper', 'Waist', 'Hips', 'Belly', 'Chest', 'Neck size', 'Arm size', 'Leg size', 'Cheeks'].map((k) => [k, 0])), ...v } })))), color('Skin', 'Skin tone'), ...sliders('Body'), own('Body')],
    Face: () => [...covered(), choose('eyes', 'Iris'), color('Eyes', 'Eye color'), ...sliders('Face'), own('Face')],
    Hair: () => [
      ...covered(), ...(who.parts ? [toggle('hair')] : []), choose('hairStyle', 'Cut'), color('Hair', 'Hair color'), heading('Brows'), color('Brows', 'Brow color'), range('Brow thickness'),
      ...(choices.beard ? [heading('Beard'), choose('beard', 'Beard'), color('Beard', 'Beard color')] : []), own('Hair'),
    ],
    Skin: () => [...covered(), ...sliders('Skin'), ...['mole', 'scar'].map((k) => choose(k)), own('Skin')],
    Piercings: () => [...covered(), color('Jewelry', 'Metal'), color('Beads', 'Beads and stones'), ...placed('piercings', HOLES), own('Piercings')],
    Tattoos: () => [color('Tattoo', 'Ink'), color('Tattoo fill', 'Fill'), el('p', { className: 'creator-note' }, 'Clothes and gloves cover what is under them.'), ...placed('tattoos', INKED), own('Tattoos')],
    Makeup: () => [...covered(), heading('Lips'), color('Lips', 'Lip color'), heading('Eyes'), range('Eyeshadow'), color('Eyeshadow', 'Shadow color'), range('Eyeliner'), color('Eyeliner', 'Liner color'), heading('Cheeks'), range('Blush'), color('Blush', 'Blush color'), own('Makeup')],
  };
  if (sport) {
    const skater = sport === 'figure skater', soldier = sport === 'soldier', referee = skater || sport.endsWith('referee');
    const { number, nameplate } = who.defaults;
    pages[skater ? 'Style' : 'Role'] = () => {
      const digits = el('input', { type: 'number', min: 0, max: 99, step: 1, value: who.number ?? number }), plate = el('input', { type: 'text', value: who.design.nameplate ?? nameplate, maxLength: 14 });
      digits.onchange = () => set({ number: Math.min(99, Math.max(0, Math.round(Number(digits.value) || 0))) });
      plate.onchange = () => set({ nameplate: plate.value });
      return [
        ...(skater || soldier ? [] : [row('Number', digits)]), ...(referee || soldier ? [] : [row('Name on back', plate)]),
        heading(skater ? 'Style' : soldier ? 'Role' : 'Position'), el('div', { className: 'creator-palettes' }, ...Object.keys(positions).map((name) => button(name, () => { flush(); who.setPosition(name); settle(); render(); }))),
        heading(referee ? 'Look' : soldier ? 'Army' : 'Team colors'), el('div', { className: 'creator-palettes' }, ...Object.entries(teams).map(([name, values]) => palette(name, TEAM_SWATCHES[sport].map((k) => values[k]), () => { flush(); who.setTeam(name); settle(); render(); }))),
      ];
    };
    for (const [name, page] of Object.entries(GEAR_PAGES[sport])) pages[name === 'Head' ? 'Headgear' : name] = () => [...page.gear.map((k) => choose(k, k)), heading('Colors'), ...page.colors.map((k) => color(k))];
  } else {
    pages.Mask = () => [choose('mask', 'Mask'), choose('lens', 'Eyes'), choose('emblem', 'Emblem'), heading('Colors'), ...['Mask', 'Mask trim', 'Mask accent', 'Lens', 'Emblem'].map((k) => color(k))];
    pages.Suit = () => [
      choose('pattern', 'Pattern'), heading('Equipment'), el('div', { className: 'creator-parts' }, ...['cape', 'crest', 'belt', 'collar', 'bracers', 'cuffs'].map(toggle)), range('Wind'),
      heading('Colors'), el('div', { className: 'creator-palettes' }, ...Object.entries(PALETTES).map(([name, values]) => palette(name, values.slice(0, 3), () => set({ colors: Object.fromEntries(DYED.map((k, i) => [k, values[i]])) })))), ...DYED.map((k) => color(k)),
    ];
    if (who.looks) pages.Clothes = () => {
      const looks = Object.entries(who.looks), [, first] = looks[0], menu = el('select', {}, el('option', { value: '' }, 'Choose an outfit'), ...looks.map(([name]) => el('option', { value: name }, name)));
      menu.onchange = () => { if (menu.value) set(who.looks[menu.value]); };
      return [
        row('Outfit', menu), ...Object.keys(first).filter((k) => k !== 'colors').map((k) => choose(k, k)), heading('Fabric colors'), ...Object.keys(first.colors).map((k) => color(k, who.design.Top === 'Gi jacket' ? GI[k] ?? k : k)),
        button('Back to the hero suit', () => set({ Top: who.defaults.Top })),
      ];
    };
  }

  const CLOSE = ['Face', 'Hair', 'Skin', 'Makeup', 'Piercings', 'Mask', 'Headgear'];
  let current = sport ? Object.keys(pages)[7] : 'Body';
  const order = sport ? [current, ...Object.keys(pages).filter((p) => p !== current)] : Object.keys(pages);
  function render() {
    fields.replaceChildren(...pages[current]());
    for (const tab of tabs.children) { const on = tab.textContent === current; tab.classList.toggle('on', on); tab.setAttribute('aria-selected', String(on)); }
  }
  for (const page of order) tabs.append(button(page, () => { settle(); current = page; render(); focus(CLOSE.includes(page), who.height); }, { role: 'tab' }));

  // ——— the design, as a whole
  const name = el('input', { type: 'text', value: who.design.callsign, maxLength: 48 });
  name.onchange = () => { name.value = name.value.trim() || who.defaults.callsign; set({ callsign: name.value }, false); };
  const text = () => JSON.stringify(who.design, null, 2), file = el('input', { type: 'file', accept: '.json', hidden: true });
  function load(data) {
    if (!data || typeof data !== 'object') throw new Error('That is not a design.');
    if (data.figure !== who.figure) throw new Error('That design is for the other figure.');
    if (!!data.gear !== !!sport || Object.keys(data.gear ?? {}).some((k) => !geared(k))) throw new Error('That design is for somebody else in the list.');
    set(data); name.value = who.design.callsign; status.value = `Loaded ${who.design.callsign}`;
  }
  file.onchange = async () => {
    const [chosen] = file.files; file.value = '';
    if (!chosen) return;
    try {
      if (chosen.size > 65536) throw new Error('A design is a JSON file of under 64 KB.');
      const data = JSON.parse(await chosen.text());
      if (panel.isConnected) load(data);
    } catch (e) { status.value = e.message; }
  };
  function save() {
    settle();
    const href = URL.createObjectURL(new Blob([text()], { type: 'application/json' }));
    el('a', { href, download: `${who.design.callsign.replace(/[^\w-]+/g, '-')}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  const copy = async () => { settle(); try { await navigator.clipboard.writeText(text()); status.value = 'Copied: paste it into your game'; } catch { status.value = 'The browser would not let it be copied'; } };
  panel.onkeydown = (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || (e.target.type === 'text')) return;
    e.preventDefault(); e.stopPropagation();
    if (e.shiftKey) step(next, past); else step(past, next);
  };
  panel.append(
    row('Name', name), line(back, forth, button('Surprise me', () => set(anyone()), { title: 'Somebody new: body, face, hair and skin' }), button('Reset all', () => { flush(); who.reset(); name.value = who.design.callsign; settle(); render(); })),
    tabs, fields, line(button('Save', save), button('Load', () => file.click()), button('Copy', copy)), file, status,
  );
  root.append(panel);
  able(); render();
}
