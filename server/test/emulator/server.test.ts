import type { Server } from '@colyseus/core';
import type { Client } from '@colyseus/sdk';
import { getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import {
  buildJoinOptions,
  ClientMessage,
  JoinErrorCode,
  MAX_PLAYERS_PER_ROOM,
  MAX_SDP_LENGTH,
  REAUTHENTICATE_SECONDS,
  ServerMessage,
  SURVIVAL_ROOM,
  type MatchResult,
  type SurvivalState,
} from '@brownout/shared';
import { InvalidMatchResultError, MatchRepository } from '../../src/database/MatchRepository.js';
import { createTally } from '../../src/players/PlayerSession.js';
import {
  comeBack,
  connect,
  createRoom,
  firestore,
  ORIGIN,
  signUp,
  startServer,
} from './helpers.js';

/**
 * Runs the real server against the Firebase emulators, with real accounts, tokens and sockets.
 * GAME_TIME_SCALE shortens the phases so a match reaches Firestore within a few seconds.
 */
const PORT = 25_670;

let server: Server;

beforeAll(async () => {
  server = await startServer({ port: PORT, timeScale: 60 });
});

afterAll(() => server.gracefullyShutdown(false));

/** The same token, issued two hours ago. The Auth emulator's tokens carry no signature. */
function expire(idToken: string): string {
  const [header, payload = ''] = idToken.split('.');
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Record<string, number>;
  const issued = Math.floor(Date.now() / 1000) - 7200;
  Object.assign(claims, { iat: issued, auth_time: issued, exp: issued + 3600 });
  return `${header}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.`;
}

it('reports its health', async () => {
  const response = await fetch(`http://127.0.0.1:${PORT}/health`);
  expect(await response.json()).toEqual({ status: 'ok' });
});

it('refuses missing, forged, expired and revoked tokens', async () => {
  const join = (client: Client) => client.joinOrCreate(SURVIVAL_ROOM, buildJoinOptions());
  const refused = { code: JoinErrorCode.Unauthenticated };
  await expect(join(connect())).rejects.toMatchObject(refused);
  await expect(join(connect('not-a-token'))).rejects.toMatchObject(refused);

  const late = await signUp('Late');
  await expect(join(connect(expire(late.idToken)))).rejects.toMatchObject(refused);
  // The same token with its own expiry is fine, so the time alone made the difference.
  await (await join(connect(late.idToken))).leave();

  const player = await signUp('Revoked');
  await getAuth(getApp()).deleteUser(player.uid);
  await expect(join(connect(player.idToken))).rejects.toMatchObject(refused);
});

it('refuses players without a profile and nights they have not unlocked', async () => {
  const forbidden = { code: JoinErrorCode.Forbidden };
  const nameless = await signUp(null);
  await expect(
    connect(nameless.idToken).joinOrCreate(SURVIVAL_ROOM, buildJoinOptions()),
  ).rejects.toMatchObject(forbidden);

  const player = await signUp('Ana');
  await expect(
    connect(player.idToken).create(SURVIVAL_ROOM, buildJoinOptions({ startNight: 4 })),
  ).rejects.toMatchObject(forbidden);
});

it('answers only its own origins', async () => {
  const preflight = await fetch(`http://127.0.0.1:${PORT}/matchmake/create/survival`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://evil.example' },
  });
  expect(preflight.headers.get('access-control-allow-origin')).toBe(ORIGIN);

  const upgrade = await new Promise<number | undefined>((resolve, reject) => {
    void import('node:http').then(({ get }) => {
      const request = get({
        host: '127.0.0.1',
        port: PORT,
        path: '/',
        headers: {
          Origin: 'https://evil.example',
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
        },
      });
      request.on('response', (response) => resolve(response.statusCode));
      request.on('upgrade', () => resolve(101));
      request.on('error', reject);
    });
  });
  expect(upgrade).toBe(403);
});

it('answers for a missing room in a way that gets past the host', async () => {
  for (const method of ['joinById', 'reconnect']) {
    const answer = await fetch(`http://127.0.0.1:${PORT}/matchmake/${method}/ABC234`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...buildJoinOptions(), reconnectionToken: 'none' }),
    });
    // Cloudflare replaces answers from 520 to 526 with its own, which the page may not even read.
    expect(answer.status).toBe(404);
    expect(answer.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(await answer.json()).toMatchObject({ code: 522 });
  }
});

it('shares a room between two players and moves them on the server', async () => {
  const [ana, ben] = await Promise.all([signUp('Ana'), signUp('Ben')]);
  const host = await createRoom(ana.idToken);
  const friend = await connect(ben.idToken).joinById<SurvivalState>(
    host.roomId,
    buildJoinOptions(),
  );
  friend.onMessage('*', () => undefined);
  await vi.waitFor(() => expect(friend.state.players.size).toBe(2));

  const startX = host.state.players.get(host.sessionId)?.x ?? 0;
  for (let seq = 1; seq <= 5; seq += 1) {
    host.send(ClientMessage.Input, {
      seq,
      moveX: -1,
      moveZ: 0,
      yaw: 0,
      pitch: 0,
      sprint: false,
      jump: false,
      interact: false,
    });
  }
  await vi.waitFor(() => {
    const seen = friend.state.players.get(host.sessionId);
    expect(seen?.lastInputSeq).toBe(5);
    expect(seen?.x).toBeLessThan(startX);
  });
  // Nothing private is replicated.
  expect(JSON.stringify(friend.state.toJSON())).not.toContain(ana.uid);

  // The host cannot start before everyone is ready, and nobody else can start at all.
  host.send(ClientMessage.StartMatch);
  await new Promise((resolve) => setTimeout(resolve, 200));
  friend.send(ClientMessage.SetReady, { ready: true });
  await vi.waitFor(() => expect(host.state.players.get(friend.sessionId)?.ready).toBe(true));
  friend.send(ClientMessage.StartMatch);
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(host.state.phase).toBe('lobby');

  // Invalid payloads end the connection.
  friend.reconnection.enabled = false;
  const closed = new Promise<number>((resolve) => friend.onLeave((code) => resolve(code)));
  friend.send(ClientMessage.Input, { seq: 1, moveX: 50 });
  expect(await closed).toBeGreaterThanOrEqual(4000);
  expect(host.state.phase).toBe('lobby');
  await host.leave();
});

it('fills a room with eight players, turns the ninth away and starts when all are ready', async () => {
  const accounts = await Promise.all(
    Array.from({ length: MAX_PLAYERS_PER_ROOM + 1 }, (_, index) => signUp(`Player ${index + 1}`)),
  );
  const [first, ...others] = accounts;
  const last = others.pop();
  if (!first || !last) throw new Error('missing accounts');
  const host = await createRoom(first.idToken);
  expect(host.roomId).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  const guests = await Promise.all(
    others.map(({ idToken }) =>
      connect(idToken).joinById<SurvivalState>(host.roomId, buildJoinOptions()),
    ),
  );
  for (const guest of guests) guest.onMessage('*', () => undefined);
  await vi.waitFor(() => expect(host.state.players.size).toBe(MAX_PLAYERS_PER_ROOM));
  await expect(
    connect(last.idToken).joinById(host.roomId, buildJoinOptions()),
  ).rejects.toBeDefined();

  guests.slice(1).forEach((guest) => guest.send(ClientMessage.SetReady, { ready: true }));
  host.send(ClientMessage.StartMatch);
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(host.state.phase).toBe('lobby');

  guests[0]?.send(ClientMessage.SetReady, { ready: true });
  await vi.waitFor(() => {
    expect([...host.state.players.values()].filter(({ ready }) => ready)).toHaveLength(7);
  });
  host.send(ClientMessage.StartMatch);
  // Every client sees the same match.
  await vi.waitFor(() => {
    for (const room of [host, ...guests]) {
      expect(room.state.phase).not.toBe('lobby');
      const lying = [...room.state.items.values()].map(({ kind }) => kind);
      expect(lying).toEqual(expect.arrayContaining(['fuel', 'scrap', 'wood']));
      expect([...room.state.items.keys()].sort()).toEqual([...host.state.items.keys()].sort());
      expect(room.state.locks.size).toBeGreaterThan(0);
      expect([...room.state.locks.keys()].sort()).toEqual([...host.state.locks.keys()].sort());
      expect(room.state.zombies.size).toBeGreaterThan(0);
    }
  });
  await Promise.all([host, ...guests].map((room) => room.leave()));
});

it('lets the newest connection of an account take over, also when the old one is still open', async () => {
  const [ana, ben] = await Promise.all([signUp('Ana'), signUp('Ben')]);
  const old = await createRoom(ana.idToken);
  const friend = await connect(ben.idToken).joinById<SurvivalState>(old.roomId, buildJoinOptions());
  friend.onMessage('*', () => undefined);
  const [left, told] = [vi.fn(), vi.fn()];
  old.onLeave(left);
  old.onError(told);

  const back = await connect(ana.idToken).joinById<SurvivalState>(old.roomId, buildJoinOptions());
  back.onMessage('*', () => undefined);
  // The old one is told why, so that it does not come back by itself.
  await vi.waitFor(() => expect(left).toHaveBeenCalledTimes(1));
  expect(left.mock.calls[0]?.[0]).toBe(JoinErrorCode.AlreadyInRoom);
  // Also in a message, since the host does not pass on that a connection was closed.
  expect(told.mock.calls[0]?.[0]).toBe(JoinErrorCode.AlreadyInRoom);
  await vi.waitFor(() => {
    expect([...friend.state.players.keys()].sort()).toEqual(
      [back.sessionId, friend.sessionId].sort(),
    );
  });
  expect(friend.state.hostSessionId).toBe(back.sessionId);
  await Promise.all([back.leave(), friend.leave()]);
});

it('lets a player back at once while the old connection still seems open', async () => {
  const player = await signUp('Dozer');
  const room = await createRoom(player.idToken);
  room.reconnection.enabled = false;
  const [left, told] = [vi.fn(), vi.fn()];
  room.onLeave(left);
  room.onError(told);

  // What the SDK does after a drop. A phone cuts off a game in the background without telling the server.
  const address = new URL(room.connection.url ?? '');
  address.searchParams.set('reconnectionToken', room.reconnectionToken.split(':')[1] ?? '');
  const socket = new WebSocket(address);
  const welcomed = vi.fn();
  socket.addEventListener('message', welcomed);
  await vi.waitFor(() => expect(welcomed).toHaveBeenCalled(), { timeout: 2000 });
  await vi.waitFor(() => expect(left).toHaveBeenCalled());
  expect(told.mock.calls[0]?.[0]).toBe(JoinErrorCode.AlreadyInRoom);
  expect(socket.readyState).toBe(WebSocket.OPEN);
  socket.close();
});

it('tells a page that is still open that another one took its place', async () => {
  const player = await signUp('Twice');
  const old = await createRoom(player.idToken);
  const [left, told] = [vi.fn(), vi.fn()];
  old.onLeave(left);
  old.onError(told);
  // What the game does when it is opened a second time.
  const opened = await connect().reconnect<SurvivalState>(old.reconnectionToken);
  opened.onMessage('*', () => undefined);
  opened.send(ClientMessage.Authenticate, { idToken: player.idToken });
  await vi.waitFor(() => expect(left).toHaveBeenCalled());
  expect(told.mock.calls[0]?.[0]).toBe(JoinErrorCode.AlreadyInRoom);
  await opened.leave();
});

it('hides a room from strangers while everyone in it is away', async () => {
  const [ana, ben] = await Promise.all([signUp('Ana'), signUp('Ben')]);
  const quick = (idToken: string) =>
    connect(idToken).joinOrCreate<SurvivalState>(SURVIVAL_ROOM, buildJoinOptions());
  const room = await quick(ana.idToken);
  room.onMessage('*', () => undefined);
  await vi.waitFor(() => expect(room.state.players.size).toBe(1));
  room.reconnection.enabled = false;
  room.connection.close();
  await new Promise((resolve) => setTimeout(resolve, 300));

  const other = await quick(ben.idToken);
  other.onMessage('*', () => undefined);
  expect(other.roomId).not.toBe(room.roomId);
  await other.leave();

  // Whoever knows the code still gets in, and then it is open to everyone again.
  const back = await connect(ana.idToken).joinById<SurvivalState>(room.roomId, buildJoinOptions());
  back.onMessage('*', () => undefined);
  const friend = await quick(ben.idToken);
  friend.onMessage('*', () => undefined);
  expect(friend.roomId).toBe(room.roomId);
  await Promise.all([back.leave(), friend.leave()]);
});

it('gives a player who reloads the page their place back once they prove who they are', async () => {
  const player = await signUp('Reloader');
  const room = await createRoom(player.idToken);
  const { reconnectionToken, sessionId } = room;
  const back = await comeBack(room);
  expect(back.sessionId).toBe(sessionId);

  // Holding the place's token is not enough to play.
  back.send(ClientMessage.StartMatch);
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(back.state.phase).toBe('lobby');
  expect(back.state.players.get(sessionId)?.connected).toBe(false);

  back.send(ClientMessage.Authenticate, { idToken: player.idToken });
  await vi.waitFor(() => expect(back.state.players.get(sessionId)?.connected).toBe(true));
  back.send(ClientMessage.StartMatch);
  await vi.waitFor(() => expect(back.state.phase).not.toBe('lobby'));
  // The old token cannot be used by anyone else.
  await expect(connect().reconnect(reconnectionToken)).rejects.toBeDefined();
  await back.leave();
});

it('refuses to hand a place to another account or to a forged token', async () => {
  const host = await signUp('Host');
  const thief = await signUp('Thief');
  for (const idToken of [thief.idToken, 'not-a-token']) {
    const victim = await signUp('Victim');
    const room = await createRoom(host.idToken);
    const place = await connect(victim.idToken).joinById<SurvivalState>(
      room.roomId,
      buildJoinOptions(),
    );
    place.onMessage('*', () => undefined);
    await vi.waitFor(() => expect(room.state.players.size).toBe(2));

    const stolen = await comeBack(place);
    const [left, told] = [vi.fn(), vi.fn()];
    stolen.onLeave(left);
    stolen.onError(told);
    stolen.send(ClientMessage.Authenticate, { idToken });
    await vi.waitFor(() => expect(left).toHaveBeenCalled(), { timeout: 5000 });
    expect(left.mock.calls[0]?.[0]).toBe(JoinErrorCode.Unauthenticated);
    expect(told.mock.calls[0]?.[0]).toBe(JoinErrorCode.Unauthenticated);
    await vi.waitFor(() => expect(room.state.players.has(place.sessionId)).toBe(false));
    await room.leave();
  }
});

it('gives up a place when whoever came back never says who they are', async () => {
  const player = await signUp('Silent');
  const back = await comeBack(await createRoom(player.idToken));
  const left = vi.fn();
  back.onLeave(left);
  await vi.waitFor(() => expect(left).toHaveBeenCalled(), {
    timeout: (REAUTHENTICATE_SECONDS + 4) * 1000,
    interval: 200,
  });
  expect(left.mock.calls[0]?.[0]).toBe(JoinErrorCode.Unauthenticated);
});

it('saves a finished match for every player exactly once', async () => {
  const player = await signUp('Carla');
  const room = await createRoom(player.idToken);
  room.send(ClientMessage.StartMatch);
  await vi.waitFor(() => expect(room.state.night).toBe(2), { timeout: 15_000, interval: 50 });
  await room.leave();

  const matches = firestore()
    .collection('matchHistory')
    .where('participantUids', 'array-contains', player.uid);
  await vi.waitFor(async () => expect((await matches.get()).size).toBe(1), {
    timeout: 10_000,
    interval: 200,
  });
  const [match] = (await matches.get()).docs;
  expect(match?.data()).toMatchObject({ outcome: 'abandoned', nightsCompleted: 1 });

  const read = async (collection: string) =>
    (await firestore().collection(collection).doc(player.uid).get()).data();
  expect(await read('playerStats')).toMatchObject({ matchesPlayed: 1, nightsSurvived: 1 });
  expect(await read('campaignProgress')).toMatchObject({
    completedNights: [1],
    highestNightSurvived: 1,
  });
  expect((await read('achievements'))?.['unlocked']).toHaveProperty('first_light');
});

it('does not count a repeated save twice and rejects impossible results', async () => {
  const repository = new MatchRepository(firestore());
  const { uid } = await signUp('Dan');
  const result: MatchResult = {
    matchId: crypto.randomUUID(),
    outcome: 'defeat',
    startNight: 1,
    finalNight: 1,
    nightsCompleted: 0,
    durationSeconds: 60,
    zombiesSpawned: 5,
    players: [{ uid, displayName: 'Dan', ...createTally(), zombiesKilled: 5 }],
  };
  await repository.save(result);
  await repository.save(result);
  const stats = await firestore().collection('playerStats').doc(uid).get();
  expect(stats.data()).toMatchObject({ matchesPlayed: 1, zombiesKilled: 5 });

  const impossible = { ...result, matchId: crypto.randomUUID(), zombiesSpawned: 1 };
  await expect(repository.save(impossible)).rejects.toBeInstanceOf(InvalidMatchResultError);
  const saved = await firestore().collection('matchHistory').doc(impossible.matchId).get();
  expect(saved.exists).toBe(false);
});

it('passes voice signals only between two players who both use voice chat', async () => {
  const [ana, ben, cora] = await Promise.all([signUp('Ana'), signUp('Ben'), signUp('Cora')]);
  const host = await createRoom(ana.idToken);
  const join = (idToken: string) =>
    connect(idToken).joinById<SurvivalState>(host.roomId, buildJoinOptions());
  const [friend, third] = await Promise.all([join(ben.idToken), join(cora.idToken)]);
  const heard: Record<string, unknown[]> = { friend: [], third: [] };
  friend.onMessage('*', () => undefined);
  third.onMessage('*', () => undefined);
  friend.onMessage(ServerMessage.VoiceSignal, (message) => heard['friend']?.push(message));
  third.onMessage(ServerMessage.VoiceSignal, (message) => heard['third']?.push(message));
  const call = (number: number): void => {
    // As long as descriptions can be, which must still fit in one message.
    const sdp = 'x'.repeat(MAX_SDP_LENGTH);
    const signal = { type: 'offer', call: number, sdp };
    host.send(ClientMessage.VoiceSignal, { to: friend.sessionId, signal });
  };

  /** Messages of one player arrive in order, so everything the host sent before this has arrived. */
  const settle = async (speaker: boolean): Promise<void> => {
    host.send(ClientMessage.Voice, { microphone: true, speaker });
    await vi.waitFor(() => expect(host.state.players.get(host.sessionId)?.speaker).toBe(speaker));
  };
  await settle(true);
  call(1);
  await settle(false);
  friend.send(ClientMessage.Voice, { microphone: false, speaker: true });
  third.send(ClientMessage.Voice, { microphone: true, speaker: true });
  await vi.waitFor(() => {
    expect(host.state.players.get(friend.sessionId)?.speaker).toBe(true);
    expect(friend.state.players.get(host.sessionId)?.microphone).toBe(true);
  });
  call(2);
  await vi.waitFor(() => expect(heard['friend']).toHaveLength(1));
  expect(heard['friend']?.[0]).toMatchObject({ from: host.sessionId, signal: { call: 2 } });
  expect(heard['third']).toHaveLength(0);

  // The switches stay as they are when the connection drops, and nobody is called in the meantime.
  const back = await comeBack(friend);
  back.onMessage(ServerMessage.VoiceSignal, (message) => heard['friend']?.push(message));
  call(3);
  await settle(true);
  expect(back.state.players.get(friend.sessionId)?.speaker).toBe(true);
  back.send(ClientMessage.Authenticate, { idToken: ben.idToken });
  await vi.waitFor(() => expect(host.state.players.get(friend.sessionId)?.connected).toBe(true));
  call(4);
  await vi.waitFor(() => expect(heard['friend']).toHaveLength(2));
  expect(heard['friend']?.[1]).toMatchObject({ signal: { call: 4 } });
  await Promise.all([host.leave(), back.leave(), third.leave()]);
});
