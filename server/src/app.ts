import { createServer } from 'node:http';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { SURVIVAL_ROOM } from '@brownout/shared';
import type { ServerConfig } from './config.js';
import { MatchRepository } from './database/MatchRepository.js';
import { PlayerRepository } from './database/PlayerRepository.js';
import { initializeFirebase } from './firebase/admin.js';
import { createPlayerVerifier } from './firebase/verifyPlayer.js';
import { isOriginAllowed } from './networking/origins.js';
import { SurvivalRoom } from './rooms/SurvivalRoom.js';

export function createGameServer(config: ServerConfig, http = createServer()): Server {
  const { auth, firestore } = initializeFirebase(config);
  const players = new PlayerRepository(firestore);
  const matches = new MatchRepository(firestore);

  SurvivalRoom.services = {
    verifyPlayer: createPlayerVerifier(auth),
    loadPlayer: (uid) => players.loadForMatch(uid),
    saveMatch: (result) => matches.save(result),
    timeScale: config.timeScale,
  };

  // Matchmaking runs over HTTP, so browsers enforce this through CORS.
  matchMaker.controller.getCorsHeaders = (headers) => {
    const origin = headers.get('origin');
    const allowed =
      origin !== null && isOriginAllowed(origin, config) ? origin : config.allowedOrigins[0];
    return { 'Access-Control-Allow-Origin': allowed ?? '*', Vary: 'Origin' };
  };

  const server = new Server({
    greet: false,
    transport: new WebSocketTransport({
      server: http,
      maxPayload: 4 * 1024,
      // Browsers do not apply CORS to WebSockets, so the origin is checked again here.
      beforeUpgrade: (_request, context) =>
        isOriginAllowed(context.headers.get('origin'), config)
          ? undefined
          : new Response(null, { status: 403 }),
    }),
    express: (app) => {
      app.disable('x-powered-by');
      app.get('/health', (_request, response) => {
        response.json({ status: 'ok' });
      });
    },
  });

  server.define(SURVIVAL_ROOM, SurvivalRoom).filterBy(['startNight']);
  return server;
}
