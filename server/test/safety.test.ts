import { beforeEach, describe, expect, it, vi } from 'vitest';
import { blockSchema, REPORT_REASONS, reportSchema } from '@brownout/shared';
import { deleteAccount, FRESH_LOGIN_SECONDS } from '../src/networking/deleteAccount.js';
import { MAX_BLOCK_CHANGES, Safety } from '../src/players/Safety.js';

describe('blocking', () => {
  let safety: Safety;
  beforeEach(() => {
    safety = new Safety('match-1', 'ABCDEF');
    safety.join({ sessionId: 'ana', uid: 'uid-ana', displayName: 'Ana', blocked: [] });
    safety.join({ sessionId: 'ben', uid: 'uid-ben', displayName: 'Ben', blocked: [] });
    safety.join({ sessionId: 'cora', uid: 'uid-cora', displayName: 'Cora', blocked: [] });
  });

  it('ends voice in both directions, and only between the two', () => {
    expect(safety.mayTalk('ana', 'ben')).toBe(true);
    expect(safety.block('ana', 'ben', true)).toEqual({
      uid: 'uid-ana',
      other: 'uid-ben',
      on: true,
    });
    expect(safety.mayTalk('ana', 'ben')).toBe(false);
    expect(safety.mayTalk('ben', 'ana')).toBe(false);
    expect(safety.mayTalk('ana', 'cora')).toBe(true);
  });

  it('tells only the one who blocked that it was them, and nobody a UID', () => {
    safety.block('ana', 'ben', true);
    expect(safety.limitsOf('ana')).toEqual({ blocked: ['ben'], apart: ['ben'] });
    expect(safety.limitsOf('ben')).toEqual({ blocked: [], apart: ['ana'] });
    expect(safety.limitsOf('cora')).toEqual({ blocked: [], apart: [] });
    expect(JSON.stringify(safety.limitsOf('ana'))).not.toContain('uid');
  });

  it('can be taken back, but not by the other side', () => {
    safety.block('ana', 'ben', true);
    safety.block('ben', 'ana', false);
    expect(safety.mayTalk('ana', 'ben')).toBe(false);
    safety.block('ana', 'ben', false);
    expect(safety.mayTalk('ana', 'ben')).toBe(true);
  });

  it('still holds in a later room and after coming back with another session', () => {
    const later = new Safety('match-2', 'GHJKLM');
    later.join({ sessionId: 'a', uid: 'uid-ana', displayName: 'Ana', blocked: ['uid-ben'] });
    later.join({ sessionId: 'b', uid: 'uid-ben', displayName: 'Ben', blocked: [] });
    later.join({ sessionId: 'b2', uid: 'uid-ben', displayName: 'Ben', blocked: [] });
    expect(later.mayTalk('b', 'a')).toBe(false);
    expect(later.mayTalk('b2', 'a')).toBe(false);
    expect(later.limitsOf('a').blocked).toEqual(['b', 'b2']);
  });

  it('survives leaving and coming back before the block was saved', () => {
    safety.block('ana', 'ben', true);
    safety.join({ sessionId: 'ana2', uid: 'uid-ana', displayName: 'Ana', blocked: [] });
    expect(safety.mayTalk('ana2', 'ben')).toBe(false);
  });

  it('refuses oneself, strangers and repetitions, which would only cost writes', () => {
    expect(safety.block('ana', 'ana', true)).toBeNull();
    expect(safety.block('ana', 'nobody', true)).toBeNull();
    expect(safety.block('nobody', 'ana', true)).toBeNull();
    expect(safety.block('ana', 'ben', false)).toBeNull();
    safety.block('ana', 'ben', true);
    expect(safety.block('ana', 'ben', true)).toBeNull();
  });

  it('stops somebody who switches back and forth to use up the database', () => {
    let writes = 0;
    for (let index = 0; index < MAX_BLOCK_CHANGES * 3; index += 1) {
      if (safety.block('ana', 'ben', index % 2 === 0)) writes += 1;
    }
    expect(writes).toBe(MAX_BLOCK_CHANGES);
    expect(safety.block('cora', 'ben', true)).not.toBeNull();
  });
});

describe('reporting', () => {
  let safety: Safety;
  beforeEach(() => {
    safety = new Safety('match-1', 'ABCDEF');
    safety.join({ sessionId: 'ana', uid: 'uid-ana', displayName: 'Ana', blocked: [] });
    safety.join({ sessionId: 'ben', uid: 'uid-ben', displayName: 'Bad name', blocked: [] });
  });

  it('says who, about whom, why and where', () => {
    expect(safety.report('ana', 'ben', 'name')).toEqual({
      matchId: 'match-1',
      roomCode: 'ABCDEF',
      reason: 'name',
      reporterUid: 'uid-ana',
      reportedUid: 'uid-ben',
      reportedName: 'Bad name',
    });
  });

  it('counts once for each player, also when one comes back with another session', () => {
    safety.report('ana', 'ben', 'voice');
    safety.reported('uid-ana', 'uid-ben');
    expect(safety.report('ana', 'ben', 'cheating')).toBeNull();
    safety.join({ sessionId: 'ben2', uid: 'uid-ben', displayName: 'Bad name', blocked: [] });
    expect(safety.report('ana', 'ben2', 'voice')).toBeNull();
    expect(safety.report('ben', 'ana', 'voice')).not.toBeNull();
  });

  it('can be tried again when it was not saved', () => {
    expect(safety.report('ana', 'ben', 'voice')).not.toBeNull();
    expect(safety.report('ana', 'ben', 'voice')).not.toBeNull();
  });

  it('refuses oneself and strangers', () => {
    expect(safety.report('ana', 'ana', 'voice')).toBeNull();
    expect(safety.report('ana', 'nobody', 'voice')).toBeNull();
  });

  it('takes only what the messages allow', () => {
    for (const reason of REPORT_REASONS) {
      expect(reportSchema.safeParse({ sessionId: 'ben', reason }).success).toBe(true);
    }
    expect(reportSchema.safeParse({ sessionId: 'ben', reason: 'my own words' }).success).toBe(
      false,
    );
    expect(reportSchema.safeParse({ sessionId: '', reason: 'voice' }).success).toBe(false);
    expect(blockSchema.safeParse({ sessionId: 'ben', on: true }).success).toBe(true);
    expect(blockSchema.safeParse({ sessionId: 'ben' }).success).toBe(false);
  });
});

describe('deleting an account', () => {
  const NOW = 1_800_000_000;
  const services = (signedInAt = NOW) => ({
    verifyPlayer: vi.fn((token: string) =>
      Promise.resolve(token === 'good' ? { uid: 'u1', signedInAt } : null),
    ),
    deleteData: vi.fn(() => Promise.resolve()),
    deleteLogin: vi.fn(() => Promise.resolve()),
  });

  it('deletes the data first and the login last, so a failure can be repeated', async () => {
    const order: string[] = [];
    const given = services();
    given.deleteData.mockImplementation(() => Promise.resolve(void order.push('data')));
    given.deleteLogin.mockImplementation(() => Promise.resolve(void order.push('login')));
    expect(await deleteAccount('good', given, NOW)).toBe(204);
    expect(order).toEqual(['data', 'login']);
    expect(given.deleteData).toHaveBeenCalledWith('u1');
    expect(given.deleteLogin).toHaveBeenCalledWith('u1');
  });

  it('keeps the login when the data could not be deleted', async () => {
    const given = services();
    given.deleteData.mockRejectedValue(new Error('quota'));
    await expect(deleteAccount('good', given, NOW)).rejects.toThrow('quota');
    expect(given.deleteLogin).not.toHaveBeenCalled();
  });

  it('refuses strangers and whoever did not just type their password', async () => {
    const stranger = services();
    expect(await deleteAccount('forged', stranger, NOW)).toBe(401);
    expect(await deleteAccount('', stranger, NOW)).toBe(401);
    const old = services(NOW - FRESH_LOGIN_SECONDS - 1);
    expect(await deleteAccount('good', old, NOW)).toBe(403);
    for (const { deleteData, deleteLogin } of [stranger, old]) {
      expect(deleteData).not.toHaveBeenCalled();
      expect(deleteLogin).not.toHaveBeenCalled();
    }
  });
});
