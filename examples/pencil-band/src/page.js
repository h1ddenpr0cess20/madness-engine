/**
 * The page: puts a plan's views on a 2D canvas, by whichever trick it asks for. `draw(g, view)` draws one view on `g`, with nothing behind it
 * (from a WebGL canvas, that is g.drawImage of it: make its context with alpha, and draw and copy in the same task).
 */
export function createPage(canvas, { paper = '#000', copies = 6 } = {}) {
  const g = canvas.getContext('2d', { alpha: false }), sheet = () => { const c = document.createElement('canvas'); return { c, g: c.getContext('2d') }; };
  const cel = sheet(), prints = sheet(), trail = Array.from({ length: copies }, sheet);
  let W = 0, H = 0, was = {}, laid = -1;
  const wipe = (s) => { s.g.setTransform(1, 0, 0, 1, 0, 0); s.g.clearRect(0, 0, W, H); };
  const place = (c, x, y, turn, k, alpha = 1, flip = 1) => { g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(turn); g.scale(k * flip, k); g.translate(-x, -y); g.drawImage(c, 0, 0); g.restore(); };
  const reset = () => { [cel, prints, ...trail].forEach(wipe); was = {}; laid = -1; };
  return {
    reset,
    /** `under(g)` draws behind the subject, on the paper; a plan may have a `paper` of its own. */
    print(plan, draw, { under } = {}) {
      if (canvas.width !== W || canvas.height !== H) { W = canvas.width; H = canvas.height; for (const s of [cel, prints, ...trail]) { s.c.width = W; s.c.height = H; } reset(); }
      if (plan.cut !== was.cut) {
        // What was moving a moment ago stays where it was.
        if (plan.effect === 'prints' && was.effect === 'prints' && plan.scene === was.scene) prints.g.drawImage(cel.c, 0, 0); else wipe(prints);
        if (plan.scene !== was.scene) { trail.forEach(wipe); laid = -1; }
        was = { cut: plan.cut, scene: plan.scene, effect: plan.effect };
      }
      const { effect, side = 1 } = plan, { c } = cel;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = plan.paper ?? paper; g.fillRect(0, 0, W, H); under?.(g, W, H);
      if (!effect) { for (const view of plan.views) { g.save(); draw(g, view, W, H); g.restore(); } return; }
      wipe(cel);
      for (const view of plan.views) { cel.g.save(); draw(cel.g, view, W, H); cel.g.restore(); }
      if (effect === 'prints') { g.drawImage(prints.c, 0, 0); g.drawImage(c, 0, 0); }
      if (effect === 'march') {
        // The one in the middle, over and over, a row this way and a row that.
        const high = plan.high * H * plan.grow, wide = high * 0.62, sh = plan.high * H, sw = sh * 0.62, sx = Math.max(0, W / 2 - sw / 2), sy = Math.max(0, H / 2 - sh / 2);
        for (let j = -1; j * high * 0.92 < H + high; j++) { const run = (((plan.shift * (j % 2 ? -1 : 1)) % 1) + 1) % 1; for (let i = -2; i * wide < W + 2 * wide; i++) g.drawImage(c, sx, sy, sw, sh, (i + run + (j % 2 ? 0.5 : 0)) * wide, j * high * 0.92, wide, high); }
      }
      if (effect === 'hall') for (let i = 8; i >= 0; i--) place(c, W * (0.5 + 0.4 * side), H * 0.36, 0, 0.72 ** i);
      if (effect === 'mirror') for (const flip of [1, -1]) { g.save(); g.beginPath(); g.rect(flip > 0 ? -W : W / 2, -H, W * 1.5, H * 3); g.clip(); place(c, W / 2, H / 2, 0, 1, 1, flip); g.restore(); }
      if (effect === 'wheel') for (let i = 0; i < 6; i++) place(c, W / 2, H / 2, plan.turn + (i / 6) * 2 * Math.PI, 1);
      if (effect === 'tunnel') {
        // Each time the count goes up a picture is let go, and falls toward the eye.
        const now = Math.floor(plan.count + 1e-6), into = plan.count - now;
        if (now !== laid) { laid = now; const s = trail.pop(); wipe(s); s.g.drawImage(c, 0, 0); trail.unshift(s); }
        for (let i = trail.length - 1; i >= 0; i--) { const n = i + into; place(trail[i].c, W / 2, H / 2, side * 0.13 * n, 1.42 ** n, Math.min(1, Math.max(0, (trail.length - n) / 2)) * 0.9); }
        g.drawImage(c, 0, 0);
      }
    },
  };
}
