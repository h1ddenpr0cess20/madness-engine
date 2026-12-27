/**
 * The page before it is drawn: puts a plan's views of him on a clear sheet, by whichever trick it asks for. Nothing is ever faded here, for what is on
 * the sheet is not colors (him.js); the pencils go over all of it after, so that a copy is as crisp as he is. Nothing is remembered either, but to save
 * drawing it twice: a view with a `beat` of its own is him as he was then, and is the same picture however the page was come to.
 */
export function createPage({ kept = 8 } = {}) {
  const sheet = () => { const c = document.createElement('canvas'); return { c, g: c.getContext('2d') }; }, out = sheet(), cel = sheet(), old = new Map(), spare = [];
  let W = 0, H = 0; const wipe = (s) => { s.g.setTransform(1, 0, 0, 1, 0, 0); s.g.clearRect(0, 0, W, H); }, reset = () => { spare.push(...old.values()); old.clear(); };
  /** The picture of `view`, which will not change. */
  function still(key, view, draw) {
    if (!old.has(key)) { if (old.size >= kept) { const [first, s] = old.entries().next().value; old.delete(first); spare.push(s); } const s = spare.pop() ?? sheet(); if (s.c.width !== W || s.c.height !== H) { s.c.width = W; s.c.height = H; } wipe(s); draw(s.g, view, W, H); old.set(key, s); }
    return old.get(key).c;
  }
  const place = (c, x, y, turn, k) => { const { g } = out; g.save(); g.translate(x, y); g.rotate(turn); g.scale(k, k); g.translate(-x, -y); g.drawImage(c, 0, 0); g.restore(); };
  return {
    canvas: out.c, reset,
    print(plan, w, h, draw) {
      if (w !== W || h !== H) { W = w; H = h; for (const s of [out, cel]) { s.c.width = W; s.c.height = H; } reset(); }
      const { effect, side = 1, views } = plan, { g } = out; wipe(out);
      // (The live one is drawn last, so that it is he who is left standing where the threads look for him.)
      const past = views.filter((v) => v.beat !== undefined), live = views.filter((v) => v.beat === undefined);
      for (const v of past) { const c = still(`${plan.scene} ${v.beat} ${v.id ?? ''}`, v, draw); if (v.grow) place(c, W / 2, H / 2, 0, v.grow); else g.drawImage(c, 0, 0); }
      if (!effect) { for (const v of live) draw(g, v, W, H); return out.c; }
      wipe(cel); for (const v of live) draw(cel.g, v, W, H); const { c } = cel;
      if (effect === 'hall') for (let i = 7; i >= 0; i--) place(c, W * (0.5 + 0.42 * side), H * 0.34, 0, 0.70 ** i);
      if (effect === 'mirror') for (const m of [1, -1]) { g.save(); g.beginPath(); g.rect(m > 0 ? 0 : W / 2, 0, W / 2, H); g.clip(); if (m < 0) { g.translate(W, 0); g.scale(-1, 1); } g.drawImage(c, 0, 0); g.restore(); }
      // (Quarter turns only: up and down, and side to side.)
      if (effect === 'wheel') for (let i = 0; i < 4; i++) place(c, W / 2, H / 2, (i / 4) * 2 * Math.PI, 1);
      return out.c;
    },
  };
}
