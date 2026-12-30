import { HERO_BEARDS } from './beard.js';
import { HERO_CUTS } from './cuts.js';
import { MARK_COLORS, MARKS } from './marks.js';
import { EMBLEM_CHOICES, EYES, MASKS } from './mask.js';
import { HERO_PIERCINGS, piercingOf } from './piercings.js';
import { SHAPES } from './shape.js';
import { HERO_TATTOOS, tattooOf } from './tattoos.js';

/** Blend sparse Blender deltas, and those of the fields (`more`, from shape.js), into the rest surface before skeletal deformation. */
export function sculptor(rest, shapes, decode, more = null) {
  const decoded = new Map();
  const positions = rest.position.slice(), normals = rest.normal.slice();
  return (features, defaults) => {
    rest.position.set(positions);
    rest.normal.set(normals);
    for (const key of Object.keys(shapes)) {
      const amount = features[key] - defaults[key];
      if (amount === 0) continue;
      if (!decoded.has(key)) {
        const [ids, dp, dn] = shapes[key].map((s) => decode(s).buffer);
        decoded.set(key, [new Uint16Array(ids), new Int16Array(dp), new Int8Array(dn)]);
      }
      const [ids, dp, dn] = decoded.get(key);
      for (let i = 0; i < ids.length; i++) {
        for (let axis = 0; axis < 3; axis++) {
          const j = 3 * ids[i] + axis, n = 3 * i + axis;
          rest.position[j] += dp[n] * amount / 10000;
          rest.normal[j] += dn[n] * amount / 63;
        }
      }
    }
    if (more) for (const key of Object.keys(SHAPES)) {
      const amount = (features[key] ?? 0) - (defaults[key] ?? 0);
      if (amount === 0) continue;
      const [ids, dp, dn] = more.of(key);
      for (let i = 0; i < ids.length; i++) for (let axis = 0; axis < 3; axis++) {
        rest.position[3 * ids[i] + axis] += dp[3 * i + axis] * amount;
        rest.normal[3 * ids[i] + axis] += dn[3 * i + axis] * amount;
      }
    }
  };
}

/** A color of a design's: one written as in CSS or, for what has one of its own, null, which is that one. */
export const colorable = (v, key) => (typeof v === 'string' && /^#?[\da-f]{6}$/i.test(v)) || (v === null && MARK_COLORS[key] === null);

function checked(base, updates, valid) {
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) throw new TypeError('Expected an options object');
  for (const [key, value] of Object.entries(updates)) {
    if (!Object.hasOwn(base, key) || !valid(value, key)) throw new RangeError('Invalid hero setting: ' + key);
  }
  return { ...base, ...updates };
}

/** What is in or on his skin: where it can be, each with what it can be there, and how one is kept. */
export const BODY_ART = Object.freeze({ piercings: [HERO_PIERCINGS, piercingOf], tattoos: [HERO_TATTOOS, tattooOf] });
/** A design with none of it: every place there is, null. */
export const unmarked = () => Object.fromEntries(Object.entries(BODY_ART).map(([k, [places]]) => [k, Object.fromEntries(Object.keys(places).map((p) => [p, null]))]));
/** `base`, all he has of `kind`, with what `patch` says of some places put in; checked. */
export function marked(kind, base, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new TypeError(`Expected an object of ${kind}`);
  const [, kept] = BODY_ART[kind], out = { ...base };
  for (const [place, v] of Object.entries(patch)) try { out[place] = kept(place, v); } catch (e) { throw new RangeError(e.message.replace(/^shonen: /, ''), { cause: e }); }
  return out;
}

/** A design is plain data. Validate a whole preset before changing anything on screen. */
export function creator(data, parts, group, body, skeleton, textures, atlases, changed = () => {}, worn = null, beards = null, cuts = null, marks = null) {
  const { height, offset } = data;
  const limits = { Height: [1.55, 2.15, height], ...data.limits };
  const choices = {
    ...data.wardrobe?.choices,
    hairStyle: [...new Set(parts.filter((p) => p.cut).map((p) => p.cut)), ...(cuts ? HERO_CUTS : [])],
    eyes: ['brown', 'lightblue', 'bluegreen'],
    ...MARKS, piercings: HERO_PIERCINGS, tattoos: HERO_TATTOOS,
    pattern: atlases.suit?.patterns ?? [],
    ...(beards && { beard: [...HERO_BEARDS] }),
    ...(worn && { mask: [...MASKS], lens: [...EYES], emblem: [...EMBLEM_CHOICES] }),
  };
  // The sculpt deltas start at the neutral geometry, while Reset should
  // recover the portrait the artist chose in Blender.
  const neutral = Object.fromEntries(Object.entries(limits).map(([k, range]) => [k, range[2]]));
  const portrait = { ...data.portrait, ...data.wardrobe?.portrait };
  for (const [key, value] of Object.entries(portrait)) {
    limits[key] = [limits[key][0], limits[key][1], value];
  }
  const initial = {
    ...data.wardrobe?.defaults,
    figure: data.sex, callsign: data.name,
    features: { ...neutral, ...portrait },
    colors: { ...Object.fromEntries(Object.entries(data.swatches).map(([k, hex]) => [k, '#' + hex])), ...MARK_COLORS },
    parts: { cape: true, crest: true, hair: true, collar: true, bracers: true, belt: true, cuffs: true },
    hairStyle: data.cut, eyes: data.eyes, pattern: 'classic',
    ...Object.fromEntries(Object.entries(MARKS).map(([k, all]) => [k, all[0]])), ...unmarked(),
    ...(beards && { beard: 'none' }),
    ...(worn && { mask: 'none', lens: 'open', emblem: 'crest' }),
  };
  let current = { ...initial, features: neutral };
  const clone = (design) => ({ ...design, colors: { ...design.colors }, parts: { ...design.parts }, features: { ...design.features }, piercings: { ...design.piercings }, tattoos: { ...design.tattoos } });

  function visible(part, state) {
    if (worn) {
      // A mask lies over the brows, a lit lens over the eye, and a cowl over the hair; an emblem is worn in place of the crest.
      if (state.mask !== 'none' && part.mesh.material.name.startsWith('Brows')) return false;
      if (state.mask !== 'none' && state.lens === 'lit' && part.iris) return false;
      if (state.mask === 'cowl' && part.cut) return false;
      if (state.emblem !== 'crest' && part.slot === 'crest') return false;
    }
    // (What he has had put in his lobes is worn there, and not the wardrobe's.)
    if ((state.piercings.lobeL || state.piercings.lobeR) && part.mesh.name.startsWith('Earrings')) return false;
    if (part.visibility) {
      const rule = part.visibility;
      return rule.values.includes(rule.axes.map((key) => state[key]).join('|'));
    }
    if (data.wardrobe && state.Top !== data.wardrobe.defaults.Top) {
      // The civilian skin patches replace the full suit and exposed face.
      return part.cut || part.iris || part.mesh.material.name.startsWith('Brows');
    }
    return true;
  }

  // Only the suit comes in patterns.
  const paint = (key, design) => atlases[key].paint(design.colors, key === 'suit' ? design.pattern : undefined);

  function customize(patch) {
    const next = checked(current, patch, (v, key) => {
      if (key === 'figure') return v === initial.figure;
      if (key === 'callsign') return typeof v === 'string' && v.trim().length && v.length <= 48;
      if (Object.hasOwn(BODY_ART, key)) return true;
      if (Object.hasOwn(choices, key)) return choices[key].includes(v);
      return true;
    });
    for (const kind of Object.keys(BODY_ART)) if (kind in patch) next[kind] = marked(kind, current[kind], patch[kind]);
    if ('parts' in patch) next.parts = checked(current.parts, patch.parts, (v) => typeof v === 'boolean');
    if ('features' in patch) next.features = checked(current.features, patch.features, (v, key) => {
      const [min, max] = limits[key];
      return Number.isFinite(v) && v >= min && v <= max;
    });
    if ('colors' in patch) {
      next.colors = checked(current.colors, patch.colors, colorable);
      for (const [key, value] of Object.entries(next.colors)) if (value !== null) next.colors[key] = '#' + value.replace('#', '');
    }

    const turned = Object.keys(neutral).filter((k) => next.features[k] !== current.features[k]);
    group.name = next.callsign;
    const scale = next.features.Height / height;
    body.scale.setScalar(scale);
    body.position.y = offset * scale;
    for (const [key, atlas] of Object.entries(atlases)) {
      const recut = key === 'suit' && next.pattern !== current.pattern;
      if (recut || atlas.swatches.some((name) => next.colors[name] !== current.colors[name])) paint(key, next);
    }
    for (const p of parts) {
      const { mesh, slot, swatch, cut } = p;
      const shown = (next.parts[slot] ?? true) && (!cut || next.hairStyle === cut) && !!visible(p, next);
      const reveal = shown && !mesh.visible;
      mesh.visible = shown;
      // (Said of itself too, for whatever goes through his meshes one at a time.)
      if (p.soft) p.soft.visible = shown;
      if (p.iris) mesh.material.map = marks?.iris(next) ?? textures[next.eyes + '_eye.png'];
      if (Object.hasOwn(next.colors, swatch)) {
        mesh.material.color.set(next.colors[swatch]);
        if (p.shade && p.shade !== 1) mesh.material.color.multiplyScalar(p.shade);
        p.edges?.color.copy(mesh.material.color);
        if (swatch === 'Core') mesh.material.emissive.copy(mesh.material.color);
      }
      // Recompute only affected pieces, and always from the original shape.
      const reshaped = turned.some((k) => p.keys.includes(k) || p.grown.moves(k));
      if (reshaped) p.sculpt(next.features, neutral);
      if (shown && (reshaped || reveal)) p.deform(skeleton);
    }
    worn?.show(next, turned.length > 0);
    beards?.show(next);
    // (A cowl covers these as it does the rest.)
    cuts?.show((next.parts.hair ?? true) && !(worn && next.mask === 'cowl') ? next.hairStyle : null, next.colors.Hair);
    marks?.show(next);
    current = next;
    changed();
  }

  for (const key of Object.keys(atlases)) paint(key, initial);
  return {
    get design() { return clone(current); },
    get defaults() { return clone(initial); },
    get colors() { return { ...current.colors }; },
    get parts() { return { ...current.parts }; },
    get features() { return { ...current.features }; },
    get piercings() { return { ...current.piercings }; },
    get tattoos() { return { ...current.tattoos }; },
    get height() { return current.features.Height; },
    limits, choices, customize, looks: data.wardrobe?.presets,
    /** Resolves once the colors and the pattern last asked for are on the figure: a pattern's pictures are decoded when first worn. */
    painted: () => Promise.all(Object.values(atlases).map((atlas) => atlas.ready)),
    setColors: (colors) => customize({ colors }),
    setFeatures: (features) => customize({ features }),
    setPiercings: (piercings) => customize({ piercings }),
    setTattoos: (tattoos) => customize({ tattoos }),
    setPart: (slot, on) => customize({ parts: { [slot]: on } }),
    setCape: (on) => customize({ parts: { cape: on } }),
    reset: () => customize(initial),
  };
}
