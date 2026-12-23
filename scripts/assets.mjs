// Builds models and textures with Blender: npm run assets -- walker arms:pistol, or without names for all.
// Set BLENDER when it is not in its usual folder.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const SCRIPTS = join('assets-src', 'blender');
const EVERYTHING = [
  ...['walker', 'runner', 'brute', 'crawler', 'house', 'town', 'pistol', 'bolo', 'shotgun'],
  ...['handle', 'pistol', 'long', 'fists', 'bottle'].map((part) => `arms:${part}`),
];

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const folder = 'C:\\Program Files\\Blender Foundation';
  if (process.platform === 'win32' && existsSync(folder)) {
    const found = readdirSync(folder)
      .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
      .map((version) => join(folder, version, 'blender.exe'))
      .find((path) => existsSync(path));
    if (found) return found;
  }
  if (process.platform === 'darwin') return '/Applications/Blender.app/Contents/MacOS/Blender';
  return 'blender';
}

const names = process.argv.slice(2);
for (const name of names) {
  if (existsSync(join(SCRIPTS, `${name.split(':')[0]}.py`))) continue;
  console.error(`There is no ${name}. Known: ${EVERYTHING.join(', ')}`);
  process.exit(1);
}
const { status, error } = spawnSync(
  findBlender(),
  [
    ...['--background', '--factory-startup', '--python-exit-code', '1'],
    ...['--python', join(SCRIPTS, 'build.py'), '--', ...(names.length ? names : EVERYTHING)],
  ],
  { stdio: 'inherit' },
);
if (error) console.error(`Blender did not start (${error.message}). Set BLENDER to its path.`);
process.exit(status ?? 1);
