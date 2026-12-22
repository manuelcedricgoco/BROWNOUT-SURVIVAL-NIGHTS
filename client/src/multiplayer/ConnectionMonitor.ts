import { RECONNECT_SECONDS } from '@brownout/shared';

const PING_INTERVAL_MS = 2000;
/** Silence that is worth warning about. */
const UNSTABLE_MS = 4500;
/** Silence after which the connection is treated as dead, long before the browser notices. */
const DEAD_MS = 9000;
/** Enough silence when the browser also says the device is offline. */
const OFFLINE_MS = 2500;
/**
 * Time for one attempt to reconnect, including the pause before it. Without a limit, an attempt
 * made while the network was down can hang long after it is back.
 */
const ATTEMPT_MS = 7000;

export type ConnectionState =
  | { readonly status: 'good' | 'unstable' }
  /** `secondsLeft` until the server gives the place away. */
  | { readonly status: 'lost'; readonly secondsLeft: number };

/** The parts of a room this needs, so it can be tested without one. */
export interface MonitoredConnection {
  /** Calls back with the round trip in milliseconds. */
  ping: (answered: (milliseconds: number) => void) => void;
  /** Ends a connection that no longer works, which starts the reconnection. */
  close: () => void;
}

/**
 * Watches the connection from the player's side. Losing Wi-Fi does not close a WebSocket: it simply
 * goes quiet, sometimes for minutes. This notices the silence and gets the reconnection going.
 */
export class ConnectionMonitor {
  /** Round trip in milliseconds, once measured. */
  ping: number | null = null;
  private lastHeardAt: number;
  private lastPingAt = -Infinity;
  private lostAt: number | null = null;
  private attemptAt = 0;
  private closing = false;

  constructor(
    private readonly connection: MonitoredConnection,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.lastHeardAt = now();
  }

  /** Anything that arrives proves the connection works. */
  heard(): void {
    this.lastHeardAt = this.now();
  }

  /** Call when the connection closes, and again whenever an attempt to reconnect fails. */
  dropped(): void {
    this.attemptAt = this.now();
    this.lostAt ??= this.attemptAt;
    this.ping = null;
  }

  restored(): void {
    this.lostAt = null;
    this.closing = false;
    this.lastPingAt = -Infinity;
    this.heard();
  }

  /** Call regularly, also while the page draws nothing. */
  check(online: boolean): ConnectionState {
    const now = this.now();
    if (this.lostAt !== null) {
      if (now - this.attemptAt > ATTEMPT_MS) {
        this.attemptAt = now;
        this.connection.close();
      }
      const waited = (now - this.lostAt) / 1000;
      return { status: 'lost', secondsLeft: Math.max(0, Math.ceil(RECONNECT_SECONDS - waited)) };
    }
    if (now - this.lastPingAt >= PING_INTERVAL_MS) {
      // Timers sleep while a phone is locked. The silence of that time says nothing.
      if (now - this.lastPingAt > PING_INTERVAL_MS * 2) this.heard();
      this.lastPingAt = now;
      this.connection.ping((milliseconds) => {
        this.ping = Math.round(milliseconds);
        this.heard();
      });
    }
    const silence = now - this.lastHeardAt;
    if (silence > DEAD_MS && !this.closing) {
      this.closing = true;
      this.connection.close();
    }
    return { status: silence > (online ? UNSTABLE_MS : OFFLINE_MS) ? 'unstable' : 'good' };
  }
}
