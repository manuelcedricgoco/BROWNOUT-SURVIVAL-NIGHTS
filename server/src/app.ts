import { createServer } from 'node:http';
import { matchMaker, Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { SURVIVAL_ROOM } from '@brownout/shared';
import type { ServerConfig } from './config.js';
import { AccountRepository } from './database/AccountRepository.js';
import { MatchRepository } from './database/MatchRepository.js';
import { PlayerRepository } from './database/PlayerRepository.js';
import { SafetyRepository } from './database/SafetyRepository.js';
import { initializeFirebase } from './firebase/admin.js';
import { deleteLogin } from './firebase/deleteLogin.js';
import { createPlayerVerifier } from './firebase/verifyPlayer.js';
import { addAccountRoute } from './networking/deleteAccount.js';
import { isOriginAllowed } from './networking/origins.js';
import { SurvivalRoom } from './rooms/SurvivalRoom.js';

export function createGameServer(config: ServerConfig, http = createServer()): Server {
  const { auth, firestore } = initializeFirebase(config);
  const players = new PlayerRepository(firestore);
  const matches = new MatchRepository(firestore);
  const safety = new SafetyRepository(firestore);
  const accounts = new AccountRepository(firestore);
  const verifyPlayer = createPlayerVerifier(auth);

  SurvivalRoom.services = {
    verifyPlayer,
    loadPlayer: (uid) => players.loadForMatch(uid),
    saveMatch: (result) => matches.save(result),
    saveReport: (report) => safety.saveReport(report),
    saveBlock: (change) => safety.saveBlock(change),
    timeScale: config.timeScale,
  };

  // Matchmaking runs over HTTP, so browsers enforce this through CORS.
  const corsHeaders = (origin: string | null): Record<string, string> => {
    const allowed =
      origin !== null && isOriginAllowed(origin, config) ? origin : config.allowedOrigins[0];
    return { 'Access-Control-Allow-Origin': allowed ?? '*', Vary: 'Origin' };
  };
  // Colyseus answers with 520 to 526 when a room is gone or full. Those belong to Cloudflare, which stands before the
  // game server and puts its own answer in their place. The page then thinks the network is down. The body has the code.
  matchMaker.controller.standardHttpStatus = true;
  matchMaker.controller.getCorsHeaders = (headers) => corsHeaders(headers.get('origin'));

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
      addAccountRoute(
        app,
        {
          verifyPlayer,
          deleteData: (uid) => accounts.delete(uid),
          deleteLogin: (uid) => deleteLogin(auth, uid),
        },
        corsHeaders,
      );
    },
  });

  server.define(SURVIVAL_ROOM, SurvivalRoom).filterBy(['startNight']);
  return server;
}
