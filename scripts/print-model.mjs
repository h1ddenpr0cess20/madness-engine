#!/usr/bin/env node
/**
 * Saves a model as a file to 3D print (3MF, or STL), for Bambu Studio or any slicer: one closed solid in millimeters, on the
 * plate, on a stand if it needs one. See docs/3d-printing.md.
 *
 *     node scripts/print-model.mjs <module> [export] [options]
 *
 *     node scripts/print-model.mjs hero                                    # the hero, 100 mm tall, as hero.3mf
 *     node scripts/print-model.mjs heroine --clip stance --t 0.4 --size 150
 *     node scripts/print-model.mjs src/vehicles/index.js createCar --options '{"kind":"coupe"}' --size 120
 *     node scripts/print-model.mjs src/props/chair.js
 *     node scripts/print-model.mjs ../madness-classics/src/props/pumpkin.js jack
 *     node scripts/print-model.mjs ../madness-classics/src/characters/punk.js --clip walk --t 0.25
 *
 * The export (the module's default, or its only one, if not named; `TABLE.name` for one of a table of them) may be:
 * a definition (sculpted or made, as models/model.js takes), a function `(GFX, options)` that makes a thing (its `group`,
 * `object` or `mesh` is printed, or itself), or a GFX object. Madness Classics' modules are given this engine.
 *
 * Options:
 *   --size <mm>      its longest side (100)                --height <mm>   how tall instead
 *   --base <kind>    auto, stand, flat or none (auto)      --wall <mm>     thinnest part (0.8)
 *   --detail <d>     standard, fine or finest (fine)       --smoothing <s> off, low, medium or high (medium)
 *   --bake <n>       how finely a sculpted model is meshed first, as models/model.js's detail (2)
 *   --step <mm>      the grid's step, in place of --detail  --options <json> for the function that makes it
 *   --clip <name>    the pose: a clip of its animation     --t <0..1>      how far into the clip (0.3)
 *   --stl            save STL in place of 3MF              --out <file>    where to save it
 */
import { register } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

register('./print/engine-by-name.mjs', import.meta.url);

const GFX = await import('../src/gfx/index.js');
const { createModel, createStatic } = await import('../src/models/model.js');
const { makePrintable, to3MF, toSTL, DETAIL, SMOOTHING } = await import('../src/printable/index.js');

/** Names for the people most asked for, so they need no module. */
const NAMED = {
  hero: ['../src/people/index.js', 'createHero', { figure: 'male' }],
  heroine: ['../src/people/index.js', 'createHero', { figure: 'female' }],
};

export function parse(argv) {
  const out = { positional: [], size: undefined, height: undefined, base: 'auto', wall: 0.8, step: undefined, detail: 'fine', smoothing: 'medium', bake: 2, options: {}, clip: undefined, t: 0.3, stl: false, out: undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { if (i + 1 >= argv.length) throw new Error(`${a} needs a value`); return argv[++i]; };
    if (a === '--size' || a === '--height' || a === '--wall' || a === '--step' || a === '--t' || a === '--bake') out[a.slice(2)] = Number(next());
    else if (a === '--base' || a === '--clip' || a === '--out' || a === '--detail' || a === '--smoothing') out[a.slice(2)] = next();
    else if (a === '--options') out.options = JSON.parse(next());
    else if (a === '--stl') out.stl = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('--')) throw new Error(`What is ${a}?`);
    else out.positional.push(a);
  }
  for (const k of ['size', 'height', 'wall', 'step', 't', 'bake']) if (out[k] !== undefined && !Number.isFinite(out[k])) throw new Error(`--${k} takes a number`);
  if (!['auto', 'stand', 'flat', 'none'].includes(out.base)) throw new Error('--base is auto, stand, flat or none');
  if (!(out.detail in DETAIL)) throw new Error(`--detail is ${Object.keys(DETAIL).join(', ')}`);
  if (!(out.smoothing in SMOOTHING)) throw new Error(`--smoothing is ${Object.keys(SMOOTHING).join(', ')}`);
  return out;
}

/** The thing a module's export makes, as a GFX object, posed. */
export async function thingOf(value, { options = {}, clip, t = 0.3, bake = 2 } = {}) {
  const pose = (it) => { if (clip && typeof it.pose === 'function') it.pose({ clip, t, time: t }); };
  if (value?.isObject3D) return value;
  if (value && (value.sculpt || value.shape)) {
    if (!value.bones) return createStatic(GFX, value, { detail: bake });
    const model = createModel(GFX, value, { detail: bake });
    pose(model);
    return model.group;
  }
  if (typeof value === 'function') {
    const made = await value(GFX, options);
    if (made?.isObject3D) return made;
    pose(made ?? {});
    const object = made?.group ?? made?.object ?? made?.mesh;
    if (object?.isObject3D) return object;
  }
  throw new Error('That export is not a model: give a definition, a function that makes one, or a GFX object');
}

async function main() {
  const args = parse(process.argv.slice(2));
  if (args.help || !args.positional.length) { console.log('node scripts/print-model.mjs <module> [export] [--size mm] [--detail standard|fine|finest] [--smoothing off|low|medium|high] [--base auto|stand|flat|none] [--clip name --t 0..1] [--stl] [--out file]  (see the file for more)'); return; }
  let [where, name] = args.positional, options = args.options;
  if (NAMED[where] && !name) { const [file, exported, given] = NAMED[where]; options = { ...given, ...options }; name = exported; where = new URL(file, import.meta.url).href; }
  else where = pathToFileURL(resolve(where)).href;
  const mod = await import(where);
  let value;
  if (name) value = name.split('.').reduce((v, k) => v?.[k], mod);
  else if ('default' in mod) value = mod.default;
  else { const all = Object.values(mod); if (all.length !== 1) throw new Error(`Which export? It has ${Object.keys(mod).join(', ')}`); [value] = all; }
  if (value === undefined) throw new Error(`It has no ${name}`);
  const object = await thingOf(value, { options, clip: args.clip, t: args.t, bake: args.bake });
  const started = Date.now();
  const solid = makePrintable(object, { size: args.height ? undefined : args.size, height: args.height, base: args.base, wall: args.wall, step: args.step, detail: args.detail, smoothing: args.smoothing });
  const given = args.positional[0], stem = (NAMED[given] ? given : (name?.split('.').pop() ?? basename(given).replace(/\.m?js$/, ''))).replace(/[^\w.-]+/g, '-');
  const file = args.out ?? `${stem}${args.clip ? `-${args.clip}` : ''}.${args.stl ? 'stl' : '3mf'}`;
  const bytes = args.stl ? toSTL(solid, { name: stem }) : await to3MF(solid, { name: stem });
  mkdirSync(dirname(resolve(file)), { recursive: true });
  writeFileSync(file, bytes);
  const r = solid.report, [w, d, h] = r.size;
  console.log(`${file}: ${w.toFixed(1)} × ${d.toFixed(1)} × ${h.toFixed(1)} mm, ${(r.volume / 1000).toFixed(1)} cm³, ${r.triangles} triangles, ${r.watertight && r.outward ? 'closed' : 'NOT closed'}, made in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  for (const note of r.notes) console.log(`  ${note}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch((err) => { console.error(err.message); process.exit(1); });
