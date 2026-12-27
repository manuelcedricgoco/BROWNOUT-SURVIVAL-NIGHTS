import { Client, CloseCode, ErrorCode, MatchMakeError, type Room } from '@colyseus/sdk';
import {
  ALONE_RECONNECT_SECONDS,
  buildJoinOptions,
  ClientMessage,
  JoinErrorCode,
  SURVIVAL_ROOM,
  type SurvivalState,
} from '@brownout/shared';

import { followLimits } from './blocking';
import { deleteAccount, httpAddress } from './deleteAccount';

/** The longest pause between two attempts to reconnect. */
const RETRY_MS = 2000;

export type SurvivalRoomConnection = Room<unknown, SurvivalState>;

export type JoinRequest =
  | { mode: 'quick'; startNight: number }
  | { mode: 'private'; startNight: number }
  | { mode: 'code'; code: string };

export class NetworkClient {
  constructor(
    private readonly serverUrl: string,
    private readonly getIdToken: (refresh?: boolean) => Promise<string>,
  ) {}

  /**
   * Free hosts stop a server that nobody uses and take about a minute to start it again. Calling
   * this when the page opens lets that happen while the player logs in.
   */
  wake(): void {
    // Only the request matters, so the answer may stay unreadable to this page.
    fetch(`${httpAddress(this.serverUrl)}/health`, { mode: 'no-cors' }).catch(() => undefined);
  }

  /** Needs a login that is a few minutes old at most. */
  async deleteAccount(): Promise<void> {
    await deleteAccount(this.serverUrl, await this.getIdToken(true));
  }

  async join(request: JoinRequest): Promise<SurvivalRoomConnection> {
    try {
      return await this.enter(request, await this.getIdToken());
    } catch (error) {
      const refused =
        error instanceof MatchMakeError && Number(error.code) === JoinErrorCode.Unauthenticated;
      if (!refused) throw error;
      // The token can be stale, for example when the device's clock is wrong. A new one settles it.
      return this.enter(request, await this.getIdToken(true));
    }
  }

  /**
   * Takes back the place this player still holds in a room, for example after a page reload. The
   * reconnection token names the place; the ID token proves that it is theirs.
   */
  async resume(reconnectionToken: string): Promise<SurvivalRoomConnection> {
    const idToken = await this.getIdToken();
    const room = await new Client(this.serverUrl).reconnect<SurvivalState>(reconnectionToken);
    room.send(ClientMessage.Authenticate, { idToken });
    return prepare(room);
  }

  private async enter(request: JoinRequest, idToken: string): Promise<SurvivalRoomConnection> {
    // The token goes in a header of the matchmaking request. Setting client.auth.token would also
    // put it in the WebSocket URL, where proxies can log it.
    const client = new Client(this.serverUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    switch (request.mode) {
      case 'quick':
        return prepare(
          await client.joinOrCreate<SurvivalState>(
            SURVIVAL_ROOM,
            buildJoinOptions({ startNight: request.startNight }),
          ),
        );
      case 'private':
        return prepare(
          await client.create<SurvivalState>(
            SURVIVAL_ROOM,
            buildJoinOptions({ startNight: request.startNight, isPrivate: true }),
          ),
        );
      case 'code':
        return prepare(
          await client.joinById<SurvivalState>(
            request.code.trim().toUpperCase(),
            buildJoinOptions({ startNight: 1 }),
          ),
        );
    }
  }
}

/**
 * Calls back with every state of the room, starting with the one that is there already. The SDK
 * only reports later ones, and the first state often arrives while the game is still loading.
 * Whoever waits alone in the lobby would then see nothing until something changes.
 */
export function followState(
  room: Pick<SurvivalRoomConnection, 'state' | 'onStateChange'>,
  changed: (state: SurvivalState) => void,
): void {
  room.onStateChange(changed);
  // Nothing has been received yet while there are no players.
  const state = room.state as SurvivalState | undefined;
  if (state?.players?.size) changed(state);
}

/**
 * Ends a connection that no longer works, so that the SDK starts to reconnect. Closed the usual way, the
 * browser first waits for the other side to agree. A dead connection never does: that took more than
 * a minute, and by then the server had given the place away.
 */
export function dropConnection({ connection }: Pick<SurvivalRoomConnection, 'connection'>): void {
  if (connection.isOpen) connection.close(CloseCode.MAY_TRY_RECONNECT);
  else connection.close();
}

/**
 * Closes the connection once the server said in a message that it is over. The server closes it as well, but
 * the host's proxy keeps that to itself, and the page would take the silence for a bad network.
 */
export function obeyEnding(room: Pick<SurvivalRoomConnection, 'connection' | 'onError'>): void {
  room.onError((code) => {
    // The place that the reconnection token names was given up.
    if (code === ErrorCode.MATCHMAKE_EXPIRED) room.connection.close(CloseCode.FAILED_TO_RECONNECT);
    else if (isOurs(code) || code === CloseCode.MAY_TRY_RECONNECT) room.connection.close(code);
  });
}

/**
 * Why the server ended a visit that the player did not end. `lost` when going back makes sense.
 * After the other two it does not: a page that was left open would take the place away from the one
 * the player is looking at.
 */
export function describeLeave(code: number, roomId: string): { notice?: string; lost?: boolean } {
  switch (code) {
    case JoinErrorCode.AlreadyInRoom:
      return { notice: 'You went on playing in another window or on another device.' };
    // Another page used the reconnection token, or the server could not read a message.
    case CloseCode.WITH_ERROR:
      return {
        notice: `You were disconnected. If the match is still on, join with code ${roomId} to continue.`,
      };
    default:
      return { lost: true };
  }
}

/** Keeps trying for as long as the server may hold the place, however short the visit was so far. */
function prepare(room: SurvivalRoomConnection): SurvivalRoomConnection {
  followLimits(room);
  obeyEnding(room);
  Object.assign(room.reconnection, {
    minUptime: 0,
    maxDelay: RETRY_MS,
    maxRetries: (ALONE_RECONNECT_SECONDS * 1000) / RETRY_MS,
  });
  return room;
}

/** Colyseus uses 520 to 529 for its own refusals. */
const isGone = (code: number): boolean => code >= 520 && code <= 529;

const isOurs = (code: number): boolean => (Object.values(JoinErrorCode) as number[]).includes(code);

/** Whether the server said no, so that asking again would change nothing. */
export function isRefusal(error: unknown): boolean {
  if (!(error instanceof MatchMakeError)) return false;
  const code = Number(error.code);
  return isGone(code) || (isOurs(code) && code !== JoinErrorCode.Unavailable);
}

export function describeJoinError(error: unknown): string {
  if (error instanceof MatchMakeError) {
    // The server writes these messages for players.
    if (isOurs(error.code)) return error.message;
    // An answer from the host's proxy: the game server is starting, restarting or gone.
    if (error.code >= 500 && error.code <= 504) {
      return 'The game server is not ready yet. Wait a minute, then try again.';
    }
    if (isGone(error.code)) {
      return 'That room is full, has ended, or does not exist.';
    }
    // The SDK also wraps failed requests in this class, without a usable code.
  }
  return 'Cannot reach the game server. Check your connection, then try again in a minute.';
}
