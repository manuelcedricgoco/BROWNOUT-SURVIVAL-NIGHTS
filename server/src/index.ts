import { createServer } from 'node:http';
import { createGameServer } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const http = createServer();
// Colyseus only logs a failed listen and would leave a process that serves nobody.
http.once('error', (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `Port ${config.port} is in use. Is another game server still running?`
      : error,
  );
  process.exit(1);
});
await createGameServer(config, http).listen(config.port);

console.log(`Game server listening on http://localhost:${config.port}`);
console.log(
  config.usingEmulators
    ? 'Firebase: local emulators'
    : `Firebase: project ${config.firebaseProjectId}`,
);
