import { ServerMessage, type VoiceLimits } from '@brownout/shared';
import type { SurvivalRoomConnection } from './NetworkClient';

/** What stands where the name of a blocked player was. */
export const BLOCKED_NAME = 'Blocked player';

const NONE: VoiceLimits = { blocked: [], apart: [] };

/** Of the room this page is in, which is never more than one. */
let limits = NONE;

/** Has to be called as soon as there is a room: the server says it once, right after joining. */
export function followLimits(room: Pick<SurvivalRoomConnection, 'onMessage'>): void {
  limits = NONE;
  room.onMessage(ServerMessage.VoiceLimits, (latest: VoiceLimits) => {
    limits = latest;
  });
}

/** Whether voice chat with this player is allowed, by both sides. */
export function mayTalk(sessionId: string): boolean {
  return !limits.apart.includes(sessionId);
}

export function hasBlocked(sessionId: string): boolean {
  return limits.blocked.includes(sessionId);
}

/** The only way to show the name of another player: a name can be the reason for blocking. */
export function shownName(sessionId: string, player: { readonly displayName: string }): string {
  return hasBlocked(sessionId) ? BLOCKED_NAME : player.displayName;
}

/** Results have no session IDs, so whoever has the name of a blocked player is taken for them. */
export function hideBlocked<T extends { readonly displayName: string }>(
  players: readonly T[],
  names: ReadonlyMap<string, string>,
): T[] {
  const hidden = new Set(limits.blocked.map((id) => names.get(id)));
  return players.map((player) =>
    hidden.has(player.displayName) ? { ...player, displayName: BLOCKED_NAME } : player,
  );
}
