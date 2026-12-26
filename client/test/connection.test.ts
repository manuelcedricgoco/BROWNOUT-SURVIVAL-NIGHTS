import { describe, expect, it, vi } from 'vitest';
import { isSessionExpired } from '../src/firebase/AuthService';
import { ConnectionMonitor } from '../src/multiplayer/ConnectionMonitor';

function setUp() {
  let now = 0;
  let answer: ((milliseconds: number) => void) | null = null;
  const close = vi.fn();
  const ping = vi.fn((answered: (milliseconds: number) => void) => {
    answer = answered;
  });
  const monitor = new ConnectionMonitor({ ping, close }, () => now);
  return {
    monitor,
    close,
    ping,
    answer: (milliseconds: number) => answer?.(milliseconds),
    /** Passes time the way the match does, with a check twice a second. */
    pass: (seconds: number, online = true) => {
      let state = monitor.check(online);
      for (let step = 0; step < seconds * 2; step += 1) {
        now += 500;
        state = monitor.check(online);
      }
      return state;
    },
    sleep: (seconds: number) => {
      now += seconds * 1000;
    },
  };
}

describe('connection monitor', () => {
  it('measures the round trip while all is well', () => {
    const { monitor, ping, answer, pass } = setUp();
    expect(pass(1)).toBe('good');
    answer(41.6);
    expect(monitor.ping).toBe(42);
    pass(4);
    expect(ping.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('warns about silence and then ends the dead connection once', () => {
    const { close, pass } = setUp();
    expect(pass(4)).toBe('good');
    expect(pass(1)).toBe('unstable');
    expect(close).not.toHaveBeenCalled();
    pass(10);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('warns sooner when the device itself is offline', () => {
    expect(setUp().pass(3, false)).toBe('unstable');
  });

  it('says that the connection is lost until it is back', () => {
    const { monitor, pass } = setUp();
    monitor.dropped();
    expect(monitor.check(true)).toBe('lost');
    pass(10);
    monitor.dropped();
    expect(monitor.check(true)).toBe('lost');
    monitor.restored();
    expect(monitor.check(true)).toBe('good');
  });

  it('gives up on an attempt to reconnect that hangs', () => {
    const { monitor, close, pass } = setUp();
    monitor.dropped();
    pass(4);
    // This attempt failed by itself, so the next one gets its full time.
    monitor.dropped();
    pass(5);
    expect(close).not.toHaveBeenCalled();
    pass(3);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('tries again at once when the player looks at the game again', () => {
    const { monitor, close, pass } = setUp();
    monitor.hurry();
    expect(close).not.toHaveBeenCalled();
    monitor.dropped();
    // Too young to be hanging.
    monitor.hurry();
    expect(close).not.toHaveBeenCalled();
    pass(2);
    monitor.hurry();
    expect(close).toHaveBeenCalledTimes(1);
    // The new attempt gets its full time.
    pass(5);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('does not blame the connection for the time a phone was locked', () => {
    const { monitor, close, pass, sleep } = setUp();
    pass(1);
    sleep(60);
    expect(monitor.check(true)).toBe('good');
    expect(close).not.toHaveBeenCalled();
  });

  it('soon ends a connection that died while a phone was locked', () => {
    const { monitor, close, pass, sleep, answer } = setUp();
    pass(1);
    sleep(60);
    expect(pass(3)).toBe('good');
    pass(2);
    expect(close).toHaveBeenCalledTimes(1);

    // Once it answered it gets the usual patience again.
    monitor.restored();
    pass(1);
    sleep(60);
    pass(1);
    answer(50);
    pass(6);
    expect(close).toHaveBeenCalledTimes(1);
  });
});

it('tells an ended session from a problem that may pass', () => {
  expect(isSessionExpired({ code: 'auth/user-token-expired' })).toBe(true);
  expect(isSessionExpired({ code: 'auth/user-disabled' })).toBe(true);
  expect(isSessionExpired({ code: 'auth/network-request-failed' })).toBe(false);
  expect(isSessionExpired(new Error('offline'))).toBe(false);
  expect(isSessionExpired(null)).toBe(false);
});
