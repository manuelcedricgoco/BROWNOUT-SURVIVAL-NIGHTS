import type { Server } from '@colyseus/core';
import { getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  buildJoinOptions,
  ClientMessage,
  DELETED_PLAYER_NAME,
  ServerMessage,
  SURVIVAL_ROOM,
  type MatchResult,
  type SurvivalState,
  type VoiceLimits,
} from '@brownout/shared';
import { AccountRepository } from '../../src/database/AccountRepository.js';
import { MatchRepository } from '../../src/database/MatchRepository.js';
import { createTally } from '../../src/players/PlayerSession.js';
import { connect, firestore, ORIGIN, signUp, startServer } from './helpers.js';

const PORT = 25_672;
const DELETE_URL = `http://127.0.0.1:${PORT}/account/delete`;

let server: Server;

beforeAll(async () => {
  server = await startServer({ port: PORT, timeScale: 60 });
});

afterAll(() => server.gracefullyShutdown(false));

type Account = Awaited<ReturnType<typeof signUp>>;

/** Joins a room, or opens one, and follows what the server says about voice chat. */
async function enter(account: Account, code?: string) {
  const client = connect(account.idToken);
  const options = buildJoinOptions({ startNight: 1, isPrivate: true });
  const room = await (code === undefined
    ? client.create<SurvivalState>(SURVIVAL_ROOM, options)
    : client.joinById<SurvivalState>(code, options));
  const heard: { limits: VoiceLimits | null; signals: unknown[]; reported: unknown[] } = {
    limits: null,
    signals: [],
    reported: [],
  };
  room.onMessage('*', () => undefined);
  room.onMessage(ServerMessage.VoiceLimits, (limits: VoiceLimits) => (heard.limits = limits));
  room.onMessage(ServerMessage.VoiceSignal, (signal) => heard.signals.push(signal));
  room.onMessage(ServerMessage.Reported, (answer) => heard.reported.push(answer));
  await vi.waitFor(() => expect(heard.limits).not.toBeNull());
  return { room, heard };
}

const read = async (collection: string, id: string) =>
  (await firestore().collection(collection).doc(id).get()).data();

describe('blocking', () => {
  it('stops signals both ways at once and still does in the next room', async () => {
    const [ana, ben] = await Promise.all([signUp('Ana'), signUp('Ben')]);
    const host = await enter(ana);
    const guest = await enter(ben, host.room.roomId);
    const pair = [host, guest] as const;
    for (const { room } of pair) {
      room.send(ClientMessage.Voice, { microphone: true, speaker: true });
    }
    await vi.waitFor(() => {
      expect([...host.room.state.players.values()].map(({ speaker }) => speaker)).toEqual([
        true,
        true,
      ]);
    });
    const call = (): void => {
      const signal = { type: 'hello' };
      host.room.send(ClientMessage.VoiceSignal, { to: guest.room.sessionId, signal });
      guest.room.send(ClientMessage.VoiceSignal, { to: host.room.sessionId, signal });
    };
    call();
    await vi.waitFor(() => expect(pair.map(({ heard }) => heard.signals.length)).toEqual([1, 1]));

    host.room.send(ClientMessage.Block, { sessionId: guest.room.sessionId, on: true });
    await vi.waitFor(() => {
      expect(host.heard.limits).toEqual({
        blocked: [guest.room.sessionId],
        apart: [guest.room.sessionId],
      });
      // Not told that it was a block, let alone whose.
      expect(guest.heard.limits).toEqual({ blocked: [], apart: [host.room.sessionId] });
    });
    call();
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(pair.map(({ heard }) => heard.signals.length)).toEqual([1, 1]);
    await vi.waitFor(async () =>
      expect(await read('blocks', ana.uid)).toEqual({ uids: [ben.uid] }),
    );
    await Promise.all(pair.map(({ room }) => room.leave()));

    const again = await enter(ben);
    const later = await enter(ana, again.room.roomId);
    expect(later.heard.limits?.blocked).toEqual([again.room.sessionId]);
    await vi.waitFor(() => expect(again.heard.limits?.apart).toEqual([later.room.sessionId]));
    expect(JSON.stringify([later.heard, again.heard])).not.toContain(ben.uid);

    later.room.send(ClientMessage.Block, { sessionId: again.room.sessionId, on: false });
    await vi.waitFor(async () => expect(await read('blocks', ana.uid)).toEqual({ uids: [] }));
    await Promise.all([again, later].map(({ room }) => room.leave()));
  });
});

describe('reporting', () => {
  it('saves one report, also about somebody who left, and says so', async () => {
    const [ana, ben] = await Promise.all([signUp('Ana'), signUp('Rude name')]);
    const host = await enter(ana);
    const guest = await enter(ben, host.room.roomId);
    const { sessionId } = guest.room;
    await guest.room.leave();
    host.room.send(ClientMessage.Report, { sessionId, reason: 'name' });
    await vi.waitFor(() => expect(host.heard.reported).toEqual([{ sessionId, saved: true }]));
    host.room.send(ClientMessage.Report, { sessionId, reason: 'voice' });
    await new Promise((resolve) => setTimeout(resolve, 200));

    const reports = await firestore()
      .collection('reports')
      .where('reportedUid', '==', ben.uid)
      .get();
    expect(reports.docs.map((entry) => entry.data())).toEqual([
      expect.objectContaining({
        reason: 'name',
        reporterUid: ana.uid,
        reportedName: 'Rude name',
        roomCode: host.room.roomId,
      }),
    ]);
    await host.room.leave();
  });
});

describe('deleting an account', () => {
  const remove = (idToken?: string, origin = ORIGIN): Promise<Response> =>
    fetch(DELETE_URL, {
      method: 'POST',
      headers: {
        Origin: origin,
        ...(idToken !== undefined && { Authorization: `Bearer ${idToken}` }),
      },
    });

  const match = (players: { uid: string; displayName: string }[]): MatchResult => ({
    matchId: crypto.randomUUID(),
    outcome: 'defeat',
    startNight: 1,
    finalNight: 1,
    nightsCompleted: 0,
    durationSeconds: 60,
    zombiesSpawned: 5,
    players: players.map((player) => ({ ...player, ...createTally() })),
  });

  it('leaves nothing behind that says who the player was', async () => {
    const [ana, ben] = await Promise.all([signUp('Ana'), signUp('Ben')]);
    const matches = new MatchRepository(firestore());
    const played = match([
      { uid: ana.uid, displayName: 'Ana' },
      { uid: ben.uid, displayName: 'Ben' },
    ]);
    await matches.save(played);
    await Promise.all([
      firestore()
        .collection('blocks')
        .doc(ana.uid)
        .set({ uids: ['somebody'] }),
      firestore()
        .collection('blocks')
        .doc(ben.uid)
        .set({ uids: [ana.uid, 'somebody'] }),
      firestore().collection('reports').doc(`${ana.uid}-1`).set({ reporterUid: ana.uid }),
      firestore().collection('reports').doc(`${ana.uid}-2`).set({ reportedUid: ana.uid }),
    ]);

    expect((await remove(ana.idToken)).status).toBe(204);

    const everything: string[] = [];
    for (const collection of await firestore().listCollections()) {
      for (const entry of (await collection.get()).docs) {
        everything.push(`${entry.ref.path} ${JSON.stringify(entry.data())}`);
      }
    }
    expect(everything.filter((text) => text.includes(ana.uid))).toEqual([]);
    await expect(getAuth(getApp()).getUser(ana.uid)).rejects.toMatchObject({
      code: 'auth/user-not-found',
    });

    // The other player keeps everything of theirs, and the match.
    const history = await read('matchHistory', played.matchId);
    expect(history?.['participantUids']).toEqual([ben.uid]);
    expect(history?.['players']).toMatchObject([
      { uid: '', displayName: DELETED_PLAYER_NAME },
      { uid: ben.uid, displayName: 'Ben' },
    ]);
    expect(await read('playerStats', ben.uid)).toMatchObject({ matchesPlayed: 1 });
    expect(await read('blocks', ben.uid)).toEqual({ uids: ['somebody'] });
  });

  it('is not undone by a match that ends afterwards', async () => {
    const [ana, ben] = await Promise.all([signUp('Ana'), signUp('Ben')]);
    await new AccountRepository(firestore()).delete(ana.uid);
    const played = match([
      { uid: ana.uid, displayName: 'Ana' },
      { uid: ben.uid, displayName: 'Ben' },
    ]);
    await new MatchRepository(firestore()).save(played);
    expect(await read('playerStats', ana.uid)).toBeUndefined();
    expect(await read('campaignProgress', ana.uid)).toBeUndefined();
    const history = await read('matchHistory', played.matchId);
    expect(JSON.stringify(history)).not.toContain(ana.uid);
    expect(history?.['players']).toHaveLength(2);
    expect(await read('playerStats', ben.uid)).toMatchObject({ matchesPlayed: 1 });
  });

  it('works through more matches than fit in one go', async () => {
    const [ana, ben] = await Promise.all([signUp('Ana'), signUp('Ben')]);
    const batch = firestore().batch();
    for (let index = 0; index < 230; index += 1) {
      batch.set(firestore().collection('matchHistory').doc(`many-${index}`), {
        participantUids: [ana.uid, ben.uid],
        players: [{ uid: ana.uid, displayName: 'Ana' }],
      });
    }
    await batch.commit();
    await new AccountRepository(firestore()).delete(ana.uid);
    const history = firestore().collection('matchHistory');
    const left = await history.where('participantUids', 'array-contains', ana.uid).get();
    const kept = await history.where('participantUids', 'array-contains', ben.uid).get();
    expect([left.size, kept.size]).toEqual([0, 230]);
  });

  it('refuses strangers and touches nothing', async () => {
    const player = await signUp('Keeper');
    expect((await remove()).status).toBe(401);
    expect((await remove('not-a-token')).status).toBe(401);
    expect(await read('users', player.uid)).toMatchObject({ displayName: 'Keeper' });
  });

  it('can be called from the site and from no other', async () => {
    const preflight = (origin: string) =>
      fetch(DELETE_URL, { method: 'OPTIONS', headers: { Origin: origin } });
    const own = await preflight(ORIGIN);
    expect(own.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(own.headers.get('access-control-allow-headers')).toContain('Authorization');
    expect(own.headers.get('access-control-allow-methods')).toContain('POST');
    // The browser also looks at the answer itself.
    const answer = await remove('not-a-token');
    expect(answer.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    const other = await preflight('https://evil.example');
    expect(other.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });
});
