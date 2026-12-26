import { describe, expect, it, vi } from 'vitest';
import {
  buildJoinOptions,
  EMPTY_CAMPAIGN_PROGRESS,
  EMPTY_PLAYER_STATS,
  JoinErrorCode,
  type MatchResult,
} from '@brownout/shared';
import { loadConfig } from '../src/config.js';
import { findNewAchievements } from '../src/database/achievements.js';
import { validateMatchResult } from '../src/database/validateMatchResult.js';
import { authenticate, type AuthenticationServices } from '../src/networking/authenticate.js';
import { isOriginAllowed } from '../src/networking/origins.js';
import { withRetry } from '../src/networking/retry.js';
import { createRoomCode } from '../src/networking/roomCode.js';
import { createTally } from '../src/players/PlayerSession.js';

describe('loadConfig', () => {
  const production = {
    NODE_ENV: 'production',
    FIREBASE_PROJECT_ID: 'real-project',
    ALLOWED_ORIGINS: 'https://play.example/, https://other.example',
    FIREBASE_SERVICE_ACCOUNT_BASE64: 'e30=',
  };

  it('reads a production environment', () => {
    expect(loadConfig({ ...production, GAME_TIME_SCALE: '50' })).toMatchObject({
      allowedOrigins: ['https://play.example', 'https://other.example'],
      usingEmulators: false,
      timeScale: 1,
    });
  });

  it('refuses emulators in production, because they accept unsigned tokens', () => {
    const emulators = {
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
    };
    expect(() => loadConfig({ ...production, ...emulators })).toThrow(/production/);
  });

  it('refuses half-configured emulators and missing production origins', () => {
    expect(() =>
      loadConfig({ FIREBASE_PROJECT_ID: 'demo', FIRESTORE_EMULATOR_HOST: 'localhost:8080' }),
    ).toThrow(/both/);
    expect(() => loadConfig({ ...production, ALLOWED_ORIGINS: '' })).toThrow(/ALLOWED_ORIGINS/);
    expect(() => loadConfig({})).toThrow(/FIREBASE_PROJECT_ID/);
  });

  it.each(['play.example', 'https://play.example/game', '*'])(
    'refuses the origin %j, which no browser would ever send',
    (origin) => {
      expect(() => loadConfig({ ...production, ALLOWED_ORIGINS: origin })).toThrow(origin);
    },
  );

  it('refuses to start in production without credentials for Firebase', () => {
    const missing = { ...production, FIREBASE_SERVICE_ACCOUNT_BASE64: '' };
    expect(() => loadConfig(missing)).toThrow(/FIREBASE_SERVICE_ACCOUNT_BASE64/);
    const file = { ...missing, GOOGLE_APPLICATION_CREDENTIALS: '/secure/key.json' };
    expect(loadConfig(file).isProduction).toBe(true);
  });
});

describe('authenticate', () => {
  const services = (overrides: Partial<AuthenticationServices> = {}): AuthenticationServices => ({
    verifyPlayer: (token) =>
      Promise.resolve(token === 'good' ? { uid: 'u1', signedInAt: 0 } : null),
    loadPlayer: () =>
      Promise.resolve({
        displayName: 'Ana',
        progress: { ...EMPTY_CAMPAIGN_PROGRESS },
        blocked: ['u2'],
      }),
    ...overrides,
  });

  it('admits a verified player with a profile', async () => {
    await expect(authenticate('good', buildJoinOptions(), services())).resolves.toEqual({
      uid: 'u1',
      displayName: 'Ana',
      blocked: ['u2'],
    });
  });

  it.each([undefined, '', 'forged'])('rejects the token %j', async (token) => {
    await expect(authenticate(token, buildJoinOptions(), services())).rejects.toMatchObject({
      code: JoinErrorCode.Unauthenticated,
    });
  });

  it('rejects missing profiles, locked nights, old clients and bad options', async () => {
    const noProfile = services({ loadPlayer: () => Promise.resolve(null) });
    await expect(authenticate('good', buildJoinOptions(), noProfile)).rejects.toMatchObject({
      code: JoinErrorCode.Forbidden,
    });
    const locked = buildJoinOptions({ startNight: 2 });
    await expect(authenticate('good', locked, services())).rejects.toMatchObject({
      code: JoinErrorCode.Forbidden,
    });
    await expect(authenticate('good', { protocolVersion: 0 }, services())).rejects.toMatchObject({
      code: JoinErrorCode.OutdatedClient,
    });
    await expect(authenticate('good', undefined, services())).rejects.toMatchObject({
      code: JoinErrorCode.InvalidOptions,
    });
  });

  it('does not leak internal errors to the player', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = services({ loadPlayer: () => Promise.reject(new Error('secret detail')) });
    await expect(authenticate('good', buildJoinOptions(), broken)).rejects.toMatchObject({
      code: JoinErrorCode.Unavailable,
      message: expect.not.stringContaining('secret') as string,
    });
    log.mockRestore();
  });
});

describe('validateMatchResult', () => {
  const player = {
    ...createTally(),
    uid: 'u1',
    displayName: 'Ana',
    completedNights: [1],
    nightsSurvived: 1,
    highestNightSurvived: 1,
    zombiesKilled: 10,
    secondsPlayed: 200,
  };
  const valid: MatchResult = {
    matchId: 'match-1',
    outcome: 'defeat',
    startNight: 1,
    finalNight: 2,
    nightsCompleted: 1,
    durationSeconds: 240,
    zombiesSpawned: 20,
    players: [player],
  };

  it('accepts a plausible result', () => {
    expect(validateMatchResult(valid)).toEqual([]);
  });

  it.each<[string, Partial<MatchResult>]>([
    ['a night out of range', { finalNight: 9 }],
    ['too many completed nights', { nightsCompleted: 5 }],
    ['an early victory', { outcome: 'victory' }],
    ['an impossibly short match', { durationSeconds: 20 }],
    ['more kills than zombies', { zombiesSpawned: 5 }],
    ['no players', { players: [] }],
    ['a repeated player', { players: [player, player] }],
    ['a negative value', { players: [{ ...player, revives: -1 }] }],
    ['a fractional value', { players: [{ ...player, deaths: 0.5 }] }],
    ['too many nights for a player', { players: [{ ...player, nightsSurvived: 3 }] }],
    ['a highest night never reached', { players: [{ ...player, highestNightSurvived: 7 }] }],
    ['nights that were not played', { players: [{ ...player, completedNights: [3] }] }],
    ['a repeated night', { players: [{ ...player, completedNights: [1, 1], nightsSurvived: 2 }] }],
    ['a path in the match id', { matchId: '../users/u1' }],
  ])('rejects %s', (_name, change) => {
    expect(validateMatchResult({ ...valid, ...change })).not.toEqual([]);
  });
});

describe('findNewAchievements', () => {
  it('returns only what has just been earned', () => {
    const stats = { ...EMPTY_PLAYER_STATS, nightsSurvived: 1, zombiesKilled: 500 };
    const progress = { ...EMPTY_CAMPAIGN_PROGRESS, highestNightSurvived: 1 };
    expect(findNewAchievements(stats, progress, new Set())).toEqual(['first_light', 'undertaker']);
    expect(findNewAchievements(stats, progress, new Set(['first_light']))).toEqual(['undertaker']);
  });
});

describe('isOriginAllowed', () => {
  const config = { allowedOrigins: ['https://play.example'], isProduction: true };

  it('allows only listed browser origins', () => {
    expect(isOriginAllowed('https://play.example', config)).toBe(true);
    expect(isOriginAllowed('https://evil.example', config)).toBe(false);
    expect(isOriginAllowed('null', config)).toBe(false);
    expect(isOriginAllowed(null, config)).toBe(true);
  });
});

describe('createRoomCode', () => {
  it('returns a readable code that no open room uses', async () => {
    const taken: string[] = [];
    const code = await createRoomCode((candidate) => {
      taken.push(candidate);
      return Promise.resolve(taken.length < 3);
    });
    expect(taken).toHaveLength(3);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    await expect(createRoomCode(() => Promise.resolve(true))).rejects.toThrow(/free room code/);
  });
});

describe('withRetry', () => {
  it('retries passing failures but not fatal ones', async () => {
    const flaky = vi.fn().mockRejectedValueOnce(new Error('busy')).mockResolvedValue('saved');
    await expect(withRetry(flaky, { attempts: 3, baseDelayMs: 1 })).resolves.toBe('saved');

    const fatal = vi.fn().mockRejectedValue(new Error('invalid'));
    const options = { attempts: 3, baseDelayMs: 1, isFatal: () => true };
    await expect(withRetry(fatal, options)).rejects.toThrow('invalid');
    expect(fatal).toHaveBeenCalledTimes(1);
  });
});
