import { Client, type Room } from '@colyseus/sdk';
import { getApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { expect, vi } from 'vitest';
import { buildJoinOptions, SURVIVAL_ROOM, type SurvivalState } from '@brownout/shared';
import type { Server } from '@colyseus/core';
import { createGameServer } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';

export const ORIGIN = 'https://play.example';

let port = 0;

/** Starts the real server. Each test file runs in its own process, so each has its own server. */
export async function startServer(options: { port: number; timeScale: number }): Promise<Server> {
  port = options.port;
  const server = createGameServer(
    loadConfig({
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(port),
      ALLOWED_ORIGINS: ORIGIN,
      FIREBASE_PROJECT_ID: 'demo-brownout',
      GAME_TIME_SCALE: String(options.timeScale),
    }),
  );
  await server.listen(port);
  return server;
}

// createGameServer has already initialised the default app.
export const firestore = () => getFirestore(getApp());

/** Creates an account through the emulator's public sign-up endpoint, as the client SDK does. */
export async function signUp(
  displayName: string | null,
): Promise<{ uid: string; idToken: string }> {
  const host = process.env['FIREBASE_AUTH_EMULATOR_HOST'];
  const response = await fetch(
    `http://${host}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `${crypto.randomUUID()}@example.com`,
        password: 'correct horse',
        returnSecureToken: true,
      }),
    },
  );
  const { localId, idToken } = (await response.json()) as { localId: string; idToken: string };
  if (displayName !== null) {
    await firestore()
      .collection('users')
      .doc(localId)
      .set({ displayName, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
  }
  return { uid: localId, idToken };
}

export function connect(idToken?: string): Client {
  return new Client(
    `ws://127.0.0.1:${port}`,
    idToken === undefined ? {} : { headers: { Authorization: `Bearer ${idToken}` } },
  );
}

export async function createRoom(idToken: string): Promise<Room<unknown, SurvivalState>> {
  const room = await connect(idToken).create<SurvivalState>(
    SURVIVAL_ROOM,
    buildJoinOptions({ startNight: 1, isPrivate: true }),
  );
  room.onMessage('*', () => undefined);
  await vi.waitFor(() => expect(room.state.players.size).toBeGreaterThan(0));
  return room;
}

/** Loses the connection without leaving, as a page reload does, and connects to the same place. */
export async function comeBack(
  room: Room<unknown, SurvivalState>,
): Promise<Room<unknown, SurvivalState>> {
  room.reconnection.enabled = false;
  room.connection.close();
  const back = await vi.waitFor(() => connect().reconnect<SurvivalState>(room.reconnectionToken), {
    timeout: 5000,
    interval: 100,
  });
  back.reconnection.enabled = false;
  back.onMessage('*', () => undefined);
  await vi.waitFor(() => expect(back.state.players.size).toBeGreaterThan(0));
  return back;
}
