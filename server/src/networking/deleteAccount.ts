import type { Application } from 'express';
import type { PlayerVerifier } from '../firebase/verifyPlayer.js';

/** How old a login may be, so that a phone left lying around is not enough. */
export const FRESH_LOGIN_SECONDS = 5 * 60;

export interface AccountServices {
  readonly verifyPlayer: PlayerVerifier;
  readonly deleteData: (uid: string) => Promise<void>;
  readonly deleteLogin: (uid: string) => Promise<void>;
}

/**
 * Deletes the account that the token belongs to, and returns the HTTP status that says how it went. The login goes
 * last: whoever still has one can start again after a failure.
 */
export async function deleteAccount(
  idToken: string,
  services: AccountServices,
  now = Date.now() / 1000,
): Promise<204 | 401 | 403> {
  const player = await services.verifyPlayer(idToken);
  if (!player) return 401;
  if (now - player.signedInAt > FRESH_LOGIN_SECONDS) return 403;
  await services.deleteData(player.uid);
  await services.deleteLogin(player.uid);
  return 204;
}

/** Colyseus itself answers the question that browsers ask before the request, with the same headers. */
export function addAccountRoute(
  app: Application,
  services: AccountServices,
  corsHeaders: (origin: string | null) => Record<string, string>,
): void {
  app.post('/account/delete', async (request, response) => {
    response.set(corsHeaders(request.get('origin') ?? null));
    const [, idToken = ''] = /^Bearer (.+)$/.exec(request.get('authorization') ?? '') ?? [];
    try {
      response.sendStatus(await deleteAccount(idToken, services));
    } catch (error) {
      console.error('[account] An account could not be deleted:', error);
      response.sendStatus(503);
    }
  });
}
