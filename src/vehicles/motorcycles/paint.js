/**
 * The paintwork of the motorcycles, drawn as it would be sprayed and striped: in meters over each panel, from its front to its back and
 * from its crown down one side (the other is its mirror). It is in the paint itself, so nothing lies over anything.
 */
const TAU = Math.PI * 2;
/** How many pixels a panel's drawing has to a meter. */
const FINE = 2300;

/** Claude's burst about (x, y), its longest ray `r`: a path of `n` blunt rays. */
export function burst(g, x, y, r, { n = 12, core = 0.34, wide = 0.1, turn = 0 } = {}) {
  const long = [1, 0.84, 0.95, 0.8, 0.97, 0.86, 1, 0.82, 0.93, 0.87, 0.96, 0.81];
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * TAU + 0.028 * Math.sin(i * 2.4), tip = r * long[i % 12], c = Math.cos(a), s = Math.sin(a), w0 = r * wide * 0.7, w1 = r * wide;
    const at = (q, w) => [x + c * q - s * w, y + s * q + c * w];
    g.lineTo(...at(r * core, -w0)); g.lineTo(...at(tip - w1 * 0.6, -w1));
    g.quadraticCurveTo(...at(tip + w1 * 0.3, -w1 * 0.8), ...at(tip, 0));
    g.quadraticCurveTo(...at(tip + w1 * 0.3, w1 * 0.8), ...at(tip - w1 * 0.6, w1));
    g.lineTo(...at(r * core, w0));
  }
  g.closePath();
}

/** The path of a lick of flames over a panel `long` by `deep`, from its front: tongues [root's middle, tip along, tip across], crown to edge. */
function flames(g, long, deep, tongues, valley) {
  g.beginPath();
  g.moveTo(-0.1, -0.05);
  g.lineTo(valley(0), -0.05);
  let from = [valley(0), -0.002 * deep];
  g.lineTo(...from);
  tongues.forEach(([, tip, across], i) => {
    // Out along the tongue's near edge, bellied, to its hair of a tip; back along the other to the next valley, round as a drop.
    const to = [tip * long, across * deep], next = [valley(i + 1) * (0.94 + 0.12 * (i % 2)), (tongues.slice(0, i + 1).reduce((a, t) => a + t[0], 0)) * deep], d = to[0] - from[0], w = next[1] - from[1];
    g.bezierCurveTo(from[0] - 0.03 * long, from[1] + w * 0.34, from[0] + d * 0.24, from[1] + w * 0.02, from[0] + d * 0.50, from[1] + w * 0.30 + (to[1] - from[1]) * 0.2);
    g.quadraticCurveTo(from[0] + d * 0.78, to[1] + w * 0.22, ...to);
    g.bezierCurveTo(to[0] - d * 0.26, to[1] + w * 0.40, from[0] + d * 0.50, next[1] + w * 0.12, from[0] + d * 0.28, next[1] - w * 0.12);
    g.quadraticCurveTo(next[0] + d * 0.02, next[1] - w * 0.22, ...next);
    from = next;
  });
  g.lineTo(valley(tongues.length), deep * 1.2);
  g.lineTo(-0.1, deep * 1.2);
  g.closePath();
}

const FLAMES = {
  tank: [[0.13, 0.60, 0.05], [0.17, 0.92, 0.20], [0.15, 0.66, 0.36], [0.17, 0.86, 0.50], [0.15, 0.56, 0.66], [0.13, 0.40, 0.80]],
  fender: [[0.24, 0.66, 0.08], [0.26, 0.92, 0.34], [0.24, 0.60, 0.58], [0.20, 0.44, 0.80]],
};

/** One panel's scheme, on `g` in meters: s from its front, y from its crown. */
const SCHEMES = {
  plain() {},
  pinstripe(g, { panel, long, deep, colors }) {
    g.strokeStyle = colors.stripe; g.lineCap = 'round';
    const line = (y0, y1, w, a = 0.05, b = 0.95) => { g.lineWidth = w; g.beginPath(); g.moveTo(long * a, y0(a) * deep); for (let i = 1; i <= 40; i++) { const t = a + (b - a) * (i / 40); g.lineTo(long * t, (y0(t) + (y1(t) - y0(t)) * t) * deep); } g.stroke(); };
    if (panel === 'tank') {
      const bow = (k) => (t) => k + 0.10 * Math.sin(Math.PI * t) ** 2;
      line(bow(0.18), bow(0.18), 0.0030); line(bow(0.205), bow(0.205), 0.0012);
      const under = (k) => (t) => k - 0.05 * Math.sin(Math.PI * t) ** 2;
      line(under(0.70), under(0.70), 0.0030, 0.08, 0.93); line(under(0.675), under(0.675), 0.0012, 0.08, 0.93);
    } else {
      line(() => 0.40, () => 0.40, 0.0030, 0, 1); line(() => 0.445, () => 0.445, 0.0012, 0, 1);
    }
  },
  'two-tone'(g, { panel, long, deep, colors }) {
    // A flash of the second color along the side, edged in the third, a fine line outside that.
    const shape = (grow) => {
      g.beginPath();
      if (panel === 'tank') {
        const [a, b, top, foot] = [0.045 * long - grow, 0.955 * long + grow, 0.300 * deep - grow, 0.745 * deep + grow];
        g.moveTo(a, (top + foot) / 2);
        g.bezierCurveTo(a, top + 0.02 * deep, a + 0.10 * long, top, a + 0.26 * long, top);
        g.bezierCurveTo(a + 0.55 * long, top, a + 0.70 * long, top + 0.05 * deep, b, 0.560 * deep);
        g.bezierCurveTo(a + 0.72 * long, foot, a + 0.50 * long, foot, a + 0.24 * long, foot);
        g.bezierCurveTo(a + 0.08 * long, foot, a, foot - 0.04 * deep, a, (top + foot) / 2);
      } else {
        const [front, back] = panel === 'front' ? [0.56, 0.44] : [0.50, 0.42];
        g.moveTo(-0.02 - grow, front * deep - grow);
        g.bezierCurveTo(long * 0.3, (front + 0.04) * deep - grow, long * 0.62, (back + 0.10) * deep - grow, long * 0.86, back * deep - grow);
        g.quadraticCurveTo(long * 0.95, (back - 0.05) * deep - grow, long * 1.02 + grow, (back - 0.05) * deep - grow);
        g.lineTo(long * 1.02 + grow, deep * 1.2); g.lineTo(-0.02 - grow, deep * 1.2);
      }
      g.closePath();
    };
    g.strokeStyle = colors.stripe; g.lineWidth = 0.0013; shape(0.0075); g.stroke();
    g.fillStyle = colors.stripe; shape(0.0032); g.fill();
    g.fillStyle = colors.panel; shape(0); g.fill();
  },
  flames(g, { panel, long, deep, colors }) {
    const list = FLAMES[panel === 'tank' ? 'tank' : 'fender'], valley = (i) => long * (panel === 'tank' ? 0.17 : 0.13) * (1 + 0.35 * Math.sin(i * 1.9 + 0.6));
    const heat = g.createLinearGradient(0, 0, long * 0.86, 0);
    heat.addColorStop(0, colors.panel); heat.addColorStop(0.38, colors.panel); heat.addColorStop(1, mixed(colors.panel, colors.stripe, 0.62));
    flames(g, long, deep, list, valley);
    g.fillStyle = heat; g.fill();
    g.strokeStyle = colors.stripe; g.lineWidth = 0.0026; g.lineJoin = 'round'; g.stroke();
  },
  scallops(g, { panel, long, deep, colors }) {
    const n = panel === 'tank' ? 3 : 2, foot = panel === 'tank' ? 0.86 : 1.0;
    const shape = () => {
      g.beginPath();
      g.moveTo(-0.05, -0.05 * deep);
      g.lineTo(long * 0.10, -0.001);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * foot * deep, b = ((i + 1) / n) * foot * deep, m = a + (b - a) * 0.5, tip = long * (0.94 - 0.16 * i), v = long * (0.10 + 0.05 * (i % 2));
        g.bezierCurveTo(v - 0.012, a + (b - a) * 0.12, v + 0.10 * long, a + (b - a) * 0.16, v + 0.22 * long, a + (b - a) * 0.22);
        g.lineTo(tip, m); g.lineTo(v + 0.22 * long, a + (b - a) * 0.78);
        g.bezierCurveTo(v + 0.10 * long, a + (b - a) * 0.84, long * 0.12 - 0.012, a + (b - a) * 0.88, long * 0.12, b);
      }
      g.lineTo(-0.05, deep * 1.1); g.closePath();
    };
    shape();
    g.fillStyle = colors.panel; g.fill();
    g.strokeStyle = colors.stripe; g.lineWidth = 0.0032; g.lineJoin = 'miter'; g.stroke();
  },
  sunburst(g, { panel, long, deep, colors }) {
    // Claude's burst, rising over the whole panel from low at its front.
    const [x, y, r] = panel === 'tank' ? [long * 0.22, deep * 0.86, long * 0.88] : [long * (panel === 'front' ? 0.30 : 0.42), deep * 1.15, long * 0.62];
    g.save();
    burst(g, x, y, r, { n: 24, core: 0.10, wide: 0.034 });
    g.fillStyle = colors.panel; g.fill();
    g.strokeStyle = colors.stripe; g.lineWidth = 0.0020; g.stroke();
    g.beginPath(); g.arc(x, y, r * 0.17, 0, TAU);
    g.fillStyle = colors.stripe; g.fill();
    g.beginPath(); g.arc(x, y, r * 0.17 - 0.0045, 0, TAU);
    g.fillStyle = colors.panel; g.fill();
    g.restore();
  },
};

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mixed = (a, b, t) => { const [p, q] = [channels(a), channels(b)]; return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',')})`; };

function canvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function textured(GFX, c) {
  const map = new GFX.CanvasTexture(c);
  map.colorSpace = GFX.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/**
 * The paint of `panel` ('tank', 'front' or 'rear'), `size` [long, deep] in meters, as a map for its UVs; null where there is no canvas.
 * `colors` are the design's; `finish` puts the metal in it.
 */
export function paintwork(GFX, { panel, size: [long, deep], scheme, finish, colors }) {
  const W = Math.min(2048, Math.round((long * FINE) / 64) * 64), H = Math.max(256, Math.min(1024, Math.round((deep * FINE) / 64) * 64)), c = canvas(W, H);
  if (!c) return null;
  const g = c.getContext('2d', { willReadFrequently: finish === 'flake' });
  g.fillStyle = colors.body;
  g.fillRect(0, 0, W, H);
  // (A tank's u runs from its back to its front, a fender's from front to back; v is 0 at the crown, the foot of the canvas.)
  if (panel === 'tank') g.setTransform(-W / long, 0, 0, -H / deep, W, H); else g.setTransform(W / long, 0, 0, -H / deep, 0, H);
  SCHEMES[scheme](g, { panel, long, deep, colors });
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (finish === 'flake' || finish === 'pearl' || finish === 'candy') {
    // The metal in it: grains that catch the light, coarse for flake, a mist for the others.
    const px = g.getImageData(0, 0, W, H), d = px.data, by = { flake: 0.34, pearl: 0.05, candy: 0.09 }[finish];
    let seed = 1234567;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const r = seed / 0x7fffffff, k = r > 0.90 ? 1 + by * 2.4 * (r - 0.90) * 10 : 1 - by * (0.9 - r) * 0.8;
      d[i] = Math.min(255, d[i] * k); d[i + 1] = Math.min(255, d[i + 1] * k); d[i + 2] = Math.min(255, d[i + 2] * k);
    }
    g.putImageData(px, 0, 0);
  }
  return textured(GFX, c);
}

/** Miles an hour at the end of a clock's scale, and how far round its needle goes for them (radians, clockwise from straight up). */
export const CLOCK = Object.freeze({ most: 120, from: -2.3, to: 2.3 });
/** How far round the needle is at `mph`. */
export const needleAt = (mph) => CLOCK.from + (CLOCK.to - CLOCK.from) * Math.min(1.04, Math.max(0, mph / CLOCK.most));

/** The face of the clock, as a map; null where there is no canvas. */
export function clockFace(GFX, name) {
  const n = 512, c = canvas(n, n);
  if (!c) return null;
  const g = c.getContext('2d'), m = n / 2;
  g.fillStyle = '#efe6d2'; g.fillRect(0, 0, n, n);
  g.strokeStyle = g.fillStyle = '#2a1f1a';
  g.lineWidth = 4; g.beginPath(); g.arc(m, m, m * 0.90, 0, TAU); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let v = 0; v <= CLOCK.most; v += 5) {
    const a = needleAt(v), s = Math.sin(a), k = -Math.cos(a), big = v % 20 === 0, r0 = m * (big ? 0.74 : v % 10 ? 0.83 : 0.79);
    g.lineWidth = big ? 7 : 3; g.beginPath(); g.moveTo(m + s * r0, m + k * r0); g.lineTo(m + s * m * 0.89, m + k * m * 0.89); g.stroke();
    if (big) { g.font = '700 46px Georgia, serif'; g.fillText(String(v), m + s * m * 0.585, m + k * m * 0.585); }
  }
  g.fillStyle = '#d97757'; burst(g, m, m * 1.42, 34); g.fill();
  g.fillStyle = '#2a1f1a'; g.font = 'italic 700 27px Georgia, serif'; g.fillText(name, m, m * 1.66); g.font = '600 21px Georgia, serif'; g.fillText('MPH', m, m * 1.80);
  return textured(GFX, c);
}
