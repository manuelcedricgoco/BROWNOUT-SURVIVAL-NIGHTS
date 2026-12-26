import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';

export class AuthService {
  constructor(private readonly auth: Auth) {}

  /** Calls back once with the restored session (or null), then again after every change. */
  onChange(listener: (user: User | null) => void): () => void {
    return onAuthStateChanged(this.auth, listener);
  }

  async register(email: string, password: string): Promise<User> {
    return (await createUserWithEmailAndPassword(this.auth, email, password)).user;
  }

  async login(email: string, password: string): Promise<User> {
    return (await signInWithEmailAndPassword(this.auth, email, password)).user;
  }

  async resetPassword(email: string): Promise<void> {
    await sendPasswordResetEmail(this.auth, email);
  }

  /** Shows that it is really them, which the server wants to see before it deletes anything. */
  async confirmPassword(password: string): Promise<void> {
    const user = this.auth.currentUser;
    if (!user?.email) throw new Error('You are not signed in.');
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  }

  async logout(): Promise<void> {
    await signOut(this.auth);
  }

  /**
   * The token the game server verifies. It lasts an hour; the SDK gets a new one when it has expired
   * or is about to. `refresh` gets one regardless, for when the server refuses the current token.
   */
  async getIdToken(refresh = false): Promise<string> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('You are not signed in.');
    return user.getIdToken(refresh);
  }
}

const AUTH_MESSAGES: Readonly<Record<string, string>> = {
  'auth/email-already-in-use': 'That email already has an account. Log in instead.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/weak-password': 'Choose a longer password.',
  'auth/password-does-not-meet-requirements': 'Choose a stronger password.',
  'auth/invalid-credential': 'The email or password is wrong.',
  // Firebase projects without email enumeration protection use these two instead.
  'auth/wrong-password': 'The email or password is wrong.',
  'auth/user-not-found': 'The email or password is wrong.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'Cannot reach the sign-in service. Check your connection.',
  'auth/operation-not-allowed': 'Email sign-in is not enabled for this Firebase project.',
};

/** The account can no longer be used on this device without logging in again. */
export function isSessionExpired(error: unknown): boolean {
  const expired = [
    'auth/user-token-expired',
    'auth/invalid-user-token',
    'auth/user-disabled',
    'auth/user-not-found',
  ];
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    expired.includes(String(error.code))
  );
}

export function describeAuthError(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const message = AUTH_MESSAGES[String(error.code)];
    if (message) return message;
  }
  return 'Something went wrong. Try again.';
}
