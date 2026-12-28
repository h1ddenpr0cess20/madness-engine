/**
 * The grove: Okinawa's trees and a mountain's, grown limb by limb and leaf by leaf, each one whole (no rougher copy for far off).
 *
 *   pine     the Ryukyu pine (Pinus luchuensis): a leaning, sinuous trunk in thick plated bark; long limbs reaching
 *            out level and turning up at their ends, carrying flat pads of long needles in brushes.
 *   fukugi   Garcinia subelliptica, the windbreak of the villages: one straight trunk and a dense, narrow, oval crown
 *            down nearly to the ground, of thick glossy leaves in pairs.
 *   cherry   the Okinawan cherry (kanhizakura) in bloom in January: a short trunk opening into a vase of limbs, its
 *            bare twigs hung with deep rose bells.
 *   banyan   the gajumaru (Ficus microcarpa): a trunk of many stems grown into one, roots snaking out over the ground,
 *            long level limbs hung with aerial roots, some of which have reached the ground and thickened into
 *            pillars, under a broad dome of small glossy leaves.
 *   itajii   Castanopsis sieboldii, the tree of the Yanbaru forest: a tall trunk forking into ascending limbs, its crown
 *            heaped in rounded clumps like broccoli, bronze where the wind turns a leaf over.
 *
 *   spruce   the mountain spruce (Picea), which is not Okinawa's: a straight trunk in small round scales, limbs in whorls that sag
 *            and lift at their ends, shorter all the way up to a spire, every one feathered flat with branchlets of short
 *            needles. `spruce-snow` is the same after a snowfall.
 *
 *     import { growTree, treeGeometry, treeMaterials, TREE_KINDS } from 'madness-engine/flora/grove';
 *     const { bark, leaves } = treeGeometry(GFX, 'pine', 3);   // BufferGeometry, meters, foot at the origin
 *     const m = treeMaterials(GFX, 'pine');                     // { bark, leaves }, shared by every tree of a kind
 *     scene.add(new GFX.Mesh(bark, m.bark), new GFX.Mesh(leaves, m.leaves));
 *
 * Or draw many at once with `GFX.InstancedMesh` (one for the bark, one for the leaves of each tree grown). The
 * leaves' material is alpha-tested, so it casts the shadows of its leaves, not of its cards. The textures are
 * painted (a second or so a kind): `await prepareTrees()` first has them painted in workers, off the page's
 * thread. `growTree` gives the plain arrays (for a worker, or a bake); `paintTreeTextures` the textures' pixels.
 */

import { paintBark, paintFoliage, FOLIAGE_GRID, LEAF_CUTOFF, random } from './grove/paint.js';
import { Skeleton, thicken, bark, Foliage, add, sub, mul, norm, lerp, rotate, perp, anyway, clamp, smooth, length, dot, UP } from './grove/grow.js';

export const TREE_KINDS = ['pine', 'fukugi', 'cherry', 'banyan', 'itajii', 'spruce', 'spruce-snow'];

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const DOWN = [0, -1, 0];
const between = (rnd, a, b) => a + (b - a) * rnd();
const horizontal = (a, tilt = 0) => norm([Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt)]);

// ———————————————————————————————————————————————— the kinds

/**
 * Each kind: how tall it grows (meters), its bark's tile (meters a repeat), its foliage cards' size (meters) and how
 * they lie (`swing`: how far a spray turns from pointing up its clump; `rosette`: the share seen end on), and how its
 * skeleton grows (thickened by `thick`).
 */
const KINDS = {
  pine: { height: [10, 13], tile: 0.7, card: 0.8, brush: 0.75, swing: 1.4, rosette: 0.0, cross: 0, skeleton: growPine, thick: { base: 0.3, exponent: 2.3 } },
  fukugi: { height: [8, 10], tile: 0.45, card: 0.8, swing: 1.2, rosette: 0.3, cross: 0.7, skeleton: growFukugi, thick: { base: 0.2, exponent: 2.5 } },
  cherry: { height: [5.5, 7], tile: 0.4, card: 0.75, swing: 0.35, rosette: 0, cross: 0.5, skeleton: growCherry, thick: { base: 0.17, exponent: 2.4 } },
  banyan: { height: [8, 10], tile: 0.7, card: 0.8, swing: 1.2, rosette: 0.3, cross: 0.45, skeleton: growBanyan, thick: { base: 0.42, exponent: 2.4 } },
  itajii: { height: [13, 16], tile: 1.0, card: 0.9, swing: 1.2, rosette: 0.35, cross: 0.5, skeleton: growItajii, thick: { base: 0.38, exponent: 2.4 } },
  spruce: { height: [10, 15], tile: 0.55, card: 0.8, swing: 0, rosette: 0, cross: 0, skeleton: growSpruce, thick: { base: 0.2, exponent: 2.2 } },
  'spruce-snow': { height: [10, 15], tile: 0.55, card: 0.8, swing: 0, rosette: 0, cross: 0, skeleton: growSpruce, thick: { base: 0.2, exponent: 2.2 } },
};

/** A trunk's root flare: lobes swelling its foot, fading `reach` meters up. */
function rootFlare(rnd, { lobes = 5, swell = 0.6, reach = 0.9, ground = 0 } = {}) {
  const at = Array.from({ length: lobes }, (_, i) => [(i / lobes) * Math.PI * 2 + between(rnd, -0.4, 0.4), between(rnd, 0.5, 1)]);
  return (node, a) => {
    const h = node.p[1] - ground;
    if (h > reach * 2.5) return 1;
    let lobe = 0;
    for (const [c, s] of at) lobe = Math.max(lobe, s * Math.pow(Math.max(0, Math.cos(a - c)), 6));
    const fade = Math.exp(-Math.max(0, h) / reach);
    return 1 + swell * fade * (0.35 + lobe);
  };
}

/**
 * A clump of foliage round `center`, `radius` across (squashed by `squash`), the foliage cards of a crown gather in:
 * a few twigs grow into it from `node` (to carry it, and to be seen through its gaps).
 */
function clump(sk, rnd, node, center, radius, { squash = [1, 0.85, 1], twigs = 5, cover = 1.5, inner = 0.2 } = {}) {
  const c = { center, radius, squash, cover, inner };
  (sk.clumps ??= []).push(c);
  for (let i = 0; i < twigs; i++) {
    let d = anyway(rnd);
    if (d[1] < -0.2) d = [d[0], -d[1] * 0.4, d[2]];
    const target = add(center, mul([d[0] * squash[0], d[1] * squash[1], d[2] * squash[2]], radius * between(rnd, 0.45, 0.8)));
    const span = sub(target, node.p);
    if (length(span) < 0.1) continue;
    const tw = sk.grow(node, span, length(span), { step: 0.2, wander: 0.4, level: 4 });
    sk.tuft(tw);
  }
  return c;
}

// ———— the Ryukyu pine

function growPine(sk, rnd, H) {
  const lean = between(rnd, 0.08, 0.26), az = rnd() * Math.PI * 2;
  const trunk = sk.grow([0, -0.5, 0], [Math.sin(lean) * Math.cos(az), Math.cos(lean), Math.sin(lean) * Math.sin(az)], H * 0.86,
    { step: 0.3, up: (t) => 0.04 + 0.3 * t, wander: 0.32 });
  sk.flare = rootFlare(rnd, { lobes: 5, swell: 0.45, reach: 0.6 });
  const limbs = 5 + Math.floor(rnd() * 3);
  let azimuth = rnd() * Math.PI * 2;
  const mains = [];
  for (let i = 0; i < limbs; i++) {
    const t = 0.4 + (0.5 * (i + rnd() * 0.6)) / limbs;
    azimuth += GOLDEN + between(rnd, -0.3, 0.3);
    const node = sk.at(trunk, t);
    const angle = between(rnd, 0.9, 1.25) - 0.4 * (t - 0.4);
    const dir = norm(add(mul(horizontal(azimuth), Math.sin(angle)), mul(UP, Math.cos(angle))));
    const L = H * (0.36 - 0.26 * (t - 0.4)) * between(rnd, 0.85, 1.15);
    mains.push(sk.grow(node, dir, L, { step: 0.25, up: (s) => -0.15 + 0.9 * s * s, out: 0.1, wander: 0.5, level: 1 }));
  }
  mains.push(trunk);
  for (const limb of mains) {
    const L = limb.length, start = limb === trunk ? 0.88 : 0.3;
    const count = Math.max(1, Math.floor((L * (1 - start)) / 0.8));
    for (let j = 0; j < count; j++) {
      const t = start + ((1 - start) * (j + 0.3 + rnd() * 0.5)) / count;
      const node = sk.at(limb, t);
      const side = j % 2 ? 0 : Math.PI, lift = between(rnd, -0.1, 0.3);
      const dir = sk.branch(node, between(rnd, 0.8, 1.15), side + (side ? lift : -lift), 0.55);
      const len = Math.max(0.9, (1 - t) * L * 0.45 + 0.8) * between(rnd, 0.85, 1.15);
      pad(sk, rnd, sk.grow(node, dir, len, { step: 0.2, up: (s) => 0.1 + 0.5 * s, wander: 0.5, level: 2 }));
    }
    // The limb's end: a pad of its own.
    pad(sk, rnd, limb);
  }
}

/**
 * A pine's pad: the end of a branch spread into shoots, level and to each side, each forked into two or three short
 * upturned shoots; the needles in a flat cushion over them, a little higher at its middle.
 */
function pad(sk, rnd, branch) {
  const L = branch.length, from = Math.max(0.3, 1 - 1.6 / L), count = Math.max(2, Math.floor((L * (1 - from)) / 0.3));
  const shoots = [branch];
  for (let k = 0; k < count; k++) {
    const t = from + ((1 - from) * (k + rnd() * 0.5)) / count;
    const node = sk.at(branch, t);
    const dir = sk.branch(node, between(rnd, 0.6, 1.0), (k % 2 ? 0 : Math.PI) + between(rnd, -0.3, 0.3), 0.4);
    shoots.push(sk.grow(node, dir, between(rnd, 0.35, 0.7) * (1.1 - 0.3 * t), { step: 0.12, up: () => 0.8, wander: 0.6, level: 3 }));
  }
  for (const shoot of shoots) {
    const tip = shoot.nodes.at(-1);
    for (let i = 0; i < 2; i++) {
      const dir = sk.branch(tip, between(rnd, 0.25, 0.6), i * Math.PI + rnd(), 0);
      const s = sk.grow(tip, norm(lerp(dir, UP, 0.3)), between(rnd, 0.12, 0.22), { step: 0.08, up: () => 1.2, wander: 0.4, level: 4 });
      sk.tuft(s);
    }
  }
  // The cushion: round the branch's last stretch, flat.
  const a = sk.at(branch, from), b = branch.nodes.at(-1);
  const center = add(lerp(a.p, b.p, 0.6), [0, 0.18, 0]);
  const radius = Math.max(0.75, length(sub(b.p, a.p)) * 0.55 + 0.35);
  (sk.clumps ??= []).push({ center, radius, squash: [1, 0.35, 1], cover: 1.0, inner: 0, pad: true });
}

// ———— the spruce

function growSpruce(sk, rnd, H) {
  const lean = between(rnd, 0, 0.03), az = rnd() * Math.PI * 2;
  const trunk = sk.grow([0, -0.5, 0], [Math.sin(lean) * Math.cos(az), 1, Math.sin(lean) * Math.sin(az)], H + 0.5, { step: 0.22, up: () => 0.4, wander: 0.05 });
  sk.flare = rootFlare(rnd, { lobes: 5, swell: 0.45, reach: 0.45 }); sk.fronds = [];
  const wide = H * between(rnd, 0.19, 0.235); let y = between(rnd, 0.95, 1.5), turn = rnd() * 6.28;
  while (y < H * 0.985) {
    const up = y / H, reach = wide * Math.pow(1 - up, 0.82) * (up < 0.12 ? 0.8 + up * 1.7 : 1) + 0.12, n = Math.max(4, Math.round(between(rnd, 5.2, 7.2) - up * 1.6)); turn += GOLDEN;
    for (let i = 0; i < n; i++) {
      if (rnd() < 0.05) continue; const a = turn + (i / n) * Math.PI * 2 + between(rnd, -0.22, 0.22), node = sk.at(trunk, (y + 0.5 + between(rnd, -0.12, 0.12)) / (H + 0.5)), L = reach * between(rnd, 0.74, 1.14), tilt = lerpOf(-0.12, 0.95, Math.pow(up, 1.7)) + between(rnd, -0.08, 0.08);
      const limb = sk.grow(node, horizontal(a, tilt), L, { step: 0.2, up: (s) => (s < 0.55 ? -0.42 * (1 - up) : 0.85), wander: 0.35, level: 1 }), end = limb.nodes.at(-1), clump = { center: add(node.p, [0, -0.15, 0]), radius: Math.max(0.5, L * 1.05) }; sk.tuft(limb);
      // Feathered down both sides, from near the trunk to its tip.
      const count = Math.max(2, Math.round(L / 0.185)); for (let j = 0; j < count; j++) for (const side of [-1, 1]) {
        const t = clamp(0.1 + 0.88 * (j + 0.5 * (side > 0 ? 1 : 0) + rnd() * 0.3) / count), at = sk.at(limb, t), out = rotate(at.d, UP, side * between(rnd, 0.75, 1.05)), size = clamp(0.36 + 0.5 * (1 - t) * L * 0.45, 0.34, 0.92) * between(rnd, 0.88, 1.12);
        sk.fronds.push({ at: at.p, along: norm(add(out, [0, -0.16 * (1 - up) + between(rnd, -0.14, 0.1), 0])), facing: norm(add(UP, mul(anyway(rnd), 0.34))), h: size, w: size * 0.95, square: Math.floor(rnd() * 3), droop: size * between(rnd, 0.08, 0.24) * (1 - up * 0.7), clump });
        if (rnd() < 0.42 && at.p[1] > 1) sk.fronds.push({ at: at.p, along: norm(add([0, -1, 0], mul(out, between(rnd, 0.3, 0.8)))), facing: norm(add(out, mul(anyway(rnd), 0.6))), h: size * 0.72, w: size * 0.6, square: 3, droop: 0, clump });
      }
      sk.fronds.push({ at: sub(end.p, mul(end.d, 0.12)), along: end.d, facing: norm(add(UP, mul(anyway(rnd), 0.2))), h: 0.5, w: 0.46, square: Math.floor(rnd() * 3), droop: 0.03, clump });
    }
    y += between(rnd, 0.3, 0.4) * (1.12 - 0.45 * up);
  }
  const top = trunk.nodes.at(-1); sk.tuft(trunk); for (let i = 0; i < 3; i++) sk.fronds.push({ at: sub(top.p, [0, 0.42, 0]), along: UP, facing: horizontal(i * Math.PI / 3), h: 0.72, w: 0.3, square: 3, droop: 0, clump: { center: sub(top.p, [0, 0.6, 0]), radius: 0.5 } });
}
const lerpOf = (a, b, t) => a + (b - a) * t;

// ———— fukugi

function growFukugi(sk, rnd, H) {
  const lean = between(rnd, 0, 0.05), az = rnd() * Math.PI * 2;
  const trunk = sk.grow([0, -0.4, 0], [Math.sin(lean) * Math.cos(az), Math.cos(lean), Math.sin(lean) * Math.sin(az)], H * 0.96,
    { step: 0.3, up: () => 0.5, wander: 0.12 });
  sk.flare = rootFlare(rnd, { lobes: 4, swell: 0.35, reach: 0.4 });
  const R = H * between(rnd, 0.2, 0.24), t0 = 0.17;
  const pairs = Math.floor((H * (0.96 - t0)) / 0.42);
  let phase = rnd() * Math.PI;
  for (let i = 0; i < pairs; i++) {
    const t = t0 + ((0.96 - t0) * (i + rnd() * 0.4)) / pairs, rel = (t - t0) / (0.96 - t0);
    phase += Math.PI / 2 + between(rnd, -0.25, 0.25);
    const node = sk.at(trunk, t);
    for (const side of [0, Math.PI]) {
      if (rnd() < 0.1) continue;
      // Widest a third of the way up, rounded at the top, a little less at the bottom.
      const reach = R * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.95 * rel, 0, 1)), 0.6) * (1 - 0.15 * rel) * between(rnd, 0.8, 1.1);
      const angle = 1.35 - 0.6 * rel + between(rnd, -0.1, 0.1);
      const dir = norm(add(mul(horizontal(phase + side), Math.sin(angle)), mul(UP, Math.cos(angle))));
      const len = Math.max(0.45, reach / Math.max(0.5, Math.sin(angle)));
      const branch = sk.grow(node, dir, len, { step: 0.2, up: (s) => 0.25 * rel - 0.3 * (1 - rel) * s, out: 0.15, wander: 0.4, level: 1 });
      // Leaves crowd its outer part: a clump there, and one nearer the trunk on a long branch.
      const end = branch.nodes.at(-1);
      clump(sk, rnd, sk.at(branch, 0.6), add(end.p, mul(end.d, -0.15)), clamp(len * 0.42, 0.55, 1.0), { twigs: 3 });
      if (len > 1.3) clump(sk, rnd, sk.at(branch, 0.25), sk.at(branch, 0.45).p, 0.55, { twigs: 2, cover: 1.2 });
    }
  }
  const top = trunk.nodes.at(-1);
  clump(sk, rnd, top, add(top.p, [0, 0.2, 0]), between(rnd, 0.7, 0.9), { twigs: 4 });
}

// ———— the Okinawan cherry

function growCherry(sk, rnd, H) {
  const lean = between(rnd, 0.03, 0.15), az = rnd() * Math.PI * 2;
  const bole = between(rnd, 1.3, 1.9);
  const trunk = sk.grow([0, -0.3, 0], [Math.sin(lean) * Math.cos(az), Math.cos(lean), Math.sin(lean) * Math.sin(az)], bole + 0.3,
    { step: 0.2, up: () => 0.2, wander: 0.35 });
  sk.flare = rootFlare(rnd, { lobes: 4, swell: 0.3, reach: 0.35 });
  const n = 3 + Math.floor(rnd() * 3);
  let azimuth = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    azimuth += (Math.PI * 2) / n + between(rnd, -0.35, 0.35);
    const node = sk.at(trunk, between(rnd, 0.75, 1));
    const angle = between(rnd, 0.3, 0.65);
    const dir = norm(add(mul(horizontal(azimuth), Math.sin(angle)), mul(UP, Math.cos(angle))));
    const L = (H - bole) * between(rnd, 0.85, 1.05);
    const limb = sk.grow(node, dir, L, { step: 0.22, up: (s) => 0.1 - 0.3 * s, out: 0.2, wander: 0.45, level: 1 });
    const count = Math.floor((L * 0.75) / 0.5);
    let az2 = rnd() * 6.3;
    for (let j = 0; j < count; j++) {
      const t = 0.3 + (0.7 * (j + rnd() * 0.5)) / count;
      az2 += GOLDEN * 1.3;
      const at = sk.at(limb, t);
      const len = ((1 - t) * L * 0.5 + 0.6) * between(rnd, 0.8, 1.2);
      const sec = sk.grow(at, sk.branch(at, between(rnd, 0.5, 0.9), az2, 0.1), len, { step: 0.16, up: () => 0.05, out: 0.2, wander: 0.7, level: 2 });
      const end = sec.nodes.at(-1);
      clump(sk, rnd, sk.at(sec, 0.6), add(end.p, [0, 0.1, 0]), clamp(len * 0.45, 0.5, 0.85), { twigs: 4, cover: 1.2, inner: 0.25 });
    }
    const end = limb.nodes.at(-1);
    clump(sk, rnd, sk.at(limb, 0.85), add(end.p, [0, 0.1, 0]), 0.8, { twigs: 4, cover: 1.2, inner: 0.25 });
  }
}

// ———— the banyan

function growBanyan(sk, rnd, H) {
  const R = H * between(rnd, 0.75, 0.9);
  const crotch = between(rnd, 2.4, 3.2);
  const trunk = sk.grow([0, -0.5, 0], [between(rnd, -0.08, 0.08), 1, between(rnd, -0.08, 0.08)], H * 0.55, { step: 0.25, up: () => 0.4, wander: 0.25 });
  sk.flare = rootFlare(rnd, { lobes: 7, swell: 0.9, reach: 1.0 });
  // The trunk's other stems, grown into it: rising from round its foot, leaning in to it.
  const stems = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * Math.PI * 2 + between(rnd, -0.3, 0.3), rb = between(rnd, 0.35, 0.6);
    const foot = [Math.cos(a) * rb, -0.4, Math.sin(a) * rb];
    const top = [Math.cos(a + 0.8) * 0.15, crotch * between(rnd, 0.7, 1.1), Math.sin(a + 0.8) * 0.15];
    const stem = sk.grow(foot, sub(top, foot), length(sub(top, foot)), { step: 0.25, wander: 0.35, extra: true });
    const r = between(rnd, 0.14, 0.24);
    for (const node of stem.nodes) node.r = r * (1.15 - 0.45 * node.t);
    stem.flare = true;
  }
  const limbs = 5 + Math.floor(rnd() * 3);
  let azimuth = rnd() * Math.PI * 2;
  const mains = [];
  for (let i = 0; i < limbs; i++) {
    azimuth += (Math.PI * 2) / limbs + between(rnd, -0.3, 0.3);
    const t = between(rnd, (crotch / (H * 0.55)) * 0.8, 1);
    const node = sk.at(trunk, t);
    const angle = between(rnd, 0.95, 1.3);
    const dir = norm(add(mul(horizontal(azimuth), Math.sin(angle)), mul(UP, Math.cos(angle))));
    mains.push(sk.grow(node, dir, R * between(rnd, 0.75, 0.95), { step: 0.3, up: (s) => 0.2 - 0.3 * s, out: 0.12, wander: 0.4, level: 1 }));
  }
  // Limbs up from the top, to fill the dome.
  const top = trunk.nodes.at(-1);
  for (let i = 0; i < 3; i++) {
    mains.push(sk.grow(top, sk.branch(top, between(rnd, 0.3, 0.7), (i / 3) * Math.PI * 2 + rnd(), 0), H * 0.38, { step: 0.3, up: () => 0.1, out: 0.2, wander: 0.4, level: 1 }));
  }
  for (const limb of mains) {
    const L = limb.length, count = Math.floor((L * 0.8) / 0.85);
    for (let j = 0; j < count; j++) {
      const t = 0.2 + (0.8 * (j + rnd() * 0.5)) / count;
      const node = sk.at(limb, t);
      // Up and out to one side or the other, to make the dome.
      const side = j % 2 ? -between(rnd, 0.4, 1.0) : Math.PI + between(rnd, 0.4, 1.0);
      const len = ((1 - t) * L * 0.35 + 1.4) * between(rnd, 0.8, 1.2);
      const sec = sk.grow(node, sk.branch(node, between(rnd, 0.6, 1.0), side, 0), len, { step: 0.22, up: () => 0.2, out: 0.25, wander: 0.5, level: 2 });
      const end = sec.nodes.at(-1);
      clump(sk, rnd, sk.at(sec, 0.55), add(end.p, [0, 0.15, 0]), clamp(len * 0.45, 0.8, 1.35), { twigs: 4 });
    }
    const end = limb.nodes.at(-1);
    clump(sk, rnd, sk.at(limb, 0.85), add(end.p, [0, 0.2, 0]), 1.3, { twigs: 4 });
    // Aerial roots hanging from the limb: bundles of thin ones; now and then one reaches the ground and thickens.
    for (const node of limb.nodes) {
      if (node.p[1] < 1.6 || rnd() > 0.22) continue;
      const near = Math.hypot(node.p[0], node.p[2]);
      const pillar = near < R * 0.55 && rnd() < 0.2;
      const bundle = pillar ? 1 : 1 + Math.floor(rnd() * 4);
      for (let b = 0; b < bundle; b++) {
        const off = [between(rnd, -0.08, 0.08), 0, between(rnd, -0.08, 0.08)];
        const len = pillar ? node.p[1] + 0.35 : node.p[1] * between(rnd, 0.12, 0.55);
        const root = sk.grow(add(node.p, off), DOWN, len, { step: pillar ? 0.35 : 0.5, wander: pillar ? 0.04 : 0.08, extra: true });
        const r = pillar ? between(rnd, 0.05, 0.11) : between(rnd, 0.005, 0.012);
        for (const n of root.nodes) n.r = r * (pillar ? 1 + 0.5 * n.t * n.t : 1 - 0.5 * n.t);
        root.thin = !pillar;
      }
    }
  }
  // Roots snaking out over the ground from the trunk's foot.
  const roots = 6 + Math.floor(rnd() * 4);
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * Math.PI * 2 + between(rnd, -0.3, 0.3);
    const len = between(rnd, 2.2, 4.5), r = between(rnd, 0.09, 0.17);
    const root = sk.grow([Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4], [Math.cos(a), 0, Math.sin(a)], len, { step: 0.25, wander: 0.7, extra: true });
    for (const n of root.nodes) {
      n.r = r * (1 - 0.8 * n.t) + 0.012;
      n.p = [n.p[0], n.r * 0.35 - 0.25 * n.t * n.t, n.p[2]];
    }
  }
}

// ———— itajii

function growItajii(sk, rnd, H) {
  const lean = between(rnd, 0.02, 0.1), az = rnd() * Math.PI * 2;
  const trunk = sk.grow([0, -0.5, 0], [Math.sin(lean) * Math.cos(az), Math.cos(lean), Math.sin(lean) * Math.sin(az)], H * between(rnd, 0.38, 0.46),
    { step: 0.3, up: () => 0.3, wander: 0.2 });
  sk.flare = rootFlare(rnd, { lobes: 6, swell: 0.7, reach: 0.8 });
  const forks = 2 + Math.floor(rnd() * 2);
  let azimuth = rnd() * Math.PI * 2;
  const limbs = [];
  for (let i = 0; i < forks; i++) {
    azimuth += (Math.PI * 2) / forks + between(rnd, -0.4, 0.4);
    const angle = between(rnd, 0.4, 0.75);
    const dir = norm(add(mul(horizontal(azimuth), Math.sin(angle)), mul(UP, Math.cos(angle))));
    limbs.push(sk.grow(sk.at(trunk, between(rnd, 0.88, 1)), dir, H * between(rnd, 0.48, 0.58), { step: 0.3, up: () => 0.12, out: 0.15, wander: 0.35, level: 1 }));
  }
  // A lower limb or two, reaching out.
  for (let i = 0; i < 2; i++) {
    if (rnd() < 0.4) continue;
    const node = sk.at(trunk, between(rnd, 0.6, 0.8)), angle = between(rnd, 0.8, 1.05);
    const dir = norm(add(mul(horizontal(rnd() * 6.3), Math.sin(angle)), mul(UP, Math.cos(angle))));
    limbs.push(sk.grow(node, dir, H * between(rnd, 0.28, 0.36), { step: 0.3, up: () => 0.25, out: 0.15, wander: 0.4, level: 1 }));
  }
  for (const limb of limbs) {
    const L = limb.length, count = Math.floor((L * 0.8) / 0.7);
    let az2 = rnd() * 6.3;
    for (let j = 0; j < count; j++) {
      const t = 0.2 + (0.8 * (j + rnd() * 0.5)) / count;
      az2 += GOLDEN * 1.2;
      const node = sk.at(limb, t);
      const len = ((1 - t) * L * 0.4 + 1.3) * between(rnd, 0.8, 1.2);
      const sec = sk.grow(node, sk.branch(node, between(rnd, 0.55, 0.9), az2, 0.15), len, { step: 0.25, up: () => 0.25, out: 0.25, wander: 0.45, level: 2 });
      const end = sec.nodes.at(-1);
      clump(sk, rnd, sk.at(sec, 0.6), add(end.p, mul(end.d, 0.3)), between(rnd, 1.1, 1.6), { twigs: 5 });
      if (len > 2.6) clump(sk, rnd, sk.at(sec, 0.35), sk.at(sec, 0.55).p, between(rnd, 0.8, 1.1), { twigs: 3 });
    }
    const end = limb.nodes.at(-1);
    clump(sk, rnd, sk.at(limb, 0.85), add(end.p, mul(end.d, 0.4)), between(rnd, 1.4, 1.9), { twigs: 5 });
  }
}

// ———————————————————————————————————————————————— foliage

/**
 * The cards of a crown: over each clump's surface as many as cover it `cover` times, lying in it, facing out of it,
 * their sprays pointing up it (turned up to `swing` either way); fewer underneath; some inside it (`inner`), any way
 * round. A pad's top takes the pine's whorl, face up.
 */
function clumpFoliage(sk, fol, rnd, K) {
  const size = K.card;
  for (const f of sk.fronds ?? []) if (f.at[1] + f.along[1] * f.h - f.droop > 0.45) fol.card(f.at, f.along, f.facing, f.h, f.w, f.square, { droop: f.droop, clump: f.clump, segments: f.h > 0.62 ? 2 : 1 });
  for (const c of sk.clumps ?? []) {
    const [sx, sy, sz] = c.squash, r = c.radius;
    // The surface of the squashed ball, near enough.
    const area = 4 * Math.PI * r * r * Math.pow((Math.pow(sx * sy, 1.6) + Math.pow(sx * sz, 1.6) + Math.pow(sy * sz, 1.6)) / 3, 1 / 1.6);
    const n = Math.max(3, Math.round((area / (size * size)) * c.cover));
    const turn = rnd() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, ring = Math.sqrt(1 - y * y), a = turn + i * GOLDEN + between(rnd, -0.3, 0.3);
      const dir = [Math.cos(a) * ring, y, Math.sin(a) * ring];
      if (dir[1] < -0.35 && rnd() < 0.55) continue;
      const depth = between(rnd, 0.72, 1.0);
      const p = add(c.center, mul([dir[0] * sx, dir[1] * sy, dir[2] * sz], r * depth));
      const normal = norm([dir[0] / sx, dir[1] / sy, dir[2] / sz]);
      const h = size * between(rnd, 0.85, 1.15);
      if (c.pad) {
        if (normal[1] > 0.55) {
          // The top of a pine's pad: the whorl, lying flat.
          const along = horizontal(rnd() * Math.PI * 2);
          fol.card(add(p, mul(along, -h / 2)), along, norm(add(UP, mul(anyway(rnd), 0.2))), h, h, 3, { segments: 1, clump: c });
        }
        continue;
      }
      const rosette = rnd() < K.rosette;
      // Up the clump's surface, turned some way either side.
      let up = sub(UP, mul(normal, dot(UP, normal)));
      if (length(up) < 0.2) up = perp(normal);
      const along = norm(rotate(norm(up), normal, between(rnd, -K.swing, K.swing) * (rosette ? 2.2 : 1)));
      const facing = norm(add(mul(normal, 0.7), anyway(rnd)));
      const at = add(p, mul(along, -h * (rosette ? 0.5 : 0.42)));
      const square = rosette ? 3 : Math.floor(rnd() * 3);
      fol.card(at, along, facing, h, h, square, { bend: h * between(rnd, 0.02, 0.08), clump: c });
      // A spray is crossed with another a quarter turn round it, so it never shows as a streak edge on.
      if (!rosette && rnd() < K.cross) {
        const across = rotate(facing, along, Math.PI / 2 + between(rnd, -0.3, 0.3)), k = between(rnd, 0.75, 0.9);
        fol.card(add(p, mul(along, -h * k * 0.42)), along, across, h * k, h * k, (square + 1 + Math.floor(rnd() * 2)) % 3, { bend: h * k * 0.05, clump: c });
      }
    }
    if (c.pad) {
      // A pine's pad: brushes of needles all through it, each two cards crossed, reaching up and out, thicker on top.
      const brushes = Math.round(Math.PI * r * r * sx * sz * 11);
      for (let i = 0; i < brushes; i++) {
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()), up = Math.pow(rnd(), 0.6) * 2 - 0.6;
        const p = add(c.center, [Math.cos(a) * rr * r * sx, clamp(up, -1, 1) * r * sy * (1 - 0.5 * rr * rr), Math.sin(a) * rr * r * sz]);
        const out = horizontal(a);
        const along = norm(add(add(UP, mul(out, 0.35 + 0.6 * rr)), mul(anyway(rnd), 0.35)));
        const h = K.brush * between(rnd, 0.8, 1.2), turn = rnd() * Math.PI;
        for (let j = 0; j < 2; j++) {
          fol.card(add(p, mul(along, -h * 0.35)), along, rotate(perp(along), along, turn + j * Math.PI / 2), h, h, Math.floor(rnd() * 3), { segments: 1, clump: c });
        }
      }
    }
    // Inside: a few any way round, darker by being inside.
    const m = Math.round(n * c.inner);
    for (let i = 0; i < m; i++) {
      const p = add(c.center, mul(anyway(rnd), r * between(rnd, 0.2, 0.6)).map((v, k) => v * c.squash[k]));
      const along = norm(add(UP, mul(anyway(rnd), 0.9)));
      const h = size * between(rnd, 0.8, 1.0);
      fol.card(add(p, mul(along, -h * 0.45)), along, anyway(rnd), h, h, Math.floor(rnd() * 3), { clump: c, bend: h * 0.1 });
    }
  }
}

// ———————————————————————————————————————————————— growing

/**
 * Grows a tree of `kind` from `seed`: `{ kind, height, radius, parts: { bark, leaves } }`, each part plain arrays
 * (position, normal, uv, color, index), meters, its foot at the origin.
 */
export function growTree(kind, { seed = 1 } = {}) {
  if (typeof kind !== 'string' || !Object.hasOwn(KINDS, kind)) throw new Error(`grove: no tree "${kind}"`);
  const K = KINDS[kind];
  const sk = new Skeleton(seed * 7331 + kind.length * 17);
  const rnd = random(seed * 92821 + 5);
  const H = between(rnd, K.height[0], K.height[1]);
  K.skeleton(sk, rnd, H);
  thicken(sk, K.thick);
  // Each extra stem flares at its foot too.
  const flare = sk.flare;
  // The crown: the box round the tufts.
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const { node } of sk.tufts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], node.p[i]); hi[i] = Math.max(hi[i], node.p[i]); }
  for (const c of sk.clumps ?? []) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c.center[i] - c.radius * c.squash[i]); hi[i] = Math.max(hi[i], c.center[i] + c.radius * c.squash[i]); }
  for (const f of sk.fronds ?? []) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], f.at[i] - 0.2); hi[i] = Math.max(hi[i], f.at[i] + 0.2); }
  const crown = { center: mul(add(lo, hi), 0.5), radii: sub(hi, lo).map((x) => Math.max(0.5, x / 2)) };
  const shade = (node) => {
    // Darker low down, inside the crown, and on the thin wood in it.
    const q = sub(node.p, crown.center), e = Math.hypot(q[0] / crown.radii[0], q[1] / crown.radii[1], q[2] / crown.radii[2]);
    const inside = 1 - 0.4 * (1 - smooth(0.3, 1.1, e)) * smooth(0, crown.radii[1] * 0.5, node.p[1] - lo[1] + 0.5);
    const ground = 0.7 + 0.3 * smooth(-0.3, 1.5, node.p[1]);
    return clamp(inside * ground, 0.35, 1);
  };
  const barkParts = bark(sk, {
    tile: K.tile,
    flare: (node, a, limb) => (limb === sk.limbs[0] || limb.flare) && flare ? flare(node, a) : 1,
    shade,
  });
  const fol = new Foliage(FOLIAGE_GRID);
  clumpFoliage(sk, fol, rnd, K);
  const leaves = fol.build({ crown, seed });
  let height = 0, radius = 0;
  for (const part of [barkParts, leaves]) {
    const p = part.position;
    for (let i = 0; i < p.length; i += 3) { height = Math.max(height, p[i + 1]); radius = Math.max(radius, Math.hypot(p[i], p[i + 2])); }
  }
  return { kind, height, radius, parts: { bark: barkParts, leaves } };
}

// ———————————————————————————————————————————————— for the renderer

/** The arrays of a part as a BufferGeometry. */
function geometryOf(GFX, part) {
  const g = new GFX.BufferGeometry();
  g.setAttribute('position', new GFX.Float32BufferAttribute(part.position, 3));
  g.setAttribute('normal', new GFX.Float32BufferAttribute(part.normal, 3));
  g.setAttribute('uv', new GFX.Float32BufferAttribute(part.uv, 2));
  g.setAttribute('color', new GFX.Float32BufferAttribute(part.color, 3));
  g.setIndex(part.index);
  g.computeBoundingSphere();
  return g;
}

/** A tree of `kind` grown from `seed` as geometry: `{ bark, leaves, height, radius }`. */
export function treeGeometry(GFX, kind, seed = 1) {
  const t = growTree(kind, { seed });
  return { bark: geometryOf(GFX, t.parts.bark), leaves: geometryOf(GFX, t.parts.leaves), height: t.height, radius: t.radius };
}

/** The pixels of a kind's textures: its foliage atlas and its bark (color and height). */
export function paintTreeTextures(kind, { foliage = 1024, bark: barkSize = 512 } = {}) {
  return { foliage: paintFoliage(kind, { size: foliage }), bark: paintBark(kind, { size: barkSize }) };
}

const materials = new WeakMap();
const painted = new Map();

/**
 * Paints the textures of `kinds` (all of them by default) away from the page's thread, a worker for each, so a game
 * can have them ready before it shows its first tree without stopping to paint them; where there are no workers
 * (node), they are painted there and then. Resolves once they are all painted: `treeMaterials` then takes them
 * without painting anything. Asking again for a kind already asked for waits on the same painting.
 */
export function prepareTrees(kinds = TREE_KINDS, sizes = {}) {
  return Promise.all(kinds.map((kind) => {
    if (!painted.has(kind)) painted.set(kind, paintAway(kind, sizes).then((px) => { painted.set(kind, px); return px; }));
    return painted.get(kind);
  }));
}

function paintAway(kind, { foliage = 1024, bark = 512 } = {}) {
  if (typeof Worker === 'undefined') return Promise.resolve(paintTreeTextures(kind, { foliage, bark }));
  return new Promise((resolve) => {
    let worker;
    const here = () => { worker?.terminate(); resolve(paintTreeTextures(kind, { foliage, bark })); };
    try {
      worker = new Worker(new URL('./grove/worker.js', import.meta.url), { type: 'module' });
    } catch {
      here();
      return;
    }
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) here();
      else resolve(data.pixels);
    };
    worker.onerror = (e) => { e.preventDefault?.(); here(); };
    worker.postMessage({ id: 0, kind, foliage, bark });
  });
}

/** How each kind's surfaces take the light. Leaves stay fairly rough: a flat card seen glancing would mirror the sky. */
const FINISH = {
  pine: { leaf: 0.82, bark: 0.95, bump: 0.06 },
  fukugi: { leaf: 0.72, bark: 0.9, bump: 0.035 },
  cherry: { leaf: 0.75, bark: 0.6, bump: 0.025 },
  banyan: { leaf: 0.75, bark: 0.85, bump: 0.03 },
  itajii: { leaf: 0.78, bark: 0.92, bump: 0.05 },
  spruce: { leaf: 0.85, bark: 0.94, bump: 0.04 },
  'spruce-snow': { leaf: 0.8, bark: 0.92, bump: 0.04 },
};

/**
 * The materials of a kind, `{ bark, leaves }`, made once for each GFX: with the textures `prepareTrees` painted, or
 * `pixels` (paintTreeTextures's), or else painted there and then (a second or so).
 */
export function treeMaterials(GFX, kind, { pixels = null } = {}) {
  let byKind = materials.get(GFX);
  if (!byKind) materials.set(GFX, (byKind = new Map()));
  if (byKind.has(kind)) return byKind.get(kind);
  const ready = painted.get(kind);
  const px = pixels ?? (ready && !(ready instanceof Promise) ? ready : paintTreeTextures(kind));
  const texture = (data, size, { color = true, repeat = false, mipmaps = null } = {}) => {
    const t = new GFX.DataTexture(data, size, size);
    t.generateMipmaps = true;
    if (mipmaps) t.mipmaps = mipmaps;
    t.minFilter = GFX.LinearMipmapLinearFilter;
    t.anisotropy = 8;
    if (color) t.colorSpace = GFX.SRGBColorSpace;
    if (repeat) { t.wrapS = GFX.RepeatWrapping; t.wrapT = GFX.RepeatWrapping; }
    t.needsUpdate = true;
    return t;
  };
  const f = FINISH[kind];
  const bark = new GFX.MeshStandardMaterial({
    name: `grove ${kind} bark`,
    map: texture(px.bark.color, px.bark.size, { repeat: true }),
    bumpMap: texture(px.bark.height, px.bark.size, { color: false, repeat: true }),
    bumpScale: f.bump,
    vertexColors: true,
    roughness: f.bark,
  });
  const leaves = new GFX.MeshStandardMaterial({
    name: `grove ${kind} leaves`,
    // Its finer levels keep the leaves' cover, so a far tree stays as full as a near one.
    map: texture(px.foliage.data, px.foliage.size, { mipmaps: px.foliage.mipmaps }),
    alphaTest: LEAF_CUTOFF,
    vertexColors: true,
    roughness: f.leaf,
  });
  const out = { bark, leaves };
  byKind.set(kind, out);
  return out;
}
