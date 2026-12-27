import { MatchMakeError } from '@colyseus/sdk';
import { beforeEach, expect, it, vi } from 'vitest';
import { ClientMessage, JoinErrorCode, PlayerState, SurvivalState } from '@brownout/shared';
import { checkServerUrl } from '../src/game/config';
import { describeJoinError, followState, NetworkClient } from '../src/multiplayer/NetworkClient';

const server = vi.hoisted(() => ({
  /** What the server thinks of a token. */
  accepts: (_authorization: string): number | null => null,
  joined: [] as string[],
  sent: [] as unknown[],
}));

vi.mock('@colyseus/sdk', () => {
  class MatchMakeError extends Error {
    constructor(
      message: string,
      readonly code: number,
    ) {
      super(message);
    }
  }
  const room = () => ({
    reconnection: { minUptime: 5000, maxRetries: 15 },
    onMessage: () => undefined,
    onError: () => undefined,
    send: (type: string, payload: unknown) => server.sent.push([type, payload]),
  });
  class Client {
    constructor(
      _url: string,
      private readonly options?: { headers: { Authorization: string } },
    ) {}
    joinOrCreate(): Promise<unknown> {
      const authorization = this.options?.headers.Authorization ?? '';
      server.joined.push(authorization);
      const refusal = server.accepts(authorization);
      return refusal === null
        ? Promise.resolve(room())
        : Promise.reject(new MatchMakeError('Refused', refusal));
    }
    reconnect(): Promise<unknown> {
      return Promise.resolve(room());
    }
  }
  return { Client, MatchMakeError };
});

const getIdToken = vi.fn((refresh?: boolean) => Promise.resolve(refresh ? 'new' : 'old'));
const network = new NetworkClient('ws://server', getIdToken);

beforeEach(() => {
  server.accepts = () => null;
  server.joined = [];
  server.sent = [];
  getIdToken.mockClear();
});

it('gets a new token once when the server refuses the old one', async () => {
  server.accepts = (token) => (token === 'Bearer new' ? null : JoinErrorCode.Unauthenticated);
  await network.join({ mode: 'quick', startNight: 1 });
  expect(server.joined).toEqual(['Bearer old', 'Bearer new']);

  server.joined = [];
  server.accepts = () => JoinErrorCode.Unauthenticated;
  await expect(network.join({ mode: 'quick', startNight: 1 })).rejects.toBeInstanceOf(
    MatchMakeError,
  );
  expect(server.joined).toHaveLength(2);
});

it('does not repeat a refusal that a new token cannot change', async () => {
  server.accepts = () => JoinErrorCode.Forbidden;
  await expect(network.join({ mode: 'quick', startNight: 9 })).rejects.toBeInstanceOf(
    MatchMakeError,
  );
  expect(server.joined).toHaveLength(1);
});

it('tells a server that is still starting apart from a room that is gone', () => {
  expect(describeJoinError(new MatchMakeError('Bad Gateway', 502))).toContain('not ready yet');
  expect(describeJoinError(new MatchMakeError('seat', 522))).toContain('That room is full');
  expect(describeJoinError(new MatchMakeError('Sign in to play.', 4401))).toBe('Sign in to play.');
  // What the SDK throws when the request itself fails.
  const failed = new MatchMakeError('Failed to fetch', undefined as unknown as number);
  expect(describeJoinError(failed)).toContain('Cannot reach');
  expect(describeJoinError(new TypeError('Failed to fetch'))).toContain('Cannot reach');
});

it('wakes the server over the same address and ignores failure', () => {
  const request = vi.fn(() => Promise.reject(new TypeError('offline')));
  vi.stubGlobal('fetch', request);
  new NetworkClient('wss://game.example/', getIdToken).wake();
  expect(request).toHaveBeenCalledWith('https://game.example/health', { mode: 'no-cors' });
  vi.unstubAllGlobals();
});

it('explains a server address that browsers would block', () => {
  expect(checkServerUrl('ws://localhost:2567', 'http:')).toBe('ws://localhost:2567');
  expect(checkServerUrl('wss://game.example', 'https:')).toBe('wss://game.example');
  expect(() => checkServerUrl('ws://game.example', 'https:')).toThrow('wss://');
  expect(() => checkServerUrl('game.example', 'https:')).toThrow('full address');
  expect(() => checkServerUrl('game.example:2567', 'https:')).toThrow('full address');
});

it('proves who is coming back after a page reload', async () => {
  const room = await network.resume('room:token');
  expect(server.sent).toEqual([[ClientMessage.Authenticate, { idToken: 'old' }]]);
  expect(room.reconnection.minUptime).toBe(0);
});

it('sees a state that arrived while the game was still loading, and every later one', () => {
  const state = new SurvivalState();
  state.players.set('me', new PlayerState());
  const listeners: ((state: SurvivalState) => void)[] = [];
  const onStateChange = (listener: (state: SurvivalState) => void) => listeners.push(listener);
  const seen = vi.fn();
  followState({ state, onStateChange } as unknown as Parameters<typeof followState>[0], seen);
  // Alone in the lobby nothing changes, so there may never be a second one.
  expect(seen).toHaveBeenCalledExactlyOnceWith(state);
  listeners.forEach((listener) => listener(state));
  expect(seen).toHaveBeenCalledTimes(2);
});

it('waits for the first state when there is none yet', () => {
  const seen = vi.fn();
  const room = { state: undefined, onStateChange: vi.fn() };
  followState(room as unknown as Parameters<typeof followState>[0], seen);
  expect(seen).not.toHaveBeenCalled();
  expect(room.onStateChange).toHaveBeenCalledWith(seen);
});
