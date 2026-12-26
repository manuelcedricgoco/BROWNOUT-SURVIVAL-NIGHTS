import type { Auth } from 'firebase-admin/auth';

/** Deletes the email address and the password. Having none left is fine, because that was the aim. */
export async function deleteLogin(auth: Auth, uid: string): Promise<void> {
  try {
    await auth.deleteUser(uid);
  } catch (error) {
    const gone =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'auth/user-not-found';
    if (!gone) throw error;
  }
}
