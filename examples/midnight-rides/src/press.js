/** Draws one view of a scene, over nothing, for the page to lay down: see montage.js for what a view is. */
import * as GFX from 'madness-engine/gfx';
import { createRenderer } from 'madness-engine/stage';
import { projectionOf, viewOf } from './montage.js';

export async function createPress({ near = 0.05, far = 90, shadows = 0 } = {}) {
  const renderer = await createRenderer('webgl', { label: 'midnight-rides' }), camera = new GFX.Camera(), place = new GFX.Matrix4(), size = new GFX.Vector3();
  renderer.shadowMap.enabled = shadows > 0;
  let W = 0, H = 0;
  return {
    renderer, canvas: renderer.domElement,
    print(scene, view, w, h) {
      if (w !== W || h !== H) { renderer.setSize(W = w, H = h, false); }
      place.fromArray(viewOf(view)).invert().decompose(camera.position, camera.quaternion, size);
      camera.projectionMatrix.fromArray(projectionOf(view, w / h, near, far));
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.render(scene, camera);
      return renderer.domElement;
    },
  };
}

/** A room to reflect: `light(d)` is [r, g, b] (0 to 1) of what is seen in direction d. */
export function paintRoom(renderer, light, width = 1024) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), H = width / 2, img = g.createImageData(width, H);
  c.width = width; c.height = H;
  for (let y = 0; y < H; y++) for (let x = 0; x < width; x++) {
    const up = Math.PI * (0.5 - (y + 0.5) / H), a = 2 * Math.PI * ((x + 0.5) / width - 0.5), r = Math.cos(up), i = 4 * (y * width + x);
    const rgb = light([r * Math.cos(a), Math.sin(up), r * Math.sin(a)]);
    for (let k = 0; k < 3; k++) img.data[i + k] = 255 * Math.min(1, rgb[k]);
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const map = new GFX.CanvasTexture(c); map.mapping = GFX.EquirectangularReflectionMapping; map.colorSpace = GFX.SRGBColorSpace;
  return new GFX.PMREMGenerator(renderer).fromEquirectangular(map).texture;
}
