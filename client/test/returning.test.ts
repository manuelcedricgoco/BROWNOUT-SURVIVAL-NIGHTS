import { MatchMakeError, type Room } from '@colyseus/sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JoinErrorCode } from '@brownout/shared';
import { comeBack } from '../src/multiplayer/comeBack';
import { findHeldSeat, holdSeat, releaseSeat } from '../src/multiplayer/heldSeat';
import {
  describeLeave,
  dropConnection,
  obeyEnding,
  type SurvivalRoomConnection,
} from '../src/multiplayer/NetworkClient';

const SEAT = { uid: 'ana', token: 'ABC234:one', roomId: 'ABC234' };

describe('the place in a room', () => {
  const stored = new Map<string, string>();
  beforeEach(() => {
    stored.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
  });

  it('is remembered after the app was closed, for the account it belongs to', () => {
    holdSeat(SEAT);
    expect(findHeldSeat('ana')).toEqual(SEAT);
    expect(findHeldSeat('ben')).toBeNull();
    releaseSeat();
    expect(findHeldSeat('ana')).toBeNull();
  });

  it('is not given up by an older page whose place a newer one took over', () => {
    holdSeat({ ...SEAT, token: 'ABC234:two' });
    releaseSeat(SEAT.token);
    expect(findHeldSeat('ana')?.token).toBe('ABC234:two');
    releaseSeat('ABC234:two');
    expect(findHeldSeat('ana')).toBeNull();
  });

  it('ignores what does not look like one', () => {
    stored.set('brownout.seat', '{"uid":"ana","token":"ABC234:one"}');
    expect(findHeldSeat('ana')).toBeNull();
    stored.set('brownout.seat', 'nonsense');
    expect(findHeldSeat('ana')).toBeNull();
  });
});

describe('coming back', () => {
  const leavePlace = vi.fn();
  const leaveOther = vi.fn();
  const place = { leave: leavePlace } as unknown as SurvivalRoomConnection;
  const other = { leave: leaveOther } as unknown as SurvivalRoomConnection;
  const wait = vi.fn((_milliseconds: number) => Promise.resolve());
  const never = () => false;
  const offline = () => Promise.reject(new TypeError('Failed to fetch'));

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('document', { visibilityState: 'visible' });
  });

  it('takes the held place first, which keeps everything as it was', async () => {
    const join = vi.fn();
    const network = { resume: vi.fn(() => Promise.resolve(place)), join };
    expect(await comeBack(network, SEAT, never, wait)).toBe(place);
    expect(network.resume).toHaveBeenCalledWith(SEAT.token);
    expect(join).not.toHaveBeenCalled();
  });

  it('joins with the code once the place is gone', async () => {
    const network = {
      resume: () => Promise.reject(new MatchMakeError('expired', 524)),
      join: vi.fn(() => Promise.resolve(other)),
    };
    expect(await comeBack(network, SEAT, never, wait)).toBe(other);
    expect(network.join).toHaveBeenCalledWith({ mode: 'code', code: 'ABC234' });
  });

  it('keeps trying while there is no network', async () => {
    let attempts = 0;
    const network = {
      resume: offline,
      join: () => (++attempts < 4 ? offline() : Promise.resolve(other)),
    };
    expect(await comeBack(network, SEAT, never, wait)).toBe(other);
    expect(wait).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['the room is gone', 522],
    ['the client is too old', JoinErrorCode.OutdatedClient],
  ])('gives up when %s', async (_name, code) => {
    const network = { resume: offline, join: () => Promise.reject(new MatchMakeError('no', code)) };
    expect(await comeBack(network, SEAT, never, wait)).toBeNull();
    expect(wait).not.toHaveBeenCalled();
  });

  it('waits for a server that is starting or cannot reach Firebase', async () => {
    const answers = [502, JoinErrorCode.Unavailable];
    const network = {
      resume: offline,
      join: () => {
        const code = answers.shift();
        return code ? Promise.reject(new MatchMakeError('later', code)) : Promise.resolve(other);
      },
    };
    expect(await comeBack(network, SEAT, never, wait)).toBe(other);
  });

  it('does not wait for a place whose old connection still seems open', async () => {
    let arrive = (_room: SurvivalRoomConnection): void => undefined;
    const network = {
      resume: () => new Promise<SurvivalRoomConnection>((resolve) => (arrive = resolve)),
      join: () => Promise.resolve(other),
    };
    expect(await comeBack(network, SEAT, never, wait)).toBe(other);
    // It may still come through, but the player is in already.
    arrive(place);
    await Promise.resolve();
    await Promise.resolve();
    expect(leavePlace).toHaveBeenCalled();
    expect(leaveOther).not.toHaveBeenCalled();
  });

  it('waits while nobody looks, or it would take the place from the page that is played on', async () => {
    let look = (): void => undefined;
    const seen = vi.fn(() => new Promise<void>((resolve) => (look = resolve)));
    const network = { resume: vi.fn(offline), join: vi.fn(() => Promise.resolve(other)) };
    const coming = comeBack(network, SEAT, never, wait, seen);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(network.resume).not.toHaveBeenCalled();
    look();
    expect(await coming).toBe(other);
  });

  it('stops when the player no longer wants to', async () => {
    let stopped = false;
    const network = { resume: offline, join: offline };
    wait.mockImplementationOnce(() => {
      stopped = true;
      return Promise.resolve();
    });
    expect(await comeBack(network, SEAT, () => stopped, wait)).toBeNull();
    expect(wait).toHaveBeenCalledTimes(1);
  });
});

it('does not wait for a dead connection to say goodbye', () => {
  const close = vi.fn();
  const room = (isOpen: boolean) => ({ connection: { isOpen, close } }) as unknown as Room;
  // Without this code the browser waits for an answer that never comes, for a minute or more.
  dropConnection(room(true));
  expect(close).toHaveBeenLastCalledWith(4010);
  // An attempt that has not connected yet ends at once by itself.
  dropConnection(room(false));
  expect(close).toHaveBeenLastCalledWith();
});

it('ends a connection itself once the server said why, since the host keeps back the goodbye', () => {
  const close = vi.fn();
  let tell = (_code: number): void => undefined;
  const onError = (listener: typeof tell): void => void (tell = listener);
  obeyEnding({ connection: { close }, onError } as unknown as SurvivalRoomConnection);
  for (const code of [JoinErrorCode.AlreadyInRoom, JoinErrorCode.Unauthenticated, 4010]) {
    tell(code);
    expect(close).toHaveBeenLastCalledWith(code);
  }
  // The place that the token names is gone.
  tell(524);
  expect(close).toHaveBeenLastCalledWith(4003);
  close.mockClear();
  // A message the server could not read ends nothing.
  tell(4217);
  expect(close).not.toHaveBeenCalled();
});

it('does not let an old page take the place back from the page that took it', () => {
  // The place was given to a page that had its token, or that joined with the code.
  const taken = describeLeave(4002, 'ABC234');
  expect(taken.lost).toBeUndefined();
  expect(taken.notice).toContain('ABC234');
  expect(describeLeave(JoinErrorCode.AlreadyInRoom, 'ABC234').lost).toBeUndefined();
  // The place was given up, the login was not accepted, or the server restarted.
  for (const code of [4003, JoinErrorCode.Unauthenticated, 4001]) {
    expect(describeLeave(code, 'ABC234')).toEqual({ lost: true });
  }
});
