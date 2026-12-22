/** Blend sparse Blender deltas into the rest surface before skeletal deformation. */
export function sculptor(rest, shapes, decode) {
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
  };
}

function checked(base, updates, valid) {
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) throw new TypeError('Expected an options object');
  for (const [key, value] of Object.entries(updates)) {
    if (!Object.hasOwn(base, key) || !valid(value, key)) throw new RangeError('Invalid Zenith setting: ' + key);
  }
  return { ...base, ...updates };
}

/** A design is plain data. Validate a whole preset before changing anything on screen. */
export function creator(data, parts, group, body, skeleton, textures, suit, changed = () => {}) {
  const { height, offset } = data;
  const limits = { Height: [1.55, 2.15, height], ...data.limits };
  const choices = {
    ...data.wardrobe?.choices,
    hairStyle: [...new Set(parts.filter((p) => p.cut).map((p) => p.cut))],
    eyes: ['brown', 'lightblue', 'bluegreen'],
    pattern: Object.keys(data.suit.patterns),
  };
  // The sculpt deltas start at the neutral geometry, while Reset should
  // recover the portrait the artist chose in Blender.
  const neutral = Object.fromEntries(Object.entries(limits).map(([k, range]) => [k, range[2]]));
  for (const [key, value] of Object.entries(data.wardrobe?.portrait ?? {})) {
    limits[key] = [limits[key][0], limits[key][1], value];
  }
  const initial = {
    ...data.wardrobe?.defaults,
    name: data.name.toLowerCase(), callsign: data.name,
    features: { ...neutral, ...data.wardrobe?.portrait },
    colors: Object.fromEntries(Object.entries(data.swatches).map(([k, hex]) => [k, '#' + hex])),
    parts: { cape: true, crest: true, hair: true, collar: true, bracers: true, belt: true, cuffs: true },
    hairStyle: data.cut, eyes: data.eyes, pattern: 'zenith',
  };
  let current = { ...initial, features: neutral };
  const clone = (design) => ({ ...design, colors: { ...design.colors }, parts: { ...design.parts }, features: { ...design.features } });

  function visible(part, state) {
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

  function customize(patch) {
    const next = checked(current, patch, (v, key) => {
      if (key === 'name') return v === initial.name;
      if (key === 'callsign') return typeof v === 'string' && v.trim().length && v.length <= 48;
      if (Object.hasOwn(choices, key)) return choices[key].includes(v);
      return true;
    });
    if ('parts' in patch) next.parts = checked(current.parts, patch.parts, (v) => typeof v === 'boolean');
    if ('features' in patch) next.features = checked(current.features, patch.features, (v, key) => {
      const [min, max] = limits[key];
      return Number.isFinite(v) && v >= min && v <= max;
    });
    if ('colors' in patch) {
      next.colors = checked(current.colors, patch.colors, (v) => typeof v === 'string' && /^#?[\da-f]{6}$/i.test(v));
      for (const [key, value] of Object.entries(next.colors)) next.colors[key] = '#' + value.replace('#', '');
    }

    group.name = next.callsign;
    const scale = next.features.Height / height;
    body.scale.setScalar(scale);
    body.position.y = offset * scale;
    if (next.pattern !== current.pattern || suit.fabrics.some((key) => next.colors[key] !== current.colors[key])) {
      suit.paint(next.colors, next.pattern);
    }
    for (const p of parts) {
      const { mesh, slot, swatch, cut } = p;
      const shown = (next.parts[slot] ?? true) && (!cut || next.hairStyle === cut) && !!visible(p, next);
      const reveal = shown && !mesh.visible;
      mesh.visible = shown;
      if (p.iris) mesh.material.map = textures[next.eyes + '_eye.png'];
      if (Object.hasOwn(next.colors, swatch)) {
        mesh.material.color.set(next.colors[swatch]);
        if (p.shade && p.shade !== 1) mesh.material.color.multiplyScalar(p.shade);
        if (swatch === 'Core') mesh.material.emissive.copy(mesh.material.color);
      }
      // Recompute only affected pieces, and always from the original shape.
      const reshaped = p.keys.some((k) => next.features[k] !== current.features[k]);
      if (reshaped) p.sculpt(next.features, neutral);
      if (shown && (reshaped || reveal)) p.deform(skeleton);
    }
    current = next;
    changed();
  }

  suit.paint(initial.colors, initial.pattern);
  return {
    get design() { return clone(current); },
    get defaults() { return clone(initial); },
    get colors() { return { ...current.colors }; },
    get parts() { return { ...current.parts }; },
    get features() { return { ...current.features }; },
    get height() { return current.features.Height; },
    limits, choices, customize, looks: data.wardrobe?.presets,
    setColors: (colors) => customize({ colors }),
    setFeatures: (features) => customize({ features }),
    setPart: (slot, on) => customize({ parts: { [slot]: on } }),
    setCape: (on) => customize({ parts: { cape: on } }),
    reset: () => customize(initial),
  };
}
