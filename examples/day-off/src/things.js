/** What there is to do about the house, each thing by itself in the middle of nothing. In meters; they are put where they go by captain.js. */
import * as GFX from 'madness-engine/gfx';
import { CAT_DEFS as cats } from 'madness-classics/characters/cat';
import { createModel } from 'madness-engine/models/model';
import { landMask } from 'madness-engine/textures/earth/map';
import { KIND } from 'madness-engine/print';
import { box, cord, curve, group, lump, mesh, pipe, solid, turned } from './build.js';
import { hash, mix } from './montage.js';

const TAU = 2 * Math.PI, rows = (r, h, c = 0.006) => [[0.0001, 0], [r - c, 0], [r, c], [r, c], [r, h - c], [r, h - c], [r - c, h], [0.0001, h]];
const WHITE = '#f4efe4', TEAL = '#2a9aa3', NAVY = '#1d2a58', STEEL = '#cfd3d6', YELLOW = '#d8cc2a', PLUM = '#6a3a94', BLACK = '#17171f', ORANGE = '#d97757', DARK = '#26262e';
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, g: c.getContext('2d') }; };
const texture = (c) => { const t = new GFX.CanvasTexture(c); t.wrapS = GFX.RepeatWrapping; t.anisotropy = 4; return t; };

export const SINK = { top: 0.92, z: 0.58, tower: [0.47, 0.56] }, BOARD = { top: 0.93, z: 0.50 }, WASHER = { w: 0.70, h: 0.84, d: 0.60, door: [0.44, 0.185] }, COUCH = { w: 1.9, d: 0.86, seat: 0.43 }, GLOBE = { r: 1.7 };

/** The dirty dishes: how high each is on the pile, and which way it lies. */
const PILE = (() => { let y = SINK.top; return Array.from({ length: 34 }, (_, i) => { const cup = i % 9 === 7, bowl = i % 9 === 4 || i % 9 === 5, r = cup ? 0.045 : bowl ? 0.085 : 0.135 - 0.022 * hash(i), tall = cup ? 0.082 : bowl ? 0.034 : 0.0165, at = y; y += tall; return { cup, bowl, r, y: at, x: 0.018 * (hash(i + 40) - 0.5), z: 0.018 * (hash(i + 70) - 0.5), tilt: 0.05 * (hash(i + 90) - 0.5), turn: TAU * hash(i + 11) }; }); })();
export const TOP = PILE.at(-1).y;

/** A plate, face up. */
function plate(r = 0.13) {
  const g = group(mesh(turned([[0.0001, 0], [r * 0.55, 0], [r * 0.60, 0.004], [r * 0.98, 0.018], [r, 0.021], [r * 0.97, 0.022], [r * 0.60, 0.010], [r * 0.55, 0.006], [0.0001, 0.006]], 40), WHITE));
  g.add(mesh(turned([[r * 0.84, 0.0172], [r * 0.78, 0.0163], [r * 0.72, 0.0142]], 40), TEAL)); return g;
}

export function createThings() {
  const all = {}, put = (name, thing) => { all[name] = thing; thing.visible = false; return thing; };

  // ——— The sink, and what is in and on it. Its doors are on his side, as doors are, and we are behind it, where the wall would be.
  const sink = put('sink', group(
    mesh(box(1.42, 0.86, 0.50, 0.015), TEAL, { at: [0.08, 0.43, SINK.z] }), mesh(box(1.48, 0.05, 0.56, 0.016), WHITE, { at: [0.08, SINK.top - 0.025, SINK.z] }), mesh(box(1.48, 0.075, 0.022, 0.008), WHITE, { at: [0.08, SINK.top + 0.03, SINK.z + 0.268] }),
    ...[-1, 0, 1].map((i) => mesh(box(0.42, 0.62, 0.02, 0.008), '#3aa9b0', { at: [0.08 + i * 0.455, 0.44, SINK.z - 0.252] })), ...[-1, 0, 1].map((i) => mesh(box(0.10, 0.018, 0.02, 0.006), STEEL, { at: [0.08 + i * 0.455, 0.68, SINK.z - 0.275] })),
    mesh(solid(pipe([...curve([[-0.13, SINK.top, SINK.z + 0.19], [-0.13, 1.16, SINK.z + 0.19], [-0.13, 1.26, SINK.z + 0.13], [-0.13, 1.25, SINK.z + 0.03], [-0.13, 1.19, SINK.z]], 7)], 0.0145, 12)), STEEL),
    mesh(box(0.10, 0.022, 0.022, 0.008), STEEL, { at: [-0.13, 0.99, SINK.z + 0.215] }), mesh(turned(rows(0.028, 0.05)), STEEL, { at: [-0.13, SINK.top, SINK.z + 0.19] }),
  ));
  const suds = group(); for (let i = 0; i < 60; i++) { const a = hash(i) * TAU, d = Math.sqrt(hash(i + 30)) * 0.9, r = 0.016 + 0.030 * hash(i + 60) ** 2 * (1.2 - d); suds.add(mesh(lump(r, () => 1, 9), '#ffffff', { at: [-0.13 + Math.cos(a) * d * 0.21, SINK.top + 0.005 + 0.05 * (1 - d), SINK.z - 0.02 + Math.sin(a) * d * 0.15] })); }
  sink.add(suds);
  const pile = group(); for (const d of PILE) { const one = d.cup ? group(mesh(turned([[0.0001, 0], [d.r * 0.7, 0], [d.r * 0.8, 0.005], [d.r, 0.080], [d.r * 0.92, 0.080], [d.r * 0.75, 0.01], [0.0001, 0.01]], 24), ORANGE), mesh(new GFX.TorusGeometry(0.022, 0.0055, 8, 16), ORANGE, { at: [d.r + 0.014, 0.042, 0] })) : d.bowl ? group(mesh(turned([[0.0001, 0], [d.r * 0.5, 0], [d.r * 0.55, 0.008], [d.r, 0.058], [d.r * 0.96, 0.060], [d.r * 0.5, 0.012], [0.0001, 0.012]], 32), hash(d.y) < 0.5 ? YELLOW : PLUM)) : plate(d.r); pile.add(one); }
  sink.add(pile);
  /** The pile leans as the music does, the top of it last. */
  const sway = (beat, by) => { let x = 0, z = 0; PILE.forEach((d, i) => { const u = i / PILE.length, a = by * u ** 1.6; x = 0.20 * a * Math.sin((beat / 4 - u * 0.24) * TAU) + 0.05 * u * u; z = 0.07 * a * Math.cos((beat / 8 - u * 0.2) * TAU); const o = pile.children[i]; o.position.set(SINK.tower[0] + d.x + x, d.y, SINK.tower[1] + d.z + z); o.rotation.set(d.tilt, d.turn, -a * 0.13 * Math.sin((beat / 4 - u * 0.24) * TAU) + d.tilt); }); return [SINK.tower[0] + x, TOP, SINK.tower[1] + z]; };
  put('dish', plate(0.145)); put('sponge', group(mesh(box(0.115, 0.030, 0.075, 0.010), YELLOW), mesh(box(0.115, 0.012, 0.075, 0.005), TEAL, { at: [0, -0.019, 0] })));
  put('drop', mesh(turned([[0.0001, -0.013], [0.008, -0.009], [0.0095, -0.002], [0.005, 0.009], [0.0001, 0.019]], 14), '#7fd3da'));

  // ——— The vacuum cleaner. Its foot is on the floor at its middle; `stick` leans back from a hinge there.
  const stick = group(
    mesh(solid(pipe([[0, 0.02, 0], [0, 0.34, 0]], 0.028, 14)), DARK), mesh(box(0.20, 0.46, 0.12, 0.05), TEAL, { at: [0, 0.50, 0] }),
    mesh(box(0.17, 0.38, 0.15, 0.07, { m: 8, bend: (p, u) => [p[0] * (1 - 0.18 * u[1]), p[1], p[2] + (p[2] < 0 ? -0.05 * (1 - u[1] ** 2) : 0)] }), NAVY, { at: [0, 0.52, -0.065] }),
    mesh(box(0.11, 0.030, 0.012, 0.005), WHITE, { at: [0, 0.635, 0.062] }), mesh(turned(rows(0.034, 0.014)), WHITE, { at: [0, 0.44, 0.058], turn: [TAU / 4, 0, 0] }),
    mesh(solid(pipe([[0, 0.70, 0], [0, 1.02, 0]], 0.013, 12)), STEEL), mesh(solid(pipe(curve([[0, 1.0, 0], [0, 1.10, -0.004], [0, 1.20, -0.03]], 6), 0.0165, 12)), BLACK),
  ), foot = group(mesh(box(0.33, 0.085, 0.25, 0.035, { m: 6, bend: (p, u) => [p[0], p[1] * (1 - 0.32 * Math.max(0, u[2])) - 0.012 * Math.max(0, u[2]), p[2]] }), TEAL, { at: [0, 0.052, 0] }), mesh(box(0.31, 0.022, 0.02, 0.006), WHITE, { at: [0, 0.028, 0.124] }), ...[-1, 1].map((s) => mesh(turned(rows(0.035, 0.028)), BLACK, { at: [s * 0.15, 0.036, -0.10], turn: [0, 0, TAU / 4 + 0] })), ...[-1, 1].map((s) => mesh(turned(rows(0.017, 0.006)), '#fff6b0', { at: [s * 0.09, 0.052, 0.118], turn: [TAU / 4, 0, 0] })));
  stick.position.y = 0.075; put('vacuum', group(foot, stick)); put('wire', cord(60, 0.0065, BLACK));

  // ——— The couch, with a cat on the back of it. The middle of its feet is at its middle.
  const { w, d, seat } = COUCH, cushion = (a, b, c, x, y, z, more = {}) => mesh(box(a, b, c, 0.05, { m: 10, round: 4, bend: (p, u) => { const s = (i) => 1 - u[i] ** 4; return [p[0], p[1] + Math.sign(p[1]) * Math.abs(u[1]) * 0.022 * s(0) * s(2), p[2] + Math.sign(p[2]) * u[2] ** 2 * 0.018 * s(0) * s(1)]; } }), '#7d4bb0', { at: [x, y, z], ...more });
  const sofa = group(mesh(box(w, 0.22, d, 0.03), PLUM, { at: [0, 0.20, 0] }), cushion(w, 0.62, 0.20, 0, 0.52, -d / 2 + 0.10), ...[-1, 1].map((s) => cushion(0.20, 0.42, d, s * (w / 2 - 0.10), 0.42, 0)), ...[-1, 1].map((s) => cushion(w / 2 - 0.20, 0.15, d - 0.20, s * (w / 4 - 0.10), seat - 0.075 + 0.015, 0.10)), ...[-1, 1].map((s) => cushion(w / 2 - 0.22, 0.40, 0.16, s * (w / 4 - 0.10), seat + 0.21, -d / 2 + 0.25, { turn: [-0.16, 0, 0] })),
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => mesh(turned([[0.0001, 0], [0.018, 0], [0.030, 0.10], [0.0001, 0.10]], 14), '#8a5a2a', { at: [a * (w / 2 - 0.12), 0, b * (d / 2 - 0.10)] }))));
  // (What is on its underside, where nobody looks: the slats, and what fell down the back.)
  for (let i = 0; i < 7; i++) sofa.add(mesh(box(0.07, 0.012, d - 0.1, 0.004), '#b98d54', { at: [-w / 2 + 0.2 + i * 0.25, 0.086, 0] }));
  const cat = createModel(GFX, cats['cat-siamese'], { detail: 0.8 }); cat.group.traverse((m) => { if (m.isMesh) { m.userData.kind = KIND.any; m.frustumCulled = false; } }); cat.group.scale.setScalar(0.40); sofa.add(cat.group);
  put('couch', sofa); put('dust', group(...Array.from({ length: 9 }, (_, i) => mesh(lump(0.028 + 0.03 * hash(i), (v) => 1 + 0.25 * Math.sin(v[0] * 9 + i) * Math.sin(v[1] * 8), 10), '#77757c', { at: [mix(-0.5, 0.6, hash(i + 5)), 0.025, mix(0.2, 0.9, hash(i + 15))] }))));

  // ——— The duster, along its handle, and the world, which is dusty.
  const plume = group(...Array.from({ length: 34 }, (_, i) => { const u = (i + 0.5) / 34, a = i * 2.4, long = 0.105 * (0.75 + 0.4 * hash(i)), out = 0.55 + 0.5 * (1 - u); const m = mesh(lump(long / 2, () => 1, 7), i % 3 === 0 ? PLUM : i % 3 === 1 ? '#8f5cc4' : TEAL); m.scale.set(0.34, 1, 0.34); m.position.set(Math.cos(a) * 0.045 * out * 1.2, 0.17 + u * 0.19, Math.sin(a) * 0.045 * out * 1.2); m.rotation.set(Math.sin(a) * out, 0, -Math.cos(a) * out); return m; }));
  put('duster', group(mesh(solid(pipe([[0, -0.09, 0], [0, 0.20, 0]], (u) => 0.0125 + 0.004 * Math.sin(u * 9), 12)), '#8a5a2a'), mesh(turned(rows(0.02, 0.02)), STEEL, { at: [0, 0.15, 0] }), plume));
  const map = (() => {
    const { c, g } = canvas(2048, 1024), land = landMask(2048, 1024), px = g.createImageData(2048, 1024), sea = [42, 154, 163], soil = [205, 196, 52], ice = [250, 248, 240];
    for (let i = 0; i < land.length; i++) { const v = Math.floor(i / 2048) / 1024, q = !land[i] ? sea : v < 0.1 || v > 0.86 ? ice : soil; px.data.set([...q, 255], i * 4); } g.putImageData(px, 0, 0); return texture(c);
  })();
  put('world', mesh(new GFX.SphereGeometry(GLOBE.r, 96, 64), WHITE, { map }));

  // ——— The iron and its board, with his cape on it.
  const leg = (a, b) => mesh(solid(pipe([a, b], 0.013, 10)), STEEL), long = 1.42;
  const tapered = (p, u) => { const nose = Math.max(0, u[0]); return [p[0], p[1], p[2] * (1 - 0.72 * nose ** 3)]; };
  const cloth = box(1.02, 0.014, 0.62, 0.006, { m: 34, bend: (p, u) => { const z = Math.abs(p[2]), over = Math.max(0, z - 0.185), side = Math.sign(p[2]), fold = 0.013 * Math.sin(p[0] * 26 + side * 2) * Math.min(1, over / 0.08); return over > 0 ? [p[0], p[1] - over * 1.55 - 0.004 * u[0], side * (0.196 + 0.012 * Math.min(1, over * 14) + fold)] : p; } });
  put('board', group(mesh(box(long, 0.035, 0.38, 0.015, { m: 12, bend: tapered }), TEAL, { at: [0.05, BOARD.top - 0.02, BOARD.z] }), leg([-0.42, 0, BOARD.z - 0.17], [0.42, BOARD.top - 0.04, BOARD.z - 0.05]), leg([-0.42, 0, BOARD.z + 0.17], [0.42, BOARD.top - 0.04, BOARD.z + 0.05]), leg([0.48, 0, BOARD.z - 0.15], [-0.38, BOARD.top - 0.04, BOARD.z - 0.05]), leg([0.48, 0, BOARD.z + 0.15], [-0.38, BOARD.top - 0.04, BOARD.z + 0.05]), leg([-0.42, 0.013, BOARD.z - 0.19], [-0.42, 0.013, BOARD.z + 0.19]), leg([0.48, 0.013, BOARD.z - 0.17], [0.48, 0.013, BOARD.z + 0.17]),
    mesh(cloth, '#faf9f5', { at: [-0.02, BOARD.top + 0.007, BOARD.z] })));
  const shoe = (h, k, y) => mesh(box(0.24 * k, h, 0.115 * k, 0.012, { m: 10, bend: (p, u) => { const nose = Math.max(0, u[0]); return [p[0], p[1], p[2] * (1 - 0.94 * nose ** 2.2)]; } }), WHITE, { at: [0, y, 0] });
  const iron = put('iron', group(shoe(0.012, 1.04, 0.006), shoe(0.055, 0.96, 0.040), mesh(solid(pipe(curve([[0.075, 0.06, 0], [0.070, 0.115, 0], [0.04, 0.135, 0], [-0.06, 0.135, 0], [-0.092, 0.115, 0], [-0.095, 0.06, 0]], 6), 0.0145, 12)), NAVY), mesh(turned(rows(0.022, 0.012)), ORANGE, { at: [0.035, 0.068, 0] })));
  iron.children[0].userData.tint = [0.75, 0.77, 0.80]; iron.children[1].userData.tint = [0.16, 0.60, 0.64];

  // ——— The washing machine, and what goes round in it.
  const { door: [doorY, doorR] } = WASHER, whirl = canvas(1024, 1024);
  { const { g } = whirl; g.translate(512, 512); g.fillStyle = '#1d2a58'; g.fillRect(-512, -512, 1024, 1024); const arms = 5, turns = 0.95;
    for (let a = 0; a < arms; a++) { g.beginPath(); for (let i = 0; i <= 80; i++) { const u = i / 80, q = (a / arms + turns * u ** 0.75) * TAU; g[i ? 'lineTo' : 'moveTo'](Math.cos(q) * u * 530, Math.sin(q) * u * 530); } for (let i = 80; i >= 0; i--) { const u = i / 80, q = ((a + 0.60) / arms + turns * u ** 0.75) * TAU; g.lineTo(Math.cos(q) * u * 530, Math.sin(q) * u * 530); } g.closePath(); g.fillStyle = a % 2 ? '#faf9f5' : '#e0642c'; if (a === 4) g.fillStyle = '#2a9aa3'; g.fill(); } }
  const inside = mesh(new GFX.CircleGeometry(doorR * 0.98, 64), WHITE, { map: texture(whirl.c), at: [0, doorY, WASHER.d / 2 + 0.006] });
  const washer = put('washer', group(mesh(box(WASHER.w, WASHER.h, WASHER.d, 0.025), WHITE, { at: [0, WASHER.h / 2, 0] }), mesh(box(WASHER.w - 0.06, 0.10, 0.012, 0.005), TEAL, { at: [0, WASHER.h - 0.085, WASHER.d / 2 + 0.002] }), inside, mesh(new GFX.TorusGeometry(doorR * 1.08, 0.026, 14, 64), STEEL, { at: [0, doorY, WASHER.d / 2 + 0.012] }),
    ...[0, 1, 2].map((i) => mesh(turned(rows(i ? 0.014 : 0.030, 0.018)), i ? ORANGE : WHITE, { at: [i ? 0.10 + i * 0.05 : -0.20, WASHER.h - 0.085, WASHER.d / 2 + 0.006], turn: [TAU / 4, 0, 0] }))));

  // ——— The light. Its glass hangs from a cord that comes from nowhere.
  const glass = mesh(turned([[0.0001, -0.066], [0.016, -0.064], [0.030, -0.054], [0.0385, -0.034], [0.036, -0.012], [0.024, 0.014], [0.017, 0.034], [0.0145, 0.044]], 28), '#fffdf0'), screw = mesh(turned([[0.0145, 0.044], [0.0145, 0.046], [0.0165, 0.050], [0.0140, 0.054], [0.0165, 0.058], [0.0140, 0.062], [0.0165, 0.066], [0.0140, 0.070]], 24), STEEL);
  put('bulb', group(glass, screw)); put('lamp', group(mesh(turned([[0.0225, 0], [0.026, 0.004], [0.026, 0.050], [0.016, 0.066], [0.006, 0.070], [0.0001, 0.070]], 28), BLACK), mesh(solid(pipe([[0, 0.06, 0], [0, 3, 0]], 0.0055, 8)), BLACK)));

  // ——— The trash.
  const sack = mesh(lump(0.25, ([x, y, z]) => { const top = Math.max(0, y - 0.2) / 0.8, round = Math.atan2(z, x); return (1 + 0.035 * Math.sin(x * 4 + y * 3) + 0.03 * Math.sin(z * 5 - y * 2) + 0.05 * Math.sin(round * 9) * top * (1 - y * 0.6)) * (1 + 0.34 * top ** 4 - 0.20 * top * (1 - top)) * (1 - 0.14 * Math.max(0, -y) ** 2); }, 48), '#f1ede2');
  put('bag', group(sack, mesh(turned([[0.045, 0], [0.018, 0.045], [0.017, 0.060], [0.05, 0.13], [0.046, 0.13], [0.0001, 0.075]], 18), '#f1ede2', { at: [0, 0.262, 0] }), mesh(new GFX.TorusGeometry(0.023, 0.011, 8, 20), ORANGE, { at: [0, 0.312, 0], turn: [TAU / 4, 0, 0] })));

  // ——— The sheet that is folded: laid from his hands to where the other one of him holds it.
  const A = 18, B = 40, linen = canvas(64, 512); { const { g } = linen; g.fillStyle = '#faf6ea'; g.fillRect(0, 0, 64, 512); g.fillStyle = '#2a9aa3'; for (let i = 0; i < 8; i++) g.fillRect(0, i * 64 + 8, 64, i % 2 ? 8 : 26); }
  const flat = { P: [], N: [], U: [], I: [] }; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { flat.P.push([0, 0, 0]); flat.N.push([0, 1, 0]); flat.U.push([i / A, j / B]); } for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const q = i * (B + 1) + j, z = q + B + 1; flat.I.push(q, z, q + 1, q + 1, z, z + 1); }
  const sheet = put('sheet', mesh(solid(flat), WHITE, { map: texture(linen.c) }));
  /** From `from` to `to` ({ z, y, half (how wide it is held) }), hanging `sag` in the middle. */
  const spread = (from, to, sag, ripple = 0) => { const { position, normal } = sheet.geometry.attributes, at = (u, v) => { const z = mix(from.z, to.z, v), half = mix(from.half, to.half, v), y = mix(from.y, to.y, v) - sag * (1 - (1 - v) ** 2) - 0.05 * (1 - (2 * u - 1) ** 2) * (0.4 + v) + ripple * Math.sin(v * 7) * v; return [mix(-half, half, u), y, z]; };
    for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const u = i / A, v = j / B, p = at(u, v), a = at(u + 0.01, v), b = at(u, v + 0.01), q = a.map((x, k) => x - p[k]), r = b.map((x, k) => x - p[k]), n = [r[1] * q[2] - r[2] * q[1], r[2] * q[0] - r[0] * q[2], r[0] * q[1] - r[1] * q[0]], l = Math.hypot(...n), o = (i * (B + 1) + j) * 3; position.array.set(p, o); normal.array.set(n.map((x) => x / l), o); } position.needsUpdate = normal.needsUpdate = true; };

  // ——— For the window, and for after.
  put('squeegee', group(mesh(solid(pipe([[0, -0.20, -0.05], [0, -0.05, -0.012], [0, 0, 0]], 0.014, 12)), PLUM), mesh(box(0.50, 0.030, 0.022, 0.006), STEEL), mesh(box(0.51, 0.030, 0.007, 0.002), BLACK, { at: [0, 0.020, 0.008] })));
  put('mug', group(mesh(turned([[0.0001, 0], [0.036, 0], [0.040, 0.006], [0.041, 0.095], [0.037, 0.096], [0.035, 0.012], [0.0001, 0.012]], 28), WHITE), mesh(new GFX.TorusGeometry(0.026, 0.0065, 10, 20), WHITE, { at: [0.052, 0.050, 0] }), mesh(turned([[0.0412, 0.030], [0.0416, 0.062]], 28), ORANGE)));

  return { all, sway, spread, stick, inside, glass, cat, suds, sofa, washer };
}
