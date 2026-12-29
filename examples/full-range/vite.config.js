import { Buffer } from 'node:buffer';
import { gunzipSync, gzipSync } from 'node:zlib';
import { defineConfig } from 'vite';

/** A picture of one white dot, for those that nothing here is painted with. */
const DOT = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

/**
 * Leaves out of the build what he does not wear: the costumes' paint, the other heads of hair's, the clips he never plays, and everybody else.
 * What is seen of him, every point of it, and his face with its muscles, stays just as it is.
 */
function only() {
  const blank = (v) => (typeof v === 'string' ? (v.length > 2000 ? DOT : v) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, Array.isArray(q) ? q : blank(q)])) : v);
  return { name: 'only-what-he-wears', apply: 'build', enforce: 'pre', transform(code, id) {
    const file = id.replaceAll('\\', '/').split('?')[0];
    if (/people\/(hero|athlete)\/(female(-\w+)?|male-wardrobe)\.js$/.test(file)) return { code: "export default '';", map: null };
    if (!file.endsWith('people/hero/male.js')) return null;
    const him = JSON.parse(gunzipSync(Buffer.from(code.match(/export default '([^']+)'/)[1], 'base64')));
    him.atlases = blank(him.atlases); for (const name of Object.keys(him.textures)) if (/^(short01|bob01|ponytail01)/.test(name)) him.textures[name] = DOT;
    for (const name of Object.keys(him.clips)) if (name !== 'Idle') him.clips[name] = him.clips.Idle.slice(0, 2);
    return { code: `export default '${gzipSync(JSON.stringify(him), { level: 9 }).toString('base64')}';`, map: null };
  } };
}

export default defineConfig({
  base: './',
  server: { host: true, fs: { allow: ['../..'] } },
  plugins: [only()],
  build: { target: 'es2022', chunkSizeWarningLimit: 20000, modulePreload: { polyfill: false } },
});
