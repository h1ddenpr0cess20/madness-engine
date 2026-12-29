/**
 * The page: puts a plan's views on a 2D canvas, by whichever trick it asks for. `draw(g, view, W, H, sheet)` draws one view with nothing behind it; `sheet`
 * is true when what is drawn will be stamped more than once.
 */
export function createPage(canvas, { copies = 6 } = {}) {
  const g = canvas.getContext('2d', { alpha: false }), sheet = () => { const c = document.createElement('canvas'); return { c, g: c.getContext('2d') }; }, cel = sheet(), prints = sheet(), trail = Array.from({ length: copies }, sheet);
  let W = 0, H = 0, was = {}, laid = -1;
  const wipe = (s) => { s.g.setTransform(1, 0, 0, 1, 0, 0); s.g.clearRect(0, 0, W, H); };
  const place = (c, x, y, turn, k, alpha = 1, flip = 1) => { g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(turn); g.scale(k * flip, k); g.translate(-x, -y); g.drawImage(c, 0, 0); g.restore(); };
  const reset = () => { [cel, prints, ...trail].forEach(wipe); was = {}; laid = -1; };
  return {
    reset,
    /** `under(g)` draws behind the subject, on the paper. */
    print(plan, paper, draw, under) {
      if (canvas.width !== W || canvas.height !== H) { W = canvas.width; H = canvas.height; for (const s of [cel, prints, ...trail]) { s.c.width = W; s.c.height = H; } reset(); }
      if (plan.cut !== was.cut) {
        // What was moving a moment ago stays where it was.
        if (plan.effect === 'prints' && was.effect === 'prints' && plan.scene === was.scene) prints.g.drawImage(cel.c, 0, 0); else wipe(prints);
        if (plan.scene !== was.scene) { trail.forEach(wipe); laid = -1; }
        was = { cut: plan.cut, scene: plan.scene, effect: plan.effect };
      }
      const { effect, side = 1 } = plan, { c } = cel;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = paper; g.fillRect(0, 0, W, H); under?.(g, W, H);
      if (!effect) { for (const view of plan.views) { g.save(); draw(g, view, W, H, false); g.restore(); } return; }
      wipe(cel);
      for (const view of plan.views) { cel.g.save(); draw(cel.g, view, W, H, true); cel.g.restore(); }
      if (effect === 'prints') { g.drawImage(prints.c, 0, 0); g.drawImage(c, 0, 0); }
      if (effect === 'lanes') {
        // The one in the middle, over and over: a lane this way and a lane that.
        const [cw, ch] = plan.cell, sw = Math.min(W, cw * W), sh = Math.min(H, ch * H), high = H / plan.rows, wide = (high * sw) / sh, k = high / sh;
        for (let j = 0; j < plan.rows; j++) {
          const way = j % 2 ? -1 : 1, run = (((plan.run * (j % 3 ? 1 : 1.5) + j * 0.37) % 1) + 1) % 1;
          for (let i = -1; i * wide < W + wide; i++) { g.save(); g.translate(way > 0 ? W - (i + run) * wide - wide / 2 : (i + run) * wide + wide / 2, (j + 0.5) * high); g.scale(k * way, k); g.drawImage(c, (W - sw) / 2, (H - sh) / 2, sw, sh, -sw / 2, -sh / 2, sw, sh); g.restore(); }
        }
      }
      if (effect === 'hall') for (let i = 7; i >= 0; i--) place(c, W * (0.5 + 0.4 * side), H * 0.36, 0, 0.7 ** i);
      if (effect === 'mirror') for (const flip of [1, -1]) { g.save(); g.beginPath(); g.rect(flip > 0 ? 0 : W / 2, 0, W / 2, H); g.clip(); place(c, W / 2, H / 2, 0, 1, 1, flip); g.restore(); }
      if (effect === 'wheel') for (let i = 0; i < 6; i++) place(c, W / 2, H / 2, plan.turn + (i / 6) * 2 * Math.PI, 1);
      if (effect === 'tunnel') {
        // On every beat a picture is let go, and falls toward the eye.
        const now = Math.floor(plan.count + 1e-6), into = plan.count - now;
        if (now !== laid) { laid = now; const s = trail.pop(); wipe(s); s.g.drawImage(c, 0, 0); trail.unshift(s); }
        for (let i = trail.length - 1; i >= 0; i--) { const n = i + into; if (n > 0.02) place(trail[i].c, W / 2, H / 2, side * 0.13 * n, 1.5 ** n, Math.min(1, Math.max(0, (trail.length - 1 - n) * 4))); }
        g.drawImage(c, 0, 0);
      }
    },
  };
}
