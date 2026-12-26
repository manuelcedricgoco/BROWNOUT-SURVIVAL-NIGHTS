import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServerMessage, type VoiceLimits } from '@brownout/shared';
import { acceptTerms, hasAcceptedTerms, TERMS_VERSION } from '../src/game/terms';
import { AccountError, deleteAccount } from '../src/multiplayer/deleteAccount';
import {
  BLOCKED_NAME,
  followLimits,
  hasBlocked,
  hideBlocked,
  mayTalk,
  shownName,
} from '../src/multiplayer/blocking';
import { listPeople, type Person } from '../src/ui/people';

type Handler = (limits: VoiceLimits) => void;

/** A room that only listens. Returns what lets the server say something in it. */
function enter(): Handler {
  const handlers = new Map<string, Handler>();
  followLimits({
    onMessage: (type: string, handler: Handler) => handlers.set(type, handler),
  } as unknown as Parameters<typeof followLimits>[0]);
  const handler = handlers.get(ServerMessage.VoiceLimits);
  if (!handler) throw new Error('Nobody listens');
  return handler;
}

describe('blocked players', () => {
  it('have no voice and no name, but only for whoever blocked them', () => {
    const tell = enter();
    expect(mayTalk('ben')).toBe(true);
    expect(shownName('ben', { displayName: 'Rude' })).toBe('Rude');

    tell({ blocked: ['ben'], apart: ['ben', 'cora'] });
    expect([mayTalk('ben'), mayTalk('cora'), mayTalk('dan')]).toEqual([false, false, true]);
    expect([hasBlocked('ben'), hasBlocked('cora')]).toEqual([true, false]);
    expect(shownName('ben', { displayName: 'Rude' })).toBe(BLOCKED_NAME);
    // Cora blocked this player. That is hers to know, so nothing looks different.
    expect(shownName('cora', { displayName: 'Cora' })).toBe('Cora');
  });

  it('are forgotten with the room, because the next one says it again', () => {
    enter()({ blocked: ['ben'], apart: ['ben'] });
    enter();
    expect(mayTalk('ben')).toBe(true);
  });

  it('have no name in the results either, which come without session IDs', () => {
    enter()({ blocked: ['ben'], apart: ['ben'] });
    const names = new Map([
      ['ben', 'Rude'],
      ['cora', 'Cora'],
    ]);
    const players = [{ displayName: 'Rude' }, { displayName: 'Cora' }];
    expect(hideBlocked(players, names)).toEqual([
      { displayName: BLOCKED_NAME },
      { displayName: 'Cora' },
    ]);
  });
});

describe('the list of players', () => {
  const people = new Map<string, Person>();
  const here = (...ids: string[]) => new Map(ids.map((id) => [id, { displayName: `${id}!` }]));
  beforeEach(() => people.clear());

  it('has everybody but oneself, and keeps who left', () => {
    expect(listPeople(people, here('me', 'ben', 'cora'), 'me')).toEqual([
      { id: 'ben', name: 'ben!', left: false },
      { id: 'cora', name: 'cora!', left: false },
    ]);
    expect(listPeople(people, here('me', 'cora'), 'me')).toEqual([
      { id: 'cora', name: 'cora!', left: false },
      { id: 'ben', name: 'ben!', left: true },
    ]);
  });

  it('shows who came back with another session only once', () => {
    listPeople(people, here('me', 'ben'), 'me');
    listPeople(people, here('me'), 'me');
    const back = new Map([['ben2', { displayName: 'ben!' }]]);
    expect(listPeople(people, back, 'me')).toEqual([{ id: 'ben2', name: 'ben!', left: false }]);
  });
});

describe('the terms', () => {
  const storage = new Map<string, string>();
  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('are asked for once, and again when they change', () => {
    expect(hasAcceptedTerms()).toBe(false);
    acceptTerms();
    expect(hasAcceptedTerms()).toBe(true);
    for (const key of storage.keys()) storage.set(key, 'an older version');
    expect(hasAcceptedTerms()).toBe(false);
  });

  it('do not lock out a browser that stores nothing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('private browsing');
      },
    });
    acceptTerms();
    expect(hasAcceptedTerms()).toBe(true);
  });
});

describe('deleting the account', () => {
  const answer = (status: number) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status }))),
    );
  afterEach(() => vi.unstubAllGlobals());

  it('asks the game server, with the token where it is not logged', async () => {
    answer(204);
    await deleteAccount('wss://play.example/', 'token');
    expect(fetch).toHaveBeenCalledWith('https://play.example/account/delete', {
      method: 'POST',
      headers: { Authorization: 'Bearer token' },
    });
  });

  it.each([401, 403, 404, 503])('does not take %i for a yes', async (status) => {
    answer(status);
    await expect(deleteAccount('ws://server', 'token')).rejects.toBeInstanceOf(AccountError);
  });
});

describe('the pages for the store', () => {
  const read = (name: string): string =>
    readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');
  const pages = ['privacy.html', 'terms.html', 'delete-account.html'] as const;

  it.each(pages)('%s stands alone, names the game and leads back to it', (name) => {
    const page = read(name);
    expect(page).toContain('BROWNOUT: SURVIVAL NIGHTS');
    expect(page).toContain('name="viewport"');
    expect(page).toMatch(/href="\/"/);
    // The Content Security Policy allows no script inside a page, and none is needed.
    expect(page).not.toMatch(/<script|onclick=/);
    for (const [, target = ''] of page.matchAll(/(?:href|src)="(\/[^"#]*)/g)) {
      if (target !== '/') expect(() => read(target.slice(1))).not.toThrow();
    }
  });

  it('have one address to write to', () => {
    const contacts = pages.map(
      (name) => /<span class="contact">(.*?)<\/span>/.exec(read(name))?.[1],
    );
    expect(contacts[0]).toBeTruthy();
    expect(new Set(contacts).size).toBe(1);
  });

  it('have the date that players agreed to', () => {
    const [year, month, day] = TERMS_VERSION.split('-').map(Number);
    const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day)).toLocaleDateString('en-US', {
      dateStyle: 'long',
      timeZone: 'UTC',
    });
    for (const name of ['privacy.html', 'terms.html']) expect(read(name)).toContain(date);
  });
});
