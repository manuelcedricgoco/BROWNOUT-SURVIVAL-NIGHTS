import { ServerError } from '@colyseus/core';
import {
  joinOptionsSchema,
  JoinErrorCode,
  PROTOCOL_VERSION,
  type CampaignProgress,
} from '@brownout/shared';
import type { PlayerVerifier } from '../firebase/verifyPlayer.js';

export interface AuthenticatedPlayer {
  readonly uid: string;
  readonly displayName: string;
  /** UIDs, for the server only. */
  readonly blocked: readonly string[];
}

export interface AuthenticationServices {
  readonly verifyPlayer: PlayerVerifier;
  readonly loadPlayer: (uid: string) => Promise<{
    displayName: string;
    progress: CampaignProgress;
    blocked: readonly string[];
  } | null>;
}

/**
 * Decides whether someone may create or join a room. Colyseus runs this before it creates or
 * reserves anything, so an unauthenticated request never reaches a room.
 */
export async function authenticate(
  idToken: string | undefined,
  options: unknown,
  services: AuthenticationServices,
): Promise<AuthenticatedPlayer> {
  const parsed = joinOptionsSchema.safeParse(options);
  if (!parsed.success) throw new ServerError(JoinErrorCode.InvalidOptions, 'Invalid join options.');
  if (parsed.data.protocolVersion !== PROTOCOL_VERSION) {
    throw new ServerError(JoinErrorCode.OutdatedClient, 'Reload the page to update the game.');
  }

  const verified = await guard(() => services.verifyPlayer(idToken ?? ''));
  if (!verified) throw new ServerError(JoinErrorCode.Unauthenticated, 'Sign in to play.');

  const player = await guard(() => services.loadPlayer(verified.uid));
  if (!player) throw new ServerError(JoinErrorCode.Forbidden, 'Create a player profile first.');

  if (parsed.data.startNight > player.progress.highestNightSurvived + 1) {
    throw new ServerError(JoinErrorCode.Forbidden, 'You have not unlocked that night yet.');
  }
  return { uid: verified.uid, displayName: player.displayName, blocked: player.blocked };
}

/** Hides internal failures from players while keeping them in the server log. */
async function guard<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    console.error('[auth] Firebase request failed:', error);
    throw new ServerError(JoinErrorCode.Unavailable, 'Player services are unavailable. Try again.');
  }
}
