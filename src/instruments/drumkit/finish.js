import { canvas, fractal, pixels, random, texture } from '../../textures/painters.js';
import { celluloid, drawn, shared } from '../finish.js';

/** Finishes by name: how the shells are covered (one of DRUM_FINISHES) and the color. */
export const DRUM_COLORS = Object.freeze(Object.fromEntries(Object.entries({
  'Claude terracotta sparkle': ['#d2643f', 'sparkle'], 'champagne sparkle': ['#d9bd86', 'sparkle'], 'red sparkle': ['#b3131b', 'sparkle'], 'blue sparkle': ['#1f58a8', 'sparkle'],
  'silver sparkle': ['#c3c7ca', 'sparkle'], 'green sparkle': ['#1f7a4a', 'sparkle'], 'white marine pearl': ['#f2f1ea', 'pearl'], 'black diamond pearl': ['#33343a', 'pearl'], 'blue oyster': ['#3f6c93', 'pearl'],
  'piano black': ['#0a0a0b', 'lacquer'], 'arctic white': ['#eeeeea', 'lacquer'], 'hot rod red': ['#ab0f14', 'lacquer'], 'vintage natural': ['#ffffff', 'natural'],
  'cherry stain': ['#c2402c', 'stain'], 'ocean stain': ['#3f8fc4', 'stain'], 'tobacco burst': ['#1a0d07', 'burst'], 'cherry burst': ['#7c0f12', 'burst'],
}).map(([name, [hex, finish]]) => [name, Object.freeze({ hex, finish })])));
/** `lacquer` and the wraps (`sparkle`, `pearl`) hide the wood; `stain` colors it, `natural` leaves it, `burst` darkens it to the hoops. */
export const DRUM_FINISHES = Object.freeze(['lacquer', 'sparkle', 'pearl', 'stain', 'natural', 'burst']);
/** What is on the kick's front. */
export const FRONT_HEADS = Object.freeze({ 'white logo': { face: '#efece2', ink: '#1b1715', logo: true }, 'black logo': { face: '#121214', ink: '#ece5d6', logo: true }, 'terracotta logo': { face: '#c9603f', ink: '#f6ecdc', logo: true }, white: { face: '#efece2' }, black: { face: '#121214' }, ported: { face: '#121214', port: true } });
/** The batter heads: coated white, clear with the shell showing through, or ebony. */
export const HEADS = Object.freeze({ coated: { color: '#f0eee6', roughness: 0.72 }, clear: { color: '#e9edf0', roughness: 0.12, opacity: 0.2 }, ebony: { color: '#17171a', roughness: 0.38 } });
export const CYMBAL_FINISHES = Object.freeze({ traditional: { color: '#d8ad58', roughness: 0.3 }, brilliant: { color: '#f0c768', roughness: 0.13 }, raw: { color: '#7a5c36', roughness: 0.52 } });
export const STICKS = Object.freeze({ hickory: { color: '#ffffff' }, 'nylon tip': { color: '#ffffff', tip: '#f3f2ee' }, black: { color: '#19191b', plain: true }, terracotta: { color: '#c9603f', plain: true } });
/** The snare's shell when it is not wood to match: metals by what is spun for snares. */
export const SNARE_METALS = Object.freeze({ steel: { color: '#e4e6e8', roughness: 0.12 }, brass: { color: '#e2b750', roughness: 0.16 }, copper: { color: '#e08a63', roughness: 0.2 }, 'black nickel': { color: '#3a3b40', roughness: 0.14 } });

/** One repeat of a wrap, millimeters. */
export const WRAP_SPAN = 160;
/** Glitter under clear plastic: each flake lies at its own angle, so a few flash and the rest are shades of the color. */
function sparkle(GFX) {
  return shared(GFX, 'sparkle', () => {
    const rnd = random(613), S = 640, flakes = 26000, [c, ctx] = canvas(S), [r, rtx] = canvas(S);
    ctx.fillStyle = '#8c8c8c'; ctx.fillRect(0, 0, S, S);
    rtx.fillStyle = '#808080'; rtx.fillRect(0, 0, S, S);
    for (let i = 0; i < flakes; i++) {
      const x = rnd() * S, y = rnd() * S, a = rnd() * Math.PI, s = 1.5 + rnd() * 1.7, q = rnd(), v = q > 0.93 ? 255 : 78 + q * 140;
      for (const [k, tone] of [[ctx, v], [rtx, q > 0.93 ? 60 : 90 + rnd() * 130]]) {
        k.fillStyle = `rgb(${tone | 0},${tone | 0},${tone | 0})`;
        for (const dx of x < 4 ? [0, S] : x > S - 4 ? [0, -S] : [0]) for (const dy of y < 4 ? [0, S] : y > S - 4 ? [0, -S] : [0]) {
          k.beginPath();
          for (let j = 0; j < 6; j++) k.lineTo(x + dx + s * Math.cos(a + (j * Math.PI) / 3), y + dy + s * Math.sin(a + (j * Math.PI) / 3));
          k.fill();
        }
      }
    }
    return { map: texture(GFX, c, { wrap: true }), rough: texture(GFX, r, { srgb: false, wrap: true }) };
  });
}
/** The maps of a wrap: { map, rough }. */
export function wrap(GFX, finish) {
  if (!drawn) return { map: null, rough: null };
  return finish === 'sparkle' ? sparkle(GFX) : finish === 'pearl' ? { map: celluloid(GFX, 'pearl'), rough: null } : { map: null, rough: null };
}

/** A cymbal seen from above, over its whole face: lathed in fine rings, hammered, with a stamp by the edge. */
export function cymbalMaps(GFX) {
  if (!drawn) return { map: null, bump: null };
  return shared(GFX, 'cymbal', () => {
    const S = 1536, rnd = random(733), rings = new Float32Array(1200), cloud = fractal(739, 5, 3), dents = [];
    let tone = 0;
    for (let i = 0; i < rings.length; i++) { tone = tone * 0.55 + (rnd() - 0.5); rings[i] = tone; }
    // Hammered in spirals from the bell out.
    for (let i = 0; i < 420; i++) { const f = Math.sqrt((i + 40) / 460), a = i * 2.39996 + rnd() * 0.3; dents.push([0.5 + 0.485 * f * Math.cos(a), 0.5 + 0.485 * f * Math.sin(a), 0.6 + rnd() * 0.7]); }
    const N = 48, cells = Array.from({ length: N * N }, () => []);
    for (const d of dents) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = Math.floor(d[0] * N) + i, y = Math.floor(d[1] * N) + j; if (x >= 0 && y >= 0 && x < N && y < N) cells[y * N + x].push(d); }
    const dentAt = (u, v) => { let s = 0; for (const [x, y, k] of cells[Math.min(N - 1, Math.floor(v * N)) * N + Math.min(N - 1, Math.floor(u * N))]) { const q = ((u - x) ** 2 + (v - y) ** 2) / 0.00022; if (q < 1) s += k * (1 - q) ** 2; } return s; };
    const ringAt = (u, v) => { const r = Math.hypot(u - 0.5, v - 0.5) * 2 * 1000, i = Math.min(1198, Math.floor(r)); return rings[i] + (rings[i + 1] - rings[i]) * (r - i); };
    const map = pixels(S, (u, v) => { const t = 0.9 + ringAt(u, v) * 0.13 - dentAt(u, v) * 0.045 + (cloud(u, v) - 0.5) * 0.14; return [255 * t, 252 * t, 244 * t].map((c) => Math.max(0, Math.min(255, c))); });
    const ctx = map.getContext('2d');
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.fillStyle = 'rgba(28,20,12,0.86)'; ctx.textAlign = 'center';
    ctx.font = 'italic 700 74px Georgia, "Palatino Linotype", serif'; ctx.fillText('Claudjian', 0, S * 0.31);
    ctx.font = '600 21px "Helvetica Neue", Helvetica, Arial, sans-serif'; ctx.fillText('CAST BRONZE', 0, S * 0.33);
    ctx.restore();
    const bump = pixels(768, (u, v) => { const h = Math.max(0, Math.min(255, 150 + ringAt(u, v) * 42 - dentAt(u, v) * 52)); return [h, h, h]; });
    return { map: texture(GFX, map), bump: texture(GFX, bump, { srgb: false }) };
  });
}

/** A coated head's fine tooth, and the gray that sticks leave where they land. */
export function coatedMaps(GFX) {
  if (!drawn) return { map: null, bump: null };
  return shared(GFX, 'coated', () => {
    const n = fractal(811, 90, 2), wear = fractal(821, 14, 3);
    return {
      map: texture(GFX, pixels(512, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.44) * 2, m = Math.max(0, 1 - d / 0.62), t = 255 * (1 - 0.13 * m * m * (0.25 + wear(u, v)) - 0.02 * n(u, v)); return [t, t, t * 0.995]; })),
      bump: texture(GFX, pixels(512, (u, v) => { const h = 255 * n(u, v); return [h, h, h]; }), { srgb: false }),
    };
  });
}

/** The kick's front head: its maker's name under a burst. */
export function frontHead(GFX, name) {
  const { face, ink, logo } = FRONT_HEADS[name];
  if (!drawn || !logo) return null;
  return shared(GFX, `front ${name}`, () => {
    const S = 1400, [c, ctx] = canvas(S);
    ctx.fillStyle = face; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = ctx.strokeStyle = ink; ctx.textAlign = 'center'; ctx.lineCap = 'round';
    ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.435, 0, 7); ctx.stroke();
    ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.422, 0, 7); ctx.stroke();
    ctx.save(); ctx.translate(S / 2, S * 0.33);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * Math.PI, l = S * (i % 2 ? 0.085 : 0.108); ctx.lineWidth = S * 0.0165; ctx.beginPath(); ctx.moveTo(Math.cos(a) * S * 0.012, Math.sin(a) * S * 0.012); ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l); ctx.stroke(); }
    ctx.restore();
    ctx.font = 'italic 700 232px "Snell Roundhand", "Brush Script MT", "URW Chancery L", "Palatino Linotype", Palatino, Georgia, serif';
    const long = ctx.measureText('Claudewig').width; ctx.save(); ctx.translate(S / 2, S * 0.615); ctx.scale((S * 0.68) / long, 1); ctx.fillText('Claudewig', 0, 0); ctx.restore();
    ctx.font = '600 44px "Helvetica Neue", Helvetica, Arial, sans-serif'; ctx.letterSpacing = '15px'; ctx.fillText('DRUM COMPANY', S / 2 + 7, S * 0.695);
    return texture(GFX, c);
  });
}
/** The badge round each shell's air vent. */
export function badge(GFX) {
  if (!drawn) return null;
  return shared(GFX, 'drum badge', () => {
    const [c, ctx] = canvas(512, 256);
    ctx.fillStyle = '#17120f'; ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = ctx.fillStyle = '#e9d6a8'; ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(256, 128, 240, 114, 0, 0, 7); ctx.stroke();
    ctx.textAlign = 'center'; ctx.font = 'italic 700 52px Georgia, serif'; ctx.fillText('Claudewig', 256, 70);
    ctx.font = '600 25px "Helvetica Neue", Helvetica, Arial, sans-serif'; ctx.letterSpacing = '4px'; ctx.fillText('DRUM COMPANY', 258, 213);
    return texture(GFX, c);
  });
}
