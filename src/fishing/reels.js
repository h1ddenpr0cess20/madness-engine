/**
 * The reels, in millimeters: each hangs from its foot at the origin, the rod's axis along y (its tip +y), the reel out along −z,
 * its handle out on +x. A maker adds solids by joint and material to `add(joint, material, solid)` and returns where its joints
 * turn and where its line comes off.
 */
import { Solid, placed, circle } from '../instruments/shape.js';

const solid = (build) => { const s = new Solid(); build(s); return s; };
const X = [1, 0, 0], Y = [0, 1, 0];
const ball = (r, squash = 1, n = 9) => [Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + (i / (n - 1)) * Math.PI; return [Math.max(0.01, r * Math.cos(a)), r * squash * Math.sin(a)]; })];
/** A disc or drum with rounded shoulders, `r` round, from a to b. */
const drum = (r, a, b, e = 1.5) => [[[0.01, a], [r - e, a]], [[r - e, a], [r - e * 0.3, a + e * 0.3], [r, a + e]], [[r, a + e], [r, b - e]], [[r, b - e], [r - e * 0.3, b - e * 0.3], [r - e, b]], [[r - e, b], [0.01, b]]];
const oval = (w, h, n = 28, k = 0.8) => circle(1, n).map(([x, y]) => [Math.sign(x) * Math.abs(x) ** k * w, Math.sign(y) * Math.abs(y) ** k * h]);

function foot(add, long = 62) {
  add('body', 'metal', solid((s) => s.plate(oval(7, long / 2, 24, 0.7), [[[0, -13.5], [0, -12]], [[0, -12], [1.5, -10.5]]], { bottom: true })));
}

export const REELS = {
  /** An open-faced spinning reel: a rotor that winds line on to a fixed spool. */
  spinning(add) {
    const z = -74;
    foot(add);
    add('body', 'reel', solid((s) => {
      s.bar([[0, 0, -12], [0, -2, -26], [0, -6, -44], [0, -8, -58]], (t) => 6.5 - 1.6 * Math.sin(Math.PI * t), { around: 14 });
      s.lathe([[[0.01, -13], [15, -13]], [[15, -13], [20, -10], [22, -4], [22, 4], [20, 10], [15, 13]], [[15, 13], [0.01, 13]]], { to: placed([0, -14, z], X), around: 30 });
      s.lathe([[[17, -4], [19, 0], [20, 7], [20, 11]], [[20, 11], [0.01, 11]]], { to: placed([0, -5, z], Y), around: 30 });
    }));
    add('body', 'reel accent', solid((s) => {
      s.lathe(drum(13, 12.6, 14.4, 0.8), { to: placed([0, -14, z], X), around: 24 });
      s.lathe(drum(13, -14.4, -12.6, 0.8), { to: placed([0, -14, z], X), around: 24 });
      s.bar([[0, -30, z + 6], [0, -36, z + 4]], 4.5);
    }));
    // The rotor: a cup, two arms and the bail between them.
    add('rotor', 'reel', solid((s) => {
      s.lathe([[[19, 0], [24.5, 1.5]], [[24.5, 1.5], [25.5, 6], [25.5, 18]], [[25.5, 18], [23.5, 18]], [[23.5, 18], [23.5, 6]]], { to: placed([0, 0, 0], Y), around: 32 });
      for (const k of [1, -1]) s.bar([[k * 25, 8, 0], [k * 31, 16, 0], [k * 32, 34, 0], [k * 31, 46, 0]], (t) => 4.4 - 1.1 * t, { around: 12 });
    }));
    add('rotor', 'metal', solid((s) => {
      const bow = Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * Math.PI; return [32 * Math.cos(a), 46 + 9 * Math.sin(a), -33 * Math.sin(a)]; });
      s.bar(bow, 1.15, { around: 8 });
      s.lathe([[[2.4, -4], [3.6, -3], [2.6, 0], [3.6, 3], [2.4, 4]]], { to: placed([30, 47, -4], [0.3, 0.2, 1]), around: 14 });
    }));
    add('spool', 'reel accent', solid((s) => {
      s.lathe([[[0.01, 58], [19, 58]], [[19, 58], [22, 57], [22.6, 55], [21, 53], [18, 52]], [[18, 34], [22, 33]], [[22, 33], [22.4, 31], [22, 20]]], { to: placed([0, 0, 0], Y), around: 36 });
    }));
    add('spool', 'line', solid((s) => s.lathe([[[18, 52.4], [19.6, 50], [20, 43], [19.6, 36], [18, 33.6]]], { to: placed([0, 0, 0], Y), around: 32 })));
    add('spool', 'reel', solid((s) => s.lathe([[[12, 58], [11, 65], [9, 67]], [[9, 67], [0.01, 67.5]]], { to: placed([0, 0, 0], Y), around: 28, ripple: (a, h) => (h < 66 ? 1 + 0.05 * Math.cos(a * 9) : 1) })));
    add('handle', 'metal', solid((s) => {
      s.bar([[12, 0, 0], [27, 0, 0]], 3.6);
      s.bar([[26, 0, 2], [30, 0, -12], [34, 0, -34], [35, 0, -56]], (t) => 3.6 - 0.8 * t, { around: 10 });
      s.bar([[33, 0, -55], [44, 0, -55]], 1.8, { around: 8 });
    }));
    add('handle', 'knob', solid((s) => s.lathe([[[0.01, 0], [5, 0.6], [7, 4], [7.6, 9], [9.5, 15], [9.5, 20], [6.5, 24], [0.01, 25]]], { to: placed([38, 0, -55], X), around: 20 })));
    return { joints: { rotor: { at: [0, 0, z], axis: 'y', ratio: 5.2 }, spool: { at: [0, 0, z], axis: 'y', ratio: 0, ride: 5 }, handle: { at: [0, -14, z], axis: 'x' } }, line: [21, 46, z + 21], knob: [0, -69] };
  },
  /** A low-profile baitcaster. */
  baitcast(add) {
    foot(add, 58);
    const side = [[-31, -13], [-20, -11], [14, -11], [28, -14], [34, -22], [31, -33], [18, -42], [-6, -46], [-24, -41], [-34, -28]];
    const outline = [];
    side.forEach((p, i) => { const q = side[(i + 1) % side.length]; for (let k = 0; k < 4; k++) outline.push([p[0] + (q[0] - p[0]) * (k / 4), p[1] + (q[1] - p[1]) * (k / 4)]); });
    // (Rounded: each point eased toward its neighbors'.)
    let o = outline;
    for (let r = 0; r < 4; r++) o = o.map((p, i) => { const a = o[(i + o.length - 1) % o.length], b = o[(i + 1) % o.length]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
    const flank = (x, k) => ([a, b, h]) => [x + k * h, a, b];
    add('body', 'reel', solid((s) => {
      for (const k of [1, -1]) s.plate(o, [[[1, 0], [0, 1]], [[0, 1], [0, 7]], [[0, 7], [1.2, 10], [4, 12.4], [9, 13.6]]], { to: flank(k * 20, k), bottom: true });
      s.bar([[-21, 27, -22], [21, 27, -22]], 5.5, { around: 14 });
      s.bar([[-21, -26, -30], [21, -26, -30]], 6.5, { around: 14 });
      s.bar([[-21, -10, -15], [21, -10, -15]], 3.5);
    }));
    add('body', 'reel accent', solid((s) => {
      s.lathe(drum(12, 13.4, 15, 0.8), { to: placed([-20, -2, -27], [-1, 0, 0]), around: 26 });
      s.lathe([[[7, 24], [7, 28], [3, 28.6], [0.01, 28.6]]], { to: placed([10, 14, -28], X), around: 20 });
      s.bar([[-19, 32.5, -27], [19, 32.5, -27]], 1.6);
    }));
    add('body', 'metal', solid((s) => s.lathe([[[3, -4], [4.4, -3], [4.4, 3], [3, 4]], [[3, 4], [1.6, 3], [1.6, -3], [3, -4]]], { to: placed([0, 33, -28], [0, 1, 0]), around: 16 })));
    add('spool', 'metal', solid((s) => { for (const k of [-1, 1]) s.lathe(drum(16.5, 17.4, 19.2, 0.7), { to: placed([0, 0, 0], [k, 0, 0]), around: 30 }); }));
    add('spool', 'line', solid((s) => s.lathe([[[12.5, -17.4], [14.4, -13], [14.8, 0], [14.4, 13], [12.5, 17.4]]], { to: placed([0, 0, 0], X), around: 30 })));
    add('handle', 'reel accent', solid((s) => s.lathe([[[0.01, 4], [13, 4]], [[13, 4], [13, 6.4]], [[13, 6.4], [0.01, 7]]], { to: placed([0, 0, 0], X), around: 60, ripple: (a, h) => (h > 3.9 && h < 6.6 ? 1 + 0.17 * Math.cos(a * 5) : 1) })));
    add('handle', 'metal', solid((s) => {
      s.bar([[-6, 0, 0], [13, 0, 0]], 3.4);
      s.bar([[12, 0, -47], [10.5, 0, -24], [10.5, 0, 0], [10.5, 0, 24], [12, 0, 47]], 3.1, { around: 10 });
      for (const k of [1, -1]) s.bar([[11, 0, k * 46], [20, 0, k * 46]], 1.7, { around: 8 });
    }));
    add('handle', 'knob', solid((s) => { for (const k of [1, -1]) s.plate(oval(11, 6.2, 22, 0.8), [[[1.5, 0], [0.4, 1.4]], [[0.4, 1.4], [1.6, 9], [0.4, 16.6]], [[0.4, 16.6], [2, 18]]], { to: ([a, b, h]) => [14 + h, b, k * 46 + a], bottom: true }); }));
    return { joints: { spool: { at: [0, 0, -27], axis: 'x', ratio: 6.3 }, handle: { at: [33, -6, -26], axis: 'x' } }, line: [0, 36, -28], knob: [0, -52], double: true };
  },
  /** A push-button reel, the first most people had. */
  spincast(add) {
    foot(add, 54);
    const z = -40;
    add('body', 'reel', solid((s) => {
      s.bar([[0, 0, -12], [0, 0, -26]], 7);
      s.lathe([[[0.01, -30], [20, -30]], [[20, -30], [24, -26], [25, -18], [25, 4]]], { to: placed([0, 0, z], Y), around: 34 });
    }));
    add('body', 'reel accent', solid((s) => {
      s.lathe([[[25.8, 4], [25.8, 9]], [[25.8, 9], [24.5, 18], [19, 30], [10, 39], [5, 41]], [[5, 41], [2.4, 40]]], { to: placed([0, 0, z], Y), around: 34 });
      s.lathe([[[12, -30], [12, -37], [10, -39], [0.01, -40]]], { to: placed([0, 0, z + 6], Y), around: 22 });
    }));
    add('body', 'metal', solid((s) => s.lathe([[[2.2, 39.5], [4, 40.5], [4, 42.5], [2.2, 43]]], { to: placed([0, 0, z], Y), around: 14 })));
    add('handle', 'metal', solid((s) => { s.bar([[22, 0, 0], [35, 0, 0]], 3.4); s.bar([[34, 0, 4], [36, 0, -20], [37, 0, -44]], 3, { around: 10 }); s.bar([[36, 0, -43], [47, 0, -43]], 1.7, { around: 8 }); }));
    add('handle', 'knob', solid((s) => s.lathe(ball(9, 0.95), { to: placed([48, 0, -43], X), around: 20 })));
    return { joints: { handle: { at: [0, -10, z], axis: 'x' } }, line: [0, 43, z], knob: [0, -55] };
  },
  /** A ported fly reel. */
  fly(add) {
    foot(add, 64);
    const z = -58, ring = (R, r, a, b) => [[[R, a], [R, b]], [[R, b], [r, b]], [[r, b], [r, a]], [[r, a], [R, a]]];
    add('body', 'reel', solid((s) => {
      s.bar([[0, 0, -12], [0, 0, -18]], 7);
      s.lathe(ring(43, 40.5, -13, -10), { to: placed([0, 0, z], X), around: 48 });
      s.lathe(drum(14, -15, -10), { to: placed([0, 0, z], X), around: 24 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * Math.PI, c = Math.cos(a), d = Math.sin(a); s.bar([[-11.5, 12 * c, z + 12 * d], [-11.5, 41 * c, z + 41 * d]], 2.4, { around: 8 }); }
      for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + ((i - 1) * 2 * Math.PI) / 3, c = Math.cos(a), d = Math.sin(a); s.bar([[-12, 42 * c, z + 42 * d], [13, 42 * c, z + 42 * d]], 2.2, { around: 8 }); }
      s.lathe(ring(43, 41, 11, 13), { to: placed([0, 0, z], X), around: 48 });
    }));
    add('body', 'reel accent', solid((s) => s.lathe([[[11, -15], [11, -21], [9, -22], [0.01, -22]]], { to: placed([0, 0, z], X), around: 30, ripple: (a, h) => (h < -15.5 ? 1 + 0.05 * Math.cos(a * 10) : 1) })));
    add('handle', 'reel accent', solid((s) => {
      s.lathe(ring(39.5, 34, 11, 13.4), { to: placed([0, 0, 0], X), around: 48 });
      s.lathe(ring(39.5, 34, -9, -7), { to: placed([0, 0, 0], X), around: 48 });
      s.lathe(drum(10, 9, 15), { to: placed([0, 0, 0], X), around: 24 });
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * Math.PI, c = Math.cos(a), d = Math.sin(a); s.bar([[12, 8 * c, 8 * d], [12, 36 * c, 36 * d]], 2.6, { around: 8 }); }
    }));
    add('handle', 'line', solid((s) => s.lathe([[[30, -7], [33.5, -4], [34, 2], [33.5, 8], [30, 11]], [[30, 11], [18, 11]], [[18, 11], [18, -7]], [[18, -7], [30, -7]]], { to: placed([0, 0, 0], X), around: 40 })));
    add('handle', 'knob', solid((s) => s.lathe([[[3.4, 12], [4.4, 16], [4, 22], [5.4, 27], [4, 30], [0.01, 30.5]]], { to: placed([0, 0, -31], X), around: 16 })));
    return { joints: { handle: { at: [0, 0, z], axis: 'x' } }, line: [0, 34, z + 6], knob: [0, -31] };
  },
};
