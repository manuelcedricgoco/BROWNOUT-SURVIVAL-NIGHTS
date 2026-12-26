import type { Auth } from 'firebase-admin/auth';

export interface VerifiedPlayer {
  readonly uid: string;
  /** When they last typed their password, in seconds since 1970. */
  readonly signedInAt: number;
}

export type PlayerVerifier = (idToken: string) => Promise<VerifiedPlayer | null>;

/** Checks signature, expiry, project and revocation. Returns null for any unusable token. */
export function createPlayerVerifier(auth: Auth): PlayerVerifier {
  return async (idToken) => {
    if (!idToken) return null;
    try {
      const token = await auth.verifyIdToken(idToken, true);
      return { uid: token.uid, signedInAt: token.auth_time };
    } catch (error) {
      if (isAuthError(error)) return null;
      throw error;
    }
  };
}

/** Separates "this token is bad" from "Firebase could not be reached". */
function isAuthError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) return false;
  const rejected = [
    'auth/argument-error',
    'auth/invalid-id-token',
    'auth/id-token-expired',
    'auth/id-token-revoked',
    'auth/user-disabled',
    'auth/user-not-found',
  ];
  return typeof error.code === 'string' && rejected.includes(error.code);
}
