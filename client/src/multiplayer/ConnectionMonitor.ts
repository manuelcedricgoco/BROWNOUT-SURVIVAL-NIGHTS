const PING_INTERVAL_MS = 2000;
/** Silence that is worth warning about. */
const UNSTABLE_MS = 4500;
/** Silence after which the connection is treated as dead, long before the browser notices. */
const DEAD_MS = 9000;
/** The same right after the phone was locked or showed another app, when it often is dead already. */
const WOKEN_DEAD_MS = 4000;
/** Enough silence when the browser also says the device is offline. */
const OFFLINE_MS = 2500;
/**
 * Time for one attempt to reconnect, including the pause before it. Without a limit, an attempt
 * made while the network was down can hang long after it is back.
 */
const ATTEMPT_MS = 7000;
/** An attempt younger than this may still be about to work. */
const YOUNG_ATTEMPT_MS = 1000;

export type ConnectionState = 'good' | 'unstable' | 'lost';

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
  private patience = DEAD_MS;
  /** When the present attempt to reconnect began, while the connection is lost. */
  private attemptAt: number | null = null;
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
    this.patience = DEAD_MS;
  }

  /** Call when the connection closes, and again whenever an attempt to reconnect fails. */
  dropped(): void {
    this.attemptAt = this.now();
    this.ping = null;
  }

  restored(): void {
    this.attemptAt = null;
    this.closing = false;
    this.lastPingAt = -Infinity;
    this.heard();
  }

  /**
   * Call when the player looks at the game again or the device is back online. An attempt from before
   * then is most likely hanging. Says whether it was ended, so that the next one starts now.
   */
  hurry(): boolean {
    const now = this.now();
    if (this.attemptAt === null || now - this.attemptAt < YOUNG_ATTEMPT_MS) return false;
    this.attemptAt = now;
    this.connection.close();
    return true;
  }

  /** Call regularly, also while the page draws nothing. */
  check(online: boolean): ConnectionState {
    const now = this.now();
    if (this.attemptAt !== null) {
      if (now - this.attemptAt > ATTEMPT_MS) {
        this.attemptAt = now;
        this.connection.close();
      }
      return 'lost';
    }
    if (now - this.lastPingAt >= PING_INTERVAL_MS) {
      // Timers sleep while a phone is locked. The silence of that time says nothing, but the answer now does.
      if (now - this.lastPingAt > PING_INTERVAL_MS * 2) {
        this.heard();
        if (this.lastPingAt > -Infinity) this.patience = WOKEN_DEAD_MS;
      }
      this.lastPingAt = now;
      this.connection.ping((milliseconds) => {
        this.ping = Math.round(milliseconds);
        this.heard();
      });
    }
    const silence = now - this.lastHeardAt;
    if (silence > this.patience && !this.closing) {
      this.closing = true;
      this.connection.close();
    }
    return silence > (online ? UNSTABLE_MS : OFFLINE_MS) ? 'unstable' : 'good';
  }
}
