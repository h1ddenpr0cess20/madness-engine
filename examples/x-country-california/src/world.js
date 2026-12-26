import * as GFX from 'madness-engine/gfx';
import { createKit, seen } from './ink.js';
import { random } from './random.js';
import { billboard, prop, roadSign } from './props.js';

/**
 * The country a road goes through, drawn a piece at a time ahead of the truck and rubbed out behind it. A country is `lanes` going our
 * way (0 is the one by the median), a `median` so many meters across, `other` lanes coming the other way, `banks` (how steeply the land
 * rises, left and right, off the shoulder), `grows` ([what, how far apart, how near, how far, which side]) and the `hills` round it all.
 */
export const LANE = 3.7, SHOULDER = 3;
const PIECE = 60;

export const COUNTRY = Object.freeze({
  port: { lanes: 3, median: 5, other: 3, wall: true, hills: 40, grows: [['stack', 17, 14, 22, 'right'], ['stack2', 15, 30, 40, 'right'], ['crane', 80, 62, 80, 'right'], ['shed2', 70, 24, 34, 'left'], ['lamp', 60, 4.4, 4.4, 'right'], ['palm', 45, 9, 11, 'left'], ['tank', 90, 45, 70, 'left']] },
  sprawl: { lanes: 4, median: 5, other: 4, wall: true, hills: 90, grows: [['shed', 78, 26, 34, 'right'], ['shed2', 66, 26, 40, 'left'], ['palm', 26, 7, 9, 'both'], ['palm2', 38, 9, 12, 'both'], ['house', 24, 48, 62, 'left'], ['data', 130, 60, 66, 'right'], ['lamp', 60, 4.4, 4.4, 'right'], ['pole', 45, 14, 14, 'left']] },
  pass: { lanes: 3, median: 14, other: 3, hills: 170, banks: [0.42, -0.26], grows: [['oak', 40, 12, 70, 'both'], ['shrub', 9, 5, 50, 'both'], ['rock', 30, 6, 30, 'left'], ['dark', 24, 10, 60, 'both']] },
  valley: { lanes: 3, median: 16, other: 2, hills: 0, grows: [['almond', 7.5, 12, 13, 'right'], ['almond', 7.5, 19, 20, 'right'], ['almond', 7.5, 26, 27, 'right'], ['almond', 8, 12, 14, 'left'], ['pole', 50, 8, 8, 'left'], ['cow', 26, 9, 11, 'left']] },
  five: { lanes: 2, median: 22, other: 2, hills: 60, grows: [['vines', 27, 14, 15, 'right'], ['vines', 27, 20, 21, 'right'], ['cow', 11, 10, 40, 'left'], ['pump', 60, 16, 50, 'left'], ['mill', 120, 90, 150, 'left'], ['shrub', 13, 5, 60, 'both'], ['pole', 50, 9, 9, 'right'], ['tank', 200, 50, 70, 'right']] },
  desert: { lanes: 2, median: 24, other: 2, hills: 150, grows: [['joshua', 23, 9, 70, 'both'], ['shrub', 8, 5, 70, 'both'], ['rock', 40, 8, 50, 'both'], ['pole', 50, 9, 9, 'right']] },
  coast: { lanes: 2, median: 9, other: 2, hills: 120, banks: [0.3, -0.05], grows: [['vines', 27, 13, 14, 'right'], ['vines', 27, 19, 20, 'right'], ['oak', 34, 14, 70, 'left'], ['shrub', 12, 5, 40, 'both'], ['house', 160, 50, 60, 'right'], ['cow', 40, 10, 40, 'left']] },
  snow: { lanes: 2, median: 10, other: 2, hills: 190, banks: [0.38, -0.2], grows: [['pine', 9, 6, 22, 'both'], ['pine', 11, 22, 60, 'both'], ['drift', 12, 1.5, 3, 'both'], ['rock', 50, 6, 20, 'left']] },
  bay: { lanes: 4, median: 3, other: 4, wall: true, water: true, hills: 110, grows: [['lamp', 48, 3.6, 3.6, 'right'], ['cable', 170, -14, -14, 'right']] },
  city: { lanes: 3, median: 1.2, other: 3, hills: 120, walk: true, grows: [['flats', 23, 16, 17, 'both'], ['tower', 42, 34, 40, 'both'], ['tower2', 34, 36, 48, 'both'], ['tower3', 420, 70, 80, 'right'], ['lamp', 32, 3.4, 3.4, 'both'], ['cypress', 21, 4, 4.4, 'both']] },
});

export function createWorld(road, kind, { signs = [], seed = 11 } = {}) {
  const c = { banks: [0, 0], ...COUNTRY[kind] }, group = new GFX.Group(), pieces = new Map(), rand = random(seed), wide = c.lanes * LANE;
  group.name = `country: ${kind}`;
  /** How high the land is `left` of the median's edge. */
  const lie = (left) => (left < -wide - SHOULDER ? (-wide - SHOULDER - left) * c.banks[1] : left > c.median + c.other * LANE + SHOULDER ? (left - c.median - c.other * LANE - SHOULDER) * c.banks[0] : 0);
  const at = (s, left, up = 0) => road.point(s, left, lie(left) + up);

  function piece(i) {
    const k = createKit(GFX, { seed: 17 + i * 13, line: 0.05 }), s0 = i * PIECE, s1 = s0 + PIECE, out = -wide - SHOULDER, across = c.median + c.other * LANE, far = across + SHOULDER;
    // The land, and the road on it: paper, so that what is behind a hill is behind it.
    const cuts = [out - 130, out - 60, out, far, far + 60, far + 130], drop = c.water ? -9 : -0.04;
    for (let s = s0; s < s1; s += 15) for (let j = 0; j < cuts.length - 1; j++) {
      const [a, b] = [cuts[j], cuts[j + 1]], sunk = j === 2 ? 0 : drop;
      k.patch('paper', [at(s, a, sunk), at(s, b, sunk), at(s + 15, b, sunk), at(s + 15, a, sunk)]);
    }
    const stripe = (left, a, b, w = 0.16) => { for (let s = a; s < b; s += 15) { const e = Math.min(b, s + 15); k.patch('ink', [at(s, left - w / 2, 0.035), at(s, left + w / 2, 0.035), at(e, left + w / 2, 0.035), at(e, left - w / 2, 0.035)]); } };
    for (const left of [-0.25, -wide, c.median + 0.25, across]) stripe(left, s0, s1);
    for (let s = s0; s < s1; s += 12) { for (let l = 1; l < c.lanes; l++) stripe(-l * LANE, s, s + 3.6, 0.15); for (let l = 1; l < c.other; l++) stripe(c.median + l * LANE, s, s + 3.6, 0.15); }
    // Rumble strips, cracks, and what the pen does with an empty shoulder.
    for (let s = s0; s < s1; s += 1.5) k.stroke([at(s, -wide - 0.5, 0.03), at(s, -wide - 1.1, 0.03)], { w: 0.035, shake: 0 });
    for (let n = 0; n < 16; n++) { const s = s0 + rand() * PIECE, l = -rand() * wide; k.stroke([at(s, l, 0.03), at(s + 0.8 + rand() * 2.5, l + (rand() - 0.5) * 0.5, 0.03)], { w: 0.018 }); }
    if (c.wall) for (let s = s0; s < s1; s += 6) { const m = c.median / 2; for (const x of [m - 0.28, m + 0.28]) k.shape([at(s, x, 0), at(s + 5.8, x, 0), at(s + 5.8, x, 0.95), at(s, x, 0.95)], { w: 0.035 }); k.patch('paper', [at(s, m - 0.28, 0.95), at(s, m + 0.28, 0.95), at(s + 5.8, m + 0.28, 0.95), at(s + 5.8, m - 0.28, 0.95)]); }
    if (c.water) {
      for (const x of [out - 0.3, far + 0.3]) { for (const y of [0.5, 1.0]) k.stroke([at(s0, x, y), at((s0 + s1) / 2, x, y), at(s1, x, y)], { w: 0.06 }); for (let s = s0; s < s1; s += 4) k.stroke([at(s, x, 0), at(s, x, 1.05)], { w: 0.05 }); k.stroke([at(s0, x, -0.9), at(s1, x, -0.9)], { w: 0.08 }); }
      for (let n = 0; n < 34; n++) { const side = rand() < 0.5 ? out - 8 - rand() * 115 : far + 8 + rand() * 115, s = s0 + rand() * PIECE; k.stroke([at(s, side, -8.9), at(s + 1.2, side, -8.4), at(s + 2.6, side, -8.9)], { w: 0.09 }); }
    } else if (c.walk) for (const x of [out + 0.2, far - 0.2]) { k.stroke([at(s0, x, 0.14), at(s1, x, 0.14)], { w: 0.06 }); for (let s = s0; s < s1; s += 4) k.stroke([at(s, x, 0.03), at(s, x + (x < 0 ? -4 : 4), 0.03)], { w: 0.03 }); }
    else for (let n = 0; n < 60; n++) {
      // Grass, or the slope of the ground.
      const left = rand() < 0.5 ? out - 1 - rand() * rand() * 120 : far + 1 + rand() * rand() * 120, s = s0 + rand() * PIECE, b = c.banks[left < 0 ? 1 : 0];
      if (b) k.stroke([at(s, left, 0.05), at(s + 1.5 + rand() * 4, left + (rand() - 0.2) * 5, 0.05)], { w: 0.045 });
      else for (const d of [-0.2, 0, 0.2]) k.stroke([at(s + d * 0.5, left + d, 0), at(s + d, left + d * 2, 0.35 + rand() * 0.3)], { w: 0.03 });
    }
    const g = k.build(`piece ${i}`);
    const stand = (o, s, left, yaw) => { const [x, y, z] = at(s, left); o.position.set(x, y, z); o.rotation.y = yaw; g.add(o); };
    c.grows.forEach(([what, every, near, off, side], n) => {
      for (let j = Math.ceil(s0 / every); j * every < s1; j++) for (const sd of side === 'both' ? ['left', 'right'] : [side]) {
        const s = j * every + (n * 7) % every * 0.3, d = near + rand() * (off - near), left = sd === 'left' ? far + d : out - d;
        if (s < 6 && what === 'cable') continue;
        const flip = sd === 'right' && what === 'lamp' ? 0 : what === 'lamp' ? PI : what === 'cow' ? rand() * 6 : 0;
        stand(prop(what), s, what === 'cable' ? (c.median + (c.other - c.lanes) * LANE) / 2 : left, road.at(s).heading + flip);
      }
    });
    for (const b of signs) if (b.s >= s0 && b.s < s1) {
      const o = b.board ? billboard(b.board) : roadSign(b.sign, b);
      stand(o, b.s, b.board ? (b.left ? far + 13 : out - 13) : out - 2.6, road.at(b.s).heading + (b.board ? (b.left ? -0.35 : 0.35) : 0.06));
    }
    g.traverse((o) => { if (o.userData.sign) { const { map, side } = o.material; o.material = new GFX.MeshBasicMaterial({ map, side, transparent: true }); o.material.toneMapped = false; } });
    return g;
  }
  const PI = Math.PI;

  // The hills all round, too far off ever to be reached.
  let ring = null;
  if (c.hills) {
    const k = createKit(GFX, { seed: seed + 5 }), N = 90;
    for (const [r, tall, w] of [[1000, c.hills, 1.1], [880, c.hills * 0.55, 0.9]]) {
      const top = Array.from({ length: N }, (_, i) => tall * Math.max(0.05, 0.5 + 0.28 * Math.sin(i * 0.7 + r) + 0.2 * Math.sin(i * 1.9) + 0.18 * k.rand()));
      const P = (i, y) => { const a = (i / N) * PI * 2; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
      for (let i = 0; i < N; i++) { const t = top[i], u = top[(i + 1) % N]; k.patch('paper', [P(i, -120), P(i + 1, -120), P(i + 1, u), P(i, t)]); k.stroke([P(i, t), P(i + 1, u)], { w, shake: 1.6, taper: 1 }); if (k.rand() < 0.6) k.stroke([P(i, t - 3), P(i + 0.5, t * 0.6)], { w: w * 0.6, shake: 1 }); }
    }
    ring = k.build('hills', { far: true });
    ring.traverse((o) => { o.frustumCulled = false; o.renderOrder = -0.5; });
    group.add(ring);
  }

  const v = new GFX.Vector3();
  return {
    group, road, country: c, wide,
    /** The left-hand place of the middle of lane `l`. */
    lane: (l) => -(l + 0.5) * LANE, other: (l) => c.median + (l + 0.5) * LANE,
    stand(o, s, left, yaw = 0) { const [x, y, z] = at(s, left); o.position.set(x, y, z); o.rotation.y = road.at(s).heading + yaw; },
    /** Draws what is coming and rubs out what is gone; `all` at once, or a piece a frame. */
    update(s, camera, { ahead = 520, behind = 110, all = false } = {}) {
      const from = Math.floor((s - behind) / PIECE), to = Math.floor((s + ahead) / PIECE);
      for (const [i, g] of pieces) if (i < from || i > to + 1) { group.remove(g); g.traverse((o) => { if (o.userData.sign) o.material.dispose(); }); for (const m of g.children) if (m.name.startsWith('piece')) m.geometry.dispose(); pieces.delete(i); }
      for (let i = from; i <= to; i++) if (!pieces.has(i)) { const g = piece(i); pieces.set(i, g); group.add(g); if (!all) break; }
      if (ring) { const p = road.at(s); ring.position.set(p.x, p.y - 6, p.z); }
      // (Lettering is on cards of its own, which go into the paper by being seen through.)
      group.traverse((o) => { if (o.userData.sign) { o.getWorldPosition(v); const left = seen(v.distanceTo(camera.position)); o.material.opacity = left; o.visible = left > 0.02; } });
    },
    haze(on) { if (ring) ring.visible = !on; },
    dispose() { for (const g of pieces.values()) for (const m of g.children) if (m.name.startsWith('piece')) m.geometry.dispose(); },
  };
}
