// Starts Blender in the background. Set BLENDER when it is not in its usual folder.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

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

/** Runs a Python script and ends this one the way it ended. */
export function runInBlender(script, ...words) {
  const { status, error } = spawnSync(
    findBlender(),
    [
      ...['--background', '--factory-startup', '--python-exit-code', '1'],
      ...['--python', script, '--', ...words],
    ],
    { stdio: 'inherit' },
  );
  if (error) console.error(`Blender did not start (${error.message}). Set BLENDER to its path.`);
  process.exit(status ?? 1);
}
