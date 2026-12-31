import { unzip, surfaceOf } from '../../src/people/hero.js';
import fs from 'node:fs';
import path from 'node:path';

const directory = process.argv[2];
fs.mkdirSync(directory, { recursive: true });
for (const figure of ['male', 'female']) {
  const data = await unzip(await import('../../src/people/hero/' + figure + '.js'));
  const { rest, index, uv } = surfaceOf(data.groups.find(g => g.name === 'body / Suit'));
  const mesh = { uv: [...uv], p: [...rest.position], n: [...rest.normal], i: [...index] };
  fs.writeFileSync(path.join(directory, figure + '.json'), JSON.stringify(mesh));
}
