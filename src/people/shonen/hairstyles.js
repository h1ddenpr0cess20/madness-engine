/**
 * Haircuts any shonen figure can wear (`setLook({ hairstyle: 'bob' })`), grown here rather than modeled: each is a few dozen
 * locks laid over the cap of hair the figures' own is grown on. A lock is a blade, a lens across with a ridge down it, that
 * hugs the head from its root and tapers to a point, as anime hair is drawn: big clumps, not strands.
 *
 * They are laid out on one head (the fighter's), in meters, and `growHair` (shonen.js) fits them to whoever wears them by
 * the box round that head's cap. A place on it is [azimuth, h, out]: degrees round from the front toward his left; how high, 1 at
 * the crown and 0 at the widest, and below that a tenth of a meter down to each 1 (his brows are at -0.1, his eyes at -0.4, his
 * chin at -1.4 and his shoulders at -1.9); and how far off the head's middle, 1 being its surface.
 */

/** The box round the cap of the head they are laid out on: [lowest corner, highest]. */
export const HAIR_BOX = Object.freeze([Object.freeze([-0.103, 1.468, -0.134]), Object.freeze([0.103, 1.704, 0.090])]);
const C = [0, 1.585, -0.022], R = [0.103, 0.119, 0.112], RAD = Math.PI / 180, MM = 0.001;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const mix = (a, b, t) => a + (b - a) * t;

function on(az, h, out) {
  const a = az * RAD, e = Math.min(1, Math.max(0, h)) * Math.PI / 2, c = Math.cos(e) * out;
  return [C[0] + R[0] * Math.sin(a) * c, C[1] + (h > 0 ? R[1] * Math.sin(e) * out : h * 0.1), C[2] + R[2] * Math.cos(a) * c];
}
/** How far off the head's middle `p` is, as `out` has it, and which way is straight off it there. */
const level = (p) => Math.hypot((p[0] - C[0]) / R[0], Math.max(0, p[1] - C[1]) / R[1], (p[2] - C[2]) / R[2]);
const off = (p) => unit([(p[0] - C[0]) / R[0] ** 2, Math.max(0, p[1] - C[1]) / R[1] ** 2, (p[2] - C[2]) / R[2] ** 2]);
/** `list` of points run through smoothly, `t` 0 to 1. */
function along(list, t) {
  const s = Math.min(list.length - 1 - 1e-9, t * (list.length - 1)), i = Math.floor(s), u = s - i;
  const [a, b, c, d] = [list[Math.max(0, i - 1)], list[i], list[i + 1], list[Math.min(list.length - 1, i + 2)]];
  return b.map((v, k) => {
    const m = (c[k] - a[k]) / 2, n = (d[k] - v) / 2;
    return v + u * m + u * u * (3 * (c[k] - v) - 2 * m - n) + u * u * u * (2 * (v - c[k]) + m + n);
  });
}
/** A lens: its ridge out, its back nearly flat (across, out). */
const BLADE = [[1, -0.1], [0.72, 0.52], [0.28, 0.9], [-0.28, 0.9], [-0.72, 0.52], [-1, -0.1], [-0.5, -0.5], [0.5, -0.5]];
const ROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);

/** Gathers the parts of a haircut. */
function shears() {
  const made = {};
  let seed = 7;
  const into = (name, material) => (made[name] ??= { name, material, position: [], index: [] });
  /** Rings of points, one after another, closed over at both ends. */
  function skin(part, rings) {
    const { position: P, index: I } = part, base = P.length / 3, n = rings[0].length;
    for (const r of rings) for (const p of r) P.push(...p);
    const quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n; quad(base + i * n + j, base + i * n + k, base + (i + 1) * n + k, base + (i + 1) * n + j); }
    for (const [r, flip] of [[0, false], [rings.length - 1, true]]) {
      const at = P.length / 3;
      P.push(...[0, 1, 2].map((i) => rings[r].reduce((s, p) => s + p[i], 0) / n));
      for (let j = 0; j < n; j++) { const a = base + r * n + j, b = base + r * n + ((j + 1) % n); if (flip) I.push(at, a, b); else I.push(at, b, a); }
    }
  }
  /** Sweeps `section` along `path` (each { p, w, d }, meters), `out(p)` the way its ridge faces; `hug` curves it round the head. */
  function sweep(part, path, section, out, hug = false) {
    skin(part, path.map(({ p, w, d }, i) => {
      const t = unit(sub(path[Math.min(path.length - 1, i + 1)].p, path[Math.max(0, i - 1)].p)), o = out(p), x = unit(cross(o, t)), n = unit(cross(t, x)), far = level(p);
      return section.map(([u, v]) => {
        let q = p.map((c, k) => c + x[k] * u * w);
        if (hug) { const by = far / (level(q) || 1), high = q[1] > C[1]; q = q.map((c, k) => (k === 1 && !high ? c : C[k] + (c - C[k]) * by)); }
        return q.map((c, k) => c + n[k] * v * d);
      });
    }));
  }
  const api = {
    /** The same numbers every time: a cut is the cut it is. */
    random() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; },
    /** `v`, more or less by up to `by`. */
    about: (v, by) => v + (api.random() * 2 - 1) * by,
    /** A lock through `points`, each [azimuth, h, out, half its width, half its depth (mm)]; `shine`, the light down its ridge (0 for none). */
    lock(points, { shine = 0.8, steps = 13, mat = 'hair' } = {}) {
      const at = (t) => { const [az, h, out, w, d] = along(points, t); return { p: on(az, h, out), w: Math.max(0.15, w) * MM, d: Math.max(0.15, d) * MM }; };
      sweep(into(mat, mat), Array.from({ length: steps }, (_, i) => at(i / (steps - 1))), BLADE, off, true);
      if (shine > 0) glint(at, off, shine);
    },
    /** One hanging free of the head, through `points` [x, y, z, half its width, half its depth] (mm), its ridge facing `face`. */
    fall(points, face, { shine = 0.8, steps = 15 } = {}) {
      const at = (t) => { const [x, y, z, w, d] = along(points, t); return { p: [x * MM, y * MM, z * MM], w: Math.max(0.15, w) * MM, d: Math.max(0.15, d) * MM }; };
      sweep(into('hair', 'hair'), Array.from({ length: steps }, (_, i) => at(i / (steps - 1))), BLADE, () => face);
      if (shine > 0) glint(at, () => face, shine);
    },
    /** A round cord along `path(t)` ([x, y, z], mm), `r(t)` thick (mm). */
    cord(path, r, { steps = 40, face = [0, 0.02, -1] } = {}) {
      sweep(into('hair', 'hair'), Array.from({ length: steps }, (_, i) => { const t = i / (steps - 1), w = r(t) * MM; return { p: path(t).map((v) => v * MM), w, d: w }; }), ROUND, () => face);
    },
    /** A ball at `p` (meters), `r` (mm) round, squashed to `flat` of that upward. */
    ball(p, r, { flat = 1, name = 'hair', material = 'hair' } = {}) {
      const rings = [];
      for (let i = 0; i <= 6; i++) {
        const e = (Math.min(0.94, Math.max(-0.94, i / 3 - 1)) * Math.PI) / 2;
        rings.push(Array.from({ length: 9 }, (_, j) => { const a = (j / 9) * 2 * Math.PI; return [p[0] + r * MM * Math.cos(e) * Math.sin(a), p[1] + r * MM * flat * Math.sin(e), p[2] + r * MM * Math.cos(e) * Math.cos(a)]; }));
      }
      skin(into(name, material), rings);
    },
    /** A solid of `rings`, one above another, each a list of points (meters). */
    solid(rings) { skin(into('hair', 'hair'), rings); },
    /** A band round a tail, `at` (mm) and facing `axis`, `r` across and `thick` through. */
    tie(at, axis, r, thick = 5) {
      const y = unit(axis), x = unit(cross(Math.abs(y[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0], y)), z = cross(x, y);
      const rings = [[-1, 0.8], [-0.6, 1.12], [0.6, 1.12], [1, 0.8]].map(([v, k]) => Array.from({ length: 14 }, (_, j) => {
        const a = (j / 14) * 2 * Math.PI;
        return [0, 1, 2].map((i) => (at[i] + y[i] * v * thick + (x[i] * Math.cos(a) + z[i] * Math.sin(a)) * r * k) * MM);
      }));
      skin(into('hair tie', 'wraps'), rings);
    },
    parts: () => Object.values(made).filter((p) => p.index.length),
  };
  // A sliver of light along one side of the ridge.
  function glint(at, out, shine) {
    const from = api.about(0.24, 0.05), to = from + api.about(0.3, 0.07), side = api.random() < 0.5 ? 0.3 : -0.3;
    const line = Array.from({ length: 7 }, (_, i) => {
      const u = i / 6, { p, w, d } = at(mix(from, to, u)), q = at(mix(from, to, u) + 0.01).p, o = out(p), x = unit(cross(o, unit(sub(q, p))));
      return { p: p.map((c, k) => c + x[k] * side * w + o[k] * (d * 0.89 + 0.0003)), w: Math.max(0.0001, w * 0.09 * shine * Math.sin(Math.PI * u) ** 0.8), d: 0.0004 };
    });
    sweep(into('hair glints', 'glint'), line, ROUND, out);
  }
  return api;
}

const span = (n, from, to, each) => { for (let i = 0; i < n; i++) each(n > 1 ? mix(from, to, i / (n - 1)) : from, i); };

/** The top of a head of straight hair, from the crown down to where a cut's own locks take it on: `down(az)` gives h where each ends. */
function crown(s, { from = -180, to = 162, n = 20, out = 1.09, w = 23, down, tip = 0.3, end = 1.1 }) {
  span(n, from, to, (az, i) => {
    const low = down(az) + (i % 2 ? 0.07 : 0);
    s.lock([[az, 0.97, 1.02, 9, 5], [az, 0.62, out + 0.02, w * 0.8, 9], [az, mix(0.62, low, 0.55), out + 0.02, w, 9], [az, low, end + (i % 2) * 0.02, tip, tip]], { shine: i % 3 ? 0 : 0.9 });
  });
}
/** A blunt fringe: `n` locks side by side over the forehead, to `h`. */
function fringe(s, { n = 7, wide = 50, h = -0.2, w = 15, uneven = 0.05, blunt = 7 }) {
  span(n, -wide, wide, (az, i) => {
    const low = s.about(h, uneven);
    s.lock([[az * 0.5, 0.9, 1.04, 7, 5], [az * 0.85, 0.5, 1.12, w * 0.9, 8], [az, 0.12, 1.14, w, 7], [az, low + 0.05, 1.12, blunt, 5], [az + (i % 2 ? 2 : -2), low, 1.1, 0.4, 0.4]], { shine: 0.9 });
  });
}

/** Combed back at the sides to meet down the back, and over the crown behind: what a rolled or slicked front runs into. */
function combed(s) {
  for (const m of [-1, 1]) span(8, 0.78, -0.35, (h, i) => {
    const az = h > 0 ? mix(80, 52, h * 1.3) : 88 - h * 30;
    s.lock([[m * az, h, 0.99, 7, 4], [m * mix(az, 176, 0.3), h + 0.02, 1.1, 16, 8], [m * mix(az, 176, 0.65), h - 0.12, 1.13, 17, 8], [m * 174, h - 0.42, 1.1, 0.5, 0.5]], { shine: i % 2 ? 0 : 0.9, steps: 17 });
  });
  span(9, 112, 248, (az, i) => s.lock([[az, 0.99, 1.06, 13, 7], [az, 0.7, 1.15, 20, 9], [mix(az, 180, 0.2), 0.1, 1.17, 17, 9], [mix(az, 180, 0.35), -0.6, 1.14, 13, 7], [mix(az, 180, 0.3), -1.0 - (i % 2) * 0.1, 1.24, 0.4, 0.4]], { shine: i % 2 ? 0 : 0.8, steps: 17 }));
}
/** The front combed straight back from the hairline over the crown. */
function slicked(s) {
  span(11, -66, 66, (az, i) => s.lock([[az, Math.abs(az) > 50 ? 0.16 : 0.07, 0.99, 9, 4], [az, 0.28, 1.1, 17, 8], [az, 0.58, 1.17, 19, 9], [az, 0.84, 1.16, 18, 8], [az, 0.99, 1.09, 6, 4]], { shine: i % 2 ? 0 : 1 }));
}
/** Short at the back and sides, over the tops of the ears and down to `nape`: what a parted front goes with. */
function short(s, nape) {
  span(9, 104, 256, (az, i) => s.lock([[az, 0.2, 1.02, 13, 7], [az, -0.1, 1.12, 18, 9], [az, mix(-0.1, nape, 0.6), 1.09, 14, 7], [az + (i % 2 ? 3 : -3), nape - (i % 2) * 0.12, 1.03, 0.4, 0.4]], { shine: 0 }));
  crown(s, { from: 68, to: 292, n: 15, out: 1.14, w: 21, end: 1.14, down: (az) => (Math.abs(az - 180) > 84 ? 0 : -0.22) });
}

const CUTS = {
  /** Clipped to the scalp: the cap alone. */
  buzz() {},
  /** Cropped close at the sides and back, a loose short fringe falling a little to one side: hair that sits well under a cap. */
  cropped(s) {
    // Two rows of narrow locks round from ear to ear, lying close and turned in at the nape; a short sideburn before each ear.
    span(21, 102, 258, (az, i) => { const low = -0.90 + 0.16 * Math.cos((az - 180) * RAD * 2) * -1 - (i % 3) * 0.07; s.lock([[az, 0.25, 1.01, 8, 5], [az, -0.12, 1.055, 10.5, 6], [az, mix(-0.12, low, 0.6), 0.965, 9, 5], [az + (i % 2 ? 2 : -2), low, 0.83, 0.4, 0.4]], { shine: 0 }); });
    span(18, 98, 262, (az, i) => s.lock([[az + 4, 0.40, 1.03, 9, 5], [az + 4, 0.0, 1.105, 12, 7], [az + 4, -0.26, 1.055, 10, 6], [az + (i % 2 ? 6 : 1), -0.48 - (i % 3) * 0.08, 0.985, 0.4, 0.4]], { shine: i % 3 ? 0 : 0.7 }));
    for (const m of [-1, 1]) span(6, 58, 98, (az, i) => s.lock([[m * az, 0.35, 1.02, 8, 5], [m * az, 0.05, 1.09, 10, 6], [m * (az - 1), -0.20, 1.065, 8, 4], [m * (az - 2), -0.36 - (i === 3 ? 0.22 : (i % 2) * 0.06), 1.03, 0.4, 0.4]], { shine: 0 }));
    crown(s, { from: -180, to: 156, n: 15, out: 1.12, w: 22, end: 1.15, down: (az) => (Math.abs(az) < 60 ? 0.42 : 0.10) });
    span(9, -50, 46, (az, i) => s.lock([[az * 0.7 + 14, 0.80, 1.07, 9, 6], [az * 0.9 + 6, 0.45, 1.19, 16, 9], [az, 0.16, 1.17, 14, 7], [az - 9 - (i % 3) * 3, -0.02 - (i % 2) * 0.07, 1.13, 0.4, 0.4]], { shine: i % 2 ? 0 : 0.9 }));
  },
  /** Shaved sides, the top combed up off the brow and back. */
  undercut(s) {
    span(7, -36, 36, (az, i) => {
      const tall = 1.36 - Math.abs(az) * 0.003;
      s.lock([[az, 0.3, 1.0, 9, 6], [az * 0.95, 0.46, 1.2, 15, 10], [az * 0.8, 0.7, tall, 16, 11], [az * 0.5 + (i % 2 ? 6 : -6), 0.96, tall + 0.03, 0.4, 0.4]], { shine: 1 });
    });
    for (const m of [-1, 1]) for (let i = 0; i < 5; i++) {
      const az = m * mix(44, 128, i / 4);
      s.lock([[az, 0.42, 1.0, 9, 6], [az + m * 8, 0.55, 1.14, 17, 10], [az + m * 16, 0.72, 1.22, 16, 10], [az + m * 26, 0.88, 1.27, 0.4, 0.4]], { shine: i % 2 ? 0 : 0.8 });
    }
    span(5, 150, 210, (az, i) => s.lock([[az, 0.98, 1.1, 14, 9], [az, 0.7, 1.2, 19, 11], [az, 0.45, 1.14, 13, 8], [az, 0.22 - (i % 2) * 0.08, 1.07, 0.4, 0.4]], { shine: 0.7 }));
    span(4, -150, 150, (az) => s.lock([[az, 0.99, 1.08, 14, 9], [az, 0.8, 1.2, 18, 10], [az, 0.55, 1.12, 0.4, 0.4]], { shine: 0 }));
  },
  /** A crest of spikes from the brow to the nape, the sides shaved. */
  mohawk(s) {
    for (let i = 0; i < 12; i++) {
      const t = i / 11, a = mix(24, 205, t) * RAD, tall = 1.62 + 0.24 * Math.sin(Math.PI * Math.min(1, t * 1.35)) - 0.28 * t;
      for (const m of i % 2 ? [-1, 1] : [0]) {
        const at = (r, lean) => [m * 9, 1585 + 119 * r * Math.sin(a - lean), -22 + 112 * r * Math.cos(a - lean)];
        const [p, q, u, v] = [at(0.94, 0), at(1.18, -0.03), at(mix(1.2, tall, 0.6), -0.1), at(tall, -0.24)];
        s.fall([[...p, 15, 12], [...q, 17, 12], [...u, 11, 8], [...v, 0.4, 0.4]], unit([m || (i % 4 ? 1 : -1), 0, 0]), { shine: 0.8, steps: 11 });
      }
    }
  },
  /** Every lock blown over to his left, off one side of the brow. */
  windswept(s) {
    span(8, 105, 255, (az, i) => s.lock([[az - 10, 0.1, 1.02, 12, 7], [az - 4, -0.2, 1.14, 19, 11], [az + 4, -0.6, 1.17, 14, 9], [az + 14, -1.0 - (i % 2) * 0.16, 1.24, 0.4, 0.4]], { shine: 0 }));
    span(9, 82, 278, (az, i) => s.lock([[az - 14, 0.55, 1.03, 12, 7], [az - 5, 0.25, 1.2, 21, 13], [az + 8, -0.2, 1.27, 16, 11], [az + 24, -0.42 - (i % 2) * 0.2, 1.46, 0.4, 0.4]], { shine: i % 2 ? 0.8 : 0 }));
    span(10, -165, 159, (az, i) => s.lock([[az - 20, 0.96, 1.04, 11, 7], [az - 8, 0.74, 1.2, 21, 13], [az + 8, 0.36, 1.29, 17, 12], [az + 26, 0.12 + (i % 2) * 0.14, 1.5, 0.4, 0.4]], { shine: i % 2 ? 0 : 0.9 }));
    span(7, -66, 40, (az, i) => s.lock([[az - 14, 0.72, 1.05, 9, 6], [az - 4, 0.46, 1.22, 18, 11], [az + 10, 0.12, 1.26, 15, 9], [az + 27, -0.14 + (i % 3) * 0.09, 1.3, 0.4, 0.4]], { shine: 1 }));
    for (const m of [-1, 1]) s.lock([[m * 76, 0.45, 1.03, 9, 6], [m * 74, 0.1, 1.14, 12, 8], [m * 72, -0.4, 1.1, 8, 5], [m * 68, -0.75, 1.09, 0.4, 0.4]]);
  },
  /** To the jaw all round and curved in under it, a blunt fringe. */
  bob(s) {
    crown(s, { n: 18, down: () => -0.3 });
    span(17, 54, 306, (az, i) => {
      const low = -1.22 - (i % 2) * 0.05, nape = Math.abs(az - 180) < 70 ? 0.1 : 0;
      s.lock([[az, 0.35, 1.05, 15, 8], [az, 0, 1.16, 19, 10], [az, -0.6, 1.24, 20, 11], [az, low + 0.25, 1.2 - nape * 0.4, 17, 10], [az, low, 1.08 - nape, 3, 2]], { shine: i % 2 ? 0 : 0.8 });
    });
    fringe(s, { h: -0.17 });
  },
  /** Straight, to the shoulder blades, sidelocks cut at the jaw. */
  long(s) {
    crown(s, { n: 18, down: () => -0.3 });
    span(13, 88, 272, (az, i) => {
      const back = 1 - Math.abs(az - 180) / 92, low = mix(-1.75, -3.7, Math.min(1, back * 2.2)) - (i % 2) * 0.12;
      s.lock([[az, 0.35, 1.05, 15, 8], [az, -0.3, 1.2, 20, 11], [az, -1.2, 1.2, 21, 12], [180 + (az - 180) * 0.86, mix(-1.2, low, 0.6), 1.36, 20, 11], [180 + (az - 180) * 0.8, low, 1.38, 0.5, 0.5]], { shine: i % 2 ? 0 : 1, steps: 20 });
    });
    for (const m of [-1, 1]) for (const [az, low] of [[60, -1.3], [74, -1.38]]) s.lock([[m * az, 0.4, 1.04, 10, 6], [m * az, 0, 1.14, 12, 8], [m * az, low + 0.3, 1.12, 11, 7], [m * az, low, 1.1, 5, 3]]);
    fringe(s, { h: -0.17 });
  },
  /** A tail high on each side, to the ribs, under a parted fringe. */
  twintails(s) {
    for (const m of [-1, 1]) {
      // (Combed from the parting down the back to the tail on its own side.)
      span(9, 0.92, -0.95, (h, i) => s.lock([[180 - m * 1, h, 1.03, 11, 5], [180 - m * 26, mix(h, 0.24, 0.12), 1.1, 17, 8], [180 - m * 54, mix(h, 0.24, 0.5), 1.11, 15, 8], [180 - m * 76, 0.24, 1.14, 5, 5]], { shine: i % 2 ? 0 : 0.7 }));
      span(4, 0.05, -0.55, (h) => s.lock([[m * 78, h, 1.0, 3, 2], [m * 86, mix(h, 0.24, 0.4), 1.07, 11, 6], [m * 104, 0.24, 1.13, 5, 5]], { shine: 0 }));
      for (let i = 0; i < 4; i++) s.lock([[m * (18 + i * 24), 0.95 - i * 0.03, 1.02, 11, 6], [m * (42 + i * 17), 0.62 - i * 0.05, 1.1, 21, 9], [m * 104, 0.26, 1.14, 5, 5]], { shine: 0.9 });
      s.tie([m * 121, 1624, -48], [m, 0.25, -0.15], 14);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 2 * Math.PI, u = Math.cos(a), v = Math.sin(a), long = 1235 + (i % 3) * 32;
        s.fall([[m * 118, 1624, -48, 8, 8], [m * (152 + 10 * u), 1628 + 6 * u, -52 + 14 * v, 17, 14], [m * (180 + 17 * u), 1540, -78 + 19 * v, 20, 15], [m * (166 + 15 * u), 1400, -136 + 18 * v, 17, 12], [m * (176 + 12 * u), long, -158 + 14 * v, 0.5, 0.5]], unit([m * (0.35 + u), 0, v + 0.01]), { shine: 1, steps: 17 });
      }
      s.lock([[m * 66, 0.42, 1.03, 8, 5], [m * 66, 0, 1.12, 10, 7], [m * 64, -0.7, 1.1, 8, 5], [m * 60, -1.15, 1.08, 0.4, 0.4]]);
    }
    fringe(s, { n: 6, wide: 46, h: -0.14, blunt: 3, uneven: 0.09 });
  },
  /** One thick plait down the back. */
  braid(s) {
    span(9, 112, 248, (az, i) => s.lock([[az, 0.96, 1.03, 11, 6], [mix(az, 180, 0.1), 0.5, 1.12, 21, 9], [mix(az, 180, 0.4), -0.1, 1.13, 18, 9], [180 + (az - 180) * 0.08, -0.62, 1.14, 6, 5]], { shine: i % 2 ? 0 : 0.9 }));
    for (const m of [-1, 1]) for (const [az, h] of [[6, 0.86], [32, 0.7], [52, 0.5], [66, 0.28], [80, 0.02], [104, -0.4]]) {
      s.lock([[m * az, h, 1.02, 9, 5], [m * mix(az, 176, 0.3), mix(h, -0.62, 0.16), 1.1, 20, 9], [m * mix(az, 176, 0.65), mix(h, -0.62, 0.5), 1.11, 17, 9], [m * 176, -0.62, 1.14, 6, 5]], { shine: 0.8, steps: 17 });
    }
    span(5, 130, 230, (az) => s.lock([[az, -1.05, 0.98, 3, 2], [mix(az, 180, 0.3), -0.85, 1.06, 12, 6], [mix(az, 180, 0.9), -0.62, 1.12, 5, 5]], { shine: 0 }));
    const y = (t) => mix(1530, 1228, t), z = (t) => -146 - 26 * Math.sin(Math.min(1, t * 1.6) * Math.PI / 2), size = (t) => mix(1, 0.62, t);
    for (let k = 0; k < 3; k++) {
      const a = (t) => 2 * Math.PI * (t * 3.6 + k / 3);
      s.cord((t) => [15 * size(t) * Math.sin(a(t)), y(t), z(t) - 8 * size(t) * Math.sin(2 * a(t))], (t) => 14.5 * size(t) * Math.min(1, 0.5 + t * 6), { steps: 58 });
    }
    s.tie([0, 1226, -172], [0, 1, 0], 13);
    span(5, -1, 1, (x, i) => s.fall([[x * 4, 1228, -172, 6, 5], [x * 13, 1198, -174, 9, 7], [x * 11, 1150 + (i % 2) * 14, -172, 0.4, 0.4]], [0, 0, -1], { shine: 0, steps: 9 }));
    for (const m of [-1, 1]) s.lock([[m * 58, 0.45, 1.03, 8, 5], [m * 62, 0.05, 1.12, 10, 7], [m * 64, -0.7, 1.1, 7, 5], [m * 58, -1.2, 1.08, 0.4, 0.4]]);
    fringe(s, { n: 5, wide: 40, h: -0.1, blunt: 2, uneven: 0.1 });
  },
  /** Swept up all round to a knot at the crown, a few strands loose. */
  topknot(s) {
    span(24, -180, 165, (az, i) => {
      const front = Math.abs(az) < 60, low = front ? 0.32 : Math.abs(az) < 100 ? mix(0.3, -0.35, (Math.abs(az) - 60) / 40) : -0.85;
      s.lock([[az, low - 0.05, 0.98, 3, 2], [az, mix(low, 0.85, 0.12), 1.05, 14, 6], [az, mix(low, 0.85, 0.4), 1.07, 18, 7], [az, mix(low, 0.85, 0.75), 1.08, 13, 7], [180, 0.84, 1.1, 4, 4]], { shine: i % 2 ? 0 : 0.8 });
    });
    s.tie([0, 1712, -52], [0, 1, -0.35], 17, 5);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 2 * Math.PI, u = Math.sin(a), v = Math.cos(a);
      s.fall([[u * 9, 1712, -52 + v * 9, 9, 6], [u * 29, 1728, -58 + v * 27, 15, 9], [u * 25, 1758, -68 + v * 23, 14, 9], [u * 4, 1772, -72 + v * 4, 3, 3]], unit([u, 0.2, v]), { shine: i % 2 ? 0 : 0.9, steps: 11 });
    }
    s.ball([0, 1.742, -0.063], 24);
    for (const m of [-1, 1]) s.lock([[m * 52, 0.42, 1.02, 6, 4], [m * 58, 0.05, 1.12, 8, 5], [m * 60, -0.6, 1.1, 6, 4], [m * 54, -1.05, 1.08, 0.4, 0.4]]);
    s.lock([[14, 0.42, 1.02, 6, 4], [22, 0.2, 1.17, 8, 5], [26, -0.3, 1.13, 0.4, 0.4]]);
  },
  /** Big, round and tight: balls of hair, evenly over the head but for the face. */
  afro(s) {
    for (const [count, far, size] of [[150, 1.42, 31], [50, 1.16, 34]]) for (let i = 0; i < count; i++) {
      const y = mix(1, -0.72, (i + 0.5) / count), h = y > 0 ? Math.asin(y) / (Math.PI / 2) : y * 1.18, az = ((i * 137.508 + 180) % 360) - 180, face = Math.abs(az);
      // (The hairline: across the brow, and down in front of the ears.)
      if ((h < 0.28 && face < 58) || (h < -0.15 && face < 84)) continue;
      s.ball(on(az, h, s.about(far, 0.03)), s.about(size, size * 0.14));
    }
  },
  /** Waves, to the jaw at the back and over the brow in front. */
  curly(s) {
    const wave = (az, top, low, { out, w, sway = 7 }) => {
      const first = s.random() < 0.5 ? 1 : -1, n = 6;
      s.lock(Array.from({ length: n }, (_, k) => {
        const t = k / (n - 1), end = k === n - 1;
        return [az + first * (k % 2 ? sway : -sway) * (k ? 1 : 0), mix(top, low, t), k ? out + (k % 2 ? 0.05 : 0) : 1.03, end ? 0.4 : k ? w : w * 0.6, end ? 0.4 : k ? w * 0.62 : 5];
      }), { steps: 22, shine: s.random() < 0.5 ? 0.9 : 0 });
    };
    span(12, 80, 280, (az) => wave(az, 0.3, s.about(-1.2, 0.12), { out: 1.09, w: 20, sway: 5 }));
    span(13, 70, 290, (az) => wave(az, 0.75, s.about(-0.7, 0.15), { out: 1.19, w: 20, sway: 6 }));
    span(15, -168, 168, (az) => wave(az, 0.97, s.about(Math.abs(az) < 60 ? 0.1 : -0.05, 0.08), { out: 1.27, w: 20, sway: 9 }));
    span(6, -46, 46, (az) => wave(az, 0.7, s.about(-0.12, 0.08), { out: 1.18, w: 13, sway: 5 }));
    for (const m of [-1, 1]) wave(m * 66, 0.4, -1.0, { out: 1.12, w: 11, sway: 5 });
  },
  /** Spikes standing out all round, tallest at the crown: a fighter's. */
  spiky(s) {
    // (Each stands straight off the head where it grows, and bends up as it goes.)
    const spike = (az, h, long, w, lift, shine) => {
      const p = on(az, h, 0.86), o = off(on(az, Math.max(h, 0.02), 1)), at = (r, up) => p.map((v, k) => (v + o[k] * r * MM) / MM + (k === 1 ? up : 0));
      const to = unit([o[0], o[1] + lift, o[2]]), side = unit(cross(to, Math.abs(to[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]));
      s.fall([[...at(0, 0), w * 0.9, w * 0.7], [...at(long * 0.32, lift * long * 0.06), w, w * 0.8], [...at(long * 0.66, lift * long * 0.28), w * 0.66, w * 0.52], [...at(long, lift * long * 0.62), 0.4, 0.4]], unit(cross(side, to)), { shine, steps: 12 });
    };
    span(11, 96, 264, (az, i) => s.lock([[az, 0.1, 1.0, 14, 8], [az, -0.15, 1.16, 20, 12], [az, -0.55, 1.18, 15, 9], [az + (i % 2 ? 5 : -5), -0.95 - (i % 2) * 0.15, 1.34, 0.4, 0.4]], { shine: 0 }));
    span(12, 80, 280, (az, i) => s.lock([[az, 0.42, 1.0, 16, 9], [az, 0.2, 1.2, 23, 14], [az, -0.12, 1.32, 17, 11], [az + (i % 2 ? 4 : -4), -0.3 - (i % 2) * 0.12, 1.66, 0.4, 0.4]], { shine: i % 2 ? 0.7 : 0 }));
    span(13, 76, 284, (az, i) => spike(az, 0.2, s.about(98, 8), 28, 0.35, i % 2 ? 0 : 0.7));
    span(13, -156, 156, (az, i) => spike(az, 0.36, s.about(Math.abs(az) < 60 ? 84 : 108, 8), 28, 0.55, i % 2 ? 0 : 0.9));
    span(9, -160, 160, (az, i) => spike(az, 0.64, s.about(122, 8), 29, 0.6, i % 2 ? 0.9 : 0));
    span(4, -135, 135, (az) => spike(az, 0.88, s.about(128, 6), 28, 0.4, 0.8));
    span(6, -50, 50, (az, i) => s.lock([[az * 0.7, 0.5, 1.04, 11, 8], [az * 0.85, 0.32, 1.3, 18, 12], [az, 0.08, 1.3, 14, 9], [az + (i % 2 ? 7 : -7), -0.16 + (i % 2) * 0.12, 1.26, 0.4, 0.4]], { shine: 1 }));
    for (const m of [-1, 1]) s.lock([[m * 74, 0.3, 1.02, 10, 6], [m * 74, 0, 1.13, 12, 7], [m * 71, -0.55, 1.08, 0.4, 0.4]], { shine: 0 });
  },
  /** Cut dead level across the top, the sides shaved. */
  flattop(s) {
    // (Squarer than the head, and a little wider as it goes up.)
    const ring = (y, x, front, back, power = 0.72) => Array.from({ length: 32 }, (_, i) => {
      const a = (i / 32) * 2 * Math.PI, c = Math.cos(a), u = Math.sin(a), round = (v) => Math.sign(v) * Math.abs(v) ** power;
      return [round(u) * x * MM, y * MM, (-22 + round(c) * (c > 0 ? front : back)) * MM];
    });
    s.solid([ring(1622, 92, 96, 100, 1), ring(1636, 101, 110, 112, 0.94), ring(1672, 104, 114, 113, 0.82), ring(1713, 104, 115, 111), ring(1722, 101, 112, 108), ring(1725, 95, 106, 102), ring(1725, 40, 48, 44)]);
    span(7, -34, 34, (az, i) => s.lock([[az, 0.12, 0.99, 6, 4], [az, 0.22, 1.05, 10, 6], [az, 0.34, 1.13, 9, 5], [az, 0.46 + (i % 2) * 0.06, 1.2, 0.4, 0.4]], { shine: 0, steps: 9 }));
  },
  /** The front rolled up high and back over the brow, the sides combed to meet behind. */
  pompadour(s) {
    combed(s);
    slicked(s);
    span(9, -60, 60, (az, i) => {
      const k = 1 - (Math.abs(az) / 60) ** 2 * 0.2;
      s.lock([[az, 0.1, 0.98, 10, 6], [az * 0.95, 0.16, 1.36 * k, 18, 13], [az * 0.86, 0.42, 1.66 * k, 21, 15], [az * 0.8, 0.68, 1.6 * k, 21, 14], [az * 0.9, 0.88, 1.32 * k, 17, 10], [az, 0.99, 1.06, 3, 3]], { shine: i % 2 ? 0.7 : 1, steps: 21 });
    });
  },
  /** All of it combed straight back, close to the head, flicked up at the nape. */
  slickback(s) {
    combed(s);
    slicked(s);
  },
  /** Parted in the middle, falling either side of the brow to the cheekbones. */
  curtains(s) {
    short(s, -0.72);
    for (const m of [-1, 1]) {
      span(4, 0.94, 0.62, (h, i) => s.lock([[m * 2, h, 1.03, 9, 5], [m * 40, h - 0.08, 1.18, 19, 10], [m * 72, mix(h, 0.1, 0.55), 1.24, 19, 11], [m * (92 - i * 4), -0.3 - i * 0.05, 1.18, 0.4, 0.4]], { shine: i % 2 ? 0 : 0.9 }));
      span(4, 0, 1, (t, i) => s.lock([[m * 1, mix(0.66, 0.42, t), 1.02, 8, 5], [m * mix(26, 14, t), mix(0.6, 0.44, t), 1.25, 16, 10], [m * mix(56, 38, t), mix(0.16, 0.12, t), 1.28, 16, 9], [m * mix(70, 56, t), mix(-0.62, -0.36, t), 1.17 - i * 0.01, 0.4, 0.4]], { shine: 1 }));
    }
  },
  /** Short and neat, parted on his left and combed over. */
  sidepart(s) {
    short(s, -0.45);
    span(8, 0.96, 0.14, (h, i) => s.lock([[36, h, 1.02, 9, 5], [6, h + 0.07, 1.2, 17, 11], [-30, mix(h, 0.5, 0.35), 1.24, 18, 11], [-62, mix(h, 0.18, 0.75), 1.19, 12, 8], [-84, 0.1 + (i % 2) * 0.06, 1.1, 0.4, 0.4]], { shine: i % 2 ? 0 : 1, steps: 17 }));
    span(5, 0.9, 0.2, (h, i) => s.lock([[38, h, 1.02, 8, 4], [54, h - 0.06, 1.1, 15, 7], [74, mix(h, 0.1, 0.5), 1.12, 14, 7], [90, -0.05 - (i % 2) * 0.08, 1.07, 0.4, 0.4]], { shine: i % 2 ? 0.7 : 0 }));
  },
  /** Choppy on top, short at the sides, and down over the collar behind. */
  mullet(s) {
    span(9, 118, 242, (az, i) => {
      const low = mix(-1.6, -2.2, 1 - Math.abs(az - 180) / 62) - (i % 2) * 0.16;
      s.lock([[az, 0.3, 1.03, 14, 8], [az, -0.2, 1.17, 20, 11], [az, -1.0, 1.12, 18, 10], [180 + (az - 180) * 0.9, low + 0.4, 1.3, 14, 9], [180 + (az - 180) * 1.05, low, 1.52, 0.4, 0.4]], { shine: i % 2 ? 0 : 0.9, steps: 18 });
    });
    span(14, -168, 166, (az, i) => {
      const front = Math.abs(az) < 62;
      s.lock([[az, 0.95, 1.03, 11, 7], [az, 0.72, 1.2, 20, 13], [az + 4, 0.42, 1.27, 18, 11], [az + (i % 2 ? 12 : -8), front ? 0.06 : -0.12 + (i % 2) * 0.12, front ? 1.28 : 1.4, 0.4, 0.4]], { shine: i % 2 ? 0 : 0.9 });
    });
    span(7, -56, 56, (az, i) => s.lock([[az * 0.7, 0.62, 1.03, 9, 6], [az * 0.85, 0.42, 1.18, 16, 10], [az, 0.16, 1.2, 13, 8], [az + (i % 2 ? 8 : -5), -0.12 + (i % 2) * 0.14, 1.16, 0.4, 0.4]], { shine: i % 2 ? 0 : 0.9 }));
    span(5, -140, 148, (az) => s.lock([[az, 0.86, 1.02, 12, 8], [az, 0.84, 1.22, 17, 12], [az + 14, 0.78, 1.52, 0.4, 0.4]], { shine: 0.7 }));
    for (const m of [-1, 1]) s.lock([[m * 78, 0.3, 1.02, 8, 5], [m * 76, 0, 1.1, 10, 6], [m * 73, -0.6, 1.06, 0.4, 0.4]], { shine: 0 });
  },
  /** Tied up high behind as a swordsman's, ragged, with locks loose over the brow. */
  ponytail(s) {
    span(24, -180, 165, (az, i) => {
      const side = Math.abs(az), low = side < 60 ? 0.14 : side < 100 ? mix(0.14, -0.35, (side - 60) / 40) : -0.85, m = az < 0 ? -1 : 1;
      if (side < 90) s.lock([[az, low - 0.05, 0.98, 3, 2], [az, mix(low, 0.86, 0.3), 1.08, 19, 8], [m * mix(side, 180, 0.12), mix(low, 0.86, 0.75), 1.12, 22, 9], [m * mix(side, 180, 0.62), 0.86, 1.12, 17, 8], [m * 179, 0.6, 1.12, 5, 4]], { shine: i % 2 ? 0 : 0.9, steps: 17 });
      else s.lock([[az, low, 0.98, 3, 2], [m * mix(side, 180, 0.15), mix(low, 0.6, 0.35), 1.08, 17, 7], [m * mix(side, 180, 0.6), mix(low, 0.6, 0.75), 1.09, 14, 7], [m * 179, 0.6, 1.12, 4, 4]], { shine: i % 2 ? 0 : 0.7 });
    });
    for (const m of [-1, 1]) span(8, 0.4, -0.7, (h, i) => s.lock([[m * mix(72, 94, i / 7), h, 1.0, 7, 4], [m * 108, mix(h, 0.6, 0.25), 1.07, 18, 7], [m * 142, mix(h, 0.6, 0.65), 1.09, 17, 7], [m * 178, 0.6, 1.12, 4, 4]], { shine: i % 2 ? 0 : 0.8, steps: 17 }));
    s.tie([0, 1692, -106], [0, 0.6, -0.8], 14, 6);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 2 * Math.PI, u = Math.sin(a), v = Math.cos(a), low = 1395 + (i % 3) * 38;
      s.fall([[u * 6, 1684 + v * 5, -94, 9, 7], [u * 17, 1708 + v * 13, -134, 16, 12], [u * 28, 1672 + v * 14, -186 + v * 12, 18, 12], [u * 27, 1540, -204 + v * 16, 15, 10], [u * 38, low, -214 + v * 26, 0.4, 0.4]], unit([u, 0.1, v - 0.2]), { shine: i % 2 ? 0 : 1, steps: 18 });
    }
    span(5, -44, 40, (az, i) => s.lock([[az * 0.6, 0.5, 1.03, 7, 5], [az * 0.9, 0.34, 1.2, 12, 8], [az + 4, 0, 1.2, 10, 6], [az + (i % 2 ? 12 : -4), -0.3 + (i % 2) * 0.14, 1.15, 0.4, 0.4]], { shine: 0.9 }));
    for (const m of [-1, 1]) s.lock([[m * 64, 0.4, 1.02, 7, 4], [m * 66, 0, 1.12, 9, 6], [m * 64, -0.6, 1.1, 6, 4], [m * 58, -1, 1.09, 0.4, 0.4]]);
  },
  /** Plaited tight to the scalp in rows from brow to nape, the ends hanging. */
  cornrows(s) {
    span(9, -84, 84, (x) => {
      const side = Math.abs(x) / 84, r = Math.sqrt(1 - (x / 103) ** 2) * 1.03, from = mix(13, 24, side) * RAD, to = 188 * RAD, end = 1452 - (1 - side) * 14;
      const over = (t) => { const a = mix(from, to, t); return [x, 1585 + 119 * r * Math.sin(a), -22 + 112 * r * Math.cos(a)]; }, last = over(1);
      s.cord((t) => (t < 0.72 ? over(t / 0.72) : [mix(x, x * 0.8, (t - 0.72) / 0.28), mix(last[1], end, (t - 0.72) / 0.28), last[2] - 4 * Math.sin(((t - 0.72) / 0.28) * Math.PI)]),
        (t) => (t > 0.97 ? 3 : (7.6 + 1.5 * Math.sin(t * 2 * Math.PI * 17)) * Math.min(1, 0.4 + t * 12)), { steps: 120, face: [1, 0, 0] });
    });
    // (And round the sides, over the ears.)
    for (const m of [-1, 1]) for (const [h, az] of [[0.34, 62], [0.12, 70]]) s.cord((t) => on(m * mix(az, 116, t), h - t * t * 0.3, 1.03).map((v) => v / MM), (t) => (t > 0.97 ? 3 : 7 + 1.4 * Math.sin(t * 2 * Math.PI * 10)), { steps: 70, face: [0, 1, 0] });
  },
  /** Thick ropes from the crown to the jaw, pushed back off the face. */
  dreads(s) {
    const rope = (az, h, low, out, to = az) => {
      const lean = s.about(0, 5), a = az * RAD, points = [[az, h, 0.97], [mix(az, to, 0.3), h - 0.04, out], [mix(az, to, 0.75), mix(h, low, 0.4), out + 0.03], [to + lean, mix(h, low, 0.72), out], [to + lean * 1.5, low, out - 0.02]];
      s.cord((t) => on(...along(points, t)).map((v) => v / MM), (t) => (t > 0.97 ? 4 : 8.6 + 0.9 * Math.sin(t * 34 + az)), { steps: 36, face: [Math.cos(a), 0, -Math.sin(a)] });
    };
    span(15, 86, 274, (az) => rope(az, 0.2, s.about(-1.35, 0.12), 1.12));
    span(16, 74, 286, (az) => rope(az, 0.52, s.about(-1.15, 0.14), 1.26));
    span(15, -150, 186, (az) => { const front = Math.abs(az) < 70; rope(az, 0.8, s.about(front ? -0.75 : -0.95, 0.12), front ? 1.34 : 1.38, front ? Math.sign(az || 1) * (66 + Math.abs(az) * 0.35) : az); });
    span(10, -56, 56, (az) => rope(az, 0.62, s.about(-0.75, 0.1), 1.3, Math.sign(az) * (68 + Math.abs(az) * 0.35)));
    span(8, -56, 56, (az) => rope(az, 0.94, s.about(-0.8, 0.1), 1.33, Math.sign(az) * (74 + Math.abs(az) * 0.4)));
    span(8, -42, 42, (az) => rope(az, 0.26, s.about(-0.7, 0.1), 1.24, Math.sign(az) * (60 + Math.abs(az) * 0.3)));
  },
};
/** The haircuts, by name: any shonen figure can wear one (`setLook({ hairstyle })`). */
export const SHONEN_HAIRSTYLES = Object.freeze(Object.keys(CUTS));

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const grown = new Map();
/**
 * The parts of haircut `name` but for the cap, as `decodePart` gives a modeled one's, `bones` the index of each by name. Hair that
 * hangs past the jaw goes with the neck and the back.
 */
export function growCut(name, bones) {
  if (!grown.has(name)) {
    const s = shears();
    CUTS[name](s);
    grown.set(name, s.parts());
  }
  return grown.get(name).map((p) => {
    const position = Float32Array.from(p.position), index = Uint16Array.from(p.index), count = position.length / 3, normal = new Float32Array(position.length);
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index[t + k] * 3), at = (o) => [position[o], position[o + 1], position[o + 2]];
      const n = cross(sub(at(b), at(a)), sub(at(c), at(a)));
      for (const o of [a, b, c]) for (let i = 0; i < 3; i++) normal[o + i] += n[i];
    }
    const skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4);
    for (let v = 0; v < count; v++) {
      const n = unit([normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2]]);
      normal.set(dot(n, n) > 0.5 ? n : [0, 1, 0], v * 3);
      const y = position[v * 3 + 1], back = 1 - smooth((y - 1.33) / 0.09), neck = (1 - smooth((y - 1.42) / 0.06)) * (1 - back);
      skinIndex.set([bones.get('head'), bones.get('neck'), bones.get('chest'), 0], v * 4);
      skinWeight.set([1 - neck - back, neck, back, 0], v * 4);
    }
    return { name: p.name, material: p.material, count, position, normal, index, skinIndex, skinWeight, uv: null, shape: undefined, delta: null, eyes: null };
  });
}
