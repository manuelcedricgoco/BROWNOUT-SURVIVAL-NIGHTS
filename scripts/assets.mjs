// Builds models and textures with Blender: npm run assets -- zombies:walker buildings, or without names for all.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { runInBlender } from './blender.mjs';

const SCRIPTS = join('assets-src', 'blender');
const EVERYTHING = [
  ...['textures', 'weapons', 'items', 'characters', 'zombies'],
  ...[
    'buildings',
    'plans',
    'environment',
    'island',
    'props',
    'fittings',
    'construction',
    'vehicles',
  ],
];

const names = process.argv.slice(2);
for (const name of names) {
  if (existsSync(join(SCRIPTS, `${name.split(':')[0]}.py`))) continue;
  console.error(`There is no ${name}. Known: ${EVERYTHING.join(', ')}`);
  process.exit(1);
}
// Blender makes the town out of what stands in it now.
const list = spawnSync(process.execPath, ['--import', 'tsx', join('scripts', 'town-pieces.mjs')], {
  stdio: 'inherit',
});
if (list.status !== 0) process.exit(list.status ?? 1);
runInBlender(join(SCRIPTS, 'build.py'), ...(names.length ? names : EVERYTHING));
