// VS Code terminals on Windows can start in "c:\" while modules resolve to "C:\". Vitest then
// loads itself twice and fails with "Vitest failed to find the runner". Starting it from the
// path's real casing avoids that; on other systems this changes nothing.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';

const root = realpathSync.native(process.cwd());
const vitest = join(root, 'node_modules', 'vitest', 'vitest.mjs');
const { status } = spawnSync(process.execPath, [vitest, ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(status ?? 1);
