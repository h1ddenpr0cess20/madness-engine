/**
 * Paints a kind of tree's textures off the page's thread: posted `{ id, kind, foliage, bark }` (the sizes), it posts
 * back `{ id, kind, pixels }`, the pixels' buffers handed over rather than copied.
 */
import { paintBark, paintFoliage } from './paint.js';

self.onmessage = ({ data: { id, kind, foliage = 1024, bark = 512 } }) => {
  try {
    const pixels = { foliage: paintFoliage(kind, { size: foliage }), bark: paintBark(kind, { size: bark }) };
    const buffers = [pixels.foliage.data.buffer, ...pixels.foliage.mipmaps.slice(1).map((m) => m.data.buffer), pixels.bark.color.buffer, pixels.bark.height.buffer];
    self.postMessage({ id, kind, pixels }, buffers);
  } catch (err) {
    self.postMessage({ id, kind, error: String(err?.message ?? err) });
  }
};
